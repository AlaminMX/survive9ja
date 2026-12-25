begin;

-- Closing an unpaid attempt only permits a retry. A delayed success must
-- still settle through settle_paystack_payment and its duplicate review flag.
alter table community_private.certificate_checkouts add column closed_at timestamptz;

create function public.pending_certificate_payment() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  member uuid := community_private.require_member(true);
  attempt community_private.certificate_checkouts;
begin
  if exists (select 1 from community_private.profile_certificate_payments where member_id = member)
    or public.admin_access() = 'admin' then
    return jsonb_build_object('settled',true);
  elsif public.admin_access() = 'admin_mfa' then
    return jsonb_build_object('requires_mfa',true);
  end if;
  select * into attempt from community_private.certificate_checkouts
    where member_id = member and paid_at is null and closed_at is null
    order by created_at desc, reference limit 1;
  return jsonb_build_object('reference',attempt.reference,
    'can_close',attempt.created_at <= now() - interval '2 minutes');
end $$;

create function public.close_certificate_payment(p_reference uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Server access required.'; end if;
  update community_private.certificate_checkouts set closed_at = now()
    where reference = p_reference and paid_at is null and closed_at is null
      and created_at <= now() - interval '2 minutes';
  return found;
end $$;

create or replace function public.start_certificate_payment() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- require_member acquires the per-member transaction lock before this check.
  member uuid := community_private.require_member();
  attempt community_private.certificate_checkouts;
begin
  if public.admin_access() in ('admin','admin_mfa') or exists (
    select 1 from community_private.profile_certificate_payments where member_id = member
  ) then raise exception 'You already have certificate access. Refresh the page.'; end if;
  if exists (
    select 1 from community_private.certificate_checkouts
    where member_id = member and paid_at is null and closed_at is null
  ) then raise exception 'Check your existing payment before starting another checkout.'; end if;
  perform community_private.take_slot(member, 'certificate_checkout', 10);
  insert into community_private.certificate_checkouts(member_id) values (member) returning * into attempt;
  return jsonb_build_object('reference',attempt.reference,'amount',attempt.amount_kobo);
end $$;

revoke all on function public.pending_certificate_payment(), public.close_certificate_payment(uuid)
  from public, anon, authenticated;
grant execute on function public.pending_certificate_payment() to authenticated;
grant execute on function public.close_certificate_payment(uuid) to service_role;
commit;

-- Keep every attempt separate from the single entitlement and numbered issuance.
create table community_private.certificate_checkouts (
  reference uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete restrict,
  amount_kobo integer not null default 35000 check (amount_kobo = 35000),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  needs_review boolean not null default false
);
create index certificate_checkouts_member_idx
  on community_private.certificate_checkouts(member_id, created_at desc);
alter table community_private.certificate_checkouts enable row level security;
revoke all on community_private.certificate_checkouts from public, anon, authenticated;

alter table community_private.profile_certificate_payments
  drop constraint profile_certificate_payments_source_check,
  add column paystack_reference uuid unique references community_private.certificate_checkouts(reference),
  add constraint profile_certificate_payments_source_check check (
    (source = 'admin_recorded' and paystack_reference is null) or
    (source = 'paystack' and paystack_reference is not null and recorded_by is null)
  );

create function public.start_certificate_payment() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := community_private.require_member();
  attempt community_private.certificate_checkouts;
begin
  if public.admin_access() = 'admin' or exists (
    select 1 from community_private.profile_certificate_payments where member_id = member
  ) then raise exception 'You already have certificate access. Refresh the page.'; end if;
  if exists (
    select 1 from community_private.certificate_checkouts
    where member_id = member and created_at > now() - interval '2 minutes'
  ) then raise exception 'Checkout recently started. Check your certificate before retrying in two minutes.'; end if;
  perform community_private.take_slot(member, 'certificate_checkout', 10);
  insert into community_private.certificate_checkouts(member_id) values (member) returning * into attempt;
  return jsonb_build_object('reference',attempt.reference,'amount',attempt.amount_kobo);
end $$;

create function public.settle_paystack_payment(p_reference uuid, p_amount integer, p_currency text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  attempt community_private.certificate_checkouts;
  granted_access boolean;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Payment settlement requires server access.' using errcode = '42501';
  end if;
  select * into attempt from community_private.certificate_checkouts
    where reference = p_reference for update;
  if not found then
    return false;
  end if;
  if p_amount is distinct from attempt.amount_kobo or p_currency is distinct from 'NGN' then
    return false;
  end if;
  if attempt.paid_at is not null then return true; end if;
  insert into community_private.profile_certificate_payments
    (member_id,amount_kobo,currency,source,paystack_reference)
    values (attempt.member_id,p_amount,p_currency,'paystack',p_reference)
    on conflict (member_id) do nothing;
  granted_access := found;
  -- A second distinct successful charge requires reconciliation, unlike a webhook replay.
  update community_private.certificate_checkouts set paid_at = now(), needs_review = not granted_access
    where reference = p_reference;
  return true;
end $$;

revoke all on function public.start_certificate_payment(),
  public.settle_paystack_payment(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.start_certificate_payment() to authenticated;
grant execute on function public.settle_paystack_payment(uuid,integer,text) to service_role;

create or replace function community_private.check_deletable_account(p_target uuid) returns void
language plpgsql stable set search_path='' as $$
begin
  if not exists(select 1 from auth.users where id=p_target and deleted_at is null)
    then raise exception 'Account unavailable.'; end if;
  if exists(select 1 from public.user_roles where user_id=p_target and role='admin')
    then raise exception 'Administrator accounts are protected.'; end if;
  if exists(select 1 from community_private.credit_payments where owner_id=p_target)
    or exists(select 1 from community_private.certificate_checkouts where member_id=p_target)
    then raise exception 'This account has payment records. Reconcile them before deleting the account.'; end if;
end $$;

-- Credits can only be earned through participation.
revoke execute on function public.start_credit_payment(text) from public, anon, authenticated;
revoke execute on function public.settle_credit_payment(uuid,integer,text) from public, anon, authenticated, service_role;

begin;

create table community_private.profile_certificate_payments (
  member_id uuid primary key references auth.users(id) on delete cascade,
  amount_kobo integer not null check (amount_kobo = 35000),
  currency text not null check (currency = 'NGN'),
  source text not null check (source = 'admin_recorded'),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now()
);

alter table community_private.profile_certificate_payments enable row level security;
revoke all on community_private.profile_certificate_payments from public, anon, authenticated;

create function public.my_profile_certificate() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  member uuid := community_private.require_member(true);
  holder text;
begin
  if not exists (
    select 1 from auth.sessions s
    where s.user_id = member and s.id::text = auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after > now())
  ) then
    raise exception 'Sign in again to check certificate access.' using errcode = '42501';
  end if;

  if public.admin_access() = 'admin' or exists (
    select 1 from community_private.profile_certificate_payments p where p.member_id = member
  ) then
    select display_name into holder from public.profiles where id = member;
  end if;

  return jsonb_build_object('price_kobo', 35000, 'holder', holder);
end;
$$;

create function public.admin_record_profile_certificate_payment(p_target uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform community_private.require_admin();

  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = p_target and p.completed_at is not null and u.email_confirmed_at is not null
  ) then
    raise exception 'Choose a verified member with a completed profile.';
  end if;

  insert into community_private.profile_certificate_payments
    (member_id, amount_kobo, currency, source, recorded_by)
  values (p_target, 35000, 'NGN', 'admin_recorded', auth.uid())
  on conflict (member_id) do nothing;

  if not found then return false; end if;

  insert into community_private.moderation_log(actor, target_id, action, note)
  values (auth.uid(), p_target, 'profile_certificate_payment', 'NGN 350 certificate payment recorded by an administrator.');
  return true;
end;
$$;

revoke all on function public.my_profile_certificate(),
  public.admin_record_profile_certificate_payment(uuid) from public, anon, authenticated;
grant execute on function public.my_profile_certificate(),
  public.admin_record_profile_certificate_payment(uuid) to authenticated;

commit;

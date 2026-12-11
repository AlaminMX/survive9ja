begin;

create table community_private.profile_certificate_issuances (
  member_id uuid primary key references auth.users(id) on delete cascade,
  serial bigint not null unique check (serial > 0),
  issued_at timestamptz not null default clock_timestamp()
);

create table community_private.profile_certificate_counter (
  singleton boolean primary key default true check (singleton),
  last_serial bigint not null default 0 check (last_serial >= 0)
);
insert into community_private.profile_certificate_counter default values;

alter table community_private.profile_certificate_issuances enable row level security;
alter table community_private.profile_certificate_counter enable row level security;
revoke all on community_private.profile_certificate_issuances,
  community_private.profile_certificate_counter from public, anon, authenticated;

create or replace function public.my_profile_certificate() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := community_private.require_member(true);
  holder text;
  issuance community_private.profile_certificate_issuances%rowtype;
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
    if holder is not null then
      select * into issuance from community_private.profile_certificate_issuances where member_id = member;
      if not found then
        -- Serialize first issuance so simultaneous opens cannot duplicate or skip numbers.
        perform 1 from community_private.profile_certificate_counter where singleton for update;
        select * into issuance from community_private.profile_certificate_issuances where member_id = member;
        if not found then
          update community_private.profile_certificate_counter
          set last_serial = last_serial + 1 where singleton returning last_serial into issuance.serial;
          insert into community_private.profile_certificate_issuances (member_id, serial)
          values (member, issuance.serial) returning * into issuance;
        end if;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'price_kobo', 35000, 'holder', holder,
    'serial', issuance.serial::text,
    'issued_on', (issuance.issued_at at time zone 'Africa/Lagos')::date
  );
end;
$$;

revoke all on function public.my_profile_certificate() from public, anon, authenticated;
grant execute on function public.my_profile_certificate() to authenticated;

commit;

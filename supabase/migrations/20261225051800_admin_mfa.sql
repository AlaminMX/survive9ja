begin;

-- admin_mfa is an enrollment/challenge hint only. Existing require_admin()
-- compares strictly with 'admin'. Give the admin role precedence so a dual-role
-- account cannot use moderator privileges while awaiting its second factor.
create or replace function public.admin_access() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when r.role = 'moderator' then 'moderator'
    when auth.jwt()->>'aal' = 'aal2' and exists (
      select 1 from auth.mfa_factors f
      where f.user_id = r.user_id and f.status = 'verified'
    ) then 'admin'
    else 'admin_mfa'
  end
  from public.user_roles r join public.profiles p on p.id = r.user_id
  where r.user_id = auth.uid() and p.completed_at is not null
    and community_private.verified()
    and exists (
      select 1 from auth.sessions s
      where s.user_id = r.user_id and s.id::text = auth.jwt()->>'session_id'
        and (s.not_after is null or s.not_after > now())
    )
  order by (r.role = 'admin') desc limit 1
$$;

-- Includes moderator-only RPCs and restricted voice note playback.
-- Return false explicitly: require_moderator() uses IF NOT, so NULL is unsafe.
create or replace function community_private.has_moderator_role() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.admin_access() in ('admin', 'moderator'), false)
$$;

commit;

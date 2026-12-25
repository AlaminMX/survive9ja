-- Policy versions are private to the account. Existing acceptances remain valid until explicit review.
create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username',p.username,'display_name',p.display_name,'country',p.country,
    'region',p.region,'bio',p.bio,'abroad',p.abroad,'avatar_url',p.avatar_url,'completed_at',p.completed_at,
    'terms_version',p.terms_version,'privacy_version',p.privacy_version)
  from public.profiles p where p.id=auth.uid()
$$;
create or replace function public.save_profile(
  p_username text,p_name text,p_country text,p_region text,p_bio text,p_abroad boolean,
  p_avatar text,p_terms text,p_privacy text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  already_completed timestamptz;
  reviewing boolean := p_terms is not null or p_privacy is not null;
begin
  if not community_private.verified() then raise exception 'Confirm your email first.'; end if;
  if p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Use 3–20 lowercase letters, numbers or underscores.';
  end if;
  if nullif(btrim(p_name),'') is null or nullif(btrim(p_country),'') is null then
    raise exception 'Enter a display name and country.';
  end if;
  if lower(btrim(p_country))='nigeria' then
    p_country := 'Nigeria';
    if p_region is null or p_region not in ('Abia','Adamawa','Akwa Ibom','Anambra','Bauchi',
      'Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','Abuja (FCT)',
      'Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa',
      'Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara') then
      raise exception 'Choose a Nigerian state or FCT.';
    end if;
  end if;
  select completed_at into already_completed from public.profiles where id=auth.uid() for update;
  if not found then raise exception 'Profile unavailable.'; end if;
  -- New profiles must accept both current versions. For existing members,
  -- a normal profile update carries two nulls and leaves the record alone.
  if (already_completed is null or reviewing) and
      (p_terms is distinct from 'v1' or p_privacy is distinct from 'v1') then
    raise exception 'Review the current Terms and Privacy Policy. Refresh the page if you see an older version.';
  end if;
  update public.profiles set username=p_username,display_name=btrim(p_name),
    country=btrim(p_country),region=nullif(btrim(p_region),''),bio=nullif(btrim(p_bio),''),
    abroad=coalesce(p_abroad,false),avatar_url=nullif(btrim(p_avatar),''),
    terms_version=case when reviewing then p_terms else terms_version end,
    privacy_version=case when reviewing then p_privacy else privacy_version end,
    accepted_at=case when reviewing and (terms_version is distinct from p_terms
      or privacy_version is distinct from p_privacy) then now() else accepted_at end,
    completed_at=coalesce(completed_at,now())
  where id=auth.uid();
exception when unique_violation then
  raise exception 'That username is already taken.' using errcode='23505';
end $$;

revoke all on function public.my_profile(),public.save_profile(text,text,text,text,text,boolean,text,text,text) from public,anon,authenticated;
grant execute on function public.my_profile(),public.save_profile(text,text,text,text,text,boolean,text,text,text) to authenticated;

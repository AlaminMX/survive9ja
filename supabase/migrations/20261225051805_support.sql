-- Support messages never appear in feeds, search results or moderator queues.
create table community_private.support_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete cascade,
  topic text not null check(topic in ('Payment','Privacy','Account','Other')),
  details text not null check(length(details) between 5 and 1800),
  created_at timestamptz not null default now(),
  reply text check(length(reply) between 1 and 1800),
  replied_at timestamptz,
  answered_by uuid references auth.users(id) on delete set null
);
alter table community_private.support_requests enable row level security;
revoke all on community_private.support_requests from public, anon, authenticated;
create index support_member_created on community_private.support_requests(member_id,created_at desc);
create index support_pending on community_private.support_requests(created_at) where replied_at is null;

create function public.submit_support_request(p_topic text,p_details text) returns uuid
language plpgsql security definer set search_path='' as $$
declare member uuid := community_private.require_member(true); ticket uuid;
begin
  perform community_private.take_slot(member,'support',5);
  insert into community_private.support_requests(member_id,topic,details)
    values(member,p_topic,btrim(p_details)) returning id into ticket;
  return ticket;
end $$;

create function public.support_requests(p_inbox boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare member uuid := community_private.require_member(true); tickets jsonb; charges jsonb := '[]';
begin
  if p_inbox then
    perform community_private.require_admin();
    select coalesce(jsonb_agg(row_data),'[]') into charges from (
      select c.reference,c.paid_at,p.username from community_private.certificate_checkouts c
      join public.profiles p on p.id=c.member_id where c.needs_review order by c.paid_at limit 50
    ) row_data;
  end if;
  select coalesce(jsonb_agg(row_data),'[]') into tickets from (
    select s.id,s.created_at,s.topic,s.details,s.reply,s.replied_at,p.username
    from community_private.support_requests s join public.profiles p on p.id=s.member_id
    where (p_inbox and s.reply is null) or (not p_inbox and s.member_id=member)
    order by case when p_inbox then s.created_at end asc, s.created_at desc limit 50
  ) row_data;
  return jsonb_build_object('tickets',tickets,'charges',charges);
end $$;

create function public.answer_support_request(p_id uuid,p_reply text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform community_private.require_admin();
  if nullif(btrim(p_reply),'') is null then raise exception 'Write a reply.'; end if;
  update community_private.support_requests set reply=btrim(p_reply),replied_at=now(),answered_by=auth.uid()
    where id=p_id and reply is null;
  if not found then raise exception 'Request unavailable or already answered.'; end if;
end $$;
revoke all on function public.submit_support_request(text,text),public.support_requests(boolean),
 public.answer_support_request(uuid,text) from public,anon,authenticated;
grant execute on function public.submit_support_request(text,text),public.support_requests(boolean),
 public.answer_support_request(uuid,text) to authenticated;

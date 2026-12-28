-- After setup.sql, run once in the project's Supabase SQL Editor.
begin;
create schema if not exists tracker_private;
revoke all on schema tracker_private from public, anon, authenticated;
create table if not exists tracker_private.directory (
  account uuid primary key references auth.users(id) on delete cascade,
  handle text not null check (handle ~ '^[A-Za-z0-9ÄÖÜäöüß_.-]{3,32}$')
);
create unique index if not exists tracker_directory_handle on tracker_private.directory(lower(handle));
create table if not exists tracker_private.project_requests (
  space uuid not null references public.tracker_spaces(id) on delete cascade,
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  primary key (space,recipient),
  check (sender <> recipient)
);
create index if not exists tracker_requests_recipient on tracker_private.project_requests(recipient);
revoke all on tracker_private.directory, tracker_private.project_requests from public, anon, authenticated;
alter table tracker_private.directory enable row level security;
alter table tracker_private.project_requests enable row level security;

create or replace function public.tracker_people(actor uuid, operation text, target uuid default null,
  person uuid default null, term text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if actor is null or actor is distinct from auth.uid() then
    raise exception 'account_changed' using errcode='42501';
  end if;
  term := btrim(coalesce(term,''));
  if operation = 'profile' then
    if term = '' then
      delete from tracker_private.directory where account=actor;
    else
      insert into tracker_private.directory(account,handle) values(actor,term)
      on conflict (account) do update set handle=excluded.handle;
    end if;
  end if;
  if operation in ('profile','inbox') then
    return jsonb_build_object('handle', (select handle from tracker_private.directory where account=actor),
      'requests', (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,
        'sender',r.sender,'name',d.handle) order by s.title,s.id),'[]'::jsonb)
        from tracker_private.project_requests r join public.tracker_spaces s on s.id=r.space and s.owner_id=r.sender
        left join tracker_private.directory d on d.account=r.sender
        where r.recipient=actor and not s.personal and not exists (
          select 1 from public.tracker_members m where m.space_id=s.id and m.member_id=actor)));
  end if;
  if operation in ('accept','decline') then
    perform 1 from public.tracker_spaces where id=target and not personal and owner_id=person for update;
    if not found then raise exception 'invitation_unavailable'; end if;
    delete from tracker_private.project_requests where space=target and recipient=actor and sender=person;
    if not found then raise exception 'invitation_unavailable'; end if;
    if operation='accept' then
      insert into public.tracker_members(space_id,member_id) values(target,actor) on conflict do nothing;
    end if;
    return 'true'::jsonb;
  end if;

  perform 1 from public.tracker_spaces where id=target and owner_id=actor and not personal for update;
  if not found then raise exception 'project_owner_required' using errcode='42501'; end if;
  if operation='invite' then
    if person is null or person=actor or not exists (
      select 1 from auth.users where id=person and deleted_at is null and not is_anonymous and (banned_until is null or banned_until < now())
    ) then raise exception 'invalid_recipient'; end if;
    if term<>'' and not exists (select 1 from tracker_private.directory where account=person and handle=term)
      then raise exception 'profile_changed'; end if;
    if not exists (select 1 from public.tracker_members where space_id=target and member_id=person) then
      insert into tracker_private.project_requests(space,sender,recipient) values(target,actor,person) on conflict do nothing;
    end if;
  elsif operation='cancel' then
    delete from tracker_private.project_requests where space=target and recipient=person and sender=actor;
  elsif operation='remove' then
    delete from tracker_private.project_requests where space=target and recipient=person;
    delete from public.tracker_members where space_id=target and member_id=person;
  elsif operation='search' then
    select coalesce(jsonb_agg(row_to_json(u) order by lower(u.name),u.id),'[]'::jsonb) into result from (
      select d.account as id,d.handle as name from tracker_private.directory d
      where d.account<>actor and strpos(lower(d.handle),lower(term))>0
        and exists (select 1 from auth.users where id=d.account and deleted_at is null and not is_anonymous
          and (banned_until is null or banned_until < now()))
        and not exists (select 1 from public.tracker_members where space_id=target and member_id=d.account)
        and not exists (select 1 from tracker_private.project_requests where space=target and recipient=d.account)
      order by lower(d.handle),d.account limit 41
    ) u;
    return result;
  elsif operation<>'list' or operation is null then raise exception 'unknown_operation';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',d.handle,'pending',u.pending)
    order by u.pending,lower(d.handle),u.id),'[]'::jsonb) into result from (
    select member_id as id,false as pending from public.tracker_members where space_id=target
    union all
    select recipient,true from tracker_private.project_requests r where space=target and sender=actor
      and not exists (select 1 from public.tracker_members m where m.space_id=target and m.member_id=r.recipient)
  ) u left join tracker_private.directory d on d.account=u.id;
  return result;
end $$;
revoke all on function public.tracker_people(uuid,text,uuid,uuid,text) from public,anon;
grant execute on function public.tracker_people(uuid,text,uuid,uuid,text) to authenticated;
-- Retire immediate grants. Existing memberships remain in tracker_members.
revoke execute on function public.tracker_membership(uuid,uuid,uuid,boolean) from authenticated;
notify pgrst, 'reload schema';
commit;

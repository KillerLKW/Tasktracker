-- Run as the project owner in Supabase SQL Editor. Repeating this setup preserves existing data.
begin;
create table if not exists public.tracker_spaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  personal boolean not null,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  revision bigint not null default 1 check (revision > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object'
    and (document->'version') is not distinct from '1'::jsonb
    and jsonb_typeof(document->'projects') is not distinct from 'array'
    and jsonb_typeof(document->'tasks') is not distinct from 'array'
    and octet_length(document::text) <= 16777216)
);
create unique index if not exists tracker_personal on public.tracker_spaces (owner_id) where personal;
create table if not exists public.tracker_members (
  space_id uuid not null references public.tracker_spaces(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  primary key (space_id, member_id)
);
create index if not exists tracker_members_by_user on public.tracker_members (member_id);
alter table public.tracker_spaces enable row level security;
alter table public.tracker_members enable row level security;
revoke all on public.tracker_spaces, public.tracker_members from public, anon, authenticated;
grant select on public.tracker_spaces, public.tracker_members to authenticated;
drop policy if exists own_memberships on public.tracker_members;
create policy own_memberships on public.tracker_members for select to authenticated
  using (member_id = (select auth.uid()));
drop policy if exists accessible_spaces on public.tracker_spaces;
create policy accessible_spaces on public.tracker_spaces for select to authenticated
  using (owner_id = (select auth.uid()) or (not personal and id in (
    select space_id from public.tracker_members where member_id = (select auth.uid())
  )));

-- Only the owner can list, add or revoke members. A personal space cannot be shared.
create or replace function public.tracker_membership(actor uuid, target uuid, person uuid default null, allow_access boolean default null)
returns setof uuid language plpgsql security definer set search_path = '' as $$
begin
  if actor is null or actor is distinct from auth.uid() then raise exception 'account_changed' using errcode = '42501'; end if;
  perform 1 from public.tracker_spaces where id=target and owner_id=actor and not personal for update;
  if not found then raise exception 'project_owner_required' using errcode='42501'; end if;
  if person is not null and person <> actor then
    if allow_access then
      insert into public.tracker_members (space_id,member_id) values(target,person) on conflict do nothing;
    elsif allow_access is false then
      delete from public.tracker_members where space_id=target and member_id=person;
    end if;
  end if;
  return query select member_id from public.tracker_members where space_id=target order by member_id;
end;
$$;

-- Inserts are create-only. An update needs membership and the exact revision that was read.
create or replace function public.tracker_write(actor uuid, target uuid, expected bigint, payload jsonb,
                                               personal_space boolean default true, label text default 'Mein Tracker')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  saved public.tracker_spaces;
begin
  if actor is null or actor is distinct from auth.uid() then raise exception 'account_changed' using errcode='42501'; end if;
  if expected = 0 and target is null then
    insert into public.tracker_spaces (owner_id,personal,title,document)
      values(actor,personal_space,label,payload) returning * into saved;
  else
    select * into saved from public.tracker_spaces where id=target for update;
    if not found or (saved.owner_id <> actor and (saved.personal or not exists (
      select 1 from public.tracker_members where space_id=target and member_id=actor
    ))) then raise exception 'access_denied' using errcode='42501'; end if;
    if saved.revision is distinct from expected then raise exception 'revision_conflict' using errcode='40001'; end if;
    update public.tracker_spaces set document=payload,revision=revision+1 where id=target returning * into saved;
  end if;
  return to_jsonb(saved);
end;
$$;
revoke all on function public.tracker_membership(uuid,uuid,uuid,boolean) from public, anon;
revoke all on function public.tracker_write(uuid,uuid,bigint,jsonb,boolean,text) from public, anon;
grant execute on function public.tracker_membership(uuid,uuid,uuid,boolean) to authenticated;
grant execute on function public.tracker_write(uuid,uuid,bigint,jsonb,boolean,text) to authenticated;
commit;

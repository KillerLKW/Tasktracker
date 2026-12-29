-- Independent notebook. Existing tasks, invitations and tracker documents are unchanged.
begin;
create table if not exists public.tracker_notes (
  id uuid primary key,
  author uuid not null references auth.users(id) on delete cascade,
  shared_with uuid references public.tracker_spaces(id) on delete set null,
  rev bigint not null check (rev > 0),
  changed timestamptz not null default now(),
  body jsonb not null check (jsonb_typeof(body) = 'object'
    and (body->'version') is not distinct from '1'::jsonb
    and jsonb_typeof(body->'pages') is not distinct from 'array'
    and octet_length(body::text) <= 33554432)
);
create index if not exists tracker_notes_author on public.tracker_notes(author);
create index if not exists tracker_notes_space on public.tracker_notes(shared_with) where shared_with is not null;
alter table public.tracker_notes enable row level security;
revoke all on public.tracker_notes from public, anon, authenticated;
grant select on public.tracker_notes to authenticated;
drop policy if exists read_notebook on public.tracker_notes;
create policy read_notebook on public.tracker_notes for select to authenticated using (
  author = (select auth.uid()) or shared_with in
  (select s.id from public.tracker_spaces s where not s.personal)
);

create or replace function public.tracker_note_save(actor uuid, note_id uuid, prior bigint, audience uuid, contents jsonb)
returns bigint language plpgsql security invoker set search_path = '' as $$
begin
  if actor is null or actor is distinct from auth.uid() then
    raise exception 'account_changed' using errcode = '42501';
  end if;
  if prior = 0 then
    insert into public.tracker_notes(id,author,shared_with,rev,body)
      values (note_id,actor,audience,1,contents) on conflict do nothing;
  else
    update public.tracker_notes set body=contents,shared_with=audience,rev=prior+1,changed=now()
      where id=note_id and author=actor and rev=prior;
  end if;
  if not found then raise exception 'note_conflict' using errcode='40001'; end if;
  return prior+1;
end;
$$;
-- Use the caller's existing tracker_spaces SELECT policy for all audience checks.
grant insert(id,author,shared_with,rev,body), update(body,shared_with,rev,changed) on public.tracker_notes to authenticated;
drop policy if exists add_own_note on public.tracker_notes;
create policy add_own_note on public.tracker_notes for insert to authenticated with check (
  author = (select auth.uid()) and rev=1 and (shared_with is null or shared_with in
  (select s.id from public.tracker_spaces s where not s.personal))
);
drop policy if exists edit_own_note on public.tracker_notes;
create policy edit_own_note on public.tracker_notes for update to authenticated using (
  author = (select auth.uid())
) with check (author = (select auth.uid()) and (shared_with is null or shared_with in
  (select s.id from public.tracker_spaces s where not s.personal))
);
revoke all on function public.tracker_note_save(uuid,uuid,bigint,uuid,jsonb) from public,anon;
grant execute on function public.tracker_note_save(uuid,uuid,bigint,uuid,jsonb) to authenticated;
commit;

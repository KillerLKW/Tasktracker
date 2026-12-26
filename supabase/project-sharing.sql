-- After setup.sql and people.sql. Run as the project owner. No existing documents are changed during setup.
begin;
create table if not exists tracker_private.project_links (
  source uuid not null references public.tracker_spaces(id) on delete cascade,
  project_key text not null check (length(project_key) between 1 and 200),
  shared uuid not null unique references public.tracker_spaces(id) on delete cascade,
  primary key(source,project_key), check(source<>shared)
);
alter table tracker_private.project_links enable row level security;
revoke all on tracker_private.project_links from public, anon, authenticated;

create or replace function tracker_private.project_task(t jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) from jsonb_each(t)
    where key in ('id','title','description','projectId','status','progress','progressMode','completedAt',
      'urgency','planned','due','tags','checklist','attachments','estimate','timeEntries','recurrence',
      'timerStarted','timeTracking','createdAt','deletedAt','taskType','repeatRule','repeatNextId')
$$;

-- Only the chosen project's own fields cross the boundary. Never send the parent
-- path, other projects, global filters, templates, personal settings or trash.
create or replace function tracker_private.project_view(doc jsonb, pid text, sid uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('version',1,'id',sid,'name',p->>'name','sharedProjectId',pid,
    'projects',jsonb_build_array(jsonb_build_object('id',pid,'name',p->>'name','parentId','')),
    'tasks',coalesce((select jsonb_agg(tracker_private.project_task(t) order by n)
      from jsonb_array_elements(doc->'tasks') with ordinality as tasks(t,n)
      where t->>'projectId'=pid and not (t ? 'deletedAt')),'[]'::jsonb))
  from jsonb_array_elements(doc->'projects') p where p->>'id'=pid
$$;

-- Synchronize in the same transaction as tracker_write. The other revision
-- changes only if the corresponding project content actually changed.
create or replace function tracker_private.sync_project()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  link tracker_private.project_links;
  original public.tracker_spaces;
  projected jsonb;
  combined jsonb;
  pid text;
begin
  if pg_trigger_depth()>1 then return new; end if;
  select * into link from tracker_private.project_links where shared=new.id;
  if not found then
    for link in select * from tracker_private.project_links where source=new.id order by shared loop
      projected := tracker_private.project_view(new.document,link.project_key,link.shared);
      if projected is null then raise exception 'shared_project_missing'; end if;
      if projected is distinct from tracker_private.project_view(old.document,link.project_key,link.shared) then
        update public.tracker_spaces set document=projected,revision=revision+1,title=left(projected->>'name',100)
          where id=link.shared;
      end if;
    end loop;
    return new;
  end if;
  pid := link.project_key;
  select * into strict original from public.tracker_spaces where id=link.source for update nowait;
  if new.personal or new.owner_id<>original.owner_id or
    new.document->>'sharedProjectId' is distinct from pid or
    new.document->'projects' is distinct from old.document->'projects' or
    new.document->'id' is distinct from old.document->'id' or
    exists (select 1 from jsonb_array_elements(new.document->'tasks') t
      where t->>'projectId' is distinct from pid or jsonb_typeof(t->'id') is distinct from 'string'
        or length(t->>'id') not between 1 and 200 or jsonb_typeof(t->'title') is distinct from 'string'
        or (t ? 'deletedAt' and (jsonb_typeof(t->'deletedAt') is distinct from 'string'
          or t->>'deletedAt' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z'
          or t#>>'{timeTracking,startedAt}' is not null))
        or (t ? 'timeTracking' and (jsonb_typeof(t->'timeTracking') is distinct from 'object'
          or (t#>'{timeTracking,version}') is distinct from '1'::jsonb
          or jsonb_typeof(t#>'{timeTracking,entries}') is distinct from 'array'
          or coalesce(jsonb_typeof(t#>'{timeTracking,startedAt}'),'missing') not in ('number','null')))
        or (t ? 'progress' and (jsonb_typeof(t->'progress')<>'number' or (t->>'progress')::numeric not between 0 and 100))
        or (t ? 'checklist' and jsonb_typeof(t->'checklist') is distinct from 'array')
        or btrim(t->>'title')='' or length(t->>'title')>1000 or coalesce(t->>'status','') not in ('open','doing','done')) or
    (select count(distinct t->>'id') from jsonb_array_elements(new.document->'tasks') t)<>jsonb_array_length(new.document->'tasks')
    then raise exception 'project_scope_violation'; end if;

  -- Never replace a private task (including trash) or project with a colliding ID.
  if exists (select 1 from jsonb_array_elements(new.document->'tasks') t join
      jsonb_array_elements((original.document->'tasks') || (original.document->'projects')) x on x->>'id'=t->>'id'
      where x->>'projectId' is distinct from pid or (x ? 'deletedAt' and not exists (
        select 1 from jsonb_array_elements(old.document->'tasks') prev where prev->>'id'=x->>'id'))) then
    raise exception 'project_id_conflict' using errcode='40001';
  end if;
  -- Keep unrelated tasks in place and preserve private extension fields on edits.
  with incoming as (
    select t->>'id' as key,tracker_private.project_task(t) as item,n
    from jsonb_array_elements(new.document->'tasks') with ordinality as u(t,n)
  ), previous_tasks as (
    select t->>'id' as key,t as item,n from jsonb_array_elements(original.document->'tasks') with ordinality as u(t,n)
  )
  select coalesce(jsonb_agg(case
    when o.key is null then i.item
    when o.item->>'projectId' is distinct from pid or (o.item ? 'deletedAt' and i.key is null) then o.item
    when i.key is null then jsonb_set(o.item,'{timeTracking,startedAt}','null'::jsonb,false) || jsonb_build_object('deletedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'timerStarted',null)
    else (o.item - array(select jsonb_object_keys(tracker_private.project_task(o.item)))) || i.item end
    order by o.n nulls last,i.n),'[]'::jsonb) into combined
  from previous_tasks o full join incoming i using(key);
  if (select count(*) from jsonb_array_elements(combined) t where t#>>'{timeTracking,startedAt}' is not null)
    + (case when original.document#>>'{freeTimeTracking,startedAt}' is null then 0 else 1 end) > 1 then
    raise exception 'timer_conflict';
  end if;
  if combined is distinct from original.document->'tasks' then
    update public.tracker_spaces set document=jsonb_set(document,'{tasks}',combined),revision=revision+1 where id=link.source;
  end if;
  return new;
end $$;
create or replace trigger tracker_project_sync after update of document on public.tracker_spaces
for each row execute function tracker_private.sync_project();

create or replace function public.tracker_project_people(actor uuid, source_id uuid, project_key text,
  expected bigint, operation text, person uuid default null, term text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  src public.tracker_spaces;
  child uuid;
  projection jsonb;
  result jsonb;
begin
  if actor is null or actor is distinct from auth.uid() then raise exception 'account_changed' using errcode='42501'; end if;
  select * into src from public.tracker_spaces where id=source_id and owner_id=actor for update;
  if not found then raise exception 'project_owner_required' using errcode='42501'; end if;
  if src.revision is distinct from expected then raise exception 'revision_conflict' using errcode='40001'; end if;
  if not exists (select 1 from jsonb_array_elements(src.document->'projects') p where p->>'id'=project_key) then
    raise exception 'shared_project_missing';
  end if;
  if exists (select 1 from tracker_private.project_links where shared=source_id) then
    child := source_id;
  else
    select l.shared into child from tracker_private.project_links l
      where l.source=source_id and l.project_key=tracker_project_people.project_key;
  end if;
  if child is null and operation='invite' then
    child := gen_random_uuid();
    projection := tracker_private.project_view(src.document,project_key,child);
    insert into public.tracker_spaces(id,owner_id,personal,title,document)
      values(child,actor,false,left(projection->>'name',100),projection);
    insert into tracker_private.project_links(source,project_key,shared) values(source_id,project_key,child);
  end if;
  if child is not null then return public.tracker_people(actor,operation,child,person,term); end if;
  if operation='list' then return '[]'::jsonb; end if;
  if operation='search' then
    select coalesce(jsonb_agg(row_to_json(u) order by lower(u.name),u.id),'[]'::jsonb) into result from (
      select d.account as id,d.handle as name from tracker_private.directory d
      where d.account<>actor and strpos(lower(d.handle),lower(term))>0
        and exists (select 1 from auth.users where id=d.account and deleted_at is null and not is_anonymous
          and (banned_until is null or banned_until < now()))
      order by lower(d.handle),d.account limit 41
    ) u;
    return result;
  end if;
  raise exception 'unknown_operation';
end $$;
revoke all on function tracker_private.sync_project() from public,anon,authenticated;
revoke all on function public.tracker_project_people(uuid,uuid,text,bigint,text,uuid,text) from public,anon;
grant execute on function public.tracker_project_people(uuid,uuid,text,bigint,text,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;

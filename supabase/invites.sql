begin;
create schema if not exists tracker_private;
revoke all on schema tracker_private from public, anon, authenticated;
create table if not exists tracker_private.admins (
  account uuid primary key references auth.users(id) on delete cascade
);
create table if not exists tracker_private.invites (
  digest bytea primary key,
  expires timestamptz not null
);
revoke all on tracker_private.admins, tracker_private.invites from public, anon, authenticated;
alter table tracker_private.admins enable row level security;
alter table tracker_private.invites enable row level security;

-- Bootstrap once from the sole existing account. Never derive privileges from user metadata.
do $$
begin
  if not exists (select from tracker_private.admins) then
    if (select count(*) from auth.users) <> 1 then raise exception 'unique_admin_required'; end if;
    insert into tracker_private.admins select id from auth.users;
  end if;
end $$;

create or replace function public.tracker_invite(operation text)
returns text language plpgsql security definer set search_path = '' as $$
declare code text;
begin
  if not exists (select from tracker_private.admins where account = auth.uid()) then
    if operation = 'check' then return 'no'; end if;
    raise exception 'admin_required' using errcode='42501';
  end if;
  if operation = 'check' then return 'yes'; end if;
  if operation = 'create' then
    code := replace(gen_random_uuid()::text, '-', '');
    insert into tracker_private.invites values (sha256(convert_to(code,'UTF8')), now() + interval '7 days');
    return code;
  end if;
  if operation = 'revoke' then
    delete from tracker_private.invites;
    return 'ok';
  end if;
  raise exception 'unknown_operation';
end $$;
revoke all on function public.tracker_invite(text) from public, anon;
grant execute on function public.tracker_invite(text) to authenticated;

create or replace function tracker_private.register_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare code text := new.raw_user_meta_data->>'tracker_invite';
begin
  if code is null or code !~ '^[0-9a-f]{32}$' or new.email is null or new.encrypted_password is null then
    raise exception 'invitation_required';
  end if;
  delete from tracker_private.invites where digest = sha256(convert_to(code,'UTF8')) and expires > clock_timestamp();
  if not found then raise exception 'invitation_required'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'tracker_invite';
  return new;
end $$;
create or replace function tracker_private.initialize_tracker()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tracker_spaces(owner_id,personal,title,document)
  values(new.id,true,'Mein Tracker',jsonb_build_object('id',gen_random_uuid(),'name','Mein Tracker',
    'version',1,'projects','[]'::jsonb,'tasks','[]'::jsonb,'tags','[]'::jsonb,'filters','[]'::jsonb,
    'templates','[]'::jsonb,'themes','[]'::jsonb,'theme',jsonb_build_object('mode','system')));
  return new;
end $$;
revoke all on function tracker_private.register_user(), tracker_private.initialize_tracker() from public, anon, authenticated;
create or replace trigger tracker_require_invitation before insert on auth.users
for each row execute function tracker_private.register_user();
create or replace trigger tracker_initialize after insert on auth.users
for each row execute function tracker_private.initialize_tracker();
-- Read-only hint for the form. Only register_user can redeem an invitation.
create or replace function public.tracker_invite_valid(candidate text)
returns boolean language sql security definer set search_path = '' as $$
  select exists (select from tracker_private.invites
    where candidate ~ '^[0-9a-f]{32}$'
      and digest = sha256(convert_to(candidate,'UTF8')) and expires > clock_timestamp());
$$;
revoke all on function public.tracker_invite_valid(text) from public;
grant execute on function public.tracker_invite_valid(text) to anon, authenticated;

-- Auth may write the original signup metadata again after inserting the user.
create or replace function tracker_private.strip_invite()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'users' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'tracker_invite';
  else
    new.identity_data := new.identity_data - 'tracker_invite';
  end if;
  return new;
end $$;
revoke all on function tracker_private.strip_invite() from public, anon, authenticated;
create or replace trigger tracker_strip_user_invite before update of raw_user_meta_data on auth.users
for each row when (new.raw_user_meta_data ? 'tracker_invite') execute function tracker_private.strip_invite();
create or replace trigger tracker_strip_identity_invite before insert or update of identity_data on auth.identities
for each row when (new.identity_data ? 'tracker_invite') execute function tracker_private.strip_invite();
commit;

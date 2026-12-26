-- Supabase SQL Editor: einmal im TaskTracker-Projekt ausführen.
-- Öffnet die Registrierung per E-Mail und Passwort für das gesamte Auth-Projekt.
begin;
create schema if not exists tracker_private;
revoke all on schema tracker_private from public, anon, authenticated;

create or replace function tracker_private.initialize_tracker()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tracker_spaces(owner_id,personal,title,document)
  values(new.id,true,'Mein Tracker',jsonb_build_object('id',gen_random_uuid(),'name','Mein Tracker',
    'version',1,'projects','[]'::jsonb,'tasks','[]'::jsonb,'tags','[]'::jsonb,'filters','[]'::jsonb,
    'templates','[]'::jsonb,'themes','[]'::jsonb,'theme',jsonb_build_object('mode','system')));
  return new;
end $$;
revoke all on function tracker_private.initialize_tracker() from public, anon, authenticated;
create or replace trigger tracker_initialize after insert on auth.users
for each row execute function tracker_private.initialize_tracker();

-- Die bisherigen Einladungsfunktionen werden von der App nicht mehr aufgerufen.
drop trigger if exists tracker_require_invitation on auth.users;
commit;

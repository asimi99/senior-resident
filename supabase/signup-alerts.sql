-- Phone alert (ntfy) for every new account, whichever way it signs up (email, Google, Apple, iPhone app).
-- Run once in the Supabase SQL editor. Subscribe to the topic in the ntfy app to get the alerts.
create extension if not exists pg_net with schema extensions;

create or replace function public.sr_notify_signup() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.sr_ntfy('New sign-up', 'Someone signed up with ' || coalesce(new.raw_app_meta_data->>'provider', 'email'), 'tada', 'https://myseniorresident.com/app/hq.html');   -- in alerts.sql, which reads the topic from the vault
  return new;
exception when others then
  return new;   -- an alert problem must never block a sign-up
end $$;

drop trigger if exists sr_notify_signup on auth.users;
create trigger sr_notify_signup after insert on auth.users
  for each row execute function public.sr_notify_signup();

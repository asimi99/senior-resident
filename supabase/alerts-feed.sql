-- Every live-feed item as a phone alert (needs alerts.sql first). Adds: exams saved, free tries without an account,
-- and limit hits. Sign-ups, reports and error tickets are already in alerts.sql. The owner's own accounts are left out.
create or replace function public.sr_is_owner(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select uid is not null and exists (select 1 from auth.users u join public.sr_admins a on lower(a.email) = lower(u.email) where u.id = uid);
$$;

create or replace function public.sr_person(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', '')), ''), 'A student') from auth.users where id = uid;
$$;

-- a new exam saved (only the first save of each exam, not every answer)
create or replace function public.sr_notify_exam() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.sr_is_owner(new.user_id) then return new; end if;
  perform public.sr_ntfy('Exam saved', public.sr_person(new.user_id) || ' saved ' || coalesce(new.data->>'title', 'an exam')
    || ' (' || coalesce(jsonb_array_length(new.data->'qs'), 0) || ' questions)', 'page_facing_up', 'https://myseniorresident.com/app/hq.html');
  return new;
exception when others then return new;
end $$;
drop trigger if exists sr_notify_exam on public.sr_exams;
create trigger sr_notify_exam after insert on public.sr_exams for each row execute function public.sr_notify_exam();

-- free try without an account (first time a device is seen) and limit hits (once per person per day)
create or replace function public.sr_notify_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare where_ text := case when new.surface = 'ext' then 'the extension' else 'the web' end;
begin
  if public.sr_is_owner(new.user_id) then return new; end if;
  if new.user_id is null and new.ok and not exists (select 1 from sr_events e where e.who = new.who and e.ts < new.ts) then
    perform public.sr_ntfy('Free try', 'Someone tried it free on ' || where_ || ' without an account', 'eyes', 'https://myseniorresident.com/app/hq.html');
  elsif coalesce(new.status, 0) = 429 and not exists (select 1 from sr_events e where e.who = new.who and e.status = 429 and e.ts < new.ts and e.ts > now() - interval '1 day') then
    perform public.sr_ntfy('Hit the limit', case when new.user_id is null then 'A visitor without an account used up the free questions on ' || where_
      else public.sr_person(new.user_id) || ' hit the daily limit on ' || where_ end, 'hourglass', 'https://myseniorresident.com/app/hq.html');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists sr_notify_event on public.sr_events;
create trigger sr_notify_event after insert on public.sr_events for each row execute function public.sr_notify_event();

-- the owner's own sign-ins never ping
create or replace function public.sr_notify_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.sr_admins a where lower(a.email) = lower(coalesce(new.email, ''))) then return new; end if;
  perform public.sr_ntfy('New sign-up',
    coalesce(nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), ''), 'Someone')
      || ' signed up with ' || coalesce(new.raw_app_meta_data->>'provider', 'email'),
    'tada', 'https://myseniorresident.com/app/hq.html');
  return new;
exception when others then return new;
end $$;

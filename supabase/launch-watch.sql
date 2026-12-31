-- Rings the owner's phone when something breaks, and says when it works again. Run in the Supabase SQL editor. Safe to run again.
-- Changes no student data and sends nothing to students. Needs alerts.sql, error-tickets.sql, mail.sql and flood-guard.sql first.

-- ---------- 1. Error tickets: one ring an hour for each thing that breaks. The tickets themselves are all kept ----------
create or replace function public.sr_notify_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.meta->>'source', '') = 'error' then
    if public.bump_usage('cap:ring:' || left(coalesce(new.meta->>'feature', 'other'), 30) || ':' || to_char(now(), 'HH24')) > 1 then return new; end if;
    perform public.sr_ntfy('Error ticket', left(coalesce(new.body, ''), 180), 'warning', 'https://myseniorresident.com/app/feedback.html');
  else
    perform public.sr_ntfy('New report (' || coalesce(new.kind, 'feedback') || ')', left(coalesce(new.body, ''), 180), 'speech_balloon', 'https://myseniorresident.com/app/feedback.html');
  end if;
  return new;
exception when others then return new;
end $$;

-- a plan limit, or a video its owner keeps private, is not a fault. An AI service that answers 402 or 403 reaches the student as a 502, and the app opens that ticket
create or replace function public.sr_error_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
declare tag text;
begin
  if new.ok or coalesce(new.status, 0) in (402, 403, 429) or (new.feature = 'video' and new.status in (200, 400, 404)) then return new; end if;
  tag := 'err:' || coalesce(new.feature, 'other') || ':' || to_char(now(), 'YYYYMMDDHH24');
  if exists (select 1 from sr_feedback where meta->>'tag' = tag) then return new; end if;
  insert into sr_feedback (user_id, kind, body, email, meta, status)
  values (new.user_id, 'problem',
    'Automatic ticket: ' || coalesce(new.feature, 'a call') || ' failed with status ' || coalesce(new.status::text, 'unknown')
      || ' on the ' || case when new.surface = 'ext' then 'extension' else 'web app' end
      || case when new.user_id is null then ' (visitor without an account)' else '' end || '.',
    coalesce(new.email, ''),
    jsonb_build_object('auto', true, 'source', 'error', 'tag', tag, 'feature', new.feature, 'status', new.status, 'surface', new.surface, 'model', new.model),
    'open');
  return new;
exception when others then
  return new;   -- a ticket problem must never block logging
end $$;

-- ---------- 2. Every 5 minutes: is each part answering? Two misses in a row ring once, and once more when it is back ----------
create table if not exists public.sr_watch (
  name text primary key, url text not null, want int not null, headers jsonb not null default '{}',
  req bigint, misses int not null default 0, told boolean not null default false, last text
);
alter table public.sr_watch enable row level security;
revoke all on public.sr_watch from anon, authenticated;
-- "want" is what a healthy one answers to a plain visit. The key is the public one from config.js
insert into public.sr_watch (name, url, want, headers) values
  ('The website', 'https://myseniorresident.com/', 200, '{}'),
  ('The web app', 'https://myseniorresident.com/app/', 200, '{}'),
  ('Sign-up and sign-in', 'https://ldvuigiqzloupwpfucfh.supabase.co/auth/v1/health', 200, '{"apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxkdnVpZ2lxemxvdXB3cGZ1Y2ZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4NzAzMDIsImV4cCI6MjExMDQ0NjMwMn0.JRB5LnBEPUc8Z358HwRkua81dM9Yc8-7slXA29zXbzo"}'),
  ('Coach, Anki cards and video slides', 'https://ldvuigiqzloupwpfucfh.supabase.co/functions/v1/resident', 405, '{}'),
  ('Payments (Stripe messages)', 'https://ldvuigiqzloupwpfucfh.supabase.co/functions/v1/sr-stripe', 405, '{}'),
  ('Manage subscription', 'https://ldvuigiqzloupwpfucfh.supabase.co/functions/v1/sr-portal', 401, '{}')
on conflict (name) do update set url = excluded.url, want = excluded.want, headers = excluded.headers;

create or replace function public.sr_watch_run() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare w record; r record; good boolean; why text; n int; bad int; id bigint;
begin
  for w in select * from sr_watch order by name loop
    if w.req is not null then   -- how the visit from 5 minutes ago went
      select x.status_code, x.timed_out, x.error_msg into r from net._http_response x where x.id = w.req;
      good := found and r.status_code = w.want;
      if good then
        if w.told then perform sr_ntfy('Working again', w.name || ' is answering again.', 'white_check_mark', 'https://myseniorresident.com/app/hq.html'); end if;
        update sr_watch set misses = 0, told = false, last = 'ok' where name = w.name;
      else
        why := case when r.status_code is not null then 'status ' || r.status_code when r.timed_out then 'no answer in time' else coalesce(left(r.error_msg, 100), 'no answer') end;
        if w.misses >= 1 and not w.told then
          perform sr_ntfy('Something is down', w.name || ' is not answering (' || why || ').', 'rotating_light', 'https://status.supabase.com');
          update sr_watch set told = true where name = w.name;
        end if;
        update sr_watch set misses = misses + 1, last = why where name = w.name;
      end if;
    end if;
    id := net.http_get(url := w.url, headers := w.headers, timeout_milliseconds := 15000);
    update sr_watch set req = id where name = w.name;
  end loop;

  -- sign-up codes: the last three people who signed up with email never got in. Once a day
  select count(*), count(*) filter (where u.email_confirmed_at is null) into n, bad from (
    select email_confirmed_at from auth.users where raw_app_meta_data->>'provider' = 'email'
      and created_at between now() - interval '24 hours' and now() - interval '20 minutes' order by created_at desc limit 3) u;
  if n = 3 and bad = 3 and bump_usage('cap:watch:codes') = 1 then
    perform sr_ntfy('Sign-up codes may not arrive', 'The last 3 people who signed up with email never entered their code. Check Resend.', 'rotating_light', 'https://resend.com/emails');
  end if;

  -- our own emails go out through Resend too, so a refusal there means the codes are refused as well. Once a day
  select max(x.status_code) into n from sr_email_log l join net._http_response x on x.id = l.req where l.ts > now() - interval '15 minutes' and x.status_code >= 300;
  if n is not null and bump_usage('cap:watch:mail') = 1 then
    perform sr_ntfy('Emails are being refused', 'Resend answered with status ' || n || '. Sign-up codes go through it too.', 'rotating_light', 'https://resend.com/emails');
  end if;
end $$;
revoke all on function public.sr_watch_run() from public, anon, authenticated;

select cron.unschedule('sr-watch') where exists (select 1 from cron.job where jobname = 'sr-watch');
select cron.schedule('sr-watch', '*/5 * * * *', 'select public.sr_watch_run()');
select public.sr_ntfy('Alerts are on', 'This is what a warning about My Senior Resident looks like on your phone.', 'bell', 'https://myseniorresident.com/app/hq.html');

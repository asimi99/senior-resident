-- Usage tracking: one row per AI call (who, which feature, tokens, estimated cost, when).
-- Never stores question text or replies. Run once in the Supabase SQL editor.

create table if not exists public.sr_events (
  id bigserial primary key,
  ts timestamptz not null default now(),
  user_id uuid,
  email text,
  name text,
  plan text,
  who text,                 -- 'u:<id>' signed in, 'g:<hash>' signed out (scrambled network address)
  feature text,             -- coach, attending, followup, exam_read, exam_answers, exam_explain, anki, occlusion, help, plan, other
  surface text,             -- ext (Chrome side panel) or web
  model text,
  tin int default 0,        -- input tokens
  tout int default 0,       -- output tokens
  cost numeric(10,5) default 0,   -- estimated US dollars
  images int default 0,
  ok boolean default true,  -- false when the request was refused (daily limit) or failed
  status int
);
create index if not exists sr_events_ts on public.sr_events (ts desc);
create index if not exists sr_events_user on public.sr_events (user_id, ts desc);
alter table public.sr_events enable row level security;

-- Who may open the admin dashboard. Add your own email in a separate step (see the README).
create table if not exists public.sr_admins (email text primary key);
alter table public.sr_admins enable row level security;

create or replace function public.sr_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sr_admins a where lower(a.email) = lower(coalesce(auth.jwt()->>'email', '')));
$$;

drop policy if exists "admins read events" on public.sr_events;
create policy "admins read events" on public.sr_events for select using (public.sr_is_admin());
drop policy if exists "admins read admins" on public.sr_admins;
create policy "admins read admins" on public.sr_admins for select using (public.sr_is_admin());
do $$ begin
  if to_regclass('public.sr_feedback') is not null then
    execute 'drop policy if exists "admins read feedback" on public.sr_feedback';
    execute 'create policy "admins read feedback" on public.sr_feedback for select using (public.sr_is_admin())';
  end if;
end $$;

-- Every account, for the dashboard (admins only)
create or replace function public.sr_admin_users()
returns table (id uuid, email text, name text, provider text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.sr_is_admin() then return; end if;
  return query select u.id, u.email::text,
    coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')::text,
    coalesce(u.raw_app_meta_data->>'provider', 'email')::text, u.created_at, u.last_sign_in_at
  from auth.users u order by u.created_at desc;
end $$;
grant execute on function public.sr_admin_users() to authenticated;

-- Morning phone alert with yesterday's numbers (7 am Winnipeg time)
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create or replace function public.sr_daily_digest() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  d0 timestamptz := date_trunc('day', now() at time zone 'America/Winnipeg' - interval '1 day') at time zone 'America/Winnipeg';
  d1 timestamptz := d0 + interval '1 day';
  spend numeric; calls int; people int; top text; signups int; limits int;
begin
  select coalesce(sum(cost),0), count(*), count(distinct who) into spend, calls, people from sr_events where ts >= d0 and ts < d1 and ok;
  select count(*) into limits from sr_events where ts >= d0 and ts < d1 and not ok and status = 429;
  select coalesce(email, 'signed out') || ' $' || to_char(sum(cost), 'FM990.00') into top
    from sr_events where ts >= d0 and ts < d1 group by who, email order by sum(cost) desc limit 1;
  select count(*) into signups from auth.users where created_at >= d0 and created_at < d1;
  perform net.http_post(url := 'https://ntfy.sh',
    body := jsonb_build_object('topic', 'msr-1ea63d48e6dfab0969d5', 'title', 'Yesterday on My Senior Resident', 'tags', jsonb_build_array('bar_chart'),
      'message', '$' || to_char(spend, 'FM990.00') || ' spent, ' || people || ' people, ' || calls || ' AI calls, ' || signups || ' new sign-ups, ' || limits || ' hit the daily limit. Top: ' || coalesce(top, 'nobody'),
      'click', 'https://myseniorresident.com/app/admin.html'),
    headers := '{"Content-Type": "application/json"}'::jsonb);
end $$;
select cron.unschedule('sr-daily-digest') where exists (select 1 from cron.job where jobname = 'sr-daily-digest');
select cron.schedule('sr-daily-digest', '0 13 * * *', 'select public.sr_daily_digest()');

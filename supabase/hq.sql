-- Admin HQ: one live page with accounts, usage, feedback, exams, versions and the to-do lists.
-- Admin-only reads. Nothing here touches student data except to read it.

-- to-do lists, editable from the HQ page
create table if not exists public.sr_admin_todo (
  id bigint generated always as identity primary key,
  list text not null default 'running',
  text text not null default '',
  done boolean not null default false,
  pos double precision not null default 0,
  ts timestamptz not null default now(),
  done_at timestamptz
);
alter table public.sr_admin_todo enable row level security;
drop policy if exists "admins todo" on public.sr_admin_todo;
create policy "admins todo" on public.sr_admin_todo for all using (public.sr_is_admin()) with check (public.sr_is_admin());

insert into public.sr_admin_todo (list, text, pos)
select * from (values
  ('beta', 'Finish the exam reader test: wipe and re-upload every form until zero errors', 1),
  ('beta', 'Turn on Sign in with Apple in Supabase (Services ID, Team ID, Key ID, key file)', 2),
  ('beta', 'Drop one full-size exam PDF pair to test the uncompressed upload path', 3),
  ('running', 'Exam queue counts as busy so an app update never reloads a tab mid-read', 1),
  ('running', 'Close the "why the others are wrong" section by default', 2),
  ('running', 'Server-side cap on exams per account', 3),
  ('running', 'Step 2 forms with several blocks', 4)
) v(list, text, pos)
where not exists (select 1 from public.sr_admin_todo);

-- plans, for the accounts table
drop policy if exists "admins read profiles" on public.sr_profiles;
create policy "admins read profiles" on public.sr_profiles for select using (public.sr_is_admin());

-- live updates: new usage, reports, exams and to-dos are pushed to the open HQ page
do $$
declare t text;
begin
  foreach t in array array['sr_events','sr_feedback','sr_exams','sr_admin_todo'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- a short summary of every saved exam, worked out in the database so the page stays light
create or replace function public.sr_admin_exams()
returns table (user_id uuid, id text, updated_at timestamptz, title text, n int, expect int, missing int, answered int, red int, yellow int, attempts int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sr_is_admin() then return; end if;
  return query select e.user_id, e.id, e.updated_at, coalesce(e.data->>'title', e.id),
    coalesce(jsonb_array_length(e.data->'qs'), 0),
    coalesce((e.data->>'expect')::int, 0),
    coalesce(jsonb_array_length(e.data->'missing'), 0),
    (select count(*)::int from jsonb_array_elements(coalesce(e.data->'qs', '[]'::jsonb)) q where coalesce(q->>'ans', '') <> ''),
    (select count(*)::int from jsonb_array_elements(coalesce(e.data->'qs', '[]'::jsonb)) q where q->>'flag' = 'r'),
    (select count(*)::int from jsonb_array_elements(coalesce(e.data->'qs', '[]'::jsonb)) q where q->>'flag' = 'y'),
    coalesce(jsonb_array_length(e.data->'attempts'), 0)
  from public.sr_exams e order by e.updated_at desc;
end $$;
grant execute on function public.sr_admin_exams() to authenticated;

-- usage totals worked out in the database (the usage log is tens of thousands of rows a month)
create or replace function public.sr_admin_summary(days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => days); tz text := 'America/Winnipeg'; today date := (now() at time zone tz)::date; out jsonb;
begin
  if not public.sr_is_admin() then return null; end if;
  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(u) from (
      select user_id as id, sum(cost) filter (where ok) as cost, count(*) filter (where ok) as calls,
        count(*) filter (where ok and feature = 'coach') as q, count(*) filter (where ok and feature = 'exam_read') as reads,
        count(*) filter (where not ok) as fails, count(*) filter (where not ok and status = 429) as limits,
        sum(cost) filter (where ok and (ts at time zone tz)::date = today) as today, max(ts) as last
      from sr_events where ts >= since and user_id is not null group by user_id) u), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(d) from (
      select (ts at time zone tz)::date as day, sum(cost) filter (where ok) as cost, count(distinct who) filter (where ok) as people, count(*) filter (where ok) as calls
      from sr_events where ts >= since group by 1 order by 1) d), '[]'::jsonb),
    'feats', coalesce((select jsonb_agg(f) from (
      select feature, count(*) as n, sum(cost) as cost from sr_events where ts >= since and ok group by feature order by 2 desc) f), '[]'::jsonb),
    'today', (select jsonb_build_object('cost', coalesce(sum(cost), 0), 'people', count(distinct who)) from sr_events where ok and ts >= now() - interval '2 days' and (ts at time zone tz)::date = today),
    'week_active', (select count(distinct user_id) from sr_events where ts >= now() - interval '7 days' and user_id is not null),
    'spend', (select coalesce(sum(cost), 0) from sr_events where ok and ts >= since),
    'fails24', coalesce((select jsonb_agg(x) from (select ts, user_id, email, feature, status from sr_events where not ok and ts >= now() - interval '1 day' order by ts desc limit 40) x), '[]'::jsonb),
    'fails24n', (select count(*) from sr_events where not ok and ts >= now() - interval '1 day')
  ) into out;
  return out;
end $$;
grant execute on function public.sr_admin_summary(int) to authenticated;
create index if not exists sr_events_ts on public.sr_events (ts);

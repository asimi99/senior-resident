-- Usage analytics: page views, clicks, first clicks, time on page, device type. No names, emails or question text.
create table if not exists public.sr_hits (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  vid text not null default '' check (char_length(vid) <= 20),
  sid text not null default '' check (char_length(sid) <= 20),
  surface text not null default 'site' check (surface in ('site','app','ext')),
  page text not null default '' check (char_length(page) <= 80),
  ev text not null default '' check (char_length(ev) <= 30),
  target text not null default '' check (char_length(target) <= 80),
  ref text not null default '' check (char_length(ref) <= 80),
  utm text not null default '' check (char_length(utm) <= 60),
  dev text not null default '' check (char_length(dev) <= 10),
  br text not null default '' check (char_length(br) <= 10),
  os text not null default '' check (char_length(os) <= 10),
  w int, secs int, scroll int,
  signed boolean not null default false,
  fresh boolean not null default false,
  meta jsonb
);
create index if not exists sr_hits_ts on public.sr_hits (ts);
alter table public.sr_hits enable row level security;
drop policy if exists "anyone logs hits" on public.sr_hits;
create policy "anyone logs hits" on public.sr_hits for insert to anon, authenticated with check (true);
drop policy if exists "admins read hits" on public.sr_hits;
create policy "admins read hits" on public.sr_hits for select using (public.sr_is_admin());

create or replace function public.sr_admin_traffic(days int default 7)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => days); tz text := 'America/Winnipeg'; out jsonb;
begin
  if not public.sr_is_admin() then return null; end if;
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(d order by d.day) from (select (ts at time zone tz)::date as day,
        count(distinct vid) filter (where surface = 'site') as site, count(distinct vid) filter (where surface = 'app') as app,
        count(distinct vid) filter (where surface = 'ext') as ext, count(*) filter (where ev = 'view') as views
      from sr_hits where ts >= since group by 1) d), '[]'::jsonb),
    'totals', (select jsonb_build_object('visitors', count(distinct vid), 'sessions', count(distinct sid), 'views', count(*) filter (where ev = 'view'),
        'clicks', count(*) filter (where ev = 'click'), 'new', count(distinct vid) filter (where fresh), 'today', count(distinct vid) filter (where (ts at time zone tz)::date = (now() at time zone tz)::date),
        'live', count(distinct vid) filter (where ts >= now() - interval '5 minutes'), 'errors', count(*) filter (where ev = 'jserr'))
      from sr_hits where ts >= since),
    'surfaces', coalesce((select jsonb_agg(s) from (select surface, count(distinct vid) as visitors, count(*) filter (where ev = 'view') as views from sr_hits where ts >= since group by 1 order by 2 desc) s), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(p) from (select surface, page, count(*) as views, count(distinct vid) as visitors,
        round(avg(secs) filter (where ev = 'leave' and secs > 0)) as secs, round(avg(scroll) filter (where ev = 'leave' and scroll > 0)) as scroll
      from sr_hits where ts >= since and ev in ('view','leave') group by 1, 2 order by 3 desc limit 25) p), '[]'::jsonb),
    'first', coalesce((select jsonb_agg(f) from (select surface, page, target, count(*) as n, round(avg(secs)) as secs from sr_hits where ts >= since and ev = 'first_click' group by 1, 2, 3 order by 4 desc limit 25) f), '[]'::jsonb),
    'clicks', coalesce((select jsonb_agg(c) from (select surface, target, count(*) as n, count(distinct vid) as people from sr_hits where ts >= since and ev = 'click' group by 1, 2 order by 3 desc limit 40) c), '[]'::jsonb),
    'refs', coalesce((select jsonb_agg(r) from (select coalesce(nullif(utm, ''), nullif(ref, ''), 'direct') as source, count(distinct vid) as visitors from sr_hits where ts >= since and ev = 'view' group by 1 order by 2 desc limit 15) r), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(x) from (select dev, os, br, count(distinct vid) as visitors from sr_hits where ts >= since group by 1, 2, 3 order by 4 desc limit 12) x), '[]'::jsonb),
    'funnel', (select jsonb_build_object('site', count(distinct vid) filter (where surface = 'site'), 'clicked', count(distinct vid) filter (where surface = 'site' and ev = 'click'),
        'app', count(distinct vid) filter (where surface in ('app','ext')), 'signed', count(distinct vid) filter (where signed)) from sr_hits where ts >= since),
    'errors', coalesce((select jsonb_agg(e) from (select surface, target, meta->>'src' as src, count(*) as n, max(ts) as last from sr_hits where ts >= since and ev = 'jserr' group by 1, 2, 3 order by 4 desc limit 10) e), '[]'::jsonb)
  ) into out;
  return out;
end $$;
grant execute on function public.sr_admin_traffic(int) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sr_hits') then
    execute 'alter publication supabase_realtime add table public.sr_hits';
  end if;
end $$;

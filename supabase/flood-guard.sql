-- Stops one visitor from filling the database, using up the day's emails or ringing the owner's phone all night,
-- and keeps a nightly copy of what students would miss. Run in the Supabase SQL editor. Safe to run again. Changes no student data.
-- Needs add-usage.sql, senior-resident.sql, traffic.sql, exams.sql, student-work.sql, send-link.sql and alerts.sql first.

-- ---------- 1. Reports: an outsider writes the report and nothing else ----------
-- Status, notes and the first read belong to the owner. Before this, a visitor could fill them in too.
revoke insert, update, delete, truncate on public.sr_feedback from anon, authenticated;
grant insert (user_id, kind, body, email, meta) on public.sr_feedback to anon, authenticated;
grant update on public.sr_feedback to authenticated;   -- the owner's portal. Row level security lets only an admin through
-- tables and rights nothing uses
do $$ declare t text; begin
  foreach t in array array['exam_history', 'profiles'] loop
    if to_regclass('public.' || t) is not null then execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t); end if;
  end loop;
end $$;

-- ---------- 2. Daily ceilings ----------
-- who is calling: the network address as Cloudflare saw it, scrambled. Null when it is not a web call (the database itself, the SQL editor)
create or replace function public.sr_net() returns text
language plpgsql stable set search_path = public as $$
declare ip text;
begin
  ip := nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip';
  return case when ip is null or ip = '' then null else left(md5('sr-net:' || ip), 20) end;
exception when others then return null;
end $$;
revoke all on function public.sr_net() from public, anon, authenticated;

-- adds to today's count and refuses past the most. A refused write is undone, count included
create or replace function public.sr_cap(k text, by int, most int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.add_usage('cap:' || k, by, (now() at time zone 'America/Winnipeg')::date) > most then
    raise exception 'too many today' using errcode = '54000';
  end if;
end $$;
revoke all on function public.sr_cap(text, int, int) from public, anon, authenticated;

-- one count per batch, not per row. TG_ARGV: name, most a day from one network, most a day from everyone
create or replace function public.sr_cap_batch() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; net text := public.sr_net();
begin
  if coalesce(current_setting('request.headers', true), '') = '' then return null; end if;   -- the database's own rows (automatic tickets) are never held back
  select count(*) into n from added;
  if n = 0 then return null; end if;
  if net is not null then perform public.sr_cap(tg_argv[0] || ':' || net, n, tg_argv[1]::int); end if;
  perform public.sr_cap(tg_argv[0], n, tg_argv[2]::int);
  return null;
end $$;
revoke all on function public.sr_cap_batch() from public, anon, authenticated;

-- the busiest day so far had 2,462 page signals from everyone. A campus shares one address, so the network number is high
drop trigger if exists sr_cap_hits on public.sr_hits;
create trigger sr_cap_hits after insert on public.sr_hits referencing new table as added for each statement execute function public.sr_cap_batch('hits', '20000', '60000');
drop trigger if exists sr_cap_feedback on public.sr_feedback;
create trigger sr_cap_feedback after insert on public.sr_feedback referencing new table as added for each statement execute function public.sr_cap_batch('fb', '100', '1000');
-- "Send to my computer": every one is an email to an address somebody typed, out of the same daily allowance as sign-up codes
drop trigger if exists sr_cap_links on public.sr_link_requests;
create trigger sr_cap_links after insert on public.sr_link_requests referencing new table as added for each statement execute function public.sr_cap_batch('link', '10', '40');

-- how big one row may be. NOT VALID: rows already there are left alone
alter table public.sr_hits drop constraint if exists sr_hits_meta_size;
alter table public.sr_hits add constraint sr_hits_meta_size check (meta is null or octet_length(meta::text) <= 8000) not valid;
alter table public.sr_feedback drop constraint if exists sr_feedback_meta_size;
alter table public.sr_feedback add constraint sr_feedback_meta_size check (octet_length(meta::text) <= 20000) not valid;

-- ---------- 3. What one account may keep ----------
-- TG_ARGV: most rows, most megabytes as stored. The most any student has is 9 exams and 1 MB each
create or replace function public.sr_cap_account() returns trigger
language plpgsql security definer set search_path = public as $$
declare n bigint; b bigint;
begin
  execute format('select count(*), coalesce(sum(pg_column_size(data)), 0) from public.%I where user_id = $1', tg_table_name) into n, b using new.user_id;
  if n > tg_argv[0]::int or b > tg_argv[1]::bigint * 1048576 then raise exception 'account is full' using errcode = '54000'; end if;
  return null;
end $$;
revoke all on function public.sr_cap_account() from public, anon, authenticated;
drop trigger if exists sr_cap_exams on public.sr_exams;
create trigger sr_cap_exams after insert or update on public.sr_exams for each row execute function public.sr_cap_account('150', '60');
drop trigger if exists sr_cap_work on public.sr_work;
create trigger sr_cap_work after insert or update on public.sr_work for each row execute function public.sr_cap_account('1000', '30');

-- small logs a signed-in student writes: a day's worth per account
create or replace function public.sr_cap_mine() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then perform public.sr_cap(tg_argv[0] || ':' || auth.uid(), 1, tg_argv[1]::int); end if;
  return null;
end $$;
revoke all on function public.sr_cap_mine() from public, anon, authenticated;
do $$ begin
  if to_regclass('public.stemcoach_history') is not null then
    drop trigger if exists sr_cap_history on public.stemcoach_history;
    create trigger sr_cap_history after insert on public.stemcoach_history for each row execute function public.sr_cap_mine('hist', '400');
    alter table public.stemcoach_history drop constraint if exists stemcoach_history_title_size;
    alter table public.stemcoach_history add constraint stemcoach_history_title_size check (char_length(title) <= 2000) not valid;
  end if;
end $$;
drop trigger if exists sr_cap_waitlist on public.sr_waitlist;
create trigger sr_cap_waitlist after insert on public.sr_waitlist for each row execute function public.sr_cap_mine('wait', '5');
alter table public.sr_waitlist drop constraint if exists sr_waitlist_size;
alter table public.sr_waitlist add constraint sr_waitlist_size check (char_length(email) <= 320 and char_length(period) <= 40) not valid;

-- refused calls (one tab once sent 39,075) stop being written down past 5,000 a day. Real answers and their cost are always logged
create or replace function public.sr_cap_refused() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.ok, true) then return new; end if;
  if public.bump_usage('cap:refused') > 5000 then return null; end if;
  return new;
exception when others then return new;
end $$;
revoke all on function public.sr_cap_refused() from public, anon, authenticated;
drop trigger if exists sr_cap_refused on public.sr_events;
create trigger sr_cap_refused before insert on public.sr_events for each row execute function public.sr_cap_refused();

-- ---------- 4. Phone alerts: at most 60 a day of each kind, so a flood of one never hides another ----------
create or replace function public.sr_ntfy(title text, msg text, tag text, click text) returns void
language plpgsql security definer set search_path = public, extensions, vault as $$
declare t text;
begin
  select decrypted_secret into t from vault.decrypted_secrets where name = 'ntfy_topic' limit 1;
  if t is null then return; end if;
  if public.bump_usage('cap:ntfy:' || left(title, 60)) > 60 then return; end if;
  perform net.http_post(url := 'https://ntfy.sh',
    body := jsonb_build_object('topic', t, 'title', title, 'message', msg, 'tags', jsonb_build_array(tag), 'priority', 4, 'click', click),
    headers := '{"Content-Type": "application/json"}'::jsonb);
exception when others then null;
end $$;
revoke all on function public.sr_ntfy(text, text, text, text) from public, anon, authenticated;

-- ---------- 5. A copy every night, kept 7 nights ----------
-- For undoing a bad change: one table, or one student's rows. It sits in the same database, so it does not cover losing the project. Supabase's own backups do.
-- The website cannot reach this schema. Someone who deletes their account is taken out of the copies too.
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create or replace function public.sr_backup() returns void
language plpgsql security definer set search_path = public as $$
declare t text; d text := to_char((now() at time zone 'America/Winnipeg')::date, 'YYYYMMDD'); r record;
begin
  foreach t in array array['sr_profiles', 'sr_trial_cards', 'sr_codes', 'sr_creators', 'sr_creator_uses', 'sr_creator_sales', 'sr_admins', 'sr_exams', 'sr_work', 'stemcoach_history', 'sr_feedback', 'sr_notices', 'sr_waitlist', 'sr_bill', 'sr_admin_todo', 'sr_email_log', 'usage'] loop
    continue when to_regclass('public.' || t) is null;
    execute format('drop table if exists backup.%I', t || '_' || d);
    execute format('create table backup.%I as select * from public.%I', t || '_' || d, t);
    execute format('alter table backup.%I enable row level security', t || '_' || d);
  end loop;
  -- seven nights are kept, and exams, by far the biggest, two
  for r in select c.relname from pg_class c where c.relnamespace = 'backup'::regnamespace and c.relkind = 'r' and c.relname ~ '_\d{8}$'
      and to_date(right(c.relname, 8), 'YYYYMMDD') <= to_date(d, 'YYYYMMDD') - case when c.relname like 'sr\_exams\_%' then 2 else 7 end loop
    execute format('drop table backup.%I', r.relname);
  end loop;
end $$;
revoke all on function public.sr_backup() from public, anon, authenticated;

create or replace function public.sr_backup_forget() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select c.relname, a.attname from pg_class c join pg_attribute a on a.attrelid = c.oid and not a.attisdropped
      where c.relnamespace = 'backup'::regnamespace and c.relkind = 'r' and a.attname in ('user_id', 'used_by', 'to_email', 'email') loop
    if r.attname in ('user_id', 'used_by') then
      if r.relname ~ '^sr_(trial_cards|codes|feedback)_' then execute format('update backup.%I set %I = null where %I = $1', r.relname, r.attname, r.attname) using old.id;   -- kept without the person, as in the live tables
      else execute format('delete from backup.%I where %I = $1', r.relname, r.attname) using old.id; end if;
    elsif old.email is not null and r.relname ~ '^sr_feedback_' then execute format('update backup.%I set email = '''' where lower(email) = lower($1)', r.relname) using old.email;
    elsif old.email is not null and r.relname ~ '^sr_email_log_' then execute format('delete from backup.%I where lower(to_email) = lower($1)', r.relname) using old.email;
    end if;
  end loop;
  return old;
end $$;
revoke all on function public.sr_backup_forget() from public, anon, authenticated;
drop trigger if exists sr_backup_forget on auth.users;
create trigger sr_backup_forget after delete on auth.users for each row execute function public.sr_backup_forget();

create extension if not exists pg_cron;
select cron.unschedule('sr-backup') where exists (select 1 from cron.job where jobname = 'sr-backup');
select cron.schedule('sr-backup', '0 9 * * *', 'select public.sr_backup()');   -- 3 am Winnipeg time
select public.sr_backup();   -- the first one now

-- To put things back (change the date). One student's exams:
--   insert into public.sr_exams select * from backup.sr_exams_20270105 where user_id = '<id>' on conflict (user_id, id) do update set data = excluded.data, updated_at = excluded.updated_at;
-- Every plan:
--   insert into public.sr_profiles select * from backup.sr_profiles_20270105 on conflict (user_id) do update set plan = excluded.plan, stripe_customer = excluded.stripe_customer, stripe_sub = excluded.stripe_sub, current_period_end = excluded.current_period_end, updated_at = excluded.updated_at;

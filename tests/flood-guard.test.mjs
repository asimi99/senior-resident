// Runs supabase/flood-guard.sql in a throwaway Postgres and attacks it the way an outsider would. Skipped where Postgres is not installed.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const bin = ['/usr/lib/postgresql/17/bin', '/usr/lib/postgresql/16/bin'].find(p => fs.existsSync(p + '/initdb'));
const sqlFile = n => fs.readFileSync(new URL('../supabase/' + n, import.meta.url), 'utf8');
const U = '11111111-1111-4111-8111-111111111111', V = '22222222-2222-4222-8222-222222222222';
let dir; const root = process.getuid?.() === 0, PORT = '54999';
const run = (cmd, args) => root ? execFileSync('runuser', ['-u', 'postgres', '--', cmd, ...args], { stdio: 'pipe', cwd: '/tmp' }) : execFileSync(cmd, args, { stdio: 'pipe' });
function sql(q) { const r = spawnSync('psql', ['-h', dir, '-p', PORT, '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q, encoding: 'utf8', maxBuffer: 1e8 }); return { ok: r.status === 0, out: r.stdout.trim(), err: r.stderr }; }
const must = q => { const r = sql(q); assert.ok(r.ok, r.err); return r.out; };
// a web call: a role, a network address and maybe a signed-in student
const as = (role, ip, uid, q) => sql(`begin; set local role ${role}; select set_config('request.headers', '{"cf-connecting-ip":"${ip}"}', true), set_config('request.uid', '${uid || ''}', true); ${q}; commit;`);

before(() => {
  if (!bin) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srpg-')); fs.chmodSync(dir, 0o777);
  run(bin + '/initdb', ['-D', dir + '/d', '-U', 'postgres', '-A', 'trust']);
  run(bin + '/pg_ctl', ['-D', dir + '/d', '-o', `-k ${dir} -p ${PORT} -c listen_addresses=`, '-w', '-l', dir + '/log', 'start']);
  must(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema vault; create schema net; create schema cron; create schema extensions;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, email_confirmed_at timestamptz, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    grant usage on schema public, auth to anon, authenticated;
    create table vault.decrypted_secrets (name text, decrypted_secret text); insert into vault.decrypted_secrets values ('ntfy_topic', 't');
    create table net.sent (at timestamptz default now(), body jsonb); create table net._http_response (id bigint, status_code int, timed_out boolean, error_msg text); create sequence net.ids;
    create function net.http_get(url text, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ select nextval('net.ids') $$;
    create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ insert into net.sent (body) values (body); select 1::bigint $$;
    create table cron.job (jobname text, schedule text, command text);
    create function cron.unschedule(j text) returns boolean language sql as $$ delete from cron.job where jobname = j; select true $$;
    create function cron.schedule(j text, s text, c text) returns bigint language sql as $$ insert into cron.job values (j, s, c); select 1::bigint $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users (id, email) values ('${U}', 'a@x.com'), ('${V}', 'b@x.com');`);
  const clean = s => s.replace(/create extension[^;]*;/g, '').replace(/do \$\$ begin\s+if not exists \(select 1 from pg_publication_tables[\s\S]*?end \$\$;/g, '');
  must(clean(sqlFile('senior-resident.sql')));
  must(`create table public.sr_admins (email text primary key); create function public.sr_is_admin() returns boolean language sql stable security definer as $$ select coalesce(auth.uid() = '${V}', false) $$;
    create table public.sr_events (id bigserial primary key, ts timestamptz default now(), user_id uuid, ok boolean default true, status int, feature text, surface text, email text, model text);
    create table public.sr_email_log (id bigint generated always as identity, ts timestamptz default now(), req bigint);
    create table public.sr_link_requests (h text not null, at timestamptz not null default now());
    create table public.stemcoach_history (id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, title text, tries int, ts timestamptz default now());
    create table public.profiles (user_id uuid, username text);
    alter table public.stemcoach_history enable row level security; create policy i on public.stemcoach_history for insert to authenticated with check (user_id = auth.uid());`);
  must(clean(sqlFile('traffic.sql'))); must(clean(sqlFile('exams.sql'))); must(clean(sqlFile('student-work.sql'))); must(clean(sqlFile('feedback-portal.sql')));
  must(clean(sqlFile('flood-guard.sql'))); must(clean(sqlFile('flood-guard.sql')));   // twice: safe to run again
  must(clean(sqlFile('error-tickets.sql'))); must(clean(sqlFile('launch-watch.sql'))); must(clean(sqlFile('launch-watch.sql')));
  must('create trigger sr_notify_feedback after insert on public.sr_feedback for each row execute function public.sr_notify_feedback()');
});
after(() => { if (dir) { try { run(bin + '/pg_ctl', ['-D', dir + '/d', '-m', 'immediate', 'stop']); } catch { /* gone */ } fs.rmSync(dir, { recursive: true, force: true }); } });
const it = (n, f) => test(n, { skip: !bin && 'Postgres is not installed here' }, f);

it('a visitor can send a report, but not set its status, notes or first read', () => {
  assert.ok(as('anon', '1.1.1.1', '', `insert into sr_feedback (kind, body, email, meta) values ('idea', 'hi', '', '{}')`).ok);
  for (const c of [`(kind, body, status) values ('idea', 'x', '<b>')`, `(kind, body, triage) values ('idea', 'x', '{}')`, `(kind, body, admin_note) values ('idea', 'x', 'y')`])
    assert.match(as('anon', '1.1.1.1', '', 'insert into sr_feedback ' + c).err, /permission denied/);
  assert.ok(as('authenticated', '1.1.1.1', U, `insert into sr_feedback (kind, body, email, meta) values ('error', 'hi', 'a@x.com', '{"v":1}')`).ok);
  as('authenticated', '1.1.1.1', U, `update sr_feedback set status = 'fixed'`); assert.equal(must(`select count(*) from sr_feedback where status = 'fixed'`), '0');
  assert.ok(as('authenticated', '1.1.1.1', V, `update sr_feedback set status = 'looking' where true`).ok); assert.equal(must(`select count(*) from sr_feedback where status = 'looking'`), '2');   // the owner still can
});
it('page signals: a normal batch goes in, a flood from one network stops, others carry on', () => {
  const batch = n => `insert into sr_hits (vid, ev) select 'v', 'click' from generate_series(1, ${n})`;
  assert.ok(as('anon', '2.2.2.2', '', batch(15)).ok);
  assert.ok(as('anon', '2.2.2.2', '', batch(19985)).ok);
  assert.match(as('anon', '2.2.2.2', '', batch(1)).err, /too many today/);
  assert.ok(as('anon', '3.3.3.3', '', batch(15)).ok);
  assert.equal(must('select count(*) from sr_hits'), '20015');
  assert.match(as('anon', '3.3.3.3', '', `insert into sr_hits (ev, meta) values ('x', jsonb_build_object('a', repeat('x', 9000)))`).err, /meta_size/);
  as('anon', '4.4.4.4', '', batch(20000)); as('anon', '5.5.5.5', '', batch(19980));
  assert.match(as('anon', '6.6.6.6', '', batch(100)).err, /too many today/);   // everyone together
});
it('emails to typed addresses: 10 a day from one network, 40 from everyone', () => {
  let ok = 0; for (let i = 0; i < 60; i++) if (sql(`begin; select set_config('request.headers', '{"cf-connecting-ip":"9.9.9.${i % 5}"}', true); insert into sr_link_requests (h) values ('${i}'); commit;`).ok) ok++;
  assert.equal(ok, 40);
  assert.ok(sql(`insert into sr_link_requests (h) values ('own')`).ok);
});
it('one account cannot fill the database, and saving the same exam again still works', () => {
  assert.ok(as('authenticated', '1.1.1.1', U, `insert into sr_exams (user_id, id, data) select '${U}', 'e' || g, '{"title":"T"}' from generate_series(1, 150) g`).ok);
  assert.match(as('authenticated', '1.1.1.1', U, `insert into sr_exams (user_id, id, data) values ('${U}', 'one-more', '{}')`).err, /account is full/);
  assert.ok(as('authenticated', '1.1.1.1', U, `insert into sr_exams (user_id, id, data) values ('${U}', 'e1', '{"title":"New"}') on conflict (user_id, id) do update set data = excluded.data`).ok);
  assert.ok(as('authenticated', '1.1.1.1', U, `insert into sr_work (id, data) values ('stats', '{"n":1}')`).ok);
  let i = 0; for (; i < 60; i++) if (!as('authenticated', '1.1.1.1', U, `insert into sr_work (id, data) select 'v${i}', jsonb_build_object('a', (select string_agg(md5(random()::text), '') from generate_series(1, 50000)))`).ok) break;
  assert.ok(i > 10 && i < 40, 'stopped after ' + i);
});
it('refused calls stop being logged past 5,000 a day, real ones never do', () => {
  must(`insert into sr_events (ok, status) select false, 429 from generate_series(1, 5200)`); must(`insert into sr_events (ok, status) values (true, 200)`);
  assert.equal(must(`select count(*) filter (where not ok) || ' ' || count(*) filter (where ok) from sr_events`), '5000 1');
});
it('phone alerts: 60 a day of a kind, the other kinds still ring', () => {
  must(`truncate net.sent; select public.sr_ntfy('Popup shown', 'x', 'bell', '') from generate_series(1, 100); select public.sr_ntfy('New sign-up', 'x', 'tada', '')`);
  assert.equal(must(`select count(*) filter (where body->>'title' = 'Popup shown') || ' ' || count(*) filter (where body->>'title' = 'New sign-up') from net.sent`), '60 1');
});
it('the nightly copy brings back wiped exams and plans, the site cannot read it, and a deleted account leaves it', () => {
  must(`insert into sr_profiles (user_id, plan, stripe_customer) values ('${U}', 'pro', 'cus_1'), ('${V}', 'chief', 'cus_2'); insert into sr_exams (user_id, id, data) values ('${V}', 'k', '{"title":"Keep"}'); select public.sr_backup()`);
  const d = must(`select to_char((now() at time zone 'America/Winnipeg')::date, 'YYYYMMDD')`), was = must('select count(*), md5(string_agg(data::text, id order by user_id, id)) from sr_exams'), plans = must('select string_agg(user_id || plan || stripe_customer, $$,$$ order by user_id) from sr_profiles');
  must('delete from sr_exams; delete from sr_profiles');
  const back = sqlFile('flood-guard.sql').split('\n').filter(l => /^--   insert into/.test(l)).map(l => l.replace(/^--\s+/, '').replace(/_20270105/g, '_' + d).replace(" where user_id = '<id>'", ' where true'));
  assert.equal(back.length, 2); back.forEach(must);
  assert.equal(must('select count(*), md5(string_agg(data::text, id order by user_id, id)) from sr_exams'), was);
  assert.equal(must('select string_agg(user_id || plan || stripe_customer, $$,$$ order by user_id) from sr_profiles'), plans);
  for (const r of ['anon', 'authenticated']) assert.match(as(r, '1.1.1.1', U, `select * from backup.sr_profiles_${d}`).err, /permission denied/);
  for (const f of ['sr_backup()', `sr_cap('x', 1, 1)`, 'sr_net()']) assert.match(as('authenticated', '1.1.1.1', U, 'select public.' + f).err, /permission denied/);
  must(`create table backup.sr_work_20200101 (user_id uuid); select public.sr_backup()`); assert.equal(must(`select to_regclass('backup.sr_work_20200101') is null`), 't');
  must(`delete from auth.users where id = '${U}'`);
  assert.equal(must(`select (select count(*) from backup.sr_exams_${d} where user_id = '${U}') + (select count(*) from backup.sr_profiles_${d} where user_id = '${U}') + (select count(*) from backup.sr_work_${d} where user_id = '${U}')`), '0');
  assert.equal(must(`select count(*) from backup.sr_exams_${d}`), '1');
});

const rang = () => must(`select coalesce(string_agg(body->>'title', ',' order by at), '') from net.sent`);
it('something down rings once after two misses, and once when it is back', () => {
  const round = (status, slow = false) => must(`truncate net.sent; insert into net._http_response select req, case when name = 'The web app' then ${status} else want end, ${slow}, null from sr_watch where req is not null; select public.sr_watch_run()`) || rang();
  must('delete from net._http_response; update sr_watch set req = null; select public.sr_watch_run()');
  assert.equal(round(200), ''); assert.equal(round(500), ''); assert.equal(round(500), 'Something is down');
  assert.match(must(`select body->>'message' from net.sent`), /^The web app is not answering \(status 500\)/);
  assert.equal(round(500), ''); assert.equal(round('null', true), ''); assert.equal(round(200), 'Working again'); assert.equal(round(200), '');
  must('truncate net.sent; select public.sr_watch_run(); select public.sr_watch_run()'); assert.equal(rang().split(',').length, 6);   // no answer at all counts as down
  must('update sr_watch set told = false, misses = 0, req = null');
});
it('sign-up codes that nobody can enter, and emails Resend refuses, ring once a day', () => {
  must(`delete from auth.users where raw_app_meta_data is not null; truncate net.sent; insert into auth.users (id, email, raw_app_meta_data, created_at, email_confirmed_at) select gen_random_uuid(), g || '@t.dev', '{"provider":"email"}', now() - g * interval '1 hour', case when g = 3 then now() end from generate_series(1, 3) g; update sr_watch set req = null; select public.sr_watch_run()`);
  assert.equal(rang(), '');   // one of the three got in
  must(`update auth.users set email_confirmed_at = null; insert into sr_email_log (req) values (-5); insert into net._http_response values (-5, 401, false, null); update sr_watch set req = null; select public.sr_watch_run(); update sr_watch set req = null; select public.sr_watch_run()`);
  assert.equal(rang(), 'Sign-up codes may not arrive,Emails are being refused');
});
it('a failed call makes a ticket and rings, for visitors too. Limits do not, and an hour of failures rings once', () => {
  must(`delete from sr_feedback; truncate net.sent; delete from usage where key like 'cap:ring:%'; delete from usage where key = 'cap:refused';
    insert into sr_events (ok, status, feature) values (false, 429, 'coach'), (false, 402, 'anki'), (false, 403, 'exam_read'), (false, 404, 'video')`);
  assert.equal(must('select count(*) from sr_feedback'), '0');
  must(`insert into sr_events (ok, status, feature) values (false, 529, 'coach'), (false, 529, 'coach'), (false, 500, 'video')`);
  assert.equal(must('select count(*) from sr_feedback'), '2'); assert.equal(rang(), 'Error ticket,Error ticket');
  for (let i = 0; i < 3; i++) assert.ok(as('anon', '1.2.3.4', '', `insert into sr_feedback (kind, body, email, meta) values ('error', 'Automatic ticket: code ${i}', '', '{"source":"error","feature":"code"}')`).ok);
  assert.equal(must('select count(*) from sr_feedback'), '5'); assert.equal(rang().split(',').length, 3);
  assert.ok(as('anon', '1.2.3.4', '', `insert into sr_feedback (kind, body) values ('idea', 'hi')`).ok); assert.match(rang(), /New report/);
  assert.match(as('authenticated', '1.1.1.1', U, 'select public.sr_watch_run()').err, /permission denied/); assert.match(as('anon', '1.1.1.1', '', 'select * from public.sr_watch').err, /permission denied/);
});

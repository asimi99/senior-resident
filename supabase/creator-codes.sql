-- One-use codes that open a plan for a few months, with no card. The plan ends by itself. Safe to run again.
-- The codes themselves are never written here, this file is public.
create table if not exists public.sr_codes (
  code text primary key check (code ~ '^[A-Z0-9]{6,40}$'),
  plan text not null default 'chief' check (plan in ('pro','chief')),
  months int not null default 3 check (months between 1 and 12),
  created_at timestamptz not null default now(),
  used_at timestamptz,          -- decides whether a code is spent, so deleting an account never frees its code
  used_by uuid references auth.users(id) on delete set null
);
create unique index if not exists sr_codes_one_each on public.sr_codes (used_by) where used_by is not null;   -- one code per account
alter table public.sr_codes enable row level security;   -- no policies: nobody can read the codes from the site
revoke all on public.sr_codes from public, anon, authenticated;

create or replace function public.sr_redeem(c text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text := upper(regexp_replace(coalesce(c, ''), '[^A-Za-z0-9]', '', 'g')); r public.sr_codes; p public.sr_profiles; ends timestamptz;
begin
  if me is null then return jsonb_build_object('error', 'signin'); end if;
  if public.bump_usage('code:' || me) > 10 then return jsonb_build_object('error', 'tries'); end if;   -- ten tries a day, so codes cannot be guessed
  perform pg_advisory_xact_lock(hashtext('sr_redeem:' || me));
  select * into p from public.sr_profiles where user_id = me for update;
  if p.plan is not null and p.plan <> 'free' and (p.current_period_end is null or p.current_period_end > now()) then return jsonb_build_object('error', 'plan'); end if;   -- never over a plan that is running
  if exists (select 1 from public.sr_codes where used_by = me) then return jsonb_build_object('error', 'had'); end if;
  select * into r from public.sr_codes where code = k for update;
  if not found then return jsonb_build_object('error', 'unknown'); end if;
  if r.used_at is not null then return jsonb_build_object('error', 'used'); end if;
  ends := now() + make_interval(months => r.months);
  update public.sr_codes set used_at = now(), used_by = me where code = k;
  insert into public.sr_profiles (user_id, plan, stripe_sub, current_period_end, updated_at) values (me, r.plan, null, ends, now())
    on conflict (user_id) do update set plan = excluded.plan, stripe_sub = null, current_period_end = excluded.current_period_end, updated_at = now();
  return jsonb_build_object('ok', true, 'plan', r.plan, 'until', ends);
end $$;
revoke all on function public.sr_redeem(text) from public, anon;
grant execute on function public.sr_redeem(text) to authenticated;

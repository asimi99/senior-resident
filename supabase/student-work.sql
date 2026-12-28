-- Each student's own statistics, takeaways and video slides, so they follow the account to any device.
-- Rows: stats, hist, pearls, miss, and one per video (vid:<YouTube id>). Never the text of a coached question.
-- Only the student can read or change their rows, and they go with the account. Run in the Supabase SQL editor. Safe to run again.
create table if not exists public.sr_work (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) <= 40),
  data jsonb not null check (octet_length(data::text) <= 2000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.sr_work enable row level security;
revoke all on public.sr_work from anon;
grant select, insert, update, delete on public.sr_work to authenticated;
drop policy if exists "own work" on public.sr_work;
create policy "own work" on public.sr_work for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

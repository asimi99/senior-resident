-- One-time notes for a student about one of their exams. The app shows a note when they open that exam, then marks it seen.
create table if not exists public.sr_notices (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  exam text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
alter table public.sr_notices enable row level security;
drop policy if exists "own notices read" on public.sr_notices;
create policy "own notices read" on public.sr_notices for select using (auth.uid() = user_id);
drop policy if exists "own notices seen" on public.sr_notices;
create policy "own notices seen" on public.sr_notices for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

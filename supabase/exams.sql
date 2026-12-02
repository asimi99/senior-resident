-- Exam Builder: each student's converted exams and attempts, so they follow the account to any device.
create table if not exists public.sr_exams (
  user_id uuid not null references auth.users on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.sr_exams enable row level security;
drop policy if exists "own exams" on public.sr_exams;
create policy "own exams" on public.sr_exams for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

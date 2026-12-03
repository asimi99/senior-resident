-- Anthropic bill in HQ: daily totals copied from the Anthropic console Cost page (UTC days).
create table if not exists public.sr_bill (day date primary key, usd numeric not null, as_of timestamptz not null default now());
alter table public.sr_bill enable row level security;
drop policy if exists "admins bill" on public.sr_bill;
create policy "admins bill" on public.sr_bill for all using (public.sr_is_admin()) with check (public.sr_is_admin());
insert into public.sr_bill (day, usd, as_of) values ('2026-12-03', 8.19, '2026-12-03 16:09+00')
on conflict (day) do update set usd = excluded.usd, as_of = excluded.as_of;

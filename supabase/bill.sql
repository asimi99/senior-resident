-- Anthropic bill in HQ: daily totals in US dollars copied from the Anthropic console Cost page (UTC days).
create table if not exists public.sr_bill (day date primary key, usd numeric not null, as_of timestamptz not null default now());
alter table public.sr_bill enable row level security;
drop policy if exists "admins bill" on public.sr_bill;
create policy "admins bill" on public.sr_bill for all using (public.sr_is_admin()) with check (public.sr_is_admin());
insert into public.sr_bill (day, usd, as_of) values
('2026-11-04', 0.0059, '2026-12-03 16:09+00'),
('2026-11-05', 0.03, '2026-12-03 16:09+00'),
('2026-11-06', 0.0011, '2026-12-03 16:09+00'),
('2026-11-17', 0.65, '2026-12-03 16:09+00'),
('2026-11-18', 0.24, '2026-12-03 16:09+00'),
('2026-11-19', 0.4, '2026-12-03 16:09+00'),
('2026-11-20', 3.07, '2026-12-03 16:09+00'),
('2026-11-21', 0.51, '2026-12-03 16:09+00'),
('2026-11-22', 4.59, '2026-12-03 16:09+00'),
('2026-11-23', 1.82, '2026-12-03 16:09+00'),
('2026-11-24', 3.56, '2026-12-03 16:09+00'),
('2026-11-25', 3.68, '2026-12-03 16:09+00'),
('2026-11-26', 2.04, '2026-12-03 16:09+00'),
('2026-11-27', 4.36, '2026-12-03 16:09+00'),
('2026-11-28', 13.41, '2026-12-03 16:09+00'),
('2026-11-29', 4.18, '2026-12-03 16:09+00'),
('2026-11-30', 2.81, '2026-12-03 16:09+00'),
('2026-12-01', 1.58, '2026-12-03 16:09+00'),
('2026-12-02', 11.22, '2026-12-03 16:09+00'),
('2026-12-03', 8.19, '2026-12-03 16:09+00')
on conflict (day) do update set usd = excluded.usd, as_of = excluded.as_of;

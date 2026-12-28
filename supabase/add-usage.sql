-- Adds any amount to a counter in one step, so calls that finish at the same moment all count.
-- Run this BEFORE the `resident` function that uses it goes live. Safe to run twice. Changes no rows.
create or replace function public.add_usage(k text, by int, d date) returns int
language sql security definer set search_path = public as $$
  insert into public.usage(key, day, n) values (k, d, greatest(0, by))
  on conflict (key, day) do update set n = greatest(0, public.usage.n + by)
  returning n;
$$;
revoke all on function public.add_usage(text, int, date) from public, anon, authenticated;
grant execute on function public.add_usage(text, int, date) to service_role;

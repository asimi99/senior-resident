-- Rings the owner's phone when it is time to leave Resend's free plan (100 emails a day, 3,000 a month). Silent otherwise.
-- Run in the Supabase SQL editor. Safe to run again. Sends no email and touches no student data. Needs alerts.sql first.
-- Resend answers every email we send with how many went out before it that day and that month (sign-in codes included).
-- Those answers are only kept a few hours, so an hourly job writes down the highest number per day.
create table if not exists public.sr_mail_days (day date primary key, sent int not null, month_sent int not null, told boolean not null default false);
alter table public.sr_mail_days enable row level security;
revoke all on public.sr_mail_days from anon, authenticated;

create or replace function public.sr_mail_watch() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare busy int; top int; mon int;
begin
  -- the number is missing on a paid plan, so this goes quiet by itself after an upgrade
  insert into sr_mail_days (day, sent, month_sent)
  select (created at time zone 'UTC')::date, max((headers->>'x-resend-daily-quota')::int) + 1, max((headers->>'x-resend-monthly-quota')::int) + 1
    from net._http_response
   where status_code = 200 and headers->>'x-resend-daily-quota' ~ '^\d+$' and headers->>'x-resend-monthly-quota' ~ '^\d+$'
   group by 1
  on conflict (day) do update set sent = greatest(sr_mail_days.sent, excluded.sent), month_sent = greatest(sr_mail_days.month_sent, excluded.month_sent);

  select count(*) filter (where sent >= 70), max(sent) into busy, top from sr_mail_days where day > (now() at time zone 'UTC')::date - 7;
  select month_sent into mon from sr_mail_days where day > (now() at time zone 'UTC')::date - 2 order by day desc limit 1;
  if (busy >= 3 or top >= 95 or mon >= 2400)
     and not exists (select 1 from sr_mail_days where told and day > (now() at time zone 'UTC')::date - 7) then
    update sr_mail_days set told = true where day = (select max(day) from sr_mail_days);
    perform sr_ntfy('Time to upgrade Resend', 'Busiest day this week: ' || top || ' of 100 emails. This month: ' || coalesce(mon::text, 'under 2,400') || ' of 3,000. Past the limit, sign-up codes stop.', 'envelope', 'https://resend.com/settings/billing');
  end if;
  delete from sr_mail_days where day < (now() at time zone 'UTC')::date - 90;
end $$;
revoke all on function public.sr_mail_watch() from public, anon, authenticated;

select cron.unschedule('sr-mail-watch') where exists (select 1 from cron.job where jobname = 'sr-mail-watch');
select cron.schedule('sr-mail-watch', '23 * * * *', 'select public.sr_mail_watch()');
select public.sr_mail_watch();
select * from public.sr_mail_days order by day desc limit 7;

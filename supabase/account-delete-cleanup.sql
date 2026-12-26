-- When someone deletes their account, remove who they were from the logs too.
-- Exams, coached questions, notices and plans already go with the account (on delete cascade).
-- Usage rows are kept for cost totals, with the name and email cleared. Sent-email records for that address are removed.
-- Page views made while signed in carry the account id, so it is taken out. Messages stay, without the address.
-- Run in the Supabase SQL editor. Safe to run again.
create or replace function public.sr_forget_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.sr_hits set meta = meta - 'u' where meta->>'u' = old.id::text;
  update public.sr_events set email = null, name = null where user_id = old.id;
  if old.email is not null then
    update public.sr_events set email = null, name = null where lower(email) = lower(old.email);
    update public.sr_feedback set email = '' where lower(email) = lower(old.email);
    delete from public.sr_email_log where lower(to_email) = lower(old.email);
  end if;
  return old;
end $$;
revoke all on function public.sr_forget_user() from public, anon, authenticated;

drop trigger if exists sr_forget_user on auth.users;
create trigger sr_forget_user after delete on auth.users for each row execute function public.sr_forget_user();

-- Usage records are kept for 24 months, as the privacy page says. Runs on the first of each month.
create extension if not exists pg_cron;
create or replace function public.sr_purge_old() returns void
language sql security definer set search_path = public as $$
  delete from public.sr_hits where ts < now() - interval '24 months';
  delete from public.sr_events where ts < now() - interval '24 months';
  delete from public.usage where day::date < current_date - interval '24 months';
$$;
revoke all on function public.sr_purge_old() from public, anon, authenticated;
select cron.unschedule('sr-purge-old') where exists (select 1 from cron.job where jobname = 'sr-purge-old');
select cron.schedule('sr-purge-old', '30 9 1 * *', 'select public.sr_purge_old()');

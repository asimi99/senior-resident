-- Closes helper functions that outsiders had no reason to call, and takes away write rights nobody uses.
-- Row level security already refused those writes. This is a second lock. Safe to run again.
revoke all on function public.sr_person(uuid) from public, anon, authenticated;
revoke all on function public.sr_is_owner(uuid) from public, anon, authenticated;
revoke all on function public.sr_daily_digest() from public, anon, authenticated;   -- anyone could set off the morning phone alert
revoke all on function public.sr_admin_users() from public, anon;
revoke all on function public.sr_admin_exams() from public, anon;
revoke all on function public.sr_admin_emails() from public, anon;
revoke all on function public.sr_admin_summary(int) from public, anon;
revoke all on function public.sr_admin_traffic(int) from public, anon;
grant execute on function public.sr_admin_users(), public.sr_admin_exams(), public.sr_admin_emails(), public.sr_admin_summary(int), public.sr_admin_traffic(int) to authenticated;
revoke insert, update, delete, truncate on public.sr_profiles, public.sr_admins from anon, authenticated;
revoke all on public.sr_trial_cards, public.usage, public.sr_link_requests from anon, authenticated;

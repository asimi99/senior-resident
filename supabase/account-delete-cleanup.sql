-- When someone deletes their account, remove who they were from the logs too.
-- Exams, coached questions, notices and plans already go with the account (on delete cascade).
-- Usage rows are kept for cost totals, with the name and email cleared. Sent-email records for that address are removed.
-- Page-view hits never stored an account, so nothing to do there.
create or replace function public.sr_forget_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.sr_events set email = null, name = null where user_id = old.id;
  if old.email is not null then
    update public.sr_events set email = null, name = null where lower(email) = lower(old.email);
    delete from public.sr_email_log where lower(to_email) = lower(old.email);
  end if;
  return old;
end $$;
revoke all on function public.sr_forget_user() from public, anon, authenticated;

drop trigger if exists sr_forget_user on auth.users;
create trigger sr_forget_user after delete on auth.users for each row execute function public.sr_forget_user();

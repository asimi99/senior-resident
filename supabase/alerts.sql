-- Phone alerts through ntfy (free app for iPhone and Android). The topic name is a Vault secret named ntfy_topic,
-- so it is not in this public file. Alerts: every new sign-up, every report from a student, every automatic error ticket.
create extension if not exists pg_net with schema extensions;

create or replace function public.sr_ntfy(title text, msg text, tag text, click text) returns void
language plpgsql security definer set search_path = public, extensions, vault as $$
declare t text;
begin
  select decrypted_secret into t from vault.decrypted_secrets where name = 'ntfy_topic' limit 1;
  if t is null then return; end if;
  perform net.http_post(url := 'https://ntfy.sh',
    body := jsonb_build_object('topic', t, 'title', title, 'message', msg, 'tags', jsonb_build_array(tag), 'priority', 4, 'click', click),
    headers := '{"Content-Type": "application/json"}'::jsonb);
exception when others then null;
end $$;
revoke all on function public.sr_ntfy(text, text, text, text) from public, anon, authenticated;

-- new sign-up (replaces the older alert)
create or replace function public.sr_notify_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.sr_ntfy('New sign-up',
    coalesce(nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), ''), 'Someone')
      || ' signed up with ' || coalesce(new.raw_app_meta_data->>'provider', 'email'),
    'tada', 'https://myseniorresident.com/app/hq.html');
  return new;
exception when others then return new;
end $$;
drop trigger if exists sr_notify_signup on auth.users;
create trigger sr_notify_signup after insert on auth.users for each row execute function public.sr_notify_signup();

-- new report or automatic error ticket
create or replace function public.sr_notify_feedback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.meta->>'source', '') = 'error' then
    perform public.sr_ntfy('Error ticket', left(coalesce(new.body, ''), 180), 'warning', 'https://myseniorresident.com/app/feedback.html');
  else
    perform public.sr_ntfy('New report (' || coalesce(new.kind, 'feedback') || ')', left(coalesce(new.body, ''), 180), 'speech_balloon', 'https://myseniorresident.com/app/feedback.html');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists sr_notify_feedback on public.sr_feedback;
create trigger sr_notify_feedback after insert on public.sr_feedback for each row execute function public.sr_notify_feedback();

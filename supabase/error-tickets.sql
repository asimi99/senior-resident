-- Automatic tickets: every real error (not a 429 limit hit) opens a ticket in the Feedback portal.
-- At most one ticket per feature per hour, so an outage makes one ticket, not hundreds. Students never see these.
create or replace function public.sr_error_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
declare tag text;
begin
  if new.ok or coalesce(new.status, 0) = 429 then return new; end if;
  tag := 'err:' || coalesce(new.feature, 'other') || ':' || to_char(now(), 'YYYYMMDDHH24');
  if exists (select 1 from sr_feedback where meta->>'tag' = tag) then return new; end if;
  insert into sr_feedback (user_id, kind, body, email, meta, status)
  values (new.user_id, 'problem',
    'Automatic ticket: ' || coalesce(new.feature, 'a call') || ' failed with status ' || coalesce(new.status::text, 'unknown')
      || ' on the ' || case when new.surface = 'ext' then 'extension' else 'web app' end
      || case when new.user_id is null then ' (visitor without an account)' else '' end || '.',
    new.email,
    jsonb_build_object('auto', true, 'source', 'error', 'tag', tag, 'feature', new.feature, 'status', new.status, 'surface', new.surface, 'model', new.model),
    'open');
  return new;
exception when others then
  return new;   -- a ticket problem must never block logging
end $$;

drop trigger if exists sr_error_ticket on public.sr_events;
create trigger sr_error_ticket after insert on public.sr_events
  for each row execute function public.sr_error_ticket();

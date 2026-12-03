-- Phone alert whenever a student is shown a popup (sign-up wall, limit reached, answers PDF reminder, rating prompt).
-- Once per device per popup per day. Needs alerts.sql first.
create or replace function public.sr_notify_popup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ev <> 'popup' then return new; end if;
  if exists (select 1 from sr_hits h where h.ev = 'popup' and h.vid = new.vid and h.target = new.target and h.id <> new.id and h.ts > now() - interval '1 day') then return new; end if;
  perform public.sr_ntfy('Popup shown', new.target || ' (' || case when new.signed then 'signed in' else 'no account' end || ', '
    || case new.surface when 'ext' then 'extension' when 'app' then 'web app' else 'website' end || ', ' || coalesce(nullif(new.dev, ''), 'device') || ')', 'bell', 'https://myseniorresident.com/app/hq.html');
  return new;
exception when others then return new;
end $$;
drop trigger if exists sr_notify_popup on public.sr_hits;
create trigger sr_notify_popup after insert on public.sr_hits for each row execute function public.sr_notify_popup();

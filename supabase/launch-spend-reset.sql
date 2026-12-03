-- Launch: HQ spend starts at $0. Old costs are kept in cost_pre, not deleted. Usage counts stay.
alter table public.sr_events add column if not exists cost_pre numeric;
update public.sr_events set cost_pre = cost, cost = 0 where cost is not null and cost <> 0 and ts < now();
-- to undo: update public.sr_events set cost = cost_pre where cost_pre is not null;

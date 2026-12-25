-- Run once in the Supabase SQL editor, before the new sr-stripe function goes live. Safe to re-run.
-- Lets a plan be a Chief trial, so people trying Chief get Chief and not Resident.
alter table public.sr_profiles drop constraint if exists sr_profiles_plan_check;
alter table public.sr_profiles add constraint sr_profiles_plan_check check (plan in ('free','pro','chief','trial','chief_trial'));

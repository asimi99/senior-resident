-- Feedback portal: every report, complaint and automatic flag in one place, with a first read and a back-end check.
-- Nothing here closes or deletes a report. Only an admin changes status, by hand, in the portal.
alter table public.sr_feedback add column if not exists triage jsonb;            -- first read and back-end check, written by the portal
alter table public.sr_feedback add column if not exists triaged_at timestamptz;
alter table public.sr_feedback add column if not exists admin_note text not null default '';
alter table public.sr_feedback add column if not exists reviewed_at timestamptz;

-- admins may read and update reports (status, note, first read). No delete policy: nothing is ever removed from the portal.
drop policy if exists "admins read feedback" on public.sr_feedback;
create policy "admins read feedback" on public.sr_feedback for select using (public.sr_is_admin());
drop policy if exists "admins update feedback" on public.sr_feedback;
create policy "admins update feedback" on public.sr_feedback for update using (public.sr_is_admin()) with check (public.sr_is_admin());

-- the back-end check reads the reporting student's converted exam (never the PDF, which stays on their device)
drop policy if exists "admins read exams" on public.sr_exams;
create policy "admins read exams" on public.sr_exams for select using (public.sr_is_admin());

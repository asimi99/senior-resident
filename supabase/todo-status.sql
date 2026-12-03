-- To-do status and "where we are" notes, plus the launch checklist
alter table public.sr_admin_todo add column if not exists status text not null default 'todo';
alter table public.sr_admin_todo add column if not exists note text not null default '';
alter table public.sr_admin_todo add column if not exists who text not null default '';
update public.sr_admin_todo set status = 'done' where done and status <> 'done';

update public.sr_admin_todo set status = 'doing', who = 'Claude', note = 'Pass 1 nearly done: 52 of 54 forms read. 4 reader bugs found and fixed. Next: replay every form on the new build, then one real end-to-end check.' where text like 'Finish the exam reader test%';
update public.sr_admin_todo set status = 'blocked', who = 'Asim', note = 'Needs your Apple developer keys entered in Supabase. The button appears on its own once it is on.' where text like 'Turn on Sign in with Apple%';
update public.sr_admin_todo set status = 'blocked', who = 'Asim', note = 'Drag one real Questions and Answers PDF pair onto the Exam Builder.' where text like 'Drop one full-size%';
update public.sr_admin_todo set status = 'done', who = 'Claude', note = 'Fixed Dec 2.' where text like 'Exam queue counts as busy%';

insert into public.sr_admin_todo (list, text, pos, status, who, note)
select * from (values
  ('beta', 'Upload extension 1.0.28 to the Chrome Web Store (reads the explanation for Anki cards)', 4, 'blocked', 'Asim', 'The zip is extension/senior-resident-store-1.0.28.zip in the repo.'),
  ('beta', 'Every new account gets the Chief plan and the Chief allowance', 5, 'done', 'Claude', 'Done Dec 2.'),
  ('beta', 'Monthly spend cap on Anthropic', 6, 'done', 'Asim', '$400 a month.'),
  ('beta', 'HQ, Feedback portal and usage tracking live', 7, 'done', 'Claude', 'Done Dec 2.'),
  ('beta', 'Stop the coach retry loop after a limit hit', 8, 'done', 'Claude', 'Fixed Dec 2. It had sent 39,075 refused requests from one account.'),
  ('beta', 'Write the launch message for the class Teams group', 9, 'todo', 'Claude', 'Use the link myseniorresident.com/?ref=teams so HQ counts the visitors it brings.')
) v(list, text, pos, status, who, note)
where not exists (select 1 from public.sr_admin_todo where text like 'Upload extension 1.0.28%');

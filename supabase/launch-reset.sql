-- Launch reset. Copies everything to a "prelaunch" backup first, then empties it. Accounts, admins and to-dos stay.
create schema if not exists prelaunch;
drop table if exists prelaunch.sr_feedback, prelaunch.sr_exams, prelaunch.sr_events, prelaunch.sr_hits, prelaunch.usage;
create table prelaunch.sr_feedback as select * from public.sr_feedback;
create table prelaunch.sr_exams   as select * from public.sr_exams;
create table prelaunch.sr_events  as select * from public.sr_events;
create table prelaunch.sr_hits    as select * from public.sr_hits;
create table prelaunch.usage      as select * from public.usage;
delete from public.sr_feedback;
delete from public.sr_exams;
delete from public.sr_events;
delete from public.sr_hits;
delete from public.usage;
do $$ begin if to_regclass('public.stemcoach_history') is not null then
  execute 'drop table if exists prelaunch.stemcoach_history; create table prelaunch.stemcoach_history as select * from public.stemcoach_history; delete from public.stemcoach_history';
end if; end $$;
select 'reset done' as status;

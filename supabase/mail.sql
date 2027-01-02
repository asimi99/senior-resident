-- All student emails go through sr_mail: one email to the student, and a completely separate copy to the owner
-- (address in the Vault secret owner_copy_email, so it is not in this public file). Every send is logged for HQ.
create extension if not exists pg_net with schema extensions;
create table if not exists public.sr_email_log (id bigint generated always as identity primary key, ts timestamptz not null default now(), kind text not null, to_email text, name text, req bigint);
-- what was sent, word for word, so the dashboard can show it. Goes when the account is deleted, like the rest of the row.
alter table public.sr_email_log add column if not exists subject text;
alter table public.sr_email_log add column if not exists html text;
alter table public.sr_email_log enable row level security;
drop policy if exists "admins read email log" on public.sr_email_log;
create policy "admins read email log" on public.sr_email_log for select using (public.sr_is_admin());

create or replace function public.sr_mail(to_email text, subject text, html text, kind text, who text default null, keep_address boolean default true) returns bigint
language plpgsql security definer set search_path = public, extensions, vault as $$
declare k text; me text; rid bigint;
begin
  if to_email is null or to_email = '' then return null; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if k is null then return null; end if;
  rid := net.http_post(url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', 'My Senior Resident <hello@myseniorresident.com>', 'reply_to', 'hello@myseniorresident.com', 'to', jsonb_build_array(to_email), 'subject', subject, 'html', html),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
  insert into public.sr_email_log (kind, to_email, name, req, subject, html) values (kind, case when keep_address then to_email end, who, rid, subject, html);
  select decrypted_secret into me from vault.decrypted_secrets where name = 'owner_copy_email' limit 1;
  if me is not null and lower(me) <> lower(to_email) then
    perform net.http_post(url := 'https://api.resend.com/emails',
      body := jsonb_build_object('from', 'My Senior Resident <hello@myseniorresident.com>', 'to', jsonb_build_array(me),
        'subject', '[Copy] ' || subject || ' (sent to ' || coalesce(who, case when keep_address then to_email else 'a visitor' end) || ')', 'html', html),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
  end if;
  return rid;
end $$;
revoke all on function public.sr_mail(text, text, text, text, text, boolean) from public, anon, authenticated;

create or replace function public.sr_send_welcome(to_email text, full_name text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare nm text := split_part(trim(coalesce(full_name, '')), ' ', 1); body text := $html$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}
@media (prefers-color-scheme: dark){ body,.bg{background:#ffffff !important;} .card{background:#ffffff !important;} }
u + .body .card{background:#ffffff !important;}
u + .body .gb-s{background:#000;mix-blend-mode:screen;}
u + .body .gb-d{background:#000;mix-blend-mode:difference;}</style>
<title>Welcome to My Senior Resident</title>
</head>
<body class="body" style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#14263d;-webkit-font-smoothing:antialiased;">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;padding:40px 12px;">
<tr><td align="center">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:0 0 20px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="https://myseniorresident.com/assets/icon128.png" width="32" height="32" alt="" style="display:block;border-radius:8px;"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:16px;font-weight:700;color:#14263d;letter-spacing:-.01em;">My Senior Resident</td>
</tr></table>
</td></tr>
</table>

<div class="gb-s" style="max-width:560px;margin:0 auto;"><div class="gb-d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dde8f5;">

<tr><td style="height:5px;background:#3d7fc0;background-image:linear-gradient(90deg,#14263d,#3d7fc0,#4a8bd0);font-size:0;line-height:0;">&nbsp;</td></tr>

<tr><td style="padding:44px 40px 8px 40px;">
<h1 style="margin:0 0 16px 0;font-size:26px;line-height:1.3;font-weight:700;color:#14263d;letter-spacing:-.02em;">Thanks for signing up{{name_part}}! &#128515;</h1>
<p style="margin:0 0 14px 0;font-size:16px;line-height:1.65;color:#3b4b60;">Your senior resident is ready! Think of it as the resident who always has time to teach, even at midnight before your shelf. It won't just hand you the answer. It walks you through how to get there.</p>
</td></tr>

<tr><td style="padding:20px 40px 4px 40px;">
<p style="margin:0 0 16px 0;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#3d7fc0;">Three ways to get started</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr>
<td width="44" valign="top" style="padding:0 0 22px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#ffffff;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">1</div></td>
<td valign="top" style="padding:3px 0 22px 0;"><b style="font-size:15px;color:#14263d;">Exam Builder</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">Turn a practice exam into a timed run you can review question by question.</span></td>
</tr>
<tr>
<td width="44" valign="top" style="padding:0 0 22px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#ffffff;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">2</div></td>
<td valign="top" style="padding:3px 0 22px 0;"><b style="font-size:15px;color:#14263d;">Stem Coach</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">When you are stuck, it guides you through the question step by step.</span></td>
</tr>
<tr>
<td width="44" valign="top" style="padding:0 0 6px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#ffffff;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">3</div></td>
<td valign="top" style="padding:3px 0 6px 0;"><b style="font-size:15px;color:#14263d;">QBank planner</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">Tell it how many qbank questions and practice exams you have, and the days off you want each week. Get a full day by day breakdown.</span></td>
</tr>
</table>
</td></tr>

<tr><td align="center" style="padding:30px 40px 34px 40px;">
<a href="https://myseniorresident.com/app/" style="display:inline-block;background:#14263d;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 32px;border-radius:8px;">Open My Senior Resident &rarr;</a>
</td></tr>

<tr><td style="padding:0 40px 26px 40px;"><p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Any questions or ideas, just hit reply. We'd love to hear how it's going.</p></td></tr>

<tr><td style="padding:0 40px;"><div style="height:1px;background:#e8eef6;font-size:0;line-height:0;">&nbsp;</div></td></tr>

<tr><td style="padding:24px 40px 36px 40px;">
<p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Happy studying,<br><b style="color:#14263d;">Your senior resident</b></p>
</td></tr>

</table></div></div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:22px 20px 0 20px;">
<p style="margin:0;font-size:12px;line-height:1.7;color:#8494a8;">Questions? <a href="mailto:hello@myseniorresident.com" style="color:#3d7fc0;text-decoration:none;">hello@myseniorresident.com</a><br>You're getting this because you created an account at <a href="https://myseniorresident.com" style="color:#8494a8;">myseniorresident.com</a>.</p>
</td></tr>
</table>

</td></tr>
</table>
</body>
</html>
$html$;
begin
  nm := replace(replace(replace(nm, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  body := replace(body, '{{name_part}}', case when nm <> '' then ' ' || nm else '' end);
  return public.sr_mail(to_email, 'Welcome to My Senior Resident!', body, 'Welcome', nullif(trim(coalesce(full_name, '')), ''));
end $$;
revoke all on function public.sr_send_welcome(text, text) from public, anon, authenticated;

create table if not exists public.sr_link_requests (h text not null, at timestamptz not null default now());
create or replace function public.sr_send_link(to_email text) returns text
language plpgsql security definer set search_path = public as $$
declare em text := lower(trim(coalesce(to_email, ''))); hh text;
begin
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(em) > 200 then return 'bad'; end if;
  hh := md5('sr-link:' || em);
  if exists (select 1 from sr_link_requests where h = hh and at > now() - interval '10 minutes') then return 'wait'; end if;
  if (select count(*) from sr_link_requests where at > now() - interval '1 day') >= 300 then return 'busy'; end if;
  insert into sr_link_requests (h) values (hh);
  perform public.sr_mail(em, 'Your My Senior Resident link', $html$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}
@media (prefers-color-scheme: dark){ body,.bg{background:#ffffff !important;} .card{background:#ffffff !important;} }
u + .body .card{background:#ffffff !important;}
u + .body .gb-s{background:#000;mix-blend-mode:screen;}
u + .body .gb-d{background:#000;mix-blend-mode:difference;}</style>
<title>Your My Senior Resident link</title>
</head>
<body class="body" style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#14263d;-webkit-font-smoothing:antialiased;">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;padding:40px 12px;">
<tr><td align="center">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:0 0 20px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="https://myseniorresident.com/assets/icon128.png" width="32" height="32" alt="" style="display:block;border-radius:8px;"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:16px;font-weight:700;color:#14263d;letter-spacing:-.01em;">My Senior Resident</td>
</tr></table>
</td></tr>
</table>

<div class="gb-s" style="max-width:560px;margin:0 auto;"><div class="gb-d"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dde8f5;">

<tr><td style="height:5px;background:#3d7fc0;background-image:linear-gradient(90deg,#14263d,#3d7fc0,#4a8bd0);font-size:0;line-height:0;">&nbsp;</td></tr>

<tr><td style="padding:44px 40px 8px 40px;">
<h1 style="margin:0 0 16px 0;font-size:26px;line-height:1.3;font-weight:700;color:#14263d;letter-spacing:-.02em;">Set up your computer</h1>
<p style="margin:0 0 14px 0;font-size:16px;line-height:1.65;color:#3b4b60;">Open this email on your computer. Both are free.</p>
</td></tr>

<tr><td style="padding:16px 40px 4px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:20px;background:#ffffff;border:1px solid #dde8f5;border-radius:12px;">
<b style="font-size:18px;color:#14263d;">Chrome extension</b>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;"><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">1</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Click <b style="color:#14263d;">Add to Chrome</b></td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">2</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Open a question in your qbank</td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">3</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Click <img src="https://myseniorresident.com/assets/puzzle.png" width="20" height="20" alt="the puzzle icon" style="vertical-align:-4px;"> at the top right</td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">4</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Pick <b style="color:#14263d;">My Senior Resident</b></td></tr></table>
<a href="https://chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp" style="display:inline-block;margin-top:14px;background:#14263d;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;">Add to Chrome &rarr;</a>
</td></tr>
<tr><td style="height:12px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:20px;background:#ffffff;border:1px solid #dde8f5;border-radius:12px;">
<b style="font-size:18px;color:#14263d;">Connect Anki</b>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;"><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">1</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Install <a href="https://apps.ankiweb.net" style="color:#3d7fc0;">Anki</a> and open it</td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">2</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;"><b style="color:#14263d;">Tools</b>, <b style="color:#14263d;">Add-ons</b>, <b style="color:#14263d;">Get Add-ons</b></td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">3</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Paste <span style="font-family:Menlo,Consolas,monospace;font-weight:700;color:#14263d;background:#e6f0fa;padding:2px 6px;border-radius:4px;">2055492159</span> and restart</td></tr><tr><td width="26" valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;font-weight:700;color:#3d7fc0;">4</td><td valign="top" style="padding:5px 0;font-size:15px;line-height:1.45;color:#3b4b60;">Make a card, then click <b style="color:#14263d;">Yes</b></td></tr></table>
<a href="https://ankiweb.net/shared/info/2055492159" style="display:inline-block;margin-top:14px;background:#3d7fc0;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;">Open the Anki add-on &rarr;</a>
</td></tr>
</table>
</td></tr>

<tr><td style="padding:28px 40px 26px 40px;"><p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Rather not install? <a href="https://myseniorresident.com/app/" style="color:#3d7fc0;">Open the web app</a>.<br>Questions? Just hit reply.</p></td></tr>

<tr><td style="padding:0 40px;"><div style="height:1px;background:#e8eef6;font-size:0;line-height:0;">&nbsp;</div></td></tr>

<tr><td style="padding:24px 40px 36px 40px;">
<p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Happy studying,<br><b style="color:#14263d;">Your senior resident</b></p>
</td></tr>

</table></div></div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:22px 20px 0 20px;">
<p style="margin:0;font-size:12px;line-height:1.7;color:#8494a8;">Questions? <a href="mailto:hello@myseniorresident.com" style="color:#3d7fc0;text-decoration:none;">hello@myseniorresident.com</a><br>You're getting this because you asked for the link at <a href="https://myseniorresident.com" style="color:#8494a8;">myseniorresident.com</a>.</p>
</td></tr>
</table>

</td></tr>
</table>
</body>
</html>
$html$, 'Send to my computer', null, false);
  return 'sent';
end $$;
revoke all on function public.sr_send_link(text) from public;
grant execute on function public.sr_send_link(text) to anon, authenticated;

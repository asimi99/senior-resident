-- Welcome email for every new account (email, Google, Apple), sent through Resend.
-- Needs a Vault secret named resend_api_key. Run once in the Supabase SQL editor.
-- Send a test:  select public.sr_send_welcome('<address>', '<first name>');
create extension if not exists pg_net with schema extensions;

create or replace function public.sr_send_welcome(to_email text, full_name text default '') returns bigint
language plpgsql security definer set search_path = public, extensions, vault as $$
declare
  k text;
  nm text := split_part(trim(coalesce(full_name, '')), ' ', 1);
  body text := $html$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>:root{color-scheme:light only;supported-color-schemes:light only;}
@media (prefers-color-scheme: dark){ body,.bg{background:#f3f7fc !important;} .card{background:#ffffff !important;} }
u + .body .card{background:#ffffff !important;}</style>
<title>Welcome to My Senior Resident</title>
</head>
<body class="body" style="margin:0;padding:0;background:#f3f7fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#14263d;-webkit-font-smoothing:antialiased;">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f7fc;background-image:linear-gradient(#f3f7fc,#f3f7fc);padding:40px 12px;">
<tr><td align="center">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:0 0 20px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="https://myseniorresident.com/assets/icon128.png" width="32" height="32" alt="" style="display:block;border-radius:8px;"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:16px;font-weight:700;color:#14263d;letter-spacing:-.01em;">My Senior Resident</td>
</tr></table>
</td></tr>
</table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:#ffffff;background-image:linear-gradient(#ffffff,#ffffff);border-radius:14px;overflow:hidden;border:1px solid #dde8f5;">

<tr><td style="height:5px;background:#3d7fc0;background-image:linear-gradient(90deg,#14263d,#3d7fc0,#4a8bd0);font-size:0;line-height:0;">&nbsp;</td></tr>

<tr><td style="padding:44px 40px 8px 40px;">
<h1 style="margin:0 0 16px 0;font-size:26px;line-height:1.3;font-weight:700;color:#14263d;letter-spacing:-.02em;">Thanks for signing up{{name_part}}! &#128515;</h1>
<p style="margin:0 0 14px 0;font-size:16px;line-height:1.65;color:#3b4b60;">Your senior resident is ready! Think of it as the resident who always has time to teach, even at midnight before your shelf. It won't just hand you the answer. It walks you through how to get there.</p>
</td></tr>

<tr><td style="padding:20px 40px 4px 40px;">
<p style="margin:0 0 16px 0;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#3d7fc0;">Three ways to get started</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr>
<td width="44" valign="top" style="padding:0 0 22px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#e8f1fb;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">1</div></td>
<td valign="top" style="padding:3px 0 22px 0;"><b style="font-size:15px;color:#14263d;">Exam Builder</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">Turn a practice exam into a timed run you can review question by question.</span></td>
</tr>
<tr>
<td width="44" valign="top" style="padding:0 0 22px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#e8f1fb;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">2</div></td>
<td valign="top" style="padding:3px 0 22px 0;"><b style="font-size:15px;color:#14263d;">Stem Coach</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">When you are stuck, it guides you through the question step by step.</span></td>
</tr>
<tr>
<td width="44" valign="top" style="padding:0 0 6px 0;"><div style="width:30px;height:30px;border-radius:15px;background:#e8f1fb;color:#3d7fc0;font-size:14px;font-weight:700;line-height:30px;text-align:center;">3</div></td>
<td valign="top" style="padding:3px 0 6px 0;"><b style="font-size:15px;color:#14263d;">QBank planner</b><br><span style="font-size:14px;line-height:1.55;color:#5a6b80;">Tell it how many qbank questions and practice exams you have, and the days off you want each week. Get a full day by day breakdown.</span></td>
</tr>
</table>
</td></tr>

<tr><td align="center" style="padding:30px 40px 34px 40px;">
<a href="https://myseniorresident.com/app/" style="display:inline-block;background:#14263d;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 32px;border-radius:8px;">Open My Senior Resident &rarr;</a>
</td></tr>

<tr><td style="padding:0 40px;"><div style="height:1px;background:#e8eef6;font-size:0;line-height:0;">&nbsp;</div></td></tr>

<tr><td style="padding:26px 40px 40px 40px;">
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#3b4b60;">We're a small team and we read every message. If something breaks or you have an idea, just hit reply. We'd love to hear from you.</p>
<p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Good luck studying,<br><b style="color:#14263d;">Your senior resident</b></p>
</td></tr>

</table>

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
  if to_email is null or to_email = '' then return null; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if k is null then return null; end if;
  nm := replace(replace(replace(nm, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  body := replace(body, '{{name_part}}', case when nm <> '' then ' ' || nm else '' end);
  return net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'My Senior Resident <hello@myseniorresident.com>',
      'reply_to', 'hello@myseniorresident.com',
      'to', jsonb_build_array(to_email),
      'subject', 'Welcome to My Senior Resident!',
      'html', body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
end $$;
revoke all on function public.sr_send_welcome(text, text) from public, anon, authenticated;

create or replace function public.sr_welcome_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.sr_send_welcome(new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'given_name', ''));
  return new;
exception when others then
  return new;   -- an email problem must never block a sign-up
end $$;

drop trigger if exists sr_welcome_email on auth.users;
create trigger sr_welcome_email after insert on auth.users
  for each row execute function public.sr_welcome_email();

-- "Send to my computer" on the home page: emails the install and web app links.
-- Needs the Vault secret resend_api_key (same as the welcome email). Run once in the Supabase SQL editor.
-- Limits: one email per address every 10 minutes, 300 a day in total. Only a hash of the address is kept.
create extension if not exists pg_net with schema extensions;
create table if not exists public.sr_link_requests (h text not null, at timestamptz not null default now());
create index if not exists sr_link_requests_h on public.sr_link_requests (h, at);
alter table public.sr_link_requests enable row level security;

create or replace function public.sr_send_link(to_email text) returns text
language plpgsql security definer set search_path = public, extensions, vault as $$
declare
  em text := lower(trim(coalesce(to_email, '')));
  hh text;
  k text;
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
<title>Your My Senior Resident link</title>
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
<h1 style="margin:0 0 16px 0;font-size:26px;line-height:1.3;font-weight:700;color:#14263d;letter-spacing:-.02em;">Here's your link! &#128515;</h1>
<p style="margin:0 0 14px 0;font-size:16px;line-height:1.65;color:#3b4b60;">Open this email on your computer and pick how you want to use your senior resident. Both are free.</p>
</td></tr>

<tr><td style="padding:16px 40px 4px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:18px 20px;background:#f4f8fd;background-image:linear-gradient(#f4f8fd,#f4f8fd);border:1px solid #e3edf8;border-radius:12px;">
<b style="font-size:15px;color:#14263d;">Chrome extension</b><br>
<span style="font-size:14px;line-height:1.55;color:#5a6b80;">Sits beside your question bank. Open a question and Stem Coach is right there.</span><br>
<a href="https://chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp" style="display:inline-block;margin-top:14px;background:#14263d;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;">Add to Chrome &rarr;</a>
</td></tr>
<tr><td style="height:12px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:18px 20px;background:#f4f8fd;background-image:linear-gradient(#f4f8fd,#f4f8fd);border:1px solid #e3edf8;border-radius:12px;">
<b style="font-size:15px;color:#14263d;">Web app</b><br>
<span style="font-size:14px;line-height:1.55;color:#5a6b80;">Works in any browser. Upload a practice exam PDF with Exam Builder or paste a question.</span><br>
<a href="https://myseniorresident.com/app/" style="display:inline-block;margin-top:14px;background:#3d7fc0;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px;">Open the web app &rarr;</a>
</td></tr>
</table>
</td></tr>

<tr><td style="padding:28px 40px 40px 40px;">
<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#3b4b60;">Questions or ideas? Just hit reply. We read every message.</p>
<p style="margin:0;font-size:15px;line-height:1.65;color:#3b4b60;">Good luck studying,<br><b style="color:#14263d;">The My Senior Resident team</b></p>
</td></tr>

</table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding:22px 20px 0 20px;">
<p style="margin:0;font-size:12px;line-height:1.7;color:#8494a8;">Questions? <a href="mailto:hello@myseniorresident.com" style="color:#3d7fc0;text-decoration:none;">hello@myseniorresident.com</a><br>You're getting this because you asked for the link at <a href="https://myseniorresident.com" style="color:#8494a8;">myseniorresident.com</a>.</p>
</td></tr>
</table>

</td></tr>
</table>
</body>
</html>
$html$;
begin
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(em) > 200 then return 'bad'; end if;
  hh := md5('sr-link:' || em);
  if exists (select 1 from sr_link_requests where h = hh and at > now() - interval '10 minutes') then return 'wait'; end if;
  if (select count(*) from sr_link_requests where at > now() - interval '1 day') >= 300 then return 'busy'; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if k is null then return 'off'; end if;
  insert into sr_link_requests (h) values (hh);
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'My Senior Resident <hello@myseniorresident.com>',
      'reply_to', 'hello@myseniorresident.com',
      'to', jsonb_build_array(em),
      'subject', 'Your My Senior Resident link',
      'html', body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
  return 'sent';
end $$;
revoke all on function public.sr_send_link(text) from public;
grant execute on function public.sr_send_link(text) to anon, authenticated;

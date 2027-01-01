-- Creators see every sale made with their own code. Stripe tells the sr-stripe function, which writes it here.
-- Run after creator-codes.sql and mail.sql. Safe to run again. The codes themselves are never written here, this file is public.
create table if not exists public.sr_creators (
  code text primary key check (code ~ '^[A-Z0-9]{3,40}$'),   -- the code followers type at checkout
  promo text unique,                                          -- the same code's id in Stripe
  free_code text unique references public.sr_codes(code),     -- the code that opened the creator's own account
  pct int not null default 20 check (pct between 0 and 50),
  months int not null default 6 check (months between 1 and 24),
  pay_how text check (pay_how in ('paypal','wise','interac')),
  pay_to text,
  created_at timestamptz not null default now()
);
-- one row per subscription that started with a creator's code. No name, email or account of the student
create table if not exists public.sr_creator_uses (
  sub text primary key, cus text, code text not null references public.sr_creators(code) on delete cascade,
  plan text, at timestamptz not null default now()
);
create index if not exists sr_creator_uses_code on public.sr_creator_uses (code);
-- one row per payment. A payment can arrive before the checkout message does, so every payment waits here for a while
create table if not exists public.sr_creator_sales (
  inv text primary key, sub text not null, cus text, amount int not null, refunded int not null default 0, cur text not null,
  at timestamptz not null, counted boolean not null default false, cut int not null default 0, paid int not null default 0, paid_at timestamptz
);
create index if not exists sr_creator_sales_sub on public.sr_creator_sales (sub);
create index if not exists sr_creator_sales_cus on public.sr_creator_sales (cus);
alter table public.sr_creators enable row level security;
alter table public.sr_creator_uses enable row level security;
alter table public.sr_creator_sales enable row level security;
revoke all on public.sr_creators, public.sr_creator_uses, public.sr_creator_sales from public, anon, authenticated;
grant select, insert, update, delete on public.sr_creators, public.sr_creator_uses, public.sr_creator_sales to service_role;

create or replace function public.sr_cash(cents bigint, cur text) returns text language sql immutable set search_path = public as $$
  select case when cents < 0 then '-' else '' end || case upper(cur) when 'CAD' then 'CA$' when 'USD' then 'US$' else upper(cur) || ' ' end || to_char(abs(cents) / 100.0, 'FM999990.00') $$;

-- an email to the creator who owns this code, once they have opened their account with their free code
create or replace function public.sr_creator_mail(k text, subject text, head text, line text, kind text) returns void
language plpgsql security definer set search_path = public as $$
declare em text; m text[]; h text; rows text[]; b text := '';
begin
  select u.email into em from sr_creators c join sr_codes f on f.code = c.free_code join auth.users u on u.id = f.used_by where c.code = k;
  if em is null then return; end if;
  -- "You earned CA$3.20" becomes a small line with the amount large under it. Any other heading stays one piece
  m := regexp_match(head, '^(.+) ((?:CA[$]|US[$]|[A-Z]{3} )[0-9.]+)$');
  h := case when m is null then '<span style="font-size:32px;line-height:1.15;font-weight:800;letter-spacing:-.02em;color:#ffffff">' || head || '</span>'
    else '<span style="display:block;font-size:18px;line-height:1.3;font-weight:600;color:#d9e7f8">' || m[1] || ' </span><span class="amt" style="display:block;padding-top:6px;font-size:64px;line-height:1;font-weight:800;letter-spacing:-.03em;color:#ffd84d">' || m[2] || '</span>' end;
  -- the facts in the sentence become short rows. A sentence these patterns don't know is shown as it is
  m := regexp_match(line, 'just paid (.+), and ([0-9]+%) of it is yours');
  if m is not null then rows := array['Student paid', m[1], 'Your share', m[2], 'Your code', k, 'Payday', '1st of the month']; end if;
  m := regexp_match(line, '^A student started (.+) with .+ You earn ([0-9]+%) of what they pay for their first ([0-9]+ months)');
  if m is not null then rows := array['Their plan', m[1], 'You earn', m[2] || ' for ' || m[3], 'Starts', 'First payment', 'Your code', k]; end if;
  if rows is null then
    b := '<tr><td class="txt px" style="padding:28px 36px 0;font-size:16px;line-height:1.5;color:#33445a;">' || replace(replace(line, ' with ' || k, ''), ' The full list is on your account page.', '') || '</td></tr>';
  else
    b := '<tr><td class="px" style="padding:16px 36px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
    for i in 1 .. array_length(rows, 1) / 2 loop
      b := b || '<tr><td class="low' || case when i > 1 then ' rule' else '' end || '" style="padding:13px 0;font-size:16px;line-height:1.3;color:#5a6b80;' || case when i > 1 then 'border-top:1px solid #dde6f1;' else '' end || '">' || rows[2 * i - 1]
        || '</td><td class="ink' || case when i > 1 then ' rule' else '' end || '" align="right" style="padding:13px 0;font-size:16px;line-height:1.3;font-weight:700;color:#14263d;' || case when i > 1 then 'border-top:1px solid #dde6f1;' else '' end || '">' || rows[2 * i] || '</td></tr>';
    end loop;
    b := b || '</table></td></tr>';
  end if;
  perform public.sr_mail(em, subject, replace(replace($html$<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
@font-face{font-family:'Archivo';font-weight:100 900;src:url(https://myseniorresident.com/assets/fonts/archivo-latin.woff2) format('woff2');}
:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (max-width:480px){.px{padding-left:24px !important;padding-right:24px !important;} .amt{font-size:46px !important;}}
@media (prefers-color-scheme:dark){
.bg{background:#0d1826 !important;} .card{background:#17263b !important;border-color:#33496a !important;} .top{background:#1f3a5f !important;}
.ink{color:#ffffff !important;} .txt{color:#d3deec !important;} .low{color:#9fb0c6 !important;} .rule{border-color:#33496a !important;}
.cta{background:#ffd84d !important;} .cta a{color:#14263d !important;}}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:#e3edf8;font-family:'Archivo',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#14263d;">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" bgcolor="#e3edf8" style="background:#e3edf8;">
<tr><td align="center" style="padding:36px 14px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 0 18px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;"><img src="https://myseniorresident.com/assets/icon128.png" width="36" height="36" alt="" style="display:block;"></td>
<td class="ink" style="vertical-align:middle;padding-left:10px;font-size:17px;font-weight:700;letter-spacing:-.01em;color:#14263d;">My Senior Resident</td>
</tr></table>
</td></tr>
<tr><td>
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background:#ffffff;border:2px solid #14263d;border-radius:14px;border-collapse:separate;overflow:hidden;">
<tr><td class="top px" bgcolor="#14263d" style="background:#14263d;border-radius:11px 11px 0 0;padding:34px 36px 36px;"><h1 style="margin:0;font-size:32px;">{{head}}</h1></td></tr>
{{body}}
<tr><td class="px" style="padding:20px 36px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="cta" align="center" bgcolor="#ffd84d" style="background:#ffd84d;border-radius:6px;"><a href="https://myseniorresident.com/app/#account" style="display:block;padding:16px 30px;font-size:17px;font-weight:700;color:#14263d;text-decoration:none;">See all your sales</a></td></tr></table>
</td></tr>
</table>
</td></tr>
<tr><td class="low" align="center" style="padding:18px 4px 0;font-size:13px;line-height:1.6;color:#4d5f76;">Sent because you share our code. Reply to stop.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>$html$, '{{head}}', h), '{{body}}', b), kind);
exception when others then null;   -- an email problem must never lose a sale
end $$;

-- works out what one subscription's payments are worth to its creator. Tells the creator about new ones
create or replace function public.sr_creator_count(s text) returns void
language plpgsql security definer set search_path = public as $$
declare u sr_creator_uses; c sr_creators; r record; t0 timestamptz;
begin
  select * into u from sr_creator_uses where sub = s; if not found then return; end if;
  select * into c from sr_creators where code = u.code;
  select min(at) into t0 from sr_creator_sales where sub = s and amount > 0;
  for r in select * from sr_creator_sales where sub = s order by at for update loop
    continue when r.at >= t0 + make_interval(months => c.months) - interval '2 days';   -- their months are over
    update sr_creator_sales set cut = round((amount - refunded) * c.pct / 100.0), counted = true where inv = r.inv;
    if not r.counted and r.amount > r.refunded then
      perform sr_creator_mail(c.code, 'You earned ' || sr_cash(round((r.amount - r.refunded) * c.pct / 100.0)::bigint, r.cur) || ' with ' || c.code, 'You earned ' || sr_cash(round((r.amount - r.refunded) * c.pct / 100.0)::bigint, r.cur),
        'A student who used your code just paid ' || sr_cash(r.amount - r.refunded, r.cur) || ', and ' || c.pct || '% of it is yours. We pay on the 1st of every month.', 'Creator sale');
    end if;
  end loop;
end $$;

-- called by the Stripe webhook only
create or replace function public.sr_creator_use(p_promo text, p_sub text, p_cus text, p_plan text, p_uid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c sr_creators;
begin
  perform pg_advisory_xact_lock(hashtext('sr_creator:' || p_sub));   -- the checkout and its payment can arrive in the same second
  select * into c from sr_creators where promo = p_promo; if not found then return 'none'; end if;
  if exists (select 1 from sr_codes where code = c.free_code and used_by = p_uid) then return 'self'; end if;   -- nobody earns on their own plan
  insert into sr_creator_uses (sub, cus, code, plan) values (p_sub, p_cus, c.code, p_plan) on conflict (sub) do nothing;
  if found then perform sr_creator_mail(c.code, 'Someone just used your code ' || c.code, 'Someone just used your code', 'A student started ' || initcap(p_plan) || ' with ' || c.code || '. You earn ' || c.pct || '% of what they pay for their first ' || c.months || ' months, starting with their first payment.', 'Creator code used'); end if;
  perform sr_creator_count(p_sub);
  return 'ok';
end $$;
create or replace function public.sr_creator_paid(p_inv text, p_sub text, p_cus text, p_amount int, p_cur text, p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_amount, 0) <= 0 then return 'zero'; end if;
  perform pg_advisory_xact_lock(hashtext('sr_creator:' || p_sub));
  delete from sr_creator_sales s where s.at < now() - interval '30 days' and not exists (select 1 from sr_creator_uses u where u.sub = s.sub);   -- payments that had no creator
  insert into sr_creator_sales (inv, sub, cus, amount, cur, at) values (p_inv, p_sub, p_cus, p_amount, lower(p_cur), p_at) on conflict (inv) do nothing;
  perform sr_creator_count(p_sub);
  return 'ok';
end $$;
create or replace function public.sr_creator_refund(p_cus text, p_amount int, p_refunded int, p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare r sr_creator_sales;
begin
  select * into r from sr_creator_sales where cus = p_cus and amount = p_amount order by abs(extract(epoch from at - p_at)) limit 1 for update;
  if not found then return 'none'; end if;
  update sr_creator_sales set refunded = least(amount, greatest(refunded, p_refunded)) where inv = r.inv;
  perform sr_creator_count(r.sub);
  return 'ok';
end $$;

-- what the signed-in creator sees. Never says who the student is
create or replace function public.sr_my_code() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c sr_creators;
begin
  if auth.uid() is null then return null; end if;
  select k.* into c from sr_creators k join sr_codes f on f.code = k.free_code where f.used_by = auth.uid(); if not found then return null; end if;
  return jsonb_build_object('code', c.code, 'pct', c.pct, 'months', c.months, 'how', c.pay_how, 'to', c.pay_to,
    'uses', (select count(*) from sr_creator_uses where code = c.code),
    'totals', (select coalesce(jsonb_agg(t), '[]') from (select s.cur, sum(s.cut)::int earned, sum(s.paid)::int paid from sr_creator_sales s join sr_creator_uses u using (sub) where u.code = c.code and s.counted group by s.cur order by s.cur) t),
    'log', (select coalesce(jsonb_agg(l order by l.at desc), '[]') from (
      select * from (select u.at, 'use' kind, u.plan, null::int amount, null::int refunded, null::text cur, null::int cut, null::boolean paid from sr_creator_uses u where u.code = c.code
      union all select s.at, 'sale', u.plan, s.amount, s.refunded, s.cur, s.cut, s.paid_at is not null from sr_creator_sales s join sr_creator_uses u using (sub) where u.code = c.code and s.counted) x order by at desc limit 200) l));
end $$;
create or replace function public.sr_my_payout(p_how text, p_to text) returns text
language plpgsql security definer set search_path = public as $$
declare t text := lower(trim(coalesce(p_to, '')));
begin
  if auth.uid() is null then return 'signin'; end if;
  if p_how is null or p_how not in ('paypal','wise','interac') or t !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$' or length(t) > 200 then return 'bad'; end if;
  update sr_creators k set pay_how = p_how, pay_to = t from sr_codes f where f.code = k.free_code and f.used_by = auth.uid();
  return case when found then 'ok' else 'none' end;
end $$;

-- payday is the 1st. A student can ask for a refund for 48 hours, so a sale from the last two days of a month waits for the next payday
create or replace function public.sr_creator_cutoff() returns timestamptz language sql stable set search_path = public as $$
  select date_trunc('month', now() at time zone 'America/Winnipeg') at time zone 'America/Winnipeg' - interval '2 days' $$;
-- the owner's list: who is owed what for payday
create or replace function public.sr_creator_owed() returns table (code text, cur text, uses int, earned int, owed int, later int, pay_how text, pay_to text, email text)
language sql stable security definer set search_path = public, auth as $$
  select c.code, s.cur, (select count(*)::int from sr_creator_uses x where x.code = c.code), coalesce(sum(s.cut), 0)::int,
    coalesce(sum(s.cut - s.paid) filter (where s.at < sr_creator_cutoff()), 0)::int,
    coalesce(sum(s.cut - s.paid) filter (where s.at >= sr_creator_cutoff()), 0)::int,
    c.pay_how, c.pay_to, a.email::text
  from sr_creators c join sr_creator_uses u on u.code = c.code left join sr_creator_sales s on s.sub = u.sub and s.counted
    left join sr_codes f on f.code = c.free_code left join auth.users a on a.id = f.used_by
  group by c.code, s.cur, c.pay_how, c.pay_to, a.email $$;
create or replace function public.sr_admin_creators() returns setof jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.sr_is_admin() is not true then return; end if;
  return query select to_jsonb(o) from sr_creator_owed() o order by o.owed desc, o.uses desc, o.code;
end $$;
-- the amount is sent back, so a payment that changed since the list was opened is never marked by mistake
create or replace function public.sr_admin_creator_paid(p_code text, p_cur text, p_owed int) returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.sr_is_admin() is not true then return 'admin'; end if;
  perform 1 from sr_creators where code = p_code for update;
  select o.owed into n from sr_creator_owed() o where o.code = p_code and o.cur = p_cur;
  if n is null or n <> p_owed or n <= 0 then return 'changed'; end if;
  update sr_creator_sales s set paid = s.cut, paid_at = coalesce(s.paid_at, now()) from sr_creator_uses u
    where u.sub = s.sub and u.code = p_code and s.cur = p_cur and s.counted and s.paid <> s.cut and s.at < sr_creator_cutoff();
  perform sr_creator_mail(p_code, 'Your ' || sr_cash(n, p_cur) || ' is on its way', 'You have been paid ' || sr_cash(n, p_cur), 'This covers every sale with ' || p_code || ' up to two days before the end of last month. The full list is on your account page.', 'Creator payout');
  return 'ok';
end $$;
-- the 1st: a message to the owner's phone when somebody is owed 30 or more
create or replace function public.sr_creator_payday() returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(distinct code) into n from sr_creator_owed() where owed >= 3000;
  if n > 0 then perform sr_ntfy('Pay your creators today', n || case when n = 1 then ' creator is' else ' creators are' end || ' owed money. Open the dashboard, Creators.', 'moneybag', 'https://myseniorresident.com/app/hq.html#creators'); end if;
end $$;
select cron.schedule('sr-creator-payday', '0 15 1 * *', 'select public.sr_creator_payday()');

revoke all on function public.sr_cash(bigint, text), public.sr_creator_mail(text, text, text, text, text), public.sr_creator_count(text), public.sr_creator_use(text, text, text, text, uuid), public.sr_creator_paid(text, text, text, int, text, timestamptz),
  public.sr_creator_refund(text, int, int, timestamptz), public.sr_creator_owed(), public.sr_creator_cutoff(), public.sr_creator_payday(), public.sr_my_code(), public.sr_my_payout(text, text), public.sr_admin_creators(), public.sr_admin_creator_paid(text, text, int) from public, anon, authenticated;
grant execute on function public.sr_creator_use(text, text, text, text, uuid), public.sr_creator_paid(text, text, text, int, text, timestamptz), public.sr_creator_refund(text, int, int, timestamptz) to service_role;
grant execute on function public.sr_my_code(), public.sr_my_payout(text, text), public.sr_admin_creators(), public.sr_admin_creator_paid(text, text, int) to authenticated;

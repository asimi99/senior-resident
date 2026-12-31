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
declare em text;
begin
  select u.email into em from sr_creators c join sr_codes f on f.code = c.free_code join auth.users u on u.id = f.used_by where c.code = k;
  if em is null then return; end if;
  perform public.sr_mail(em, subject, '<!DOCTYPE html><html lang="en"><body style="margin:0;padding:32px 16px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Helvetica,Arial,sans-serif;color:#14263d"><div style="max-width:520px;margin:0 auto"><p style="margin:0 0 20px;font-size:15px;font-weight:700">My Senior Resident</p><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">' || head || '</h1><p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#3b4b60">' || line || '</p><a href="https://myseniorresident.com/app/#account" style="display:inline-block;background:#14263d;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 24px;border-radius:8px">See all your sales</a><p style="margin:26px 0 0;font-size:12px;line-height:1.6;color:#8494a8">You get this because you share the code ' || k || '. Reply to this email if you want them to stop.</p></div></body></html>', kind);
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

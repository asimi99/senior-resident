// Supabase Edge Function "sr-stripe": the Stripe webhook that turns a payment into a plan.
// Deploy with JWT verification OFF.
// Secrets: STRIPE_WEBHOOK_SECRET (from the webhook you add in Stripe), STRIPE_SECRET_KEY (restricted key: read
// subscriptions and payment methods, write subscriptions), CHIEF_PRICE_ID (the Chief plan's monthly price, CAD).
// In Stripe, send these events to .../functions/v1/sr-stripe:
//   checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, charge.refunded
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

async function verify(payload: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(parts.t + "." + payload));
  const hex = [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (hex.length !== parts.v1.length) return false;
  let diff = 0; for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

const SK = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
async function stripe(path: string, form?: Record<string, string>, method = form ? "POST" : "GET") {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method,
    headers: { authorization: "Bearer " + SK, "content-type": "application/x-www-form-urlencoded" },
    body: form ? new URLSearchParams(form) : undefined,
  });
  return r.ok ? r.json() : null;
}
const CHIEF_USD = "price_1UsHd1RxTGvq4IdM0kgEA7Xq";   // Chief at US$30, sold outside Canada. Not a secret
function tierOf(sub: any) {
  const chief = [Deno.env.get("CHIEF_PRICE_ID"), CHIEF_USD].filter(Boolean);
  const items = sub?.items?.data ?? [];
  return items.some((i: any) => chief.includes(i?.price?.id)) ? "chief" : "pro";
}
// what a subscription is worth right now: free, trial (Resident), chief_trial, pro or chief
function planOf(sub: any) {
  if (!["active", "trialing", "past_due"].includes(sub?.status)) return "free";
  const t = tierOf(sub);
  return sub.status === "trialing" ? (t === "chief" ? "chief_trial" : "trial") : t;
}
// three spare days, so a slow renewal never cuts anyone off
function endOf(sub: any) {
  const it = sub?.items?.data?.[0];
  // a card that failed gets the three days from the day it was due, not the month nobody paid for
  const end = sub?.status === "past_due" ? (sub.current_period_start ?? it?.current_period_start) : (sub?.current_period_end ?? it?.current_period_end);
  return planOf(sub) !== "free" && end ? new Date((Number(end) + 3 * 86400) * 1000).toISOString() : null;
}

const idOf = (x: any) => (typeof x === "string" ? x : x?.id) ?? null;
// the promotion code typed at checkout, by its Stripe id. The subscription is only asked when the checkout message does not say
async function promoOf(o: any) {
  const at = (l: any) => (Array.isArray(l) ? l : []).map((d: any) => idOf(d?.promotion_code)).find(Boolean) ?? null;
  if (Array.isArray(o.discounts)) return at(o.discounts);
  const s = SK ? await stripe("subscriptions/" + o.subscription + "?expand[]=discounts") : null;
  return at(s?.discounts) ?? idOf(s?.discount?.promotion_code);
}
// creators' sales live in the database (supabase/creator-sales.sql). Every call can safely be sent twice
async function creator(admin: any, fn: string, args: Record<string, unknown>) {
  const { error } = await admin.rpc(fn, args);
  if (error) console.error("sr-stripe", fn, String(error.message ?? error).slice(0, 200));
  return !error;
}

// A message that failed opens a ticket, which rings the owner's phone. One ticket an hour for each kind, because Stripe sends it again and again
async function ticket(kind: string, body: string) {
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), tag = "pay:" + kind + ":" + new Date().toISOString().slice(0, 13);
    const { data } = await db.from("sr_feedback").select("id").eq("meta->>tag", tag).limit(1);
    if (!data?.length) await db.from("sr_feedback").insert({ user_id: null, kind: "problem", body: "Automatic ticket: " + body, meta: { auto: true, source: "error", feature: "payment", tag } });
  } catch { /* a ticket problem must never change the answer Stripe gets */ }
}

Deno.serve(async (req) => {
  let r: Response;
  try { r = await handle(req); } catch (e) { console.error("sr-stripe", String(e).slice(0, 300)); r = new Response("error", { status: 500 }); }   // Stripe sends it again
  if (r.status >= 500) await ticket("failed", "a payment message from Stripe could not be used (" + (await r.clone().text()) + "). Someone may have paid without getting their plan. Stripe tries again by itself for up to 3 days.");
  else if (r.status === 400 && req.headers.has("stripe-signature")) await ticket("signature", "a payment message did not carry the right Stripe signature. If Stripe shows failed deliveries, the webhook secret in Supabase is wrong. If it shows none, someone is trying to fake one.");
  return r;
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  const payload = await req.text();
  if (!secret || !(await verify(payload, req.headers.get("stripe-signature") ?? "", secret))) return new Response("bad signature", { status: 400 });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const ev = JSON.parse(payload); let o = ev.data?.object ?? {};
  const now = new Date().toISOString();

  if (ev.type === "checkout.session.completed" && o.client_reference_id) {
    if (!o.subscription) return new Response("ok");   // plans are only ever subscriptions
    let sub = SK ? await stripe("subscriptions/" + o.subscription) : null;
    if (!sub) return new Response("stripe", { status: 500 });   // Stripe sends it again, rather than us guessing the plan
    // paid twice (an old tab, a phone and a laptop): one plan is kept, the newer one, and the other stops billing before it is lost from view
    if (o.subscription) {
      const { data: prior } = await admin.from("sr_profiles").select("stripe_sub").eq("user_id", o.client_reference_id).maybeSingle();
      if (prior?.stripe_sub && prior.stripe_sub !== o.subscription) {
        const old = await stripe("subscriptions/" + prior.stripe_sub);
        if (old && planOf(old) !== "free") {
          const late = Number(old.created ?? 0) > Number(sub?.created ?? 0);   // this message arrived after a newer purchase
          if (!(await stripe("subscriptions/" + (late ? o.subscription : prior.stripe_sub), undefined, "DELETE"))) return new Response("stripe", { status: 500 });
          if (late) return new Response("ok");
        }
      }
    }
    // one trial per account too, whatever card is used: a second one ends when the first did, which is usually right now.
    // The first trial's subscription is kept under the account's id, so a message Stripe sends twice changes nothing
    if (sub?.status === "trialing") {
      const key = "acct:" + o.client_reference_id;
      const { data: seen, error: se } = await admin.from("sr_trial_cards").select("stripe_customer").eq("fingerprint", key).maybeSingle();
      if (se) return new Response("db", { status: 500 });
      if (!seen) {
        const { error: ie } = await admin.from("sr_trial_cards").insert({ fingerprint: key, user_id: o.client_reference_id, stripe_customer: o.subscription });
        if (ie) return new Response("db", { status: 500 });
      } else if (seen.stripe_customer !== o.subscription) {
        const first = await stripe("subscriptions/" + seen.stripe_customer);
        if (!first) return new Response("stripe", { status: 500 });
        const end = Number(first.trial_end ?? 0), left = end > Date.now() / 1000 + 60;
        sub = await stripe("subscriptions/" + o.subscription, { trial_end: left ? String(end) : "now", proration_behavior: "none" });
        if (!sub) return new Response("stripe", { status: 500 });
      }
    }
    const { error } = await admin.from("sr_profiles").upsert({
      user_id: o.client_reference_id, plan: planOf(sub),
      stripe_customer: o.customer ?? null, stripe_sub: o.subscription ?? null, current_period_end: endOf(sub), updated_at: now,
    });
    if (error) return new Response("db", { status: 500 });
    // a creator's code: remember whose, before the discount runs out and Stripe drops it from the subscription
    const promo = await promoOf(o);
    if (promo && !(await creator(admin, "sr_creator_use", { p_promo: promo, p_sub: o.subscription, p_cus: idOf(o.customer), p_plan: tierOf(sub) === "chief" ? "chief" : "resident", p_uid: o.client_reference_id }))) return new Response("creator use", { status: 500 });
  } else if (ev.type === "invoice.paid") {
    const sub = idOf(o.subscription ?? o.parent?.subscription_details?.subscription);
    if (sub && o.amount_paid > 0 && !(await creator(admin, "sr_creator_paid", { p_inv: o.id, p_sub: sub, p_cus: idOf(o.customer), p_amount: o.amount_paid, p_cur: o.currency, p_at: new Date(Number(o.status_transitions?.paid_at ?? o.created) * 1000).toISOString() }))) return new Response("creator sale", { status: 500 });
  } else if (ev.type === "charge.refunded") {
    if (o.customer && !(await creator(admin, "sr_creator_refund", { p_cus: idOf(o.customer), p_amount: o.amount, p_refunded: o.amount_refunded, p_at: new Date(Number(o.created) * 1000).toISOString() }))) return new Response("creator refund", { status: 500 });
  } else if (ev.type === "customer.subscription.created" || ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
    // messages can arrive late or out of order, so what counts is the subscription as Stripe has it now, not the copy inside the message
    if (ev.type !== "customer.subscription.deleted") {
      const fresh = await stripe("subscriptions/" + o.id);
      if (!fresh) return new Response("stripe", { status: 500 });
      o = fresh;
    }
    // one trial per card: a card that already had a trial on any account gets charged now instead
    if (ev.type === "customer.subscription.created" && o.status === "trialing" && SK) {
      const pmId = typeof o.default_payment_method === "string" ? o.default_payment_method : o.default_payment_method?.id;
      const pm = pmId ? await stripe("payment_methods/" + pmId) : null;
      if (pmId && !pm) return new Response("stripe", { status: 500 });   // sent again, rather than a trial nobody checked
      // Link and the like hide the card, so the account they are paid from is remembered instead
      const payer = String(pm?.[pm?.type]?.email ?? pm?.billing_details?.email ?? "").trim().toLowerCase();
      const fp = pm?.card?.fingerprint ?? (payer ? pm.type + ":" + payer : null);
      if (fp) {
        const { data: seen, error: se } = await admin.from("sr_trial_cards").select("stripe_customer").eq("fingerprint", fp).maybeSingle();
        if (se) return new Response("db", { status: 500 });
        if (seen && seen.stripe_customer !== o.customer) {
          if (!(await stripe("subscriptions/" + o.id, { trial_end: "now", proration_behavior: "none" }))) return new Response("stripe", { status: 500 });
          return new Response("ok");   // the update event that follows sets the paid plan
        }
        if (!seen) await admin.from("sr_trial_cards").insert({ fingerprint: fp, stripe_customer: o.customer });
      }
    }
    // an older subscription ending must not switch off a newer one on the same card
    if (ev.type !== "customer.subscription.created" && (planOf(o) === "free" || ev.type.endsWith("deleted"))) {
      const { data: prof } = await admin.from("sr_profiles").select("stripe_sub").eq("stripe_customer", o.customer).maybeSingle();
      if (prof?.stripe_sub && prof.stripe_sub !== o.id) return new Response("ok");
    }
    const gone = ev.type === "customer.subscription.deleted";
    const { error } = await admin.from("sr_profiles").update({
      plan: gone ? "free" : planOf(o), stripe_sub: o.id,
      current_period_end: gone ? null : endOf(o), updated_at: now,
    }).eq("stripe_customer", o.customer);
    if (error) return new Response("db", { status: 500 });
  }
  return new Response("ok");
}

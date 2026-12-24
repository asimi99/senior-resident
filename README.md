# My Senior Resident

A reasoning coach that sits beside your question bank and walks you to the answer one decision at a time.

- `index.html` landing page, pricing, install
- `app/` the coach (web app, and the page the extension shows in its side panel)
- `extension/senior-resident/` Chrome extension (Manifest V3), zipped as `extension/senior-resident.zip`
- `supabase/` database schema, the `resident` coach function and the `sr-stripe` webhook
- `config.js` prices, free allowance, Stripe links and the billing switch

## Turning on payments

1. Supabase SQL editor: run `supabase/senior-resident.sql`.
2. Supabase Edge Functions: deploy `resident` and `sr-stripe`, both with JWT verification off. Secrets: `ANTHROPIC_API_KEY`, `BILLING_LIVE=true`, `STRIPE_WEBHOOK_SECRET`.
3. Stripe: create a Pro product with a monthly price, make a Payment Link for it, and add a webhook to `.../functions/v1/sr-stripe` for `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`.
4. `config.js`: paste the link (and the customer portal link), set `BILLING_LIVE: true`.

Until then everyone has full access and Upgrade collects a waitlist.

## Website and portal
- The website (index.html, how.html, pricing.html at the root) is static HTML built from app/home.js. After changing home.js, serve the repo root on port 8811 and run `python3 build/landing.py`.
- The portal is /app/. Signed out, it allows one coached question per browser, then asks for a free account. #try, #signin, #signup, #plan, #exam and #stats open that part of the portal.


## Usage dashboard
1. Supabase SQL editor: run `supabase/usage-tracking.sql`.
2. In the same editor, add yourself as admin with one line (your sign-in email, not committed here):
   `insert into public.sr_admins (email) values ('YOUR SIGN-IN EMAIL');`
3. Redeploy the `resident` Edge Function from `supabase/functions/resident/index.ts` (JWT verification stays off).
4. Open https://myseniorresident.com/app/admin.html while signed in to the app with that email.
A phone alert with yesterday's numbers goes to the ntfy topic at 7 am Winnipeg time.
Costs are estimates. Adjust with the secrets PRICE_DEFAULT_IN, PRICE_DEFAULT_OUT, PRICE_QUICK_IN, PRICE_QUICK_OUT (US dollars per million tokens).

## Feedback portal

1. Supabase SQL editor: run `supabase/feedback-portal.sql`.
2. Open https://myseniorresident.com/app/feedback.html while signed in with an admin email. Every report gets a first read and a back-end check when the page opens. Nothing is closed or deleted except by hand.

## MSR dashboard (admin)

1. Supabase SQL editor: run `supabase/hq.sql`.
2. Open https://myseniorresident.com/app/hq.html signed in with an admin email. It updates live.

## Usage analytics

Run `supabase/traffic.sql` once. Every page loads `assets/track.js`, which logs anonymous views, clicks and first clicks to `sr_hits`. The MSR dashboard shows them.

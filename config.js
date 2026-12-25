/* My Senior Resident settings. Everything here is safe to publish. */
window.SR_CONFIG = {
  SUPABASE_URL: 'https://ldvuigiqzloupwpfucfh.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxkdnVpZ2lxemxvdXB3cGZ1Y2ZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4NzAzMDIsImV4cCI6MjExMDQ0NjMwMn0.JRB5LnBEPUc8Z358HwRkua81dM9Yc8-7slXA29zXbzo',
  GOOGLE_CLIENT_ID: '62251828530-6cshlc720afjq3k75ek0fsep1pv9krma.apps.googleusercontent.com',
  SITE: 'https://myseniorresident.com/',

  /* Billing. While BILLING_LIVE is false everyone has full access and Upgrade collects a waitlist.
     To start charging: deploy supabase/functions, run supabase/senior-resident.sql, the live
     Payment Links below are only used once BILLING_LIVE is true. */
  BILLING_LIVE: false,
  APPLE_SIGNIN: true,   // Sign in with Apple (Services ID com.myseniorresident.web, key MF94L2RLXN, secret renews before June 1 2027)
  BETA: false,          // the free beta ended Dec 24, 2026. Paid plans are shown with their prices.
  BETA_DAILY: 5,        // beta questions a day before any feedback (the server's BETA_DAILY secret is what counts)
  BETA_PER_FEEDBACK: 5, // extra questions a day for each feedback note of 40+ characters
  BETA_MAX_BONUS: 35,   // most extra a day from feedback, so 40 a day at most
  FREE_DAILY: 3,
  FREE_MONTHLY: 30,
  PRO_DAILY: 20,
  PRO_MONTHLY: 400,
  CHIEF_DAILY: 40,
  CHIEF_MONTHLY: 550,
  CURRENCY: 'CAD',
  PRICE_MONTH: 20,
  PRICE_FELLOW: 30,
  TRIAL_DAYS: 7,        // one free trial of Resident or Chief, one per card (card needed at Stripe checkout)
  TRIAL_EXAM_QS: 10,    // during a trial, only this many questions of a PDF become an exam
  STRIPE_LINK: 'https://buy.stripe.com/dRmdRb1OM0AV9cGbI3b3q03',        // LIVE Resident plan Payment Link (7-day trial, promo codes allowed)
  STRIPE_LINK_CHIEF: 'https://buy.stripe.com/cNi5kFbpm3N7gF89zVb3q02',  // LIVE Chief plan Payment Link (7-day trial, promo codes allowed)
  /* Stripe test mode. Open the app with ?billing=test to turn billing on in this browser only
     (pay with Stripe's test card 4242 4242 4242 4242). ?billing=off turns it back off. */
  STRIPE_TEST_LINK: 'https://buy.stripe.com/test_fZu8wIcYicSSeul1arfAc00',
  STRIPE_TEST_LINK_CHIEF: 'https://buy.stripe.com/test_8x228k9M66uu0Dvf1hfAc01',
  STRIPE_PORTAL: ''
};

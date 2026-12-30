/* My Senior Resident settings. Everything here is safe to publish. */
window.SR_CONFIG = {
  SUPABASE_URL: 'https://ldvuigiqzloupwpfucfh.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxkdnVpZ2lxemxvdXB3cGZ1Y2ZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4NzAzMDIsImV4cCI6MjExMDQ0NjMwMn0.JRB5LnBEPUc8Z358HwRkua81dM9Yc8-7slXA29zXbzo',
  GOOGLE_CLIENT_ID: '62251828530-6cshlc720afjq3k75ek0fsep1pv9krma.apps.googleusercontent.com',
  SITE: 'https://myseniorresident.com/',

  /* Billing. The BILLING_LIVE secret in Supabase must say the same.
     While false, everyone has full access and the live Payment Links below are not used. */
  BILLING_LIVE: true,
  APPLE_SIGNIN: true,   // Sign in with Apple (Services ID com.myseniorresident.web, key MF94L2RLXN, secret renews before June 1 2027)
  FREE_DAILY: 3,
  FREE_MONTHLY: 30,
  PRO_DAILY: 20,
  PRO_MONTHLY: 400,
  CHIEF_DAILY: 40,
  CHIEF_MONTHLY: 550,
  CURRENCY: 'CAD',      // Canada, and anyone we cannot place. Becomes 'USD' outside Canada, see the end of this file
  PRICE_MONTH: 20,
  PRICE_FELLOW: 30,
  TRIAL_DAYS: 7,        // one free trial of Resident or Chief, one per card (card needed at Stripe checkout)
  TRIAL_EXAM_QS: 10,    // during a trial, only this many questions of a PDF become an exam
  STRIPE_LINK: 'https://buy.stripe.com/dRmdRb1OM0AV9cGbI3b3q03',        // LIVE Resident plan Payment Link (7-day trial, promo codes allowed)
  STRIPE_LINK_CHIEF: 'https://buy.stripe.com/cNi5kFbpm3N7gF89zVb3q02',  // LIVE Chief plan Payment Link (7-day trial, promo codes allowed)
  STRIPE_LINK_USD: 'https://buy.stripe.com/aFa00lctq6Zj60udQbb3q04',        // the same Resident plan at US$20, for everyone outside Canada
  STRIPE_LINK_CHIEF_USD: 'https://buy.stripe.com/cNi14pfFC6Zj60ucM7b3q05',  // the same Chief plan at US$30
  /* Stripe test mode. Open the app with ?billing=test to turn billing on in this browser only
     (pay with Stripe's test card 4242 4242 4242 4242). ?billing=off turns it back off. */
  STRIPE_TEST_LINK: 'https://buy.stripe.com/test_fZu8wIcYicSSeul1arfAc00',
  STRIPE_TEST_LINK_CHIEF: 'https://buy.stripe.com/test_8x228k9M66uu0Dvf1hfAc01',
  STRIPE_PORTAL: ''
};

/* Prices are the same number in two currencies: Canadian dollars in Canada, US dollars everywhere else.
   The country comes from our own Supabase address, which says where the visit is from. It is asked once a day,
   and only the two-letter country is kept, in this browser. If it cannot be asked, a computer set to a Canadian
   time zone or language sees Canadian dollars, and so does one that says nothing useful. */
(function(){
  var C = window.SR_CONFIG, KEY = 'sr_country', DAY = 864e5;
  function show(){ [].forEach.call(document.querySelectorAll('[data-cur]'), function(e){ e.textContent = C.CURRENCY; }); }
  function set(cur){
    var was = C.CURRENCY; C.CURRENCY = cur; C.CURRENCY_KNOWN = true; show(); document.documentElement.classList.remove('curwait');
    if (was !== cur) document.dispatchEvent(new Event('sr-currency'));
  }
  function guess(){
    var z = '', l = (navigator.languages || [navigator.language || '']).join();
    try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch(e){}
    var canada = /^Canada\/|^America\/(Toronto|Montreal|Vancouver|Winnipeg|Edmonton|Calgary|Halifax|Moncton|Glace_Bay|Goose_Bay|St_Johns|Regina|Swift_Current|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Yellowknife|Inuvik|Cambridge_Bay|Iqaluit|Pangnirtung|Rankin_Inlet|Resolute|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Coral_Harbour|Blanc-Sablon)$/;
    return canada.test(z) || /-CA\b/i.test(l) || !/\//.test(z) || /^Etc\//.test(z) ? 'CAD' : 'USD';
  }
  document.addEventListener('DOMContentLoaded', show);   // anything on the page below this script
  var kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch(e){}
  var age = kept ? Date.now() - kept.at : -1;
  if (kept && /^[A-Z]{2}$/.test(kept.c) && age >= 0 && age < DAY) return set(kept.c === 'CA' ? 'CAD' : 'USD');
  var stop = window.AbortController ? new AbortController() : null, t = setTimeout(function(){ if (stop) stop.abort(); }, 2500);
  fetch(C.SUPABASE_URL + '/cdn-cgi/trace', { cache:'no-store', credentials:'omit', signal: stop ? stop.signal : undefined })
    .then(function(r){ if (!r.ok) throw 0; return r.text(); })
    .then(function(x){
      var m = x.match(/^loc=([A-Z]{2})$/m); if (!m || m[1] === 'XX') throw 0;
      try { localStorage.setItem(KEY, JSON.stringify({ c:m[1], at:Date.now() })); } catch(e){}
      return m[1] === 'CA' ? 'CAD' : 'USD';
    })
    .catch(guess).then(function(cur){ clearTimeout(t); set(cur); });
})();

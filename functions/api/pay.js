// GET  /api/pay                      -> is the paywall on, and the price
// POST /api/pay { do: pass }         -> signed in: gives a member's browser its pass
//      { do: pass, session }         -> the same, straight after paying, without waiting for Stripe's message
//      { do: checkout } | { do: manage } -> a Stripe page to pay on, or to change or cancel the plan
//      { do: close }                 -> deleting the account: stops the plan so nobody is charged again
//      { do: out }                   -> forgets the pass on sign-out
import { whoIs } from './strategy.js';
import { PRICE, paywallOn, payReady, isOwner, memberOf, active, passFor, stripe, syncPlan, endPlan } from '../lib/pay.js';

const json = (o, status = 200, cookies = []) => { const h = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); cookies.forEach(c => h.append('Set-Cookie', c)); return new Response(JSON.stringify(o), { status, headers: h }); };
const jar = (name, value, age, more = '') => `${name}=${value}; Path=/; Max-Age=${age}; SameSite=Lax; Secure${more}`;

export const onRequestGet = ({ env }) => json({ on: paywallOn(env), price: PRICE });

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { b = null; } if (!b || typeof b !== 'object') return json({ error: 'bad' }, 400);
  if (b.do === 'out') return json({ ok: true }, 200, [jar('tf_pass', '', 0, '; HttpOnly'), jar('tf_in', '', 0)]);
  if (!payReady(env)) return json({ error: 'off' }, 503);
  const who = await whoIs(request.headers.get('Authorization')); if (!who) return json({ error: 'signin' }, 401);
  const uid = who.sub, site = new URL(request.url).origin;
  try {
    let m = await memberOf(env.DB, uid);
    if (b.do === 'pass') {
      if (!active(m) && typeof b.session === 'string' && /^cs_\w+$/.test(b.session)) {
        const s = await stripe(env, 'checkout/sessions/' + b.session); if (s.client_reference_id === uid && s.subscription) m = await syncPlan(env, typeof s.subscription === 'string' ? s.subscription : s.subscription.id);
      }
      const owner = await isOwner(who), ok = owner || active(m); if (!ok) return json({ member: false, was: !!m });
      const p = await passFor(env.DB, uid, owner ? Infinity : m.until + 3 * 86400), age = Math.max(60, p.exp - Math.floor(Date.now() / 1000));
      return json({ member: true, owner, paid: active(m), until: m?.until || 0, ending: !!m?.ending, late: m?.status === 'past_due' }, 200, [jar('tf_pass', p.value, age, '; HttpOnly'), jar('tf_in', '1', age)]);
    }
    if (b.do === 'close') { if (m) await endPlan(env, m); return json({ ok: true }, 200, [jar('tf_pass', '', 0, '; HttpOnly'), jar('tf_in', '', 0)]); }
    if (b.do === 'checkout') {
      // Until the paywall is on, only the owner can open the payment page, to try it
      if (!paywallOn(env) && !await isOwner(who)) return json({ error: 'off' }, 503);
      if (active(m)) return json({ member: true });
      const s = await stripe(env, 'checkout/sessions', { mode: 'subscription', 'line_items[0][price]': env.STRIPE_PRICE_ID, 'line_items[0][quantity]': '1', client_reference_id: uid, 'subscription_data[metadata][uid]': uid,
        success_url: site + '/join?' + (b.try === true ? 'try=1&' : '') + 'session={CHECKOUT_SESSION_ID}', cancel_url: site + '/join' + (b.try === true ? '?try=1' : ''), ...(m?.customer ? { customer: m.customer } : who.email ? { customer_email: who.email } : {}) });
      return json({ url: s.url });
    }
    if (b.do === 'manage') { if (!m?.customer) return json({ error: 'none' }, 404); return json({ url: (await stripe(env, 'billing_portal/sessions', { customer: m.customer, return_url: site + '/join' })).url }); }
    return json({ error: 'bad' }, 400);
  } catch (e) { console.log('pay', e.message); return json({ error: 'stripe' }, 502); }
}

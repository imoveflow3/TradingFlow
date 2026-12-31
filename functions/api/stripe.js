// POST /api/stripe: Stripe tells us here when someone pays, renews, misses a payment or cancels.
import { payReady, fromStripe, syncPlan } from '../lib/pay.js';
export async function onRequestPost({ request, env }) {
  if (!payReady(env)) return new Response('off', { status: 503 });
  const text = await request.text(); if (!await fromStripe(env, request.headers.get('Stripe-Signature'), text)) return new Response('bad signature', { status: 400 });
  const e = JSON.parse(text), o = e.data?.object || {}, id = e.type === 'checkout.session.completed' ? o.subscription : /^customer\.subscription\./.test(e.type) ? o.id : null;
  // A failure answers 500, and Stripe sends the message again later
  if (id) try { await syncPlan(env, id); } catch (x) { console.log('webhook', x.message); return new Response('try again', { status: 500 }); }
  return new Response('ok');
}

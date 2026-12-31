// Saved news and calendar files follow the paywall too. The backtest stays open: it is on the home page.
import { paywallOn, hasPass } from '../lib/pay.js';
export async function onRequest({ request, env }) {
  if (paywallOn(env) && !/\/backtest\.json$/.test(new URL(request.url).pathname) && !await hasPass(request, env)) return new Response('{"error":"pay"}', { status: 402, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  return env.ASSETS.fetch(request);
}

// Cloudflare Pages Function: /api/candles?symbol=EURUSD=X&interval=60m
// Proxies OHLC history for the scanner. Edge-cached per interval.
//
// Everything on the site came from one source (Yahoo) until Google News was
// found blocking Cloudflare's datacenter egress outright. One upstream deciding
// to refuse our IP range would take the whole scanner down, so this tries, in
// order:
//   1. Yahoo query1
//   2. Yahoo query2        (separate host — survives a single-host block)
//   3. Stooq CSV           (keyless, but daily/weekly bars only)
//   4. the stale edge copy (clearly labelled, better than a blank page)
//
// The response carries `source` and `fetchedAt` so the page can tell the user
// where the numbers came from instead of implying they are all equally live.

import { rollup } from '../../bots.js';
import { HYPER, hyperCandles } from '../lib/hyper.js';

const RANGE_FOR = {
  '1m': '2d', '5m': '5d', '15m': '1mo', '60m': '3mo', '1d': '1y', '1wk': '5y',
};
// ?deep=1 asks for as much history as Yahoo keeps, for the bot backtests.
export const DEEP_FOR = {
  '1m': '7d', '5m': '60d', '15m': '60d', '60m': '730d', '1d': '10y', '1wk': '10y',
};
// Yahoo sometimes returns nothing at all for a futures contract over a short
// range (gold: 1m over 2 days, 5m over 5 days) while a longer range works.
const WIDER = { '1m': ['7d', 2800], '5m': ['1mo', 1400] };
// Freshness matched to the timeframe: fast TFs cache briefly, slow TFs longer.
const TTL_FOR = {
  '1m': 25, '5m': 45, '15m': 60, '60m': 120, '1d': 300, '1wk': 600,
};
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

// Stooq only serves daily and coarser, and names instruments differently.
// Only symbols verified to return the same instrument are mapped; a wrong
// mapping would quietly feed the scanner a different market.
const STOOQ_SYMBOL = {
  'EURUSD=X': 'eurusd', 'GBPUSD=X': 'gbpusd', 'USDJPY=X': 'usdjpy',
  'USDCHF=X': 'usdchf', 'AUDUSD=X': 'audusd', 'USDCAD=X': 'usdcad',
  'NZDUSD=X': 'nzdusd', 'EURGBP=X': 'eurgbp', 'EURJPY=X': 'eurjpy',
  'GBPJPY=X': 'gbpjpy', 'BTC-USD': 'btcusd',
  '^GSPC': '^spx', '^NDX': '^ndq', '^DJI': '^dji',
};
const STOOQ_INTERVAL = { '1d': 'd', '1wk': 'w' };

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const symbol = (url.searchParams.get('symbol') || '').trim();
  const interval = (url.searchParams.get('interval') || '1d').trim();
  if (!symbol) return json({ error: 'symbol required' }, 400);
  if (!RANGE_FOR[interval]) return json({ error: 'bad interval' }, 400);

  const deep = url.searchParams.get('deep') === '1';
  const range = (deep ? DEEP_FOR : RANGE_FOR)[interval];

  const cacheKey = new Request(url.origin + '/api/candles?symbol=' + encodeURIComponent(symbol) + '&interval=' + interval + (deep ? '&deep=1' : ''));
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const { out, attempts } = await loadCandles(symbol, interval, range);

  if (!out) {
    // Serve the stale copy rather than nothing, flagged so the UI can say so.
    const stale = await cache.match(new Request(cacheKey.url), { ignoreMethod: true });
    if (stale) return stale;
    return json({ error: 'all sources failed', attempts }, 502);
  }

  out.fetchedAt = Date.now();
  const resp = json(out);
  resp.headers.set('Cache-Control', `public, max-age=${deep ? Math.max(900, TTL_FOR[interval]) : TTL_FOR[interval]}`);
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}

/** Prices for one market and timeframe, from whichever source answers first. */
export async function loadCandles(symbol, interval, range = RANGE_FOR[interval]) {
  const attempts = [];
  let out = null;
  if (HYPER[symbol]) {
    const deep = range === DEEP_FOR[interval], older = async fut => (await loadCandles(fut, '1wk' === interval ? '1d' : interval, (deep ? DEEP_FOR : RANGE_FOR)[interval === '1wk' ? '1d' : interval])).out;
    try {
      out = await hyperCandles(symbol, interval, deep, older);
      if (interval === '1wk') out = { ...out, ...rollup(out, '1W') };
      return { out, attempts };
    } catch (e) { attempts.push('hyperliquid: ' + e.message); }
    // Late prices beat no prices. The chart works out how old they are and says so.
    const r = await loadCandles(HYPER[symbol][1], interval, range);
    return { out: r.out, attempts: [...attempts, ...r.attempts] };
  }
  for (const host of ['query1', 'query2']) {
    const r = await tryYahoo(host, symbol, interval, range);
    attempts.push(host + ': ' + r.note);
    if (r.data) { out = r.data; out.source = 'yahoo/' + host; break; }
    if (r.empty && WIDER[interval] && range !== WIDER[interval][0]) {
      const [wide, keep] = WIDER[interval], w = await tryYahoo(host, symbol, interval, wide);
      attempts.push(host + ' ' + wide + ': ' + w.note);
      if (w.data) {
        out = w.data; out.source = 'yahoo/' + host;
        for (const f of ['t', 'o', 'h', 'l', 'c']) out[f] = out[f].slice(-keep);
        break;
      }
    }
  }
  if (!out && STOOQ_SYMBOL[symbol] && STOOQ_INTERVAL[interval]) {
    const r = await tryStooq(symbol, interval);
    attempts.push('stooq: ' + r.note);
    if (r.data) {
      out = r.data;
      out.source = 'stooq';
      out.sourceNote = 'Yahoo was unreachable — these are Stooq daily bars, which can differ slightly from your broker.';
    }
  }
  return { out, attempts };
}

async function tryYahoo(host, symbol, interval, range) {
  try {
    const yUrl = 'https://' + host + '.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol)
      + '?interval=' + interval + '&range=' + range;
    const res = await fetch(yUrl, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { note: 'HTTP ' + res.status };
    const data = await res.json();
    const r = data?.chart?.result?.[0];
    const q = r?.indicators?.quote?.[0];
    if (!r || !q) return { note: 'no data' };

    const out = { symbol: r.meta?.symbol, price: r.meta?.regularMarketPrice, t: [], o: [], h: [], l: [], c: [] };
    const ts = r.timestamp || [];
    for (let i = 0; i < ts.length; i++) {
      const c = q.close[i];
      if (!(c > 0) || q.open[i] == null) continue;
      // Yahoo sometimes sends the newest candle with a zero open, high and low.
      // Taken at face value that is a crash to nothing, so fall back to the close.
      const o = q.open[i] > 0 ? q.open[i] : c;
      out.t.push(ts[i]); out.o.push(o); out.c.push(c);
      out.h.push(Math.max(q.high[i] > 0 ? q.high[i] : c, o, c));
      out.l.push(Math.min(q.low[i] > 0 ? q.low[i] : c, o, c));
    }
    if (out.c.length < 10) return { note: 'thin (' + out.c.length + ' bars)', empty: true };
    return { data: out, note: 'ok' };
  } catch (e) {
    return { note: 'fetch failed' };
  }
}

async function tryStooq(symbol, interval) {
  try {
    const sUrl = 'https://stooq.com/q/d/l/?s=' + STOOQ_SYMBOL[symbol] + '&i=' + STOOQ_INTERVAL[interval];
    const res = await fetch(sUrl, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { note: 'HTTP ' + res.status };
    const text = await res.text();
    const lines = text.trim().split('\n');
    if (lines.length < 11) return { note: 'thin (' + lines.length + ' rows)' };

    // Date,Open,High,Low,Close,Volume
    const out = { symbol, price: null, t: [], o: [], h: [], l: [], c: [] };
    for (const line of lines.slice(1)) {
      const f = line.split(',');
      if (f.length < 5) continue;
      const ts = Date.parse(f[0] + 'T00:00:00Z');
      const o = +f[1], h = +f[2], l = +f[3], c = +f[4];
      if (!isFinite(ts) || !isFinite(o) || !isFinite(c)) continue;
      out.t.push(Math.floor(ts / 1000)); out.o.push(o); out.h.push(h); out.l.push(l); out.c.push(c);
    }
    if (out.c.length < 10) return { note: 'unparseable' };
    out.price = out.c[out.c.length - 1];
    return { data: out, note: 'ok' };
  } catch (e) {
    return { note: 'fetch failed' };
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

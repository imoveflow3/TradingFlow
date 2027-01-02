// Cloudflare Pages Function: /api/quotes?symbols=AAPL,MSFT,...
// Proxies Yahoo Finance spark API (browser CORS blocked, server-side OK).
// Long lists are cached 60s at the edge. The one market on the live chart is cached 9s, so it moves.

const CHUNK = 20;
const CACHE_TTL = 60, LIVE_TTL = 9;

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const raw = (url.searchParams.get('symbols') || '').trim();
  if (!raw) return json({ error: 'symbols required' }, 400);

  const symbols = [...new Set(raw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean))].slice(0, 200);

  // Edge cache check
  const cacheKey = new Request(url.origin + '/api/quotes?symbols=' + symbols.slice().sort().join(','));
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const out = {};
  const chunks = [];
  for (let i = 0; i < symbols.length; i += CHUNK) chunks.push(symbols.slice(i, i + CHUNK));

  // query1 and query2 are separate hosts. If one blocks or rate-limits our
  // egress the other usually still answers, so a chunk retries before it is
  // written off.
  // For the live chart, ask every source at once and keep the newest answer: one of them
  // is sometimes minutes old.
  const live = symbols.length <= 2;
  if (live) await Promise.all(['query1', 'query2'].flatMap(host => [fetchChunk(host, symbols, out), ...symbols.map(s => fetchOne(host, s, out))]));
  else await Promise.all(chunks.map(async chunk => {
    for (const host of ['query1', 'query2']) {
      if (await fetchChunk(host, chunk, out)) return;
    }
  }));

  // An empty result means every host failed. Serve the stale copy instead of
  // blanking the macro strip and the sizing rates.
  if (!Object.keys(out).length) {
    const stale = await cache.match(new Request(cacheKey.url), { ignoreMethod: true });
    if (stale) return stale;
    return json({ error: 'all quote sources failed', quotes: {}, ts: Date.now() }, 502);
  }

  const resp = json({ quotes: out, ts: Date.now() });
  resp.headers.set('Cache-Control', `public, max-age=${live ? LIVE_TTL : CACHE_TTL}`);
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}

// Fills `out` and returns true when the host produced at least one quote.
async function fetchChunk(host, chunk, out) {
  try {
    const yUrl = 'https://' + host + '.finance.yahoo.com/v7/finance/spark?symbols='
      + encodeURIComponent(chunk.join(',')) + '&range=1d&interval=15m';
    const res = await fetch(yUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return false;
    const data = await res.json();
    let got = 0;
    for (const r of data?.spark?.result || []) {
      const meta = r?.response?.[0]?.meta;
      if (!meta || meta.regularMarketPrice == null) continue;
      keep(out, r.symbol, meta, host);
      got++;
    }
    return got > 0;
  } catch (e) {
    return false;
  }
}

async function fetchOne(host, symbol, out) {
  try {
    const res = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1m`, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, signal: AbortSignal.timeout(4000) });
    const meta = res.ok ? (await res.json())?.chart?.result?.[0]?.meta : null;
    if (meta && meta.regularMarketPrice != null) keep(out, symbol, meta, host);
  } catch (e) { /* the other sources still answer */ }
}

function keep(out, symbol, meta, host) {
  if (out[symbol] && (out[symbol].marketTime || 0) >= (meta.regularMarketTime || 0)) return;
  const prev = meta.previousClose ?? meta.chartPreviousClose;
  out[symbol] = {
    price: meta.regularMarketPrice,
    prevClose: prev,
    changePct: prev ? ((meta.regularMarketPrice - prev) / prev) * 100 : 0,
    volume: meta.regularMarketVolume ?? null,
    marketTime: meta.regularMarketTime ?? null,
    source: 'yahoo/' + host,
  };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

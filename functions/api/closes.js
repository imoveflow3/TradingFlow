// Cloudflare Pages Function: /api/closes?symbols=AAPL,MSFT,...
// One year of daily closes for many tickers at once, for the stock scanner.
// Yahoo's spark endpoint answers 20 symbols per call, so a 120-stock scan costs
// 6 upstream requests instead of 120. Cached 10 minutes at the edge.

const CHUNK = 20;
const CACHE_TTL = 600;

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const raw = (url.searchParams.get('symbols') || '').trim();
  if (!raw) return json({ error: 'symbols required' }, 400);
  const symbols = [...new Set(raw.split(',').map(s => s.trim().toUpperCase())
    .filter(s => /^[A-Z0-9.^=-]{1,12}$/.test(s)))].slice(0, 200);

  const cacheKey = new Request(url.origin + '/api/closes?symbols=' + encodeURIComponent(symbols.slice().sort().join(',')));
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const out = {};
  const chunks = [];
  for (let i = 0; i < symbols.length; i += CHUNK) chunks.push(symbols.slice(i, i + CHUNK));
  await Promise.all(chunks.map(async chunk => {
    for (const host of ['query1', 'query2']) if (await fetchChunk(host, chunk, out)) return;
  }));

  if (!Object.keys(out).length) return json({ error: 'all sources failed', series: {} }, 502);

  const resp = json({ series: out, ts: Date.now() });
  // Only a complete-enough answer is worth keeping for ten minutes.
  if (Object.keys(out).length >= symbols.length * 0.8) {
    resp.headers.set('Cache-Control', `public, max-age=${CACHE_TTL}`);
    context.waitUntil(cache.put(cacheKey, resp.clone()));
  }
  return resp;
}

async function fetchChunk(host, chunk, out) {
  try {
    const res = await fetch('https://' + host + '.finance.yahoo.com/v7/finance/spark?symbols='
      + encodeURIComponent(chunk.join(',')) + '&range=1y&interval=1d',
      { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' } });
    if (!res.ok) return false;
    const data = await res.json();
    let got = 0;
    for (const r of data?.spark?.result || []) {
      const x = r?.response?.[0];
      const c = (x?.indicators?.quote?.[0]?.close || []).filter(v => v != null);
      if (c.length < 60) continue;
      out[r.symbol] = {
        c: c.map(v => +v.toPrecision(7)),
        hi: x.meta?.fiftyTwoWeekHigh ?? Math.max(...c),
        lo: x.meta?.fiftyTwoWeekLow ?? Math.min(...c),
        t: x.meta?.regularMarketTime ?? null,
      };
      got++;
    }
    return got > 0;
  } catch (e) {
    return false;
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

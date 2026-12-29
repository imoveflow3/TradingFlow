// Cloudflare Pages Function: /api/news?s=<symbol>&q=<search terms>
// Returns recent headlines for an instrument.
//
// Source order matters: Google News RSS 503s requests from Cloudflare's
// datacenter egress (verified — it serves residential IPs fine), so Yahoo
// Finance's per-symbol headline feed is primary and Google is the fallback
// for callers that only supply free-text `q`.
//
// Responses cached 10 minutes at the edge; a stale cached copy is served if
// every upstream fails, so a transient outage doesn't blank the UI.

const CACHE_TTL = 600;
const MAX_ITEMS = 8;
const MAX_LEN = 200;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

// The world snapshot is read straight from the repo rather than from this
// deployment's own files. Those commits land every 30 minutes and carry
// [skip ci] so Cloudflare does not spend a build on each one — the free tier
// allows 500 builds a month and this job alone would ask for about 1,400.
// Reading from raw keeps the data current without rebuilding the site.
const RAW_BASE = 'https://raw.githubusercontent.com/imoveflow3/TradingFlow/main';
const WORLD_TTL = 600;

export async function onRequestGet(context) {
  const url = new URL(context.request.url);

  if (url.searchParams.get('feed') === 'world') return worldNews(context, url);

  const s = (url.searchParams.get('s') || '').trim().slice(0, MAX_LEN);
  const q = (url.searchParams.get('q') || '').trim().slice(0, MAX_LEN);
  if (!s && !q) return json({ error: 's or q required' }, 400);

  const cache = caches.default;
  const cacheKey = new Request(url.origin + '/api/news?s=' + encodeURIComponent(s) + '&q=' + encodeURIComponent(q));
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let items = [];

  // 1) Yahoo Finance per-symbol headlines (reliable from Cloudflare egress)
  if (s) {
    items = await tryFeed(
      'https://feeds.finance.yahoo.com/rss/2.0/headline?s=' + encodeURIComponent(s) + '&region=US&lang=en-US'
    );
  }

  // 2) Google News search fallback (often blocked at the edge, but free-text)
  if (!items.length && q) {
    items = await tryFeed(
      'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:2d') + '&hl=en-US&gl=US&ceid=US:en'
    );
  }

  if (!items.length) {
    // serve stale rather than nothing
    const stale = await cache.match(new Request(cacheKey.url), { ignoreMethod: true });
    if (stale) return stale;
    return json({ error: 'no headlines available' }, 502);
  }

  const resp = json(items);
  resp.headers.set('Cache-Control', `public, max-age=${CACHE_TTL}`);
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}

// Aggregated world news, built by tools/news-build.mjs in GitHub Actions.
// Order: the repo's current copy, then whatever shipped with this deployment,
// then the stale edge copy.
async function worldNews(context, url) {
  const cache = caches.default;
  const cacheKey = new Request(url.origin + '/api/news?feed=world');
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const attempts = [];
  let payload = null;

  for (const [label, src] of [['raw', RAW_BASE + '/data/news.json'], ['bundled', url.origin + '/data/news.json']]) {
    try {
      const res = await fetch(src, { headers: { 'User-Agent': UA } });
      if (!res.ok) { attempts.push(label + ': HTTP ' + res.status); continue; }
      const body = await res.json();
      if (!Array.isArray(body?.articles)) { attempts.push(label + ': unexpected shape'); continue; }
      payload = body;
      payload.servedFrom = label;
      attempts.push(label + ': ok');
      break;
    } catch (e) {
      attempts.push(label + ': fetch failed');
    }
  }

  if (!payload) {
    const stale = await cache.match(new Request(cacheKey.url), { ignoreMethod: true });
    if (stale) return stale;
    return json({ error: 'news snapshot unavailable', attempts }, 502);
  }

  payload.attempts = attempts;
  const resp = json(payload);
  resp.headers.set('Cache-Control', `public, max-age=${WORLD_TTL}`);
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}

async function tryFeed(feedUrl) {
  try {
    const res = await fetch(feedUrl, { headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    return parseRss(await res.text());
  } catch (e) {
    return [];
  }
}

// The Workers runtime has no DOMParser, so parse the RSS with regex.
function parseRss(xml) {
  const items = [];
  const blocks = xml.split('<item>').slice(1);
  for (const b of blocks) {
    if (items.length >= MAX_ITEMS) break;
    const raw = b.split('</item>')[0];
    const title = tag(raw, 'title');
    if (!title) continue;
    let source = tag(raw, 'source');
    const link = tag(raw, 'link');
    // Google appends " - Source" to titles; Yahoo has no <source>, derive from host
    if (!source && link) source = hostOf(link);
    items.push({
      title: source && title.endsWith(' - ' + source) ? title.slice(0, -(source.length + 3)) : title,
      link,
      pubDate: tag(raw, 'pubDate'),
      source: source || '',
    });
  }
  return items;
}

function hostOf(link) {
  try { return new URL(link).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>'));
  if (!m) return '';
  return decodeEntities(m[1].replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim());
}

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

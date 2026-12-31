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

import { FEEDS, fetchFeed, fetchQuotes, assemble, asResults } from '../../news-make.js';

const CACHE_TTL = 600;
const MAX_ITEMS = 8;
const MAX_LEN = 200;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

// The snapshot is read from the repo, not this deployment: its commits carry
// [skip ci] so Cloudflare does not spend a build on each one.
const RAW_BASE = 'https://raw.githubusercontent.com/imoveflow3/TradingFlow/main';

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

// Aggregated world news. tools/news-build.mjs makes a snapshot in GitHub Actions,
// but GitHub runs that job hours late, so the site also reads the feeds itself.
// The newest version is kept in the database and refreshed after the reply is sent.
const FRESH = 15 * 60e3;
async function snapshot(origin) {
  for (const [label, src] of [['raw', RAW_BASE + '/data/news.json'], ['bundled', origin + '/data/news.json']]) {
    try {
      const res = await fetch(src, { headers: { 'User-Agent': UA } }), body = res.ok && await res.json();
      if (Array.isArray(body?.articles)) return { ...body, servedFrom: label };
    } catch (e) { /* try the next one */ }
  }
  return null;
}
const kept = async db => { const r = db && await db.prepare("SELECT body, at FROM board WHERE k = 'news'").first().catch(() => null); return r && r.body !== '{}' ? { ...JSON.parse(r.body), at: r.at } : null; };

/** Reads the feeds again if the saved copy has aged. Feeds that refuse us keep their last stories. */
export async function topUp(db, origin) {
  const now = Date.now(); if (!db) return false;
  await db.prepare("INSERT OR IGNORE INTO board (k, body, at) VALUES ('news', '{}', 0)").run();
  const got = await db.prepare("UPDATE board SET at = ? WHERE k = 'news' AND at < ?").bind(now, now - FRESH).run(); if (!got.meta.changes) return false;
  const [had, snap, quotes, ...live] = await Promise.all([kept(db), snapshot(origin), fetchQuotes(), ...FEEDS.map(f => fetchFeed(f, 8000))]);
  const good = live.filter(r => r.items.length);
  // Too few feeds answered: a newer snapshot is better than pretending this is fresh
  const base = !had || (snap && snap.fetchedAt > had.fetchedAt) ? snap : had;
  if (good.length < 3 && !(base && base !== had)) return false;
  const out = assemble([...live, ...asResults(had), ...asResults(snap)], Object.keys(quotes).length ? quotes : base?.quotes || {});
  out.stats.feeds = live.map(r => ({ name: r.feed.name, note: r.note, items: r.items.length || (out.articles.some(a => a.source === r.feed.name) ? 1 : 0) }));
  if (good.length < 3) out.fetchedAt = base.fetchedAt;
  if (!out.articles.length) return false;
  await db.prepare("UPDATE board SET body = ? WHERE k = 'news'").bind(JSON.stringify(out)).run(); return true;
}

async function worldNews(context, url) {
  const db = context.env.DB; let saved = await kept(db);
  if (!saved || Date.now() - saved.at > FRESH) {
    const work = topUp(db, url.origin).catch(e => console.log('news top-up', e?.message));
    // Nobody has been here for a while: wait for the fresh copy instead of showing an old one
    if (!saved || Date.now() - saved.fetchedAt > 45 * 60e3) { await work; saved = await kept(db) || saved; } else context.waitUntil(work);
  }
  const payload = saved || await snapshot(url.origin); if (!payload) return json({ error: 'news snapshot unavailable' }, 502);
  const resp = json(payload); resp.headers.set('Cache-Control', 'public, max-age=60'); return resp;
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

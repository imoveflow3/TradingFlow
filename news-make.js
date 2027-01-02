// Reads the news feeds, drops noise and repeats, and works out what each story
// moves. Used by tools/news-build.mjs (the scheduled job) and by /api/news,
// which tops the snapshot up itself when that job is running late.
import { classify, aggregateImpact, moneyFlow, isNoise } from './news-rules.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

// Feeds verified reachable and actually carrying market news. `tier` ranks
// them when the same story appears twice.
export const FEEDS = [
  { id: 'cnbc-markets',  name: 'CNBC Markets',      tier: 1, url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html' },
  { id: 'cnbc-finance',  name: 'CNBC Finance',      tier: 1, url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html' },
  { id: 'cnbc-top',      name: 'CNBC Top News',     tier: 2, url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
  { id: 'mw-top',        name: 'MarketWatch',       tier: 1, url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { id: 'wsj-markets',   name: 'WSJ Markets',       tier: 1, url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain' },
  { id: 'wsj-world',     name: 'WSJ World',         tier: 2, url: 'https://feeds.a.dj.com/rss/RSSWorldNews.xml' },
  { id: 'fed',           name: 'Federal Reserve',   tier: 0, url: 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { id: 'boe',           name: 'Bank of England',   tier: 0, url: 'https://www.bankofengland.co.uk/rss/news' },
  { id: 'investing-mkt', name: 'Investing.com',     tier: 2, url: 'https://www.investing.com/rss/news_285.rss' },
  { id: 'investing-wld', name: 'Investing.com World', tier: 2, url: 'https://www.investing.com/rss/news_11.rss' },
  { id: 'investing-1',   name: 'Investing.com Top', tier: 2, url: 'https://www.investing.com/rss/news_1.rss' },
];

// Live prices for the money-flow read. Same endpoint the site uses.
export const FLOW_SYMBOLS = ['DX-Y.NYB', '^TNX', '^VIX', '^GSPC', '^NDX', 'GC=F', 'CL=F', 'BTC-USD'];

// ─── RSS PARSING ─────────────────────────────────────────────
// Deliberately regex-based: it has to behave identically here and in the
// Workers runtime, which has no DOMParser.
function parseFeed(xml) {
  const out = [];
  // RSS uses <item>, Atom uses <entry>.
  const blocks = xml.includes('<item') ? xml.split(/<item[\s>]/).slice(1) : xml.split(/<entry[\s>]/).slice(1);
  for (const b of blocks) {
    const raw = b.split(/<\/(?:item|entry)>/)[0];
    const title = tag(raw, 'title');
    if (!title) continue;
    out.push({
      title,
      link: tag(raw, 'link') || attr(raw, 'link', 'href'),
      pubDate: tag(raw, 'pubDate') || tag(raw, 'published') || tag(raw, 'updated') || tag(raw, 'dc:date'),
      summary: stripTags(tag(raw, 'description') || tag(raw, 'summary') || '').slice(0, 400),
    });
  }
  return out;
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>'));
  if (!m) return '';
  return decode(m[1].replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim());
}
function attr(block, name, a) {
  const m = block.match(new RegExp('<' + name + '[^>]*\\s' + a + '="([^"]+)"'));
  return m ? decode(m[1]) : '';
}
function stripTags(s) { return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
function decode(s) {
  return s.replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&#8217;/g, "'").replace(/&#8211;|&ndash;/g, '-')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

// ─── FETCH ───────────────────────────────────────────────────
export async function fetchFeed(feed, ms = 20000) {
  try {
    const res = await fetch(feed.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms) });
    if (!res.ok) return { feed, items: [], note: 'HTTP ' + res.status };
    const items = parseFeed(await res.text());
    return { feed, items, note: 'ok (' + items.length + ')' };
  } catch (e) {
    return { feed, items: [], note: 'failed: ' + (e.message || 'unknown').slice(0, 60) };
  }
}

export async function fetchQuotes() {
  try {
    const url = 'https://query1.finance.yahoo.com/v7/finance/spark?symbols='
      + encodeURIComponent(FLOW_SYMBOLS.join(',')) + '&range=1d&interval=15m';
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return {};
    const data = await res.json();
    const out = {};
    for (const r of data?.spark?.result || []) {
      const meta = r?.response?.[0]?.meta;
      if (!meta || meta.regularMarketPrice == null) continue;
      const prev = meta.previousClose ?? meta.chartPreviousClose;
      out[r.symbol] = {
        price: meta.regularMarketPrice,
        changePct: prev ? ((meta.regularMarketPrice - prev) / prev) * 100 : 0,
      };
    }
    return out;
  } catch (e) {
    return {};
  }
}

// Collapse near-identical headlines from different outlets.
function dedupeKey(title) {
  return title.toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 3)
    .slice(0, 8)
    .sort()
    .join(' ');
}

/** results: [{ feed, items, note }]. Gives back the payload news.html reads. */
export function assemble(results, quotes, { hours = 48, max = 160 } = {}) {
  const cutoff = Date.now() - hours * 3600e3;
  const seen = new Map();
  let total = 0, tooOld = 0, noise = 0;

  for (const { feed, items } of results) {
    for (const it of items) {
      total++;
      const ts = it.ts ?? (it.pubDate ? Date.parse(it.pubDate) : NaN);
      // Items with an unparseable date are kept — several feeds omit it — but
      // they sort last rather than pretending to be current.
      if (isFinite(ts) && ts < cutoff) { tooOld++; continue; }

      // Personal-finance columns are dropped here, before classification, so a
      // retirement advice piece cannot land in a capital-flow read.
      if (isNoise(it.title)) { noise++; continue; }

      const key = dedupeKey(it.title);
      if (!key) continue;
      const prev = seen.get(key);
      if (prev && prev.tier <= feed.tier) {
        if (feed.name !== prev.source && !prev.alsoIn.includes(feed.name)) prev.alsoIn.push(feed.name);
        continue;
      }

      const article = {
        id: key.slice(0, 48).replace(/\s/g, '-'),
        title: it.title,
        link: it.link,
        summary: it.summary,
        ts: isFinite(ts) ? ts : null,
        source: feed.name,
        tier: feed.tier,
        alsoIn: prev ? prev.alsoIn : it.alsoIn || [],
      };
      if (prev) article.alsoIn = [...new Set([...prev.alsoIn, prev.source])].filter(s => s !== feed.name);
      seen.set(key, article);
    }
  }

  // Classify, then keep only what maps to something — an article the rules cannot
  // place is noise for this purpose.
  const classified = [];
  for (const a of seen.values()) {
    const hits = classify(a.title, a.summary);
    if (!hits.length) continue;
    classified.push({
      ...a,
      hits: hits.map(h => ({ rule: h.rule.id, theme: h.rule.theme, strength: h.strength })),
      // aggregateImpact wants the rule objects; rebuild there from ids to keep
      // the JSON small.
      _hits: hits,
    });
  }

  classified.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const kept = classified.slice(0, max);

  const impact = aggregateImpact(kept.map(a => ({ id: a.id, title: a.title, hits: a._hits })));
  const flow = moneyFlow(quotes);

  for (const a of kept) delete a._hits;

  return {
    fetchedAt: Date.now(),
    window: { hours },
    stats: {
      feeds: results.map(r => ({ name: r.feed.name, note: r.note, items: r.items.length })),
      rawItems: total,
      tooOld,
      noise,
      unique: seen.size,
      classified: classified.length,
      kept: kept.length,
    },
    quotes,
    flow,
    impact: {
      instruments: impact.instruments,
      sectors: impact.sectors,
      themes: impact.themes,
    },
    articles: kept,
  };
}

/** An older payload's stories, as if they were feeds, so a top-up never loses them. */
export const asResults = old => Object.values((old?.articles || []).reduce((m, a) => {
  (m[a.source] ||= { feed: { name: a.source, tier: a.tier ?? 2 }, items: [], note: 'kept' }).items.push(a); return m;
}, {}));

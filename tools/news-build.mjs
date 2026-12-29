#!/usr/bin/env node
// Aggregate world financial news, classify it, and map it onto instruments and
// sectors. Writes data/news.json, which Pages serves and news.html reads.
//
//   node tools/news-build.mjs --out data/news.json
//   node tools/news-build.mjs --dry-run        # print a summary, write nothing
//
// Runs from a GitHub runner (.github/workflows/news.yml) rather than a Pages
// Function because several of these publishers refuse Cloudflare's datacenter
// egress outright — Google News answers 503 and ForexFactory 429 from the edge
// while serving an ordinary IP fine. Fetching from Actions and committing the
// result is the only arrangement that has held up.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { classify, aggregateImpact, moneyFlow, isNoise } from '../news-rules.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const args = process.argv.slice(2);
const argv = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const OUT = argv('out', 'data/news.json');
const DRY = args.includes('--dry-run');
const MAX_AGE_H = parseInt(argv('max-age', '48'), 10);
const MAX_ITEMS = parseInt(argv('max-items', '160'), 10);

// Feeds verified reachable and actually carrying market news. `tier` ranks
// them when the same story appears twice.
const FEEDS = [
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
const FLOW_SYMBOLS = ['DX-Y.NYB', '^TNX', '^VIX', '^GSPC', '^NDX', 'GC=F', 'CL=F', 'BTC-USD'];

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
async function fetchFeed(feed) {
  try {
    const res = await fetch(feed.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { feed, items: [], note: 'HTTP ' + res.status };
    const items = parseFeed(await res.text());
    return { feed, items, note: 'ok (' + items.length + ')' };
  } catch (e) {
    return { feed, items: [], note: 'failed: ' + (e.message || 'unknown').slice(0, 60) };
  }
}

async function fetchQuotes() {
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

// ─── RUN ─────────────────────────────────────────────────────
console.log('Fetching ' + FEEDS.length + ' feeds…');
const results = await Promise.all(FEEDS.map(fetchFeed));
for (const r of results) console.log('  ' + r.feed.name.padEnd(22) + r.note);

const quotes = await fetchQuotes();
console.log('\nQuotes: ' + Object.keys(quotes).length + '/' + FLOW_SYMBOLS.length + ' symbols');

const cutoff = Date.now() - MAX_AGE_H * 3600e3;
const seen = new Map();
let total = 0, tooOld = 0, noise = 0;

for (const { feed, items } of results) {
  for (const it of items) {
    total++;
    const ts = it.pubDate ? Date.parse(it.pubDate) : NaN;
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
      if (!prev.alsoIn.includes(feed.name)) prev.alsoIn.push(feed.name);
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
      alsoIn: prev ? prev.alsoIn : [],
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
const kept = classified.slice(0, MAX_ITEMS);

const impact = aggregateImpact(kept.map(a => ({ id: a.id, hits: a._hits })));
const flow = moneyFlow(quotes);

for (const a of kept) delete a._hits;

const payload = {
  fetchedAt: Date.now(),
  window: { hours: MAX_AGE_H },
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

console.log('\n' + total + ' raw, ' + tooOld + ' stale, ' + noise + ' personal-finance noise, ' + seen.size + ' unique, ' + classified.length + ' mapped to instruments, keeping ' + kept.length + '.');
console.log('Money flow: ' + flow.regime.word + ' (' + flow.score.toFixed(2) + ')');
console.log('\nTop themes:');
for (const t of impact.themes.slice(0, 6)) console.log('  ' + t.theme.padEnd(14) + t.weight);
console.log('\nStrongest reads:');
for (const i of impact.instruments.slice(0, 8)) {
  console.log('  ' + i.key.padEnd(11) + (i.bias >= 0 ? '+' : '') + i.bias.toFixed(2) + '  from ' + i.articles + ' articles');
}
console.log('\nSectors:');
for (const s of impact.sectors.slice(0, 8)) {
  console.log('  ' + s.key.padEnd(15) + (s.bias >= 0 ? '+' : '') + s.bias.toFixed(2) + '  from ' + s.articles + ' articles');
}

if (DRY) { console.log('\n--dry-run: nothing written.'); process.exit(0); }

if (!kept.length) {
  console.error('\nRefusing to write an empty news file — keeping whatever is already committed.');
  process.exit(1);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload));
console.log('\nWrote ' + OUT + '.');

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
import { FEEDS, FLOW_SYMBOLS, fetchFeed, fetchQuotes, assemble } from '../news-make.js';

const args = process.argv.slice(2);
const argv = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const OUT = argv('out', 'data/news.json');
const DRY = args.includes('--dry-run');
const MAX_AGE_H = parseInt(argv('max-age', '48'), 10);
const MAX_ITEMS = parseInt(argv('max-items', '160'), 10);

// ─── RUN ─────────────────────────────────────────────────────
console.log('Fetching ' + FEEDS.length + ' feeds…');
const results = await Promise.all(FEEDS.map(f => fetchFeed(f)));
for (const r of results) console.log('  ' + r.feed.name.padEnd(22) + r.note);

const quotes = await fetchQuotes();
console.log('\nQuotes: ' + Object.keys(quotes).length + '/' + FLOW_SYMBOLS.length + ' symbols');

const payload = assemble(results, quotes, { hours: MAX_AGE_H, max: MAX_ITEMS });
const { flow, impact, articles: kept, stats: { rawItems: total, tooOld, noise, unique, classified } } = payload;

console.log('\n' + total + ' raw, ' + tooOld + ' stale, ' + noise + ' personal-finance noise, ' + unique + ' unique, ' + classified + ' mapped to instruments, keeping ' + kept.length + '.');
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

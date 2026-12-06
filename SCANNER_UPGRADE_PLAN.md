# TradingFlow Scanner Upgrade — Plan for Claude Code

## Why this doc exists

Your `$20/mo plan has usage limits per session, so don't paste this whole file into one Claude Code conversation and say "build it all." Feed Claude Code **one phase at a time**, in separate sessions, committing between each. Each phase below is scoped to be small enough to finish in one sitting without blowing through your limit. The prompt text in each phase's "Tell Claude Code" box is ready to paste as-is.

## What already exists (so Claude Code doesn't waste time rediscovering it)

Your site is a static HTML/CSS/JS app (no build step, no framework) deployed on **Cloudflare Pages**, with two edge functions in `functions/api/`:

- `functions/api/quotes.js` — proxies Yahoo Finance's spark endpoint for live quotes. Accepts `?symbols=A,B,C` (any Yahoo ticker), edge-cached 60s.
- `functions/api/candles.js` — proxies Yahoo Finance's chart endpoint for OHLC history. Accepts `?symbol=X&interval=1m|5m|15m|60m|1d|1wk`, edge-cached with TTLs matched to timeframe.

`scan.html` is the scanner page. It already covers:

- **SPOT_PAIRS**: 10 FX majors, Gold (`GC=F`), Bitcoin, **S&P 500 (`^GSPC`)**, and **Nasdaq-100 (`^NDX`)** — so equities/indices are already in the universe.
- **FUT_PAIRS**: CME futures (ES, NQ, YM, RTY, CL, NG, GC, SI, currency futures, BTC futures).
- Per-timeframe scoring (`rateTF()`): RSI, EMA20-vs-price, EMA20-vs-EMA50, MACD histogram, and swing-structure (HH/HL trend read), weighted-voted into a `bull`/`bear`/`neut` call per timeframe.
- Cross-timeframe aggregation (`analyzePair()`): 7 timeframes (1W→1M) weighted by importance into one composite score → `STRONG BUY / BUY / NEUTRAL / SELL / STRONG SELL`.
- A full trade plan generator: ATR-based entry/TP/SL, R:R, and entry-timing logic (now / wait for pullback / wait for breakout).

**The gap**: every signal on the page is pure price-action. There is zero macro, cross-asset, news, or event-risk context anywhere — which is exactly the stuff we talked through for reading gold this week (Fed events, dollar/yield correlation, headlines). The phases below close that gap, in order of effort/value.

---

## Phase 1 — Macro Confluence Strip (no new backend, do this first)

Adds dollar index, 10-year yield, and VIX as a cross-check against each pair's technical signal. Reuses the existing `/api/quotes` endpoint as-is — it already accepts arbitrary Yahoo tickers, so this is frontend-only.

**Tickers to add**: `DX-Y.NYB` (US Dollar Index), `^TNX` (10-Year Treasury yield, already ×10 — e.g. 45.9 = 4.59%), `^VIX` (volatility index).

**Tell Claude Code:**
> In `scan.html`, add a persistent "Macro Snapshot" strip at the top of `.content`, above `.scan-hero`, showing live DXY, 10-Year Treasury yield (^TNX), and VIX — fetched via the existing `/api/quotes?symbols=DX-Y.NYB,^TNX,^VIX` endpoint (already generic, no backend changes needed) on page load and refreshed every 60 seconds. Style it to match the existing `.res-card`/`.pair-chip` glass-panel look (same CSS variables: `--glass2`, `--border`, `--neon2`, `--green`/`--red` for up/down). Then add a `macroConfluence(pair, composite)` function: for FX pairs quoted against USD, compare the pair's directional call to DXY's daily change direction (if the pair implies USD strength and DXY is also up, or vice versa, that's "confluence"; if opposite, "conflict"). For `^GSPC`/`^NDX`/`ES=F`/`NQ=F`, treat a falling VIX as confluence with a bullish equity call and a rising VIX as conflict. For `GC=F` (gold) and `SI=F`, treat a falling ^TNX as confluence with a bullish call and a rising ^TNX as conflict. Render a small chip in each result card next to the verdict badge: green "🔗 Macro Confirms" if aligned, amber "⚠️ Macro Conflicts" if opposed, gray "— No Macro Read" if the pair isn't covered by this logic (e.g. JPY crosses). Don't touch the existing scoring functions (`rateTF`, `analyzePair`) yet — this phase is additive display only. Test locally with `python3 -m http.server 8788` before committing.

**Acceptance check**: load `scan.html` locally, confirm the macro strip renders with live numbers, run a scan, confirm each card shows a macro chip that makes directional sense (e.g. gold bullish + yields falling = "Macro Confirms").

---

## Phase 2 — Economic Calendar / Event-Risk Flag

This is the single highest-value addition given how much of this week's gold move depends on the PCE print and Jackson Hole. Uses a free, no-signup calendar feed.

**Data source**: `https://nfs.faireconomy.media/ff_calendar_thisweek.json` — an unofficial but widely-used, free, no-API-key feed of the ForexFactory weekly calendar (title, country, date, impact, forecast, previous). It has no uptime guarantee, so wrap it defensively the same way `candles.js` already wraps Yahoo calls (try/catch, return an empty list rather than erroring the whole page).

**Tell Claude Code:**
> Create `functions/api/calendar.js`, a new Cloudflare Pages Function following the exact pattern of the existing `functions/api/quotes.js` (same `json()` helper, same `caches.default` edge-cache pattern, same CORS header). It should fetch `https://nfs.faireconomy.media/ff_calendar_thisweek.json`, cache the response at the edge for 30 minutes, and return the parsed array as-is (or `{ error: ... }` on failure — never throw). In `scan.html`, on page load, fetch `/api/calendar` and: (1) render a dismissible banner above the Macro Snapshot strip listing today's High-impact events with their scheduled time, styled like the existing `.disclaimer` banner but using `--red`/`--gold` depending on impact; (2) build a small currency-to-pair map (USD→ all pairs since USD is on one side of nearly everything, plus GC=F/SI=F/ES=F/NQ=F/NDX/GSPC; EUR→EURUSD/EURGBP/EURJPY; GBP→GBPUSD/EURGBP/GBPJPY; JPY→USDJPY/EURJPY/GBPJPY; AUD→AUDUSD; CAD→USDCAD; NZD→NZDUSD) and tag any result card whose pair maps to a High-impact event happening today with a small "⚡ Event Day" badge next to the verdict, plus one line under the trade plan: "High-impact [CURRENCY] data today ([EVENT NAME], [TIME]) — expect volatility around the release; consider reduced size or a wider stop." Do not modify the composite scoring math in this phase — this is a flag/badge layer only.

**Acceptance check**: confirm the banner lists real upcoming events (cross-check a couple against what we found for this week — GDP/PCE Wednesday, Jackson Hole Thursday–Friday), and confirm at least one USD pair shows the Event Day badge on those days.

---

## Phase 3 — News Headline Sentiment Tag

**Data source**: Google News RSS — free, no key, reliable (`https://news.google.com/rss/search?q=SYMBOL_KEYWORDS&hl=en-US&gl=US&ceid=US:en`). More stable than Yahoo's unofficial news endpoints, which change without notice.

**Tell Claude Code:**
> Create `functions/api/news.js`, another Cloudflare Pages Function matching the style of `quotes.js`/`calendar.js`. It should accept `?q=<search terms>` (e.g. "gold OR XAUUSD", "EURUSD OR euro dollar"), fetch `https://news.google.com/rss/search?q=<encoded query>+when:2d&hl=en-US&gl=US&ceid=US:en`, parse the RSS XML into a simple array of `{ title, link, pubDate, source }` (top 8 items), edge-cache 10 minutes, and return JSON. In `scan.html`, add a per-pair keyword map (e.g. gold → "gold OR XAUUSD OR fed rate", EURUSD → "EURUSD OR euro dollar OR ECB", ^GSPC → "S&P 500 OR stock market", etc.) and a small bullish/bearish keyword dictionary (bullish: "rate cut", "dovish", "safe haven", "debt", "stimulus", "weak dollar", "tariff threat"; bearish: "rate hike", "hawkish", "strong dollar", "inflation beats", "risk-on rally", "rate hold hawkish surprise" — keep this list editable at the top of the script so it's easy to tune later). Score each headline by keyword match, average into a Bullish/Bearish/Mixed/Neutral sentiment tag per pair, shown as a small "📰" chip on the result card that expands on click to show the top 3 headlines with links. Fetch news lazily (only for the pair currently expanded/focused, not all pairs on every scan) to avoid hammering the endpoint.

**Acceptance check**: click into a gold or EURUSD result card, confirm real recent headlines show up with a sensible sentiment tag.

---

## Phase 4 — Combine Into a Confidence Score

Do this last, after Phases 1–3 are working, since it depends on all three.

**Tell Claude Code:**
> In `analyzePair()` in `scan.html`, after the existing `verdict` is computed, add a `confidence` field (`HIGH` / `MEDIUM` / `LOW`) computed from: start at HIGH if `Math.abs(composite) >= 0.5` else MEDIUM if `>= 0.15` else LOW; then downgrade one tier if the macro confluence chip (Phase 1) is "conflict"; downgrade to at most MEDIUM if there's an Event Day flag (Phase 2) for that pair today (volatility around scheduled releases invalidates clean technical setups regardless of how strong the technical score looks); nudge one tier toward the technical direction if news sentiment (Phase 3) agrees with the verdict direction, or downgrade one tier if it clearly conflicts. Display this as a small suffix on the verdict badge, e.g. "STRONG BUY · HIGH CONFIDENCE" or "BUY · LOW CONFIDENCE (event risk today)". Keep the underlying composite/verdict logic untouched — this phase only adds a derived label.

---

## Not worth building yet (skip unless you specifically want them later)

- **CFTC Commitment of Traders positioning** — free but only updates weekly (Fridays) and needs fixed-width/CSV parsing; low value-per-effort for a live intraday scanner.
- **Backtesting harness** — genuinely useful before trusting the confidence score, but it's a separate project (needs historical run storage, a scoring log, a win-rate report) — worth a dedicated future session, not bolted onto this one.

## General notes for every Claude Code session

- Test locally first: `python3 -m http.server 8788 --directory /Users/getmoney/projects/TradingFlow` (already configured in `.claude/launch.json`).
- Every new backend call should fail soft (return an empty/error JSON, never crash the page) — matches the existing `candles.js`/`quotes.js` pattern.
- Match existing visual language: CSS variables already defined in `:root` (`--neon`, `--neon2`, `--green`, `--red`, `--gold`, `--glass2`, `--border`), `Orbitron` for labels/badges, `Fira Code` for numbers, `Inter` for body text.
- Keep the existing disclaimer language/tone — this is signal-generation software, not financial advice, and the site already says so on `scan.html` and `disclaimer.html`.

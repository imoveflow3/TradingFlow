// Yahoo Finance candle fetch, shared by tools/backtest.mjs and tools/alert-scan.mjs.
// The browser goes through /api/candles (CORS); Node can call Yahoo directly.

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

// Depth available per interval. Yahoo refuses longer ranges on fast intervals.
export const RANGE_FOR = {
  '1m': '2d', '5m': '5d', '15m': '1mo', '60m': '3mo', '1d': '2y', '1wk': '10y',
};

export const BAR_MS = {
  '1m': 60e3, '5m': 300e3, '15m': 900e3, '60m': 3600e3, '1d': 86400e3, '1wk': 604800e3,
};

export async function fetchCandles(symbol, interval, range) {
  const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(symbol)
    + '?interval=' + interval + '&range=' + (range || RANGE_FOR[interval]);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(symbol + ' ' + interval + ': HTTP ' + res.status);
  const data = await res.json();
  const r = data?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r || !q) throw new Error(symbol + ' ' + interval + ': no data');
  const out = { t: [], o: [], h: [], l: [], c: [], price: r.meta?.regularMarketPrice ?? null };
  const ts = r.timestamp || [];
  for (let i = 0; i < ts.length; i++) {
    if (q.close[i] == null || q.open[i] == null) continue;
    out.t.push(ts[i]); out.o.push(q.open[i]); out.h.push(q.high[i]);
    out.l.push(q.low[i]); out.c.push(q.close[i]);
  }
  if (out.c.length < 10) throw new Error(symbol + ' ' + interval + ': thin data');
  return out;
}

export const SPOT_SYMS = [
  { sym: 'EURUSD=X', disp: 'EUR/USD', dec: 5 },
  { sym: 'GBPUSD=X', disp: 'GBP/USD', dec: 5 },
  { sym: 'USDJPY=X', disp: 'USD/JPY', dec: 3 },
  { sym: 'USDCHF=X', disp: 'USD/CHF', dec: 5 },
  { sym: 'AUDUSD=X', disp: 'AUD/USD', dec: 5 },
  { sym: 'USDCAD=X', disp: 'USD/CAD', dec: 5 },
  { sym: 'NZDUSD=X', disp: 'NZD/USD', dec: 5 },
  { sym: 'EURGBP=X', disp: 'EUR/GBP', dec: 5 },
  { sym: 'EURJPY=X', disp: 'EUR/JPY', dec: 3 },
  { sym: 'GBPJPY=X', disp: 'GBP/JPY', dec: 3 },
  { sym: 'GC=F',     disp: 'XAU/USD', dec: 2 },
  { sym: 'BTC-USD',  disp: 'BTC/USD', dec: 0 },
  { sym: '^GSPC',    disp: 'SPX',     dec: 2 },
  { sym: '^NDX',     disp: 'NDX',     dec: 2 },
];

export const FUT_SYMS = [
  { sym: 'ES=F',  disp: 'ES',  dec: 2 },
  { sym: 'NQ=F',  disp: 'NQ',  dec: 2 },
  { sym: 'YM=F',  disp: 'YM',  dec: 0 },
  { sym: 'RTY=F', disp: 'RTY', dec: 1 },
  { sym: 'CL=F',  disp: 'CL',  dec: 2 },
  { sym: 'NG=F',  disp: 'NG',  dec: 3 },
  { sym: 'GC=F',  disp: 'GC',  dec: 1 },
  { sym: 'SI=F',  disp: 'SI',  dec: 3 },
  { sym: '6E=F',  disp: '6E',  dec: 5 },
  { sym: '6B=F',  disp: '6B',  dec: 4 },
  { sym: '6J=F',  disp: '6J',  dec: 6 },
  { sym: '6A=F',  disp: '6A',  dec: 4 },
  { sym: '6C=F',  disp: '6C',  dec: 5 },
  { sym: 'BTC=F', disp: 'BTC', dec: 0 },
];

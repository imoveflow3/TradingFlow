// What the chart page's bot panel and the Community page share: markets,
// timeframes, past prices, and how a test result is judged and drawn.
import { rollup } from './bots.js';

export const START = 10000;
export const LIST = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'XAUUSD', 'BTCUSD', 'SPX500', 'NAS100'];
// Every market on the chart, in the same groups as its picker in index.html
export const MARKETS = {
  'Currencies': 'EURUSD GBPUSD USDJPY USDCHF AUDUSD USDCAD NZDUSD EURGBP EURJPY GBPJPY EURAUD EURCAD EURCHF EURNZD GBPAUD GBPCAD GBPCHF GBPNZD AUDJPY AUDCAD AUDCHF AUDNZD CADJPY CADCHF CHFJPY NZDJPY NZDCAD NZDCHF USDMXN USDZAR USDSEK USDNOK USDSGD'.split(' '),
  'Crypto': 'BTCUSD ETHUSD SOLUSD XRPUSD DOGEUSD ADAUSD BNBUSD LTCUSD LINKUSD AVAXUSD'.split(' '),
  'Metals and oil': 'XAUUSD XAGUSD USOIL'.split(' '),
  'Indexes': 'SPX500 NAS100 DJI30 US2000'.split(' '),
  'Stocks': 'AAPL MSFT NVDA TSLA AMZN GOOGL META AMD NFLX PLTR COIN GME SPY QQQ'.split(' '),
};
const NAMES = { XAUUSD: 'Gold', XAGUSD: 'Silver', USOIL: 'Oil', BTCUSD: 'Bitcoin', ETHUSD: 'Ethereum', SOLUSD: 'Solana', XRPUSD: 'XRP', DOGEUSD: 'Dogecoin', ADAUSD: 'Cardano', BNBUSD: 'BNB', LTCUSD: 'Litecoin', LINKUSD: 'Chainlink', AVAXUSD: 'Avalanche', SPX500: 'S&P 500', NAS100: 'Nasdaq', DJI30: 'Dow Jones', US2000: 'Russell 2000 fund', AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', TSLA: 'Tesla', AMZN: 'Amazon', GOOGL: 'Google', META: 'Meta', NFLX: 'Netflix', PLTR: 'Palantir', COIN: 'Coinbase', GME: 'GameStop', SPY: 'S&P 500 fund', QQQ: 'Nasdaq 100 fund' };
const SYM = { XAUUSD: 'HL:GOLD', XAGUSD: 'HL:SILVER', USOIL: 'HL:CL', NAS100: 'HL:XYZ100', SPX500: 'HL:SP500', DJI30: '^DJI', US2000: 'IWM' };
export const isCoin = k => /^(BTC|ETH|SOL|XRP|DOGE|ADA|BNB|LTC|LINK|AVAX)USD$/.test(k), isFx = k => /^[A-Z]{6}$/.test(k) && !isCoin(k) && !/^XA/.test(k);
export const dec = k => /(JPY|XAGUSD)$/.test(k) ? 3 : /^(XRP|DOGE|ADA)USD$/.test(k) ? 5 : /^(LINK|AVAX)USD$/.test(k) ? 3 : isCoin(k) || k === 'XAUUSD' ? 2 : /(MXN|ZAR|SEK|NOK)$/.test(k) ? 4 : isFx(k) ? 5 : 2;
export const nm = k => NAMES[k] || (/^[A-Z]{6}$/.test(k) ? k.slice(0, 3) + '/' + k.slice(3) : k);
export const symOf = k => SYM[k] || (isCoin(k) ? k.slice(0, -3) + '-USD' : isFx(k) ? k + '=X' : k);
export const TF = { '1M': ['1m', 60, '1 minute'], '5M': ['5m', 300, '5 minute'], '15M': ['15m', 900, '15 minute'], '1H': ['60m', 3600, '1 hour'], '4H': ['60m', 14400, '4 hour'], '1D': ['1d', 86400, 'daily'], '1W': ['1d', 604800, 'weekly'], '1MO': ['1d', 2678400, 'monthly'] };
// Weeks and months are joined from daily candles, so they need the long history
export const slow = tf => /^1(D|W|MO)$/.test(tf), joined = (d, tf) => /^(4H|1W|1MO)$/.test(tf) ? rollup(d, tf) : d;
export const cost0 = k => isCoin(k) ? .1 : isFx(k) ? .01 : .02;

const cache = new Map();
export function bars(sym, iv, deep) {
  const key = sym + iv + (deep ? 'd' : ''), hit = cache.get(key);
  if (hit && Date.now() - hit.at < (deep ? 900e3 : 55e3)) return hit.p;
  const p = fetch(`/api/candles?symbol=${encodeURIComponent(sym)}&interval=${iv}${deep ? '&deep=1' : ''}`).then(r => { if (!r.ok) throw new Error(sym + ' ' + r.status); return r.json(); });
  p.catch(() => cache.delete(key)); cache.set(key, { at: Date.now(), p }); return p;
}
export async function series(k, tf, deep) { return joined(await bars(symOf(k), TF[tf][0], deep || /^1(W|MO)$/.test(tf)), tf); }
export async function pool(items, n, f) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift()) !== undefined;) await f(x).catch(() => {}); })); }

export const money = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
export const signed = (v, d = 1) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d);
// Daily and longer candles are stamped at midnight in London, so read them on that clock
export const year = (t, tf) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...(slow(tf) ? { timeZone: 'Europe/London' } : {}) });

// How a result is judged. Keys come from stats() in bots.js.
export const GRADE = {
  few: ['Not enough trades to judge', s => `Only ${s.n} trade${s.n === 1 ? '' : 's'}. Under 30 is mostly luck.`, ''],
  lost: ['This lost money', () => 'Do not trade it like this. Change the settings, or try another bot or market.', 'down'],
  faded: ['It stopped working', () => 'It made money at first, then lost in the most recent 30% of the test. That is a common sign of luck.', 'down'],
  maybe: ['Made money, but it could be luck', () => 'The profit is small next to how much the results swing. Let it practice before you trust it.', 'amber'],
  held: ['Held up so far', () => 'It made money early and recently, by more than luck usually explains. Past results still do not promise anything, so practice first.', 'up'],
};
export function curveSvg(s) {
  const w = 340, h = 120, v = s.curve, hi = Math.max(...v), lo = Math.min(...v), sp = hi - lo || 1, X = i => (i / (v.length - 1 || 1) * w).toFixed(1), Y = q => (6 + (hi - q) / sp * (h - 12)).toFixed(1), split = X(s.n - s.nLate);
  return `<svg class="lb-curve ${s.bal >= START ? 'tf-up' : 'tf-down'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Account balance from ${money(START)} to ${money(s.bal)}"><rect x="${split}" y="0" width="${(w - split).toFixed(1)}" height="${h}"/><line x1="0" x2="${w}" y1="${Y(START)}" y2="${Y(START)}"/><polyline points="${v.map((q, i) => X(i) + ',' + Y(q)).join(' ')}"/></svg>`;
}

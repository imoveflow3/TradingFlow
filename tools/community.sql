-- The Community page's database (Cloudflare D1). Safe to run again.
CREATE TABLE IF NOT EXISTS bots (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, nick TEXT NOT NULL, name TEXT NOT NULL, about TEXT NOT NULL DEFAULT '',
  spec TEXT, words TEXT NOT NULL DEFAULT '', style TEXT NOT NULL, k TEXT NOT NULL, tf TEXT NOT NULL,
  uses INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS uses (bot TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (bot, uid));
CREATE TABLE IF NOT EXISTS likes (bot TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (bot, uid));
CREATE TABLE IF NOT EXISTS reports (bot TEXT NOT NULL, uid TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (bot, uid));
CREATE INDEX IF NOT EXISTS bots_uid ON bots (uid);
CREATE INDEX IF NOT EXISTS uses_at ON uses (bot, at);
-- TradingFlow's own bots. Their rules live in bots.js, so spec stays empty.
INSERT OR IGNORE INTO bots (id, uid, nick, name, about, words, style, k, tf, created, updated) VALUES
 ('trend','site','TradingFlow','Trend Rider','','average cross trend ema','trend','XAUUSD','1D',1798588800,1798588800),
 ('retest','site','TradingFlow','Break and Retest','','break retest level support resistance','breakout','SPX500','1D',1798588800,1798588800),
 ('breakout','site','TradingFlow','Breakout','','breakout high low range','breakout','XAUUSD','1D',1798588800,1798588800),
 ('bounce','site','TradingFlow','Snap Back','','rsi oversold overbought bounce','dip','SPX500','1D',1798588800,1798588800),
 ('bands','site','TradingFlow','Rubber Band','','bollinger bands reversal','dip','EURUSD','1D',1798588800,1798588800),
 ('momentum','site','TradingFlow','Momentum Shift','','macd momentum','momentum','NAS100','1D',1798588800,1798588800),
 ('open','site','TradingFlow','Opening Bell','','opening range new york open orb','breakout','NAS100','15M',1798588800,1798588800),
 ('score','site','TradingFlow','Scanner Bot','','scanner score trend','trend','BTCUSD','1D',1798588800,1798588800);

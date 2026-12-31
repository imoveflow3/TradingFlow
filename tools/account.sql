-- Saved work that follows an account, phone alerts, and the shared price board. Safe to run again.
CREATE TABLE IF NOT EXISTS board (k TEXT PRIMARY KEY, body TEXT NOT NULL, at INTEGER NOT NULL);
-- kind: bot (one you made), run (a practice bot), doc (a list such as the watchlist)
-- rev decides which copy is newer. due and mark belong to the alert checker.
CREATE TABLE IF NOT EXISTS items (
  uid TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', rev INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL DEFAULT 0, mark INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, kind, id));
CREATE INDEX IF NOT EXISTS items_due ON items (kind, gone, due);
CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, bots INTEGER NOT NULL DEFAULT 1, news INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS push_uid ON push (uid);
CREATE TABLE IF NOT EXISTS alerts (uid TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, url TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, id));
CREATE TABLE IF NOT EXISTS outbox (endpoint TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (endpoint, id));
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
INSERT OR IGNORE INTO meta (k, v) VALUES ('tick', '0');
-- Who pays, kept in step with Stripe (functions/lib/pay.js also makes this the first time it is needed)
CREATE TABLE IF NOT EXISTS members (uid TEXT PRIMARY KEY, customer TEXT NOT NULL, sub TEXT NOT NULL, status TEXT NOT NULL, until INTEGER NOT NULL, ending INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);

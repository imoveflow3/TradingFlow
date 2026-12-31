#!/usr/bin/env node
// Local preview that serves the site AND runs functions/api/*.js, so the pages
// behave the way they do on Cloudflare.   node tools/dev-server.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = +(process.argv[2] || 8789);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain', '.xml': 'application/xml' };

const store = new Map();
globalThis.caches = { default: {
  async match(req) {
    const e = store.get(req.url);
    return e && Date.now() - e.at < 60e3 ? e.res.clone() : undefined;
  },
  async put(req, res) { store.set(req.url, { at: Date.now(), res }); },
} };

// A stand-in for Cloudflare D1, empty every time this starts
const sql = new DatabaseSync(':memory:');
for (const f of ['community', 'account']) sql.exec(await readFile(join(ROOT, `tools/${f}.sql`), 'utf8'));
const stmt = (text, args = []) => ({ bind: (...a) => stmt(text, a), all: async () => ({ results: sql.prepare(text).all(...args) }),
  first: async () => sql.prepare(text).get(...args) ?? null, run: async () => ({ meta: { changes: Number(sql.prepare(text).run(...args).changes) } }) });
const DB = { prepare: t => stmt(t), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };

// PAYWALL and the STRIPE_ settings can be given on the command line to try the paywall here
const env = { DB, ASSETS: { fetch: q => file(new URL(q.url || q).pathname) }, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'PAYWALL' || k.startsWith('STRIPE_'))) };

async function file(path) {
  let p = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, '');
  if (p.endsWith('/')) p += 'index.html';
  if (!extname(p)) p += '.html';
  const body = await readFile(join(ROOT, p));
  return new Response(body, { headers: { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT);
  let r;
  try {
    const api = /^\/api\/([a-z]+)$/.exec(url.pathname);
    if (api) {
      const mod = await import(join(ROOT, 'functions/api', api[1] + '.js'));
      const body = []; for await (const c of req) body.push(c);
      const f = req.method === 'POST' ? mod.onRequestPost : mod.onRequestGet;
      const request = new Request(url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(body) : undefined }), waitUntil = p => Promise.resolve(p).catch(() => {});
      r = await (await import(join(ROOT, 'functions/api/_middleware.js'))).onRequest({ request, env, next: (q = request) => f({ request: q, env, waitUntil }) });
    } else if (url.pathname.startsWith('/data/')) r = await (await import(join(ROOT, 'functions/data/[[path]].js'))).onRequest({ request: new Request(url, { headers: req.headers }), env });
    else r = await file(url.pathname);
  } catch (e) {
    r = new Response(String(e.message), { status: e.code === 'ENOENT' ? 404 : 500 });
    if (e.code === 'ENOENT') r = new Response(await readFile(join(ROOT, '404.html')).catch(() => 'not found'), { status: 404, headers: { 'Content-Type': 'text/html' } });
    else console.log(url.pathname, e);
  }
  res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...(r.headers.getSetCookie().length && { 'set-cookie': r.headers.getSetCookie() }) });
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log('http://localhost:' + PORT));

#!/usr/bin/env node
// Local preview that serves the site AND runs functions/api/*.js, so the pages
// behave the way they do on Cloudflare.   node tools/dev-server.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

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
      r = await mod.onRequestGet({ request: new Request(url), env: { ASSETS: { fetch: q => file(new URL(q.url || q).pathname) } },
        waitUntil: p => Promise.resolve(p).catch(() => {}) });
    } else r = await file(url.pathname);
  } catch (e) {
    r = new Response(String(e.message), { status: e.code === 'ENOENT' ? 404 : 500 });
  }
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log('http://localhost:' + PORT));

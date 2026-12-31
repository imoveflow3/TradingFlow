// Makes what you save follow your account: bots you made, practice bots, watchlist, saved stocks and settings.
// The browser copy stays the working copy. This sends what changed and brings in what other devices changed.
const LISTS = { bot: 'tf_my_bots', run: 'tf_practice_bots' };
const DOCS = { watchlist: 'tf_watchlist', stocks: 'tf_saved_stocks', nick: 'tf_nick', cfg: 'tf_lab_cfg', cost: 'tf_lab_cost', setup: 'tf_lab_setup', steps: 'tf_steps', guide: 'tf_bot_steps' };
const EVERY = 240e3;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const now = () => Math.floor(Date.now() / 1000);
// Key order must not matter, or the same bot would look changed on every device
const flat = v => Array.isArray(v) ? '[' + v.map(flat) + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => k + ':' + flat(v[k])) + '}' : JSON.stringify(v);
const hash = v => { const s = flat(v); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
// Chart pictures are too big to send, so they stay on the device that added them
const bare = ({ pics, ...m }) => m;

/** Everything saved here, keyed the way the server keys it. */
function local() {
  const out = new Map();
  for (const [kind, key] of Object.entries(LISTS)) for (const x of load(key, [])) if (x?.id) { const body = kind === 'bot' ? bare(x) : x; out.set(kind + '/' + x.id, { kind, id: x.id, body, h: hash(body), rev: kind === 'bot' ? x.at || 0 : x.from || 0 }); }
  for (const [id, key] of Object.entries(DOCS)) { const body = load(key, null); if (body != null) out.set('doc/' + id, { kind: 'doc', id, body, h: hash(body), rev: now() }); }
  return out;
}
function write(rows, here, bad) {
  const want = new Map(rows.map(r => [r.kind + '/' + r.id, r])); let changed = false;
  for (const [kind, key] of Object.entries(LISTS)) {
    const old = load(key, []), seen = new Set(), list = [];
    for (const x of old) { const k = kind + '/' + x.id, r = want.get(k); seen.add(k); if (r) list.push(kind === 'bot' && x.pics ? { ...r.body, pics: x.pics } : r.body); else if (bad[k]) list.push(x); }
    for (const [k, r] of want) if (r.kind === kind && !seen.has(k)) list.unshift(r.body);
    if (flat(list) !== flat(old)) { save(key, list); changed = true; }
  }
  for (const [id, key] of Object.entries(DOCS)) { const r = want.get('doc/' + id); if (r && here.get('doc/' + id)?.h !== hash(r.body)) { save(key, r.body); changed = true; } }
  return changed;
}

let auth, busy = false, again = false, timer = 0, pulled = 0;
export let alerts = [];
export async function call(body, keep = false) {
  const user = auth?.currentUser; if (!user) return { error: 'signin' };
  try { const r = await fetch('/api/account', { method: 'POST', keepalive: keep, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await user.getIdToken() }, body: JSON.stringify(body) }); return await r.json(); } catch { return { error: 'net' }; }
}

export async function sync(force) {
  const uid = auth?.currentUser?.uid; if (!uid) return;
  if (busy) { again = true; return; } busy = true;
  let fresh = false; // set when anything here was replaced, so open panels reload
  try {
    let base = load('tf_sync', null);
    if (base?.uid !== uid) {
      // A different person used this browser last. Their things are safe in their account, so clear them from here.
      if (base?.uid) { fresh = true; for (const [kind, key] of Object.entries(LISTS)) save(key, load(key, []).filter(x => !base.h[kind + '/' + x.id])); for (const [id, key] of Object.entries(DOCS)) if (base.h['doc/' + id]) localStorage.removeItem(key); }
      base = { uid, h: {}, bad: {} };
      const r = await call({}); if (!r.items) return;
      const here = local(), rows = r.items.map(x => {
        const mine = here.get(x.kind + '/' + x.id); base.h[x.kind + '/' + x.id] = hash(x.body);
        if (x.kind === 'run' && mine && mine.rev > x.rev) return mine;
        return x.kind === 'doc' && x.id === 'steps' && mine ? { ...x, body: { ...x.body, ...mine.body } } : x;
      });
      const all = Object.fromEntries([...here.keys()].map(k => [k, 1])); // nothing only saved here is lost
      fresh = write(rows, here, all) || fresh; save('tf_sync', base); force = true;
    }
    const here = local(), put = [], gone = [];
    for (const [k, x] of here) if (base.h[k] !== x.h && base.bad[k] !== x.h) put.push({ kind: x.kind, id: x.id, body: x.body, rev: x.rev });
    for (const k in base.h) if (!here.has(k) && !k.startsWith('doc/')) gone.push({ kind: k.split('/')[0], id: k.slice(4) });
    if (!put.length && !gone.length && !force && Date.now() - pulled < EVERY) return;
    const r = await call({ put, gone }); if (!r.items || auth.currentUser?.uid !== uid) return;
    pulled = Date.now(); alerts = r.alerts || [];
    // Something changed here while we waited: send that first, then take the answer
    const after = local(); if (after.size !== here.size || [...after].some(([k, x]) => here.get(k)?.h !== x.h)) { for (const x of put) if (!r.full.includes(x.id)) base.h[x.kind + '/' + x.id] = here.get(x.kind + '/' + x.id).h; for (const x of gone) delete base.h[x.kind + '/' + x.id]; save('tf_sync', base); again = true; return; }
    const bad = {}; for (const [k, x] of here) if (r.full.includes(x.id) || base.bad[k] === x.h) bad[k] = x.h;
    fresh = write(r.items, here, bad) || fresh;
    save('tf_sync', { uid, bad, h: Object.fromEntries(r.items.map(x => [x.kind + '/' + x.id, hash(x.body)])) });
    dispatchEvent(new Event('tf-account'));
  } finally { busy = false; if (fresh) dispatchEvent(new Event('tf-synced')); if (again) { again = false; soon(); } }
}
export const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 1200); };
/** Ticks off a step in the new user guide. */
export function step(id) { const s = load('tf_steps', {}); if (s[id]) return; save('tf_steps', { ...s, [id]: now() }); soon(); dispatchEvent(new Event('tf-steps')); }

export function start(a) {
  if (auth) return; auth = a;
  auth.onAuthStateChanged(u => { if (u) sync(true); else { alerts = []; dispatchEvent(new Event('tf-account')); } });
  document.addEventListener('visibilitychange', () => sync());
  setInterval(() => { if (!document.hidden) sync(); }, 30000);
}

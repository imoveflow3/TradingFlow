// The Community page's data: shared bots, who uses them, likes and reports.
//   GET  /api/community?sort=used|week|new|liked&q=&style=&k=&mine=1&following=1&by=username&id=&off=
//   GET  /api/community?suggest=text   -> people and bots that start with it, while you type
//   GET  /api/community?free=username  -> { ok } or why it cannot be used
//   POST /api/community { do: name|share|remove|use|like|unlike|report|follow|unfollow|wipe, ... }   signed-in only
// Counts are one per account and only ever come from the tables below.
// Nothing sent back says whose account a bot belongs to: only the username they picked.
import { whoIs } from './strategy.js';
import { RULES, clean, describe, houseSpec, makeBot, styleOf, STYLES } from '../../rules.js';
import { LIST, TF } from '../../botkit.js';
import { nameProblem, tidyName } from '../../names.js';

const PAGE = 24, MAX_BOTS = 10, PER_DAY = 5, HIDE_AT = 3, RENAME = 30 * 86400, MAX_FOLLOW = 500;
const OWNER = '2f2b492c59601bbbcaffc3dedb7a5b21ec80246b8af7ad6854c5fecfc5f816c7'; // the same hash index.html uses
const SORT = { used: 'uses DESC, likes DESC', week: 'week DESC, uses DESC', new: 'created DESC', liked: 'likes DESC, uses DESC' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const now = () => Math.floor(Date.now() / 1000);
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';

// Usernames, who follows whom, and which bot a copy came from. Also in tools/community.sql.
// names keeps the ones people gave up, so nobody can step into somebody else's old name.
const TABLES = ['CREATE TABLE IF NOT EXISTS names (name TEXT PRIMARY KEY, uid TEXT NOT NULL, current INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS names_uid ON names (uid, current)',
  'CREATE TABLE IF NOT EXISTS follows (uid TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, who))',
  'CREATE INDEX IF NOT EXISTS follows_who ON follows (who)',
  'CREATE TABLE IF NOT EXISTS forks (bot TEXT PRIMARY KEY, base TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS forks_base ON forks (base)',
  "INSERT OR IGNORE INTO names (name, uid, current, at) VALUES ('tradingflow', 'site', 1, 1798588800)"];
let made; const ready = db => made ||= db.batch(TABLES.map(t => db.prepare(t))).catch(e => { made = null; throw e; });
const nameOf = (db, uid) => uid ? db.prepare('SELECT name, at FROM names WHERE uid = ? AND current = 1').bind(uid).first() : null;
// An old username still leads to the person who had it
const uidOf = async (db, name) => (await db.prepare('SELECT uid FROM names WHERE name = ?').bind(tidyName(name)).first())?.uid || '';

async function isOwner(who) {
  if (!who?.email || who.email_verified !== true) return false;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(who.email.toLowerCase()));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') === OWNER;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'off' }, 503);
  const db = env.DB; await ready(db);
  const q = new URL(request.url).searchParams, who = await whoIs(request.headers.get('Authorization')), uid = who?.sub || '', owner = await isOwner(who);
  if (q.has('free')) return json(await freeName(db, tidyName(q.get('free')), uid));
  if (q.has('suggest')) return json(await suggest(db, str(q.get('suggest'), 40).toLowerCase()));
  const where = [], args = [now() - 7 * 86400, uid, uid];
  if (q.get('mine')) { if (!uid) return json({ error: 'signin' }, 401); where.push('uid = ?'); args.push(uid); }
  else if (!owner) where.push('hidden = 0');
  if (q.get('id')) { where.push('id = ?'); args.push(q.get('id').slice(0, 40)); }
  let person; if (q.get('by')) { const of = await uidOf(db, q.get('by')); if (!of) return json({ bots: [], more: false, person: null }); person = await profile(db, of, uid); where.push('uid = ?'); args.push(of); }
  if (q.get('following')) { if (!uid) return json({ error: 'signin' }, 401); where.push('uid IN (SELECT who FROM follows WHERE uid = ?)'); args.push(uid); }
  if (Object.hasOwn(STYLES, q.get('style') || '')) { where.push('style = ?'); args.push(q.get('style')); }
  if (LIST.includes(q.get('k'))) { where.push('k = ?'); args.push(q.get('k')); }
  const said = str(q.get('q'), 60).toLowerCase(), rank = [];
  for (const w of said.split(' ').filter(Boolean).slice(0, 5)) {
    if (w[0] === '@') { where.push('instr(lower(nick), ?) = 1'); args.push(w.slice(1)); continue; }
    where.push("instr(lower(name || ' ' || nick || ' ' || about || ' ' || words), ?) > 0"); args.push(w);
  }
  const off = Math.min(5000, Math.max(0, parseInt(q.get('off')) || 0)), sort = Object.hasOwn(SORT, q.get('sort') || '') ? SORT[q.get('sort')] : SORT.used;
  // instr() and not LIKE: D1 refuses LIKE patterns longer than 50 bytes
  // An exact name comes first, then names that start with it, then names that contain it
  if (said && said[0] !== '@') rank.push(said, said, said, said);
  const { results } = await env.DB.prepare(`SELECT id, nick, name, about, spec, style, k, tf, uses, likes, hidden, created, updated, uid = 'site' AS site,
      (SELECT COUNT(*) FROM uses u WHERE u.bot = bots.id AND u.at > ?) AS week,
      EXISTS (SELECT 1 FROM likes l WHERE l.bot = bots.id AND l.uid = ?) AS liked, uid = ? AS own,
      (SELECT base FROM forks f WHERE f.bot = bots.id) AS base, (SELECT COUNT(*) FROM forks f WHERE f.base = bots.id) AS copies
    FROM bots ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${rank.length ? "CASE WHEN lower(name) = ? OR lower(nick) = ? THEN 0 WHEN instr(lower(name), ?) = 1 THEN 1 WHEN instr(lower(name), ?) > 0 THEN 2 ELSE 3 END, " : ''}${sort}, created DESC, rowid LIMIT ${PAGE + 1} OFFSET ${off}`).bind(...args, ...rank).all();
  const bots = results.slice(0, PAGE), from = new Map();
  const bases = [...new Set(bots.map(b => b.base).filter(Boolean))];
  if (bases.length) for (const b of (await db.prepare(`SELECT id, name, nick FROM bots WHERE hidden = 0 AND id IN (${bases.map(() => '?')})`).bind(...bases).all()).results) from.set(b.id, b);
  return json({ bots: bots.map(b => ({ ...b, spec: b.spec ? JSON.parse(b.spec) : null, base: from.get(b.base) })), more: results.length > PAGE, owner, ...(uid && { me: (await nameOf(db, uid))?.name ?? null }), ...(person && { person }) });
}

async function freeName(db, name, uid) {
  const no = nameProblem(name); if (no) return { error: no };
  const row = await db.prepare('SELECT uid FROM names WHERE name = ?').bind(name).first();
  return !row || (uid && row.uid === uid) ? { ok: true, name } : { error: 'Somebody already has that one.' };
}
async function suggest(db, said) {
  const word = said.replace(/^@/, ''); if (!word) return { people: [], bots: [] };
  const [people, bots] = await Promise.all([
    /^[a-z0-9_]+$/.test(word) ? db.prepare(`SELECT n.name, COUNT(b.id) AS bots, SUM(b.uses) AS uses, n.uid = 'site' AS site FROM names n JOIN bots b ON b.uid = n.uid AND b.hidden = 0
      WHERE n.current = 1 AND n.name >= ? AND n.name < ? GROUP BY n.name ORDER BY n.name = ? DESC, uses DESC, n.name LIMIT 4`).bind(word, word + '~', word).all() : { results: [] },
    said[0] === '@' ? { results: [] } : db.prepare(`SELECT id, name, nick, k, tf, style, uses, uid = 'site' AS site FROM bots
      WHERE hidden = 0 AND (instr(lower(name), ?) = 1 OR instr(lower(name), ' ' || ?) > 0) ORDER BY lower(name) = ? DESC, uses DESC, likes DESC, name LIMIT 6`).bind(word, word, word).all()]);
  return { people: people.results, bots: bots.results };
}
async function profile(db, of, uid) {
  const [name, sums, fans] = await Promise.all([nameOf(db, of), db.prepare('SELECT COUNT(*) AS bots, COALESCE(SUM(uses), 0) AS uses, COALESCE(SUM(likes), 0) AS likes, MIN(created) AS since FROM bots WHERE uid = ? AND hidden = 0').bind(of).first(),
    db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(uid = ?), 0) AS me FROM follows WHERE who = ?').bind(uid, of).first()]);
  return name && { name: name.name, ...sums, followers: fans.n, following: !!fans.me, site: of === 'site', own: of === uid };
}

// Scams start with "message me", so contact details and promises of profit are not allowed anywhere
const CONTACT = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|gg|me|co|xyz|app|ly|link)\b|@|\b(?:telegram|whats ?app|discord|insta(?:gram)?|snap ?chat|dm me|text me|message me|cash ?app|paypal|venmo)\b|(?:\d[ ().-]{0,2}){10,}/i;
const PROMISE = /guarant|risk[ -]?free|can ?no?t lose|never lose|100 ?% ?(?:win|profit|accura)|get rich/i;
const RUDE = /\b(?:fuck\w*|shit\w*|cunts?|bitch\w*|nigg\w+|fagg?\w*|kikes?|spics?|chinks?|rapes?|rapist|porn\w*|whores?|sluts?|retard\w*)\b/i;
export function problem(name, about) {
  const all = name + ' \n ' + about;
  if (name.length < 3) return 'Give the bot a name of at least 3 letters.';
  if (CONTACT.test(all)) return 'Leave out links, usernames and contact details. They are how scams start.';
  if (PROMISE.test(all)) return 'Leave out promises about profit. The test results speak for the bot.';
  if (RUDE.test(all)) return 'Please keep the wording clean.';
  return '';
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'off' }, 503);
  const who = await whoIs(request.headers.get('Authorization')); if (!who) return json({ error: 'signin' }, 401);
  if (+request.headers.get('Content-Length') > 12000) return json({ error: 'That is too long.' }, 413);
  let b; try { b = await request.json(); } catch { b = null; } if (!b || typeof b !== 'object') return json({ error: 'bad' }, 400);
  await ready(env.DB); const uid = who.sub, id = str(b.id, 40), db = env.DB, q = (sql, ...a) => db.prepare(sql).bind(...a), t = now();

  if (b.do === 'wipe') { // called when somebody deletes their account
    const mine = 'SELECT id FROM bots WHERE uid = ?', touched = (await q('SELECT bot FROM uses WHERE uid = ? UNION SELECT bot FROM likes WHERE uid = ?', uid, uid).all()).results.map(r => r.bot);
    await db.batch([...['uses', 'likes', 'reports'].flatMap(x => [q(`DELETE FROM ${x} WHERE bot IN (${mine})`, uid), q(`DELETE FROM ${x} WHERE uid = ?`, uid)]), q(`DELETE FROM forks WHERE bot IN (${mine})`, uid), q('DELETE FROM bots WHERE uid = ?', uid), q('DELETE FROM follows WHERE uid = ? OR who = ?', uid, uid),
      q("UPDATE names SET uid = '', current = 0 WHERE uid = ?", uid), q('DELETE FROM outbox WHERE endpoint IN (SELECT endpoint FROM push WHERE uid = ?)', uid), ...['items', 'alerts', 'push'].map(x => q(`DELETE FROM ${x} WHERE uid = ?`, uid)), ...touched.flatMap(x => recount(q, x))]);
    return json({ ok: true });
  }
  if (b.do === 'name') {
    const name = tidyName(b.name), was = await nameOf(db, uid); if (was?.name === name) return json({ ok: true, name });
    const can = await freeName(db, name, uid); if (can.error) return json(can, 409);
    const sharing = await q('SELECT 1 FROM bots WHERE uid = ?', uid).first();
    if (was && sharing && was.at > t - RENAME) return json({ error: `You can change your username once every 30 days. Next time: ${new Date((was.at + RENAME) * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.` }, 429);
    // The name is the primary key, so if two people ask at once only one of them gets it
    await q('INSERT OR IGNORE INTO names (name, uid, current, at) VALUES (?, ?, 0, ?)', name, uid, t).run();
    if ((await q('SELECT uid FROM names WHERE name = ?', name).first())?.uid !== uid) return json({ error: 'Somebody already has that one.' }, 409);
    await db.batch([q('UPDATE names SET current = (name = ?), at = CASE WHEN name = ? THEN ? ELSE at END WHERE uid = ?', name, name, t, uid), q('UPDATE bots SET nick = ? WHERE uid = ?', name, uid),
      ...(sharing ? [] : [q('DELETE FROM names WHERE uid = ? AND current = 0', uid)])]);
    return json({ ok: true, name });
  }
  if (b.do === 'follow' || b.do === 'unfollow') {
    const of = await uidOf(db, b.who); if (!of) return json({ error: 'That person is not here any more.' }, 404);
    if (of === uid) return json({ error: 'That is you.' }, 400);
    if (b.do === 'unfollow') await q('DELETE FROM follows WHERE uid = ? AND who = ?', uid, of).run();
    else { if ((await q('SELECT COUNT(*) AS n FROM follows WHERE uid = ?', uid).first()).n >= MAX_FOLLOW) return json({ error: `You can follow ${MAX_FOLLOW} people.` }, 429); await q('INSERT OR IGNORE INTO follows (uid, who, at) VALUES (?,?,?)', uid, of, t).run(); }
    return json({ ok: true, person: await profile(db, of, uid) });
  }
  if (b.do === 'share') {
    const spec = clean(b.spec), name = str(b.name, 40), about = str(b.about, 280), wrong = problem(name, about);
    if (wrong) return json({ error: wrong }, 400);
    const nick = (await nameOf(db, uid))?.name; if (!nick) return json({ error: 'Pick a username first.' }, 400);
    if (!spec.rules.length) return json({ error: 'This bot has no entry rule yet. Add one first.' }, 400);
    if (!LIST.includes(b.k) || !Object.hasOwn(TF, b.tf)) return json({ error: 'Pick a market and timeframe.' }, 400);
    spec.name = name; const bot = makeBot({ id: 'x', spec });
    if (bot.max && TF[b.tf][1] > bot.max) return json({ error: `These rules need ${bot.max > 900 ? 'a chart of 1 hour or less' : 'the 1, 5 or 15 minute chart'}.` }, 400);
    const words = [...new Set([...spec.rules, ...spec.exit].map(r => RULES[r.t].name))].join(' ') + ' ' + describe(spec).slice(0, 600), style = styleOf(spec), body = JSON.stringify(spec), bare = s => JSON.stringify({ ...JSON.parse(s), name: '' });
    // The same bot twice helps nobody, and it would take the credit from whoever made it
    const twin = (await q("SELECT name, nick FROM bots WHERE k = ? AND tf = ? AND uid != ? AND hidden = 0 AND spec IS NOT NULL AND json_remove(spec, '$.name') = json_remove(?, '$.name') LIMIT 1", b.k, b.tf, uid, body).first())
      || (await q("SELECT id, name, nick FROM bots WHERE uid = 'site' AND k = ? AND tf = ?", b.k, b.tf).all()).results.find(h => { const s = houseSpec(h.id, b.k, b.tf); return s && bare(JSON.stringify(s)) === bare(body); });
    if (twin) return json({ error: `This is the same as ${twin.name} by ${twin.nick === 'TradingFlow' ? '' : '@'}${twin.nick}. Change something to make it yours, then share it.` }, 409);
    if (id) {
      const r = await q('UPDATE bots SET nick=?, name=?, about=?, spec=?, words=?, style=?, k=?, tf=?, updated=? WHERE id=? AND uid=?', nick, name, about, body, words, style, b.k, b.tf, t, id, uid).run();
      return r.meta.changes ? json({ id }) : json({ error: 'That bot is no longer shared.' }, 404);
    }
    const mine = (await q('SELECT spec, created FROM bots WHERE uid = ?', uid).all()).results;
    if (mine.length >= MAX_BOTS) return json({ error: `You can share ${MAX_BOTS} bots. Take one down first.` }, 429);
    if (mine.filter(m => m.created > t - 86400).length >= PER_DAY) return json({ error: `You can share ${PER_DAY} bots a day. Try again tomorrow.` }, 429);
    if (mine.some(m => bare(m.spec) === bare(body))) return json({ error: 'You already shared a bot with these exact rules.' }, 409);
    const nid = 'c' + crypto.randomUUID().replace(/-/g, '').slice(0, 11);
    const base = str(b.base, 40), from = base && await q('SELECT id FROM bots WHERE id = ? AND uid != ? AND hidden = 0', base, uid).first();
    await db.batch([q('INSERT INTO bots (id, uid, nick, name, about, spec, words, style, k, tf, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', nid, uid, nick, name, about, body, words, style, b.k, b.tf, t, t),
      ...(from ? [q('INSERT OR IGNORE INTO forks (bot, base, at) VALUES (?,?,?)', nid, base, t)] : []),
      q('INSERT OR IGNORE INTO alerts (uid, id, title, text, url, at) SELECT uid, ?, ?, ?, ?, ? FROM follows WHERE who = ?', 'bot-' + nid, `New bot from @${nick}`, name, './community.html#bot=' + nid, t, uid)]);
    return json({ id: nid });
  }
  const bot = id && await q('SELECT id, uid, hidden FROM bots WHERE id = ?', id).first(); if (!bot) return json({ error: 'That bot is no longer shared.' }, 404);
  const own = bot.uid === uid;
  if (b.do === 'remove') {
    if (bot.uid === 'site' || !(own || await isOwner(who))) return json({ error: 'Only the person who shared it can take it down.' }, 403);
    await db.batch([...['uses', 'likes', 'reports'].map(x => q(`DELETE FROM ${x} WHERE bot = ?`, id)), q('DELETE FROM forks WHERE bot = ?', id), q('DELETE FROM alerts WHERE id = ?', 'bot-' + id), q('DELETE FROM bots WHERE id = ?', id)]); return json({ ok: true });
  }
  if (bot.hidden) return json({ error: 'That bot is no longer shared.' }, 404);
  if (b.do === 'use' || b.do === 'like' || b.do === 'unlike') {
    if (own) return json({ ok: true, own: true }); // your own bot does not count
    const x = b.do === 'use' ? 'uses' : 'likes';
    await db.batch([b.do === 'unlike' ? q('DELETE FROM likes WHERE bot = ? AND uid = ?', id, uid) : q(`INSERT OR IGNORE INTO ${x} (bot, uid, at) VALUES (?,?,?)`, id, uid, t), ...recount(q, id)]);
    return json({ ok: true, ...await q('SELECT uses, likes FROM bots WHERE id = ?', id).first() });
  }
  if (b.do === 'report') {
    if (own || bot.uid === 'site') return json({ ok: true });
    await db.batch([q('INSERT OR IGNORE INTO reports (bot, uid, why, at) VALUES (?,?,?,?)', id, uid, str(b.why, 200) || 'none', t), q('UPDATE bots SET hidden = 1 WHERE id = ? AND (SELECT COUNT(*) FROM reports WHERE bot = ?) >= ?', id, id, HIDE_AT)]);
    return json({ ok: true });
  }
  return json({ error: 'bad' }, 400);
}
const recount = (q, id) => [q('UPDATE bots SET uses = (SELECT COUNT(*) FROM uses WHERE bot = bots.id), likes = (SELECT COUNT(*) FROM likes WHERE bot = bots.id) WHERE id = ?', id)];

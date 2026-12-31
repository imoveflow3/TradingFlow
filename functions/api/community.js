// The Community page's data: shared bots, who uses them, likes and reports.
//   GET  /api/community?sort=used|week|new|liked&q=&style=&k=&mine=1&id=&off=
//   POST /api/community { do: share|remove|use|like|unlike|report|wipe, ... }   signed-in only
// Counts are one per account and only ever come from the tables below.
// Nothing sent back says whose account a bot belongs to: only the nickname they typed.
import { whoIs } from './strategy.js';
import { RULES, clean, describe, makeBot, styleOf, STYLES } from '../../rules.js';
import { LIST, TF } from '../../botkit.js';

const PAGE = 24, MAX_BOTS = 10, PER_DAY = 5, HIDE_AT = 3;
const OWNER = '2f2b492c59601bbbcaffc3dedb7a5b21ec80246b8af7ad6854c5fecfc5f816c7'; // the same hash index.html uses
const SORT = { used: 'uses DESC, likes DESC', week: 'week DESC, uses DESC', new: 'created DESC', liked: 'likes DESC, uses DESC' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const now = () => Math.floor(Date.now() / 1000);
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';

async function isOwner(who) {
  if (!who?.email || who.email_verified !== true) return false;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(who.email.toLowerCase()));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') === OWNER;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'off' }, 503);
  const q = new URL(request.url).searchParams, who = await whoIs(request.headers.get('Authorization')), uid = who?.sub || '', owner = await isOwner(who);
  const where = [], args = [now() - 7 * 86400, uid, uid];
  if (q.get('mine')) { if (!uid) return json({ error: 'signin' }, 401); where.push('uid = ?'); args.push(uid); }
  else if (!owner) where.push('hidden = 0');
  if (q.get('id')) { where.push('id = ?'); args.push(q.get('id').slice(0, 40)); }
  if (Object.hasOwn(STYLES, q.get('style') || '')) { where.push('style = ?'); args.push(q.get('style')); }
  if (LIST.includes(q.get('k'))) { where.push('k = ?'); args.push(q.get('k')); }
  for (const w of str(q.get('q'), 60).split(' ').filter(Boolean).slice(0, 5)) {
    const like = '%' + w.replace(/[\\%_]/g, '\\$&') + '%';
    where.push("(name || ' ' || nick || ' ' || about || ' ' || words) LIKE ? ESCAPE '\\'"); args.push(like);
  }
  const off = Math.min(5000, Math.max(0, parseInt(q.get('off')) || 0)), sort = Object.hasOwn(SORT, q.get('sort') || '') ? SORT[q.get('sort')] : SORT.used;
  const { results } = await env.DB.prepare(`SELECT id, nick, name, about, spec, style, k, tf, uses, likes, hidden, created, updated, uid = 'site' AS site,
      (SELECT COUNT(*) FROM uses u WHERE u.bot = bots.id AND u.at > ?) AS week,
      EXISTS (SELECT 1 FROM likes l WHERE l.bot = bots.id AND l.uid = ?) AS liked, uid = ? AS own
    FROM bots ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${sort}, created DESC, rowid LIMIT ${PAGE + 1} OFFSET ${off}`).bind(...args).all();
  return json({ bots: results.slice(0, PAGE).map(b => ({ ...b, spec: b.spec ? JSON.parse(b.spec) : null })), more: results.length > PAGE, owner });
}

// Scams start with "message me", so contact details and promises of profit are not allowed anywhere
const CONTACT = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|gg|me|co|xyz|app|ly|link)\b|@|\b(?:telegram|whats ?app|discord|insta(?:gram)?|snap ?chat|dm me|text me|message me|cash ?app|paypal|venmo)\b|(?:\d[ ().-]{0,2}){10,}/i;
const PROMISE = /guarant|risk[ -]?free|can ?no?t lose|never lose|100 ?% ?(?:win|profit|accura)|get rich/i;
const RUDE = /\b(?:fuck\w*|shit\w*|cunts?|bitch\w*|nigg\w+|fagg?\w*|kikes?|spics?|chinks?|rapes?|rapist|porn\w*|whores?|sluts?|retard\w*)\b/i;
export function problem(name, about, nick) {
  const all = [name, about, nick].join(' \n ');
  if (name.length < 3) return 'Give the bot a name of at least 3 letters.';
  if (nick.length < 2) return 'Pick a nickname of at least 2 letters.';
  if (/trading ?flow|\badmin|official|moderator|\bsupport\b/i.test(nick)) return 'That nickname is reserved. Pick another one.';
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
  const uid = who.sub, id = str(b.id, 40), db = env.DB, q = (sql, ...a) => db.prepare(sql).bind(...a), t = now();

  if (b.do === 'wipe') { // called when somebody deletes their account
    const mine = 'SELECT id FROM bots WHERE uid = ?', touched = (await q('SELECT bot FROM uses WHERE uid = ? UNION SELECT bot FROM likes WHERE uid = ?', uid, uid).all()).results.map(r => r.bot);
    await db.batch([...['uses', 'likes', 'reports'].flatMap(x => [q(`DELETE FROM ${x} WHERE bot IN (${mine})`, uid), q(`DELETE FROM ${x} WHERE uid = ?`, uid)]), q('DELETE FROM bots WHERE uid = ?', uid), q('DELETE FROM outbox WHERE endpoint IN (SELECT endpoint FROM push WHERE uid = ?)', uid), ...['items', 'alerts', 'push'].map(x => q(`DELETE FROM ${x} WHERE uid = ?`, uid)), ...touched.flatMap(x => recount(q, x))]);
    return json({ ok: true });
  }
  if (b.do === 'share') {
    const spec = clean(b.spec), name = str(b.name, 40), about = str(b.about, 280), nick = str(b.nick, 24), wrong = problem(name, about, nick);
    if (wrong) return json({ error: wrong }, 400);
    if (!spec.rules.length) return json({ error: 'This bot has no entry rule yet. Add one first.' }, 400);
    if (!LIST.includes(b.k) || !Object.hasOwn(TF, b.tf)) return json({ error: 'Pick a market and timeframe.' }, 400);
    spec.name = name; const bot = makeBot({ id: 'x', spec });
    if (bot.max && TF[b.tf][1] > bot.max) return json({ error: `These rules need ${bot.max > 900 ? 'a chart of 1 hour or less' : 'the 1, 5 or 15 minute chart'}.` }, 400);
    const words = [...new Set([...spec.rules, ...spec.exit].map(r => RULES[r.t].name))].join(' ') + ' ' + describe(spec).slice(0, 600), style = styleOf(spec), body = JSON.stringify(spec);
    if (id) {
      const r = await q('UPDATE bots SET nick=?, name=?, about=?, spec=?, words=?, style=?, k=?, tf=?, updated=? WHERE id=? AND uid=?', nick, name, about, body, words, style, b.k, b.tf, t, id, uid).run();
      return r.meta.changes ? json({ id }) : json({ error: 'That bot is no longer shared.' }, 404);
    }
    const mine = (await q('SELECT spec, created FROM bots WHERE uid = ?', uid).all()).results, same = s => JSON.stringify({ ...JSON.parse(s), name: '' });
    if (mine.length >= MAX_BOTS) return json({ error: `You can share ${MAX_BOTS} bots. Take one down first.` }, 429);
    if (mine.filter(m => m.created > t - 86400).length >= PER_DAY) return json({ error: `You can share ${PER_DAY} bots a day. Try again tomorrow.` }, 429);
    if (mine.some(m => same(m.spec) === same(body))) return json({ error: 'You already shared a bot with these exact rules.' }, 409);
    const nid = 'c' + crypto.randomUUID().replace(/-/g, '').slice(0, 11);
    await q('INSERT INTO bots (id, uid, nick, name, about, spec, words, style, k, tf, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', nid, uid, nick, name, about, body, words, style, b.k, b.tf, t, t).run();
    return json({ id: nid });
  }
  const bot = id && await q('SELECT id, uid, hidden FROM bots WHERE id = ?', id).first(); if (!bot) return json({ error: 'That bot is no longer shared.' }, 404);
  const own = bot.uid === uid;
  if (b.do === 'remove') {
    if (bot.uid === 'site' || !(own || await isOwner(who))) return json({ error: 'Only the person who shared it can take it down.' }, 403);
    await db.batch([...['uses', 'likes', 'reports'].map(x => q(`DELETE FROM ${x} WHERE bot = ?`, id)), q('DELETE FROM bots WHERE id = ?', id)]); return json({ ok: true });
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

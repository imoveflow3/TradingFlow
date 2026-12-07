// Cloudflare Pages Function: /api/calendar
// Serves this week's economic calendar for the event-risk banner and badges.
//
// ForexFactory answers 429 to Cloudflare's datacenter egress while serving
// ordinary IPs fine — verified by comparing the same request from the edge
// (429) against a local machine (200). So the live fetch is attempted but is
// not trusted to work, and the real source is a snapshot committed hourly by
// .github/workflows/calendar.yml.
//
// Order: live feed, the snapshot read from the repo, the copy bundled with
// this deployment, then the stale edge copy.
// Always returns an array (possibly empty) plus `source`, never throws.

const CACHE_TTL = 1800;
const FEED = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
// Snapshot commits carry [skip ci] so they do not each consume a Cloudflare
// build, which means the deployment's own copy can lag. Read the repo first.
const RAW_SNAPSHOT = 'https://raw.githubusercontent.com/imoveflow3/TradingFlow/main/data/calendar.json';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cacheKey = new Request(url.origin + '/api/calendar');
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const attempts = [];
  let events = null, source = null, fetchedAt = null;

  // 1) Live feed — usually rate-limited from here, but free when it works.
  try {
    const res = await fetch(FEED, { headers: { 'User-Agent': UA } });
    if (!res.ok) {
      attempts.push('live: HTTP ' + res.status);
    } else {
      const data = await res.json();
      if (Array.isArray(data) && data.length) {
        events = data; source = 'forexfactory/live'; fetchedAt = Date.now();
        attempts.push('live: ok');
      } else {
        attempts.push('live: unexpected shape');
      }
    }
  } catch (e) {
    attempts.push('live: fetch failed');
  }

  // 2) Snapshot committed by the hourly workflow, served from our own origin.
  if (!events) {
    try {
      const res = await fetch(RAW_SNAPSHOT, { headers: { 'User-Agent': UA } });
      if (!res.ok) {
        attempts.push('snapshot: HTTP ' + res.status);
      } else {
        const snap = await res.json();
        if (Array.isArray(snap?.events) && snap.events.length) {
          events = snap.events;
          source = 'snapshot';
          fetchedAt = snap.fetchedAt ?? null;
          attempts.push('snapshot: ok');
        } else {
          attempts.push('snapshot: empty');
        }
      }
    } catch (e) {
      attempts.push('snapshot: fetch failed');
    }
  }

  // 3) Whatever shipped with this deployment, if the repo read failed too.
  if (!events) {
    try {
      const res = await fetch(url.origin + '/data/calendar.json');
      if (res.ok) {
        const snap = await res.json();
        if (Array.isArray(snap?.events) && snap.events.length) {
          events = snap.events;
          source = 'bundled';
          fetchedAt = snap.fetchedAt ?? null;
          attempts.push('bundled: ok');
        }
      } else {
        attempts.push('bundled: HTTP ' + res.status);
      }
    } catch (e) {
      attempts.push('bundled: fetch failed');
    }
  }

  if (!events) {
    const stale = await cache.match(new Request(cacheKey.url), { ignoreMethod: true });
    if (stale) return stale;
    // An empty array keeps the scanner working: no banner, no badges, no crash.
    return json({ events: [], source: 'none', attempts });
  }

  const resp = json({ events, source, fetchedAt, attempts });
  resp.headers.set('Cache-Control', `public, max-age=${CACHE_TTL}`);
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

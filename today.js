// The card at the top of the home page. New people get their next step,
// everyone else gets what changed while they were away. Also starts account sync.
import { start, alerts, step } from './sync.js';
import { mount, current } from './alerts.js';
import { START, money, nm } from './botkit.js';
import { esc } from './viz.js';

const box = document.getElementById('u-today'), load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const STEPS = [
  ['market', 'Open the chart and pick a market', { tab: 'scan' }], ['scan', 'Scan it to see which way it leans', { tab: 'scan' }],
  ['test', 'Test a bot on past prices', { tab: 'test', bot: 'retest', k: 'SPX500', tf: '1D' }], ['practice', 'Let a bot practice with pretend money', { tab: 'bots' }], ['alerts', 'Turn on alerts', null]];
// When this visit started, and when the one before it ended
const seen = load('tf_seen', 0), since = Date.now() - seen > 1800e3 ? seen : load('tf_since', 0);
const stamp = () => { localStorage.setItem('tf_seen', Date.now()); localStorage.setItem('tf_since', since); };
stamp(); setInterval(() => { if (!document.hidden) stamp(); }, 60000);

let runs = null, known = false;
const ago = ms => { const h = (Date.now() - ms) / 3600e3; return h < 1 ? 'less than an hour ago' : h < 24 ? `${Math.floor(h)} hour${h < 2 ? '' : 's'} ago` : h < 48 ? 'yesterday' : `${Math.floor(h / 24)} days ago`; };
function draw() {
  if (!known) return;
  const user = _fbAuth.currentUser, done = load('tf_steps', {}), n = STEPS.filter(s => done[s[0]]).length, next = STEPS.find(s => !done[s[0]]), bots = load('tf_practice_bots', []);
  const dots = `<span class="td-dots" role="img" aria-label="${n} of 5 steps done">${STEPS.map(s => `<i${done[s[0]] ? ' class="on"' : ''}></i>`).join('')}</span>`;
  let html = '';
  if (!user) html = `<div><h2>New to trading?</h2><p>Five short steps: read a chart, test a bot, and practice with pretend money.</p></div><div class="td-act"><a class="tf-btn" href="guide.html">Start here</a></div>`;
  else {
    if (bots.length) {
      const closed = bots.flatMap(b => (b.done || []).filter(t => t.xt * 1000 > since).map(t => ({ ...t, b }))), bal = b => (b.done || []).reduce((v, t) => v * (1 + b.risk / 100 * t.r), START), net = bots.reduce((v, b) => v + bal(b) - START, 0), won = closed.filter(t => t.r > 0).length;
      html += `<div><h2>${since ? 'Since your last visit' : 'Your practice bots'}</h2><p>${!runs ? 'Checking on your practice bots…' : `${closed.length ? `Your bots finished ${closed.length} trade${closed.length === 1 ? '' : 's'} and won ${won}.` : 'No bot finished a trade.'} Together they are ${Math.abs(net) < .5 ? 'even' : `<b class="${net > 0 ? 'tf-up' : 'tf-down'}">${net > 0 ? 'up' : 'down'} ${money(Math.abs(net))}</b>`} in pretend money${runs.open ? `, with ${runs.open} trade${runs.open === 1 ? '' : 's'} open` : ''}.`}${since ? ` You were here ${ago(since)}.` : ''}</p>
        ${alerts.length ? `<ul>${alerts.slice(0, 3).map(a => `<li><b>${esc(a.title)}</b> <span>${esc(a.text)}</span></li>`).join('')}</ul>` : ''}</div><div class="td-act"><button class="tf-btn" data-td='{"tab":"bots"}'>See your bots</button>${done.alerts ? '' : '<button class="tf-btn quiet" data-td="alerts">Turn on alerts</button>'}</div>`;
    }
    if (next && !(bots.length && next[0] === 'alerts')) html += `<div><h2>${n ? 'Your next step' : 'Welcome. Start with this'}</h2><p>${next[1]}. ${dots}</p></div><div class="td-act"><button class="tf-btn${bots.length ? ' quiet' : ''}" data-td='${next[2] ? JSON.stringify(next[2]) : 'alerts'}'>${next[2] ? 'Do this now' : 'Turn on alerts'}</button><a class="td-all" href="guide.html">See all five steps</a></div>`;
    if (!html) html = `<div><h2>Welcome back</h2><p>No bots are practicing right now. Start one and this card will tell you how it did each time you come back.</p></div><div class="td-act"><button class="tf-btn" data-td='{"tab":"bots"}'>Pick a bot</button></div>`;
  }
  box.innerHTML = html; box.hidden = false;
}
async function catchUp() { if (_fbAuth.currentUser && load('tf_practice_bots', []).length && window.labCatchUp) { runs = await window.labCatchUp().catch(() => ({ open: 0 })); draw(); } }
box.addEventListener('click', e => { const b = e.target.closest('[data-td]'); if (!b) return; if (b.dataset.td === 'alerts') { openNotifyPanel(); return; } localStorage.setItem('tf_lab_go', b.dataset.td); tfRoute('chart'); });

window.mountAlerts = () => mount(document.getElementById('al-box'));
start(_fbAuth);
_fbAuth.onAuthStateChanged(() => { known = true; draw(); catchUp(); });
addEventListener('tf-account', draw); addEventListener('tf-steps', draw); addEventListener('tf-synced', () => { draw(); catchUp(); });
current().then(s => { if (s && !load('tf_steps', {}).alerts && _fbAuth.currentUser) step('alerts'); }).catch(() => {});
if (location.hash === '#alerts') {
  history.replaceState(null, '', './'); let asked = false, off = null;
  off = _fbAuth.onAuthStateChanged(u => { if (u) { openNotifyPanel(); setTimeout(() => off()); } else if (!asked) { asked = true; authShowWall('signup'); } });
}

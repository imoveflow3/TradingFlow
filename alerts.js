// Turns phone and computer alerts on and off. They arrive even when the site is closed.
import { call, step } from './sync.js';
const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let sub = null, note = '', el;
const want = () => ({ bots: true, news: true, ...load('tf_alerts', {}) });

export async function current() { if (!can) return null; const r = await navigator.serviceWorker.getRegistration('./'); sub = r ? await r.pushManager.getSubscription() : null; return sub && Notification.permission === 'granted' ? sub : null; }
async function on() {
  if (await Notification.requestPermission() !== 'granted') return 'Your browser is blocking alerts. Allow notifications for this site in its settings, then try again.';
  const { key } = await fetch('/api/account?key=1').then(r => r.json()); if (!key) return 'Alerts are not available right now. Try again later.';
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  await navigator.serviceWorker.register('sw.js', { scope: './' }); const reg = await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription(); if (old) await old.unsubscribe();
  sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const r = await tell(); if (r.error) { await sub.unsubscribe(); sub = null; return r.error === 'signin' ? 'Sign in first, then turn alerts on.' : 'That did not save. Try again in a minute.'; }
  step('alerts'); return test();
}
const tell = () => call({ sub: sub.toJSON(), ...want() });
async function test() { const r = await call({ test: sub.endpoint }); return r.ok ? 'Sent a test alert. It should pop up in a few seconds.' : 'Alerts are on, but the test did not go through. Try the test again in a minute.'; }
async function off() { if (sub) { await call({ unsub: sub.endpoint }); await sub.unsubscribe(); sub = null; } return 'Alerts are off on this device.'; }

export async function mount(box) {
  el = box; const live = await current().catch(() => null), w = want();
  const tick = (id, t, s) => `<label class="al-row"><input type="checkbox" data-al="${id}"${w[id] ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`;
  el.innerHTML = `<h3>Alerts on this device</h3>` + (live ? `<p class="al-on">Alerts are on, even when TradingFlow is closed.</p>
      ${tick('bots', 'My practice bots', 'When one opens or closes a trade')}${tick('news', 'Big news', 'About 30 minutes before it comes out')}
      <div class="al-acts"><button class="tf-btn small" data-al="test">Send a test</button><button class="tf-btn small quiet" data-al="off">Turn off</button></div>`
    : apple && !app ? `<p>On iPhone and iPad, alerts only work from the Home Screen:</p><ol><li>Open this site in Safari and tap the Share button.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Open TradingFlow from its new icon, sign in, and come back here.</li></ol>`
    : !can ? `<p>This browser cannot get alerts. Try Chrome, Edge, Firefox or Safari.</p>`
    : `<p>Get told when your practice bots trade and before big news, even when TradingFlow is closed.</p><div class="al-acts"><button class="tf-btn small" data-al="on">Turn on alerts</button></div>`) + `<p class="al-note" role="status">${note}</p>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-al]'); if (!b || b.disabled) return; b.disabled = true;
  try { note = await ({ on, off, test })[b.dataset.al](); } catch (x) { console.warn(x); note = 'That did not work. Try again in a minute.'; }
  await mount(el); note = '';
});
document.addEventListener('change', async e => {
  const id = e.target.dataset?.al; if (!id) return; localStorage.setItem('tf_alerts', JSON.stringify({ ...want(), [id]: e.target.checked }));
  const r = sub && await tell(); if (r?.error) { note = 'That did not save. Try again in a minute.'; mount(el); note = ''; }
});

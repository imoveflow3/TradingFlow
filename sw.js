// Shows alerts when TradingFlow is closed. It never stores or serves pages, so the site is always the newest one.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* an empty push still has to show something */ }
  e.waitUntil(self.registration.showNotification(m.title || 'TradingFlow', { body: m.text || 'Something changed. Open the site to see it.', icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: m.id, data: { url: m.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    for (const c of list) if ('navigate' in c) { try { await c.focus(); await c.navigate(url); return; } catch { /* not ours to move */ } }
    return self.clients.openWindow(url);
  }));
});

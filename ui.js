/* The site header, phone tab bar and footer, written once for every page.
   Put <header class="tf-head" id="tf-head"></header> first in the page and load
   this right after it, without defer, so the menu is there on first paint. */
/* Each market wears the color of its money: euro-flag blue, the purple twenty
   pound note, dollar-bill green. coins('EUR/USD') draws them, money('EUR/USD')
   gives the two colors. The symbol sits in data-s so it never becomes page text. */
(function () {
  var M = {
    USD: ['$', '#85bb65', '#0c2412'], EUR: ['€', '#2f6bff', '#ffe04a'], GBP: ['£', '#9b5cf2', '#ffffff'], JPY: ['¥', '#ff9dbd', '#4a0f26'],
    CHF: ['Fr', '#e23b34', '#ffffff'], CAD: ['C$', '#f26a3d', '#2b0a00'], AUD: ['A$', '#f5c400', '#00502b'], NZD: ['NZ', '#dce5ec', '#10161c'],
    BTC: ['₿', '#f7931a', '#2e1500'], ETH: ['Ξ', '#8f9bff', '#0e1240'], SOL: ['S', '#b574ff', '#1d0540'],
    XAU: ['Au', '#ffcf40', '#3d2800'], XAG: ['Ag', '#c3ced8', '#1a232b'],
    SPX: ['500', '#85bb65', '#0c2412'], NDX: ['100', '#1fc8d8', '#002a30'], DJI: ['30', '#6c9cf5', '#04163c'], RTY: ['2K', '#a9b7c9', '#111b28'],
    CL: ['Oil', '#a97b4f', '#1d0f02'], NG: ['Gas', '#62c0ff', '#03243c'],
    XRP: ['X', '#8fa3b8', '#0d151d'], DOGE: ['Ð', '#d9b64a', '#2c2100'], ADA: ['₳', '#3f7bff', '#ffffff'], BNB: ['B', '#f3ba2f', '#2b1e00'], LTC: ['Ł', '#b9c2cc', '#1a2230'], LINK: ['L', '#4a78f0', '#ffffff'], AVAX: ['A', '#ee5a5c', '#2a0506'],
    MXN: ['M$', '#2fa36b', '#ffffff'], ZAR: ['R', '#f0a63a', '#2b1700'], SEK: ['kr', '#3d86d8', '#ffe04a'], NOK: ['kr', '#d8505f', '#ffffff'], SGD: ['S$', '#f0788a', '#36060f']
  };
  var ALIAS = { NAS100: 'NDX', NQ: 'NDX', SPX500: 'SPX', ES: 'SPX', GSPC: 'SPX', DJI30: 'DJI', US2000: 'RTY', USOIL: 'CL', YM: 'DJI', GC: 'XAU', GOLD: 'XAU', SILVER: 'XAG', OIL: 'CL', NATGAS: 'NG', SI: 'XAG', DXY: 'USD', '6E': 'EUR', '6B': 'GBP', '6J': 'JPY', '6A': 'AUD', '6C': 'CAD' };
  function codes(d) {
    d = String(d).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (ALIAS[d] || M[d]) return [ALIAS[d] || d];
    var a = d.slice(0, -3), b = d.slice(-3);
    if (!M[a] || !M[b]) return [];
    // Everything here is priced in dollars, so only real currency pairs show two coins
    return /^(XAU|XAG|BTC|ETH|SOL|XRP|DOGE|ADA|BNB|LTC|LINK|AVAX)$/.test(a) ? [a] : [a, b];
  }
  window.money = function (d) {
    var c = codes(d); if (!c.length) return null;
    // The dollar is in most pairs, so the other side gives the pair its color
    if (c[0] === 'USD' && c[1]) c = [c[1], c[0]];
    return [M[c[0]][1], M[c[1] || c[0]][1]];
  };
  window.coins = function (d) {
    var c = codes(d);
    return c.length ? '<span class="coins" aria-hidden="true">' + c.map(function (k) { var m = M[k]; return '<i class="l' + m[0].length + '" data-s="' + m[0] + '" style="--c:' + m[1] + ';--t:' + m[2] + '"></i>'; }).join('') + '</span>' : '';
  };
  window.wear = function (el, d) {
    var m = window.money(d); if (!el) return;
    if (m) { el.style.setProperty('--m1', m[0]); el.style.setProperty('--m2', m[1]); } else { el.style.removeProperty('--m1'); el.style.removeProperty('--m2'); }
  };
})();
(function () {
  'use strict';
  var I = function (d) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var NAV = [
    { id: 'home',    href: './',            label: 'Home',    icon: I('<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z"/>') },
    { id: 'chart',   href: './#chart',      label: 'Chart',   icon: I('<path d="M7 4v3M7 15v4M17 5v4M17 16v3"/><rect x="4.5" y="7" width="5" height="8" rx="1"/><rect x="14.5" y="9" width="5" height="7" rx="1"/>') },
    { id: 'mybots',  href: 'mybots.html',   label: 'My Bots', icon: I('<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 4h6M1.800 12v3M22.200 12v3M9 16h6"/><path d="M9 12.200v.1M15 12.200v.1" stroke-width="2.800"/>') },
    { id: 'community', href: 'community.html', label: 'Community', icon: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 010 6.400M18 14.600c2.200.8 3.500 2.700 3.500 5.400"/>') },
    { id: 'news',    href: 'news.html',     label: 'News',    icon: I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h5"/>') }
  ];
  var SUB = {
    news: [['news', 'news.html', 'News and calendar'], ['picks', 'picks.html', 'Strongest stocks']],
    learn: [['guide', 'guide.html', 'Start here'], ['strategy', 'strategy.html', 'How it works'], ['strategies', './#strategies', 'Strategies'], ['bots', './#bots', 'Bot guide']]
  };
  var GROUP = { mybots: 'mybots', community: 'community', picks: 'news', strategy: 'learn', guide: 'learn', strategies: 'learn', bots: 'learn', news: 'news', home: 'home', chart: 'chart' };

  var file = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
  var isApp = file === 'index';
  var head = document.getElementById('tf-head');
  if (!head) return;

  function links(cls) {
    return NAV.map(function (n) {
      return '<a class="' + cls + '" data-nav="' + n.id + '" href="' + n.href + '">' + n.icon + '<span>' + n.label + '</span></a>';
    }).join('');
  }

  var bar = document.createElement('div');
  bar.className = 'tf-bar';
  bar.innerHTML = '<a class="tf-logo" data-nav-home href="./">' +
    '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8 3v22M20 3v22" stroke="currentColor" stroke-width="1.600"/><rect class="a" x="4" y="9" width="8" height="12" rx="1.500"/><rect class="b" x="16" y="6" width="8" height="10" rx="1.500"/></svg>' +
    'TradingFlow</a><nav class="tf-nav" aria-label="Main">' + links('tf-link') + '</nav>';
  var end = document.getElementById('tf-head-end') || document.createElement('div');
  end.id = 'tf-head-end';
  var theme = document.createElement('button');
  theme.className = 'tf-icon-btn';
  theme.type = 'button';
  theme.setAttribute('aria-label', 'Switch between light and dark');
  theme.innerHTML = I('<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 010 17z" fill="currentColor"/>');
  theme.onclick = function () {
    if (window.toggleTheme) return window.toggleTheme();
    var light = document.body.classList.toggle('light');
    try { localStorage.setItem('tf_theme', light ? 'light' : 'dark'); } catch (e) {}
  };
  end.insertBefore(theme, end.firstChild);
  // Home and Community handle their own button. Elsewhere it shows unless this browser has signed in.
  if (!isApp && ['community', 'mybots', 'join'].indexOf(file) < 0) {
    var inAlready = false; try { inAlready = !!localStorage.getItem('tf_user'); } catch (e) {}
    if (!inAlready) {
      var su = document.createElement('a'); su.className = 'tf-btn small'; su.textContent = 'Sign up';
      su.href = './?next=' + (['news', 'picks', 'guide', 'strategy'].indexOf(file) < 0 ? 'home' : file); end.appendChild(su);
    }
  }
  bar.appendChild(end);
  try { if (localStorage.getItem('tf_theme') === 'light') document.body.classList.add('light'); } catch (e) {}
  head.insertBefore(bar, head.firstChild);

  var sub = document.createElement('nav');
  sub.className = 'tf-sub';
  sub.setAttribute('aria-label', 'Section');
  head.appendChild(sub);

  var tabs = document.createElement('nav');
  tabs.className = 'tf-tabs';
  tabs.setAttribute('aria-label', 'Main');
  tabs.innerHTML = links('tf-tab');
  document.body.appendChild(tabs);

  // Marks the current page in the menu. The app calls this on every page switch.
  window.tfSetActive = function (page) {
    var group = GROUP[page] || '';
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === group) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var items = SUB[group] || [];
    sub.hidden = !items.length;
    sub.innerHTML = items.map(function (s) {
      return '<a href="' + s[1] + '"' + (s[0] === page ? ' aria-current="page"' : '') + '>' + s[2] + '</a>';
    }).join('');
  };
  window.tfSetActive(isApp ? 'home' : file);

  // "./" would reload the app when it is already open, so switch in place.
  if (isApp) document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="./"],a[href^="./#"]');
    if (!a || !window.tfRoute || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    window.tfRoute((a.getAttribute('href').split('#')[1]) || 'home');
  });

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-tf-foot]').forEach(function (f) {
      f.className = 'tf-foot';
      f.innerHTML = '<p>TradingFlow is for learning and research. It is not financial advice, and trading can lose you money.</p>' +
        '<nav aria-label="More"><a href="guide.html">Learn to trade</a><a href="disclaimer.html">Disclaimer</a><a href="privacy.html">Privacy</a>' +
        '<a href="https://instagram.com/tradingflowai" target="_blank" rel="noopener">Instagram</a>' +
        '<a href="https://tiktok.com/@_tradingflow" target="_blank" rel="noopener">TikTok</a>' +
        '<a href="https://youtube.com/@Tradingflowsai" target="_blank" rel="noopener">YouTube</a>' +
        '<a href="mailto:support.tradingflow@gmail.com">Email support</a></nav>';
    });
  });

  // ── Members. The real lock is on the server (functions/api/_middleware.js); this only sends people to the right page.
  var mem = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} };
  var kept = (mem('tf_pay') || '').split(',');
  var P = window.tfPay = {
    on: kept[0] === '1',
    in: function () { return /(^|; )tf_in=1/.test(document.cookie); },
    join: function (to) { location.href = 'join.html' + (to ? '?to=' + to : ''); },
    post: function (user, body) {
      return Promise.resolve(user ? user.getIdToken() : '').then(function (t) {
        return fetch('/api/pay', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body) });
      }).then(function (x) { return x.json(); }).catch(function () { return { error: 'net' }; });
    },
    pass: function (user, session) { return P.post(user, session ? { do: 'pass', session: session } : { do: 'pass' }); }
  };
  P.ready = Date.now() - kept[1] < 6e5 ? Promise.resolve() : fetch('/api/pay').then(function (x) { return x.json(); }).then(function (x) { P.on = !!x.on; mem('tf_pay', (P.on ? 1 : 0) + ',' + Date.now()); }).catch(function () {});
  if (['mybots', 'community', 'news', 'picks', 'strategy', 'guide'].indexOf(file) >= 0) P.ready.then(function () { if (P.on && !P.in()) location.replace('join.html?to=' + file); });

  // The phone's status bar takes the color of the header, in light and dark
  var tint = function () { var m = document.querySelector('meta[name=theme-color]'), c = getComputedStyle(head).backgroundColor; if (m && c && c.indexOf('rgba(0, 0, 0, 0)') < 0) m.content = c; };
  document.addEventListener('DOMContentLoaded', function () { tint(); new MutationObserver(tint).observe(document.body, { attributes: true, attributeFilter: ['class'] }); });

  // Phones: say once that the site is better on a computer, with a way to send the link there.
  // It comes back after 30 days. It never blocks the page.
  function pcNote() {
    var last = 0; try { last = +localStorage.getItem('tf_pc_note') || 0; } catch (e) {}
    if (innerWidth > 768 || !matchMedia('(pointer:coarse)').matches || Date.now() - last < 2592e6) return;
    var box = document.createElement('aside'); box.className = 'tf-pc'; box.setAttribute('aria-label', 'Better on a computer');
    box.innerHTML = '<b>Better on a computer</b><button type="button">Send link</button><button type="button" aria-label="Close">×</button>';
    var b = box.querySelectorAll('button'), url = location.origin + '/';
    var done = function () { try { localStorage.setItem('tf_pc_note', Date.now()); } catch (e) {} box.remove(); };
    b[1].onclick = done;
    b[0].onclick = function () {
      if (navigator.share) { navigator.share({ title: 'TradingFlow', url: url }).then(done, function () {}); return; }
      var say = function (t) { b[0].textContent = t; };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { say('Link copied'); }, function () { say(location.host); }); else say(location.host);
    };
    document.body.appendChild(box);
  }
  document.addEventListener('DOMContentLoaded', function () {
    // On the home page it waits until they scroll past the opening scene, so it does not cover it
    setTimeout(function () {
      var scene = document.getElementById('s-open'), after = document.getElementById('u-tick');
      if (!scene || !after || !scene.clientWidth || !window.IntersectionObserver) return pcNote();
      new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); pcNote(); } }, { rootMargin: '0px 0px -45% 0px' }).observe(after);
    }, 1500);
  });
})();

/* The site header, phone tab bar and footer, written once for every page.
   Put <header class="tf-head" id="tf-head"></header> first in the page and load
   this right after it, without defer, so the menu is there on first paint. */
(function () {
  'use strict';
  var I = function (d) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  var NAV = [
    { id: 'home',    href: './',            label: 'Home',    icon: I('<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z"/>') },
    { id: 'chart',   href: './#chart',      label: 'Chart',   icon: I('<path d="M7 4v3M7 15v4M17 5v4M17 16v3"/><rect x="4.5" y="7" width="5" height="8" rx="1"/><rect x="14.5" y="9" width="5" height="7" rx="1"/>') },
    { id: 'scanner', href: 'scan.html',     label: 'Scanner', icon: I('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>') },
    { id: 'news',    href: 'news.html',     label: 'News',    icon: I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h5"/>') },
    { id: 'learn',   href: 'strategy.html', label: 'Learn',   icon: I('<path d="M12 6.5C10 5 7 4.500 3 5v13c4-.5 7 0 9 1.500 2-1.500 5-2 9-1.500V5c-4-.5-7 0-9 1.500zM12 6.500v13"/>') }
  ];
  var SUB = {
    scanner: [['scan', 'scan.html', 'Currencies and futures'], ['picks', 'picks.html', 'Stocks']],
    learn: [['strategy', 'strategy.html', 'How it works'], ['strategies', './#strategies', 'Strategies'], ['bots', './#bots', 'Bot guide']]
  };
  var GROUP = { scan: 'scanner', picks: 'scanner', strategy: 'learn', strategies: 'learn', bots: 'learn', news: 'news', home: 'home', chart: 'chart' };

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
        '<nav aria-label="More"><a href="disclaimer.html">Disclaimer</a><a href="privacy.html">Privacy</a>' +
        '<a href="https://instagram.com/tradingflowai" target="_blank" rel="noopener">Instagram</a>' +
        '<a href="https://tiktok.com/@_tradingflow" target="_blank" rel="noopener">TikTok</a>' +
        '<a href="https://youtube.com/@Tradingflowsai" target="_blank" rel="noopener">YouTube</a>' +
        '<a href="mailto:support.tradingflow@gmail.com">Email support</a></nav>';
    });
  });
})();

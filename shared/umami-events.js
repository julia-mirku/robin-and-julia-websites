/* webstudio-mirku.ch – anonyme Umami-Ereignisse (Klicks). Keine Cookies, kein Speicher im Browser, keine sichtbaren Änderungen. */
(function () {
  'use strict';
  if (window.__wsEvents) return;
  window.__wsEvents = 1;

  // Scrolltiefe und Verweildauer: erst einschalten, wenn freigegeben
  var SCROLL = false, TIME = false;

  var path = location.pathname;
  var seg = path.split('/').filter(Boolean);
  var page = seg.length && !/\.html?$/i.test(seg[0]) ? '/' + seg[0] + '/' : '/';

  var queue = [];
  function send(name, data) {
    var d = { page: page, path: path };
    if (data) for (var k in data) if (data[k] != null && data[k] !== '') d[k] = String(data[k]).slice(0, 120);
    if (window.umami && typeof window.umami.track === 'function') {
      try { window.umami.track(name, d); } catch (e) {}
    } else if (queue.length < 50) {
      queue.push([name, d]);
    }
  }
  var tries = 0;
  (function flush() {
    if (window.umami && typeof window.umami.track === 'function') {
      while (queue.length) { var q = queue.shift(); try { window.umami.track(q[0], q[1]); } catch (e) {} }
      return;
    }
    if (++tries < 40) setTimeout(flush, 500);
  })();

  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  /* ---------- Scrolltiefe 25/50/75/100 % (einmal pro Seitenaufruf) ---------- */
  if (SCROLL) {
    var marks = [25, 50, 75, 100], done = {}, ticking = false, lastEl = null;
    var ratioOf = function (el) {
      if (!el || el === document || el === window) el = document.scrollingElement || document.documentElement;
      var isRoot = el === document.scrollingElement || el === document.documentElement || el === document.body;
      var h = isRoot ? Math.max(el.scrollHeight, document.body ? document.body.scrollHeight : 0) : el.scrollHeight;
      var vh = isRoot ? window.innerHeight : el.clientHeight;
      var top = isRoot ? (window.pageYOffset || el.scrollTop || 0) : el.scrollTop;
      if (h <= vh * 1.15) return -1;
      return (top + vh) / h;
    };
    var check = function () {
      ticking = false;
      var r = ratioOf(null);
      if (lastEl && lastEl.clientHeight > window.innerHeight * 0.6) r = Math.max(r, ratioOf(lastEl));
      if (r < 0) return;
      var pct = r >= 0.97 ? 100 : r * 100;
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        if (!done[m] && pct >= m) { done[m] = 1; send('scroll-' + m); }
      }
    };
    window.addEventListener('scroll', function (e) {
      var t = e.target;
      lastEl = t && t.nodeType === 1 ? t : null;
      if (!ticking) { ticking = true; requestAnimationFrame(check); }
    }, { passive: true, capture: true });
  }

  /* ---------- Verweildauer (nur sichtbare Zeit) ---------- */
  if (TIME) {
    var tmarks = [[15, 'time-15s'], [30, 'time-30s'], [60, 'time-1min'], [120, 'time-2min'], [300, 'time-5min']];
    var acc = 0, since = null, timer = null, ti = 0;
    var visibleMs = function () { return acc + (since != null ? now() - since : 0); };
    var schedule = function () {
      clearTimeout(timer); timer = null;
      while (ti < tmarks.length && visibleMs() >= tmarks[ti][0] * 1000) { send(tmarks[ti][1]); ti++; }
      if (ti < tmarks.length && since != null) timer = setTimeout(schedule, tmarks[ti][0] * 1000 - visibleMs() + 50);
    };
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        if (since != null) { acc += now() - since; since = null; }
        clearTimeout(timer); timer = null;
      } else if (since == null) { since = now(); schedule(); }
    }, { passive: true });
    if (document.visibilityState !== 'hidden') { since = now(); schedule(); }
  }

  /* ---------- Klicks ---------- */
  function label(el) {
    var s = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt') || '';
    if (!s) s = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!s) { var img = el.querySelector && el.querySelector('img[alt]'); if (img) s = img.getAttribute('alt'); }
    if (!s && el.id) s = '#' + el.id;
    if (!s && typeof el.className === 'string') s = '.' + el.className.trim().split(/\s+/)[0];
    return s.slice(0, 60);
  }
  var BOOK = /fresha|treatwell|shore\.com|booksy|calendly|timify|salonized|planity|simplybook|termin|booking|felizzio|koolelo/i;
  var ORDER = /just-eat|eat\.ch|ubereats|smood|foodbooking|lieferando|wolt/i;
  function classify(a) {
    var href = a.getAttribute('href') || '';
    var low = href.toLowerCase();
    if (low.indexOf('tel:') === 0) return ['click-call', null];
    if (low.indexOf('sms:') === 0) return ['click-sms', null];
    if (low.indexOf('mailto:') === 0) return ['click-email', null];
    if (/wa\.me|whatsapp/.test(low)) return ['click-whatsapp', null];
    var u; try { u = new URL(href, location.href); } catch (e) { return null; }
    var host = u.hostname.replace(/^www\./, ''), full = host + u.pathname;
    if (/google\.|g\.page|goo\.gl/.test(host) && /bewertung|rezension|review|avis|★/i.test(label(a))) return ['click-reviews', host];
    if (/(^|\.)maps\.google\.|google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com|waze\.com/.test(full)) return ['click-route', host];
    if (/\.pdf($|\?)/i.test(u.pathname)) return ['click-pdf', u.pathname.split('/').pop()];
    if (/instagram\.com/.test(host)) return ['click-instagram', host];
    if (/facebook\.com|tiktok\.com/.test(host)) return ['click-social', host];
    if (BOOK.test(full)) return ['click-booking', host];
    if (ORDER.test(full)) return ['click-order', host];
    if (/google\.|g\.page/.test(host)) return ['click-google', host];
    if (u.origin !== location.origin) return ['click-external', host];
    if (u.pathname === location.pathname && u.hash) return ['click-nav', u.hash.slice(0, 40)];
    if (u.pathname !== location.pathname) return ['click-link', u.pathname];
    return null;
  }

  var UI = 'button,[role="button"],[role="tab"],summary,label,[data-jr],[onclick],[tabindex]:not([tabindex="-1"]),input[type="radio"],input[type="checkbox"],select';
  var uiCount = 0, lastUi = '', lastUiT = 0;
  document.addEventListener('click', function (e) {
    try {
      var t = e.target;
      if (!t || t.nodeType !== 1) t = t && t.parentElement;
      if (!t || !t.closest) return;
      var a = t.closest('a[href]');
      if (a) {
        var c = classify(a);
        if (c) send(c[0], { label: label(a), target: c[1] });
        return;
      }
      if (uiCount >= 60) return;
      var el = t.closest(UI);
      var kind = 'ui-click';
      if (!el) {
        var img = t.closest('img,picture,figure');
        if (img) { el = img; kind = 'ui-photo'; }
        else if (window.getComputedStyle(t).cursor === 'pointer') el = t;
        else return;
      }
      if (el.closest('[role="tablist"]') || el.getAttribute('role') === 'tab') kind = 'ui-tab';
      if (el.matches('input,select')) { var lb = el.closest('label'); if (lb) el = lb; }
      var l = label(el);
      var tm = now();
      if (l === lastUi && tm - lastUiT < 1500) return;
      lastUi = l; lastUiT = tm; uiCount++;
      send(kind, { label: l });
    } catch (err) {}
  }, { passive: true, capture: true });
})();

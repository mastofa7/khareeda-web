// خريدة — Service Worker: التطبيق بيفتح من غير نت، والبيانات بتتزامن لما النت يرجع.
const VERSION = 'khareeda-web-pages-0.9.13-voice2';
const SHELL = [
  './',
  './index.html',
  './1-config.js',
  './2-config.json',
  './3-app.css',
  './17-ui.js',
  './15-store.js',
  './16-sync.js',
  './app-v2.js',
  './boot-guard.js',
  './19-manifest.webmanifest',
  './18-logo-mark.png',
  './4-favicon.png',
  './10-Icon-192.png',
  './11-Icon-512.png',
  './7-Almarai-Light.ttf',
  './8-Almarai-Regular.ttf',
  './5-Almarai-Bold.ttf',
  './6-Almarai-ExtraBold.ttf',
];

self.addEventListener('install', (e) => {
  // كل ملف لوحده: ملف ناقص ميفشّلش تثبيت النسخة الجديدة كلها.
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('khareeda-web-pages-') && k !== VERSION).map((k) => caches.delete(k))))
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

// النت الأول وبعده الكاش: التحديث بيوصل على طول، والأوفلاين لسه شغال.
function fresh(req, ms) {
  return new Promise((resolve, reject) => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => { if (ctl) ctl.abort(); reject(new Error('timeout')); }, ms);
    fetch(req, ctl ? { signal: ctl.signal } : undefined).then(
      (res) => { clearTimeout(t); resolve(res); },
      (err) => { clearTimeout(t); reject(err); }
    );
  });
}

function keep(req, res) {
  if (!res || !res.ok) return res;
  const copy = res.clone();
  caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // أي طلب للسيرفر (المزامنة) مبيتخزنش أبدًا
  if (url.pathname.startsWith('/api')) return;
  if (url.pathname.endsWith('/1-config.js') || url.pathname.endsWith('/2-config.json')) {
    e.respondWith(fresh(req, 8000).then((r) => keep(req, r)).catch(() => caches.match(req)));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(
      fresh(req, 10000)
        .then((r) => keep(req, r))
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }
  e.respondWith(
    fresh(req, 6000)
      .then((r) => keep(req, r))
      .catch(() => caches.match(req).then((hit) => hit || Response.error()))
  );
});

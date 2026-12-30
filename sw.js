/* HARPA (dulu RAMS) — Service Worker. Naikkan VERSI setiap kali file frontend berubah agar HP mengambil versi baru.
   V1.4.1: foto halaman masuk (img/login-bg.jpg laptop, img/login-bg-hp.jpg HP) tidak di-precache; ikut tersimpan saat pertama tampil. */
const VERSI = 'harpa-v1.6.7';
const ASET = [
  './', './index.html', './manifest.json',
  './css/style.css?v=1.6.7', './js/config.js?v=1.6.7', './js/rute.js?v=1.6.7', './js/core.js?v=1.6.7', './js/aturan.js?v=1.6.7', './js/ttd.js?v=1.6.7', './js/peta.js?v=1.6.7', './js/air.js?v=1.6.7', './js/gravel.js?v=1.6.7', './js/dopteks.js?v=1.6.7', './js/luteks.js?v=1.6.7', './js/lineup.js?v=1.6.7', './js/dop.js?v=1.6.7', './js/dokumen.js?v=1.6.7', './js/pkh.js?v=1.6.7', './js/sub.js?v=1.6.7', './js/subdok.js?v=1.6.7', './js/app.js?v=1.6.7', './js/review.js?v=1.6.7',
  './img/logo.png', './img/icon-192.png', './img/icon-512.png', './img/favicon.png', './img/unit-grader.webp', './img/unit-excavator.webp', './img/unit-backhoe.webp',
  './fonts/inter-Regular.woff', './fonts/inter-Medium.woff', './fonts/inter-SemiBold.woff', './fonts/inter-Bold.woff', './fonts/jbmono-Bold.woff'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(ASET)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSI && k !== 'rams-foto').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // API Google Apps Script & metode selain GET: selalu ke jaringan, tidak pernah di-cache
  if (e.request.method !== 'GET' || /script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  // Aset aplikasi sendiri: cache dulu (buka instan & tetap jalan saat offline), perbarui di latar
  if (url.origin === location.origin) {
    e.respondWith(caches.open(VERSI).then(async c => {
      const hit = await c.match(e.request, { ignoreSearch: url.pathname.endsWith('/') || url.pathname.endsWith('index.html') });
      const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // Pustaka CDN (ekspor Excel): cache setelah pertama kali dipakai
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(VERSI).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  }
});

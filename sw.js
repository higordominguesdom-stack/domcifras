// Guarda o app para abrir sem internet. As cifras ficam no cache do próprio Firestore.
const CACHE = 'domcifras-v11';
const SHELL = ['./', 'index.html', 'app.js', 'pdf.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'logo.png', 'logo-dark.png', 'logo-pdf.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname.endsWith('googleapis.com') && !u.hostname.startsWith('fonts')) return; // Firestore e Drive: sem cache aqui
  const same = u.origin === location.origin;
  const lib = /gstatic\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com/.test(u.hostname);
  if (!same && !lib) return;
  e.respondWith(
    (same ? fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
          : caches.match(e.request).then(r => r || fetch(e.request).then(n => { const c = n.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return n; })))
  );
});

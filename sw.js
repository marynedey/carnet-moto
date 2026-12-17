// Service worker : met l'application en cache pour l'ouvrir hors ligne.
// Le carnet lui-même est gardé par l'app (localStorage) et envoyé sur GitHub dès que possible.
const VERSION = 'cm-app-1.11.0'; // = VERSION de js/app.js
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/carnet.js', 'js/github.js', 'js/stockage.js', 'js/tableau.js', 'js/pdf.js',
  'fonts/barlow-condensed-500.woff2', 'fonts/barlow-condensed-600.woff2',
  'fonts/barlowcondensed-semibold.ttf', 'fonts/barlow-regular.ttf', 'fonts/barlow-italic.ttf', 'fonts/barlow-semibold.ttf',
  'icons/moto-defaut.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'icons/raccourci-plein.png', 'icons/raccourci-graissage.png', 'icons/raccourci-pression.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith('cm-app-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Cache d'abord (démarrage instantané, même sans réseau), mise à jour en arrière-plan.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // l'API GitHub passe directement
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const enCache = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    const reseau = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(req.mode === 'navigate' ? './' : req, res.clone());
      return res;
    }).catch(() => null);
    if (enCache) { e.waitUntil(reseau); return enCache; }
    return (await reseau) || (await cache.match('./')) || Response.error();
  })());
});

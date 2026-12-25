// Service Worker: Alles kommt frisch aus dem Netz, damit in einem Raum alle dieselbe Fassung
// haben. Ohne Netz (oder wenn es sehr langsam ist) springt der Speicher ein. So geht das
// Spiel allein auch im Zug. Schriften, Symbole und Reliefbilder kommen gleich aus dem Speicher.
const CACHE = 'punktgenau-1';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-700-normal.woff2',
  'fonts/barlow-semi-condensed-latin-600-normal.woff2', 'fonts/barlow-semi-condensed-latin-700-normal.woff2', 'fonts/barlow-semi-condensed-latin-800-normal.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maske-512.png',
  'data/at.json', 'data/de.json', 'data/ch.json', 'data/relief-at.webp', 'data/relief-de.webp', 'data/relief-ch.webp',
  'src/main.js', 'src/app.js', 'src/figures.js', 'src/game.js', 'src/geo.js', 'src/map.js', 'src/qr.js', 'src/room.js', 'src/shapes.js', 'src/sky.js', 'src/sound.js', 'src/store.js', 'src/text.js',
  'src/net/index.js', 'src/net/claude.js', 'src/net/link.js', 'src/net/local.js', 'src/net/mqtt.js', 'src/net/relay.js', 'src/net/vermittler.js',
  'src/ui/confetti.js', 'src/ui/dom.js', 'src/ui/finale.js', 'src/ui/help.js', 'src/ui/home.js', 'src/ui/lobby.js', 'src/ui/menu.js', 'src/ui/parts.js', 'src/ui/play.js', 'src/ui/settings.js', 'src/ui/table.js',
];
const STILL = /\/(fonts|icons)\/|\/relief-\w+\.webp$/;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith('punktgenau-') && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url), home = new URL('./', location).pathname;
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const start = url.pathname === home || url.pathname === `${home}index.html`;
  if (request.mode === 'navigate' && !start) return;
  e.respondWith(answer(e, start ? home : url.pathname, STILL.test(url.pathname)));
});

async function answer(e, path, still) {
  const cache = await caches.open(CACHE), saved = await cache.match(path);
  if (saved && still) return saved;
  let put;
  const fresh = fetch(path, { cache: 'no-cache' }).then((r) => { if (r.ok && r.type === 'basic') put = cache.put(path, r.clone()).catch(() => {}); return r; });
  e.waitUntil(fresh.then(() => put, () => {}));
  if (!saved) return fresh;
  return Promise.race([fresh.then((r) => (r.ok ? r : saved), () => saved), new Promise((ok) => { setTimeout(ok, 4000, saved); })]);
}

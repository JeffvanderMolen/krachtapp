// Service worker: bewaart de app-bestanden op het toestel, zodat de app offline opent.
//
// BELANGRIJK: verhoog VERSIE bij elke wijziging aan een bestand van de app.
// Alleen dan halen telefoons de nieuwe bestanden op en zien ze de melding "Nieuwe versie klaar".
// De service worker raakt IndexedDB nooit aan: logs en metingen blijven bij een update staan.

const VERSIE = 40;
const CACHE = `krachtapp-v${VERSIE}`;

const BESTANDEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/db.js',
  'js/eten.js',
  'js/voortgang.js',
  'js/plan.js',
  'js/spel.js',
  'js/profiel.js',
  'js/faceid.js',
  'js/kluis.js',
  'js/ui/blad.js',
  'js/ui/blok.js',
  'js/ui/dag.js',
  'js/ui/boodschappen.js',
  'js/ui/voortgang.js',
  'js/ui/eten.js',
  'js/ui/finisher.js',
  'js/ui/gerechten.js',
  'js/ui/icons.js',
  'js/ui/instellingen.js',
  'js/ui/intake.js',
  'js/ui/profiel.js',
  'js/ui/slot.js',
  'js/ui/backup.js',
  'js/ui/leeg.js',
  'js/ui/nav.js',
  'js/ui/training.js',
  'js/ui/vandaag.js',
  'js/ui/home.js',
  'js/home-indeling.js',
  'js/ui/week.js',
  'js/ui/weekmenu.js',
  'data/oefeningen.json',
  'data/producten.json',
  'data/gerechten.json',
  'data/maandag-meten.ics',
  'fonts/saira-extra-condensed-600-latin.woff2',
  'fonts/saira-extra-condensed-600-latin-ext.woff2',
  'fonts/saira-extra-condensed-800-latin.woff2',
  'fonts/saira-extra-condensed-800-latin-ext.woff2',
  'icons/icoon.svg',
  'icons/icoon-180.png',
  'icons/icoon-192.png',
  'icons/icoon-512.png',
];

// Installeren: alles vers van de server ophalen (niet uit de browsercache).
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(BESTANDEN.map((u) => new Request(u, { cache: 'reload' }))))
  );
  // Niet meteen overnemen: de app vraagt eerst of je wilt vernieuwen.
});

// Activeren: oude versies van de app-bestanden opruimen.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('krachtapp-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'activeer') self.skipWaiting();
});

// Ophalen: eerst uit de opslag op het toestel, anders van internet.
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin) return; // filmpjes en andere links gaan gewoon naar buiten

  const scope = new URL(self.registration.scope);
  const pad = url.pathname.slice(scope.pathname.length);
  if (r.mode === 'navigate' && (pad === '' || pad === 'index.html')) {
    e.respondWith(caches.match('index.html', { cacheName: CACHE }).then((c) => c || fetch(r)));
    return;
  }
  e.respondWith(caches.match(r, { cacheName: CACHE, ignoreSearch: true }).then((c) => c || fetch(r)));
});

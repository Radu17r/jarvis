// Ține aplicația pornibilă fără rețea. Schimbă VERSIUNE la fiecare urcare: așa ajung fișierele noi pe telefon.
const VERSIUNE = 'jarvis-v1';
const FISIERE = ['./', 'index.html', 'app.mjs', 'scena.mjs', 'text.mjs', 'panouri.mjs', 'graf.mjs', 'raport.mjs', 'stil.css', 'router.mjs', 'cripto.mjs', 'legatura-telefon.mjs', 'telefon.mjs', 'android.mjs', 'i18n.mjs', 'setari.mjs', 'voce-locala.mjs', 'mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'setari-mici.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs', 'manifest.webmanifest', 'icoane/icon-192.png', 'icoane/icon-512.png', 'icoane/maskable-512.png'];
const CAI = new Set(FISIERE.map((f) => new URL(f, self.location).pathname));

// „reload" ocolește memoria browserului, altfel o versiune nouă ar putea prinde fișiere vechi.
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSIUNE).then((c) => c.addAll(FISIERE.map((f) => new Request(f, { cache: 'reload' }))))));

// Fără skipWaiting: versiunea nouă așteaptă închiderea aplicației și se aplică la următoarea deschidere, nu în mijlocul unei discuții.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((chei) => Promise.all(chei.filter((k) => k !== VERSIUNE).map((k) => caches.delete(k))))));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // Doar fișierele aplicației. api.php și orice altceva merg direct în rețea și nu ating memoria.
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !CAI.has(u.pathname)) return;
  e.respondWith(caches.open(VERSIUNE).then(async (c) => (await c.match(u.pathname)) ?? fetch(e.request)));
});

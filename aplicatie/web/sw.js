// Ține aplicația pornibilă fără rețea. Schimbă VERSIUNE la fiecare urcare: așa ajung fișierele noi pe telefon.
const VERSIUNE = 'jarvis-v1';
const FISIERE = ['./', 'module.mjs', 'alege-cale.mjs', 'texte-locuri.mjs', 'activitate.mjs', 'cauta.mjs', 'index.html', 'app.mjs', 'scena.mjs', 'text.mjs', 'panouri.mjs', 'noaptea.mjs', 'flux.mjs', 'texte-flux.mjs', 'setari-legal.mjs', 'texte-legal.mjs', 'acorduri-legal.mjs', 'graf.mjs', 'raport.mjs', 'stil.css', 'router.mjs', 'cripto.mjs', 'legatura-telefon.mjs', 'telefon.mjs', 'android.mjs', 'i18n.mjs', 'setari.mjs', 'voce-locala.mjs', 'voce-jarvis.mjs', 'intrerupere.mjs', 'acorduri-telefon.mjs', 'setari-voce.mjs', 'media.mjs', 'atelier.mjs', 'texte-atelier.mjs', 'texte-media.mjs', 'teren.mjs', 'texte-teren.mjs', 'casca.mjs', 'media.css', 'mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'setari-mici.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs', 'evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'clienti.mjs', 'bugete.mjs', 'gust.mjs', 'setari-interfata.mjs', 'texte-interfata.mjs', 'widget-telefon.mjs', 'idei.mjs', 'texte-idei.mjs', 'setari-idei.mjs', 'manifest.webmanifest', 'icoane/icon-192.png', 'icoane/icon-512.png', 'icoane/maskable-512.png'];
const CAI = new Set(FISIERE.map((f) => new URL(f, self.location).pathname));

// „reload" ocolește memoria browserului, altfel o versiune nouă ar putea prinde fișiere vechi.
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSIUNE).then((c) => c.addAll(FISIERE.map((f) => new Request(f, { cache: 'reload' }))))));

// Fără skipWaiting: versiunea nouă așteaptă închiderea aplicației și se aplică la următoarea deschidere, nu în mijlocul unei discuții.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((chei) => Promise.all(chei.filter((k) => k !== VERSIUNE && k !== 'jarvis-acorduri').map((k) => caches.delete(k))))));

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // Doar fișierele aplicației. api.php și orice altceva merg direct în rețea și nu ating memoria.
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !CAI.has(u.pathname)) return;
  e.respondWith(caches.open(VERSIUNE).then(async (c) => (await c.match(u.pathname)) ?? fetch(e.request)));
});

// Cardurile de acord arătate ca notificări (acorduri-telefon.mjs): butoanele Da și Nu trimit răspunsul paginii.
// Dacă pagina e închisă, răspunsul se păstrează câteva minute și pagina se deschide ca să îl trimită calculatorului.
const ACORDURI = 'jarvis-acorduri', VALABIL = 10 * 60_000;
self.addEventListener('notificationclick', (e) => {
  const id = e.notification.data?.acord; if (typeof id !== 'string') return;
  e.notification.close();
  e.waitUntil((async () => {
    const pagini = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), raspuns = e.action === 'da' || e.action === 'nu' ? { tip: 'acord-raspuns', id, da: e.action === 'da' } : null;
    if (raspuns && pagini.length) { for (const p of pagini) p.postMessage(raspuns); return; }
    if (raspuns) await (await caches.open(ACORDURI)).put('acord/' + encodeURIComponent(id), new Response(JSON.stringify({ ...raspuns, la: Date.now() })));
    if (pagini.length) await pagini[0].focus(); else await self.clients.openWindow('./');
  })());
});
self.addEventListener('message', (e) => {
  if (e.data?.tip !== 'acorduri-pastrate') return;
  e.waitUntil((async () => {
    const c = await caches.open(ACORDURI);
    for (const cheie of await c.keys()) { const r = await (await c.match(cheie))?.json().catch(() => null); await c.delete(cheie); if (r && Date.now() - r.la < VALABIL) e.source?.postMessage({ tip: 'acord-raspuns', id: r.id, da: r.da === true }); }
  })());
});

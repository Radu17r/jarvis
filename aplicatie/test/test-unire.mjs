// Versiunea 1.6.0, după unirea ramurilor: nimic din ce a adus vreuna nu lipsește din pachet, din pagina telefonului sau din lista de cereri a releului.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), citeste = (...f) => readFileSync(join(AICI, ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const construire = citeste('..', 'construire', 'construieste.mjs'), server = citeste('server.mjs'), sw = citeste('web', 'sw.js'), releu = citeste('releu-pc.mjs');
const PACHET = construire.match(/const FISIERE = [\s\S]*?\];/)[0], PAGINA = construire.match(/const PAGINA = .*/)[0], WEB = server.match(/const WEB = new Set\(\[[\s\S]*?\]\)/)[0] + citeste('interfata-server.mjs').match(/export const WEB_INTERFATA = .*/)[0], SW = sw.match(/const FISIERE = .*/)[0];
const are = (lista, f) => lista.includes(`'${f}'`);
// Doar pe calculator: pașii de configurare (cu codul QR) și cuvântul de trezire. Restul paginii e aceeași pe telefon.
const DOAR_PC = ['configurare.mjs', 'qr.mjs', 'trezire.mjs', 'trezire-nucleu.mjs', 'trezire-lucrator.mjs', 'trezire-sunet.mjs',
  'hud.html', 'hud.mjs', 'hud-nucleu.mjs', 'paleta.html', 'paleta.mjs', 'paleta-nucleu.mjs', 'legatura-mica.mjs', 'interfata.css', 'interfata-butoane.mjs']; // și modul HUD cu paleta de comenzi

test('fiecare modul al serverului ajunge în pachet', () => {
  for (const f of readdirSync(AICI).filter((x) => x.endsWith('.mjs'))) assert.ok(are(PACHET, f), f + ' lipsește din lista de construire');
  assert.match(construire, /JarvisControl\.exe/, 'programul de control al ecranului se construiește odată cu pachetul');
});
test('fiecare fișier al paginii ajunge în pachet, e servit de server, e pe hosting și e ținut de telefon pentru lucrul fără rețea', () => {
  const web = readdirSync(join(AICI, 'web')).filter((x) => /\.(mjs|css|html)$/.test(x));
  for (const f of web) {
    assert.ok(are(PACHET, f), f + ' lipsește din pachet');
    if (f !== 'telefon.mjs') assert.ok(are(WEB, f), f + ' nu e servit de server');
    if (!DOAR_PC.includes(f)) { assert.ok(are(PAGINA, f), f + ' lipsește de pe hosting'); assert.ok(are(SW, f), f + ' lipsește din lista telefonului (sw.js)'); }
  }
  for (const f of ['manifest.webmanifest', 'sw.js']) assert.ok(are(PAGINA, f), f);
});
test('releul lasă să treacă cererile tuturor ecranelor de pe telefon și nimic necunoscut', async () => {
  const lista = releu.match(/const SCURTE = [\s\S]*?CERERI_TELEFON_MICI\);/)[0], { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs');
  const permise = new Set([...[...lista.matchAll(/(?:^\s*|[{,]\s*)'?([a-zA-Z][\w-]*)'?: \{/gm)].map((m) => m[1]), ...Object.keys(CERERI_TELEFON_MICI), 'mesaj', 'acord']);
  for (const c of ['stare', 'stop', 'sesiune', 'urmareste', 'trimite', 'istoric', 'autonom', 'proiecte', 'conversatii', 'agenti', 'agent', 'comutaAgent', 'raport', 'raportActiune', 'telefon-raport', 'telefon-rezultat', 'telefon-stare', 'setari', 'memorie', 'voce', 'vorbire', 'punte', 'costuri', 'liniste', 'fisier'])
    assert.ok(permise.has(c), `cererea „${c}” ar fi respinsă de releu`);
  assert.match(lista, /trimite: \{[^}]*voce: 'string'[^}]*fisiere: 'object'[^}]*\}/, 'cererea rostită și fișierele atașate trec împreună');
  // Ce trimite pagina telefonului prin `scurt({ tip: … })` trebuie să fie pe listă.
  const trimise = [...citeste('web', 'legatura-telefon.mjs').matchAll(/scurt\(\{ tip: '([\w-]+)'/g)].map((m) => m[1]); assert.ok(trimise.length >= 15);
  for (const c of trimise) assert.ok(permise.has(c), `pagina telefonului trimite „${c}”, dar releul nu o lasă să treacă`);
  // Și serverul are un răspuns pentru fiecare.
  for (const c of ['punte', 'vorbire', 'setari', 'memorie']) assert.match(server, new RegExp(`c\\.tip === '${c}'`), c);
});
test('versiunea 1.6.0 pe calculator, 1.1.0 pe telefon', () => {
  assert.equal(JSON.parse(citeste('package.json')).version, '1.6.0');
  const gradle = citeste('..', 'android', 'app', 'build.gradle.kts'); assert.match(gradle, /versionName = "1\.1\.0"/); assert.match(gradle, /versionCode = 2\b/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { rele++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 4).join('\n        ')); } }
console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

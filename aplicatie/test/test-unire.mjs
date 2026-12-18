// După unirea ramurilor (1.6.0, apoi valul al doilea la 1.7.0 și cele șapte ramuri din 1.8.0): nimic din ce a adus vreuna nu lipsește din pachet, din pagina telefonului sau din lista de cereri a releului.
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
test('meniul de panouri: foile secundare stau sub un singur buton, fiecare cu numele lui', () => {
  const pagina = citeste('web', 'index.html'), meniu = pagina.match(/<div id="meniu-panouri">[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.match(meniu, /<button id="b-panouri" data-i18n="b\.panouri" aria-haspopup="true" aria-expanded="false" aria-controls="lista-panouri">/); assert.match(meniu, /<div id="lista-panouri" hidden>/);
  for (const id of ['b-retete', 'b-cronologie', 'b-noaptea']) assert.ok(meniu.includes(`id="${id}"`), id);
  // Celelalte și le pun singure modulele, tot în listă: Studio (media.mjs), Clienți și Gust (evidenta.mjs), Costuri (mici.mjs).
  assert.match(citeste('web', 'media.mjs'), /id: 'b-studio'[\s\S]{0,160}\$\('#lista-panouri'\)/); assert.match(citeste('web', 'evidenta.mjs'), /#b-noaptea'\)\?\.before\(/); assert.match(citeste('web', 'mici.mjs'), /#lista-panouri'\)\?\.append\([\s\S]{0,120}id: 'b-costuri-meniu'/);
  // În antet rămân doar butonul meniului și vederile mari.
  const antet = pagina.match(/<div id="butoane">[\s\S]*?<button id="b-setari"/)[0].replace(meniu, ''); assert.deepEqual([...antet.matchAll(/<button (?:id="([\w-]+)"|class="ingust")/g)].map((m) => m[1] ?? 'model'), ['b-proiecte', 'b-conversatii', 'b-agenti', 'b-raport', 'model', 'b-setari']);
  const app = citeste('web', 'app.mjs'); assert.match(app, /listaPanouri\.addEventListener\('click'/); assert.match(app, /e\.key === 'Escape'\) \{ if \(!listaPanouri\.hidden\)/);
  const stil = citeste('web', 'stil.css'); assert.match(stil, /#lista-panouri \{ position: absolute;/); assert.match(stil, /#lista-panouri \{ position: fixed;/, 'pe telefon lista ține toată lățimea');
});
test('„Studio” e un singur lucru: foaia cu randări, previzualizări, spațiu și filmare; clienții, bugetele și gustul au fișierele lor de evidență', () => {
  const web = readdirSync(join(AICI, 'web')), radacina = readdirSync(AICI);
  for (const f of ['studio.mjs', 'studio.css', 'texte-studio.mjs']) assert.ok(!web.includes(f), f); assert.ok(!radacina.includes('studio-server.mjs'));
  for (const f of ['evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'media.mjs', 'media.css', 'texte-media.mjs']) assert.ok(web.includes(f), f); for (const f of ['evidenta-server.mjs', 'media-server.mjs']) assert.ok(radacina.includes(f), f);
  assert.match(citeste('web', 'texte-media.mjs'), /'md\.titlu': 'Studio'/); assert.doesNotMatch(citeste('web', 'texte-evidenta.mjs'), /Studio(?! Exemplu)/, 'în textele clienților nu apare alt „Studio”');
  const iduri = [...(citeste('web', 'index.html') + citeste('web', 'media.mjs') + citeste('web', 'evidenta.mjs') + citeste('web', 'mici.mjs') + citeste('web', 'interfata-butoane.mjs')).matchAll(/id(?:=|: )["'](b-[\w-]+)["']|\['(b-[\w-]+)', '/g)].map((m) => m[1] ?? m[2]);
  assert.equal(new Set(iduri).size, iduri.length, 'două butoane cu același id: ' + iduri.filter((x, i) => iduri.indexOf(x) !== i));
});
test('tabla de lucrări primește tura de noapte, rulările Claude Code și exporturile urmărite', () => {
  assert.match(citeste('noapte.mjs'), /lucrari\.pune\(\{ id: 'noapte:' \+ t\.id, fel: 'noapte'/); assert.match(citeste('flux-server.mjs'), /d\.lucrari\?\.pune\(\{ id: 'cc:' \+ r\.id, fel: 'claude-code'/); assert.match(citeste('media-server.mjs'), /lucrari\.pune\(\{ id, fel: 'randare'/);
  assert.match(server, /creeazaFlux\(\{ lucrari, /); assert.match(citeste('interfata-server.mjs'), /lucrari\.leaga\(semnaleaza\)/);
});
test('versiunea 2.0.7 pe calculator, 1.6.1 pe telefon', () => {
  assert.equal(JSON.parse(citeste('package.json')).version, '2.0.7');
  const gradle = citeste('..', 'android', 'app', 'build.gradle.kts'); assert.match(gradle, /versionName = "1\.6\.1"/); assert.match(gradle, /versionCode = 10\b/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { rele++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 4).join('\n        ')); } }
console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

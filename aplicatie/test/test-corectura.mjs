// Recunoașterea vorbirii: vocabularul personal (făcut din date + scris de om) și corectura cu Claude a numelor auzite greșit.
// Fără rețea și fără model adevărat: „modelul” e unul fals, care face doar înlocuirile pe care le-ar face Claude cu vocabularul primit.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-corectura-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true, siteuri: [] }));
const teste = [], test = (n, f) => teste.push([n, f]);
const V = await import('../vocabular.mjs');
const { creeazaCorectura, nesigur, RABDARE_MS } = await import('../corectura.mjs');
const { creeazaVorbire } = await import('../vorbire.mjs');
const { puneSetari, setari } = await import('../setari.mjs');

// „Modelul” fals: înlocuiește un cuvânt doar dacă forma bună e în vocabularul trimis și, pentru „Business”, doar dacă vorbim de video.
const PERECHI = [['Business', 'Seedance', /video|clip|cadru/i], ['Hixel', 'Higgsfield'], ['Adrimina', 'Dreamina'], ['Charles', 'Jarvis']];
function modelFals({ intarziere = 20, raspuns = null, cereri = [] } = {}) {
  return async (url, o) => {
    const b = JSON.parse(o.body), m = b.messages[0].content; cereri.push({ url, b });
    const vocab = m.match(/^Vocabular: (.*)$/m)[1].split(', '), text = m.match(/"""([\s\S]*)"""/)[1];
    let nou = text; for (const [g, c, ctx] of PERECHI) if (vocab.includes(c) && (!ctx || ctx.test(m))) nou = nou.replace(new RegExp(`\\b${g}\\b`, 'g'), c);
    await new Promise((r, nu) => { const t = setTimeout(r, intarziere); o.signal?.addEventListener('abort', () => { clearTimeout(t); nu(Object.assign(new Error('timeout'), { name: 'TimeoutError' })); }); });
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: raspuns ?? nou }], usage: { input_tokens: 400, output_tokens: 30 } }) };
  };
}
const VOC = ['Seedance', 'Higgsfield', 'Dreamina', 'Jarvis', 'Premiere'];
const corectura = (o = {}) => { const bani = []; const c = creeazaCorectura({ cere: modelFals(o), cheie: async () => 'cheie-de-proba', vocabular: () => VOC, replici: () => o.replici ?? [], noteaza: (x) => bani.push(x), pornit: () => o.pornit ?? true }); return { c, bani }; };

/* ---------- A. Vocabularul ---------- */
test('vocabularul: întâi cuvintele scrise de om, fără dubluri, fără cuvinte banale, cu limită de mărime', () => {
  assert.deepEqual(V.dinCamp('Ana Pop, Lumina;  Photoshop\n x, <b>'), ['Ana Pop', 'Lumina', 'Photoshop']);
  const l = V.vocabular({ manual: ['Lumina', 'Ana Pop'], nume: ['lumina', 'Calendar', 'Studio Nord', 'Vreme', 'Photoshop'] });
  assert.deepEqual(l, ['Lumina', 'Ana Pop', 'Studio Nord', 'Photoshop']);
  const mult = V.vocabular({ nume: Array.from({ length: 200 }, (_, i) => 'Proiectul' + i) });
  assert.ok(mult.length <= V.MAX_CUVINTE && mult.join(', ').length <= V.MAX_LITERE, 'lista rămâne mică (Whisper și telefonul au limite)');
});
test('vocabularul se face singur din date: clienți și proiecte, locuri, agenți, aplicații; o sursă stricată nu strică restul', async () => {
  const n = await V.numeDinDate({ clienti: () => ['Studio Nord', 'Clip de vară'], locuri: async () => ['Lacul Mare'], agenti: () => { throw new Error('stricat'); }, aplicatii: () => ['Photoshop'] });
  assert.deepEqual(n, ['Studio Nord', 'Clip de vară', 'Lacul Mare', 'Photoshop']);
});
test('vocabularul ajunge la recunoaștere (Whisper, browser, telefon) chiar și cu învățarea oprită', () => {
  const v = creeazaVorbire({ fisier: join(D, 'vorbire.json'), vocab: () => ({ manual: ['Lumina'], nume: ['Studio Nord'] }) });
  assert.deepEqual(v.hotwords().slice(0, 2), ['Lumina', 'Studio Nord']); assert.deepEqual(v.pentruClient().hotwords.slice(0, 2), ['Lumina', 'Studio Nord']);
  const oprit = creeazaVorbire({ fisier: join(D, 'vorbire2.json'), pornit: () => false, vocab: () => ({ manual: ['Lumina'], nume: [] }) });
  assert.deepEqual(oprit.hotwords(), ['Lumina']);
});
test('setarea: câmpul de cuvinte se salvează curat; prea lung e refuzat; corectura se poate opri', () => {
  puneSetari({ voce: { cuvinte: 'Lumina, <script>Ana' } }); assert.equal(setari().voce.cuvinte, 'Lumina,  script Ana');
  assert.throws(() => puneSetari({ voce: { cuvinte: 'x'.repeat(601) } }), /prea lungă/);
  assert.equal(setari().voce.corectura, true); puneSetari({ voce: { corectura: false } }); assert.equal(setari().voce.corectura, false);
});

/* ---------- B. Corectura cu Claude ---------- */
test('textul sigur nu pleacă la Claude; numele suspecte da', () => {
  assert.deepEqual(nesigur('ce vreme e mâine', VOC), []); assert.deepEqual(nesigur('Mâine merg la mare', VOC), []);
  for (const [t, w] of [['Deschide Hixel', 'Hixel'], ['Fă o poză în Adrimina', 'Adrimina'], ['Charles, ce vreme e', 'Charles'], ['Fă un cadru în Business', 'Business']]) assert.ok(nesigur(t, VOC).includes(w), t);
});
test('corecturile: Business→Seedance (vorbim de video), Hixel→Higgsfield, Adrimina→Dreamina, Charles→Jarvis; originalul rămâne', async () => {
  const { c, bani } = corectura();
  for (const [auzit, bun] of [['Fă un cadru video în Business cu ploaie', 'Fă un cadru video în Seedance cu ploaie'], ['Deschide Hixel', 'Deschide Higgsfield'], ['Fă o poză în Adrimina', 'Fă o poză în Dreamina'], ['Charles, ce vreme e mâine?', 'Jarvis, ce vreme e mâine?']]) {
    const r = await c.corecteaza(auzit); assert.equal(r.text, bun); assert.equal(r.original, auzit);
  }
  assert.equal(bani.length, 4); assert.ok(bani.every((x) => x > 0 && x < 0.001), 'fiecare corectură costă sub o zecime de cent');
});
test('contextul contează: „Business” fără vorbă de video rămâne cum e; ultimele replici pleacă odată cu textul', async () => {
  const cereri = [], { c } = corectura({ cereri, replici: [{ tu: 'Am un plan de afaceri', jarvis: 'Spune.' }] });
  const r = await c.corecteaza('Scrie un plan de Business pentru firmă'); assert.equal(r.text, 'Scrie un plan de Business pentru firmă'); assert.equal(r.original, undefined);
  assert.match(cereri[0].b.messages[0].content, /Am un plan de afaceri/); assert.equal(cereri[0].b.model, 'claude-haiku-5-5');
  const cu = corectura({ replici: [{ tu: 'Fac un clip pentru TikTok', jarvis: 'Bine.' }] });
  assert.equal((await cu.c.corecteaza('Pune ploaie în Business')).text, 'Pune ploaie în Seedance', 'clipul din replica de dinainte e contextul');
});
test('ce întoarce greșit modelul e respins: traducerea în engleză, un răspuns în loc de text, prea lung', async () => {
  for (const rau of ['Open Higgsfield please', 'Sigur! Am deschis Higgsfield pentru tine și am pregătit tot ce trebuie, spune-mi dacă mai vrei ceva.', '']) {
    const { c, bani } = corectura({ raspuns: rau }); const r = await c.corecteaza('Deschide Hixel te rog'); assert.equal(r.text, 'Deschide Hixel te rog', rau); assert.equal(bani.length, 1, 'costul se numără oricum');
  }
});
test(`termenul: dacă modelul nu răspunde în ${RABDARE_MS} ms, rămâne textul auzit (fără să aștepte mai mult)`, async () => {
  const { c } = corectura({ intarziere: 3000 }), t0 = Date.now(); const r = await c.corecteaza('Deschide Hixel');
  assert.equal(r.text, 'Deschide Hixel'); assert.equal(r.motiv, 'prea încet'); assert.ok(Date.now() - t0 < RABDARE_MS + 250, 'a așteptat ' + (Date.now() - t0) + ' ms');
});
test('corectura oprită sau fără cheie API: nicio cerere, niciun cost', async () => {
  const cereri = [], { c, bani } = corectura({ cereri, pornit: false }); assert.equal((await c.corecteaza('Deschide Hixel')).text, 'Deschide Hixel');
  const fara = creeazaCorectura({ cere: modelFals({ cereri }), cheie: async () => null, vocabular: () => VOC }); assert.equal((await fara.corecteaza('Deschide Hixel')).text, 'Deschide Hixel');
  assert.equal(cereri.length, 0); assert.equal(bani.length, 0);
});

let picate = 0;
for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { picate++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 6).join('\n        ')); } }
rmSync(D, { recursive: true, force: true });
console.log(`\n${teste.length - picate} din ${teste.length} teste trecute.`); if (picate) process.exitCode = 1;

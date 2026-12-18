// Vocile lui Jarvis și întreruperea: limba unui text, alegerea vocii, rezervele, frazele ținute minte, tăierea în fraze, mașina de stări a întreruperii.
// Fără server de voce și fără microfon: serverul e o funcție a testului, iar nivelurile microfonului sunt numere.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-voce-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
const V = await import('../voce.mjs'), { imparte } = await import('../web/voce-jarvis.mjs'), { creeazaIntrerupere, eOprire } = await import('../web/intrerupere.mjs'), K = await import('../setari.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);

const VOCI = [
  { id: 'ro_RO-mihai', nume: 'Mihai', limba: 'ro', motor: 'piper', online: false }, { id: 'en_GB-alan', nume: 'Alan', limba: 'en', motor: 'piper', online: false }, { id: 'bm_george', nume: 'George', limba: 'en', motor: 'kokoro', online: false },
  { id: 'ro-RO-EmilNeural', nume: 'Emil', limba: 'ro', motor: 'edge', online: true }, { id: 'en-GB-RyanNeural', nume: 'Ryan', limba: 'en', motor: 'edge', online: true }, { id: 'en-GB-ThomasNeural', nume: 'Thomas', limba: 'en', motor: 'edge', online: true },
];
/** Un server de voce de probă: ține minte ce i s-a cerut; `pica` e lista vocilor care dau eroare. */
function server({ voci = VOCI, pica = [], vechi = false, mort = false, incet = {} } = {}) {
  const cereri = [], raspuns = (cod, corp, tip = 'application/json') => ({ ok: cod < 300, status: cod, headers: { get: (k) => (k === 'content-type' ? tip : null) }, json: async () => JSON.parse(corp), arrayBuffer: async () => Buffer.from(corp) });
  const cere = async (u, o = {}) => {
    if (mort) throw new TypeError('fetch failed');
    if (u.endsWith('/voci')) return vechi ? raspuns(404, '{}') : raspuns(200, JSON.stringify({ voci }));
    if (u.endsWith('/health')) return raspuns(200, '{}');
    const voce = o.headers['x-voce'] ?? ''; cereri.push({ voce, viteza: o.headers['x-viteza'], text: o.body });
    if (incet[voce]) await new Promise((g) => setTimeout(g, incet[voce]));
    if (pica.includes(voce)) return raspuns(502, '{}');
    return raspuns(200, `${voce}|${o.body}|`.padEnd(300, 's'), voce.includes('Neural') ? 'audio/mpeg' : 'audio/wav');
  };
  return { cere, cereri };
}

test('limba unui răspuns: română, engleză, iar la îndoială cea implicită', async () => {
  assert.equal(V.limbaTextului('Am terminat exportul și l-am pus în folder.'), 'ro'); assert.equal(V.limbaTextului('Gata, am pus fisierul in folder si am trimis tot.'), 'ro');
  assert.equal(V.limbaTextului('The export is done and the file is in your folder, sir.'), 'en'); assert.equal(V.limbaTextului('Good evening. How can I help?'), 'en');
  assert.equal(V.limbaTextului('OK'), 'ro'); assert.equal(V.limbaTextului('OK', 'en'), 'en'); assert.equal(V.limbaTextului(''), 'ro'); assert.equal(V.limbaTextului('Premiere Pro 2026'), 'ro');
});
test('alegerea vocii: după limbă, cu vocea din Setări întâi și doar voci offline fără internet', async () => {
  const a = (o) => V.alegeVocea({ voci: VOCI, online: true, ...o });
  assert.equal(a({ limba: 'ro' })[0], 'ro-RO-EmilNeural'); assert.equal(a({ limba: 'en' })[0], 'en-GB-RyanNeural'); assert.ok(a({ limba: 'en' }).every((id) => VOCI.find((v) => v.id === id).limba === 'en'));
  assert.deepEqual(a({ limba: 'en', online: false }), ['en_GB-alan', 'bm_george']); assert.deepEqual(a({ limba: 'ro', online: false }), ['ro_RO-mihai']);
  assert.equal(a({ limba: 'en', alese: { en: 'en_GB-alan' } })[0], 'en_GB-alan'); assert.equal(a({ limba: 'en', alese: { en: 'en_GB-alan' }, ceruta: 'bm_george' })[0], 'bm_george');
  // O voce aleasă pentru altă limbă, una care nu există sau una online fără internet nu se folosesc.
  assert.equal(a({ limba: 'ro', alese: { ro: 'en-GB-RyanNeural' } })[0], 'ro-RO-EmilNeural'); assert.equal(a({ limba: 'ro', alese: { ro: 'inexistenta' } })[0], 'ro-RO-EmilNeural'); assert.equal(a({ limba: 'en', alese: { en: 'en-GB-RyanNeural' }, online: false })[0], 'en_GB-alan');
  // Fără nicio voce englezească rămâne cea românească, nu tăcerea.
  assert.deepEqual(V.alegeVocea({ limba: 'en', voci: VOCI.filter((v) => v.limba === 'ro'), online: false }), ['ro_RO-mihai']);
});
test('rostirea: vocea potrivită limbii textului, viteza din Setări, iar a doua oară fraza vine din memorie', async () => {
  const s = server(), cache = V.creeazaCache({ dosar: join(D, 'c1') }), v = V.creeazaVoce({ adresa: () => 'http://voce', viteza: () => 1.1, cache, cere: s.cere });
  const en = await v.rosteste({ text: 'The render is done, sir.' }); assert.equal(en.voce, 'en-GB-RyanNeural'); assert.equal(en.limba, 'en'); assert.equal(en.tip, 'audio/mpeg'); assert.equal(en.cache, false); assert.equal(en.rezerva, false);
  const ro = await v.rosteste({ text: 'Am terminat și am salvat.' }); assert.equal(ro.voce, 'ro-RO-EmilNeural'); assert.equal(ro.limba, 'ro');
  assert.deepEqual(s.cereri.map((c) => [c.voce, c.viteza]), [['en-GB-RyanNeural', '1.1'], ['ro-RO-EmilNeural', '1.1']]);
  const iar = await v.rosteste({ text: 'The render is done, sir.' }); assert.equal(iar.cache, true); assert.equal(iar.voce, 'en-GB-RyanNeural'); assert.deepEqual(Buffer.from(iar.audio), Buffer.from(en.audio)); assert.equal(s.cereri.length, 2);
  // Altă viteză sau altă voce înseamnă alt sunet.
  await v.rosteste({ text: 'The render is done, sir.', viteza: 1.3 }); await v.rosteste({ text: 'The render is done, sir.', voce: 'bm_george' }); assert.equal(s.cereri.length, 4); assert.equal(s.cereri[3].voce, 'bm_george');
  await assert.rejects(() => v.rosteste({ text: '   ' }), /Nu am ce rosti/);
  const p = await v.pentruPagina(); assert.equal(p.are, true); assert.deepEqual(p.acum, { ro: 'ro-RO-EmilNeural', en: 'en-GB-RyanNeural' }); assert.equal(typeof p.voci.find((x) => x.id === 'bm_george').ms, 'number'); assert.equal(p.voci.find((x) => x.id === 'en_GB-alan').ms, null);
});
test('rezerva: vocea online picată lasă locul următoarei, apoi celei offline; fără internet nici nu se încearcă', async () => {
  const s = server({ pica: ['en-GB-RyanNeural', 'en-GB-ThomasNeural'] }), v = V.creeazaVoce({ adresa: () => 'http://voce', cere: s.cere });
  const r = await v.rosteste({ text: 'Good evening, sir.', limba: 'en' }); assert.equal(r.voce, 'en_GB-alan'); assert.equal(r.motor, 'piper'); assert.equal(r.rezerva, true); assert.deepEqual(s.cereri.map((c) => c.voce), ['en-GB-RyanNeural', 'en-GB-ThomasNeural', 'en_GB-alan']);
  const f = server(), offline = V.creeazaVoce({ adresa: () => 'http://voce', areNet: () => false, cere: f.cere });
  assert.equal((await offline.rosteste({ text: 'Bună seara.', limba: 'ro' })).voce, 'ro_RO-mihai'); assert.equal((await offline.rosteste({ text: 'Good evening.', limba: 'en' })).voce, 'en_GB-alan'); assert.ok(f.cereri.every((c) => !c.voce.includes('Neural')));
  const t = server({ pica: VOCI.map((x) => x.id) }); await assert.rejects(() => V.creeazaVoce({ adresa: () => 'http://voce', cere: t.cere }).rosteste({ text: 'Bună.', limba: 'ro' }), /Nicio voce nu a răspuns/);
});
test('vocea online care întârzie: vorbește cea offline, cea online e ocolită o vreme, iar fraza ei tot se ține minte', async () => {
  const s = server({ incet: { 'en-GB-RyanNeural': 120, 'en-GB-ThomasNeural': 120 } }), cache = V.creeazaCache({ dosar: join(D, 'c3') }), v = V.creeazaVoce({ adresa: () => 'http://voce', cache, cere: s.cere, rabdare: 30, lent: 400 });
  const t0 = Date.now(), r = await v.rosteste({ text: 'Good evening, sir.' }); assert.equal(r.voce, 'en_GB-alan'); assert.equal(r.rezerva, true); assert.ok(Date.now() - t0 < 110, 'nu a așteptat vocile online');
  // Fraza următoare a aceluiași răspuns: direct vocea offline, fără altă așteptare.
  const n = s.cereri.length, r2 = await v.rosteste({ text: 'The render is done.' }); assert.equal(r2.voce, 'en_GB-alan'); assert.deepEqual(s.cereri.slice(n).map((c) => c.voce), ['en_GB-alan']);
  // Sunetul întârziat al vocii online a sosit între timp: aceeași frază vine acum cu ea, din memorie.
  await new Promise((g) => setTimeout(g, 160)); const r3 = await v.rosteste({ text: 'Good evening, sir.' }); assert.equal(r3.voce, 'en-GB-RyanNeural'); assert.equal(r3.cache, true);
  // Vocea aleasă de om în Setări sau cerută la probă se așteaptă, oricât ar dura.
  assert.equal((await v.rosteste({ text: 'A new sentence.', voce: 'en-GB-ThomasNeural' })).voce, 'en-GB-ThomasNeural');
  const ales = V.creeazaVoce({ adresa: () => 'http://voce', alese: () => ({ en: 'en-GB-RyanNeural' }), cere: s.cere, rabdare: 30 }); assert.equal((await ales.rosteste({ text: 'This is the chosen voice.' })).voce, 'en-GB-RyanNeural');
  // După ce trece ocolirea, vocea online e încercată din nou.
  await new Promise((g) => setTimeout(g, 420)); const m = s.cereri.length; await v.rosteste({ text: 'Later on.' }); assert.equal(s.cereri[m].voce, 'en-GB-RyanNeural');
});
test('server de voce vechi sau lipsă: cel vechi rămâne o voce românească, cel lipsă spune limpede', async () => {
  const s = server({ vechi: true }), v = V.creeazaVoce({ adresa: () => 'http://voce', cere: s.cere });
  const r = await v.rosteste({ text: 'Good evening, sir.' }); assert.equal(r.voce, ''); assert.equal(s.cereri[0].voce, ''); assert.deepEqual((await v.pentruPagina()).acum, { ro: '', en: '' });
  await assert.rejects(() => V.creeazaVoce({ adresa: () => 'http://voce', cere: server({ mort: true }).cere }).rosteste({ text: 'Bună.' }), /nu răspunde/);
  await assert.rejects(() => V.creeazaVoce({ adresa: () => '', cere: s.cere }).rosteste({ text: 'Bună.' }), /nu e configurată/);
  assert.deepEqual(await V.creeazaVoce({ adresa: () => '', cere: s.cere }).pentruPagina(), { are: false, voci: [], acum: { ro: null, en: null } });
});
test('frazele ținute minte: cheia ține de voce, viteză și text; cele lungi nu se țin; peste limită pleacă cele vechi', async () => {
  const c = V.creeazaCache({ dosar: join(D, 'c2'), maxOcteti: 2500, maxFraza: 50 }), sunet = (l) => Buffer.alloc(600, l);
  assert.equal(c.ia('v', 1, 'salut'), null); assert.equal(c.pune('v', 1, 'salut', sunet('a'), 'audio/mpeg'), true); assert.deepEqual(c.ia('v', 1, 'salut'), { audio: sunet('a'), tip: 'audio/mpeg' });
  assert.equal(c.ia('v', 1.1, 'salut'), null); assert.equal(c.ia('alta', 1, 'salut'), null); assert.equal(c.ia('v', 1, 'Salut'), null);
  assert.equal(c.pune('v', 1, 'x'.repeat(51), sunet('b'), 'audio/wav'), false); assert.equal(c.pune('v', 1, 'gol', Buffer.alloc(0), 'audio/wav'), false); assert.equal(c.pune('v', 1, 'uriaș', Buffer.alloc(700), 'audio/wav'), false);
  for (const [i, t] of ['unu', 'doi', 'trei', 'patru', 'cinci'].entries()) { c.pune('v', 1, t, sunet(String(i)), 'audio/wav'); await new Promise((g) => setTimeout(g, 15)); }
  assert.ok(c.marime() <= 2500); assert.equal(readdirSync(join(D, 'c2')).length, 4); assert.equal(c.ia('v', 1, 'salut'), null); assert.deepEqual(c.ia('v', 1, 'cinci'), { audio: sunet('4'), tip: 'audio/wav' });
  c.goleste(); assert.equal(c.marime(), 0);
});
test('tăierea în fraze: prima pleacă singură, restul se adună, nimic nu se pierde', async () => {
  const p = imparte('Gata. Am terminat exportul. E în folder. Vrei să îl trimit?'); assert.equal(p[0], 'Gata.'); assert.equal(p.join(' '), 'Gata. Am terminat exportul. E în folder. Vrei să îl trimit?'); assert.ok(p.length >= 2 && p.length <= 4);
  assert.deepEqual(imparte(''), []); assert.deepEqual(imparte('   fără punct   '), ['fără punct']);
  const lung = Array.from({ length: 80 }, (_, i) => 'cuvânt' + i).join(', ') + '.', b = imparte(lung); assert.ok(b.length > 2); assert.ok(b.every((x) => x.length <= 300)); assert.equal(b.join(' '), lung);
});
test('setările vocii: vocea pe limbă, efectul și învățarea sunt verificate', async () => {
  const s = K.setari(); assert.equal(s.voce.ro, ''); assert.equal(s.voce.en, ''); assert.equal(s.voce.efect, false); assert.equal(s.voce.invata, true); assert.equal(s.notificari.acorduri, true);
  const n = K.puneSetari({ voce: { en: 'bm_george', efect: true }, notificari: { acorduri: false } }); assert.equal(n.voce.en, 'bm_george'); assert.equal(n.voce.efect, true); assert.equal(n.notificari.acorduri, false);
  assert.throws(() => K.puneSetari({ voce: { ro: '../../x y' } })); assert.throws(() => K.puneSetari({ voce: { efect: 'da' } })); assert.equal(K.setari().voce.en, 'bm_george');
});

/* ---------- Întreruperea ---------- */
/** Dă mașinii niveluri din 20 în 20 ms; `f(t)` e nivelul la momentul t. Întoarce momentul întreruperii sau null. */
function ruleaza(m, f, pana, de = 0) { for (let t = de; t <= pana; t += 20) if (m.esantion(f(t), t)) return t; return null; }
test('întreruperea: vocea susținută oprește rostirea; liniștea, un zgomot scurt și ecoul propriu nu', async () => {
  const m = creeazaIntrerupere(); assert.equal(m.stare, 'repaus'); assert.equal(m.esantion(0.5, 0), null);
  m.incepe(0); assert.equal(m.stare, 'vorbeste'); assert.equal(ruleaza(m, () => 0.004, 3000), null); // doar ecoul slab al lui Jarvis
  const t = ruleaza(m, () => 0.09, 4000, 3020); assert.ok(t >= 3260 && t <= 3340, 'la ~260 ms de la primul cuvânt: ' + t); assert.equal(m.stare, 'intrerupt'); assert.equal(m.esantion(0.5, t + 20), null);
  // O ușă trântită: 100 ms tare, apoi liniște.
  m.incepe(0); assert.equal(ruleaza(m, (x) => (x >= 1000 && x < 1100 ? 0.3 : 0.004), 3000), null); assert.equal(m.stare, 'vorbeste');
  // Vorbire cu mici goluri între silabe tot întrerupe.
  m.incepe(0); assert.ok(ruleaza(m, (x) => (x < 1000 ? 0.004 : x % 200 < 40 ? 0.005 : 0.08), 3000) < 1600);
  // Terminat de vorbit: nimic nu mai întrerupe.
  m.incepe(0); m.opreste(); assert.equal(ruleaza(m, () => 0.3, 2000), null); assert.equal(m.stare, 'repaus');
});
test('întreruperea: ecoul tare din boxe ridică pragul, iar vocea trebuie să treacă peste el', async () => {
  const m = creeazaIntrerupere(); m.incepe(0);
  assert.equal(ruleaza(m, () => 0.05, 5000), null, 'ecou constant'); assert.ok(m.prag >= 0.14 && m.prag <= 0.16, 'pragul: ' + m.prag);
  assert.equal(ruleaza(m, (x) => 0.05 + 0.03 * Math.sin(x / 90), 9000, 5020), null, 'ecou care urcă și coboară');
  assert.ok(ruleaza(m, () => 0.4, 11000, 9020) < 9400, 'vocea de aproape');
  // Începutul rostirii doar măsoară: chiar tare, nu întrerupe în primele 350 ms.
  const n = creeazaIntrerupere(); n.incepe(0); assert.equal(ruleaza(n, () => 0.3, 340), null);
});
test('întreruperea prin nume: „Jarvis” contează doar dacă microfonul aude ceva peste ecou', async () => {
  const m = creeazaIntrerupere(); assert.equal(m.trezire(0), null); m.incepe(0);
  ruleaza(m, () => 0.03, 1000); assert.equal(m.trezire(1010), null, 's-a auzit pe el însuși'); assert.equal(m.stare, 'vorbeste');
  m.esantion(0.07, 1020); assert.equal(m.trezire(1030), 'nume'); assert.equal(m.stare, 'intrerupt'); assert.equal(m.trezire(1040), null);
  const n = creeazaIntrerupere(); n.incepe(0); n.esantion(0.2, 100); assert.equal(n.trezire(120), null, 'în primele clipe doar măsoară');
});
test('după întrerupere: „stop”, „gata”, „Jarvis” doar opresc; orice altceva e o cerere nouă', async () => {
  for (const t of ['stop', 'Stop.', 'Jarvis', 'Jarvis, stop!', 'hey Jarvis', 'Oprește-te', 'gata', 'Taci', 'ok', 'Gata, Jarvis.', '']) assert.equal(eOprire(t), true, t);
  for (const t of ['stop și deschide Premiere', 'gata cu exportul?', 'Jarvis, cât e ceasul', 'oprește muzica', 'nu']) assert.equal(eOprire(t), false, t);
});

test('vocea neurală online e așteptată câteva secunde: cu internet vorbește Emil, nu Piper (care sună robotic)', async () => {
  const s = server({ incet: { 'ro-RO-EmilNeural': 1500 } }), v = V.creeazaVoce({ adresa: () => 'http://voce', cere: s.cere });
  for (let i = 0; i < 3; i++) assert.equal((await v.rosteste({ text: `Bună seara, a ${i + 1}-a frază.`, limba: 'ro' })).voce, 'ro-RO-EmilNeural', 'răbdarea implicită trece de 1,5 secunde');
  assert.ok(!s.cereri.some((c) => c.voce === 'ro_RO-mihai'), 'Piper nu a fost nici măcar cerut');
  const fara = V.creeazaVoce({ adresa: () => 'http://voce', areNet: () => false, cere: server().cere }); assert.equal((await fara.rosteste({ text: 'Bună seara.', limba: 'ro' })).voce, 'ro_RO-mihai', 'fără internet, Piper');
  assert.match(readFileSync(join(import.meta.dirname, '..', 'web', 'voce-jarvis.mjs'), 'utf8'), /ud\.gain\.value = 0\.06;/, 'efectul: cameră mică, subtilă');
});

let picate = 0;
try {
  for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { picate++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 4).join('\n        ')); } }
} finally { rmSync(D, { recursive: true, force: true }); }
console.log(`\n${teste.length - picate} din ${teste.length} teste trecute.`); process.exit(picate ? 1 : 0);

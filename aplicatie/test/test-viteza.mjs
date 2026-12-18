// Versiunea 1.9: viteza. Sfârșitul vorbirii după sens, cererea trimisă dinainte, răspunsurile fără model, calea rapidă directă la API (Haiku răspunde sau urcă),
// gândirea oprită pe treapta 1, umpluturile rostite, vremea adusă dinainte, releul mai iute și Opus rapid pe voce. Fără rețea: API-ul și SDK-ul sunt dubluri.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), D = mkdtempSync(join(tmpdir(), 'jarvis-viteza-')); process.env.JARVIS_DATE = D; process.env.JARVIS_NET_URL = 'http://127.0.0.1:9/'; process.env.JARVIS_FARA_CEASURI = '1';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true, plafonLunar: 100 }));
mkdirSync(join(D, 'lucru'), { recursive: true });
// Dublul SDK-ului Claude, ca în test-optim: joacă scenariul din globalThis.__sdk și ține minte cu ce a fost chemat.
mkdirSync(join(D, 'motoare', 'claude'), { recursive: true });
writeFileSync(join(D, 'motoare', 'claude', 'incarca.mjs'), `export const SYSTEM_PROMPT_DYNAMIC_BOUNDARY = '__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__';
const joaca = (prompt, options) => { const S = globalThis.__sdk; return (async function* () {
  if (options.outputFormat) { S.judecati.push({ prompt, options }); yield { type: 'result', subtype: 'success', is_error: false, structured_output: S.judecata ?? null, total_cost_usd: 0 }; return; }
  const apel = { prompt, model: options.model, effort: options.effort, portofel: options.maxBudgetUsd ? 'api' : 'abonament', options }; S.apeluri.push(apel);
  for (const m of await S.joaca(apel)) { if (m instanceof Error) throw m; yield m; }
})(); };
export function query({ prompt, options }) { return joaca(prompt, options); }\n`);
const SDK = (globalThis.__sdk = { apeluri: [], judecati: [], judecata: null, joaca: () => [] });
const bine = (text = 'Gata.', alt = {}) => [{ type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.0007, ...alt }];

const R = await import('../web/router.mjs'), S = await import('../sesiune.mjs');
const teste = [], test = (n, f) => teste.push([n, f]), pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const citeste = (...f) => readFileSync(join(AICI, '..', ...f), 'utf8');
async function urmaresc(loc, gata, ms = 8000) {
  const l = [], c = new AbortController(), ceas = setTimeout(() => c.abort(), ms);
  await S.urmareste(loc, (x) => { l.push(...(x.reincarca ? [x] : x.lista)); if (gata(l)) c.abort(); }, { semnal: c.signal }); clearTimeout(ceas); return l;
}
const loc = () => { const { epoca, n } = S.sesiune(); return { epoca, de: n }; };
const inIstoric = (id) => (() => { try { return readFileSync(join(D, 'istoric.jsonl'), 'utf8'); } catch { return ''; } })().includes(id);

/* ---------- 1. Sfârșitul vorbirii după sens ---------- */
test('fraza încheiată: cel puțin trei cuvinte, fără cuvânt de legătură sau ezitare la sfârșit', () => {
  for (const t of ['Cine a pictat Gioconda?', 'cât e ceasul acum', 'Jarvis spune-mi o glumă', 'ce vreme e mâine']) assert.equal(R.frazaIncheiata(t), true, t);
  for (const t of ['salut', 'cât e', 'trimite un mesaj și', 'caută prețul pentru', 'vreau să ăă', 'deschide fișierul din', 'pune muzică dacă', 'spune-mi ce']) assert.equal(R.frazaIncheiata(t), false, t);
});
test('așteptarea după tăcere: 700 ms la fraza încheiată, cu plecare dinainte; altfel cea obișnuită; cât e text provizoriu, cea lungă', () => {
  assert.deepEqual(R.asteptareTacere({ text: 'Cine a pictat Gioconda?' }), { ms: 700, sens: true, speculativ: 350 });
  assert.deepEqual(R.asteptareTacere({ text: 'trimite un mesaj și' }), { ms: 1400, sens: false, speculativ: null });
  assert.deepEqual(R.asteptareTacere({ text: 'Cine a pictat Gioconda?', provizoriu: true }), { ms: 2200, sens: false, speculativ: null });
  // Ce a învățat calculatorul are întâietate; plecarea dinainte nu coboară sub 300 ms.
  assert.deepEqual(R.asteptareTacere({ text: 'cât e ceasul acum', tacere: { scurt: 1000, lung: 1800, scurtSens: 600 } }), { ms: 600, sens: true, speculativ: 300 });
  assert.equal(R.asteptareTacere({ text: 'ăă', tacere: { scurt: 1000 } }).ms, 1000);
  // Pagina folosește regula și trimite dinainte doar pe calculator, în Conversație; orice cuvânt nou o retrage.
  const app = citeste('web', 'app.mjs');
  assert.match(app, /asteptareTacere\(\{ text: cheamaJarvis\(t\) \?\? t, provizoriu: !!curs, tacere: vorb\.tacere \}\)/);
  assert.match(app, /if \(a\.speculativ && PC && mod === 'conversatie'\) ceasSpec = setTimeout\(speculeaza, a\.speculativ\)/);
  assert.match(app, /if \(spec && \(curs \|\| deTrimis\(\) !== spec\.text\)\) retrageSpec\(\)/);
  assert.match(app, /speculativ: true/);
});

/* ---------- 1b. Cererea trimisă dinainte ---------- */
test('cererea speculativă: lucrează, dar nu se încheie și nu intră în istoric până nu e confirmată', async () => {
  const l0 = loc(), id = 'spec-000001';
  S.trimite({ id, text: 'cât e ceasul', speculativ: true, voce: true }, 'calculator');
  const pana = await urmaresc(l0, () => false, 400);
  assert.ok(pana.some((e) => e.id === id && e.tip === 'decizie'), 'calea fără model a lucrat deja');
  assert.ok(!pana.some((e) => e.id === id && e.tip === 'gata'), 'dar nu s-a încheiat'); assert.equal(inIstoric(id), false);
  assert.equal(S.confirma(id), true);
  const dupa = await urmaresc(l0, (l) => l.some((e) => e.id === id && e.tip === 'gata'));
  assert.match(dupa.find((e) => e.id === id && e.tip === 'gata').raspuns, /^Este ora/); assert.equal(inIstoric(id), true);
  assert.equal(S.retrage(id), false, 'confirmată, nu se mai retrage');
});
test('cererea speculativă retrasă dispare: nicio urmă în istoric, iar ce schimbă ceva n-a apucat să ruleze', async () => {
  const l0 = loc(), id = 'spec-000002';
  S.trimite({ id, text: 'deschide notepad', speculativ: true, voce: true }, 'calculator'); // pornirea unei aplicații așteaptă confirmarea
  await pauza(150); assert.equal(S.retrage(id), true);
  const l = await urmaresc(l0, (x) => x.some((e) => e.id === id && e.tip === 'retras'));
  assert.ok(l.some((e) => e.id === id && e.tip === 'retras')); assert.ok(!l.some((e) => e.id === id && (e.tip === 'gata' || e.tip === 'decizie')));
  await pauza(100); assert.equal(inIstoric(id), false); assert.equal(S.sesiune().lucrari.some((x) => x.id === id), false);
  // O cerere încheiată, apoi retrasă (omul a mai vorbit): la fel, fără urmă.
  const id2 = 'spec-000003', l1 = loc(); S.trimite({ id: id2, text: 'ce dată e azi', speculativ: true }, 'calculator'); await pauza(200);
  assert.equal(S.retrage(id2), true); const l2 = await urmaresc(l1, (x) => x.some((e) => e.id === id2 && e.tip === 'retras'));
  assert.ok(!l2.some((e) => e.id === id2 && e.tip === 'gata')); assert.equal(inIstoric(id2), false);
  // Calculatorul are cele două comenzi, cu cheia locală ca toate celelalte.
  const srv = citeste('server.mjs'); assert.match(srv, /'\/api\/confirma': async \(b, res\) => json\(res, 200, \{ ok: confirma\(b\.id\) \}\)/); assert.match(srv, /'\/api\/retrage'/);
});

/* ---------- 2. Răspunsuri fără model ---------- */
const L = await import('../raspunsuri-locale.mjs'), creier = await import('../creier.mjs'), { puneSetari } = await import('../setari.mjs');
let nrCereri = 0;
/** Rulează o cerere ca în aplicație, cu internet și fără model local. `rapid`: dublul API-ului pentru calea rapidă. */
async function cer(text, { plata, stare, rapid, vorbit = false, setari } = {}) {
  const ev = [];
  await creier.ruleaza(text, { autonom: false, lucrare: 'V' + (++nrCereri), vorbit, emite: (e) => ev.push(e), cereAcord: async () => ({ behavior: 'allow' }), opreste: new AbortController(), testMediu: {}, fortat: { online: true, local: { disponibil: false, model: '', motiv: '' }, ...(plata || setari ? { setari: { ...(plata ? { plata } : {}), ...(setari ?? {}) } } : {}), ...(stare ? { stare } : {}), ...(rapid ? { rapid } : {}) } });
  return { ev, decizie: ev.filter((e) => e.tip === 'decizie').at(-1), decizii: ev.filter((e) => e.tip === 'decizie'), gata: ev.find((e) => e.tip === 'gata'), eroare: ev.find((e) => e.tip === 'eroare'), text: ev.filter((e) => e.tip === 'text').map((e) => e.bucata).join('') };
}
test('calculele simple, fără eval: operații, paranteze, procente; orice altceva rămâne la model', () => {
  assert.equal(L.calcul('Cât fac 17 ori 23?'), '17 ori 23 fac 391.');
  assert.equal(L.calcul('Jarvis, cât e 2,5 plus 4?'), '2,5 plus 4 fac 6,5.');
  assert.equal(L.calcul('calculează (3 + 4) * 2'), '(3 + 4) * 2 fac 14.');
  assert.equal(L.calcul('cât face 100 împărțit la 8'), '100 impartit la 8 fac 12,5.');
  assert.equal(L.calcul('Cât e 20% din 350?'), '20% din 350 înseamnă 70.');
  assert.equal(L.calcul('cât fac 2 la puterea 10'), '2 la puterea 10 fac 1.024.');
  for (const t of ['cât e ceasul', 'cât e 5', 'cât fac 3 / 0', 'cât costă un aparat foto', 'cât fac 2 ori pe zi', 'cât e process.exit(1)', 'cât fac 1+', 'cât e 2 ** 3 ** 4 ** 5']) assert.equal(L.calcul(t), null, t);
  assert.equal(L.evalueaza('2^3^2'), 512); assert.equal(L.evalueaza('-(2+3)*4'), -20); assert.equal(L.evalueaza('constructor'), null);
});
test('versiunea, cheltuiala, internetul, ultimul model și „repetă” vin din ce știe calculatorul', () => {
  const ist = [{ cerere: 'a', raspuns: 'Primul.', model: 'Haiku 5.5', portofel: 'api' }, { cerere: 'b', raspuns: 'Al doilea răspuns.', model: 'Sonnet 5.5', portofel: 'abonament' }, { cerere: 'c', raspuns: 'Eroare.', eroare: true }];
  const o = { versiune: '1.8.0', stare: { api: true, cheltuit: 3.456, plafon: 100, creditApi: 96.544 }, online: true, ultimele: () => ist };
  assert.equal(L.raspunsLocal('Ce versiune ești?', o), 'Rulez versiunea 1.8.0 a aplicației Jarvis.');
  assert.equal(L.raspunsLocal('cât am cheltuit luna asta', o), 'Luna asta ai cheltuit 3.46 $ din creditul API, din plafonul de 100 $.');
  assert.equal(L.raspunsLocal('Cât mai am din credit?', o), 'Mai ai cam 96.54 $ din creditul API luna asta, după contorul meu.');
  assert.equal(L.raspunsLocal('ești online?', o), 'Da, am internet.'); assert.match(L.raspunsLocal('ești online?', { ...o, online: false }), /^Nu am internet acum/);
  assert.equal(L.raspunsLocal('Cu ce model ai răspuns?', o), 'Ultimul răspuns l-a dat Sonnet 5.5, din abonament.');
  assert.equal(L.raspunsLocal('Repetă, te rog.', o), 'Al doilea răspuns.'); assert.equal(L.raspunsLocal('ce ai zis?', o), 'Al doilea răspuns.');
  // Fără cheie API nu are cifre de spus; întrebările mai largi rămân la model.
  assert.equal(L.raspunsLocal('cât am cheltuit', { ...o, stare: { api: false } }), null);
  for (const t of ['ce mai am de făcut azi', 'repetă după mine: bună dimineața', 'ce versiune de Premiere am', 'cât am cheltuit pe aparate anul ăsta', 'ce model de aparat îmi recomanzi']) assert.equal(L.raspunsLocal(t, o), null, t);
});
test('în aplicație: răspunsul fără model pleacă pe loc, gratuit, fără niciun apel', async () => {
  SDK.apeluri = []; SDK.joaca = () => bine();
  const r = await cer('Cât fac 17 ori 23?'); assert.equal(r.gata.raspuns, '17 ori 23 fac 391.'); assert.equal(r.decizie.model, 'Fără model'); assert.equal(r.decizie.portofel, 'gratuit'); assert.equal(SDK.apeluri.length, 0);
  const v = await cer('Ce versiune ești?'); assert.match(v.gata.raspuns, /^Rulez versiunea \d+\.\d+\.\d+ a aplicației Jarvis\.$/); assert.equal(SDK.apeluri.length, 0);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true, maxRetries: 3 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

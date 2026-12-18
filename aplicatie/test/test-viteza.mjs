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
test('așteptarea după tăcere: 600 ms la fraza încheiată, cu plecare dinainte; altfel cea obișnuită; cât e text provizoriu, cea lungă', () => {
  assert.deepEqual(R.asteptareTacere({ text: 'Cine a pictat Gioconda?' }), { ms: 600, sens: true, speculativ: 300 });
  assert.deepEqual(R.asteptareTacere({ text: 'trimite un mesaj și' }), { ms: 1200, sens: false, speculativ: null });
  assert.deepEqual(R.asteptareTacere({ text: 'Cine a pictat Gioconda?', provizoriu: true }), { ms: 2000, sens: false, speculativ: null });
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
async function cer(text, { plata, stare, rapid, vorbit = false, setari, locul, deLa } = {}) {
  const ev = [];
  await creier.ruleaza(text, { autonom: false, lucrare: 'V' + (++nrCereri), vorbit, emite: (e) => ev.push(e), cereAcord: async () => ({ behavior: 'allow' }), opreste: new AbortController(), testMediu: {}, fortat: { online: true, local: { disponibil: false, model: '', motiv: '' }, ...(plata || setari ? { setari: { ...(plata ? { plata } : {}), ...(setari ?? {}) } } : {}), ...(stare ? { stare } : {}), ...(rapid ? { rapid } : {}), ...(locul ? { locul } : {}) }, ...(deLa ? { deLa } : {}) });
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
  assert.equal(L.raspunsLocal('cât am cheltuit luna asta', o), 'Luna asta ai cheltuit 3.46 $ din creditul plătit, din plafonul de 100 $.');
  assert.equal(L.raspunsLocal('Cât mai am din credit?', o), 'Mai ai cam 96.54 $ din creditul plătit luna asta, după contorul meu.');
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

/* ---------- 3. Calea rapidă: Haiku direct la API, răspunde sau urcă ---------- */
const enc = new TextEncoder();
const sse = (evs) => ({ ok: true, status: 200, body: new ReadableStream({ start(c) { for (const e of evs) c.enqueue(enc.encode(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)); c.close(); } }) });
const blocText = (i, bucati) => [{ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }, ...bucati.map((t) => ({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: t } })), { type: 'content_block_stop', index: i }];
const mesajSse = (blocuri, oprire = 'end_turn', u = { input_tokens: 1000, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 }, iesire = 20, extra = {}) => sse([{ type: 'message_start', message: { usage: u } }, ...blocuri, { type: 'message_delta', delta: { stop_reason: oprire }, usage: { output_tokens: iesire, ...extra } }, { type: 'message_stop' }]);
/** Dublul API-ului: joacă răspunsurile pe rând și ține minte cererile. */
const apiDublu = (...raspunsuri) => { const cereri = []; return { cereri, cere: async (u, o) => { cereri.push({ u, o, corp: JSON.parse(o.body) }); const r = raspunsuri[Math.min(cereri.length, raspunsuri.length) - 1]; return typeof r === 'function' ? r() : r; } }; };
const R3 = await import('../rapid.mjs');
test('calea rapidă: semnul de urcare scris după un răspuns, ca ⟦URC⟧ sau [[URC]], nu ajunge pe ecran', async () => {
  for (const [bucati, astept] of [
    [['Nu am destul ca să știu ce vrei. ', '⟦URC 2 nici', 'unul⟧'], 'Nu am destul ca să știu ce vrei.'],
    [['Nu am destul. ', '[[URC 2 niciunul]]'], 'Nu am destul.'],
    [['Lista: [[a]] și ⟦b⟧ rămân.'], 'Lista: [[a]] și ⟦b⟧ rămân.'],
  ]) {
    const api = apiDublu(() => mesajSse(blocText(0, bucati))), ev = [];
    const r = await R3.raspundeRapid({ cheie: 'k', cere: api.cere, sistem: 'S', mesaj: 'M', urca: [{ id: 'vreme' }], emite: (e) => ev.push(e) });
    assert.equal(r.text, astept); assert.equal(r.urca, null);
    assert.doesNotMatch(ev.filter((e) => e.tip === 'text').map((e) => e.bucata).join(''), /URC/);
  }
  const api = apiDublu(() => mesajSse(blocText(0, ['[[URC 3 vreme]]'])));
  const r = await R3.raspundeRapid({ cheie: 'k', cere: api.cere, sistem: 'S', mesaj: 'M', urca: [{ id: 'vreme' }] });
  assert.deepEqual(r.urca, { nivel: 3, agent: 'vreme' }, 'la început, și forma cu paranteze drepte urcă cererea');
});
test('calea rapidă: o cerere sigură de nivel 1 pe credit plătit merge direct la API, fără procesul Claude Code; gândire oprită, efort mic, instrucțiunile în cache', async () => {
  SDK.apeluri = []; SDK.judecati = []; const api = apiDublu(() => mesajSse(blocText(0, ['Leonardo ', 'da Vinci.'])));
  const r = await cer('Cine a pictat Gioconda?', { plata: 'automat', rapid: { cheie: 'sk-ant-proba', cere: api.cere } });
  assert.equal(r.gata?.raspuns, 'Leonardo da Vinci.'); assert.equal(r.text, 'Leonardo da Vinci.'); assert.equal(SDK.apeluri.length, 0); assert.equal(SDK.judecati.length, 0);
  assert.equal(r.decizii.length, 1); assert.equal(r.decizie.model, 'Haiku 5.5'); assert.equal(r.decizie.portofel, 'api'); assert.equal(r.decizie.nivel, 1);
  assert.ok(r.ev.findIndex((e) => e.tip === 'decizie') < r.ev.findIndex((e) => e.tip === 'text'), 'decizia vine înaintea textului');
  assert.ok(Math.abs(r.gata.cost - (1000 * 0.10 + 2000 * 0.01 + 20 * 0.50) / 1e6) < 1e-12, 'costul din tokeni, cu citirea din cache');
  const { u, o, corp } = api.cereri[0]; assert.equal(u, 'https://api.anthropic.com/v1/messages'); assert.equal(o.headers['x-api-key'], 'sk-ant-proba');
  assert.equal(corp.model, 'claude-haiku-5-5'); assert.deepEqual(corp.thinking, { type: 'disabled' }); assert.deepEqual(corp.output_config, { effort: 'low' }); assert.equal(corp.max_tokens, 300); assert.equal(corp.stream, true);
  assert.deepEqual(corp.system[0].cache_control, { type: 'ephemeral' }); assert.match(corp.system[0].text, /Ai căutare pe internet/); assert.match(corp.system[0].text, /Carantina/, 'regula de carantină e în instrucțiuni');
  assert.doesNotMatch(corp.system[0].text, /cheltuit luna asta|Ultimul răspuns dat/, 'partea schimbătoare stă în mesaj, nu în prefixul din cache');
  assert.deepEqual(corp.tools.map((t) => t.name), ['web_search'], 'doar căutarea: nimic care scrie sau trimite'); assert.equal(corp.temperature, undefined);
  assert.doesNotMatch(corp.messages[0].content, /⟦URC/, 'o cerere sigură nu primește regula de urcare');
});
test('calea rapidă ține loc de judecător: Haiku urcă cererea cu un semn, fluxul se oprește, iar cererea merge pe nivelul ales, fără a doua judecată', async () => {
  SDK.apeluri = []; SDK.judecati = []; SDK.joaca = () => bine('Iată textul.');
  const api = apiDublu(() => mesajSse(blocText(0, ['⟦UR', 'C 2 niciunul⟧'])));
  const r = await cer('Spune-mi o glumă scurtă despre fotografi.', { rapid: { cheie: 'k', cere: api.cere } });
  assert.equal(api.cereri.length, 1); assert.match(api.cereri[0].corp.messages[0].content, /⟦URC n agent⟧/); assert.equal(SDK.judecati.length, 0, 'judecătorul separat nu mai e chemat');
  assert.equal(r.text.includes('⟦'), false, 'semnul nu ajunge pe ecran'); assert.equal(r.decizii.length, 1, 'o singură decizie, cea bună');
  assert.equal(r.decizie.nivel, 2); assert.equal(r.decizie.model, 'Sonnet 5.5'); assert.match(r.decizie.motiv, /a decis Haiku/); assert.equal(SDK.apeluri.length, 1); assert.equal(r.gata.raspuns, 'Iată textul.');
  // Când Haiku răspunde, cererea nesigură se încheie acolo: decizia e nivelul 1.
  SDK.apeluri = []; const api2 = apiDublu(() => mesajSse(blocText(0, ['Un fotograf ', 'intră într-un bar.'])));
  const r2 = await cer('Spune-mi o glumă scurtă despre fotografi.', { rapid: { cheie: 'k', cere: api2.cere } });
  assert.equal(r2.gata.raspuns, 'Un fotograf intră într-un bar.'); assert.equal(SDK.apeluri.length, 0); assert.equal(r2.decizie.nivel, 1); assert.match(r2.decizie.motiv, /a decis Haiku/);
});
test('calea rapidă cade fără urme: la eroare înainte de text ia calea obișnuită (cu judecătorul din 1.8 dacă trebuie); după un început de text îl șterge', async () => {
  SDK.apeluri = []; SDK.judecati = []; SDK.joaca = () => bine('Pe calea obișnuită.');
  const rau = apiDublu({ ok: false, status: 529, json: async () => ({ error: { type: 'overloaded_error' } }) });
  const r = await cer('Cine a pictat Gioconda?', { rapid: { cheie: 'k', cere: rau.cere } }); assert.equal(r.gata.raspuns, 'Pe calea obișnuită.'); assert.equal(SDK.apeluri.length, 1); assert.equal(SDK.apeluri[0].model, 'claude-haiku-5-5');
  SDK.judecata = { nivel: 2, agent: 'niciunul' }; SDK.apeluri = [];
  const n = await cer('Spune-mi o glumă scurtă despre fotografi.', { rapid: { cheie: 'k', cere: rau.cere } }); assert.equal(SDK.judecati.length, 1, 'judecătorul din 1.8 rămâne rezerva'); assert.equal(n.decizie.nivel, 2);
  // Fluxul se rupe după primul cuvânt: textul început e șters (o „unealtă” golește rândul), apoi vine răspunsul obișnuit.
  SDK.judecata = null; SDK.apeluri = []; const rupt = apiDublu(() => ({ ok: true, status: 200, body: new ReadableStream({ start(c) { c.enqueue(enc.encode(`data: ${JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: 10 } } })}\n\n`)); for (const e of blocText(0, ['Leo'])) c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); setTimeout(() => c.error(new Error('rețea')), 30); } }) }));
  const m = await cer('Cine a pictat Gioconda?', { rapid: { cheie: 'k', cere: rupt.cere } }); const iT = m.ev.findIndex((e) => e.tip === 'text'), iU = m.ev.findIndex((e) => e.tip === 'unealta');
  assert.ok(iT >= 0 && iU > iT, 'începutul e șters'); assert.equal(m.gata.raspuns, 'Pe calea obișnuită.');
});
test('calea rapidă doar unde e sigur: nu pe abonament, nu cu agenți, telefon, fișiere, conversații vechi, amintiri sau unelte care schimbă ceva', async () => {
  const api = apiDublu(() => mesajSse(blocText(0, ['Da.']))); SDK.joaca = () => bine('Pe abonament.');
  await cer('Cine a pictat Gioconda?', { plata: 'abonament', rapid: { cheie: 'k', cere: api.cere } }); assert.equal(api.cereri.length, 0);
  await cer('Cine a pictat Gioconda?', { stare: { api: false }, rapid: { cheie: 'k', cere: api.cere } }); assert.equal(api.cereri.length, 0);
  const el = (t, d, o) => creier.eligibilRapid(t, { nivel: 1, sigur: true, agent: null, ...d }, o);
  assert.equal(el('Cine a pictat Gioconda?'), true); assert.equal(el('ce vreme e mâine la Cluj', { agent: 'vreme' }), true);
  assert.equal(el('x', { agent: 'windows' }), false); assert.equal(el('x', { telefon: true }), false); assert.equal(el('x', { pc: true }), false); assert.equal(el('x', {}, { conversatie: 'c1' }), false);
  assert.equal(el('unde am rămas cu proiectul', { effort: 'medium' }), false, 'amintirile caută în conversații, pe calea obișnuită'); assert.equal(el('x', { nivel: 2 }), false);
  assert.equal(el('cât am cheltuit pe credite de generare la proiect'), false, 'o grupă de unelte proprii (bugete) cere calea obișnuită');
  assert.equal(el('x', { sigur: false, nivel: 3 }), true, 'cele nesigure trec pe aici: Haiku hotărăște');
});
test('calea rapidă: unealta prognoza rulează pe calculator, rezultatul se întoarce la model, căutarea se notează ca venită din afară', async () => {
  const pasi = [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu_1', name: 'prognoza', input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"loc":"Cluj",' } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '"zile":2}' } }, { type: 'content_block_stop', index: 0 }];
  const unelte = [{ nume: 'prognoza', descriere: 'vreme', schema: { type: 'object', required: ['loc', 'zile'], properties: { loc: { type: 'string' }, zile: { type: 'integer' } } }, ruleaza: async (a) => `Mâine la ${a.loc}: 3 grade, vânt 10 km/h.` }];
  const api = apiDublu(() => mesajSse(pasi, 'tool_use'), () => mesajSse(blocText(0, ['Mâine sunt 3 grade.']), 'end_turn', { input_tokens: 50 }, 10, { server_tool_use: { web_search_requests: 1 } }));
  const ev = [], vazute = []; const r = await R3.raspundeRapid({ cheie: 'k', cere: api.cere, sistem: 'S', mesaj: 'M', unelte, emite: (e) => ev.push(e), observa: (x) => vazute.push(x) });
  assert.equal(r.text, 'Mâine sunt 3 grade.'); assert.equal(api.cereri.length, 2); assert.equal(r.cautari, 1);
  const doi = api.cereri[1].corp.messages; assert.equal(doi[1].role, 'assistant'); assert.deepEqual(doi[1].content[0], { type: 'tool_use', id: 'tu_1', name: 'prognoza', input: { loc: 'Cluj', zile: 2 } });
  assert.deepEqual(doi[2].content[0], { type: 'tool_result', tool_use_id: 'tu_1', content: 'Mâine la Cluj: 3 grade, vânt 10 km/h.' });
  assert.equal(api.cereri[0].corp.tools[1].input_schema.additionalProperties, false); assert.ok(ev.some((e) => e.tip === 'unealta' && e.nume === 'mcp__jarvis__prognoza'));
  assert.ok(Math.abs(r.cost - ((1000 * 0.10 + 2000 * 0.01 + 20 * 0.5) / 1e6 + (50 * 0.10 + 10 * 0.5) / 1e6 + 0.01)) < 1e-12, 'costul: ambele runde și căutarea');
  // O unealtă necunoscută cerută de model nu rulează nimic; o cerere fără cheie nu pleacă.
  const api2 = apiDublu(() => mesajSse([{ ...pasi[0], content_block: { type: 'tool_use', id: 'tu_2', name: 'trimite_mail', input: {} } }, pasi[3]], 'tool_use'), () => mesajSse(blocText(0, ['Nu pot.'])));
  await R3.raspundeRapid({ cheie: 'k', cere: api2.cere, sistem: 'S', mesaj: 'M', unelte }); assert.equal(api2.cereri[1].corp.messages[2].content[0].content, 'Unealta aceasta nu există.');
  await assert.rejects(R3.raspundeRapid({ cheie: '', sistem: 'S', mesaj: 'M' }), /fără cheie/);
  void vazute;
});

/* ---------- 4. Gândirea oprită pe treapta 1 ---------- */
test('treapta 1 pe calea obișnuită: Haiku cu efort mic pornește fără gândire; celelalte modele și eforturi rămân cum erau', async () => {
  const o = (d) => creier.optiuniClaude({ nivel: 1, agent: null, ...d }, { env: {}, opreste: new AbortController() });
  assert.deepEqual(o({ model: 'Haiku 5.5', effort: 'low' }).thinking, { type: 'disabled' });
  assert.equal(o({ model: 'Haiku 5.5', effort: 'medium' }).thinking, undefined, 'amintirile (efort mediu) gândesc');
  for (const d of [{ model: 'Sonnet 5.5', effort: 'medium', nivel: 2 }, { model: 'Opus 5.5', effort: 'medium', nivel: 3 }, { model: 'Fable 5.2', effort: 'high', nivel: 5 }]) assert.equal(o(d).thinking, undefined, d.model);
  SDK.apeluri = []; SDK.joaca = () => bine('Leonardo.'); await cer('Cine a pictat Gioconda?'); assert.deepEqual(SDK.apeluri[0].options.thinking, { type: 'disabled' });
});

/* ---------- 6. Umpluturile rostite ---------- */
test('umpluturile: în ambele limbi, sintetizate dinainte prin vocea aleasă; pagina le spune doar la cererile mari, după 1,2 s fără text, și nu le taie', async () => {
  const V = await import('../voce.mjs'), { TEXTE } = await import('../web/i18n.mjs');
  for (const l of ['ro', 'en']) for (const k of V.UMPLUTURI) assert.ok(TEXTE[l][k]?.length > 3 && TEXTE[l][k].length < 40, l + ' ' + k);
  const spuse = []; assert.deepEqual(await V.pregatesteUmpluturile({ limba: 'ro', rosteste: async (o) => { spuse.push(o.text); } }), V.UMPLUTURI); assert.deepEqual(spuse, V.UMPLUTURI.map((k) => TEXTE.ro[k]));
  assert.deepEqual(await V.pregatesteUmpluturile({ limba: 'en', rosteste: async () => { throw new Error('fără voce'); } }), [], 'fără voce pornită nu cade nimic');
  const app = citeste('web', 'app.mjs'), srv = citeste('server.mjs');
  assert.match(app, /const UMPLUTURA_MS = 1200;/); assert.match(app, /\[T\('umpl\.uit'\), T\('umpl\.clipa'\), T\('umpl\.ocup'\)\]\[\(a \?\? turele\.size\) % 3\]/); assert.match(app, /\(e\.nivel >= 2 \|\| e\.agent\) && !t\.curent\) \{ [^\n]*scrieUmplutura\(t, f\); if \(a && a === tura\)/, 'scrisă pe loc, în orice mod; spusă doar pe ecranul care a cerut');
  assert.match(app, /e\.nume === 'WebSearch' && !t\.curent\) \{ scrieUmplutura\(t, T\('umpl\.caut'\)\); if \(a && a === tura\) umple\(t, a, T\('umpl\.caut'\)\); \}/);
  // Scrisă nu depinde de mod: în Scris, pe calculator, „Mă uit acum.” se vede până vine primul text (cererea cu Samsung din 18 dec. nu arăta nimic 11 secunde).
  const su = app.slice(app.indexOf('function scrieUmplutura'), app.indexOf('function scrieViu')); assert.ok(su.length > 50); assert.doesNotMatch(su, /mod|vocea|poateVorbi/);
  assert.match(app, /e\.tip === 'text'\) \{ clearTimeout\(t\.ceasUmplutura\); scrieUmplutura\(t, ''\);/, 'pleacă la primul text'); assert.match(app, /function incheie\(t, text, eroare, meta\) \{\n  scrieUmplutura\(t, ''\);/);
  assert.match(app, /mod !== 'conversatie' \|\| vocea === '' \|\| idei\.mut\(\) \|\| !areVoceJarvis\(\) \|\| !mici\.poateVorbi\(\)\) return;/, 'nu pe mut, nu pe „nu deranja”, doar în Conversație');
  assert.match(app, /if \(t\?\.umplut && !t\.umplutGata\) \{ await t\.umplut;/, 'răspunsul așteaptă umplutura');
  assert.match(srv, /setTimeout\(\(\) => pregatesteUmpluturile\(\)\.catch\(\(\) => \{\}\), 20_000\)\.unref\(\)/);
});

/* ---------- 7. Vremea adusă dinainte ---------- */
test('vremea: ținută minte 30 de minute pe localitate, ultima localitate adusă dinainte, iar calea rapidă o primește direct în mesaj', async () => {
  const U = await import('../unelte.mjs'), fetchVechi = globalThis.fetch, cereri = [];
  const ore = Array.from({ length: 72 }, (_, i) => `2026-12-${String(18 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00`);
  globalThis.fetch = async (u) => { cereri.push(String(u)); const j = String(u).includes('geocoding') ? { results: [{ name: 'Cluj-Napoca', admin1: 'Cluj', country: 'România', country_code: 'RO', latitude: 46.77, longitude: 23.6 }] } : { hourly: { time: ore, temperature_2m: ore.map(() => 3), precipitation_probability: ore.map(() => 10), cloud_cover: ore.map(() => 50), wind_speed_10m: ore.map(() => 5), wind_gusts_10m: ore.map(() => 9), wind_direction_10m: ore.map(() => 90) }, daily: { time: ['2026-12-18', '2026-12-19', '2026-12-20'], sunrise: ['2026-12-18T07:50', '2026-12-19T07:51', '2026-12-20T07:51'], sunset: ['2026-12-18T16:35', '2026-12-19T16:35', '2026-12-20T16:36'] } }; return { ok: true, status: 200, json: async () => j }; };
  try {
    const a = await U.prognoza('Cluj', 2); assert.match(a, /^Cluj-Napoca, Cluj, România/); assert.equal(cereri.length, 2); assert.match(cereri[1], /forecast_days=3/, 'aduce trei zile odată');
    assert.equal(await U.prognoza('cluj', 3), a); assert.equal(cereri.length, 2, 'a doua oară din ce e ținut minte');
    await U.prognoza('Cluj', 5); assert.equal(cereri.length, 4, 'mai multe zile decât are: de la sursă');
    assert.deepEqual(JSON.parse(readFileSync(join(D, 'vreme-ultima.json'), 'utf8')).loc, 'Cluj'); assert.equal(await U.vremeaDinainte(), 'Cluj');
    assert.ok(U.prognozaTinuta('Ce vreme e mâine la Cluj?')); assert.equal(U.prognozaTinuta('ce vreme e la Brașov'), null);
    const api = apiDublu(() => mesajSse(blocText(0, ['Mâine sunt 3 grade la Cluj.'])));
    const r = await cer('ce vreme e mâine la Cluj', { rapid: { cheie: 'k', cere: api.cere } });
    assert.equal(r.gata?.raspuns, 'Mâine sunt 3 grade la Cluj.'); const corp = api.cereri[0].corp;
    assert.match(corp.messages[0].content, /<prognoza_tinuta_minte>[\s\S]*Cluj-Napoca[\s\S]*<\/prognoza_tinuta_minte>/); assert.deepEqual(corp.tools.map((t) => t.name), ['web_search', 'prognoza']);
    // Serverul o aduce la pornire și la 30 de minute, doar în afara testelor.
    assert.match(citeste('server.mjs'), /setTimeout\(\(\) => vremeaDinainte\(\), 15_000\)\.unref\(\); setInterval\(\(\) => vremeaDinainte\(\), 30 \* 60_000\)\.unref\(\)/);
  } finally { globalThis.fetch = fetchVechi; }
});

/* ---------- 8. Releul mai iute ---------- */
test('releul: verifică la 60 ms, primul text al unui răspuns pleacă pe loc, restul se lipește 150 ms, orice așteptare se întrerupe la un eveniment nou', () => {
  const php = citeste('releu', 'api.php'), pc = citeste('releu-pc.mjs');
  assert.match(php, /usleep\(60000\);/); assert.doesNotMatch(php, /usleep\(200000\)/);
  assert.match(pc, /const lipi = Date\.now\(\) - v\.textLa > 1500 \? 0 : 150/); assert.match(pc, /asteapta > 0 && !v\.zbor\.length \? new AbortController\(\)/);
});

/* ---------- 9. Opus rapid pe voce ---------- */
test('Opus rapid: oprit din fabrică; pornit, doar cererile rostite de nivel 3–4 pe Opus din credit plătit îl primesc, iar estimarea arată prețul dublu', async () => {
  const { setari: citesteSetari } = await import('../setari.mjs'), E = await import('../estimare.mjs');
  assert.equal(citesteSetari().voce.rapid, false); assert.throws(() => puneSetari({ voce: { rapid: 'da' } }));
  const mare = 'analizează planul de filmare și spune-mi riscurile';
  SDK.joaca = () => bine('Gata.'); SDK.apeluri = [];
  await cer(mare, { plata: 'api', vorbit: true }); assert.equal(SDK.apeluri.at(-1).options.settings, undefined, 'oprit: nimic nou');
  puneSetari({ voce: { rapid: true } });
  try {
    const r = await cer(mare, { plata: 'api', vorbit: true }); const o = SDK.apeluri.at(-1).options;
    assert.equal(o.model, 'claude-opus-5-5'); assert.deepEqual(o.settings, { fastMode: true }); assert.equal(o.settingsDelivery, 'initialize'); assert.equal(r.decizie.rapid, true);
    await cer(mare, { plata: 'api', vorbit: false }); assert.equal(SDK.apeluri.at(-1).options.settings, undefined, 'scris, nu rostit');
    await cer(mare, { plata: 'abonament', vorbit: true }); assert.equal(SDK.apeluri.at(-1).options.settings, undefined, 'pe abonament, nu');
    await cer('Cine a pictat Gioconda?', { plata: 'api', vorbit: true }); assert.equal(SDK.apeluri.at(-1).options.settings, undefined, 'cererile mici, nu');
  } finally { puneSetari({ voce: { rapid: false } }); }
  const st = E.estimeaza({ nivel: 3, model: 'Opus 5.5', portofel: 'api' }), rp = E.estimeaza({ nivel: 3, model: 'Opus 5.5', portofel: 'api', rapid: true });
  assert.ok(Math.abs(rp.cost - st.cost * 2) < 0.011); assert.match(E.textEstimare(rp), /modul rapid \(preț dublu\)/);
  // Pagina arată prețul în setare, în ambele limbi.
  const i18n = citeste('web', 'i18n.mjs'); assert.match(i18n, /'s\.voce\.rapid\.nota': '[^']*preț dublu \(8 \$ \/ 40 \$/); assert.match(i18n, /double the price \(\$8 \/ \$40/);
  assert.match(citeste('web', 'setari-voce.mjs'), /comutator\(!!s\.voce\.rapid/);
});

/* ---------- 2.0.6: probleme găsite la proba de pe telefon ---------- */
test('pauza de după vorbit: pe telefon pagina oprește recunoașterea după sens (0,6 s după o frază încheiată, 1,2 s după „și”), nu după tăcerea telefonului', () => {
  assert.equal(R.asteptareTacere({ text: 'ce vreme e mâine' }).ms, 600); assert.equal(R.asteptareTacere({ text: 'ce vreme e mâine și' }).ms, 1200); assert.equal(R.asteptareTacere({ text: 'ăă' }).ms, 1200);
  const app = citeste('web', 'app.mjs');
  assert.match(app, /if \(!PC && curs && !tinTasta && mod === 'conversatie'\) \{ const o = asteptareTacere\(\{ text: t, tacere: vorb\.tacere \}\); ceasOprire = setTimeout\(\(\) => \{ if \(rec === r\) try \{ r\.stop\(\); \} catch \{\} \}, o\.ms\); \}/);
  assert.match(app, /r\.onend = \(\) => \{ clearTimeout\(ceasOprire\);/); assert.match(app, /tacere: \{ scurt: 1200, lung: 2000, local: 1100, scurtSens: 600 \}/);
  const voce = readFileSync(join(AICI, '..', '..', 'android', 'app', 'src', 'main', 'java', 'app', 'jarvis', 'android', 'Voce.kt'), 'utf8');
  assert.match(voce, /EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 700\)/); assert.match(voce, /EXTRA_BIASING_STRINGS, ArrayList\(LinkedHashSet\(listOf\("Jarvis"/); assert.match(voce, /EXTRA_ENABLE_FORMATTING/);
});
test('numele: „Charles”, „Jervis”, „jar vis” devin „Jarvis” doar ca nume; Charles cel adevărat rămâne', () => {
  const c = R.corecteazaNumele;
  assert.equal(c('Charles ce vreme e mâine'), 'Jarvis ce vreme e mâine'); assert.equal(c('hei charles cum ești'), 'hei Jarvis cum ești'); assert.equal(c('CHARLIE, oprește'), 'Jarvis, oprește');
  assert.equal(c('tu nu poți să umbli în setările Charlie'), 'tu nu poți să umbli în setările Jarvis'); assert.equal(c('nu Charles'), 'nu Jarvis'); assert.equal(c('mersi Charles'), 'mersi Jarvis');
  assert.equal(c('jar vis spune-mi vremea'), 'Jarvis spune-mi vremea'); assert.equal(c('Jervis deschide Premiere'), 'Jarvis deschide Premiere'); assert.equal(c('Giarvis ce faci'), 'Jarvis ce faci'); assert.equal(c('jarvis ce faci'), 'Jarvis ce faci');
  assert.equal(c('Prințul Charles a vizitat Londra'), 'Prințul Charles a vizitat Londra'); assert.equal(c('am vorbit cu Charles azi'), 'am vorbit cu Charles azi'); assert.equal(c('deschide un document nou'), 'deschide un document nou');
  assert.equal(R.cheamaJarvis(c('Charles ce vreme e mâine')), 'ce vreme e mâine', 'trezirea pe calculator prinde și „Charles” corectat');
  assert.match(readFileSync(join(AICI, '..', 'local.mjs'), 'utf8'), /hotwords = \[\.\.\.new Set\(\['Jarvis', \.\.\.hotwords\]\)\]/); assert.match(citeste('web', 'app.mjs'), /\['Jarvis', \.\.\.vorb\.hotwords\]/);
});
test('punctuația: majusculă, semnul întrebării la întrebări, virgulă înainte de „dar”; textul deja punctat de recunoaștere rămâne', () => {
  const p = R.punctueaza;
  assert.equal(p('ce vreme e mâine în Arad'), 'Ce vreme e mâine în Arad?'); assert.equal(p('de ce nu știi lista'), 'De ce nu știi lista?'); assert.equal(p('poți să schimbi vocea'), 'Poți să schimbi vocea?');
  assert.equal(p('deschide Premiere'), 'Deschide Premiere.'); assert.equal(p('vreau să merg dar plouă'), 'Vreau să merg, dar plouă.'); assert.equal(p('Jarvis ce faci'), 'Jarvis, ce faci?');
  assert.equal(p('Ce vreme e mâine?'), 'Ce vreme e mâine?'); assert.equal(p('ok, deci mergem'), 'Ok, deci mergem'); assert.equal(p(''), '');
  assert.equal(R.textRostit('charles ce vreme e mâine'), 'Jarvis, ce vreme e mâine?'); assert.equal(R.textRostit(R.textRostit('ce am de făcut azi')), 'Ce am de făcut azi?', 'de două ori, același text (cererea plecată dinainte se potrivește)');
  const app = citeste('web', 'app.mjs'); assert.match(app, /text = textRostit\(text\);/); assert.match(app, /return textRostit\(curat\);/); assert.match(app, /baza \+= textRostit\(fix\.trim\(\)\)/);
});
test('lucrurile de azi: din briefing, cu același număr ca în „Pe scurt”; ce cere o acțiune rămâne la model', () => {
  const b = { cate: 3, linii: ['A10 Reel-uri: de ales cadrele', 'C5 Surse: de verificat licențele', 'I1 Librăria web: de văzut'] };
  const o = { azi: () => b };
  for (const t of ['Care sunt cele 3 chestii?', 'ce am de făcut azi', 'De ce nu știi cele 3 lucruri dacă spui că ele sunt în Jarvis', 'lista de azi', 'ce mă așteaptă azi']) assert.match(L.raspunsLocal(t, o), /^Azi te așteaptă 3 lucruri, din briefingul de dimineață:\n1\. A10 Reel-uri/, t);
  assert.equal(L.raspunsLocal('trimite-mi pe email lista de azi', o), null); assert.equal(L.raspunsLocal('ce am de făcut azi', { azi: () => null }), null, 'fără briefing azi: la model, cu unealta briefing');
  assert.match(L.raspunsDeAzi('ce am de făcut', { cate: 5, linii: ['x', 'y'] }), /Încă 3 nu au încăput în briefing/);
  const U = citeste('unelte.mjs'); assert.match(U, /'ce am de facut', 'ce mai am de facut', 'ma asteapta'/);
});
test('vremea fără loc: unealta prognoza ia localitatea utilizatorului; pe calea rapidă modelul o află din mesaj', async () => {
  const U = await import('../unelte.mjs'), cerute = [];
  assert.match(await U.prognozaPentru('', 2, { implicita: () => '' }), /Nu știu localitatea utilizatorului/);
  const vechi = globalThis.fetch; globalThis.fetch = async (u) => { cerute.push(String(u)); return { ok: true, json: async () => (String(u).includes('geocoding') ? { results: [{ name: 'Arad', country: 'România', country_code: 'RO', latitude: 46.18, longitude: 21.31 }] } : { hourly: { time: [], temperature_2m: [] }, daily: { time: [] } }) }; };
  try { assert.match(await U.prognozaPentru(undefined, 2, { implicita: () => 'Arad' }), /^Arad, /); assert.ok(cerute[0].includes('name=Arad'));
    cerute.length = 0; assert.match(await U.prognozaPentru('', 2, { implicita: () => '46.2,21.3' }), /^Zona ta/); assert.ok(cerute[0].includes('latitude=46.2&longitude=21.3'), 'coordonatele telefonului merg direct, fără căutare'); }
  finally { globalThis.fetch = vechi; }
  assert.deepEqual(U.unelte().find((u) => u.nume === 'prognoza').schema.required, ['zile']);
  const api = apiDublu(() => mesajSse(blocText(0, ['Mâine la Arad e soare.'])));
  const r = await cer('Ce vreme e mâine?', { rapid: { cheie: 'k', cere: api.cere }, locul: { loc: 'Arad', sursa: 'telefon' }, deLa: 'telefon' });
  assert.equal(r.gata?.raspuns, 'Mâine la Arad e soare.'); assert.match(api.cereri[0].corp.messages[0].content, /Localitatea utilizatorului acum: Arad \(zona telefonului lui\)/);
  assert.equal(creier.locDinTelefon({ ok: true, oras: 'Arad', lat: 46.18, lon: 21.31 }), 'Arad'); assert.equal(creier.locDinTelefon({ ok: true, oras: '', lat: 46.1834, lon: 21.3123 }), '46.2,21.3', 'fără oraș: doar 0,1°');
  assert.equal(creier.locDinTelefon({ ok: false, cod: 'fara-permisiune' }), ''); assert.equal(creier.locDinTelefon({ ok: true, lat: 'x' }), '');
});
test('setările cu vorba: vocea, limba, textul, tema, localitatea; Autonom doar de pe calculator, din vorbele omului', async () => {
  const C = await import('../comenzi-setari.mjs'), { IMPLICITE } = await import('../setari.mjs'), s = structuredClone(IMPLICITE);
  const voci = [{ id: 'ro-RO-EmilNeural', nume: 'Emil (Microsoft)', limba: 'ro' }, { id: 'ro-RO-AlinaNeural', nume: 'Alina (Microsoft)', limba: 'ro' }, { id: 'en-GB-RyanNeural', nume: 'Ryan', limba: 'en' }];
  const c = (t, o = {}) => C.comandaSetari(t, { s, voci, ...o });
  assert.deepEqual(c('Schimbă vocea pe Alina').schimbare, { voce: { ro: 'ro-RO-AlinaNeural', nume: 'Alina' } });
  assert.deepEqual(c('schimbă vocea', { s: { ...s, voce: { ...s.voce, ro: 'ro-RO-AlinaNeural' } } }).schimbare, { voce: { ro: 'ro-RO-EmilNeural' } });
  assert.deepEqual(c('vorbește mai repede').schimbare, { voce: { viteza: 1.2 } });
  assert.deepEqual(c('vorbește în engleză').schimbare, { limba: 'en' }); assert.deepEqual(c('treci pe română', { s: { ...s, limba: 'en' } }).schimbare, { limba: 'ro' });
  assert.equal(c('nu-mi place limba').schimbare, undefined); assert.match(c('nu-mi place limba').raspuns, /limba aplicației sau vocea/);
  assert.deepEqual(c('fă textul mai mare').schimbare, { text: 'mare' }); assert.deepEqual(c('pune tema luminoasă').schimbare, { tema: 'luminos' });
  assert.deepEqual(c('locația mea e Arad').schimbare, { locatie: { oras: 'Arad' } }); assert.deepEqual(c('eu stau în cluj-napoca').schimbare, { locatie: { oras: 'Cluj-Napoca' } });
  assert.equal(c('treci pe mă întreabă', { autonom: true }).autonom, false);
  assert.equal(c('treci pe autonom').autonom, true); assert.equal(c('treci pe autonom', { deLa: 'telefon' }).autonom, undefined, 'de pe telefon, nu');
  assert.match(c('ce setări am').raspuns, /Limba interfeței: română/);
  for (const t of ['fă textul din document mai mare', 'tradu mailul în engleză', 'ce vreme e mâine', 'schimbă limba în Premiere', 'pune o alarmă la 7']) assert.equal(c(t), null, t);
  // Unealta modelului: doar lucruri fără risc și doar spre mai multă pază (un text citit undeva nu poate porni Autonom).
  assert.deepEqual(C.dinUnealta({ tema: 'luminos', voce_ro: 'ro-RO-AlinaNeural' }), { schimbare: { tema: 'luminos', voce: { ro: 'ro-RO-AlinaNeural' } } });
  assert.deepEqual(C.dinUnealta({ acces: 'ma-intreaba' }), { schimbare: null, autonom: false }); assert.throws(() => C.dinUnealta({ acces: 'autonom' }), /Autonom se pornește doar de om/);
  assert.throws(() => C.dinUnealta({ limba: 'fr' })); assert.deepEqual(C.dinUnealta({}), { schimbare: null });
  assert.deepEqual(C.unelteSetari()[0].schema.properties.acces.enum, ['ma-intreaba']);
  // În aplicație: pe loc, fără model, iar setarea chiar se schimbă.
  SDK.apeluri = []; const r = await cer('Jarvis, fă textul mai mare'); assert.equal(r.decizie.model, 'Fără model'); assert.match(r.gata.raspuns, /textul e acum mare/); assert.equal(SDK.apeluri.length, 0);
  assert.equal((await import('../setari.mjs')).setari().text, 'mare'); puneSetari({ text: 'normal' });
  const setari = citeste('setari.mjs'); assert.match(setari, /locatie: \{ oras: '' \}/); assert.match(citeste('server.mjs'), /leagaSetarile\(\{ aplica: \(o, dePe\) => setariNoi\(o, dePe\)/);
});

test('modul cască: doar pe cererea spusă de pe telefon; de pe calculator sau scrisă nu; linkurile rămân în textul scris', async () => {
  const TS = await import('../teren-setari.mjs'); TS.puneSetariTeren({ casca: { pornit: true, scurt: true } });
  try {
    const prompt = async (o) => { SDK.apeluri = []; SDK.joaca = () => bine('Leonardo.'); await cer('Cine a pictat Gioconda?', o); return JSON.stringify(SDK.apeluri.at(-1).options.systemPrompt); };
    assert.doesNotMatch(await prompt({ deLa: 'calculator' }), /Modul cască/, 'scris pe calculator');
    assert.doesNotMatch(await prompt({ deLa: 'calculator', vorbit: true }), /Modul cască/, 'spus pe calculator');
    assert.doesNotMatch(await prompt({ deLa: 'telefon' }), /Modul cască/, 'scris pe telefon');
    const p = await prompt({ deLa: 'telefon', vorbit: true }); assert.match(p, /Modul cască e pornit/); assert.match(p, /Linkurile și sursele le pui oricum/); assert.doesNotMatch(p, /fără linkuri/);
    assert.doesNotMatch(await prompt({ deLa: 'calculator' }), /Modul cască/, 'starea telefonului nu trece la cererea următoare de pe calculator');
  } finally { TS.puneSetariTeren({ casca: { pornit: false } }); }
});

test('umorul la 90% ajunge pe toate drumurile; „campaniile de bugetari” e o glumă la nivelul 1, nu Sonnet cu căutare', async () => {
  puneSetari({ caracter: { umor: 90 } });
  try {
    // „campanii” cere uneltele de clienți, deci nu e calea rapidă: judecătorul Haiku află că o premisă jucăușă e nivel 1.
    SDK.apeluri = []; SDK.judecati = []; SDK.judecata = { nivel: 1, agent: 'niciunul' }; SDK.joaca = () => bine('Dacă ar exista, ar fi singura campanie fără buget. Nu știu de așa ceva.');
    const r = await cer('zi-mi ceva detalii despre campaniile de bugetari');
    assert.match(JSON.stringify(SDK.judecati.at(-1).options.systemPrompt), /premisă evident jucăușă[^"]*nivel 1/, 'judecătorul știe de premisele jucăușe');
    assert.equal(r.decizie.nivel, 1); assert.equal(r.decizie.model, 'Haiku 5.5'); assert.equal(SDK.apeluri.length, 1);
    const p = JSON.stringify(SDK.apeluri[0].options.systemPrompt); assert.match(p, /Umor: viu, sec și firesc/); assert.match(p, /campaniile de bugetari/); assert.match(p, /fără să cauți și fără să urci/);
    // Pe calea rapidă: în mesaj (partea schimbătoare), iar regula de urcare îl lasă să glumească.
    const api = apiDublu(() => mesajSse(blocText(0, ['Un fotograf ', 'intră într-un bar.']))); SDK.judecata = null;
    await cer('Spune-mi o glumă scurtă despre fotografi.', { plata: 'automat', rapid: { cheie: 'k', cere: api.cere } });
    const { corp } = api.cereri[0]; assert.match(corp.messages[0].content, /Umor: viu, sec și firesc/); assert.match(corp.messages[0].content, /nu o urci și nu cauți/);
    assert.doesNotMatch(corp.system[0].text, /Umor:/, 'reglajele nu strică prefixul din cache');
    puneSetari({ caracter: { umor: 20 } }); const api2 = apiDublu(() => mesajSse(blocText(0, ['Bine.'])));
    await cer('Spune-mi o glumă scurtă despre fotografi.', { plata: 'automat', rapid: { cheie: 'k', cere: api2.cere } }); assert.doesNotMatch(api2.cereri[0].corp.messages[0].content, /Umor:|premisă evident jucăușă/);
  } finally { puneSetari({ caracter: { umor: 20 } }); SDK.judecata = null; }
});
test('o părere despre felul lui Jarvis: răspuns într-o frază, fără model, butonul se mută; nu ajunge la Opus și nici la memorie', async () => {
  puneSetari({ caracter: { umor: 90 } });
  try {
    SDK.apeluri = []; const r = await cer('mă refer la umorul din vorbirea ta. mi se pare că nu s-a schimbat nimic în felul cum vorbești. ești prea serios');
    assert.equal(SDK.apeluri.length, 0); assert.equal(r.decizie.nivel, 0); assert.equal(r.decizie.portofel, 'gratuit'); assert.match(r.gata.raspuns, /de la 90% la 100%/);
    assert.equal((await import('../setari.mjs')).setari().caracter.umor, 100); assert.ok(!r.ev.some((e) => e.tip === 'acord' || e.tip === 'estimare'));
    const { ruteaza } = await import('../web/router.mjs'); const d = ruteaza('mi se pare că vorbești ciudat azi'); assert.equal(d.nivel, 1); assert.equal(d.motiv, 'o părere despre felul lui Jarvis');
  } finally { puneSetari({ caracter: { umor: 20 } }); }
});

test('„îi trimit clientului mâine oferta”: cardul de memento pe loc, fără Opus și fără estimare', async () => {
  const I = await import('../idei-server.mjs'), carduri = []; I.pornesteIdei({ intreabaSiFa: (c) => { carduri.push(c); return 'card-v' + carduri.length; } });
  SDK.apeluri = []; SDK.judecati = []; const r = await cer('îi trimit clientului mâine oferta');
  assert.equal(SDK.apeluri.length, 0); assert.equal(SDK.judecati.length, 0); assert.equal(r.decizie.nivel, 0); assert.equal(r.decizie.portofel, 'gratuit'); assert.ok(!r.ev.some((e) => e.tip === 'estimare'));
  assert.equal(carduri.length, 1); assert.match(carduri[0].text, /^Memento: îi trimit clientului mâine oferta/); assert.match(r.gata.raspuns, /Îți pun un memento/);
  SDK.joaca = () => bine('Bine.'); await cer('trimite acum oferta clientului'); assert.equal(carduri.length, 1, 'o cerere de acum nu e promisiune');
  I.pornesteIdei({ intreabaSiFa: null });
});

test('„ce versiune”: toate formele, fără model; de pe telefon spune ambele versiuni', async () => {
  for (const q of ['Ce versiune de Jarvis e asta?', 'ce versiune ai', 'ce versiune ești', 'ce versiune rulezi', 'versiunea aplicației', 'Jarvis, care e versiunea ta?', 'What version?', 'what version are you running'])
    assert.equal(L.raspunsLocal(q, { versiune: '2.0.6' }), 'Rulez versiunea 2.0.6 a aplicației Jarvis.', q);
  for (const q of ['care e ultima versiune de iPhone?', 'instalează versiunea nouă', 'ce versiune de Premiere am?']) assert.equal(L.raspunsLocal(q, { versiune: '2.0.6' }), null, q);
  assert.equal(L.raspunsLocal('Ce versiune de Jarvis e asta?', { versiune: '2.0.6', deLa: 'telefon', telefon: { versiune: '1.6.0', cod: 9 } }), 'Pe telefon: aplicația 1.6.0 (build 9). Pe calculator: Jarvis 2.0.6.');
  assert.equal(L.raspunsLocal('ce versiune e pe telefon?', { versiune: '2.0.6' }), 'Pe telefon: nu știu încă versiunea aplicației, nu mi-a trimis-o. Pe calculator: Jarvis 2.0.6.');
  SDK.apeluri = []; SDK.judecati = []; const r = await cer('Ce versiune de Jarvis e asta?', { deLa: 'telefon' });
  assert.equal(SDK.apeluri.length, 0); assert.equal(SDK.judecati.length, 0); assert.equal(r.decizie.portofel, 'gratuit'); assert.match(r.gata.raspuns, /^Pe telefon: .+ Pe calculator: Jarvis \d/);
  assert.match((await cer('ce versiune ai')).gata.raspuns, /^Rulez versiunea/);
});

test('promisiunile „joi îi trimit…” și „promit să termin…” ies local, chiar și cu calea rapidă pornită; Haiku și Opus știu de mementouri și nu pretind ce n-au făcut', async () => {
  const I = await import('../idei-server.mjs'), carduri = []; I.pornesteIdei({ intreabaSiFa: (c) => { carduri.push(c); return 'card-j' + carduri.length; } });
  for (const t of ['Joi îi trimit lui Andrei pozele de la eveniment', 'Promit să termin montajul până vineri']) {
    const api = apiDublu(); SDK.apeluri = []; SDK.judecati = []; const r = await cer(t, { plata: 'api', rapid: { cheie: 'k', cere: api.cere } });
    assert.equal(api.cereri.length, 0, t); assert.equal(SDK.apeluri.length + SDK.judecati.length, 0, t); assert.equal(r.decizie.portofel, 'gratuit'); assert.match(r.gata.raspuns, /Îți pun un memento/);
    assert.match(carduri.at(-1).text, new RegExp('^Memento: ' + t.slice(0, 10)));
  }
  assert.equal(carduri.length, 2); I.pornesteIdei({ intreabaSiFa: null });
  assert.match(R3.regulaUrca([]), /Nu spui niciodată că nu poți pune mementouri/); assert.match(R3.regulaUrca([]), /Nu spui „am notat”, „am salvat”/);
  assert.match(creier.despreStabil(), /cardul „Îți pun un memento\?”/); assert.match(creier.despreStabil(), /decât dacă o unealtă chiar a făcut asta/); assert.match(creier.despreStabil(), /Nu propui din senin lucrări/);
});
test('estimarea: înainte de un raport lung (pe orice model ales), niciodată la o frază scurtă', async () => {
  const E = await import('../estimare.mjs'), I = await import('../idei-server.mjs'), raport = 'fă-mi un raport lung despre tot ce am lucrat luna asta';
  assert.equal(E.marimeLucrare(raport), 'mare'); assert.equal(E.marimeLucrare('îi trimit clientului mâine oferta'), 'mica'); assert.equal(E.marimeLucrare('mă refer la umorul din vorbirea ta... ești prea serios'), 'mica');
  for (const d of [{ nivel: 1, model: 'Haiku 5.5', portofel: 'api' }, { nivel: 2, model: 'Sonnet 5.5', portofel: 'api' }, { nivel: 3, model: 'Opus 5.5', portofel: 'api' }]) {
    const e = E.estimeaza(d, [], { text: raport }); assert.ok(E.meritaArata(e), d.model); assert.equal(e.model, d.model);
    for (const t of ['îi trimit clientului mâine oferta', 'mă refer la umorul din vorbirea ta... ești prea serios']) assert.equal(E.estimeaza(d, [], { text: t }), null, t + ' / ' + d.model);
  }
  assert.ok(E.estimeaza({ nivel: 4, model: 'Opus 5.5', agent: 'premiere', portofel: 'api' }, [], { text: 'fă montajul la reelul 3' }), 'o lucrare scurtă dar de nivel 4 se estimează');
  assert.equal(creier.eligibilRapid(raport, { nivel: 1, sigur: true, effort: 'low' }), false, 'raportul lung nu trece pe calea rapidă');
  const ev = []; assert.equal(await I.acordCost({ nivel: 1, model: 'Haiku 5.5', portofel: 'api' }, { emite: (e) => ev.push(e), opreste: new AbortController(), text: raport }), true); assert.equal(ev[0]?.tip, 'estimare');
  ev.length = 0; await I.acordCost({ nivel: 3, model: 'Opus 5.5', portofel: 'api' }, { emite: (e) => ev.push(e), opreste: new AbortController(), text: 'îi trimit clientului mâine oferta' }); assert.equal(ev.length, 0);
  assert.match(citeste('creier.mjs'), /acordCost\(d, \{ emite, cereAcord, opreste, text \}\)/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true, maxRetries: 3 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

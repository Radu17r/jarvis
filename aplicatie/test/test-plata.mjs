// Versiunea 1.5.1: limita abonamentului recunoscută și ocolită prin creditul plătit, plata cerută cu vorba, uneltele `plata` și `despre_mine`,
// numele de model doar pomenite, eticheta de sub răspuns și căutarea pe web. SDK-ul Claude e un dublu: nicio cerere nu pleacă în internet și nimic nu costă.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), D = mkdtempSync(join(tmpdir(), 'jarvis-plata-')); process.env.JARVIS_DATE = D; process.env.JARVIS_NET_URL = 'http://127.0.0.1:9/';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true, plafonLunar: 100 }));
// Dublul SDK-ului: joacă scenariul din globalThis.__sdk și ține minte cu ce a fost chemat.
mkdirSync(join(D, 'motoare', 'claude'), { recursive: true });
writeFileSync(join(D, 'motoare', 'claude', 'incarca.mjs'), `export function query({ prompt, options }) { const S = globalThis.__sdk; return (async function* () {
  if (options.outputFormat) { yield { type: 'result', subtype: 'success', is_error: false, structured_output: S.judecata ?? null, total_cost_usd: 0 }; return; }
  const apel = { model: options.model, effort: options.effort, portofel: options.maxBudgetUsd ? 'api' : 'abonament', options }; S.apeluri.push(apel);
  for (const m of await S.joaca(apel)) { if (m instanceof Error) throw m; yield m; }
})(); }\n`);
const SDK = (globalThis.__sdk = { apeluri: [], judecata: null, joaca: () => [] });
const bine = (text = 'Gata.', alt = {}) => [{ type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.0007, ...alt }];
const LIMITA_5H = "Claude Code returned an error result: You've hit your 5-hour limit · resets 4am (Europe/Bucharest)";
/** Abonamentul refuză cu `eroare` (aruncată, ca în SDK), creditul plătit răspunde. */
const abonamentPlin = (eroare = new Error(LIMITA_5H)) => (apel) => (apel.portofel === 'abonament' ? [eroare] : bine('Răspuns din credit.'));

const creier = await import('../creier.mjs'), P = await import('../plata.mjs'), A = await import('../alegeri.mjs');
const { ruteaza } = await import('../web/router.mjs'), { setari, puneSetari } = await import('../setari.mjs'), { unelte } = await import('../unelte.mjs'), S = await import('../sesiune.mjs');
const teste = [], test = (n, f) => teste.push([n, f]), pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const anunturi = []; creier.leagaAnunturile((t) => anunturi.push(t));
const PLAN = join(D, 'plan.json'), curat = () => { rmSync(PLAN, { force: true }); SDK.apeluri = []; SDK.judecata = null; SDK.joaca = () => bine(); anunturi.length = 0; puneSetari({ plata: 'automat' }); };
/** Rulează o cerere ca în aplicație, cu internet și fără model local. */
async function cer(text, { plata, stare, acord = true } = {}) {
  const ev = [], intrebari = [];
  await creier.ruleaza(text, { autonom: false, emite: (e) => ev.push(e), cereAcord: async (u, i, o) => { intrebari.push({ u, titlu: o.intrebare, detalii: i.text }); return { behavior: acord ? 'allow' : 'deny' }; }, opreste: new AbortController(), testMediu: {}, fortat: { online: true, local: { disponibil: false, model: '', motiv: '' }, ...(plata ? { setari: { plata } } : {}), ...(stare ? { stare } : {}) } });
  return { ev, intrebari, decizii: ev.filter((e) => e.tip === 'decizie'), decizie: ev.filter((e) => e.tip === 'decizie').at(-1), gata: ev.find((e) => e.tip === 'gata'), eroare: ev.find((e) => e.tip === 'eroare') };
}
const MARE = 'analizează planul de filmare și spune-mi riscurile', FABLE = 'refă tot montajul complet de la zero';

/* ---------- 1. Limita abonamentului ---------- */
test('limita e recunoscută în toate formele ei, cu ora la care se eliberează', () => {
  const acum = new Date(2026, 11, 17, 0, 29);
  const l = P.eLimita(new Error(LIMITA_5H), acum); assert.equal(l.fel, 'five_hour'); assert.equal(new Date(l.pana).getHours(), 4); assert.equal(new Date(l.pana).getDate(), 17); assert.equal(P.candRo(l.pana, acum), 'la 4:00'); assert.equal(P.candRo(l.pana, new Date(2026, 11, 16, 10, 0)), 'mâine la 4:00'); assert.equal(P.textPlin({ pana: l.pana, stiut: true }, acum), 'Abonamentul e plin până la 4:00');
  assert.equal(new Date(P.eLimita("You've hit your 5-hour limit · resets 4am (Europe/Bucharest)", new Date(2026, 11, 17, 5, 0)).pana).getDate(), 18, 'ora trecută înseamnă mâine');
  const s = P.eLimita("You've hit your weekly limit · resets Dec 22 at 9:30am", acum); assert.equal(s.fel, 'seven_day'); assert.equal(new Date(s.pana).toLocaleString('sv-SE').slice(0, 16), '2026-12-22 09:30'); assert.equal(P.candRo(s.pana, acum), 'marți la 9:30');
  assert.equal(P.eLimita('Claude AI usage limit reached|1797500000', acum).pana, 1797500000000);
  assert.equal(P.eLimita('Opus limit reached · resets Mon 9pm', acum).fel, 'model'); assert.equal(new Date(P.eLimita('Opus limit reached · resets Mon 9pm', acum).pana).getDay(), 1);
  for (const t of ["You've hit your usage limit", 'You have reached your weekly limit', 'Claude usage limit reached. Your limit will reset at 3pm', 'rate_limit']) assert.ok(P.eLimita(t, acum), t);
  for (const t of ['fetch failed', 'authentication_failed', 'overloaded_error', 'billing_error', '', 'Am atins o limită de timp la filmare']) assert.equal(P.eLimita(t, acum), null, t);
  assert.equal(P.candSeReseteaza('fără oră'), null);
});
test('eroarea aruncată de SDK cu „5-hour limit”: trece pe creditul plătit, ține minte până când și spune o linie curată în română', async () => {
  curat(); SDK.joaca = abonamentPlin();
  const r = await cer(MARE);
  assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['abonament', 'api']); assert.equal(r.eroare, undefined); assert.equal(r.gata.raspuns, 'Răspuns din credit.');
  assert.equal(r.decizii[0].portofel, 'abonament'); assert.equal(r.decizie.portofel, 'api'); assert.match(r.decizie.dece, /abonamentul e plin/); assert.equal(r.decizie.model, 'Opus 5.5');
  const p = P.planPlin(); assert.ok(p?.stiut); assert.equal(new Date(p.pana).getHours(), 4);
  assert.equal(anunturi.length, 1); assert.match(anunturi[0], /^Abonamentul e plin până (mâine )?la 4:00; răspund din creditul plătit\.$/);
  assert.ok(!JSON.stringify(r.ev).includes('hit your'), 'textul în engleză nu ajunge la utilizator');
  // Următoarele cereri merg direct pe credit, fără încercarea ratată și fără alt anunț.
  SDK.apeluri = []; const r2 = await cer(MARE); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['api']); assert.equal(r2.decizii.length, 1); assert.match(r2.decizie.dece, /abonamentul e plin/); assert.equal(anunturi.length, 1);
  // După ora de eliberare, abonamentul e încercat din nou.
  writeFileSync(PLAN, JSON.stringify({ plin: { pana: Date.now() - 1000, stiut: true } })); SDK.apeluri = []; SDK.joaca = () => bine();
  await cer(MARE); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['abonament']); assert.equal(P.planPlin(), null);
});
test('limita venită ca rezultat cu is_error sau ca eveniment de limită e tot limită: „weekly limit”, „usage limit”, „Opus limit”', async () => {
  for (const [text, fel] of [["You've hit your weekly limit · resets Dec 22 at 9am", 'seven_day'], ["You've hit your usage limit", ''], ["You've hit your Opus limit · resets 4am", 'model']]) {
    curat(); SDK.joaca = (apel) => (apel.portofel === 'abonament' ? [{ type: 'result', subtype: 'success', is_error: true, result: text, total_cost_usd: 0 }] : bine('Din credit.'));
    const r = await cer(MARE); assert.equal(r.gata?.raspuns, 'Din credit.', text); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['abonament', 'api']); assert.equal(P.planPlin().fel, fel, text);
    assert.equal(anunturi.length, 1); assert.match(anunturi[0], /^Abonamentul e plin (acum|până [\wăâîșț]* ?la \d{1,2}:\d{2}); răspund din creditul plătit\.$/);
  }
  curat(); const peste = Math.floor(Date.now() / 1000) + 7200;
  SDK.joaca = (apel) => (apel.portofel === 'abonament' ? [{ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour', utilization: 1, resetsAt: peste } }, { type: 'result', subtype: 'error_during_execution', is_error: true, errors: [], total_cost_usd: 0 }] : bine('Din credit.'));
  const r = await cer(MARE); assert.equal(r.gata.raspuns, 'Din credit.'); assert.equal(P.planPlin().pana, peste * 1000); assert.equal(JSON.parse(readFileSync(PLAN, 'utf8')).limite.five_hour, 100);
  // Fără oră în mesaj: nu inventează una și încearcă din nou abonamentul peste o jumătate de oră.
  curat(); SDK.joaca = abonamentPlin(new Error("Claude Code returned an error result: You've hit your usage limit")); await cer(MARE);
  assert.equal(P.planPlin().stiut, false); assert.ok(P.planPlin().pana - Date.now() <= 30 * 60_000); assert.deepEqual(anunturi, ['Abonamentul e plin acum; răspund din creditul plătit.']);
});

/* ---------- 2. Fable cu abonamentul plin, plafonul și setarea de plată ---------- */
test('pe Automat, cu abonamentul plin, ce era pe Fable rulează pe API cu Opus 5.5 high; Fable cerut cu numele rămâne Fable', async () => {
  curat(); SDK.joaca = abonamentPlin();
  let r = await cer(FABLE); assert.equal(r.decizii[0].model, 'Fable 5.2'); assert.equal(r.decizii[0].portofel, 'abonament');
  assert.deepEqual(SDK.apeluri.map((a) => [a.portofel, a.model, a.effort]), [['abonament', 'claude-fable-5-2', 'high'], ['api', 'claude-opus-5-5', 'high']]);
  assert.equal(r.decizie.model, 'Opus 5.5'); assert.equal(r.decizie.effort, 'high'); assert.match(r.decizie.dece, /Opus 5\.5 în loc de Fable 5\.2/); assert.equal(r.gata.raspuns, 'Răspuns din credit.');
  assert.equal(anunturi.length, 1); assert.match(anunturi[0], /^Abonamentul e plin până (mâine )?la 4:00; răspund din creditul plătit, cu Opus 5\.5 în loc de Fable 5\.2\.$/);
  SDK.apeluri = []; r = await cer(FABLE); assert.deepEqual(SDK.apeluri.map((a) => [a.portofel, a.model]), [['api', 'claude-opus-5-5']], 'planul știut plin: direct pe credit, tot cu Opus');
  SDK.apeluri = []; r = await cer('scrie un eseu lung despre lumină cu fable'); assert.deepEqual(SDK.apeluri.map((a) => [a.portofel, a.model]), [['api', 'claude-fable-5-2']]); assert.equal(r.decizie.motiv, 'ai cerut tu modelul');
});
test('plafonul și setarea de plată sunt respectate când abonamentul e plin', async () => {
  curat(); SDK.joaca = abonamentPlin();
  let r = await cer(MARE, { plata: 'abonament' }); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['abonament']); assert.equal(r.gata, undefined);
  assert.match(r.eroare.mesaj, /^Abonamentul e plin până (mâine )?la 4:00, iar plata e pusă doar pe abonament\./); assert.ok(!/hit your|limit/i.test(r.eroare.mesaj));
  SDK.apeluri = []; r = await cer(MARE, { stare: { creditApi: 0.4 } }); assert.deepEqual(SDK.apeluri, []); assert.match(r.eroare.mesaj, /Abonamentul e plin până (mâine )?la 4:00, iar creditul plătit e la plafon/);
  r = await cer(MARE, { stare: { api: false, creditApi: 0 } }); assert.match(r.eroare.mesaj, /nu e pusă nicio cheie API/);
  SDK.apeluri = []; r = await cer(MARE, { plata: 'api' }); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['api']); assert.equal(r.decizie.dece, 'ai ales doar creditul plătit');
  const d = { nivel: 5, model: 'Fable 5.2', effort: 'high', portofel: 'abonament', motiv: 'lucrare lungă' }, cont = { api: true, creditApi: 40, abonament: true };
  assert.match(A.laPlanPlin({ ...d, doarAbonament: true }, cont, 'automat', 'Abonamentul e plin până la 4:00', 'Gmail').eroare, /Gmail merge doar cu abonamentul/);
  assert.equal(A.laPlanPlin({ ...d, nivel: 6, effort: 'max' }, cont).d.effort, 'high'); assert.equal(A.laPlanPlin({ ...d, motiv: 'ai cerut tu modelul' }, cont).d.model, 'Fable 5.2'); assert.equal(A.laPlanPlin({ ...d, nivel: 3, model: 'Opus 5.5', effort: 'medium' }, cont).d.effort, 'medium');
});
test('limita cheii API nu e luată drept abonament plin', async () => {
  curat(); SDK.joaca = () => [{ type: 'assistant', error: 'rate_limit', message: { content: [] } }, { type: 'result', subtype: 'error_during_execution', is_error: true, total_cost_usd: 0 }];
  const r = await cer('cât e un an-lumină în kilometri?', { plata: 'api' }); assert.match(r.eroare.mesaj, /Cheia API a atins limita de cereri/); assert.equal(P.planPlin(), null);
});

/* ---------- 3. Un nume de model pomenit nu e o cerere de a-l folosi ---------- */
const INTREBARI = ['Si Fable cati parametri are?', 'Cati parametri are Fable si Opus?', 'Cati parametri are Fable si Opus? Foloseste din cei 100$ API ca sa raspunzi', 'Pai foloseste credite ca sa imi spui cati parametri are Fable si Opus'];
test('routerul: întrebările scurte care doar pomenesc Fable și Opus nu urcă la nivelul 5', () => {
  for (const t of INTREBARI) { const d = ruteaza(t, { api: true, creditApi: 99 }); assert.equal(d.nivel, 1, t); assert.equal(d.model, 'Haiku 5.5', t); assert.equal(d.portofel, 'api', t); assert.notEqual(d.motiv, 'ai cerut tu modelul', t); assert.ok(d.sigur, t); }
  for (const t of ['Câți parametri are modelul Fable?', 'ce diferență e între opus și sonnet', 'spune-mi despre haiku-urile japoneze', 'Fable e mai bun decât Opus la montaj?']) assert.notEqual(ruteaza(t).motiv, 'ai cerut tu modelul', t);
  // Cererile adevărate rămân cereri.
  for (const [t, nivel] of [['scrie un rezumat cu fable max', 6], ['folosește fable pentru asta', 5], ['fă asta pe opus', 3], ['opus xhigh: verifică textul', 4], ['răspunde cu sonnet', 2], ['treci pe haiku', 1], ['Fable', 5], ['deschide setările pe telefon cu sonnet', 2]]) { const d = ruteaza(t); assert.equal(d.nivel, nivel, t); assert.equal(d.motiv, 'ai cerut tu modelul', t); }
});
test('judecătorul află că un nume de model nu ridică nivelul, iar hotărârea lui nu mai e răsturnată de numele pomenit', async () => {
  curat(); SDK.judecata = { nivel: 1, agent: 'niciunul' };
  const r = await cer('Fable e mai bun decât Opus la montaj?'); assert.equal(r.decizie.nivel, 1); assert.equal(SDK.apeluri[0].model, 'claude-haiku-5-5'); assert.equal(SDK.apeluri[0].portofel, 'api');
  assert.match(readFileSync(join(AICI, '..', 'creier.mjs'), 'utf8'), /Un nume de model pomenit în cerere[^`]*nu ridică nivelul/);
});
test('cu abonamentul plin, cele patru întrebări din istoric primesc răspuns din creditul plătit, cu Haiku', async () => {
  curat(); writeFileSync(PLAN, JSON.stringify({ plin: { pana: Date.now() + 3 * 3600_000, stiut: true, fel: 'five_hour' } })); SDK.joaca = abonamentPlin();
  for (const t of INTREBARI) { SDK.apeluri = []; const r = await cer(t); assert.equal(r.eroare, undefined, t); assert.equal(r.gata.raspuns, 'Răspuns din credit.', t); assert.deepEqual(SDK.apeluri.map((a) => [a.portofel, a.model]), [['api', 'claude-haiku-5-5']], t); }
});

/* ---------- 4. Plata cerută cu vorba și unealta `plata` ---------- */
test('„folosește creditul”, „din cei 100$”, „treci pe credit”, „pe abonament” sunt înțelese; întrebările despre bani nu sunt comenzi', () => {
  const c = A.cerePlata;
  assert.deepEqual(c(INTREBARI[2]), { plata: 'api', permanent: false, doar: false }); assert.deepEqual(c(INTREBARI[3]), { plata: 'api', permanent: false, doar: false });
  assert.deepEqual(c('treci pe credit'), { plata: 'api', permanent: false, doar: true }); assert.deepEqual(c('Jarvis, treci pe abonament.'), { plata: 'abonament', permanent: false, doar: true });
  assert.deepEqual(c('folosește creditul plătit de acum înainte'), { plata: 'api', permanent: true, doar: true }); assert.deepEqual(c('de acum răspunde mereu pe abonament la ce te întreb despre montaj'), { plata: 'abonament', permanent: true, doar: false });
  assert.equal(c('răspunde din cei 100 de dolari: ce e un LUT').plata, 'api'); assert.equal(c('fă montajul, pe abonament').plata, 'abonament'); assert.equal(c('plătește din creditul plătit și scrie-mi un email').plata, 'api');
  for (const t of ['cât mai am din credit?', 'cât am cheltuit pe abonament', 'scrie o ofertă pentru un credit ipotecar', 'cât costă Netflix pe abonament', INTREBARI[0], INTREBARI[1], 'cum e vremea mâine']) assert.equal(c(t), null, t);
});
test('„folosește credite ca să…” plătește cererea din credit chiar dacă plata e pe „doar abonament”, fără să schimbe setarea', async () => {
  curat(); puneSetari({ plata: 'abonament' });
  const r = await cer(INTREBARI[3]); assert.deepEqual(SDK.apeluri.map((a) => [a.portofel, a.model]), [['api', 'claude-haiku-5-5']]); assert.equal(r.decizie.dece, 'ai cerut tu creditul plătit'); assert.equal(r.intrebari.length, 0); assert.equal(setari().plata, 'abonament');
  SDK.apeluri = []; puneSetari({ plata: 'api' }); const r2 = await cer('explică-mi pe scurt ce e un LUT, pe abonament'); assert.deepEqual(SDK.apeluri.map((a) => a.portofel), ['abonament']); assert.equal(r2.decizie.dece, 'ai cerut tu abonamentul'); assert.equal(setari().plata, 'api');
  SDK.apeluri = []; puneSetari({ plata: 'automat' }); const r3 = await cer(INTREBARI[3], { stare: { api: false, creditApi: 0 } }); assert.equal(SDK.apeluri[0].portofel, 'abonament', 'fără cheie API nu are pe ce trece'); assert.ok(r3.gata);
});
test('„treci pe credit” schimbă plata pentru totdeauna doar după cardul de acord, fără niciun model', async () => {
  curat();
  let r = await cer('treci pe credit', { acord: false }); assert.deepEqual(r.intrebari, [{ u: 'plata', titlu: 'Schimb plata pe Credit plătit?', detalii: P.intrebarePlata('api').text }]);
  assert.equal(setari().plata, 'automat'); assert.equal(r.gata.raspuns, 'Bine, plata rămâne pe Automat.'); assert.equal(r.decizie.nivel, 0); assert.deepEqual(SDK.apeluri, []);
  r = await cer('Jarvis, treci pe credit'); assert.equal(setari().plata, 'api'); assert.match(r.gata.raspuns, /^Gata, de acum plata e pe Credit plătit\. Mai ai cam 50\.00 \$/); assert.ok(r.ev.some((e) => e.tip === 'setari' && e.setari.plata === 'api'), 'ecranele află'); assert.deepEqual(SDK.apeluri, []);
  r = await cer('treci pe abonament'); assert.equal(setari().plata, 'abonament'); assert.equal(r.gata.raspuns, 'Gata, de acum plata e pe Abonament.');
  r = await cer('treci pe credit', { stare: { api: false, creditApi: 0 } }); assert.match(r.gata.raspuns, /Nu e pusă nicio cheie API/); assert.equal(r.intrebari.length, 0); assert.equal(setari().plata, 'abonament');
  // Cu o cerere lângă: după „da” rămâne așa și cererea rulează pe portofelul nou; după „nu” doar cererea asta.
  curat(); r = await cer('de acum folosește mereu creditul plătit și spune-mi ce e un LUT'); assert.equal(r.intrebari.length, 1); assert.equal(setari().plata, 'api'); assert.equal(SDK.apeluri[0].portofel, 'api');
});
const MCP = async (env, mesaje) => {
  const p = spawn(process.execPath, [join(AICI, '..', 'unelte-mcp.mjs')], { env: { ...process.env, JARVIS_DATE: D, ...env }, stdio: ['pipe', 'pipe', 'inherit'] }); let iesire = '';
  p.stdout.on('data', (b) => (iesire += b)); for (const m of mesaje) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  for (let i = 0; i < 200 && iesire.split('\n').filter(Boolean).length < mesaje.length; i++) await pauza(50);
  p.kill(); return iesire.split('\n').filter(Boolean).map((l) => JSON.parse(l));
};
const apel = (id, name, args) => ({ id, method: 'tools/call', params: { name, arguments: args } });
test('unealta `plata` ajunge la Claude, la ChatGPT și la modelul local; citește contorul, plafonul, abonamentul și spune unde se vede soldul adevărat', async () => {
  curat(); writeFileSync(join(D, 'consum.json'), JSON.stringify({ ciclu: P.ciclu(1), dolari: 12.345, cautari: 3 }));
  writeFileSync(PLAN, JSON.stringify({ limite: { five_hour: 43.2, seven_day: 12 }, limiteLa: Date.now() }));
  for (const n of ['plata', 'despre_mine']) assert.ok(unelte().some((u) => u.nume === n), n + ' e în lista comună');
  assert.ok(readFileSync(join(AICI, '..', 'creier.mjs'), 'utf8').includes("...unelte([], conv, rezumate"), 'modelul local primește lista comună');
  const [lista, citit, pus, permanent] = await MCP({ JARVIS_STARE: JSON.stringify({ abonament: true, api: true }) }, [{ id: 1, method: 'tools/list' }, apel(2, 'plata', { actiune: 'citeste' }), apel(3, 'plata', { actiune: 'pune', plata: 'api' }), apel(4, 'plata', { actiune: 'pune', plata: 'abonament', permanent: true })]);
  assert.ok(['plata', 'despre_mine'].every((n) => lista.result.tools.some((u) => u.name === n)));
  const t = citit.result.content[0].text; assert.match(t, /Plata: Automat\./); assert.match(t, /cheltuit luna asta 12\.35 \$ din plafonul de 100 \$; rămân cam 87\.66 \$/); assert.match(t, /Căutări pe web plătite din credit luna asta: 3/);
  assert.match(t, /Claude Console, la Billing/); assert.match(t, /fereastra de 5 ore 43%, săptămâna 12%/);
  assert.match(pus.result.content[0].text, /timp de 30 de minute plata e pe Credit plătit/); assert.equal(P.plataTemporara(), 'api');
  assert.match(permanent.result.content[0].text, /Nu am schimbat nimic: pentru o schimbare care rămâne e nevoie de acordul lui/); assert.equal(setari().plata, 'automat', 'procesul de unelte nu schimbă singur setarea');
  // Cele 30 de minute: cererea următoare merge pe credit; o setare schimbată între timp le anulează.
  SDK.apeluri = []; const r = await cer(MARE); assert.equal(SDK.apeluri[0].portofel, 'api'); assert.match(r.decizie.dece, /ai cerut tu creditul plătit, pentru puțin timp/);
  puneSetari({ plata: 'abonament' }); assert.equal(P.plataTemporara(), null); puneSetari({ plata: 'automat' });
  writeFileSync(PLAN, JSON.stringify({ plin: { pana: new Date().setHours(23, 59, 0, 0) + 4 * 3600_000 + 60_000, stiut: true } })); assert.match(P.desprePlata(), /Abonamentul e plin până (mâine )?la 4:00\. Până atunci, pe Automat, cererile merg pe creditul plătit\./);
});
test('schimbarea pentru totdeauna cerută de model prin unealtă: Claude primește mereu cardul de acord, iar setarea o scrie aplicația', async () => {
  curat(); const intrebari = [], ev = [], intrare = { actiune: 'pune', plata: 'api', permanent: true }; let raspuns = 'deny';
  // Paznicul uneltei (PreToolUse) cere el cardul, deci întreabă și pe Autonom, și când uneltele lui Jarvis sunt aprobate din oficiu.
  const optiuni = (cereAcord) => creier.optiuniClaude({ model: 'Sonnet 5.5', effort: 'medium', nivel: 2, agent: null }, { autonom: true, env: {}, opreste: new AbortController(), cereAcord, emite: (e) => ev.push(e) });
  const paznic = (o) => { const m = o.hooks.PreToolUse.find((h) => h.matcher === 'mcp__jarvis__plata'); assert.ok(m.timeout >= 600, 'are timp să aștepte omul'); return m.hooks[0]; };
  const carlig = paznic(optiuni(async (u, i, x) => { intrebari.push([u, x.intrebare, i.text]); return { behavior: raspuns }; }));
  assert.deepEqual(await carlig({ tool_input: { actiune: 'citeste' } }), {}); assert.deepEqual(await carlig({ tool_input: { actiune: 'pune', plata: 'api' } }), {}); assert.equal(intrebari.length, 0);
  assert.equal((await carlig({ tool_input: intrare })).hookSpecificOutput.permissionDecision, 'deny'); assert.equal(setari().plata, 'automat'); assert.deepEqual(intrebari[0], ['mcp__jarvis__plata', 'Schimb plata pe Credit plătit?', P.intrebarePlata('api').text]);
  assert.match((await MCP({}, [apel(1, 'plata', intrare)]))[0].result.content[0].text, /^Nu am schimbat nimic/);
  raspuns = 'allow'; assert.equal((await carlig({ tool_input: intrare })).hookSpecificOutput.permissionDecision, 'allow'); assert.equal(setari().plata, 'api'); assert.equal(ev.at(-1).tip, 'setari');
  assert.match((await MCP({}, [apel(1, 'plata', intrare)]))[0].result.content[0].text, /^Gata: plata rămâne pe Credit plătit/);
  assert.equal((await paznic(optiuni(undefined))({ tool_input: { ...intrare, plata: 'abonament' } })).hookSpecificOutput.permissionDecision, 'deny', 'fără cum să întrebe, nu schimbă'); assert.equal(setari().plata, 'api');
  // Modelul local: aceeași unealtă întreabă chiar și pe Autonom.
  const u = unelte().find((x) => x.nume === 'plata'); assert.equal(u.acordMereu({ actiune: 'pune', plata: 'abonament', permanent: true }).intrebare, 'Schimb plata pe Abonament?'); assert.equal(u.acordMereu({ actiune: 'pune', plata: 'api' }), null); assert.equal(u.acordMereu({ actiune: 'citeste' }), null);
  assert.match(u.ruleaza({ actiune: 'pune', plata: 'abonament', permanent: true }, { emite: (e) => ev.push(e) }), /^Gata/); assert.equal(setari().plata, 'abonament');
});

/* ---------- 5. Ce știe despre el și eticheta de sub răspuns ---------- */
test('„despre tine”: versiunea, motorul, modul, cine răspunde acum, ultimul răspuns, internetul, modelul local și telefonul sunt în instrucțiuni și în unealta despre_mine', async () => {
  curat(); writeFileSync(join(D, 'istoric.jsonl'), JSON.stringify({ id: 'a', la: new Date().toISOString(), cerere: 'salut', raspuns: 'Salut!', model: 'Haiku 5.5', portofel: 'api', cost: 0.0007 }) + '\n' + JSON.stringify({ id: 'b', la: new Date().toISOString(), cerere: '', raspuns: 'Anunț.', anunt: true }) + '\n');
  creier.leagaTelefonul({ stare: () => ({ viu: true, la: Date.now(), model: 'Pixel de probă', acces: { ecran: true, notificari: true } }), port: () => 4791, cheie: 'c' });
  SDK.joaca = () => bine('Sunt Jarvis.'); await cer('ce versiune ești și cu ce model ai răspuns ultima dată?');
  const o = SDK.apeluri[0].options, prompt = typeof o.systemPrompt === 'string' ? o.systemPrompt : o.systemPrompt.append;
  assert.match(prompt, /Despre tine, acum\.[^\n]*nu spui că nu ai o unealtă/); assert.match(prompt, /Jarvis 2\.1\.1\. Motor: Claude\. Unde rulează: Automat\. Plata: Automat\./);
  assert.match(prompt, /Cererea de acum: (Haiku|Sonnet) 5\.5 · credit plătit\./); assert.match(prompt, /Ultimul răspuns dat: Haiku 5\.5 · credit plătit · \$0\.0007\./);
  assert.match(prompt, /Internet: da\. Model local: nu e disponibil\./); assert.match(prompt, /Telefon: aplicația Jarvis e conectată \(Pixel de probă\)/); assert.match(prompt, /Credit plătit, după contorul aplicației/);
  // Procesul de unelte primește aceeași stare.
  const stare = JSON.parse(o.mcpServers.jarvis.env.JARVIS_STARE); assert.equal(stare.online, true); assert.equal(stare.telefon, 'Pixel de probă'); assert.match(stare.acum, /credit plătit/);
  const [r] = await MCP({ JARVIS_STARE: o.mcpServers.jarvis.env.JARVIS_STARE }, [apel(1, 'despre_mine', {})]), t = r.result.content[0].text;
  assert.match(t, /Jarvis 2\.1\.1\. Motor: Claude/); assert.match(t, /Ultimul răspuns dat: Haiku 5\.5 · credit plătit/); assert.match(t, /Telefon: aplicația Jarvis e conectată/); assert.match(t, /Claude Console, la Billing/);
  creier.leagaTelefonul(null);
});
test('sub fiecare răspuns: modelul, portofelul și costul', async () => {
  assert.equal(P.eticheta({ model: 'Haiku 5.5', portofel: 'api', cost: 0.0007 }), 'Haiku 5.5 · credit plătit · $0.0007'); assert.equal(P.eticheta({ model: 'Opus 5.5', portofel: 'abonament', cost: 0 }), 'Opus 5.5 · abonament');
  assert.equal(P.eticheta({ model: 'Local', modelLocal: 'gemma3:4b', portofel: 'gratuit' }), 'Local (gemma3:4b) · fără cost'); assert.equal(P.eticheta({ model: 'Opus 5.5', portofel: 'api', cost: 1.234 }), 'Opus 5.5 · credit plătit · $1.23'); assert.equal(P.eticheta({}), '');
  // Sesiunea trimite costul ecranelor, pe loc și din istoric.
  writeFileSync(join(D, 'istoric.jsonl'), JSON.stringify({ id: 'a', la: new Date().toISOString(), cerere: 'salut', raspuns: 'Salut!', model: 'Haiku 5.5', portofel: 'api', cost: 0.0007 }) + '\n'); await pauza(20);
  const x = S.istoric().at(-1); assert.equal(x.cost, 0.0007); assert.equal(x.portofel, 'api'); assert.equal(x.model, 'Haiku 5.5');
  const app = readFileSync(join(AICI, '..', 'web', 'app.mjs'), 'utf8'), ses = readFileSync(join(AICI, '..', 'sesiune.mjs'), 'utf8');
  assert.match(ses, /tip: 'gata', raspuns: scurt\(raspuns, RASPUNS\), cost \}/); assert.match(app, /h\('p', 'sursa', s\)/); assert.match(app, /T\('sursa\.' \+ m\.portofel\)/); assert.match(app, /x\.raspuns, x\.eroare, x\)/);
  assert.match(readFileSync(join(AICI, '..', 'web', 'stil.css'), 'utf8'), /\.tura \.sursa \{[^}]*font-size: 12px/);
});

/* ---------- 6. Căutarea pe web în conversația principală ---------- */
test('Jarvis are căutare pe web la orice nivel, iar căutările plătite din credit intră în contor', async () => {
  curat(); rmSync(join(D, 'consum.json'), { force: true });
  const mic = creier.optiuniClaude({ model: 'Haiku 5.5', effort: 'low', nivel: 1, agent: null }, { env: {}, opreste: new AbortController() });
  assert.ok(['WebSearch', 'WebFetch'].every((u) => mic.tools.includes(u))); assert.ok(mic.allowedTools.includes('WebSearch')); assert.ok(!mic.allowedTools.includes('WebFetch'), 'deschiderea unei pagini cere în continuare acordul'); assert.match(mic.systemPrompt, /Ai căutare pe internet \(WebSearch\)/);
  const mare = creier.optiuniClaude({ model: 'Opus 5.5', effort: 'medium', nivel: 3, agent: null }, { env: {}, opreste: new AbortController() }); assert.equal(mare.tools, undefined); assert.match(mare.systemPrompt.append, /Ai căutare pe internet/);
  assert.match(readFileSync(join(AICI, '..', 'creier.mjs'), 'utf8'), /webSearchMode: 'live'[\s\S]*Ai căutare pe internet: pentru fapte recente/, 'ChatGPT caută cu căutarea lui');
  SDK.joaca = () => [{ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'WebSearch', input: { query: 'x' } }] } }, ...bine('Am căutat.', { total_cost_usd: 0.031, modelUsage: { 'claude-haiku-5-5': { webSearchRequests: 2, costUSD: 0.031 } } })];
  const r = await cer('Câți parametri are Fable?'); assert.equal(r.gata.raspuns, 'Am căutat.'); assert.equal(r.gata.cost, 0.031); assert.ok(r.ev.some((e) => e.tip === 'unealta' && e.nume === 'WebSearch'));
  const k = JSON.parse(readFileSync(join(D, 'consum.json'), 'utf8')); assert.equal(k.cautari, 2); assert.ok(Math.abs(k.dolari - 0.031) < 1e-9); assert.match(P.desprePlata(), /Căutări pe web plătite din credit luna asta: 2/);
  // Pe abonament nu se numără nimic în contorul creditului.
  SDK.joaca = () => bine('Gata.', { modelUsage: { x: { webSearchRequests: 5 } } }); await cer(MARE); assert.equal(JSON.parse(readFileSync(join(D, 'consum.json'), 'utf8')).cautari, 2);
});
test('fără internet, o cerere care are nevoie de căutare rămâne păstrată, ca în 1.5.0', async () => {
  const R = await import('../retea.mjs'); R.iaCoada(); curat(); const ev = [];
  await creier.ruleaza('caută pe internet câți parametri are Fable', { emite: (e) => ev.push(e), cereAcord: async () => ({ behavior: 'allow' }), opreste: new AbortController(), testMediu: {}, fortat: { online: false, local: { disponibil: false, model: '', motiv: '' }, setari: { mod: 'automat' } } });
  assert.match(ev.find((e) => e.tip === 'gata').raspuns, /Am păstrat cererea/); assert.equal(R.coada().length, 1); assert.deepEqual(SDK.apeluri, []);
});

/* ---------- Pachetul ---------- */
test('versiunea 2.1.1; plata.mjs e în lista de construire și nu aduce nimic personal', () => {
  assert.equal(JSON.parse(readFileSync(join(AICI, '..', 'package.json'), 'utf8')).version, '2.1.1'); assert.equal(P.VERSIUNE, '2.1.1');
  assert.match(readFileSync(join(AICI, '..', '..', 'construire', 'construieste.mjs'), 'utf8'), /'plata\.mjs'/);
  assert.ok(!/sk-ant-|@gmail|Users\\\\[a-z]/i.test(readFileSync(join(AICI, '..', 'plata.mjs'), 'utf8')));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

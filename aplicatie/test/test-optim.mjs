// Versiunea 1.8: optimizările de cost și viteză. Promptul de sistem stabil, judecătorul direct la API, nivelul 2 suplu, modelul pe trepte,
// procesul pornit dinainte, uneltele pe grupe, vocea de la prima frază și Piper întâi. SDK-ul Claude e un dublu: nimic nu pleacă în internet și nimic nu costă.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), D = mkdtempSync(join(tmpdir(), 'jarvis-optim-')); process.env.JARVIS_DATE = D; process.env.JARVIS_NET_URL = 'http://127.0.0.1:9/';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true, plafonLunar: 100 }));
// Dublul SDK-ului: are și granița de cache și `startup()`, ca SDK-ul adevărat; joacă scenariul din globalThis.__sdk și ține minte cu ce a fost chemat.
mkdirSync(join(D, 'motoare', 'claude'), { recursive: true });
writeFileSync(join(D, 'motoare', 'claude', 'incarca.mjs'), `export const SYSTEM_PROMPT_DYNAMIC_BOUNDARY = '__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__';
const joaca = (prompt, options, cald) => { const S = globalThis.__sdk; return (async function* () {
  if (options.outputFormat) { S.judecati.push({ prompt, options }); yield { type: 'result', subtype: 'success', is_error: false, structured_output: S.judecata ?? null, total_cost_usd: 0 }; return; }
  const apel = { prompt, model: options.model, effort: options.effort, portofel: options.maxBudgetUsd ? 'api' : 'abonament', options, cald }; S.apeluri.push(apel);
  for (const m of await S.joaca(apel)) { if (m instanceof Error) throw m; yield m; }
})(); };
export function query({ prompt, options }) { return joaca(prompt, options, false); }
export async function startup({ options }) { const S = globalThis.__sdk; if (S.faraStartup) throw new Error('nu pornește'); const w = { options, inchis: false, folosit: false, query(prompt) { w.folosit = true; return joaca(prompt, options, true); }, close() { w.inchis = true; } }; S.calde.push(w); return w; }\n`);
const SDK = (globalThis.__sdk = { apeluri: [], judecati: [], calde: [], judecata: null, faraStartup: false, joaca: () => [] });
const bine = (text = 'Gata.', alt = {}) => [{ type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.0007, ...alt }];

const creier = await import('../creier.mjs'), { puneSetari } = await import('../setari.mjs');
const citeste = (...f) => readFileSync(join(AICI, '..', ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]), pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const curat = () => { rmSync(join(D, 'plan.json'), { force: true }); SDK.apeluri = []; SDK.judecati = []; SDK.calde = []; SDK.judecata = null; SDK.faraStartup = false; SDK.joaca = () => bine(); puneSetari({ plata: 'automat' }); };
/** Rulează o cerere ca în aplicație, cu internet și fără model local. */
async function cer(text, { plata, stare, lucrare = 'L' + (++nrCereri), autonom = false } = {}) {
  const ev = [];
  await creier.ruleaza(text, { autonom, lucrare, emite: (e) => ev.push(e), cereAcord: async () => ({ behavior: 'allow' }), opreste: new AbortController(), testMediu: {}, fortat: { online: true, local: { disponibil: false, model: '', motiv: '' }, ...(plata ? { setari: { plata } } : {}), ...(stare ? { stare } : {}) } });
  return { ev, decizie: ev.filter((e) => e.tip === 'decizie').at(-1), gata: ev.find((e) => e.tip === 'gata'), eroare: ev.find((e) => e.tip === 'eroare') };
}
let nrCereri = 0;
const MIC = { model: 'Haiku 5.5', effort: 'low', nivel: 1, agent: null }, MARE = { model: 'Opus 5.5', effort: 'medium', nivel: 3, agent: null };
const optiuni = (d, alt = {}) => creier.optiuniClaude(d, { env: {}, opreste: new AbortController(), ...alt });

/* ---------- 1. Promptul de sistem stabil ---------- */
test('promptul de sistem: partea stabilă e aceeași, literă cu literă, când se schimbă cheltuiala și istoricul; partea schimbătoare vine după granița de cache', async () => {
  curat(); creier.puneGranita('__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__');
  writeFileSync(join(D, 'consum.json'), JSON.stringify({ ciclu: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('sv-SE'), dolari: 1.25 }));
  writeFileSync(join(D, 'istoric.jsonl'), JSON.stringify({ id: 'a', la: new Date().toISOString(), cerere: 'salut', raspuns: 'Salut!', model: 'Haiku 5.5', portofel: 'api', cost: 0.0007 }) + '\n');
  const unu = optiuni(MIC).systemPrompt, mareUnu = optiuni(MARE).systemPrompt;
  writeFileSync(join(D, 'consum.json'), JSON.stringify({ ciclu: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('sv-SE'), dolari: 7.5 }));
  writeFileSync(join(D, 'istoric.jsonl'), JSON.stringify({ id: 'b', la: new Date().toISOString(), cerere: 'analizează', raspuns: 'Gata.', model: 'Opus 5.5', portofel: 'abonament', cost: 0 }) + '\n');
  const doi = optiuni(MIC).systemPrompt, mareDoi = optiuni(MARE).systemPrompt;
  assert.ok(Array.isArray(unu) && unu.length === 3 && unu[1] === '__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__', 'nivelul 1: [stabil, graniță, schimbător]');
  assert.equal(unu[0], doi[0], 'partea stabilă nu s-a schimbat'); assert.notEqual(unu[2], doi[2]);
  assert.doesNotMatch(unu[0], /Ultimul răspuns dat|cheltuit luna asta|Cererea de acum/); assert.match(unu[0], /Despre tine, acum\.[^\n]*nu spui că nu ai o unealtă/); assert.match(unu[0], /Ai căutare pe internet \(WebSearch\)/);
  assert.match(unu[2], /^Despre tine, acum:\nJarvis \d+\.\d+\.\d+\. Motor: Claude/); assert.match(unu[2], /Ultimul răspuns dat: Haiku 5\.5 · credit plătit · \$0\.0007\./); assert.match(unu[2], /cheltuit luna asta 1\.25 \$/); assert.match(doi[2], /cheltuit luna asta 7\.50 \$/); assert.match(doi[2], /Ultimul răspuns dat: Opus 5\.5 · abonament\./);
  // De la nivelul 3 în sus (presetul Claude Code): doar partea stabilă în `append`; partea schimbătoare pleacă în mesaj.
  assert.equal(mareUnu.append, mareDoi.append); assert.doesNotMatch(mareUnu.append, /Ultimul răspuns dat|cheltuit luna asta/);
  SDK.joaca = () => bine(); await cer('analizează planul de filmare și spune-mi riscurile');
  const apel = SDK.apeluri.at(-1); assert.equal(apel.options.systemPrompt.preset, 'claude_code'); assert.doesNotMatch(apel.options.systemPrompt.append, /cheltuit luna asta/);
  assert.match(apel.prompt, /<despre_tine_acum>\nDespre tine, acum:\nJarvis [\s\S]*cheltuit luna asta 7\.50 \$[\s\S]*<\/despre_tine_acum>[\s\S]*Cererea utilizatorului: analizează/);
  // La nivelul 1 mesajul nu o mai repetă.
  SDK.apeluri = []; await cer('salut'); assert.doesNotMatch(SDK.apeluri[0].prompt, /despre_tine_acum/); assert.equal(SDK.apeluri[0].options.systemPrompt[1], '__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__');
  // Un motor vechi, fără graniță: promptul rămâne un singur text, cu tot ce trebuie în el.
  creier.puneGranita(undefined); const vechi = optiuni(MIC).systemPrompt; assert.equal(typeof vechi, 'string'); assert.match(vechi, /Ultimul răspuns dat/); creier.puneGranita('__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__');
});

/* ---------- 2. Judecătorul direct la API ---------- */
test('judecătorul direct: un singur apel scurt, fără gândire; răspunsul e verificat, costul vine din tokeni, iar orice abatere lasă decizia regulilor', async () => {
  curat(); const cereri = [], d = { nivel: 2, agent: null, sigur: false, motiv: 'neclar din reguli, decide Haiku' }, ale = [{ id: 'vreme', nume: 'Vreme' }, { id: 'windows', nume: 'Windows' }];
  const raspunde = (text, stare = 200) => async (u, o) => { cereri.push({ u, o, corp: JSON.parse(o.body) }); return { ok: stare === 200, status: stare, json: async () => ({ content: [{ type: 'text', text }], usage: { input_tokens: 400, output_tokens: 20 } }) }; };
  const j = await creier.judecaDirect('cum e vremea mâine la Cluj și ce să iau cu mine', d, { cheie: 'sk-ant-proba', ale, cere: raspunde('{"nivel": 1, "agent": "vreme"}') });
  assert.equal(j.nivel, 1); assert.equal(j.model, 'Haiku 5.5'); assert.equal(j.agent, 'vreme'); assert.equal(j.sigur, true); assert.match(j.motiv, /a decis Haiku/);
  assert.ok(Math.abs(j.cost - (400 * 0.10 + 20 * 0.50) / 1e6) < 1e-12, 'costul se socotește din tokeni');
  const { u, o, corp } = cereri[0]; assert.equal(u, 'https://api.anthropic.com/v1/messages'); assert.equal(o.headers['x-api-key'], 'sk-ant-proba'); assert.ok(o.signal instanceof AbortSignal, 'are limită de timp');
  assert.equal(corp.model, 'claude-haiku-5-5'); assert.deepEqual(corp.thinking, { type: 'disabled' }); assert.ok(corp.max_tokens <= 60); assert.equal(corp.tools, undefined); assert.match(corp.system, /Agenți: vreme \(Vreme\), windows \(Windows\)/); assert.match(corp.system, /Răspunzi doar cu JSON/);
  assert.equal(corp.temperature, undefined, 'fără parametri de eșantionare: modelele noi îi resping');
  // Agentul ales de reguli rămâne; „niciunul” înseamnă fără agent; JSON-ul poate veni cu text în jur.
  assert.equal((await creier.judecaDirect('x', { ...d, agent: 'windows' }, { cheie: 'k', ale, cere: raspunde('{"nivel": 3, "agent": "vreme"}') })).agent, 'windows');
  const fara = await creier.judecaDirect('x', d, { cheie: 'k', ale, cere: raspunde('Iată: {"nivel": 4, "agent": "niciunul"}') }); assert.equal(fara.agent, null); assert.equal(fara.model, 'Opus 5.5'); assert.equal(fara.effort, 'xhigh');
  // Nivel în afara scării, agent necunoscut, text fără JSON, eroare de la API, fără cheie: aruncă, iar `ruleaza` rămâne la reguli.
  for (const rau of ['{"nivel": 6, "agent": "niciunul"}', '{"nivel": 0, "agent": "niciunul"}', '{"nivel": "2", "agent": "niciunul"}', '{"nivel": 2, "agent": "gmail"}', 'Nivelul 2.', ''])
    await assert.rejects(creier.judecaDirect('x', d, { cheie: 'k', ale, cere: raspunde(rau) }), (e) => e.cost > 0, rau);
  await assert.rejects(creier.judecaDirect('x', d, { cheie: 'k', ale, cere: raspunde('{"nivel": 1, "agent": "niciunul"}', 529) }), /529/);
  await assert.rejects(creier.judecaDirect('x', d, { cheie: null, ale, cere: raspunde('{}') }), /fără cheie/);
  await assert.rejects(creier.judecaDirect('x', d, { cheie: 'k', ale, cere: async () => { throw new Error('fetch failed'); } }), /fetch failed/);
  // Pe abonament (și la teste) judecata trece tot prin SDK, cu același text de sistem.
  SDK.judecata = { nivel: 1, agent: 'niciunul' }; const r = await cer("hmm, mă gândeam la ceva frumos pentru diseară, poate");
  assert.equal(SDK.judecati.length, 1); assert.match(SDK.judecati[0].options.systemPrompt, /Alegi cel mai ieftin nivel/); assert.equal(r.decizie.nivel, 1); assert.match(r.decizie.motiv, /a decis Haiku/);
  assert.match(citeste('creier.mjs'), /p === 'api' && !testMediu \? await judecaDirect\(/, 'din credit, judecata e apelul direct');
});

/* ---------- 3. Nivelul 2 suplu ---------- */
test('nivelul 2 e suplu: promptul propriu cu graniță și opt unelte de bază, fără presetul Claude Code; de la nivelul 3 rămâne presetul', async () => {
  curat(); creier.puneGranita('__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__');
  const doi = optiuni({ model: 'Sonnet 5.5', effort: 'medium', nivel: 2, agent: null }), unu = optiuni(MIC), trei = optiuni(MARE);
  assert.deepEqual(doi.tools, ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'WebSearch', 'WebFetch', 'PowerShell']); assert.deepEqual(doi.settingSources, []);
  assert.ok(Array.isArray(doi.systemPrompt) && doi.systemPrompt[1] === '__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__'); assert.match(doi.systemPrompt[0], /^Ești Jarvis/); assert.match(doi.systemPrompt[0], /Ai căutare pe internet/);
  assert.doesNotMatch(doi.systemPrompt[0], /Răspunzi în 1-3 propoziții\.$/, 'la nivelul 2 răspunsul poate fi mai lung'); assert.match(unu.systemPrompt[0], /Răspunzi în 1-3 propoziții\.$/);
  // Scrisul, comenzile și paginile deschise cer în continuare acordul: doar cititul e aprobat din oficiu.
  for (const u of ['Write', 'Edit', 'PowerShell', 'WebFetch']) assert.ok(!doi.allowedTools.includes(u), u); assert.ok(doi.hooks.PreToolUse.some((h) => h.matcher === 'Bash|PowerShell'), 'paznicul aplicațiilor blocate rămâne');
  assert.equal(trei.systemPrompt.preset, 'claude_code'); assert.equal(trei.tools, undefined);
  SDK.joaca = () => bine('Un rezumat.'); const r = await cer('rezumă în două rânduri de ce cerul e albastru'); assert.equal(r.decizie.nivel, 2); assert.equal(r.decizie.model, 'Sonnet 5.5');
  const o = SDK.apeluri[0].options; assert.equal(o.tools.length, 8); assert.ok(Array.isArray(o.systemPrompt)); assert.doesNotMatch(SDK.apeluri[0].prompt, /despre_tine_acum/);
});

/* ---------- 4. Modelul pe trepte ---------- */
test('modelul pe trepte: memoria pe Haiku cu efort mediu; nivelul 3 din credit pe Sonnet, dar nu când a cerut el modelul, la agenți, pe ecran sau pe abonament', async () => {
  curat(); const { ruteaza } = await import('../web/router.mjs'), { treaptaDinCredit, CERUT_MODELUL } = await import('../alegeri.mjs');
  const m = ruteaza('unde am rămas cu filmarea de la mare?', {}); assert.equal(m.nivel, 1); assert.equal(m.model, 'Haiku 5.5'); assert.equal(m.effort, 'medium'); assert.match(m.motiv, /caută în ce știe/);
  assert.equal(ruteaza('salut', {}).effort, 'low', 'restul nivelului 1 rămâne pe efort mic');
  const d3 = { model: 'Opus 5.5', effort: 'medium', treapta: 3, nivel: 3, portofel: 'api', motiv: 'lucru în aplicație, câțiva pași', dece: 'limita de 5 ore e aproape plină', agent: null };
  const s = treaptaDinCredit(d3); assert.equal(s.model, 'Sonnet 5.5'); assert.equal(s.effort, 'high'); assert.match(s.dece, /limita de 5 ore e aproape plină; Sonnet 5\.5 în loc de Opus 5\.5/);
  for (const [alt, nume] of [[{ portofel: 'abonament' }, 'abonament'], [{ motiv: CERUT_MODELUL }, 'cerut pe nume'], [{ agent: 'premiere' }, 'agent'], [{ pc: true }, 'ecran'], [{ telefon: true }, 'telefon'], [{ nivel: 4 }, 'nivel 4'], [{ nivel: 2, model: 'Sonnet 5.5' }, 'nivel 2']]) assert.deepEqual(treaptaDinCredit({ ...d3, ...alt }), { ...d3, ...alt }, nume);
  // În aplicație: plata doar din credit + lucrare de nivel 3 → Sonnet, cu motivul sub răspuns; pe abonament rămâne Opus; cerut pe nume rămâne Opus.
  const TEXT = 'modifică textul din fișierul de note și schimbă titlul';
  let r = await cer(TEXT, { plata: 'api' }); assert.equal(r.decizie.nivel, 3); assert.equal(r.decizie.model, 'Sonnet 5.5'); assert.equal(SDK.apeluri.at(-1).model, 'claude-sonnet-5-5'); assert.equal(SDK.apeluri.at(-1).effort, 'high'); assert.match(r.decizie.dece, /Sonnet 5\.5 în loc de Opus 5\.5/);
  r = await cer(TEXT, { plata: 'abonament' }); assert.equal(r.decizie.model, 'Opus 5.5'); assert.equal(SDK.apeluri.at(-1).model, 'claude-opus-5-5');
  r = await cer(TEXT + ', cu opus', { plata: 'api' }); assert.equal(r.decizie.model, 'Opus 5.5');
  r = await cer('unde am rămas cu filmarea de la mare?'); assert.equal(SDK.apeluri.at(-1).model, 'claude-haiku-5-5'); assert.equal(SDK.apeluri.at(-1).effort, 'medium');
});

/* ---------- 5. Uneltele pe grupe ---------- */
test('uneltele pe grupe: cererea mică primește baza și grupele pomenite, în ordine fixă; nivelul 3, agenții și cererile nesigure primesc tot', async () => {
  curat(); const U = await import('../unelte.mjs'), { spawn } = await import('node:child_process');
  assert.deepEqual(U.grupePentru('salut'), []); assert.deepEqual(U.grupePentru('Cum e VREMEA mâine și ce facturi am neîncasate?'), ['clienti', 'vreme'], 'ordinea e a grupelor, nu a cuvintelor');
  assert.deepEqual(U.grupePentru('cât am stat în Premiere săptămâna asta'), ['raport']); assert.deepEqual(U.grupePentru('verifică site-ul meu'), ['site']); assert.deepEqual(U.grupePentru('ce s-a făcut azi-noapte? briefing'), ['noapte']);
  assert.deepEqual(U.grupePentru('vizitele de ieri'), [], 'doar început de cuvânt: „site” nu prinde „vizite”');
  const toate = [{ nume: 'prognoza' }, { nume: 'tine_minte' }, { nume: 'plata' }, { nume: 'clienti' }, { nume: 'telefon' }, { nume: 'pc' }, { nume: 'ce_stiu_despre' }, { nume: 'unealta_noua' }];
  assert.deepEqual(U.dinGrupe(toate, []).map((u) => u.nume), ['tine_minte', 'plata', 'telefon', 'pc', 'ce_stiu_despre', 'unealta_noua'], 'baza, telefonul, ecranul și orice unealtă fără grupă rămân mereu');
  assert.deepEqual(U.dinGrupe(toate, ['vreme']).map((u) => u.nume), ['prognoza', 'tine_minte', 'plata', 'telefon', 'pc', 'ce_stiu_despre', 'unealta_noua']); assert.equal(U.dinGrupe(toate, null).length, toate.length);
  assert.equal(U.grupeDinMediu(undefined), null); assert.deepEqual(U.grupeDinMediu(''), []); assert.deepEqual(U.grupeDinMediu('vreme, site,altceva'), ['vreme', 'site']);
  // Procesul de unelte ascultă de JARVIS_UNELTE.
  const mcp = (env) => new Promise((gata) => { const p = spawn(process.execPath, [join(AICI, '..', 'unelte-mcp.mjs')], { env: { ...process.env, JARVIS_TOATE_MODULELE: '1', JARVIS_SITEURI: '["exemplu.ro"]', ...env }, stdio: ['pipe', 'pipe', 'inherit'] }); let t = ''; p.stdout.on('data', (b) => { t += b; if (t.includes('\n')) { p.kill(); gata(JSON.parse(t.split('\n')[0]).result.tools.map((u) => u.name)); } }); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n'); });
  const [tot, baza, cuVreme] = await Promise.all([mcp({}), mcp({ JARVIS_UNELTE: '' }), mcp({ JARVIS_UNELTE: 'vreme' })]);
  assert.ok(tot.length >= 20, 'fără variabilă, toate'); assert.deepEqual(baza, tot.filter((n) => ['tine_minte', 'plata', 'despre_mine'].includes(n))); assert.deepEqual(cuVreme, tot.filter((n) => ['prognoza', 'tine_minte', 'plata', 'despre_mine'].includes(n)), 'aceeași ordine ca în lista întreagă');
  // În aplicație.
  const env = () => SDK.apeluri.at(-1).options.mcpServers.jarvis.env.JARVIS_UNELTE;
  await cer('salut'); assert.equal(env(), ''); { const r = await cer('ce e un certificat SSL, pe scurt?'); assert.equal(r.decizie.agent, null); assert.equal(env(), 'site'); }
  await cer('rezumă ce facturi am și ce clienți întârzie'); assert.equal(env(), 'clienti');
  await cer('analizează planul de filmare și spune-mi riscurile'); assert.equal(env(), undefined, 'nivelul 4: toate');
  SDK.judecata = { nivel: 1, agent: 'niciunul' }; await cer('hmm, mă gândeam la ceva frumos pentru diseară, poate'); assert.equal(env(), undefined, 'cerere nesigură: toate');
  assert.equal(optiuni(MIC).mcpServers.jarvis.env.JARVIS_UNELTE, undefined); assert.equal(optiuni(MIC, { grupe: ['gust'] }).mcpServers.jarvis.env.JARVIS_UNELTE, 'gust');
});

/* ---------- 6. Rezerva caldă ---------- */
test('rezerva caldă: pornește dinainte, cererea cu aceleași opțiuni o folosește, orice diferență merge pe calea obișnuită, iar acordul și oprirea ajung la cererea adevărată', async () => {
  curat(); const C = await import('../creier.mjs');
  assert.equal(await C.incalzeste({ testMediu: {} }), true); assert.equal(SDK.calde.length, 1); assert.equal(C.areRezerva(), true);
  const o = SDK.calde[0].options; assert.equal(o.model, 'claude-haiku-5-5'); assert.equal(o.mcpServers.jarvis.env.JARVIS_UNELTE, '', 'doar uneltele de bază');
  assert.equal(await C.incalzeste({ testMediu: {} }), true); assert.equal(SDK.calde.length, 1, 'a doua chemare nu pornește alt proces');
  // Cererea obișnuită o folosește: niciun query() nou, promptul ajunge la procesul cald.
  let n = SDK.apeluri.length; const r = await cer('salut'); assert.equal(SDK.apeluri.length, n + 1); assert.equal(SDK.apeluri.at(-1).cald, true); assert.match(SDK.apeluri.at(-1).prompt, /salut/); assert.equal(r.gata.raspuns, 'Gata.'); assert.equal(C.areRezerva(), false);
  // Fără rezervă: calea obișnuită.
  await cer('salut'); assert.equal(SDK.apeluri.at(-1).cald, false);
  // Altă cerere decât cea prezisă (alt nivel, alte unelte): rezerva rămâne neatinsă pentru următoarea.
  await C.incalzeste({ testMediu: {} }); await cer('rezumă ce facturi am și ce clienți întârzie'); assert.equal(SDK.apeluri.at(-1).cald, false); assert.equal(C.areRezerva(), true);
  await cer('ce e un certificat SSL, pe scurt?'); assert.equal(SDK.apeluri.at(-1).cald, false, 'altă grupă de unelte');
  await cer('mulțumesc'); assert.equal(SDK.apeluri.at(-1).cald, true);
  // Altă plată decât cea prezisă: nu se potrivește.
  await C.incalzeste({ testMediu: {} }); const pa = SDK.calde.at(-1).options.maxBudgetUsd ? 'abonament' : 'api'; await cer('salut', { plata: pa }); assert.equal(SDK.apeluri.at(-1).cald, false);
  // Acordul și evenimentele cererii ajung prin rezervă la cererea adevărată; oprirea cererii oprește și procesul cald.
  await C.incalzeste({ testMediu: {} }); const cald = SDK.calde.at(-1).options; let cerut = null; const opreste = new AbortController();
  await C.ruleaza('salut', { emite() {}, cereAcord: async (nume) => { cerut = nume; return { behavior: 'allow' }; }, opreste, testMediu: {}, lucrare: 'L1' });
  assert.equal(SDK.apeluri.at(-1).cald, true); await cald.canUseTool('Write', {}); assert.equal(cerut, 'Write'); assert.equal(cald.abortController.signal.aborted, false); opreste.abort(); assert.equal(cald.abortController.signal.aborted, true);
  // Motorul fără startup() (SDK vechi) și modul Local: nu se încălzește nimic, fără eroare.
  assert.equal(await C.incalzeste({ testMediu: {}, fortat: { setari: { mod: 'local' } } }), false);
});

/* ---------- 7. Piper întâi când vocea online e lentă ---------- */
test('vocea: când cea online e de obicei lentă, vorbește întâi cea offline, fără așteptare; când își revine, vorbește iar ea; vocea aleasă de om se așteaptă oricât', async () => {
  const V = await import('../voce.mjs'), VOCI = [{ id: 'ro_RO-mihai', nume: 'Mihai', limba: 'ro', motor: 'piper', online: false }, { id: 'ro-RO-EmilNeural', nume: 'Emil', limba: 'ro', motor: 'edge', online: true }];
  const incet = { 'ro-RO-EmilNeural': 60 }, cereri = [], raspuns = (cod, corp, tip = 'application/json') => ({ ok: cod < 300, status: cod, headers: { get: (k) => (k === 'content-type' ? tip : null) }, json: async () => JSON.parse(corp), arrayBuffer: async () => Buffer.from(corp) });
  const cereV = async (u, o = {}) => { if (u.endsWith('/voci')) return raspuns(200, JSON.stringify({ voci: VOCI })); const voce = o.headers['x-voce']; cereri.push(voce); if (incet[voce]) await pauza(incet[voce]); return raspuns(200, (voce + '|' + o.body).padEnd(300, 's'), 'audio/wav'); };
  // Răbdarea e lungă (500 ms), pragul scurt (30 ms): primele trei rostiri așteaptă vocea online și îi măsoară latența.
  const v = V.creeazaVoce({ adresa: () => 'http://voce', cere: cereV, rabdare: 500, prag: 30, lent: 150 });
  for (const t of ['Unu.', 'Doi.', 'Trei.']) assert.equal((await v.rosteste({ text: t, limba: 'ro' })).voce, 'ro-RO-EmilNeural');
  // Mediana ei (60 ms) e peste prag: a patra rostire vine direct de la Piper, fără nicio așteptare, iar cea online e doar încercată pe lângă.
  let t0 = Date.now(), r = await v.rosteste({ text: 'Patru.', limba: 'ro' }); assert.equal(r.voce, 'ro_RO-mihai'); assert.ok(Date.now() - t0 < 45, 'nu a așteptat vocea online'); assert.deepEqual(cereri.slice(-2).sort(), ['ro-RO-EmilNeural', 'ro_RO-mihai']);
  let n = cereri.length; r = await v.rosteste({ text: 'Cinci.', limba: 'ro' }); assert.equal(r.voce, 'ro_RO-mihai'); assert.deepEqual(cereri.slice(n), ['ro_RO-mihai'], 'încercarea pe lângă e rară, nu la fiecare frază');
  // Vocea aleasă de om în Setări se așteaptă, oricât de lentă ar fi.
  const ales = V.creeazaVoce({ adresa: () => 'http://voce', cere: cereV, alese: () => ({ ro: 'ro-RO-EmilNeural' }), rabdare: 500, prag: 30, lent: 150 });
  for (const t of ['A.', 'B.', 'C.', 'D.']) assert.equal((await ales.rosteste({ text: t, limba: 'ro' })).voce, 'ro-RO-EmilNeural');
  // Vocea online și-a revenit: încercările pe lângă îi coboară mediana și vorbește iar ea.
  incet['ro-RO-EmilNeural'] = 0;
  for (let i = 0; i < 6 && r.voce !== 'ro-RO-EmilNeural'; i++) { await pauza(170); r = await v.rosteste({ text: 'Fraza ' + i + '.', limba: 'ro' }); await pauza(20); }
  assert.equal((await v.rosteste({ text: 'Gata, sunt iar eu.', limba: 'ro' })).voce, 'ro-RO-EmilNeural');
  assert.match(citeste('voce.mjs'), /rabdare = 4000, lent = 120_000, prag = 4000/); // Emil răspunde în 2–3 s: cu 1,2 s vorbea mereu Piper
});

/* ---------- 8. Vocea de la prima frază ---------- */
test('vocea de la prima frază: prima frază întreagă se aude cât răspunsul încă se scrie, restul urmează cu aceeași voce, iar oprirea taie tot', async () => {
  const { primaFraza, creeazaVoceJarvis } = await import('../web/voce-jarvis.mjs');
  assert.equal(primaFraza('Leonardo da Vinci a pictat'), null); assert.equal(primaFraza('Leonardo da Vinci a pictat Mona Lisa.'), null, 'fără spațiu după punct, fraza poate continua');
  assert.equal(primaFraza('Leonardo da Vinci a pictat Mona Lisa. Tabloul e'), 'Leonardo da Vinci a pictat Mona Lisa.'); assert.equal(primaFraza('Costă 3.5 lei bucata'), null); assert.equal(primaFraza('Da. Costă 3.5 lei bucata, sigur. Mai'), 'Da. Costă 3.5 lei bucata, sigur.', 'o frază prea scurtă se lipește de următoarea');
  assert.equal(primaFraza('Sigur că da!\n\nIată lista'), null); assert.equal(primaFraza('Sigur că da, se poate!\n\nIată'), 'Sigur că da, se poate!');
  // Un AudioContext de probă: fiecare sunet „durează” 15 ms.
  const redate = [], nod = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : (t[k] ??= nod())), set: (t, k, v) => ((t[k] = v), true), apply: () => nod() });
  globalThis.AudioContext = class { state = 'running'; sampleRate = 100; destination = {}; async resume() {} async decodeAudioData(b) { return Buffer.from(b).toString(); } createBuffer() { return { getChannelData: () => new Float32Array(22) }; }
    createGain() { return nod(); } createBiquadFilter() { return nod(); } createDynamicsCompressor() { return nod(); } createConvolver() { return nod(); } createAnalyser() { return { connect() {}, getByteTimeDomainData() {}, fftSize: 8 }; }
    createBufferSource() { const s = { connect() {}, stop() { s.oprit = true; }, start() { redate.push(s.buffer); setTimeout(() => s.onended?.(), 15); } }; return s; } };
  const cerute = [], vj = creeazaVoceJarvis({ adu: async ({ text, nume }) => { cerute.push({ text, nume }); await pauza(5); return { audio: Buffer.from(text), voce: nume ?? 'ro_RO-mihai' }; } });
  let da, pornit = 0; const rest = new Promise((g) => (da = g)), t0 = Date.now();
  const p = vj.spune('Leonardo da Vinci a pictat Mona Lisa.', { maiVine: rest, laStart: () => (pornit = Date.now() - t0) });
  await pauza(60); assert.deepEqual(redate, ['Leonardo da Vinci a pictat Mona Lisa.'], 'prima frază s-a auzit înainte să existe restul'); assert.ok(pornit > 0 && pornit < 50);
  da(' Tabloul e la Luvru. A fost pictat în jur de 1503.'); await p;
  assert.deepEqual(redate, ['Leonardo da Vinci a pictat Mona Lisa.', 'Tabloul e la Luvru.', 'A fost pictat în jur de 1503.']); assert.equal(cerute[1].nume, 'ro_RO-mihai', 'restul cere aceeași voce');
  // Fără rest (răspunsul avea o singură frază): se încheie curat.
  redate.length = 0; await vj.spune('Salut, sunt aici dacă ai nevoie.', { maiVine: Promise.resolve('') }); assert.deepEqual(redate, ['Salut, sunt aici dacă ai nevoie.']);
  // Oprirea cât se așteaptă restul: nu se mai aude nimic după.
  redate.length = 0; let da2; const p2 = vj.spune('Caut acum informația cerută.', { maiVine: new Promise((g) => (da2 = g)) }); await pauza(40); vj.taci(); da2(' Asta nu se mai aude.'); await p2; await pauza(30); assert.deepEqual(redate, ['Caut acum informația cerută.']);
  // Sunetul cade înainte de rest: eroarea spune că restul e încă de așteptat.
  const stricat = creeazaVoceJarvis({ adu: async () => { throw new Error('fără sunet'); } }); await assert.rejects(() => stricat.spune('O frază care nu se aude deloc.', { maiVine: new Promise(() => {}) }), (e) => e.asteapta === true && e.rest === 'O frază care nu se aude deloc.');
  // Pagina: pornește din mers doar la nivelurile 0–2 și spune la sfârșit doar ce nu s-a auzit.
  const app = citeste('web', 'app.mjs'); assert.match(app, /if \(a && a === tura\) dinMers\(t, a\)/); assert.match(app, /t\.rostit != null \|\| !\(t\.decizie\?\.nivel <= 2\)/); assert.match(app, /startsWith\(t\.rostit\)/);
});

/* ---------- 9. Reparațiile ieftine ---------- */
test('istoricul: după prima citire se citește doar ce s-a adăugat; un fișier înlocuit sau scurtat se citește iar întreg', async () => {
  const I = await import('../istoric.mjs'), F = join(D, 'istoric.jsonl'), rand = (i, alt = {}) => JSON.stringify({ id: 'r' + i, la: new Date().toISOString(), cerere: 'cererea ' + i + ' cu diacritice: ăîșț', raspuns: 'x'.repeat(50), ...alt }) + '\n';
  writeFileSync(F, Array.from({ length: 500 }, (_, i) => rand(i)).join(''));
  assert.equal(I.ultimele(3).at(-1).id, 'r499'); assert.equal(I.ultimele(1e7).length, 500); const plin = I._citit(); assert.equal(plin, readFileSync(F).length);
  // Un rând nou, scris de aplicație sau de alt proces: se citește doar el.
  I.adauga({ id: 'nou', cerere: 'salut', raspuns: 'Salut!' }); const t = I.ultimele(2); assert.deepEqual(t.map((x) => x.id), ['r499', 'nou']); assert.equal(t[1].nr, 500); assert.ok(I._citit() > plin);
  const { appendFileSync } = await import('node:fs'); appendFileSync(F, rand(501) + rand(502).slice(0, 20)); // al doilea rând e scris doar pe jumătate
  assert.deepEqual(I.ultimele(2).map((x) => x.id), ['nou', 'r501'], 'rândul neterminat așteaptă');
  appendFileSync(F, rand(502).slice(20)); assert.deepEqual(I.ultimele(2).map((x) => x.id), ['r501', 'r502']); assert.equal(I.ultimele(1e7).length, 503);
  // Fișierul e înlocuit cu altul mai lung (o copie adusă înapoi): nu se lipește de cel vechi.
  writeFileSync(F, Array.from({ length: 600 }, (_, i) => rand(i, { id: 'alt' + i })).join('')); assert.equal(I.ultimele(1e7).length, 600); assert.equal(I.ultimele(1)[0].id, 'alt599');
  // Mai scurt, apoi șters.
  writeFileSync(F, rand(1) + rand(2)); assert.deepEqual(I.ultimele(5).map((x) => x.id), ['r1', 'r2']); rmSync(F); assert.deepEqual(I.ultimele(5), []);
  I.adauga({ id: 'primul' }); assert.deepEqual(I.ultimele(5).map((x) => x.id), ['primul']);
});

test('curățenia din „Primite”: doar copiile făcute de Jarvis, doar cele vechi și neschimbate, doar în Coș; implicit nu se șterge nimic', async () => {
  const F = await import('../fisiere.mjs'), K = await import('../setari.mjs'), { Readable } = await import('node:stream'), { utimesSync, existsSync } = await import('node:fs');
  assert.equal(K.IMPLICITE.primite.zile, 0, 'la început nu se curăță nimic'); assert.equal(K.verificaSetari({ primite: { zile: 30 } }).primite.zile, 30);
  assert.throws(() => K.verificaSetari({ primite: { zile: 3 } }), /niciodată, după 7, 30, 90 sau 365/); assert.throws(() => K.verificaSetari({ primite: { zile: 30 } }, { dePe: 'telefon' }), /doar de pe calculator/);
  const copie = async (nume) => (await F.primesteFlux(Readable.from([Buffer.from('conținutul lui ' + nume)]), { nume })).cale;
  const veche = await copie('veche.txt'), schimbata = await copie('schimbata.txt'), noua = await copie('noua.txt'), dosar = F.dosarPrimite();
  const aLui = join(dosar, 'pus-de-mana.txt'); writeFileSync(aLui, 'al omului'); // pus de om în același dosar: nu e în listă
  const original = join(D, 'original.mov'); writeFileSync(original, 'filmare'); F.primesteCale(original); // ales de pe disc: rămâne unde e
  const cos = [], laCos = async (cai) => { cos.push(...cai); for (const c of cai) rmSync(c); return cai.length; };
  // Nimic nu e destul de vechi; cu 0 zile nu se curăță niciodată.
  assert.deepEqual(await F.curataPrimite({ zile: 30, laCos }), { mutate: 0, octeti: 0 }); assert.deepEqual(await F.curataPrimite({ zile: 0, laCos, acum: Date.now() + 1e12 }), { mutate: 0, octeti: 0 }); assert.deepEqual(cos, []);
  // Peste 31 de zile: „noua” e primită abia atunci, „schimbata” a fost lucrată de om între timp.
  const peste = Date.now() + 31 * 86_400_000, lista = join(D, 'primite.json'), l = JSON.parse(readFileSync(lista, 'utf8')); assert.equal(l.length, 3);
  writeFileSync(lista, JSON.stringify(l.map((c) => (c.cale === noua ? { ...c, la: peste - 1000 } : c)))); const maiTarziu = new Date(Date.now() + 5 * 86_400_000); utimesSync(schimbata, maiTarziu, maiTarziu);
  const r = await F.curataPrimite({ zile: 30, laCos, acum: peste }); assert.equal(r.mutate, 1); assert.equal(r.octeti, Buffer.from('conținutul lui veche.txt').length);
  assert.deepEqual(cos, [veche], 'doar copia veche și neschimbată'); assert.ok(existsSync(schimbata) && existsSync(noua) && existsSync(aLui) && existsSync(original));
  assert.deepEqual(JSON.parse(readFileSync(lista, 'utf8')).map((c) => c.cale), [noua], 'cea schimbată nu mai e a lui Jarvis: iese din listă și rămâne pe disc');
  // Coșul nu a putut lua fișierul (ținut deschis): rămâne în listă pentru data viitoare.
  const tinuta = await copie('tinuta.txt'), r2 = await F.curataPrimite({ zile: 7, laCos: async () => 0, acum: Date.now() + 8 * 86_400_000 }); assert.equal(r2.mutate, 0); assert.ok(JSON.parse(readFileSync(lista, 'utf8')).some((c) => c.cale === tinuta));
  // Serverul o pornește doar cu un număr de zile ales, iar ștergerea e cea din Coș.
  assert.match(citeste('server.mjs'), /if \(zile > 0\) curataPrimite\(\{ zile, laCos: laCosWindows \}\)/); assert.match(citeste('verificari.mjs'), /SendToRecycleBin/);
});
test('fișierele paginii: ținute minte de browser și verificate cu ETag; 304 când nu s-au schimbat, niciodată „no-store”', async () => {
  const s = citeste('server.mjs'); assert.match(s, /'cache-control': 'no-cache', etag: eticheta/); assert.match(s, /if \(req\.headers\['if-none-match'\] === eticheta\) \{ res\.writeHead\(304, cap\); return res\.end\(\); \}/);
  assert.match(s, /eticheta = `"\$\{VERSIUNE\}-\$\{s\.size\}-\$\{Math\.round\(s\.mtimeMs\)\}"`/); assert.doesNotMatch(s.split('\n').find((l) => l.includes('if (WEB.has(f))')) + s.split('if (WEB.has(f))')[1].slice(0, 900), /no-store/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

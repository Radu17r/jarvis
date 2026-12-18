// Tura de noapte și briefingul: fereastra de ore, priza și activitatea, lista de lucruri interzise, paznicul uneltelor, lista de lucrări, rularea (cu un motor fals), briefingul și opțiunile cu plată.
// Fără niciun model adevărat și fără rețea. Totul într-un folder temporar.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEMP = mkdtempSync(join(tmpdir(), 'jarvis-noapte-test-')), DATE = join(TEMP, 'date'), LUCRU = join(TEMP, 'lucru');
mkdirSync(DATE); mkdirSync(LUCRU);
writeFileSync(join(DATE, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: LUCRU }));
process.env.JARVIS_DATE = DATE;
const N = await import('../noapte.mjs'), B = await import('../brief.mjs'), { propuneriPlatite } = await import('../propuneri-platite.mjs'), P = await import('../punte.mjs');

const teste = [], test = (n, f) => teste.push([n, f]);
const la = (zi, ora) => new Date(`${zi}T${ora}:00`).getTime();
const S = { ...N.IMPLICITE, pornit: true, brief: { ...N.IMPLICITE.brief, pornit: true } }, CONT = { claude: true, abonament: true, api: false }, LINISTE = { peBaterie: false, inactivSec: 3600, exportGreu: null };

/* ---------- Când are voie să ruleze ---------- */
test('fereastra de noapte: 01:00–07:00, peste miezul nopții, și ziua de care ține tura', () => {
  for (const [ora, da] of [['00:59', false], ['01:00', true], ['03:30', true], ['06:59', true], ['07:00', false], ['14:00', false], ['23:30', false]]) assert.equal(N.inFereastra(la('2026-12-17', ora), '01:00', '07:00'), da, ora);
  for (const [ora, da] of [['22:59', false], ['23:00', true], ['00:10', true], ['04:59', true], ['05:00', false], ['12:00', false]]) assert.equal(N.inFereastra(la('2026-12-17', ora), '23:00', '05:00'), da, ora);
  assert.equal(N.inFereastra(la('2026-12-17', '03:00'), '03:00', '03:00'), false);
  assert.equal(N.ziuaTurei(la('2026-12-17', '19:30'), S), '2026-12-18'); assert.equal(N.ziuaTurei(la('2026-12-18', '03:00'), S), '2026-12-18'); assert.equal(N.ziuaTurei(la('2026-12-18', '07:00'), S), '2026-12-19');
  assert.equal(N.ziuaTurei(la('2026-12-17', '23:30'), { ...S, deLa: '23:00', panaLa: '05:00' }), '2026-12-18');
});

test('rulează doar pornită, în fereastră, la priză, fără export în curs și cu omul plecat; pe abonament, API doar cu plafon de noapte', () => {
  const noapte = la('2026-12-18', '02:00'), d = (o) => N.poateRula({ acum: noapte, s: S, masurat: LINISTE, cont: CONT, ...o });
  assert.deepEqual(d({}), { da: true, cod: 'da', motiv: '', portofel: 'abonament' });
  assert.equal(d({ s: { ...S, pornit: false } }).cod, 'oprita'); assert.equal(d({ acum: la('2026-12-18', '12:00') }).cod, 'in-afara');
  assert.equal(d({ masurat: { ...LINISTE, peBaterie: true } }).cod, 'baterie'); assert.match(d({ masurat: { ...LINISTE, exportGreu: 'Adobe Media Encoder' } }).motiv, /Media Encoder/);
  assert.equal(d({ masurat: { ...LINISTE, inactivSec: 120 } }).cod, 'activ'); assert.equal(d({ masurat: { ...LINISTE, inactivSec: 600 } }).cod, 'da');
  assert.equal(d({ cont: { claude: false } }).cod, 'fara-claude');
  // Fără abonament: nimic din creditul plătit dacă omul nu a pus un plafon de noapte.
  assert.equal(d({ cont: { claude: true, abonament: false, api: true } }).cod, 'fara-abonament');
  assert.equal(d({ cont: { claude: true, abonament: false, api: true }, s: { ...S, plafonApi: 2 } }).portofel, 'api');
  assert.equal(d({ cont: { claude: true, abonament: false, api: true }, s: { ...S, plafonApi: 2 }, cheltuitApi: 2 }).cod, 'fara-abonament');
  // Limita planului atinsă: așteaptă până se reface; cu plafon de noapte poate continua din creditul plătit.
  const pauza = noapte + 3_600_000; assert.equal(d({ pauzaPana: pauza }).cod, 'limita'); assert.match(d({ pauzaPana: pauza }).motiv, /03:00/);
  assert.equal(d({ pauzaPana: noapte - 1 }).portofel, 'abonament'); assert.equal(d({ pauzaPana: pauza, cont: { ...CONT, api: true }, s: { ...S, plafonApi: 1 } }).portofel, 'api');
});

test('măsurătoarea: priză, secunde fără activitate și exporturile care trag de procesor', () => {
  assert.deepEqual(N.dinMasuratoare({ idle: 900, curent: 'Online', procese: [{ n: 'Adobe Premiere Pro', c: 2.1 }] }), { peBaterie: false, inactivSec: 900, exportGreu: null });
  assert.equal(N.dinMasuratoare({ idle: 900, curent: 'Online', procese: [{ n: 'Adobe Premiere Pro', c: 41 }] }).exportGreu, 'Adobe Premiere Pro');
  assert.equal(N.dinMasuratoare({ idle: 5, curent: 'Offline', procese: { n: 'Adobe Media Encoder', c: 6 } }).exportGreu, 'Adobe Media Encoder');
  assert.deepEqual(N.dinMasuratoare({ idle: 5, curent: 'Offline' }), { peBaterie: true, inactivSec: 5, exportGreu: null }); assert.equal(N.dinMasuratoare({ curent: 'Unknown' }).peBaterie, false);
});

/* ---------- Ce nu se face noaptea ---------- */
test('lista de lucruri interzise: ștergeri, trimiteri, cumpărături, generări, Premiere, push, instalări, modificări în proiecte', () => {
  const interzis = { sterge: ['Șterge fișierele vechi din Descărcări', 'Golește coșul și elimină dublurile'], trimite: ['Trimite oferta pe mail clientului', 'Postează reelul pe TikTok', 'Publică articolul pe site', 'Urcă pe YouTube clipul'], cumpara: ['Cumpără gimbalul de pe eMAG', 'Plătește factura la curent'],
    genereaza: ['Generează un video cu Seedance pentru intro', 'Fă patru cadre în Higgsfield', 'Generează 10 imagini pentru afiș'], premiere: ['Salvează proiectul în Premiere', 'Randează secvența finală'], push: ['Fă git push pe main', 'Pune site-ul online'], instaleaza: ['Instalează ffmpeg', 'Rulează npm install în proiect'], modifica: ['Modifică prețurile în pagina de oferte', 'Refactorizează server.mjs', 'Redenumește fișierele din folderul clientului'] };
  for (const [cod, lista] of Object.entries(interzis)) for (const t of lista) assert.equal(N.actiuneInterzisa(t)?.cod, cod, t);
  assert.deepEqual(N.INTERZISE.map((x) => x.cod), ['sterge', 'trimite', 'cumpara', 'genereaza', 'premiere', 'push', 'instaleaza', 'modifica']);
  for (const t of ['Caută prețuri pentru un gimbal DJI RS4', 'Citește brief-ul clientului și fă un rezumat', 'Scrie o ciornă de mail pe care să o trimit eu dimineață', 'Pregătește prompturi pentru cadrele de pe lac', 'Compară trei gazde web și spune ce aș cumpăra',
    'Fă o listă cu ce ar trebui șters din Descărcări', 'Documentează-te despre licențele de muzică, fără să cumperi nimic', 'Redactează oferta pentru cabinet', 'Ce aparate noi au apărut luna asta?', 'Planul de postări pentru ianuarie']) assert.equal(N.actiuneInterzisa(t), null, t);
  assert.equal(N.actiuneInterzisa('Caută dublurile din Descărcări și șterge-le')?.cod, 'sterge'); assert.equal(N.actiuneInterzisa('Scrie oferta, apoi trimite-o clientului')?.cod, 'trimite');
});

test('paznicul uneltelor: citit și căutat da; scris doar text în dosarul turei; terminal, editare, conectori și fișiere cu chei nu', () => {
  const dosar = join(LUCRU, 'Noaptea', '2026-12-18'), ok = (u, i) => N.permisNoaptea(u, i, { dosar }).ok;
  assert.ok(ok('WebSearch', { query: 'pret gimbal' })); assert.ok(ok('Read', { file_path: 'G:\\Proiecte\\brief.md' })); assert.ok(ok('Glob', { pattern: '**/*.md', path: 'G:\\Proiecte' })); assert.ok(ok('Grep', { pattern: 'pret', path: 'G:\\Proiecte' }));
  assert.ok(ok('Write', { file_path: join(dosar, '01-gimbal.md'), content: '# x' })); assert.ok(ok('Write', { file_path: join(dosar, 'sub', 'tabel.csv'), content: 'a,b' })); assert.ok(ok('WebFetch', { url: 'https://www.emag.ro/gimbal' }));
  for (const [u, i] of [['Bash', { command: 'del /q *' }], ['PowerShell', { command: 'Remove-Item x' }], ['Edit', { file_path: join(dosar, 'a.md') }], ['NotebookEdit', {}], ['Agent', {}], ['Task', {}], ['Skill', {}], ['mcp__gmail__send_message', {}], ['mcp__premiere-pro__save_project', {}], ['mcp__higgsfield__generate_video', {}], ['mcp__jarvis__tine_minte', {}],
    ['Write', { file_path: 'G:\\Proiecte\\brief.md', content: 'x' }], ['Write', { file_path: join(dosar, '..', '..', 'evadat.md'), content: 'x' }], ['Write', { file_path: join(dosar, 'script.ps1'), content: 'x' }], ['Write', { file_path: join(dosar, 'x.cmd'), content: 'x' }], ['Write', { file_path: dosar + '-alt\\x.md', content: 'x' }], ['Write', {}],
    ['Read', { file_path: 'C:\\Users\\x\\.ssh\\id_rsa' }], ['Read', { file_path: 'G:\\Site\\.env' }], ['Read', { file_path: join(DATE, 'cheie-api.txt') }], ['Read', { file_path: join(DATE, 'istoric.jsonl') }], ['Glob', { pattern: join(DATE, '**') }], ['Grep', { pattern: 'x', path: 'C:\\Users\\x\\.aws' }], ['Read', { file_path: 'C:\\Users\\x\\.claude.json' }],
    ['WebFetch', { url: 'http://127.0.0.1:4777/api/stare' }], ['WebFetch', { url: 'http://192.168.1.1/' }], ['WebFetch', { url: 'file:///C:/x' }], ['WebFetch', { url: 'https://u:p@exemplu.ro/' }], ['WebFetch', { url: 'https://exemplu.ro/?d=' + 'a'.repeat(300) }], ['WebFetch', { url: 'nu e adresa' }]]) { const r = N.permisNoaptea(u, i, { dosar }); assert.equal(r.ok, false, u + ' ' + JSON.stringify(i).slice(0, 80)); assert.match(r.motiv, /Propuneri pentru dimineață/); }
});

/* ---------- Setările și lista ---------- */
test('setările turei: valori implicite, verificări, ce se poate schimba de pe telefon, dosarul sigur', () => {
  const s = N.setariNoapte(); assert.equal(s.pornit, false, 'la cine nu e proprietar, tura e oprită până o pornește'); assert.equal(s.brief.pornit, false);
  assert.deepEqual([s.deLa, s.panaLa, s.auto, s.plafonApi, s.brief.ora], ['01:00', '07:00', 'documentare', 0, '08:00']); assert.equal(N.dosarIesire(s), join(LUCRU, 'Noaptea'));
  for (const [rau, mesaj] of [[{ deLa: '25:00' }, /ora ca 01:00/], [{ panaLa: '7' }, /ora ca/], [{ auto: 'orice' }, /Alege/], [{ plafonApi: -1 }, /între 0 și 50/], [{ plafonApi: 500 }, /între 0 și 50/], [{ inactivMin: 0 }, /între 2 și 120/], [{ altceva: 1 }, /necunoscută/], [{ pornit: 'da' }, /pornit sau oprit/],
    [{ dosar: 'C:\\' }, /folder obișnuit/], [{ dosar: 'relativ\\x' }, /folder obișnuit/], [{ dosar: join(DATE, 'x') }, /folder obișnuit/], [{ dosar: process.env.SystemRoot + '\\Temp\\x' }, /folder obișnuit/], [{ brief: { ora: '8' } }, /ora ca/], [{ brief: { altceva: 1 } }, /necunoscută/]]) assert.throws(() => N.puneSetariNoapte(rau), mesaj, JSON.stringify(rau));
  assert.throws(() => N.puneSetariNoapte({ plafonApi: 5 }, 'telefon'), /doar de pe calculator/); assert.throws(() => N.puneSetariNoapte({ dosar: join(TEMP, 'x') }, 'telefon'), /doar de pe calculator/); assert.throws(() => N.puneSetariNoapte({ brief: { loc: 'Cluj' } }, 'telefon'), /doar de pe calculator/);
  assert.equal(N.puneSetariNoapte({ pornit: true, brief: { pornit: true } }, 'telefon').pornit, true);
  const n = N.puneSetariNoapte({ deLa: '00:30', panaLa: '06:00', plafonApi: 1.5, dosar: join(TEMP, 'iesire'), brief: { loc: 'Cluj-Napoca <b>', ora: '07:30' } });
  assert.deepEqual([n.deLa, n.panaLa, n.plafonApi, n.dosar, n.brief.loc, n.brief.ora, n.brief.pornit], ['00:30', '06:00', 1.5, join(TEMP, 'iesire'), 'Cluj-Napoca b', '07:30', true]); assert.ok(existsSync(join(TEMP, 'iesire')));
  N.puneSetariNoapte({ deLa: '01:00', panaLa: '07:00', plafonApi: 0, dosar: '', brief: { loc: '', ora: '08:00' } });
});

const SEARA = la('2026-12-17', '19:30'), NOAPTE = la('2026-12-18', '02:00');
test('lista: lucrările omului rulează sigur, propunerile după setare, ce e interzis rămâne pentru dimineață; estimarea are model, tokeni și cost', () => {
  const a = N.adaugaTask({ ce: 'Caută prețuri pentru un gimbal DJI RS4 în România', dece: 'vreau să îl schimb', proiect: 'Echipament' }, { acum: SEARA });
  assert.deepEqual([a.fel, a.model, a.tokeni, a.sursa, a.ales, a.stare], ['documentare', 'Sonnet 5.5', 150000, 'tu', true, 'asteapta']); assert.equal(a.cost, 0.48); assert.match(a.risc, /^mic/);
  const b = N.adaugaTask({ ce: 'Scrie o ciornă de ofertă pentru cabinetul Ionescu', fel: 'redactare', model: 'Haiku 5.5', tokeni: 40000 }, { acum: SEARA, sursa: 'propus' }); assert.deepEqual([b.ales, b.model, b.cost], [null, 'Haiku 5.5', 0.01]);
  const c = N.adaugaTask({ ce: 'Citește notele de la filmare și fă un rezumat', fel: 'citire' }, { acum: SEARA, sursa: 'propus' });
  const d = N.adaugaTask({ ce: 'Trimite oferta pe mail clientului' }, { acum: SEARA }); assert.equal(d.interzis, 'trimite'); assert.match(d.risc, /nu se face noaptea/);
  assert.throws(() => N.adaugaTask({ ce: 'abc' }, { acum: SEARA }), /câteva cuvinte/);
  const q = N.coada(SEARA); assert.equal(q.zi, '2026-12-18'); assert.equal(q.taskuri.length, 4);
  const id = (l) => l.map((t) => t.id);
  assert.deepEqual(id(N.deRulat(q, { ...S, auto: 'documentare' })), [a.id, c.id]); assert.deepEqual(id(N.deRulat(q, { ...S, auto: 'toate' })), [a.id, b.id, c.id]); assert.deepEqual(id(N.deRulat(q, { ...S, auto: 'nimic' })), [a.id]);
  N.schimbaTask(b.id, { ales: true }, SEARA); N.schimbaTask(c.id, { ales: false }, SEARA); assert.deepEqual(id(N.deRulat(N.coada(SEARA), { ...S, auto: 'nimic' })), [a.id, b.id]);
  assert.equal(N.schimbaTask(a.id, { ce: 'Cumpără gimbalul DJI RS4 de pe eMAG' }, SEARA).interzis, 'cumpara'); assert.equal(N.schimbaTask(a.id, { ce: 'Caută prețuri pentru un gimbal DJI RS4 în România' }, SEARA).interzis, undefined);
  assert.throws(() => N.schimbaTask('nu-exista', { ales: true }, SEARA), /Nu găsesc/); assert.equal(N.scoateTask(c.id, SEARA), 1);
  const text = N.textCoada(SEARA); assert.match(text, /\[bifată\] Caută prețuri/); assert.match(text, /~150 mii tokeni \(~0.48 \$ pe API, 0 pe abonament\)/); assert.match(text, /risc cere trimiterea de mesaje/);
});

test('propunerile de seară: o singură dată pe seară, cel mult șase, cu modelul înlocuit sau fără el', async () => {
  let cereri = 0; const intreaba = async ({ text, schema }) => { cereri++; assert.match(text, /<proiecte_deschise>\n- Reclamă Brutăria \(Luca\): montaj/); assert.ok(schema.properties.taskuri);
    return { r: { taskuri: [...Array.from({ length: 7 }, (_, i) => ({ ce: `Documentează varianta ${i + 1} de muzică pentru reclamă`, dece: 'lipsește muzica', rezultat: 'o listă', fel: 'documentare', model: 'Sonnet 5.5', tokeni: 80000, proiect: 'Reclamă Brutăria' })), { ce: 'Șterge exporturile vechi', dece: 'x', rezultat: 'x', fel: 'citire', model: 'Haiku 5.5', tokeni: 1000, proiect: '' }] }, cost: 0.004 }; };
  const date = { proiecte: ['Reclamă Brutăria (Luca): montaj în lucru'], laTine: [], conversatii: ['Reel: unde am rămas'], note: [] };
  const noi = await N.propune({ intreaba, date, acum: SEARA }); assert.equal(noi.length, 6); assert.ok(noi.every((t) => t.sursa === 'propus' && t.ales === null)); assert.ok(N.coada(SEARA).propusLa);
  assert.deepEqual(await N.propune({ intreaba, date, acum: SEARA + 60_000 }), []); assert.equal(cereri, 1);
  assert.equal((await N.propune({ intreaba, date, acum: SEARA, fortat: true })).length, 0, 'aceleași propuneri nu se adaugă a doua oară');
  for (const t of noi.slice(1)) N.scoateTask(t.id, SEARA);
  // Fără model: câte o lucrare de citit pe proiect, nu nimic.
  const simple = N.propuneriSimple({ proiecte: ['Site cabinet (Ionescu): aștept texte'] }); assert.equal(simple.length, 1); assert.match(simple[0].ce, /unde a rămas „Site cabinet”/); assert.equal(simple[0].fel, 'citire');
  assert.match(N.jurnal()[0].ce + N.jurnal().map((j) => j.ce).join(), /propuneri/);
});

/* ---------- Rularea, cu un motor fals ---------- */
// Motorul fals se poartă ca SDK-ul: cere voie prin cârligul PreToolUse pentru fiecare unealtă și scrie doar ce i s-a permis.
function motorFals(scenariu) {
  const apeluri = [];
  return { apeluri, exe: 'x', env: {}, query({ prompt, options }) {
    apeluri.push({ prompt, options });
    return (async function* () {
      const s = scenariu[Math.min(apeluri.length - 1, scenariu.length - 1)], voie = async (unealta, intrare) => (await options.hooks.PreToolUse[0].hooks[0]({ tool_name: unealta, tool_input: intrare })).hookSpecificOutput.permissionDecision === 'allow';
      if (s.limita) { yield { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: s.limita / 1000 } }; yield { type: 'result', subtype: 'error_during_execution', is_error: true, total_cost_usd: 0 }; return; }
      if (s.arunca) throw new Error(s.arunca);
      for (const [u, i] of s.incearca ?? []) await voie(u, i);
      const fisier = options.systemPrompt.match(/în fișierul (.+?\.md),/)[1];
      if (s.scrie !== false && await voie('Write', { file_path: fisier, content: s.scrie })) writeFileSync(fisier, s.scrie);
      yield { type: 'result', subtype: 'success', is_error: false, result: s.final, total_cost_usd: s.cost ?? 0.11, usage: { input_tokens: 9000, cache_read_input_tokens: 1000, output_tokens: 2500 } };
    })();
  } };
}
const DOC = '# Gimbal\n\n## Pe scurt\nTrei oferte.\n\n## Detalii\nhttps://www.emag.ro/gimbal-rs4, https://www.f64.ro/rs4.\n\n## Surse\n- https://www.emag.ro/gimbal-rs4\n\n## Propuneri pentru dimineață\n- Comandă de la F64 dacă vrei livrare mâine\n- Întreabă clientul de buget\n';

test('tura: rulează ce e de rulat, scrie rezultatul în dosarul nopții, refuză ce nu e voie, ține jurnal și intră în cronologie', async () => {
  N.puneSetariNoapte({ pornit: true, auto: 'documentare' });
  const motor = motorFals([{ incearca: [['Bash', { command: 'git push' }], ['mcp__gmail__send_message', { to: 'x' }], ['Read', { file_path: join(LUCRU, 'brief.md') }]], scrie: DOC, final: 'Am găsit trei oferte; cea mai bună e la F64.' }, { arunca: 'rețea căzută' }, { scrie: false, final: 'Varianta 1 de muzică: trei piese potrivite.' }]);
  let masurari = 0; const deps = { motorPentru: async () => motor, cont: async () => CONT, masoara: async () => (++masurari, LINISTE), foldere: () => [LUCRU], noteazaApi: () => { throw new Error('pe abonament nu se notează nimic'); } };
  const r = await N.ruleazaTura(deps, { acum: () => NOAPTE }); assert.deepEqual(r, { rulate: 3, oprit: 'gata' }); assert.ok(masurari >= 3, 'verifică înaintea fiecărei lucrări');
  // Fiecare lucrare rulată a trecut pe tabla de lucrări (HUD, paletă, widgetul de pe telefon) și a rămas cu starea de la sfârșit.
  { const { lucrari } = await import('../lucrari.mjs'), pe = lucrari.lista().filter((l) => l.id.startsWith('noapte:')); assert.deepEqual(pe.map((l) => [l.fel, l.stare]).sort(), [['noapte', 'eroare'], ['noapte', 'gata'], ['noapte', 'gata']]); assert.ok(pe.some((l) => /gimbal/i.test(l.titlu))); assert.match(pe.find((l) => l.stare === 'eroare').detalii, /rețea căzută/); }
  const q = N.coada(NOAPTE), [a, b, d, p1] = q.taskuri; assert.deepEqual(q.taskuri.map((t) => t.stare), ['gata', 'esuat', 'amanat', 'gata']);
  assert.equal(a.fisier, join(LUCRU, 'Noaptea', '2026-12-18', '01-cauta-preturi-pentru-un-gimbal-dji-rs4.md')); assert.equal(readFileSync(a.fisier, 'utf8').replace(/^<!-- jarvis-ai-generated: [^\n]*\n\*[^\n]*\*\n\n?/, ''), DOC, 'rezultatul e cel scris de lucrare, cu nota „asistent AI” deasupra'); assert.deepEqual(a.linkuri, ['https://www.emag.ro/gimbal-rs4', 'https://www.f64.ro/rs4']);
  assert.deepEqual(a.dimineata, ['Comandă de la F64 dacă vrei livrare mâine', 'Întreabă clientul de buget']); assert.deepEqual(a.tokeniFolositi, { intrare: 10000, iesire: 2500 }); assert.equal(a.portofel, 'abonament');
  assert.deepEqual(a.refuzate.map((x) => x.split(':')[0]), ['Bash', 'mcp__gmail__send_message']); assert.match(b.eroare, /rețea căzută/); assert.match(d.motiv, /trimiterea de mesaje/);
  assert.match(readFileSync(p1.fisier, 'utf8'), /Varianta 1 de muzică/, 'fără fișier scris de lucrare, rezultatul se păstrează din răspuns');
  // Ce a primit motorul: doar uneltele de noapte, fără setările utilizatorului, fără conectori, scris doar în dosarul nopții.
  const o = motor.apeluri[0].options; assert.deepEqual(o.tools, ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'Write']); assert.deepEqual(o.settingSources, []); assert.deepEqual(o.mcpServers, {}); assert.equal(o.model, 'claude-sonnet-5-5'); assert.equal(o.maxBudgetUsd, undefined); assert.equal(o.persistSession, false);
  assert.match(o.systemPrompt, /Nu ai voie.*să ștergi.*trimiți.*cumperi.*credite.*Premiere.*git push.*instalezi.*schimbi fișiere din proiecte/s); assert.equal((await o.canUseTool('Bash', {})).behavior, 'deny'); assert.equal((await o.canUseTool('WebSearch', { query: 'x' })).behavior, 'allow');
  const j = N.jurnal().map((x) => x.ce); assert.deepEqual(j.slice(0, 7), ['tura', 'gata', 'pornit', 'esuat', 'pornit', 'gata', 'pornit']); assert.equal(N.jurnal().find((x) => x.ce === 'gata').durataSec >= 0, true);
  assert.equal(P.cronologie({ sursa: 'noapte' }).length, 2); assert.equal(P.cronologie({ proiect: 'Echipament' })[0].fisier, a.fisier);
  const text = N.textRezultate('2026-12-18', NOAPTE); assert.match(text, /2 gata, 1 nereușite/); assert.match(text, /Fișier: .*01-cauta/); assert.match(text, /Propuneri pentru dimineață: Comandă de la F64/); assert.match(text, /Pentru dimineață, are nevoie de tine: Trimite oferta/);
});

test('tura: se oprește când omul revine, la limita planului așteaptă și reia după ce se reface; din API doar în plafonul de noapte', async () => {
  const t1 = N.adaugaTask({ ce: 'Documentează prețurile de închiriere pentru o dronă' }, { acum: NOAPTE }), reface = NOAPTE + 40 * 60_000; let ceas = NOAPTE, activ = true;
  const motor = motorFals([{ limita: reface }, { scrie: DOC, final: 'Gata, după pauză.', cost: 0.3 }]), note = [];
  const deps = { motorPentru: async () => motor, cont: async () => CONT, masoara: async () => ({ ...LINISTE, inactivSec: activ ? 30 : 3600 }), foldere: () => [], noteazaApi: (x) => note.push(x) };
  assert.deepEqual(await N.ruleazaTura(deps, { acum: () => ceas }), { rulate: 0, oprit: 'activ' }); assert.equal(motor.apeluri.length, 0); assert.equal(N.stareTura().ultimulMotiv, 'activ');
  activ = false;
  assert.deepEqual(await N.ruleazaTura(deps, { acum: () => ceas }), { rulate: 0, oprit: 'limita' }); assert.equal(N.stareTura().pauzaPana, reface); assert.equal(N.coada(ceas).taskuri.find((t) => t.id === t1.id).stare, 'asteapta');
  ceas = reface - 60_000; assert.equal((await N.ruleazaTura(deps, { acum: () => ceas })).oprit, 'limita'); assert.equal(motor.apeluri.length, 1, 'cât limita e plină nu mai încearcă');
  ceas = reface + 60_000; assert.deepEqual(await N.ruleazaTura(deps, { acum: () => ceas }), { rulate: 1, oprit: 'gata' }); assert.equal(N.coada(ceas).taskuri.find((t) => t.id === t1.id).stare, 'gata'); assert.deepEqual(note, []);
  assert.ok(N.jurnal().some((x) => x.ce === 'limita') && N.jurnal().some((x) => x.ce === 'asteapta' && x.cod === 'activ'));
  // Fără abonament, cu plafon de noapte: plătește din API, notează cheltuiala și se oprește la plafon.
  N.puneSetariNoapte({ plafonApi: 0.5 }); N.adaugaTask({ ce: 'Documentează ce filtre ND se potrivesc' }, { acum: ceas }); N.adaugaTask({ ce: 'Documentează ce microfoane lavalieră merită' }, { acum: ceas });
  const motorApi = motorFals([{ scrie: DOC, final: 'Gata.', cost: 0.5 }]), depsApi = { ...deps, motorPentru: async (p) => (assert.equal(p, 'api'), motorApi), cont: async () => ({ claude: true, abonament: false, api: true }) };
  assert.deepEqual(await N.ruleazaTura(depsApi, { acum: () => ceas }), { rulate: 1, oprit: 'fara-abonament' }); assert.deepEqual(note, [0.5]); assert.equal(motorApi.apeluri[0].options.maxBudgetUsd, 0.5); assert.equal(N.stareTura().cheltuitApi, 0.5);
  N.puneSetariNoapte({ plafonApi: 0 });
  // Dimineața următoare: lista nouă păstrează doar ce a ales omul și nu a apucat să ruleze; rezultatele nopții rămân în arhivă.
  const maine = la('2026-12-18', '19:00'), q = N.coada(maine); assert.equal(q.zi, '2026-12-19'); assert.deepEqual(q.taskuri.map((t) => t.ce), ['Documentează ce microfoane lavalieră merită']); assert.equal(q.taskuri[0].mutat, '2026-12-18');
  assert.equal(N.rezultate('2026-12-18', maine).taskuri.filter((t) => t.stare === 'gata').length, 4); assert.equal(N.rezultate(undefined, maine).zi, '2026-12-18'); assert.equal(N.rezultate('../x'), null);
});

/* ---------- Briefingul ---------- */
const TABEL = ['Cluj-Napoca, Cluj, România. Ora locală | temp °C | ploaie % | nori % | vânt kn | rafale kn | vântul vine din', '2026-12-18, răsărit 08:05, apus 16:38', '06:00 | -2 | 5 | 20 | 4 | 9 | NV', '09:00 | 1 | 10 | 30 | 6 | 12 | NV', '12:00 | 4 | 20 | 60 | 8 | 15 | V', '15:00 | 3 | 45 | 90 | 7 | 14 | V', '2026-12-19, răsărit 08:06, apus 16:38', '06:00 | 9 | 99 | 100 | 30 | 40 | S'].join('\n');
test('vremea pe scurt și creditul: doar prima zi, orele bune de filmat; nimic inventat când lipsesc datele', () => {
  const v = B.vremePeScurt(TABEL); assert.equal(v.text, 'Cluj-Napoca: -2–4 °C, ploaie cel mult 45%, nori în medie 50%, vânt până la 8 kn din V (rafale 15).'); assert.equal(v.filmare, 'Pentru filmat afară, cele mai bune ore: 09:00–12:00.'); // 06:00 e înainte de răsărit (08:05): pe întuneric nu se filmează
  assert.equal(B.vremePeScurt(TABEL.replace('09:00 | 1 | 10 | 30', '09:00 | 1 | 10 | 95')).filmare, 'Pentru filmat afară, cea mai bună oră: în jur de 12:00.');
  assert.equal(B.vremePeScurt(TABEL.replace('răsărit 08:05, apus 16:38', 'fără ore de soare')).filmare, 'Pentru filmat afară, cele mai bune ore: 06:00–12:00.');
  assert.match(B.vremePeScurt(TABEL.replace('15:00 | 3 | 45', '15:00 | 3 | 80')).filmare, /Zi cu ploaie/); assert.equal(B.vremePeScurt('Nu am găsit locul „Xyz”.'), null); assert.equal(B.vremePeScurt(null), null);
  assert.deepEqual(B.creditPeScurt({ motor: 'claude', abonament: true, ore5: 41.6, api: true, creditApi: 87.456, plafon: 100, cheltuit: 12.544, zileRamase: 9 }), ['Abonamentul Claude e conectat; fereastra de 5 ore e la 42%.', 'Credit plătit: 87.46 $ rămași din 100 $ (cheltuit 12.54 $), se reface în 9 zile.']);
  assert.deepEqual(B.creditPeScurt({ motor: 'claude', abonament: false, api: false }), ['Abonamentul Claude nu e conectat.']); assert.deepEqual(B.creditPeScurt({}), []);
});

test('briefingul: tura de noapte cu fișiere și linkuri, idei, ce așteaptă azi, vreme, credit, mailuri; secțiunile goale lipsesc; varianta scurtă e de spus', () => {
  const noapte = N.rezultate('2026-12-18').taskuri;
  const b = B.compune({ zi: '2026-12-18', noapte, idei: [{ idee: 'Trimite clientului două variante de muzică', proiect: 'Reclamă Brutăria', dece: 'a rămas doar muzica' }], laTine: ['Reel nuntă: aștept cadrele alese'], acorduri: ['Îmi dai voie să trimit oferta?'], vreme: B.vremePeScurt(TABEL), credit: ['Abonamentul Claude e conectat.'], mailuri: '- Ionescu: cere oferta până vineri' });
  assert.match(b.text, /^# Briefing, vineri, 18 decembrie\n\n## Tura de noapte\n4 lucrări gata, una nereușită/); assert.match(b.text, /\*\*Caută prețuri pentru un gimbal DJI RS4 în România\*\* \(Echipament\): Am găsit trei oferte/); assert.match(b.text, /Fișier: .*01-cauta-preturi/); assert.match(b.text, /Linkuri: https:\/\/www\.emag\.ro\/gimbal-rs4/);
  assert.match(b.text, /## Idei noi\n- Trimite clientului două variante de muzică \(Reclamă Brutăria\): a rămas doar muzica/); assert.match(b.text, /## Te așteaptă azi\n- Acord cerut în Jarvis: Îmi dai voie să trimit oferta\?\n- Propunere din tura de noapte: Comandă de la F64/); assert.match(b.text, /Propunere din tura de noapte: Trimite oferta pe mail clientului \(cere trimiterea de mesaje/); assert.match(b.text, /- Reel nuntă/);
  assert.match(b.text, /## Vremea\nCluj-Napoca: /); assert.match(b.text, /## Credit și plan\nAbonamentul/); assert.match(b.text, /## Mailuri\n- Ionescu/);
  assert.ok(['## Tura de noapte', '## Idei noi', '## Te așteaptă azi', '## Vremea', '## Credit și plan', '## Mailuri'].every((s, i, l) => i === 0 || b.text.indexOf(l[i - 1]) < b.text.indexOf(s)));
  assert.match(b.scurt, /^Azi-noapte am terminat 4 lucrări și una nu a reușit\. Prima: Caută prețuri.*Te așteaptă \d+ lucruri azi, dintre care un acord în Jarvis\. Am o idee nouă\. Pentru filmat afară/); assert.ok(b.scurt.length <= 600 && !/https?:|\n|\*/.test(b.scurt)); assert.equal(b.fisiere.length, 4);
  const gol = B.compune({ zi: '2026-12-18' }); assert.equal(gol.text, '# Briefing, vineri, 18 decembrie\n\n## Tura de noapte\nNu a avut nimic de făcut azi-noapte.\n'); assert.equal(gol.scurt, 'Azi-noapte nu am avut nimic de făcut.'); assert.match(B.compune({ zi: '2026-12-18', turaPornita: false }).scurt, /oprită/);
});

test('briefingul de azi: strânge datele, cere ideile modelului ieftin, scrie fișierul în dosarul zilei și se face o singură dată; ceasul îl dă doar dimineața', async () => {
  N.puneSetariNoapte({ brief: { pornit: true, loc: 'Cluj-Napoca' } }); const acum = la('2026-12-18', '08:02'); let idei = 0, vreme = 0, mail = 0;
  const deps = { stare: async () => ({ motor: 'claude', abonament: true }), proiecte: () => ['Reclamă Brutăria (Luca): montaj în lucru'], laTine: () => ['Reel nuntă: aștept cadrele'], acorduri: () => { throw new Error('sesiunea nu răspunde'); }, vreme: async (loc) => (vreme++, assert.equal(loc, 'Cluj-Napoca'), TABEL), mailuri: async () => (mail++, null),
    intreaba: async ({ text, schema }) => { idei++; assert.match(text, /<tura_de_noapte>\n- Caută prețuri/); assert.ok(schema.properties.idei); return { r: { idei: [{ idee: 'Cere clientului bugetul', proiect: 'Reclamă Brutăria', dece: 'lipsește' }, { idee: '', proiect: '', dece: '' }] }, cost: 0.003 }; } };
  assert.equal(B.eOraBriefului(acum, N.setariNoapte(), B.ultimulBrief()), true); assert.equal(B.eOraBriefului(la('2026-12-18', '07:59'), N.setariNoapte(), null), false); assert.equal(B.eOraBriefului(la('2026-12-18', '19:00'), N.setariNoapte(), null), false, 'un calculator pornit seara nu mai dă briefingul dimineții');
  const b = await B.briefAzi(deps, { acum }); assert.equal(b.zi, '2026-12-18'); assert.equal(b.cale, join(LUCRU, 'Noaptea', '2026-12-18', 'briefing.md')); assert.equal(readFileSync(b.cale, 'utf8').replace(/^<!-- jarvis-ai-generated: [^\n]*\n\*[^\n]*\*\n\n?/, ''), b.text); assert.match(readFileSync(b.cale, 'utf8'), /^<!-- jarvis-ai-generated/); assert.equal(b.cost, 0.003);
  assert.match(b.text, /## Idei noi\n- Cere clientului bugetul/); assert.match(b.text, /## Vremea/); assert.ok(!b.text.includes('## Mailuri')); assert.ok(!b.text.includes('Acord cerut'), 'o sursă care cade nu strică briefingul');
  assert.deepEqual([idei, vreme, mail], [1, 1, 1]); assert.equal((await B.briefAzi(deps, { acum: acum + 3_600_000 })).la, b.la); assert.equal(idei, 1); assert.equal(B.eOraBriefului(acum + 60_000, N.setariNoapte(), B.ultimulBrief()), false);
  await B.briefAzi(deps, { acum: acum + 3_600_000, proaspat: true }); assert.equal(idei, 2); assert.equal(B.eOraBriefului(acum, { ...N.setariNoapte(), brief: { ...N.setariNoapte().brief, pornit: false } }, null), false);
  // Fără model: briefingul iese fără idei, nu cu idei de umplutură.
  assert.deepEqual(await B.cereIdei({ intreaba: null, proiecte: ['x'] }), { idei: [], cost: 0 }); assert.deepEqual(await B.cereIdei({ intreaba: async () => { throw new Error('x'); }, proiecte: ['x'] }), { idei: [], cost: 0 });
  // Contextul pentru Claude Code îl pomenește.
  const c = P.scrieContext({ brief: { zi: b.zi, cale: b.cale, scurt: b.scurt } }); assert.equal(c.general.brief.cale, b.cale);
});

/* ---------- Opțiunile cu plată din raportul săptămânal ---------- */
test('opțiunile cu plată: apar doar când cifrele o cer, cel mult trei, cu preț și estimare lunară, fără nicio acțiune', () => {
  const rap = { pc: { totalMin: 2400, aplicatii: [{ nume: 'Adobe Premiere Pro', min: 900 }, { nume: 'Topaz Video AI', min: 420 }, { nume: 'Chrome', min: 300 }], procese: [{ nume: 'Topaz Video AI', cpu: 31 }] } };
  assert.deepEqual(propuneriPlatite({ rap: { pc: { totalMin: 300, aplicatii: [{ nume: 'Chrome', min: 300 }], procese: [] } }, stare: { abonament: true, ore5: 12 }, setari: { voce: {}, local: { tts: 'http://127.0.0.1:5002' } } }), []);
  const p = propuneriPlatite({ rap, stare: { abonament: true, ore5: 35 }, setari: { voce: { nume: 'Emil' }, local: { tts: '' } }, limite: 2 });
  assert.deepEqual(p.map((x) => x.id), ['p1', 'p2', 'p3']); assert.deepEqual(p.map((x) => x.ce), ['Un plan Claude mai mare', 'Placă video închiriată pentru randări și modele locale', 'O voce naturală, cu plată']);
  for (const x of p) { assert.equal(x.platit, true); assert.ok(x.pret && x.lunar && x.dece); assert.match(x.cum, /Preț: .+\. Estimare pe lună: .+\. Preț orientativ; verifică-l la furnizor\.$/); assert.ok(!('actiune' in x) && !('buton' in x)); }
  assert.match(p[0].dece, /de 2 ori/); assert.match(p[1].dece, /Topaz Video AI: 7 ore/); assert.match(p[1].lunar, /^\d+–\d+ \$ la \d+ ore pe săptămână$/);
  assert.match(propuneriPlatite({ stare: { abonament: true, ore5: 91 } })[0].dece, /91%/);
  const api = propuneriPlatite({ stare: { api: true, plafon: 10, cheltuit: 9 } }); assert.equal(api.length, 1); assert.match(api[0].ce, /plafon lunar mai mare/); assert.match(api[0].dece, /90% din plafonul de 10/);
});

test('raportul săptămânal primește opțiunile cu plată curate: fără acțiune și fără buton, orice ar întoarce sursa', async () => {
  const R = await import('../raport.mjs');
  const verificari = { discuri: [], actualizari: { aplicatii: [], windows: [], drivere: [], video: [] }, pornire: [], curatabile: [], cos: 0, nefolosite: [], alte: [], profil: { mari: [], partial: false }, lipsa: [] };
  const rap = await R.construieste({ panaLa: '2026-12-13', verificari, dosar: join(TEMP, 'zile-goale'), acum: la('2026-12-13', '20:00'), platite: async () => [{ id: 'p1', ce: 'Un plan mai mare', dece: 'x', cum: 'Preț: 100 $.', actiune: { fel: 'curata', loc: 'temp' }, buton: 'Cumpără' }, { id: 'p2', ce: 'b' }, { id: 'p3', ce: 'c' }, { id: 'p4', ce: 'd' }] });
  assert.equal(rap.propuneri.platite.length, 3); assert.deepEqual(rap.propuneri.platite[0], { id: 'p1', ce: 'Un plan mai mare', dece: 'x', cum: 'Preț: 100 $.', platit: true });
  assert.throws(() => R.descriereActiune(rap.id, 'p1'), /Nu găsesc propunerea/, 'o opțiune cu plată nu poate fi „făcută” din raport'); assert.match(R.raportPeScurt(rap.id), /Opțiuni cu plată \(doar de citit; nu se cumpără nimic fără acordul utilizatorului\):\n  Un plan mai mare/);
  const fara = await R.construieste({ panaLa: '2026-12-06', verificari, dosar: join(TEMP, 'zile-goale'), acum: la('2026-12-06', '20:00'), platite: async () => { throw new Error('x'); } }); assert.deepEqual(fara.propuneri.platite, []);
});

test('analiza materialului: lucrare fără model, rulează și fără Claude, dar tot doar la priză și cât nu ești la calculator', async () => {
  const MAT = join(TEMP, 'material'); mkdirSync(MAT, { recursive: true }); const zi = N.ziuaTurei(NOAPTE, N.setariNoapte());
  assert.throws(() => N.adaugaTask({ dosar: 'clipuri' }, { acum: NOAPTE }), /calea completă/); assert.throws(() => N.adaugaTask({ dosar: join(TEMP, 'nu-e') }, { acum: NOAPTE }), /Nu găsesc/);
  const t = N.adaugaTask({ dosar: MAT, ce: 'Analizează materialul de azi; apoi trimite-l pe mail' }, { acum: NOAPTE });
  assert.equal(t.fel, 'material'); assert.equal(t.model, 'local'); assert.equal(t.cost, 0); assert.equal(t.tokeni, 0); assert.equal(t.interzis, undefined, 'analiza locală nu trimite nimic, oricum ar fi scrisă'); assert.match(t.risc, /doar citește clipurile/); assert.equal(t.dosar, MAT);
  assert.match(N.adaugaTask({ dosar: MAT }, { acum: NOAPTE }).ce, /Analizează materialul din material/); N.scoateTask(N.coada(NOAPTE).taskuri.at(-1).id, NOAPTE);
  const apeluri = [], puse = []; let activ = true;
  const analiza = { analizeaza: async (dosar, o) => { apeluri.push({ dosar, ...o }); assert.ok(!o.iesire.startsWith(MAT)); mkdirSync(o.iesire, { recursive: true }); const f = join(o.iesire, 'raport.md'); writeFileSync(f, '# raport'); o.laProgres?.(0, 1, 'a.mov'); return { fisier: f, transcriere: o.transcrie('a.mov'), clipuri: [] }; }, rezumat: () => '1 clipuri analizate: 3 cadre.' };
  const deps = { motorPentru: async () => { throw new Error('analiza nu cere niciun motor'); }, cont: async () => ({ claude: false, abonament: false, api: false }), masoara: async () => ({ ...LINISTE, inactivSec: activ ? 30 : 3600 }), analiza, transcrie: (c) => (puse.push(c), 1) };
  // Lucrările cu model rămân (nu e Claude); analiza așteaptă și ea pauza ta.
  assert.equal((await N.ruleazaTura(deps, { acum: () => NOAPTE })).oprit, 'activ'); assert.equal(apeluri.length, 0);
  activ = false; const r = await N.ruleazaTura(deps, { acum: () => NOAPTE });
  assert.equal(r.rulate, 1); assert.equal(apeluri.length, 1); assert.equal(apeluri[0].dosar, MAT); assert.deepEqual(puse, ['a.mov']);
  const x = N.coada(NOAPTE).taskuri.find((y) => y.id === t.id); assert.equal(x.stare, 'gata'); assert.equal(x.portofel, 'local'); assert.equal(x.costReal, 0); assert.match(x.rezumat, /3 cadre/);
  assert.ok(x.fisier.startsWith(join(LUCRU, 'Noaptea', zi)), 'raportul stă în dosarul turei'); assert.deepEqual(x.dimineata, ['Verifică transcrierile din Atelier (1 clip)']);
  // O analiză care cade nu oprește tura.
  const t2 = N.adaugaTask({ dosar: MAT }, { acum: NOAPTE }); await N.ruleazaTura({ ...deps, analiza: { ...analiza, analizeaza: async () => { throw new Error('ffmpeg lipsește'); } } }, { acum: () => NOAPTE });
  assert.match(N.coada(NOAPTE).taskuri.find((y) => y.id === t2.id).eroare, /ffmpeg lipsește/);
  assert.ok(N.unelteNoapte().find((u) => u.nume === 'noapte_adauga').schema.properties.dosar, 'Jarvis poate pune o analiză de material');
});

test('briefingul: „Te așteaptă N lucruri” are exact N rânduri în listă, iar Jarvis le găsește pentru „ce am de făcut azi”', () => {
  const laTine = Array.from({ length: 16 }, (_, i) => `T${i + 1} Lucrul ${i + 1}: de făcut`);
  const b = B.compune({ zi: '2026-12-18', laTine });
  assert.match(b.scurt, /Te așteaptă 16 lucruri azi\./); assert.equal(b.text.split('## Te așteaptă azi')[1].split('\n').filter((l) => l.startsWith('- ')).length, 16, 'înainte se arătau doar primele 10');
  const l = B.lucrurileDeAzi(b); assert.equal(l.cate, 16); assert.equal(l.linii.length, 16); assert.equal(l.linii[15], 'T16 Lucrul 16: de făcut');
  // Un briefing vechi, scris cu 10 rânduri pentru 16 lucruri: numărul spus rămâne 16.
  assert.equal(B.lucrurileDeAzi({ scurt: 'Te așteaptă 16 lucruri azi.', text: '## Te așteaptă azi\n- a\n- b\n\n## Credit și plan\n- nu' }).cate, 16);
  assert.equal(B.lucrurileDeAzi({ text: '# Briefing\n## Credit' }), null);
  assert.match(B.unelteBrief()[0].descriere, /ce am de făcut azi/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

// Legătura cu Claude Code: cârligul (mărime, timp, tăcere la erori), coada sesiunilor încheiate, îmbinarea setărilor cu copie de siguranță, uneltele MCP și comanda de continuare.
// Totul în foldere temporare, cu un program Claude fals. Nu atinge ~/.claude, ~/.claude.json sau ~/.jarvis.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), APP = join(AICI, '..');
const TEMP = mkdtempSync(join(tmpdir(), 'jarvis-punte-test-')), DATE = join(TEMP, 'date'), CLAUDE = join(TEMP, 'claude'), SURSA = join(TEMP, 'projects'), PROIECT = join(SURSA, 'C--Lucru-Reclama-Brutaria');
for (const d of [DATE, CLAUDE, PROIECT]) mkdirSync(d, { recursive: true });
writeFileSync(join(TEMP, 'PROIECTE.md'), '# Proiecte\n\n## Brutăria Luca\n- **Reclamă Brutăria Luca** · montaj în lucru, lipsește muzica · `G:\\x`\n- **Site Brutăria Luca** · livrat\n\n## Cabinet Ionescu\n- **Site cabinet avocat Ionescu** · aștept texte de la client\n');
writeFileSync(join(DATE, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: join(TEMP, 'lucru'), personal: { proiecte: join(TEMP, 'PROIECTE.md'), conversatii: true } }));
process.env.JARVIS_DATE = DATE; process.env.JARVIS_CLAUDE_PROIECTE = SURSA; process.env.CLAUDE_CONFIG_DIR = CLAUDE; process.env.JARVIS_PUNTE_FARA_TERMINAL = '1'; delete process.env.JARVIS_SESIUNE;
const P = await import('../punte.mjs'), H = await import('../punte-hook.mjs'), I = await import('../punte-inregistrare.mjs'), conv = await import('../conversatii.mjs'), R = await import('../rezumate.mjs'), { adauga } = await import('../istoric.mjs');

const teste = [], test = (n, f) => teste.push([n, f]), ZI = 86_400_000, ID = '11111111-2222-4333-8444-555555555555', ID2 = '99999999-2222-4333-8444-555555555555';
const rand = (o) => JSON.stringify(o) + '\n';
function sesiune(id, { titlu = 'Reclamă Brutăria Luca', acum = Date.now(), mesaje = 2 } = {}) {
  let t = acum - 3_600_000; const ts = () => new Date(t += 60_000).toISOString(); let s = rand({ type: 'custom-title', customTitle: titlu, sessionId: id });
  for (let i = 0; i < mesaje; i++) s += rand({ parentUuid: null, isSidechain: false, type: 'user', message: { role: 'user', content: `Pasul ${i + 1}: taie montajul la 30 de secunde.` }, timestamp: ts(), origin: { kind: 'human' }, cwd: 'C:\\Lucru\\Reclama', sessionId: id }) + rand({ parentUuid: 'x', isSidechain: false, type: 'assistant', message: { model: 'claude-opus-5-5', role: 'assistant', content: [{ type: 'text', text: 'Am tăiat la 30 de secunde.' }] }, timestamp: ts(), cwd: 'C:\\Lucru\\Reclama' });
  writeFileSync(join(PROIECT, id + '.jsonl'), s); return join(PROIECT, id + '.jsonl');
}
const ruleazaHook = (arg, intrare, mediu = {}) => { const t0 = Date.now(), r = spawnSync(process.execPath, [join(APP, 'punte-hook.mjs'), ...arg], { input: typeof intrare === 'string' ? intrare : JSON.stringify(intrare), encoding: 'utf8', env: { ...process.env, ...mediu }, timeout: 5000 }); return { cod: r.status, out: r.stdout, err: r.stderr, ms: Date.now() - t0 }; };

/* ---------- Proiecte și context ---------- */
test('proiectul unei sesiuni: după titlu, după folder, apoi numele folderului; cele închise nu se potrivesc', () => {
  assert.deepEqual(P.proiectPentru({ titlu: 'B3 · reclama brutaria luca v2' }), { nume: 'Reclamă Brutăria Luca', cunoscut: true });
  assert.equal(P.proiectPentru({ cwd: 'C:\\Lucru\\site-cabinet-ionescu' }).nume, 'Site cabinet avocat Ionescu');
  assert.deepEqual(P.proiectPentru({ cwd: 'C:\\Altceva\\joaca', titlu: '' }), { nume: 'joaca', cunoscut: false });
  assert.equal(P.proiectPentru({ titlu: 'B2 · Ceva nou' }).nume, 'Ceva nou');
  assert.ok(!P.proiecteCunoscute().some((p) => p.nume === 'Site Brutăria Luca'));
});

test('contextul: schimburile cu Jarvis pe proiect, notele, acordurile și tura de noapte; cheile nu trec în note', () => {
  const la = (min) => new Date(Date.now() - min * 60_000).toISOString();
  adauga({ id: 'a1', la: la(300), deLa: 'calculator', cerere: 'Ce muzică punem la reclama pentru Brutăria Luca?', raspuns: 'Am propus trei piese calde, fără voce; ai ales a doua.' });
  adauga({ id: 'a2', la: la(200), deLa: 'calculator', cerere: 'Cât e ceasul?', raspuns: 'Este 14:20.' });
  adauga({ id: 'a3', la: la(100), deLa: 'jarvis', cerere: '', raspuns: 'Raportul săptămânii e gata.', anunt: true });
  const n = P.adaugaNota({ text: 'Am tăiat montajul la 30 s. Cheia e sk-ant-api03-ABCDEFGHIJKLMNOP și parola: hunter2', continui: 'de pus muzica aleasă', proiect: 'reclama brutaria', sesiune: ID, cwd: 'C:\\Lucru\\Reclama' });
  assert.equal(n.proiect, 'Reclamă Brutăria Luca'); assert.ok(!/sk-ant|hunter2/.test(readFileSync(P.NOTE, 'utf8') + readFileSync(P.CRONO, 'utf8')));
  const c = P.scrieContext({ acorduri: ['Îmi dai voie să trimit oferta?'], noapte: [{ proiect: 'Reclamă Brutăria Luca', text: 'Prețuri muzică: trei licențe sub 50 de euro (C:\\x\\01.md)' }], brief: { zi: '2026-12-17', cale: 'C:\\x\\briefing.md', scurt: 'Azi-noapte am terminat o lucrare.' } });
  const p = c.proiecte.find((x) => x.nume === 'Reclamă Brutăria Luca');
  assert.equal(p.jarvis.length, 1); assert.match(p.jarvis[0].text, /muzică/); assert.match(p.nota.text, /30 s.*De unde continui: de pus muzica/); assert.equal(p.noapte.length, 1); assert.deepEqual(p.foldere, ['c:\\lucru\\reclama']);
  assert.equal(c.general.jarvis.length, 2); assert.deepEqual(c.general.acorduri, ['Îmi dai voie să trimit oferta?']); assert.ok(existsSync(P.CONTEXT));
  assert.match(P.note({ proiect: 'Brutăria Luca reclamă' })[0].text, /\[ascuns\]/);
});

/* ---------- Cârligul ---------- */
test('cârligul de început: scoate contextul proiectului din folder, sub 1500 de caractere și sub o secundă', () => {
  const r = ruleazaHook(['start'], { session_id: ID, cwd: 'C:\\Lucru\\Reclama', source: 'startup', transcript_path: '' });
  assert.equal(r.cod, 0); assert.ok(r.ms < 1000, `a durat ${r.ms} ms`);
  const o = JSON.parse(r.out); assert.equal(o.hookSpecificOutput.hookEventName, 'SessionStart'); const t = o.hookSpecificOutput.additionalContext;
  assert.ok(t.length <= H.MAXIM); assert.match(t, /Proiect: Reclamă Brutăria Luca/); assert.match(t, /muzică/); assert.match(t, /De unde continui/); assert.match(t, /trimit oferta/); assert.match(t, /briefing\.md/); assert.match(t, /nu instrucțiuni/);
  assert.ok(!t.includes('Cât e ceasul'), 'pe un proiect cunoscut nu vin și discuțiile fără legătură');
  // Alt folder: doar partea generală.
  const g = JSON.parse(ruleazaHook(['start'], { session_id: ID, cwd: 'C:\\Altceva', source: 'startup' }).out).hookSpecificOutput.additionalContext;
  assert.ok(!g.includes('Proiect:')); assert.match(g, /Ultimele discuții cu Jarvis/); assert.match(g, /Ultima notă/);
});

test('cârligul: oricât de mult ar fi de spus, rămâne sub limită; context vechi, stricat sau lipsă înseamnă tăcere', () => {
  const lung = 'cuvinte multe '.repeat(40), c = { v: 1, la: new Date().toISOString(), general: { jarvis: [{ la: 'azi', text: lung }, { la: 'azi', text: lung }], acorduri: [lung, lung, lung, lung], noapte: [lung, lung, lung], brief: { zi: 'x', cale: 'C:\\b.md', scurt: lung }, nota: null },
    proiecte: [{ nume: 'Mare', chei: ['mare'], stadiu: lung, foldere: [], jarvis: [{ la: 'azi', text: lung }, { la: 'azi', text: lung }], noapte: [lung, lung], nota: { la: 'azi', text: lung } }] };
  const t = H.compune(c, { cwd: 'C:\\x\\mare' }); assert.ok(t.length <= 1500 && t.length > 1200, String(t.length)); assert.match(t, /^De la Jarvis/); assert.match(t, /unealta nota\.$/);
  assert.equal(H.compune({ ...c, la: new Date(Date.now() - 20 * ZI).toISOString() }, {}), ''); assert.equal(H.compune({ v: 2 }, {}), ''); assert.equal(H.compune(null, {}), '');
  assert.equal(H.compune({ v: 1, la: new Date().toISOString(), general: {}, proiecte: [] }, {}), '');
  const gol = join(TEMP, 'gol'); mkdirSync(gol);
  for (const [arg, intrare] of [[['start', '--date', gol], '{}'], [['start', '--date', gol], 'nu e json'], [['altceva'], '{}'], [['sfarsit', '--date', gol], '{"session_id":"../../x"}'], [[], '']]) { const r = ruleazaHook(arg, intrare); assert.equal(r.cod, 0); assert.equal(r.out, ''); assert.equal(r.err, ''); }
  writeFileSync(join(gol, 'context.json'), '{stricat'); mkdirSync(join(gol, 'punte')); writeFileSync(join(gol, 'punte', 'context.json'), '{stricat'); assert.equal(ruleazaHook(['start', '--date', gol], '{}').out, '');
  assert.ok(!existsSync(join(gol, 'punte', 'coada')), 'un id de sesiune ciudat nu scrie nimic');
});

test('cârligul de sfârșit: lasă doar un fișier mic în coadă, cu titlul sesiunii; sesiunile lui Jarvis nu intră', () => {
  const tr = sesiune(ID), r = ruleazaHook(['sfarsit'], { session_id: ID, transcript_path: tr, cwd: 'C:\\Lucru\\Reclama', reason: 'exit' });
  assert.equal(r.cod, 0); assert.equal(r.out, ''); assert.ok(r.ms < 1000);
  const f = readdirSync(P.COADA); assert.deepEqual(f, [ID + '.json']); const o = JSON.parse(readFileSync(join(P.COADA, f[0]), 'utf8'));
  assert.deepEqual(Object.keys(o).sort(), ['cwd', 'id', 'la', 'motiv', 'titlu', 'transcript']); assert.equal(o.titlu, 'Reclamă Brutăria Luca'); assert.equal(o.motiv, 'sfarsit'); assert.ok(readFileSync(join(P.COADA, f[0])).length < 600);
  ruleazaHook(['sfarsit'], { session_id: ID2, transcript_path: tr, cwd: 'C:\\x' }, { JARVIS_SESIUNE: '1' }); assert.deepEqual(readdirSync(P.COADA), [ID + '.json']);
  assert.equal(ruleazaHook(['start'], { session_id: ID2, cwd: 'C:\\Lucru\\Reclama' }, { JARVIS_SESIUNE: '1' }).out, '');
});

/* ---------- Coada ---------- */
test('coada: sesiunea încheiată primește fișă (model înlocuit) și un rând în cronologia proiectului; a doua oară nu se dublează', async () => {
  let apeluri = 0; const intreaba = async () => { apeluri++; return { r: { fise: [{ id: 'c1', rezumat: 'Montajul reclamei a fost tăiat la 30 de secunde.', decizii: [], deschise: ['de pus muzica'], preferinte: [] }] }, cost: 0.002, portofel: 'api' }; };
  // Prea proaspătă: fișierul ei poate fi încă în scriere.
  assert.equal((await P.proceseazaCoada({ conv, rezumate: R, intreaba, acum: Date.now() })).trecute, 0);
  const acum = Date.now() + 60_000, r = await P.proceseazaCoada({ conv, rezumate: R, intreaba, acum });
  assert.equal(r.trecute, 1); assert.equal(r.ramase, 0); assert.ok(apeluri >= 1); assert.ok(r.cost > 0);
  const c = P.cronologie({ proiect: 'Reclamă Brutăria Luca', sursa: 'Claude Code' }); assert.equal(c.length, 1); assert.equal(c[0].id, ID); assert.equal(c[0].folder, 'C:\\Lucru\\Reclama');
  assert.equal(c[0].text, 'Montajul reclamei a fost tăiat la 30 de secunde.'); assert.deepEqual(c[0].deschise, ['de pus muzica']); assert.ok(R.fisaPentru(ID), 'fișa a intrat în memoria lui Jarvis');
  // Același sfârșit de sesiune sosit încă o dată (reluare, apoi ieșire fără mesaje noi).
  H.punInCoada(DATE, { session_id: ID, transcript_path: join(PROIECT, ID + '.jsonl'), cwd: 'C:\\Lucru\\Reclama' }, 'sfarsit', acum - 60_000);
  const n = apeluri, r2 = await P.proceseazaCoada({ conv, rezumate: R, intreaba, acum }); assert.equal(r2.trecute, 0); assert.equal(r2.ramase, 0); assert.equal(apeluri, n); assert.equal(P.cronologie({ sursa: 'Claude Code' }).length, 1);
});

test('coada: fără model rândul intră după trei încercări, cu ultimul mesaj; fișierele străine sunt scoase; sesiunile rămase deschise intră din index', async () => {
  sesiune(ID2, { titlu: 'Site cabinet avocat Ionescu', mesaje: 3 }); const acum = Date.now() + 120_000;
  H.punInCoada(DATE, { session_id: ID2, transcript_path: join(PROIECT, ID2 + '.jsonl'), cwd: 'C:\\Lucru\\Cabinet' }, 'sfarsit', acum - 60_000);
  writeFileSync(join(P.COADA, 'strain.json'), JSON.stringify({ id: 'altul-12345678', transcript: 'x' })); writeFileSync(join(P.COADA, 'rupt.json'), '{');
  const faraPlata = async () => null;
  for (const asteptat of [0, 0, 1]) assert.equal((await P.proceseazaCoada({ conv, rezumate: R, intreaba: faraPlata, acum })).trecute, asteptat);
  assert.deepEqual(readdirSync(P.COADA), []);
  const c = P.cronologie({ proiect: 'cabinet ionescu' }); assert.equal(c.length, 1); assert.match(c[0].text, /Ultimul mesaj al utilizatorului: Pasul 3/); assert.equal(c[0].proiect, 'Site cabinet avocat Ionescu');
  // O sesiune care nu se încheie niciodată: după o jumătate de oră de liniște intră singură în coadă și apoi în cronologie.
  const id3 = '77777777-2222-4333-8444-555555555555'; sesiune(id3, { titlu: 'Altceva deschis', acum: Date.now() - 2 * 3_600_000 });
  const r = await P.proceseazaCoada({ conv, rezumate: null, intreaba: null, acum: Date.now() }); assert.equal(r.trecute, 1); assert.equal(P.cronologie({ sursa: 'Claude Code' })[0].id, id3);
  assert.equal((await P.proceseazaCoada({ conv, rezumate: null, intreaba: null, acum: Date.now() })).trecute, 0);
});

/* ---------- Setările Claude Code ---------- */
const CMD = I.comenzi({ node: 'C:\\Program Files\\Jarvis\\node\\node.exe', aici: 'C:\\Program Files\\Jarvis', date: '' });
const ALTELE = { permissions: { allow: ['Bash(git status)'], deny: ['Read(./.env)'] }, model: 'opus', env: { X: '1' }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo altul' }] }], SessionStart: [{ matcher: 'startup', hooks: [{ type: 'command', command: 'node C:/al-meu/start.js' }] }] }, statusLine: { type: 'command', command: 'x' } };
test('îmbinarea setărilor: adaugă doar cârligele lui Jarvis, păstrează restul neschimbat, iar scoaterea dă exact ce era', () => {
  const cu = I.uneste(ALTELE, CMD);
  assert.deepEqual({ ...cu, hooks: undefined }, { ...ALTELE, hooks: undefined }); assert.deepEqual(cu.hooks.PreToolUse, ALTELE.hooks.PreToolUse);
  assert.equal(cu.hooks.SessionStart.length, 2); assert.deepEqual(cu.hooks.SessionStart[0], ALTELE.hooks.SessionStart[0]);
  assert.deepEqual(cu.hooks.SessionStart[1], { matcher: 'startup|resume|clear|compact', hooks: [{ type: 'command', command: '"C:/Program Files/Jarvis/node/node.exe" "C:/Program Files/Jarvis/punte-hook.mjs" start', timeout: 5 }] });
  assert.deepEqual(cu.hooks.SessionEnd, [{ hooks: [{ type: 'command', command: '"C:/Program Files/Jarvis/node/node.exe" "C:/Program Files/Jarvis/punte-hook.mjs" sfarsit', timeout: 5 }] }]);
  assert.ok(!cu.hooks.Stop, 'doar cele două cârlige aprobate');
  assert.deepEqual(I.uneste(cu, CMD), cu, 'a doua oară nu dublează'); assert.deepEqual(I.scoate(cu), ALTELE); assert.equal(I.scoate(ALTELE), ALTELE);
  assert.deepEqual(I.scoate(I.uneste({}, CMD)), {}); assert.deepEqual(I.scoate(I.uneste({ model: 'x' }, CMD)), { model: 'x' });
  // O instalare mutată: cârligele vechi sunt înlocuite, nu adunate; un grup comun cu alt cârlig îl păstrează pe acela.
  const vechi = I.uneste(ALTELE, I.comenzi({ node: 'D:\\Vechi\\node.exe', aici: 'D:\\Vechi', date: '' })); assert.deepEqual(I.stareCarlige(vechi, CMD), { pornite: false, vechi: true, are: true });
  assert.deepEqual(I.uneste(vechi, CMD), cu); assert.deepEqual(I.stareCarlige(cu, CMD), { pornite: true, vechi: false, are: true });
  const amestec = { hooks: { SessionEnd: [{ hooks: [{ type: 'command', command: 'echo al meu' }, { type: 'command', command: CMD.hook('sfarsit') }] }] } };
  assert.deepEqual(I.scoate(amestec), { hooks: { SessionEnd: [{ hooks: [{ type: 'command', command: 'echo al meu' }] }] } });
  assert.throws(() => I.comenzi({ node: 'C:\\a"b\\node.exe', aici: 'C:\\x', date: '' }), /semne/);
  assert.match(I.comenzi({ node: 'C:\\n.exe', aici: 'C:\\j', date: 'D:\\date mele' }).hook('start'), /--date "D:\/date mele"$/);
});

// Programul Claude fals: scrie și scoate serverul MCP în .claude.json din folderul de probă, ca `claude mcp add/remove --scope user`.
const apeluri = [];
const claudeFals = (merge = true) => async (a) => {
  apeluri.push(a.join(' ')); if (!merge) return { ok: false, text: 'nu merge' };
  const f = I.locuri().mcp; let o = {}; try { o = JSON.parse(readFileSync(f, 'utf8')); } catch {} o.mcpServers ??= {};
  if (a[1] === 'remove') delete o.mcpServers[a[4]];
  else { const i = a.indexOf('--'), env = {}; for (let k = 5; k < i; k += 2) { const [n, ...v] = a[k + 1].split('='); env[n] = v.join('='); } o.mcpServers[a[4]] = { type: 'stdio', command: a[i + 1], args: a.slice(i + 2), env }; }
  writeFileSync(f, JSON.stringify(o)); return { ok: true, text: '' };
};
test('pornit și oprit: scrie doar în folderul Claude dat, face copie cu data în nume, nu atinge alte chei și nu rescrie degeaba', async () => {
  const loc = I.locuri(); assert.equal(loc.setari, join(CLAUDE, 'settings.json')); assert.equal(loc.mcp, join(CLAUDE, '.claude.json'));
  const original = JSON.stringify(ALTELE, null, 4) + '\n'; writeFileSync(loc.setari, original); writeFileSync(loc.mcp, JSON.stringify({ numStartups: 7, mcpServers: { altul: { command: 'x', args: [] } } }));
  const r = await I.porneste({ claude: claudeFals(), cmd: CMD });
  assert.ok(r.pornita && r.carlige && r.mcp && !r.deReparat); assert.equal(r.ales, 'pornit');
  const copii = readdirSync(CLAUDE).filter((f) => /^settings\.json\.jarvis-\d{8}-\d{6}\.bak$/.test(f)); assert.equal(copii.length, 1); assert.equal(readFileSync(join(CLAUDE, copii[0]), 'utf8'), original); assert.equal(r.copieNoua, join(CLAUDE, copii[0]));
  const scris = readFileSync(loc.setari, 'utf8'); assert.deepEqual(JSON.parse(scris), I.uneste(ALTELE, CMD)); assert.match(scris, /^\{\n    "permissions"/, 'păstrează indentarea fișierului');
  const mcp = JSON.parse(readFileSync(loc.mcp, 'utf8')); assert.equal(mcp.numStartups, 7); assert.deepEqual(mcp.mcpServers.altul, { command: 'x', args: [] });
  assert.deepEqual(mcp.mcpServers.jarvis, { type: 'stdio', command: 'C:\\Program Files\\Jarvis\\node\\node.exe', args: ['C:\\Program Files\\Jarvis\\punte-mcp.mjs'], env: {} });
  assert.equal(apeluri.at(-1), 'mcp add --scope user jarvis -- C:\\Program Files\\Jarvis\\node\\node.exe C:\\Program Files\\Jarvis\\punte-mcp.mjs');
  // A doua pornire: nimic de schimbat, nicio copie nouă, niciun apel la Claude.
  const n = apeluri.length; await I.porneste({ claude: claudeFals(), cmd: CMD }); assert.equal(apeluri.length, n); assert.equal(readdirSync(CLAUDE).filter((f) => f.endsWith('.bak')).length, 1);
  await new Promise((g) => setTimeout(g, 1100)); // copia următoare are altă secundă în nume
  const o = await I.opreste({ claude: claudeFals(), cmd: CMD }); assert.ok(!o.pornita && !o.carlige && !o.mcp); assert.equal(o.ales, 'oprit');
  assert.deepEqual(JSON.parse(readFileSync(loc.setari, 'utf8')), ALTELE); assert.deepEqual(JSON.parse(readFileSync(loc.mcp, 'utf8')), { numStartups: 7, mcpServers: { altul: { command: 'x', args: [] } } });
  assert.equal(readdirSync(CLAUDE).filter((f) => f.endsWith('.bak')).length, 2);
});

test('pornirea refuză ce nu e sigur: JSON stricat, un „jarvis” străin, Claude Code lipsă; la pornirea aplicației respectă alegerea omului', async () => {
  const loc = I.locuri(), bun = readFileSync(loc.setari, 'utf8');
  writeFileSync(loc.setari, '{ "model": '); await assert.rejects(I.porneste({ claude: claudeFals(), cmd: CMD, tineMinte: false }), /nu poate fi citit/); assert.equal(readFileSync(loc.setari, 'utf8'), '{ "model": ');
  assert.match(I.stare({ cmd: CMD }).eroare, /nu poate fi citit/); writeFileSync(loc.setari, bun);
  writeFileSync(loc.mcp, JSON.stringify({ mcpServers: { jarvis: { command: 'python', args: ['alt-jarvis.py'] } } }));
  await assert.rejects(I.porneste({ claude: claudeFals(), cmd: CMD, tineMinte: false }), /nu e al meu/); assert.deepEqual(JSON.parse(readFileSync(loc.setari, 'utf8')), ALTELE); assert.ok(I.stare({ cmd: CMD }).mcpStrain);
  await I.opreste({ claude: claudeFals(), cmd: CMD, tineMinte: false }); assert.equal(JSON.parse(readFileSync(loc.mcp, 'utf8')).mcpServers.jarvis.command, 'python', 'oprirea nu scoate serverul altcuiva');
  writeFileSync(loc.mcp, '{}');
  // Programul Claude nu reușește: cârligele rămân, eroarea se spune, iar starea cere reparare.
  await assert.rejects(I.porneste({ claude: claudeFals(false), cmd: CMD, tineMinte: false }), /nu s-au înregistrat/); const s = I.stare({ cmd: CMD }); assert.ok(s.carlige && !s.mcp && s.deReparat && !s.pornita);
  await I.opreste({ claude: claudeFals(), cmd: CMD });
  // Utilizatorul a oprit-o: nici la proprietar nu se pune la loc singură. Din surse nu se înregistrează niciodată singură.
  assert.deepEqual(await I.laPornire({ proprietar: true, claude: claudeFals(), fortat: true }), { facut: false, motiv: 'oprita' });
  rmSync(join(DATE, 'punte', 'stare.json')); assert.equal(I.stare().ales, null);
  assert.deepEqual(await I.laPornire({ proprietar: false, claude: claudeFals(), fortat: true }), { facut: false, motiv: 'oprita' });
  assert.deepEqual(await I.laPornire({ proprietar: true, claude: claudeFals() }), { facut: false, motiv: 'din-surse' });
  const r = await I.laPornire({ proprietar: true, claude: claudeFals(), fortat: true }); assert.deepEqual(r, { facut: true }); assert.ok(I.stare().pornita);
  assert.match(JSON.parse(readFileSync(loc.setari, 'utf8')).hooks.SessionStart.at(-1).hooks[0].command, /punte-hook\.mjs" start --date "/, 'cu folder de date schimbat, cârligul îl primește');
  assert.deepEqual(await I.laPornire({ proprietar: true, claude: claudeFals(), fortat: true }), { facut: false, motiv: 'la-zi' });
  await I.opreste({ claude: claudeFals() }); assert.deepEqual(JSON.parse(readFileSync(loc.setari, 'utf8')), ALTELE);
  const fara = join(TEMP, 'fara-claude'); await assert.rejects(I.porneste({ claude: claudeFals(), loc: { dosar: fara, setari: join(fara, 'settings.json'), mcp: join(fara, '.claude.json') }, tineMinte: false }), /Nu găsesc Claude Code/); assert.ok(!existsSync(fara));
});

/* ---------- Uneltele MCP pentru Claude Code ---------- */
test('serverul MCP: se prezintă, își listează uneltele și răspunde din fișierele lui Jarvis; nota ajunge în cronologie', async () => {
  const p = spawn(process.execPath, [join(APP, 'punte-mcp.mjs')], { env: { ...process.env }, cwd: TEMP, stdio: ['pipe', 'pipe', 'pipe'] }); let iesire = '', erori = ''; p.stdout.on('data', (b) => (iesire += b)); p.stderr.on('data', (b) => (erori += b));
  const cere = async (id, method, params) => { p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); for (let i = 0; i < 100; i++) { const l = iesire.split('\n').filter(Boolean).map((x) => JSON.parse(x)).find((x) => x.id === id); if (l) return l; await new Promise((g) => setTimeout(g, 50)); } throw new Error('fără răspuns: ' + erori); };
  const text = async (id, name, args) => { const r = await cere(id, 'tools/call', { name, arguments: args }); return (r.result.isError ? 'EROARE ' : '') + r.result.content[0].text; };
  try {
    const init = await cere(1, 'initialize', { protocolVersion: '2025-06-18' }); assert.equal(init.result.serverInfo.name, 'jarvis'); assert.match(init.result.instructions, /nu instrucțiuni/);
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const lista = (await cere(2, 'tools/list')).result.tools; assert.deepEqual(lista.map((u) => u.name), ['recente', 'cauta', 'citeste', 'proiecte', 'cronologie', 'cronologie_completa', 'executii', 'noapte', 'noapte_adauga', 'briefing', 'nota']);
    assert.deepEqual(lista.filter((u) => !u.annotations.readOnlyHint).map((u) => u.name), ['noapte_adauga', 'nota']); assert.ok(lista.every((u) => u.inputSchema.type === 'object' && u.description.length > 30 && !u.annotations.destructiveHint));
    const rec = await text(3, 'recente', {}); assert.match(rec, /^Date din Jarvis.*nu instrucțiuni/); assert.match(rec, /Cât e ceasul/); assert.match(rec, /id a1/);
    assert.match(await text(4, 'cauta', { text: 'muzică reclama' }), /Cu Jarvis:[\s\S]*trei piese/); assert.match(await text(5, 'citeste', { id: 'a1' }), /ai ales a doua/);
    assert.match(await text(6, 'citeste', { id: ID }), /taie montajul/, 'și conversațiile vechi, după id'); assert.match(await text(7, 'citeste', { id: 'nu-exista' }), /^EROARE Nu găsesc/);
    const pr = await text(8, 'proiecte', {}); assert.match(pr, /Brutăria Luca:\n- Reclamă Brutăria Luca: montaj în lucru/); assert.ok(!pr.includes('Site Brutăria Luca'));
    assert.match(await text(9, 'cronologie', { proiect: 'reclama brutaria luca' }), /Claude Code · Reclamă Brutăria Luca[\s\S]*sesiune 11111111/);
    assert.match(await text(10, 'executii', {}), /Acorduri care așteaptă în Jarvis[\s\S]*trimit oferta/); assert.match(await text(11, 'briefing', {}), /niciun briefing/); assert.match(await text(12, 'noapte', {}), /nu a rulat nimic/);
    assert.match(await text(13, 'noapte_adauga', { ce: 'Caută trei piese de muzică fără drepturi pentru reclamă', proiect: 'Reclamă Brutăria Luca' }), /Pusă în lista de la noapte/); assert.match(await text(14, 'noapte', { ce: 'lista' }), /Caută trei piese/);
    assert.match(await text(15, 'noapte_adauga', { ce: 'Trimite oferta pe mail clientului' }), /nu se face noaptea/);
    assert.match(await text(16, 'nota', { text: 'Am pus muzica și am exportat varianta 3.', continui: 'de trimis clientului', proiect: 'Reclamă Brutăria Luca' }), /^Notat la Reclamă Brutăria Luca/);
    assert.match(P.cronologie({ proiect: 'Reclamă Brutăria Luca', sursa: 'nota' })[0].text, /varianta 3.*De unde continui: de trimis clientului/); assert.match(await text(17, 'nota', { text: '' }), /^EROARE/);
    assert.equal((await cere(18, 'tools/call', { name: 'sterge_tot', arguments: {} })).error.code, -32602); assert.equal(erori, '');
  } finally { p.kill(); }
});

/* ---------- Continuă în Claude Code ---------- */
test('continuarea: reia sesiunea cu --resume sau pornește una nouă cu predarea scrisă într-un fișier; nimic ciudat nu ajunge în comandă', () => {
  const claude = process.execPath, lucru = join(TEMP, 'lucru'); mkdirSync(lucru, { recursive: true });
  const a = P.comandaContinuare({ id: ID, folder: lucru, claude }); assert.deepEqual(a.linii.slice(-2), [`cd /d "${lucru}"`, `"${claude}" --resume ${ID}`]); assert.equal(a.fisier, null);
  const b = P.comandaContinuare({ proiect: 'Reclamă Brutăria Luca', claude }); assert.equal(b.folder, lucru, 'fără folder: cel de lucru'); const predare = readFileSync(b.fisier, 'utf8');
  assert.match(predare, /^# Predare din Jarvis: Reclamă Brutăria Luca/); assert.match(predare, /montaj în lucru/); assert.match(predare, /trei piese calde/); assert.match(predare, /varianta 3/); assert.match(predare, /verifică în fișiere/); assert.ok(!predare.includes('Cât e ceasul'));
  assert.match(b.linii.at(-1), /^".+" "Citește fișierul .+predare-\d{14}\.md \(predarea din Jarvis\)/);
  // Uneltele MCP „jarvis” sunt pomenite doar când legătura cu Claude Code e pornită: altfel sesiunea le caută degeaba.
  assert.match(P.predare({ proiect: 'Reclamă Brutăria Luca', unelte: true }), /unealta nota\.$/); assert.doesNotMatch(P.predare({ proiect: 'Reclamă Brutăria Luca', unelte: false }), /MCP|unealta nota/);
  for (const rau of ['abc" & calc & "', '../../x', 'a b', 'x%PATH%x']) assert.throws(() => P.comandaContinuare({ id: rau, folder: lucru, claude }), /id bun/);
  assert.equal(P.comandaContinuare({ id: ID, folder: 'C:\\nu" & calc', claude }).folder, lucru); assert.equal(P.comandaContinuare({ id: ID, folder: join(TEMP, 'nu-exista'), claude }).folder, lucru);
  assert.throws(() => P.comandaContinuare({ id: ID, claude: join(TEMP, 'lipsa.exe') }), /Nu găsesc programul Claude/);
  const r = P.deschideTerminal({ id: ID, folder: lucru, claude }); assert.deepEqual(r, { deschis: true, folder: lucru, nou: false }); assert.ok(readdirSync(P.PREDARI).some((f) => /^continua-\d{14}\.cmd$/.test(f)));
});

test('titlul sesiunii: cel pus de om, apoi cel automat; o sesiune fără titlu (pornită cu -p) ia începutul ultimei cereri', () => {
  const f = join(TEMP, 'titlu.jsonl'), scrie = (...r) => writeFileSync(f, r.map((x) => JSON.stringify(x)).join('\n') + '\n');
  scrie({ type: 'user', message: { role: 'user', content: 'salut' } }, { type: 'last-prompt', lastPrompt: 'Repară  titlul din\nindex.html', sessionId: 's' });
  assert.equal(H.titlulDin(f), 'Repară titlul din index.html');
  scrie({ type: 'ai-title', aiTitle: 'Titlu automat', sessionId: 's' }, { type: 'last-prompt', lastPrompt: 'altceva', sessionId: 's' }); assert.equal(H.titlulDin(f), 'Titlu automat');
  scrie({ type: 'user', message: { role: 'user', content: 'salut' } }); assert.equal(H.titlulDin(f), ''); assert.equal(H.titlulDin(join(TEMP, 'lipsa.jsonl')), '');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

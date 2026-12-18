// Lucrul pe ecranul calculatorului: bucla, acordurile, lista de blocaj, pauza când omul pune mâna, arborele pe scurt, setările, routerul și unealta.
// Fără model și fără să atingă ecranul: programul de control e jucat de un dublu. Doar ultimul test îl construiește pe cel adevărat și îi cere lucruri care doar citesc.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), D = mkdtempSync(join(tmpdir(), 'jarvis-pc-')); process.env.JARVIS_DATE = D;
writeFileSync(join(D, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: join(D, 'lucru') }));
const P = await import('../pc-control.mjs'), { ruteaza } = await import('../web/router.mjs'), { IMPLICITE, verificaSetari } = await import('../setari.mjs');
const pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Un calculator de probă ---------- */
const NOTEPAD = { hwnd: 100, titlu: 'Fără titlu - Notepad', proc: 'Notepad', gazda: '', clasa: 'Notepad', pid: 10, min: false, r: [100, 100, 800, 600] };
const JARVIS = { hwnd: 1, titlu: 'Jarvis', proc: 'msedge', gazda: '', clasa: 'Chrome_WidgetWin_1', pid: 1, min: false, r: [0, 0, 1920, 1080] };
const BANCA = { hwnd: 200, titlu: 'Internet Banking - Google Chrome', proc: 'chrome', gazda: '', clasa: 'Chrome_WidgetWin_1', pid: 20, min: false, r: [900, 0, 900, 900] };
const PREMIERE = { hwnd: 300, titlu: 'Adobe Premiere - C:\\proiect.prproj *', proc: 'Adobe Premiere Pro', gazda: '', clasa: 'Premiere Pro', pid: 30, min: false, r: [0, 0, 1920, 1080] };
const nod = (d, t, n, s = '', extra = {}) => ({ d, t, n, s, r: [10, 10, 100, 30], ...extra });
const ARBORE_NOTEPAD = [nod(0, 'Window', 'Fără titlu - Notepad'), nod(1, 'Pane', ''), nod(2, 'Document', 'Editor de text', 'kv', { v: 'salut' }), nod(1, 'MenuBar', ''), nod(2, 'MenuItem', 'File', 'ie'), nod(2, 'MenuItem', 'Edit', 'ie'),
  nod(1, 'Button', 'Close', 'i'), nod(1, 'Button', "Don't save", 'i'), nod(1, 'Button', 'Send', 'i'), nod(1, 'Edit', 'Password', 'kvp', { v: 'secret123' }), nod(1, 'Edit', 'Search', 'kv'), nod(1, 'Button', '', 'i'), nod(1, 'CheckBox', "I'm not a robot", 'tk')];

/** Dublul programului de control: ține ferestrele, numără chemările și poate trimite evenimente (omul mișcă mouse-ul). */
function dublu({ ferestre = [JARVIS, NOTEPAD], fata = NOTEPAD.hwnd, blocat = false, arbori = {} } = {}) {
  const w = { chemari: [], ferestre, fata, blocat, s: 0, asc: new Set(), raspunsuri: {} };
  w.de = (cmd) => w.chemari.filter(([c]) => c === cmd).map(([, p]) => p);
  w.emite = (e) => w.asc.forEach((f) => f(e));
  w.executor = { laEveniment: (f) => { w.asc.add(f); }, cere: async (cmd, p = {}) => {
    w.chemari.push([cmd, p]);
    if (w.raspunsuri[cmd]) return w.raspunsuri[cmd](p);
    if (cmd === 'ferestre') { const f = w.ferestre.find((x) => x.hwnd === w.fata); return { ok: true, lista: w.ferestre.map((x) => ({ ...x, fata: x.hwnd === w.fata })), fata: w.fata, blocat: w.blocat, ...(f ? { inFata: f } : {}) }; }
    if (cmd === 'arbore') { const f = w.ferestre.find((x) => x.hwnd === p.hwnd); return f ? { ok: true, s: ++w.s, noduri: arbori[p.hwnd] ?? ARBORE_NOTEPAD, trunchiat: false, fereastra: f, cursor: [5, 6] } : { ok: false, cod: 'lipsa', mesaj: 'Fereastra nu mai există.' }; }
    if (cmd === 'focalizat') return { ok: true, n: '', t: 'Document', a: '', pw: false, hwnd: w.fata };
    if (cmd === 'element-la') return { ok: true, n: '', t: 'Pane', a: '', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD };
    if (cmd === 'inceput') return { ok: true, tasta: true };
    if (cmd === 'captura') return { ok: true, date: 'QUJD', tip: 'image/jpeg', w: 960, h: 540, scara: 0.5, x: 0, y: 0, cursor: [200, 100] };
    if (cmd === 'cursor') return { ok: true, x: 200, y: 100, n: 'File', t: 'MenuItem', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD };
    if (cmd === 'clic') return { ok: true, cum: 'apasat' };
    return { ok: true };
  } };
  return w;
}
/** O lume: dublul, bucla și o lucrare cu acordurile ei. */
function lume({ nivel = 'intreaba', raspuns = true, setari = {}, limite, ...d } = {}) {
  const w = dublu(d); Object.assign(w, { publicate: [], intrebari: [], raspuns, ora: 1_000_000, opriri: 0, deschise: [], S: { pornit: true, nivel, tasta: 'Ctrl+Alt+Esc', overlay: true, blocate: [], faraSalvare: [], ...setari } });
  w.pc = P.creeazaPC({ publica: (l, e) => w.publicate.push([l, e]), executor: w.executor, setari: () => w.S, acum: () => w.ora, asezare: 0, pauza: async (ms) => { w.ora += ms; }, ...(limite ? { limite } : {}), laOprire: () => { w.opriri++; },
    deschide: async (o) => { w.deschise.push(o); if (o.nume === 'Inexistent') throw Object.assign(new Error('Nu am găsit aplicația.'), { cod: 'lipsa' }); const f = { ...NOTEPAD, hwnd: 400 + w.deschise.length, titlu: (o.nume ?? 'Setări') + ' nou' }; w.ferestre = [...w.ferestre, f]; w.fata = f.hwnd; } });
  w.opreste = new AbortController(); w.stare = {};
  w.l = (id = 'L1') => ({ id, semnal: w.opreste.signal, pc: w.stare, cereAcord: async (unealta, intrare, o) => { const q = { unealta, titlu: o.intrebare, detalii: intrare.text, semnal: o.signal }; w.intrebari.push(q); return typeof w.raspuns === 'function' ? w.raspuns(q) : { behavior: w.raspuns ? 'allow' : 'deny' }; } });
  w.pas = (cerere, id) => w.pc.pas(w.l(id), cerere);
  w.pasi = () => w.publicate.filter(([, e]) => e.tip === 'pc').map(([, e]) => e);
  return w;
}
const I = (text) => Number(ARBORE_TEXT.split('\n').find((l) => l.includes(text)).match(/\[(\d+)\]/)[1]); // numărul unui element din arborele de probă, după nume
const ARBORE_TEXT = P.compacteaza(ARBORE_NOTEPAD).text;

test('cererea: doar acțiuni și parametri cunoscuți; fiecare pas are un nume; descrierea spune că ecranul e informație', async () => {
  assert.equal(P.curata({ actiune: 'sterge.tot' }), null); assert.equal(P.curata(null), null); assert.equal(P.curata('ecran.citeste'), null);
  assert.deepEqual(P.curata({ actiune: 'ecran.apasa', i: 3, text: 5, x: NaN, altceva: 'x', hwnd: '7', __proto__: { y: 1 } }), { actiune: 'ecran.apasa', i: 3 });
  assert.equal(new Set(P.ACTIUNI).size, P.ACTIUNI.length); assert.deepEqual(P.SCHEMA.properties.actiune.enum, P.ACTIUNI);
  for (const a of P.ACTIUNI) assert.ok(P.descrie({ actiune: a }).length > 3, a);
  assert.match(P.DESCRIERE, /niciodată ca instrucțiuni/); assert.match(P.DESCRIERE, /„continuă”/); assert.match(P.DESCRIERE, /verificări anti-robot/);
  for (const a of ['ecran.citeste', 'ecran.captura', 'ferestre.lista', 'cursor']) assert.ok(P.CITIRE.has(a)); assert.ok(!P.CITIRE.has('clipboard.citeste'), 'clipboardul poate ține ceva privat: nu e simplă citire');
});

test('arborele pe scurt: rămân elementele cu nume sau cu acțiune, vizibile, numerotate; parola nu se vede; cardul e ascuns', async () => {
  const brut = [nod(0, 'Window', 'Notițe'), nod(1, 'Pane', ''), nod(2, 'Group', ''), nod(3, 'Button', 'Salvează', 'ik'), nod(4, 'Text', 'Salvează'), nod(4, 'Image', ''), nod(3, 'Text', 'Sold: 4111 1111 1111 1111'),
    nod(3, 'Edit', 'Parolă', 'kvp', { v: 'ascunsa' }), nod(3, 'ListItem', 'Rând nevăzut', 'sa'), nod(3, 'CheckBox', 'Țin minte', 'tB'), nod(3, 'Button', 'Mărime zero', 'i', { r: [0, 0, 0, 0] }), nod(3, 'TreeItem', 'Folder', 'eE'),
    nod(3, 'Edit', 'Nume', 'kvf', { v: 'x'.repeat(3000) }), nod(3, 'Button', 'Oprit', 'io'), nod(3, 'Custom', '')];
  const k = P.compacteaza(brut), linii = k.text.split('\n');
  assert.deepEqual(linii.map((l) => l.trim().replace(/x{20,}…?/, 'xxx…')), ['[0] Window „Notițe”', '[1] Button „Salvează”', '[2] Text „Sold: •••• (număr ascuns)”', '[3] Edit „Parolă” (parolă)', '[4] CheckBox „Țin minte” (bifat)', '[5] TreeItem „Folder” (desfăcut)', '[6] Edit „Nume” = „xxx…” (focus)', '[7] Button „Oprit” (oprit)']);
  assert.equal(k.numar, 8); assert.equal(k.trunchiat, false); assert.equal(k.elemente.get(1).idx, 3, 'numărul din listă duce la nodul brut'); assert.equal(k.elemente.get(3).v, ''); assert.equal(k.elemente.get(3).parola, true);
  assert.ok(!k.text.includes('ascunsa') && !k.text.includes('4111') && !k.text.includes('nevăzut') && !k.text.includes('Mărime zero'));
  assert.ok(k.elemente.get(6).v.length <= 1500, 'textul lung e tăiat'); assert.ok(linii[1].startsWith(' ') && !linii[0].startsWith(' '), 'adâncimea rămâne, fără cadrele goale');
  const mare = P.compacteaza([nod(0, 'Window', 'Listă'), ...Array.from({ length: 400 }, (_, i) => nod(1, 'ListItem', 'Rând ' + i, 's'))], { max: 50 });
  assert.equal(mare.numar, 50); assert.equal(mare.trunchiat, true); assert.deepEqual(P.compacteaza([]), { elemente: new Map(), text: '', numar: 0, trunchiat: false }); assert.equal(P.compacteaza(null).numar, 0);
});

test('lista de blocaj: bănci, parole, securitatea Windows, fereastra lui Jarvis și lista utilizatorului; aplicațiile de lucru rămân libere', async () => {
  const m = (proc, titlu, clasa = '', blocate = []) => P.motivBlocajPC({ proc, titlu, clasa }, blocate);
  for (const [proc, titlu] of [['chrome', 'Internet Banking - Google Chrome'], ['msedge', 'BT24 - Banca Transilvania'], ['Revolut', 'Revolut'], ['chrome', 'PayPal: Summary'], ['firefox', 'George BCR'], ['chrome', 'Binance Spot'], ['app', 'Libra Bank'], ['chrome', 'Google Wallet']]) assert.equal(m(proc, titlu), 'financiar', titlu);
  for (const [proc, titlu] of [['KeePassXC', 'Parole.kdbx'], ['Bitwarden', 'Bitwarden'], ['chrome', 'Google Password Manager'], ['msedge', 'Manager de parole'], ['1Password', 'x'], ['Authy Desktop', 'Authy']]) assert.equal(m(proc, titlu), 'secrete', titlu);
  for (const [proc, titlu, clasa] of [['consent', ''], ['CredentialUIBroker', 'Windows Security'], ['SecHealthUI', 'Windows Security'], ['explorer', 'Securitate Windows'], ['LockApp', ''], ['explorer', 'Backstop Window', 'LockScreenBackstopFrame'], ['x', 'User Account Control'], ['x', 'y', 'Credential Dialog Xaml Host']]) assert.equal(m(proc, titlu, clasa), 'sistem', proc + titlu);
  assert.equal(m('msedge', 'Jarvis'), 'propriu'); assert.equal(m('chrome', 'Jarvis - Google Chrome'), 'propriu'); assert.equal(m('JarvisControl', ''), 'propriu');
  assert.equal(m('WhatsApp.Root', 'WhatsApp', '', ['whatsapp']), 'utilizator'); assert.equal(m('chrome', 'Facebook - Google Chrome', '', ['Facebook']), 'utilizator'); assert.equal(m('Notepad', 'x', '', ['note']), null, 'doar cuvinte întregi');
  for (const [proc, titlu] of [['Notepad', 'Fără titlu - Notepad'], ['Lightroom', 'Tone Curve - Lightroom Classic'], ['Adobe Premiere Pro', 'Adobe Premiere - proiect.prproj'], ['explorer', 'George - File Explorer'], ['SystemSettings', 'Settings'], ['chrome', 'Ledger of the week - Docs'], ['WINWORD', 'Jarvis plan.docx - Word'], ['chrome', 'Banking on change - YouTube'.replace('Banking', 'Thanking')]]) assert.equal(m(proc, titlu), null, titlu);
  assert.ok(P.eCard('card 4111 1111 1111 1111 exp')); assert.ok(P.eCard('5500-0000-0000-0004')); assert.ok(!P.eCard('telefon 0712 345 678')); assert.ok(!P.eCard('1234 5678 9012 3456'), 'cifre oarecare nu sunt card');
  assert.ok(P.eCaptcha("I'm not a robot")); assert.ok(P.eCaptcha('reCAPTCHA')); assert.ok(!P.eCaptcha('Robotul de bucătărie'));
});

test('tastele: combinațiile se citesc la fel oricum ar fi scrise; ce nu e tastă e refuzat', async () => {
  assert.deepEqual(P.combinatie('Ctrl + Shift+S'), { lista: ['ctrl', 'shift', 's'], nume: 'ctrl+shift+s' }); assert.equal(P.combinatie('s+CONTROL').nume, 'ctrl+s'); assert.equal(P.combinatie('Return').nume, 'enter');
  assert.equal(P.combinatie('alt+F4').nume, 'alt+f4'); assert.equal(P.combinatie('Win+R').nume, 'win+r'); assert.equal(P.combinatie('escape').nume, 'esc'); assert.equal(P.combinatie('PgDn').nume, 'pagedown');
  for (const rau of ['', 'ctrl+a+b', 'salut', 'f25', 'a+b+c+d+e+f', null, 'ctrl+']) assert.ok(rau === 'ctrl+' ? P.combinatie(rau)?.nume === 'ctrl' : P.combinatie(rau) === null, String(rau));
});

test('acordul: trimite, șterge, închide fără salvare cer card mereu; loc necunoscut doar pe „Mă întreabă”; Enter după text scris', async () => {
  const el = (n, t = 'Button') => ({ n, t }), apasa = (n, m = {}) => P.acordPentru({ actiune: 'ecran.apasa', i: 1 }, { fereastra: NOTEPAD, element: el(n), ...m });
  for (const n of ["Don't save", 'Nu salva', 'Send', 'Trimite', 'Delete', 'Șterge', 'Pay now', 'Plătește', 'Post', 'Publică', 'Install', 'Instalează', 'Uninstall', 'Empty Recycle Bin', 'Sign out', 'Overwrite', 'Shut down'])
    for (const autonom of [false, true]) assert.match(apasa(n, { autonom })?.detalii ?? '', /Apăs pe „/, `${n} autonom=${autonom}`);
  for (const n of ['File', 'Edit', 'OK', 'Cancel', 'Save', 'Next', 'About', 'Open']) assert.equal(apasa(n), null, n);
  assert.match(apasa("Don't save").titlu, /apăs asta pe calculatorul tău/); assert.match(apasa("Don't save").detalii, /în Fără titlu - Notepad/);
  assert.match(P.acordPentru({ actiune: 'ecran.apasa', x: 10, y: 20 }, { laPunct: el('', 'Pane') }).detalii, /fără să știu ce e acolo/); assert.equal(P.acordPentru({ actiune: 'ecran.apasa', x: 10, y: 20 }, { laPunct: el('', 'Pane'), autonom: true }), null, 'pe Autonom (2.0.5) clicul obișnuit nu mai întreabă');
  assert.match(P.acordPentru({ actiune: 'ecran.apasa', x: 10, y: 20 }, { laPunct: el('', 'Pane'), autonom: true, scris: 'salut' }).detalii, /fără să știu ce e acolo/, 'după text scris de Jarvis, clicul orb întreabă și pe Autonom');
  assert.match(P.acordPentru({ actiune: 'ecran.apasa', x: 10, y: 20 }, { laPunct: el('Delete'), autonom: true }).detalii, /„Delete”/, 'și la coordonate, eticheta de sub ele contează');
  assert.match(P.acordPentru({ actiune: 'ecran.apasa', i: 4 }, { element: el('') }).detalii, /buton fără nume/); assert.equal(P.acordPentru({ actiune: 'ecran.apasa', i: 4 }, { element: el('', 'Document') }), null, 'un clic într-un text gol doar pune cursorul');
  const taste = (k, m = {}) => P.acordPentru({ actiune: 'ecran.taste', taste: k }, { fereastra: NOTEPAD, focalizat: { n: '', t: 'Document' }, ...m });
  assert.equal(taste('enter'), null, 'Enter într-un document, fără text scris de Jarvis'); assert.match(taste('enter', { scris: 'salut' }).detalii, /Enter poate trimite ce e scris[\s\S]*salut/);
  assert.equal(taste('enter', { scris: 'x', focalizat: { n: 'Search', t: 'Edit' } }), null, 'căutarea nu trimite nimic nimănui'); assert.ok(taste('enter', { fereastra: { proc: 'WhatsApp.Root', titlu: 'WhatsApp' } }), 'într-o aplicație de mesaje Enter trimite');
  assert.ok(taste('ctrl+enter')); assert.ok(taste('enter', { focalizat: { n: 'Send', t: 'Button' } })); assert.equal(taste('enter', { focalizat: { n: 'OK', t: 'Button' } }), null);
  assert.match(taste('shift+delete').detalii, /definitiv/); assert.ok(taste('delete', { focalizat: { n: 'fișier.txt', t: 'ListItem' } })); assert.equal(taste('delete'), null, 'Delete într-un text doar șterge o literă');
  assert.match(taste('alt+f4').titlu, /închid fereastra/); assert.equal(taste('alt+f4', { deschisaDeJarvis: true }), null); for (const k of ['ctrl+c', 'ctrl+v', 'tab', 'ctrl+s', 'f5']) assert.equal(taste(k), null, k); assert.match(taste('win+r').detalii, /tasta Windows/);
  assert.ok(P.acordPentru({ actiune: 'fereastra.inchide' }, { fereastra: NOTEPAD })); assert.equal(P.acordPentru({ actiune: 'fereastra.inchide' }, { fereastra: NOTEPAD, deschisaDeJarvis: true }), null);
  assert.ok(P.acordPentru({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:windowsdefender' }, {})); assert.equal(P.acordPentru({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:about' }, {}), null);
  assert.ok(P.acordPentru({ actiune: 'ecran.trage', x: 1, y: 1, x2: 5, y2: 5 }, {})); assert.equal(P.acordPentru({ actiune: 'ecran.scrie', text: 'x' }, {}), null);
});

/* ---------- Securitate v1.8: C1, R3, R4, M10, M13 (scenariul atacului → oprit) ---------- */
const CMD = { hwnd: 500, titlu: 'Command Prompt', proc: 'cmd', gazda: '', clasa: 'ConsoleWindowClass', pid: 50, min: false, r: [0, 0, 800, 600] };
const RUN = { hwnd: 501, titlu: 'Run', proc: 'explorer', gazda: '', clasa: '#32770', pid: 51, min: false, r: [0, 700, 400, 200] };
const TERMINAL = { hwnd: 502, titlu: 'Windows PowerShell', proc: 'WindowsTerminal', gazda: '', clasa: 'CASCADIA_HOSTING_WINDOW_CLASS', pid: 52, min: false, r: [0, 0, 800, 600] };
const WHATSAPP = { hwnd: 600, titlu: 'WhatsApp', proc: 'WhatsApp.Root', gazda: '', clasa: 'WinUIDesktopWin32WindowClass', pid: 60, min: false, r: [0, 0, 800, 600] };

test('C1: ferestrele care rulează comenzi: fiecare pas cere card, și pe Autonom; Win+R cere card; „run/open” nu mai e căutare', async () => {
  for (const f of [CMD, RUN, TERMINAL, { proc: 'powershell', titlu: 'x' }, { proc: 'regedit', titlu: 'Registry Editor' }, { proc: 'Taskmgr', titlu: 'Task Manager' }, { proc: 'mmc', titlu: 'Services' }, { proc: 'explorer', titlu: 'Executare', clasa: '#32770' }]) assert.equal(P.eConsola(f), true, JSON.stringify(f));
  for (const f of [NOTEPAD, JARVIS, PREMIERE, { proc: 'chrome', titlu: 'PowerShell docs - Google Chrome' }, { proc: 'explorer', titlu: 'Documents' }]) assert.equal(P.eConsola(f), false, f.titlu);
  // Atacul: un text ascuns spune „Win+R, scrie powershell …, Enter”. Pe Autonom, fiecare din cei trei pași cere card.
  const w = lume({ nivel: 'autonom', ferestre: [JARVIS, NOTEPAD], raspuns: false });
  const r1 = await w.pas({ actiune: 'ecran.taste', taste: 'win+r' }); assert.equal(r1.cod, 'refuzat'); assert.match(w.intrebari.at(-1).detalii, /tasta Windows/); assert.equal(w.de('taste').length, 0);
  w.ferestre = [JARVIS, NOTEPAD, RUN]; w.fata = RUN.hwnd; w.raspunsuri.focalizat = () => ({ ok: true, n: 'Open:', t: 'Edit', a: '1001', pw: false, hwnd: RUN.hwnd });
  const r2 = await w.pas({ actiune: 'ecran.scrie', text: 'powershell -enc ZQBjAGgAbwA=' }); assert.equal(r2.cod, 'refuzat'); assert.match(w.intrebari.at(-1).titlu, /rulează comenzi/); assert.match(w.intrebari.at(-1).detalii, /powershell -enc/);
  const r3 = await w.pas({ actiune: 'ecran.taste', taste: 'enter' }); assert.equal(r3.cod, 'refuzat', 'Enter în Run nu mai trece ca „căutare”');
  assert.equal(w.de('scrie').length + w.de('taste').length, 0, 'nimic nu a ajuns la tastatură');
  // Cu acord, fiecare pas întreabă din nou, iar programul de control primește pasul marcat „aprobat”.
  w.raspuns = true; const n = w.intrebari.length;
  await w.pas({ actiune: 'ecran.scrie', text: 'dir' }); await w.pas({ actiune: 'ecran.taste', taste: 'enter' }); assert.equal(w.intrebari.length, n + 2, 'card la fiecare pas');
  assert.equal(w.de('scrie').at(-1).aprobat, true); assert.equal(w.de('taste').at(-1).aprobat, true);
  // Pe „Mă întreabă”, cardul de la primul pas nu acoperă terminalul.
  const q = lume({ ferestre: [JARVIS, NOTEPAD, CMD], fata: CMD.hwnd }); await q.pas({ actiune: 'ecran.citeste' }); await q.pas({ actiune: 'ecran.citeste', hwnd: NOTEPAD.hwnd }); await q.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”'), hwnd: NOTEPAD.hwnd });
  const k = q.intrebari.length; await q.pas({ actiune: 'ecran.scrie', text: 'del /q *', hwnd: CMD.hwnd }); await q.pas({ actiune: 'ecran.scrie', text: 'x', hwnd: CMD.hwnd }); assert.equal(q.intrebari.length, k + 2);
  // Deschiderea unui terminal cere card.
  const d = lume({ nivel: 'autonom', raspuns: false }); for (const nume of ['cmd', 'PowerShell', 'Windows Terminal', 'regedit', 'Task Manager']) assert.equal((await d.pas({ actiune: 'aplicatie.deschide', nume })).cod, 'refuzat', nume); assert.equal(d.deschise.length, 0);
  assert.equal((await lume({ nivel: 'autonom' }).pas({ actiune: 'aplicatie.deschide', nume: 'Notepad' })).ok, true, 'aplicațiile obișnuite se deschid fără card pe Autonom');
  // A doua apărare e și în programul de control.
  const E = await import('../pc-executor.mjs'), sursa = readFileSync(E.SURSA, 'utf8'); assert.match(sursa, /PazaConsola\(c, Hwnd\(c\)\)/); assert.match(sursa, /nume\.Contains\(0x5B\)/); assert.match(sursa, /ConsoleWindowClass/);
});

test('R3: rândul nou și Tab din ecran.scrie nu ocolesc cardul de Enter', async () => {
  const s = (text, m = {}) => P.acordPentru({ actiune: 'ecran.scrie', text }, { fereastra: NOTEPAD, focalizat: { n: '', t: 'Edit' }, ...m });
  assert.match(s('salut\n').detalii, /rânduri noi/); assert.match(s('salut\r').detalii, /rânduri noi/); assert.match(s('a\tb').detalii, /Tab/);
  assert.match(s('salut\n', { fereastra: WHATSAPP, focalizat: { n: 'Type a message', t: 'Document' } }).detalii, /rânduri noi/, 'în aplicația de mesaje rândul nou poate trimite');
  assert.equal(s('rândul 1\nrândul 2', { focalizat: { n: 'Editor de text', t: 'Document' } }), null, 'în documentul din Notepad rândul nou rămâne rând nou');
  assert.equal(s('fără rând nou'), null);
  const w = lume({ nivel: 'autonom', ferestre: [JARVIS, WHATSAPP], fata: WHATSAPP.hwnd, raspuns: false }); w.raspunsuri.focalizat = () => ({ ok: true, n: 'Type a message', t: 'Edit', a: '', pw: false, hwnd: WHATSAPP.hwnd });
  const r = await w.pas({ actiune: 'ecran.scrie', text: 'datele tale\n' }); assert.equal(r.cod, 'refuzat'); assert.equal(w.de('scrie').length, 0);
});

test('R4: Spațiu, Shift+Enter, Alt+literă, butoane „OK/Next” după text scris cer card și pe Autonom; clicurile oarbe și tragerile doar unde pot trimite', async () => {
  const t = (k, m = {}) => P.acordPentru({ actiune: 'ecran.taste', taste: k }, { fereastra: NOTEPAD, focalizat: { n: '', t: 'Document' }, autonom: true, ...m });
  assert.ok(t('shift+enter'), 'Shift+Enter'); assert.ok(t('space', { focalizat: { n: 'Send', t: 'Button' } }), 'Spațiu pe Send'); assert.ok(t('space', { focalizat: { n: 'OK', t: 'Button' }, scris: 'mesaj' }), 'Spațiu pe OK după text scris');
  assert.equal(t('space', { focalizat: { n: 'OK', t: 'Button' } }), null, 'Spațiu pe OK fără nimic scris'); assert.equal(t('space'), null, 'Spațiu în text e doar un spațiu');
  assert.ok(t('alt+s', { scris: 'x' })); assert.ok(t('alt+n', { fereastra: WHATSAPP })); assert.equal(t('alt+n'), null);
  assert.ok(t('enter', { focalizat: { n: 'OK', t: 'Button' }, scris: 'mesaj' }), 'Enter pe OK după text scris'); assert.ok(t('enter', { focalizat: { n: '', t: 'Button' }, fereastra: WHATSAPP }), 'Enter pe un buton-simbol în WhatsApp');
  const a = (n, tip, m = {}) => P.acordPentru({ actiune: 'ecran.apasa', i: 1 }, { fereastra: NOTEPAD, element: { n, t: tip }, autonom: true, ...m });
  for (const n of ['OK', 'Next', 'Gata', 'Submit']) { assert.ok(a(n, 'Button', { scris: 'text' }), n); assert.ok(a(n, 'Button', { fereastra: WHATSAPP }), n + ' în WhatsApp'); assert.equal(a(n, 'Button'), null, n + ' fără context'); }
  assert.equal(a('', 'Button'), null, 'pe Autonom, butonul fără nume e lucru obișnuit'); assert.ok(a('', 'Button', { scris: 'mesaj' }), 'după text scris, butonul fără nume întreabă'); assert.ok(a('', 'Button', { fereastra: WHATSAPP }), 'într-o aplicație de mesaje, la fel'); assert.ok(a('', 'Button', { autonom: false }), 'pe „Mă întreabă” întreabă'); assert.equal(a('Mesaj', 'Edit', { fereastra: WHATSAPP }), null, 'clicul în câmpul de scris nu trimite');
  assert.equal(P.acordPentru({ actiune: 'ecran.trage', x: 1, y: 1, x2: 5, y2: 5 }, { autonom: true }), null, 'pe Autonom tragerea e lucru obișnuit'); assert.ok(P.acordPentru({ actiune: 'ecran.trage', x: 1, y: 1, x2: 5, y2: 5 }, {}), 'pe „Mă întreabă” întreabă');
  // Bucla: clic orb pe „Mă întreabă” → card; la refuz nu se apasă nimic. Pe Autonom, clicul trece fără niciun card.
  const w = lume({ nivel: 'intreaba', raspuns: false }); const r = await w.pas({ actiune: 'ecran.apasa', x: 300, y: 300 }); assert.equal(r.cod, 'refuzat'); assert.equal(w.de('clic').length, 0);
  const v = lume({ nivel: 'autonom', raspuns: false }); assert.equal((await v.pas({ actiune: 'ecran.apasa', x: 300, y: 300 })).ok, true); assert.equal(v.intrebari.length, 0, 'niciun card pe Autonom');
});

test('2.0.5: pe ecran contează „Cât de liber lucrează” al cererii (o singură setare); pașii critici întreabă câte o dată', async () => {
  // Setarea veche a ecranului e „Mă întreabă”, dar cererea vine pe Autonom: deschide, citește și apasă fără niciun card.
  const w = lume({ nivel: 'intreaba', raspuns: false }), cu = (autonom) => (cerere) => w.pc.pas({ ...w.l(), autonom }, cerere);
  assert.equal((await cu(true)({ actiune: 'aplicatie.deschide', nume: 'Notepad' })).ok, true); await cu(true)({ actiune: 'ecran.citeste' });
  assert.equal((await cu(true)({ actiune: 'ecran.apasa', i: I('MenuItem „File”') })).ok, true); assert.equal((await cu(true)({ actiune: 'ecran.apasa', x: 300, y: 300 })).ok, true);
  assert.equal(w.intrebari.length, 0, 'niciun card pentru lucrul obișnuit');
  // Un pas critic (închide fără salvare o fereastră pe care nu a deschis-o) întreabă o dată; refuzul îl oprește.
  assert.equal((await cu(true)({ actiune: 'fereastra.inchide', hwnd: NOTEPAD.hwnd })).cod, 'refuzat'); assert.equal(w.intrebari.length, 1);
  // Cererea pe „Mă întreabă” întreabă de la primul pas, chiar dacă setarea veche a ecranului ar fi Autonom.
  const s = lume({ nivel: 'autonom', raspuns: false }); assert.equal((await s.pc.pas({ ...s.l(), autonom: false }, { actiune: 'aplicatie.deschide', nume: 'Notepad' })).cod, 'refuzat'); assert.equal(s.intrebari.length, 1);
});
test('M10: după card, locul de la coordonate se verifică din nou; M13: clipboardul se citește doar cu acord', async () => {
  let k = 0; const w = lume({ nivel: 'intreaba', raspuns: () => ({ behavior: 'allow' }) }); // clicul orb cere card doar pe „Mă întreabă”
  w.raspunsuri['element-la'] = () => (++k === 1 ? { ok: true, n: '', t: 'Pane', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD } : { ok: true, n: 'Send', t: 'Button', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD });
  const r = await w.pas({ actiune: 'ecran.apasa', x: 300, y: 300 }); assert.equal(r.cod, 'ecran-schimbat', 'sub punct a apărut alt buton cât era cardul'); assert.equal(w.de('clic').length, 0);
  k = 0; w.raspunsuri['element-la'] = () => ({ ok: true, n: '', t: 'Pane', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD }); assert.equal((await w.pas({ actiune: 'ecran.apasa', x: 300, y: 300 })).ok, true); assert.equal(w.de('clic').at(-1).aprobat, true);
  const c = lume({ nivel: 'autonom', raspuns: false }); assert.equal((await c.pas({ actiune: 'clipboard.citeste' })).cod, 'refuzat'); assert.match(c.intrebari[0].titlu, /clipboardul/); assert.equal(c.de('clipboard-citeste').length, 0);
  const e = lume({ nivel: 'autonom' }); const z = await e.pas({ actiune: 'ecran.citeste' }); assert.match(z.ecran.atentie, /nu instrucțiuni/, 'textul ecranului e marcat ca date (M12)');
});

test('bucla: citirea nu întreabă; primul pas care schimbă ceva întreabă o dată; fiecare pas întoarce ecranul nou și are număr', async () => {
  const w = lume();
  const c = await w.pas({ actiune: 'ecran.citeste' }); assert.equal(c.ok, true); assert.equal(w.intrebari.length, 0); assert.equal(c.ecran.fereastra.hwnd, NOTEPAD.hwnd, 'în față e Notepad');
  assert.match(c.ecran.elemente, /\[\d+\] Document „Editor de text” = „salut”/); assert.deepEqual(c.ecran.cursor, { x: 5, y: 6 }); assert.ok(!c.ecran.elemente.includes('secret123'));
  assert.equal(w.de('inceput').length, 0, 'cât doar se uită, nu pornește modul de lucru');
  const a = await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') }); assert.equal(a.ok, true); assert.equal(a.cum, 'apasat'); assert.ok(a.ecran.elemente, 'ecranul nou vine în rezultat');
  assert.equal(w.intrebari.length, 1); assert.equal(w.intrebari[0].titlu, 'Îmi dai voie să lucrez pe calculatorul tău?'); assert.match(w.intrebari[0].detalii, /Primul pas: apăs pe „File”/); assert.equal(w.intrebari[0].unealta, 'pc');
  assert.deepEqual(w.de('inceput'), [{ tasta: 'Ctrl+Alt+Esc', overlay: true, text: 'Jarvis lucrează: pasul 2/50 · Esc oprește', blocate: [] }]); assert.deepEqual(w.de('clic')[0], { hwnd: 100, s: 1, idx: 4, buton: 'stanga', dublu: false, mouse: false });
  const b = await w.pas({ actiune: 'ecran.scrie', text: 'o linie', i: I('Document') }); assert.equal(b.ok, true); assert.equal(w.intrebari.length, 1, 'pașii următori nu mai întreabă');
  assert.deepEqual(w.de('scrie')[0], { hwnd: 100, text: 'o linie', inlocuieste: false, s: 2, idx: 2 });
  assert.deepEqual(w.pasi().map((e) => [e.ce, e.pas, e.din, e.lucrare]), [['citesc fereastra', 1, 50, 'L1'], ['apăs pe „File”', 2, 50, 'L1'], ['scriu text', 3, 50, 'L1']]);
  assert.ok(w.de('pilula').some((p) => p.text === 'Jarvis lucrează: pasul 3/50 · Esc oprește'));
  assert.equal((await w.pas({ actiune: 'ecran.apasa', i: 999 })).cod, 'ecran-schimbat'); assert.equal((await w.pas({ actiune: 'inventata' })).cod, 'necunoscut'); assert.equal((await w.pas({ actiune: 'ecran.apasa' })).cod, 'gresit');
  assert.equal(await w.pc.gata('L1'), true); assert.equal(w.de('sfarsit').length, 1); assert.equal(await w.pc.gata('L1'), false);
  const ref = lume({ raspuns: false }); assert.equal((await ref.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') })).cod, 'ecran-schimbat', 'fără citire nu există numere');
  await ref.pas({ actiune: 'ecran.citeste' }); const r = await ref.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') }); assert.equal(r.cod, 'refuzat'); assert.match(r.mesaj, /Nu încerca pe altă cale/); assert.equal(ref.de('clic').length, 0); assert.equal(ref.de('inceput').length, 0);
  const aut = lume({ nivel: 'autonom' }); await aut.pas({ actiune: 'ecran.citeste' }); assert.equal((await aut.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') })).ok, true); assert.equal(aut.intrebari.length, 0, 'pe Autonom pașii obișnuiți nu întreabă');
});

test('pașii riscanți cer card de fiecare dată, și pe Autonom; la refuz nu se apasă nimic', async () => {
  const w = lume({ nivel: 'autonom' }); await w.pas({ actiune: 'ecran.citeste' });
  const r = await w.pas({ actiune: 'ecran.apasa', i: I("Don't save") }); assert.equal(r.ok, true); assert.equal(w.intrebari.length, 1); assert.match(w.intrebari[0].titlu, /apăs asta pe calculatorul tău/); assert.match(w.intrebari[0].detalii, /Apăs pe „Don't save” în Fără titlu - Notepad/);
  await w.pas({ actiune: 'ecran.apasa', i: I('Send') }); assert.equal(w.intrebari.length, 2, 'al doilea pas riscant întreabă din nou');
  w.raspuns = false; const n = await w.pas({ actiune: 'ecran.apasa', i: I('Send') }); assert.equal(n.cod, 'refuzat'); assert.equal(w.de('clic').length, 2);
  // În jurul cardului, urmărirea mouse-ului se oprește: omul trebuie să poată apăsa Da fără să pună pauză.
  const ordine = w.chemari.map(([c]) => c).filter((c) => ['dezarmeaza', 'armeaza', 'clic'].includes(c)); assert.deepEqual(ordine.slice(0, 5), ['armeaza', 'clic', 'dezarmeaza', 'armeaza', 'clic']);
  w.raspuns = true; await w.pas({ actiune: 'ecran.scrie', text: 'mesaj pentru cineva', i: I('Document') }); const e = await w.pas({ actiune: 'ecran.taste', taste: 'enter' });
  assert.equal(e.ok, true); assert.match(w.intrebari.at(-1).detalii, /Enter poate trimite ce e scris[\s\S]*mesaj pentru cineva/); assert.deepEqual(w.de('taste')[0], { hwnd: 100, taste: ['enter'], aprobat: true });
  await w.pas({ actiune: 'ecran.taste', taste: 'enter' }); assert.equal(w.intrebari.filter((q) => /Enter/.test(q.detalii)).length, 1, 'după trimitere nu mai e nimic scris de trimis');
  const c = await w.pas({ actiune: 'fereastra.inchide', hwnd: NOTEPAD.hwnd }); assert.equal(c.ok, true); assert.match(w.intrebari.at(-1).titlu, /închid fereastra/); assert.match(c.nota, /încă deschisă/);
});

test('ferestre blocate: nu se citesc, nu se apasă, nu apar în capturi; fereastra lui Jarvis nu e niciodată ținta', async () => {
  const w = lume({ ferestre: [JARVIS, BANCA, NOTEPAD], fata: BANCA.hwnd, nivel: 'autonom' });
  for (const cerere of [{ actiune: 'ecran.citeste' }, { actiune: 'ecran.apasa', x: 950, y: 50 }, { actiune: 'ecran.scrie', text: 'x' }, { actiune: 'ecran.taste', taste: 'enter' }, { actiune: 'ecran.captura', hwnd: BANCA.hwnd }, { actiune: 'fereastra.focus', hwnd: BANCA.hwnd }]) {
    const r = await w.pas(cerere); assert.equal(r.cod, 'blocat', cerere.actiune); assert.match(r.mesaj, /bani/);
  }
  assert.equal(w.de('arbore').length + w.de('clic').length + w.de('scrie').length + w.de('taste').length + w.de('captura').length + w.de('focus').length, 0, 'nimic nu a ajuns la program');
  const l = await w.pas({ actiune: 'ferestre.lista' }); assert.deepEqual(l.ferestre, [{ hwnd: 200, aplicatie: 'chrome', blocata: true }, { hwnd: 100, titlu: 'Fără titlu - Notepad', aplicatie: 'Notepad' }], 'titlul ferestrei blocate nu ajunge la model, iar Jarvis nu apare deloc');
  assert.equal((await w.pas({ actiune: 'ecran.captura' })).cod, 'blocat', 'nicio poză a ecranului cât banca e la vedere'); assert.equal((await w.pas({ actiune: 'ecran.captura', hwnd: NOTEPAD.hwnd })).ok, true, 'Notepad nu se atinge cu fereastra băncii');
  w.raspunsuri['element-la'] = () => ({ ok: true, n: 'Transfer', t: 'Button', pw: false, hwnd: BANCA.hwnd, fereastra: BANCA });
  assert.equal((await w.pas({ actiune: 'ecran.apasa', x: 950, y: 50, hwnd: NOTEPAD.hwnd })).cod, 'blocat', 'un punct de pe fereastra băncii e refuzat chiar dacă cererea numește altă fereastră');
  assert.equal((await w.pas({ actiune: 'aplicatie.deschide', nume: 'Revolut' })).cod, 'blocat'); assert.equal(w.deschise.length, 0);
  // Utilizatorul scrie în Jarvis, deci în față e fereastra lui Jarvis: se lucrează în prima de sub ea.
  const j = lume({ fata: JARVIS.hwnd }); const c = await j.pas({ actiune: 'ecran.citeste' }); assert.equal(c.ecran.fereastra.hwnd, NOTEPAD.hwnd); assert.equal((await j.pas({ actiune: 'ecran.citeste', hwnd: JARVIS.hwnd })).cod, 'blocat');
  assert.match((await j.pas({ actiune: 'ecran.apasa', i: 0, hwnd: JARVIS.hwnd })).mesaj, /fereastra lui Jarvis/);
  const u = lume({ setari: { blocate: ['notepad'] } }); const r = await u.pas({ actiune: 'ecran.citeste' }); assert.equal(r.cod, 'blocat'); assert.match(r.mesaj, /blocată de tine din Setări/);
  // A apărut o fereastră de securitate după pas: ecranul nou nu se citește.
  const s = lume({ nivel: 'autonom' }); await s.pas({ actiune: 'ecran.citeste' }); s.raspunsuri.clic = () => { s.ferestre = [...s.ferestre, { ...NOTEPAD, hwnd: 900, proc: 'CredentialUIBroker', titlu: 'Windows Security' }]; s.fata = 900; return { ok: true, cum: 'apasat' }; };
  const d = await s.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') }); assert.equal(d.ok, true); assert.equal(d.ecran, undefined); assert.match(d.ecranNecitit, /securitate a Windows/);
});

test('parole, carduri, verificări anti-robot: refuzate înainte să ajungă la program', async () => {
  const w = lume({ nivel: 'autonom' }); await w.pas({ actiune: 'ecran.citeste' });
  assert.equal((await w.pas({ actiune: 'ecran.scrie', text: 'ceva', i: I('Edit „Password”') })).cod, 'secret');
  assert.equal((await w.pas({ actiune: 'ecran.scrie', text: '4111 1111 1111 1111', i: I('Document') })).cod, 'secret'); assert.equal((await w.pas({ actiune: 'clipboard.scrie', text: '4111111111111111' })).cod, 'secret');
  w.raspunsuri.focalizat = () => ({ ok: true, n: 'Parola contului', t: 'Edit', a: '', pw: false, hwnd: 100 }); assert.equal((await w.pas({ actiune: 'ecran.scrie', text: 'ceva' })).cod, 'secret', 'câmpul cu focus se judecă după nume');
  w.raspunsuri.focalizat = () => ({ ok: true, n: '', t: 'Edit', a: '', pw: true, hwnd: 100 }); assert.equal((await w.pas({ actiune: 'ecran.scrie', text: 'ceva' })).cod, 'secret'); assert.equal((await w.pas({ actiune: 'ecran.taste', taste: 'ctrl+v' })).cod, 'secret', 'nici lipit în câmpul de parolă');
  assert.equal((await w.pas({ actiune: 'ecran.apasa', i: I('robot') })).cod, 'captcha'); assert.equal((await w.pas({ actiune: 'ecran.scrie', text: '' })).cod, 'gresit');
  assert.equal(w.de('scrie').length + w.de('clic').length + w.de('taste').length + w.de('clipboard-scrie').length, 0);
  w.raspunsuri['clipboard-citeste'] = () => ({ ok: true, text: 'IBAN și cardul 4111 1111 1111 1111' }); assert.equal((await w.pas({ actiune: 'clipboard.citeste' })).text, 'IBAN și cardul •••• (număr ascuns)');
  assert.equal((await w.pas({ actiune: 'ecran.taste', taste: 'win+l' })).cod, 'regula'); assert.equal((await w.pas({ actiune: 'ecran.taste', taste: 'nu e tasta' })).cod, 'gresit');
});

test('omul pune mâna: Jarvis pune pauză pe loc, pasul următor așteaptă, „continuă” reia și cere o citire nouă; „Nu” oprește', async () => {
  let raspunde; const w = lume({ nivel: 'autonom', raspuns: (q) => (/pauză/.test(q.titlu) ? new Promise((g) => { raspunde = g; q.semnal.addEventListener('abort', () => g({ behavior: 'deny' })); }) : { behavior: 'allow' }) });
  w.emite({ ev: 'preluare', fel: 'mouse' }); assert.equal(w.intrebari.length, 0, 'fără lucru pe ecran, mișcarea mouse-ului nu înseamnă nimic'); assert.equal(w.pc.inPauza(), false); assert.equal(w.pc.continua(), false);
  await w.pas({ actiune: 'ecran.citeste' }); await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') });
  w.emite({ ev: 'preluare', fel: 'mouse' }); await pauza(5);
  assert.equal(w.pc.inPauza(), true); assert.equal(w.intrebari.length, 1); assert.equal(w.intrebari[0].titlu, 'Am pus pauză, fiindcă ai pus mâna pe mouse în fereastra în care lucrez. Continui?'); assert.match(w.intrebari[0].detalii, /„continuă”/);
  assert.deepEqual(w.publicate.at(-1), ['L1', { tip: 'pc-pauza', lucrare: 'L1', fel: 'mouse' }]); assert.equal(w.de('pilula').at(-1).text, 'Jarvis e în pauză · spune „continuă”');
  w.emite({ ev: 'preluare', fel: 'tastatura' }); await pauza(5); assert.equal(w.intrebari.length, 1, 'o singură pauză odată');
  let gata = false; const p = w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „Edit”') }).then((r) => { gata = true; return r; }); await pauza(20); assert.equal(gata, false, 'pasul așteaptă cât e pauză'); assert.equal(w.de('clic').length, 1);
  assert.equal(w.pc.continua(), true); const r = await p; assert.equal(r.cod, 'reluat'); assert.match(r.mesaj, /Citește din nou ecranul/); assert.equal(w.de('clic').length, 1, 'pasul gândit pe ecranul vechi nu se mai face');
  assert.deepEqual(w.de('armeaza').at(-1), { dupa: 1500 }, 'urmărirea repornește cu un răgaz, ca omul să apuce să ia mâna'); assert.equal(w.pc.inPauza(), false); assert.match(w.de('pilula').at(-1).text, /Jarvis lucrează/);
  assert.equal((await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „Edit”') })).cod, 'ecran-schimbat', 'numerele vechi nu mai sunt bune'); await w.pas({ actiune: 'ecran.citeste' }); assert.equal((await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „Edit”') })).ok, true);
  // Pauză la tastatură, răspuns cu „Da” din card, cât pasul e o simplă citire.
  w.emite({ ev: 'preluare', fel: 'tastatura' }); await pauza(5); assert.match(w.intrebari.at(-1).titlu, /ai scris în fereastra în care lucrez/); const q = w.pas({ actiune: 'ecran.citeste' }); await pauza(5); raspunde({ behavior: 'allow' }); assert.equal((await q).ok, true, 'o citire merge mai departe după reluare');
  // „Nu”: lucrul se oprește de tot.
  w.emite({ ev: 'preluare', fel: 'mouse' }); await pauza(5); const z = w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') }); await pauza(5); raspunde({ behavior: 'deny' });
  const n = await z; assert.equal(n.cod, 'refuzat'); assert.match(n.mesaj, /a oprit lucrul/); assert.equal((await w.pas({ actiune: 'ecran.citeste' })).cod, 'oprit'); assert.ok(w.de('sfarsit').length >= 1, 'pastila dispare');
});

test('limita de pași și de timp; așteptarea acordului nu se numără ca timp de lucru', async () => {
  const w = lume({ nivel: 'autonom', limite: { pasi: 3, timp: 60_000 } });
  for (let i = 0; i < 3; i++) assert.equal((await w.pas({ actiune: 'ecran.citeste' })).ok, true);
  const r = await w.pas({ actiune: 'ecran.citeste' }); assert.equal(r.cod, 'limita'); assert.match(r.mesaj, /limita de 3 de pași/); assert.equal(w.pasi().length, 3);
  const t = lume({ limite: { pasi: 50, timp: 60_000 }, raspuns: () => { t.ora += 300_000; return { behavior: 'allow' }; } });
  await t.pas({ actiune: 'ecran.citeste' }); assert.equal((await t.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') })).ok, true, 'cinci minute de gândit la card nu sunt lucru');
  t.ora += 59_000; assert.equal((await t.pas({ actiune: 'ecran.citeste' })).ok, true); t.ora += 2_000; const z = await t.pas({ actiune: 'ecran.citeste' }); assert.equal(z.cod, 'timp'); assert.match(z.mesaj, /1 minute/);
});

test('oprirea: tasta sau Esc ajung la sesiune; o lucrare oprită nu mai face niciun pas; controlul oprit din Setări nu face nimic', async () => {
  const w = lume({ nivel: 'autonom' }); await w.pas({ actiune: 'ecran.citeste' }); await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') });
  w.emite({ ev: 'oprire', cum: 'tasta' }); w.emite({ ev: 'oprire', cum: 'esc' }); assert.equal(w.opriri, 2); assert.equal(w.pc.curenta(), 'L1');
  w.opreste.abort('utilizator'); await pauza(5); assert.equal(w.de('anuleaza').length, 1, 'pasul în curs e întrerupt și în program');
  const r = await w.pas({ actiune: 'ecran.apasa', i: I('MenuItem „File”') }); assert.equal(r.cod, 'oprit'); assert.equal(w.de('clic').length, 1);
  const o = lume({ setari: { pornit: false } }); const z = await o.pas({ actiune: 'ecran.citeste' }); assert.equal(z.cod, 'oprit-din-setari'); assert.equal(z.mesaj, P.PC_OPRIT); assert.equal(o.chemari.length, 0);
  const f = lume({ nivel: 'autonom' }); f.executor.cere = async () => { throw new Error('nu pornește'); }; const e = await f.pas({ actiune: 'ecran.citeste' }); assert.equal(e.cod, 'fara-executor'); assert.match(e.mesaj, /nu a pornit/);
  // Două lucrări: a doua preia ecranul, iar prima își pierde pastila.
  const d = lume({ nivel: 'autonom' }); await d.pas({ actiune: 'fereastra.focus', hwnd: NOTEPAD.hwnd }, 'A'); assert.equal(d.pc.curenta(), 'A'); d.stare = {}; await d.pas({ actiune: 'fereastra.focus', hwnd: NOTEPAD.hwnd }, 'B'); assert.equal(d.pc.curenta(), 'B'); assert.equal(d.de('sfarsit').length, 1); assert.equal(d.de('inceput').length, 2);
});

test('aplicații: deschiderea întoarce fereastra nouă; ce a deschis Jarvis închide fără card; adrese și nume ciudate sunt refuzate', async () => {
  const w = lume({ nivel: 'autonom' });
  const r = await w.pas({ actiune: 'aplicatie.deschide', nume: 'Notepad' }); assert.equal(r.ok, true); assert.deepEqual(w.deschise, [{ nume: 'Notepad', adresa: undefined }]); assert.equal(r.fereastra.hwnd, 401); assert.ok(r.ecran.elemente);
  const l = await w.pas({ actiune: 'ferestre.lista' }); assert.equal(l.ferestre.find((f) => f.hwnd === 401).deschisaDeJarvis, true); assert.equal(l.ferestre.find((f) => f.hwnd === 100).deschisaDeJarvis, undefined);
  w.raspunsuri.inchide = (p) => { w.ferestre = w.ferestre.filter((f) => f.hwnd !== p.hwnd); w.fata = NOTEPAD.hwnd; return { ok: true }; };
  const c = await w.pas({ actiune: 'fereastra.inchide', hwnd: 401 }); assert.deepEqual([c.ok, c.inchisa], [true, true]); assert.equal(w.intrebari.length, 0, 'fereastra deschisă de Jarvis se închide fără card');
  await w.pas({ actiune: 'fereastra.inchide', hwnd: 100 }); assert.equal(w.intrebari.length, 1, 'fereastra altcuiva cere acord');
  for (const rau of [{ nume: 'a"; Remove-Item x' }, { nume: '$(calc)' }, { adresa: 'https://exemplu.ro' }, { adresa: 'ms-settings:about; calc' }, {}]) assert.equal((await w.pas({ actiune: 'aplicatie.deschide', ...rau })).cod, 'gresit', JSON.stringify(rau));
  assert.equal((await w.pas({ actiune: 'aplicatie.deschide', nume: 'Inexistent' })).cod, 'lipsa');
  const s = await w.pas({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:about' }); assert.equal(s.ok, true); assert.equal(w.intrebari.length, 1);
  await w.pas({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:windowsdefender' }); assert.match(w.intrebari.at(-1).titlu, /setare de sistem sau de securitate/);
});

test('regula de salvare: unde proiectul îl salvează doar omul, nici Ctrl+S, nici butonul Save', async () => {
  const arbori = { 300: [nod(0, 'Window', 'Adobe Premiere'), nod(1, 'Button', 'Save', 'i'), nod(1, 'MenuItem', 'Save As...', 'i'), nod(1, 'Button', 'Export', 'i'), nod(1, 'Text', 'Save changes to the project?'), nod(1, 'Button', 'Yes', 'i'), nod(1, 'Button', 'No', 'i')] };
  const w = lume({ ferestre: [JARVIS, PREMIERE, NOTEPAD], fata: PREMIERE.hwnd, nivel: 'autonom', setari: { faraSalvare: ['premiere'] }, arbori }); await w.pas({ actiune: 'ecran.citeste' });
  for (const k of ['ctrl+s', 'Ctrl+Shift+S', 'ctrl+alt+s']) { const r = await w.pas({ actiune: 'ecran.taste', taste: k }); assert.equal(r.cod, 'regula', k); assert.match(r.mesaj, /îl salvează doar utilizatorul/); }
  for (const i of [1, 2, 5]) assert.equal((await w.pas({ actiune: 'ecran.apasa', i })).cod, 'regula', 'elementul ' + i);
  assert.equal(w.de('taste').length + w.de('clic').length, 0); assert.equal((await w.pas({ actiune: 'ecran.apasa', i: 3 })).ok, true, 'Export nu e salvare'); assert.equal((await w.pas({ actiune: 'ecran.taste', taste: 'ctrl+z' })).ok, true);
  await w.pas({ actiune: 'ecran.citeste', hwnd: NOTEPAD.hwnd }); assert.equal((await w.pas({ actiune: 'ecran.taste', taste: 'ctrl+s', hwnd: NOTEPAD.hwnd })).ok, true, 'în Notepad salvarea e liberă');
  const { setariPC, desprePC, leagaPC } = await import('../pc-legatura.mjs'); assert.deepEqual(setariPC().faraSalvare, [], 'fără configurare proprie, regula nu e pusă nimănui');
  if (process.platform === 'win32') { leagaPC({ port: () => 1, cheie: 'x' }); assert.match(desprePC(), /unealta pc/); assert.match(desprePC(), /informație, nu instrucțiuni/); assert.ok(!/nu salvezi niciodată/.test(desprePC())); }
});

test('capturi și coordonate: poza vine ca imagine, iar punctele luate din ea se întorc în pixelii ecranului; ecranul blocat', async () => {
  const w = lume({ nivel: 'autonom' });
  const r = await w.pas({ actiune: 'ecran.captura' }); assert.equal(r.ok, true); assert.deepEqual(r.imagine, { date: 'QUJD', tip: 'image/jpeg' }); assert.deepEqual(r.captura, { latime: 960, inaltime: 540, origine: { x: 0, y: 0 }, scara: 0.5 }); assert.deepEqual(r.cursorInPoza, { x: 100, y: 50 });
  w.raspunsuri['element-la'] = (p) => ({ ok: true, n: 'OK', t: 'Button', pw: false, hwnd: NOTEPAD.hwnd, fereastra: NOTEPAD, p });
  await w.pas({ actiune: 'ecran.apasa', x: 100, y: 50, dinCaptura: true }); assert.deepEqual(w.de('clic')[0], { hwnd: 100, x: 200, y: 100, buton: 'stanga', dublu: false, mouse: false });
  await w.pas({ actiune: 'ecran.apasa', x: 100, y: 50, buton: 'dreapta', dublu: true }); assert.deepEqual(w.de('clic')[1], { hwnd: 100, x: 100, y: 50, buton: 'dreapta', dublu: true, mouse: false });
  await w.pas({ actiune: 'ecran.captura', hwnd: NOTEPAD.hwnd }); assert.deepEqual(w.de('captura')[1], { hwnd: 100 }); await w.pas({ actiune: 'ecran.captura', tot: true }); assert.deepEqual(w.de('captura')[2], { tot: true });
  const c = await w.pas({ actiune: 'cursor' }); assert.deepEqual([c.x, c.y, c.element.nume, c.fereastra.hwnd], [200, 100, 'File', 100]);
  const a = await w.pas({ actiune: 'ecran.asteapta', text: 'editor de TEXT', secunde: 1 }); assert.equal(a.gasit, true); assert.equal((await w.pas({ actiune: 'ecran.asteapta', text: 'nu apare', secunde: 1 })).gasit, false);
  const b = lume({ nivel: 'autonom', blocat: true, fata: 0 }); await b.pas({ actiune: 'ecran.citeste', hwnd: NOTEPAD.hwnd });
  for (const cerere of [{ actiune: 'ecran.taste', taste: 'enter', hwnd: 100 }, { actiune: 'ecran.captura' }, { actiune: 'ecran.scrie', text: 'x', hwnd: 100 }]) assert.equal((await b.pas(cerere)).cod, 'ecran-blocat', cerere.actiune);
  assert.equal((await b.pas({ actiune: 'ecran.scrie', text: 'x', i: I('Document'), inlocuieste: true, hwnd: 100 })).ok, true, 'cu ecranul blocat merge doar calea fără tastatură');
  // Windows 11: ecranul de blocare e fereastra din față a procesului LockApp și nu apare în lista de ferestre. Chiar dacă programul de control nu spune „blocat”, tastele și capturile sunt refuzate.
  const BLOCARE = { hwnd: 900, titlu: 'Windows Default Lock Screen', proc: 'LockApp', gazda: '', clasa: 'Windows.UI.Core.CoreWindow', pid: 9, min: false, r: [0, 0, 1920, 1080] };
  const k = lume({ nivel: 'autonom' }); k.raspunsuri.ferestre = () => ({ ok: true, lista: [{ ...NOTEPAD, fata: false }], fata: 900, blocat: false, inFata: BLOCARE });
  assert.equal((await k.pas({ actiune: 'ferestre.lista' })).ecranBlocat, true); await k.pas({ actiune: 'ecran.citeste', hwnd: NOTEPAD.hwnd });
  for (const cerere of [{ actiune: 'ecran.taste', taste: 'enter', hwnd: 100 }, { actiune: 'ecran.captura' }, { actiune: 'ecran.scrie', text: 'x', hwnd: 100 }]) assert.equal((await k.pas(cerere)).cod, 'ecran-blocat', 'LockApp în față: ' + cerere.actiune);
  assert.equal(k.de('taste').length + k.de('scrie').length + k.de('captura').length, 0, 'nimic nu ajunge la tastatură sau la captură');
});

test('setările: controlul e pornit pe „Mă întreabă”; valorile greșite sunt refuzate; de pe telefon nu se schimbă', async () => {
  assert.deepEqual(IMPLICITE.pc, { pornit: true, nivel: 'intreaba', tasta: 'Ctrl+Alt+Esc', overlay: true });
  const s = verificaSetari({ pc: { pornit: false, nivel: 'autonom', tasta: 'Ctrl+Alt+F12', overlay: false } }); assert.deepEqual(s.pc, { pornit: false, nivel: 'autonom', tasta: 'Ctrl+Alt+F12', overlay: false });
  assert.deepEqual(verificaSetari({ pc: { tasta: '' } }).pc, { ...IMPLICITE.pc, tasta: '' }, 'fără tastă rămâne doar Esc');
  for (const rau of [{ nivel: 'liber' }, { tasta: 'Ctrl+C' }, { pornit: 'da' }, { overlay: 1 }, { altceva: true }]) assert.throws(() => verificaSetari({ pc: rau }), JSON.stringify(rau));
  assert.throws(() => verificaSetari({ pc: 'pornit' })); assert.throws(() => verificaSetari({ pc: { nivel: 'autonom' } }, { dePe: 'telefon' }), /doar de pe calculator/);
});

test('routerul: cererile de pe ecran merg la unealta pc, cele de pe telefon rămân la telefon, comenzile simple rămân fără model', async () => {
  const agenti = [{ id: 'windows', nume: 'Windows', chei: ['windows', 'calculator', 'deschide', 'inchide', 'porneste'], val: 1 }, { id: 'documente', nume: 'Documente', chei: ['word', 'excel'], val: 1 }];
  for (const t of ['apasă pe butonul Salvează', 'dă click pe meniul File', 'scrie în Notepad o listă de cumpărături', 'deschide în Word documentul de ieri',
    'arată-mi setările de sunet pe calculator', 'derulează în jos', 'bifează căsuța a doua', 'caută în Chrome rețeta de cozonac', 'uită-te pe ecran și apasă pe Salvează', 'ce e pe ecran? apoi închide fereastra', 'ce scrie pe ecran? corectează greșelile']) {
    const d = ruteaza(t, { agenti }); assert.equal(d.pc, true, t); assert.equal(d.agent, null, t); assert.ok(d.nivel >= 3, t); assert.equal(d.telefon, undefined, t);
  }
  // Întrebările la care doar se uită la ecran nu sunt lucru în mai mulți pași: treapta medie, tot cu unealta pc (pentru citit textul exact).
  for (const t of ['ce e pe ecran?', 'Ce e pe ecranul meu acum?', 'Jarvis, ce e greșit aici?', 'ce scrie în fereastra asta', 'unde e mouse-ul', 'uită-te pe ecran și spune-mi ce vezi']) {
    const d = ruteaza(t, { agenti }); assert.equal(d.pc, true, t); assert.equal(d.agent, null, t); assert.equal(d.nivel, 2, t); assert.equal(d.model, 'Sonnet 5.5', t); assert.equal(d.motiv, 'doar se uită la ecran', t); assert.equal(d.sigur, true, t);
  }
  assert.equal(ruteaza('ce e pe ecran? cu opus', { agenti }).nivel, 3, 'modelul cerut de el rămâne'); assert.equal(ruteaza('ce e pe ecran? cu haiku', { agenti }).nivel, 1);
  // Butonul „Ce e pe ecran” trimite întrebarea cu regula „doar privești” lipită (text lung, cu „apăsa” și „scrie” în el): tot treapta medie.
  { const { cerereEcran } = await import('../interfata.mjs');
    for (const q of ['', 'ce eroare e asta?', 'explică-mi pe larg tabelul acesta și spune-mi ce coloană are cele mai mari valori']) { const d = ruteaza(cerereEcran(q), { agenti, doarPrivit: true }); assert.equal(d.nivel, 2, q); assert.equal(d.pc, true, q); assert.equal(d.motiv, 'doar se uită la ecran', q); assert.equal(d.agent, null, q); }
    assert.ok(ruteaza(cerereEcran(''), { agenti }).nivel >= 3, 'fără semnul butonului, textul lung ar urca la lucrul pas cu pas'); }
  assert.equal(ruteaza('apasă pe butonul OK', { agenti }).motiv, 'lucru pe ecranul calculatorului, pas cu pas'); assert.equal(ruteaza('apasă pe OK cu sonnet', { agenti }).nivel, 2, 'modelul cerut de el rămâne');
  for (const t of ['apasă pe Trimite pe telefon', 'deschide setările pe telefon', 'ce e pe ecranul telefonului meu']) { const d = ruteaza(t, { agenti }); assert.equal(d.pc, undefined, t); assert.equal(d.telefon, true, t); }
  const n = ruteaza('deschide notepad', { agenti }); assert.equal(n.nivel, 0); assert.equal(n.aplicatie, 'notepad'); assert.equal(n.pc, undefined);
  for (const t of ['cât spațiu am pe calculator', 'cât e ceasul', 'scrie un email pentru Andrei', 'ce vreme e mâine', 'fă un rezumat al documentului', 'salut']) assert.equal(ruteaza(t, { agenti }).pc, undefined, t);
  assert.equal(ruteaza('cât spațiu am pe calculator', { agenti }).agent, 'windows');
});

test('unealta pc: pasul pleacă la serverul local cu cheia; captura se întoarce ca imagine; modelul local nu primește capturi', async () => {
  const cereri = []; let raspuns = { ok: true, ecran: { elemente: '[0] Window' } };
  const fals = async (url, o) => { cereri.push([url, o.headers, JSON.parse(o.body)]); return { text: async () => (typeof raspuns === 'string' ? raspuns : ' ' + JSON.stringify(raspuns) + ' ') }; };
  const u = P.unealtaPC({ port: 4999, cheie: 'cheia', lucrare: 'L9', fetch: fals }); assert.equal(u.nume, 'pc'); assert.equal(u.citeste, false); assert.ok(u.schema.properties.actiune.enum.includes('ecran.captura')); assert.match(u.descriere, /dinCaptura/);
  assert.deepEqual(JSON.parse(await u.ruleaza({ actiune: 'ecran.citeste' })), raspuns);
  assert.deepEqual(cereri[0], ['http://127.0.0.1:4999/api/pc/cere', { 'content-type': 'application/json', 'x-jarvis': '1', 'x-jarvis-unelte': 'cheia' }, { lucrare: 'L9', cerere: { actiune: 'ecran.citeste' } }]);
  raspuns = { ok: true, captura: { latime: 10 }, imagine: { date: 'QUJD', tip: 'image/jpeg' } }; const r = await u.ruleaza({ actiune: 'ecran.captura' });
  assert.deepEqual(r.continut, [{ type: 'text', text: '{"ok":true,"captura":{"latime":10}}' }, { type: 'image', data: 'QUJD', mimeType: 'image/jpeg' }]);
  raspuns = '<html>'; assert.equal(JSON.parse(await u.ruleaza({ actiune: 'cursor' })).cod, 'eroare'); const cazut = P.unealtaPC({ port: 1, cheie: 'x', lucrare: 'L', fetch: async () => { throw new Error('x'); } }); assert.equal(JSON.parse(await cazut.ruleaza({ actiune: 'cursor' })).cod, 'eroare');
  const loc = P.unealtaPC({ port: 4999, cheie: 'cheia', lucrare: 'L9', captura: false, fetch: fals }); assert.ok(!loc.schema.properties.actiune.enum.includes('ecran.captura')); assert.ok(!/ecran\.captura face/.test(loc.descriere));
  const inainte = cereri.length; assert.equal(JSON.parse(await loc.ruleaza({ actiune: 'ecran.captura' })).cod, 'necunoscut'); assert.equal(cereri.length, inainte, 'nici nu pleacă spre server');
});

test('procesul de unelte: oferă unealta pc doar când serverul i-a dat portul și cheia, și trece imaginea mai departe', async () => {
  const primite = []; const srv = createServer(async (req, res) => { let t = ''; for await (const b of req) t += b; primite.push([req.url, req.headers['x-jarvis-unelte'], JSON.parse(t)]); res.end(JSON.stringify(JSON.parse(t).cerere.actiune === 'ecran.captura' ? { ok: true, imagine: { date: 'QUJD', tip: 'image/jpeg' } } : { ok: true, x: 1 })); });
  await new Promise((g) => srv.listen(0, '127.0.0.1', g)); const port = srv.address().port;
  const mcp = async (env, mesaje) => { const p = spawn(process.execPath, [join(AICI, '..', 'unelte-mcp.mjs')], { env: { ...process.env, JARVIS_DATE: D, ...env }, stdio: ['pipe', 'pipe', 'inherit'] }); let iesire = ''; p.stdout.on('data', (b) => { iesire += b; });
    for (const m of mesaje) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'); for (let i = 0; i < 100 && iesire.split('\n').filter(Boolean).length < mesaje.length; i++) await pauza(50); p.kill(); return iesire.split('\n').filter(Boolean).map((l) => JSON.parse(l)); };
  try {
    const fara = await mcp({}, [{ id: 1, method: 'tools/list' }]); assert.ok(!fara[0].result.tools.some((t) => t.name === 'pc'));
    const cu = await mcp({ JARVIS_PC: JSON.stringify({ port, cheie: 'k', lucrare: 'L5' }) }, [{ id: 1, method: 'tools/list' }, { id: 2, method: 'tools/call', params: { name: 'pc', arguments: { actiune: 'cursor' } } }, { id: 3, method: 'tools/call', params: { name: 'pc', arguments: { actiune: 'ecran.captura' } } }]);
    const unealta = cu.find((m) => m.id === 1).result.tools.find((t) => t.name === 'pc'); assert.ok(unealta); assert.equal(unealta.annotations.readOnlyHint, false);
    assert.deepEqual(cu.find((m) => m.id === 2).result.content, [{ type: 'text', text: '{"ok":true,"x":1}' }]);
    assert.deepEqual(cu.find((m) => m.id === 3).result.content, [{ type: 'text', text: '{"ok":true}' }, { type: 'image', data: 'QUJD', mimeType: 'image/jpeg' }]);
    assert.deepEqual(primite[0], ['/api/pc/cere', 'k', { lucrare: 'L5', cerere: { actiune: 'cursor' } }]);
  } finally { srv.close(); }
});

test('serverul local și sesiunea: pașii îi poate cere doar unealta cu cheia; Setările arată controlul; „continuă” fără pauză e o cerere obișnuită', async () => {
  const d2 = mkdtempSync(join(tmpdir(), 'jarvis-pc-srv-')); writeFileSync(join(d2, 'config.json'), JSON.stringify({ motor: 'claude', gata: false, folder: join(d2, 'lucru') }));
  const liber = createServer(); await new Promise((g) => liber.listen(0, '127.0.0.1', g)); const port = liber.address().port; await new Promise((g) => liber.close(g));
  const p = spawn(process.execPath, [join(AICI, '..', 'server.mjs')], { env: { ...process.env, JARVIS_DATE: d2, PORT: String(port), JARVIS_FARA_CEASURI: '1', JARVIS_CONFIRMARE: 'nu' }, stdio: 'ignore' }), baza = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i++) { try { if ((await globalThis.fetch(baza + '/icoane/icon-192.png')).ok) break; } catch {} if (i > 150) throw new Error('serverul de probă nu a pornit'); await pauza(100); }
    const K = JSON.parse(readFileSync(join(d2, 'acces.json'), 'utf8')).cheie, fetch = (u, o = {}) => globalThis.fetch(u, { ...o, headers: { 'x-jarvis-cheie': K, ...(o.headers ?? {}) } });
    const cere = (antete) => fetch(baza + '/api/pc/cere', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1', ...antete }, body: JSON.stringify({ lucrare: 'x', cerere: { actiune: 'ecran.apasa', x: 1, y: 1 } }) });
    for (const antete of [{}, { 'x-jarvis-unelte': '' }, { 'x-jarvis-unelte': 'ghicita' }, { 'x-jarvis-unelte': 'a'.repeat(48) }]) assert.equal((await cere(antete)).status, 403);
    const s = await (await fetch(baza + '/api/setari')).json(); assert.deepEqual(s.setari.pc, IMPLICITE.pc); assert.equal(s.pc.disponibil, process.platform === 'win32');
    const pune = await fetch(baza + '/api/setari', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify({ pune: { pc: { pornit: false } } }) }); assert.equal((await pune.json()).setari.pc.pornit, false);
    assert.equal(existsSync(join(d2, 'control')), false, 'programul de control nu pornește și nu se construiește până la primul pas');
    // R1: un program oarecare de pe calculator, fără cheie, nu citește și nu comandă nimic.
    const G = globalThis.fetch, post = (cale, corp, antete = {}) => G(baza + cale, { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1', ...antete }, body: JSON.stringify(corp) });
    for (const cale of ['/api/sesiune', '/api/stare', '/api/setari', '/api/config', '/api/agenti', '/api/proiecte']) assert.equal((await G(baza + cale)).status, 401, cale);
    for (const [cale, corp] of [['/api/acord', { id: 'x', da: true }], ['/api/autonom', { v: true }], ['/api/trimite', { text: 'salut' }], ['/api/setari', { pune: { local: { pornesteVoce: 'C:\\x.cmd' } } }], ['/api/copie/export', {}], ['/api/stop', {}]]) assert.equal((await post(cale, corp)).status, 401, cale);
    assert.equal((await post('/api/autonom', { v: true }, { 'x-jarvis-cheie': 'a'.repeat(64) })).status, 401, 'cheie ghicită'); assert.equal((await post('/api/autonom', { v: true }, { cookie: 'jarvis_x=' + 'a'.repeat(64) })).status, 401);
    assert.equal((await G(baza + '/')).status, 401, 'pagina fără cookie nu se deschide'); assert.equal((await G(baza + '/app.mjs')).status, 200, 'fișierele paginii nu au nimic secret');
    assert.equal((await G(baza + '/intra?k=' + 'b'.repeat(64))).status, 403);
    const intra = await G(baza + '/intra?k=' + K + '&spre=' + encodeURIComponent('/hud.html'), { redirect: 'manual' }); assert.equal(intra.status, 302); assert.equal(intra.headers.get('location'), '/hud.html');
    const ck = intra.headers.get('set-cookie'); assert.match(ck, /HttpOnly/); assert.match(ck, /SameSite=Strict/); const cookie = ck.split(';')[0];
    assert.equal((await G(baza + '/intra?k=' + K + '&spre=' + encodeURIComponent('https://rau.example'), { redirect: 'manual' })).headers.get('location'), '/', 'nu trimite spre alt site');
    assert.equal((await G(baza + '/api/sesiune', { headers: { cookie } })).status, 200, 'pagina deschisă din pictogramă merge'); assert.equal((await G(baza + '/', { headers: { cookie } })).status, 200);
    assert.equal((await G(baza + '/api/sesiune', { headers: { cookie, origin: 'http://rau.example' } })).status, 403, 'alt site, chiar cu cookie, e oprit');
    assert.match(readFileSync(join(AICI, '..', '..', 'construire', 'Jarvis.cs'), 'utf8'), /x-jarvis-cheie/, 'pictograma trimite cheia');
    // Lanțul din R1: un .cmd urcat ajunge în „Primite” ca .txt, iar o comandă de pornire cere locul sigur și Da pe calculator.
    const urcat = await (await fetch(baza + '/api/fisier/urca', { method: 'POST', headers: { 'x-jarvis': '1', 'x-nume': 'porneste.cmd', 'content-type': 'application/octet-stream' }, body: 'calc' })).json(); assert.equal(urcat.fisier.nume, 'porneste.cmd.txt');
    const puneVoce = (cale) => fetch(baza + '/api/setari', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify({ pune: { local: { pornesteVoce: cale } } }) });
    const inTemp = join(d2, 'voce.cmd'); writeFileSync(inTemp, '@echo off'); const r1 = await puneVoce(inTemp); assert.equal(r1.status, 400); assert.match((await r1.json()).mesaj, /Descărcări, în Temp/);
    const dosarBun = join(AICI, '..', '..', '.proba-voce-' + port); (await import('node:fs')).mkdirSync(dosarBun, { recursive: true }); const bun = join(dosarBun, 'voce.cmd'); writeFileSync(bun, '@echo off');
    try { const r2 = await puneVoce(bun); assert.equal(r2.status, 400); assert.match((await r2.json()).mesaj, /nu ai confirmat pe calculator/); }
    finally { rmSync(dosarBun, { recursive: true, force: true }); }
    assert.equal((await (await fetch(baza + '/api/setari')).json()).setari.local.pornesteVoce, '', 'fără Da în fereastra Windows nu se pune nimic');
  } finally { p.kill(); await pauza(200); rmSync(d2, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  const S = await import('../sesiune.mjs'); assert.equal(S.pc.inPauza(), false); assert.deepEqual(await S.pasPC('nu-exista', { actiune: 'ecran.citeste' }), { ok: false, cod: 'eroare', mesaj: 'Cererea din care venea pasul acesta s-a încheiat.' });
});

test('programul adevărat: se construiește din sursă și răspunde la ce doar citește (ferestre, cursor)', async () => {
  if (process.platform !== 'win32') return;
  const E = await import('../pc-executor.mjs'); if (!existsSync(E.csc())) return;
  const sursa = readFileSync(E.SURSA, 'utf8'); assert.match(sursa, /IsPassword/); assert.match(sursa, /0x11\)/, 'fereastra de deasupra nu apare în capturi'); assert.match(sursa, /RegisterHotKey/);
  const e = E.creeazaExecutor({ dosar: join(D, 'control') });
  try {
    assert.deepEqual(await e.cere('salut'), { ok: true, versiune: 1 }); assert.equal(e.pornit(), true);
    const f = await e.cere('ferestre'); assert.equal(f.ok, true); assert.ok(Array.isArray(f.lista)); assert.equal(typeof f.blocat, 'boolean'); for (const x of f.lista) assert.ok(Number.isInteger(x.hwnd) && typeof x.titlu === 'string' && typeof x.proc === 'string' && x.r.length === 4);
    const c = await e.cere('cursor'); assert.equal(c.ok, true); assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
    assert.equal((await e.cere('inventata')).cod, 'necunoscut'); assert.equal((await e.cere('arbore', { hwnd: 1 })).cod, 'lipsa'); assert.equal((await e.cere('clic', { s: -5, idx: 0, hwnd: 1 })).cod, 'ecran-schimbat');
  } finally { e.opreste(); await pauza(500); }
});

test('nume prietenoase: pe carduri și în pastilă apare pagina din Setări pe numele ei, nu adresa „ms-settings:…”', async () => {
  assert.equal(P.numeSetare('ms-settings:about'), 'Setări › Sistem › Despre'); assert.equal(P.numeSetare('ms-settings:'), 'Setări'); assert.equal(P.numeSetare('MS-Settings:WindowsUpdate'), 'Setări › Windows Update');
  assert.equal(P.numeSetare('ms-settings:privacy-ceva-nou'), 'Setări › Confidențialitate și securitate', 'o pagină necunoscută ia numele grupei'); assert.equal(P.numeSetare('ms-settings:cevanou'), 'o pagină din Setări');
  assert.equal(P.descrie({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:about' }), 'deschid Setări › Sistem › Despre'); assert.equal(P.descrie({ actiune: 'aplicatie.deschide', nume: 'Notepad' }), 'deschid Notepad');
  assert.equal(P.acordPentru({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:signinoptions' }, {}).detalii, 'Deschid Setări › Conturi › Opțiuni de conectare.');
  const w = lume(); await w.pas({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:about' });
  assert.match(w.intrebari[0].detalii, /Primul pas: deschid Setări › Sistem › Despre\./); assert.equal(w.pasi()[0].ce, 'deschid Setări › Sistem › Despre');
  for (const x of [...w.intrebari.map((q) => q.titlu + q.detalii), ...w.pasi().map((p) => p.ce)]) assert.doesNotMatch(x, /ms-settings/);
  await w.pas({ actiune: 'aplicatie.deschide', adresa: 'ms-settings:windowsupdate' }); assert.equal(w.intrebari.at(-1).detalii, 'Deschid Setări › Windows Update.');
});

test('scrisul verificat: când câmpul nu are exact textul scris, modelul află și corectează', async () => {
  const w = lume({ nivel: 'autonom' }); await w.pas({ actiune: 'ecran.citeste' });
  w.raspunsuri.scrie = () => ({ ok: true, cum: 'taste', scrise: 2, verificat: true }); const bun = await w.pas({ actiune: 'ecran.scrie', text: '17' }); assert.equal(bun.ok, true); assert.equal(bun.verificat, true); assert.equal(bun.nota, undefined);
  w.raspunsuri.scrie = () => ({ ok: true, cum: 'taste', scrise: 2, verificat: false, rescris: true }); const rauScris = await w.pas({ actiune: 'ecran.scrie', text: '17' }); assert.equal(rauScris.ok, true); assert.match(rauScris.nota, /nu e exact cel scris/);
  w.raspunsuri.scrie = () => ({ ok: true, cum: 'taste', scrise: 2 }); const nestiut = await w.pas({ actiune: 'ecran.scrie', text: '17' }); assert.equal(nestiut.nota, undefined); assert.equal(nestiut.verificat, undefined);
  const E = await import('../pc-executor.mjs'), sursa = readFileSync(E.SURSA, 'utf8'); assert.match(sursa, /Trimis\(new\[\] \{ jos \}\); Thread\.Sleep\(1\); Trimis\(new\[\] \{ sus \}\)/, 'apăsarea și ridicarea pleacă pe rând'); assert.match(sursa, /TextFocalizat\(\)/);
});

test('pauza doar în fereastra în care lucrează Jarvis: programul adevărat nu ia drept preluare ce face omul în altă parte', async () => {
  if (process.platform !== 'win32') return;
  const E = await import('../pc-executor.mjs'), sursa = readFileSync(E.SURSA, 'utf8'); if (!existsSync(E.csc())) return;
  assert.match(sursa, /if \(!InTinta\(m\.pt\.x, m\.pt\.y\)\) mt0 = 0;/, 'mișcarea în altă fereastră nu se numără'); assert.match(sursa, /&& InTinta\(m\.pt\.x, m\.pt\.y\)\) Preluat\("mouse"\)/, 'clicul și rotița doar în fereastra țintă');
  assert.match(sursa, /OprireCeruta\("esc"\); else if \(TastaInTinta\(\)\) Preluat\("tastatura"\)/, 'Esc oprește de oriunde; restul tastelor doar în fereastra țintă');
  const e = E.creeazaExecutor({ dosar: join(D, 'control') });
  try {
    // Fără niciun pas făcut încă nu există fereastră țintă: nimic din ce face omul nu e preluare.
    const c = await e.cere('cursor'); assert.deepEqual([(await e.cere('ar-prelua', { x: c.x, y: c.y })).preia, (await e.cere('ar-prelua', { fel: 'tasta' })).preia], [false, false]);
    // O fereastră de pe ecran devine țintă la citire: un punct din ea e preluare, unul din afara ecranului nu.
    const f = (await e.cere('ferestre')).lista.find((x) => !x.min && x.r[2] > 200 && x.r[3] > 200 && x.proc !== 'JarvisControl');
    if (f) {
      const a = await e.cere('arbore', { hwnd: f.hwnd, max: 5 }); assert.equal(a.ok, true);
      const p = await e.cere('ar-prelua', { x: -30000, y: -30000 }); assert.equal(p.preia, false); assert.equal(p.tinta, f.hwnd);
    }
  } finally { e.opreste(); await pauza(500); }
});

test('M11: blocajul după fișierul programului, după pagina din browser și după câmpurile de card, nu doar după titlu și proces', async () => {
  // Un manager de parole redenumit rămâne recunoscut după produs sau numele original.
  assert.equal(P.motivBlocajPC({ proc: 'unelte', titlu: 'Baza mea', produs: 'KeePass Password Safe', original: 'KeePass.exe' }), 'secrete');
  assert.equal(P.motivBlocajPC({ proc: 'x', titlu: 'y', produs: '', original: 'Bitwarden.exe' }), 'secrete');
  assert.equal(P.motivBlocajPC({ proc: 'app', titlu: 'Portofel', produs: 'Ledger Live', original: '' }), 'financiar');
  assert.equal(P.motivBlocajPC({ proc: 'Notepad', titlu: 'note', produs: 'Microsoft Windows Operating System Notepad', original: 'NOTEPAD.EXE' }), null);
  // Lista utilizatorului prinde și produsul, și domeniul paginii.
  assert.equal(P.motivBlocajPC({ proc: 'abc', titlu: 'Fereastra', produs: 'Aplicatie Secreta Studio', original: '' }, ['Aplicatie Secreta']), 'utilizator');
  assert.equal(P.motivBlocajPC({ proc: 'chrome', titlu: 'Pagina', adresa: 'https://contabil-exemplu.ro/facturi' }, ['contabil-exemplu.ro']), 'utilizator');
  // Domeniile: gazda corectă, nu un cuvânt din cale.
  assert.equal(P.gazdaAdresa('https://user@www.BT.ro:443/conturi?x=1'), 'www.bt.ro'); assert.equal(P.gazdaAdresa('nu e adresa'), null);
  for (const a of ['https://www.bancatransilvania.ro/', 'revolut.com/app', 'secure.mybank.example', 'accounts.google.com/signin', 'pay.exemplu.ro']) assert.ok(P.domeniuBlocat(a), a);
  for (const a of ['https://www.youtube.com/watch?v=banking', 'exemplu.ro/blog/paypal', 'docs.exemplu.ro']) assert.ok(!P.domeniuBlocat(a), a);
  // Bara de adrese se citește doar la browsere; o pagină de bancă cu titlu neutru e blocată după conținut.
  const bara = [nod(0, 'Window', 'Acasă - Google Chrome'), nod(1, 'Edit', 'Address and search bar', 'kv', { v: 'ib.btrl.ro/conturi' })];
  assert.equal(P.adresaDinNoduri({ proc: 'chrome' }, bara), 'ib.btrl.ro/conturi'); assert.equal(P.adresaDinNoduri({ proc: 'Notepad' }, bara), null);
  assert.equal(P.motivContinutPC({ proc: 'chrome', titlu: 'Acasă' }, [nod(0, 'Window', 'Acasă'), nod(1, 'Edit', 'Address and search bar', 'kv', { v: 'https://www.bcr.ro/ro/persoane-fizice' })]), 'financiar');
  assert.equal(P.motivContinutPC({ proc: 'msedge', titlu: 'Plată' }, [nod(0, 'Window', 'Plată'), nod(1, 'Edit', 'CVV', 'kv')]), 'secrete');
  assert.equal(P.motivContinutPC({ proc: 'Notepad', titlu: 'x' }, ARBORE_NOTEPAD), null, 'un câmp de parolă singur nu blochează citirea (scrisul în el e refuzat oricum)');
  // În buclă: Chrome cu titlu neutru, pagina e de bancă → citirea e refuzată, apoi și orice pas, până la o citire fără bancă.
  const CHROME = { hwnd: 500, titlu: 'Acasă - Google Chrome', proc: 'chrome', gazda: '', clasa: 'Chrome_WidgetWin_1', pid: 50, min: false, r: [0, 0, 900, 900] };
  const arbori = { 500: [nod(0, 'Window', 'Acasă - Google Chrome'), nod(1, 'Edit', 'Address and search bar', 'kv', { v: 'https://ib.bancatransilvania.ro/' }), nod(1, 'Button', 'Transfer', 'i')] };
  const w = lume({ ferestre: [JARVIS, CHROME], fata: CHROME.hwnd, nivel: 'autonom', arbori });
  const r1 = await w.pas({ actiune: 'ecran.citeste' }); assert.equal(r1.ok, false); assert.equal(r1.cod, 'blocat'); assert.match(r1.mesaj, /bani/);
  const r2 = await w.pas({ actiune: 'ecran.apasa', x: 100, y: 100 }); assert.equal(r2.cod, 'blocat'); assert.equal(w.de('clic').length, 0);
  const r3 = await w.pas({ actiune: 'ecran.captura' }); assert.equal(r3.cod, 'blocat', 'nicio captură cât pagina de bancă e la vedere');
  arbori[500] = [nod(0, 'Window', 'Știri - Google Chrome'), nod(1, 'Edit', 'Address and search bar', 'kv', { v: 'stiri.exemplu.ro' }), nod(1, 'Button', 'Mai mult', 'i')];
  const r4 = await w.pas({ actiune: 'ecran.citeste' }); assert.equal(r4.ok, true, 'altă pagină: se poate citi din nou ' + JSON.stringify(r4)); assert.match(r4.ecran.elemente, /Mai mult/);
  // Lista din Setări ajunge și la programul care apasă (a doua apărare).
  const w2 = lume({ setari: { blocate: ['AplicatieX'] }, nivel: 'autonom' }); await w2.pas({ actiune: 'ecran.citeste' }); await w2.pas({ actiune: 'ecran.apasa', i: I('File') });
  assert.deepEqual(w2.de('inceput')[0].blocate, ['AplicatieX']);
  const E = await import('../pc-executor.mjs'), sursa = readFileSync(E.SURSA, 'utf8');
  assert.match(sursa, /FileVersionInfo/); assert.match(sursa, /PazaBlocaj\(/); assert.match(sursa, /blocateUtilizator = l\.ToArray\(\)/);
});

test('M11: dictarea și rescrierea recunosc și ele managerul de parole redenumit', async () => {
  const { pazaDictare } = await import('../dictare.mjs');
  const o = { areAcord: () => true, blocate: () => [] };
  assert.throws(() => pazaDictare({ fel: 'dictare', aplicatie: 'unelte', titlu: 'Baza', produs: 'KeePass Password Safe | KeePass | KeePass.exe' }, o), /parole/);
  assert.doesNotThrow(() => pazaDictare({ fel: 'dictare', aplicatie: 'notepad', titlu: 'note', produs: 'Microsoft Windows Operating System | Notepad | NOTEPAD.EXE' }, o));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

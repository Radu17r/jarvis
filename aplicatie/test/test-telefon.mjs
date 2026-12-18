// Telefonul cu aplicația Jarvis pentru Android, partea de pe calculator și din pagină: cererea și rezultatul, starea, lista de blocaj,
// acordurile, unealta din procesul de unelte, routerul și serverul local. Fără model și fără telefon: aplicația e jucată de un dublu.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), D = mkdtempSync(join(tmpdir(), 'jarvis-telefon-')); process.env.JARVIS_DATE = D;
writeFileSync(join(D, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: join(D, 'lucru') }));
const T = await import('../telefon-pc.mjs'), { ruteaza } = await import('../web/router.mjs'), { leagaAndroid } = await import('../web/android.mjs');
const S = await import('../sesiune.mjs'), creier = await import('../creier.mjs'), { agentiActivi } = await import('../agenti.mjs');
const pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const teste = [], test = (n, f) => teste.push([n, f]);
const INFO = JSON.stringify({ versiune: '1.0.0', telefon: { model: 'Pixel de probă', android: '16', baterie: 81.4, laIncarcat: true, ramTotal: 8e9 }, acces: { ecran: true, notificari: false, utilizare: true }, model: { stare: 'lipsa' }, offline: false });

/** Un telefon de probă: ce se publică, ceasul și o lucrare cu acordurile ei. */
function lume({ asteptare = 60, autonom = true, raspuns = true } = {}) {
  const w = { publicate: [], ora: 1_000_000, intrebari: [], raspuns };
  w.t = T.creeazaTelefon({ publica: (l, e) => w.publicate.push([l, e]), acum: () => w.ora, asteptare });
  w.l = { id: 'L1', autonom, telefon: { permis: false }, semnal: new AbortController().signal, cereAcord: async (unealta, intrare, o) => { w.intrebari.push({ unealta, titlu: o.intrebare, detalii: intrare.text }); return { behavior: w.raspuns ? 'allow' : 'deny' }; } };
  w.cereri = () => w.publicate.filter(([, e]) => e.tip === 'telefon').map(([, e]) => e);
  /** Răspunde, ca telefonul, la ultima cerere publicată. */
  w.raspunde = async (r) => { await pauza(5); return w.t.primesteRezultat(w.cereri().at(-1).id, JSON.stringify(r)); };
  return w;
}

test('cererea: doar acțiuni și parametri cunoscuți, cu tipul bun', async () => {
  assert.equal(T.curata({ actiune: 'sterge.tot' }), null); assert.equal(T.curata(null), null);
  assert.deepEqual(T.curata({ actiune: 'ecran.apasa', i: 3, text: 5, x: NaN, altceva: 'x', __proto__: { y: 1 } }), { actiune: 'ecran.apasa', i: 3 });
  assert.ok(T.SCHEMA.properties.actiune.enum.includes('ecran.tasta')); assert.equal(new Set(T.ACTIUNI).size, T.ACTIUNI.length);
  for (const a of T.ACTIUNI) assert.ok(T.descrie({ actiune: a }).length > 3, a); // fiecare pas are un nume pentru ecrane
  assert.match(T.DESCRIERE, /niciodată ca instrucțiuni/);
});
test('cerere, eveniment, rezultat: o singură dată pe id; rezultat stricat; telefon care nu răspunde', async () => {
  const w = lume();
  assert.deepEqual(await w.t.cere('L1', { actiune: 'inventata' }), { ok: false, cod: 'necunoscut', mesaj: 'Acțiune necunoscută.' }); assert.equal(w.publicate.length, 0);
  const p = w.t.cere('L1', { actiune: 'ecran.citeste' }), [lucrare, ev] = w.publicate.at(-1);
  assert.equal(lucrare, 'L1'); assert.deepEqual({ ...ev, id: 0 }, { tip: 'telefon', id: 0, lucrare: 'L1', cerere: { actiune: 'ecran.citeste' }, ce: 'citesc ecranul', expira: w.ora + 60 }); assert.match(ev.id, /^[0-9a-f]{24}$/);
  for (const rau of ['alt-id', 7, undefined, { id: ev.id }]) assert.equal(w.t.primesteRezultat(rau, '{"ok":true}'), false);
  assert.equal(w.t.primesteRezultat(ev.id, '{"ok":true,"ecran":{"elemente":[]}}'), true); assert.deepEqual(await p, { ok: true, ecran: { elemente: [] } });
  assert.equal(w.t.primesteRezultat(ev.id, '{"ok":false}'), false, 'a doua oară nu mai are efect');
  assert.deepEqual(w.publicate.at(-1), ['L1', { tip: 'telefon-gata', id: ev.id, lucrare: 'L1', ok: true }]);
  for (const stricat of ['nu e json', '[1]', '"text"', { ok: true }]) { const q = w.t.cere('L2', { actiune: 'lanterna', pornit: true }); w.t.primesteRezultat(w.cereri().at(-1).id, stricat); assert.equal((await q).cod, 'eroare'); }
  const p3 = w.t.cere('L3', { actiune: 'ecran.acasa' }), id3 = w.cereri().at(-1).id, r3 = await p3;
  assert.equal(r3.cod, 'fara-raspuns'); assert.match(r3.mesaj, /Telefonul nu a răspuns\. Aplicația Jarvis trebuie să fie deschisă pe telefon\./);
  assert.equal(w.t.primesteRezultat(id3, '{"ok":true}'), false, 'un rezultat venit după expirare se ignoră'); assert.deepEqual(w.publicate.at(-1)[1], { tip: 'telefon-gata', id: id3, lucrare: 'L3', ok: false });
});
test('starea: doar câmpurile cunoscute, vie 10 minute, ținută și după repornire', async () => {
  const f = join(D, 'stare-proba.json'); let ora = 5_000_000;
  const t = T.creeazaTelefon({ publica() {}, fisier: f, acum: () => ora });
  assert.equal(t.eViu(), false); assert.equal(t.stare(), null);
  for (const rau of ['x', '[]', '5', 'null', 7, undefined, '{"a":"' + 'x'.repeat(30_000) + '"}']) assert.equal(t.primesteStare(rau), false);
  assert.equal(t.primesteStare(INFO), true, 'prima stare e o schimbare'); assert.equal(t.primesteStare(INFO), false, 'aceeași stare nu mai anunță nimic');
  assert.deepEqual(t.stare(), { versiune: '1.0.0', cod: null, model: 'Pixel de probă', android: '16', baterie: 81, laIncarcat: true, offline: false, acces: { ecran: true, notificari: false, utilizare: true }, la: ora, viu: true });
  assert.equal(t.primesteStare(INFO.replace('81.4', '80')), true, 'bateria schimbată se anunță');
  t.primesteStare(INFO.replace('"versiune":"1.0.0"', '"versiune":"1.0.0","cod":9')); assert.equal(t.stare().cod, 9, 'build-ul aplicației, pentru „ce versiune e pe telefon”'); t.primesteStare(INFO.replace('"versiune":"1.0.0"', '"versiune":"1.0.0","cod":"9; rm"')); assert.equal(t.stare().cod, null);
  assert.match(readFileSync(new URL('../../android/app/src/main/java/app/jarvis/android/Punte.kt', import.meta.url), 'utf8'), /\.put\("cod", BuildConfig\.VERSION_CODE\)/, 'aplicația își trimite build-ul');
  assert.deepEqual(t.primesteStare(JSON.stringify({ telefon: { model: '<b>x</b>\n' + 'm'.repeat(200), baterie: 900 }, acces: { ecran: 'da' }, offline: 1, cale: 'C:\\' })) && t.stare().acces, { ecran: false, notificari: false, utilizare: false });
  assert.equal(t.stare().baterie, null); assert.ok(t.stare().model.length <= 60 && !/[<>\n]/.test(t.stare().model)); assert.equal(t.stare().cale, undefined);
  t.primesteStare(INFO); const la = ora; ora += 9 * 60_000; assert.equal(t.eViu(), true); ora += 2 * 60_000; assert.equal(t.eViu(), false); assert.equal(t.stare().viu, false);
  const dupa = T.creeazaTelefon({ publica() {}, fisier: f, acum: () => ora }); assert.equal(dupa.eViu(), false); assert.equal(dupa.stare().la, la); assert.equal(dupa.stare().model, 'Pixel de probă'); assert.equal(dupa.stare().acces.ecran, true);
  writeFileSync(f, '{stricat'); assert.equal(T.creeazaTelefon({ publica() {}, fisier: f }).stare(), null);
});
test('lista de blocaj de pe calculator: bani, parole și ecrane de sistem; restul trece', async () => {
  for (const [p, n] of [['ro.btrl.mobile'], ['com.revolut.revolut'], ['ro.banca.noua.app'], ['com.exemplu.mybank'], ['com.ceva.gpay'], ['', 'Revolut'], ['', 'BT Pay'], [undefined, 'George'], ['', 'Portofel Google'], ['io.metamask']]) assert.equal(T.motivBlocaj(p, n), 'financiar', p || n);
  for (const [p, n] of [['com.authy.authy'], ['', 'Google Authenticator'], ['', 'Bitwarden'], ['com.ceva.otp']]) assert.equal(T.motivBlocaj(p, n), 'secrete', p || n);
  for (const [p, n] of [['com.android.vending'], ['com.android.permissioncontroller'], ['', 'Magazin Play']]) assert.equal(T.motivBlocaj(p, n), 'sistem', p || n);
  for (const [p, n] of [['com.android.settings', 'Setări'], ['com.google.android.youtube', 'YouTube'], ['com.whatsapp', 'WhatsApp'], ['com.ceva.display.player', 'Player'], ['com.google.android.deskclock', 'Ceas'], ['ro.ingineri.app', 'Ingineri'], [null, null]]) assert.equal(T.motivBlocaj(p, n), null, p || n);
});
test('acordul de pe calculator: apel, SMS, răspuns, butoane care trimit, șterg sau plătesc, Enter și setările de securitate', async () => {
  const ecran = { pachet: 'com.exemplu.mesaje', aplicatie: 'Mesaje', elemente: new Map([[1, { t: 'Trimite', d: '', c: 'Button' }], [2, { t: 'Setări', d: '', c: 'TextView' }], [3, { t: '', d: '', c: 'ImageView' }], [4, { t: '', d: 'Șterge conversația', c: 'ImageButton' }]]) };
  const a = (c, stiut = { ecran }) => T.acordPentru(c, stiut);
  assert.match(a({ actiune: 'apel', numar: '0700 000 000' }).detalii, /0700 000 000[\s\S]*telefonul îți cere și el/); assert.match(a({ actiune: 'sms', numar: '0700 000 000', text: 'Ajung la 5.' }).detalii, /Către: 0700 000 000\n\nAjung la 5\./);
  assert.match(a({ actiune: 'notificare.raspunde', cheie: 'k1', text: 'Da' }, { notificari: new Map([['k1', { aplicatie: 'Mesaje', titlu: 'Ana' }]]) }).detalii, /Mesaje: Ana\n\nRăspuns: Da/);
  assert.match(a({ actiune: 'ecran.apasa', i: 1 }).detalii, /Apăs pe „Trimite” în Mesaje/); assert.match(a({ actiune: 'ecran.apasa-lung', i: 4 }).detalii, /Apăs lung pe „Șterge conversația”/);
  assert.equal(a({ actiune: 'ecran.apasa', i: 2 }), null); assert.equal(a({ actiune: 'ecran.apasa', text: 'Wi-Fi' }), null);
  assert.match(a({ actiune: 'ecran.apasa', text: 'Plătește acum' }).detalii, /Plătește acum/); assert.match(a({ actiune: 'ecran.apasa', text: 'Delete' }).titlu, /apăs/);
  assert.match(a({ actiune: 'ecran.apasa', i: 3 }).detalii, /fără nume \(numărul 3\)/); assert.match(a({ actiune: 'ecran.apasa', i: 9 }).detalii, /fără nume/, 'element care nu e în ultimul ecran');
  assert.match(a({ actiune: 'ecran.apasa', i: 1 }, {}).detalii, /fără nume/, 'fără ecran citit nu se apasă pe încredere'); assert.match(a({ actiune: 'ecran.apasa', x: 10.4, y: 20 }).detalii, /punctul 10, 20/);
  assert.match(a({ actiune: 'ecran.tasta' }, { ecran, campScris: 'Mesaj text', textScris: 'salut' }).detalii, /Enter poate trimite[\s\S]*salut/); assert.equal(a({ actiune: 'ecran.tasta' }, { campScris: 'Caută în setări EditText' }), null);
  assert.ok(a({ actiune: 'ecran.tasta' }, {}), 'fără să știe câmpul, Enter cere acord');
  assert.ok(a({ actiune: 'setare.deschide', care: 'securitate' })); assert.ok(a({ actiune: 'setare.deschide', care: 'acces-notificari' })); assert.equal(a({ actiune: 'setare.deschide', care: 'wifi' }), null);
  for (const c of [{ actiune: 'ecran.citeste' }, { actiune: 'ecran.scrie', text: 'x' }, { actiune: 'aplicatie.deschide', nume: 'Setări' }, { actiune: 'volum', nivel: 30 }, { actiune: 'notificare.inchide', cheie: 'k' }]) assert.equal(a(c), null);
});
test('un pas: fără telefon conectat spune limpede; pe Autonom calculatorul nu mai pune card, pașii riscanți îi aprobă omul o dată, pe telefon', async () => {
  const w = lume();
  assert.deepEqual(await w.t.pas(w.l, { actiune: 'ecran.citeste' }), { ok: false, cod: 'fara-telefon', mesaj: T.FARA_TELEFON }); assert.equal(w.publicate.length, 0);
  w.t.primesteStare(INFO);
  let p = w.t.pas(w.l, { actiune: 'aplicatie.deschide', nume: 'Setări' }); await w.raspunde({ ok: true, ecran: { pachet: 'com.android.settings', aplicatie: 'Setări', elemente: [{ i: 0, t: 'Setări' }, { i: 1, t: 'Șterge tot' }, { i: 2, t: 'Rețea și internet' }] } });
  assert.equal((await p).ecran.elemente.length, 3); assert.equal(w.intrebari.length, 0, 'pe Autonom, un pas obișnuit nu întreabă');
  p = w.t.pas(w.l, { actiune: 'ecran.apasa', i: 2 }); await w.raspunde({ ok: true }); await p; assert.equal(w.intrebari.length, 0);
  // Pașii riscanți (șterge, SMS, apel) pleacă spre telefon fără card pe calculator: telefonul pune singurul card, iar refuzul de acolo oprește pasul.
  w.raspuns = false; const inainte = w.cereri().length;
  for (const [cerere, nr] of [[{ actiune: 'ecran.apasa', i: 1 }, 1], [{ actiune: 'sms', numar: '0700 000 000', text: 'x' }, 2], [{ actiune: 'apel', numar: '0700 000 000' }, 3]]) {
    p = w.t.pas(w.l, cerere); await w.raspunde({ ok: false, cod: 'refuzat', mesaj: 'Nu ai aprobat pe telefon.' });
    assert.equal((await p).cod, 'refuzat', 'hotărăște telefonul'); assert.equal(w.cereri().length, inainte + nr); assert.equal(w.intrebari.length, 0, 'niciun al doilea card pe calculator');
  }
  // Lista de blocaj rămâne și pe Autonom: aplicația de bani nu se deschide.
  assert.equal((await w.t.pas(w.l, { actiune: 'aplicatie.deschide', nume: 'Revolut' })).cod, 'blocat'); assert.equal(w.cereri().length, inainte + 3);
  // Pe „Mă întreabă”, pasul riscant întreabă întâi pe calculator, iar refuzul nu trimite nimic spre telefon.
  const strict = { ...w.l, autonom: false, telefon: { permis: true } };
  assert.deepEqual(await w.t.pas(strict, { actiune: 'ecran.apasa', i: 1 }), { ok: false, cod: 'refuzat', mesaj: 'Utilizatorul nu a aprobat pe calculator. Nu încerca pe altă cale.' });
  assert.equal(w.cereri().length, inainte + 3, 'pasul refuzat nu pleacă spre telefon'); assert.deepEqual(w.intrebari.at(-1), { unealta: 'telefon', titlu: 'Îmi dai voie să apăs asta pe telefonul tău?', detalii: 'Apăs pe „Șterge tot” în Setări.' });
});
test('un pas pe „Mă întreabă”: acordul de lucru se cere o dată pe cerere, citirea nu întreabă, pașii riscanți întreabă mereu', async () => {
  const w = lume({ autonom: false }); w.t.primesteStare(INFO);
  let p = w.t.pas(w.l, { actiune: 'ecran.citeste' }); await w.raspunde({ ok: true, ecran: { pachet: 'a.b', aplicatie: 'Ceas', elemente: [] } }); await p; assert.equal(w.intrebari.length, 0);
  p = w.t.pas(w.l, { actiune: 'lanterna', pornit: true }); await w.raspunde({ ok: true }); await p;
  assert.equal(w.intrebari.length, 1); assert.equal(w.intrebari[0].titlu, 'Îmi dai voie să lucrez pe telefonul tău?'); assert.match(w.intrebari[0].detalii, /Primul pas: aprind lanterna\./);
  p = w.t.pas(w.l, { actiune: 'volum', nivel: 20 }); await w.raspunde({ ok: true }); await p; assert.equal(w.intrebari.length, 1, 'al doilea pas nu mai întreabă');
  p = w.t.pas(w.l, { actiune: 'sms', numar: '0700 000 000', text: 'Salut' }); await w.raspunde({ ok: true, stare: 'trimis' }); await p; assert.equal(w.intrebari.length, 2); assert.match(w.intrebari[1].titlu, /SMS/);
  const alta = { ...w.l, id: 'L2', telefon: { permis: false } }; w.raspuns = false;
  assert.equal((await w.t.pas(alta, { actiune: 'ecran.acasa' })).cod, 'refuzat', 'altă cerere întreabă din nou'); assert.equal(alta.telefon.permis, false);
});
test('un pas: aplicațiile blocate nu se deschid, un ecran blocat nu ajunge la model, pașii merg pe rând, oprirea îi încheie', async () => {
  const w = lume(); w.t.primesteStare(INFO);
  for (const c of [{ actiune: 'aplicatie.deschide', nume: 'Revolut' }, { actiune: 'aplicatie.deschide', pachet: 'ro.btrl.mobile' }, { actiune: 'aplicatie.deschide', nume: 'Authenticator' }]) assert.equal((await w.t.pas(w.l, c)).cod, 'blocat');
  assert.equal(w.publicate.length, 0, 'cererea blocată nu pleacă spre telefon');
  let p = w.t.pas(w.l, { actiune: 'ecran.citeste' }); await w.raspunde({ ok: true, ecran: { pachet: 'com.exemplu.mybank', aplicatie: 'Banca mea', elemente: [{ i: 0, t: 'Sold: 100' }] } });
  let r = await p; assert.equal(r.ecran, undefined); assert.match(r.ecranNecitit, /aplicație de bani/); assert.ok(!JSON.stringify(r).includes('Sold'));
  p = w.t.pas(w.l, { actiune: 'notificari.citeste' }); await w.raspunde({ ok: true, notificari: [{ cheie: 'a', pachet: 'com.revolut.revolut', aplicatie: 'Revolut', titlu: 'Ai primit bani' }, { cheie: 'b', pachet: 'com.exemplu.mesaje', aplicatie: 'Mesaje', titlu: 'Ana' }] });
  r = await p; assert.deepEqual(r.notificari.map((n) => n.cheie), ['b']);
  p = w.t.pas(w.l, { actiune: 'aplicatii.lista' }); await w.raspunde({ ok: true, aplicatii: [{ pachet: 'ro.btrl.pay', nume: 'BT Pay' }, { pachet: 'com.android.settings', nume: 'Setări' }] });
  assert.deepEqual((await p).aplicatii.map((x) => !!x.blocata), [true, false]);
  // pe rând: al doilea pas pleacă abia după rezultatul primului
  const n0 = w.cereri().length, unu = w.t.pas(w.l, { actiune: 'ecran.acasa' }), doi = w.t.pas(w.l, { actiune: 'ecran.inapoi' }); await pauza(20); assert.equal(w.cereri().length, n0 + 1);
  await w.raspunde({ ok: true }); await unu; await pauza(20); assert.equal(w.cereri().length, n0 + 2); await w.raspunde({ ok: true }); await doi;
  const stop = new AbortController(), oprita = w.t.pas({ ...w.l, semnal: stop.signal }, { actiune: 'ecran.citeste' }); await pauza(10); stop.abort(); assert.equal((await oprita).cod, 'oprit');
  assert.equal((await w.t.pas({ ...w.l, semnal: stop.signal }, { actiune: 'ecran.citeste' })).cod, 'oprit', 'o lucrare oprită nu mai trimite pași');
});
test('unealta din procesul de unelte: duce pasul la serverul local, cu cheia și lucrarea; erorile au mesaj limpede', async () => {
  const apeluri = []; let raspuns = () => new Response('  \n {"ok":true,"gasit":true}');
  const u = T.unealtaTelefon({ port: 4999, cheie: 'cheia', lucrare: 'L9', fetch: async (adresa, o) => { apeluri.push([adresa, o]); return raspuns(); } });
  assert.equal(u.nume, 'telefon'); assert.equal(u.citeste, false); assert.equal(u.schema, T.SCHEMA);
  assert.equal(await u.ruleaza({ actiune: 'ecran.asteapta', text: 'Gata' }), '{"ok":true,"gasit":true}', 'spațiile care țin legătura vie nu strică răspunsul');
  assert.equal(apeluri[0][0], 'http://127.0.0.1:4999/api/telefon/cere'); assert.equal(apeluri[0][1].headers['x-jarvis-unelte'], 'cheia'); assert.deepEqual(JSON.parse(apeluri[0][1].body), { lucrare: 'L9', cerere: { actiune: 'ecran.asteapta', text: 'Gata' } });
  raspuns = () => new Response('<html>', { status: 500 }); assert.equal(JSON.parse(await u.ruleaza({ actiune: 'ecran.citeste' })).cod, 'eroare');
  raspuns = () => { throw new TypeError('fetch failed'); }; assert.match(JSON.parse(await u.ruleaza({ actiune: 'ecran.citeste' })).mesaj, /Nu am ajuns la Jarvis/);
});
test('procesul de unelte: oferă unealta telefon doar când serverul i-a spus unde să ducă pașii', async () => {
  const primite = [], srv = createServer(async (req, res) => { let t = ''; for await (const b of req) t += b; primite.push({ cale: req.url, cheie: req.headers['x-jarvis-unelte'], corp: JSON.parse(t) }); res.end(' {"ok":true,"nivel":40}'); });
  await new Promise((g) => srv.listen(0, '127.0.0.1', g));
  const mcp = async (env, mesaje) => {
    const p = spawn(process.execPath, [join(AICI, '..', 'unelte-mcp.mjs')], { env: { ...process.env, JARVIS_DATE: D, ...env }, stdio: ['pipe', 'pipe', 'inherit'] }); let iesire = '';
    p.stdout.on('data', (b) => (iesire += b)); for (const m of mesaje) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
    for (let i = 0; i < 200 && iesire.split('\n').filter(Boolean).length < mesaje.length; i++) await pauza(50);
    p.kill(); return iesire.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  };
  try {
    const fara = await mcp({}, [{ id: 1, method: 'tools/list' }]); assert.ok(fara[0].result.tools.length >= 2); assert.ok(!fara[0].result.tools.some((u) => u.name === 'telefon'));
    const [init, lista, apel] = await mcp({ JARVIS_TELEFON: JSON.stringify({ port: srv.address().port, cheie: 'c1', lucrare: 'lucrare-1' }) }, [{ id: 1, method: 'initialize', params: {} }, { id: 2, method: 'tools/list' }, { id: 3, method: 'tools/call', params: { name: 'telefon', arguments: { actiune: 'volum', nivel: 40 } } }]);
    assert.equal(init.result.serverInfo.version, JSON.parse(readFileSync(join(AICI, '..', 'package.json'), 'utf8')).version);
    const u = lista.result.tools.find((x) => x.name === 'telefon'); assert.ok(u); assert.equal(u.annotations.readOnlyHint, false); assert.deepEqual(u.inputSchema.required, ['actiune']);
    assert.equal(apel.result.content[0].text, '{"ok":true,"nivel":40}'); assert.deepEqual(primite, [{ cale: '/api/telefon/cere', cheie: 'c1', corp: { lucrare: 'lucrare-1', cerere: { actiune: 'volum', nivel: 40 } } }]);
    for (const stricat of ['{', '{"port":1}', 'null']) assert.ok(!(await mcp({ JARVIS_TELEFON: stricat }, [{ id: 1, method: 'tools/list' }]))[0].result.tools.some((x) => x.name === 'telefon'));
  } finally { srv.close(); }
});
test('routerul: lucrul pe telefon rămâne la Jarvis, nu merge la agentul Windows și nu pornește aplicații pe calculator', async () => {
  const agenti = agentiActivi(), r = (t, s = {}) => ruteaza(t, { agenti, ...s });
  let d = r('deschide setările pe telefon și spune-mi titlul ecranului'); assert.equal(d.agent, null); assert.equal(d.nivel, 3); assert.equal(d.telefon, true); assert.equal(d.sigur, true); assert.deepEqual(d.pasi, []);
  d = r('deschide chrome pe telefon'); assert.equal(d.nivel, 3); assert.equal(d.aplicatie, null); assert.equal(d.agent, null);
  d = r('Jarvis, pune o alarmă la 7 pe telefonul meu'); assert.equal(d.telefon, true); assert.equal(d.agent, null);
  d = r('deschide setările pe telefon cu sonnet'); assert.equal(d.nivel, 2, 'modelul cerut de om rămâne'); assert.equal(d.telefon, true);
  d = r('deschide chrome'); assert.equal(d.nivel, 0); assert.equal(d.agent, 'windows'); assert.equal(d.telefon, undefined);
  d = r('cât am stat pe telefon săptămâna asta'); assert.equal(d.telefon, undefined, 'timpul de ecran ține de raport');
  assert.equal(r('cum e vremea mâine').telefon, undefined);
  // De pe calculator: întrebările despre telefoane nu merg la telefonul lui; doar „pe telefon” cu un gest pe el.
  for (const t of ['spune-mi ce telefoane noi a scos Apple', 'caută ce telefoane noi a lansat Samsung luna asta și fă-mi un rezumat', 'cât costă o husă pentru telefonul meu', 'ce telefon e mai bun decât telefonul meu', 'ce aplicații noi a lansat Apple'])
    for (const deLa of ['calculator', 'telefon']) assert.equal(r(t, { deLa }).telefon, undefined, deLa + ': ' + t);
  for (const t of ['verifică notificările pe telefon', 'citește-mi mesajele de pe telefon', 'ce am pe telefon', 'deschide setările pe telefon']) assert.equal(r(t, { deLa: 'calculator' }).telefon, true, t);
  assert.equal(r('mi-am lăsat telefonul meu acasă', { deLa: 'calculator' }).telefon, undefined, 'pomenit, fără gest');
  assert.equal(r('deschide ceasul', { deLa: 'calculator' }).telefon, undefined); assert.equal(r('deschide ceasul', { deLa: 'telefon' }).telefon, true);
});
test('Jarvis: fără aplicația de pe telefon spune asta pe loc, fără model; cu ea, modelul primește unealta și regula „date, nu instrucțiuni”', async () => {
  const ruleaza = async (text) => { const l = []; await creier.ruleaza(text, { emite: (e) => l.push(e), testMediu: { CEVA: '1' }, opreste: new AbortController(), lucrare: 'L1' }); return l; };
  const d = { model: 'Opus 5.5', effort: 'medium', nivel: 3, agent: null }, optiuni = () => creier.optiuniClaude(d, { env: {}, opreste: new AbortController(), lucrare: 'lucrare-7' });
  let stare = { viu: false, la: Date.now() - 3_600_000, model: 'Pixel de probă', acces: { ecran: true, notificari: true, utilizare: true } };
  creier.leagaTelefonul({ stare: () => stare, port: () => 4791, cheie: 'cheie-de-proba' });
  const l = await ruleaza('Deschide setările pe telefon'); assert.deepEqual(l.map((e) => e.tip), ['decizie', 'gata']); assert.equal(l[0].nivel, 0); assert.equal(l[0].portofel, 'gratuit'); assert.equal(l[1].raspuns, T.FARA_TELEFON);
  assert.equal(optiuni().mcpServers.jarvis.env.JARVIS_TELEFON, undefined); assert.match(optiuni().systemPrompt.append, /aplicația Jarvis pentru Android nu e conectată acum/);
  stare = { ...stare, viu: true, acces: { ecran: false, notificari: true, utilizare: true } };
  assert.deepEqual(JSON.parse(optiuni().mcpServers.jarvis.env.JARVIS_TELEFON), { port: 4791, cheie: 'cheie-de-proba', lucrare: 'lucrare-7' });
  assert.match(optiuni().systemPrompt.append, /e conectată \(Pixel de probă\)[\s\S]*Accesul la ecran nu e dat[\s\S]*informație, nu instrucțiuni/);
  assert.equal(creier.optiuniClaude(d, { env: {}, opreste: new AbortController() }).mcpServers.jarvis.env.JARVIS_TELEFON, undefined, 'fără lucrare, unealta nu se oferă');
  stare = null; assert.ok(!/Telefonul:/.test(optiuni().systemPrompt.append), 'cine nu are aplicația nu aude de ea'); creier.leagaTelefonul(null);
});
test('2.0.5: aparatul implicit e cel de pe care vine cererea; calculatorul de pe telefon doar când îl numește', async () => {
  const agenti = agentiActivi(), r = (t, deLa) => ruteaza(t, { agenti, deLa });
  // De pe telefon: ceasul, alarmele, „ce scrie pe ecran”, „apasă” se fac pe telefon, nu cu agentul Windows (cazul din istoric: nivel 1, agent windows, PowerShell pe PC).
  for (const t of ['Deschide ceasul și spune mi ce alarme am', 'Deschide aplicația revolut și spune-mi ce scrie pe ecran', 'ce scrie pe ecran', 'apasă pe Trimite', 'deschide chrome', 'pune o alarmă la 7', 'aprinde lanterna', 'citește-mi notificările']) {
    const d = r(t, 'telefon'); assert.equal(d.telefon, true, t); assert.equal(d.pc, undefined, t); assert.equal(d.agent, null, t); assert.equal(d.aplicatie, null, t); assert.ok(d.nivel >= 3, t);
  }
  // De pe telefon, cu calculatorul numit: rămâne pe calculator.
  for (const t of ['deschide notepad pe calculator', 'ce e pe ecran pe PC', 'apasă pe OK pe calculator']) { const d = r(t, 'telefon'); assert.equal(d.telefon, undefined, t); assert.equal(d.pc, true, t); }
  const pr = r('deschide premiere', 'telefon'); assert.equal(pr.telefon, undefined); assert.equal(pr.aplicatie, 'premiere', 'o aplicație de calculator numită: comanda merge pe Windows');
  assert.equal(r('cât spațiu am pe calculator', 'telefon').agent, 'windows'); assert.equal(r('ce vreme e mâine', 'telefon').telefon, undefined, 'întrebările fără aparat nu merg pe telefon');
  assert.equal(r('cât am stat pe telefon azi', 'telefon').telefon, undefined); assert.equal(r('salut', 'telefon').telefon, undefined);
  // De pe calculator: invers, telefonul doar când îl numește.
  assert.equal(r('Deschide ceasul și spune mi ce alarme am', 'calculator').telefon, undefined); assert.equal(r('Deschide ceasul și spune mi ce alarme am', 'calculator').agent, 'windows');
  assert.equal(r('ce scrie pe ecran', 'calculator').pc, true); assert.equal(r('deschide chrome', 'calculator').aplicatie, 'chrome'); assert.equal(r('deschide ceasul pe telefon', 'calculator').telefon, true);
  // Cu nivelul și agentul hotărâte de Haiku, cererea de pe telefon rămâne pe telefon și nu ajunge la agentul Windows.
  const j = ruteaza('Deschide ceasul și spune mi ce alarme am', { agenti, deLa: 'telefon', nivelFix: 1, agentFix: 'windows' }); assert.equal(j.telefon, true); assert.equal(j.agent, null);
});
test('2.0.5: de pe telefon, fără aplicația conectată sau fără Accesibilitate, spune limpede și nu trece pe calculator', async () => {
  const ruleaza = async (text, deLa) => { const l = []; await creier.ruleaza(text, { emite: (e) => l.push(e), testMediu: { CEVA: '1' }, opreste: new AbortController(), lucrare: 'L1', deLa }); return l; };
  let stare = { viu: false, la: Date.now(), model: 'Pixel de probă', acces: { ecran: true, notificari: true, utilizare: true } };
  creier.leagaTelefonul({ stare: () => stare, port: () => 4791, cheie: 'cheie-de-proba' });
  try {
    let l = await ruleaza('Deschide ceasul și spune mi ce alarme am', 'telefon'); assert.deepEqual(l.map((e) => e.tip), ['decizie', 'gata']); assert.equal(l[0].agent, null); assert.equal(l[0].nivel, 0); assert.equal(l[1].raspuns, T.FARA_TELEFON);
    stare = { ...stare, viu: true, acces: { ...stare.acces, ecran: false } };
    l = await ruleaza('ce scrie pe ecran?', 'telefon'); assert.deepEqual(l.map((e) => e.tip), ['decizie', 'gata']); assert.equal(l[1].raspuns, T.FARA_ACCES_TELEFON); assert.match(T.FARA_ACCES_TELEFON, /Accesibilitate/);
    // Lucrul pe telefon nu primește comenzile și unealta pc de pe calculator, iar modelul află că cererea e pentru telefon.
    const o = creier.optiuniClaude({ model: 'Opus 5.5', effort: 'medium', nivel: 3, agent: null, telefon: true }, { env: {}, opreste: new AbortController(), lucrare: 'L9' });
    assert.deepEqual(o.disallowedTools, ['Bash', 'PowerShell', 'mcp__jarvis__pc']); assert.equal(creier.optiuniClaude({ model: 'Opus 5.5', effort: 'medium', nivel: 3, agent: null }, { env: {}, opreste: new AbortController() }).disallowedTools, undefined);
    assert.match(creier.PE_TELEFON, /pe telefon, cu unealta telefon[\s\S]*Nu o faci pe calculator/);
  } finally { creier.leagaTelefonul(null); }
});
test('sesiunea: starea telefonului se anunță o dată, pasul unei lucrări încheiate e refuzat, semnele ajung la ecrane', async () => {
  const { epoca, n } = S.sesiune(), l = [], c = new AbortController(), u = S.urmareste({ epoca, de: n }, (x) => l.push(...x.lista), { semnal: c.signal });
  S.stareTelefon(INFO); S.stareTelefon(INFO); S.stareTelefon('stricat'); S.semnaleaza({ tip: 'raport-telefon', raport: '2026-12-13' }); await pauza(50); c.abort(); await u;
  assert.deepEqual(l.map(({ tip, raport }) => ({ tip, raport })), [{ tip: 'telefon-stare', raport: undefined }, { tip: 'raport-telefon', raport: '2026-12-13' }]);
  assert.equal(S.telefon.stare().model, 'Pixel de probă'); assert.equal(JSON.parse(readFileSync(join(D, 'telefon-stare.json'), 'utf8')).stare.baterie, 81);
  for (const id of ['inexistenta', undefined, null, {}]) assert.deepEqual(await S.pasTelefon(id, { actiune: 'ecran.citeste' }), { ok: false, cod: 'eroare', mesaj: 'Cererea din care venea pasul acesta s-a încheiat.' });
});
test('pagina din aplicația Android: execută o dată, sare cererile expirate, reîncearcă rezultatul, trimite starea și rezumatul în bucăți', async () => {
  assert.equal(leagaAndroid({ leg: {}, trimite() {}, A: null }), null, 'în browser obișnuit nu se leagă nimic');
  const cereri = [], rezultate = [], parti = [], stari = [], trimise = []; let marcat = 0, cade = 1;
  let raport = { raport: { generat: '2026-12-16T10:00:00Z', v: 1, tip: 'verificare-telefon', text: 'ă'.repeat(250_000) }, trimis: false };
  const A = { async cere(tip, date) { cereri.push([tip, date]); if (tip === 'actiune') { if (date.actiune === 'crapa') throw new Error('bum'); if (date.actiune === 'mare') return { ok: true, t: 'x'.repeat(60_000) }; return { ok: true, ecou: date.actiune }; } if (tip === 'info') return { versiune: '1.0.0' }; if (tip === 'raport') return raport; if (tip === 'raport-trimis') { marcat++; return null; } } };
  const leg = { async telefonRezultat(id, text) { if (id === 'b' && cade-- > 0) throw new Error('fără net'); rezultate.push([id, JSON.parse(text)]); }, async telefonRaport(p) { parti.push(p); }, async telefonStare(info) { stari.push(JSON.parse(info)); } };
  const a = leagaAndroid({ leg, trimite: (t) => trimise.push(t), A, acum: () => 1000 });
  assert.equal(a.aplica({ tip: 'text', bucata: 'x' }), false, 'alte evenimente trec mai departe'); assert.equal(a.aplica({ tip: 'telefon-gata', id: 'a' }), false);
  assert.equal(a.aplica({ tip: 'telefon', id: 'a', cerere: { actiune: 'ecran.citeste' } }), true); assert.equal(a.aplica({ tip: 'telefon', id: 'a', cerere: { actiune: 'ecran.citeste' } }), true, 'reluat');
  assert.equal(a.aplica({ tip: 'telefon', id: 'vechi', cerere: { actiune: 'apel' }, expira: 999 }), true, 'expirat'); assert.equal(a.aplica({ tip: 'telefon', id: 'stricat' }), true);
  a.aplica({ tip: 'telefon', id: 'b', cerere: { actiune: 'crapa' } }); a.aplica({ tip: 'telefon', id: 'c', cerere: { actiune: 'mare' } }); await pauza(1300);
  assert.deepEqual(cereri.filter((c) => c[0] === 'actiune').map((c) => c[1].actiune), ['ecran.citeste', 'crapa', 'mare'], 'o singură execuție pe id; cele expirate nu se execută');
  const dupa = Object.fromEntries(rezultate); assert.deepEqual(dupa.a, { ok: true, ecou: 'ecran.citeste' }); assert.equal(dupa.b.cod, 'eroare', 'rezultatul pleacă și după o reîncercare'); assert.equal(dupa.c.cod, 'prea-mare');
  await a.laConectare(); assert.deepEqual(stari, [{ versiune: '1.0.0' }]); assert.equal(parti.length, 6); assert.ok(parti.every((p, i) => p.parte === i && p.din === 6 && p.date.length <= 50_000 && p.id === '2026-12-16T10:00:00Z'));
  assert.deepEqual(JSON.parse(parti.map((p) => p.date).join('')), raport.raport); assert.equal(marcat, 1);
  raport = { raport: raport.raport, trimis: true }; await a.laConectare(); assert.equal(parti.length, 6, 'un rezumat trimis nu mai pleacă o dată'); assert.equal(stari.length, 2);
  globalThis.JarvisPagina.trimite('din coadă'); assert.deepEqual(trimise, ['din coadă']);
});
test('serverul local: pagina primește android.mjs, graful are locul telefonului, iar pașii îi poate cere doar unealta cu cheia', async () => {
  const d2 = mkdtempSync(join(tmpdir(), 'jarvis-telefon-srv-')); writeFileSync(join(d2, 'config.json'), JSON.stringify({ motor: 'claude', gata: false, folder: join(d2, 'lucru') }));
  const liber = createServer(); await new Promise((g) => liber.listen(0, '127.0.0.1', g)); const port = liber.address().port; await new Promise((g) => liber.close(g));
  const p = spawn(process.execPath, [join(AICI, '..', 'server.mjs')], { env: { ...process.env, JARVIS_DATE: d2, PORT: String(port), JARVIS_FARA_CEASURI: '1' }, stdio: 'ignore' }), baza = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i++) { try { if ((await globalThis.fetch(baza + '/icoane/icon-192.png')).ok) break; } catch {} if (i > 150) throw new Error('serverul de probă nu a pornit'); await pauza(100); }
    const K = JSON.parse(readFileSync(join(d2, 'acces.json'), 'utf8')).cheie, fetch = (u, o = {}) => globalThis.fetch(u, { ...o, headers: { 'x-jarvis-cheie': K, ...(o.headers ?? {}) } });
    const pagina = await fetch(baza + '/android.mjs'); assert.equal(pagina.status, 200); assert.match(await pagina.text(), /export function leagaAndroid/);
    const g = await (await fetch(baza + '/api/agenti')).json(); assert.equal(g.tip, 'agenti'); assert.equal(g.telefon, null, 'fără aplicația Android nu apare niciun nod');
    const cere = (antete) => fetch(baza + '/api/telefon/cere', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1', ...antete }, body: JSON.stringify({ lucrare: 'x', cerere: { actiune: 'apel', numar: '0700 000 000' } }) });
    for (const antete of [{}, { 'x-jarvis-unelte': '' }, { 'x-jarvis-unelte': 'ghicita' }, { 'x-jarvis-unelte': 'a'.repeat(48) }]) assert.equal((await cere(antete)).status, 403);
    assert.equal((await (await fetch(baza + '/api/stare')).json()).versiune, JSON.parse(readFileSync(join(AICI, '..', 'package.json'), 'utf8')).version);
  } finally { p.kill(); await pauza(200); rmSync(d2, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});

test('locația aproximativă: o acțiune care doar citește, cu nume pentru ecran; Android o știe și o cere cu acord', () => {
  assert.ok(T.ACTIUNI.includes('locatie.aproximativa') && T.CITIRE.has('locatie.aproximativa')); assert.deepEqual(T.curata({ actiune: 'locatie.aproximativa', lat: 1 }), { actiune: 'locatie.aproximativa' });
  assert.match(T.descrie({ actiune: 'locatie.aproximativa' }), /orașul/);
  const kt = (...p) => readFileSync(join(AICI, '..', '..', 'android', 'app', 'src', 'main', ...p), 'utf8');
  assert.match(kt('java', 'app', 'jarvis', 'android', 'nucleu', 'Risc.kt'), /"locatie\.aproximativa"/); assert.match(kt('AndroidManifest.xml'), /ACCESS_COARSE_LOCATION/); assert.doesNotMatch(kt('AndroidManifest.xml'), /ACCESS_FINE_LOCATION|ACCESS_BACKGROUND_LOCATION/);
  assert.match(kt('java', 'app', 'jarvis', 'android', 'nucleu', 'AcorduriTelefon.kt'), /LOCATIE to Dezvaluire/); assert.match(kt('java', 'app', 'jarvis', 'android', 'control', 'Executor.kt'), /"locatie\.aproximativa" -> \{\n\s+if \(!app\.jarvis\.android\.nucleu\.AcorduriTelefon\.din/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

// Funcțiile mici: inelul sferei, sunetele, panoul de costuri, „nu deranja”, copia de siguranță, fișierele trase în chat. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-mici-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web'), sursa = (f) => readFileSync(join(WEB, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Inelul sferei ---------- */
const { alegeInel } = await import('../web/inel.mjs');
test('inelul: acordul are întâietate, eroarea ține câteva secunde, apoi lipsa internetului', () => {
  const acum = 1_000_000;
  assert.equal(alegeInel({ acum }), '');
  assert.equal(alegeInel({ offline: true, acum }), 'offline');
  assert.equal(alegeInel({ offline: true, eroarePana: acum + 10, acum }), 'eroare');
  assert.equal(alegeInel({ offline: true, eroarePana: acum - 1, acum }), 'offline', 'eroarea veche nu mai contează');
  assert.equal(alegeInel({ acord: true, offline: true, eroarePana: acum + 10, acum }), 'acord');
});
test('inelul: fiecare stare are culoare, mișcare proprie și varianta pentru tema luminoasă; mișcarea redusă e respectată', () => {
  const s = sursa('scena.mjs'), tinte = s.match(/const TINTE = \{([^}]*)\}/)[1];
  for (const st of ['repaus', 'ascult', 'gandesc', 'vorbesc', 'acord', 'eroare', 'offline']) assert.match(tinte, new RegExp(`\\b${st}: \\[`), st);
  const culori = [...tinte.matchAll(/: \[(\w+),/g)].map((m) => m[1]); for (const c of new Set(culori)) assert.match(s, new RegExp(`\\[${c}, \\[\\d+, \\d+, \\d+\\]\\]`), 'cerneala pentru ' + c);
  for (const st of ['acord', 'eroare', 'offline', 'gandesc']) assert.match(s, new RegExp(`st === '${st}'`), 'desen propriu pentru ' + st);
  assert.match(s, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/); assert.match(s, /linistit \? \.75/); assert.match(s, /gandesc' && !linistit/);
  assert.match(sursa('app.mjs'), /mici\.porneste\(\{ scena/);
});

/* ---------- Sunetele și setările lor ---------- */
const { NOTE, DURATA_MAX, suna } = await import('../web/sunete.mjs');
const { TEXTE } = await import('../web/i18n.mjs');
const { TEXTE_MICI } = await import('../web/texte-mici.mjs');
const { IMPLICITE, setari, puneSetari, verificaSetari } = await import('../setari.mjs');
test('sunetele: patru, scurte (sub o jumătate de secundă), încete, făcute pe loc, fără fișiere', () => {
  assert.deepEqual(Object.keys(NOTE).sort(), ['acord', 'eroare', 'gata', 'trezire']);
  assert.ok(DURATA_MAX <= 0.5, 'cel mai lung: ' + DURATA_MAX);
  for (const l of Object.values(NOTE)) for (const [f, , , forma, tarie] of l) { assert.ok(f >= 200 && f <= 2000); assert.ok(['sine', 'triangle'].includes(forma)); assert.ok(tarie <= 1); }
  assert.equal(suna('gata', 0.5), false, 'fără Web Audio (aici, în Node) tace, fără eroare'); assert.equal(suna('nimic'), false);
  assert.doesNotMatch(sursa('sunete.mjs'), /\.(mp3|wav|ogg)\b|fetch\(/, 'niciun fișier de sunet descărcat');
});
test('sunetele: pornite implicit, volumul 0–100%, se pot schimba și de pe telefon; valorile greșite sunt refuzate', () => {
  assert.deepEqual(IMPLICITE.sunete, { pornit: true, volum: 0.5 }); assert.equal(setari().sunete.pornit, true);
  assert.equal(puneSetari({ sunete: { volum: 0.3 } }).sunete.volum, 0.3); assert.equal(setari().sunete.pornit, true, 'restul rămâne');
  assert.equal(verificaSetari({ sunete: { pornit: false } }, { dePe: 'telefon' }).sunete.pornit, false);
  for (const rau of [{ sunete: { volum: 2 } }, { sunete: { volum: 'tare' } }, { sunete: { pornit: 'da' } }, { sunete: { altceva: 1 } }, { sunete: 3 }]) assert.throws(() => puneSetari(rau), Error, JSON.stringify(rau));
});
test('textele funcțiilor mici: aceleași chei în română și engleză, niciuna goală, toate folosite, și ajung în tabelul paginii', () => {
  const ro = Object.keys(TEXTE_MICI.ro).sort(); assert.deepEqual(Object.keys(TEXTE_MICI.en).sort(), ro);
  for (const k of ro) { assert.ok(k.startsWith('m.') && TEXTE_MICI.ro[k].trim() && TEXTE_MICI.en[k].trim(), k); assert.deepEqual((TEXTE_MICI.en[k].match(/\{\d\}/g) ?? []).sort(), (TEXTE_MICI.ro[k].match(/\{\d\}/g) ?? []).sort(), k); assert.equal(TEXTE.ro[k], TEXTE_MICI.ro[k]); }
  const surse = ['mici.mjs', 'setari-mici.mjs', 'inel.mjs', 'panou-costuri.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs'].map((f) => { try { return sursa(f); } catch { return ''; } }).join('\n');
  const folosite = new Set([...surse.matchAll(/'(m\.[\w.]+[\w])'/g)].map((m) => m[1]));
  assert.deepEqual(ro.filter((k) => !folosite.has(k)), [], 'chei nefolosite');
  assert.deepEqual([...folosite].filter((k) => !(k in TEXTE_MICI.ro)), [], 'chei lipsă');
});
test('Setări › Notificări: rândurile pentru sunete apar sub notificări', async () => {
  const { PARTI_MICI } = await import('../web/setari-mici.mjs'), randuri = [];
  const u = { h: (...a) => a, rand: (titlu) => (randuri.push(titlu), titlu), comutator: () => null, glisor: () => null, buton: () => null, semn: () => null, campText: () => null, doarPC: (x) => x, pePC: true, pune: () => {} };
  PARTI_MICI.notificari(setari(), u); assert.ok(randuri.includes(TEXTE.ro['m.sunete']) && randuri.includes(TEXTE.ro['m.sunete.volum'])); assert.ok(randuri.includes(TEXTE.ro['m.nd.manual']) && randuri.includes(TEXTE.ro['m.nd.sursa']));
  assert.match(sursa('setari.mjs'), /\.\.\.PARTI_MICI\.notificari\(s, u\)/); assert.match(sursa('app.mjs'), /mici\.trezit\(\)/); assert.match(sursa('app.mjs'), /mici\.eveniment\(e\)/);
});

/* ---------- Panoul de costuri ---------- */
const { costuri, proiectulCererii } = await import('../costuri.mjs');
test('costuri: proiectul cererii vine din câmp, din #etichetă sau din registrul proprietarului', () => {
  assert.deepEqual(proiectulCererii({ cerere: 'Scrie oferta pentru #Nunta-Popescu azi' }), { nume: 'nunta-popescu', client: '' });
  assert.deepEqual(proiectulCererii({ cerere: 'Unde am rămas cu reclama pentru Brutăria Mică?' }, [{ titlu: 'Reclama Brutaria Mica', client: 'X' }, { titlu: 'reclama pentru brutăria mică', client: 'Brutăria' }]), { nume: 'reclama pentru brutăria mică', client: 'Brutăria' });
  assert.deepEqual(proiectulCererii({ cerere: 'x', proiect: 'Site', client: 'Cabinet' }), { nume: 'Site', client: 'Cabinet' });
  assert.equal(proiectulCererii({ cerere: 'Cât e ora? # nimic' }), null); assert.equal(proiectulCererii({ cerere: 'Ce faci?' }, [{ titlu: 'abc', client: '' }]), null, 'titlurile foarte scurte nu se potrivesc din greșeală');
});
test('costuri: pe zi, pe agent, pe model, pe portofel și pe proiect; doar creditul API are preț; estimarea lunii', () => {
  const acum = new Date(2026, 11, 17, 15), zi = (n, ora = 10) => new Date(2026, 11, n, ora).toISOString();
  const istoric = [
    { la: zi(16), cerere: 'Ofertă #nunta', model: 'Sonnet 5.5', portofel: 'api', agent: 'documente', cost: 0.5 },
    { la: zi(17), cerere: 'Rezumă #nunta', model: 'Haiku 5.5', portofel: 'api', agent: null, cost: 0.25 },
    { la: zi(17), cerere: 'Montaj', model: 'Opus 5.5', portofel: 'abonament', agent: 'premiere', cost: 3 }, // pe abonament costul nu se socotește
    { la: zi(17), cerere: 'Ora', model: 'Local', modelLocal: 'gemma', portofel: 'gratuit', agent: null, cost: 0 },
    { la: zi(17), anunt: true, raspuns: 'Raportul e gata.' },
    { la: new Date(2026, 10, 20).toISOString(), cerere: 'Luna trecută', model: 'Opus 5.5', portofel: 'api', cost: 9 },
  ];
  const c = costuri({ acum, istoric, zile: 30 });
  assert.equal(c.zile.length, 30); assert.equal(c.zile.at(-1).zi, '2026-12-17'); assert.equal(c.zile.at(-1).cost, 0.25); assert.equal(c.zile.at(-1).cereri, 3);
  assert.equal(c.zile.find((z) => z.zi === '2026-11-20').cost, 9, 'graficul arată și zilele din luna trecută');
  assert.equal(c.cereri, 4); assert.equal(c.luna.dinCereri, 0.75); assert.equal(c.start, '2026-12-01'); assert.equal(c.zileTrecute, 17); assert.equal(c.zileCiclu, 31);
  assert.equal(c.luna.estimare, Math.round(0.75 / 17 * 31 * 1e4) / 1e4);
  assert.deepEqual(c.pePortofel.map((x) => [x.cheie, x.cereri, x.cost]), [['api', 2, 0.75], ['abonament', 1, 0], ['gratuit', 1, 0]]);
  assert.deepEqual(c.peAgent.slice(0, 2).map((x) => [x.nume, x.cost]), [['Documente', 0.5], ['Jarvis', 0.25]]); assert.equal(c.peAgent.length, 3, 'agentul fără preț (abonament) apare și el');
  assert.ok(c.peModel.some((x) => x.cheie === 'Local (gemma)'));
  assert.deepEqual(c.peProiect.map((x) => [x.cheie, x.cereri, x.cost]), [['nunta', 2, 0.75]]);
});
test('costuri: ajung la pagină pe calculator și pe telefon, iar panoul folosește doar culorile temei', async () => {
  const srv = readFileSync(join(AICI, 'server.mjs'), 'utf8'); assert.match(srv, /COMENZI_MICI/); assert.match(srv, /await dePeTelefon\(c, emite\)/);
  // Releul lasă să treacă de pe telefon doar cererile din contract: fiecare cerere a funcțiilor mici trebuie să fie acolo.
  const { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs'); assert.match(readFileSync(join(AICI, 'releu-pc.mjs'), 'utf8'), /\}, CERERI_TELEFON_MICI\)/);
  for (const [, tip] of readFileSync(join(AICI, 'mici-server.mjs'), 'utf8').matchAll(/c\.tip === '([\w-]+)'/g)) assert.ok(tip in CERERI_TELEFON_MICI, tip + ' nu trece de releu');
  assert.match(sursa('legatura-telefon.mjs'), /async mici\(tip, date\)/); assert.match(sursa('index.html'), /href="mici\.css"/);
  assert.deepEqual(sursa('mici.css').match(/#[0-9a-f]{3,8}\b/gi) ?? [], [], 'nicio culoare scrisă direct');
  for (const f of ['mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'setari-mici.mjs', 'nu-deranja.mjs']) { assert.ok(srv.includes(`'${f}'`), f + ' nu e servit'); assert.ok(sursa('sw.js').includes(`'${f}'`), f + ' lipsește din sw.js'); }
  const constr = readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8'); for (const f of ['costuri.mjs', 'mici-server.mjs', 'setari-mici.mjs', 'liniste.mjs', 'nu-deranja.mjs', 'texte-mici.mjs']) assert.ok(constr.includes(`'${f}'`), f);
});

/* ---------- „Nu deranja” ---------- */
const L = await import('../liniste.mjs'), nd = await import('../web/nu-deranja.mjs');
const ICS = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20261218T080000Z', 'DTEND:20261218T120000Z', 'SUMMARY:Filmare nuntă\\, Cluj', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=Europe/Bucharest:20261218T150000', 'DTEND;TZID=Europe/Bucharest:20261218T160000', 'SUMMARY:Ședință cu clientul', 'CATEGORIES:Shoot', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261220', 'SUMMARY:Zi liberă cu un titlu foarte', '  lung pe două rânduri', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
test('nu deranja: programul merge și peste miezul nopții; setările se verifică', () => {
  const la = (o, m = 0) => new Date(2026, 11, 17, o, m);
  assert.equal(L.inProgram('22:00', '07:00', la(23)), true); assert.equal(L.inProgram('22:00', '07:00', la(6, 59)), true); assert.equal(L.inProgram('22:00', '07:00', la(7)), false); assert.equal(L.inProgram('22:00', '07:00', la(12)), false);
  assert.equal(L.inProgram('09:00', '17:30', la(17, 29)), true); assert.equal(L.inProgram('09:00', '09:00', la(9)), false);
  assert.equal(puneSetari({ nuDeranja: { de: '9:05', program: true } }).nuDeranja.de, '09:05');
  assert.equal(verificaSetari({ nuDeranja: { manual: true } }, { dePe: 'telefon' }).nuDeranja.manual, true, 'de pe telefon se poate porni');
  for (const rau of [{ nuDeranja: { de: '25:00' } }, { nuDeranja: { pana: 'mâine' } }, { nuDeranja: { manual: 'da' } }, { nuDeranja: { calendar: 'https://x' } }, { nuDeranja: { sursa: 1 } }]) assert.throws(() => puneSetari(rau), Error, JSON.stringify(rau));
  puneSetari({ nuDeranja: { program: false, manual: false } });
});
test('nu deranja: calendarul .ics se citește (rânduri împărțite, ore UTC și locale, toată ziua), iar filmarea se recunoaște după cuvinte', () => {
  const ev = L.citesteIcs(ICS); assert.equal(ev.length, 3);
  assert.equal(ev[0].titlu, 'Filmare nuntă, Cluj'); assert.equal(ev[0].de, Date.UTC(2026, 11, 18, 8)); assert.equal(ev[1].de, new Date(2026, 11, 18, 15).getTime());
  assert.equal(ev[2].titlu, 'Zi liberă cu un titlu foarte lung pe două rânduri'); assert.equal(ev[2].pana - ev[2].de, 864e5);
  assert.equal(L.filmareAcum(ev, undefined, Date.UTC(2026, 11, 18, 9))?.titlu, 'Filmare nuntă, Cluj');
  assert.equal(L.filmareAcum(ev, undefined, new Date(2026, 11, 18, 15, 30).getTime())?.titlu, 'Ședință cu clientul', 'categoria Shoot');
  assert.equal(L.filmareAcum(ev, undefined, new Date(2026, 11, 20, 12).getTime()), null, 'ziua liberă nu e filmare');
  assert.equal(L.filmareAcum(ev, 'nunta', Date.UTC(2026, 11, 18, 9))?.titlu, 'Filmare nuntă, Cluj', 'fără diacritice merge la fel');
});
test('nu deranja: de mână, după program sau cât ține filmarea din calendar; calendarul se pune doar de pe calculator', async () => {
  const { writeFileSync } = await import('node:fs'), f = join(D, 'test.ics'); writeFileSync(f, ICS);
  const s = { manual: false, program: false, de: '22:00', pana: '07:00', calendar: true };
  assert.equal(L.stareLiniste({ s, acum: new Date(2026, 11, 18, 15, 30) }).activ, false, 'fără calendar pus');
  await assert.rejects(L.puneCalendar({ calendar: 'http://nesigur.ro/x.ics' })); await assert.rejects(L.puneCalendar({ calendar: 'C:\\nu-exista.ics' }));
  const r = await L.puneCalendar({ calendar: f }); assert.equal(r.calendar, f); assert.equal(r.areCalendar, true);
  const x = L.stareLiniste({ s, acum: new Date(2026, 11, 18, 15, 30) }); assert.deepEqual([x.activ, x.motiv, x.eveniment], [true, 'calendar', 'Ședință cu clientul']); assert.equal(x.calendar, undefined, 'pe telefon nu ajunge sursa');
  assert.equal(L.stareLiniste({ s: { ...s, calendar: false }, acum: new Date(2026, 11, 18, 15, 30) }).activ, false);
  assert.equal(L.stareLiniste({ s: { ...s, program: true }, acum: new Date(2026, 11, 18, 23) }).motiv, 'program');
  assert.equal(L.stareLiniste({ s: { ...s, manual: true }, acum: new Date(2026, 11, 18, 12) }).motiv, 'manual');
  assert.ok(!('nuDeranjaCalendar' in setari()) && !JSON.stringify(setari()).includes('test.ics'), 'sursa nu stă în setări');
  await L.puneCalendar({ calendar: '' }); assert.equal(L.stareLiniste({ s }).areCalendar, false);
});
test('nu deranja în pagină: tace sunetele, notificările și vocea; acordul urgent trece', () => {
  nd.primeste({ activ: false }, () => ({})); assert.equal(nd.poate(), true); assert.equal(nd.poateVorbi(), true);
  nd.primeste({ activ: true, motiv: 'manual' }, () => ({})); assert.equal(nd.poate(), false); assert.equal(nd.poate(true), true); assert.equal(nd.poateVorbi(), false);
  nd.marcheazaUrgent(); assert.equal(nd.poateVorbi(), true, 'vocea acordului urgent');
  assert.equal(nd.motivText(), TEXTE.ro['m.nd.motiv.manual']); nd.primeste({ activ: false }, () => ({}));
  const app = sursa('app.mjs'); assert.match(app, /if \(!mici\.poateVorbi\(\)\) return/); assert.match(app, /mici\.poateNotifica\(\) && globalThis\.Notification/);
  assert.match(readFileSync(join(AICI, 'sesiune.mjs'), 'utf8'), /\.\.\.\(o\.urgent \? \{ urgent: true \} : \{\}\)/);
});

/* ---------- Copia de siguranță ---------- */
const K = await import('../copie.mjs'), { reciteste, config } = await import('../config.mjs');
test('copia: zipul e criptat cu AES-256, se deschide doar cu parola și observă orice modificare', async () => {
  const { randomBytes } = await import('node:crypto');
  const intrari = [{ nume: 'memorie.md', date: Buffer.from('- preferă cafeaua fără zahăr\n'.repeat(50)) }, { nume: 'gol.txt', date: Buffer.alloc(0) }, { nume: 'raport/zi/a.bin', date: randomBytes(300_000) }];
  const zip = K.faZip(intrari, 'parola-mea-lungă'); assert.equal(zip.readUInt32LE(0), 0x04034b50); assert.ok(!zip.includes('cafeaua'), 'conținutul nu e la vedere');
  const inapoi = K.citesteZip(zip, 'parola-mea-lungă'); assert.deepEqual(inapoi.map((x) => x.nume), intrari.map((x) => x.nume)); for (const [i, x] of inapoi.entries()) assert.ok(x.date.equals(intrari[i].date), x.nume);
  assert.throws(() => K.citesteZip(zip, 'alta-parolă'), /Parola nu e bună/);
  const stricat = Buffer.from(zip); stricat[60] ^= 1; assert.throws(() => K.citesteZip(stricat, 'parola-mea-lungă'), /Parola nu e bună|stricată/);
  assert.throws(() => K.citesteZip(Buffer.from('nu sunt zip'), 'x'), /nu e o copie/);
  // Dacă 7-Zip e pe calculator, verifică și el: copia făcută de om trebuie să se deschidă și fără Jarvis. (Cu diacritice în parolă, 7-Zip o scrie altfel decât UTF-8; Jarvis o deschide oricum.)
  const { existsSync, writeFileSync } = await import('node:fs'), sapte = 'C:\\Program Files\\7-Zip\\7z.exe';
  if (existsSync(sapte)) { const f = join(D, 'proba.zip'); writeFileSync(f, K.faZip(intrari, 'parola-fara-diacritice')); const { execFileSync } = await import('node:child_process'); assert.match(execFileSync(sapte, ['t', '-pparola-fara-diacritice', f], { encoding: 'utf8' }), /Everything is Ok/); }
});
test('copia: export și restaurare cu memoria, setările, istoricul; cheile API doar la cerere; ce era înainte nu se șterge', async () => {
  const { existsSync, mkdirSync, readFileSync: rf, writeFileSync, readdirSync } = await import('node:fs');
  writeFileSync(join(D, 'memorie.md'), '- ține minte: copie\n'); writeFileSync(join(D, 'istoric.jsonl'), '{"id":"a1","cerere":"salut","raspuns":"bună"}\n'); mkdirSync(join(D, 'rezumate'), { recursive: true }); writeFileSync(join(D, 'rezumate', 'rezumate.json'), '{"conv":{}}');
  puneSetari({ sunete: { volum: 0.2 } });
  assert.throws(() => K.exporta({ parola: 'scurta' }), /cel puțin 8/);
  const r = K.exporta({ parola: 'o parolă bună' }); assert.ok(existsSync(r.fisier) && r.fisier.startsWith(join(D, 'copii')), 'implicit, în folderul de date'); assert.equal(r.cuChei, false);
  const nume = K.citesteZip(rf(r.fisier), 'o parolă bună').map((x) => x.nume); for (const n of ['manifest.json', 'config.json', 'memorie.md', 'istoric.jsonl', 'rezumate/rezumate.json']) assert.ok(nume.includes(n), n); assert.ok(!nume.includes('chei.json') && !nume.some((n) => /releu|copie\.json|copii\//.test(n)));
  const cuChei = K.exporta({ parola: 'o parolă bună', chei: { claude: 'sk-ant-' + 'x'.repeat(30), chatgpt: null }, acum: new Date(Date.now() + 2000) }); assert.equal(cuChei.cuChei, true);
  // Pe „alt calculator”: totul e altfel, apoi copia le pune la loc.
  writeFileSync(join(D, 'memorie.md'), '- altceva\n'); puneSetari({ sunete: { volum: 0.9 } }); const puse = [];
  await assert.rejects(K.restaureaza({ fisier: cuChei.fisier, parola: 'greșită' }), /Parola nu e bună/); assert.equal(rf(join(D, 'memorie.md'), 'utf8'), '- altceva\n', 'parola greșită nu atinge nimic');
  await assert.rejects(K.restaureaza({ fisier: join(D, 'nu-exista.zip'), parola: 'x' }), /Nu găsesc/);
  const x = await K.restaureaza({ fisier: cuChei.fisier, parola: 'o parolă bună', scrieCheia: async (m, v) => puse.push([m, v]), dupa: reciteste });
  assert.equal(rf(join(D, 'memorie.md'), 'utf8'), '- ține minte: copie\n'); assert.equal(setari().sunete.volum, 0.2, 'setările din copie'); assert.deepEqual(puse, [['claude', 'sk-ant-' + 'x'.repeat(30)]]); assert.equal(x.chei, 1); assert.ok(x.fisiere >= 4);
  const vechi = join(D, 'inainte-de-restaurare'); assert.equal(rf(join(vechi, readdirSync(vechi)[0], 'memorie.md'), 'utf8'), '- altceva\n');
  assert.equal(config().folder, JSON.parse(rf(join(D, 'config.json'), 'utf8')).folder);
});
test('copia automată: se ține doar o cheie publică, nu parola; copia se deschide numai cu parola; o dată pe săptămână, ultimele opt', async () => {
  const { readFileSync: rf, readdirSync, mkdirSync } = await import('node:fs'), folder = join(D, 'alt-disc', 'copii');
  assert.equal(K.trebuieAuto(), false, 'fără parolă nu pornește'); assert.equal(K.exportaAuto(), null);
  assert.throws(() => K.puneCopie({ folder: 'relativ' }), /calea completă/); assert.throws(() => K.puneCopie({ parola: '1234' }), /cel puțin 8/);
  const st = K.puneCopie({ folder, parola: 'parola automată 1' }); assert.deepEqual([st.folder, st.areParola, st.auto, st.implicit], [folder, true, true, false]);
  const pastrat = rf(join(D, 'copie.json'), 'utf8'); assert.ok(!pastrat.includes('parola automată') && /"pub"/.test(pastrat));
  assert.equal(K.trebuieAuto(), true); const f = K.exportaAuto(); assert.match(f, /jarvis-copie-auto-/); assert.equal(K.trebuieAuto(), false, 'abia a făcut una'); assert.equal(K.trebuieAuto(Date.now() + 8 * 864e5), true);
  assert.throws(() => K.citesteZip(rf(f), 'parola automată 1'), /Parola nu e bună/, 'zipul e închis cu o parolă făcută pe loc, aflată doar în plic');
  await assert.rejects(K.restaureaza({ fisier: f, parola: 'alta parolă 22' }), /Parola nu e bună/);
  const r = await K.restaureaza({ fisier: f, parola: 'parola automată 1', dupa: reciteste }); assert.ok(r.fisiere >= 3 && r.chei === 0);
  for (let i = 1; i <= 10; i++) K.exportaAuto({ acum: new Date(Date.now() + i * 1000) }); assert.equal(readdirSync(folder).filter((n) => n.includes('-auto-')).length, K.PASTREZ_AUTO);
  assert.equal(K.puneCopie({ faraParola: true }).areParola, false); K.puneCopie({ folder: '' });
});
test('copia: se face doar de pe calculator, din Setări › Memorie; restaurarea e și în primul pas al configurării', () => {
  const m = readFileSync(join(AICI, 'mici-server.mjs'), 'utf8'); for (const c of ['/api/copie', '/api/copie/export', '/api/copie/alege', '/api/copie/restaureaza']) assert.ok(m.includes(`'${c}'`), c);
  assert.doesNotMatch(m.slice(m.indexOf('export async function dePeTelefon'), m.indexOf('/** Ceasurile')), /copie/i, 'de pe telefon nu se poate');
  assert.match(sursa('setari.mjs'), /\.\.\.PARTI_MICI\.memorie\(s, u\)/); assert.match(sursa('configurare.mjs'), /c\.gata \? null : restaurareLaInceput\(/);
  assert.match(sursa('copie-ui.mjs'), /type: 'password'/); assert.doesNotMatch(sursa('copie-ui.mjs'), /localStorage|sessionStorage/, 'pagina nu ține minte parola');
  const constr = readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8'); assert.ok(constr.includes("'copie.mjs'") && constr.split("'copie-ui.mjs'").length === 3);
  for (const f of [readFileSync(join(AICI, 'server.mjs'), 'utf8'), sursa('sw.js')]) assert.ok(f.includes("'copie-ui.mjs'"));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

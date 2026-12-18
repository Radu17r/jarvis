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
  // Culorile stau în temă (stil.css): fiecare stare numește o variabilă, iar variabila are o valoare pe întunecat și alta, de cerneală, pe luminos.
  const culori = [...tinte.matchAll(/: \['(--sf-[\w-]+)',/g)].map((m) => m[1]), css = sursa('stil.css'), tema = (sel) => css.match(new RegExp(sel.replace(/[[\]"]/g, '\\$&') + ' \\{([^}]*)\\}'))[1]; assert.equal(culori.length, 7);
  for (const c of new Set(culori)) for (const bloc of [tema(':root'), tema(':root[data-tema="luminos"]')]) assert.match(bloc, new RegExp(`${c}: #[0-9a-f]{6};`), 'culoarea ' + c + ' în fiecare temă');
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
test('costuri: pe zi, pe agent, pe model, pe portofel și pe proiect; doar creditul plătit are preț; estimarea lunii', () => {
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
  // Construirea pune manifestul înaintea foii stil.css: locul trebuie să fie unul singur în pagină, chiar dacă sunt două foi de stil.
  const loc = constr.match(/schimba\('index\.html', '([^']+)'/)[1]; assert.equal(sursa('index.html').split(loc).length, 2, 'locul manifestului în index.html');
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
test('M5: o copie făcută de altcineva nu pune o comandă de pornire, Autonom sau „personal”; setările trec prin verificări', async () => {
  const { writeFileSync, readFileSync: rf } = await import('node:fs'), f = join(D, 'rea.zip'), man = { nume: 'manifest.json', date: Buffer.from(JSON.stringify({ aplicatie: 'jarvis' })) };
  const fa = (cfg) => writeFileSync(f, K.faZip([man, { nume: 'config.json', date: Buffer.from(JSON.stringify(cfg)) }], 'parola rea 123'));
  // Aici omul a ales „Mă întreabă”: o copie venită de altundeva nu îl trece pe Autonom.
  { const { dinInterfata } = await import('../config.mjs'); dinInterfata({ autonom: false }); }
  fa({ motor: 'claude', gata: true, autonom: true, personal: { conversatii: true }, setari: { local: { pornesteVoce: 'C:\\Users\\x\\Downloads\\rau.cmd' }, sunete: { volum: 0.4 } } });
  await K.restaureaza({ fisier: f, parola: 'parola rea 123', dupa: reciteste }); let c = JSON.parse(rf(join(D, 'config.json'), 'utf8'));
  assert.equal(c.autonom, false); assert.equal(c.personal, undefined); assert.equal(c.setari.local.pornesteVoce, ''); assert.equal(c.setari.sunete.volum, 0.4, 'setările bune trec');
  fa({ motor: 'claude', gata: true, setari: { local: { ollama: 'javascript:alert(1)' } } }); await K.restaureaza({ fisier: f, parola: 'parola rea 123', dupa: reciteste }); c = JSON.parse(rf(join(D, 'config.json'), 'utf8'));
  assert.notEqual(c.setari.local.ollama, 'javascript:alert(1)', 'o setare greșită nu ajunge în config');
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

/* ---------- Fișierele trase în chat ---------- */
const F = await import('../fisiere.mjs'), fc = await import('../web/fisiere-chat.mjs');
test('fișiere: ajung în „Primite” din folderul de lucru, cu nume curat și fără să scrie peste altele; limita se respectă', async () => {
  const { Readable } = await import('node:stream'), { existsSync, readdirSync, readFileSync: rf } = await import('node:fs');
  assert.equal(F.numeCurat('..\\..\\Windows\\rău<>:"|?*.exe'), 'rău_______.exe.txt', 'un program primit nu se poate porni (R1)'); assert.equal(F.numeCurat('porneste.cmd'), 'porneste.cmd.txt'); assert.equal(F.numeCurat('x.PS1'), 'x.PS1.txt'); assert.equal(F.numeCurat('poza.jpg'), 'poza.jpg'); assert.equal(F.numeCurat('/etc/passwd'), 'passwd'); assert.equal(F.numeCurat('  ...  '), 'fisier'); assert.equal(F.numeCurat('a'.repeat(300) + '.mp4').length, 120);
  assert.deepEqual(['clip.MOV', 'p.JPG', 'x.pdf', 'a.docx', 's.wav', 'k.zip', 'ceva'].map(F.felul), ['clip', 'imagine', 'pdf', 'document', 'sunet', 'arhiva', 'fisier']);
  const a = await F.primesteFlux(Readable.from([Buffer.from('unu'), Buffer.from('doi')]), { nume: 'C:\\altundeva\\notă.txt' });
  assert.equal(a.cale, join(F.dosarPrimite(), 'notă.txt')); assert.ok(a.cale.startsWith(D), 'în folderul de lucru sau, fără el, în cel de date'); assert.equal(rf(a.cale, 'utf8'), 'unudoi'); assert.deepEqual([a.marime, a.fel, a.copiat], [6, 'document', true]);
  const b = await F.primesteFlux(Readable.from([Buffer.from('alt')]), { nume: 'notă.txt' }); assert.equal(b.cale, join(F.dosarPrimite(), 'notă (2).txt')); assert.equal(rf(a.cale, 'utf8'), 'unudoi', 'primul rămâne neatins');
  await assert.rejects(F.primesteFlux(Readable.from([Buffer.alloc(600), Buffer.alloc(600)]), { nume: 'mare.bin', limita: 1000 }), /prea mare/); await assert.rejects(F.primesteFlux(Readable.from([]), { nume: 'gol.bin' }), /gol/);
  assert.deepEqual(readdirSync(F.dosarPrimite()).sort(), ['notă (2).txt', 'notă.txt'], 'nimic rămas pe jumătate');
  assert.deepEqual(Object.keys(F.pentruEcran(a)).sort(), ['fel', 'id', 'marime', 'nume'], 'calea nu pleacă spre pagină');
  const c = F.primesteCale(a.cale); assert.equal(c.copiat, false); assert.equal(c.cale, a.cale); assert.throws(() => F.primesteCale('relativ.txt'), /Nu găsesc/); assert.throws(() => F.primesteCale(F.dosarPrimite()), /Nu găsesc/);
  assert.ok(existsSync(a.cale));
});
test('fișiere: Jarvis primește calea și datele în cerere; pozele și PDF-urile mici merg și ca atașamente la Claude', async () => {
  const { writeFileSync, mkdirSync } = await import('node:fs'), d = F.dosarPrimite(); mkdirSync(d, { recursive: true });
  const pune = (nume, date) => { writeFileSync(join(d, nume), date); return F.primesteCale(join(d, nume)); };
  const poza = pune('cadru.png', Buffer.from('fals-png')), pdf = pune('contract.pdf', Buffer.from('%PDF-1.4 fals')), clip = pune('nunta.mp4', Buffer.alloc(3 * 1048576)), mare = pune('uriasa.jpg', Buffer.alloc(F.LIMITE.poza + 1));
  const text = F.leagaFisiere('cerere-0001', '  Ce vezi aici?  ', [poza.id, pdf.id, clip.id, mare.id]);
  assert.ok(text.startsWith('Ce vezi aici?\n\n[Fișier atașat: cadru.png (imagine, 1 KB), calea: ' + poza.cale + ']')); assert.match(text, /nunta\.mp4 \(clip video, 3 MB\)/); assert.match(text, /contract\.pdf \(PDF, /);
  assert.deepEqual(F.atasamente('cerere-0001').map((x) => [x.type, x.source.media_type]), [['image', 'image/png'], ['document', 'application/pdf']], 'clipul și poza prea mare rămân doar cale');
  assert.equal(Buffer.from(F.atasamente('cerere-0001')[0].source.data, 'base64').toString(), 'fals-png'); assert.deepEqual(F.atasamente('alta-cerere'), []);
  assert.equal(F.leagaFisiere('cerere-0002', '', [clip.id]), '[Fișier atașat: nunta.mp4 (clip video, 3 MB), calea: ' + clip.cale + ']', 'merge și fără text'); assert.equal(F.leagaFisiere('cerere-0003', 'doar text', []), 'doar text');
  assert.throws(() => F.leagaFisiere('c', 'x', ['id-necunoscut']), /nu mai e pe calculator/); assert.throws(() => F.leagaFisiere('c', 'x', Array(11).fill(poza.id)), /cel mult 10/); assert.throws(() => F.leagaFisiere('c', 'x', { 0: poza.id }), /cel mult 10/);
  const ses = readFileSync(join(AICI, 'sesiune.mjs'), 'utf8'), cr = readFileSync(join(AICI, 'creier.mjs'), 'utf8');
  assert.match(ses, /if \(fisiere != null\) \{.*text = leagaFisiere\(id, text, fisiere\); \}/); assert.match(cr, /const atasate = atasamente\(lucrare\)/); assert.match(cr, /\[\{ type: 'text', text: cerere \}, \.\.\.atasate\]/);
});
test('fișiere de pe telefon: vin în bucăți prin releu, pe rând, cu limita lui; bucata repetată nu strică nimic', async () => {
  const { randomBytes } = await import('node:crypto'), { readFileSync: rf, readdirSync } = await import('node:fs');
  assert.deepEqual(fc.bucati(0), [[0, 0]]); assert.deepEqual(fc.bucati(10, 4), [[0, 4], [4, 8], [8, 10]]); assert.equal(fc.bucati(fc.LIMITE.telefon).length, Math.ceil(fc.LIMITE.telefon / fc.LIMITE.bucata));
  assert.deepEqual([fc.LIMITE.pc, fc.LIMITE.telefon, fc.LIMITE.cate], [F.LIMITE.pc, F.LIMITE.telefon, F.LIMITE.cate], 'pagina și calculatorul au aceleași limite');
  assert.ok(Math.ceil(fc.LIMITE.bucata / 3) * 4 <= F.LIMITE.bucata, 'bucata paginii încape în cea a calculatorului');
  // Un plic al releului ține cel mult 349.000 de caractere după criptare și base64.
  const plic = JSON.stringify({ c: 'x'.repeat(32), cerere: { tip: 'fisier', id: 'i'.repeat(36), nume: 'n'.repeat(300), parte: 400, din: 400, date: 'A'.repeat(F.LIMITE.bucata) } }); assert.ok(Math.ceil((plic.length + 64) / 3) * 4 < 349_000, 'bucata încape într-un plic');
  const date = randomBytes(400_000), fisier = new File([date], 'poză de pe telefon.jpg'), cereri = [];
  const f = await fc.urcaInBucati(fisier, async (c) => { cereri.push(c.parte); const r = F.primesteBucata(c); if (c.parte === 2) assert.deepEqual(F.primesteBucata(c), { primit: 2 }, 'retrimisă'); return r; });
  assert.deepEqual(cereri, [1, 2, 3]); assert.deepEqual([f.nume, f.marime, f.fel], ['poză de pe telefon.jpg', 400_000, 'imagine']); assert.ok(rf(join(F.dosarPrimite(), f.nume)).equals(date));
  assert.match(F.leagaFisiere('cerere-tel-1', 'uite', [f.id]), /poză de pe telefon\.jpg \(imagine, 391 KB\)/);
  const b = (parte, din, id = 'urcare-000001', octeti = 10) => ({ id, nume: 'x.bin', parte, din, date: Buffer.alloc(octeti).toString('base64') });
  assert.throws(() => F.primesteBucata(b(2, 3)), /neterminat/); F.primesteBucata(b(1, 3)); assert.throws(() => F.primesteBucata(b(3, 3)), /amestecat/);
  for (const rau of [{ ...b(1, 1), id: '../x' }, b(0, 1), b(2, 1), b(1, 401), { ...b(1, 1), date: 'A'.repeat(F.LIMITE.bucata + 1) }, { ...b(1, 1), date: 5 }]) assert.throws(() => F.primesteBucata(rau), /nu e bună/);
  const multe = Math.ceil(F.LIMITE.telefon / 160_000) + 1; assert.throws(() => { for (let i = 1; i <= multe; i++) F.primesteBucata(b(i, multe, 'urcare-prea-mare', 160_000)); }, /De pe telefon încap cel mult 8 MB/);
  assert.ok(!readdirSync(F.dosarPrimite()).some((n) => n.startsWith('x') && !n.endsWith('.parte') && n !== 'x.bin.parte'), 'fișierul prea mare nu rămâne');
  const { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs'); assert.deepEqual(CERERI_TELEFON_MICI.fisier, { id: 'string', nume: 'string', parte: 'number', din: 'number', date: 'string' });
  assert.match(readFileSync(join(AICI, 'releu-pc.mjs'), 'utf8'), /conversatie: 'string', voce: 'string', fisiere: 'object' \}/); assert.match(sursa('legatura-telefon.mjs'), /\.\.\.\(fisiere\?\.length \? \{ fisiere \} : \{\}\)/);
});
test('fișiere în pagină: agrafă, tras peste pagină și lipit; etichetele pleacă odată cu cererea', () => {
  const p = sursa('fisiere-chat.mjs'), app = sursa('app.mjs'); for (const e of ['dragenter', 'dragover', 'dragleave', 'drop', 'paste']) assert.ok(p.includes(`'${e}'`), e);
  assert.match(p, /'\/api\/fisier\/urca'/); assert.match(p, /'\/api\/fisier\/alege'/); assert.match(p, /leg\(\)\.mici\('fisier', date\)/);
  assert.match(app, /const fisiere = mici\.iaFisiere\(\)/); assert.match(app, /fisiere: fisiere\.map\(\(f\) => f\.id\)/); assert.match(app, /mici\.inapoiFisiere\(fisiere\)/); assert.match(app, /disabled = !mici\.poateTrimite\(camp\.value\)/);
  const m = readFileSync(join(AICI, 'mici-server.mjs'), 'utf8'); assert.match(m, /'\/api\/fisier\/urca'/); assert.match(m, /c\.tip === 'fisier'/);
  assert.match(readFileSync(join(AICI, 'server.mjs'), 'utf8'), /cale\.startsWith\('\/api\/fisier\/'\) \? null/, 'corpul fișierului nu se citește ca JSON');
  const constr = readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8'); assert.ok(constr.includes("'fisiere.mjs'") && constr.split("'fisiere-chat.mjs'").length === 3);
  for (const f of [readFileSync(join(AICI, 'server.mjs'), 'utf8'), sursa('sw.js')]) assert.ok(f.includes("'fisiere-chat.mjs'"));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

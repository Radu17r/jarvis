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

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

// Teren: copierea cardurilor cu verificare și sănătatea discurilor, notele de filmare pe clipuri, orele și tariful real pe oră,
// fereastra de vânt și vânătorul de vreme cu jurnalul de ieșiri, modul cască și telefonul ca telecomandă pentru previzualizări.
// Fără rețea și fără model: prognoza, PowerShell și colectorul se dau din test. Cardul e un dosar de probă; nimic nu se scrie în afara dosarului de probă.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RADACINA = process.env.JARVIS_TEST_TMP || tmpdir(); mkdirSync(RADACINA, { recursive: true });
const D = mkdtempSync(join(RADACINA, 'jarvis-teren-')); process.env.JARVIS_DATE = join(D, 'date'); process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; mkdirSync(process.env.JARVIS_DATE);
writeFileSync(join(process.env.JARVIS_DATE, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (...f) => readFileSync(join(AICI, ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const TS = await import('../teren-setari.mjs'), C = await import('../card.mjs'), N = await import('../note-filmare.mjs'), O = await import('../ore-proiect.mjs'), V = await import('../vant.mjs'), K = await import('../clienti.mjs');
const T = await import('../teren-server.mjs'), { PRIVAT } = await import('../config.mjs');
const arunca = async (f, re) => { await assert.rejects(async () => f(), re); };
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const ZI = 864e5, ORA = 3600e3;

/** Un card de probă: DCIM cu poze și un dosar de clipuri, cu orele fișierelor puse ca de cameră. */
function card(nume, fisiere = 6) {
  const r = join(D, nume), dc = join(r, 'DCIM', '100CANON'), cl = join(r, 'PRIVATE', 'M4ROOT', 'CLIP'); mkdirSync(dc, { recursive: true }); mkdirSync(cl, { recursive: true });
  for (let i = 0; i < fisiere; i++) { const f = join(i % 2 ? cl : dc, `C${String(i).padStart(4, '0')}.${i % 2 ? 'MP4' : 'JPG'}`); writeFileSync(f, Buffer.alloc(200_000 + i * 1000, i)); const t = new Date(Date.UTC(2026, 11, 10, 9, i * 3)); utimesSync(f, t, t); }
  mkdirSync(join(r, 'System Volume Information')); writeFileSync(join(r, 'System Volume Information', 'x.dat'), 'nu se copiază');
  return r;
}
const instantaneu = (r) => Object.fromEntries(readdirSync(r, { recursive: true }).map(String).filter((f) => statSync(join(r, f)).isFile()).map((f) => [f, [statSync(join(r, f)).size, statSync(join(r, f)).mtimeMs, sha(join(r, f))]]));

/* ---------- Setările ---------- */
test('setările Teren: valori implicite, verificare, scriere doar în folderul de date', async () => {
  const s = TS.setariTeren();
  assert.deepEqual(s.card, { pornit: true, intreaba: true, destinatie: '', faraCopie: [], areCopie: [], sanatate: true }); assert.deepEqual(s.casca, { pornit: false, scurt: true, anunturi: true, acordVoce: true });
  assert.equal(s.vreme.sursa, 'open-meteo'); assert.equal(TS.indiciuCasca(), '');
  assert.throws(() => TS.verificaTeren({ card: { destinatie: 'relativ' } }), /calea completă/); assert.throws(() => TS.verificaTeren({ card: { destinatie: join(D, 'nu-exista') } }), /nu găsesc/);
  assert.throws(() => TS.verificaTeren({ altceva: {} }), /necunoscută/); assert.throws(() => TS.verificaTeren({ card: { parola: 1 } }), /necunoscută/); assert.throws(() => TS.verificaTeren({ vreme: { sursa: 'alta' } }), /Sursa/);
  assert.throws(() => TS.verificaTeren({ vreme: { ora: '25:00' } }), /ora/); assert.throws(() => TS.verificaTeren({ card: { faraCopie: ['disc'] } }), /literă/); assert.throws(() => TS.verificaTeren({ casca: { pornit: 'da' } }), /pornit sau oprit/);
  const l = TS.verificaLoc({ nume: 'Lac', loc: 'Mamaia', directii: 'W, nw ,N', minKn: 12, maxKn: 25 }); assert.deepEqual(l.directii, ['V', 'NV', 'N']); assert.throws(() => TS.verificaLoc({ nume: 'x', directii: 'XY' }), /Direcția/); assert.throws(() => TS.verificaLoc({ nume: 'x', minKn: 20, maxKn: 10 }), /maxim/);
  assert.throws(() => TS.verificaCadru({ nume: 'Ceață', loc: 'Snagov', conditie: 'curcubeu' }), /condiție/);
  mkdirSync(join(D, 'copii')); const n = TS.puneSetariTeren({ card: { destinatie: join(D, 'copii'), faraCopie: ['g', 'D:'] }, casca: { pornit: true } });
  assert.equal(n.card.destinatie, join(D, 'copii')); assert.deepEqual(n.card.faraCopie, ['D:', 'G:']); assert.match(TS.indiciuCasca({ activ: true }), /Modul cască e pornit/);
  assert.equal(TS.indiciuCasca(), '', 'fără o cerere spusă de pe telefon nu e modul cască'); assert.match(TS.indiciuCasca({ activ: true }), /Linkurile și sursele le pui oricum/); assert.doesNotMatch(TS.indiciuCasca({ activ: true }), /fără linkuri/);
  assert.deepEqual(TS.puneSetariTeren({ card: { areCopie: ['G:'] } }).card.faraCopie, ['D:'], 'un disc e într-o singură listă');
  TS.puneSetariTeren({ casca: { pornit: false } }); assert.ok(existsSync(join(PRIVAT, 'teren.json'))); assert.ok(PRIVAT.startsWith(D));
  assert.match(sursa('creier.mjs'), /\$\{indiciuCasca\(\{ activ: inCasca\.get\(lucrare\) === true \}\)\}/, 'creierul primește indiciul modului cască, doar pe cererea lui');
});

/* ---------- Cardul ---------- */
test('cardul: îl recunoaște după dosare, îl copiază cu verificare, nu atinge nimic pe el și nu suprascrie', async () => {
  const c = card('card-a'), inainte = instantaneu(c), dest = join(D, 'copii');
  assert.deepEqual(C.semneCard(c).sort(), ['DCIM', 'PRIVATE']); assert.deepEqual(C.semneCard(join(D, 'lucru-inexistent')), []);
  const noi = C.carduriNoi([{ disc: 'C:' }], [{ disc: 'C:' }, { disc: 'E:', total: 1, liber: 0 }, { disc: 'F:' }], { semne: (r) => (r === 'E:\\' ? ['DCIM'] : []) }); assert.deepEqual(noi.map((d) => d.disc), ['E:']);
  const progres = []; const r = await C.copiaza({ sursa: c, baza: dest, eticheta: 'A7S', laProgres: (p) => progres.push(p), acum: () => Date.UTC(2026, 11, 18, 10) });
  assert.equal(r.verdict, 'sigur', JSON.stringify(r.probleme)); assert.equal(r.fisiere, 6); assert.equal(r.verificate, 6); assert.equal(r.inCopie.fisiere, 6); assert.ok(progres.length >= 1);
  assert.equal(r.destinatie, join(dest, '2026-12-18 A7S')); assert.ok(!existsSync(join(r.destinatie, 'System Volume Information')), 'dosarele de sistem ale cardului nu se copiază');
  for (const [f, [m, t, h]] of Object.entries(inainte)) { if (f.startsWith('System Volume')) continue; const x = join(r.destinatie, f); assert.equal(statSync(x).size, m, f); assert.equal(sha(x), h, f); assert.equal(Math.round(statSync(x).mtimeMs / 1000), Math.round(t / 1000), 'ora fișierului rămâne a camerei: ' + f); }
  assert.deepEqual(instantaneu(c), inainte, 'pe card nu se schimbă nimic');
  const sume = readFileSync(join(r.destinatie, C.SUME), 'utf8').trim().split('\n'); assert.equal(sume.length, 6); assert.match(sume[0], /^[0-9a-f]{64} {2}DCIM\/100CANON\/C0000\.JPG$/);
  const raport = readFileSync(join(r.destinatie, C.RAPORT), 'utf8'); assert.match(raport, /COPIAT SIGUR/); assert.match(raport, /nu a scris, nu a șters și nu a formatat nimic pe card/);
  // A doua copiere a aceluiași card: dosar nou, nimic suprascris.
  const r2 = await C.copiaza({ sursa: c, baza: dest, eticheta: 'A7S', acum: () => Date.UTC(2026, 11, 18, 11) }); assert.equal(r2.destinatie, join(dest, '2026-12-18 A7S (2)')); assert.equal(r2.verdict, 'sigur');
  assert.equal(C.copieri().length, 2); assert.equal(C.copieri()[0].id, r2.id);
  assert.match(T.textVerdict(r), /^Copiat sigur: 6 fișiere/); assert.match(T.textVerdict(r), /Eu nu formatez și nu șterg nimic/);
});
test('cardul: un fișier schimbat în timpul copierii, o oprire și o destinație greșită dau verdictul corect', async () => {
  const c = card('card-b'), dest = join(D, 'copii');
  let schimbat = false; const r = await C.copiaza({ sursa: c, baza: dest, eticheta: 'B', laProgres: () => { if (!schimbat) { schimbat = true; appendFileSync(join(c, 'PRIVATE', 'M4ROOT', 'CLIP', 'C0005.MP4'), 'x'); } } });
  assert.equal(r.verdict, 'probleme'); assert.ok(r.probleme.some((p) => /C0005/.test(p.rel)), JSON.stringify(r.probleme)); assert.match(readFileSync(join(r.destinatie, C.RAPORT), 'utf8'), /PROBLEME: copia NU e sigură/);
  assert.match(T.textVerdict(r), /Copia NU e sigură; nu formata cardul/);
  const oprire = new AbortController(); oprire.abort(); const o = await C.copiaza({ sursa: c, baza: dest, eticheta: 'B', semnal: oprire.signal }); assert.equal(o.verdict, 'oprit'); assert.match(T.textVerdict(o), /NU e întreagă/);
  await arunca(() => C.copiaza({ sursa: c, baza: join(c, 'DCIM') }), /nu poate fi pe card/); await arunca(() => C.copiaza({ sursa: join(D, 'lipsa'), baza: dest }), /Nu mai găsesc/);
  await arunca(() => C.copiaza({ sursa: c, baza: dest, liber: 1000 }), /Nu e loc/);
  assert.throws(() => C.verificaInainte({ sursa: c, baza: join(D, 'nu-e'), octeti: 1 }), /destinația/);
});

/* ---------- Sănătatea discurilor ---------- */
test('sănătatea discurilor: citită din PowerShell, verdict pe motive, anunț doar când se înrăutățește; planul pentru a doua copie', async () => {
  const unul = JSON.stringify({ nume: 'Samsung SSD', tip: 'SSD', magistrala: 'NVMe', sanatate: 'Healthy', operational: 'OK', marime: 1e12, litere: 'C:', temperatura: 41, uzura: 3, eroriCitire: 0, eroriScriere: 0, ore: 5000 });
  assert.equal(C.dinPowerShell(unul).length, 1); assert.deepEqual(C.dinPowerShell(unul)[0].litere, ['C:']); assert.deepEqual(C.dinPowerShell('nu e json'), []);
  const v = (d) => C.verdictDisc({ sanatate: 'Healthy', operational: 'OK', uzura: 0, temperatura: 30, eroriCitire: 0, eroriScriere: 0, ...d });
  assert.deepEqual(v({}), { nivel: 'bun', motive: [] }); assert.equal(v({ sanatate: 'Warning' }).nivel, 'atentie'); assert.equal(v({ uzura: 75 }).nivel, 'atentie'); assert.equal(v({ temperatura: 65 }).nivel, 'atentie');
  assert.equal(v({ uzura: 95 }).nivel, 'rau'); assert.equal(v({ eroriCitire: 2 }).nivel, 'rau'); assert.equal(v({ operational: 'Predictive Failure' }).nivel, 'rau'); assert.equal(v({ sanatate: '' }).nivel, 'necunoscut');
  const doua = (uzura) => JSON.stringify([JSON.parse(unul), { nume: 'WD Elements', magistrala: 'USB', sanatate: 'Healthy', operational: 'OK', marime: 5e12, litere: ['G:'], uzura }]);
  let rulat = ''; const r1 = await C.citesteSanatatea(async (s) => { rulat = s; return doua(null); }); assert.equal(rulat, C.SCRIPT_SANATATE); assert.deepEqual(r1.schimbate, []); assert.equal(r1.discuri.length, 2);
  assert.match(C.SCRIPT_SANATATE, /Get-StorageReliabilityCounter/); assert.doesNotMatch(C.SCRIPT_SANATATE, /Set-|Remove-|Format-|Clear-|Repair-|Optimize-/, 'scriptul doar citește');
  const r2 = await C.citesteSanatatea(async () => doua(92)); assert.deepEqual(r2.schimbate, ['WD Elements']); assert.equal(C.ultimaSanatate().discuri[1].verdict.nivel, 'rau');
  const r3 = await C.citesteSanatatea(async () => doua(93)); assert.deepEqual(r3.schimbate, [], 'același nivel nu se anunță din nou');
  const plan = C.planCopie({ discuri: [{ disc: 'C:', total: 1e12, liber: 5e11 }, { disc: 'G:', total: 4e12, liber: 1e12 }], faraCopie: ['G:'] });
  assert.deepEqual(plan.discuri.map((d) => d.disc), ['G:']); assert.equal(plan.ocupat, 3e12); assert.ok(plan.recomandatTB * 1099511627776 >= 3e12 * 1.3); assert.deepEqual(plan.pasi, ['disc', 'prima', 'verificare', 'ritm', 'al-treilea']);
  assert.equal(C.planCopie({ discuri: [{ disc: 'C:', total: 1, liber: 0 }], faraCopie: [] }), null);
});

/* ---------- Notele de filmare ---------- */
test('notele de filmare: ora de pe telefon, potrivirea cu clipurile după ceasul camerei, lista în folderul Jarvis', async () => {
  const acum = Date.UTC(2026, 11, 18, 12); const n0 = N.adaugaNota({ text: '  dubla  trei e bună ', la: new Date(acum - 5 * 60e3).toISOString(), deLa: 'telefon' }, acum);
  assert.equal(n0.text, 'dubla trei e bună'); assert.equal(n0.la, new Date(acum - 5 * 60e3).toISOString()); assert.equal(n0.deLa, 'telefon');
  assert.equal(N.adaugaNota({ text: 'veche', la: new Date(acum - 13 * ORA).toISOString() }, acum).la, new Date(acum).toISOString(), 'ora de acum peste 12 ore nu e crezută');
  assert.throws(() => N.adaugaNota({ text: '   ' }), /goală/); assert.equal(N.note().length, 2); N.stergeNota(N.note()[0].id); assert.equal(N.note().length, 1); assert.throws(() => N.stergeNota('nu'), /Nu găsesc/);
  assert.equal(N.decalajDin('14:03:20', '14:02:05'), 75); assert.equal(N.decalajDin('00:00:10', '23:59:50'), 20); assert.throws(() => N.decalajDin('ora', '1'), /14:03:20/);
  assert.deepEqual(N.dinFfprobe(JSON.stringify({ format: { duration: '12.5', tags: { creation_time: '2026-12-10T09:00:00.000000Z' } } })), { durata: 12.5, creat: Date.UTC(2026, 11, 10, 9) });
  // Camera e cu 2 minute înainte. Clipul 1: 9:02–9:03 pe cameră = 9:00–9:01 real.
  const t0 = Date.UTC(2026, 11, 10, 9, 2), clipuri = [{ nume: 'A.MP4', rel: 'A.MP4', de: t0, pana: t0 + 60e3, sursa: 'ffprobe' }, { nume: 'B.MP4', rel: 'B.MP4', de: t0 + 10 * 60e3, pana: t0 + 11 * 60e3, sursa: 'ffprobe' }];
  const nota = (min, text) => ({ id: text, la: new Date(Date.UTC(2026, 11, 10, 9, 0) + min * 60e3).toISOString(), text });
  const rez = N.potriveste(clipuri, [nota(0.5, 'în A'), nota(3, 'după A'), nota(10.5, 'în B'), nota(30, 'prea târziu'), nota(-200, 'altă zi')], { decalajSec: 120, fereastraMin: 5 });
  assert.deepEqual(rez.clipuri[0].note.map((n) => [n.text, n.fel, n.laSec]), [['în A', 'in', 30], ['după A', 'dupa', null]]); assert.deepEqual(rez.clipuri[1].note.map((n) => n.text), ['în B']); assert.deepEqual(rez.fara.map((n) => n.text), ['prea târziu']);
  const tx = N.texte(rez, { dosar: 'D:\\Filmare', decalajSec: 120 }); assert.match(tx.md, /## A\.MP4/); assert.match(tx.md, /la 0:30 în clip/); assert.match(tx.csv, /^\uFEFFclip;inceput;sfarsit;unde;ora notei;nota\r\n/);
  // Lista întreagă, pe un dosar adevărat, fără ffprobe: ora vine din fișier și nimic nu se scrie lângă clipuri.
  const c = card('card-note', 4), inainte = instantaneu(c); N.adaugaNota({ text: 'pe C0001', la: new Date(Date.UTC(2026, 11, 10, 9, 3)).toISOString() }, Date.UTC(2026, 11, 10, 10));
  const l = await N.faLista(c, { decalajSec: 0, fereastraMin: 10 }); assert.equal(l.clipuri, 2); assert.equal(l.faraFfprobe, true); assert.ok(l.md.startsWith(join(D, 'lucru', 'Note filmare')), l.md); assert.ok(existsSync(l.csv));
  assert.equal(l.cuNote, 1); assert.match(readFileSync(l.md, 'utf8'), /pe C0001/); assert.deepEqual(instantaneu(c), inainte, 'în dosarul clipurilor nu se scrie nimic');
  mkdirSync(join(D, 'gol')); await arunca(() => N.faLista(join(D, 'gol')), /Nu am găsit clipuri/);
});

/* ---------- Orele ---------- */
test('orele pe proiect: cronometru, ore de mână, estimarea din aplicații și tariful real pe oră', async () => {
  const opt = { acum: Date.UTC(2026, 11, 1) }, cl = K.schimba('client-pune', { nume: 'Studio Exemplu' }, opt);
  const id = (x) => (typeof x === 'string' ? x : x?.id ?? x?.clienti?.at(-1)?.id);
  const cid = id(cl) ?? K.citeste().clienti.find((x) => x.nume === 'Studio Exemplu').id;
  K.schimba('proiect-pune', { client: cid, titlu: 'Reclama de iarnă', ofertaSuma: '3000', ofertaMoneda: 'RON', ofertaStare: 'acceptata' }, opt); K.schimba('proiect-pune', { client: cid, titlu: 'Clip fără ofertă' }, opt);
  const p = O.gasesteProiect('reclama de iarna'); assert.equal(p.titlu, 'Reclama de iarnă'); assert.throws(() => O.gasesteProiect('nimic de felul asta'), /Nu găsesc/);
  const zi = Date.parse('2026-12-15T08:00:00'); O.porneste('reclama', zi); assert.equal(O.cronometru().proiect, p.id);
  const mutat = O.porneste('clip fără', zi + 2 * ORA); assert.equal(mutat.oprit.proiect, p.id, 'mutarea oprește întâi cronometrul vechi'); assert.equal(Math.round(mutat.oprit.ore), 2);
  assert.equal(O.opreste(zi + 2 * ORA + 30e3).ore, 0, 'sub un minut nu se trece'); assert.equal(O.opreste(), null);
  O.adaugaOre('reclama', '2,5', { zi: '2026-12-16' }); assert.throws(() => O.adaugaOre('reclama', 30), /între 0 și 24/); assert.throws(() => O.adaugaOre('reclama', 1, { zi: '16.12.2026' }), /2026-12-18/);
  // Colectorul: 5 ore de Premiere pe 15 decembrie, 1 oră de Chrome; Jarvis a lucrat la proiect și pe 17 decembrie.
  const utilizare = (z) => (z === '2026-12-15' ? { apl: { 'premiere pro': { n: 'Adobe Premiere Pro', s: [3600 * 5] }, chrome: { n: 'Chrome', s: [3600] } } } : z === '2026-12-17' ? { apl: { lightroom: { n: 'Lightroom', s: [7200] } } } : null);
  assert.equal(O.secundeLucru('2026-12-15', TS.APLICATII_LUCRU, utilizare), 5 * 3600);
  const rez = await O.socoteste({ acum: Date.parse('2026-12-18T12:00:00'), tipar: TS.APLICATII_LUCRU, utilizare, activitate: [{ la: '2026-12-17T10:00:00', proiect: 'Reclama de iarnă' }] });
  const r = rez.find((x) => x.id === p.id); assert.deepEqual(r.ore, { cronometru: 2, manual: 2.5, sigure: 4.5, aplicatii: 5 }, '5 h de Premiere - 2 h cronometrate pe 15 + 2 h de Lightroom pe 17');
  assert.deepEqual(r.tarif, { sigur: Math.round(3000 / 4.5), cuAplicatii: Math.round(3000 / 9.5) }); assert.equal(r.moneda, 'RON'); assert.equal(r.zile, 3);
  assert.equal(rez.find((x) => x.titlu === 'Clip fără ofertă').tarif, null); assert.equal(O.ultimaSocoteala(), rez, 'foaia Clienți ia ultima socoteală');
  const t = O.textOre(rez); assert.match(t[0], /^Reclama de iarnă \(Studio Exemplu\): 4,5 h cronometrate \(\+ ~5 h din aplicații, estimare\); ofertă 3\.000 RON → 667 RON\/oră, 316 RON\/oră cu estimarea\.$/);
  assert.match(t.join('\n'), /h cronometrate/, 'unealta ore_proiect caută rândurile după „h cronometrate”');
  const { cereClienti } = await import('../evidenta-server.mjs'); assert.equal(cereClienti('stare', {}).ore.find((x) => x.id === p.id).tarif.sigur, 667, 'Clienți primește orele');
  const { randOre } = await import('../web/teren.mjs'), { puneLimba } = await import('../web/i18n.mjs'); puneLimba('en'); assert.match(randOre(r), /^4\.5 sure hours \(\+5 estimated from apps\) · 667 RON\/hour · 316 RON\/hour with the estimate$/); puneLimba('ro');
  assert.equal(randOre(null), ''); assert.match(sursa('web', 'clienti.mjs'), /randOre\(d\.ore\?\.find/);
});

/* ---------- Vremea ---------- */
const ore = (zi, f) => Array.from({ length: 24 }, (_, h) => ({ t: `${zi}T${String(h).padStart(2, '0')}:00`, temp: 10, ploaie: 0, nori: 50, vant: 5, rafale: 8, dir: 0, viz: 20000, cod: 1, zapada: 0, presiune: 1015, ...f(h) }));
test('vântul și cadrele dorite: ferestrele, condițiile, anunțul fără repetări, sursa schimbabilă', async () => {
  assert.equal(V.directie(0), 'N'); assert.equal(V.directie(270), 'V'); assert.equal(V.directie(315), 'NV'); assert.equal(V.directie(null), '');
  const loc = TS.verificaLoc({ nume: 'Mamaia', loc: 'Mamaia', minKn: 14, maxKn: 25, rafaleMax: 30, directii: 'N,NE', deLa: 9, panaLa: 19 });
  const zi = '2026-12-19', o = ore(zi, (h) => (h >= 11 && h < 15 ? { vant: 18, rafale: 24, dir: 10 } : h === 16 ? { vant: 18, rafale: 40, dir: 0 } : {}));
  assert.deepEqual(V.ferestreVant(o, loc, zi), [{ zi, de: 11, pana: 15, vant: 18, rafale: 24, dir: 'N' }]);
  assert.deepEqual(V.ferestreVant(ore(zi, () => ({ vant: 18, rafale: 20, dir: 180 })), loc, zi), [], 'direcția greșită nu e fereastră');
  assert.deepEqual(V.ferestreVant(ore(zi, (h) => (h === 12 ? { vant: 18, rafale: 20 } : {})), loc, zi), [], 'o singură oră nu e fereastră');
  const p = { ore: ore(zi, (h) => (h === 6 ? { viz: 300, vant: 2, rafale: 4 } : h === 7 ? { vant: 1, rafale: 3 } : h === 22 || h === 23 ? { nori: 5 } : {})), soare: { [zi]: { rasarit: '07:50', apus: '16:40' } } };
  assert.equal(V.conditie('ceata', p, zi).da, true); assert.deepEqual(V.conditie('ceata', p, zi).ore, [6]); assert.equal(V.conditie('oglinda', p, zi).da, true); assert.equal(V.conditie('apus', p, zi).da, true); assert.equal(V.conditie('apus', p, zi).detalii, '16:40');
  assert.equal(V.conditie('senin-noapte', p, zi).da, true); assert.equal(V.conditie('zapada', p, zi).da, false); assert.equal(V.conditie('furtuna', p, zi).da, false); assert.equal(V.conditie('ceata', p, '2026-12-25').da, null);
  // Unealta prognoza: la 3 ore, fără vizibilitate; ceața nu se poate spune.
  const tabel = 'Mamaia, Constanța, România. Ora locală | temp °C | ploaie % | nori % | vânt kn | rafale kn | vântul vine din\n2026-12-19, răsărit 07:50, apus 16:40\n09:00 | 5 | 0 | 40 | 17 | 22 | N\n12:00 | 6 | 0 | 40 | 19 | 24 | NE\n15:00 | 6 | 0 | 40 | 20 | 26 | N\n18:00 | 4 | 0 | 40 | 4 | 6 | V';
  const u = V.dinUnealta(tabel); assert.equal(u.ore.length, 4); assert.equal(u.ore[1].dir, 45); assert.equal(u.soare[zi].apus, '16:40'); assert.throws(() => V.dinUnealta('Nu am găsit locul „x”.'), /Nu am găsit/);
  assert.deepEqual(V.ferestreVant(u.ore, loc, zi), [{ zi, de: 9, pana: 18, vant: 19, rafale: 26, dir: 'NE' }]); assert.equal(V.conditie('ceata', u, zi).da, null);
  // Open-Meteo, cu fetch de probă: aceeași formă.
  const cereri = [], fetch = async (url) => { cereri.push(url); return { ok: true, json: async () => (url.includes('geocoding') ? { results: [{ name: 'Mamaia', admin1: 'Constanța', country_code: 'RO', latitude: 44.2, longitude: 28.6 }] } : { hourly: { time: [`${zi}T12:00`], temperature_2m: [6], precipitation_probability: [0], cloud_cover: [40], wind_speed_10m: [19], wind_gusts_10m: [24], wind_direction_10m: [10], visibility: [20000], weather_code: [1], snowfall: [0], surface_pressure: [1012] }, daily: { time: [zi], sunrise: [`${zi}T07:50`], sunset: [`${zi}T16:40`] } }) }; };
  const om = await V._test.openMeteo('Mamaia', { fetch }); assert.equal(om.loc, 'Mamaia, Constanța'); assert.deepEqual(om.ore[0], { t: `${zi}T12:00`, temp: 6, ploaie: 0, nori: 40, vant: 19, rafale: 24, dir: 10, viz: 20000, cod: 1, zapada: 0, presiune: 1012 }); assert.match(cereri[1], /wind_speed_unit=kn/);
  assert.match(sursa('vant.mjs'), /necomercial/); assert.match(sursa('vant.mjs'), /CC BY 4\.0/); assert.equal(V.ceSursa('unealta'), V.SURSE.unealta); assert.equal(V.ceSursa('altceva'), V.SURSE['open-meteo']);
  // Căutarea de seară, cu sursa și calendarul date din test.
  const acum = Date.parse('2026-12-18T19:00:00'), s = { locuri: [loc, TS.verificaLoc({ nume: 'Departe', loc: 'Nicaieri' })], cadre: [TS.verificaCadru({ nume: 'Ceață pe lac', loc: 'Mamaia', conditie: 'ceata' }), TS.verificaCadru({ nume: 'Gata', loc: 'Mamaia', conditie: 'apus', facut: true })] };
  const sursaProba = async (l) => { if (l === 'Nicaieri') throw new Error('nu există'); return { ore: [...o, ...ore('2026-12-20', () => ({}))], soare: p.soare }; };
  const r = await V.cauta(s, { acum, sursa: sursaProba, calendar: [{ titlu: 'Filmare la nuntă', de: Date.parse('2026-12-19T12:00:00'), pana: Date.parse('2026-12-19T13:00:00') }] });
  assert.equal(r.ferestre.length, 1); assert.deepEqual(r.ferestre[0].calendar, ['Filmare la nuntă']); assert.deepEqual(r.erori, ['Departe']); assert.equal(r.cadre.length, 0, 'fără ceață în prognoză'); assert.deepEqual(r.nesigure, []);
  const a = V.deAnuntat(r, { acum, anuntate: {} }); assert.match(a.text, /^Vreme bună pentru ce aștepți: mâine la Mamaia bate 18 noduri din N între 11 și 15, rafale până la 24; în calendar ai atunci: Filmare la nuntă\.$/);
  V.marcheazaAnuntate(a.chei, acum); assert.equal(V.deAnuntat(r, { acum }), null, 'o fereastră spusă nu se repetă');
  assert.equal(V.eOra({ pornit: true, ora: '19:00' }, Date.parse('2026-12-18T19:05:00'), '2026-12-17'), true); assert.equal(V.eOra({ pornit: true, ora: '19:00' }, Date.parse('2026-12-18T18:55:00'), '2026-12-17'), false);
  assert.equal(V.eOra({ pornit: true, ora: '19:00' }, Date.parse('2026-12-18T19:05:00'), '2026-12-18'), false, 'o dată pe zi'); assert.equal(V.eOra({ pornit: false, ora: '19:00' }, Date.parse('2026-12-18T19:05:00'), ''), false);
});
test('jurnalul de ieșiri: vremea de atunci se adaugă singură, faza lunii, tiparele doar peste prag', async () => {
  assert.equal(V.luna(Date.UTC(2024, 0, 25, 17, 54)).faza, 'plina'); assert.equal(V.luna(Date.UTC(2024, 0, 11, 11, 57)).faza, 'noua');
  const acum = Date.now(), sursa = async (loc) => ({ sursa: 'proba', ore: [{ t: new Date(acum - 3600e3).toISOString().slice(0, 16), temp: 12, vant: 8, rafale: 12, dir: 270, presiune: loc === 'Snagov' ? 1022 : 1005, nori: 30 }] });
  const x = await V.adaugaIesire({ fel: 'pescuit', loc: 'Snagov', text: 'știucă la vobler', prins: 'o știucă', bun: true, la: new Date(acum - 3600e3).toISOString() }, { acum, sursa });
  assert.equal(x.vreme.presiune, 1022); assert.equal(x.vreme.dir, 'V'); assert.ok(V.FAZE.includes(x.luna.faza));
  const fara = await V.adaugaIesire({ fel: 'vant', loc: 'Mamaia' }, { acum, sursa: async () => { throw new Error('fără internet'); } }); assert.equal(fara.vreme, null, 'fără internet ieșirea rămâne, fără vreme');
  await arunca(() => V.adaugaIesire({ fel: 'zbor', loc: 'x' }, { sursa }), /Felul/); await arunca(() => V.adaugaIesire({ fel: 'pescuit' }, { sursa }), /locul/);
  let t = V.tipare({ fel: 'pescuit' }); assert.equal(t.gata, false); assert.match(V.textTipare(t, { fel: 'pescuit' }), /Sub 8 notate nu trag concluzii/);
  for (let i = 0; i < 9; i++) await V.adaugaIesire({ fel: 'pescuit', loc: i % 3 ? 'Snagov' : 'Gilău', text: 'ieșire ' + i, bun: i % 3 !== 0, la: new Date(acum - (i + 2) * 3600e3).toISOString() }, { acum, sursa });
  t = V.tipare({ fel: 'pescuit' }); assert.equal(t.gata, true); assert.equal(t.notate, 10); assert.equal(t.locuri[0].loc, 'Snagov'); assert.equal(t.comparatie.presiune.bune, 1022); assert.equal(t.comparatie.presiune.rele, 1005);
  const text = V.textTipare(t, { fel: 'pescuit' }); assert.match(text, /^Pe 10 ieșiri notate \(pescuit\), 7 au mers\./); assert.match(text, /Presiunea medie: 1022 hPa când a mers, 1005 când nu\./); assert.match(text, /nu o prognoză/);
  V.stergeIesire(fara.id); assert.equal(V.iesiri().filter((y) => y.fel === 'vant').length, 0); assert.throws(() => V.stergeIesire('nu'), /Nu găsesc/);
});

/* ---------- Modul cască ---------- */
test('modul cască: da și nu cu vocea, ce rămâne pe ecran, ce se citește singur', async () => {
  const M = await import('../web/casca.mjs');
  for (const x of ['da', 'Da!', 'sigur', 'fă-o', 'yes', 'Jarvis, da', 'ok']) assert.equal(M.raspunsVoce(x), true, x);
  for (const x of ['nu', 'Nu, lasă', 'stop', 'no', 'anulează']) assert.equal(M.raspunsVoce(x), false, x);
  for (const x of ['', 'poate', 'ce ai zis', undefined]) assert.equal(M.raspunsVoce(x), null, String(x));
  assert.equal(M.poateCuVocea({ titlu: 'Copiez cardul, cu verificare?', detalii: 'nu formatez, nu șterg' }), true, 'detaliile nu contează');
  for (const titlu of ['Îmi dai voie să rulez comanda aceasta?', 'Trimit mailul?', 'Îmi dai voie să trimit în Coșul de reciclare: X?', 'Schimb plata pe API?', 'Cumpăr trepiedul?', 'Șterg dosarul?']) assert.equal(M.poateCuVocea({ titlu }), false, titlu);
  assert.equal(M.poateCuVocea(null), false);
  assert.equal(M.deCitit({ text: 'Copiat sigur: 6 fișiere.', panou: 'teren-card' }), 'Copiat sigur: 6 fișiere.'); assert.equal(M.deCitit({ text: 'Un anunț oarecare.' }), null); assert.equal(M.deCitit({ text: 'Urgent.', urgent: true }), 'Urgent.');
  const lung = M.deCitit({ text: 'Prima propoziție e destul de lungă ca să conteze aici. ' + 'Restul '.repeat(60) + 'https://exemplu.ro', panou: 'teren-vreme' }); assert.equal(lung, 'Prima propoziție e destul de lungă ca să conteze aici.');
  assert.equal(M.activ(), false, 'fără pornire, modul nu e activ'); assert.equal(M.laAcord({ id: 'x', titlu: 'Copiez cardul, cu verificare?' }), false);
  M.porneste({ pePC: true }); M.eveniment({ tip: 'teren', ce: 'casca', casca: { pornit: true } }); assert.equal(M.activ(), false, 'pe calculator modul cască nu rulează');
});

/* ---------- Serverul Teren ---------- */
test('serverul Teren: starea, ce se poate de pe telefon, cardul nou cu acord, copierea cu anunț, telecomanda', async () => {
  const semne = [], anunturi = [], intrebari = []; T._test.pune({ semnaleaza: (e) => semne.push(e), anunta: (t, o) => anunturi.push([t, o]), intreaba: (q) => intrebari.push(q) });
  const st = await T.stareTeren('calculator'); assert.equal(st.tip, 'teren'); assert.ok(Array.isArray(st.card.discuri)); assert.ok(st.card.istoric.length >= 3); assert.equal(st.card.areDestinatie, true); assert.ok(st.ore.proiecte.length >= 2); assert.equal(st.tc, null);
  const tel = await T.stareTeren('telefon'); assert.ok(!tel.card.istoric.some((r) => r.destinatie.includes(D)), 'pe telefon nu ajung căile de pe calculator'); assert.equal(tel.setari.card.destinatie, 'copii');
  await arunca(() => T.cere('card-destinatie', {}, 'telefon'), /doar de pe calculator/); await arunca(() => T.cere('setari', { pune: {} }, 'telefon'), /doar de pe calculator/); await arunca(() => T.cere('ceva', {}, 'calculator'), /necunoscută/);
  await arunca(() => T.cere('card-copiaza', { disc: 'Q:' }, 'telefon'), /Nu mai văd cardul/); await arunca(() => T.cere('card-copiaza', { sursa: card('card-tel') }, 'telefon'), /Nu mai văd cardul/, 'de pe telefon nu se dă o cale');
  // Cardul nou: întrebarea are destinația scrisă în ea; „da” pornește copierea, iar verdictul vine ca anunț cu fila Card.
  T._test.laCardNou({ disc: 'E:', semne: ['DCIM'], total: 64e9, liber: 60e9 }); assert.equal(intrebari.length, 1);
  const q = intrebari[0], { TEXTE } = await import('../web/i18n.mjs'); await import('../web/texte-teren.mjs');
  assert.equal(q.titlu, TEXTE.ro['srv.tr.card']); assert.equal(q.motiv, TEXTE.ro['srv.tr.motiv']); assert.match(q.detalii, /Destinația: .*copii/); assert.match(q.detalii, /nu formatez, nu șterg și nu mut nimic/);
  TS.puneSetariTeren({ card: { intreaba: false } }); T._test.laCardNou({ disc: 'E:', semne: ['DCIM'], total: 1, liber: 0 }); assert.equal(intrebari.length, 1, 'fără „întreabă”, nimic'); TS.puneSetariTeren({ card: { intreaba: true } });
  const c = card('card-server'); await T.cere('card-copiaza', { sursa: c, eticheta: 'Server' }, 'calculator'); await arunca(() => T.cere('card-copiaza', { sursa: c }, 'calculator'), /Copiez deja/);
  await T._test.asteaptaCopierea(); const [text, o] = anunturi.at(-1); assert.match(text, /^Copiat sigur: 6 fișiere/); assert.equal(o.panou, 'teren-card'); assert.ok(semne.some((e) => e.ce === 'card'));
  const { lucrari } = await import('../lucrari.mjs'); assert.ok(lucrari.lista().some((l) => l.fel === 'copie' && l.stare === 'gata'));
  // Note, ore și modul cască, de pe telefon.
  await T.cere('nota', { text: 'de pe telefon' }, 'telefon'); assert.equal(N.note()[0].deLa, 'telefon'); assert.ok(semne.some((e) => e.ce === 'note'));
  const cc = await T.cere('casca', { pornit: true, altceva: 1 }, 'telefon'); assert.equal(cc.setari.casca.pornit, true); assert.deepEqual(semne.at(-1), { tip: 'teren', ce: 'casca', casca: { pornit: true, scurt: true, anunturi: true, acordVoce: true } }); await T.cere('casca', { pornit: false }, 'telefon');
  assert.equal((await T.cere('note-decalaj', { camera: '10:00:30', real: '10:00:00' }, 'telefon')).decalaj, 30);
  // Telecomanda: fără previzualizare deschisă pe calculator, comenzile sunt refuzate; cu una deschisă, ajung la pagina calculatorului ca eveniment.
  await arunca(() => T.cere('tc-comanda', { fel: 'pauza' }, 'telefon'), /nicio previzualizare/); await arunca(() => T.cere('tc-marcheaza', { text: 'x' }, 'telefon'), /nicio previzualizare/);
  await T.cere('tc-stare', { id: 'p1', nume: 'reel.mp4', sec: 12.4, durata: 60, canta: true, timecod: '00:00:12:10' }, 'calculator'); assert.equal((await T.stareTeren('telefon')).tc.nume, 'reel.mp4');
  await arunca(() => T.cere('tc-stare', { id: 'p2' }, 'telefon'), /doar de pe calculator/, 'starea o spune doar calculatorul');
  await arunca(() => T.cere('tc-comanda', { fel: 'sterge' }, 'telefon'), /necunoscută/);
  await T.cere('tc-comanda', { fel: 'sari', sec: 30 }, 'telefon'); assert.deepEqual(semne.at(-1), { tip: 'teren', ce: 'tc-comanda', comanda: { fel: 'sari', sec: 30, id: 'p1' } });
  await arunca(() => T.cere('tc-marcheaza', { text: 'prea lung cadrul' }, 'telefon'), /Previzualizarea nu mai e/, 'nota merge doar pe o previzualizare care există');
  await T.cere('tc-stare', {}, 'calculator'); assert.equal((await T.stareTeren('telefon')).tc, null);
  // Rezumatul și briefingul.
  const rz = await T.rezumat(); assert.match(rz, /Ultima copiere: card-server/); assert.match(rz, /Modul cască: oprit\./);
  const sec = await T.sectiuniTeren(); assert.ok(sec.some((s) => s.titlu === 'Ore pe proiect' && s.linii[0].startsWith('- Reclama de iarnă')));
  assert.equal(await T.dePeTelefonTeren({ tip: 'media' }, () => {}), false); let emis = null; assert.equal(await T.dePeTelefonTeren({ tip: 'teren', ce: 'card-destinatie' }, (e) => { emis = e; }), true); assert.equal(emis.tip, 'eroare');
  assert.ok(T.COMENZI_TEREN['/api/teren']);
});

/* ---------- Legăturile ---------- */
test('legăturile: serverul, releul, uneltele, briefingul, pagina, pachetul și telefonul', async () => {
  const server = sursa('server.mjs'); assert.match(server, /pornesteTeren\(\{ semnaleaza, anunta, intreabaSiFa \}\)/); assert.match(server, /dePeTelefonTeren\(c, emite\)/); assert.match(server, /COMENZI_TEREN/);
  for (const f of ['teren.mjs', 'texte-teren.mjs', 'casca.mjs']) { assert.match(server, new RegExp(`'${f.replace('.', '\\.')}'`), 'server WEB: ' + f); assert.match(sursa('web', 'sw.js'), new RegExp(`'${f.replace('.', '\\.')}'`), 'sw.js: ' + f); }
  const constr = sursa('..', 'construire', 'construieste.mjs'); for (const f of ['card.mjs', 'note-filmare.mjs', 'ore-proiect.mjs', 'vant.mjs', 'teren-server.mjs', 'teren-setari.mjs', 'teren-unelte.mjs']) assert.match(constr, new RegExp(`'${f}'`), f);
  assert.equal(constr.match(/'teren\.mjs', 'texte-teren\.mjs', 'casca\.mjs'/g).length, 2, 'pachetul și pagina de pe hosting');
  assert.match(sursa('releu-pc.mjs'), /SCURTE\.teren = /); assert.match(sursa('unelte-mcp.mjs'), /unelteTeren\(\)/); assert.match(sursa('punte-server.mjs'), /sectiuniTeren\(\)/);
  const { unelteTeren } = await import('../teren-unelte.mjs'), u = unelteTeren(); assert.deepEqual(u.map((x) => x.nume), ['nota_filmare', 'ore_proiect', 'jurnal_iesire', 'calendar_programeaza', 'jurnal_tipare', 'teren_stare']); // calendarul e o capacitate generală: orice ieșire, întâlnire sau drum
  for (const x of u) { assert.equal(x.schema.type, 'object'); assert.ok(x.descriere.length > 60, x.nume); } await arunca(() => u.find((x) => x.nume === 'teren_stare').ruleaza({}), /nu e pornit/);
  assert.doesNotMatch(sursa('teren-unelte.mjs'), /from '\.\/(config|teren-server|card)\.mjs'/, 'procesul de unelte nu încarcă serverul');
  const app = sursa('web', 'app.mjs'); for (const x of ['teren.porneste(', 'teren.eveniment(e)', 'casca.eveniment(e)', 'casca.laAnunt(e)', 'casca.laAcord(e.acord)', 'teren.laAnunt(e, t.el)', 'teren.laLimba()', 'casca.porneste(']) assert.ok(app.includes(x), x);
  const media = sursa('web', 'media.mjs'); assert.match(media, /ce: 'tc-stare'/); assert.match(media, /export function telecomanda/);
  // Fiecare cheie făcută din cod există în ambele limbi.
  const { TEXTE } = await import('../web/i18n.mjs'), chei = [...['card', 'note', 'ore', 'vreme', 'casca', 'tc'].map((f) => 'tr.fila.' + f), ...['nesanatos', 'avertizare', 'operational', 'erori', 'uzura', 'uzura-mare', 'cald'].map((m) => 'tr.d.m.' + m),
    ...['disc', 'prima', 'verificare', 'ritm', 'al-treilea'].map((p) => 'tr.k.pas.' + p), ...V.FAZE.map((f) => 'tr.luna.' + f), ...TS.CONDITII.map((c) => 'tr.v.c.' + c), ...V.FELURI_IESIRE.map((f) => 'tr.j.f.' + f)];
  for (const k of chei) { assert.ok(TEXTE.ro[k], k); assert.ok(TEXTE.en[k], k); }
  assert.match(sursa('card.mjs'), /m\.push\('nesanatos'\)/); for (const m of ['avertizare', 'operational', 'erori', 'uzura-mare', 'uzura', 'cald']) assert.match(sursa('card.mjs'), new RegExp(`'${m}'`));
});

test('Teren (2.0.7): destinația aleasă în față sau scrisă de mână, renunțarea spusă; proiect nou din Ore; locul „Belis” găsit; căutarea fără nimic spune ce lipsește', async () => {
  // Fereastra de alegere: un formular invizibil, deasupra tuturor, adus în față și folosit ca părinte; ghilimelele din titlu nu strică scriptul.
  const sc = T.ALEGE_DOSAR("Alege dosarul lui O'Neil"); assert.match(sc, /TopMost=\$true/); assert.match(sc, /\$f\.Show\(\); \$f\.Activate\(\); \$f\.BringToFront\(\)/); assert.match(sc, /ShowDialog\(\$f\)/); assert.match(sc, /O''Neil/);
  assert.match(sursa('alegeri-native.mjs'), /PICKER_MS = 240_000/);
  const dest = join(D, 'copii-scrise'); mkdirSync(dest);
  const r = await T.cere('card-destinatie', { cale: '"' + dest + '"' }); assert.equal(r.destinatie, dest); assert.equal(TS.setariTeren().card.destinatie, dest);
  await arunca(() => T.cere('card-destinatie', { cale: join(D, 'nu-exista') }), /Nu găsesc dosarul/); await arunca(() => T.cere('card-destinatie', { cale: 'relativ\\dosar' }), /calea întreagă/); await arunca(() => T.cere('card-destinatie', { cale: '' }), /Scrie calea/);
  await arunca(() => T.cere('card-destinatie', { cale: dest }, 'telefon'), /doar de pe calculator/);
  // Ore: proiect nou cu client nou (sau „Proiecte proprii”), cronometrul pornește; același nume nu face un al doilea proiect.
  if (O.cronometru()) O.opreste();
  const p = await T.cere('ore-proiect-nou', { titlu: 'Reel de probă', client: '' }); assert.equal(p.proiectNou.client, 'Proiecte proprii'); assert.equal(p.ore.cronometru.proiect, p.proiectNou.id); assert.equal(p.pornit, 'Reel de probă');
  const p2 = await T.cere('ore-proiect-nou', { titlu: 'reel de proba', client: 'proiecte proprii' }, 'telefon'); assert.equal(p2.proiectNou.id, p.proiectNou.id, 'același proiect, fără dublură');
  await arunca(() => T.cere('ore-proiect-nou', { titlu: '  ' }), /Scrie numele proiectului/); T.cere('ore-opreste');
  // Locul nou se caută în prognoză: „Belis” → Beliș (România întâi); un nume negăsit se spune acum; fără rețea, locul se adaugă oricum.
  const geo = (rezultate) => async (u) => ({ ok: true, json: async () => ({ results: /name=Belis/.test(u) ? rezultate : [] }) });
  T._test.geo(geo([{ name: 'Bélis', country_code: 'FR', latitude: 44, longitude: 0 }, { name: 'Beliș', admin1: 'Cluj', country_code: 'RO', latitude: 46.65, longitude: 23.03 }]));
  const l = await T.cere('vreme-loc', { x: { nume: 'Lac', loc: 'Belis', fel: 'vant' } }); assert.deepEqual(l.adaugat, { nume: 'Lac', gasit: 'Beliș, Cluj' });
  const c = await T.cere('vreme-cadru', { x: { nume: 'Ceață pe lac', loc: 'Belis', conditie: 'ceata' } }); assert.equal(c.adaugat.gasit, 'Beliș, Cluj');
  await arunca(() => T.cere('vreme-loc', { x: { nume: 'Nicăieri', loc: 'Xyzzy' } }), /Nu găsesc locul „Xyzzy”/);
  T._test.geo(async () => { throw new Error('fără rețea'); }); assert.deepEqual((await T.cere('vreme-cadru', { x: { nume: 'Apus', loc: 'Arad', conditie: 'apus' } })).adaugat, { nume: 'Apus', gasit: null });
  T._test.geo(null);
  const id = l.setari.vreme.locuri.find((x) => x.nume === 'Lac').id; assert.equal((await T.cere('vreme-loc', { x: { id, minKn: 12 } })).adaugat, null, 'o schimbare nu e un loc nou');
  const vechi = TS.setariTeren().vreme; TS.puneSetariTeren({ vreme: { locuri: [], cadre: [] } }); await arunca(() => T.cere('vreme-cauta'), /adaugă întâi un loc de vânt sau un cadru/); TS.puneSetariTeren({ vreme: { locuri: vechi.locuri, cadre: vechi.cadre } });
  // Pagina: fiecare buton arată „Se lucrează…” cât așteaptă, iar răspunsul (sau eroarea, în cuvinte simple) stă chiar sub el; formularele deschise rămân deschise.
  const w = sursa('web', 'teren.mjs'), tx = sursa('web', 'texte-teren.mjs');
  assert.match(w, /b\.disabled = true; b\.setAttribute\('aria-busy', 'true'\); b\.textContent = t\('tr\.lucrez'\)/); assert.match(w, /loc\.after\(h\('p', \{ className: 'nota md-raspuns'/); assert.match(w, /details\[open\] > summary/);
  assert.match(w, /cere\('card-destinatie', \{ cale: c\.i\.value \}\)/); assert.match(w, /r\?\.anulat \? t\('tr\.c\.dest\.anulat'\)/); assert.match(w, /cere\('ore-proiect-nou', \{ titlu: pn\.i\.value, client: pc2\.i\.value \}\)/);
  assert.match(w, /if \(!O\.proiecte\.length\) return \[nota\(t\('tr\.o\.gol'\)\), h\('h3', \{ textContent: t\('tr\.o\.nou'\) \}\), \.\.\.formaNou\]/);
  for (const k of ['tr.lucrez', 'tr.e.retea', 'tr.c.dest.anulat', 'tr.c.dest.pusa', 'tr.o.nou.pornit', 'tr.o.nou.tarif', 'tr.v.cautat.r', 'tr.v.adaugat', 'tr.j.notat.fara']) assert.equal(tx.split(`'${k}':`).length, 3, k);
  assert.match(sursa('web', 'media.css'), /#sertar \.md-raspuns \{/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

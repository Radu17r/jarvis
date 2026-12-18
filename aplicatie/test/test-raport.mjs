// Raportul săptămânal: jurnalul de utilizare, verificările, curățarea (cu un Coș de probă), rezumatul telefonului, programarea, uneltele și cardul de acord.
// Nimic de aici nu atinge calculatorul: datele stau într-un dosar temporar, iar „Coșul” e o funcție a testului.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-raport-')), DESC = join(D, 'descarcari'); mkdirSync(DESC);
process.env.JARVIS_DATE = D; process.env.JARVIS_DESCARCARI = DESC; process.env.JARVIS_FARA_CEASURI = '1';
const C = await import('../colector.mjs'), V = await import('../verificari.mjs'), R = await import('../raport.mjs'), S = await import('../sesiune.mjs'), K = await import('../config.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);
const GB = 1024 ** 3, MB = 1024 ** 2, ZI = 86_400_000, pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const ora = (zi, h, m = 0) => new Date(`${zi}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const PESTE = Date.now() + 120 * ZI, NOU = new Date(Date.now() + 60 * ZI);
const PREMIERE = { p: 'Adobe Premiere Pro.exe', d: 'Adobe Premiere Pro 2026' }, CHROME = { p: 'chrome.exe', d: 'Google Chrome' };

/** O zi de probă scrisă direct, ca testele de raport să nu depindă de jurnal. */
function ziFalsa(zi, aplicatii, extra = {}) {
  const z = C.ziGoala(zi); z.nuclee = 8; z.procSec = 3600;
  for (const [id, n, ore, d] of aplicatii) { z.apl[id] = { n, s: Array(24).fill(0), d, p: 1 }; for (const [h, min] of ore) { z.apl[id].s[h] += min * 60; z.activ[h] += min * 60; z.urmarit += min * 60; } }
  Object.assign(z, extra); mkdirSync(C.DOSAR_ZILE, { recursive: true }); writeFileSync(join(C.DOSAR_ZILE, zi + '.json'), JSON.stringify(z));
}
const verificari = () => ({
  discuri: [{ litera: 'C:', total: 500 * GB, liber: 40 * GB, sistem: true }, { litera: 'G:', total: 1800 * GB, liber: 800 * GB, sistem: false }],
  curatabile: [{ id: 'instalatoare', nume: 'Instalatoare vechi din Descărcări', octeti: 300 * MB, curat: true, dece: 'Programe de instalare vechi.', fisiere: ['vechi-setup.exe', '..\\..\\altceva.exe', 'nou-setup.exe'] }, { id: 'chrome', nume: 'Cache Chrome', octeti: 900 * MB, curat: false, dece: 'Se golește din Chrome.' }, { id: 'npm', nume: 'Cache npm', octeti: 10 * MB, curat: true, dece: 'mic' }],
  cos: 200 * MB, profil: { total: 100 * GB, partial: false, mari: [{ cale: 'C:\\Users\\u\\AppData', octeti: 60 * GB }] },
  alte: [{ litera: 'G:', partial: false, mari: [{ cale: 'G:\\Arhiva', octeti: 300 * GB, partial: false }], dubluri: [{ cai: ['G:\\Arhiva\\A', 'G:\\Arhiva\\A - Copy'], octeti: 40 * GB, motiv: 'aceeași mărime și același număr de fișiere' }] }],
  actualizari: { aplicatii: [{ nume: 'Blender', id: 'B.B', versiune: '4.2', noua: '4.5' }], deMana: [], windows: [{ titlu: 'KB1', octeti: MB, driver: false }], drivere: [], video: [{ nume: 'Placa', versiune: '1', data: '2025-01-01', luni: 23 }] },
  pornire: [...Array(7)].map((_, i) => ({ nume: 'P' + i, activ: true, program: 'p.exe' })), nefolosite: [{ nume: 'Program Vechi', octeti: 2 * GB, loc: 'C:\\x', zile: 120 }], instalate: 50, lipsa: [],
});
const telefon = (panaLa, extra = {}) => ({ v: 1, tip: 'verificare-telefon', generat: new Date(panaLa).toISOString(), perioada: { deLa: panaLa - 7 * ZI, panaLa, zona: 'Europe/Bucharest' }, telefon: { model: 'Telefon <b>de probă</b>', android: '16', spatiuTotal: 256 * GB, spatiuLiber: 60 * GB },
  ecran: { totalMin: 300, peZi: { [C.ziua(panaLa - ZI)]: 200, [C.ziua(panaLa)]: 100, 'nu-e-zi': 999 }, peOra: Array(24).fill(0).map((_, h) => (h === 21 ? 300 : 0)) },
  aplicatii: [{ pachet: 'com.whatsapp', nume: 'WhatsApp', versiune: '2.1', actualizata: panaLa - ZI, ecranMin: 300, deschideri: 80, peZi: { [C.ziua(panaLa - ZI)]: Array(24).fill(0).map((_, h) => (h === 21 ? 55 : 0)), [C.ziua(panaLa)]: Array(24).fill(0).map((_, h) => (h === 21 ? 50 : 0)) }, dateWifi: GB, dateMobile: 100 * MB, spatiu: { aplicatie: 200 * MB, date: 2 * GB, cache: 300 * MB }, ultimaFolosire: panaLa }, { nume: 'fără pachet' }, null],
  spatiuAplicatii: 70 * GB, stocare: { peTip: { imagini: 30 * GB, video: 50 * GB, audio: GB }, dosare: [{ cale: 'DCIM/Camera/', octeti: 70 * GB }] },
  propuneri: [{ tip: 'dezinstaleaza', nume: 'Joc Vechi', octeti: 4 * GB, motiv: 'Nefolosită de 143 zile.', pachet: 'x', uri: 'content://x' }, { tip: 'formateaza', nume: 'tot', octeti: 1 }], lipsa: ['media', 'altceva'], ...extra });

/* ---------- Jurnalul colectorului ---------- */
test('jurnal: socotește doar timpul cu omul prezent, sare peste goluri, numără deschiderile și pornirile', async () => {
  const dosar = join(D, 'jurnal'), j = C.creeazaJurnal({ dosar }), zi = '2026-12-14'; let t = ora(zi, 10), net = 1000;
  const pune = (fg, idle = 0, procese = null) => { j.adauga({ t, idle, fg, net, nuclee: 8, procese }); t += 30_000; net += 500; };
  pune(PREMIERE, 0, [['Adobe Premiere Pro', 1000, 4000 * MB, 10 * MB, 1], ['chrome', 500, 1000 * MB, 0, 0]]);
  for (let i = 0; i < 39; i++) pune(PREMIERE);                  // 39 de intervale legate în Premiere
  for (let i = 0; i < 20; i++) pune(CHROME);                    // 20 în Chrome (primul se socotește tot la aplicația din față acum)
  for (let i = 0; i < 12; i++) pune(CHROME, 400 + i * 30);      // omul a plecat: nu se socotește
  pune(CHROME);                                                 // s-a întors: o deschidere nouă
  pune({ p: 'LockApp.exe', d: 'Ecran de blocare' });            // ecranul de blocare nu e o aplicație folosită
  t += 3 * 3_600_000; pune(PREMIERE); pune(PREMIERE, 0, [['Adobe Premiere Pro', 61_000, 6000 * MB, 110 * MB, 1], ['chrome', 500, 1000 * MB, 0, 1]]); // după un gol de 3 ore: golul nu se adaugă
  j.scrie();
  const z = JSON.parse(readFileSync(join(dosar, zi + '.json'), 'utf8')), p = z.apl['adobe premiere pro'], c = z.apl.chrome;
  assert.equal(p.n, 'Adobe Premiere Pro'); assert.equal(p.s[10], 39 * 30); assert.equal(p.s[13], 30); assert.equal(p.d, 2);
  assert.equal(c.s.reduce((a, b) => a + b, 0), 21 * 30); assert.equal(c.d, 2); assert.equal(c.p, 1); assert.ok(!z.apl.lockapp);
  assert.equal(z.activ.reduce((a, b) => a + b, 0), (39 + 21 + 1) * 30); assert.equal(z.sirMax, 59 * 30);
  assert.equal(z.retea.reduce((a, b) => a + b, 0), (39 + 20 + 12 + 1 + 1 + 1) * 500); // traficul de peste gol nu se adaugă
  const st = C.adunaPC(['2026-12-13', zi], { dosar });
  assert.equal(st.cuDate, 1); assert.equal(st.totalMin, 31); assert.deepEqual(st.aplicatii.map((a) => [a.nume, a.min, a.deschideri]), [['Adobe Premiere Pro', 20, 2], ['Google Chrome', 11, 2]]);
  assert.equal(st.cald[1][10], 30); assert.deepEqual(st.peZi, [{ zi: '2026-12-13', min: 0 }, { zi, min: 31 }]); assert.equal(st.sirMaxMin, 30);
  assert.ok(!JSON.stringify(z).includes('2026 -')); assert.deepEqual(Object.keys(p).sort(), ['d', 'n', 'p', 's']); // fără titluri de ferestre, fără căi
});
test('numele aplicațiilor: descrierea programului, fără versiune', async () => {
  assert.equal(C.numeAplicatie('Adobe Premiere Pro.exe', 'Adobe Premiere Pro 2026'), 'Adobe Premiere Pro'); assert.equal(C.numeAplicatie('ceva.exe', ''), 'Ceva'); assert.equal(C.numeAplicatie('x.exe', 'Program (64-bit)'), 'Program');
});

/* ---------- Verificările ---------- */
test('winget: tabelul e citit după antet, cu bara de progres și cu lista a doua', async () => {
  const t = '\r   - \r   \\ \rName                 Id                    Version        Available      Source\r\n-----------------------------------------------------------------------------\r\nBlender              BlenderFoundation.Bl… 4.2.1          4.5.0          winget\r\nGoogle Chrome        Google.Chrome         142.0.7444.60  143.0.7499.41  winget\r\n2 upgrades available.\r\n\r\nThe following packages have an upgrade available, but require explicit targeting for upgrade:\r\nName    Id              Version Available Source\r\n------------------------------------------------\r\nDiscord Discord.Discord 1.0.9   1.0.12    winget\r\n';
  const r = V.citesteWinget(t);
  assert.deepEqual(r.lista, [{ nume: 'Blender', id: 'BlenderFoundation.Bl', versiune: '4.2.1', noua: '4.5.0' }, { nume: 'Google Chrome', id: 'Google.Chrome', versiune: '142.0.7444.60', noua: '143.0.7499.41' }]);
  assert.deepEqual(r.deMana.map((x) => x.nume), ['Discord']); assert.deepEqual(V.citesteWinget('No installed package found.').lista, []);
});
test('curățarea: doar locurile din listă, de pe discul sistemului; niciodată alt disc', async () => {
  assert.equal(V.ePermis('G:\\Arhiva\\orice', 'temp'), false); assert.equal(V.ePermis('G:\\', 'instalatoare'), false); assert.equal(V.ePermis('D:\\Temp\\x', 'temp'), false);
  assert.equal(V.ePermis(join(DESC, 'a.exe'), 'instalatoare'), true); assert.equal(V.ePermis(DESC, 'instalatoare'), false); // dosarul însuși nu
  assert.equal(V.ePermis(join(DESC, '..', 'altul.exe'), 'instalatoare'), false); assert.equal(V.ePermis(join(DESC, 'a.exe'), 'npm'), false);
  assert.equal(V.ePermis(join(DESC, 'a.exe'), 'chrome'), false); assert.equal(V.ePermis(join(DESC, 'a.exe'), 'necunoscut'), false); // locurile „doar de văzut” nu se curăță
  assert.equal(V.ePermis('C:\\Windows\\System32\\x.dll', 'temp'), false); assert.equal(V.ePermis('C:\\Program Files\\x', 'temp'), false);
  await assert.rejects(() => V.curata('chrome', { laCos: async () => { throw new Error('nu trebuia chemat'); } }), /nu se curăță/); await assert.rejects(() => V.curata('G:\\', { laCos: async () => 1 }), /nu se curăță/);
});
test('instalatoarele vechi: pleacă doar cele din listă, vechi de 90 de zile, și doar în Coș', async () => {
  // Vechimea se ia după cea mai nouă dintre creare și modificare, deci testul mută ceasul înainte și ține „noi” fișierele modificate de curând.
  for (const [n, v] of [['vechi-setup.exe', true], ['nou-setup.exe', false], ['poza.jpg', true], ['alt-vechi.msi', true]]) { writeFileSync(join(DESC, n), 'x'.repeat(2000)); if (!v) utimesSync(join(DESC, n), NOU, NOU); }
  writeFileSync(join(D, 'altceva.exe'), 'x');
  assert.deepEqual((await V.fisiereVechi(DESC, { zile: 90, tipar: /\.(exe|msi)$/i, acum: PESTE })).map((f) => f.nume).sort(), ['alt-vechi.msi', 'vechi-setup.exe']); assert.deepEqual(await V.fisiereVechi(DESC, { zile: 90 }), []);
  const cos = [], laCos = async (cai) => { cos.push(...cai); for (const c of cai) rmSync(c); return cai.length; };
  const r = await V.curata('instalatoare', { fisiere: ['vechi-setup.exe', '..\\altceva.exe', 'nou-setup.exe', 'poza.jpg', 'C:\\Windows\\notepad.exe'], laCos, acum: PESTE });
  assert.deepEqual(cos, [join(DESC, 'vechi-setup.exe')]); assert.deepEqual(r, { mutate: 1, octeti: 2000 });
  assert.ok(existsSync(join(D, 'altceva.exe')) && existsSync(join(DESC, 'nou-setup.exe')) && existsSync(join(DESC, 'alt-vechi.msi')) && existsSync(join(DESC, 'poza.jpg')));
  assert.deepEqual(await V.curata('instalatoare', { fisiere: [], laCos }), { mutate: 0, octeti: 0 });
});
test('dosarele mari: mărimi, și perechile care par dubluri (doar citire)', async () => {
  const r = join(D, 'disc'), fa = (cale, octeti, n = 1) => { mkdirSync(join(r, cale), { recursive: true }); for (let i = 0; i < n; i++) writeFileSync(join(r, cale, i + '.bin'), Buffer.alloc(octeti)); };
  fa('Arhiva/Nunta', 3000, 2); fa('Arhiva/Nunta - Copy', 3000, 2); fa('Proiecte/Unu', 500); fa('Proiecte/Unu vechi', 900); fa('Mic', 10);
  const d = await V.dosareMari(r, { buget: 5000, pragDublura: 400 });
  assert.deepEqual(d.mari.map((x) => [x.cale.split(/[\\/]/).pop(), x.octeti]), [['Arhiva', 12000], ['Proiecte', 1400], ['Mic', 10]]); assert.equal(d.partial, false);
  assert.equal(d.dubluri.length, 2); assert.match(d.dubluri[0].motiv, /aceeași mărime/); assert.deepEqual(d.dubluri[0].cai.map((c) => c.split(/[\\/]/).pop()).sort(), ['Nunta', 'Nunta - Copy']); assert.match(d.dubluri[1].motiv, /nume de copie/);
  assert.ok(existsSync(join(r, 'Arhiva', 'Nunta - Copy', '0.bin')));
});
test('aplicațiile nefolosite: doar cele cu ultima pornire știută, fără componente de sistem', async () => {
  const acum = Date.now(), inst = [{ nume: 'Program Vechi', loc: 'C:\\Program Files\\Vechi\\', kb: 1024 }, { nume: 'Program Nou', loc: 'C:\\Program Files\\Nou', kb: 10 }, { nume: 'Microsoft Visual C++ Redistributable', loc: 'C:\\Program Files\\VC', kb: 10 }, { nume: 'Fără urme', loc: 'C:\\Program Files\\Necunoscut', kb: 10 }, { nume: 'Folosit în Jarvis', loc: 'C:\\Program Files\\Jar', kb: 10 }];
  const porniri = [{ cale: 'c:\\program files\\vechi\\v.exe', la: acum - 100 * ZI }, { cale: 'c:\\program files\\nou\\n.exe', la: acum - 2 * ZI }, { cale: 'c:\\program files\\vc\\x.exe', la: acum - 300 * ZI }, { cale: 'c:\\program files\\jar\\j.exe', la: acum - 200 * ZI }];
  assert.deepEqual(V.nefolosite(inst, porniri, { acum, colector: new Map([['folosit în jarvis', acum - ZI]]) }).map((x) => [x.nume, x.zile, x.octeti]), [['Program Vechi', 100, MB]]);
});

/* ---------- Raportul ---------- */
const SF = '2026-12-13'; // duminică
test('raportul: cifre, comparație cu săptămâna dinainte, propuneri fără model, nimic de făcut pe alt disc', async () => {
  for (let i = 0; i < 7; i++) ziFalsa(C.ziua(ora(SF, 12) - i * ZI), [['adobe premiere pro', 'Adobe Premiere Pro', [[10, 50], [11, 40]], 5], ['chrome', 'Google Chrome', [[15, 30]], 9]], i === 0 ? { sirMax: 200 * 60, proc: { dropbox: { cpu: 7 * 3 * 10 * 3600 * 8, ram: 900 * MB * 10, k: 10, io: GB } } } : {});
  for (let i = 7; i < 12; i++) ziFalsa(C.ziua(ora(SF, 12) - i * ZI), [['adobe premiere pro', 'Adobe Premiere Pro', [[10, 60]], 3]]);
  let cerere = null; const intreaba = async (c) => { cerere = c; return { r: { functii: [{ titlu: 'Agent de export <script>', dece: 'Ai stat mult în Premiere.', cum: 'Spui „exportă”.' }, { titlu: '', dece: 'x', cum: 'y' }] }, cost: 0.0031, portofel: 'api' }; };
  const rap = await R.construieste({ panaLa: SF, verificari: verificari(), intreaba, proiecte: ['Reclamă'], agenti: ['Premiere'], acum: ora(SF, 20) });
  assert.equal(rap.id, SF); assert.equal(rap.deLa, '2026-12-07'); assert.equal(rap.pc.totalMin, 7 * 120); assert.equal(rap.pc.inainteMin, 300); assert.equal(rap.pc.schimbare, 180);
  assert.deepEqual(rap.pc.aplicatii.map((a) => [a.nume, a.min, a.inainteMin]), [['Adobe Premiere Pro', 630, 300], ['Google Chrome', 210, null]]); assert.equal(rap.pc.oraVarf ?? rap.pc.varf?.ora ?? 10, 10);
  assert.equal(rap.telefon, null); assert.ok(rap.lipsa.some((x) => /rețea/.test(x)));
  const o = rap.propuneri.optimizare.map((p) => p.ce).join(' | '), st = rap.propuneri.sters;
  assert.match(o, /Discul C: e aproape plin/); assert.match(o, /dropbox lucrează mult în fundal/i); assert.match(o, /7 programe pornesc/); assert.match(o, /O actualizare Windows așteaptă/); assert.match(o, /are 23 luni/); assert.match(o, /fără pauză: 3 h 20 min/);
  assert.deepEqual(st.map((p) => [p.ce, !!p.actiune, !!p.doarCitire]), [['Cache Chrome', false, false], ['Instalatoare vechi din Descărcări', true, false], ['Coșul de reciclare', false, false], ['Program Vechi', true, false], ['Par dubluri pe G:', false, true]]);
  assert.deepEqual(st[3].actiune, { fel: 'deschide', tinta: 'aplicatii' }); // dezinstalarea o face omul: Jarvis doar deschide lista
  assert.deepEqual(rap.propuneri.functii, [{ id: 'f1', titlu: 'Agent de export script', dece: 'Ai stat mult în Premiere.', cum: 'Spui „exportă”.' }]); assert.deepEqual(rap.model, { nume: 'Haiku 5.5', cost: 0.0031, portofel: 'api' });
  assert.equal(cerere.buget, R.PLAFON_RAPORT); assert.equal(R.PLAFON_RAPORT, 0.2); assert.match(cerere.text, /Adobe Premiere Pro/); assert.ok(!/C:\\\\|G:\\\\/.test(cerere.text)); assert.ok(cerere.schema);
  assert.equal(rap.puncte.length, 3); assert.match(rap.puncte[0], /14 h/); assert.deepEqual(R.citeste(SF).puncte, rap.puncte); assert.deepEqual(R.lista().map((x) => x.id), [SF]);
  assert.equal(R.citeste('..\\..\\config'), null);
});
test('modelul lipsește sau pică: raportul se face oricum, fără idei de funcții', async () => {
  const a = await R.construieste({ panaLa: '2026-12-06', verificari: verificari(), intreaba: async () => { throw new Error('fără credit'); }, acum: ora('2026-12-06', 20) });
  assert.deepEqual(a.propuneri.functii, []); assert.match(a.model.eroare, /fără credit/); assert.equal(a.pc.schimbare, null); // săptămâna dinainte are sub 4 zile măsurate
  const b = await R.construieste({ panaLa: '2026-12-06', verificari: verificari(), intreaba: null, acum: ora('2026-12-06', 20) }); assert.equal(b.model, null);
  rmSync(join(R._test.SAPT, '2026-12-06.json'));
});
test('rezumatul telefonului: verificat, curățat, pus în raportul săptămânii lui; bucățile se lipesc în orice ordine', async () => {
  const text = JSON.stringify(telefon(ora(SF, 18))), n = Math.ceil(text.length / 700), parti = [...Array(n)].map((_, i) => text.slice(i * 700, (i + 1) * 700));
  for (const i of [...parti.keys()].reverse().slice(0, -1)) assert.deepEqual(R.primesteBucata({ id: 'g1', parte: i, din: n, date: parti[i] }), { complet: false });
  const r = R.primesteBucata({ id: 'g1', parte: 0, din: n, date: parti[0] }); assert.equal(r.complet, true); assert.equal(r.aplicatii, 1); assert.equal(r.raport, SF);
  const rap = R.citeste(SF), t = rap.telefon;
  assert.equal(t.model, 'Telefon b de probă /b'); assert.equal(t.totalMin, 105); assert.deepEqual(t.aplicatii.map((a) => [a.nume, a.min]), [['WhatsApp', 105]]); assert.deepEqual(t.lipsa, ['media']);
  assert.equal(rap.impreuna.totalMin, rap.pc.totalMin + 105); assert.ok(rap.impreuna.aplicatii.some((a) => a.pe === 'telefon'));
  const p = rap.propuneri.sters.filter((x) => x.pe === 'telefon'); assert.equal(p.length, 1); assert.match(p[0].ce, /Dezinstalează Joc Vechi/); assert.ok(!p[0].actiune && p[0].peTelefon); assert.ok(!JSON.stringify(rap).includes('content://'));
  // Stricat, străin sau prea mare: refuzat, fără fișier nou.
  const inainte = readFileSync(R._test.TELEFON, 'utf8');
  assert.throws(() => R.primesteTelefon('{stricat'), /nu se poate citi/); assert.throws(() => R.primesteTelefon(JSON.stringify({ v: 2, tip: 'verificare-telefon', aplicatii: [] })), /alt format/); assert.throws(() => R.primesteTelefon(JSON.stringify({ v: 1, tip: 'altceva', aplicatii: [] })), /alt format/);
  for (const c of [{ id: 'x', parte: 0, din: 41, date: 'a' }, { id: 'x', parte: 2, din: 2, date: 'a' }, { id: 'x', parte: -1, din: 2, date: 'a' }, { id: 7, parte: 0, din: 1, date: 'a' }, { id: 'x', parte: 0, din: 1, date: {} }, { id: 'x', parte: 0, din: 1, date: 'a'.repeat(60_001) }, { id: 'x', parte: 0.5, din: 1, date: 'a' }, null]) assert.throws(() => R.primesteBucata(c), /nu e bună/);
  assert.throws(() => R.primesteBucata({ id: 'y', parte: 0, din: 1, date: '{"v":1' }), /nu se poate citi/);
  assert.throws(() => { for (let i = 0; i < 40; i++) R.primesteBucata({ id: 'mare', parte: i, din: 40, date: 'a'.repeat(60_000) }); }, /prea mare/);
  R.primesteBucata({ id: 'vechi', parte: 0, din: 2, date: text.slice(0, 10) }, { acum: 1000 }); assert.deepEqual(R.primesteBucata({ id: 'vechi', parte: 1, din: 2, date: text.slice(10) }, { acum: 1000 + 11 * 60_000 }), { complet: false }); // prima bucată a expirat
  assert.equal(readFileSync(R._test.TELEFON, 'utf8'), inainte);
});
test('programarea: duminică la 20:00, cu recuperare dacă s-a ratat', async () => {
  const s = R.programare({}); assert.deepEqual(s, { zi: 0, ora: 20, pornit: true }); assert.deepEqual(R.programare({ zi: 9, ora: -1, pornit: false }), { zi: 0, ora: 20, pornit: false });
  assert.equal(R.momentProgramat(ora('2026-12-13', 20, 1), s), ora('2026-12-13', 20)); assert.equal(R.momentProgramat(ora('2026-12-13', 19, 59), s), ora('2026-12-06', 20));
  assert.equal(R.momentProgramat(ora('2026-12-16', 9), s), ora('2026-12-13', 20)); assert.equal(R.momentProgramat(ora('2026-12-16', 9), { zi: 3, ora: 8 }), ora('2026-12-16', 8));
  // Ceasul: o singură rulare pe moment, anunț în conversație și punct pe buton.
  const anunturi = []; let facute = 0;
  const ceas = R.porneste({ setari: () => ({ zi: 0, ora: 20, pornit: true }), verificari: verificari(), intreaba: async () => { facute++; return null; }, anunta: (t, x) => anunturi.push([t, x]) });
  assert.equal(R.areNou(), false); await ceas.verifica(); await ceas.verifica();
  assert.equal(facute, 1); assert.equal(anunturi.length, 1); assert.match(anunturi[0][0], /^Raportul săptămânii e gata: .+; .+\. Îl vezi la Raport\.$/); assert.equal(anunturi[0][1].raport, C.ziua(Date.now()));
  assert.equal(R.areNou(), true); const p = R.pentruPagina({}, { zi: 0, ora: 20 }); assert.equal(p.nou, true); assert.equal(p.raport.id, C.ziua(Date.now())); assert.ok(p.lista.length >= 2);
  assert.equal(R.pentruPagina({ id: SF, vazut: true }).raport.id, SF); assert.equal(R.areNou(), false);
  const oprit = R.porneste({ setari: () => ({ pornit: false }), verificari: verificari(), anunta: () => anunturi.push('x') }); rmSync(R._test.STARE); await oprit.verifica(); assert.equal(anunturi.length, 1);
  rmSync(join(R._test.SAPT, C.ziua(Date.now()) + '.json'));
});
test('„cât am stat în Premiere săptămâna asta?”: răspuns din statistici, fără model', async () => {
  const acum = ora('2026-12-11', 18), t = R.utilizare({ aplicatie: 'premiere', perioada: 'saptamana' }, { acum });
  assert.match(t, /Calculator, Adobe Premiere Pro: 7 h 30 min în săptămâna aceasta \(de luni\), 25 deschideri\. Pe zile: luni 1 h 30 min, marți 1 h 30 min/); assert.ok(!/Google Chrome/.test(t));
  assert.match(R.utilizare({ aplicatie: 'PREMIÉRE pro', perioada: 'ieri' }, { acum }), /1 h 30 min în ieri/); assert.match(R.utilizare({ perioada: 'azi' }, { acum }), /Calculator: 2 h în azi\. Cele mai folosite: Adobe Premiere Pro 1 h 30 min, Google Chrome 30 min/);
  assert.match(R.utilizare({ aplicatie: 'photoshop', perioada: 'saptamana' }, { acum }), /nu găsesc nicio aplicație cu „photoshop”/); assert.match(R.utilizare({ aplicatie: 'whatsapp', perioada: 'ultimele_7_zile', dispozitiv: 'telefon' }, { acum: ora(SF, 22) }), /Telefon, WhatsApp: 1 h 45 min/);
  assert.match(R.utilizare({ perioada: 'ultimele_30_zile' }, { acum }), /date pentru \d+ din 30 zile/); assert.match(R.utilizare({ perioada: 'prostie' }, { acum }), /săptămâna aceasta/);
  const u = R.unelteRaport(), cu = R.unelteRaport({ cuCuratare: true });
  assert.deepEqual(u.map((x) => [x.nume, x.citeste]), [['utilizare_aplicatii', true], ['raport_saptamanal', true]]); assert.deepEqual(cu.map((x) => x.nume), ['utilizare_aplicatii', 'raport_saptamanal', 'aplica_curatare']); assert.equal(cu[2].citeste, false);
  const scurt = await u[1].ruleaza({}); assert.match(scurt, /Raportul 2026-12-07 – 2026-12-13/); assert.match(scurt, /\[s2\] Instalatoare vechi din Descărcări · 300 MB · se poate face cu aplica_curatare/); assert.match(scurt, /Par dubluri pe G:.* · doar de văzut/); assert.match(scurt, /Jarvis nu instalează nimic/);
});
test('acțiunea din raport: unealta nu face nimic fără acordul dat pe card; acordul e bun o singură dată', async () => {
  const cos = [], laCos = async (cai) => { cos.push(...cai); for (const c of cai) rmSync(c); return cai.length; }, acum = PESTE;
  writeFileSync(join(DESC, 'vechi-setup.exe'), 'x'.repeat(500));
  assert.match(await R.aplica(SF, 's2', { laCos, tichet: true }), /Nu am acordul/); assert.deepEqual(cos, []);
  R.daAcord(SF, 's4'); assert.match(await R.aplica(SF, 's2', { laCos, tichet: true }), /Nu am acordul/); // acord dat pentru altă propunere
  R.daAcord(SF, 's2'); assert.match(await R.aplica(SF, 's2', { laCos, tichet: true, acum }), /Am trimis în Coșul de reciclare 1 element/); assert.deepEqual(cos, [join(DESC, 'vechi-setup.exe')]);
  assert.match(await R.aplica(SF, 's2', { laCos, tichet: true }), /Nu am acordul/); assert.ok(R.citeste(SF).propuneri.sters[1].facut); assert.ok(existsSync(join(DESC, 'nou-setup.exe')));
  await assert.rejects(() => R.aplica(SF, 's5', { laCos }), /nu are o acțiune/); await assert.rejects(() => R.aplica(SF, 's1', { laCos }), /nu are o acțiune/); await assert.rejects(() => R.aplica(SF, 'G:\\', { laCos }), /Nu găsesc propunerea/); assert.throws(() => R.daAcord(SF, 's5'), /nu are o acțiune/);
  const d = R.descriereActiune(SF, 's2'); assert.match(d.titlu, /Coșul de reciclare/); assert.match(d.detalii, /vechi-setup\.exe/); assert.match(R.descriereActiune(SF, 's4').detalii, /ms-settings:appsfeatures/);
});
test('conversația: anunțul rămâne în istoric, butonul din raport cere acordul și „Nu” nu atinge nimic', async () => {
  const ev = [], c = new AbortController(), { epoca, n } = S.sesiune(); S.urmareste({ epoca, de: n }, (x) => ev.push(...(x.lista ?? [])), { semnal: c.signal });
  S.anunta('Raportul săptămânii e gata: a; b; c. Îl vezi la Raport.', { raport: SF });
  writeFileSync(join(DESC, 'vechi-setup.exe'), 'x');
  assert.throws(() => S.actiuneRaport({ raport: SF, id: 's5' }, 'telefon'), /nu are o acțiune/); assert.throws(() => S.actiuneRaport({ raport: SF, id: 'nimic' }, 'telefon'), /Nu găsesc/);
  S.actiuneRaport({ raport: SF, id: 's2' }, 'telefon');
  const t0 = Date.now(); while (!ev.some((e) => e.tip === 'acord') && Date.now() - t0 < 5000) await pauza(25);
  const card = ev.find((e) => e.tip === 'acord'); assert.ok(card, 'cardul de acord'); assert.match(JSON.stringify(card), /Coșul de reciclare/); assert.match(JSON.stringify(card), /vechi-setup\.exe/);
  S.acord(card.acord.id, false);
  while (!ev.some((e) => e.tip === 'gata') && Date.now() - t0 < 8000) await pauza(25);
  c.abort(); const toate = ev;
  assert.equal(toate.find((e) => e.tip === 'gata').raspuns, 'Bine, nu am atins nimic.'); assert.ok(existsSync(join(DESC, 'vechi-setup.exe')));
  assert.deepEqual(toate.filter((e) => e.tip === 'anunt').map((e) => [e.text.slice(0, 30), e.raport]), [['Raportul săptămânii e gata: a;', SF]]);
  const ist = S.sesiune().istoric; assert.ok(ist.some((x) => x.anunt && x.raport === SF && x.cerere === ''));
});
test('acordul prin notificarea telefonului: cardul adevărat devine notificare, „Nu” de acolo îl închide pe toate ecranele', async () => {
  const { creeazaAcorduriTelefon } = await import('../web/acorduri-telefon.mjs');
  const ev = [], c = new AbortController(), { epoca, n } = S.sesiune(), ascult = new Set(), notificari = new Map();
  // Aplicația Android de probă: arată notificarea și dă înapoi apăsarea. Telefonul răspunde pe același drum ca un card apăsat: S.acord.
  const A = { versiune: 2, laEveniment: (f) => { ascult.add(f); return () => ascult.delete(f); }, cere: async (ce, o) => { if (ce === 'acord-arata') { notificari.set(o.id, o); return { arata: true }; } if (ce === 'acord-inchide') notificari.delete(o.id); return {}; } };
  const tel = creeazaAcorduriTelefon({ leg: { acord: async (id, da) => S.acord(id, da) }, A });
  S.urmareste({ epoca, de: n }, (x) => { for (const e of x.lista ?? []) { ev.push(e); tel.aplica(e); } }, { semnal: c.signal });
  S.actiuneRaport({ raport: SF, id: 's2' }, 'calculator');
  const t0 = Date.now(); while (!notificari.size && Date.now() - t0 < 5000) await pauza(25);
  const [nota] = notificari.values(); assert.ok(nota, 'notificarea'); assert.match(nota.titlu, /Coșul de reciclare/); assert.match(nota.detalii, /vechi-setup\.exe/); assert.equal(S.sesiune().lucrari.flatMap((l) => l.acorduri).length, 1);
  for (const f of ascult) f({ ev: 'acord-raspuns', id: nota.id, da: false });
  while (!ev.some((e) => e.tip === 'gata') && Date.now() - t0 < 8000) await pauza(25); c.abort(); tel.opreste();
  assert.ok(ev.some((e) => e.tip === 'acord-inchis' && e.acord === nota.id)); assert.equal(ev.find((e) => e.tip === 'gata').raspuns, 'Bine, nu am atins nimic.'); assert.ok(existsSync(join(DESC, 'vechi-setup.exe')));
  assert.equal(notificari.size, 0); assert.equal(S.sesiune().lucrari.length, 0); assert.equal(S.acord(nota.id, true), false, 'un al doilea răspuns nu mai are ce deschide');
});
test('setarea raportului: ziua și ora sunt verificate', async () => {
  assert.throws(() => K.dinInterfata({ raport: { zi: 7, ora: 20 } }), /zi a săptămânii/); assert.throws(() => K.dinInterfata({ raport: { zi: 1, ora: 24 } }), /zi a săptămânii/); assert.throws(() => K.dinInterfata({ raport: { zi: '1; rm', ora: 2 } }), /zi a săptămânii/);
  K.dinInterfata({ raport: { zi: 5, ora: 18, pornit: false } }); assert.deepEqual(JSON.parse(readFileSync(join(D, 'config.json'), 'utf8')).raport, { zi: 5, ora: 18, pornit: false });
});

let picate = 0;
try {
  for (const [nume, f] of teste) {
    const t = Date.now();
    try { await f(); console.log(`  ok    ${nume} (${Date.now() - t} ms)`); } catch (e) { picate++; console.log(`  PICAT ${nume}\n        ${String(e?.stack ?? e).split('\n').slice(0, 6).join('\n        ')}`); }
  }
} finally { await pauza(200); rmSync(D, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
console.log(`${teste.length - picate} din ${teste.length} teste trecute.`);
process.exit(picate ? 1 : 0);

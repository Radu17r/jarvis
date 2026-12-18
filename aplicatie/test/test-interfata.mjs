// Modul HUD, paleta de comenzi, „Ce e pe ecran” și tabla de lucrări. Fără rețea, fără model, fără ferestre și fără taste luate în Windows.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-interfata-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web'), sursa = (f) => readFileSync(join(WEB, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Tabla de lucrări ---------- */
const { creeazaLucrari, FELURI } = await import('../lucrari.mjs');
test('lucrările: se pun, se schimbă și ajung la ecrane cu lista întreagă; cele care rulează stau primele', () => {
  let ceas = 1000; const semne = [], L = creeazaLucrari({ semnaleaza: (e) => semne.push(e), acum: () => ceas });
  assert.equal(L.pune({ id: 'r1', titlu: '' }), null); assert.equal(L.pune({ id: 'cu spatiu', titlu: 'x' }), null); assert.equal(L.pune({ id: 'r1', titlu: 'x', stare: 'altceva' }), null);
  const a = L.pune({ id: 'r1', fel: 'randare', titlu: 'Reclama  H08\n4K', progres: 0.25, detalii: 'cadrul 120 din 480' });
  assert.deepEqual([a.fel, a.titlu, a.stare, a.progres, a.inceput], ['randare', 'Reclama H08 4K', 'ruleaza', 0.25, 1000]);
  ceas = 2000; L.pune({ id: 'c1', fel: 'necunoscut', titlu: 'Rulare Claude Code', stare: 'asteapta' }); assert.equal(L.lista()[1].fel, 'altele');
  ceas = 3000; const b = L.pune({ id: 'r1', progres: 7 }); assert.deepEqual([b.titlu, b.progres, b.inceput, b.schimbat], ['Reclama H08 4K', 1, 1000, 3000]);
  assert.deepEqual(L.lista().map((l) => l.id), ['r1', 'c1']); assert.equal(L.active(), 1);
  assert.equal(semne.length, 3); assert.equal(semne.at(-1).tip, 'lucrari'); assert.equal(semne.at(-1).lista.length, 2);
  assert.ok(FELURI.includes('claude-code') && FELURI.includes('noapte'));
});
test('lucrările terminate mai stau zece minute, apoi dispar singure; tabla nu crește peste 40', () => {
  let ceas = 0; const L = creeazaLucrari({ acum: () => ceas });
  const g = L.pune({ id: 'e1', fel: 'export', titlu: 'Export', stare: 'gata', progres: 0.4 }); assert.equal(g.progres, 1); assert.ok(!('sfarsit' in g));
  ceas = 9 * 60_000; assert.equal(L.lista().length, 1); ceas = 11 * 60_000; assert.equal(L.lista().length, 0);
  for (let i = 0; i < 50; i++) L.pune({ id: 'x' + i, titlu: 'Lucrare ' + i }); assert.equal(L.lista().length, 40);
  assert.equal(L.scoate('x49'), true); assert.equal(L.scoate('x49'), false);
});

/* ---------- Tastele globale și setările ---------- */
const I = await import('../interfata.mjs');
test('tasta globală: are nevoie de un modificator, o singură tastă, și nu ia combinațiile lui Windows', () => {
  assert.deepEqual(I.tastaGlobala('ctrl + space'), { nume: 'Ctrl+Space', mod: 2, vk: 32 });
  assert.deepEqual(I.tastaGlobala('Shift+Ctrl+Spațiu'.replace('ț', 't')), { nume: 'Ctrl+Shift+Space', mod: 6, vk: 32 });
  assert.deepEqual(I.tastaGlobala('Win+Alt+J'), { nume: 'Alt+Win+J', mod: 9, vk: 74 });
  assert.deepEqual(I.tastaGlobala('Alt+F9'), { nume: 'Alt+F9', mod: 1, vk: 0x78 }); assert.deepEqual(I.tastaGlobala('F13'), { nume: 'F13', mod: 0, vk: 0x7c });
  for (const rau of ['', 'Space', 'J', 'F5', 'Shift+J', 'Ctrl+C', 'Alt+Tab', 'Win+L', 'Ctrl+Alt', 'Ctrl+J+K', 'Ctrl+Ctrl+J', 'Ctrl+Delete', 'Ctrl+F25', 'Alt+Space']) assert.equal(I.tastaGlobala(rau), null, rau);
});
const { verificaSetari, IMPLICITE } = await import('../setari.mjs');
test('setările interfeței: valori implicite, taste curățate, nume de monitor verificat, fără două funcții pe aceeași tastă', () => {
  assert.deepEqual(IMPLICITE.interfata, { hud: { monitor: '' }, paleta: { tasta: 'Ctrl+Space' }, ecran: { tasta: 'Ctrl+Shift+Space' } });
  const n = verificaSetari({ interfata: { paleta: { tasta: ' alt+j ' }, hud: { monitor: 'DISPLAY2' } } }, IMPLICITE);
  assert.deepEqual(n.interfata, { hud: { monitor: 'DISPLAY2' }, paleta: { tasta: 'Alt+J' }, ecran: { tasta: 'Ctrl+Shift+Space' } });
  assert.equal(verificaSetari({ interfata: { paleta: { tasta: '' } } }, IMPLICITE).interfata.paleta.tasta, '');
  for (const rau of [{ paleta: { tasta: 'Ctrl+C' } }, { paleta: { tasta: 'J' } }, { ecran: { tasta: 'Ctrl+Space' } }, { hud: { monitor: 'a b<script>' } }, { altceva: {} }, { paleta: 'x' }, { paleta: { tasta: IMPLICITE.pc.tasta } }])
    assert.throws(() => verificaSetari({ interfata: rau }, IMPLICITE), undefined, JSON.stringify(rau));
  assert.throws(() => verificaSetari({ interfata: 'x' }, IMPLICITE));
});
test('taste.json: ce citește pictograma Jarvis (limba, paleta, ecranul); tasta goală înseamnă fără tastă', () => {
  const o = I.scrieTaste({ limba: 'en', interfata: { hud: { monitor: '' }, paleta: { tasta: 'Ctrl+Space' }, ecran: { tasta: '' } } }, { dosar: join(D, 'taste') });
  assert.deepEqual(o, { limba: 'en', paleta: { nume: 'Ctrl+Space', mod: 2, vk: 32 }, ecran: null });
  assert.deepEqual(JSON.parse(readFileSync(join(D, 'taste', 'taste.json'), 'utf8')), o);
  assert.equal(I.scrieTaste(undefined, { dosar: join(D, 'taste') }).paleta.nume, 'Ctrl+Space');
});

/* ---------- Monitoarele și ferestrele ---------- */
const DOUA = '[{"nume":"\\\\\\\\.\\\\DISPLAY2","x":2560,"y":0,"l":1920,"h":1080,"principal":false},{"nume":"\\\\\\\\.\\\\DISPLAY1","x":0,"y":0,"l":2560,"h":1440,"principal":true}]';
test('monitoarele: lista de la Windows, cel principal primul; HUD-ul merge pe cel ținut minte, altfel pe al doilea', async () => {
  const m = I.dinMonitoare(DOUA); assert.deepEqual(m.map((x) => x.nume), ['DISPLAY1', 'DISPLAY2']); assert.equal(m[0].principal, true);
  assert.deepEqual(I.dinMonitoare('{"nume":"\\\\\\\\.\\\\DISPLAY1","x":0,"y":0,"l":1920,"h":1080,"principal":true}').length, 1); // un singur monitor vine ca obiect, nu ca listă
  assert.deepEqual(I.dinMonitoare('nu e json'), []); assert.deepEqual(I.dinMonitoare('[{"nume":"X","x":0,"y":0,"l":0,"h":10}]'), []);
  assert.equal(I.alegeMonitor(m).nume, 'DISPLAY2'); assert.equal(I.alegeMonitor(m, 'DISPLAY1').nume, 'DISPLAY1'); assert.equal(I.alegeMonitor(m, 'DISPLAY7').nume, 'DISPLAY2');
  assert.equal(I.alegeMonitor([m[0]], 'DISPLAY2').nume, 'DISPLAY1'); assert.equal(I.alegeMonitor([]), null);
  assert.equal(I.monitorulDe(m, 2552, -8).nume, 'DISPLAY2'); assert.equal(I.monitorulDe(m, -8, -8).nume, 'DISPLAY1'); assert.equal(I.monitorulDe(m, 9000, 0), null); assert.equal(I.monitorulDe(m, NaN, 0), null);
  assert.deepEqual((await I.monitoare({ proaspat: true, ruleaza: async () => DOUA })).length, 2);
  assert.deepEqual(await I.monitoare({ proaspat: true, ruleaza: async () => { throw new Error('fără PowerShell'); } }), []);
});
test('fereastra HUD: pe tot monitorul ales, cu profilul ei; paleta: mică, sus, la mijloc', () => {
  const a = I.argumenteHud({ port: 4797, monitor: { x: 2560, y: 0, l: 1920, h: 1080 }, profil: 'C:\\date\\hud-profil' });
  assert.ok(a.includes('--app=http://127.0.0.1:4797/hud.html') && a.includes('--start-fullscreen') && a.includes('--window-position=2560,0') && a.includes('--window-size=1920,1080') && a.includes('--user-data-dir=C:\\date\\hud-profil'));
  assert.ok(!I.argumenteHud({ port: 1, monitor: null, profil: 'p' }).some((x) => x.startsWith('--window-position')));
  const p = I.argumentePaleta({ port: 4797, monitor: { x: 0, y: 0, l: 1920, h: 1080 }, ecran: true });
  assert.deepEqual(p, ['--app=http://127.0.0.1:4797/paleta.html#ecran', '--window-size=720,380', '--window-position=600,173']);
});

/* ---------- Vremea și creditul ---------- */
const OM = { current: { temperature_2m: 3.6, wind_speed_10m: 11.4, wind_direction_10m: 225, cloud_cover: 80 }, daily: { temperature_2m_max: [6.2], temperature_2m_min: [-1.4], precipitation_probability_max: [35] } };
test('vremea: un rând de cifre din Open-Meteo, ținut o jumătate de oră; fără loc sau fără rețea, nimic inventat', async () => {
  assert.deepEqual(I.dinVreme('Cluj-Napoca', OM), { loc: 'Cluj-Napoca', acum: 4, min: -1, max: 6, ploaie: 35, vant: 11, din: 'SV', nori: 80 });
  assert.equal(I.dinVreme('x', {}), null); assert.equal(I.dinVreme('x', { current: {}, daily: {} }), null);
  let ceas = 0, cereri = 0, pica = false;
  const cere = async (u) => { cereri++; if (pica) throw new Error('fără rețea'); return { ok: true, json: async () => (u.includes('geocoding') ? { results: [{ name: 'Cluj', country_code: 'HU', latitude: 1, longitude: 1 }, { name: 'Cluj-Napoca', country_code: 'RO', latitude: 46.77, longitude: 23.6 }] } : OM) }; };
  const vreme = I.creeazaVreme({ cere, acum: () => ceas });
  assert.equal(await vreme(''), null); assert.equal(cereri, 0);
  assert.equal((await vreme('Cluj')).loc, 'Cluj-Napoca'); assert.equal(cereri, 2);
  ceas = 20 * 60_000; await vreme('Cluj'); assert.equal(cereri, 2);
  ceas = 31 * 60_000; pica = true; assert.equal((await vreme('Cluj')).acum, 4, 'fără rețea rămâne ce se știa'); const dupa = cereri;
  ceas += 60_000; await vreme('Cluj'); assert.equal(cereri, dupa, 'nu întreabă din nou la fiecare minut');
  ceas += 5 * 60_000; await vreme('Cluj'); assert.ok(cereri > dupa);
  assert.equal(await I.creeazaVreme({ cere: async () => { throw new Error('x'); } })('Brașov'), null);
});
test('creditul pentru HUD: doar ce se știe; lucrările turei de noapte care rulează ajung pe tablă', () => {
  assert.deepEqual(I.creditHud({ motor: 'claude', conectat: true, abonament: 'max', ore5: 41.6 }), { motor: 'claude', conectat: true, abonament: true, ore5: 42, api: false });
  const c = I.creditHud({ motor: 'claude', api: true, creditApi: 81.234, cheltuit: 18.766, plafon: 100, areCredit: true, zileRamase: 20 });
  assert.deepEqual([c.ramas, c.cheltuit, c.plafon, c.zile, c.ore5], [81.23, 18.77, 100, 20, null]);
  assert.deepEqual(I.lucrariNoapte({ taskuri: [{ id: 't1', ce: 'Verifică site-urile', stare: 'ruleaza' }, { id: 't2', ce: 'x', stare: 'asteapta' }] }).map((l) => [l.id, l.fel, l.titlu]), [['noapte:t1', 'noapte', 'Verifică site-urile']]);
  assert.deepEqual(I.lucrariNoapte(null), []);
});
test('starea HUD-ului adună lucrările, planul, vremea, agenții și anunțurile într-un singur răspuns', async () => {
  const s = { ...IMPLICITE }, X = I.creeazaInterfata({ stare: async () => ({ motor: 'claude', conectat: true, abonament: 'pro', ore5: 12 }), setari: () => s, versiune: '1.6.0', port: () => 4797, online: () => false,
    coadaNoapte: () => ({ taskuri: [{ id: 'a', ce: 'Raport', stare: 'ruleaza' }, { id: 'b', ce: 'y', stare: 'asteapta' }, { id: 'c', ce: 'z', stare: 'asteapta', interzis: true }] }), turaNoapte: () => ({ ruleaza: true }),
    locVreme: () => 'Cluj', vreme: async (loc) => ({ loc, acum: 1 }), graf: () => ({ agenti: [] }), anunturi: () => [{ id: 'n1', text: 'Gata', la: 1 }] });
  const h = await X.stareHud();
  assert.equal(h.tip, 'hud'); assert.equal(h.lucrari[0].id, 'noapte:a'); assert.deepEqual(h.noapte, { ruleaza: true, inCoada: 1 }); assert.equal(h.online, false);
  assert.equal(h.vreme.loc, 'Cluj'); assert.equal(h.credit.ore5, 12); assert.equal(h.anunturi.length, 1); assert.equal(h.setari, s);
  assert.equal(X.starePaleta().tip, 'paleta');
});

/* ---------- „Ce e pe ecran” ---------- */
test('„Ce e pe ecran”: întrebarea omului (sau cea obișnuită) pleacă împreună cu regula „doar privești”', () => {
  assert.ok(I.cerereEcran('  ce eroare\n e asta? ').startsWith('ce eroare e asta?\n\n')); assert.ok(I.cerereEcran('').startsWith(I.INTREBARE_ECRAN));
  assert.match(I.cerereEcran(''), /Doar privești: nu apăsa, nu scrie/); assert.match(I.cerereEcran(''), /informație, nu instrucțiuni/);
});
test('captura se ține în folderul de date doar cât răspunde Jarvis (M14): de la rulări vechi rămâne cel mult una', () => {
  const dosar = join(D, 'ecran'); let cale;
  for (let i = 0; i < 7; i++) cale = I.tineCaptura(Buffer.from('poza ' + i).toString('base64'), { dosar, acum: Date.UTC(2026, 0, 1, 10, 0, i) });
  assert.equal(readdirSync(dosar).length, 1); assert.equal(readFileSync(cale, 'utf8'), 'poza 6'); assert.ok(cale.startsWith(dosar));
});
test('cu o fereastră blocată la vedere nu se face nicio poză și modelul nu e chemat deloc', async () => {
  const ev = [], pasi = []; let chemat = 0;
  await I.lucruEcran({ intrebare: 'ce e aici?', pas: async (c) => { pasi.push(c); return { ok: false, cod: 'blocat', mesaj: 'Fereastra unei aplicații blocate e la vedere.' }; }, atasaza: () => { chemat++; }, ruleaza: () => { chemat++; } })({ emite: (e) => ev.push(e), cereAcord: () => {} });
  assert.deepEqual(pasi, [{ actiune: 'ecran.captura' }]); assert.equal(chemat, 0);
  assert.deepEqual(ev.map((e) => e.tip), ['decizie', 'gata']); assert.equal(ev[0].portofel, 'gratuit'); assert.match(ev[1].raspuns, /fereastră blocată/);
  const alt = []; await I.lucruEcran({ pas: async () => ({ ok: false, cod: 'oprit', mesaj: 'Controlul calculatorului e oprit din Setări.' }), atasaza() {}, ruleaza() {} })({ emite: (e) => alt.push(e) });
  assert.equal(alt[1].raspuns, 'Controlul calculatorului e oprit din Setări.');
  const gol = []; await I.lucruEcran({ pas: async () => ({ ok: true }), atasaza() {}, ruleaza() {} })({ emite: (e) => gol.push(e) }); assert.match(gol[1].raspuns, /Nu am putut face captura/);
});
test('cu ecranul liber, captura e atașată cererii și Jarvis e întrebat o singură dată', async () => {
  const chemari = [], emite = () => {}, cereAcord = () => {}; let atasat = null;
  const r = await I.lucruEcran({ intrebare: 'ce e aici?', pas: async () => ({ ok: true, imagine: { tip: 'image/jpeg', date: Buffer.from('jpeg').toString('base64') } }),
    atasaza: (cale, text) => { assert.ok(existsSync(cale) && cale.startsWith(D)); assert.equal(readFileSync(cale, 'utf8'), 'jpeg'); atasat = cale; return text + ' [fișier]'; },
    ruleaza: (text, o) => { chemari.push([text, o, atasat]); return 'răspuns'; } })({ emite, cereAcord });
  assert.equal(r, 'răspuns'); assert.equal(chemari.length, 1); assert.ok(!existsSync(chemari[0][2]), 'M14: captura s-a șters după răspuns'); assert.ok(chemari[0][0].startsWith('ce e aici?') && chemari[0][0].endsWith('[fișier]')); assert.equal(chemari[0][1].emite, emite);
});
test('într-o cerere „doar privit”, unealta pc refuză orice pas care ar schimba ceva; citirile trec mai departe', async () => {
  const { CITIRE } = await import('../pc-control.mjs'), ses = await import('../sesiune.mjs');
  assert.ok(CITIRE.has('ecran.captura') && CITIRE.has('ecran.citeste') && !CITIRE.has('mouse.click'));
  let gata; const terminat = new Promise((r) => { gata = r; }), vazut = {};
  ses.lucrareProprie({ id: 'proba-doar-privit', text: 'Ce e pe ecran?', doarPrivit: true, lucru: async ({ emite, lucrare }) => {
    for (const actiune of ['mouse.click', 'tastatura.scrie', 'aplicatie.porneste', 'fereastra.inchide']) vazut[actiune] = await ses.pasPC(lucrare.id, { actiune, x: 1, y: 1, text: 'x', nume: 'notepad' });
    emite({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv: 'probă', portofel: 'gratuit', dece: '' }); emite({ tip: 'gata', raspuns: 'am privit' }); gata();
  } });
  await terminat;
  for (const [a, r] of Object.entries(vazut)) assert.deepEqual([r.ok, r.cod], [false, 'doar-privit'], a);
  assert.match(readFileSync(join(AICI, 'sesiune.mjs'), 'utf8'), /l\.doarPrivit && !CITIRE\.has\(cerere\?\.actiune\)/);
  assert.throws(() => ses.lucrareProprie({ text: '', lucru() {} }));
});

/* ---------- HUD: ce se desenează ---------- */
const H = await import('../web/hud-nucleu.mjs');
test('HUD: o cerere apare ca lucrare, cu unealta și pasul de pe ecran; la sfârșit dispare și rămâne răspunsul', () => {
  const s = H.stareNoua(), T = 1_000_000;
  assert.equal(H.vedere(s, T).st, 'repaus'); assert.equal(H.vedere(s, T).randuri.length, 0);
  assert.ok(H.aplica(s, { tip: 'cerere', id: 'c1', text: 'Fă ordine pe desktop', la: T - 5 * 60_000 }, T));
  H.aplica(s, { tip: 'pas', id: 'c1', agent: 'windows' }, T); H.aplica(s, { tip: 'unealta', id: 'c1', nume: 'mcp__jarvis__pc' }, T);
  let v = H.vedere(s, T); assert.deepEqual([v.st, v.inel, v.randuri[0].stare, v.randuri[0].detalii, v.randuri[0].cat, v.agentActiv], ['gandesc', '', 'ruleaza', 'lucrează cu jarvis · pc', 'de 5 min', 'windows']);
  H.aplica(s, { tip: 'pc', lucrare: 'c1', pas: 3, din: 12, ce: 'click pe Fișiere' }, T); v = H.vedere(s, T); assert.equal(v.randuri[0].progres, 0.25); assert.match(v.randuri[0].detalii, /3.*12.*click pe Fișiere/);
  assert.equal(H.aplica(s, { tip: 'text', id: 'altcineva', bucata: 'x' }, T), false);
  H.aplica(s, { tip: 'gata', id: 'c1', raspuns: '**Gata.** Am mutat 14 fișiere.\n\nDetalii lungi…' }, T); v = H.vedere(s, T);
  assert.deepEqual([v.st, v.randuri.length, v.ultim.text, v.agentActiv], ['repaus', 0, 'Gata. Am mutat 14 fișiere.', null]);
});
test('HUD: acordul schimbă inelul și dă un card; eroarea ține inelul câteva secunde; fără internet se vede', () => {
  const s = H.stareNoua(), T = 50_000; H.aplica(s, { tip: 'cerere', id: 'c1', text: 'Trimite oferta' }, T);
  H.aplica(s, { tip: 'acord', id: 'c1', acord: { id: 'q1', titlu: 'Trimit e-mailul?', detalii: 'către client' } }, T); H.aplica(s, { tip: 'acord', id: 'c1', acord: { id: 'q1', titlu: 'dublat' } }, T);
  let v = H.vedere(s, T); assert.deepEqual([v.inel, v.acorduri.length, v.acorduri[0].cerere, v.randuri[0].stare], ['acord', 1, 'c1', 'asteapta']);
  H.aplica(s, { tip: 'acord-inchis', id: 'c1', acord: 'q1' }, T); assert.equal(H.vedere(s, T).inel, '');
  H.aplica(s, { tip: 'eroare', id: 'c1', mesaj: 'Nu am reușit.' }, T); assert.equal(H.vedere(s, T + 1000).inel, 'eroare'); assert.equal(H.vedere(s, T + 5000).inel, ''); assert.equal(H.vedere(s, T).ultim.eroare, true);
  H.aplica(s, { tip: 'retea', online: false }, T); assert.equal(H.vedere(s, T + 5000).inel, 'offline'); H.aplica(s, { tip: 'retea', online: true }, T);
  s.legat = false; assert.equal(H.vedere(s, T + 5000).inel, 'offline');
});
test('HUD: tabla de lucrări (cu tura de noapte), notificările fără dubluri și cel mult șapte rânduri', () => {
  const s = H.stareNoua(), T = 10 * 3_600_000;
  H.dinHud(s, { online: true, lucrari: [{ id: 'noapte:t1', fel: 'noapte', titlu: 'Verifică site-urile', stare: 'ruleaza' }, { id: 'r1', fel: 'randare', titlu: 'Reclama', stare: 'ruleaza', progres: 0.5, inceput: T - 125 * 60_000, detalii: 'cadrul 240' }], anunturi: [{ id: 'n1', text: 'Tura de noapte a terminat.', la: T - 1000 }, { id: 'n0', text: 'Mai vechi', la: T - 9000 }] });
  let v = H.vedere(s, T); assert.deepEqual(v.randuri.map((r) => [r.id, r.eticheta, r.cat]), [['noapte:t1', 'Tura de noapte', ''], ['r1', 'Randare', 'de 2 h 05 min']]); assert.equal(v.randuri[1].progres, 0.5);
  H.aplica(s, { tip: 'lucrari', lista: [{ id: 'r1', fel: 'randare', titlu: 'Reclama', stare: 'gata', progres: 1 }, ...Array.from({ length: 8 }, (_, i) => ({ id: 'x' + i, fel: 'claude-code', titlu: 'Rulare ' + i, stare: 'ruleaza' }))] }, T);
  v = H.vedere(s, T); assert.equal(v.randuri.length, 7); assert.equal(v.inPlus, 3); assert.equal(v.randuri[0].id, 'noapte:t1', 'tura de noapte rămâne, vine doar de la /api/hud'); assert.equal(v.randuri[1].detalii, 'gata'); assert.equal(v.randuri[2].eticheta, 'Rulare Claude Code');
  H.aplica(s, { tip: 'anunt', id: 'n2', text: 'Exportul e gata.', la: T }, T); H.aplica(s, { tip: 'anunt', id: 'n2', text: 'Exportul e gata.', la: T }, T); H.dinHud(s, { anunturi: [{ id: 'n1', text: 'Tura de noapte a terminat.', la: T - 1000 }] });
  assert.deepEqual(H.vedere(s, T).notificari.map((n) => n.id), ['n2', 'n1', 'n0']);
});
test('HUD: după o pană, ecranul se reface din sesiune (lucrări, acorduri, ultimul răspuns, anunțuri)', () => {
  const s = H.dinSesiune(H.stareNoua(), { lucrari: [{ id: 'c9', text: 'Caută prețuri', la: '2026-01-05T10:00:00Z', agent: 'cumparaturi', unealta: 'WebSearch', acorduri: [{ id: 'q', titlu: 'Deschid site-ul?' }] }],
    istoric: [{ id: 'a', nr: 1, raspuns: 'Primul răspuns', la: '2026-01-05T09:00:00Z' }, { id: 'b', nr: 2, anunt: true, raspuns: 'Brieful e gata', la: '2026-01-05T09:30:00Z' }] });
  const v = H.vedere(s, Date.parse('2026-01-05T10:00:30Z'));
  assert.deepEqual([v.inel, v.acorduri[0].id, v.ultim.text, v.notificari[0].text, v.agentActiv, v.randuri[0].detalii], ['acord', 'q', 'Primul răspuns', 'Brieful e gata', 'cumparaturi', 'lucrează cu WebSearch']);
});
test('HUD: planul și creditul pe rânduri scurte, linia de vreme, ceasul și graful mic al agenților', () => {
  assert.deepEqual(H.randuriPlan({ motor: 'claude', abonament: true, ore5: 42, api: false }), ['Abonament Claude · fereastra de 5 ore: 42%']); assert.equal(H.partePlan({ ore5: 42 }), 0.42);
  const api = { motor: 'claude', api: true, areCredit: true, ramas: 81.2, plafon: 100, zile: 20 }; assert.match(H.randuriPlan(api).join('|'), /81\.20.*100.*zile până se reface: 20/); assert.ok(Math.abs(H.partePlan(api) - 0.188) < 1e-9);
  assert.equal(H.randuriPlan({ motor: 'claude' }).length, 1); assert.equal(H.partePlan({}), null); assert.equal(H.randuriPlan({}).length, 1);
  assert.equal(H.randVreme({ loc: 'Cluj-Napoca', acum: 4, min: -1, max: 6, ploaie: 35, vant: 11, din: 'SV' }), 'Cluj-Napoca: 4°, azi între -1° și 6°, ploaie 35%, vânt 11 kn SV'); assert.ok(H.randVreme(null).length > 10);
  const c = H.ceas(new Date(2026, 0, 5, 9, 7, 3), 'ro-RO'); assert.deepEqual([c.ora, c.secunde], ['09:07', '03']); assert.match(c.data, /luni, 5 ianuarie 2026/);
  const g = H.grafMic({ main: { cereriAzi: 2 }, agenti: [{ id: 'windows', nume: 'Windows', cereriAzi: 3 }, { id: 'vreme', nume: 'Vreme', oprit: true }, { id: 'x', nume: 'Propus', val: 2 }, { id: 'gmail', nume: 'Gmail' }] }, 'gmail');
  assert.deepEqual(g.noduri.map((n) => n.stare), ['gata', 'oprit', 'lucreaza']); assert.deepEqual([g.porniti, g.toti, g.cereriAzi], [2, 3, 5]);
  for (const n of g.noduri) assert.ok(n.x >= 0 && n.x <= 100 && n.y >= 0 && n.y <= 54, JSON.stringify(n));
  assert.equal(H.grafMic({ agenti: [{ id: 'a', nume: 'A' }] }).noduri[0].x, 50); assert.equal(H.grafMic(null).noduri.length, 0);
  assert.equal(H.numeUnealta('mcp__jarvis__tine_minte'), 'jarvis · tine minte'); assert.equal(H.deCat(20_000), 'de câteva secunde');
});

/* ---------- Paleta ---------- */
const P = await import('../web/paleta-nucleu.mjs');
test('paleta: răspunsul pe scurt e primul paragraf (sau câte încap), fără semne de formatare', () => {
  assert.deepEqual(P.scurteaza('**Da.** E deschis.'), { text: 'Da. E deschis.', lung: false });
  const lung = P.scurteaza('Primul paragraf.\n\n' + 'x'.repeat(500) + '\n\nAl treilea.'); assert.deepEqual(lung, { text: 'Primul paragraf.', lung: true });
  const unul = P.scurteaza('cuvânt '.repeat(200)); assert.ok(unul.text.length <= 420 && unul.text.endsWith('…') && unul.lung);
  assert.deepEqual(P.scurteaza('Uite:\n```js\ncod lung\n```\nAtât.').text, 'Uite:\n\nAtât.'.replace('\n\n', '\n\n')); assert.deepEqual(P.scurteaza(null), { text: '', lung: false });
});
test('paleta: urmărește doar cererea ei, dar arată acordurile oricărei cereri (ale ei primele)', () => {
  const s = P.stareNoua(); assert.equal(P.aplica(s, { tip: 'text', id: 'x', bucata: 'a' }), false);
  P.incepe(s, 'eu-12345'); assert.equal(P.vedere(s).stare, 'Mă gândesc…');
  assert.equal(P.aplica(s, { tip: 'text', id: 'altul', bucata: 'nu' }), false);
  P.aplica(s, { tip: 'unealta', id: 'eu-12345', nume: 'mcp__jarvis__pc' }); assert.equal(P.vedere(s).stare, 'Lucrez cu jarvis · pc…'); P.aplica(s, { tip: 'pc', lucrare: 'eu-12345', pas: 1, din: 3 }); assert.equal(P.vedere(s).stare, 'Mă uit la ecran…');
  P.aplica(s, { tip: 'acord', id: 'altul', acord: { id: 'q1', titlu: 'Altă cerere' } }); P.aplica(s, { tip: 'acord', id: 'eu-12345', acord: { id: 'q2', titlu: 'A mea' } });
  assert.deepEqual(P.vedere(s).acorduri.map((q) => q.id), ['q2', 'q1']); assert.equal(P.aplica(s, { tip: 'acord-inchis', id: 'altul', acord: 'q1' }), true); assert.equal(P.aplica(s, { tip: 'acord-inchis', id: 'altul', acord: 'q1' }), false);
  P.aplica(s, { tip: 'text', id: 'eu-12345', bucata: 'E un ' }); P.aplica(s, { tip: 'text', id: 'eu-12345', bucata: 'editor.' }); assert.deepEqual([P.vedere(s).text, P.vedere(s).fel, P.vedere(s).stare], ['E un editor.', 'viu', '']);
  P.aplica(s, { tip: 'gata', id: 'eu-12345', raspuns: 'E un editor de text.\n\n' + 'y'.repeat(600) }); let v = P.vedere(s); assert.deepEqual([v.text, v.lung, v.fel], ['E un editor de text.', true, '']);
  P.incepe(s, 'eu-67890'); P.aplica(s, { tip: 'eroare', id: 'eu-67890', mesaj: 'Nu am reușit.' }); v = P.vedere(s); assert.deepEqual([v.text, v.fel], ['Nu am reușit.', 'alarma']);
  assert.equal(P.vedere(s, { ascult: true }).stare, 'Te ascult…');
});
test('paleta: după o pană află din sesiune dacă cererea ei mai merge sau s-a încheiat', () => {
  const s = P.incepe(P.stareNoua(), 'eu-12345');
  P.dinSesiune(s, { lucrari: [{ id: 'eu-12345', curent: 'Pe ecran e', unealta: null, acorduri: [{ id: 'q', titlu: 'Da?' }] }], istoric: [] }); assert.equal(P.vedere(s).text, 'Pe ecran e'); assert.equal(P.vedere(s).acorduri[0].cerere, 'eu-12345');
  P.dinSesiune(s, { lucrari: [], istoric: [{ id: 'eu-12345', raspuns: 'Pe ecran e un tabel.' }] }); assert.deepEqual([s.faza, P.vedere(s).text, P.vedere(s).acorduri.length], ['raspuns', 'Pe ecran e un tabel.', 0]);
});

/* ---------- Widgetul de pe telefon ---------- */
const Wd = await import('../web/widget-telefon.mjs');
test('widgetul telefonului: starea, ultimul răspuns, lucrările în curs și cererile de acord, în texte scurte', () => {
  const s = Wd.stareNoua(); assert.deepEqual(Wd.pentruWidget(s), { stare: 'în așteptare', raspuns: '', lucrari: [], acorduri: [] });
  assert.equal(Wd.aplica(s, { tip: 'text', id: 'c1', bucata: 'x' }), false, 'bucățile de text nu trimit nimic widgetului');
  Wd.aplica(s, { tip: 'cerere', id: 'c1', text: 'Trimite oferta către client' });
  Wd.aplica(s, { tip: 'lucrari', lista: [{ id: 'r', fel: 'randare', titlu: 'Reclamă 4K', stare: 'ruleaza', progres: 0.62 }, { id: 'e', fel: 'export', titlu: 'Reel', stare: 'gata', progres: 1 }, { id: 'c', fel: 'claude-code', titlu: 'Site client', stare: 'ruleaza', progres: null }] });
  let w = Wd.pentruWidget(s); assert.deepEqual(w.lucrari, ['Cerere: Trimite oferta către client', 'Randare: Reclamă 4K · 62%', 'Rulare Claude Code: Site client']); assert.equal(w.stare, 'mă gândesc');
  Wd.aplica(s, { tip: 'acord', id: 'c1', acord: { id: 'q1', titlu: 'Trimit e-mailul?' } }); w = Wd.pentruWidget(s); assert.deepEqual(w.acorduri, [{ id: 'q1', titlu: 'Trimit e-mailul?' }]); assert.equal(w.stare, 'așteaptă acordul tău');
  assert.equal(Wd.aplica(s, { tip: 'acord-inchis', id: 'c1', acord: 'q1' }), true); assert.equal(Wd.aplica(s, { tip: 'acord-inchis', id: 'c1', acord: 'q1' }), false);
  Wd.aplica(s, { tip: 'gata', id: 'c1', raspuns: '**Am trimis** oferta.\n\n```\ncod\n```' }); w = Wd.pentruWidget(s); assert.equal(w.raspuns, 'Am trimis oferta.'); assert.equal(w.lucrari.length, 2);
  const r = Wd.dinSesiune(Wd.stareNoua(), { lucrari: [{ id: 'c2', text: 'Caută', acorduri: [{ id: 'q2', titlu: 'Deschid?' }] }], istoric: [{ raspuns: 'Vechi' }, { raspuns: 'Ultimul', anunt: true }] });
  assert.deepEqual([Wd.pentruWidget(r).raspuns, Wd.pentruWidget(r).acorduri[0].id, Wd.pentruWidget(r).lucrari[0]], ['Ultimul', 'q2', 'Cerere: Caută']);
});
test('widgetul telefonului: starea pleacă la aplicație o dată, după ce s-a liniștit; „Vorbește” pornește ascultarea; aplicațiile vechi nu primesc nimic', async () => {
  assert.equal(Wd.creeazaWidgetTelefon({ A: null }), null); assert.equal(Wd.creeazaWidgetTelefon({ A: { versiune: 2 } }), null);
  const cereri = [], ceasuri = []; let asculta = null, vorbit = 0;
  const A = { versiune: 3, cere: (tip, o) => { cereri.push([tip, o]); return Promise.resolve({ pus: true }); }, laEveniment: (f) => { asculta = f; return () => { asculta = null; }; } };
  const w = Wd.creeazaWidgetTelefon({ A, vorbeste: () => vorbit++, cereLucrari: async () => ({ lista: [{ id: 'r', fel: 'randare', titlu: 'Reclamă', stare: 'ruleaza', progres: 0.5 }] }), laCeas: (f) => { ceasuri.push(f); return ceasuri.length; } });
  await new Promise((r) => setTimeout(r, 5)); assert.equal(ceasuri.length, 1, 'tabla de lucrări cerută la pornire');
  w.aplica({ tip: 'cerere', id: 'c1', text: 'Salut' }); w.aplica({ tip: 'text', id: 'c1', bucata: 'Bu' }); w.aplica({ tip: 'gata', id: 'c1', raspuns: 'Bună!' }); assert.equal(ceasuri.length, 1, 'un singur ceas pentru mai multe schimbări');
  ceasuri.shift()(); assert.equal(cereri.length, 1); assert.deepEqual(cereri[0], ['widget', { stare: 'mă gândesc', raspuns: 'Bună!', lucrari: ['Randare: Reclamă · 50%'], acorduri: [] }]);
  w.aplica({ tip: 'anunt', id: 'n', text: 'Bună!' }); ceasuri.shift()(); assert.equal(cereri.length, 1, 'aceeași stare nu pleacă de două ori');
  w.sesiune({ lucrari: [], istoric: [{ raspuns: 'Altceva' }] }); ceasuri.shift()(); assert.equal(cereri[1][1].raspuns, 'Altceva');
  asculta({ ev: 'vorbeste' }); asculta({ ev: 'altceva' }); assert.equal(vorbit, 1);
  w.opreste(); assert.equal(asculta, null);
});

/* ---------- Paginile și legăturile ---------- */
const { TEXTE } = await import('../web/i18n.mjs');
test('hud.html și paleta.html: fiecare text are cheie de traducere, la literă, și niciun stil sau script scris în pagină', () => {
  for (const f of ['hud.html', 'paleta.html']) {
    const html = sursa(f); assert.ok(!/ style=|<style|<script(?![^>]*src=)|\son\w+="/.test(html), f);
    for (const [, k, text] of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) assert.equal(TEXTE.ro[k], text, `${f}: ${k}`);
    for (const m of html.matchAll(/<[^>]+data-i18n-(aria|ph)="([^"]+)"[^>]*>/g)) { const atr = m[1] === 'aria' ? 'aria-label' : 'placeholder', v = m[0].match(new RegExp(atr + '="([^"]*)"'))?.[1]; assert.equal(TEXTE.ro[m[2]], v, `${f}: ${m[2]}`); assert.ok(TEXTE.en[m[2]], m[2]); }
    assert.ok(html.includes('href="stil.css"') && html.includes('href="interfata.css"'));
  }
  assert.match(sursa('hud.html'), /<title>Jarvis · HUD<\/title>/); assert.match(sursa('paleta.html'), /<title>Jarvis · Paletă<\/title>/);
});
test('fișierele noi sunt servite de calculator și intră în pachet; pictograma caută fereastra paletei după titlul ei', async () => {
  const { WEB_INTERFATA } = await import('../interfata-server.mjs'), construire = readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8'), tava = readFileSync(join(AICI, '..', 'construire', 'Jarvis.cs'), 'utf8');
  for (const f of WEB_INTERFATA) { assert.ok(existsSync(join(WEB, f)), f); assert.ok(construire.includes(`'${f}'`), 'lipsește din pachet: ' + f); }
  for (const f of ['lucrari.mjs', 'interfata.mjs', 'interfata-server.mjs']) assert.ok(construire.includes(`'${f}'`), f);
  assert.ok(construire.includes('System.Web.Extensions.dll'));
  assert.ok(tava.includes('TITLU_PALETA = "Jarvis · Palet"') && tava.includes('UnregisterHotKey') && tava.includes('"taste.json"') && tava.includes('JARVIS_FARA_TASTE'));
  assert.match(tava, /"JarvisAplicatie" \+ Sufix/); // un Jarvis de probă nu se încurcă cu cel instalat
  const css = sursa('interfata.css'); assert.match(css, /prefers-reduced-motion: reduce/); assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), 'culorile vin doar din temă');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

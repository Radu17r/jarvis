// Echipa: agenții pe niveluri, moștenirea, alegerea celui mai potrivit, angajarea din catalog, calendarul ca o singură capacitate,
// căutarea care duce un om nou la ce caută și produsul public fără nimic personal. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-echipa-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true, siteuri: [] }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..');
const teste = [], test = (n, f) => teste.push([n, f]);

const M = await import('../web/module.mjs');
const A = await import('../agenti.mjs');
const { alegeInEchipa, ruteaza } = await import('../web/router.mjs');

/* ---------- Agenții din catalog ---------- */
test('catalogul: un agent pornește doar dacă e angajat; Calendarul face parte din Jarvis; un agent vine cu cei de care are nevoie', () => {
  const cal = M.MODULE.find((m) => m.id === 'calendar'); assert.ok(cal.nucleu); assert.equal(M.pornit('calendar', { calendar: false }), true, 'nucleul nu se oprește');
  assert.equal(M.pornit('aerliber', {}), false, 'Ieșirile în aer liber nu vin de la sine'); assert.equal(M.pornit('aerliber', { aerliber: true }), false, 'fără Jurnal nu merge'); assert.equal(M.pornit('aerliber', { aerliber: true, jurnal: true }), true);
  for (const id of ['clienti', 'ore', 'jurnal', 'card', 'randari', 'atelier']) assert.equal(M.MODULE.find((m) => m.id === id).implicit, false, id + ': un om nou nu îl are din prima');
  assert.deepEqual(M.MODULE.find((m) => m.id === 'aerliber').depinde, ['jurnal']); assert.deepEqual(M.MODULE.find((m) => m.id === 'ore').depinde, ['clienti']);
  // Funcțiile de domeniu nu au foile lor: deschid aceleași foi (calendarul, locurile, jurnalul), doar pe partea lor.
  const aer = M.MODULE.find((m) => m.id === 'aerliber'); assert.deepEqual(aer.foloseste, ['calendar', 'vreme', 'jurnal']);
  assert.deepEqual(aer.pagini.find((p) => p.id === 'calendar'), { id: 'calendar', foaie: 'atelier', fila: 'programate', sablon: 'aerliber' });
  for (const m of M.MODULE) for (const p of m.pagini ?? []) assert.ok(['teren', 'atelier', 'media', 'flux', 'noaptea', 'clienti', 'gust'].includes(p.foaie), m.id + '/' + p.id);
});

/* ---------- Ierarhia ---------- */
const baza = [
  { id: 'gmail', nume: 'Gmail', descriere: 'Contul personal.', chei: ['gmail'], val: 1, unelte: ['citeste', 'trimite', 'sterge'] },
  { id: 'yahoo', nume: 'Yahoo', descriere: 'Contul vechi.', chei: ['yahoo'], val: 1 },
  { id: 'premiere', nume: 'Montaj', descriere: 'Proiecte video.', chei: ['montaj'], val: 1, doarAbonament: true },
  { id: 'windows', nume: 'Windows', descriere: 'Calculatorul.', chei: ['calculatorul', 'windows'], val: 1 },
  { id: 'vreme', nume: 'Vreme', descriere: 'Vremea.', chei: ['vremea', 'vreme'], val: 1 },
];
const clienti = { clienti: [{ nume: 'Client Unu', proiecte: [{ titlu: 'Reel vara' }, { titlu: 'Vechi', incheiat: true }] }] };
const L = A.rezolva(A.echipa({ baza, stareModule: { aerliber: true, jurnal: true }, clienti }));
const id = (x) => L.find((a) => a.id === x);
test('nivelurile: Mail → fiecare cont → triere, răspunsuri, facturi, newslettere; Video → Montaj → client → proiect; grupele apar doar cu copii', () => {
  assert.equal(id('gmail').parinte, 'mail'); assert.equal(id('mail').fel, 'grup');
  for (const r of ['triere', 'raspunsuri', 'facturi', 'newslettere']) { assert.equal(id('gmail-' + r).parinte, 'gmail'); assert.equal(id('yahoo-' + r).parinte, 'yahoo'); }
  assert.equal(id('premiere-client-unu').parinte, 'premiere'); assert.equal(id('premiere-client-unu-reel-vara').parinte, 'premiere-client-unu');
  assert.ok(!id('premiere-client-unu-vechi'), 'proiectele încheiate nu mai au agent'); assert.ok(!id('retele'), 'grupa fără copii nu apare');
  assert.equal(id('vreme').parinte, null, 'Vremea stă sus, la „Zi cu zi”'); assert.equal(id('mod-calendar').parinte, null); assert.equal(id('mod-aerliber').parinte, null);
  assert.ok(id('mod-jurnal'), 'Jurnalul vine cu Ieșirile în aer liber'); assert.equal(id('mail').copii, 2); assert.equal(id('gmail').copii, 4);
});
test('moștenirea: copilul lucrează prin părinte, cu uneltele cel mult ale lui, acordurile cele mai stricte și rolul adăugat; oprirea coboară', () => {
  const f = id('gmail-facturi'); assert.equal(f.executant, 'gmail'); assert.deepEqual(f.unelte, ['citeste', 'trimite', 'sterge']); assert.equal(f.nivel, 2);
  const p = id('premiere-client-unu-reel-vara'); assert.equal(p.executant, 'premiere'); assert.equal(p.doarAbonament, true, 'regula strictă a părintelui rămâne');
  assert.equal(p.roluri.length, 2); assert.match(p.roluri[0], /Client Unu/); assert.match(p.roluri[1], /Reel vara/);
  const opriti = A.rezolva(A.echipa({ baza: baza.map((a) => (a.id === 'gmail' ? { ...a, oprit: true } : a)) }));
  assert.equal(opriti.find((a) => a.id === 'gmail-triere').oprit, true); assert.equal(opriti.find((a) => a.id === 'yahoo-triere').oprit, false);
  // Un copil cu unelte proprii primește doar ce are și părintele.
  const ing = A.rezolva(A.echipa({ baza: [...baza, { id: 'gmail-x', nume: 'X', parinte: 'gmail', fel: 'rol', unelte: ['citeste', 'plateste'] }] }));
  assert.deepEqual(ing.find((a) => a.id === 'gmail-x').unelte, ['citeste']);
});
test('alegerea: cel mai adânc agent sigur; la egalitate rămâne la părinte sau întreabă într-o frază', () => {
  const act = L.filter((a) => !a.oprit && a.fel !== 'functie');
  assert.equal(alegeInEchipa('verifica facturile din gmail', act).agent?.id, 'gmail-facturi');
  assert.equal(alegeInEchipa('raspunde la mail de pe yahoo', act).agent?.id, 'yahoo-raspunsuri');
  assert.equal(alegeInEchipa('fa montaj pentru client unu', act).agent?.id, 'premiere-client-unu');
  assert.equal(alegeInEchipa('montaj la reel vara pentru client unu', act).agent?.id, 'premiere-client-unu-reel-vara');
  assert.deepEqual(alegeInEchipa('citeste mailurile', act).intreaba, ['Gmail', 'Yahoo'], 'două conturi: întreabă care');
  assert.equal(alegeInEchipa('cum e vremea', act).agent?.id, 'vreme'); assert.equal(alegeInEchipa('salut', act).agent, null);
  assert.equal(ruteaza('Pentru Vreme: e frumos mâine?', { agenti: act }).agent, 'vreme', '„Vorbește cu …” din Echipa');
  assert.equal(ruteaza('citeste mailurile', { agenti: act }).intreabaPe?.length, 2);
});

/* ---------- Schimbările din Echipa ---------- */
test('Echipa: adaugă un sub-agent, îl scoate (datele rămân), îl aduce înapoi; angajează din catalog cu ce îi trebuie; nucleul nu se scoate', async () => {
  const G = await import('../graf.mjs'), C = () => JSON.parse(readFileSync(join(D, 'config.json'), 'utf8'));
  const sus = G.grafAgenti().agenti.find((a) => a.fel === 'agent'); assert.ok(sus, 'există agenți de bază');
  const r = G.schimbaEchipa('adauga', { parinte: sus.id, nume: 'Facturi lunare', descriere: 'Facturile de la utilități.', chei: 'utilitati, curent' });
  assert.equal(r.adaugat.nume, 'Facturi lunare'); const nou = r.agenti.find((a) => a.id === r.adaugat.id); assert.equal(nou.parinte, sus.id); assert.equal(nou.fel, 'rol');
  assert.throws(() => G.schimbaEchipa('adauga', { parinte: sus.id, nume: 'Facturi lunare' }), /Există deja/); assert.throws(() => G.schimbaEchipa('adauga', { parinte: sus.id, nume: ' ' }), /numele/);
  G.schimbaEchipa('scoate', { id: sus.id }); assert.ok(!G.grafAgenti().agenti.some((a) => a.id === sus.id || a.parinte === sus.id), 'cu tot cu sub-agenți');
  assert.ok(C().agentiScosi.includes(sus.id)); assert.ok(G.schimbaEchipa('catalog').catalog.scosi.some((x) => x.id === sus.id));
  G.schimbaEchipa('reia', { id: sus.id }); assert.ok(G.grafAgenti().agenti.some((a) => a.id === r.adaugat.id), 'revine cu sub-agentul lui');
  assert.ok(G.schimbaEchipa('catalog').catalog.liberi.some((x) => x.modul === 'aerliber'));
  G.schimbaEchipa('angajeaza', { modul: 'aerliber' }); const st = C().setari.module; assert.equal(st.aerliber, true); assert.equal(st.jurnal, true, 'vine și Jurnalul');
  assert.ok(G.grafAgenti().agenti.some((a) => a.id === 'mod-aerliber')); assert.ok(!G.schimbaEchipa('catalog').catalog.liberi.some((x) => x.modul === 'aerliber'));
  assert.throws(() => G.schimbaEchipa('scoate', { id: 'mod-calendar' }), /face parte din Jarvis/);
  G.schimbaEchipa('scoate', { id: 'mod-jurnal' }); assert.equal(C().setari.module.jurnal, false); assert.equal(C().setari.module.aerliber, false, 'cine depinde de el pleacă odată cu el');
  assert.throws(() => G.schimbaEchipa('angajeaza', { modul: 'calendar' }), /Nu cunosc/); assert.throws(() => G.schimbaEchipa('nimic'), /Nu știu/);
});
test('propunerile: din conversații, cuvinte de zi cu zi spuse de cel puțin două ori; doar pentru agenți încă neangajați', async () => {
  const G = await import('../graf.mjs');
  assert.deepEqual(G.propuneri(['pornește cronometrul', 'câte ore lucrate am azi', 'salut']), ['ore']);
  assert.deepEqual(G.propuneri(['salut', 'ce faci']), []);
  assert.ok(G.propuneri(['o drumeție la munte sâmbătă', 'vreau pe munte duminică']).includes('aerliber'));
});

/* ---------- Calendarul: o singură capacitate, cu șabloane ---------- */
test('calendarul: „sâmbătă la 7, drumeție la munte” e un eveniment cu data; șablonul ieșirilor pune vremea și locul; trecutul nu se programează', async () => {
  const { dinFrazaOData } = await import('../programate.mjs'), { termen } = await import('../promisiuni.mjs');
  const acum = new Date(2026, 11, 16, 12, 0).getTime(); // miercuri
  const r = dinFrazaOData('programează sâmbătă la 7 o drumeție la munte', termen, acum); assert.equal(r.declansator.fel, 'data');
  const la = new Date(r.declansator.la); assert.equal(la.getDay(), 6); assert.equal(la.getHours(), 7); assert.match(r.rest, /^sâmbătă/);
  assert.equal(new Date(dinFrazaOData('mâine la 6 seara întâlnire cu contabilul', termen, acum).declansator.la).getHours(), 18);
  assert.equal(new Date(dinFrazaOData('poimâine sun la bancă', termen, acum).declansator.la).getHours(), 9, 'fără oră: dimineața la 9');
  assert.equal(dinFrazaOData('ce faci', termen, acum), null);
  const { _test } = await import('../atelier-server.mjs');
  assert.equal(_test.sablonDin('sâmbătă o drumeție la munte'), 'aerliber'); assert.equal(_test.sablonDin('sâmbătă la pescuit'), 'aerliber'); assert.equal(_test.sablonDin('ședință cu echipa'), null);
  assert.deepEqual(_test.locDin('sâmbătă pe la 7 la Lacul Mare'), { loc: 'Lacul Mare', nume: 'Lacul Mare' }); assert.equal(_test.locDin('mâine la 9 la dentist'), null);
});

/* ---------- Căutarea ---------- */
test('căutarea: cele 15 lucruri pe care le caută un om nou ajung la locul lor din prima', async () => {
  const { potrivire } = await import('../web/cauta.mjs'); await import('../web/texte-locuri.mjs'); const { t } = await import('../web/i18n.mjs');
  const tinte = ['voce', 'limba', 'aspect', 'telefon', 'conturi', 'buget', 'confidentialitate', 'notificari', 'memento', 'cronometru', 'opreste', 'activitate', 'noaptea', 'angajeaza', 'conversatii', 'raport', 'vreme', 'tur'].map((x) => ({ id: x, titlu: t('cauta.t.' + x), cuvinte: t('cauta.s.' + x) }));
  const prima = (q) => tinte.map((x) => ({ ...x, s: potrivire(q, x) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s)[0]?.id;
  const OBIECTIVE = { 'schimb vocea': 'voce', 'pun un memento': 'memento', 'văd cât am cheltuit': 'buget', 'adaug un cont de mail': 'conturi', 'pornesc cronometrul pe un proiect': 'cronometru',
    'leg telefonul': 'telefon', 'opresc tot': 'opreste', 'ce a făcut noaptea': 'noaptea', 'angajez un agent nou': 'angajeaza', 'schimb limba în engleză': 'limba',
    'conversațiile vechi': 'conversatii', 'programez o întâlnire': 'memento', 'raportul săptămânii': 'raport', 'șterg istoricul': 'confidentialitate', 'text mai mare': 'aspect' };
  for (const [q, asteptat] of Object.entries(OBIECTIVE)) assert.equal(prima(q), asteptat, q);
  assert.equal(potrivire('xyzw', tinte[0]), 0);
});

/* ---------- Produsul public ---------- */
test('pachetul public nu are nimic personal: niciun nume, client, loc sau telefon din lista „interzis” (construire/local.json)', () => {
  const f = join(AICI, '..', 'construire', 'local.json'); if (!existsSync(f)) return console.log('        (fără local.json: sar peste)');
  const interzis = new RegExp((JSON.parse(readFileSync(f, 'utf8')).interzis ?? []).join('|'), 'i'); if (!interzis.source || interzis.source === '(?:)') return;
  const gasite = [], umbla = (d) => { for (const x of readdirSync(d)) { const p = join(d, x); if (['node_modules', 'test', 'motoare', 'voce', 'local'].includes(x)) continue; if (statSync(p).isDirectory()) umbla(p); else if (/\.(mjs|js|html|css|json|py)$/.test(x) && x !== 'package-lock.json') { const m = readFileSync(p, 'utf8').match(interzis); if (m) gasite.push(p.slice(AICI.length) + ': ' + m[0]); } } };
  umbla(AICI); assert.deepEqual(gasite, []);
  // Catalogul și textele agenților: cuvinte de zi cu zi, fără jargon de meserie.
  const texte = readFileSync(join(AICI, 'web', 'texte-locuri.mjs'), 'utf8').split('\n  en: {')[0]; // textele românești for (const j of [/\bpontaj\b/i, /\bmontaje\b/i, /\bmedia\b/, /\brandare\b/i, /\bmodul(e|ul)?\b/i, /\bplugin/i]) assert.doesNotMatch(texte.replace(/'cauta\.s\.[\w]+': '[^']*'/g, ''), j, String(j));
});

let picate = 0;
for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { picate++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 6).join('\n        ')); } }
rmSync(D, { recursive: true, force: true });
console.log(`\n${teste.length - picate} din ${teste.length} teste trecute.`); if (picate) process.exitCode = 1;

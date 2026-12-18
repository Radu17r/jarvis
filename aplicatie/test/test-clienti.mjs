// Clienții: evidența (contact, proiecte, ofertă, contract, runde, facturi), amintirile, importul din tabel, întrebările cu voce, ciornele și foaia. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-clienti-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; // Clienții se angajează din catalog; aici sunt toți angajați
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (f) => readFileSync(join(AICI, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const K = await import('../clienti.mjs'), S = await import('../evidenta-server.mjs');
const ACUM = new Date(2026, 2, 16, 10, 0).getTime(), peste = (zile, ora = 10) => new Date(2026, 2, 16 + zile, ora, 0).getTime(), opt = { acum: ACUM };
const gol = () => rmSync(K.FISIER, { force: true });
/** Un client de probă cu un proiect; întoarce id-urile. */
function unClient(nume = 'Studio Exemplu', proiect = 'Clip de prezentare') {
  const c = K.schimba('client-pune', { nume, persoana: 'Maria', email: 'maria@example.com' }, opt), p = K.schimba('proiect-pune', { client: c.id, titlu: proiect, ofertaSuma: '2.500', ofertaData: '2026-03-01', ofertaStare: 'trimisa' }, opt);
  return { c: c.id, p: p.id };
}

test('datele și sumele se citesc cum le scrie omul: 15.03.2026, 2.500,50 lei, 1,200.00 EUR', () => {
  assert.equal(K.citesteData('2026-03-05'), '2026-03-05'); assert.equal(K.citesteData('5.3.2026'), '2026-03-05'); assert.equal(K.citesteData('05/03/2026'), '2026-03-05');
  for (const rau of ['31.02.2026', 'mâine', '', '2026-13-01']) assert.equal(K.citesteData(rau), '', rau);
  assert.deepEqual(K.citesteSuma('2.500,50 lei'), { suma: 2500.5, moneda: 'RON' }); assert.deepEqual(K.citesteSuma('1,200.00 EUR'), { suma: 1200, moneda: 'EUR' }); assert.deepEqual(K.citesteSuma('2.500'), { suma: 2500, moneda: 'RON' });
  assert.deepEqual(K.citesteSuma('300'), { suma: 300, moneda: 'RON' }); assert.deepEqual(K.citesteSuma('12,5', 'EUR'), { suma: 12.5, moneda: 'EUR' }); assert.deepEqual(K.citesteSuma('$40'), { suma: 40, moneda: 'USD' }); assert.deepEqual(K.citesteSuma('1,200'), { suma: 1200, moneda: 'RON' });
  assert.equal(K.citesteSuma('mult'), null); assert.equal(K.citesteSuma(''), null);
});

test('un client are contact, proiecte cu ofertă (sumă, dată, stare) și contractul doar ca o cale; numele nu se dublează', () => {
  gol(); const { c, p } = unClient();
  assert.throws(() => K.schimba('client-pune', { nume: 'studio exemplu' }, opt), /Ai deja un client/); assert.throws(() => K.schimba('client-pune', { nume: '  ' }, opt), /numele clientului/);
  assert.throws(() => K.schimba('proiect-pune', { client: c, titlu: 'clip de prezentare' }, opt), /are deja proiectul/);
  K.schimba('proiect-pune', { client: c, id: p, titlu: 'Clip de prezentare', contract: 'D:\\Acte\\contract-exemplu.pdf', ofertaStare: 'acceptata' }, opt);
  const pg = K.pagina(opt), cl = pg.clienti[0], pr = cl.proiecte[0];
  assert.equal(cl.contact.persoana, 'Maria'); assert.deepEqual(pr.oferta, { suma: 2500, moneda: 'RON', data: '2026-03-01', stare: 'acceptata' }); assert.equal(pr.contract, 'D:\\Acte\\contract-exemplu.pdf');
  assert.throws(() => K.schimba('proiect-pune', { client: c, id: p, titlu: 'Clip de prezentare', ofertaStare: 'semnata' }, opt), /Starea ofertei/);
  assert.throws(() => K.schimba('proiect-pune', { client: c, id: p, titlu: 'Clip de prezentare', ofertaData: 'ieri' }, opt), /Data ofertei/);
  // De pe telefon: calea contractului nu pleacă de pe calculator și nu se poate pune de acolo.
  const tel = K.pagina({ acum: ACUM, pePC: false }).clienti[0].proiecte[0]; assert.equal(tel.contract, ''); assert.equal(tel.areContract, true);
  assert.throws(() => K.schimba('proiect-pune', { client: c, id: p, titlu: 'Clip de prezentare', contract: 'x' }, { acum: ACUM, pePC: false }), /doar de pe calculator/);
  // Contractul nu e citit, copiat sau trimis: modulul nu are rețea și nu pornește programe; fișierul lui de date e doar clienti.json.
  const cod = sursa('clienti.mjs'); assert.doesNotMatch(cod, /fetch\(|node:https?|node:net|node:child_process|node:dgram/); assert.equal(JSON.parse(readFileSync(K.FISIER, 'utf8')).clienti[0].proiecte[0].contract, 'D:\\Acte\\contract-exemplu.pdf');
  K.schimba('proiect-sterge', { client: c, id: p }, opt); K.schimba('client-sterge', { id: c }, opt); assert.equal(K.pagina(opt).clienti.length, 0);
  assert.throws(() => K.schimba('client-sterge', { id: c }, opt), /Nu găsesc clientul/); assert.throws(() => K.schimba('orice', {}, opt), /necunoscută/);
});

test('rundele de revizie: trei incluse, a patra doar motivat, apoi niciuna; ultima se poate anula', () => {
  gol(); const { c, p } = unClient(), r = () => K.pagina(opt).clienti[0].proiecte[0].runde, o = { client: c, proiect: p };
  assert.deepEqual({ ...r(), istoric: 0 }, { incluse: 3, total: 3, folosite: 0, ramase: 3, extra: false, motiv: '', istoric: 0 });
  for (let i = 0; i < 3; i++) K.schimba('runda', { ...o, fel: 'foloseste', nota: 'runda ' + (i + 1) }, opt);
  assert.equal(r().ramase, 0); assert.equal(r().istoric.length, 3); assert.equal(r().istoric[0].la, '2026-03-16');
  assert.throws(() => K.schimba('runda', { ...o, fel: 'foloseste' }, opt), /doar motivat/);
  assert.throws(() => K.schimba('runda', { ...o, fel: 'extra', motiv: '  ' }, opt), /scrie motivul/);
  K.schimba('runda', { ...o, fel: 'extra', motiv: 'clientul a schimbat sloganul după aprobare' }, opt);
  assert.deepEqual([r().total, r().ramase, r().extra, r().motiv], [4, 1, true, 'clientul a schimbat sloganul după aprobare']);
  assert.throws(() => K.schimba('runda', { ...o, fel: 'extra', motiv: 'încă una' }, opt), /dată deja/);
  K.schimba('runda', { ...o, fel: 'foloseste' }, opt); assert.equal(r().ramase, 0); assert.throws(() => K.schimba('runda', { ...o, fel: 'foloseste' }, opt), /nu mai are runde/);
  K.schimba('runda', { ...o, fel: 'anuleaza' }, opt); assert.deepEqual([r().folosite, r().ramase, r().extra], [3, 1, true]);
  K.schimba('runda', { ...o, fel: 'anuleaza' }, opt); assert.deepEqual([r().folosite, r().total, r().extra], [3, 3, false], 'runda în plus nefolosită se retrage prima');
  assert.equal(K.RUNDE_INCLUSE, 3);
});

test('facturile: număr, sumă, scadență, încasată sau nu; restanța și totalul de încasat se socotesc singure', () => {
  gol(); const { c, p } = unClient();
  const f1 = K.schimba('factura-pune', { client: c, proiect: p, numar: 'EX-001', suma: '2.500', scadenta: '10.03.2026' }, opt), f2 = K.schimba('factura-pune', { client: c, numar: 'EX-002', suma: '400', moneda: 'EUR', scadenta: '2026-03-30' }, opt);
  assert.throws(() => K.schimba('factura-pune', { client: c, numar: 'ex-001', suma: '1' }, opt), /trecută deja/); assert.throws(() => K.schimba('factura-pune', { client: c, numar: 'EX-003', suma: 'mult' }, opt), /suma cu cifre/); assert.throws(() => K.schimba('factura-pune', { client: c, suma: '5' }, opt), /numărul facturii/);
  let pg = K.pagina(opt); const [a, b] = pg.clienti[0].facturi;
  assert.deepEqual([a.restanta, a.zile, b.restanta, b.zile], [true, 6, false, -14]); assert.deepEqual(pg.neincasate, [{ moneda: 'RON', suma: 2500, cate: 1 }, { moneda: 'EUR', suma: 400, cate: 1 }]); assert.equal(pg.restante, 1);
  assert.deepEqual(K.neincasate(ACUM).map((f) => [f.numar, f.client, f.proiectTitlu]), [['EX-001', 'Studio Exemplu', 'Clip de prezentare'], ['EX-002', 'Studio Exemplu', '']]);
  K.schimba('factura-pune', { client: c, id: f1.id, platita: true }, opt); pg = K.pagina(opt);
  assert.deepEqual([pg.clienti[0].facturi[0].platita, pg.clienti[0].facturi[0].platitaLa, pg.restante], [true, '2026-03-16', 0]); assert.deepEqual(pg.neincasate, [{ moneda: 'EUR', suma: 400, cate: 1 }]);
  K.schimba('factura-pune', { client: c, id: f1.id, platita: false }, opt); assert.equal(K.pagina(opt).clienti[0].facturi[0].platitaLa, '');
  K.schimba('factura-sterge', { client: c, id: f2.id }, opt); assert.equal(K.pagina(opt).clienti[0].facturi.length, 1);
  K.schimba('proiect-sterge', { client: c, id: p }, opt); assert.equal(K.pagina(opt).clienti[0].facturi[0].proiect, null, 'factura rămâne la client când proiectul e șters');
});

test('ce e de făcut: facturi restante și scadente, următoarea acțiune, mementouri, oferte fără răspuns; fiecare se anunță o singură dată', () => {
  gol(); const { c, p } = unClient();
  K.schimba('factura-pune', { client: c, proiect: p, numar: 'EX-001', suma: '2500', scadenta: '2026-03-10' }, opt); K.schimba('factura-pune', { client: c, numar: 'EX-002', suma: '400', moneda: 'EUR', scadenta: '2026-03-18' }, opt); K.schimba('factura-pune', { client: c, numar: 'EX-003', suma: '90', scadenta: '2026-04-20' }, opt);
  K.schimba('actiune', { client: c, text: 'Sun pentru feedback', data: '2026-03-16' }, opt); const m = K.schimba('memento-pune', { client: c, text: 'Trimit varianta a doua', data: '2026-03-14' }, opt); K.schimba('memento-pune', { client: c, text: 'Peste o lună', data: '2026-04-16' }, opt);
  assert.throws(() => K.schimba('memento-pune', { client: c, text: 'fără dată' }, opt), /un text și de o dată/);
  const l = K.deAmintit(ACUM); assert.deepEqual(l.map((x) => [x.fel, x.urgent, x.zile]), [['factura-restanta', true, 6], ['factura-scadenta', false, 2], ['actiune', true, 0], ['memento', true, 2], ['oferta', true, 15]]);
  assert.equal(K.textAmintire(l[0]), 'Factura EX-001 (Studio Exemplu), 2.500 RON, e restantă de 6 zile.'); assert.equal(K.textAmintire(l[1]), 'Factura EX-002 (Studio Exemplu), 400 EUR, e scadentă peste 2 zile.');
  assert.match(K.textAmintire(l[2]), /^Studio Exemplu: Sun pentru feedback \(azi\)\.$/); assert.match(K.textAmintire(l[4]), /Oferta pentru Clip de prezentare \(Studio Exemplu\) e trimisă de 15 zile și nu are răspuns\./);
  // Ceasul: un singur mesaj cu tot ce e nou, doar ziua; a doua oară tace; după o săptămână de restanță mai amintește o dată.
  const spuse = [], anunta = (t, extra) => spuse.push([t, extra]);
  assert.equal(S.verificaAmintiri({ anunta, acum: new Date(2026, 2, 16, 3, 0).getTime() }), null, 'noaptea nu sună'); assert.equal(spuse.length, 0);
  const text = S.verificaAmintiri({ anunta, acum: ACUM }); assert.match(text, /^Clienți: Factura EX-001/); assert.match(text, /EX-002/); assert.match(text, /Sun pentru feedback/); assert.deepEqual(spuse[0][1], { panou: 'clienti' });
  assert.equal(S.verificaAmintiri({ anunta, acum: ACUM + 3600_000 }), null); assert.equal(spuse.length, 1);
  assert.match(S.verificaAmintiri({ anunta, acum: peste(2) }), /^Clienți: Factura EX-001 \(Studio Exemplu\), 2\.500 RON, e restantă de 8 zile\. Factura EX-002 \(Studio Exemplu\), 400 EUR, e scadentă azi\.$/);
  assert.match(S.verificaAmintiri({ anunta, acum: peste(3) }), /EX-002.*restantă de ieri/); assert.equal(S.verificaAmintiri({ anunta, acum: peste(4) }), null);
  assert.match(S.verificaAmintiri({ anunta, acum: peste(8) }), /EX-001.*restantă de 14 zile/);
  // Ce s-a rezolvat nu mai apare.
  K.schimba('memento-pune', { client: c, id: m.id, gata: true }, opt); K.schimba('actiune', { client: c, text: '' }, opt); K.schimba('proiect-pune', { client: c, id: p, titlu: 'Clip de prezentare', ofertaStare: 'acceptata' }, opt);
  assert.deepEqual(K.deAmintit(ACUM).map((x) => x.fel), ['factura-restanta', 'factura-scadenta']);
});

test('briefingul de dimineață are secțiunea Clienți, cu ce e scadent, și o spune pe scurt', async () => {
  const sec = S.sectiuniBrief(ACUM); assert.equal(sec.length, 1); assert.equal(sec[0].titlu, 'Clienți'); assert.match(sec[0].linii[0], /^- Factura EX-001/); assert.equal(sec[0].scurt, 'La clienți ai un lucru pentru azi.');
  const { compune } = await import('../brief.mjs'), b = compune({ zi: '2026-03-16', sectiuni: sec });
  assert.match(b.text, /\n## Clienți\n- Factura EX-001 \(Studio Exemplu\), 2\.500 RON, e restantă de 6 zile\.\n/); assert.match(b.scurt, /La clienți ai un lucru pentru azi\./);
  assert.doesNotMatch(compune({ zi: '2026-03-16' }).text, /Clienți/); gol(); assert.deepEqual(S.sectiuniBrief(ACUM), []);
  assert.match(sursa('punte-server.mjs'), /sectiuni: (async )?\(\) => (\[\.\.\.)?sectiuniBrief\(\)/); assert.match(sursa('brief.mjs'), /sectiuni: await incearca\(\(\) => deps\.sectiuni\?\.\(\), \[\]\)/);
});

const CSV = `Client;Persoană;Email;Proiect;Ofertă;Data ofertei;Stare;Contract;Runde;Factură;Suma facturii;Scadență;Plătită;Următoarea acțiune;Până la
Studio Exemplu;Maria;maria@example.com;Clip de prezentare;2.500 lei;01.03.2026;trimisă;D:\\Acte\\contract-exemplu.pdf;1;EX-001;"2.500,00";10.03.2026;nu;Sun pentru feedback;20.03.2026
Studio Exemplu;;;Clip de prezentare;;;;;;EX-002;400 EUR;30.03.2026;da;;
Cafeneaua Model;Dan;;Fotografii meniu;900;;acceptată;;4/4;;;;;;
;;;Fără client;100;;;;;;;;;;
Atelier Test;;;;;;;;;EX-009;;;;;`;
test('importul dintr-un CSV: un rând pe client, proiect sau factură; ce există se completează, nu se dublează; rândurile greșite se sar și se spun', () => {
  gol(); const r = K.importa(CSV, opt);
  assert.deepEqual([r.clientiNoi, r.clientiCompletati, r.proiecte, r.facturi], [3, 1, 2, 2]); assert.deepEqual(r.sarite, [{ rand: 5, motiv: 'fără numele clientului' }, { rand: 6, motiv: 'factura EX-009 nu are sumă' }]); assert.deepEqual(r.necunoscute, []);
  const pg = K.pagina(opt), st = pg.clienti.find((c) => c.nume === 'Studio Exemplu'), caf = pg.clienti.find((c) => c.nume === 'Cafeneaua Model');
  assert.deepEqual(st.contact, { persoana: 'Maria', email: 'maria@example.com', telefon: '', nota: '' }); assert.deepEqual(st.actiune, { text: 'Sun pentru feedback', data: '2026-03-20' });
  assert.deepEqual(st.proiecte[0].oferta, { suma: 2500, moneda: 'RON', data: '2026-03-01', stare: 'trimisa' }); assert.equal(st.proiecte[0].contract, 'D:\\Acte\\contract-exemplu.pdf'); assert.equal(st.proiecte[0].runde.folosite, 1);
  assert.deepEqual(st.facturi.map((f) => [f.numar, f.suma, f.moneda, f.scadenta, f.platita, !!f.proiect]), [['EX-001', 2500, 'RON', '2026-03-10', false, true], ['EX-002', 400, 'EUR', '2026-03-30', true, true]]);
  assert.deepEqual([caf.proiecte[0].oferta.stare, caf.proiecte[0].runde.total, caf.proiecte[0].runde.ramase, caf.proiecte[0].runde.extra], ['acceptata', 4, 0, true]);
  // A doua oară nu dublează nimic.
  const r2 = K.importa(CSV, opt); assert.deepEqual([r2.clientiNoi, r2.proiecte, r2.facturi], [0, 0, 0]); assert.equal(K.pagina(opt).clienti.length, 3); assert.equal(K.pagina(opt).clienti.find((c) => c.nume === 'Studio Exemplu').proiecte[0].runde.folosite, 1);
});
test('importul dintr-un tabel markdown și din CSV cu virgulă, în engleză; fără coloana Client e refuzat; din fișier doar tabele mici', () => {
  gol(); const md = '# Clienți\n\n| Client | Proiect | Ofertă | Factură | Suma facturii | Scadență | Culoare |\n|---|---|---|---|---|---|---|\n| **Studio Exemplu** | Clip | 1.200 EUR | EX-010 | 600 EUR | 2026-04-01 | albastru |\n';
  const r = K.importa(md, opt); assert.deepEqual([r.clientiNoi, r.proiecte, r.facturi, r.necunoscute], [1, 1, 1, ['Culoare']]);
  assert.deepEqual(K.pagina(opt).clienti[0].proiecte[0].oferta, { suma: 1200, moneda: 'EUR', data: '', stare: 'ciorna' }); assert.equal(K.pagina(opt).clienti[0].nume, 'Studio Exemplu');
  const en = K.importa('Client,Phone,Project,Offer,Invoice,Invoice amount,Due date,Paid\n"Example, Ltd",0700 000 000,Site,"1,500.00 USD",EX-020,"1,500.00 USD",2026-05-01,yes\n', opt); assert.deepEqual([en.clientiNoi, en.proiecte, en.facturi], [1, 1, 1]);
  const ex = K.pagina(opt).clienti.find((c) => c.nume === 'Example, Ltd'); assert.deepEqual([ex.contact.telefon, ex.proiecte[0].oferta.suma, ex.facturi[0].moneda, ex.facturi[0].platita], ['0700 000 000', 1500, 'USD', true]);
  assert.throws(() => K.importa('Nume proiect;Suma\nx;1', opt), /coloană „Client”/);
  const f = join(D, 'clienti.csv'); writeFileSync(f, '\uFEFFClient;Telefon\nAtelier Test;0711 111 111\n'); assert.equal(K.importaFisier(f, opt).clientiNoi, 1);
  writeFileSync(join(D, 'clienti.exe'), 'x'); assert.throws(() => K.importaFisier(join(D, 'clienti.exe'), opt), /doar un tabel/); assert.throws(() => K.importaFisier(join(D, 'lipsa.csv'), opt), /Nu găsesc fișierul/);
  writeFileSync(join(D, 'mare.csv'), 'Client\n' + 'x'.repeat(1100000)); assert.throws(() => K.importaFisier(join(D, 'mare.csv'), opt), /prea mare/);
});

test('cu voce, fără model: „ce facturi am neîncasate?” și „câte runde mai are X?” se răspund din evidență', () => {
  gol(); assert.equal(K.raspunsDirect('ce facturi am neîncasate?', ACUM), null, 'fără clienți, întrebarea merge la model');
  const { c, p } = unClient(); K.schimba('proiect-pune', { client: c, titlu: 'Reel de vară' }, opt);
  assert.equal(K.raspunsDirect('Jarvis, ce facturi am neîncasate?', ACUM), 'Nu ai nicio factură neîncasată.');
  K.schimba('factura-pune', { client: c, numar: 'EX-001', suma: '2500', scadenta: '2026-03-10' }, opt); K.schimba('factura-pune', { client: c, numar: 'EX-002', suma: '400', moneda: 'EUR', scadenta: '2026-03-30' }, opt);
  const f = K.raspunsDirect('ce facturi am neîncasate?', ACUM);
  assert.match(f, /^Ai 2 facturi neîncasate, în total 2\.500 RON și 400 EUR, dintre care una restantă\.\n\n- EX-001, Studio Exemplu, 2\.500 RON, restantă de 6 zile\n- EX-002, Studio Exemplu, 400 EUR, scadentă pe 30 martie$/);
  for (const q of ['care facturi sunt neplătite', 'Câte facturi restante am?', 'ce am de încasat', 'facturi neîncasate']) assert.equal(K.raspunsDirect(q, ACUM), f, q);
  K.schimba('runda', { client: c, proiect: p, fel: 'foloseste' }, opt);
  assert.equal(K.raspunsDirect('câte runde mai are Studio Exemplu?', ACUM), 'Clip de prezentare (Studio Exemplu): mai are 2 runde de revizie din 3.\nReel de vară (Studio Exemplu): mai are 3 runde de revizie din 3.');
  assert.equal(K.raspunsDirect('Hey Jarvis, câte runde de revizie mai are clipul de prezentare', ACUM), 'Clip de prezentare (Studio Exemplu): mai are 2 runde de revizie din 3.');
  for (let i = 0; i < 2; i++) K.schimba('runda', { client: c, proiect: p, fel: 'foloseste' }, opt);
  assert.equal(K.raspunsDirect('câte runde mai are la clip de prezentare?', ACUM), 'Clip de prezentare (Studio Exemplu): nu mai are runde de revizie, le-a folosit pe toate cele 3; o rundă în plus se dă doar motivat.');
  // Clientul și proiectul spuse împreună: se potrivește proiectul acela, nu „nu găsesc”.
  assert.equal(K.raspunsDirect('câte runde de revizie mai are Studio Exemplu la clipul de prezentare?', ACUM), 'Clip de prezentare (Studio Exemplu): nu mai are runde de revizie, le-a folosit pe toate cele 3; o rundă în plus se dă doar motivat.'); assert.match(K.raspunsDirect('câte runde mai are Studio Exemplu la Firma Necunoscută?', ACUM), /^Nu găsesc/);
  assert.match(K.raspunsDirect('câte runde mai are Firma Necunoscută?', ACUM), /^Nu găsesc niciun client sau proiect cu numele/); assert.match(K.raspunsDirect('câte runde mai are', ACUM), /Spune-mi clientul sau proiectul/);
  // Cererile obișnuite nu sunt oprite aici.
  for (const alt of ['scrie o factură pentru Studio Exemplu', 'ce vreme e mâine', 'trimite facturile neîncasate la contabil și apoi fă un rezumat lung cu tot ce s-a întâmplat luna asta la fiecare client în parte', 'câte runde are un meci de box']) assert.equal(K.raspunsDirect(alt, ACUM), null, alt);
});
test('întrebarea pusă lui Jarvis primește răspunsul pe loc, pe treapta fără model, fără niciun cost', async () => {
  const { ruleaza } = await import('../creier.mjs'), ev = [];
  await ruleaza('ce facturi am neîncasate?', { autonom: false, emite: (e) => ev.push(e), cereAcord: async () => ({ behavior: 'deny' }), opreste: new AbortController(), testMediu: {} });
  const d = ev.find((e) => e.tip === 'decizie'), g = ev.find((e) => e.tip === 'gata');
  assert.deepEqual([d.nivel, d.model, d.portofel, d.agent, d.motiv], [0, 'Fără model', 'gratuit', null, 'se răspunde local, fără model']); assert.match(g.raspuns, /^Ai 2 facturi neîncasate/); assert.equal(g.cost, 0);
  assert.equal(ev.some((e) => e.tip === 'pas' || e.tip === 'eroare'), false);
});

test('ciornele de mesaje: reamintire de plată, revenire la ofertă, rundele rămase, gata de aprobat; în română și engleză; nimic nu se trimite', () => {
  gol(); const { c, p } = unClient(); const f = K.schimba('factura-pune', { client: c, numar: 'EX-001', suma: '2500', scadenta: '2026-03-10' }, opt);
  const fa = K.ciorna({ fel: 'factura', client: c, factura: f.id }, ACUM); assert.equal(fa.catre, 'maria@example.com');
  assert.equal(fa.text, 'Bună ziua, Maria,\n\nVă scriu în legătură cu factura EX-001, în valoare de 2.500 RON, cu scadența pe 10 martie. Din evidența mea, plata nu a ajuns încă. Dacă ați făcut deja plata, vă rog să nu țineți cont de mesaj.\n\nMulțumesc,\nAna');
  assert.match(K.ciorna({ fel: 'oferta', client: c, proiect: p }, ACUM).text, /Revin la oferta pentru Clip de prezentare, trimisă pe 1 martie \(2\.500 RON\)\./);
  assert.match(K.ciorna({ fel: 'runde', client: c, proiect: p }, ACUM).text, /oferta include 3 runde de revizie\. Am folosit 0, deci au rămas 3\./);
  assert.match(K.ciorna({ fel: 'aprobare', client: c, proiect: p }, ACUM).text, /o puteți aproba din butonul „Aprob”\. Dacă doriți modificări, au mai rămas 3 runde de revizie\./);
  const en = K.ciorna({ fel: 'factura', client: c, factura: f.id, limba: 'en' }, ACUM).text; assert.match(en, /^Hello Maria,\n\nI am writing about invoice EX-001, for 2\.500 RON, due on 10 March 2026\./); assert.doesNotMatch(en, /[ăâîșț]/);
  assert.match(K.ciorna({ fel: 'aprobare', client: c, proiect: p, limba: 'en' }, ACUM).text, /approve it with the "Aprob" button/);
  K.schimba('factura-pune', { client: c, id: f.id, platita: true }, opt); assert.throws(() => K.ciorna({ fel: 'factura', client: c, factura: f.id }, ACUM), /plătită/); assert.throws(() => K.ciorna({ fel: 'amenintare', client: c }, ACUM), /necunoscută/);
  // Foaia doar copiază textul; serverul nu are nicio cale care să trimită un mesaj.
  assert.match(sursa('web/clienti.mjs'), /navigator\.clipboard\.writeText/); assert.doesNotMatch(sursa('web/clienti.mjs') + sursa('evidenta-server.mjs'), /mailto:|send_message|\/api\/trimite/);
});

test('uneltele lui Jarvis: citesc evidența și notează ce spune omul (o rundă, o factură încasată, un memento); ajung la ambele motoare și la modelul local', async () => {
  gol(); const { c } = unClient(); const [citeste, noteaza] = K.unelteClienti(); assert.deepEqual([citeste.nume, citeste.citeste, noteaza.nume, noteaza.citeste], ['clienti', true, 'clienti_noteaza', false]);
  assert.match(noteaza.ruleaza({ actiune: 'factura_noua', client: 'studio exemplu', numar: 'EX-001', suma: '2500', scadenta: '2026-03-10' }, null, ACUM), /^Am trecut factura EX-001 \(Studio Exemplu\): 2\.500 RON, scadentă pe 10 martie\.$/);
  assert.match(citeste.ruleaza({ actiune: 'neincasate' }, null, ACUM), /^Ai o factură neîncasată, în total 2\.500 RON, dintre care una restantă\./);
  assert.equal(noteaza.ruleaza({ actiune: 'runda_folosita', client: 'Studio Exemplu', text: 'a cerut alt final' }, null, ACUM), 'Am notat. Clip de prezentare (Studio Exemplu): 1 folosite din 3, 2 rămase.');
  assert.match(citeste.ruleaza({ actiune: 'runde', nume: 'Studio Exemplu' }, null, ACUM), /mai are 2 runde de revizie din 3/);
  assert.match(noteaza.ruleaza({ actiune: 'memento', client: 'Studio Exemplu', text: 'Trimit varianta a doua', data: '2026-03-16' }, null, ACUM), /^Îți amintesc pe 16 martie: Trimit varianta a doua/);
  assert.match(citeste.ruleaza({ actiune: 'de_facut' }, null, ACUM), /- Factura EX-001[^\n]*\n- Memento, Studio Exemplu: Trimit varianta a doua\./);
  assert.equal(noteaza.ruleaza({ actiune: 'factura_platita', client: 'Studio Exemplu' }, null, ACUM), 'Am trecut factura EX-001 (Studio Exemplu) ca încasată.');
  const tot = citeste.ruleaza({ actiune: 'client', nume: 'exemplu' }, null, ACUM); assert.match(tot, /^Studio Exemplu, persoana de contact Maria, maria@example\.com\./); assert.match(tot, /runde de revizie 1 folosite din 3, 2 rămase; contract netrecut\./); assert.match(tot, /Factura EX-001: 2\.500 RON, plătită\./);
  assert.match(citeste.ruleaza({ actiune: 'lista' }, null, ACUM), /^Studio Exemplu: un proiect deschis, 0 facturi neîncasate$/);
  assert.match(citeste.ruleaza({ actiune: 'ciorna', nume: 'Studio Exemplu', fel: 'runde' }, null, ACUM), /^Ciornă, netrimisă \(pentru maria@example\.com\)\. O trimite el, dacă vrea:\n\nBună ziua, Maria,/);
  assert.throws(() => citeste.ruleaza({ actiune: 'client', nume: 'Nimeni' }, null, ACUM), /Nu găsesc clientul/);
  K.schimba('client-pune', { nume: 'Exemplu Doi' }, opt); assert.throws(() => citeste.ruleaza({ actiune: 'client', nume: 'exemplu' }, null, ACUM), /Sunt mai mulți/); assert.match(citeste.ruleaza({ actiune: 'client', nume: 'Studio Exemplu' }, null, ACUM), /^Studio Exemplu/);
  assert.match(sursa('unelte-mcp.mjs'), /import\('\.\/evidenta-server\.mjs'\)\)\.unelteEvidenta\(\)/); assert.match(sursa('creier.mjs'), /telefon, unelteEvidenta\(\)\)\.filter/); assert.ok(S.unelteEvidenta().some((u) => u.nume === 'clienti_noteaza'));
  assert.match(citeste.descriere, /nu o trimiți/); assert.match(citeste.descriere, /Nu dai sfaturi fiscale sau juridice/);
  void c;
});

test('serverul: comenzile foii, aceleași de pe telefon prin releu; aducerea din tabel doar de pe calculator; fișierul intră în copia de siguranță', async () => {
  gol(); const { COMENZI_MICI, dePeTelefon } = await import('../mici-server.mjs'), { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs');
  assert.ok(COMENZI_MICI['/api/clienti'] && COMENZI_MICI['/api/clienti/alege']); assert.deepEqual(CERERI_TELEFON_MICI.clienti, { ce: 'string', date: 'object' });
  let r; await COMENZI_MICI['/api/clienti']({ ce: 'client-pune', date: { nume: 'Studio Exemplu' } }, null, (_res, cod, o) => { r = [cod, o]; });
  assert.equal(r[0], 200); assert.deepEqual([r[1].tip, r[1].pePC, r[1].clienti.length], ['clienti', true, 1]);
  const ev = [], emite = (e) => ev.push(e), id = r[1].clienti[0].id;
  assert.equal(await dePeTelefon({ tip: 'clienti', ce: 'stare' }, emite), true); assert.deepEqual([ev[0].tip, ev[0].pePC, ev[0].clienti[0].nume], ['clienti', false, 'Studio Exemplu']);
  await dePeTelefon({ tip: 'clienti', ce: 'actiune', date: { client: id, text: 'Sun mâine', data: '2026-03-17' } }, emite); assert.equal(ev[1].clienti[0].actiune.text, 'Sun mâine');
  await dePeTelefon({ tip: 'clienti', ce: 'importa', date: { text: 'Client\nAltul' } }, emite); assert.deepEqual(ev[2], { tip: 'eroare', mesaj: 'Asta se face doar de pe calculator.' });
  await dePeTelefon({ tip: 'clienti', ce: 'sterge-tot' }, emite); assert.equal(ev[3].tip, 'eroare'); assert.equal(await dePeTelefon({ tip: 'altceva' }, emite), false);
  assert.equal(S.cereClienti('importa', { text: 'Client;Proiect\nAltul;Site' }).import.clientiNoi, 1); assert.equal(S.cereClienti('ciorna', { fel: 'runde', client: S.cereClienti('stare').clienti[0].id, proiect: S.cereClienti('stare').clienti[0].proiecte[0].id }).ciorna.fel, 'runde');
  assert.ok(await (async () => { const d = mkdtempSync(join(tmpdir(), 'jarvis-cp-')); writeFileSync(join(d, 'clienti.json'), '{}'); const n = (await import('../copie.mjs')).aduna({ dosar: d }).map((x) => x.nume); rmSync(d, { recursive: true, force: true }); return n.includes('clienti.json'); })(), 'clienti.json intră în copia de siguranță'); assert.ok(existsSync(K.FISIER));
  // Un fișier stricat nu se pierde și nu oprește nimic.
  writeFileSync(K.FISIER, '{ stricat'); assert.deepEqual(K.pagina(opt).clienti, []); assert.equal(readFileSync(join(D, 'clienti.stricat.json'), 'utf8'), '{ stricat');
});

test('foaia Clienți: butonul din meniu, textele în ambele limbi, fișierele ajung în pagină, în aplicația de telefon și în pachet', async () => {
  const { puneLimba } = await import('../web/i18n.mjs'), { TEXTE_EVIDENTA } = await import('../web/texte-evidenta.mjs');
  globalThis.document = { querySelector: () => null, documentElement: {} }; const { amintire, textRunde, bani } = await import('../web/clienti.mjs');
  const x = { fel: 'factura-restanta', client: 'Studio Exemplu', numar: 'EX-001', suma: 2500, moneda: 'RON', zile: 6 };
  puneLimba('ro'); assert.equal(amintire(x), 'Factura EX-001 (Studio Exemplu), 2.500 RON: restantă de 6 zile.'); assert.equal(textRunde({ folosite: 1, total: 3, ramase: 2, extra: false }), '1 folosită din 3 · 2 rămase'); assert.equal(textRunde({ folosite: 4, total: 4, ramase: 0, extra: true }), '4 folosite din 4 · niciuna rămasă · cu runda în plus');
  puneLimba('en'); assert.equal(amintire(x), 'Invoice EX-001 (Studio Exemplu), 2,500 RON: overdue by 6 days.'); assert.equal(amintire({ fel: 'oferta', client: 'Studio Exemplu', proiect: 'Clip', zile: 8 }), 'The offer for Clip (Studio Exemplu) was sent 8 days ago and has no answer.'); assert.equal(textRunde({ folosite: 1, total: 3, ramase: 2, extra: false }), '1 used of 3 · 2 left'); assert.equal(bani(12.5, 'EUR'), '12.5 EUR');
  for (const fel of ['factura-scadenta', 'actiune', 'memento']) for (const zile of [0, 3]) assert.doesNotMatch(amintire({ fel, client: 'C', numar: 'N', text: 'T', suma: 1, moneda: 'RON', zile, data: '2026-03-10' }), /[ăâîșț]|k\.am/);
  puneLimba('ro'); delete globalThis.document;
  assert.ok(Object.keys(TEXTE_EVIDENTA.ro).length >= 100); for (const k of ['k.buton', 'k.runde.extra.nota', 'k.ciorna.nota', 'k.subsol']) assert.ok(TEXTE_EVIDENTA.en[k], k);
  const pagina = sursa('web/clienti.mjs'), leg = sursa('web/evidenta.mjs');
  assert.match(leg, /\['b-clienti', 'k\.buton', deschideClienti\]/); assert.match(leg, /pePC: o\.pePC, alege: o\.pePC \?/); assert.match(sursa('web/mici.mjs'), /pornesteEvidenta\(\{ pePC: o\.pePC, cere, local: o\.local/); assert.match(sursa('web/app.mjs'), /mici\.butonAnunt\(e\.panou\)/);
  assert.match(pagina, /pePC \? \[\['contract'/, 'calea contractului se pune doar pe calculator'); assert.match(pagina, /if \(!pePC\) return nota\(T\('k\.adu\.pc'\)\)/);
  for (const f of ['evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'clienti.mjs']) { assert.match(sursa('server.mjs'), new RegExp(`'${f.replace('.', '\\.')}'`), f + ' în server'); assert.match(sursa('web/sw.js'), new RegExp(`'${f.replace('.', '\\.')}'`), f + ' în sw.js'); assert.equal(sursa('../construire/construieste.mjs').split(`'${f}'`).length - 1 >= 2, true, f + ' în pachet și pe hosting'); }
  for (const f of ['evidenta-server.mjs', 'clienti.mjs']) assert.match(sursa('../construire/construieste.mjs').split('\n').find((l) => l.startsWith('const FISIERE')), new RegExp(`'${f.replace('.', '\\.')}'`), f);
  assert.match(sursa('web/index.html'), /<link rel="stylesheet" href="evidenta\.css">/); assert.doesNotMatch(sursa('web/evidenta.css'), /#[0-9a-f]{3,8}\b|rgb\(/i, 'doar culorile temei');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

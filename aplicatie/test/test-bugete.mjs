// Bugetele pe proiect și pe client: bugetul lunar, creditul plătit din contoare, costurile din afară trecute de mână, avertizarea la 80%, totalurile pe client. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-bugete-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; // Clienții se angajează din catalog; aici sunt toți angajați
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (f) => readFileSync(join(AICI, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const B = await import('../bugete.mjs'), K = await import('../clienti.mjs'), S = await import('../evidenta-server.mjs'), { costuri } = await import('../costuri.mjs');
const ACUM = new Date(2026, 2, 16, 10), acum = ACUM.getTime(), opt = { acum }, zi = (n, luna = 2) => new Date(2026, luna, n, 9).toISOString();
const gol = () => { rmSync(B.FISIER, { force: true }); rmSync(K.FISIER, { force: true }); rmSync(join(D, 'istoric.jsonl'), { force: true }); };
const ISTORIC = [
  { la: zi(10), cerere: 'Scenariu pentru Clip de prezentare', model: 'Sonnet 5.5', portofel: 'api', cost: 3 },
  { la: zi(12), cerere: 'Idei #reel', model: 'Haiku 5.5', portofel: 'api', cost: 0.5 },
  { la: zi(12), cerere: 'Montaj la clip de prezentare', model: 'Opus 5.5', portofel: 'abonament', cost: 4 }, // abonamentul nu costă nimic în plus
  { la: zi(20, 1), cerere: 'Clip de prezentare, luna trecută', model: 'Opus 5.5', portofel: 'api', cost: 7 },
];
const stare = (istoric = ISTORIC) => B.cuBugete(costuri({ acum: ACUM, istoric })).bugete, pr = (b, nume) => b.proiecte.find((p) => p.nume === nume);

test('sumele în dolari se citesc cum le scrie omul; restul e refuzat', () => {
  assert.equal(B.citesteDolari('12,5'), 12.5); assert.equal(B.citesteDolari('$40'), 40); assert.equal(B.citesteDolari('12.50 USD'), 12.5); assert.equal(B.citesteDolari(3), 3);
  for (const rau of ['mult', '', '-4', '1.2.3', NaN, -1]) assert.equal(B.citesteDolari(rau), null, String(rau));
  assert.equal(B.dolari(8.4), '$8.40'); assert.equal(B.dolari(0.0042), '$0.0042');
});

test('bugetul lunar pe proiect: se pune, se schimbă, se scoate; proiectul din Clienți își aduce clientul', () => {
  gol(); const c = K.schimba('client-pune', { nume: 'Studio Exemplu' }, opt); K.schimba('proiect-pune', { client: c.id, titlu: 'Clip de prezentare' }, opt);
  assert.deepEqual(B.schimba('buget-pune', { proiect: 'clip de prezentare', suma: '10' }, opt), { nume: 'Clip de prezentare', client: 'Studio Exemplu', suma: 10 });
  assert.deepEqual(B.schimba('buget-pune', { proiect: 'Reel', client: 'Cafeneaua Model', suma: '$5' }, opt), { nume: 'Reel', client: 'Cafeneaua Model', suma: 5 });
  B.schimba('buget-pune', { proiect: 'Clip de prezentare', suma: 20 }, opt); assert.equal(B.citeste().bugete['clip de prezentare'].suma, 20); assert.equal(Object.keys(B.citeste().bugete).length, 2);
  assert.throws(() => B.schimba('buget-pune', { proiect: '', suma: 5 }, opt), /pentru ce proiect/); assert.throws(() => B.schimba('buget-pune', { proiect: 'X', suma: 'mult' }, opt), /cu cifre/); assert.throws(() => B.schimba('buget-pune', { proiect: 'X', suma: 1e9 }, opt), /prea mare/);
  assert.equal(B.schimba('buget-pune', { proiect: 'Reel', suma: '' }, opt), null); assert.equal(Object.keys(B.citeste().bugete).length, 1); assert.throws(() => B.schimba('buget-pune', { proiect: 'Reel', suma: 0 }, opt), /nu are buget/);
  assert.throws(() => B.schimba('altceva', {}, opt), /necunoscută/);
});

test('cheltuiala unui proiect = creditul plătit din contoare + costurile din afară, pe ciclul de facturare; procentul și starea', () => {
  gol(); B.schimba('buget-pune', { proiect: 'Clip de prezentare', client: 'Studio Exemplu', suma: 10 }, opt);
  let b = stare(), p = pr(b, 'Clip de prezentare');
  assert.deepEqual([p.api, p.extern, p.total, p.procent, p.stare, p.cereri, p.client], [3, 0, 3, 30, 'ok', 2, 'Studio Exemplu'], 'cererea care pomenește proiectul se leagă de el; luna trecută și abonamentul nu se adună');
  assert.deepEqual([pr(b, 'reel').api, pr(b, 'reel').buget, pr(b, 'reel').procent, pr(b, 'reel').stare], [0.5, 0, null, ''], 'proiectul cu #etichetă apare și fără buget');
  const x = B.schimba('extern-pune', { proiect: 'clip de prezentare', suma: '4,5', pentru: 'credite de generare video', la: '2026-03-14', nota: 'două cadre' }, opt);
  assert.deepEqual([x.proiect, x.client, x.suma, x.pentru, x.la], ['Clip de prezentare', 'Studio Exemplu', 4.5, 'credite de generare video', '2026-03-14']);
  B.schimba('extern-pune', { proiect: 'Clip de prezentare', suma: 30, pentru: 'placă video închiriată', la: '2026-02-20' }, opt); // luna trecută: nu intră în ciclul acesta
  b = stare(); p = pr(b, 'Clip de prezentare'); assert.deepEqual([p.api, p.extern, p.total, p.procent, p.stare], [3, 4.5, 7.5, 75, 'ok']); assert.equal(b.externe.length, 1); assert.equal(b.totalExtern, 4.5);
  B.schimba('extern-pune', { proiect: 'Clip de prezentare', suma: 0.5, pentru: 'placă video închiriată' }, opt); p = pr(stare(), 'Clip de prezentare'); assert.deepEqual([p.total, p.procent, p.stare], [8, 80, 'aproape'], 'de la 80% e „aproape”');
  const y = B.schimba('extern-pune', { proiect: 'Clip de prezentare', suma: 2, pentru: 'credite de generare' }, opt); p = pr(stare(), 'Clip de prezentare'); assert.deepEqual([p.total, p.procent, p.stare], [10, 100, 'depasit']);
  assert.equal(y.la, '2026-03-16', 'fără dată, costul e de azi'); B.schimba('extern-sterge', { id: y.id }, opt); assert.equal(pr(stare(), 'Clip de prezentare').total, 8); assert.throws(() => B.schimba('extern-sterge', { id: 'nu' }, opt), /Nu găsesc/);
  assert.throws(() => B.schimba('extern-pune', { proiect: 'X', suma: 5 }, opt), /pe ce s-au dus/); assert.throws(() => B.schimba('extern-pune', { proiect: 'X', suma: 0, pentru: 'y' }, opt), /cu cifre/); assert.throws(() => B.schimba('extern-pune', { proiect: 'X', suma: 1, pentru: 'y', la: 'ieri' }, opt), /Data/);
  assert.equal(B.PRAG, 80);
});

test('totalurile pe client adună proiectele lui: buget, credit plătit, costuri din afară', () => {
  gol(); B.schimba('buget-pune', { proiect: 'Clip de prezentare', client: 'Studio Exemplu', suma: 10 }, opt); B.schimba('buget-pune', { proiect: 'reel', client: 'Studio Exemplu', suma: 2 }, opt); B.schimba('buget-pune', { proiect: 'Fotografii meniu', client: 'Cafeneaua Model', suma: 4 }, opt);
  B.schimba('extern-pune', { proiect: 'reel', suma: 1.5, pentru: 'credite de generare' }, opt); B.schimba('extern-pune', { proiect: 'Site nou', client: 'Cafeneaua Model', suma: 1, pentru: 'placă video închiriată' }, opt);
  const b = stare(); assert.deepEqual(b.clienti.map((c) => [c.client, c.buget, c.api, c.extern, c.total, c.procent, c.proiecte, c.stare]), [['Studio Exemplu', 12, 3.5, 1.5, 5, 42, 2, 'ok'], ['Cafeneaua Model', 4, 0, 1, 1, null, 2, '']], 'clientul cu un proiect fără buget nu primește procent: ar minți');
  assert.equal(pr(b, 'reel').stare, 'depasit'); assert.equal(b.proiecte[0].nume, 'reel', 'cel mai aproape de buget stă primul'); assert.equal(b.totalBuget, 16); assert.ok(b.cunoscute.includes('Site nou') === false && b.cunoscute.includes('Fotografii meniu'));
});

test('avertizarea la 80%: o dată pe ciclu pentru fiecare prag, în conversație și pe telefon; se poate opri din setări', async () => {
  gol(); writeFileSync(join(D, 'istoric.jsonl'), ISTORIC.map((x) => JSON.stringify(x)).join('\n') + '\n');
  B.schimba('buget-pune', { proiect: 'Clip de prezentare', client: 'Studio Exemplu', suma: 10 }, opt);
  const spuse = [], anunta = (t, extra) => spuse.push([t, extra]);
  assert.equal(S.verificaBugete({ anunta, acum }), null, 'la 30% nu spune nimic');
  B.schimba('extern-pune', { proiect: 'Clip de prezentare', suma: 5.4, pentru: 'credite de generare' }, opt);
  assert.equal(S.verificaBugete({ anunta, acum }), 'Buget: Clip de prezentare (Studio Exemplu) e aproape de bugetul lunii: $8.40 din $10.00, adică 84% ($3.00 din creditul plătit și $5.40 costuri din afară).');
  assert.deepEqual(spuse[0][1], { panou: 'costuri' }); assert.equal(S.verificaBugete({ anunta, acum }), null, 'a doua oară tace'); assert.equal(spuse.length, 1);
  // Costul trecut din foaie verifică pragul pe loc, fără să aștepte ceasul.
  S.pornesteEvidenta({ anunta }); const r = S.cereBugete('extern-pune', { proiect: 'Clip de prezentare', suma: 2, pentru: 'placă video închiriată' }, acum);
  assert.equal(r.tip, 'bugete'); assert.equal(r.costuri.bugete.proiecte[0].stare, 'depasit'); assert.equal(spuse.length, 2); assert.match(spuse[1][0], /a depășit bugetul lunii: \$10\.40 din \$10\.00, adică 104%/);
  assert.equal(S.verificaBugete({ anunta, acum }), null);
  // Luna următoare se judecă din nou; bugetul schimbat la fel.
  B.schimba('buget-pune', { proiect: 'Clip de prezentare', suma: 12 }, opt); assert.match(S.verificaBugete({ anunta, acum }), /e aproape de bugetul lunii: \$10\.40 din \$12\.00, adică 87%/);
  assert.equal(S.verificaBugete({ anunta, acum: new Date(2026, 3, 16, 10).getTime() }), null, 'în ciclul următor cheltuiala pornește de la zero');
  const { puneSetari } = await import('../setari.mjs'); puneSetari({ avertizare80: false }); B.schimba('buget-pune', { proiect: 'Clip de prezentare', suma: 11 }, opt); assert.equal(S.verificaBugete({ anunta, acum }), null, 'cu avertizarea oprită nu anunță'); puneSetari({ avertizare80: true });
  // Briefingul de dimineață spune și el.
  const sec = S.sectiuniBrief(acum).find((x) => x.titlu === 'Bugete'); assert.match(sec.linii[0], /^- Clip de prezentare \(Studio Exemplu\) e aproape de bugetul lunii: \$10\.40 din \$11\.00, adică 95%/); assert.equal(sec.scurt, '');
});

test('panoul de costuri primește bugetele, pe calculator și pe telefon; schimbările merg prin aceeași cerere', async () => {
  const { COMENZI_MICI, dePeTelefon } = await import('../mici-server.mjs'), { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs');
  let r; await COMENZI_MICI['/api/costuri']({}, null, (_res, cod, o) => { r = o; }); assert.equal(r.tip, 'costuri'); assert.ok(Array.isArray(r.bugete.proiecte) && r.bugete.prag === 80);
  await COMENZI_MICI['/api/bugete']({ ce: 'buget-pune', date: { proiect: 'Reel', suma: 3 } }, null, (_res, cod, o) => { r = o; }); assert.equal(r.tip, 'bugete'); assert.ok(r.costuri.bugete.proiecte.some((p) => p.nume === 'Reel' && p.buget === 3));
  const ev = [], emite = (e) => ev.push(e); assert.deepEqual(CERERI_TELEFON_MICI.bugete, { ce: 'string', date: 'object' });
  await dePeTelefon({ tip: 'costuri' }, emite); assert.ok(ev[0].bugete.proiecte.length >= 2);
  await dePeTelefon({ tip: 'bugete', ce: 'extern-pune', date: { proiect: 'Reel', suma: '1', pentru: 'credite de generare' } }, emite); assert.equal(ev[1].tip, 'bugete'); assert.equal(ev[1].costuri.bugete.proiecte.find((p) => p.nume === 'Reel').extern, 1);
  await dePeTelefon({ tip: 'bugete', ce: 'extern-pune', date: { proiect: 'Reel' } }, emite); assert.equal(ev[2].tip, 'eroare');
  assert.ok(await (async () => { const d = mkdtempSync(join(tmpdir(), 'jarvis-cp-')); writeFileSync(join(d, 'bugete.json'), '{}'); const n = (await import('../copie.mjs')).aduna({ dosar: d }).map((x) => x.nume); rmSync(d, { recursive: true, force: true }); return n.includes('bugete.json'); })(), 'bugete.json intră în copia de siguranță'); assert.doesNotMatch(sursa('bugete.mjs'), /fetch\(|node:https?|node:net|node:child_process/);
});

test('uneltele lui Jarvis: „cât am cheltuit pe X” și „notează 12 dolari pe credite de generare la X”; nu plătesc nimic', () => {
  gol(); const [citeste, noteaza] = B.unelteBugete(() => costuri({ acum: ACUM, istoric: ISTORIC })); assert.deepEqual([citeste.nume, citeste.citeste, noteaza.nume, noteaza.citeste], ['buget', true, 'buget_noteaza', false]);
  assert.equal(noteaza.ruleaza({ actiune: 'buget', proiect: 'Clip de prezentare', client: 'Studio Exemplu', suma: 10 }, null, acum), 'Am pus bugetul lunar de $10.00 pentru Clip de prezentare. Te anunț la 80%.');
  assert.equal(noteaza.ruleaza({ actiune: 'cost_extern', proiect: 'Clip de prezentare', suma: '5,4', pentru: 'credite de generare' }, null, acum), 'Am notat $5.40 pentru credite de generare, pe Clip de prezentare. Clip de prezentare (Studio Exemplu) e aproape de bugetul lunii: $8.40 din $10.00, adică 84% ($3.00 din creditul plătit și $5.40 costuri din afară).');
  assert.match(citeste.ruleaza({ proiect: 'clip' }), /^Clip de prezentare \(Studio Exemplu\) e aproape de bugetul lunii/); assert.match(citeste.ruleaza({ proiect: 'Studio Exemplu' }), /^Clip de prezentare/);
  const tot = citeste.ruleaza({}); assert.match(tot, /reel: \$0\.50 luna asta \(\$0\.50 din creditul plătit\), fără buget pus\./); assert.match(tot, /\nPe client:\nStudio Exemplu: \$8\.40 din \$10\.00 \(84%\)$/);
  assert.throws(() => citeste.ruleaza({ proiect: 'Necunoscut' }), /Nu găsesc/); assert.throws(() => noteaza.ruleaza({ actiune: 'plateste', proiect: 'X', suma: 1 }, null, acum), /necunoscută/);
  assert.equal(noteaza.ruleaza({ actiune: 'buget', proiect: 'Clip de prezentare', suma: 0 }, null, acum), 'Am scos bugetul pentru Clip de prezentare.');
  assert.ok(S.unelteEvidenta().some((u) => u.nume === 'buget') && S.unelteEvidenta().some((u) => u.nume === 'buget_noteaza')); assert.match(noteaza.descriere, /Nu plătește și nu cumpără nimic/);
  gol(); assert.equal(B.unelteBugete(() => costuri({ acum: ACUM, istoric: [] }))[0].ruleaza({}), 'Nu e niciun buget pus și nicio cheltuială legată de un proiect luna asta.');
});

test('secțiunea din panou: rândurile în ambele limbi, formularele, fișierele în pagină și în pachet; un fișier stricat nu oprește nimic', async () => {
  const { puneLimba } = await import('../web/i18n.mjs'); globalThis.document = { querySelector: () => null, documentElement: {} };
  const { textRand } = await import('../web/bugete.mjs'), p = { total: 8.4, buget: 10, procent: 84 };
  puneLimba('ro'); assert.equal(textRand(p), '$8.40 din $10.00 · 84%'); assert.equal(textRand({ total: 5, buget: 4, procent: null }), '$5.00 · bugete puse: $4.00'); assert.equal(textRand({ total: 0.5, buget: 0 }), '$0.50 · fără buget');
  puneLimba('en'); assert.equal(textRand(p), '$8.40 of $10.00 · 84%'); assert.equal(textRand({ total: 0.5, buget: 0 }), '$0.50 · no budget'); puneLimba('ro'); delete globalThis.document;
  const web = sursa('web/bugete.mjs'); for (const ce of ['buget-pune', 'extern-pune', 'extern-sterge']) assert.match(web, new RegExp(`fa\\('${ce}'`), ce);
  assert.match(sursa('web/panou-costuri.mjs'), /continut\(d, bugete\?\.\(d, umple\) \?\? \[\]\)/); assert.match(sursa('web/mici.mjs'), /deschideCosturi\(\(\) => cere\('costuri', '\/api\/costuri'\), sectiuneBugete\)/); assert.match(sursa('web/evidenta.mjs'), /costuri: \[\(\) => o\.costuri\?\.\(\), 'k\.bg\.deschide'\]/);
  assert.match(sursa('server.mjs'), /'bugete\.mjs'/); assert.match(sursa('web/sw.js'), /'bugete\.mjs'/); assert.equal(sursa('../construire/construieste.mjs').split("'bugete.mjs'").length - 1, 3, 'serverul, pagina din pachet și cea de pe hosting');
  assert.match(sursa('costuri.mjs'), /\.\.\.proiecteleCuBuget\(\)\]/);
  writeFileSync(B.FISIER, '{ stricat'); assert.deepEqual(B.citeste().bugete, {}); assert.equal(readFileSync(join(D, 'bugete.stricat.json'), 'utf8'), '{ stricat');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

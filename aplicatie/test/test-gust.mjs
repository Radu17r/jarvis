// Gustul învățat: fișierul de gust, ce s-a spus în Jarvis, încrederea regulilor, ce ajunge la agenți și la tura de noapte, foaia și propunerea de adăugiri. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-gust-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1';
const GUST = join(D, 'gustul-meu.md'), pune = (personal = null) => writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true, personal }));
pune();
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (f) => readFileSync(join(AICI, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const G = await import('../gust.mjs'), S = await import('../evidenta-server.mjs'), { config } = await import('../config.mjs');
const personal = (p) => { config().personal = p; }; // configurarea proprietarului se scrie de mână; aici o punem direct
const acum = new Date(2026, 2, 16, 10).getTime(), opt = { acum }, zi = (n) => new Date(2026, 2, n, 9).toISOString();
const gol = () => { rmSync(G.FISIER, { force: true }); rmSync(join(D, 'istoric.jsonl'), { force: true }); };
const FISIER = `# Gustul meu

Cum îmi place să arate lucrul.

## Montaj video

| Nivel | Regulă | De unde știu |
|---|---|---|
| S | Fără zoom-uri bruște pe cadre | spus la primul reel |
| P | Tăieturile cad pe ritmul muzicii | văzut în trei montaje |
| I | Titlurile stau jos, în stânga | un singur proiect |

## Fotografii

| Nivel | Regulă | De unde știu |
|---|---|---|
| S | Pielea rămâne naturală, fără retuș greu | spus |

## Altele

Text liber, fără reguli.
`;
const cuFisier = (text = FISIER) => { writeFileSync(GUST, text); G.schimba('fisier-pune', { cale: GUST }, opt); };
const dupaText = (l, bucata) => l.find((r) => r.text.includes(bucata));

test('fișierul de gust: tabelele cu Nivel (S, P, I) și Regulă dau regulile, cu încrederea și domeniul lor', () => {
  const p = G.parseazaFisier(FISIER);
  assert.deepEqual(p.reguli.map((r) => [r.text, r.incredere, r.domeniu, r.sectiune]), [
    ['Fără zoom-uri bruște pe cadre', 'explicit', 'video', 'Montaj video'], ['Tăieturile cad pe ritmul muzicii', 'repetat', 'video', 'Montaj video'],
    ['Titlurile stau jos, în stânga', 'o-data', 'video', 'Montaj video'], ['Pielea rămâne naturală, fără retuș greu', 'explicit', 'foto', 'Fotografii']]);
  assert.equal(p.reguli[0].deUnde, 'spus la primul reel'); assert.deepEqual(p.sectiuni.map((s) => [s.titlu, s.domeniu, !!s.tabel]), [['Gustul meu', 'general', false], ['Montaj video', 'video', true], ['Fotografii', 'foto', true], ['Altele', 'general', false]]);
  // Și listele cu liniuță: o regulă scrisă de om e explicită; [P] și [I] îi schimbă nivelul.
  const l = G.parseazaFisier('## Culoare la video\n- Fără filtre tari de culoare\n- [P] Contrast blând pe fețe\n* [I] Negrul ușor ridicat\n- da\n\n## General\n- Răspunsuri scurte despre montaj\n');
  assert.deepEqual(l.reguli.map((r) => [r.text, r.incredere, r.domeniu]), [['Fără filtre tari de culoare', 'explicit', 'video'], ['Contrast blând pe fețe', 'repetat', 'video'], ['Negrul ușor ridicat', 'o-data', 'video'], ['Răspunsuri scurte despre montaj', 'explicit', 'video']]);
  assert.deepEqual(G.parseazaFisier('').reguli, []); assert.deepEqual(G.parseazaFisier('| a | b |\n|---|---|\n| 1 | 2 |').reguli, [], 'un tabel fără coloana Regulă nu dă reguli');
});

test('calea fișierului e a omului: din configurarea proprietarului sau aleasă în foaie; fișierul lipsă nu strică nimic', () => {
  gol(); assert.equal(G.caleFisier(), ''); assert.deepEqual(G.reguli(), []); assert.equal(G.pagina(opt).areFisier, false);
  writeFileSync(GUST, FISIER); personal({ gust: GUST }); assert.equal(G.caleFisier(), GUST); assert.equal(G.reguli().length, 4); assert.equal(G.pagina(opt).dinConfigurare, true);
  const alt = join(D, 'alt-gust.txt'); writeFileSync(alt, '## Video\n- Fără tranziții laterale între cadre\n'); G.schimba('fisier-pune', { cale: alt }, opt); assert.equal(G.caleFisier(), alt); assert.equal(G.reguli().length, 1); assert.equal(G.pagina(opt).dinConfigurare, false);
  G.schimba('fisier-pune', { cale: '' }, opt); assert.equal(G.caleFisier(), GUST, 'golit, revine la cel din configurare'); personal(null);
  assert.throws(() => G.schimba('fisier-pune', { cale: join(D, 'nu-exista.md') }, opt), /Nu găsesc fișierul/); assert.throws(() => G.schimba('fisier-pune', { cale: join(D, 'config.json') }, opt), /\.md sau \.txt/);
  assert.throws(() => G.schimba('fisier-pune', { cale: GUST }, { acum, pePC: false }), /doar de pe calculator/);
  G.schimba('fisier-pune', { cale: GUST }, opt); rmSync(GUST); assert.deepEqual(G.reguli(), []); const pg = G.pagina(opt); assert.deepEqual([pg.areFisier, pg.fisierGasit, pg.propunere.length], [true, false, 0]);
  assert.doesNotMatch(sursa('gust.mjs') + sursa('evidenta-server.mjs'), /[A-Z]:[\\/]/, 'nicio cale de pe un calculator anume nu stă în cod');
});

test('ce spune omul în Jarvis: văzut o dată, repetat, spus explicit; regulile care spun același lucru se adună', () => {
  gol(); G.schimba('noteaza', { text: 'A ales cadrele largi la început', domeniu: 'video', explicit: false }, opt);
  let l = G.reguli(); assert.deepEqual([l.length, l[0].incredere, l[0].vazuta, l[0].sursa, l[0].domeniu], [1, 'o-data', 1, 'jarvis', 'video']);
  G.schimba('noteaza', { text: 'a ales cadre largi la începutul clipului', domeniu: 'video', explicit: false }, { acum: acum + 864e5 });
  l = G.reguli(); assert.deepEqual([l.length, l[0].incredere, l[0].vazuta], [1, 'repetat', 2], 'aceeași observație a doua oară devine „repetat”');
  G.schimba('noteaza', { text: 'A ales cadrele largi la început', domeniu: 'video', explicit: false }, opt); assert.equal(G.reguli()[0].vazuta, 2, 'aceeași notă în aceeași zi nu se numără de două ori');
  const r = G.schimba('noteaza', { text: 'Fără muzică peste interviuri' }, opt); assert.deepEqual([r.incredere, r.domeniu], ['explicit', 'video'], 'o regulă spusă e explicită, iar domeniul se ghicește din cuvinte');
  assert.equal(G.schimba('noteaza', { text: 'Portretele le vreau calde, nu reci', explicit: false }, opt).domeniu, 'foto'); assert.throws(() => G.schimba('noteaza', { text: 'da' }, opt), /câteva cuvinte/);
  assert.ok(G.asemanare('Fără zoom-uri bruște pe cadre', 'fără zoom brusc pe cadru') >= 0.5); assert.equal(G.asemanare('Fără zoom-uri bruște', 'Tăieturile cad pe ritmul muzicii'), 0); assert.equal(G.domeniul('ceva despre vreme'), 'general');
});

test('și din cererile din istoric: doar părerile despre montaj și fotografii, nu întrebările și nu restul', () => {
  const istoric = [
    { la: zi(10), cerere: 'Nu mai vreau zoom-uri bruște la montaj', agent: 'premiere' }, { la: zi(12), cerere: 'Jarvis, nu mai vreau zoom bruște în montaj' },
    { la: zi(12), cerere: 'De acum înainte fără tranziții laterale în video' }, { la: zi(13), cerere: 'E prea saturat, mai puțin', agent: 'lightroom' },
    { la: zi(13), cerere: 'Nu vreau ploaie mâine' }, { la: zi(13), cerere: 'Îmi place tranziția asta la montaj?' }, { la: zi(13), cerere: 'Fă un montaj de 30 de secunde' }, { la: zi(14), anunt: true, raspuns: 'Fără zoom la montaj.' },
  ];
  assert.deepEqual(G.dinIstoric(istoric).map((x) => [x.text, x.domeniu, x.explicit, x.la]), [['Nu mai vreau zoom-uri bruște la montaj', 'video', false, '2026-03-10'], ['nu mai vreau zoom bruște în montaj', 'video', false, '2026-03-12'],
    ['De acum înainte fără tranziții laterale în video', 'video', true, '2026-03-12'], ['E prea saturat, mai puțin', 'foto', false, '2026-03-13']]);
  gol(); const l = G.reguli({ istoric });
  assert.deepEqual(l.map((r) => [r.incredere, r.vazuta, r.domeniu]), [['explicit', 1, 'video'], ['repetat', 2, 'video'], ['o-data', 1, 'foto']]); assert.equal(dupaText(l, 'zoom').prima, '2026-03-10'); assert.equal(dupaText(l, 'zoom').ultima, '2026-03-12');
});

test('fișierul și Jarvis împreună: regula din fișier rămâne una, iar presupunerea văzută din nou urcă la „repetat”', () => {
  gol(); cuFisier(); G.schimba('noteaza', { text: 'titlurile stau jos în stânga', domeniu: 'video', explicit: false }, opt); G.schimba('noteaza', { text: 'Fără zoom-uri bruște pe cadre', explicit: false }, opt);
  const l = G.reguli(); assert.equal(l.length, 4); assert.deepEqual([dupaText(l, 'Titlurile').incredere, dupaText(l, 'Titlurile').sursa, dupaText(l, 'Titlurile').vazuta], ['repetat', 'fisier', 1]); assert.equal(dupaText(l, 'zoom').incredere, 'explicit');
  assert.deepEqual(l.map((r) => r.incredere), ['explicit', 'explicit', 'repetat', 'repetat'], 'cele sigure stau primele');
});

test('omul confirmă sau șterge: confirmata devine explicită, ștearsa nu mai ajunge la agenți, dar fișierul lui rămâne neatins', () => {
  gol(); cuFisier(); const inainte = readFileSync(GUST, 'utf8'); let l = G.reguli(); const titluri = dupaText(l, 'Titlurile'), ritm = dupaText(l, 'ritmul');
  assert.deepEqual([G.schimba('confirma', { cheie: titluri.cheie }, opt).stare, dupaText(G.reguli(), 'Titlurile').incredere], ['confirmata', 'explicit']);
  G.schimba('sterge', { cheie: ritm.cheie }, opt); let pg = G.pagina(opt); assert.equal(pg.reguli.length, 3); assert.deepEqual(pg.sterse.map((r) => r.text), ['Tăieturile cad pe ritmul muzicii']); assert.doesNotMatch(G.textPentruAgent('premiere'), /ritmul/);
  assert.equal(readFileSync(GUST, 'utf8'), inainte, 'ștergerea și confirmarea nu ating fișierul lui');
  G.schimba('reda', { cheie: ritm.cheie }, opt); assert.equal(G.pagina(opt).sterse.length, 0); assert.match(G.textPentruAgent('premiere'), /ritmul/);
  // O observație din Jarvis ștearsă dispare cu totul; spusă din nou, revine.
  const o = G.schimba('noteaza', { text: 'Cadrele cu drona doar la final', domeniu: 'video' }, opt); G.schimba('sterge', { cheie: o.cheie }, opt); assert.equal(dupaText(G.pagina(opt).reguli, 'drona'), undefined); assert.equal(G.citeste().decizii.length, 0);
  G.schimba('noteaza', { text: 'Cadrele cu drona doar la final', domeniu: 'video' }, opt); assert.ok(dupaText(G.pagina(opt).reguli, 'drona'));
  assert.throws(() => G.schimba('confirma', { cheie: 'nu-exista' }, opt), /Nu găsesc regula/); assert.throws(() => G.schimba('altceva', {}, opt), /necunoscută/);
});

test('agenții de montaj și de fotografie primesc regulile domeniului lor, cu încrederea scrisă; ceilalți nimic', () => {
  gol(); cuFisier(); G.schimba('noteaza', { text: 'Răspunsuri scurte, fără explicații lungi' , domeniu: 'general' }, opt);
  const v = G.textPentruAgent('premiere'), f = G.textPentruAgent('lightroom');
  assert.match(v, /^<gustul_lui>\n/); assert.match(v, /\n<\/gustul_lui>$/); assert.match(v, /- \[spus de el\] Fără zoom-uri bruște pe cadre\n/); assert.match(v, /- \[repetat\] Tăieturile cad pe ritmul muzicii\n/); assert.match(v, /- \[văzut o dată\] Titlurile stau jos, în stânga/);
  assert.match(v, /„văzut o dată” sunt doar presupuneri/); assert.match(v, /cererea câștigă/); assert.doesNotMatch(v, /Pielea/); assert.match(v, /Răspunsuri scurte/);
  assert.match(f, /- \[spus de el\] Pielea rămâne naturală, fără retuș greu/); assert.doesNotMatch(f, /zoom/); assert.match(f, /Răspunsuri scurte/);
  for (const alt of ['documente', 'vreme', 'gmail', null, undefined, '']) assert.equal(G.textPentruAgent(alt), '', String(alt));
  assert.deepEqual(G.domeniileAgentului('jarvis-premiere'), ['video', 'general']); assert.equal(S.gustPentruAgent('premiere'), v); assert.equal(S.gustPentruAgent('documente'), '');
  gol(); assert.equal(G.textPentruAgent('premiere'), '', 'fără reguli nu se adaugă nimic la cerere');
  // Legătura din creier: regulile intră în cererea agentului, lângă ce știe deja.
  assert.match(sursa('creier.mjs'), /cunostinte: \[a && !a\.prompt \? stiut\(\)\.trim\(\) : '', a\?\.roluri\?\.length \? 'Rolul tău aici: ' \+ a\.roluri\.join\(' '\) : '', gustPentruAgent\(d\.agent\)\]\.filter\(Boolean\)\.join\('\\n\\n'\)/); // un sub-agent își primește și rolul
});

test('tura de noapte: propunerile primesc doar regulile sigure (spuse sau repetate)', async () => {
  gol(); cuFisier(); const l = G.pentruPropuneri(); assert.equal(l.length, 3); assert.ok(l.every((x) => /^\[(spus de el|repetat)\] /.test(x))); assert.ok(!l.some((x) => x.includes('Titlurile')));
  const { cererePropuneri } = await import('../noapte.mjs'), c = cererePropuneri({ proiecte: ['Clip de prezentare'], gust: l });
  assert.match(c, /<gustul_lui>\nCum îi place lui să arate lucrul; propunerile de montaj și de fotografii țin cont de asta\.\n- \[spus de el\] Fără zoom-uri bruște pe cadre\n/); assert.doesNotMatch(cererePropuneri({ proiecte: ['Clip'] }), /gustul_lui/);
  assert.match(sursa('punte-server.mjs'), /gust: \(\(\) => \{ try \{ return gustPentruPropuneri\(\); \} catch \{ return \[\]; \} \}\)\(\)/); assert.deepEqual(S.gustPentruPropuneri(), l);
});

test('propunerea de adăugiri: regulile sigure din Jarvis care lipsesc din fișier, scrise în felul fișierului, la secțiunea lor; nimic nu se scrie', () => {
  gol(); cuFisier(); const inainte = readFileSync(GUST, 'utf8');
  G.schimba('noteaza', { text: 'Fără muzică peste interviuri', domeniu: 'video' }, opt); G.schimba('noteaza', { text: 'Portretele calde, nu reci', domeniu: 'foto', explicit: false }, opt); G.schimba('noteaza', { text: 'portrete calde nu reci', domeniu: 'foto', explicit: false }, { acum: acum + 864e5 });
  G.schimba('noteaza', { text: 'Cadre cu drona la final', domeniu: 'video', explicit: false }, opt); G.schimba('noteaza', { text: 'Răspunsuri scurte | fără explicații', domeniu: 'general' }, opt); G.schimba('noteaza', { text: 'Fără zoom-uri bruște pe cadre' }, opt);
  const p = G.propunere({ acum });
  assert.deepEqual(p.adaugiri.map((a) => [a.sectiune, a.linie]), [['Montaj video', '| S | Fără muzică peste interviuri | spus lui Jarvis, 2026-03-16 |'], ['Învățate în Jarvis', '| S | Răspunsuri scurte / fără explicații | spus lui Jarvis, 2026-03-16 |'], ['Fotografii', '| P | Portretele calde, nu reci | văzut de 2 ori în Jarvis |']],
    'presupunerea văzută o dată și regula care e deja în fișier nu se propun');
  assert.equal(readFileSync(GUST, 'utf8'), inainte); assert.equal(existsSync(join(D, 'gust-inainte.md')), false);
  const nou = G.cuAdaugiri(inainte, p, p.adaugiri.map((a) => a.cheie)).split('\n');
  assert.equal(nou[nou.indexOf('| I | Titlurile stau jos, în stânga | un singur proiect |') + 1], '| S | Fără muzică peste interviuri | spus lui Jarvis, 2026-03-16 |'); assert.equal(nou[nou.indexOf('| S | Pielea rămâne naturală, fără retuș greu | spus |') + 1], '| P | Portretele calde, nu reci | văzut de 2 ori în Jarvis |');
  assert.deepEqual(nou.slice(-6), ['## Învățate în Jarvis', '', '| Nivel | Regulă | De unde știu |', '|---|---|---|', '| S | Răspunsuri scurte / fără explicații | spus lui Jarvis, 2026-03-16 |', '']);
  assert.equal(G.cuAdaugiri(inainte, p, []), inainte); assert.equal(nou.filter((x) => !inainte.split('\n').includes(x)).length, 4, 'restul fișierului rămâne rând cu rând la fel');
  // Un fișier cu liste primește liniuțe; capetele de rând Windows se păstrează.
  cuFisier('## Montaj video\r\n- Fără zoom-uri bruște pe cadre\r\n\r\n## Fotografii\r\n- Pielea rămâne naturală\r\n'); const pl = G.propunere({ acum });
  assert.deepEqual(pl.adaugiri.map((a) => a.linie), ['- Fără muzică peste interviuri', '- Răspunsuri scurte / fără explicații', '- [P] Portretele calde, nu reci']);
  const t = G.cuAdaugiri(readFileSync(GUST, 'utf8'), pl, [pl.adaugiri[0].cheie]); assert.equal(t, '## Montaj video\r\n- Fără zoom-uri bruște pe cadre\r\n- Fără muzică peste interviuri\r\n\r\n## Fotografii\r\n- Pielea rămâne naturală\r\n');
});

test('fișierul de gust se schimbă doar cu aprobarea omului, de pe calculator, și doar cu rândurile alese; înainte se păstrează o copie', () => {
  gol(); cuFisier(); const inainte = readFileSync(GUST, 'utf8');
  G.schimba('noteaza', { text: 'Fără muzică peste interviuri', domeniu: 'video' }, opt); G.schimba('noteaza', { text: 'Subtitrări mari, lizibile pe telefon', domeniu: 'video' }, opt);
  const p = G.propunere({ acum }), chei = p.adaugiri.map((a) => a.cheie); assert.equal(chei.length, 2);
  assert.throws(() => G.aplicaPropunere(chei, { acum }), /doar cu aprobarea ta/); assert.throws(() => G.aplicaPropunere(chei, { aprobat: 'da', acum }), /doar cu aprobarea ta/); assert.throws(() => G.aplicaPropunere([], { aprobat: true, acum }), /doar cu aprobarea ta/);
  assert.throws(() => G.aplicaPropunere(chei, { aprobat: true, pePC: false, acum }), /doar de pe calculator/); assert.throws(() => G.aplicaPropunere(['alta'], { aprobat: true, acum }), /nu mai sunt de făcut/);
  assert.throws(() => S.cereGust('aproba', { chei, aprobat: true }, 'telefon', acum), /doar de pe calculator/); assert.throws(() => S.cereGust('aproba', { chei }, 'calculator', acum), /doar cu aprobarea ta/);
  assert.equal(readFileSync(GUST, 'utf8'), inainte, 'niciuna dintre încercări nu a scris nimic');
  const r = S.cereGust('aproba', { chei: [chei[0]], aprobat: true }, 'calculator', acum); assert.equal(r.adaugate, 1); assert.equal(r.propunere.length, 1, 'rândul neales rămâne doar propus');
  const dupa = readFileSync(GUST, 'utf8'); assert.equal(dupa.split('\n').length, inainte.split('\n').length + 1); assert.ok(dupa.includes(p.adaugiri[0].linie)); assert.ok(!dupa.includes(p.adaugiri[1].linie));
  assert.equal(readFileSync(join(D, 'gust-inainte.md'), 'utf8'), inainte); assert.equal(dupaText(G.reguli(), p.adaugiri[0].text).sursa, 'fisier', 'regula adăugată e acum a fișierului');
  // În tot codul, fișierul lui se scrie într-un singur loc: aplicaPropunere.
  const cod = sursa('gust.mjs'); assert.equal(cod.split('writeFileSync(').length - 1, 3); assert.equal(cod.split('writeFileSync(p.fisier').length - 1, 1); assert.ok(cod.indexOf('writeFileSync(p.fisier') > cod.indexOf('export function aplicaPropunere'));
  assert.doesNotMatch(cod, /fetch\(|node:https?|node:net|node:child_process|appendFileSync|rmSync|unlinkSync/);
});

test('uneltele și serverul: gust / gust_noteaza la ambele motoare; foaia pe calculator și, fără fișier și fără propunere, pe telefon', async () => {
  gol(); cuFisier(); const [citeste, noteaza] = G.unelteGust(); assert.deepEqual([citeste.nume, citeste.citeste, noteaza.nume, noteaza.citeste], ['gust', true, 'gust_noteaza', false]);
  assert.equal(noteaza.ruleaza({ text: 'A ales varianta fără slow motion', domeniu: 'video' }, null, acum), 'Am notat (văzut o dată, video): A ales varianta fără slow motion', 'fără „explicit”, unealta notează doar o observație');
  assert.equal(noteaza.ruleaza({ text: 'Fără muzică peste interviuri', explicit: true }, null, acum), 'Am notat (spus de el, video): Fără muzică peste interviuri');
  const tot = citeste.ruleaza({}); assert.match(tot, /^- \[spus de el; video\] /); assert.match(tot, /- \[văzut o dată; video\] A ales varianta fără slow motion/); assert.doesNotMatch(citeste.ruleaza({ domeniu: 'foto' }), /zoom/);
  assert.ok(S.unelteEvidenta().some((u) => u.nume === 'gust_noteaza')); assert.match(noteaza.descriere, /fișierul lui de gust nu se atinge/);
  const { COMENZI_MICI, dePeTelefon } = await import('../mici-server.mjs'), { CERERI_TELEFON_MICI } = await import('../setari-mici.mjs');
  let r; await COMENZI_MICI['/api/gust']({}, null, (_res, cod, o) => { r = o; }); assert.deepEqual([r.tip, r.pePC, r.fisier, r.reguli.length, r.propunere.length], ['gust', true, GUST, 6, 1]); assert.ok(COMENZI_MICI['/api/gust/alege']);
  const ev = [], emite = (e) => ev.push(e); assert.deepEqual(CERERI_TELEFON_MICI.gust, { ce: 'string', date: 'object' });
  await dePeTelefon({ tip: 'gust', ce: 'stare' }, emite); assert.deepEqual([ev[0].tip, ev[0].pePC, ev[0].fisier, ev[0].areFisier, ev[0].propunere.length, ev[0].reguli.length], ['gust', false, '', true, 0, 6]);
  await dePeTelefon({ tip: 'gust', ce: 'confirma', date: { cheie: ev[0].reguli.at(-1).cheie } }, emite); assert.equal(ev[1].reguli.filter((x) => x.stare === 'confirmata').length, 1);
  await dePeTelefon({ tip: 'gust', ce: 'fisier-pune', date: { cale: GUST } }, emite); assert.deepEqual(ev[2], { tip: 'eroare', mesaj: 'Fișierul de gust se alege doar de pe calculator.' });
  await dePeTelefon({ tip: 'gust', ce: 'noteaza', date: { text: 'Culori calde la apus', domeniu: 'foto', explicit: false } }, emite); assert.equal(ev[3].reguli.find((x) => x.text === 'Culori calde la apus').incredere, 'explicit', 'ce scrie omul în foaie e spus explicit');
  assert.ok(await (async () => { const d = mkdtempSync(join(tmpdir(), 'jarvis-cp-')); writeFileSync(join(d, 'gust.json'), '{}'); const n = (await import('../copie.mjs')).aduna({ dosar: d }).map((x) => x.nume); rmSync(d, { recursive: true, force: true }); return n.includes('gust.json'); })(), 'gust.json intră în copia de siguranță');
  writeFileSync(G.FISIER, '{ stricat'); assert.deepEqual(G.citeste().decizii, []); assert.equal(readFileSync(join(D, 'gust.stricat.json'), 'utf8'), '{ stricat');
});

test('foaia Gust: butonul din meniu, textele în ambele limbi, cardul cu diferența și butonul Aprob; fișierele în pagină și în pachet', async () => {
  const { puneLimba } = await import('../web/i18n.mjs'), { TEXTE_EVIDENTA } = await import('../web/texte-evidenta.mjs'); globalThis.document = { querySelector: () => null, documentElement: {} };
  const { incredere, sursa: deUnde } = await import('../web/gust.mjs'), r = { incredere: 'repetat', sursa: 'jarvis', vazuta: 3, stare: '' };
  puneLimba('ro'); assert.equal(incredere(r), 'repetată'); assert.equal(deUnde(r), 'din ce ai spus în Jarvis · văzută de 3 ori în Jarvis'); assert.equal(incredere({ incredere: 'explicit', stare: 'confirmata' }), 'confirmată de tine'); assert.equal(deUnde({ sursa: 'fisier', sectiune: 'Montaj video', vazuta: 0 }), 'din fișierul tău, Montaj video');
  puneLimba('en'); assert.equal(incredere(r), 'repeated'); assert.equal(deUnde(r), 'from what you told Jarvis · seen 3 times in Jarvis'); assert.equal(incredere({ incredere: 'o-data', stare: '' }), 'seen once'); puneLimba('ro'); delete globalThis.document;
  const pagina = sursa('web/gust.mjs'), leg = sursa('web/evidenta.mjs');
  assert.match(leg, /\['b-gust', 'k\.g\.buton', deschideGust\]/); assert.match(pagina, /fa\('aproba', \{ chei, aprobat: true \}/); assert.match(pagina, /if \(!pePC \|\| !d\.propunere\.length\) return null/); assert.match(pagina, /textContent: '\+ ' \+ a\.linie/);
  for (const ce of ['confirma', 'sterge', 'reda', 'noteaza', 'fisier-pune']) assert.match(pagina, new RegExp(`fa\\('${ce}'`), ce);
  assert.equal(TEXTE_EVIDENTA.ro['k.g.prop.aprob'], 'Aprob'); assert.match(TEXTE_EVIDENTA.ro['k.g.prop.nota'], /Nimic nu se scrie fără aprobarea ta/);
  for (const f of ['server.mjs', 'web/sw.js']) assert.match(sursa(f), /'gust\.mjs'/, f); assert.equal(sursa('../construire/construieste.mjs').split("'gust.mjs'").length - 1, 3);
  // Fiecare text al foilor de studio e folosit undeva în pagină (cheile cu număr prin tn).
  const web = ['clienti.mjs', 'evidenta.mjs', 'bugete.mjs', 'gust.mjs'].map((f) => sursa('web/' + f)).join('\n');
  const nefolosite = Object.keys(TEXTE_EVIDENTA.ro).filter((k) => !web.includes(`'${k}'`) && !web.includes(`'${k.replace(/\.(1|n)$/, '')}'`)); assert.deepEqual(nefolosite, []);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

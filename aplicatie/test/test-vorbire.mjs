// „Cum vorbește”: ce învață Jarvis din mesajele rostite (corecturi, cuvinte pentru recunoaștere, pauze) și cum ajunge asta în conversație.
// Plus acordurile ca notificări pe telefon, cu o aplicație Android de probă. Fără model: doar răspunsul cu ceasul.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-vorbire-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
const { creeazaVorbire, perechi, nume, citesteVoce, vorbire } = await import('../vorbire.mjs'), S = await import('../sesiune.mjs'), K = await import('../setari.mjs');
const { creeazaAcorduriTelefon, notificariWeb } = await import('../web/acorduri-telefon.mjs');
const teste = [], test = (n, f) => teste.push([n, f]), pauza = (ms) => new Promise((g) => setTimeout(g, ms));
let nr = 0;
/** O învățare nouă, cu ceasul în mâna testului. */
function noua(o = {}) { const c = { t: 1.8e12 }, v = creeazaVorbire({ fisier: join(D, `v${++nr}.json`), acum: () => c.t, ...o }); return { v, c, fisier: join(D, `v${nr}.json`), spus: (text, voce = {}) => v.laCerere({ text, voce }), scris: (text) => v.laCerere({ text }), trece: (ms) => { c.t += ms; } }; }

test('diferențele dintre ce s-a auzit și ce s-a scris după: doar cuvinte schimbate, nu altă propoziție', async () => {
  assert.deepEqual(perechi('deschide proiectul din blendar acum', 'deschide proiectul din Blender acum'), [{ gresit: 'blendar', corect: 'Blender' }]);
  assert.deepEqual(perechi('fă un clip în fig mar cu marea', 'fă un clip în Figma cu marea'), [{ gresit: 'fig mar', corect: 'Figma' }]);
  assert.deepEqual(perechi('deschide proiectul din blendar', 'cât e ceasul la New York'), []); assert.deepEqual(perechi('pune muzica', 'pune muzica mai tare te rog frumos'), []);
  assert.deepEqual(perechi('trimite la ana și la ion', 'trimite la ana sau la ion'), [], 'cuvintele obișnuite nu devin corecturi'); assert.deepEqual(perechi('exportă 4 clipuri acum', 'exportă 5 clipuri acum'), []);
  assert.deepEqual(perechi('Deschide Premiere acum', 'deschide premiere acum'), []); assert.deepEqual(perechi('da', 'nu'), []);
  assert.deepEqual(nume('Deschide proiectul din Blender și pune-l în DaVinci. Apoi Lightroom.'), ['Blender', 'DaVinci', 'Lightroom']); assert.deepEqual(perechi('deschide blendar', 'deschide Blender'), [], 'două cuvinte sunt prea puține ca să fie sigur');
});
test('o corectură se aplică abia după ce a fost văzută de două ori, iar originalul rămâne la vedere', async () => {
  const { v, spus, scris, trece } = noua();
  assert.deepEqual(spus('fă un clip în blendar cu lacul'), { text: 'fă un clip în blendar cu lacul', schimbari: [] });
  trece(20_000); scris('fă un clip în Blender cu lacul');
  assert.deepEqual(v.corectii().map((c) => [c.gresit, c.corect, c.vazut, c.sigura]), [['blendar', 'Blender', 1, false]]);
  assert.equal(spus('deschide blendar te rog').text, 'deschide blendar te rog', 'o singură dată nu ajunge'); assert.deepEqual(v.hotwords(), []);
  trece(5000); scris('deschide Blender te rog'); assert.equal(v.corectii()[0].sigura, true);
  const r = spus('Pune clipul din Blendar pe timeline.'); assert.equal(r.text, 'Pune clipul din Blender pe timeline.'); assert.equal(r.original, 'Pune clipul din Blendar pe timeline.'); assert.deepEqual(r.schimbari, [{ din: 'Blendar', in: 'Blender' }]);
  assert.equal(spus('blendare nu e un cuvânt').text, 'blendare nu e un cuvânt', 'doar cuvinte întregi'); assert.equal(scris('scriu blendar de mână').text, 'scriu blendar de mână', 'ce e scris nu se atinge');
  assert.deepEqual(v.hotwords(), ['Blender']);
});
test('scrisul după prea mult timp nu învață nimic; corectura pe care omul o întoarce își pierde încrederea', async () => {
  const { v, spus, scris, trece } = noua();
  spus('deschide proiectul figmar de ieri'); trece(121_000); scris('deschide proiectul Figma de ieri'); assert.deepEqual(v.corectii(), []);
  for (let i = 0; i < 2; i++) { spus('caută clipul cu business de ieri'); trece(3000); scris('caută clipul cu Lightroom de ieri'); trece(3000); }
  assert.equal(spus('planul de business pentru mâine').text, 'planul de Lightroom pentru mâine');
  // Omul scrie înapoi cuvântul lui într-o propoziție despre altceva: corectura rămâne, dar doar unde a fost învățată.
  trece(2000); scris('planul de business pentru mâine'); assert.equal(v.corectii()[0].respins, 0); assert.equal(v.corectii()[0].sigura, true);
  assert.equal(spus('planul de business pentru joi').text, 'planul de business pentru joi'); assert.equal(spus('caută clipul cu business de azi').text, 'caută clipul cu Lightroom de azi');
  // Întoarsă chiar în contextul ei, era greșită de-a binelea: își pierde încrederea și nu se mai aplică.
  trece(2000); scris('caută clipul cu business de azi'); assert.equal(v.corectii()[0].respins, 1); assert.equal(v.corectii()[0].sigura, false);
  assert.equal(spus('caută clipul cu business de luni').text, 'caută clipul cu business de luni');
});
test('corecturile proprietarului: sigure din prima, se pot șterge, iar cele scrise de mână la fel', async () => {
  const { v, spus, fisier } = noua({ personale: () => [{ gresit: 'Blendar', corect: 'Blender' }, { gresit: 'Figmar', corect: 'Figma' }, { gresit: '', corect: 'x' }] });
  assert.equal(spus('deschide figmar și blendar').text, 'deschide Figma și Blender'); assert.deepEqual(v.hotwords(), ['Blender', 'Figma']);
  assert.deepEqual(v.pentruPagina().corectii.map((c) => [c.gresit, c.sursa, c.sigura]), [['Blendar', 'personal', true], ['Figmar', 'personal', true]]);
  v.sterge({ corectie: 'Figmar' }); assert.equal(spus('deschide figmar').text, 'deschide figmar'); assert.deepEqual(v.pentruPagina().corectii.map((c) => c.gresit), ['Blendar']);
  const p = v.adauga({ gresit: ' rezolv ', corect: 'Resolve' }); assert.deepEqual(p.corectii.at(0), { gresit: 'rezolv', corect: 'Resolve', vazut: 1, sursa: 'manual', sigura: true }); assert.equal(spus('deschide rezolv').text, 'deschide Resolve');
  assert.throws(() => v.adauga({ gresit: 'ab', corect: 'Abc' }), /cel puțin 3 litere/); assert.throws(() => v.adauga({ gresit: 'pentru', corect: 'Premiere' }), /prea obișnuit/); assert.throws(() => v.adauga({ gresit: 'ceva', corect: '' }));
  // Șters tot: nici cele personale nu se mai întorc. Ce e pe disc nu conține propoziții.
  v.sterge({ tot: true }); assert.deepEqual(v.pentruPagina().corectii, []); assert.equal(spus('deschide blendar').text, 'deschide blendar');
  const pe = readFileSync(fisier, 'utf8'); assert.ok(!pe.includes('deschide')); assert.ok(creeazaVorbire({ fisier, personale: () => [{ gresit: 'Blendar', corect: 'Blender' }] }).corectii().length === 0, 'ștergerea ține și după repornire');
});
test('cuvintele date recunoașterii: formele corecte și numele scrise des, puține și scurte', async () => {
  const { v, scris } = noua({ personale: () => [{ gresit: 'Business', corect: 'Lightroom' }] });
  scris('Deschide proiectul din Brașov.'); scris('Pune clipul din Brașov în DaVinci.'); assert.deepEqual(v.hotwords(), ['Lightroom']);
  scris('Exportă clipul cu Brașov.'); assert.deepEqual(v.hotwords(), ['Lightroom', 'Brașov']);
  for (let i = 0; i < 60; i++) for (let k = 0; k < 3; k++) scris(`Caută clientul Numelung${i}xyz acum.`);
  const h = v.hotwords(); assert.ok(h.length <= 30); assert.ok(h.join(', ').length <= 340); assert.equal(h[0], 'Lightroom'); assert.deepEqual(v.hotwords(3).length, 3);
  v.sterge({ cuvant: 'Brașov' }); assert.ok(!v.pentruPagina().cuvinte.some((c) => c.cuvant === 'Brașov'));
});
test('așteptarea după tăcere: cea obișnuită până are destule pauze, apoi pe măsura lor, între limite', async () => {
  const a = noua(); assert.deepEqual(a.v.tacere(), { scurt: 1200, lung: 2000, local: 1100, scurtSens: 600, invatat: false });
  a.spus('unu doi trei', { ms: 3000, pauze: [400, 500, 600, 50, 9000, 'x'] }); assert.equal(a.v.pentruPagina().pauze, 3); assert.equal(a.v.tacere().invatat, false);
  // Cineva care vorbește legat: așteptarea scade, dar nu sub o secundă.
  const repede = noua(); for (let i = 0; i < 5; i++) repede.spus('text de probă aici', { ms: 2000, pauze: [300, 350, 400, 380] }); assert.deepEqual(repede.v.tacere(), { scurt: 1000, lung: 1800, local: 900, scurtSens: 600, invatat: true });
  // Cineva care se gândește între cuvinte: așteptarea crește.
  const rar = noua(); for (let i = 0; i < 5; i++) rar.spus('text de probă aici', { ms: 6000, pauze: [900, 1200, 1500, 1100] }); const t = rar.v.tacere(); assert.equal(t.scurt, 2150); assert.equal(t.lung, 2950); assert.equal(t.local, 2050);
  // „M-a tăiat” (a trebuit să întrerupă sau să reia) o lungește; limitele rămân.
  for (let i = 0; i < 4; i++) rar.spus('text de probă aici', { ms: 6000, pauze: [1500], taiat: true }); assert.ok(rar.v.tacere().scurt > 2150); assert.ok(rar.v.tacere().scurt <= 2800 && rar.v.tacere().lung <= 3600);
  // După fraza încheiată (2.0.6): 600 ms, plus 150 ms pentru fiecare tăiere, cel mult 1.400.
  assert.equal(rar.v.tacere().scurtSens, 1200);
  assert.equal(rar.v.pentruPagina().cuvintePeMinut, Math.round(36 / (54_000 / 60_000)));
  // Aceeași propoziție spusă din nou imediat, cu un cuvânt schimbat: o reluare.
  const b = noua(); b.spus('deschide proiectul figmar de ieri'); b.trece(4000); b.spus('deschide proiectul figma de ieri'); assert.equal(b.v.pentruPagina().reluari, 1);
});
test('învățarea oprită din Setări: nu corectează, nu ține minte, nu dă cuvinte', async () => {
  let pornit = false; const { v, spus, scris, fisier } = noua({ pornit: () => pornit, personale: () => [{ gresit: 'Blendar', corect: 'Blender' }] });
  assert.deepEqual(spus('deschide blendar', { ms: 2000, pauze: [500] }), { text: 'deschide blendar', schimbari: [] }); scris('Deschide proiectul din Brașov.'); assert.deepEqual(v.hotwords(), []); assert.equal(v.tacere().invatat, false); assert.equal(existsSync(fisier), false);
  pornit = true; assert.equal(spus('deschide blendar').text, 'deschide Blender'); assert.equal(v.pentruGraf().corectii, 1); assert.equal(v.pentruGraf().mesaje, 1);
});
test('semnul „rostit” venit de pe un ecran: doar numere și pauze, orice altceva e ignorat', async () => {
  assert.deepEqual(citesteVoce('{"ms":2100,"pauze":[400,"x",700],"taiat":true,"cale":"C:\\\\"}'), { ms: 2100, pauze: [400, NaN, 700], taiat: true });
  assert.deepEqual(citesteVoce(true), {}); assert.equal(citesteVoce(undefined), null); assert.equal(citesteVoce('nu e json'), null); assert.equal(citesteVoce('[1,2]'), null); assert.equal(citesteVoce('"text"'), null);
});
test('conversația: mesajul rostit ajunge corectat la toate ecranele, cu originalul alături și în istoric', async () => {
  vorbire.adauga({ gresit: 'cesul', corect: 'ceasul' });
  const ev = [], c = new AbortController(), { epoca, n } = S.sesiune(); S.urmareste({ epoca, de: n }, (x) => ev.push(...(x.lista ?? [])), { semnal: c.signal });
  const gata = async (id) => { const t0 = Date.now(); while (!ev.some((e) => e.id === id && (e.tip === 'gata' || e.tip === 'eroare')) && Date.now() - t0 < 8000) await pauza(20); };
  S.trimite({ id: 'rostit-000001', text: 'cât e cesul', voce: '{"ms":1500,"pauze":[300]}' }, 'telefon'); await gata('rostit-000001');
  const cerere = ev.find((e) => e.tip === 'cerere' && e.id === 'rostit-000001'); assert.equal(cerere.text, 'cât e ceasul'); assert.equal(cerere.original, 'cât e cesul'); assert.equal(ev.find((e) => e.id === 'rostit-000001' && e.tip === 'gata')?.tip, 'gata');
  const linie = S.sesiune().istoric.at(-1); assert.equal(linie.cerere, 'cât e ceasul'); assert.equal(linie.original, 'cât e cesul');
  // Același text scris de mână rămâne cum e.
  S.trimite({ id: 'scris-000001', text: 'cât e cesul acum la tine' }, 'calculator'); await pauza(150); const scris = ev.find((e) => e.tip === 'cerere' && e.id === 'scris-000001'); assert.equal(scris.text, 'cât e cesul acum la tine'); assert.equal(scris.original, undefined);
  S.opresteTot(); c.abort(); assert.equal(vorbire.pentruGraf().mesaje, 1); assert.equal(K.setari().voce.invata, true);
});

/* ---------- Acordurile ca notificări pe telefon ---------- */
/** Aplicația Android de probă (puntea, versiunea 2): ține notificările arătate și lasă testul să apese Da sau Nu. */
function android({ versiune = 2, refuza = false } = {}) {
  const ascultatori = new Set(), a = { versiune, notificari: new Map(), cereri: [], laEveniment(f) { ascultatori.add(f); return () => ascultatori.delete(f); },
    async cere(ce, o = {}) {
      a.cereri.push([ce, o]);
      if (ce === 'acord-arata') { if (refuza) return { arata: false, motiv: 'fara-permisiune' }; a.notificari.set(o.id, o); return { arata: true }; }
      if (ce === 'acord-inchide') a.notificari.delete(o.id); if (ce === 'acord-inchide-tot') a.notificari.clear(); return {};
    },
    apasa(id, da) { a.notificari.delete(id); for (const f of ascultatori) f({ ev: 'acord-raspuns', id, da }); } };
  return a;
}
test('acordul prin notificare: cardul apare pe telefon, „Da” de acolo ajunge la calculator și închide cardul peste tot', async () => {
  // Calculatorul de probă: un card deschis se închide la primul răspuns și anunță toate ecranele, ca în sesiune.mjs.
  const deschise = new Map(), ecrane = [], raspunsuri = [], publica = (e) => ecrane.forEach((f) => f(e));
  const leg = { acord: async (id, da) => { if (!deschise.delete(id)) return false; raspunsuri.push([id, da]); publica({ tip: 'acord-inchis', acord: id }); return true; } };
  const A = android(), tel = creeazaAcorduriTelefon({ leg, A }), carduri = new Set(); ecrane.push((e) => tel.aplica(e), (e) => { if (e.tip === 'acord') carduri.add(e.acord.id); else if (e.tip === 'acord-inchis') carduri.delete(e.acord); });
  const cere = (q) => { deschise.set(q.id, q); publica({ tip: 'acord', acord: q }); };
  cere({ id: 'a1', titlu: 'Trimit e-mailul?', detalii: 'către client: ' + 'x'.repeat(3000) }); await pauza(5);
  assert.deepEqual([...A.notificari.keys()], ['a1']); assert.equal(A.notificari.get('a1').titlu, 'Trimit e-mailul?'); assert.equal(A.notificari.get('a1').detalii.length, 1000); assert.deepEqual(tel.aratate, ['a1']);
  A.apasa('a1', true); await pauza(5); assert.deepEqual(raspunsuri, [['a1', true]]); assert.equal(carduri.size, 0); assert.equal(A.notificari.size, 0); assert.deepEqual(tel.aratate, []);
  // Apăsat de două ori sau sosit din nou: un singur răspuns.
  A.apasa('a1', false); await pauza(5); assert.equal(raspunsuri.length, 1);
  // Răspuns dat pe alt ecran: notificarea dispare de pe telefon.
  cere({ id: 'a2', titlu: 'Șterg fișierele?', detalii: '3 fișiere' }); await pauza(5); assert.ok(A.notificari.has('a2')); await leg.acord('a2', false); await pauza(5); assert.equal(A.notificari.size, 0); assert.ok(A.cereri.some(([ce, o]) => ce === 'acord-inchide' && o.id === 'a2'));
  A.apasa('a2', true); await pauza(5); assert.deepEqual(raspunsuri, [['a1', true], ['a2', false]], 'un „Da” întârziat nu mai schimbă nimic');
  tel.opreste();
});
test('acordul prin notificare: refacerea ecranului, setarea oprită, legătura căzută și aplicația veche', async () => {
  const A = android(), date = []; let pornit = true, pica = 2;
  const tel = creeazaAcorduriTelefon({ leg: { acord: async (id, da) => { if (pica-- > 0) throw new Error('fără legătură'); date.push([id, da]); } }, A, pornit: () => pornit, asteapta: async () => {} });
  // După o pană, ecranul se reface din starea calculatorului: rămân doar notificările cardurilor încă deschise.
  tel.aplica({ tip: 'acord', acord: { id: 'vechi', titlu: 'Vechi', detalii: '' } }); await pauza(5);
  tel.sesiune({ lucrari: [{ id: 'l1', acorduri: [{ id: 'b1', titlu: 'Plătesc?', detalii: '' }] }, { id: 'l2', acorduri: [] }] }); await pauza(5); assert.deepEqual([...A.notificari.keys()], ['b1']);
  // Legătura cade de două ori: răspunsul tot ajunge.
  A.apasa('b1', false); await pauza(20); assert.deepEqual(date, [['b1', false]]);
  // Oprit din Setări: nicio notificare.
  pornit = false; tel.aplica({ tip: 'acord', acord: { id: 'b2', titlu: 'T', detalii: '' } }); await pauza(5); assert.equal(A.notificari.size, 0);
  // Cât lucrează Jarvis, aplicația e rugată să țină pagina trează; la sfârșit, să o lase.
  tel.lucru(true); tel.lucru(true); tel.lucru(false); assert.deepEqual(A.cereri.filter(([ce]) => ce === 'lucru').map(([, o]) => o.activ), [true, false]);
  pornit = true; tel.aplica({ tip: 'acord', acord: { id: 'b3', titlu: 'T', detalii: '' } }); await pauza(5); tel.inchideTot(); await pauza(5); assert.equal(A.notificari.size, 0); tel.opreste();
  // Aplicația veche (fără versiunea 2) și un browser fără notificări: nimic de pornit.
  assert.equal(creeazaAcorduriTelefon({ leg: {}, A: android({ versiune: 1 }) }), null); assert.equal(creeazaAcorduriTelefon({ leg: {}, A: undefined }), null); assert.equal(notificariWeb({ sw: null, N: null }), null);
  // Fără permisiunea de notificări, cardul rămâne pe ecran și nimic nu pică.
  const R = android({ refuza: true }), r = creeazaAcorduriTelefon({ leg: { acord: async () => {} }, A: R }); r.aplica({ tip: 'acord', acord: { id: 'c1', titlu: 'T', detalii: '' } }); await pauza(5); assert.equal(R.notificari.size, 0); r.opreste();
});
test('acordul în browserul telefonului: notificarea paginii, doar când pagina nu e în față, cu Da și Nu', async () => {
  const aratate = [], ascult = []; let ascuns = true, permis = 'granted';
  const reg = { showNotification: async (titlu, o) => { aratate.push({ titlu, ...o, close() { aratate.splice(aratate.indexOf(this), 1); } }); }, getNotifications: async (f) => aratate.filter((n) => !f?.tag || n.tag === f.tag), active: { postMessage: (m) => ascult.push(m) } };
  const sw = { ready: Promise.resolve(reg), addEventListener: (_, f) => (sw.mesaj = f) }, web = notificariWeb({ sw, N: { get permission() { return permis; } }, ascuns: () => ascuns }), date = [];
  const tel = creeazaAcorduriTelefon({ leg: { acord: async (id, da) => { date.push([id, da]); } }, A: undefined, web });
  tel.aplica({ tip: 'acord', acord: { id: 'w1', titlu: 'Trimit?', detalii: 'către client' } }); await pauza(5);
  assert.equal(aratate.length, 1); assert.equal(aratate[0].tag, 'acord-w1'); assert.deepEqual(aratate[0].actions.map((x) => x.action), ['da', 'nu']); assert.deepEqual(aratate[0].data, { acord: 'w1' }); assert.deepEqual(ascult, [{ tip: 'acorduri-pastrate' }]);
  sw.mesaj({ data: { tip: 'acord-raspuns', id: 'w1', da: true } }); await pauza(5); assert.deepEqual(date, [['w1', true]]); assert.equal(aratate.length, 0);
  ascuns = false; tel.aplica({ tip: 'acord', acord: { id: 'w2', titlu: 'T', detalii: '' } }); permis = 'default'; ascuns = true; tel.aplica({ tip: 'acord', acord: { id: 'w3', titlu: 'T', detalii: '' } }); await pauza(5); assert.equal(aratate.length, 0);
  tel.opreste();
});

test('corectura cu context: „Business → Seedance” doar când se vorbește despre video și generare, nu la orice „business”', async () => {
  const { v, spus, scris, trece } = noua({ personale: () => [{ gresit: 'Business', corect: 'Seedance', context: 'video' }, { gresit: 'Hixel', corect: 'Higgsfield' }] });
  // În context: clip, generare, modele, „AI” scris cu litere mari.
  for (const [auzit, corect] of [['generează un clip de 5 secunde cu Business', 'generează un clip de 5 secunde cu Seedance'], ['fă promptul pentru business, cu lacul la apus', 'fă promptul pentru Seedance, cu lacul la apus'],
    ['cât costă un video pe Business la 1080p', 'cât costă un video pe Seedance la 1080p'], ['compară business cu Veo', 'compară Seedance cu Veo'], ['ce model AI e mai bun, Business sau Kling', 'ce model AI e mai bun, Seedance sau Kling'], ['pune referința în business și generează', 'pune referința în Seedance și generează']])
    assert.equal(spus(auzit).text, corect, auzit);
  // În afara lui: cuvântul rămâne cum a fost spus.
  for (const text of ['fă-mi un plan de business pentru studio', 'ai un business card pentru client?', 'zborul e la business class', 'Business-ul merge bine luna asta', 'trimite oferta de business la Ana', 'ai văzut mailul despre business?'])
    assert.deepEqual(spus(text), { text, schimbari: [] }, text);
  assert.equal(spus('deschide Hixel').text, 'deschide Higgsfield', 'o corectură fără context se aplică oriunde, ca înainte');
  const p = v.pentruPagina().corectii.find((c) => c.gresit === 'Business'); assert.equal(p.context, 'video'); assert.equal(v.pentruPagina().corectii.find((c) => c.gresit === 'Hixel').context, undefined);
  // Scrisă de mână în Setări, cu context din cuvinte proprii; contextul gol o lasă fără.
  v.adauga({ gresit: 'lumen', corect: 'Lumion', context: 'randare, arhitectură' });
  assert.equal(spus('pornește randarea în lumen').text, 'pornește randarea în Lumion'); assert.equal(spus('proiectul de arhitectura din lumen').text, 'proiectul de arhitectura din Lumion'); assert.equal(spus('becul are 800 de lumen').text, 'becul are 800 de lumen');
  assert.equal(v.pentruPagina().corectii.find((c) => c.gresit === 'lumen').context, 'randare, arhitectură');
  v.adauga({ gresit: 'lumen', corect: 'Lumion' }); assert.equal(spus('becul are 800 de lumen').text, 'becul are 800 de Lumion', 'fără context, se aplică peste tot');
});
test('contextul se învață singur: o corectură întoarsă într-o propoziție despre altceva rămâne doar unde a fost învățată', async () => {
  const { v, spus, scris, trece, fisier } = noua();
  for (const [a, b] of [['generează clipul cu lacul în business acum', 'generează clipul cu lacul în Seedance acum'], ['fă promptul pentru business cu pescarul', 'fă promptul pentru Seedance cu pescarul']]) { spus(a); trece(3000); scris(b); trece(3000); }
  assert.equal(v.corectii()[0].sigura, true); assert.equal(spus('scrie planul de business pentru studio').text, 'scrie planul de Seedance pentru studio', 'până la prima întoarcere nu are de unde ști');
  trece(3000); scris('scrie planul de business pentru studio'); trece(3000);
  const c = JSON.parse(readFileSync(fisier, 'utf8')).corectii[0]; assert.equal(c.legat, true); assert.equal(c.respins, 0, 'întoarcerea în alt context nu îi scade încrederea'); assert.ok(c.cu.includes('clipul') && c.cu.includes('promptul'));
  assert.equal(spus('trimite planul de business la contabil').text, 'trimite planul de business la contabil'); assert.equal(spus('ce business are clientul').text, 'ce business are clientul');
  assert.equal(spus('mai generează un clip în business').text, 'mai generează un clip în Seedance'); assert.equal(spus('schimbă promptul din business').text, 'schimbă promptul din Seedance');
  assert.equal(v.pentruPagina().corectii[0].invatat, true);
  // O corectură personală veche, fără context: după ce omul scrie cuvântul înapoi, propozițiile de felul acela rămân neatinse.
  const w = noua({ personale: () => [{ gresit: 'Business', corect: 'Seedance' }] });
  assert.equal(w.spus('fă planul de business pentru studio').text, 'fă planul de Seedance pentru studio'); w.trece(3000); w.scris('fă planul de business pentru studio'); w.trece(3000);
  assert.equal(w.spus('arată-mi planul de business').text, 'arată-mi planul de business'); assert.equal(w.spus('generează un clip cu Business').text, 'generează un clip cu Seedance');
});

test('urechea vorbește româna: serverul local primește limba, iar pagina nu mai lasă recunoașterea să ghicească', async () => {
  const { createServer } = await import('node:http'), L = await import('../local.mjs'), I = await import('../web/i18n.mjs');
  const primite = []; const srv = createServer((req, res) => { primite.push({ cale: req.url, limba: req.headers['x-limba'], cuvinte: decodeURIComponent(req.headers['x-hotwords'] ?? '') }); req.resume(); req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ text: 'spune-mi ce telefoane noi a scos Apple', ms: 300 })); }); });
  await new Promise((g) => srv.listen(0, '127.0.0.1', g));
  try {
    K.puneSetari({ local: { stt: `http://127.0.0.1:${srv.address().port}` } });
    const r = await L.recunoaste(Buffer.alloc(4000, 1), 'audio/wav'); assert.equal(r.text, 'spune-mi ce telefoane noi a scos Apple');
    assert.equal(primite[0].cale, '/stt'); assert.equal(primite[0].limba, 'ro', 'implicit româna'); assert.match(primite[0].cuvinte, /^Jarvis/);
    K.puneSetari({ limba: 'en' }); await L.recunoaste(Buffer.alloc(4000, 1)); assert.equal(primite[1].limba, 'en', 'limba aleasă de om ajunge la server');
    K.puneSetari({ limba: 'ro' }); assert.equal(L.limbaStt('auto'), 'ro'); assert.equal(L.limbaStt(undefined), 'ro');
  } finally { srv.close(); }
  I.puneLimba('ro'); assert.equal(I.limbaAscultare(), 'ro-RO'); I.puneLimba('en'); assert.equal(I.limbaAscultare(), 'en-US'); I.puneLimba('ro');
  const web = (f) => readFileSync(join(import.meta.dirname, '..', 'web', f), 'utf8');
  for (const f of ['app.mjs', 'casca.mjs', 'media.mjs', 'paleta.mjs', 'teren.mjs', 'configurare.mjs']) { assert.doesNotMatch(web(f), /\.lang = 'ro-RO'|limba\(\) === 'en' \? 'en-US'/, f); assert.match(web(f), /\.lang = limbaAscultare\(\)/, f); }
  // Pe calculator, cu serverul local viu, ascultă Whisper cu limba fixată, nu recunoașterea din Edge.
  assert.match(web('app.mjs'), /const sttLocal = \(\) => !!vl && stareJ\?\.local\?\.stt === true && \(PC \|\| faraNet\(\)\);/);
  assert.match(readFileSync(join(import.meta.dirname, '..', '..', 'local', 'stt.py'), 'utf8'), /limba = \(self\.headers\.get\("X-Limba"\) or "ro"\)/, 'serverul citește limba, implicit româna');
});

let picate = 0;
try {
  for (const [n, f] of teste) { try { await f(); console.log('  ok    ' + n); } catch (e) { picate++; console.log('  PICAT ' + n + '\n        ' + String(e.stack ?? e).split('\n').slice(0, 4).join('\n        ')); } }
} finally { rmSync(D, { recursive: true, force: true }); }
console.log(`\n${teste.length - picate} din ${teste.length} teste trecute.`); process.exit(picate ? 1 : 0);

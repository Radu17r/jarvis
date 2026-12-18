// „Teren”, legat de server într-un singur loc: paznicul cardurilor și sănătatea discurilor, notele de filmare, orele pe proiect,
// vremea pentru cadre și vânt cu jurnalul de ieșiri, modul cască și telefonul ca telecomandă pentru previzualizările din Studio.
// server.mjs îl leagă cu câteva rânduri; logica stă în card.mjs, note-filmare.mjs, ore-proiect.mjs, vant.mjs și teren-setari.mjs.
import { statSync } from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';
import { ps } from './config.mjs';
import { ceasActiv, poarta, pornit } from './module.mjs';
import { alegeDosar as alegeNativ, scriptDosar } from './alegeri-native.mjs';
import * as K from './clienti.mjs';
import * as C from './card.mjs';
import * as N from './note-filmare.mjs';
import * as O from './ore-proiect.mjs';
import * as V from './vant.mjs';
import * as P from './previzualizare.mjs';
import { linisteActiva, reincarcaCalendar } from './liniste.mjs';
import { lucrari } from './lucrari.mjs';
import { puneSetariTeren, setariTeren } from './teren-setari.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)

// De pe telefon se văd toate și se fac cele care nu cer o cale de pe calculator (destinația, un dosar ales).
const DE_PE_TELEFON = new Set(['stare', 'card-copiaza', 'card-opreste', 'sanatate', 'nota', 'nota-sterge', 'note-lista', 'ore-proiect-nou', 'ore-porneste', 'ore-opreste', 'ore-adauga', 'ore-sterge', 'ore-intrari',
  'vreme-loc', 'vreme-loc-sterge', 'vreme-cadru', 'vreme-cadru-sterge', 'vreme-cauta', 'iesire', 'iesire-sterge', 'casca', 'tc-comanda', 'tc-marcheaza', 'note-decalaj']);
let semnaleaza = () => {}, anunta = () => {}, intreaba = null, ceasuri = [], copiere = null, ultimaCautare = null, tc = null, oreCache = null;
const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const pc = (dePe) => dePe === 'calculator';
const doarPC = (dePe) => { if (!pc(dePe)) throw new Error('Asta se face doar de pe calculator.'); };
const semn = (ce, extra = {}) => semnaleaza({ tip: 'teren', ce, ...extra });
// Fereastra de alegere a unui dosar, în fața tuturor (alegeri-native.mjs). Renunțarea întoarce un text gol.
export const ALEGE_DOSAR = scriptDosar;
async function alegeDosar(titlu) { return alegeNativ(titlu); }
/** O cale scrisă de mână: trebuie să fie un dosar care există pe calculator. */
export function dosarScris(v) {
  const c = String(v ?? '').trim().replace(/^"(.*)"$/, '$1'); if (!c) throw new Error('Scrie calea dosarului, de exemplu D:\\Copii carduri.');
  if (!isAbsolute(c)) throw new Error('Scrie calea întreagă, cu litera discului, de exemplu D:\\Copii carduri.');
  let st = null; try { st = statSync(c); } catch {} if (!st?.isDirectory()) throw new Error(`Nu găsesc dosarul „${c.slice(0, 120)}”.`);
  return resolve(c);
}
/** Un proiect nou, direct din Ore: clientul se găsește după nume sau se face; fără client, „Proiecte proprii”. Întoarce id-ul proiectului. */
function proiectNou({ titlu, client }) {
  const t = String(titlu ?? '').trim(); if (!t) throw new Error('Scrie numele proiectului.');
  const nume = String(client ?? '').trim() || 'Proiecte proprii', simplu = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const d = K.citeste(), c = d.clienti.find((x) => simplu(x.nume) === simplu(nume)) ?? K.schimba('client-pune', { nume });
  const p = c.proiecte?.find((x) => simplu(x.titlu) === simplu(t)) ?? K.schimba('proiect-pune', { client: c.id, titlu: t });
  return { id: p.id, titlu: p.titlu, client: c.nume };
}

/* ---------- Ce arată foaia ---------- */
const faraCale = (r) => ({ ...r, sursa: basename(r.sursa) || r.sursa.slice(0, 3), destinatie: basename(r.destinatie), raport: '' });
async function ore() { oreCache = await O.socoteste({ tipar: setariTeren().ore.aplicatii }); return oreCache; }
/** Tot ce arată foaia Teren. Căile de pe calculator ajung doar la pagina de pe calculator. */
export async function stareTeren(dePe = 'calculator') {
  const s = setariTeren(), cuCai = pc(dePe), discuri = C.litereAcum().map((d) => ({ ...d, semne: C.semneCard(d.disc + '\\') }));
  const istoric = C.copieri().slice(0, 10);
  return { tip: 'teren',
    card: { discuri, copiere: copiere ? (cuCai ? copiere.stare : faraCale(copiere.stare)) : null, istoric: cuCai ? istoric : istoric.map(faraCale), sanatate: C.ultimaSanatate(), plan: C.planCopie({ discuri, faraCopie: s.card.faraCopie }), areDestinatie: !!s.card.destinatie },
    note: { lista: N.note().slice(0, 60) },
    ore: { proiecte: await ore(), cronometru: O.cronometru() },
    vreme: { ultima: ultimaCautare, iesiri: V.iesiri().slice(0, 40), tipare: V.tipare() },
    tc, setari: cuCai ? s : { ...s, card: { ...s.card, destinatie: s.card.destinatie ? basename(s.card.destinatie) : '' } } };
}

/* ---------- Copierea unui card ---------- */
/** Pornește copierea cu verificare. O singură copiere o dată. Anunță verdictul la sfârșit. */
function pornesteCopierea({ sursa, eticheta = '' }) {
  if (copiere) throw new Error('Copiez deja un card. Așteaptă să termin sau oprește copierea.');
  const baza = setariTeren().card.destinatie; if (!baza) throw new Error('Alege întâi destinația copiilor, de pe calculator (Teren › Card).');
  const opreste = new AbortController(), id = 'card:' + Date.now(), titlu = `Copiez ${eticheta || basename(sursa) || sursa}`;
  copiere = { opreste, stare: { id, sursa, destinatie: baza, facut: 0, total: 0, fisier: '', inceput: new Date().toISOString() } };
  lucrari.pune({ id, fel: 'copie', titlu, stare: 'ruleaza', progres: 0, detalii: 'pregătesc lista' }); semn('card');
  let ultimSemn = 0;
  C.copiaza({ sursa, baza, eticheta, semnal: opreste.signal, laProgres: (p) => { Object.assign(copiere.stare, p); lucrari.pune({ id, fel: 'copie', titlu, stare: 'ruleaza', progres: p.total ? p.facut / p.total : null, detalii: p.fisier }); if (Date.now() - ultimSemn > 2000) { ultimSemn = Date.now(); semn('card-progres', { progres: { facut: p.facut, total: p.total } }); } } })
    .then((r) => {
      lucrari.pune({ id, fel: 'copie', titlu, stare: r.verdict === 'sigur' ? 'gata' : r.verdict === 'oprit' ? 'oprit' : 'eroare', detalii: r.verdict === 'sigur' ? 'copiat sigur' : r.verdict === 'oprit' ? 'oprit' : `${r.probleme.length} probleme` });
      anunta(textVerdict(r), { panou: 'teren-card' });
    }, (e) => { lucrari.pune({ id, fel: 'copie', titlu, stare: 'eroare', detalii: String(e.message).slice(0, 120) }); anunta(`Nu am copiat cardul: ${e.message}`, { panou: 'teren-card' }); })
    .finally(() => { copiere = null; semn('card'); });
  return id;
}
const gb = (o) => (o / 1073741824).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' GB';
export function textVerdict(r) {
  if (r.verdict === 'sigur') return `Copiat sigur: ${cate(r.fisiere, '1 fișier', 'fișiere')}, ${gb(r.octeti)}, fiecare verificat după sumă, în ${r.destinatie}. Abia acum poți formata cardul, din cameră. Eu nu formatez și nu șterg nimic de pe el.`;
  if (r.verdict === 'oprit') return `Am oprit copierea: copia din ${r.destinatie} NU e întreagă. Nu formata cardul.`;
  return `Probleme la copiere: ${r.verificate} din ${cate(r.fisiere, '1 fișier', 'fișiere')} verificate, ${r.probleme.length} cu probleme (de exemplu ${r.probleme[0]?.rel || 'copia întreagă'}: ${r.probleme[0]?.motiv}). Copia NU e sigură; nu formata cardul. Raportul e în ${r.destinatie}.`;
}
/** Un card nou: întrebarea vine ca un card de acord (pe telefon, notificare cu Da și Nu), cu destinația scrisă în ea. Fără destinație, doar un anunț. */
function laCardNou(d) {
  const s = setariTeren().card; if (!s.pornit || !s.intreaba) return;
  const nume = `${d.disc} (${d.semne.join(', ')}, ${gb(d.total - d.liber)} ocupați)`;
  if (!s.destinatie || !intreaba || linisteActiva()) return anunta(`Am văzut un card: ${nume}. ${s.destinatie ? 'Îl pot copia cu verificare din Teren › Card.' : 'Alege în Teren › Card unde se fac copiile și îl copiez cu verificare.'} Nu formatez și nu șterg nimic de pe el.`, { panou: 'teren-card' });
  let tinta; try { tinta = C.dosarNou(s.destinatie, d.disc.replace(':', '')); } catch { tinta = s.destinatie; }
  intreaba({ text: `Card nou: ${nume}`, titlu: 'Copiez cardul, cu verificare?', detalii: `Cardul: ${nume}\nDestinația: ${tinta}\n\nCopiez fiecare fișier într-un dosar nou, apoi îi compar suma de control (SHA-256) cu cea de pe card și îți spun verdictul. De pe card doar citesc: nu formatez, nu șterg și nu mut nimic. Altă destinație: Teren › Card.`, motiv: 'card nou', unealta: 'copiere card',
    altfel: 'Bine, nu copiez. Îl poți copia oricând din Teren › Card.',
    fa: async () => { pornesteCopierea({ sursa: d.disc + '\\', eticheta: d.disc.replace(':', '') }); return 'Am pornit copierea. Îți spun verdictul când termin; o vezi și pe tabla de lucrări.'; } });
}

/* ---------- Telecomanda ---------- */
const COMENZI_TC = ['canta', 'pauza', 'sari', 'inapoi', 'inainte'];
function stareTc(date) {
  const x = eObiect(date) ? date : {}; if (!x.id) { tc = null; semn('tc', { tc: null }); return null; }
  tc = { id: String(x.id).slice(0, 80), nume: String(x.nume ?? '').slice(0, 120), sec: Math.max(0, Number(x.sec) || 0), durata: Math.max(0, Number(x.durata) || 0), canta: x.canta === true, timecod: String(x.timecod ?? '').slice(0, 16), la: Date.now() };
  semn('tc', { tc }); return tc;
}

/* ---------- Cererile ---------- */
/** Toate cererile foii, de pe calculator și de pe telefon. Aruncă erori cu mesaj pentru om. */
export async function cere(ce, date = {}, dePe = 'calculator') {
  if (!eObiect(date)) date = {};
  poarta('teren', ce); // o funcție oprită din Setări › Funcții: comanda nu se face
  if (!pc(dePe) && !DE_PE_TELEFON.has(ce)) throw new Error('Asta se face doar de pe calculator.');
  const gata = async (ce2) => { semn(ce2); return stareTeren(dePe); };
  switch (ce) {
    case 'stare': return stareTeren(dePe);
    case 'setari': puneSetariTeren(date.pune); return gata('setari');
    case 'card-destinatie': {
      // Cu `cale`: calea scrisă de mână. Altfel fereastra de alegere; renunțarea nu schimbă nimic și se spune.
      const f = date.cale !== undefined ? dosarScris(date.cale) : await alegeDosar('Alege unde se fac copiile cardurilor (Jarvis face câte un dosar nou pentru fiecare card)');
      if (!f) return { ...(await stareTeren(dePe)), anulat: true };
      puneSetariTeren({ card: { destinatie: f } }); return { ...(await gata('setari')), destinatie: f };
    }
    case 'card-alege': return { tip: 'teren', dosar: await alegeDosar('Alege cardul sau dosarul de copiat (doar citesc din el)') };
    case 'card-copiaza': {
      // De pe telefon: doar un disc văzut acum care arată a card. De pe calculator: și un dosar ales.
      const disc = String(date.disc ?? '').toUpperCase(), d = C.litereAcum().find((x) => x.disc === disc);
      const sursa = d ? disc + '\\' : pc(dePe) && date.sursa ? String(date.sursa) : null; if (!sursa) throw new Error('Nu mai văd cardul acesta.');
      pornesteCopierea({ sursa, eticheta: String(date.eticheta ?? (d ? disc.replace(':', '') : '')).slice(0, 40) }); return stareTeren(dePe);
    }
    case 'card-opreste': copiere?.opreste.abort(); return stareTeren(dePe);
    case 'sanatate': { const r = await C.citesteSanatatea(ps); semn('card'); return { ...(await stareTeren(dePe)), citit: r.discuri.length }; }
    case 'nota': N.adaugaNota({ text: date.text, la: date.la, deLa: dePe }); return gata('note');
    case 'nota-sterge': N.stergeNota(date.id); return gata('note');
    case 'note-decalaj': { const d = N.decalajDin(date.camera, date.real); puneSetariTeren({ note: { decalajSec: d } }); return { ...(await gata('setari')), decalaj: d }; }
    case 'note-lista': {
      // Dosarul: cel ales pe calculator sau, de pe telefon, ultima copie de card verificată.
      const dosar = pc(dePe) && date.dosar ? String(date.dosar) : C.copieri().find((x) => x.verdict === 'sigur' || x.verdict === 'probleme')?.destinatie; if (!dosar) throw new Error('Alege dosarul cu clipurile (de pe calculator) sau copiază întâi un card.');
      const s = setariTeren().note, r = await N.faLista(dosar, { decalajSec: s.decalajSec, fereastraMin: s.fereastraMin, ffprobe: await P.program('ffprobe') });
      return { ...(await stareTeren(dePe)), lista: pc(dePe) ? r : { ...r, md: basename(r.md), csv: basename(r.csv) } };
    }
    case 'note-alege': return { tip: 'teren', dosar: await alegeDosar('Alege dosarul cu clipurile filmării (doar citesc din el)') };
    case 'ore-proiect-nou': { const p = proiectNou(date); if (date.porneste !== false) O.porneste(p.id); return { ...(await gata('ore')), proiectNou: p, pornit: date.porneste !== false ? p.titlu : null }; }
    case 'ore-porneste': { const r = O.porneste(date.proiect); return { ...(await gata('ore')), pornit: r.proiect.titlu }; }
    case 'ore-opreste': O.opreste(); return gata('ore');
    case 'ore-adauga': O.adaugaOre(date.proiect, date.ore, { zi: date.zi, nota: date.nota }); return gata('ore');
    case 'ore-sterge': O.stergeIntrare(date.id); return gata('ore');
    case 'ore-intrari': return { tip: 'teren', intrari: O.intrari(String(date.proiect ?? '')) };
    case 'vreme-loc': case 'vreme-cadru': {
      const s = setariTeren().vreme, cheie = ce === 'vreme-loc' ? 'locuri' : 'cadre', x = eObiect(date.x) ? date.x : {}, l = s[cheie];
      const lista = x.id && l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [...l, x];
      // Un loc nou se caută întâi în prognoză („Belis” → Beliș, Cluj): un nume pe care prognoza nu-l găsește se spune acum, nu seara.
      let gasit = null; const nou = !x.id || !l.some((y) => y.id === x.id), unde = String(x.loc || x.nume || '').trim();
      if (nou && unde) { try { gasit = (await V.gasesteLoc(unde, { fetch: geo })).nume; } catch (e) { if (/Nu găsesc/.test(e.message)) throw e; } }
      puneSetariTeren({ vreme: { [cheie]: lista } }); return { ...(await gata('setari')), adaugat: nou ? { nume: String(x.nume ?? '').trim(), gasit } : null };
    }
    case 'vreme-loc-sterge': case 'vreme-cadru-sterge': { const cheie = ce === 'vreme-loc-sterge' ? 'locuri' : 'cadre'; puneSetariTeren({ vreme: { [cheie]: setariTeren().vreme[cheie].filter((y) => y.id !== date.id) } }); return gata('setari'); }
    case 'vreme-cauta': { const v = setariTeren().vreme; if (!v.locuri.length && !v.cadre.length) throw new Error('Nu am ce căuta: adaugă întâi un loc de vânt sau un cadru dorit, mai jos.'); ultimaCautare = { la: Date.now(), ...(await V.cauta(v, { calendar: await calendar() })) }; return gata('vreme'); }
    case 'iesire': { const x = await V.adaugaIesire(date, { sursa: V.ceSursa(setariTeren().vreme.sursa) }); return { ...(await gata('vreme')), iesire: { loc: x.loc, cuVreme: !!x.vreme } }; }
    case 'iesire-sterge': V.stergeIesire(date.id); return gata('vreme');
    case 'casca': { const c = {}; for (const k of ['pornit', 'scurt', 'anunturi', 'acordVoce']) if (typeof date[k] === 'boolean') c[k] = date[k]; puneSetariTeren({ casca: c }); semn('casca', { casca: setariTeren().casca }); return stareTeren(dePe); }
    case 'tc-stare': return { tip: 'teren', tc: stareTc(date) };
    case 'tc-comanda': { if (!COMENZI_TC.includes(date.fel)) throw new Error('Comandă necunoscută.'); if (!tc || Date.now() - tc.la > 120_000) throw new Error('Pe calculator nu e deschisă nicio previzualizare în Studio.'); semn('tc-comanda', { comanda: { fel: date.fel, sec: Number(date.sec) || 0, id: tc.id } }); return { tip: 'teren', tc }; }
    case 'tc-marcheaza': {
      if (!tc || Date.now() - tc.la > 120_000) throw new Error('Pe calculator nu e deschisă nicio previzualizare în Studio.');
      const p = P.adaugaNota(tc.id, { tc: Number.isFinite(Number(date.sec)) && date.sec !== null ? Number(date.sec) : tc.sec, text: String(date.text ?? '').trim() || 'Marcaj de pe telefon' }, dePe);
      semnaleaza({ tip: 'media', ce: 'previz', id: p.id, stare: p.stare }); return { tip: 'teren', tc, nota: p.note.at(-1) };
    }
    case 'rezumat': return { tip: 'teren', text: await rezumat() };
    case 'tipare': { const o = { fel: V.FELURI_IESIRE.includes(date.fel) ? date.fel : null, loc: String(date.loc ?? '').slice(0, 80) }; return { tip: 'teren', text: V.textTipare(V.tipare(o), o) }; }
    default: throw new Error('Cerere necunoscută pentru Teren.');
  }
}
const calendar = async () => { try { return (await reincarcaCalendar()).ev ?? []; } catch { return []; } };

/** Starea pe scurt, ca text, pentru Jarvis. */
export async function rezumat() {
  const s = setariTeren(), r = [], st = await stareTeren('calculator');
  r.push(copiere ? `Copiez acum ${copiere.stare.sursa}: ${gb(copiere.stare.facut)} din ${gb(copiere.stare.total)}.` : 'Nicio copiere de card în curs.');
  const u = st.card.istoric[0]; if (u) r.push(`Ultima copiere: ${basename(u.sursa) || u.sursa} în ${u.destinatie}, ${u.verdict === 'sigur' ? 'copiat sigur' : u.verdict === 'oprit' ? 'oprită' : `cu ${u.probleme.length} probleme`}, ${new Date(u.sfarsit).toLocaleString('ro-RO')}.`);
  const san = st.card.sanatate; if (san) r.push('Discuri: ' + san.discuri.map((d) => `${d.nume}${d.litere.length ? ' (' + d.litere.join(', ') + ')' : ''}: ${{ bun: 'sănătos', atentie: 'de urmărit', rau: 'PROBLEME', necunoscut: 'starea nu se știe' }[d.verdict.nivel]}${d.verdict.motive.length ? ' – ' + d.verdict.motive.join(', ') : ''}`).join('; ') + '.');
  if (st.card.plan) r.push(`Fără a doua copie: ${st.card.plan.discuri.map((d) => d.disc).join(', ')}, ${gb(st.card.plan.ocupat)} ocupați. Un disc de copii de ${st.card.plan.recomandatTB} TB ar ajunge (doar propunere, nu cumpăr nimic).`);
  r.push(...O.textOre(st.ore.proiecte).slice(0, 8));
  if (st.vreme.ultima) { const v = V.deAnuntat(st.vreme.ultima, { anuntate: {} }); r.push(v ? v.text : 'Nicio fereastră de vânt sau cadru dorit în prognoza de mâine.'); }
  r.push(`Modul cască: ${s.casca.pornit ? 'pornit' : 'oprit'}.`);
  return r.join('\n');
}

/* ---------- Briefingul ---------- */
/** Secțiunile Teren din briefing: orele pe proiectele deschise și sănătatea discurilor, doar când e ceva de spus. */
export async function sectiuniTeren() {
  const s = [], o = O.textOre(oreCache ?? (await ore()));
  if (o.length) s.push({ titlu: 'Ore pe proiect', linii: o.slice(0, 8).map((x) => '- ' + x), scurt: '' });
  const san = C.ultimaSanatate(), rele = san?.discuri.filter((d) => d.verdict.nivel === 'rau' || d.verdict.nivel === 'atentie') ?? [];
  const plan = C.planCopie({ discuri: C.litereAcum(), faraCopie: setariTeren().card.faraCopie });
  if (rele.length || plan) s.push({ titlu: 'Discuri', linii: [...rele.map((d) => `- ${d.nume}${d.litere.length ? ' (' + d.litere.join(', ') + ')' : ''}: ${d.verdict.motive.join(', ')}`), ...(plan ? [`- Fără a doua copie: ${plan.discuri.map((d) => d.disc).join(', ')}. Un disc de ${plan.recomandatTB} TB ar ține copia (doar propunere).`] : [])], scurt: rele.some((d) => d.verdict.nivel === 'rau') ? 'Un disc are probleme: vezi Teren › Card.' : '' });
  return s;
}

/* ---------- Legăturile cu serverul ---------- */
/** Comenzile POST ale paginii de pe calculator: (corp, res, json) → răspuns. */
export const COMENZI_TEREN = { '/api/teren': async (b, res, json) => json(res, 200, await cere(String(b.ce ?? ''), b.date, 'calculator')) };
/** Cererile venite de pe telefon (tip „teren”). Întoarce true dacă a răspuns. */
export async function dePeTelefonTeren(c, emite) {
  if (c.tip !== 'teren') return false;
  try { emite(await cere(String(c.ce ?? ''), c.date, 'telefon')); } catch (e) { emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); }
  return true;
}
/** Ceasurile: cardurile noi (la 10 s), sănătatea discurilor (o dată pe săptămână, anunț doar la schimbare), vremea de seară. Nu pornesc în teste. */
export function pornesteTeren({ semnaleaza: s, anunta: a, intreabaSiFa = null }) {
  semnaleaza = s; anunta = a; intreaba = intreabaSiFa;
  if (process.env.JARVIS_FARA_CEASURI) return;
  let vazute = C.litereAcum();
  const carduri = setInterval(() => { if (!ceasActiv('card-nou')) return; try { const acum = C.litereAcum(), noi = C.carduriNoi(vazute, acum); vazute = acum; if (noi.length) { semn('card'); for (const d of noi) laCardNou(d); } } catch (e) { console.error(e); } }, 10_000);
  const sanatate = async () => {
    const st = setariTeren().card; if (!st.sanatate || !ceasActiv('sanatate-discuri')) return; const u = C.ultimaSanatate(); if (u && Date.now() - u.la < 7 * 864e5) return;
    try { const r = await C.citesteSanatatea(ps); if (r.schimbate.length) anunta(`Sănătatea discurilor: ${r.discuri.filter((d) => r.schimbate.includes(d.nume)).map((d) => `${d.nume}${d.litere.length ? ' (' + d.litere.join(', ') + ')' : ''} – ${d.verdict.motive.join(', ') || d.verdict.nivel}`).join('; ')}. Fă o copie a ce e pe el cât mai curând.`, { panou: 'teren-card' }); semn('card'); } catch (e) { console.error(e); }
  };
  const vreme = async () => {
    const st0 = setariTeren().vreme, st = { ...st0, locuri: pornit('aerliber') ? st0.locuri : [], cadre: pornit('aerliber') ? st0.cadre : [] }; if (!ceasActiv('vant-seara') || !V.eOra(st)) return; V.marcheazaVerificat();
    try { ultimaCautare = { la: Date.now(), ...(await V.cauta(st, { calendar: await calendar() })) }; const d = V.deAnuntat(ultimaCautare); if (d && !linisteActiva()) { anunta(d.text, { panou: 'teren-vreme' }); V.marcheazaAnuntate(d.chei); } semn('vreme'); } catch (e) { console.error(e); }
  };
  ceasuri = [carduri, setInterval(sanatate, 6 * 3600e3), setInterval(vreme, 10 * 60_000)];
  for (const c of ceasuri) c.unref();
  setTimeout(sanatate, 120_000).unref(); setTimeout(vreme, 60_000).unref(); setTimeout(() => { if (ceasActiv('estimare-ore')) ore().catch(() => {}); }, 30_000).unref();
}
export const opresteTeren = () => { for (const c of ceasuri) clearInterval(c); ceasuri = []; };
let geo = globalThis.fetch;
export const _test = { geo: (f) => { geo = f ?? globalThis.fetch; }, laCardNou, pornesteCopierea, pune: (o) => { semnaleaza = o.semnaleaza ?? semnaleaza; anunta = o.anunta ?? anunta; intreaba = o.intreaba ?? null; }, asteaptaCopierea: async () => { while (copiere) await new Promise((r) => setTimeout(r, 20)); } };

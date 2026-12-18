// Teren, în foaia din dreapta: paznicul cardurilor și discurile, notele de filmare, orele pe proiect, vremea pentru cadre și vânt cu jurnalul, modul cască și telecomanda.
// Aceeași pagină pe calculator și pe telefon; datele le face calculatorul (teren-server.mjs). app.mjs cheamă porneste() o dată, eveniment(e) și laLimba().
// Folosește clasele Studioului (media.css), ca cele două teme să rămână verificate de test-contrast.
import { cuFereastra, scrieCalea } from './alege-cale.mjs';
import { activ, filaActiva } from './module.mjs';
import { limbaAscultare, loc, t, tn } from './i18n.mjs';
import { telecomanda } from './media.mjs';
import './texte-teren.mjs';

let o = { pePC: true, leg: () => null, local: null }, S = null, fila = 'card', ceasReincarcare = null;
const $ = (s) => document.querySelector(s), GB = 1073741824;
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role' || k === 'for') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; };
const nota = (text, clasa = 'nota') => h('p', { className: clasa, textContent: text });
// Butonul apăsat ține minte cine a pornit cererea: `incearca` îl face „Se lucrează…” și pune rezultatul chiar sub el.
let apasat = null;
const buton = (text, onclick, clasa = 'buton mic') => h('button', { type: 'button', className: clasa, textContent: text, onclick: (e) => { apasat = e.currentTarget; try { return onclick(e); } finally { apasat = null; } } });
const nr = (n, z = 1) => Number(n).toLocaleString(loc(), { maximumFractionDigits: z });
const marime = (oct) => (oct >= 1024 * GB ? nr(oct / 1024 / GB) + ' TB' : oct >= GB ? nr(oct / GB) + ' GB' : Math.max(1, Math.round(oct / 1048576)) + ' MB');
const cand = (ms) => { const d = new Date(ms), azi = d.toDateString() === new Date().toDateString(); return (azi ? '' : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ') + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const ziLunga = (zi) => new Date(zi + 'T12:00').toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- Legătura cu calculatorul ---------- */
const cere = (ce, date = {}) => (o.pePC ? o.local('/api/teren', { ce, date }) : o.leg().mici('teren', { ce, date }));
let corp = null, stare = null;
const spune = (text, rau = false) => { if (stare) { stare.textContent = text ?? ''; stare.classList.toggle('alarma', !!rau); } };
// Răspunsul unei apăsări stă sub butonul ei (bara de sus poate fi derulată din vedere). Se ține minte după cheia butonului, ca să rămână și după redesenare.
let mesaj = null;
const cheieButon = (b) => { let el = b; while (el && el.parentElement !== corp) el = el.parentElement; let titlu = b.closest('details')?.querySelector('summary')?.textContent ?? ''; for (let x = el; !titlu && x; x = x.previousElementSibling) if (x.tagName === 'H3') titlu = x.textContent; return `${fila}|${titlu}|${b.dataset.era ?? b.textContent}`; };
function puneMesaj(b, text, rau) {
  const loc = b.closest('.butoane') ?? b; corp?.querySelectorAll('.md-raspuns').forEach((x) => x.remove()); // un singur răspuns pe foaie, lângă ultima apăsare
  loc.after(h('p', { className: 'nota md-raspuns' + (rau ? ' alarma' : ''), role: rau ? 'alert' : 'status', textContent: text }));
}
const omenesc = (m) => (/failed to fetch|networkerror|load failed|network/i.test(String(m)) ? t('tr.e.retea') : String(m || t('tr.e.gresit')));
const incearca = async (f, gata = '') => {
  const b = apasat; apasat = null; let cheie = null;
  if (b) { cheie = cheieButon(b); b.dataset.era = b.textContent; b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = t('tr.lucrez'); }
  try {
    spune(''); const r = await f(); if (r?.tip === 'teren' && r.card) S = r;
    const text = gata ? (typeof gata === 'function' ? gata(r) : gata) : b ? t('tr.facut') : '';
    mesaj = b && text ? { cheie, text, rau: false } : null; deseneaza(); spune(b ? '' : text); return r; // cu buton, răspunsul stă doar sub el, nu de două ori
  } catch (e) {
    const text = omenesc(e.message); spune(b ? '' : text, !b);
    if (b) { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = b.dataset.era; mesaj = { cheie, text, rau: true }; puneMesaj(b, text, true); } // fără redesenare: ce ai scris în formular rămâne
    return null;
  }
};
async function incarca() { try { S = await cere('stare'); deseneaza(); } catch (e) { if (corp && !S) corp.replaceChildren(nota(e.message)); } }

/* ---------- Foaia ---------- */
const TOATE = ['card', 'note', 'ore', 'vreme', 'casca', 'tc'];
// Telecomanda e pentru telefon (pe calculator e chiar playerul din Studio); filele funcțiilor oprite din Setări › Funcții nu apar.
const fileVazute = () => TOATE.filter((f) => !(f === 'tc' && o.pePC) && filaActiva('teren', f));
// `parti`: din pagina unui agent se deschide doar o parte a filei Vreme (vânt, cadre, locuri sau jurnal); null = toate cele pornite.
// `felLoc`: agentul care a deschis-o (pescuit, vânt) vede doar locurile lui și le adaugă cu felul lui. Locurile sunt aceleași pentru toți (o singură listă).
let parti = null, felLoc = null;
const STAPANI = { vant: ['aerliber'], cadre: ['aerliber'], jurnal: ['jurnal'], locuri: ['aerliber'] };
const arata = (p) => (!parti || parti.has(p)) && (STAPANI[p] ?? [p]).some(activ);
/** Deschide foaia la fila cerută. `doar`: o parte a filei Vreme (vant, cadre, jurnal). */
export function deschide(care, { doar = null, fel = null } = {}) {
  const FILE = fileVazute(); parti = doar ? new Set([doar]) : null; felLoc = fel;
  if (FILE.includes(care)) fila = care; else if (!FILE.includes(fila)) fila = FILE[0] ?? 'card';
  const foaie = $('#sertar');
  stare = h('p', { className: 'nota md-stare', role: 'status' }); corp = h('div', { className: 'md-corp' }, nota(t('s.incarca')));
  const file = h('div', { className: 'md-file', role: 'tablist', 'aria-label': t('tr.titlu') }, FILE.map((f) => h('button', { type: 'button', role: 'tab', id: 'tr-fila-' + f, 'aria-selected': String(f === fila), textContent: t('tr.fila.' + f), onclick: () => { fila = f; parti = null; mesaj = null; spune(''); for (const b of file.children) b.setAttribute('aria-selected', String(b.id === 'tr-fila-' + f)); deseneaza(); } })));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: t('tr.titlu') }), buton(t('s.inchide'), () => foaie.close(), 'buton')), file, stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  if (S) deseneaza(); incarca();
}
const deschis = () => !!corp?.isConnected && $('#sertar')?.open;
function deseneaza() {
  if (!deschis() || !S) return;
  const sus = $('#sertar').scrollTop, deschise = new Set([...corp.querySelectorAll('details[open] > summary')].map((s) => s.textContent)); // formularele deschise rămân deschise
  corp.replaceChildren(...({ card: filaCard, note: filaNote, ore: filaOre, vreme: filaVreme, casca: filaCasca, tc: filaTc })[fila]().flat(Infinity).filter(Boolean));
  for (const s of corp.querySelectorAll('details > summary')) if (deschise.has(s.textContent)) s.parentElement.open = true;
  if (mesaj) { const b = [...corp.querySelectorAll('button')].find((x) => cheieButon(x) === mesaj.cheie); if (b) puneMesaj(b, mesaj.text, mesaj.rau); }
  $('#sertar').scrollTop = sus;
}
const pune = (schimbare) => incearca(() => cere('setari', { pune: schimbare }), t('s.salvat'));
const comutator = (eticheta, v, laSchimbare, lamurire) => h('label', { className: 'md-rand' }, h('span', {}, eticheta, lamurire ? h('small', { textContent: lamurire }) : null), h('input', { type: 'checkbox', className: 'comutator', checked: !!v, onchange: (e) => laSchimbare(e.target.checked) }));
const camp = (eticheta, valoare, p = {}) => { const i = h('input', { value: valoare ?? '', ...p }); return { el: h('label', { className: 'md-rand' }, h('span', { textContent: eticheta }), i), i }; };
const alegere = (eticheta, valoare, optiuni) => { const i = h('select', {}, optiuni.map(([v, text]) => h('option', { value: v, textContent: text, selected: v === valoare }))); return { el: h('label', { className: 'md-rand' }, h('span', { textContent: eticheta }), i), i }; };
const doarPC = () => (o.pePC ? null : nota(t('tr.doarpc')));
/** Ștergerile cer a doua apăsare. */
const sterge = (f) => buton(t('tr.sterge'), (e) => { if (e.currentTarget.dataset.sigur !== '1') { e.currentTarget.dataset.sigur = '1'; e.currentTarget.textContent = t('tr.sigur'); return; } f(); }, 'intreaba');
/** Dictarea într-un câmp, unde se poate (pe telefon, recunoașterea o dă aplicația sau browserul). */
function dictare(camp) {
  const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition; if (!Rec) return null; let rec = null;
  const b = buton(t('tr.dicteaza'), () => {
    if (rec) return rec.stop();
    rec = new Rec(); rec.lang = limbaAscultare(); rec.interimResults = true; const baza = camp.value.trim() ? camp.value.trim() + ' ' : '';
    rec.onresult = (e) => { camp.value = baza + [...e.results].map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); };
    rec.onerror = () => spune(t('tr.dictare.e'), true); rec.onend = () => { rec = null; b.textContent = t('tr.dicteaza'); };
    try { rec.start(); b.textContent = t('tr.dicteaza.stop'); } catch { rec = null; spune(t('tr.dictare.e'), true); }
  }, 'intreaba');
  return b;
}

/* ---------- Card și discuri ---------- */
const VERDICT = { sigur: 'tr.c.v.sigur', probleme: 'tr.c.v.probleme', oprit: 'tr.c.v.oprit' };
const NIVEL = { bun: 'tr.d.bun', atentie: 'tr.d.atentie', rau: 'tr.d.rau', necunoscut: 'tr.d.necunoscut' };
function filaCard() {
  const C = S.card, s = S.setari.card, cp = C.copiere, carduri = C.discuri.filter((d) => d.semne.length);
  const copiaza = (date) => incearca(() => cere('card-copiaza', date), t('tr.c.pornit'));
  return [
    nota(t('tr.c.nota')),
    h('h3', { textContent: t('tr.c.dest') }),
    s.destinatie ? nota(s.destinatie, 'stadiu') : nota(t('tr.c.dest.lipsa'), 'nota alarma'),
    o.pePC ? h('div', { className: 'butoane' }, buton(t('tr.c.dest.alege'), () => incearca(cuFereastra(spune, () => cere('card-destinatie')), (r) => (r?.anulat ? t('tr.c.dest.anulat') : t('tr.c.dest.pusa', r?.destinatie ?? ''))))) : null,
    o.pePC ? (() => { const c = camp(t('tr.c.dest.scrie'), '', { placeholder: 'D:\\Copii carduri', spellcheck: false, maxLength: 400 }); return h('details', {}, h('summary', { textContent: t('tr.c.dest.mana') }), c.el, h('div', { className: 'butoane' }, buton(t('tr.c.dest.foloseste'), () => incearca(() => cere('card-destinatie', { cale: c.i.value }), (r) => t('tr.c.dest.pusa', r?.destinatie ?? ''))))); })() : null,
    cp ? [h('h3', { textContent: t('tr.c.incurs') }), h('p', { className: 'stadiu', textContent: `${cp.sursa} → ${cp.destinatie}` }), h('progress', { max: cp.total || 1, value: cp.facut || 0, 'aria-label': t('tr.c.incurs') }),
      nota(cp.total ? t('tr.c.progres', marime(cp.facut), marime(cp.total)) : t('tr.c.pregatesc')), cp.fisier ? nota(cp.fisier) : null, h('div', { className: 'butoane' }, buton(t('tr.c.opreste'), () => incearca(() => cere('card-opreste')), 'intreaba'))] : null,
    h('h3', { textContent: t('tr.c.vazute') }),
    carduri.length ? h('ul', { className: 'md-lista' }, carduri.map((d) => h('li', {}, h('b', { textContent: d.disc }), nota(t('tr.c.card', d.semne.join(', '), marime(d.total - d.liber), marime(d.total))),
      h('div', { className: 'butoane' }, buton(t('tr.c.copiaza'), () => copiaza({ disc: d.disc }), C.areDestinatie && !cp ? 'buton mic' : 'intreaba'))))) : nota(t('tr.c.niciunul')),
    o.pePC ? h('div', { className: 'butoane' }, buton(t('tr.c.dosar'), async () => { const r = await incearca(cuFereastra(spune, () => cere('card-alege'))); if (r?.dosar) copiaza({ sursa: r.dosar }); }, 'intreaba')) : null,
    o.pePC ? scrieCalea({ ph: 'E:\\DCIM', laFolosire: (c) => copiaza({ sursa: c }) }) : null,
    C.istoric.length ? [h('h3', { textContent: t('tr.c.istoric') }), h('ul', { className: 'md-lista' }, C.istoric.map((r) => h('li', { className: r.verdict === 'sigur' ? '' : 'md-esuat' }, h('b', { textContent: t(VERDICT[r.verdict] ?? 'tr.c.v.probleme') }),
      h('p', { className: 'stadiu', textContent: [t('tr.c.fisiere', r.verificate, r.fisiere), marime(r.octeti), cand(Date.parse(r.sfarsit))].join(' · ') }), nota(`${r.sursa} → ${r.destinatie}`),
      r.probleme.length ? h('ul', { className: 'marunte' }, r.probleme.slice(0, 5).map((p) => h('li', { textContent: `${p.rel || '—'}: ${p.motiv}` }))) : null)))] : null,
    h('h3', { textContent: t('tr.d.titlu') }), nota(t('tr.d.nota')),
    C.sanatate?.discuri?.length ? h('ul', { className: 'md-lista' }, C.sanatate.discuri.map((d) => h('li', { className: d.verdict.nivel === 'rau' ? 'md-esuat' : '' }, h('b', { textContent: d.nume + (d.litere.length ? ` (${d.litere.join(', ')})` : '') }),
      h('p', { className: 'stadiu', textContent: [t(NIVEL[d.verdict.nivel] ?? 'tr.d.necunoscut'), d.magistrala, d.marime ? marime(d.marime) : null, d.temperatura != null ? t('tr.d.temp', d.temperatura) : null, d.uzura != null ? t('tr.d.uzura', d.uzura) : null, d.ore != null ? t('tr.d.ore', nr(d.ore, 0)) : null].filter(Boolean).join(' · ') }),
      d.verdict.motive.length ? nota(d.verdict.motive.map((m) => t('tr.d.m.' + m)).join(' '), 'nota alarma') : null))) : nota(t('tr.d.gol')),
    C.sanatate ? nota(t('tr.d.la', cand(C.sanatate.la))) : null,
    h('div', { className: 'butoane' }, buton(t('tr.d.acum'), () => incearca(() => cere('sanatate'), (r) => tn(r?.citit ?? 0, 'tr.d.citite')), 'intreaba')),
    h('h3', { textContent: t('tr.k.titlu') }), nota(t('tr.k.nota')),
    o.pePC ? C.discuri.map((d) => comutator(t('tr.k.fara', d.disc), s.faraCopie.includes(d.disc), (v) => pune({ card: { faraCopie: v ? [...s.faraCopie, d.disc] : s.faraCopie.filter((x) => x !== d.disc) } }))) : null,
    C.plan ? [nota(t('tr.k.plan', C.plan.discuri.map((d) => d.disc).join(', '), marime(C.plan.ocupat), C.plan.recomandatTB), 'nota alarma'), h('ol', { className: 'marunte' }, C.plan.pasi.map((p) => h('li', { textContent: t('tr.k.pas.' + p, C.plan.recomandatTB) }))), nota(t('tr.k.fara.cumpar'))] : null,
    h('h3', { textContent: t('tr.setari') }),
    o.pePC ? [comutator(t('tr.c.pornit.set'), s.pornit, (v) => pune({ card: { pornit: v } }), t('tr.c.pornit.nota')), comutator(t('tr.c.intreaba'), s.intreaba, (v) => pune({ card: { intreaba: v } }), t('tr.c.intreaba.nota')), comutator(t('tr.d.saptamanal'), s.sanatate, (v) => pune({ card: { sanatate: v } }))] : doarPC(),
  ];
}

/* ---------- Notele de filmare ---------- */
let ultimaLista = null;
function filaNote() {
  const N = S.note, s = S.setari.note, text = h('textarea', { rows: 2, className: 'md-text', placeholder: t('tr.n.ph'), 'aria-label': t('tr.n.ph'), maxLength: 600 });
  const adauga = async () => { const x = text.value.trim(); if (!x) return text.focus(); if (await incearca(() => cere('nota', { text: x, la: new Date().toISOString() }), t('tr.n.notat'))) text.value = ''; };
  const cam = camp(t('tr.n.cam'), '', { placeholder: '14:03:20', maxLength: 8 }), real = camp(t('tr.n.real'), '', { placeholder: '14:02:05', maxLength: 8 });
  const decalaj = camp(t('tr.n.decalaj'), s.decalajSec, { type: 'number', inputMode: 'numeric', onchange: (e) => pune({ note: { decalajSec: Number(e.target.value) } }) });
  const fereastra = camp(t('tr.n.fereastra'), s.fereastraMin, { type: 'number', min: 0, max: 120, inputMode: 'numeric', onchange: (e) => pune({ note: { fereastraMin: Number(e.target.value) } }) });
  const potriveste = (dosar) => incearca(async () => { const r = await cere('note-lista', dosar ? { dosar } : {}); ultimaLista = r.lista; return r; }, (r) => (r?.lista ? t('tr.n.facut', r.lista.clipuri, r.lista.cuNote, r.lista.note) : ''));
  return [
    nota(t('tr.n.nota')),
    h('div', { className: 'md-forma' }, text, h('div', { className: 'butoane' }, dictare(text), buton(t('tr.n.adauga'), adauga, 'buton plin'))),
    h('h3', { textContent: t('tr.n.lista') }),
    N.lista.length ? h('ul', { className: 'md-lista md-note' }, N.lista.slice(0, 30).map((n) => h('li', {}, h('div', { className: 'butoane' }, h('small', { className: 'nota', textContent: cand(Date.parse(n.la)) + ' · ' + t(n.deLa === 'telefon' ? 'tr.depe.tel' : 'tr.depe.pc') }), sterge(() => incearca(() => cere('nota-sterge', { id: n.id })))), h('p', { textContent: n.text })))) : nota(t('tr.n.gol')),
    h('h3', { textContent: t('tr.n.potriveste') }), nota(t('tr.n.potriveste.nota')),
    h('div', { className: 'butoane' }, o.pePC ? buton(t('tr.n.alege'), async () => { const r = await incearca(cuFereastra(spune, () => cere('note-alege'))); if (r?.dosar) potriveste(r.dosar); }) : null, buton(t('tr.n.ultima'), () => potriveste(null), 'intreaba')),
    ultimaLista ? [nota(t('tr.n.facut', ultimaLista.clipuri, ultimaLista.cuNote, ultimaLista.note), 'stadiu'), ultimaLista.fara ? nota(tn(ultimaLista.fara, 'tr.n.fara')) : null, ultimaLista.faraFfprobe ? nota(t('tr.n.faraffprobe'), 'nota alarma') : null, nota(t('tr.n.fisiere', ultimaLista.md, ultimaLista.csv))] : null,
    h('h3', { textContent: t('tr.n.ceas') }), nota(t('tr.n.ceas.nota')), decalaj.el, cam.el, real.el,
    h('div', { className: 'butoane' }, buton(t('tr.n.calculeaza'), () => incearca(() => cere('note-decalaj', { camera: cam.i.value, real: real.i.value }), (r) => (r ? t('tr.n.decalaj.gata', r.decalaj) : '')), 'intreaba')),
    fereastra.el,
  ];
}

/* ---------- Orele pe proiect ---------- */
/** Orele și tariful unui proiect, într-un rând. Folosit și în foaia Clienți. */
export function randOre(p) {
  if (!p || (!p.ore.sigure && !p.ore.aplicatii)) return '';
  const ore = t('tr.o.ore', nr(p.ore.sigure)) + (p.ore.aplicatii ? ' ' + t('tr.o.estimare', nr(p.ore.aplicatii)) : '');
  const tarif = p.tarif ? [p.tarif.sigur != null ? t('tr.o.tarif', nr(p.tarif.sigur, 0), p.moneda) : null, p.tarif.cuAplicatii != null ? t('tr.o.tarif.est', nr(p.tarif.cuAplicatii, 0), p.moneda) : null].filter(Boolean).join(' · ') : p.oferta ? '' : t('tr.o.faraoferta');
  return [ore, tarif].filter(Boolean).join(' · ');
}
function filaOre() {
  const O = S.ore, deschise = O.proiecte.filter((p) => !p.incheiat), alt = O.proiecte.filter((p) => p.incheiat && (p.ore.sigure || p.ore.aplicatii));
  // Un proiect nou chiar de aici: numele, clientul dacă vrei, și cronometrul pornește. Tariful pe oră se vede după ce pui prețul în Clienți.
  const pn = camp(t('tr.o.nou.nume'), '', { maxLength: 100, placeholder: t('tr.o.nou.nume.ph') }), pc2 = camp(t('tr.o.nou.client'), '', { maxLength: 80, placeholder: t('tr.o.nou.client.ph') });
  const formaNou = [pn.el, pc2.el, h('div', { className: 'butoane' }, buton(t('tr.o.nou.porneste'), () => incearca(() => cere('ore-proiect-nou', { titlu: pn.i.value, client: pc2.i.value }), (r) => t('tr.o.nou.pornit', r?.proiectNou?.titlu ?? '')), 'buton plin')), nota(t('tr.o.nou.tarif'))];
  if (!O.proiecte.length) return [nota(t('tr.o.gol')), h('h3', { textContent: t('tr.o.nou') }), ...formaNou];
  const merge = O.cronometru ? O.proiecte.find((p) => p.id === O.cronometru.proiect) : null;
  const alege = alegere(t('tr.o.proiect'), merge?.id ?? deschise[0]?.id ?? '', (deschise.length ? deschise : O.proiecte).map((p) => [p.id, `${p.titlu} (${p.client})`]));
  const ore = camp(t('tr.o.cate'), '', { inputMode: 'decimal', placeholder: '2,5' }), zi = camp(t('tr.o.zi'), new Date().toLocaleDateString('sv-SE'), { type: 'date' });
  const rand = (p) => h('li', {}, h('b', { textContent: `${p.titlu} (${p.client})` }), h('p', { className: 'stadiu', textContent: randOre(p) || t('tr.o.fara') }), p.oferta ? nota(t('tr.o.oferta', nr(p.oferta.suma, 2), p.oferta.moneda, tn(p.zile, 'tr.o.zile'))) : null);
  return [
    nota(t('tr.o.nota')),
    merge ? [h('p', { className: 'stadiu', textContent: t('tr.o.merge', merge.titlu, mmss((Date.now() - O.cronometru.de) / 60_000).replace(':', 'h ') + 'm') }), h('div', { className: 'butoane' }, buton(t('tr.o.opreste'), () => incearca(() => cere('ore-opreste'), t('tr.o.oprit')), 'buton plin'))] : null,
    alege.el, h('div', { className: 'butoane' }, buton(merge ? t('tr.o.muta') : t('tr.o.porneste'), () => incearca(() => cere('ore-porneste', { proiect: alege.i.value }), t('tr.o.pornit')), merge ? 'buton mic' : 'buton plin')),
    h('details', {}, h('summary', { textContent: t('tr.o.nou') }), ...formaNou),
    h('details', {}, h('summary', { textContent: t('tr.o.mana') }), ore.el, zi.el, h('div', { className: 'butoane' }, buton(t('tr.o.adauga'), () => incearca(() => cere('ore-adauga', { proiect: alege.i.value, ore: ore.i.value, zi: zi.i.value }), t('s.salvat'))))),
    h('h3', { textContent: t('tr.o.deschise') }), h('ul', { className: 'md-lista' }, deschise.map(rand)),
    alt.length ? h('details', {}, h('summary', { textContent: t('tr.o.incheiate') }), h('ul', { className: 'md-lista' }, alt.map(rand))) : null,
    h('h3', { textContent: t('tr.setari') }), nota(t('tr.o.aplicatii.nota')),
    o.pePC ? camp(t('tr.o.aplicatii'), S.setari.ore.aplicatii, { maxLength: 400, spellcheck: false, onchange: (e) => pune({ ore: { aplicatii: e.target.value } }) }).el : doarPC(),
  ];
}

/* ---------- Vremea și jurnalul ---------- */
const adaugatLoc = (r) => (r?.adaugat ? (r.adaugat.gasit ? t('tr.v.adaugat', r.adaugat.nume, r.adaugat.gasit) : t('tr.v.adaugat.fara', r.adaugat.nume)) : t('s.salvat'));
const CONDITII = ['ceata', 'oglinda', 'apus', 'zapada', 'senin-noapte', 'furtuna'];
function filaVreme() {
  const V = S.vreme, s = S.setari.vreme, u = V.ultima;
  const felNou = felLoc ?? 'vant', cuVant = felNou === 'vant';
  const l = { nume: camp(t('tr.v.nume'), '', { maxLength: 60 }), loc: camp(t('tr.v.loc'), '', { maxLength: 80, placeholder: t('tr.v.loc.ph') }), min: camp(t('tr.v.min'), 14, { type: 'number', min: 0, max: 80 }), max: camp(t('tr.v.max'), 28, { type: 'number', min: 1, max: 90 }), raf: camp(t('tr.v.rafale'), 35, { type: 'number', min: 1, max: 120 }), dir: camp(t('tr.v.dir'), '', { placeholder: 'N, NV', maxLength: 40 }), de: camp(t('tr.v.de'), 9, { type: 'number', min: 0, max: 23 }), pana: camp(t('tr.v.pana'), 19, { type: 'number', min: 1, max: 24 }) };
  const c = { nume: camp(t('tr.v.cadru'), '', { maxLength: 80, placeholder: t('tr.v.cadru.ph') }), loc: camp(t('tr.v.loc'), '', { maxLength: 80 }), cond: alegere(t('tr.v.conditie'), 'ceata', CONDITII.map((x) => [x, t('tr.v.c.' + x)])) };
  const j = { fel: alegere(t('tr.j.fel'), felLoc ?? 'altul', [['pescuit', t('tr.j.f.pescuit')], ['vant', t('tr.j.f.vant')], ['altul', t('tr.j.f.altul')]]), loc: camp(t('tr.v.loc'), '', { maxLength: 80 }), text: h('textarea', { rows: 2, className: 'md-text', placeholder: t('tr.j.ph'), 'aria-label': t('tr.j.ph'), maxLength: 1000 }), prins: camp(t('tr.j.prins'), '', { maxLength: 200 }), bun: alegere(t('tr.j.bun'), '', [['', t('tr.j.b.nestiut')], ['da', t('tr.j.b.da')], ['nu', t('tr.j.b.nu')]]) };
  const T = V.tipare, vant = arata('vant'), cadre = arata('cadre'), jurnal = arata('jurnal'), locuri = arata('locuri'), prognoza = vant || cadre;
  const locuriVazute = s.locuri.filter((x) => !felLoc || x.fel === felLoc), campuriLoc = cuVant ? Object.values(l) : [l.nume, l.loc];
  if (!prognoza && !jurnal && !locuri) return [nota(t('lc.nimic.pornit'))];
  return [
    prognoza ? nota(t('tr.v.nota')) : null,
    !prognoza ? null : h('div', { className: 'butoane' }, buton(t('tr.v.cauta'), () => incearca(() => cere('vreme-cauta'), (r) => { const v = r?.vreme?.ultima; return v ? [t('tr.v.cautat.r', v.ferestre.length, v.cadre.length), v.erori.length ? t('tr.v.erori', v.erori.join(', ')) : ''].filter(Boolean).join(' ') : t('tr.v.cautat'); }), 'intreaba')),
    prognoza && u ? [nota(t('tr.v.la', cand(u.la))), (vant && u.ferestre.length) || (cadre && u.cadre.length) ? h('ul', { className: 'md-lista' }, [
      ...(vant ? u.ferestre : []).map((f) => h('li', {}, h('b', { textContent: f.nume }), h('p', { className: 'stadiu', textContent: t('tr.v.fereastra', ziLunga(f.zi), f.de, f.pana, f.vant, f.dir || '—', f.rafale) }), nota(f.calendar.length ? t('tr.v.calendar', f.calendar.join(', ')) : t('tr.v.liber')))),
      ...(cadre ? u.cadre : []).map((x) => h('li', {}, h('b', { textContent: x.nume }), h('p', { className: 'stadiu', textContent: t('tr.v.cadru.da', t('tr.v.c.' + x.conditie), ziLunga(x.zi), x.ore.length ? x.ore[0] + ':00' : '—') })))]) : nota(t('tr.v.nimic')),
      u.nesigure.length ? nota(t('tr.v.nesigure', u.nesigure.join(', '))) : null, u.erori.length ? nota(t('tr.v.erori', u.erori.join(', ')), 'nota alarma') : null] : null,
    locuri ? [h('h3', { textContent: t('tr.v.locuri') }),
    locuriVazute.length ? h('ul', { className: 'md-lista' }, locuriVazute.map((x) => h('li', {}, h('b', { textContent: `${x.nume} · ${x.loc}` }), x.fel === 'vant' ? nota(t('tr.v.prag', x.minKn, x.maxKn, x.rafaleMax, x.directii.join(', ') || t('tr.v.oricare'), x.deLa, x.panaLa)) : nota(t('tr.j.f.' + x.fel)), h('div', { className: 'butoane' }, sterge(() => incearca(() => cere('vreme-loc-sterge', { id: x.id }))))))) : nota(t('tr.v.locuri.gol')),
    h('details', {}, h('summary', { textContent: t('tr.v.loc.nou') }), campuriLoc.map((x) => x.el), h('div', { className: 'butoane' }, buton(t('tr.adauga'), () => incearca(() => cere('vreme-loc', { x: { nume: l.nume.i.value, loc: l.loc.i.value || l.nume.i.value, fel: felNou, minKn: l.min.i.value, maxKn: l.max.i.value, rafaleMax: l.raf.i.value, directii: l.dir.i.value, deLa: l.de.i.value, panaLa: l.pana.i.value } }), adaugatLoc)))),
    ] : null,
    cadre ? [h('h3', { textContent: t('tr.v.cadre') }),
    s.cadre.length ? h('ul', { className: 'md-lista' }, s.cadre.map((x) => h('li', {}, h('b', { textContent: x.nume }), nota(`${t('tr.v.c.' + x.conditie)} · ${x.loc}${x.facut ? ' · ' + t('tr.v.facut') : ''}`), h('div', { className: 'butoane' }, buton(x.facut ? t('tr.v.refa') : t('tr.v.bifeaza'), () => incearca(() => cere('vreme-cadru', { x: { id: x.id, facut: !x.facut } })), 'intreaba'), sterge(() => incearca(() => cere('vreme-cadru-sterge', { id: x.id }))))))) : nota(t('tr.v.cadre.gol')),
    h('details', {}, h('summary', { textContent: t('tr.v.cadru.nou') }), Object.values(c).map((x) => x.el), h('div', { className: 'butoane' }, buton(t('tr.adauga'), () => incearca(() => cere('vreme-cadru', { x: { nume: c.nume.i.value, loc: c.loc.i.value, conditie: c.cond.i.value } }), adaugatLoc)))),
    ] : null,
    jurnal ? [h('h3', { textContent: t('tr.j.titlu') }), nota(t('tr.j.nota')),
    h('details', {}, h('summary', { textContent: t('tr.j.nou') }), j.fel.el, j.loc.el, j.text, h('div', { className: 'butoane' }, dictare(j.text)), j.prins.el, j.bun.el,
      h('div', { className: 'butoane' }, buton(t('tr.adauga'), () => incearca(() => cere('iesire', { fel: j.fel.i.value, loc: j.loc.i.value, text: j.text.value, prins: j.prins.i.value, bun: j.bun.i.value === 'da' ? true : j.bun.i.value === 'nu' ? false : null }), (r) => (r?.iesire?.loc && !r.iesire.cuVreme ? t('tr.j.notat.fara') : t('tr.j.notat')))))),
    nota(T.gata ? t('tr.j.tipare', T.notate, T.bune) : tn(T.cate, 'tr.j.putine', T.notate, T.minim)),
    T.gata ? h('ul', { className: 'marunte' }, [T.comparatie.presiune.bune != null && T.comparatie.presiune.rele != null ? h('li', { textContent: t('tr.j.presiune', T.comparatie.presiune.bune, T.comparatie.presiune.rele) }) : null, T.comparatie.vant.bune != null && T.comparatie.vant.rele != null ? h('li', { textContent: t('tr.j.vant', T.comparatie.vant.bune, T.comparatie.vant.rele) }) : null,
      ...T.locuri.slice(0, 3).map((x) => h('li', { textContent: t('tr.j.loc', x.loc, x.bune, x.cate) })), ...T.faze.slice(0, 2).map((x) => h('li', { textContent: t('tr.j.faza', t('tr.luna.' + x.faza), x.bune, x.cate) }))]) : null,
    V.iesiri.length ? h('ul', { className: 'md-lista' }, V.iesiri.slice(0, 20).map((x) => h('li', {}, h('b', { textContent: `${t('tr.j.f.' + x.fel)}${x.loc ? ' · ' + x.loc : ''}${x.bun === true ? ' · ' + t('tr.j.b.da') : x.bun === false ? ' · ' + t('tr.j.b.nu') : ''}` }),
      h('p', { className: 'stadiu', textContent: [cand(Date.parse(x.la)), x.vreme ? t('tr.j.vreme', x.vreme.temp ?? '—', x.vreme.vant ?? '—', x.vreme.dir || '', x.vreme.presiune != null ? Math.round(x.vreme.presiune) : '—') : t('tr.j.faravreme'), x.luna ? t('tr.luna.' + x.luna.faza) : null].filter(Boolean).join(' · ') }),
      x.text ? h('p', { textContent: x.text }) : null, x.prins ? nota(t('tr.j.prins.r', x.prins)) : null, h('div', { className: 'butoane' }, sterge(() => incearca(() => cere('iesire-sterge', { id: x.id }))))))) : null,
    ] : null,
    prognoza ? [h('h3', { textContent: t('tr.setari') }),
    o.pePC ? [comutator(t('tr.v.pornit'), s.pornit, (v) => pune({ vreme: { pornit: v } }), t('tr.v.pornit.nota')), camp(t('tr.v.ora'), s.ora, { type: 'time', onchange: (e) => pune({ vreme: { ora: e.target.value } }) }).el,
      (() => { const a = alegere(t('tr.v.sursa'), s.sursa, [['open-meteo', 'Open-Meteo'], ['unealta', t('tr.v.sursa.unealta')]]); a.i.onchange = () => pune({ vreme: { sursa: a.i.value } }); return a.el; })()] : doarPC(),
    nota(t('tr.v.licenta'))] : null,
  ];
}

/* ---------- Modul cască ---------- */
function filaCasca() {
  const c = S.setari.casca, set = (k, v) => incearca(() => cere('casca', { [k]: v }), t('s.salvat'));
  return [
    nota(t('tr.m.nota')),
    comutator(t('tr.m.pornit'), c.pornit, (v) => set('pornit', v), t(c.pornit ? 'tr.m.pornit.da' : 'tr.m.pornit.nu')),
    comutator(t('tr.m.scurt'), c.scurt, (v) => set('scurt', v)),
    comutator(t('tr.m.anunturi'), c.anunturi, (v) => set('anunturi', v), t('tr.m.anunturi.nota')),
    comutator(t('tr.m.acord'), c.acordVoce, (v) => set('acordVoce', v), t('tr.m.acord.nota')),
    nota(globalThis.JarvisAndroid ? t('tr.m.android') : t('tr.m.fara.android')),
  ];
}

/* ---------- Telecomanda ---------- */
function filaTc() {
  const c = S.tc, viu = c && Date.now() - c.la < 120_000;
  if (o.pePC) return [nota(t('tr.t.pc')), viu ? nota(t('tr.t.acum', c.nume, c.timecod), 'stadiu') : null];
  if (!viu) return [nota(t('tr.t.nimic'))];
  const fa = (fel, sec) => incearca(() => cere('tc-comanda', { fel, sec }));
  const cursor = h('input', { type: 'range', min: 0, max: Math.max(1, Math.floor(c.durata)), step: 1, value: Math.floor(c.sec), className: 'md-cursor', 'aria-label': t('tr.t.cursor'), onchange: (e) => fa('sari', Number(e.target.value)) });
  const text = h('textarea', { rows: 2, className: 'md-text', placeholder: t('tr.t.nota.ph'), 'aria-label': t('tr.t.nota.ph'), maxLength: 2000 });
  let la = null; text.onfocus = () => { if (la == null) la = c.sec; };
  return [
    h('h3', { textContent: c.nume }), h('p', { className: 'md-timecod', role: 'timer', textContent: `${c.timecod} · ${mmss(c.sec)} / ${mmss(c.durata)}` }), cursor,
    h('div', { className: 'butoane' }, buton(t('tr.t.inapoi'), () => fa('inapoi'), 'intreaba'), buton(c.canta ? t('tr.t.pauza') : t('tr.t.canta'), () => fa(c.canta ? 'pauza' : 'canta'), 'buton plin'), buton(t('tr.t.inainte'), () => fa('inainte'), 'intreaba')),
    h('div', { className: 'md-forma' }, text, h('div', { className: 'butoane' }, dictare(text), buton(t('tr.t.marcheaza'), async () => { if (await incearca(() => cere('tc-marcheaza', { text: text.value.trim(), sec: la }), t('tr.t.marcat'))) { text.value = ''; la = null; } }))),
    nota(t('tr.t.nota')),
  ];
}

/* ---------- Legăturile cu pagina ---------- */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  const b = h('button', { type: 'button', id: 'b-teren', textContent: t('tr.titlu'), onclick: () => deschide() }), l = $('#lista-panouri');
  if (l && !$('#b-teren')) l.insertBefore(b, $('#b-clienti') ?? $('#b-noaptea') ?? null);
}
export function laLimba() { const b = $('#b-teren'); if (b) b.textContent = t('tr.titlu'); if (deschis()) deschide(fila); }
export function eveniment(e) {
  if (e?.tip !== 'teren') return;
  if (e.ce === 'tc-comanda' && o.pePC) return telecomanda(e.comanda);
  if (!deschis()) return;
  if (e.ce === 'tc' && S) { S.tc = e.tc; if (fila === 'tc' && document.activeElement?.tagName !== 'TEXTAREA') deseneaza(); return; }
  if (e.ce === 'card-progres' && S?.card.copiere) { Object.assign(S.card.copiere, e.progres); if (fila === 'card') deseneaza(); return; }
  if (document.activeElement?.matches?.('#sertar textarea, #sertar input:not([type="checkbox"]), #sertar select')) return;
  clearTimeout(ceasReincarcare); ceasReincarcare = setTimeout(incarca, 600);
}
export function laAnunt(e, el) {
  const f = { 'teren-card': 'card', 'teren-vreme': 'vreme' }[e?.panou]; if (!f || !el) return;
  el.append(h('button', { type: 'button', className: 'legatura', textContent: t('tr.deschide'), onclick: () => deschide(f) }));
}

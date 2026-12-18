// Pagina Raport: săptămâna în cifre, pe PC, pe telefon și împreună. Graficele sunt desenate de mână în SVG: fără biblioteci, merg și fără internet.
// Fiecare grafic are și un text care spune același lucru, pentru cititoarele de ecran.
import { dinServer, loc, t as T, tn } from './i18n.mjs';

const SVG = 'http://www.w3.org/2000/svg', GB = 1073741824, MB = 1048576;
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
const s = (tag, atribute = {}, ...copii) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(atribute)) e.setAttribute(k, v); e.append(...copii.filter((x) => x != null)); return e; };
const titlu = (t) => { const e = s('title'); e.textContent = t; return e; };

/* ---------- Scrierea cifrelor ---------- */
export const durata = (min) => { min = Math.round(min); const o = Math.floor(min / 60), m = min % 60; return o ? (m ? `${o} h ${m} min` : `${o} h`) : `${m} min`; };
const scurta = (min) => (min >= 60 ? `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}` : Math.round(min) + 'm');
export const marime = (o) => (o >= GB ? (o / GB).toLocaleString(loc(), { maximumFractionDigits: o >= 10 * GB ? 0 : 1 }) + ' GB' : o >= MB ? Math.round(o / MB) + ' MB' : o > 0 ? T('r.sub1') : '0 MB');
const zi = (z, fel = 'short') => new Date(z + 'T12:00:00').toLocaleDateString(loc(), { weekday: fel }).replace('.', '');
const data = (z, an) => new Date(z + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'long', ...(an ? { year: 'numeric' } : {}) });
const perioada = (deLa, panaLa) => (deLa.slice(0, 7) === panaLa.slice(0, 7) ? `${Number(deLa.slice(8))} – ${data(panaLa)}` : `${data(deLa)} – ${data(panaLa)}`);
const procent = (x) => Math.round(x * 100) + '%';
// Numele zilelor săptămânii, de la duminică (0), în limba aleasă: 7 ianuarie 2024 a fost o duminică.
const numeZi = (i) => new Date(2024, 0, 7 + i, 12).toLocaleDateString(loc(), { weekday: 'long' });


/* ---------- Graficele ---------- */
/** Minutele pe fiecare zi, ca bare. Linia punctată e media zilelor cu activitate. Lățimile sunt în procente, ca textul să rămână la mărimea lui pe orice ecran. */
function bareZile(d) {
  const H = 190, jos = 26, sus = 22, max = Math.max(60, ...d.peZi.map((z) => z.min)), lat = 100 / d.peZi.length, g = s('svg', { height: H, role: 'img', class: 'grafic bare', 'aria-label': T('r.a.zile', d.peZi.map((z) => `${zi(z.zi, 'long')} ${durata(z.min)}`).join(', ')) });
  const y = (min) => sus + (H - jos - sus) * (1 - min / max);
  if (d.mediaZi) { g.append(s('line', { x1: 0, x2: '100%', y1: y(d.mediaZi), y2: y(d.mediaZi), class: 'medie' }, titlu(T('r.a.medie', durata(d.mediaZi))))); }
  d.peZi.forEach((z, i) => {
    const mijloc = (i + .5) * lat + '%', inalt = Math.max(z.min ? 2 : 0, H - jos - y(z.min)), b = s('rect', { x: (i + .2) * lat + '%', y: H - jos - inalt, width: lat * .6 + '%', height: inalt, rx: 3, class: 'bara' + (d.ziMax?.zi === z.zi ? ' varf' : '') }, titlu(`${zi(z.zi, 'long')}: ${durata(z.min)}`));
    const v = s('text', { x: mijloc, y: H - jos - inalt - 6, class: 'valoare' }), n = s('text', { x: mijloc, y: H - 7, class: 'eticheta mijloc' });
    v.textContent = z.min ? scurta(z.min) : ''; n.textContent = zi(z.zi); g.append(b, v, n);
  });
  return g;
}
/** Zi × oră: cu cât e pătratul mai aprins, cu atât ai stat mai mult în ora aceea. */
function harta(d) {
  const R = 22, st = 9, C = (100 - st) / 24, sus = 18, max = Math.max(1, ...d.cald.flat()), varfuri = [];
  d.cald.forEach((l, i) => l.forEach((m, o) => varfuri.push({ i, o, m }))); varfuri.sort((a, b) => b.m - a.m);
  const g = s('svg', { height: sus + d.cald.length * R, role: 'img', class: 'grafic harta', 'aria-label': varfuri[0]?.m ? T('r.a.ore', varfuri.slice(0, 3).filter((v) => v.m).map((v) => `${zi(d.peZi[v.i].zi, 'long')} ${v.o}–${v.o + 1}, ${v.m} min`).join('; ')) : T('r.a.ore.gol') });
  for (let o = 0; o < 24; o += 3) { const t = s('text', { x: st + o * C + '%', y: 11, class: 'eticheta' }); t.textContent = String(o).padStart(2, '0'); g.append(t); }
  d.cald.forEach((l, i) => {
    const n = s('text', { x: 0, y: sus + i * R + 14, class: 'eticheta' }); n.textContent = zi(d.peZi[i].zi); g.append(n);
    l.forEach((m, o) => g.append(s('rect', { x: st + o * C + '%', y: sus + i * R, width: C * .86 + '%', height: R - 3, rx: 3, class: m ? 'cald' : 'rece', ...(m ? { 'fill-opacity': (.16 + .84 * Math.sqrt(m / max)).toFixed(2) } : {}) }, titlu(`${zi(d.peZi[i].zi, 'long')}, ${o}–${o + 1}: ${m} min`))));
  });
  return g;
}
/** Cercul discului: fiecare felie e un arc; liberul rămâne stins. */
function cerc(felii, mijloc, sub) {
  const total = felii.reduce((a, f) => a + f.octeti, 0) || 1, g = s('svg', { viewBox: '0 0 42 42', role: 'img', class: 'grafic cerc', 'aria-label': T('r.a.disc', felii.map((f) => `${dinServer(f.nume)} ${marime(f.octeti)}`).join(', ')) }); let de = 0;
  g.append(s('circle', { cx: 21, cy: 21, r: 15.915, class: 'inel' }));
  felii.forEach((f, i) => { const p = f.octeti / total * 100; if (!f.liber && p > .3) g.append(s('circle', { cx: 21, cy: 21, r: 15.915, class: 'felie f' + (i % 6), 'stroke-dasharray': `${Math.max(0, p - .6).toFixed(2)} ${(100 - Math.max(0, p - .6)).toFixed(2)}`, 'stroke-dashoffset': (25 - de).toFixed(2) }, titlu(`${dinServer(f.nume)}: ${marime(f.octeti)}`))); de += p; });
  const a = s('text', { x: 21, y: 20.5, class: 'cerc-mare' }), b = s('text', { x: 21, y: 26, class: 'cerc-mic' }); a.textContent = mijloc; b.textContent = sub; g.append(a, b);
  return g;
}
/** Șapte bare mici: mersul unei aplicații pe zile. */
function firicel(peZi) {
  const max = Math.max(1, ...peZi), g = s('svg', { viewBox: '0 0 49 18', class: 'firicel', 'aria-hidden': 'true' });
  peZi.forEach((m, i) => g.append(s('rect', { x: i * 7, y: 18 - Math.max(m ? 2 : 1, m / max * 18), width: 5, height: Math.max(m ? 2 : 1, m / max * 18), rx: 1, class: m ? 'plin' : 'gol' })));
  return g;
}

/* ---------- Bucățile paginii ---------- */
const card = (clasa, nume, ...copii) => h('section', { className: 'card ' + clasa }, h('h3', { textContent: nume }), ...copii);
const nota = (t) => h('p', { className: 'nota', textContent: t });
const rand = (st, dr, extra) => h('li', {}, h('span', { textContent: st }), extra ?? null, h('b', { textContent: dr }));
function schimbare(d) {
  if (d.schimbare == null) return h('span', { className: 'delta', textContent: d.inainteMin == null ? T('r.prima') : '' });
  return h('span', { className: 'delta ' + (d.schimbare > 0 ? 'sus' : d.schimbare < 0 ? 'jos' : '') }, (d.schimbare > 0 ? '▲ ' : d.schimbare < 0 ? '▼ ' : '') + T('r.fata', Math.abs(d.schimbare), durata(d.inainteMin)));
}
function cifre(d, fel) {
  const c = (n, v, sub) => h('div', { className: 'cifra' }, h('span', { textContent: n }), h('b', { textContent: v }), sub ? h('small', { textContent: sub }) : null);
  return h('section', { className: 'card cifre' },
    h('div', { className: 'total' }, h('span', { textContent: fel === 'telefon' ? T('r.timp.telefon') : fel === 'impreuna' ? T('r.timp.impreuna') : T('r.timp.pc') }), h('b', { textContent: durata(d.totalMin) }), schimbare(d)),
    c(T('r.medie'), durata(d.mediaZi), tn(d.zileActive, 'r.zile')),
    c(T('r.ziplina'), d.ziMax ? zi(d.ziMax.zi, 'long') : '–', d.ziMax ? durata(d.ziMax.min) : ''),
    c(T('r.oravarf'), d.oraMax == null ? '–' : `${d.oraMax}–${d.oraMax + 1}`, T('r.oravarf.sub')),
    c(T('r.aplicatii'), String(d.nrAplicatii), T('r.deschideri', d.deschideri)),
    fel === 'telefon' ? null : c(T('r.farapauza'), d.sirMaxMin ? durata(d.sirMaxMin) : '–', T('r.farapauza.sub')),
    c(fel === 'pc' ? T('r.date.pc') : T('r.date'), d.retea?.total ? marime(d.retea.total) : '–', fel === 'pc' ? T('r.date.sub.pc') : fel === 'telefon' ? T('r.date.sub.tel') : T('r.date.sub.imp')));
}
function aplicatii(d, fel) {
  const max = d.aplicatii[0]?.min || 1, lista = h('ol', { className: 'aplicatii' }), cate = 10;
  d.aplicatii.forEach((a, i) => {
    const bara = h('i', { className: 'bara-apl' + (a.pe === 'telefon' || fel === 'telefon' ? ' tel' : '') }); bara.style.width = Math.max(1, a.min / max * 100) + '%';
    const mers = a.inainteMin == null ? '' : a.min > a.inainteMin ? `▲ ${durata(a.min - a.inainteMin)}` : a.min < a.inainteMin ? `▼ ${durata(a.inainteMin - a.min)}` : '';
    lista.append(h('li', { hidden: i >= cate }, h('span', { className: 'nume' }, a.nume, a.pe ? h('em', { textContent: a.pe === 'pc' ? 'PC' : T('r.pe.telefon') }) : null), h('span', { className: 'timp', textContent: durata(a.min) }),
      h('span', { className: 'pista' }, bara), h('span', { className: 'amanunte', textContent: [procent(a.parte), a.deschideri ? T('r.deschideri', a.deschideri) : '', a.date ? marime(a.date) : '', mers].filter(Boolean).join(' · ') }), firicel(a.peZi)));
  });
  const mai = d.aplicatii.length > cate ? h('button', { type: 'button', className: 'legatura', textContent: T('r.toate', d.aplicatii.length), onclick: () => { lista.querySelectorAll('li[hidden]').forEach((x) => (x.hidden = false)); mai.remove(); } }) : null;
  return card('apl', T('r.apl.titlu'), d.aplicatii.length ? lista : nota(T('r.apl.gol')), mai);
}
function spatiu(r, fel) {
  const parti = [];
  if (fel !== 'telefon') {
    const d = r.spatiu.discuri.find((x) => x.sistem), felii = r.spatiu.felii;
    if (d && felii.length) parti.push(h('div', { className: 'cu-cerc' }, cerc(felii, marime(d.liber), T('r.liberpe', d.litera)),
      h('ul', { className: 'legenda' }, ...felii.map((f, i) => h('li', {}, h('i', { className: f.liber ? 'liber' : 'f' + (i % 6) }), h('span', { textContent: dinServer(f.nume) }), h('b', { textContent: marime(f.octeti) }))))));
    parti.push(h('ul', { className: 'discuri' }, ...r.spatiu.discuri.map((x) => { const b = h('i', {}); b.style.width = Math.round((1 - x.liber / (x.total || 1)) * 100) + '%'; return h('li', {}, h('span', { textContent: T('r.disc', x.litera) + (x.sistem ? '' : T('r.disc.citit')) }), h('span', { className: 'pista' }, b), h('b', { textContent: T('r.liberdin', marime(x.liber), marime(x.total)) })); })));
    for (const a of r.spatiu.alte) if (a.mari.length) parti.push(h('details', {}, h('summary', { textContent: T('r.mari', a.litera) }), h('ul', { className: 'randuri' }, ...a.mari.map((m) => rand(m.nume, m.partial ? T('r.peste', marime(m.octeti)) : marime(m.octeti)))), nota(a.partial ? T('r.mari.partial') : T('r.mari.nota'))));
  }
  if (fel !== 'pc' && r.telefon?.spatiuTotal) {
    const t = r.telefon, b = h('i', {}); b.style.width = Math.round((1 - t.spatiuLiber / t.spatiuTotal) * 100) + '%';
    parti.push(h('ul', { className: 'discuri' }, h('li', {}, h('span', { textContent: t.model || T('r.telefon') }), h('span', { className: 'pista tel' }, b), h('b', { textContent: T('r.liberdin', marime(t.spatiuLiber), marime(t.spatiuTotal)) }))),
      h('ul', { className: 'randuri' }, ...[[T('r.poze'), t.stocare?.peTip?.imagini], [T('r.filme'), t.stocare?.peTip?.video], [T('r.muzica'), t.stocare?.peTip?.audio], [T('r.aplicatii'), t.spatiuAplicatii]].filter(([, o]) => o > 0).map(([n, o]) => rand(n, marime(o))), ...t.spatiu.slice(0, 5).map((a) => rand(a.nume, marime(a.octeti)))));
  }
  return card('spatiu', T('r.spatiu'), ...parti, parti.length ? null : nota(T('r.spatiu.gol')));
}
function eliberezi(r) {
  const l = r.spatiu.lista;
  return card('liber', T('r.elibera', marime(r.spatiu.eliberabil)), l.length ? h('ul', { className: 'randuri' }, ...l.map((x) => rand(dinServer(x.ce), marime(x.octeti), h('em', { textContent: x.cuJarvis ? T('r.cujarvis') : T('r.dinwindows') })))) : nota(T('r.elibera.gol')),
    r.spatiu.nefolosite.length ? h('details', {}, h('summary', { textContent: T('r.nefolosite', r.spatiu.nefolosite.length) }), h('ul', { className: 'randuri' }, ...r.spatiu.nefolosite.map((a) => rand(a.nume, a.octeti ? marime(a.octeti) : '–', h('em', { textContent: T('r.zile', a.zile) }))))) : null,
    nota(T('r.elibera.nota')));
}
function actualizari(r, fel) {
  const a = r.actualizari, parti = [];
  if (fel !== 'telefon') {
    parti.push(h('h4', { textContent: T('r.act.aplicatii', a.aplicatii.length) }), a.aplicatii.length ? h('ul', { className: 'randuri strans' }, ...a.aplicatii.map((x) => rand(x.nume, `${x.versiune} → ${x.noua}`))) : nota(T('r.act.aplicatii.gol')));
    parti.push(h('h4', { textContent: `Windows: ${a.windows.length + a.drivere.length}` }), a.windows.length + a.drivere.length ? h('ul', { className: 'randuri strans' }, ...[...a.windows, ...a.drivere].map((x) => rand(x.titlu, x.octeti ? marime(x.octeti) : '', x.driver ? h('em', { textContent: 'driver' }) : null))) : nota(T('r.act.windows.gol')));
    if (a.video.length) parti.push(h('h4', { textContent: T('r.act.video') }), h('ul', { className: 'randuri strans' }, ...a.video.map((v) => rand(v.nume, v.data ? T('r.din', data(v.data, true)) : v.versiune, v.luni >= 9 ? h('em', { className: 'atentie', textContent: T('r.luni', v.luni) }) : null))));
  }
  if (fel !== 'pc' && r.telefon?.versiuni?.length) parti.push(h('h4', { textContent: T('r.act.telefon') }), h('ul', { className: 'randuri strans' }, ...r.telefon.versiuni.map((v) => rand(v.nume, v.versiune, h('em', { textContent: new Date(v.actualizata).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) })))), nota(T('r.act.telefon.nota')));
  return card('act', T('r.act.titlu'), ...parti, nota(T('r.act.nota')));
}
function sistem(r) {
  const p = r.pc.procese.filter((x) => x.cpu >= .3 || x.ramMB >= 300).slice(0, 8), porn = r.pornire;
  return card('sistem', T('r.sis.titlu'),
    p.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', { textContent: T('r.sis.program'), scope: 'col' }), h('th', { textContent: T('r.sis.procesor'), scope: 'col' }), h('th', { textContent: T('r.sis.memorie'), scope: 'col' }), h('th', { textContent: T('r.sis.io'), scope: 'col' }))),
      h('tbody', {}, ...p.map((x) => h('tr', {}, h('td', { textContent: x.nume }), h('td', { textContent: x.cpu.toLocaleString(loc(), { maximumFractionDigits: 1 }) + '%' }), h('td', { textContent: marime(x.ramMB * MB) }), h('td', { textContent: x.io ? marime(x.io) : '–' }))))) : nota(T('r.sis.gol')),
    h('h4', { textContent: T('r.sis.pornire', porn.filter((x) => x.activ).length, porn.length) }), h('p', { className: 'insiruire' }, ...porn.map((x) => h('span', { className: x.activ ? '' : 'oprit', textContent: x.nume.replace(/_[0-9A-F]{12,}$/i, ''), title: x.activ ? T('r.sis.porneste') : T('r.sis.oprit') }))),
    nota(T('r.sis.nota')));
}
function propuneri(nume, lista, { fel, raportId, laActiune, gol, cls = '', nativ }) {
  const ale = lista.filter((p) => fel === 'impreuna' || (fel === 'telefon') === (p.pe === 'telefon'));
  return card('propuneri' + cls, nume, ale.length ? h('ul', {}, ...ale.map((p) => {
    const stare = h('span', { className: 'nota', role: 'status' });
    const buton = p.peTelefon ? (nativ?.cere ? h('button', { type: 'button', className: 'buton mic', textContent: T('r.verificare'), onclick: () => nativ.cere('deschide', { ecran: 'verificare' }).catch((e) => (stare.textContent = e.message)) }) : null) : p.actiune && !p.doarCitire && !p.facut ? h('button', { type: 'button', className: 'buton mic', textContent: p.buton ? dinServer(p.buton) : T('r.fa'), onclick: async () => { buton.disabled = true; stare.textContent = ''; try { await laActiune(raportId, p.id); } catch (e) { stare.textContent = e.message; buton.disabled = false; } } }) : null;
    return h('li', {}, h('div', { className: 'ce' }, h('b', { textContent: dinServer(p.ce ?? p.titlu) }), p.octeti ? h('span', { className: 'marime', textContent: marime(p.octeti) }) : null, p.pe === 'telefon' && fel === 'impreuna' ? h('em', { textContent: T('r.pe.telefon') }) : null, p.platit ? h('em', { className: 'platit', textContent: T('r.platit') }) : null),
      h('p', { textContent: dinServer(p.dece) }), p.cum ? h('p', { className: 'cum', textContent: dinServer(p.cum) }) : null, // constatările fixe se traduc; ideile scrise de model rămân cum au venit
      p.platit ? h('span', { className: 'nota', textContent: T('r.platit.nota') }) : p.facut ? h('span', { className: 'nota', textContent: T('r.facut') }) : p.doarCitire ? h('span', { className: 'nota', textContent: T('r.doarcitire') }) : buton, stare);
  })) : nota(gol));
}

/** `leg` e legătura cu calculatorul, `pePC` spune dacă pagina e chiar pe el, `laDiscutie` întoarce la conversație (acolo apare cererea de acord). */
export function creeazaRaport({ leg, pePC, laDiscutie, laPunct, nativ }) {
  const $ = (q) => document.querySelector(q), sectiune = $('#raport'), corp = $('#raport-corp');
  let date = null, deschis = false, fel = 'pc', tura = 0, ceas = null;

  async function incarca(id, vazut = true) {
    const a = ++tura;
    try { const d = await leg.raport(id, vazut); if (a !== tura) return; date = d; if (vazut) laPunct?.(false); deseneaza(); }
    catch (e) { if (a === tura && !date) corp.replaceChildren(nota(e.message)); }
    // Cât se face un raport nou, pagina mai întreabă din când în când.
    clearTimeout(ceas); if (deschis && date?.inLucru) ceas = setTimeout(() => incarca(undefined, true), 8000);
  }
  const laActiune = async (raport, id) => { await leg.raportActiune(raport, id); laDiscutie?.(); };

  function cap(r) {
    const l = date.lista, i = r ? l.findIndex((x) => x.id === r.id) : -1, nav = (text, eticheta, tinta) => h('button', { type: 'button', className: 'buton mic', textContent: text, ariaLabel: eticheta, disabled: !tinta, onclick: () => incarca(tinta.id) });
    const tab = (id, text, are) => h('button', { type: 'button', textContent: text, ariaPressed: String(fel === id), disabled: !are, title: are ? '' : T('r.tab.fara'), onclick: () => { fel = id; deseneaza(); } });
    const acum = pePC ? h('button', { type: 'button', className: 'buton mic', textContent: date.inLucru ? T('r.seface') : T('r.acum'), disabled: date.inLucru, onclick: async (e) => { e.currentTarget.disabled = true; try { date = { ...date, ...(await leg.raportAcum()), raport: date.raport }; deseneaza(); incarca(date.raport?.id); } catch (x) { e.currentTarget.textContent = x.message; } } }) : null;
    return h('div', { className: 'raport-cap' }, h('div', {}, h('h2', { textContent: T('s.g.raport') }), h('p', { textContent: r ? perioada(r.deLa, r.panaLa) : T('r.niciunul') })),
      r ? h('div', { className: 'grup', role: 'group', ariaLabel: T('r.dispozitiv') }, tab('pc', 'PC', true), tab('telefon', T('r.telefon'), !!r.telefon), tab('impreuna', T('r.impreuna'), !!r.impreuna)) : null,
      h('div', { className: 'nav' }, r ? nav('‹', T('r.inainte'), l[i + 1]) : null, r ? nav('›', T('r.urmatoare'), i > 0 ? l[i - 1] : null) : null, acum, h('button', { type: 'button', className: 'buton mic', textContent: T('s.inchide'), onclick: () => laDiscutie?.() })));
  }
  function setari() {
    if (!pePC) return null; const st = date.setari, stare = h('span', { className: 'nota', role: 'status' });
    const ziAleasa = h('select', { ariaLabel: T('r.set.zi') }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => h('option', { value: i, textContent: numeZi(i), selected: i === st.zi }))), ora = h('select', { ariaLabel: T('r.set.ora') }, ...[...Array(24)].map((_, i) => h('option', { value: i, textContent: String(i).padStart(2, '0') + ':00', selected: i === st.ora }))), pornit = h('input', { type: 'checkbox', checked: st.pornit, id: 'raport-pornit' });
    const salveaza = async () => { try { date = { ...date, setari: (await leg.raportSetari({ zi: Number(ziAleasa.value), ora: Number(ora.value), pornit: pornit.checked })).setari }; stare.textContent = T('s.salvat'); } catch (e) { stare.textContent = e.message; } };
    ziAleasa.onchange = ora.onchange = pornit.onchange = salveaza;
    return h('p', { className: 'setari' }, pornit, h('label', { htmlFor: 'raport-pornit', textContent: T('r.set.auto') }), ziAleasa, T('r.set.la'), ora, stare);
  }
  function deseneaza() {
    if (!date) return; const r = date.raport;
    if (!r) return corp.replaceChildren(cap(null), h('section', { className: 'card gol' }, h('h3', { textContent: date.inLucru ? T('r.gol.lucru') : T('r.gol') }),
      nota(date.inLucru ? T('r.gol.lucru.nota') : tn(date.colector, 'r.gol.nota', numeZi(date.setari.zi), date.setari.ora, pePC ? T('r.gol.acum') : '')), setari()));
    if (fel !== 'pc' && !r[fel]) fel = 'pc';
    corp.dataset.fel = fel;
    const d = r[fel], comun = { fel, raportId: r.id, laActiune, nativ };
    corp.replaceChildren(...[cap(r), date.inLucru ? h('p', { className: 'nota lucru', role: 'status', textContent: T('r.lucru') }) : null,
      h('div', { className: 'tabla' }, cifre(d, fel),
        card('zile', T('r.pezile'), bareZile(d)), card('ore', T('r.peore'), harta(d), h('p', { className: 'scara', ariaHidden: 'true' }, T('r.maiputin') + ' ', h('i', { className: 't1' }), h('i', { className: 't2' }), h('i', { className: 't3' }), h('i', { className: 't4' }), ' ' + T('r.maimult'))),
        aplicatii(d, fel), spatiu(r, fel), fel === 'telefon' ? null : eliberezi(r), actualizari(r, fel),
        propuneri(T('r.opt'), r.propuneri.optimizare, { ...comun, gol: T('r.opt.gol') }),
        propuneri(T('r.functii'), [...r.propuneri.functii, ...(r.propuneri.platite ?? [])], { ...comun, fel: 'impreuna', gol: T('r.functii.gol') }),
        propuneri(T('r.sters'), r.propuneri.sters, { ...comun, cls: ' sters', gol: T('r.sters.gol') }),
        fel === 'telefon' ? null : sistem(r)),
      h('div', { className: 'raport-subsol' }, setari(),
        r.lipsa.length ? h('details', {}, h('summary', { textContent: T('r.lipsa') }), h('ul', {}, ...[...r.lipsa.map(dinServer), ...(r.telefon?.lipsa ?? []).map((x) => (x === 'utilizare' ? T('r.lipsa.utilizare') : T('r.lipsa.poze')))].map((x) => h('li', { textContent: x })))) : null,
        nota(T('r.subsol', new Date(r.facut).toLocaleString(loc(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) + (r.model?.nume ? T('r.subsol.idei', r.model.nume, r.model.cost ? T('bani', r.model.cost.toLocaleString(loc(), { maximumFractionDigits: 3 })) : T('r.dinabonament')) : '')))].filter(Boolean));
  }

  return {
    get deschis() { return deschis; },
    deschide() { deschis = true; sectiune.hidden = false; document.body.dataset.vedere = 'raport'; if (!date) corp.replaceChildren(nota(T('s.incarca'))); sectiune.scrollTop = 0; incarca(date?.raport?.id); },
    inchide() { deschis = false; clearTimeout(ceas); sectiune.hidden = true; if (document.body.dataset.vedere === 'raport') delete document.body.dataset.vedere; },
    /** Limba s-a schimbat: pagina deschisă se rescrie. */
    laLimba() { if (deschis) deseneaza(); },
    /** Evenimentele conversației: un raport nou aprinde punctul sau, dacă pagina e deschisă, o reîncarcă. */
    eveniment(e) {
      if (e.tip === 'raport-telefon') { if (deschis) incarca(date?.raport?.id); return; } // a sosit rezumatul telefonului (îl trimite android.mjs)
      if (e.tip !== 'anunt' || !e.raport) return; if (deschis) incarca(e.raport); else laPunct?.(true);
    },
  };
}

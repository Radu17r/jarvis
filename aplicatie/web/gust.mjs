// Foaia Gust: regulile învățate despre cum îi place omului să arate lucrul lui, cu încrederea fiecăreia. Le vede, le confirmă, le șterge sau adaugă una.
// Pe calculator alege și fișierul lui de gust și aprobă, rând cu rând, ce ar adăuga Jarvis în el; fără aprobare, fișierul nu se atinge.
import { t as T, tn } from './i18n.mjs';
import './texte-evidenta.mjs';
import { buton, formular, h, nota } from './clienti.mjs';

const DOMENII = ['video', 'foto', 'general'];
const domeniu = (x) => ({ video: T('k.g.video'), foto: T('k.g.foto'), general: T('k.g.general') })[x] ?? x;
/** Încrederea unei reguli, în cuvinte. Exportată pentru teste. */
export const incredere = (r) => ({ explicit: r.stare === 'confirmata' ? T('k.g.confirmata') : T('k.g.explicit'), repetat: T('k.g.repetat'), 'o-data': T('k.g.odata') })[r.incredere] ?? r.incredere;
const SEMN = { explicit: '●●●', repetat: '●●○', 'o-data': '●○○' };
/** De unde vine o regulă: din fișierul lui sau din ce a spus în Jarvis. Exportată pentru teste. */
export const sursa = (r) => (r.sursa === 'fisier' ? (r.sectiune ? T('k.g.dinfisier.sectiune', r.sectiune) : T('k.g.dinfisier')) + (r.vazuta ? ' · ' + tn(r.vazuta, 'k.g.vazuta') : '') : r.vazuta > 1 ? T('k.g.dinjarvis') + ' · ' + tn(r.vazuta, 'k.g.vazuta') : T('k.g.dinjarvis'));

/** @param {{cere: Function, pePC: boolean, alege?: Function}} o  `cere(ce, date)` întoarce foaia întreagă; `alege()` deschide fereastra de fișiere, pe calculator. */
export async function gust({ cere, pePC, alege }) {
  const foaie = document.querySelector('#sertar'), stare = h('p', { className: 'nota', role: 'status' }), corp = h('div', { className: 'st-foaie' }, nota(T('s.incarca')));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: T('k.g.titlu') }), buton(T('s.inchide'), () => foaie.close(), 'buton')), stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  let d = null; const sigur = new Set(), scoase = new Set();
  async function fa(ce, date, mesaj = '') { stare.textContent = ''; try { const r = await cere(ce, date); if (r.reguli) d = r; deseneaza(); stare.textContent = typeof mesaj === 'function' ? mesaj(r) : mesaj; return r; } catch (e) { stare.textContent = e.message; return null; } }

  function fisier() {
    if (!pePC) return d.areFisier ? nota(T('k.g.fisier.pc')) : null;
    const f = formular([['cale', T('k.g.fisier.cale'), { value: d.dinConfigurare ? '' : d.fisier, maxLength: 500 }]], T('k.salveaza'), (v) => fa('fisier-pune', v, T('s.salvat')),
      alege ? [buton(T('k.g.fisier.alege'), async () => { try { const ales = (await alege()).fisier; if (ales) f.pune('cale', ales); } catch (e) { stare.textContent = e.message; } }, 'intreaba')] : []);
    return h('section', {},
      nota(!d.areFisier ? T('k.g.fisier.lipsa') : d.preaMare ? T('k.g.fisier.mare', d.fisier) : d.fisierGasit ? T('k.g.fisier', d.fisier) : T('k.g.fisier.negasit', d.fisier), d.areFisier && (!d.fisierGasit || d.preaMare) ? 'alarma' : ''),
      h('details', {}, h('summary', { textContent: T('k.g.fisier.schimba') }), nota(T('k.g.fisier.nota')), f));
  }
  // Ce ar adăuga Jarvis în fișierul lui: fiecare rând se vede cum va fi scris și are bifa lui. Se scrie doar ce rămâne bifat, la apăsarea pe Aprob.
  function propunere() {
    if (!pePC || !d.propunere.length) return null;
    const alese = () => d.propunere.filter((a) => !scoase.has(a.cheie)).map((a) => a.cheie);
    return h('section', { className: 'st-ciorna' }, h('h3', { textContent: T('k.g.prop.titlu') }), nota(T('k.g.prop.nota', d.fisier)),
      h('ul', { className: 'marunte' }, d.propunere.map((a) => h('li', {},
        h('label', { className: 'st-bifa' }, h('input', { type: 'checkbox', checked: !scoase.has(a.cheie), onchange: (e) => { if (e.target.checked) scoase.delete(a.cheie); else scoase.add(a.cheie); } }), h('span', { textContent: T('k.g.prop.la', a.sectiune) })),
        h('pre', { className: 'st-diff', textContent: '+ ' + a.linie })))),
      h('div', { className: 'butoane' }, buton(T('k.g.prop.aprob'), () => { const chei = alese(); if (chei.length) fa('aproba', { chei, aprobat: true }, (r) => tn(r.adaugate ?? 0, 'k.g.prop.gata')); else stare.textContent = T('k.g.prop.nimic'); })));
  }
  const regula = (r) => h('li', { className: 'st-regula' }, h('p', { textContent: r.text }),
    h('p', { className: 'nota' }, h('span', { className: 'st-runde', textContent: SEMN[r.incredere] ?? '', ariaHidden: 'true' }), ' ' + incredere(r) + ' · ' + sursa(r)),
    h('div', { className: 'butoane' }, r.incredere !== 'explicit' ? buton(T('k.g.confirma'), () => fa('confirma', { cheie: r.cheie }), 'intreaba') : null,
      buton(sigur.has(r.cheie) ? T('k.sigur') : T('s.sterge'), () => { if (sigur.has(r.cheie)) { sigur.delete(r.cheie); fa('sterge', { cheie: r.cheie }); } else { sigur.add(r.cheie); deseneaza(); } }, 'intreaba')));
  function lista() {
    if (!d.reguli.length) return nota(T('k.g.gol'));
    return DOMENII.map((dom) => { const l = d.reguli.filter((r) => r.domeniu === dom); return l.length ? [h('h3', { textContent: domeniu(dom) + ' · ' + tn(l.length, 'k.g.reguli') }), h('ul', {}, l.map(regula))] : null; });
  }
  const noua = () => h('details', {}, h('summary', { textContent: T('k.g.noua') }), nota(T('k.g.noua.nota')),
    formular([['text', T('k.g.noua.text'), { maxLength: 240, required: true }], ['domeniu', T('k.g.domeniu'), { value: 'video' }, DOMENII.map((x) => [x, domeniu(x)])]], T('k.adauga'), (v) => fa('noteaza', v)));
  const sterse = () => (d.sterse.length ? h('details', {}, h('summary', { textContent: tn(d.sterse.length, 'k.g.sterse') }), nota(T('k.g.sterse.nota')),
    h('ul', { className: 'marunte' }, d.sterse.map((r) => h('li', { className: 'st-memento' }, h('span', { textContent: r.text }), buton(T('k.g.reda'), () => fa('reda', { cheie: r.cheie }), 'intreaba'))))) : null);

  function deseneaza() { if (!d) return; const loc0 = foaie.scrollTop; corp.replaceChildren(...[nota(T('k.g.nota')), fisier(), propunere(), lista(), noua(), sterse(), nota(T('k.g.subsol'))].flat(Infinity).filter(Boolean)); foaie.scrollTop = loc0; }
  try { d = await cere('stare'); deseneaza(); } catch (e) { corp.replaceChildren(nota(e.message)); }
  return { reia: async () => { if (!foaie.open || !corp.isConnected || (corp.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) return; try { d = await cere('stare'); deseneaza(); } catch {} } };
}

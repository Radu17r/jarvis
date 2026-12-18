// Panoul de costuri, în foaia din dreapta: pe zi, pe portofel, pe agent, pe model și pe proiect, cu estimarea lunii.
// Același pe calculator și pe telefon; datele le face calculatorul (costuri.mjs). Culorile vin din temă, deci merge pe întunecat și pe luminos.
import { dinServer, inLei, limba, t } from './i18n.mjs';
import './texte-mici.mjs';

const SVG = 'http://www.w3.org/2000/svg';
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
const s = (tag, p = {}, ...copii) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(p)) e.setAttribute(k, v); e.append(...copii); return e; };
/** „$0.0042”, „$1.20”. */
export const bani = (n) => '$' + (n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2));
// Totalurile lunii se arată și în lei, aproximativ, cu cursul din Setări (QA UX).
const baniLei = (n) => bani(n) + (n >= 0.01 ? ' (' + inLei(n) + ')' : '');
const loc = () => (limba() === 'en' ? 'en-GB' : 'ro-RO');
const zi = (z, fel = 'short') => new Date(z + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: fel });
const PORTOFEL = { api: 'm.cost.p.api', abonament: 'm.cost.p.abonament', gratuit: 'm.cost.p.gratuit', chatgpt: 'm.cost.p.chatgpt', openai: 'm.cost.p.openai' };

/** Graficul pe zile: o bară pe zi, cu un text care spune același lucru pentru cititoarele de ecran. */
function grafic(zile) {
  const H = 150, jos = 22, max = Math.max(0.01, ...zile.map((z) => z.cost)), lat = 100 / zile.length, scump = zile.reduce((a, b) => (b.cost > a.cost ? b : a), zile[0]);
  const g = s('svg', { height: H, width: '100%', role: 'img', class: 'c-grafic', 'aria-label': t('m.cost.grafic', zile.length, bani(zile.reduce((a, b) => a + b.cost, 0)), scump?.cost ? `${zi(scump.zi, 'long')}, ${bani(scump.cost)}` : '—') });
  g.append(s('line', { x1: 0, x2: '100%', y1: H - jos + .5, y2: H - jos + .5, class: 'c-axa' }));
  zile.forEach((z, i) => {
    const inalt = z.cost ? Math.max(2, (H - jos - 14) * z.cost / max) : 0, b = s('rect', { x: (i + .18) * lat + '%', y: H - jos - inalt, width: lat * .64 + '%', height: inalt, rx: 2, class: 'c-bara' + (z === scump && z.cost ? ' varf' : '') });
    b.append(s('title', {}, `${zi(z.zi, 'long')}: ${bani(z.cost)} · ${t('m.cost.cereri', z.cereri)}`)); g.append(b);
    if (i === 0 || i === zile.length - 1 || i === Math.floor(zile.length / 2)) g.append(s('text', { x: (i + .5) * lat + '%', y: H - 6, 'text-anchor': i === 0 ? 'start' : i === zile.length - 1 ? 'end' : 'middle', class: 'c-eticheta' }, zi(z.zi)));
  });
  if (scump?.cost) g.append(s('text', { x: '100%', y: 10, 'text-anchor': 'end', class: 'c-eticheta' }, t('m.cost.maxim', bani(max))));
  return g;
}

/** O listă cu bare: cost și număr de cereri. Bara arată costul; unde nimic nu costă (abonament, local), arată numărul de cereri. */
function lista(randuri, numeRand) {
  const dupaCost = randuri.some((r) => r.cost > 0), max = Math.max(...randuri.map((r) => (dupaCost ? r.cost : r.cereri)), 1e-9);
  return h('ul', { className: 'c-lista' }, randuri.map((r) => {
    const bara = h('i'); bara.style.width = Math.max(1.5, ((dupaCost ? r.cost : r.cereri) / max) * 100) + '%';
    return h('li', {}, h('span', { className: 'c-nume', textContent: numeRand(r) }), h('span', { className: 'c-cifra', textContent: (r.cost > 0 ? bani(r.cost) + ' · ' : '') + t('m.cost.cereri', r.cereri) }), h('span', { className: 'c-pista' }, bara));
  }));
}

/** Conținutul panoului, din datele calculatorului. Exportat pentru teste. */
export function continut(d, bugete = []) {
  const nota = (x) => h('p', { className: 'nota', textContent: x });
  const cifra = (eticheta, valoare, sub) => h('div', { className: 'c-cifra-mare' }, h('span', { textContent: eticheta }), h('b', { textContent: valoare }), sub ? h('small', { textContent: sub }) : null);
  return [
    nota(t('m.cost.ciclu', zi(d.start, 'long'), d.zileTrecute, d.zileCiclu)),
    h('div', { className: 'c-cifre' },
      cifra(t('m.cost.luna'), baniLei(d.luna.cheltuit), t('m.cost.plafon', bani(d.plafon))),
      cifra(t('m.cost.estimare'), baniLei(d.luna.estimare), d.luna.estimare > d.plafon ? t('m.cost.peste') : t('m.cost.sub')),
      cifra(t('m.cost.cereri.luna'), String(d.cereri), null)),
    d.luna.alte > 0 ? nota(t('m.cost.alte', bani(d.luna.alte))) : null,
    h('h3', { textContent: t('m.cost.pezi', d.zile.length) }), grafic(d.zile),
    h('h3', { textContent: t('m.cost.peportofel') }), d.pePortofel.length ? lista(d.pePortofel, (r) => t(PORTOFEL[r.cheie] ?? 'm.cost.p.gratuit')) : nota(t('m.cost.gol')),
    h('h3', { textContent: t('m.cost.peagent') }), d.peAgent.length ? lista(d.peAgent, (r) => dinServer(r.nume)) : nota(t('m.cost.gol')),
    h('h3', { textContent: t('m.cost.pemodel') }), d.peModel.length ? lista(d.peModel, (r) => r.cheie) : nota(t('m.cost.gol')),
    h('h3', { textContent: t('m.cost.peproiect') }), d.peProiect.length ? lista(d.peProiect, (r) => (r.client ? `${r.cheie} (${r.client})` : '#' + r.cheie)) : null, nota(t('m.cost.proiect.nota')),
    ...bugete, // bugetele pe proiect și pe client (bugete.mjs)
    nota(t('m.cost.subsol')),
  ];
}

/** Deschide panoul în foaia din dreapta și îl umple când vin datele. */
export async function deschideCosturi(ia, bugete = null) {
  const foaie = document.querySelector('#sertar'), corp = h('div', { className: 'costuri' }, h('p', { className: 'nota', textContent: t('s.incarca') }));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: t('m.cost.titlu') }), h('button', { type: 'button', className: 'buton', textContent: t('s.inchide'), onclick: () => foaie.close() })), corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  const umple = (d) => { const loc = foaie.scrollTop; corp.replaceChildren(...continut(d, bugete?.(d, umple) ?? []).filter(Boolean)); foaie.scrollTop = loc; };
  try { umple(await ia()); } catch (e) { corp.replaceChildren(h('p', { className: 'nota', textContent: e.message })); }
}

// Însoțitorul, partea din pagină: spune calculatorului când scrii sau vorbești (ca anunțurile să aștepte o pauză),
// pune semnul mic „sursă: căutare web” și butonul „Analiză” sub răspunsuri, ține modul mut și deschide foile
// „Unde am rămas”, „Pregătit de Jarvis” și „Promisiuni”. Logica stă pe calculator, în idei-server.mjs.
import { loc, t } from './i18n.mjs';
import { paragrafe } from './text.mjs';
import './texte-idei.mjs';

const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
const buton = (text, onclick, cls = 'buton mic') => h('button', { type: 'button', className: cls, textContent: text, onclick });
const nota = (text, cls = '') => h('p', { className: 'nota' + (cls ? ' ' + cls : ''), textContent: text });
const SURSE = ['web', 'cautare', 'mail', 'document', 'ecran', 'telefon', 'clienti', 'fisier'];
const numeSursa = (s) => (SURSE.includes(s) ? t('ia.sursa.' + s) : String(s));
/** Eticheta mică de sub răspuns, „sursă: căutare web”, cu explicația la trecerea mouse-ului. null fără surse din afară. */
export function semnAfara(surse, injectie = false) {
  const l = [...new Set((surse ?? []).filter((x) => typeof x === 'string'))]; if (!l.length) return null;
  const nume = l.map(numeSursa).join(', ');
  return { text: t('ia.semn.afara', nume) + (injectie ? ' · ' + t('ia.semn.injectie') : ''), titlu: t('ia.semn.afara.titlu', nume), alarma: injectie === true };
}

let o = { pePC: true, local: null, leg: () => null, setari: () => ({}) };
const afara = new Map(); // id lucrare → { surse: Set, injectie }
let activAcum = '', trimisLa = 0, ultimaScriere = 0, ceas = null;

/** O cerere către calculator: pe PC direct, pe telefon prin releu. */
const cere = async (ce, date = {}) => (o.pePC ? o.local('/api/idei', { ce, date }) : o.leg().mici('idei', { ce, date }));

/** Spune calculatorului ce faci acum: „scrie”, „vorbeste” sau nimic. Rar, ca să nu încarce legătura. */
function semnal(ce) {
  if (ce === activAcum && Date.now() - trimisLa < 20_000) return;
  activAcum = ce; trimisLa = Date.now();
  cere('activ', { ce }).catch(() => {});
}
function stareaPaginii() {
  const st = document.body.dataset.st;
  if (st === 'asculta' || st === 'vorbesc') return semnal('vorbeste');
  if (Date.now() - ultimaScriere < 6000) return semnal('scrie');
  semnal('');
}

/** `camp`: câmpul de scris; `pePC`, `local`, `leg`, `setari` ca la celelalte module. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  o.camp?.addEventListener('input', () => { ultimaScriere = Date.now(); stareaPaginii(); clearTimeout(ceas); ceas = setTimeout(stareaPaginii, 6500); });
  new MutationObserver(stareaPaginii).observe(document.body, { attributes: true, attributeFilter: ['data-st'] });
}

/** Răspuns mut (Setări › Voce): Jarvis nu rostește răspunsurile; sunetul de final rămâne. */
export const mut = () => o.setari()?.caracter?.mut === true;

/** Un eveniment din conversație: ține minte ce surse din afară a citit fiecare lucrare și arată estimarea înainte de lucru. */
export function eveniment(e, gaseste) {
  if (e.tip === 'afara' && e.id) {
    const x = afara.get(e.id) ?? { surse: new Set(), injectie: false };
    for (const s of e.surse ?? []) x.surse.add(s);
    x.injectie ||= e.injectie === true; afara.set(e.id, x);
    if (afara.size > 200) afara.delete(afara.keys().next().value);
  } else if (e.tip === 'estimare' && e.id) {
    // Doar la lucrările mari (cel puțin un minut sau 10 cenți), ca o notă mică, nu ca text al răspunsului.
    const el = gaseste?.(e.id); if (!el || el.querySelector('.ia-estimare') || !(Number(e.minute) >= 1 || Number(e.cost) >= 0.1)) return;
    const bani = e.portofel === 'api' ? t('ia.est.api', fix(e.cost)) : t('ia.est.abonament', fix(e.cost));
    el.append(nota(t('ia.estimare', `${bani}, ${t('ia.est.rest', Math.round((e.tokeni ?? 0) / 1000) + 'k', Math.max(1, Math.round(e.minute ?? 1)), e.model ?? '')}`), 'ia-estimare'));
  }
}
const fix = (n) => (Number(n) < 0.01 ? Number(n || 0).toFixed(4) : Number(n).toFixed(2));

/** Sub un răspuns încheiat: semnul „conținut din afară” (dacă e cazul) și butonul „Analiză”. */
export function subRaspuns(el, id, meta, eroare) {
  el.querySelectorAll('.ia-semn').forEach((x) => x.remove());
  const viu = afara.get(id), surse = [...new Set([...(meta?.meta?.dinAfara ?? meta?.dinAfara ?? []), ...(viu?.surse ?? [])])].filter((x) => typeof x === 'string');
  const injectie = viu?.injectie || meta?.meta?.injectie === true || meta?.injectie === true;
  const semn = semnAfara(surse, injectie);
  // Semnul stă mic, în rândul de jos (model · plată · sursă · Analiză), nu ca un paragraf al răspunsului.
  if (semn) { let r = el.querySelector('.sursa'); if (!r) el.append(r = h('p', { className: 'sursa' })); const x = h('span', { className: 'ia-semn' + (semn.alarma ? ' alarma' : ''), title: semn.titlu, textContent: semn.text }); const b = r.querySelector('.ia-analiza'); if (r.textContent) x.prepend(' · '); if (b) r.insertBefore(x, b.previousSibling ?? b); else r.append(x); }
  if (eroare || !meta?.model || !id || id.startsWith('nr-')) return;
  const s = el.querySelector('.sursa');
  if (s && !s.querySelector('.ia-analiza')) s.append(' · ', h('button', { type: 'button', className: 'legatura ia-analiza', textContent: t('ia.analiza'), title: t('ia.analiza.eticheta'), onclick: () => deschideAnaliza(id) }));
}

/** Butonul de sub un anunt al însoțitorului: ciorna pregătită, „unde am rămas”, promisiunile. */
export function butonAnunt(e) {
  if (e.panou === 'pregatit' && e.pregatit) return buton(t('ia.pregatit.deschide'), () => deschidePregatit(e.pregatit), 'legatura');
  if (e.panou === 'predare') return buton(t('ia.predare.deschide'), () => deschideUnde(), 'legatura');
  if (e.panou === 'promisiuni') return buton(t('ia.foaie.buton'), () => deschideFoaia(), 'legatura');
  return null;
}

/** „Nu mă interesează” sub un anunț nechemat care are un fel (panou); cele urgente și loturile nu au. După trei, calculatorul întreabă o dată dacă să renunțe. */
export function butonRespinge(e) {
  const fel = String(e?.fel ?? e?.panou ?? '');
  if (!e?.prioritate || e.prioritate === 'urgent' || e.lot || !/^[a-z0-9-]{2,40}$/.test(fel)) return null;
  const b = buton(t('ia.respinge'), async () => { b.disabled = true; try { await cere('anunt-respins', { fel }); b.replaceWith(h('span', { className: 'nota', textContent: t('ia.respins') })); } catch { b.disabled = false; } }, 'legatura');
  return b;
}

/* ---------- Foile ---------- */
function foaie(titlu) {
  const f = document.querySelector('#sertar'), stare = h('p', { className: 'nota', role: 'status' }), corp = h('div', { className: 'st-foaie' }, nota(t('s.incarca')));
  f.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: titlu }), buton(t('s.inchide'), () => f.close(), 'buton')), stare, corp);
  if (!f.open) f.showModal(); f.scrollTop = 0;
  return { corp, stare, gresit: (e) => { stare.textContent = e.message; corp.replaceChildren(); } };
}
const rand = (eticheta, valoare) => (valoare ? h('p', {}, h('strong', { textContent: eticheta + ': ' }), valoare) : null);

/** „Analiză”: cine a răspuns, din ce s-a plătit, ce unelte și surse a folosit, cât de sigur e și, la cerere, ce a presupus. */
export async function deschideAnaliza(id = null) {
  const { corp, stare, gresit } = foaie(t('ia.analiza.titlu'));
  async function arata(presupuneri) {
    let a; try { a = (await cere('analiza', { id, presupuneri })).analiza; } catch (e) { return gresit(e); }
    stare.textContent = '';
    const plata = { gratuit: t('ia.p.gratuit'), api: t('ia.p.api', fix(a.cost) + ' $'), abonament: t('ia.p.abonament'), chatgpt: t('ia.p.chatgpt'), openai: t('ia.p.openai') }[a.portofel] ?? a.portofel;
    const unelte = [...new Set((a.unelte ?? []).map((u) => String(u.nume).replace(/^mcp__/, '').replaceAll('__', ' · ')))];
    const surse = [...new Set(a.dinAfara.map((x) => x.sursa))];
    corp.replaceChildren(...[ // rândurile lipsă (null) nu se afișează
      rand(t('ia.a.cerere'), a.cerere),
      rand(t('ia.a.model'), [a.model, a.effort].filter(Boolean).join(' · ')),
      rand(t('ia.a.motiv'), a.motiv),
      rand(t('ia.a.plata'), plata + (a.dece ? ' · ' + a.dece : '')),
      a.durataMs ? rand(t('ia.a.durata'), t('ia.a.sec', (a.durataMs / 1000).toLocaleString(loc(), { maximumFractionDigits: 1 }))) : null,
      a.estimare ? rand(t('ia.a.estimare'), `${fix(a.estimare.cost)} $ · ${a.estimare.model ?? ''}`) : null,
      rand(t('ia.a.unelte'), unelte.length ? unelte.slice(0, 12).join(', ') : t('ia.a.niciuna')),
      a.surse?.length ? h('div', {}, h('h3', { textContent: t('ia.a.surse') }), h('ul', { className: 'marunte' }, [...new Set(a.surse)].slice(0, 8).map((s) => h('li', { textContent: s })))) : null,
      rand(t('ia.a.afara'), surse.length ? t('ia.a.afara.da', surse.map(numeSursa).join(', ')) : t('ia.a.afara.nu')),
      a.injectie?.length ? h('div', {}, nota(t('ia.a.injectie'), 'alarma'), h('ul', { className: 'marunte' }, a.injectie.map((s) => h('li', { textContent: s })))) : null,
      rand(t('ia.a.incredere'), t('ia.a.inc.' + (a.incredere?.nivel === 'mica' ? 'mica' : a.incredere?.nivel === 'mare' ? 'mare' : 'medie')) + (a.incredere?.motive?.length ? ' · ' + a.incredere.motive.join('; ') : '')),
      a.presupuneri ? h('div', {}, h('h3', { textContent: t('ia.a.presupuneri') }), ...paragrafe(a.presupuneri)) : h('div', { className: 'butoane' }, buton(t('ia.a.presupune'), () => { stare.textContent = t('s.incarca'); arata(true); }), nota(t('ia.a.presupune.nota'))),
    ].filter(Boolean));
  }
  await arata(false);
}

/** „Unde am rămas?”: rezumatul de predare, pe toate proiectele sau pe unul. */
export async function deschideUnde(proiect = '') {
  const { corp, stare, gresit } = foaie(t('ia.unde.titlu'));
  try { const u = (await cere('unde', { proiect })).unde; stare.textContent = ''; corp.replaceChildren(...paragrafe(u.detalii ? u.text + '\n\n' + u.detalii : u.text)); } catch (e) { gresit(e); }
}

const copiaza = (text, stare) => navigator.clipboard?.writeText(text).then(() => { stare.textContent = t('ia.copiat'); }, () => {});

/** O ciornă pregătită: textul întreg, de copiat. Nimic nu se trimite de aici. */
export async function deschidePregatit(id) {
  const { corp, stare, gresit } = foaie(t('ia.pregatit.titlu'));
  try {
    const p = (await cere('pregatit', { id })).pregatit; stare.textContent = '';
    const text = h('textarea', { className: 'st-text', rows: 14, value: p.text ?? '', readOnly: true, 'aria-label': t('ia.pregatit.titlu') });
    corp.replaceChildren(nota(t('ia.pregatit.nota')), text, h('div', { className: 'butoane' }, buton(t('ia.copiaza'), () => copiaza(text.value, stare)), buton(t('ia.foaie.buton'), () => deschideFoaia(), 'legatura')));
  } catch (e) { gresit(e); }
}

/** Foaia „Ciorne și promisiuni”: ce a pregătit Jarvis, promisiunile ținute minte și anunțurile care așteaptă o pauză. */
export async function deschideFoaia() {
  const { corp, stare, gresit } = foaie(t('ia.foaie.buton'));
  const ziua = (d) => new Date(d + 'T12:00:00').toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
  const ora = (ms) => new Date(ms).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  async function fa(ce, date) { stare.textContent = ''; try { deseneaza(await cere(ce, date)); } catch (e) { stare.textContent = e.message; } }
  function deseneaza(d) {
    const asteapta = d.anunturi?.asteapta ?? 0;
    corp.replaceChildren(...[
      asteapta ? h('div', { className: 'st-memento' }, nota(t('ia.coada', asteapta)), buton(t('ia.coada.acum'), () => fa('anunturi-acum'))) : null,
      d.oprite?.length ? h('div', { className: 'st-memento' }, nota(t('ia.oprite', d.oprite.join(', '))), buton(t('ia.oprite.porneste'), () => fa('anunturi-reporneste'))) : null,
      h('h3', { textContent: t('ia.pregatit.titlu') }), nota(t('ia.pregatit.nota')),
      d.pregatite.length ? h('ul', { className: 'marunte' }, d.pregatite.map((p) => h('li', { className: 'st-memento' }, h('span', { textContent: `${p.titlu} · ${ora(p.la)}` }), h('span', {}, buton(t('ia.pregatit.deschide'), () => deschidePregatit(p.id), 'legatura'), buton('×', () => fa('pregatit-sterge', { id: p.id }), 'buton mic st-x'))))) : nota(t('ia.pregatit.gol')),
      h('h3', { textContent: t('ia.promisiuni.titlu') }),
      d.promisiuni.length ? h('ul', { className: 'marunte' }, d.promisiuni.map((p) => h('li', { className: 'st-memento' }, h('span', { textContent: `${p.text}${p.termen ? ' · ' + t('ia.promisiuni.termen', ziua(p.termen)) : ''}` }), h('span', {}, buton(t('ia.facut'), () => fa('promisiune-gata', { id: p.id })), buton('×', () => fa('promisiune-sterge', { id: p.id }), 'buton mic st-x'))))) : nota(t('ia.promisiuni.gol')),
    ].filter(Boolean));
  }
  try { const d = await cere('stare'); deseneaza(d); } catch (e) { gresit(e); }
}

// Foaia din dreapta: proiectele și conversațiile vechi cu Claude. Apar doar la cine le are configurate.
import { loc, t as T, tn } from './i18n.mjs';

const $ = (s) => document.querySelector(s), foaie = $('#sertar');
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; }; // aria-* și role ca atribute (QA X2)
const data = (d) => new Date(d).toLocaleDateString(loc(), { day: 'numeric', month: 'long', ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const nota = (t) => h('p', { className: 'nota', textContent: t });
const inchide = () => foaie.close();
foaie.addEventListener('click', (e) => { if (e.target === foaie) inchide(); }); // click pe fundal

/** Deschide foaia pe loc și o umple când vine răspunsul; pe telefon drumul până la calculator poate dura o secundă. */
async function deschide(titlu, ia, arata) {
  const corp = h('div', {}, nota(T('s.incarca')));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: titlu }), h('button', { type: 'button', className: 'buton', textContent: T('s.inchide'), onclick: inchide })), corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  try { corp.replaceChildren(...arata(await ia()).filter(Boolean)); } catch (e) { corp.replaceChildren(nota(e.message)); }
}

// Deschide un terminal cu Claude Code pe calculator: reia sesiunea dată sau pornește una nouă, cu predarea proiectului scrisă de Jarvis.
function inClaudeCode(leg, date, eticheta) {
  const stare = h('span', { className: 'nota', role: 'status' });
  const b = h('button', { type: 'button', className: 'intreaba', textContent: T('p.cc'), ariaLabel: T('p.cc.aria', eticheta), onclick: async () => { b.disabled = true; stare.textContent = ''; try { const r = await leg.punte('continua', date); stare.textContent = r.nou ? T('p.cc.nou') : T('p.cc.reluat'); } catch (e) { stare.textContent = e.message; } b.disabled = false; } });
  return [b, stare];
}

export function proiecte({ leg, intreaba, pePC }) {
  const unde = (t) => h('button', { type: 'button', className: 'intreaba', textContent: T('p.unde'), ariaLabel: T('p.unde.aria', t), onclick: () => { inchide(); intreaba(`Unde am rămas cu ${t}?`); } }); // întrebarea pleacă la Jarvis, în română
  const buton = (t) => (pePC && leg.punte ? h('div', { className: 'butoane' }, unde(t), ...inClaudeCode(leg, { proiect: t }, t)) : unde(t));
  const rand = (p) => h('li', { className: p.inchis ? 'inchis' : '' }, h('b', { textContent: p.titlu }), p.stadiu ? h('p', { className: 'stadiu', textContent: p.stadiu }) : null, p.rest ? nota(p.rest) : null, buton(p.titlu));
  return deschide(T('b.proiecte'), () => leg.proiecte(), ({ clienti, laTine, actualizat }) => {
    const inchise = clienti.flatMap((c) => c.proiecte.filter((p) => p.inchis).map((p) => ({ ...p, titlu: `${p.titlu} (${c.client})` })));
    return [
      ...(laTine.length ? [h('h3', { textContent: T('p.latine') }), h('ul', {}, ...laTine.map((t) => h('li', {}, h('b', { textContent: t.task }), nota(t.stadiu), buton(`${t.task} (${t.cod})`))))] : []),
      ...clienti.flatMap((c) => { const l = c.proiecte.filter((p) => !p.inchis); return l.length ? [h('h3', { textContent: c.client }), h('ul', {}, ...l.map(rand))] : []; }),
      inchise.length ? h('details', {}, h('summary', { textContent: T('p.incheiate', inchise.length) }), h('ul', {}, ...inchise.map(rand))) : null,
      actualizat ? nota(T('p.actualizat', data(actualizat))) : null,
    ];
  });
}

export function conversatii({ leg, continua, pePC, adu }) {
  return deschide(T('b.conversatii'), () => leg.conversatii(''), (prima) => {
    const lista = h('ul', {}), cauta = h('input', { type: 'search', placeholder: T('p.cauta'), ariaLabel: T('p.cauta.aria') }); let ceas, tura = 0;
    const rand = (c) => h('li', {}, h('b', { textContent: c.titlu }), nota(`${data(c.ultima)} · ${c.sursa} · ${tn(c.mesaje, 'p.mesaje')}`), c.ultimulMesaj ? h('p', { textContent: c.ultimulMesaj }) : null,
      h('div', { className: 'butoane' }, h('button', { type: 'button', className: 'intreaba', textContent: T('p.aici'), ariaLabel: T('p.aici.aria', c.titlu), onclick: () => { inchide(); continua({ id: c.id, titlu: c.titlu }); } }),
        // O sesiune Claude Code se poate relua în terminal; una din claude.ai nu are unde, deci pornește una nouă cu predarea.
        ...(pePC && leg.punte ? inClaudeCode(leg, c.sursa === 'Claude Code' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(c.id) ? { id: c.id, folder: c.folder } : { titlu: c.titlu }, c.titlu) : [])));
    const umple = ({ lista: l }) => lista.replaceChildren(...(l.length ? l.map(rand) : [h('li', {}, nota(cauta.value.trim() ? T('p.gol.cautare') : T('p.gol')))]));
    const reia = async () => { const a = ++tura; try { const r = await leg.conversatii(cauta.value.trim()); if (a === tura) umple(r); } catch (e) { if (a === tura) lista.replaceChildren(h('li', {}, nota(e.message))); } };
    cauta.oninput = () => { clearTimeout(ceas); ceas = setTimeout(reia, 300); };
    umple(prima);
    // Când s-a adus ultima dată exportul din claude.ai și câte fișe de noapte există.
    const adus = prima.import ? T('p.adus', data(prima.import.la), tn(prima.import.conversatii, 'p.conv'), prima.import.automat ? T('p.adus.automat') : '') : prima.import === null ? T('p.adus.niciunul') : '';
    const fise = prima.fise ? (prima.fise.fise ? T('p.fise', prima.fise.fise, prima.fise.ultima ? T('p.fise.ultima', data(prima.fise.ultima.la)) : '') : T('p.fise.gol')) : '';
    const stareMemorie = adus || fise ? h('div', { className: 'memorie-stare' }, adus ? nota(adus) : null, fise ? nota(fise) : null) : null;
    if (!pePC) return [cauta, stareMemorie, lista];
    const stare = nota(''); stare.setAttribute('role', 'status');
    const alege = h('button', { type: 'button', className: 'buton', textContent: T('p.alege'), onclick: async () => {
      alege.disabled = true; stare.textContent = T('p.alege.stare');
      try { const r = await adu(); stare.textContent = r.renuntat ? '' : T('p.adus.gata', r.conversatii); if (!r.renuntat) await reia(); } catch (e) { stare.textContent = e.message; }
      alege.disabled = false;
    } });
    return [cauta, h('details', {}, h('summary', { textContent: T('p.adu') }),
      nota(T('p.adu.nota')),
      nota(T('p.adu.alt')), alege, stare), stareMemorie, lista];
  });
}

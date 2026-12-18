// Activitate: tot ce face Jarvis singur, într-un singur loc, separat de conversație.
// Sus ce așteaptă răspunsul tău, apoi ce e programat (cu Pauză și Șterge), apoi ce s-a lucrat. Costul lunii e o singură cifră, cu avertisment de la 80%.
// „Oprește tot ce lucrează” e aici la vedere, nu doar în antet.
import { inLei, loc, t as T, tn } from './i18n.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
// replaceChildren scrie „null” pentru golurile lăsate de condiții: le scoatem înainte.
const pune = (el, ...copii) => el.replaceChildren(...copii.flat(Infinity).filter((x) => x != null && x !== false));
const nota = (text, cls = 'nota') => h('p', { className: cls, textContent: text });
const buton = (text, f, cls = 'buton') => h('button', { type: 'button', className: cls, textContent: text, onclick: f });
const scurt = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const cand = (la) => { const d = new Date(la), azi = new Date().toDateString() === d.toDateString(); return (azi ? T('azi') : d.toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' })) + ', ' + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const dolari = (x) => '$' + (Number(x) || 0).toLocaleString(loc(), { maximumFractionDigits: 2 }) + (Number(x) >= 0.01 ? ' (' + inLei(x) + ')' : '');

/**
 * `calendar(ce, date)`: cererile Calendarului (programate.mjs, prin Atelier); `istoric()`: ultimele schimburi; `costuri()`: costurile lunii;
 * `numara()`: { acorduri, lucrari } în așteptare acum; `laDiscutie`, `laConversatii`, `laCosturi`, `laRaport`, `opreste`, `laCalendar`.
 */
export function creeazaActivitate({ calendar, istoric, costuri, numara, laDiscutie, laConversatii, laCosturi, laRaport, opreste, laCalendar }) {
  const sectiune = $('#activitate');
  let deschis = false, tura = 0, mesaj = '';
  async function deseneaza() {
    if (!deschis) return; const t0 = ++tura, n = numara();
    const corp = h('div', { className: 'ec-corp' },
      h('div', { className: 'ec-cap' }, h('h2', { tabIndex: -1, textContent: T('act.titlu') }), nota(T('act.d'))),
      mesaj ? nota(mesaj, 'nota ec-mesaj') : null,
      h('h3', { textContent: T('act.asteapta') }),
      n.acorduri ? [nota(tn(n.acorduri, 'urm.acorduri')), h('div', { className: 'butoane' }, buton(T('act.asteapta.vezi'), () => laDiscutie(), 'buton plin'))] : nota(T('act.asteapta.gol')),
      n.lucrari ? [nota(tn(n.lucrari, 'act.lucreaza')), h('div', { className: 'butoane' }, buton(T('act.opreste'), () => { opreste(); }, 'buton pericol'))] : null);
    const prog = h('div', {}, nota(T('s.incarca'))), jurnal = h('div', {}, nota(T('s.incarca'))), cost = h('div', {});
    corp.append(h('h3', { textContent: T('act.programate') }), prog, h('h3', { textContent: T('act.jurnal') }), jurnal, cost,
      h('div', { className: 'butoane' }, buton(T('act.conversatii'), () => laConversatii()), buton(T('act.raport'), () => laRaport())));
    pune(sectiune, corp);
    // Programate: din calendar, următoarele întâi.
    calendar('stare').then((s) => {
      if (t0 !== tura) return; const l = (s.programate?.lista ?? []).filter((x) => x.pornit || x.fel !== 'data').sort((a, b) => (a.urmatoarea ?? Infinity) - (b.urmatoarea ?? Infinity)).slice(0, 8);
      pune(prog, l.length ? h('ul', { className: 'ec-lista' }, l.map((x) => h('li', {}, h('b', { textContent: scurt(x.descriere, 160) }), x.urmatoarea ? nota(cand(x.urmatoarea)) : !x.pornit ? nota(T('ec.st.oprit')) : null,
        h('div', { className: 'butoane' }, buton(x.pornit ? T('act.pauza') : T('act.porneste'), () => schimba('pr-comuta', { id: x.id, pornit: !x.pornit })), buton(T('act.sterge'), () => schimba('pr-sterge', { id: x.id }), 'buton pericol'))))) : nota(T('act.programate.gol')),
      h('div', { className: 'butoane' }, buton(T('act.programate.toate'), () => laCalendar())));
    }, (e) => { if (t0 === tura) pune(prog, nota(e.message)); });
    // Ce s-a lucrat: ultimele cereri, cele mai noi întâi.
    istoric().then((l) => {
      if (t0 !== tura) return; const x = (l ?? []).filter((y) => !y.anunt).slice(-10).reverse();
      pune(jurnal, x.length ? h('ul', { className: 'ec-lista' }, x.map((y) => h('li', { className: y.eroare ? 'gresita' : '' }, h('span', { className: 'nota', textContent: cand(y.la) }), h('p', { textContent: scurt(y.cerere, 140) })))) : nota(T('act.jurnal.gol')));
    }, (e) => { if (t0 === tura) pune(jurnal, nota(e.message)); });
    // Costul lunii: o cifră, cu avertisment de la 80% din buget.
    costuri().then((c) => {
      if (t0 !== tura || !c?.luna) return; const p = c.plafon ? Math.round((c.luna.cheltuit / c.plafon) * 100) : 0;
      pune(cost, h('h3', { textContent: T('m.cost.buton') }), nota(T('act.cost', dolari(c.luna.cheltuit), dolari(c.plafon)), 'stadiu'), p >= 80 ? nota(T('act.cost.avert', p), 'nota alarma') : null, h('div', { className: 'butoane' }, buton(T('act.costuri'), () => laCosturi())));
    }, () => {});
  }
  async function schimba(ce, date) { try { await calendar(ce, date); mesaj = ''; } catch (e) { mesaj = e.message; } deseneaza(); }
  return {
    get deschis() { return deschis; },
    deschide() { deschis = true; sectiune.hidden = false; document.body.dataset.vedere = 'activitate'; deseneaza(); sectiune.querySelector('h2')?.focus({ preventScroll: true }); },
    inchide() { deschis = false; sectiune.hidden = true; if (document.body.dataset.vedere === 'activitate') delete document.body.dataset.vedere; },
    laLimba() { deseneaza(); },
    eveniment(e) { if (deschis && ['acord', 'acord-inchis', 'gata', 'eroare', 'cerere'].includes(e.tip) || (deschis && e.tip === 'atelier' && e.ce === 'programate')) { clearTimeout(this.c); this.c = setTimeout(deseneaza, 400); } },
  };
}

// Foaia „Noaptea”: briefingul de dimineață, lista turei de noapte cu propunerile lui Jarvis, rezultatele și setările ei.
// Aceeași foaie din dreapta ca la Proiecte și Conversații. Pe telefon arată la fel, fără căile de pe calculator.
import { dinServer, loc, t as T } from './i18n.mjs';

const $ = (s) => document.querySelector(s), foaie = $('#sertar');
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; }; // aria-* și role ca atribute (QA X2)
const nota = (t, cls = '') => h('p', { className: 'nota' + (cls ? ' ' + cls : ''), textContent: t });
const buton = (text, onclick, cls = 'buton mic') => h('button', { type: 'button', className: cls, textContent: text, onclick });
const ora = (d) => new Date(d).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
const ziLunga = (zi) => new Date(zi + 'T12:00:00').toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
const mii = (n) => (n >= 1000 ? T('n.mii', Math.round(n / 1000)) : String(n));
const felul = (f) => ({ documentare: T('n.fel.documentare'), citire: T('n.fel.citire'), redactare: T('n.fel.redactare'), pregatire: T('n.fel.pregatire'), material: T('n.fel.material') })[f] ?? f;
const starea = (s) => ({ ruleaza: T('n.st.ruleaza'), gata: T('n.st.gata'), esuat: T('n.st.esuat'), amanat: T('n.st.amanat') })[s] ?? s;
const motivul = (m) => ({ baterie: T('n.m.baterie'), export: T('n.m.export'), activ: T('n.m.activ'), limita: T('n.m.limita'), 'fara-abonament': T('n.m.faraabonament'), 'fara-claude': T('n.m.faraclaude') })[m];
// Doar adrese web obișnuite devin linkuri; orice altceva rămâne text.
const link = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', textContent: u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) }) : null);

/** @param {{leg: object, pePC: boolean, la?: string, spune?: Function}} o  `la: 'brief'` deschide direct pe briefing. */
export async function noaptea({ leg, pePC, la, spune }) {
  const corp = h('div', { className: 'noaptea' }, nota(T('s.incarca'))), stare = h('p', { className: 'nota', role: 'status' });
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: T('b.noaptea') }), buton(T('s.inchide'), () => foaie.close(), 'buton')), stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  if (!leg.punte) return void corp.replaceChildren(nota(T('n.veche')));
  let d = null, tot = la === 'brief', setariDeschise = false;
  // Fiecare cerere întoarce pagina întreagă; la eroare ecranul rămâne cum era și mesajul apare sus.
  async function cere(ce, date, mesaj) { stare.textContent = mesaj ?? ''; try { const r = await leg.punte(ce, date); if (r.noapte) d = r; else if ('brief' in r) { d.brief = r.brief ?? d.brief; if (r.inLucru) stare.textContent = T('n.brief.lucru'); } if (!r.inLucru) stare.textContent = ''; deseneaza(); return r; } catch (e) { stare.textContent = e.message; deseneaza(); return null; } }

  function brief() {
    const b = d.brief, azi = b && b.zi === new Date().toLocaleDateString('sv-SE'), s = d.noapte.setari.brief;
    return h('section', {}, h('h3', { textContent: T('n.brief.titlu') }),
      b ? h('p', { className: 'scurt', textContent: b.scurt }) : nota(s.pornit ? T('n.brief.primul', s.ora) : T('n.brief.oprit')),
      b ? nota((azi ? T('n.brief.azi', ora(b.la)) : T('n.brief.din', ziLunga(b.zi), ora(b.la))) + (pePC && b.cale ? ' ' + T('n.fisier', b.cale) : '')) : null,
      h('div', { className: 'butoane' }, b ? buton(tot ? T('s.ascunde') : T('n.aratatot'), () => { tot = !tot; deseneaza(); }) : null, b && spune ? buton(T('n.spune'), () => spune(b.scurt)) : null, buton(azi ? T('n.refa') : T('n.fa'), (e) => { e.currentTarget.disabled = true; cere('brief', { proaspat: true }, T('n.brief.dureaza')); })),
      b && tot ? h('div', { className: 'brief-text', textContent: b.text }) : null);
  }

  function rand(t, s) {
    const asteapta = t.stare === 'asteapta', bifa = h('input', { type: 'checkbox', checked: t.interzis ? false : t.ales === true || (t.ales == null && t.singur), disabled: !asteapta || !!t.interzis, ariaLabel: T('n.ruleaza.aria', t.ce), onchange: (e) => cere('noapte-schimba', { id: t.id, ales: e.target.checked }) });
    const cine = t.sursa === 'tu' ? '' : t.sursa === 'claude-code' ? T('n.sursa.cc') : T('n.sursa.jarvis');
    return h('li', { className: 'lucrare ' + t.stare }, h('label', { className: 'ce' }, asteapta ? bifa : null, h('b', { textContent: t.ce })),
      t.dece ? h('p', { textContent: T('n.dece', t.dece) }) : null, asteapta ? h('p', { textContent: T('n.iese', dinServer(t.rezultat)) }) : null,
      nota((t.fel === 'material' ? T('n.estimare.material', cine + felul(t.fel)) + (pePC && t.dosar ? ' · ' + t.dosar : '') : T('n.estimare', cine + felul(t.fel), t.model, mii(t.tokeni), t.cost)) + (t.proiect ? ' · ' + t.proiect : '')),
      nota(T('n.risc', dinServer(t.risc)) + (asteapta && !t.interzis && t.ales == null ? (t.singur ? T('n.risc.singur') : T('n.risc.bifa')) : ''), t.interzis ? 'alarma' : ''),
      asteapta ? null : h('p', { className: 'stadiu', textContent: starea(t.stare) + (t.stare === 'esuat' ? ': ' + t.eroare : '') }),
      t.stare === 'gata' ? rezultat(t) : null,
      asteapta || t.stare === 'amanat' ? buton(T('n.scoate'), () => cere('noapte-scoate', { id: t.id }), 'intreaba') : null);
  }
  const rezultat = (t) => h('div', { className: 'rezultat' }, h('p', { textContent: t.rezumat }), pePC && t.fisier ? nota(T('n.fisier', t.fisier)) : null,
    t.linkuri?.length ? h('p', { className: 'linkuri' }, t.linkuri.slice(0, 6).map(link)) : null,
    t.dimineata?.length ? h('div', {}, nota(T('n.dimineata')), h('ul', { className: 'marunte' }, t.dimineata.map((x) => h('li', { textContent: x })))) : null,
    nota(t.portofel === 'local' ? T('n.rez.local', Math.max(1, Math.round((t.durataSec ?? 0) / 60))) : T('n.rez', t.model, mii((t.tokeniFolositi?.intrare ?? 0) + (t.tokeniFolositi?.iesire ?? 0)), Math.max(1, Math.round((t.durataSec ?? 0) / 60)), t.portofel === 'api' ? T('n.rez.api', t.costReal) : T('n.rez.abonament')) + (t.refuzate?.length ? T('n.rez.refuzate', t.refuzate.length) : '')));

  function tura() {
    const n = d.noapte, s = n.setari, camp = h('input', { type: 'text', placeholder: T('n.camp'), ariaLabel: T('n.camp.aria'), maxLength: 300 });
    const adauga = () => { const ce = camp.value.trim(); if (ce) cere('noapte-adauga', { ce }); }; camp.onkeydown = (e) => { if (e.key === 'Enter') adauga(); };
    const cand = s.pornit ? T('n.cand', s.deLa, s.panaLa, s.plafonApi > 0 ? T('n.cand.api', s.plafonApi) : '') : T('n.cand.oprit');
    return h('section', {}, h('h3', { textContent: T('n.tura', ziLunga(n.zi)) }),
      h('div', { className: 'rand-comutator' }, nota(cand), h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.pornit, ariaLabel: T('n.tura.aria'), onchange: (e) => cere('noapte-setari', { pune: { pornit: e.target.checked } }) })),
      n.tura.ruleaza ? nota(T('n.lucreaza')) : motivul(n.tura.ultimulMotiv) && s.pornit ? nota(motivul(n.tura.ultimulMotiv)) : null,
      n.taskuri.length ? h('ul', {}, n.taskuri.map((t) => rand(t, s))) : nota(n.propusLa ? T('n.lista.gol') : T('n.lista.goala', s.propuneLa)),
      camp, h('div', { className: 'butoane' }, buton(T('n.adauga'), adauga), pePC ? buton(T('n.material'), () => cere('noapte-material')) : null, buton(n.propusLa ? T('n.propune.altele') : T('n.propune'), (e) => { e.currentTarget.disabled = true; cere('noapte-propune', {}, T('n.propune.lucru')); })),
      nota(T('n.nota')));
  }

  function trecut() {
    const t = d.noapte.trecut; if (!t?.taskuri?.some((x) => x.stare !== 'asteapta')) return null;
    return h('details', {}, h('summary', { textContent: T('n.trecut', ziLunga(t.zi)) }), h('ul', {}, t.taskuri.filter((x) => x.stare !== 'asteapta').map((x) => h('li', { className: 'lucrare ' + x.stare }, h('b', { textContent: x.ce }), h('p', { className: 'stadiu', textContent: starea(x.stare) + (x.eroare ? ': ' + x.eroare : '') }), x.stare === 'gata' ? rezultat(x) : null))));
  }

  function jurnal() {
    const j = d.noapte.jurnal.filter((x) => ['gata', 'esuat', 'limita', 'asteapta', 'tura', 'eroare'].includes(x.ce)); if (!j.length) return null;
    const rand = (x) => `${new Date(x.la).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })} ${ora(x.la)} · ${({ gata: T('n.st.gata'), esuat: T('n.j.esuat'), limita: T('n.j.limita'), asteapta: T('n.j.asteapta'), tura: T('n.j.tura', x.rulate), eroare: T('n.j.eroare') })[x.ce]}${x.text ? ': ' + x.text : ''}${x.tokeni ? ' · ' + T('n.tokeni', mii(x.tokeni.intrare + x.tokeni.iesire)) : ''}${x.durataSec ? ` · ${Math.max(1, Math.round(x.durataSec / 60))} min` : ''}${x.eroare ? ' · ' + x.eroare : ''}`;
    return h('details', {}, h('summary', { textContent: T('n.jurnal') }), h('ul', { className: 'marunte' }, j.map((x) => h('li', { textContent: rand(x) }))));
  }

  function setari() {
    const s = d.noapte.setari, pune = (o) => cere('noapte-setari', { pune: o });
    const r = (titlu, control, sub) => h('label', { className: 'rand-setare' }, h('span', {}, titlu, sub ? h('small', { textContent: sub }) : null), control);
    const timp = (v, f) => h('input', { type: 'time', value: v, disabled: !pePC, onchange: (e) => e.target.value && f(e.target.value) });
    const numar = (v, min, max, pas, f) => h('input', { type: 'number', value: v, min, max, step: pas, disabled: !pePC, onchange: (e) => f(Number(e.target.value)) });
    const auto = h('select', { onchange: (e) => pune({ auto: e.target.value }) }, [['documentare', T('n.auto.documentare')], ['toate', T('n.auto.toate')], ['nimic', T('n.auto.nimic')]].map(([v, nume]) => h('option', { value: v, textContent: nume }))); auto.value = s.auto;
    const det = h('details', { open: setariDeschise, ontoggle: () => { setariDeschise = det.open; } }, h('summary', { textContent: T('n.set') }),
      r(T('n.set.dela'), timp(s.deLa, (v) => pune({ deLa: v }))), r(T('n.set.panala'), timp(s.panaLa, (v) => pune({ panaLa: v }))),
      r(T('n.set.auto'), auto, T('n.set.auto.sub')),
      r(T('n.set.plafon'), numar(s.plafonApi, 0, 50, 0.5, (v) => pune({ plafonApi: v })), T('n.set.plafon.sub')),
      r(T('n.set.inactiv'), numar(s.inactivMin, 2, 120, 1, (v) => pune({ inactivMin: v }))),
      pePC ? r(T('n.set.dosar'), h('input', { type: 'text', value: s.dosar, placeholder: d.noapte.dosar, spellcheck: false, onchange: (e) => pune({ dosar: e.target.value.trim() }) }), T('n.set.dosar.sub')) : null,
      r(T('n.set.brief'), h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.brief.pornit, onchange: (e) => pune({ brief: { pornit: e.target.checked } }) })),
      r(T('n.set.ora'), timp(s.brief.ora, (v) => pune({ brief: { ora: v } }))),
      r(T('n.set.loc'), h('input', { type: 'text', value: s.brief.loc, placeholder: T('n.set.loc.ph'), disabled: !pePC, onchange: (e) => pune({ brief: { loc: e.target.value.trim() } }) }), T('n.set.loc.sub')),
      r(T('n.set.mail'), h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.brief.mailuri, disabled: !pePC, onchange: (e) => pune({ brief: { mailuri: e.target.checked } }) }), T('n.set.mail.sub')),
      pePC ? null : nota(T('n.set.doarpc')));
    return det;
  }

  function deseneaza() { if (!d) return; const sus = foaie.scrollTop; corp.replaceChildren(...[brief(), tura(), trecut(), jurnal(), setari()].filter(Boolean)); foaie.scrollTop = sus; }
  try { d = await leg.punte('stare'); deseneaza(); } catch (e) { corp.replaceChildren(nota(e.message)); }
}

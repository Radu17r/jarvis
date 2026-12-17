// Rândurile funcțiilor mici din ecranul Setări. setari.mjs le cheamă cu piesele lui (rand, comutator, glisor…), ca totul să arate la fel.
import { randuriCopie } from './copie-ui.mjs';
import { t } from './i18n.mjs';
import { ndSetari } from './mici.mjs';
import { suna } from './sunete.mjs';
import './texte-mici.mjs';

const IMPLICIT_SUNETE = { pornit: true, volum: 0.5 }, IMPLICIT_ND = { manual: false, program: false, de: '22:00', pana: '07:00', calendar: true };

export const PARTI_MICI = {
  /** Sub memorie: copia de siguranță. */
  memorie: (s, u) => randuriCopie(u),
  /** Sub notificările existente: sunetele. */
  notificari: (s, u) => {
    const sn = { ...IMPLICIT_SUNETE, ...(s.sunete ?? {}) };
    return [
      u.rand(t('m.sunete'), t('m.sunete.nota'), u.comutator(sn.pornit, (x) => u.pune({ sunete: { pornit: x } }))),
      u.rand(t('m.sunete.volum'), null, u.h('div', { className: 'set-sir' },
        u.glisor(sn.volum, 0, 1, 0.05, (x) => { suna('gata', x); u.pune({ sunete: { volum: x } }); }, (x) => Math.round(x * 100) + '%'),
        u.buton(t('m.sunete.asculta'), () => suna('acord', sn.volum || 0.5)))),
      ...nuDeranja(s, u),
    ];
  },
};

/** „Nu deranja”: de mână, după program și, dacă e pus un calendar, cât ține o filmare. */
function nuDeranja(s, u) {
  const n = { ...IMPLICIT_ND, ...(s.nuDeranja ?? {}) }, l = ndSetari.stare();
  const ora = (v, cheie) => u.campText(v, (x) => u.pune({ nuDeranja: { [cheie]: x } }), { type: 'time', 'aria-label': t(cheie === 'de' ? 'm.nd.de' : 'm.nd.pana'), className: 'nd-ora' });
  const calendar = async (x) => { try { await ndSetari.puneCalendar(x); u.deseneaza(); } catch (e) { u.stare(e.message, true); } };
  return [
    u.h('h3', { textContent: t('m.nd.titlu') }),
    u.semn(l.activ ? null : true, ndSetari.motiv()),
    u.rand(t('m.nd.manual'), t('m.nd.manual.nota'), u.comutator(n.manual, (x) => u.pune({ nuDeranja: { manual: x } }))),
    u.rand(t('m.nd.program'), t('m.nd.program.nota'), u.h('div', { className: 'set-sir' }, ora(n.de, 'de'), u.h('span', { textContent: '–' }), ora(n.pana, 'pana'), u.comutator(n.program, (x) => u.pune({ nuDeranja: { program: x } })))),
    u.rand(t('m.nd.calendar'), l.areCalendar ? t('m.nd.calendar.nota') : u.pePC ? t('m.nd.calendar.lipsa') : t('m.nd.calendar.pc'), u.comutator(n.calendar && l.areCalendar, (x) => u.pune({ nuDeranja: { calendar: x } }), !l.areCalendar)),
    u.doarPC(u.rand(t('m.nd.sursa'), l.eroare ? l.eroare : t('m.nd.sursa.nota'), u.campText(l.calendar ?? '', (x) => calendar({ calendar: x }), { placeholder: 'https://calendar.google.com/calendar/ical/…/basic.ics' }), 'lat')),
    u.doarPC(l.areCalendar ? u.rand(t('m.nd.cuvinte'), t('m.nd.cuvinte.nota'), u.campText(l.cuvinte ?? '', (x) => calendar({ cuvinte: x })), 'lat') : null),
    u.h('p', { className: 'nota', textContent: t('m.nd.nota') }),
  ];
}

// Rândurile funcțiilor mici din ecranul Setări. setari.mjs le cheamă cu piesele lui (rand, comutator, glisor…), ca totul să arate la fel.
import { t } from './i18n.mjs';
import { suna } from './sunete.mjs';
import './texte-mici.mjs';

const IMPLICIT_SUNETE = { pornit: true, volum: 0.5 };

export const PARTI_MICI = {
  /** Sub notificările existente: sunetele. */
  notificari: (s, u) => {
    const sn = { ...IMPLICIT_SUNETE, ...(s.sunete ?? {}) };
    return [
      u.rand(t('m.sunete'), t('m.sunete.nota'), u.comutator(sn.pornit, (x) => u.pune({ sunete: { pornit: x } }))),
      u.rand(t('m.sunete.volum'), null, u.h('div', { className: 'set-sir' },
        u.glisor(sn.volum, 0, 1, 0.05, (x) => { suna('gata', x); u.pune({ sunete: { volum: x } }); }, (x) => Math.round(x * 100) + '%'),
        u.buton(t('m.sunete.asculta'), () => suna('acord', sn.volum || 0.5)))),
    ];
  },
};

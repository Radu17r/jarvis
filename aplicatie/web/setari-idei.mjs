// Rândurile însoțitorului din Setări: butoanele TARS și modul mut în Voce; pauzele, „unde am rămas”, promisiunile,
// ciornele pregătite și pragul de cost în Notificări. setari.mjs le cheamă cu piesele lui, ca totul să arate la fel.
import { t } from './i18n.mjs';
import { deschideFoaia, deschideUnde } from './idei.mjs';
import './texte-idei.mjs';

const DIALURI = ['vorbareata', 'umor', 'sinceritate', 'initiativa'];
const procent = (x) => Math.round(x) + '%';

export const PARTI_IDEI = {
  voce: (s, u) => {
    const c = s.caracter ?? {};
    return [
      u.h('h3', { textContent: t('ia.caracter') }),
      u.h('p', { className: 'nota', textContent: t('ia.caracter.nota') }),
      ...DIALURI.map((k) => u.rand(t('ia.' + k), t('ia.' + k + '.nota'), u.glisor(c[k] ?? 50, 0, 100, 5, (x) => u.pune({ caracter: { [k]: x } }), procent))),
      u.rand(t('ia.mut'), t('ia.mut.nota'), u.comutator(c.mut, (x) => u.pune({ caracter: { mut: x } }))),
    ];
  },
  notificari: (s, u) => {
    const i = s.insotitor ?? {};
    const comuta = (k) => u.comutator(i[k] !== false, (x) => u.pune({ insotitor: { [k]: x } }));
    return [
      u.h('h3', { textContent: t('ia.insotitor') }),
      u.rand(t('ia.pauze'), t('ia.pauze.nota'), comuta('pauze')),
      u.rand(t('ia.predare'), t('ia.predare.nota'), u.comutator(i.predare === true, (x) => u.pune({ insotitor: { predare: x } }))),
      u.rand(t('ia.promisiuni'), t('ia.promisiuni.nota'), comuta('promisiuni')),
      u.rand(t('ia.pregatite'), t('ia.pregatite.nota'), comuta('pregatite')),
      u.rand(t('ia.cost'), t('ia.cost.nota'), comuta('intrebaCost')),
      u.rand(t('ia.prag'), null, u.campText(String(i.pragCost ?? 0.5), (x) => { const n = Number(x.replace(',', '.')); if (Number.isFinite(n)) u.pune({ insotitor: { pragCost: n } }); }, { inputMode: 'decimal', 'aria-label': t('ia.prag') })),
      u.h('div', { className: 'set-sir' }, u.buton(t('ia.unde.buton'), () => deschideUnde()), u.buton(t('ia.foaie.buton'), () => deschideFoaia())),
    ];
  },
};

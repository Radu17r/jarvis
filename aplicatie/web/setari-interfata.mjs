// Rândurile din Setări › General pentru modul HUD, paleta de comenzi și „Ce e pe ecran”. setari.mjs le cheamă cu piesele lui, ca totul să arate la fel.
import { t } from './i18n.mjs';
import './texte-interfata.mjs';

let monitoare = null; // lista de la calculator, cerută o dată la deschiderea Setărilor
export const PARTI_INTERFATA = {
  general: (s, u) => {
    const i = s.interfata ?? { hud: { monitor: '' }, paleta: { tasta: '' }, ecran: { tasta: '' } };
    if (!monitoare) { monitoare = []; u.cere('/api/interfata/monitoare', {}).then((r) => { monitoare = r.monitoare ?? []; u.deseneaza(); }, () => {}); }
    const optiuni = [['', t('i.hud.monitor.auto')], ...monitoare.map((m) => [m.nume, (m.principal ? t('i.hud.monitor.principal', m.nume) : m.nume) + ` · ${m.l}×${m.h}`])];
    if (i.hud.monitor && !optiuni.some(([v]) => v === i.hud.monitor)) optiuni.push([i.hud.monitor, i.hud.monitor]);
    const deschide = (cale, date) => u.cere(cale, date).catch((e) => u.stare(e.message, true));
    return [
      u.h('h3', { textContent: t('i.titlu.setari') }),
      u.rand(t('i.hud.monitor'), t('i.hud.monitor.nota'), u.h('div', { className: 'set-sir' }, u.lista(i.hud.monitor, optiuni, (x) => u.pune({ interfata: { hud: { monitor: x } } })), u.buton(t('i.hud.deschide'), () => deschide('/api/interfata/hud', {})))),
      u.rand(t('i.pal.tasta'), t('i.pal.tasta.nota'), u.h('div', { className: 'set-sir' }, u.campText(i.paleta.tasta, (x) => u.pune({ interfata: { paleta: { tasta: x } } }), { placeholder: 'Ctrl+Space', 'aria-label': t('i.pal.tasta') }), u.buton(t('i.pal.buton'), () => deschide('/api/interfata/paleta', {})))),
      u.rand(t('i.ecran.tasta'), t('i.ecran.tasta.nota'), u.campText(i.ecran.tasta, (x) => u.pune({ interfata: { ecran: { tasta: x } } }), { placeholder: 'Ctrl+Shift+Space', 'aria-label': t('i.ecran.tasta') })),
    ];
  },
};

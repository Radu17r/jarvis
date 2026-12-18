// Alegerea unui fișier sau dosar de pe calculator: fereastra Windows (deschisă de server, în față) și, alături, calea scrisă de mână.
// Fereastra poate rămâne în spatele altor programe sau poate să nu se deschidă deloc; calea scrisă merge oricând.
import { t } from './i18n.mjs';

const el = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; }; // aria-* ca atribute (QA X2)

/** Pentru butonul care deschide fereastra: spune întâi unde să o caute, apoi așteaptă răspunsul (cel mult 4 minute, pe server). */
export const cuFereastra = (spune, f) => () => { spune(t('ac.deschisa')); return f(); };

/**
 * Locul pentru calea scrisă: o linie „Sau scrie calea”, care se deschide într-un câmp și un buton.
 * `laFolosire(cale)`: ce se face cu ea (de obicei aceeași comandă, cu `cale`). `fel`: dosar, fisier sau oricare.
 */
export function scrieCalea({ laFolosire, fel = 'dosar', ph = '' }) {
  const dosar = fel !== 'fisier';
  const i = el('input', { type: 'text', spellcheck: false, maxLength: 400, placeholder: ph || (dosar ? 'D:\\Proiecte\\Export' : 'D:\\Proiecte\\clip.mp4') });
  i.setAttribute('aria-label', dosar ? t('ac.dosar') : t('ac.fisier'));
  const b = el('button', { type: 'button', className: 'buton mic', textContent: t('ac.foloseste'), onclick: () => { const v = i.value.trim(); if (v) laFolosire(v); else i.focus(); } });
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } });
  return el('details', { className: 'ac-scrie' }, el('summary', { textContent: t('ac.scrie.' + fel) }),
    el('label', { className: 'md-rand' }, el('span', { textContent: dosar ? t('ac.dosar') : t('ac.fisier') }), i), el('div', { className: 'butoane' }, b));
}

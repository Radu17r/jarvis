// Butoanele din pagina principală (doar pe calculator): „HUD” în antet și ochiul „Ce e pe ecran” de lângă microfon.
import { t } from './i18n.mjs';
import './texte-interfata.mjs';

const OCHI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';

/** `local(cale, date)`: cererea către calculator; `camp`: câmpul de scris (întrebarea despre ecran, dacă e una); `anunta(mesaj)`: rândul de sub antet. */
export function porneste({ local, camp, anunta }) {
  if (document.querySelector('#b-hud')) return;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'interfata.css' }));
  const hud = Object.assign(document.createElement('button'), { type: 'button', id: 'b-hud', textContent: t('i.hud.buton'), title: t('i.hud.deschide') }); hud.dataset.i18n = 'i.hud.buton';
  hud.onclick = () => local('/api/interfata/hud', {}).catch((e) => anunta(e.message));
  document.querySelector('#b-agenti')?.before(hud);
  const ochi = Object.assign(document.createElement('button'), { type: 'button', id: 'b-ecran', className: 'i-ochi', innerHTML: OCHI }); ochi.setAttribute('aria-label', t('i.ecran.buton')); ochi.dataset.i18nAria = 'i.ecran.buton';
  // Întrebarea e ce scrie în câmp; cu câmpul gol, Jarvis spune pe scurt ce vede. Răspunsul apare în conversație, ca la orice cerere.
  ochi.onclick = () => { const intrebare = camp.value.trim(); local('/api/ecran', { intrebare }).then(() => { if (camp.value.trim() === intrebare) { camp.value = ''; camp.dispatchEvent(new Event('input')); } }, (e) => anunta(e.message)); };
  document.querySelector('#mic')?.before(ochi);
}

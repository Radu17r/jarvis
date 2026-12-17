// Inelul sferei urmează și stările care nu sunt „ascult / mă gândesc / vorbesc”: așteaptă acordul, a dat o eroare, nu are internet.
// Le citește din pagină (cardul de acord, mesajul de eroare, semnul Offline), deci nu are nevoie de nimic în plus de la conversație.
import { t } from './i18n.mjs';

const ERORE_TINE = 4000;
/** Starea inelului, din ce se vede acum. Ordinea contează: acordul e cel mai important, apoi eroarea proaspătă, apoi lipsa legăturii. */
export function alegeInel({ acord = false, eroarePana = 0, offline = false, acum = Date.now() } = {}) {
  return acord ? 'acord' : eroarePana > acum ? 'eroare' : offline ? 'offline' : '';
}

/** `scena` e obiectul sferei din scena.mjs; se primește ca parametru, ca fișierul să poată fi testat fără pagină. */
export function pornesteInel(scena, radacina = document) {
  const $ = (s) => radacina.querySelector(s); let eroarePana = 0, ceas = null;
  const aplica = () => {
    const retea = $('#retea'), leg = $('#legatura');
    const offline = (!!retea && !retea.hidden && retea.dataset.fel === 'offline') || (!!leg && leg.textContent === t('oprit'));
    const v = alegeInel({ acord: !!$('#ture .acord'), eroarePana, offline });
    if (scena.inel !== v) { scena.inel = v; if (v) document.body.dataset.inel = v; else delete document.body.dataset.inel; }
  };
  new MutationObserver((schimbari) => {
    // O cerere care tocmai s-a încheiat cu eroare (nu cele refăcute din istoric la pornire): inelul se înroșește câteva secunde.
    const noua = schimbari.some((s) => s.type === 'attributes' && s.attributeName === 'class' && /\blucreaza\b/.test(s.oldValue ?? '') && s.target.matches?.('.tura:not(.lucreaza)') && s.target.querySelector('.alarma'));
    if (noua) { eroarePana = Date.now() + ERORE_TINE; clearTimeout(ceas); ceas = setTimeout(aplica, ERORE_TINE + 50); }
    aplica();
  }).observe(radacina.body, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'data-fel', 'class'], characterData: true });
  aplica();
  return { aplica };
}

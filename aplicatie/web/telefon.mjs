// Pornirea pe telefon: împerecherea cu PC-ul, instalarea pe ecran și starea legăturii.
import { t } from './i18n.mjs';
import { creeazaLegatura, esteImperecheat, imperecheaza, pregatesteSeif, uita } from './legatura-telefon.mjs';

const $ = (s) => document.querySelector(s), iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalata = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const mesaj = (s) => ({ conectat: '', 'pc-oprit': t('tel.pcoprit'), 'fara-internet': t('tel.faranet'), revocat: t('tel.revocat') })[s];
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii); return e; }; // aria-* și role ca atribute (QA X2)

/** M6: codul scurt al legăturii, de comparat cu cel de pe calculator, unde se confirmă. */
function arataCodul(cod) {
  return new Promise((gata) => {
    const ok = h('button', { className: 'buton plin', textContent: 'OK', 'data-inchide': '1' }); ok.onclick = () => { arataPanou(false); gata(); };
    $('#panou').replaceChildren(h('div', { className: 'foaie una' }, h('div', { className: 'pas' }, h('h2', { id: 'panou-titlu', textContent: cod }), h('p', { textContent: t('tel.cod.confirma', cod) }), h('div', { className: 'subsol' }, ok))));
    arataPanou(true);
  });
}

/** Cere codul de pe PC. Pe iPhone, aplicația pusă pe ecran are altă memorie decât Safari, deci codul se lipește în ea. */
// Cât e deschis panoul (legarea, codul, deconectarea), restul paginii e inert și ascuns cititorului de ecran (QA A8).
function arataPanou(da) {
  const p = $('#panou'); p.hidden = !da;
  // Focusul intră în panou; Esc închide doar panourile care au un buton de închidere (codul de verificat), nu cererea legăturii.
  if (da) { requestAnimationFrame(() => p.querySelector('input, button')?.focus()); p.onkeydown = (e) => { if (e.key === 'Escape') p.querySelector('[data-inchide]')?.click(); }; }
  for (const e of document.body.children) if (e !== p && e.tagName !== 'SCRIPT' && e.tagName !== 'DIALOG') { e.inert = da; if (da) e.setAttribute('aria-hidden', 'true'); else e.removeAttribute('aria-hidden'); }
}
function cereCodul(motiv) {
  return new Promise((gata) => {
    const camp = h('input', { id: 'cod', autocomplete: 'off', spellcheck: false, autocapitalize: 'off' }), gresit = h('p', { className: 'gresit', textContent: motiv ?? '' }), buton = h('button', { className: 'buton plin', textContent: t('tel.conecteaza') });
    gresit.setAttribute('role', 'alert');
    const f = h('form', { className: 'pas' }, h('h2', { id: 'panou-titlu', textContent: t('tel.titlu') }),
      h('p', { textContent: t('tel.text') }),
      h('div', {}, h('label', { htmlFor: 'cod', textContent: t('tel.link') }), camp), gresit, h('div', { className: 'subsol' }, buton));
    f.onsubmit = async (e) => {
      e.preventDefault(); buton.disabled = true; gresit.textContent = '';
      try { const cod = await imperecheaza(camp.value.trim()); arataPanou(false); if (cod) await arataCodul(cod); gata(); } catch (x) { gresit.textContent = x.message; } finally { buton.disabled = false; }
    };
    $('#panou').replaceChildren(h('div', { className: 'foaie una' }, f)); arataPanou(true);
  });
}

function ajutorInstalare() {
  const b = $('#instaleaza'); if (instalata) return;
  if (iPhone) { b.hidden = false; b.onclick = () => alert(t('tel.iphone')); return; }
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); b.hidden = false; b.onclick = async () => { b.hidden = true; await e.prompt(); }; });
  addEventListener('appinstalled', () => { b.hidden = true; });
}

export async function porneste({ laConectare }) {
  await pregatesteSeif(window.JarvisAndroid); // R10: în aplicația Android, cheile legăturii stau în Keystore
  ajutorInstalare();
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  addEventListener('hashchange', () => location.reload()); // cod nou scanat cu aplicația deja deschisă
  // Codul din link se folosește o singură dată, apoi dispare din bara de adresă.
  let motiv; const cod = location.hash.slice(1);
  // Un telefon deja legat nu se re-leagă dintr-un link apăsat fără să fie întrebat omul (QA S-G5).
  if (cod) { history.replaceState(null, '', location.pathname); if (!esteImperecheat() || confirm(t('tel.releaga'))) try { const scurt = await imperecheaza(cod); if (scurt) await arataCodul(scurt); } catch (e) { motiv = e.message; } }
  if (!esteImperecheat()) await cereCodul(motiv);
  const leg = creeazaLegatura({ laStare: async (s) => {
    $('#legatura').textContent = mesaj(s) ?? '';
    if (s === 'conectat') laConectare();
    if (s === 'revocat') { uita(); leg.inchide(); await cereCodul(mesaj('revocat')); location.reload(); }
  } });
  setTimeout(() => laConectare({ initial: true })); // prima încărcare a stării, încă fără legătură sigură
  return leg;
}

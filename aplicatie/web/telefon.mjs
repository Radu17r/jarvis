// Pornirea pe telefon: împerecherea cu PC-ul, instalarea pe ecran și starea legăturii.
import { creeazaLegatura, esteImperecheat, imperecheaza, uita } from './legatura-telefon.mjs';

const $ = (s) => document.querySelector(s), iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalata = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const MESAJE = { conectat: '', 'pc-oprit': 'Calculatorul e oprit sau Jarvis nu rulează pe el.', 'fara-internet': 'Nu am internet acum.', revocat: 'Telefonul a fost deconectat de pe calculator.' };
const h = (tag, p = {}, ...copii) => { const e = Object.assign(document.createElement(tag), p); e.append(...copii); return e; };

/** Cere codul de pe PC. Pe iPhone, aplicația pusă pe ecran are altă memorie decât Safari, deci codul se lipește în ea. */
function cereCodul(motiv) {
  return new Promise((gata) => {
    const camp = h('input', { id: 'cod', autocomplete: 'off', spellcheck: false, autocapitalize: 'off' }), gresit = h('p', { className: 'gresit', textContent: motiv ?? '' }), buton = h('button', { className: 'buton plin', textContent: 'Conectează' });
    gresit.setAttribute('role', 'alert');
    const f = h('form', { className: 'pas' }, h('h2', { id: 'panou-titlu', textContent: 'Conectează telefonul' }),
      h('p', { textContent: 'Pe calculator, în Jarvis, deschide Setări, apoi Dispozitive și „Adaugă un telefon”. Scanează codul cu camera telefonului sau lipește aici linkul de acolo.' }),
      h('div', {}, h('label', { htmlFor: 'cod', textContent: 'Linkul de pe calculator' }), camp), gresit, h('div', { className: 'subsol' }, buton));
    f.onsubmit = async (e) => {
      e.preventDefault(); buton.disabled = true; gresit.textContent = '';
      try { await imperecheaza(camp.value.trim()); $('#panou').hidden = true; gata(); } catch (x) { gresit.textContent = x.message; } finally { buton.disabled = false; }
    };
    $('#panou').replaceChildren(h('div', { className: 'foaie una' }, f)); $('#panou').hidden = false;
  });
}

function ajutorInstalare() {
  const b = $('#instaleaza'); if (instalata) return;
  if (iPhone) { b.hidden = false; b.onclick = () => alert('În Safari apasă Partajează, apoi „Adaugă pe ecranul principal”. La prima deschidere, aplicația îți cere din nou linkul de pe calculator.'); return; }
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); b.hidden = false; b.onclick = async () => { b.hidden = true; await e.prompt(); }; });
  addEventListener('appinstalled', () => { b.hidden = true; });
}

export async function porneste({ laConectare }) {
  ajutorInstalare();
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  addEventListener('hashchange', () => location.reload()); // cod nou scanat cu aplicația deja deschisă
  // Codul din link se folosește o singură dată, apoi dispare din bara de adresă.
  let motiv; const cod = location.hash.slice(1);
  if (cod) { history.replaceState(null, '', location.pathname); try { await imperecheaza(cod); } catch (e) { motiv = e.message; } }
  if (!esteImperecheat()) await cereCodul(motiv);
  const leg = creeazaLegatura({ laStare: async (s) => {
    $('#legatura').textContent = MESAJE[s] ?? '';
    if (s === 'conectat') laConectare();
    if (s === 'revocat') { uita(); leg.inchide(); await cereCodul(MESAJE.revocat); location.reload(); }
  } });
  setTimeout(laConectare);
  return leg;
}

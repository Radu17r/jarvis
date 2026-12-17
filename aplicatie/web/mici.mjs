// Funcțiile mici, legate de pagină într-un singur loc: inelul care arată starea și sunetele.
// app.mjs cheamă porneste() o dată, eveniment(e) pentru tot ce vine de la calculator și trezit() la „Hey Jarvis”; restul stă în fișierele fiecărei funcții.
import { t } from './i18n.mjs';
import { pornesteInel } from './inel.mjs';
import { deschideCosturi } from './panou-costuri.mjs';
import { suna } from './sunete.mjs';
import './texte-mici.mjs';

let o = { setari: () => ({}), pePC: true, leg: () => null, local: null };
const deLa = new Map(); // id cerere → de pe ce ecran a fost cerută

/** Sunetele, după Setări › Notificări. */
function sunet(fel) {
  const s = { pornit: true, volum: 0.5, ...(o.setari()?.sunete ?? {}) };
  if (s.pornit) suna(fel, s.volum);
}

/** Datele panoului de costuri: pe calculator direct, pe telefon prin releu. */
const iaCosturi = () => (o.pePC ? o.local('/api/costuri', {}) : o.leg().costuri());
export const costuri = () => deschideCosturi(iaCosturi);

/** `scena`: sfera; `setari`: setările de acum; `pePC`: pagina e cea de pe calculator; `leg`: legătura de acum; `local`: cererea către serverul de pe calculator. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  pornesteInel(o.scena);
  // Butonul „Costuri” stă în panoul Model, sub conturi.
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'b-costuri', className: 'buton mic', textContent: t('m.cost.buton'), onclick: costuri });
  document.querySelector('#plata')?.append(b);
}

/** Limba s-a schimbat: textele puse de funcțiile mici se rescriu. */
export function laLimba() { const b = document.querySelector('#b-costuri'); if (b) b.textContent = t('m.cost.buton'); }

/** Un eveniment din conversația comună. Sunetul de final și cel de eroare se aud doar pe ecranul de pe care s-a cerut. */
export function eveniment(e) {
  const alMeu = (id) => (deLa.get(id) === 'telefon') === !o.pePC;
  if (e.tip === 'cerere') { deLa.set(e.id, e.deLa); if (deLa.size > 200) deLa.delete(deLa.keys().next().value); }
  else if (e.tip === 'acord') sunet('acord');
  else if (e.tip === 'gata' && alMeu(e.id)) sunet('gata');
  else if (e.tip === 'eroare' && alMeu(e.id)) sunet('eroare');
}

/** „Hey Jarvis” a fost auzit. */
export const trezit = () => sunet('trezire');

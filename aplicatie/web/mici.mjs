// Funcțiile mici, legate de pagină într-un singur loc: inelul care arată starea și sunetele.
// app.mjs cheamă porneste() o dată, eveniment(e) pentru tot ce vine de la calculator și trezit() la „Hey Jarvis”; restul stă în fișierele fiecărei funcții.
import { pornesteInel } from './inel.mjs';
import { suna } from './sunete.mjs';
import './texte-mici.mjs';

let o = { setari: () => ({}), pePC: true };
const deLa = new Map(); // id cerere → de pe ce ecran a fost cerută

/** Sunetele, după Setări › Notificări. */
function sunet(fel) {
  const s = { pornit: true, volum: 0.5, ...(o.setari()?.sunete ?? {}) };
  if (s.pornit) suna(fel, s.volum);
}

/** `scena`: sfera; `setari`: setările de acum; `pePC`: pagina e cea de pe calculator. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  pornesteInel(o.scena);
}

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

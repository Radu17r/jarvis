// Funcțiile mici, legate de pagină într-un singur loc: inelul care arată starea, sunetele, panoul de costuri, „nu deranja” și fișierele trase în chat.
// app.mjs cheamă porneste() o dată, eveniment(e) pentru tot ce vine de la calculator, trezit() la „Hey Jarvis”, poateVorbi() și poateNotifica();
// restul stă în fișierele fiecărei funcții.
import { pornesteFisiere } from './fisiere-chat.mjs';
import { t } from './i18n.mjs';
import { pornesteInel } from './inel.mjs';
import * as nd from './nu-deranja.mjs';
import { deschideCosturi } from './panou-costuri.mjs';
import { butonAnunt, evenimentEvidenta, laLimbaEvidenta, pornesteEvidenta, sectiuneBugete } from './evidenta.mjs';
import { suna } from './sunete.mjs';
import './texte-mici.mjs';

let o = { setari: () => ({}), pePC: true, leg: () => null, local: null }, liniste = null, fisiere = null;
const cereri = new Map(); // id cerere → { deLa, la }: de pe ce ecran și când a fost cerută
const ACORD_URGENT = 2 * 60_000; // un acord cerut la cel mult două minute după cerere: omul așteaptă răspunsul, deci e urgent

/** Sunetele, după Setări › Notificări și „nu deranja”. */
function sunet(fel, urgent = false) {
  const s = { pornit: true, volum: 0.5, ...(o.setari()?.sunete ?? {}) };
  if (s.pornit && nd.poate(urgent)) suna(fel, s.volum);
}

/** O cerere către calculator: pe PC direct, pe telefon prin releu. Răspunsul are același `tip`. */
const cere = (tip, cale, date) => (o.pePC ? o.local(cale, date ?? {}) : o.leg().mici(tip, date));
export const costuri = () => deschideCosturi(() => cere('costuri', '/api/costuri'), sectiuneBugete);
/** Ecranul Setări: starea „nu deranja” și sursa calendarului (doar pe calculator). */
export const ndSetari = { stare: () => nd.stareLiniste(), motiv: () => nd.motivText(), puneCalendar: async (x) => nd.primeste((await o.local('/api/liniste', x)).liniste, o.setari) };

/** `scena`: sfera; `setari`: setările de acum; `pePC`: pagina e cea de pe calculator; `leg`: legătura de acum; `local`: cererea către serverul de pe calculator; `puneSetari`: schimbă setări. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  pornesteInel(o.scena);
  // Butoanele „Costuri” și „Nu deranja” stau în panoul Model, sub conturi.
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'b-costuri', className: 'buton mic', textContent: t('m.cost.buton'), onclick: costuri });
  document.querySelector('#plata')?.append(b);
  // Același panou se deschide și din meniul de panouri, ultimul din listă.
  document.querySelector('#lista-panouri')?.append(Object.assign(document.createElement('button'), { type: 'button', id: 'b-costuri-meniu', textContent: t('m.cost.buton'), onclick: costuri }));
  liniste = nd.pornesteLiniste({ ia: () => cere('liniste', '/api/liniste'), setari: o.setari, laSchimbare: () => o.redeseneaza?.(), puneManual: (v) => o.puneSetari?.({ nuDeranja: { manual: v } }) });
  pornesteEvidenta({ pePC: o.pePC, cere, local: o.local, inchide: o.inchide, costuri }); // foile Clienți și Gust
  fisiere = pornesteFisiere({ pePC: o.pePC, local: o.local, leg: o.leg, laSchimbare: () => o.laFisiere?.() });
}

/** Limba s-a schimbat: textele puse de funcțiile mici se rescriu. */
export function laLimba() { for (const b of document.querySelectorAll('#b-costuri, #b-costuri-meniu')) b.textContent = t('m.cost.buton'); liniste?.deseneaza(); fisiere?.deseneaza(); laLimbaEvidenta(); }

/** Un eveniment din conversația comună. Sunetul de final și cel de eroare se aud doar pe ecranul de pe care s-a cerut. */
export function eveniment(e) {
  evenimentEvidenta(e);
  const alMeu = (id) => (cereri.get(id)?.deLa === 'telefon') === !o.pePC;
  if (e.tip === 'cerere') { cereri.set(e.id, { deLa: e.deLa, la: Date.now() }); if (cereri.size > 200) cereri.delete(cereri.keys().next().value); }
  else if (e.tip === 'acord') {
    const urgent = e.acord?.urgent === true || Date.now() - (cereri.get(e.id)?.la ?? 0) < ACORD_URGENT;
    if (urgent) nd.marcheazaUrgent(); sunet('acord', urgent);
  }
  else if (e.tip === 'gata' && alMeu(e.id)) sunet('gata');
  else if (e.tip === 'eroare' && alMeu(e.id)) sunet('eroare');
  else if (e.tip === 'liniste') nd.primeste(e.liniste, o.setari);
  else if (e.tip === 'setari') { liniste?.deseneaza(); liniste?.reia(); }
}

/** Butonul care deschide foaia de care ține un anunț (clienți, bugete); null dacă anunțul nu e al lor. */
export { butonAnunt };
/** „Hey Jarvis” a fost auzit. */
export const trezit = () => sunet('trezire');
/** Vocea lui Jarvis: tace cât e „nu deranja”, în afară de acordurile urgente. */
export const poateVorbi = () => nd.poateVorbi();
/** Notificările Windows: la fel. */
export const poateNotifica = () => nd.poate(false);

/* Fișierele trase în chat (fisiere-chat.mjs). */
/** Se poate trimite cererea? Un text sau un fișier gata, și nimic în curs de urcare. */
export const poateTrimite = (text) => (fisiere ? fisiere.poateTrimite(text) : !!String(text ?? '').trim());
/** Fișierele atașate pleacă odată cu cererea. */
export const iaFisiere = () => fisiere?.ia() ?? [];
/** Cererea nu a plecat: fișierele se pun înapoi lângă câmp. */
export const inapoiFisiere = (lista) => { if (lista?.length) fisiere?.inapoi(lista); };

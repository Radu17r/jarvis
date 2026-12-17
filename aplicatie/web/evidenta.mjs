// Clienții, bugetele pe proiect și gustul învățat, legate de pagină într-un singur loc.
// mici.mjs cheamă pornesteEvidenta() o dată, evenimentEvidenta(e) pentru ce vine de la calculator și laLimbaEvidenta() când se schimbă limba; restul stă în fișierele fiecărei foi.
import { t } from './i18n.mjs';
import './texte-evidenta.mjs';
import { bugete } from './bugete.mjs';

let o = { pePC: true, cere: null, local: null }, foaie = null;
/** O cerere a unei foi: pe calculator direct, pe telefon prin releu. */
const cerere = (tip, cale) => (ce, date) => o.cere(tip, cale, { ce, date: date ?? {} });

export async function deschideClienti() {
  o.inchide?.(); foaie = null;
  foaie = { tip: 'clienti', ...(await (await import('./clienti.mjs')).clienti({ cere: cerere('clienti', '/api/clienti'), pePC: o.pePC, alege: o.pePC ? (fel) => o.local('/api/clienti/alege', { fel }) : null })) };
}

/** Secțiunea de bugete din panoul Costuri: (date, umple) → noduri. */
export const sectiuneBugete = (d, umple) => bugete(d, { cere: cerere('bugete', '/api/bugete'), umple });

export async function deschideGust() {
  o.inchide?.(); foaie = null;
  foaie = { tip: 'gust', ...(await (await import('./gust.mjs')).gust({ cere: cerere('gust', '/api/gust'), pePC: o.pePC, alege: o.pePC ? () => o.local('/api/gust/alege', {}) : null })) };
}

const BUTOANE = [['b-clienti', 'k.buton', deschideClienti], ['b-gust', 'k.g.buton', deschideGust]];
/** `cere(tip, cale, date)`: cererea către calculator; `local`: cererea directă, doar pe calculator; `pePC`; `inchide`: închide panourile laterale. */
export function pornesteEvidenta(optiuni) {
  o = { ...o, ...optiuni };
  // Butoanele stau în meniul de panouri, înaintea celui pentru Noaptea.
  for (const [id, cheie, deschide] of BUTOANE) document.querySelector('#b-noaptea')?.before(Object.assign(document.createElement('button'), { type: 'button', id, textContent: t(cheie), onclick: deschide }));
}
/** Limba s-a schimbat: butoanele își rescriu textul. */
export function laLimbaEvidenta() { for (const [id, cheie] of BUTOANE) { const b = document.querySelector('#' + id); if (b) b.textContent = t(cheie); } }
/** Datele s-au schimbat de pe alt ecran: foaia deschisă se reîncarcă. */
export function evenimentEvidenta(e) { if (foaie && e.tip === foaie.tip) foaie.reia?.(); }
/** Butonul de sub un anunț al lui Jarvis care ține de o foaie de aici (o scadență, un buget aproape plin). Null pentru celelalte anunțuri. */
export function butonAnunt(panou) {
  const [deschide, text] = { clienti: [deschideClienti, 'k.deschide'], costuri: [() => o.costuri?.(), 'k.bg.deschide'] }[panou] ?? []; if (!deschide) return null;
  return Object.assign(document.createElement('button'), { type: 'button', className: 'legatura', textContent: t(text), onclick: deschide });
}

// Ce adaugă funcțiile mici în server, într-un singur loc: comenzile paginii, cererile venite de pe telefon prin releu și ceasurile lor.
// server.mjs le leagă cu câte o linie; logica stă în fișierele fiecărei funcții.
import { costuri } from './costuri.mjs';
import { pornesteLiniste, puneCalendar, stareLiniste } from './liniste.mjs';

/** Comenzile POST ale paginii de pe calculator: (corp, res, json, req) → răspuns. */
export const COMENZI_MICI = {
  '/api/costuri': async (b, res, json) => json(res, 200, costuri()),
  // Fără nimic: starea „nu deranja”. Cu `calendar` sau `cuvinte`: schimbă sursa filmărilor (doar de aici, de pe calculator).
  '/api/liniste': async (b, res, json) => json(res, 200, { tip: 'liniste', liniste: b.calendar !== undefined || b.cuvinte !== undefined ? await puneCalendar(b) : stareLiniste({ pc: true }) }),
};

/** Cererile venite de pe telefon. Întoarce true dacă a răspuns. De aici se poate doar citi. */
export async function dePeTelefon(c, emite) {
  if (c.tip === 'costuri') { emite(costuri()); return true; }
  if (c.tip === 'liniste') { emite({ tip: 'liniste', liniste: stareLiniste() }); return true; }
  return false;
}

/** Ceasurile funcțiilor mici. Nu pornesc în teste (JARVIS_FARA_CEASURI). */
export function pornesteMici({ semnaleaza }) {
  if (process.env.JARVIS_FARA_CEASURI) return;
  pornesteLiniste(semnaleaza);
}

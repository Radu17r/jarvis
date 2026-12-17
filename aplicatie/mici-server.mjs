// Ce adaugă funcțiile mici în server, într-un singur loc: comenzile paginii, cererile venite de pe telefon prin releu și starea lor.
// server.mjs le leagă cu câte o linie; logica stă în fișierele fiecărei funcții.
import { costuri } from './costuri.mjs';

/** Comenzile POST ale paginii de pe calculator: (corp, res, json) → răspuns. */
export const COMENZI_MICI = {
  '/api/costuri': async (b, res, json) => json(res, 200, costuri()),
};

/** Cererile venite de pe telefon. Întoarce true dacă a răspuns. De pe telefon nu se schimbă nimic de aici fără să fie voie și pe calculator. */
export async function dePeTelefon(c, emite) {
  if (c.tip === 'costuri') { emite(costuri()); return true; }
  return false;
}

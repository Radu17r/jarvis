// Setările de confidențialitate și cele pregătite pentru o variantă comercială (Setări › Confidențialitate).
// Stau în config.json, la `setari.legal`; setari.mjs le adaugă la ale lui. Valorile implicite lasă Jarvis cum era: nimic nu se schimbă singur.
// Informare, nu consultanță juridică: setările doar aleg ce pleacă de pe calculator și unde.

export const PASTRARE = [0, 30, 90, 365]; // zile; 0 = conversațiile rămân până le ștergi tu
export const SURSE_VREME = ['open-meteo', 'met-norway'];
export const IMPLICITE_LEGAL = {
  legal: {
    pastrare: 0, // conversațiile mai vechi de atâtea zile se șterg la pornire și o dată pe zi
    capturi: 'pastreaza', // 'pastreaza': ultimele 5 capturi de ecran rămân în folderul de date; 'sterge': se șterg după răspuns
    doarVociOffline: false, // vocile Microsoft online (neoficiale) nu se mai folosesc; vorbesc doar vocile de pe calculator
    faraAlan: false, // vocea offline englezească: Kokoro (Apache 2.0) în loc de Piper „alan” (necomercială)
    vreme: 'open-meteo', // sau 'met-norway' (CC BY 4.0, permite uz comercial)
    clientiDoarApi: false, // cererile cu date de clienți merg pe cheia API (termeni comerciali, DPA), nu pe abonament
  },
};
// De pe telefon se pot schimba doar alegerile fără risc; ștergerea, exportul și acordurile țin de calculator.
export const DE_PE_TELEFON_LEGAL = [];

const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };

/** Verifică o setare `legal` și o scrie în `n`. Întoarce false dacă setarea nu e a ei. */
export function verificaLegal(k, v, n) {
  if (k !== 'legal') return false;
  if (!eObiect(v)) throw new Error('Setările de confidențialitate nu sunt bune.');
  for (const c of Object.keys(v)) if (!(c in IMPLICITE_LEGAL.legal)) throw new Error('Setare necunoscută pentru confidențialitate.');
  if (v.pastrare !== undefined) { const z = Number(v.pastrare); if (!PASTRARE.includes(z)) throw new Error('Păstrarea poate fi: oprită, 30, 90 sau 365 de zile.'); n.legal.pastrare = z; }
  if (v.capturi !== undefined) { if (!['pastreaza', 'sterge'].includes(v.capturi)) throw new Error('Capturile de ecran: păstrate sau șterse după răspuns.'); n.legal.capturi = v.capturi; }
  if (v.vreme !== undefined) { if (!SURSE_VREME.includes(v.vreme)) throw new Error('Sursa vremii poate fi Open-Meteo sau MET Norway.'); n.legal.vreme = v.vreme; }
  for (const c of ['doarVociOffline', 'faraAlan', 'clientiDoarApi']) if (v[c] !== undefined) n.legal[c] = bool(v[c], c);
  return true;
}

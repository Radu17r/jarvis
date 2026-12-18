// Setările funcțiilor mici: sunetele și „nu deranja”. Stau tot în config.json, la `setari`, lângă celelalte; setari.mjs le adaugă la ale lui.
// Ce ține doar de calculator (sursa calendarului, folderul copiei) nu stă aici: are fișierul lui și se schimbă doar de pe calculator.

export const IMPLICITE_MICI = {
  sunete: { pornit: true, volum: 0.5 },
  // Manual: pornit de om până îl oprește. Program: în fiecare zi între `de` și `pana` (peste miezul nopții merge). Calendar: în timpul filmărilor din calendar, dacă e pus unul.
  nuDeranja: { manual: false, program: false, de: '22:00', pana: '07:00', calendar: true },
};
export const DE_PE_TELEFON_MICI = ['sunete', 'nuDeranja'];
// Cererile funcțiilor mici pe care le poate face telefonul prin releu, cu câmpurile lor (releu-pc.mjs lasă să treacă doar ce e aici).
export const CERERI_TELEFON_MICI = { costuri: {}, liniste: {}, lucrari: {}, fisier: { id: 'string', nume: 'string', parte: 'number', din: 'number', date: 'string' },
  clienti: { ce: 'string', date: 'object' }, bugete: { ce: 'string', date: 'object' }, gust: { ce: 'string', date: 'object' }, // foile Clienți și Gust și bugetele din Costuri (evidenta-server.mjs)
  echipa: { ce: 'string', date: 'object' }, // Echipa: sub-agenți noi, scoși, angajați din catalog (graf.mjs)
  idei: { ce: 'string', date: 'object' } }; // însoțitorul: analiza, „unde am rămas”, ciornele, promisiunile (idei-server.mjs)

const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };
const ora = (v, nume) => { const t = String(v ?? '').trim(); if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`${nume}: scrie ora ca 22:00.`); return t.padStart(5, '0'); };

/** Verifică o setare a funcțiilor mici și o scrie în `n`. Întoarce false dacă setarea nu e a lor. */
export function verificaMici(k, v, n) {
  if (k === 'sunete') {
    if (!eObiect(v)) throw new Error('Setările sunetelor nu sunt bune.');
    for (const c of Object.keys(v)) if (!Object.hasOwn(IMPLICITE_MICI.sunete, c)) throw new Error('Setare necunoscută pentru sunete.');
    if (v.pornit !== undefined) n.sunete.pornit = bool(v.pornit, 'Sunetele');
    if (v.volum !== undefined) { const x = typeof v.volum === 'number' ? v.volum : typeof v.volum === 'string' && v.volum.trim() ? Number(v.volum) : NaN; if (!Number.isFinite(x) || x < 0 || x > 1) throw new Error('Volumul sunetelor trebuie să fie între 0 și 100%.'); n.sunete.volum = Math.round(x * 100) / 100; }
    return true;
  }
  if (k === 'nuDeranja') {
    if (!eObiect(v)) throw new Error('Setările „Nu deranja” nu sunt bune.');
    for (const c of Object.keys(v)) if (!Object.hasOwn(IMPLICITE_MICI.nuDeranja, c)) throw new Error('Setare necunoscută pentru „Nu deranja”.');
    for (const c of ['manual', 'program', 'calendar']) if (v[c] !== undefined) n.nuDeranja[c] = bool(v[c], c);
    if (v.de !== undefined) n.nuDeranja.de = ora(v.de, 'De la');
    if (v.pana !== undefined) n.nuDeranja.pana = ora(v.pana, 'Până la');
    return true;
  }
  return false;
}

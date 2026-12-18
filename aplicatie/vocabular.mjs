// Vocabularul personal: numele pe care recunoașterea vorbirii trebuie să le scrie corect (agenții, clienții și proiectele tale, aplicațiile,
// locurile salvate) plus cuvintele scrise de tine în Setări › Voce. Se face singur din datele de pe calculator; nu pleacă nicăieri.
// Merge la: Whisper local (antetul x-hotwords), recunoașterea din browser (phrases) și telefon (prin legătură, ca listă de cuvinte).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseJson } from './json-sigur.mjs';
export const MAX_CUVINTE = 40, MAX_LITERE = 400;
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
// Cuvinte de zi cu zi pe care recunoașterea le scrie oricum bine: nu au ce căuta în listă.
const BANALE = new Set(['jurnal', 'calendar', 'vreme', 'mail', 'web', 'social', 'afaceri', 'calculator', 'note', 'rutine', 'altul', 'acasa', 'birou', 'video', 'foto']);

/** Cuvintele scrise de om, despărțite prin virgulă (sau rând nou). */
export function dinCamp(text) {
  return String(text ?? '').split(/[,\n;]/).map((x) => x.replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 2 && x.length <= 40);
}

/**
 * Lista finală, fără dubluri și limitată: întâi ce a scris omul, apoi numele din date, în ordinea dată.
 * `surse`: { manual: string[], nume: string[] }.
 */
export function vocabular({ manual = [], nume = [] } = {}, { max = MAX_CUVINTE, litere = MAX_LITERE } = {}) {
  const vazut = new Set(), l = []; let lung = 0;
  for (const [w, deLaOm] of [...manual.map((x) => [x, true]), ...nume.map((x) => [x, false])]) {
    const c = String(w ?? '').replace(/\s+/g, ' ').trim(), k = simplu(c);
    if (c.length < 2 || c.length > 40 || vazut.has(k) || (!deLaOm && BANALE.has(k))) continue;
    if (l.length >= max || lung + c.length + 2 > litere) break;
    vazut.add(k); l.push(c); lung += c.length + 2;
  }
  return l;
}

/** Numele din datele lui Jarvis: agenții activi, clienții și proiectele lor, aplicațiile de lucru, locurile salvate. Ce lipsește se sare. */
export async function numeDinDate({ agenti = () => [], clienti = () => [], locuri = () => [], aplicatii = () => [] } = {}) {
  const sigur = async (f) => { try { return (await f()) ?? []; } catch { return []; } };
  const [a, c, lo, ap] = await Promise.all([sigur(agenti), sigur(clienti), sigur(locuri), sigur(aplicatii)]);
  return [...c, ...lo, ...a, ...ap].map(String);
}

/** Sursele reale ale acestui Jarvis (citite pe loc, ieftin). */
export function surseReale(PRIVAT) {
  const json = (f) => { try { return existsSync(f) ? parseJson(readFileSync(f, 'utf8')) : null; } catch { return null; } };
  return {
    agenti: async () => (await import('./agenti.mjs')).agentiActivi().filter((a) => a.fel !== 'grup').map((a) => a.nume),
    clienti: () => { const d = json(join(PRIVAT, 'clienti.json')); return (d?.clienti ?? []).flatMap((c) => [c.nume, ...(c.proiecte ?? []).map((p) => p.titlu)]); },
    locuri: async () => ((await import('./teren-setari.mjs')).setariTeren().vreme?.locuri ?? []).map((x) => x?.nume),
    // Aplicațiile de lucru, din expresia de recunoaștere a orelor: „after ?effects” → „After Effects”.
    aplicatii: async () => (await import('./teren-setari.mjs')).setariTeren().ore.aplicatii.split('|').map((x) => x.replace(/ \?/g, ' ').replace(/[\\^$()?*+.[\]]/g, '').trim()).filter((x) => x.length > 3).map((x) => x.replace(/\b\p{L}/gu, (m) => m.toUpperCase())),
  };
}

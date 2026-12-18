// Citirea JSON comună pentru toate fișierele de date (QA D-BOM): un fișier salvat din Notepad sau PowerShell 5 începe cu BOM („\uFEFF”),
// iar JSON.parse îl socotește stricat, deci configurarea sau datele păreau pierdute. Aici BOM-ul se scoate o singură dată, pentru toți.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

/** Textul fără BOM la început. */
export const faraBom = (t) => String(t ?? '').replace(/^\uFEFF/, '');
/** JSON.parse care acceptă și BOM (text sau Buffer). */
export const parseJson = (t, ...rest) => JSON.parse(faraBom(Buffer.isBuffer(t) ? t.toString('utf8') : t), ...rest);
/** Citește și interpretează un fișier JSON; aruncă la fel ca JSON.parse dacă e stricat. */
export const citesteJson = (f) => parseJson(readFileSync(f, 'utf8'));

/**
 * Păstrează o copie a unui fișier JSON stricat (tăiat la o oprire în timpul scrierii, editat de mână) lângă el, ca `<nume>.stricat.json`,
 * înainte ca următoarea scriere să-l înlocuiască cu valorile implicite (QA D1). O copie identică nu se mai face; una diferită nu șterge prima.
 */
export function pastreazaStricat(f) {
  try {
    const brut = readFileSync(f); if (!brut.length || !String(brut).trim()) return;
    const baza = f.replace(/\.json$/i, '');
    for (let i = 0; i < 20; i++) {
      const copie = `${baza}.stricat${i ? '-' + i : ''}.json`;
      if (!existsSync(copie)) { writeFileSync(copie, brut); return; }
      if (readFileSync(copie).equals(brut)) return;
    }
  } catch {}
}
/** Citește un fișier JSON; lipsă → `implicit`; stricat → copie păstrată (pastreazaStricat) și `implicit`. */
export function citesteJsonPastrat(f, implicit = null) {
  let brut; try { brut = readFileSync(f, 'utf8'); } catch { return implicit; }
  try { return parseJson(brut); } catch { pastreazaStricat(f); return implicit; }
}
/** Scriere întreagă sau deloc: întâi `<f>.nou`, apoi redenumire peste `f` (o oprire în timpul scrierii nu lasă fișierul tăiat). */
export function scrieAtomic(f, continut) { writeFileSync(f + '.nou', continut); renameSync(f + '.nou', f); }

// Erorile de disc (fișier doar-citire, blocat, disc plin) ajung la om în română, fără codul brut și fără căi (QA D9).
const ERORI_DISC = { EPERM: 'fișierul e protejat la scriere sau folosit de alt program', EACCES: 'nu am voie să scriu acolo', EBUSY: 'fișierul e folosit de alt program', EISDIR: 'în locul unui fișier de date e un dosar', ENOSPC: 'discul e plin', EROFS: 'discul e doar pentru citire' };
export function mesajPentruOm(e) {
  if (e?.code && ERORI_DISC[e.code]) return { status: 423, mesaj: `Nu am putut salva pe disc: ${ERORI_DISC[e.code]}. N-am schimbat nimic; încearcă din nou după ce rezolvi asta.` };
  // Erorile de JavaScript (TypeError pe un câmp de alt tip, JSON stricat) nu ajung la om în engleză: le scriem în jurnal și spunem simplu ce e (QA A1, A2).
  const m = String(e?.message ?? e);
  if (e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError || e instanceof SyntaxError || /Cannot read propert|is not a function|is not iterable|Unexpected (token|end)|in JSON at position|is not valid JSON|Cannot convert|undefined is not|\bE[A-Z]{3,}\b:/.test(m)) {
    console.error('Eroare la o cerere:', e?.name ?? 'Error', String(e?.stack ?? '').split('\n').slice(1, 3).map((l) => l.trim()).join(' | ')); return { status: 400, mesaj: 'Nu am putut face asta: datele primite nu au forma așteptată.' };
  }
  return { status: e?.status === 409 || e?.status === 423 ? e.status : 400, mesaj: m.replace(/[A-Z]:\\[^\s'"]*/g, '…').slice(0, 300) };
}

/**
 * Corpul unei cereri HTTP (sau al oricărui flux de octeți), ca obiect JSON. Octeții se adună întâi și se decodează o singură dată, ca un „ș”
 * rupt între două bucăți TCP să rămână întreg (QA A5); JSON-ul trebuie să fie un obiect, altfel 400 cu un mesaj pe înțeles (QA A1). Gol = {}.
 */
export async function corpJson(flux, { maxOcteti = 1_000_000, maxCaractere = 200_000 } = {}) {
  const gresit = (m) => Object.assign(new Error(m), { status: 400 }), bucati = []; let n = 0;
  for await (const b of flux) { const x = Buffer.isBuffer(b) ? b : Buffer.from(b); n += x.length; if (n > maxOcteti) throw gresit('Cererea e prea lungă.'); bucati.push(x); }
  const t = faraBom(Buffer.concat(bucati).toString('utf8')); if (t.length > maxCaractere) throw gresit('Cererea e prea lungă.');
  if (!t.trim()) return {};
  let o; try { o = JSON.parse(t); } catch { throw gresit('Cererea nu e scrisă bine (datele sunt stricate).'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw gresit('Cererea nu are forma așteptată.');
  return o;
}

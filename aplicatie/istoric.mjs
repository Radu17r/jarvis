// Istoricul conversației cu Jarvis: un singur fișier pe calculator, același pentru toate ecranele.
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';

const FISIER = join(PRIVAT, 'istoric.jsonl');
// Fișierul doar crește, rând cu rând. E citit întreg o singură dată; apoi, la fiecare cerere, se citește doar ce s-a adăugat de la ultima citire.
// `citit` = câți octeți au fost deja tăiați în rânduri (până la un sfârșit de rând); `urma` = ultimii octeți dinaintea lui, ca să se vadă dacă fișierul a fost înlocuit
// (o copie de siguranță adusă înapoi): atunci se citește iar întreg.
let randuri = null, semn = '', citit = 0, urma = Buffer.alloc(0);
const URMA = 64, inRanduri = (text) => text.split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } });
function tine(b) { const n = b.lastIndexOf(10) + 1; return n; } // până la ultimul rând întreg
function intreg() { const b = readFileSync(FISIER), n = tine(b); randuri = inRanduri(b.subarray(0, n).toString('utf8')); citit = n; urma = Buffer.from(b.subarray(Math.max(0, n - URMA), n)); }
function coada(marime) {
  let f; try {
    f = openSync(FISIER, 'r'); const de = citit - urma.length, b = Buffer.alloc(marime - de); readSync(f, b, 0, b.length, de);
    if (!b.subarray(0, urma.length).equals(urma)) return false; // nu mai e același fișier
    const nou = b.subarray(urma.length), n = tine(nou); if (n) { randuri.push(...inRanduri(nou.subarray(0, n).toString('utf8'))); citit += n; urma = Buffer.from(b.subarray(Math.max(0, urma.length + n - URMA), urma.length + n)); }
    return true;
  } catch { return false; } finally { if (f !== undefined) closeSync(f); }
}
function toate() {
  const s = existsSync(FISIER) ? statSync(FISIER) : null, acum = s ? s.size + '-' + s.mtimeMs : '';
  if (randuri && acum === semn) return randuri;
  if (!s) { randuri = []; citit = 0; urma = Buffer.alloc(0); }
  else if (!(randuri && citit > 0 && s.size >= citit && coada(s.size))) intreg();
  semn = acum; return randuri;
}
/** Doar pentru teste: câți octeți din fișier au fost deja tăiați în rânduri. */
export const _citit = () => citit;
export const adauga = (x) => appendFileSync(FISIER, JSON.stringify(x) + '\n');
/** Ultimele cereri, cu numărul lor de ordine. `inainte` cere pagina mai veche. */
export function ultimele(cate, inainte = Infinity) {
  const t = toate(), pana = Math.min(inainte, t.length), de = Math.max(0, pana - cate);
  return t.slice(de, pana).map((x, i) => ({ nr: de + i, ...x }));
}

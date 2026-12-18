// Istoricul conversației cu Jarvis: un singur fișier pe calculator, același pentru toate ecranele.
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';

const FISIER = join(PRIVAT, 'istoric.jsonl');
/*
 * QA P1: fișierul nu mai crește la nesfârșit și nu mai e ținut întreg în memorie. Când trece de LIMITA, rândurile vechi se mută într-un fișier
 * din istoric-arhiva/ (rămân pe disc, intră în copii și în exportul datelor, se șterg după regula de păstrare), iar în istoric rămân ultimele PASTREAZA.
 */
export const DOSAR_ARHIVA = join(PRIVAT, 'istoric-arhiva');
let LIMITA = 8 * 1024 * 1024, PASTREAZA = 3000;
/** Doar pentru teste. */
export const _limite = (l, p) => { LIMITA = l; PASTREAZA = p; };
// Rotația lucrează pe bucăți de 1 MB, fără să încarce fișierul în memorie (QA P1: un istoric de un an, 47 MB, umfla serverul cu ~280 MB la prima citire).
const BUC = 1 << 20;
function startUltimelor(f, marime, n) { // octetul de la care încep ultimele n rânduri (rândurile goale nu se numără)
  const b = Buffer.alloc(BUC); let poz = marime, vazute = 0, dupaRand = false;
  while (poz > 0) {
    const cat = Math.min(BUC, poz); poz -= cat; readSync(f, b, 0, cat, poz);
    for (let i = cat - 1; i >= 0; i--) {
      if (b[i] === 10) { if (dupaRand && ++vazute >= n) return poz + i + 1; dupaRand = false; } else if (b[i] !== 13 && b[i] !== 32) dupaRand = true;
    }
  }
  return 0;
}
function copiaza(f, de, pana, tinta) { const b = Buffer.alloc(BUC), o = openSync(tinta, 'w'); try { for (let p = de; p < pana;) { const n = readSync(f, b, 0, Math.min(BUC, pana - p), p); if (!n) break; writeSync(o, b, 0, n); p += n; } } finally { closeSync(o); } }
const FISIER_BAZA = join(PRIVAT, 'istoric-baza.json'); // lângă istoric, nu în arhivă (arhiva are doar rânduri)
let bazaCache = null;
const baza = () => { if (bazaCache == null) { try { const n = Number(JSON.parse(readFileSync(FISIER_BAZA, 'utf8')).randuri); bazaCache = Number.isSafeInteger(n) && n > 0 ? n : 0; } catch { bazaCache = 0; } } return bazaCache; };
function randuriPana(f, pana) { const b = Buffer.alloc(BUC); let n = 0, dupaRand = false; for (let p = 0; p < pana;) { const c = readSync(f, b, 0, Math.min(BUC, pana - p), p); if (!c) break; for (let i = 0; i < c; i++) { if (b[i] === 10) { if (dupaRand) n++; dupaRand = false; } else if (b[i] !== 13 && b[i] !== 32) dupaRand = true; } p += c; } return n; }
function roteste() {
  let s; try { s = statSync(FISIER); } catch { return; } if (s.size <= LIMITA) return;
  const f = openSync(FISIER, 'r'); let de;
  try {
    de = startUltimelor(f, s.size, PASTREAZA); if (de <= 0) return;
    mkdirSync(DOSAR_ARHIVA, { recursive: true });
    let arh = join(DOSAR_ARHIVA, `istoric-${new Date().toISOString().slice(0, 10)}.jsonl`); for (let i = 2; existsSync(arh); i++) arh = join(DOSAR_ARHIVA, `istoric-${new Date().toISOString().slice(0, 10)}-${i}.jsonl`);
    const mutate = randuriPana(f, de); copiaza(f, 0, de, arh); copiaza(f, de, s.size, FISIER + '.nou');
    writeFileSync(FISIER_BAZA + '.nou', JSON.stringify({ randuri: baza() + mutate })); renameSync(FISIER_BAZA + '.nou', FISIER_BAZA); bazaCache = baza() + mutate;
  } finally { closeSync(f); }
  renameSync(FISIER + '.nou', FISIER);
  randuri = null; semn = ''; citit = 0; urma = Buffer.alloc(0);
}
// Fișierul doar crește, rând cu rând. E citit întreg o singură dată; apoi, la fiecare cerere, se citește doar ce s-a adăugat de la ultima citire.
// `citit` = câți octeți au fost deja tăiați în rânduri (până la un sfârșit de rând); `urma` = ultimii octeți dinaintea lui, ca să se vadă dacă fișierul a fost înlocuit
// (o copie de siguranță adusă înapoi): atunci se citește iar întreg.
let randuri = null, semn = '', citit = 0, urma = Buffer.alloc(0), rotitLaCitire = false;
const URMA = 64, inRanduri = (text) => text.split('\n').flatMap((l) => { try { l = l.replace(/^\uFEFF/, ''); return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } });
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
  if (!randuri && s && s.size > LIMITA && !rotitLaCitire) { rotitLaCitire = true; try { roteste(); } catch (e) { console.error(e); } return toate(); } // la prima citire, un istoric prea mare se rotește întâi
  if (!s) { randuri = []; citit = 0; urma = Buffer.alloc(0); }
  else if (!(randuri && citit > 0 && s.size >= citit && coada(s.size))) intreg();
  semn = acum; return randuri;
}
/** Doar pentru teste: câți octeți din fișier au fost deja tăiați în rânduri. */
export const _citit = () => citit;
// Un rând tăiat la coadă (oprire în timpul scrierii, fără „\n”) nu înghite rândul nou: întâi se închide rândul rupt.
const faraSfarsit = () => { let f; try { const n = statSync(FISIER).size; if (!n) return false; f = openSync(FISIER, 'r'); const b = Buffer.alloc(1); readSync(f, b, 0, 1, n - 1); return b[0] !== 10; } catch { return false; } finally { if (f !== undefined) closeSync(f); } };
export const adauga = (x) => { appendFileSync(FISIER, (faraSfarsit() ? '\n' : '') + JSON.stringify(x) + '\n'); try { roteste(); } catch (e) { console.error(e); } };
/** Ultimele cereri, cu numărul lor de ordine. `inainte` cere pagina mai veche. */
// Numărul de ordine continuă peste rotații: `baza` = câte rânduri au mers în arhivă (istoric-baza.json), ca paginarea și numerele să nu o ia de la 0.
export function ultimele(cate, inainte = Infinity) {
  const t = toate(), b = baza(), pana = Math.max(0, Math.min(inainte - b, t.length)), de = Math.max(0, pana - cate);
  return t.slice(de, pana).map((x, i) => ({ nr: b + de + i, ...x }));
}

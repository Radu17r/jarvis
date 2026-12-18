// Cheia serverului local (R1 din auditul v1.8). Fără ea, niciun program de pe calculator nu poate cere nimic la /api: nici citiri, nici comenzi.
// O cheie aleatoare pe instalare, ținută în dosarul privat al lui Jarvis (doar contul tău îl poate citi). Pagina o primește o singură dată, la deschiderea din pictogramă,
// ca cookie HttpOnly + SameSite=Strict; procesele lui Jarvis (pictograma, unelte, briefingul) o citesc din fișier și o trimit în antetul `x-jarvis-cheie`.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

import { parseJson } from './json-sigur.mjs';
export const FISIER_ACCES = 'acces.json';
const BUNA = /^[0-9a-f]{64}$/;

/** Cheia din dosar; dacă lipsește sau e stricată, se face una nouă. */
export function cheieLocala(dosar) {
  const f = join(dosar, FISIER_ACCES);
  try { const o = parseJson(readFileSync(f, 'utf8')); if (BUNA.test(o?.cheie)) return o.cheie; } catch {}
  const cheie = randomBytes(32).toString('hex');
  writeFileSync(f + '.nou', JSON.stringify({ cheie }), { mode: 0o600 }); renameSync(f + '.nou', f);
  return cheie;
}
/** Cheia, doar citită (pentru procesele care nu o fac ele): null dacă Jarvis nu a pornit niciodată. */
export function citesteCheia(dosar) { try { const o = parseJson(readFileSync(join(dosar, FISIER_ACCES), 'utf8')); return BUNA.test(o?.cheie) ? o.cheie : null; } catch { return null; } }
/** Antetele pentru o cerere de la un proces al lui Jarvis. */
export const anteteAcces = (dosar) => { const k = citesteCheia(dosar); return { 'x-jarvis': '1', ...(k ? { 'x-jarvis-cheie': k } : {}) }; };

const egal = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? '')); return x.length === y.length && x.length > 0 && timingSafeEqual(x, y); };
/** Numele cookie-ului: diferă de la o instalare la alta, ca două Jarvis pe același calculator (sau o probă) să nu se încurce. */
export const numeCookie = (cheie) => 'jarvis_' + createHash('sha256').update(cheie).digest('hex').slice(0, 10);
function dinCookie(antet, nume) {
  for (const parte of String(antet ?? '').split(';')) { const i = parte.indexOf('='); if (i > 0 && parte.slice(0, i).trim() === nume) return parte.slice(i + 1).trim(); }
  return null;
}
/** Cererea vine de la pagina deschisă din pictogramă (cookie) sau de la un proces al lui Jarvis (antet). */
export const areAcces = (req, cheie) => egal(req.headers['x-jarvis-cheie'], cheie) || egal(dinCookie(req.headers.cookie, numeCookie(cheie)), cheie);
/** Adresa prin care pictograma, HUD-ul sau paleta intră în pagină: cheia se schimbă pe loc în cookie și dispare din adresă. */
export const adresaIntrare = (port, cheie, spre = '/') => `http://127.0.0.1:${port}/intra?k=${cheie}&spre=${encodeURIComponent(spre)}`;
/** Răspunsul la /intra: cookie și mutare la pagina cerută (doar căi proprii, fără alt site). */
export function intra(req, res, cheie, paginiPermise) {
  const u = new URL(req.url, 'http://localhost'), spre = u.searchParams.get('spre') || '/';
  if (!egal(u.searchParams.get('k'), cheie)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); return void res.end('Cheie greșită. Deschide Jarvis din pictograma lui.'); }
  const tinta = spre === '/' || paginiPermise.has(spre.slice(1)) ? spre : '/';
  res.writeHead(302, { location: tinta, 'set-cookie': `${numeCookie(cheie)}=${cheie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  res.end();
}

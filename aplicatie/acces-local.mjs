// Cheia serverului local (R1 din auditul v1.8). Fără ea, niciun program de pe calculator nu poate cere nimic la /api: nici citiri, nici comenzi.
// O cheie aleatoare pe instalare, ținută în dosarul privat al lui Jarvis (doar contul tău îl poate citi). Pagina o primește o singură dată, la deschiderea din pictogramă,
// ca cookie HttpOnly + SameSite=Strict; procesele lui Jarvis (pictograma, unelte, briefingul) o citesc din fișier și o trimit în antetul `x-jarvis-cheie`.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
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
/*
 * Adresa prin care pictograma, HUD-ul sau paleta intră în pagină (QA S-H1). Nu mai poartă cheia: poartă un semn de intrare care expiră după
 * INTRARE_MS și merge o singură dată (`t` = momentul, `s` = HMAC-SHA256 cu cheia peste „intra:<t>”). Un link rămas în istoricul browserului,
 * într-o captură de ecran sau în linia de comandă a ferestrei nu mai deschide nimic după două minute.
 * /intra?k=<cheie> mai e primit doar pentru lansatoarele construite înainte de 2.1.1; Jarvis.cs face acum și el semnul care expiră.
 */
export const INTRARE_MS = 120_000;
export const semnIntrare = (cheie, t) => createHmac('sha256', String(cheie)).update('intra:' + t).digest('hex');
export const adresaIntrare = (port, cheie, spre = '/', acum = Date.now()) => `http://127.0.0.1:${port}/intra?t=${acum}&s=${semnIntrare(cheie, acum)}&spre=${encodeURIComponent(spre)}`;
const folosite = new Map(); // semnele deja folosite, până la expirare
function semnBun(u, cheie, acum = Date.now()) {
  const t = Number(u.searchParams.get('t')), s = u.searchParams.get('s');
  if (!Number.isSafeInteger(t) || !s || Math.abs(acum - t) > INTRARE_MS || !egal(s, semnIntrare(cheie, t))) return false;
  for (const [x, la] of folosite) if (acum - la > INTRARE_MS * 2) folosite.delete(x);
  if (folosite.has(s)) return false; folosite.set(s, acum); return true;
}
/** Răspunsul la /intra: cookie și mutare la pagina cerută (doar căi proprii, fără alt site). */
export function intra(req, res, cheie, paginiPermise) {
  const u = new URL(req.url, 'http://localhost'), spre = u.searchParams.get('spre') || '/';
  if (!semnBun(u, cheie) && !egal(u.searchParams.get('k'), cheie)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); return void res.end('Cheie greșită. Deschide Jarvis din pictograma lui.'); }
  const tinta = spre === '/' || paginiPermise.has(spre.slice(1)) ? spre : '/';
  res.writeHead(302, { location: tinta, 'set-cookie': `${numeCookie(cheie)}=${cheie}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  res.end();
}

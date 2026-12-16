// Istoricul conversației cu Jarvis: un singur fișier pe calculator, același pentru toate ecranele.
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';

const FISIER = join(PRIVAT, 'istoric.jsonl');
let randuri = null, semn = '';
function toate() {
  const s = existsSync(FISIER) ? statSync(FISIER) : null, acum = s ? s.size + '-' + s.mtimeMs : '';
  if (randuri && acum === semn) return randuri;
  semn = acum; randuri = s ? readFileSync(FISIER, 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }) : [];
  return randuri;
}
export const adauga = (x) => appendFileSync(FISIER, JSON.stringify(x) + '\n');
/** Ultimele cereri, cu numărul lor de ordine. `inainte` cere pagina mai veche. */
export function ultimele(cate, inainte = Infinity) {
  const t = toate(), pana = Math.min(inainte, t.length), de = Math.max(0, pana - cate);
  return t.slice(de, pana).map((x, i) => ({ nr: de + i, ...x }));
}

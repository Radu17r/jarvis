// Generările descărcate (Higgsfield și altele): Jarvis se uită în dosarul de descărcări după fișierele cu un cuvânt anume în nume și le ține pe o listă,
// cu promptul (scris de om sau citit dintr-un .txt/.json cu același nume), costul (scris de om sau citit din nume: „12cr”, „$0.40”) și proiectul.
// Costul în dolari se poate trece în bugetul proiectului (Costuri › bugete) cu un buton. Jarvis nu pornește generări și nu mută, nu șterge nimic.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { PRIVAT } from './config.mjs';
import * as B from './bugete.mjs';
import { lucrari } from './lucrari.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'generari.json'), MEDIA = /\.(mp4|mov|webm|png|jpe?g|webp|gif|wav|mp3)$/i;
export const LIMITA = 2000;
const scurt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Dosarul urmărit: cel ales, altfel Descărcările. */
export const dosarUrmarit = (s) => s.dosar || join(homedir(), 'Downloads');
/** Cuvintele căutate în nume, din setare („higgsfield, hf_”). */
export const tipare = (t) => String(t ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

/** Costul din numele fișierului: credite („12cr”, „12 credits”, „12credite”) și/sau dolari („$0.40”, „0,40usd”). */
export function costDinNume(nume) {
  const n = String(nume), cr = n.match(/(?:^|[^\d.,])(\d{1,5}(?:[.,]\d+)?)\s?(?:cr|credits?|credite)(?![a-z])/i), usd = n.match(/\$\s?(\d{1,5}(?:[.,]\d{1,4})?)|(\d{1,5}(?:[.,]\d{1,4})?)\s?(?:usd|\$)/i);
  const nr = (x) => Number(String(x).replace(',', '.'));
  return { credite: cr ? nr(cr[1]) : null, dolari: usd ? nr(usd[1] ?? usd[2]) : null };
}
/** Promptul dintr-un fișier vecin cu același nume (.txt sau .json cu câmpul prompt). */
export function promptVecin(cale) {
  const baza = cale.slice(0, cale.length - extname(cale).length);
  try { if (existsSync(baza + '.txt')) return scurt(readFileSync(baza + '.txt', 'utf8'), 2000); } catch {}
  try { if (existsSync(baza + '.json')) { const j = parseJson(readFileSync(baza + '.json', 'utf8')); return scurt(j.prompt ?? j.text ?? '', 2000); } } catch {}
  return '';
}

export function citeste() { try { const d = parseJson(readFileSync(FISIER, 'utf8')); return Array.isArray(d?.lista) ? d : { lista: [] }; } catch { return { lista: [] }; } }
function scrie(d) { mkdirSync(PRIVAT, { recursive: true }); d.lista = d.lista.slice(-LIMITA); writeFileSync(FISIER + '.nou', JSON.stringify(d, null, 1)); renameSync(FISIER + '.nou', FISIER); return d; }
const idDin = (cale) => createHash('sha1').update(cale.toLowerCase()).digest('hex').slice(0, 10);

/**
 * Caută generări noi în dosar. Fișierele încă în descărcare (.crdownload, .part, mărime 0 sau schimbate în ultimele `stabilMs`) se lasă pe data viitoare.
 * Întoarce lista celor noi.
 */
export function scaneaza(s, { acum = Date.now(), stabilMs = 15_000 } = {}) {
  const dosar = dosarUrmarit(s), cuvinte = tipare(s.tipar); if (!cuvinte.length || !existsSync(dosar)) return [];
  const d = citeste(), stiute = new Set(d.lista.map((x) => x.id)), noi = [];
  let fisiere = []; try { fisiere = readdirSync(dosar); } catch { return []; }
  for (const f of fisiere) {
    if (!MEDIA.test(f) || !cuvinte.some((c) => f.toLowerCase().includes(c))) continue;
    const cale = join(dosar, f), id = idDin(cale); if (stiute.has(id)) continue;
    let st; try { st = statSync(cale); } catch { continue; } if (!st.isFile() || !st.size || (stabilMs > 0 && acum - st.mtimeMs < stabilMs)) continue;
    const c = costDinNume(f), x = { id, cale, nume: f, marime: st.size, la: new Date(st.mtimeMs).toISOString(), prompt: promptVecin(cale), credite: c.credite, dolari: c.dolari ?? (s.pret > 0 ? s.pret : null), costDin: c.dolari != null ? 'nume' : s.pret > 0 ? 'pret' : '', proiect: '', inBuget: null };
    d.lista.push(x); noi.push(x);
  }
  if (noi.length) scrie(d);
  return noi;
}
export const lista = ({ cuCai = true } = {}) => citeste().lista.filter((x) => !x.ascuns).map((x) => (cuCai ? { ...x } : (({ cale, ...r }) => r)(x))).reverse();

/** Schimbă promptul, costul sau proiectul unei generări. Un cost deja trecut în buget nu se mai schimbă (se scoate întâi din Costuri). */
export function pune(id, o = {}) {
  const d = citeste(), x = d.lista.find((y) => y.id === id); if (!x) throw new Error('Generarea aceasta nu mai e pe listă.');
  if (o.prompt != null) x.prompt = scurt(o.prompt, 2000);
  if (o.proiect != null) x.proiect = scurt(o.proiect, 60);
  if (o.dolari != null) { if (x.inBuget) throw new Error('Costul e deja trecut în buget. Îl scoți întâi din Costuri.'); const v = o.dolari === '' ? null : B.citesteDolari(o.dolari); if (o.dolari !== '' && v == null) throw new Error('Scrie costul în dolari, cu cifre.'); x.dolari = v; x.costDin = v == null ? '' : 'tu'; }
  if (o.credite != null) { const v = o.credite === '' ? null : Number(String(o.credite).replace(',', '.')); if (v != null && !(v >= 0 && v < 1e6)) throw new Error('Creditele, cu cifre.'); x.credite = v; }
  if (o.ascuns === true) x.ascuns = true;
  scrie(d); return { ...x };
}
/** Trece costul în bugetul proiectului, ca cost din afară. O singură dată pe generare. */
export function inBuget(id) {
  const d = citeste(), x = d.lista.find((y) => y.id === id); if (!x) throw new Error('Generarea aceasta nu mai e pe listă.');
  if (x.inBuget) throw new Error('Costul e deja în buget.'); if (!x.proiect) throw new Error('Alege întâi proiectul.'); if (!(x.dolari > 0)) throw new Error('Scrie întâi costul în dolari.');
  const e = B.schimba('extern-pune', { proiect: x.proiect, suma: x.dolari, pentru: 'generare Higgsfield', nota: scurt(`${x.nume}${x.credite ? `, ${x.credite} credite` : ''}${x.prompt ? ': ' + x.prompt : ''}`, 200), la: x.la.slice(0, 10) });
  x.inBuget = e.id; scrie(d); return { ...x };
}
/** Totalul pe proiect și pe lună, pentru pagină. */
export function totaluri(l = citeste().lista.filter((x) => !x.ascuns)) {
  const p = {}; for (const x of l) { const k = x.proiect || ''; p[k] ??= { proiect: k, n: 0, dolari: 0, credite: 0 }; p[k].n++; p[k].dolari += x.dolari ?? 0; p[k].credite += x.credite ?? 0; }
  return Object.values(p).map((x) => ({ ...x, dolari: Math.round(x.dolari * 100) / 100 })).sort((a, b) => b.n - a.n);
}

/** Ceasul: caută la fiecare 2 minute. Fiecare generare nouă apare pe tabla de lucrări și cu un anunț scurt. */
export function porneste({ setari, laNoi = () => {} }) {
  const verifica = () => { try { const s = setari(); if (!s.pornit) return; const noi = scaneaza(s); for (const x of noi) lucrari.pune({ id: 'generare:' + x.id, fel: 'generare', titlu: x.nume, stare: 'gata', detalii: x.credite ? x.credite + ' cr' : '' }); if (noi.length) laNoi(noi); } catch (e) { console.error(e); } };
  const c = setInterval(verifica, 120_000); c.unref?.(); setTimeout(verifica, 10_000).unref?.();
  return { ceas: c, opreste: () => clearInterval(c) };
}

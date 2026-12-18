// Prețul adevărat al proiectului: câte ore a luat de fapt și cât ai câștigat pe oră, din suma ofertei.
// Orele vin din trei locuri: cronometrul pornit de om (din Teren sau cu vocea), orele trecute de mână și o estimare din colectorul de utilizare:
// în zilele în care proiectul a avut lucru (cronometru sau activitate cu Jarvis), orele din aplicațiile de lucru (Premiere, Lightroom…) care nu au fost cronometrate
// se împart între proiectele din ziua aceea. Estimarea se arată separat; nu se amestecă în orele sigure. Totul stă pe calculator, în ore.json.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';
import { citeste as citesteClienti, simplu } from './clienti.mjs';
import { citesteZi } from './colector.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'ore.json'), ZI = 864e5, ORA = 3600e3;
const gol = () => ({ v: 1, cronometru: null, intrari: [] });
const citeste = () => { try { const o = parseJson(readFileSync(FISIER, 'utf8')); return o?.v === 1 && Array.isArray(o.intrari) ? { ...gol(), ...o } : gol(); } catch { return gol(); } };
const scrie = (d) => { writeFileSync(FISIER + '.nou', JSON.stringify(d)); renameSync(FISIER + '.nou', FISIER); return d; };
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');

/* ---------- Proiectele (din Clienți) ---------- */
/** Proiectele trecute la clienți: [{ id, titlu, client, oferta, incheiat }]. */
export const proiecte = (d = citesteClienti()) => d.clienti.flatMap((c) => c.proiecte.map((p) => ({ id: p.id, titlu: p.titlu, client: c.nume, oferta: p.oferta ?? null, incheiat: p.incheiat === true })));
/** Proiectul după id sau după nume („reclama de 30 de secunde”, „Studio Exemplu”). Aruncă un mesaj pentru om dacă nu e unul singur. */
export function gasesteProiect(cine, lista = proiecte()) {
  const s = simplu(cine); if (!s) throw new Error('Spune proiectul.');
  const dupaId = lista.find((p) => p.id === String(cine)); if (dupaId) return dupaId;
  const exact = lista.filter((p) => simplu(p.titlu) === s); if (exact.length === 1) return exact[0];
  const l = lista.filter((p) => simplu(`${p.titlu} ${p.client}`).includes(s) || s.includes(simplu(p.titlu)));
  const deschise = l.filter((p) => !p.incheiat), alese = deschise.length ? deschise : l;
  if (alese.length === 1) return alese[0];
  throw new Error(alese.length ? `Spune care proiect: ${alese.slice(0, 6).map((p) => `${p.titlu} (${p.client})`).join(', ')}.` : `Nu găsesc proiectul „${String(cine).slice(0, 60)}” în Clienți.`);
}

/* ---------- Cronometrul și orele de mână ---------- */
export const cronometru = () => citeste().cronometru;
/** Pornește cronometrul pe un proiect. Dacă mergea pe altul, îl oprește întâi (și îi trece orele). */
export function porneste(cine, acum = Date.now()) {
  const p = gasesteProiect(cine), d = citeste(); let oprit = null;
  if (d.cronometru) { if (d.cronometru.proiect === p.id) return { proiect: p, oprit: null, deja: true }; oprit = inchide(d, acum); }
  d.cronometru = { proiect: p.id, de: acum }; scrie(d); return { proiect: p, oprit };
}
function inchide(d, acum) {
  const c = d.cronometru; d.cronometru = null; if (!c) return null;
  const pana = Math.min(acum, c.de + 16 * ORA); // un cronometru uitat pornit nu numără mai mult de 16 ore
  if (pana - c.de < 60_000) return { proiect: c.proiect, ore: 0 };
  d.intrari.push({ id: randomUUID(), proiect: c.proiect, de: c.de, pana, sursa: 'cronometru' }); return { proiect: c.proiect, ore: (pana - c.de) / ORA, taiat: pana < acum };
}
/** Oprește cronometrul. Întoarce { proiect, ore } sau null dacă nu mergea. */
export function opreste(acum = Date.now()) { const d = citeste(); if (!d.cronometru) return null; const r = inchide(d, acum); scrie(d); return r; }
/** Ore trecute de mână: `ore` (de exemplu 2.5) în ziua `zi` (AAAA-LL-ZZ, implicit azi). */
export function adaugaOre(cine, ore, { zi = '', nota = '' } = {}, acum = Date.now()) {
  const p = gasesteProiect(cine), h = Number(String(ore).replace(',', '.')); if (!(h > 0 && h <= 24)) throw new Error('Orele: între 0 și 24, de exemplu 2,5.');
  const z = String(zi || ziua(acum)); if (!/^\d{4}-\d\d-\d\d$/.test(z) || Number.isNaN(Date.parse(z))) throw new Error('Ziua se scrie ca 2026-12-18.');
  const de = new Date(z + 'T12:00:00').getTime(), d = citeste();
  d.intrari.push({ id: randomUUID(), proiect: p.id, de, pana: de + h * ORA, sursa: 'manual', ...(nota ? { nota: String(nota).replace(/\s+/g, ' ').trim().slice(0, 200) } : {}) }); scrie(d); return p;
}
export function stergeIntrare(id) { const d = citeste(), n = d.intrari.length; d.intrari = d.intrari.filter((x) => x.id !== String(id ?? '')); if (d.intrari.length === n) throw new Error('Nu găsesc intrarea aceasta.'); scrie(d); }

/* ---------- Socoteala ---------- */
/** Secundele petrecute într-o zi în aplicațiile de lucru, din colector. */
export function secundeLucru(zi, tipar, ia = citesteZi) {
  const z = ia(zi), re = new RegExp(tipar, 'i'); if (!z) return 0;
  return Object.entries(z.apl ?? {}).filter(([id, a]) => re.test(id) || re.test(a.n ?? '')).reduce((s, [, a]) => s + (a.s ?? []).reduce((x, y) => x + y, 0), 0);
}
/** Activitatea cu Jarvis pe proiecte, ca zile: [{ la, proiect (numele) }]. Din cronologia pe proiect; fără ea, nimic. */
async function activitateImplicita(zile, acum) { try { const { strange } = await import('./cronologie-proiect.mjs'); return strange({ zile, acum }).filter((r) => r.proiect).map((r) => ({ la: r.la, proiect: r.proiect })); } catch { return []; } }
/**
 * Orele și tariful pe oră pentru fiecare proiect: [{ id, titlu, client, incheiat, oferta, ore: { cronometru, manual, sigure, aplicatii }, zile, tarif: { sigur, cuAplicatii } | null, moneda }].
 * `tipar`: aplicațiile de lucru (teren-setari). `utilizare(zi)` și `activitate` se pot da din teste.
 */
export async function socoteste({ acum = Date.now(), zile = 365, tipar = '', utilizare = citesteZi, activitate = null } = {}) {
  const lista = proiecte(), d = citeste(), dela = acum - zile * ZI, intrari = d.intrari.filter((x) => x.pana >= dela);
  if (d.cronometru) intrari.push({ proiect: d.cronometru.proiect, de: d.cronometru.de, pana: Math.min(acum, d.cronometru.de + 16 * ORA), sursa: 'cronometru', curent: true });
  const act = activitate ?? (await activitateImplicita(zile, acum)), pe = new Map(lista.map((p) => [p.id, { cronometru: 0, manual: 0, aplicatii: 0, zile: new Set() }]));
  // Zilele de lucru ale fiecărui proiect și orele sigure pe zi (ale tuturor proiectelor), ca estimarea să nu le numere de două ori.
  const sigurePeZi = new Map(), activePeZi = new Map(), marcheaza = (zi, id) => { (activePeZi.get(zi) ?? activePeZi.set(zi, new Set()).get(zi)).add(id); pe.get(id)?.zile.add(zi); };
  for (const x of intrari) { const o = pe.get(x.proiect); if (!o) continue; const h = (x.pana - x.de) / ORA; o[x.sursa === 'manual' ? 'manual' : 'cronometru'] += h; const z = ziua(x.de); sigurePeZi.set(z, (sigurePeZi.get(z) ?? 0) + h); marcheaza(z, x.proiect); }
  for (const a of act) { const t = Date.parse(a.la); if (!(t >= dela)) continue; const s = simplu(a.proiect), p = lista.find((x) => simplu(x.titlu) === s) ?? lista.find((x) => s.includes(simplu(x.titlu)) && simplu(x.titlu).length >= 4); if (p) marcheaza(ziua(t), p.id); }
  if (tipar) for (const [zi, ids] of activePeZi) { const libere = Math.max(0, secundeLucru(zi, tipar, utilizare) / 3600 - (sigurePeZi.get(zi) ?? 0)); for (const id of ids) pe.get(id).aplicatii += libere / ids.size; }
  const rot = (n) => Math.round(n * 10) / 10;
  return (ultima = lista.map((p) => {
    const o = pe.get(p.id), sigure = o.cronometru + o.manual, suma = p.oferta?.suma ?? 0;
    const tarif = suma > 0 && sigure + o.aplicatii > 0 ? { sigur: sigure > 0 ? Math.round(suma / sigure) : null, cuAplicatii: o.aplicatii > 0 ? Math.round(suma / (sigure + o.aplicatii)) : null } : null;
    return { id: p.id, titlu: p.titlu, client: p.client, incheiat: p.incheiat, oferta: p.oferta, ore: { cronometru: rot(o.cronometru), manual: rot(o.manual), sigure: rot(sigure), aplicatii: rot(o.aplicatii) }, zile: o.zile.size, tarif, moneda: p.oferta?.moneda ?? '', ...(d.cronometru?.proiect === p.id ? { cronometru: d.cronometru.de } : {}) };
  }));
}
let ultima = null;
/** Ultima socoteală, fără să o refacă: pentru foaia Clienți (evidenta-server), care răspunde pe loc. Teren o reface la fiecare deschidere. */
export const ultimaSocoteala = () => ultima;
/** Intrările unui proiect, pentru foaie: [{ id, de, pana, sursa, nota }], cele mai noi întâi. */
export const intrari = (proiect) => citeste().intrari.filter((x) => x.proiect === proiect).sort((a, b) => b.de - a.de).slice(0, 60);

const nr = (n) => new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 1 }).format(n);
/** Un rând pe proiect, pentru briefing și pentru unealta lui Jarvis. Doar proiectele cu ore. */
export function textOre(rez, { doarDeschise = true } = {}) {
  return rez.filter((p) => (!doarDeschise || !p.incheiat) && (p.ore.sigure > 0 || p.ore.aplicatii > 0)).map((p) => {
    const ore = `${nr(p.ore.sigure)} h cronometrate${p.ore.aplicatii ? ` (+ ~${nr(p.ore.aplicatii)} h din aplicații, estimare)` : ''}`;
    const t = p.tarif ? `; ofertă ${nr(p.oferta.suma)} ${p.moneda} → ${p.tarif.sigur != null ? `${nr(p.tarif.sigur)} ${p.moneda}/oră` : ''}${p.tarif.sigur != null && p.tarif.cuAplicatii != null ? ', ' : ''}${p.tarif.cuAplicatii != null ? `${nr(p.tarif.cuAplicatii)} ${p.moneda}/oră cu estimarea` : ''}` : p.oferta ? '' : '; fără ofertă trecută';
    return `${p.titlu} (${p.client}): ${ore}${t}${p.cronometru ? '; cronometrul merge acum' : ''}.`;
  });
}
export const _test = { FISIER };

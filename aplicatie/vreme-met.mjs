// Sursa de vreme pregătită pentru uz comercial: MET Norway (api.met.no, CC BY 4.0, cere doar identificarea aplicației),
// cu localitatea găsită o dată prin OpenStreetMap Nominatim și ținută minte. Se alege din Setări › Confidențialitate;
// implicit rămâne Open-Meteo (API-ul gratuit e doar pentru uz necomercial).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseJson } from './json-sigur.mjs';
const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis'); // și procesul uneltelor îl folosește, fără config.mjs
const PACHET = (() => { try { return parseJson(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'package.json'), 'utf8')); } catch { return {}; } })();
/** MET Norway cere un User-Agent care spune ce aplicație e și unde se află. */
export const AGENT = `Jarvis/${PACHET.version ?? '1'} ${PACHET.homepage ?? ''}`.trim();
export const ATRIBUIRE = { 'open-meteo': 'Open-Meteo.com (CC BY 4.0)', 'met-norway': 'MET Norway (CC BY 4.0), localitatea: © OpenStreetMap (ODbL)' };
const VANT = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
const KN = 1.943844; // m/s → noduri

/** Sursa aleasă în Setări (citită din config.json la fiecare cerere: procesul uneltelor nu are setările în memorie). */
export function sursaVreme(dosar = PRIVAT) {
  try { return parseJson(readFileSync(join(dosar, 'config.json'), 'utf8'))?.setari?.legal?.vreme === 'met-norway' ? 'met-norway' : 'open-meteo'; } catch { return 'open-meteo'; }
}

/** Localitatea salvată a utilizatorului (Setări › General), pentru vreme când nu spune unde; '' dacă nu e pusă. Doar orașul, fără coordonate. */
export function locatiaSalvata(dosar = PRIVAT) {
  try { return String(parseJson(readFileSync(join(dosar, 'config.json'), 'utf8'))?.setari?.locatie?.oras ?? '').trim(); } catch { return ''; }
}

/** @param {{cere?: Function, dosar?: string}} o `cere` e fetch-ul (altul doar la teste) */
export function creeazaMet({ cere = globalThis.fetch, dosar = PRIVAT } = {}) {
  const ia = async (u) => { const r = await cere(u, { headers: { 'user-agent': AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(`${new URL(u).hostname} a răspuns ${r.status}`); return r.json(); };
  const fLocuri = join(dosar, 'vreme-locuri.json');
  const locuri = () => { try { return parseJson(readFileSync(fLocuri, 'utf8')); } catch { return {}; } };
  /** Localitatea: o singură cerere la Nominatim pe nume, apoi din fișier (politica Nominatim: puține cereri, cu identificare). */
  async function gaseste(loc) {
    const cheie = String(loc).trim().toLowerCase(), tinut = locuri()[cheie]; if (tinut) return tinut;
    const url = (tara) => `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ro${tara ? '&countrycodes=ro' : ''}&q=${encodeURIComponent(loc)}`;
    const g = (await ia(url(true)))[0] ?? (await ia(url(false)))[0]; if (!g) return null;
    const p = { nume: String(g.name || g.display_name || loc).slice(0, 80), unde: String(g.display_name ?? '').split(',').slice(1, 3).join(',').trim(), lat: Math.round(Number(g.lat) * 1e4) / 1e4, lon: Math.round(Number(g.lon) * 1e4) / 1e4 };
    try { const o = locuri(); o[cheie] = p; mkdirSync(dosar, { recursive: true }); writeFileSync(fLocuri + '.nou', JSON.stringify(o)); renameSync(fLocuri + '.nou', fLocuri); } catch {}
    return p;
  }
  const serie = async (p) => (await ia(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${p.lat}&lon=${p.lon}`)).properties?.timeseries ?? [];
  const pe = (x) => x?.data?.instant?.details ?? {}, n = (x) => (Number.isFinite(x) ? Math.round(x) : null);

  /** Același tabel ca la Open-Meteo, pentru agentul Vreme. */
  async function prognoza(loc, zile = 2, acum = Date.now()) {
    const p = await gaseste(loc); if (!p) return `Nu am găsit locul „${loc}”.`;
    const pana = acum + Math.max(1, Math.min(7, zile)) * 864e5, linii = [`${p.nume}${p.unde ? ', ' + p.unde : ''}. Ora locală | temp °C | ploaie mm/oră | ploaie % | nori % | vânt kn | rafale kn | vântul vine din`];
    let zi = '';
    for (const x of await serie(p)) {
      const t = new Date(x.time); if (t.getTime() > pana || t.getTime() < acum - 3600e3) continue;
      const ora = t.getHours(); if (ora < 6 || ora % 3) continue;
      const z = t.toLocaleDateString('sv-SE'); if (z !== zi) { zi = z; linii.push(z); }
      const d = pe(x), urm = x.data?.next_1_hours?.details ?? x.data?.next_6_hours?.details ?? {};
      linii.push(`${String(ora).padStart(2, '0')}:00 | ${n(d.air_temperature)} | ${urm.precipitation_amount ?? ''} | ${urm.probability_of_precipitation ?? ''} | ${n(d.cloud_area_fraction)} | ${n(d.wind_speed * KN)} | ${n(d.wind_speed_of_gust * KN) ?? ''} | ${Number.isFinite(d.wind_from_direction) ? VANT[Math.round(d.wind_from_direction / 45) % 8] : ''}`);
    }
    linii.push(`Sursa: ${ATRIBUIRE['met-norway']}.`);
    return linii.join('\n');
  }
  /** Vremea de acum, în forma HUD-ului (interfata.mjs). */
  async function acum(loc, acumMs = Date.now()) {
    const p = await gaseste(loc); if (!p) return null;
    const s = await serie(p), azi = new Date(acumMs).toLocaleDateString('sv-SE'), deAzi = s.filter((x) => new Date(x.time).toLocaleDateString('sv-SE') === azi);
    const c = s.find((x) => new Date(x.time).getTime() >= acumMs - 3600e3) ?? s[0]; if (!c) return null;
    const d = pe(c), temp = deAzi.map((x) => pe(x).air_temperature).filter(Number.isFinite), prob = deAzi.map((x) => x.data?.next_1_hours?.details?.probability_of_precipitation).filter(Number.isFinite);
    return { loc: String(loc).slice(0, 60), acum: n(d.air_temperature), min: temp.length ? n(Math.min(...temp)) : null, max: temp.length ? n(Math.max(...temp)) : null, ploaie: prob.length ? n(Math.max(...prob)) : null, vant: n(d.wind_speed * KN), din: Number.isFinite(d.wind_from_direction) ? VANT[Math.round(d.wind_from_direction / 45) % 8] : '', nori: n(d.cloud_area_fraction), sursa: 'met-norway' };
  }
  return { gaseste, prognoza, acum };
}
export const met = creeazaMet();

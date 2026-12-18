// Spațiul pe discuri, în timp real: cât e liber pe fiecare, avertizare sub prag, câte ore de filmare mai încap și ce dosare vechi și mari s-ar putea muta.
// Doar citește și propune. Nu șterge și nu mută nimic, niciodată: mutarea o face omul.
import { ceasActiv } from './module.mjs';
import { readFileSync, renameSync, statfsSync, writeFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { PRIVAT } from './config.mjs';
import { setariMedia } from './media-setari.mjs';

import { parseJson } from './json-sigur.mjs';
const GB = 1073741824, F_SCAN = join(PRIVAT, 'disc-propuneri.json'), F_NIVEL = join(PRIVAT, 'disc-nivel.json');
const SISTEM = () => parse(process.env.SystemRoot || 'C:\\Windows').root.slice(0, 2).toUpperCase();

/* ---------- Cât e liber ---------- */
/** Discurile calculatorului: [{ disc: 'C:', total, liber }], în octeți. Cele fără disc în ele (cititor gol, rețea căzută) lipsesc. */
export function discuri({ litere = 'CDEFGHIJKLMNOPQRSTUVWXYZ', statfs = statfsSync } = {}) {
  const r = [];
  for (const l of litere) { try { const s = statfs(l + ':\\'); if (s.blocks > 0) r.push({ disc: l + ':', total: s.blocks * s.bsize, liber: s.bavail * s.bsize }); } catch {} }
  return r;
}
/** Pragul unui disc, în octeți: cel scris pentru el în GB, altfel procentul din mărimea lui. */
export const prag = (d, s) => (s.praguri?.[d.disc] ? s.praguri[d.disc] * GB : d.total * s.pragProcent / 100);
/** 'ok', 'atentie' (sub prag) sau 'critic' (sub jumătate din prag). */
export const nivel = (d, s) => { const p = prag(d, s); return d.liber < p / 2 ? 'critic' : d.liber < p ? 'atentie' : 'ok'; };
/** Câte ore de filmare încap în `liber` octeți, la `mbps` megabiți pe secundă. */
export const oreFilmare = (liber, mbps) => (mbps > 0 ? Math.floor((liber * 8 / (mbps * 1e6) / 3600) * 10) / 10 : 0);
/** Discul pe care se filmează: cel ales; altfel cel mai mare în afara celui cu Windows; altfel singurul. */
export function principal(lista, s, sistem = SISTEM()) {
  return lista.find((d) => d.disc === s.principal) ?? [...lista].filter((d) => d.disc !== sistem).sort((a, b) => b.total - a.total)[0] ?? lista[0] ?? null;
}
/** Starea pentru ecran: fiecare disc cu nivelul, pragul și orele de filmare; care e cel principal. */
export function stareDisc({ s = setariMedia().disc, lista = discuri() } = {}) {
  const p = principal(lista, s);
  return { la: Date.now(), bitrate: s.bitrate, principal: p?.disc ?? '', discuri: lista.map((d) => ({ ...d, prag: Math.round(prag(d, s)), nivel: nivel(d, s), ore: oreFilmare(d.liber, s.bitrate) })) };
}
const gb = (o) => (o >= 100 * GB ? Math.round(o / GB) : Math.round((o / GB) * 10) / 10).toLocaleString('ro-RO') + ' GB';
/** Ce spune Jarvis când un disc trece sub prag. */
export const textAvertizare = (d, mbps) => `Pe ${d.disc} au rămas ${gb(d.liber)} (${Math.round((d.liber / d.total) * 100)}%)${d.nivel === 'critic' ? ', foarte puțin' : ''}: ajunge pentru ~${d.ore.toLocaleString('ro-RO')} ore de filmare 4K la ${mbps} Mbps. Nu șterg și nu mut nimic singur; în Studio › Spațiu îți arăt ce s-ar putea muta.`;

/** Ce discuri s-au înrăutățit față de ultima dată (ok → atenție → critic). Întoarce discurile de anunțat și nivelurile noi de ținut minte. */
export function schimbari(vechi, stare) {
  const RANG = { ok: 0, atentie: 1, critic: 2 }, noi = {}, deAnuntat = [];
  for (const d of stare.discuri) { noi[d.disc] = d.nivel; if (RANG[d.nivel] > RANG[vechi?.[d.disc] ?? 'ok']) deAnuntat.push(d); }
  return { noi, deAnuntat };
}
const citeste = (f, altfel) => { try { return parseJson(readFileSync(f, 'utf8')); } catch { return altfel; } };
const scrie = (f, o) => { try { writeFileSync(f + '.nou', JSON.stringify(o)); renameSync(f + '.nou', f); } catch (e) { console.error(e); } };

/* ---------- Ce s-ar putea muta ---------- */
const SARITE = /^(\$|System Volume Information$|Windows$|Recovery$|PerfLogs$|Config\.Msi$|Program Files|ProgramData$|found\.\d+$)/i;
/**
 * Parcurge un disc sau un dosar, doar citind, și întoarce dosarele mari în care nimic nu s-a mai schimbat de `luni` luni.
 * Se uită două niveluri în jos: dacă un dosar de sus e vechi cu totul, apare el; altfel apar subdosarele lui vechi.
 * Întoarce { radacina, la, partial, total, propuneri: [{ cale, octeti, fisiere, recent }] }. `partial`: timpul s-a terminat, cifrele sunt „cel puțin”.
 */
export async function propuneri(radacina, { luni = 6, buget = 120_000, cate = 15, minim = GB, acum = Date.now() } = {}) {
  const pana = Date.now() + buget, limita = acum - luni * 30.44 * 864e5; let partial = false, total = 0;
  async function masoara(d, tinta) {
    let intrari; try { intrari = await readdir(d, { withFileTypes: true }); } catch { return; }
    const fisiere = [];
    for (const x of intrari) {
      if (Date.now() > pana) { partial = true; return; }
      if (x.isSymbolicLink()) continue;
      if (x.isDirectory()) await masoara(join(d, x.name), tinta); else if (x.isFile()) fisiere.push(x.name);
    }
    for (let i = 0; i < fisiere.length; i += 32) {
      if (Date.now() > pana) { partial = true; return; }
      for (const s of await Promise.all(fisiere.slice(i, i + 32).map((f) => stat(join(d, f)).catch(() => null)))) if (s) for (const t of tinta) { t.octeti += s.size; t.fisiere++; if (s.mtimeMs > t.recent) t.recent = Math.round(s.mtimeMs); }
    }
  }
  const dosare = async (d) => { try { return (await readdir(d, { withFileTypes: true })).filter((x) => x.isDirectory() && !x.isSymbolicLink() && !SARITE.test(x.name)).map((x) => join(d, x.name)); } catch { return []; } };
  const nou = (cale) => ({ cale, octeti: 0, fisiere: 0, recent: 0 }), rezultat = [];
  for (const sus of await dosare(radacina)) {
    const a = nou(sus), copii = [];
    for (const c of await dosare(sus)) { const b = nou(c); copii.push(b); await masoara(c, [a, b]); }
    // Fișierele puse direct în dosarul de sus intră doar la el.
    try { for (const x of await readdir(sus, { withFileTypes: true })) if (x.isFile()) { const s = await stat(join(sus, x.name)).catch(() => null); if (s) { a.octeti += s.size; a.fisiere++; if (s.mtimeMs > a.recent) a.recent = Math.round(s.mtimeMs); } } } catch {}
    total += a.octeti;
    const vechi = (x) => x.fisiere > 0 && x.recent < limita && x.octeti >= minim;
    if (vechi(a)) rezultat.push(a); else rezultat.push(...copii.filter(vechi));
    if (Date.now() > pana) { partial = true; break; }
  }
  return { radacina, la: acum, luni, partial, total, propuneri: rezultat.sort((x, y) => y.octeti - x.octeti).slice(0, cate) };
}
let inScan = null;
/** Ultima căutare făcută, pentru ecran; `inLucru` cât rulează una. */
export const ultimelePropuneri = () => ({ ...(citeste(F_SCAN, null) ?? {}), inLucru: !!inScan });
/** Pornește căutarea pe un disc (doar unul o dată) și o ține minte. `laSfarsit(r)` e chemat când e gata. */
export function cautaPropuneri(disc, { laSfarsit = () => {}, optiuni = {} } = {}) {
  if (inScan) return inScan;
  const s = setariMedia().disc, d = String(disc || principal(discuri(), s)?.disc || '').toUpperCase(); if (!/^[A-Z]:$/.test(d)) throw new Error('Nu am găsit discul.');
  inScan = propuneri(d + '\\', { luni: s.luni, ...optiuni }).then((r) => { const o = { ...r, disc: d }; scrie(F_SCAN, o); return o; }).finally(() => { inScan = null; });
  inScan.then(laSfarsit, (e) => { console.error(e); laSfarsit(null); });
  return inScan;
}

/* ---------- Ceasul ---------- */
/** O dată pe minut: starea ajunge pe ecrane când se schimbă vizibil, iar un disc care trece sub prag e anunțat o singură dată. */
export function pornesteDisc({ semnaleaza, anunta, interval = 60_000 }) {
  let ultima = '';
  const tura = () => {
    const s = setariMedia().disc; if (!s.pornit || !ceasActiv('spatiu')) return;
    const st = stareDisc({ s }), cheie = st.discuri.map((d) => `${d.disc}${d.nivel}${Math.round(d.liber / GB)}`).join('|');
    if (cheie !== ultima) { ultima = cheie; semnaleaza({ tip: 'media', ce: 'disc', disc: st }); }
    const { noi, deAnuntat } = schimbari(citeste(F_NIVEL, {}), st);
    if (JSON.stringify(noi) !== JSON.stringify(citeste(F_NIVEL, {}))) scrie(F_NIVEL, noi);
    for (const d of deAnuntat) anunta(textAvertizare(d, s.bitrate), { panou: 'media-disc' });
  };
  const ceas = setInterval(tura, interval); ceas.unref(); setTimeout(tura, 20_000).unref();
  return { acum: tura, opreste: () => clearInterval(ceas) };
}

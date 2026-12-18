// Modul filmare: pentru filmările din calendar (aceeași sursă ca la „Nu deranja”), Jarvis pregătește ziua.
// Cu o seară înainte amintește de baterii și carduri și spune cât loc e pe disc; dimineața dă vremea de la locul filmării și lista de echipament. În timpul filmării, „Nu deranja” pornește singur (liniste.mjs).
import { ceasActiv } from './module.mjs';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { vremePeScurt } from './brief.mjs';
import { PRIVAT } from './config.mjs';
import { setariMedia } from './media-setari.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'filmare.json'), ORA = 3600e3, ZI = 864e5;
const curat = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const citeste = () => { try { const o = parseJson(readFileSync(FISIER, 'utf8')); return { trimise: {}, bife: {}, vreme: {}, ...o }; } catch { return { trimise: {}, bife: {}, vreme: {} }; } };
const scrie = (o) => { try { writeFileSync(FISIER + '.nou', JSON.stringify(o)); renameSync(FISIER + '.nou', FISIER); } catch (e) { console.error(e); } };

/* ---------- Filmările din calendar ---------- */
/** Cheia unei filmări: aceeași cât timp nu i se schimbă ora sau titlul. */
export const cheieFilmare = (e) => `${e.de}-${createHash('sha1').update(String(e.titlu)).digest('hex').slice(0, 8)}`;
/** Filmările care urmează sau sunt în curs, în ordine: evenimentele al căror titlu sau categorie conține unul din cuvinte. */
export function filmariViitoare(evenimente, cuvinte, acum = Date.now(), zile = 30) {
  const c = String(cuvinte ?? '').split(',').map((x) => curat(x).trim()).filter(Boolean);
  return evenimente.filter((e) => e.pana > acum && e.de < acum + zile * ZI && c.some((k) => curat(e.titlu + ' ' + (e.categorii ?? '')).includes(k))).sort((a, b) => a.de - b.de).map((e) => ({ ...e, cheie: cheieFilmare(e) }));
}
const laOra = (zi, hhmm) => { const [h, m] = hhmm.split(':').map(Number), d = new Date(zi); d.setHours(h, m, 0, 0); return d.getTime(); };
/** Când se trimit cele două mesaje: seara dinainte și dimineața filmării (cu cel puțin două ore înainte de început, dacă filmarea e devreme). */
export function momente(e, s) {
  const dimineata = e.ziIntreaga ? laOra(e.de, s.dimineata) : Math.min(laOra(e.de, s.dimineata), e.de - 2 * ORA);
  return { seara: laOra(e.de - ZI, s.seara), dimineata };
}
/**
 * Ce mesaj e de trimis acum pentru o filmare: 'seara', 'dimineata' sau null. Fiecare o singură dată.
 * Seara doar în seara aceea (până la miezul nopții); dimineața de la ora ei până la sfârșitul filmării, ca un calculator pornit mai târziu să o mai spună.
 */
export function deTrimis(e, s, trimise = {}, acum = Date.now()) {
  const m = momente(e, s), t = trimise[e.cheie ?? cheieFilmare(e)] ?? {};
  if (!t.dimineata && acum >= m.dimineata && acum < e.pana) return 'dimineata';
  if (!t.seara && !t.dimineata && acum >= m.seara && acum < Math.min(m.dimineata, laOra(e.de - ZI, '23:59') + 60_000)) return 'seara';
  return null;
}

/* ---------- Vremea de la locul filmării ---------- */
/** Din adresa evenimentului, numele de încercat la prognoză: bucățile fără cifre, de la sfârșit spre început, apoi locul implicit. */
export function locuriDeIncercat(loc, implicit = '') {
  const parti = String(loc ?? '').split(/[,;\n]/).map((x) => x.trim()).filter((x) => x.length >= 3 && !/\d/.test(x) && !/^(rom[aâ]nia|romania|jud(e[tț]ul)?\.? .*)$/i.test(x));
  return [...new Set([...parti.reverse(), String(implicit ?? '').trim()].filter(Boolean))].slice(0, 4);
}
/** Din tabelul uneltei prognoza, doar ziua cerută („2026-12-18”): { loc, text, filmare, soare } sau null. */
export function vremeInZiua(tabel, zi) {
  const linii = String(tabel ?? '').split('\n'), i = linii.findIndex((l) => l.startsWith(zi + ',')); if (i < 1) return null;
  let j = i + 1; while (j < linii.length && !/^\d{4}-\d\d-\d\d,/.test(linii[j])) j++;
  const v = vremePeScurt([linii[0], ...linii.slice(i, j)].join('\n')); if (!v) return null;
  const soare = linii[i].match(/răsărit (\d\d:\d\d), apus (\d\d:\d\d)/);
  return { ...v, soare: soare ? { rasarit: soare[1], apus: soare[2] } : null };
}
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');
/** Vremea pentru o filmare, de la unealta prognoza (`vreme(loc, zile)` → tabel). Null dacă e prea departe sau locul nu e găsit. */
export async function vremeFilmare(e, { vreme, implicit = '', acum = Date.now() }) {
  const zile = Math.round((laOra(e.de, '12:00') - laOra(acum, '12:00')) / ZI) + 1; if (!vreme || zile < 1 || zile > 7) return null;
  for (const loc of locuriDeIncercat(e.loc, implicit)) { try { const v = vremeInZiua(await vreme(loc, zile), ziua(e.de)); if (v) return v; } catch {} }
  return null;
}

/* ---------- Mesajele ---------- */
const oraText = (e) => (e.ziIntreaga ? 'toată ziua' : 'de la ' + new Date(e.de).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }));
const lucruri = (lista) => lista.filter((x) => !x.startsWith('#')).length;
/** Seara dinainte: bateriile, cardurile și cât loc e pe discul pe care se filmează. `disc`: { disc, liber, ore, nivel } sau null. */
export function textSeara(e, { disc = null, bitrate = 100 } = {}) {
  const loc = disc ? ` Pe ${disc.disc} ai loc pentru ~${disc.ore.toLocaleString('ro-RO')} ore de filmare 4K la ${bitrate} Mbps${disc.nivel !== 'ok' ? ', puțin: eliberează spațiu înainte' : ''}.` : '';
  return `Mâine ai filmare: „${e.titlu}”, ${oraText(e)}${e.loc ? ', ' + e.loc : ''}. Pune bateriile la încărcat și golește cardurile.${loc} Lista de echipament e în Studio › Filmare.`;
}
/** Dimineața: vremea de la locul filmării, lumina și lista. */
export function textDimineata(e, { vreme = null, lista = [] } = {}) {
  const v = vreme ? ` ${vreme.text} ${vreme.filmare}${vreme.soare ? ` Răsărit ${vreme.soare.rasarit}, apus ${vreme.soare.apus}.` : ''}` : ' Nu am putut afla vremea pentru locul filmării.';
  return `Azi ai filmare: „${e.titlu}”, ${oraText(e)}${e.loc ? ', ' + e.loc : ''}.${v} Lista de echipament are ${lucruri(lista)} lucruri de bifat, în Studio › Filmare. Cât ține filmarea, „Nu deranja” pornește singur.`;
}

/* ---------- Lista de echipament ---------- */
/** Bifează sau debifează un rând din lista unei filmări. Întoarce rândurile bifate. */
export function bifeaza(cheie, i, v) {
  const o = citeste(), n = setariMedia().filmare.lista.length; if (!/^\d+-[0-9a-f]{8}$/.test(String(cheie)) || !Number.isInteger(i) || i < 0 || i >= n) throw new Error('Rândul acesta nu mai e în listă.');
  const b = new Set(o.bife[cheie] ?? []); if (v === true) b.add(i); else b.delete(i);
  o.bife[cheie] = [...b].sort((x, y) => x - y); scrie(o); return o.bife[cheie];
}
/** Lista s-a schimbat: bifele vechi nu se mai potrivesc cu rândurile, deci se șterg. */
export const uitaBifele = () => { const o = citeste(); o.bife = {}; scrie(o); };

/* ---------- Starea pentru ecran și ceasul ---------- */
/**
 * `calendar()` → { ev, cuvinte, are } (din liniste.mjs). Întoarce filmarea următoare cu vremea ținută minte și bifele ei, plus următoarele câteva.
 */
export function stareFilmare({ calendar, acum = Date.now(), s = setariMedia().filmare }) {
  const c = calendar(), o = citeste(), l = c.are ? filmariViitoare(c.ev, c.cuvinte, acum) : [], u = l[0] ?? null;
  return { pornit: s.pornit, areCalendar: !!c.are, eroare: c.eroare ?? '', lista: s.lista, seara: s.seara, dimineata: s.dimineata, loc: s.loc,
    urmatoarea: u ? { ...u, inCurs: u.de <= acum, bife: o.bife[u.cheie] ?? [], vreme: o.vreme[u.cheie] ?? null, momente: momente(u, s) } : null, altele: l.slice(1, 5).map(({ cheie, titlu, de, pana, loc, ziIntreaga }) => ({ cheie, titlu, de, pana, loc, ziIntreaga })) };
}
/**
 * Un pas al ceasului: trimite ce e de trimis pentru filmările apropiate. `deps`: calendar(), vreme(loc, zile), disc() → { disc, liber, ore, nivel } sau null, anunta(text, extra), bitrate.
 * Întoarce mesajele trimise: [{ fel, cheie, text }].
 */
export async function pas({ calendar, vreme = null, disc = () => null, anunta = () => {}, acum = Date.now(), s = setariMedia() } = {}) {
  const f = s.filmare, r = []; if (!f.pornit) return r;
  const c = calendar(); if (!c.are) return r;
  const o = citeste(); let schimbat = false;
  for (const e of filmariViitoare(c.ev, c.cuvinte, acum, 3)) {
    const fel = deTrimis(e, f, o.trimise, acum); if (!fel) continue;
    let text;
    if (fel === 'seara') text = textSeara(e, { disc: disc(), bitrate: s.disc.bitrate });
    else { const v = await vremeFilmare(e, { vreme, implicit: f.loc, acum }); if (v) o.vreme[e.cheie] = { la: acum, ...v }; text = textDimineata(e, { vreme: v, lista: f.lista }); }
    o.trimise[e.cheie] = { ...(o.trimise[e.cheie] ?? {}), [fel]: new Date(acum).toISOString() }; schimbat = true;
    anunta(text, { panou: 'media-filmare' }); r.push({ fel, cheie: e.cheie, text });
  }
  // Filmările trecute de mult nu mai au de ce să fie ținute minte.
  for (const k of new Set([...Object.keys(o.trimise), ...Object.keys(o.bife), ...Object.keys(o.vreme)])) if (Number(k.split('-')[0]) < acum - 14 * ZI) { delete o.trimise[k]; delete o.bife[k]; delete o.vreme[k]; schimbat = true; }
  if (schimbat) scrie(o);
  return r;
}
/** Vremea filmării următoare, cerută de pe ecran: o află acum și o ține minte. */
export async function improspateazaVremea({ calendar, vreme, acum = Date.now(), s = setariMedia().filmare }) {
  const u = stareFilmare({ calendar, acum, s }).urmatoarea; if (!u) return null;
  const v = await vremeFilmare(u, { vreme, implicit: s.loc, acum }), o = citeste();
  if (v) { o.vreme[u.cheie] = { la: acum, ...v }; scrie(o); }
  return v;
}
export function pornesteFilmare(deps, { interval = 5 * 60_000 } = {}) {
  const tura = () => (ceasActiv('filmare') ? pas(deps).catch((e) => console.error(e)) : Promise.resolve());
  const ceas = setInterval(tura, interval); ceas.unref(); setTimeout(tura, 45_000).unref();
  return { acum: tura, opreste: () => clearInterval(ceas) };
}

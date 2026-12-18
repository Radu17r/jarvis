// Setările pentru „Teren”: paznicul cardurilor, notele de filmare, orele pe proiect, vremea pentru cadre și vânt, modul cască.
// Stau în teren.json, în folderul de date al lui Jarvis, separat de setările comune: au căi de pe calculator și liste ale omului.
import { readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join, resolve } from 'node:path';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'teren.json');
// Aplicațiile în care se lucrează la un proiect (după numele procesului sau al aplicației din colector). Le schimbă omul.
export const APLICATII_LUCRU = 'premiere|after ?effects|afterfx|lightroom|photoshop|resolve|davinci|blender|audition|illustrator|media ?encoder|capcut|final cut';
export const CONDITII = ['ceata', 'oglinda', 'apus', 'zapada', 'senin-noapte', 'furtuna'];
export const DIRECTII = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
export const FELURI_LOC = ['vant', 'pescuit'];
export const IMPLICITE_TEREN = {
  // `destinatie`: dosarul în care se face câte un dosar nou pentru fiecare card; `faraCopie`: discurile despre care omul spune că nu au a doua copie.
  card: { pornit: true, intreaba: true, destinatie: '', faraCopie: [], areCopie: [], sanatate: true },
  // `decalajSec`: cu cât e ceasul camerei înaintea ceasului real (negativ: în urmă); `fereastraMin`: o notă spusă între duble merge la clipul dinainte, dacă s-a terminat de cel mult atâtea minute.
  note: { decalajSec: 0, fereastraMin: 10 },
  ore: { aplicatii: APLICATII_LUCRU },
  // `sursa`: de unde vine prognoza („open-meteo” sau „unealta” = unealta prognoza a lui Jarvis, cu mai puține date); `ora`: verificarea de seară.
  vreme: { pornit: true, sursa: 'open-meteo', ora: '19:00', locuri: [], cadre: [] },
  // Modul cască / mașină: răspunsuri scurte, anunțurile citite cu voce, acordurile care nu trimit, nu șterg și nu plătesc primesc „da” sau „nu” cu vocea.
  casca: { pornit: false, scurt: true, anunturi: true, acordVoce: true },
};

const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const citeste = () => { try { const o = parseJson(readFileSync(FISIER, 'utf8')); return eObiect(o) ? o : {}; } catch { return {}; } };
/** Setările de acum, completate cu valorile implicite. */
export function setariTeren() {
  const f = citeste(), r = {};
  for (const [k, v] of Object.entries(IMPLICITE_TEREN)) r[k] = { ...structuredClone(v), ...(eObiect(f[k]) ? Object.fromEntries(Object.entries(f[k]).filter(([c]) => c in v)) : {}) };
  return r;
}

const curat = (v, n = 80) => String(v ?? '').replace(/[\r\n\t<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };
const numar = (v, min, max, nume) => { const n = Number(v); if (v === '' || v == null || !Number.isFinite(n) || n < min || n > max) throw new Error(`${nume} trebuie să fie între ${min} și ${max}.`); return Math.round(n * 100) / 100; };
const ora = (v, nume) => { const t = String(v ?? '').trim(); if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`${nume}: scrie ora ca 19:00.`); return t.padStart(5, '0'); };
export const litera = (v) => { const m = String(v ?? '').trim().toUpperCase().match(/^([A-Z]):?\\?$/); if (!m) throw new Error('Discul se scrie ca o literă, de exemplu D:.'); return m[1] + ':'; };
/** Un dosar care există, dat cu calea completă. */
export function dosarExistent(cale, nume = 'Dosarul') {
  const brut = String(cale ?? '').trim().replace(/^"|"$/g, ''); if (!brut || !isAbsolute(brut)) throw new Error(`${nume}: scrie calea completă, de exemplu D:\\Filmari.`);
  const c = resolve(brut); let e = false; try { e = statSync(c).isDirectory(); } catch {} if (!e) throw new Error(`${nume}: nu găsesc dosarul acesta.`);
  return c;
}

/** Un loc urmărit: pentru vânt (prag de vânt, rafale, direcții, ore) sau pentru pescuit (doar pentru jurnal). */
export function verificaLoc(o, vechi = null) {
  if (!eObiect(o)) throw new Error('Locul nu e bun.');
  const nume = curat(o.nume ?? vechi?.nume, 60), loc = curat(o.loc ?? vechi?.loc ?? nume, 80); if (!nume || !loc) throw new Error('Scrie numele locului și localitatea pentru prognoză.');
  const fel = o.fel ?? vechi?.fel ?? 'vant'; if (!FELURI_LOC.includes(fel)) throw new Error('Felul locului: vânt sau pescuit.');
  const minKn = numar(o.minKn ?? vechi?.minKn ?? 14, 0, 80, 'Vântul minim'), maxKn = numar(o.maxKn ?? vechi?.maxKn ?? 28, 1, 90, 'Vântul maxim'), rafaleMax = numar(o.rafaleMax ?? vechi?.rafaleMax ?? 35, 1, 120, 'Rafalele');
  if (maxKn < minKn) throw new Error('Vântul maxim trebuie să fie peste cel minim.');
  const directii = [...new Set((Array.isArray(o.directii) ? o.directii : String(o.directii ?? (vechi?.directii ?? []).join(',')).split(/[\s,;]+/)).map((d) => String(d).trim().toUpperCase().replace(/^W$/, 'V').replace(/^NW$/, 'NV').replace(/^SW$/, 'SV')).filter(Boolean))];
  const rea = directii.find((d) => !DIRECTII.includes(d)); if (rea) throw new Error(`Direcția „${rea.slice(0, 4)}” nu e una din ${DIRECTII.join(', ')}.`);
  const deLa = numar(o.deLa ?? vechi?.deLa ?? 9, 0, 23, 'Ora de început'), panaLa = numar(o.panaLa ?? vechi?.panaLa ?? 19, 1, 24, 'Ora de sfârșit'); if (panaLa <= deLa) throw new Error('Ora de sfârșit trebuie să fie după cea de început.');
  return { id: vechi?.id ?? randomUUID(), nume, loc, fel, minKn, maxKn, rafaleMax, directii, deLa: Math.round(deLa), panaLa: Math.round(panaLa) };
}
/** Un cadru dorit, care cere o vreme anume într-un loc: ceață, lac oglindă, apus cu nori, zăpadă, cer senin noaptea, furtună. */
export function verificaCadru(o, vechi = null) {
  if (!eObiect(o)) throw new Error('Cadrul nu e bun.');
  const nume = curat(o.nume ?? vechi?.nume, 80), loc = curat(o.loc ?? vechi?.loc, 80); if (!nume || !loc) throw new Error('Scrie cadrul și localitatea pentru prognoză.');
  const conditie = o.conditie ?? vechi?.conditie; if (!CONDITII.includes(conditie)) throw new Error('Alege o condiție: ceață, lac oglindă, apus cu nori, zăpadă, cer senin noaptea sau furtună.');
  return { id: vechi?.id ?? randomUUID(), nume, loc, conditie, facut: o.facut === undefined ? vechi?.facut === true : o.facut === true };
}

/** Verifică o schimbare parțială și întoarce setările noi, întregi. Aruncă o eroare cu mesaj pentru om. */
export function verificaTeren(o, acum = setariTeren()) {
  if (!eObiect(o)) throw new Error('Nu am primit nicio setare.');
  const n = structuredClone(acum);
  for (const [k, v] of Object.entries(o)) {
    if (!(k in IMPLICITE_TEREN) || !eObiect(v)) throw new Error(`Setare necunoscută: ${String(k).slice(0, 40)}.`);
    for (const c of Object.keys(v)) if (!(c in IMPLICITE_TEREN[k])) throw new Error(`Setare necunoscută: ${String(c).slice(0, 40)}.`);
    if (k === 'card') {
      for (const b of ['pornit', 'intreaba', 'sanatate']) if (v[b] !== undefined) n.card[b] = bool(v[b], b);
      if (v.destinatie !== undefined) n.card.destinatie = String(v.destinatie ?? '').trim() ? dosarExistent(v.destinatie, 'Destinația') : '';
      for (const l of ['faraCopie', 'areCopie']) if (v[l] !== undefined) { if (!Array.isArray(v[l]) || v[l].length > 26) throw new Error('Lista de discuri nu e bună.'); n.card[l] = [...new Set(v[l].map(litera))].sort(); }
      // Un disc e într-o singură listă: cea din ultima schimbare câștigă.
      if (v.faraCopie !== undefined) n.card.areCopie = n.card.areCopie.filter((d) => !n.card.faraCopie.includes(d)); else if (v.areCopie !== undefined) n.card.faraCopie = n.card.faraCopie.filter((d) => !n.card.areCopie.includes(d));
    } else if (k === 'note') {
      if (v.decalajSec !== undefined) n.note.decalajSec = Math.round(numar(v.decalajSec, -86400 * 2, 86400 * 2, 'Decalajul ceasului camerei'));
      if (v.fereastraMin !== undefined) n.note.fereastraMin = numar(v.fereastraMin, 0, 120, 'Fereastra dintre duble');
    } else if (k === 'ore') {
      if (v.aplicatii !== undefined) { const t = String(v.aplicatii ?? '').trim().slice(0, 400) || APLICATII_LUCRU; try { new RegExp(t, 'i'); } catch { throw new Error('Lista de aplicații: scrie numele despărțite prin |.'); } n.ore.aplicatii = t; }
    } else if (k === 'vreme') {
      if (v.pornit !== undefined) n.vreme.pornit = bool(v.pornit, 'Vânătorul de vreme');
      if (v.sursa !== undefined) { if (!['open-meteo', 'unealta'].includes(v.sursa)) throw new Error('Sursa prognozei: open-meteo sau unealta.'); n.vreme.sursa = v.sursa; }
      if (v.ora !== undefined) n.vreme.ora = ora(v.ora, 'Ora verificării');
      if (v.locuri !== undefined) { if (!Array.isArray(v.locuri) || v.locuri.length > 20) throw new Error('Cel mult 20 de locuri.'); n.vreme.locuri = v.locuri.map((x) => verificaLoc(x, acum.vreme.locuri.find((y) => y.id === x?.id) ?? null)); }
      if (v.cadre !== undefined) { if (!Array.isArray(v.cadre) || v.cadre.length > 40) throw new Error('Cel mult 40 de cadre dorite.'); n.vreme.cadre = v.cadre.map((x) => verificaCadru(x, acum.vreme.cadre.find((y) => y.id === x?.id) ?? null)); }
    } else if (k === 'casca') {
      for (const b of ['pornit', 'scurt', 'anunturi', 'acordVoce']) if (v[b] !== undefined) n.casca[b] = bool(v[b], b);
    }
  }
  return n;
}
/** Verifică, scrie și întoarce setările noi. */
export function puneSetariTeren(o) {
  const n = verificaTeren(o); writeFileSync(FISIER + '.nou', JSON.stringify(n, null, 1)); renameSync(FISIER + '.nou', FISIER); return setariTeren();
}
/**
 * Pentru creier: modul cască, doar pe cererea spusă de pe telefonul cu căștile (`activ`, hotărât în creier.mjs). Gol altfel.
 * Scurtează doar partea citită cu voce (primul paragraf); linkurile și sursele rămân în răspunsul scris.
 */
export function indiciuCasca({ activ = false } = {}) {
  const c = setariTeren().casca; if (!activ || !c.pornit || !c.scurt) return '';
  return '\n\nModul cască e pornit pe telefonul de pe care vorbește: e pe drum sau cu mâinile ocupate. Doar primul paragraf se citește cu voce: acolo răspunzi în cel mult două propoziții scurte, fără liste și fără adrese de internet. Linkurile și sursele le pui oricum, după un rând gol: rămân scrise pe ecran, nu se citesc. Nu îi ceri să citească sau să apese ceva acum; dacă e nevoie de ecran, spui că rămâne pentru mai târziu.';
}
export const _test = { FISIER };

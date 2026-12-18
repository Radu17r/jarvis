// Anunțurile din proprie inițiativă așteaptă o pauză naturală. Orice vrea Jarvis să spună nechemat trece pe aici, cu un grad:
//   urgent  pleacă pe loc (acorduri, un export eșuat, o factură de azi)
//   azi     așteaptă să nu scrii, să nu vorbești, să nu fii într-un apel sau o prezentare și să nu fie „Nu deranja”
//   cand    la fel, dar se strâng și pleacă împreună, într-un singur anunț, din când în când
// Cercetarea spune că aceeași sugestie e primită de circa trei ori mai bine la momentul potrivit; ChatGPT Pulse arată ce pățește inițiativa fără frână.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { parseJson } from './json-sigur.mjs';
export const GRADE = ['urgent', 'azi', 'cand'];
// Aplicațiile în care omul e de obicei într-un apel sau prezintă (numele procesului, fără .exe).
export const APELURI = new Set(['teams', 'ms-teams', 'msteams', 'zoom', 'webex', 'ciscowebexstart', 'skype', 'discord', 'slack', 'whatsapp', 'signal', 'telegram', 'facetime']);
export const PREZENTARI = new Set(['powerpnt', 'obs64', 'obs32', 'obs']);
const PAUZA_MIN = 3_000, MAX = 60, TINE = 24 * 3_600_000;

/** Gradul unui anunț după ce spune cine îl trimite: `prioritate` explicit sau `urgent: true`; altfel „azi”. */
export const gradul = (extra = {}) => (GRADE.includes(extra?.prioritate) ? extra.prioritate : extra?.urgent === true ? 'urgent' : 'azi');

/** De ce nu e acum o pauză naturală, sau null dacă e. `activ`: ce a spus pagina (scrie, vorbește, ascultă) și când. */
export function motivOcupat({ acum = Date.now(), activ = null, lucreaza = 0, liniste = false, aplicatie = '' } = {}) {
  if (liniste) return 'liniste';
  if (activ && acum - activ.la < (activ.ce === 'scrie' ? 8_000 : 15_000)) return activ.ce === 'scrie' ? 'scrie' : 'vorbeste';
  if (lucreaza > 0) return 'lucreaza';
  const a = String(aplicatie ?? '').toLowerCase().replace(/\.exe$/, '');
  if (APELURI.has(a)) return 'apel';
  if (PREZENTARI.has(a)) return 'prezentare';
  return null;
}

/**
 * Poarta anunțurilor. `publica(text, extra, id)` le arată pe toate ecranele; `ocupat()` întoarce motivul sau null; `pornit()` spune dacă poarta e pornită din Setări;
 * `rar()` câte minute între două loturi „cand” (după inițiativă).
 */
export function creeazaPoarta({ publica, ocupat = () => null, pornit = () => true, rar = () => 30, acum = () => Date.now(), renuntat = () => false }) {
  let coada = [], ultimLot = 0, liberDe = 0;
  const trece = (text, extra = {}) => {
    const id = randomUUID(), g = gradul(extra);
    // Felurile de anunț la care omul a renunțat nu mai trec; cele urgente trec oricum.
    if (g !== 'urgent' && renuntat(felAnunt(extra))) return null;
    if (g === 'urgent' || !pornit() || (!ocupat() && g === 'azi' && acum() - liberDe >= PAUZA_MIN && !coada.length)) { publica(text, extra, id); return id; }
    coada.push({ id, text: String(text).slice(0, 2000), extra, grad: g, la: acum() }); if (coada.length > MAX) coada.splice(0, coada.length - MAX);
    return id;
  };
  /** Verificarea de la ceas și de după fiecare schimbare: dacă e pauză, pleacă ce aștepta. Întoarce câte anunțuri au plecat. */
  const pas = (fortat = false) => {
    const t = acum(); coada = coada.filter((x) => t - x.la < TINE);
    if (!coada.length) return 0;
    const m = ocupat(); if (m && !fortat) { liberDe = t; return 0; }
    if (!fortat && t - liberDe < PAUZA_MIN) return 0; // pauza abia a început: mai așteaptă puțin, ca să nu sară peste el
    const azi = coada.filter((x) => x.grad !== 'cand'), mici = coada.filter((x) => x.grad === 'cand');
    let n = 0;
    for (const x of azi) { publica(x.text, { ...x.extra, amanat: true }, x.id); n++; }
    const deLot = mici.length && (fortat || mici.length >= 5 || t - ultimLot >= rar() * 60_000);
    if (deLot) {
      if (mici.length === 1) publica(mici[0].text, { ...mici[0].extra, amanat: true }, mici[0].id);
      else publica(`Între timp, ${mici.length} lucruri mici:\n` + mici.map((x) => '• ' + x.text.replace(/\s+/g, ' ').slice(0, 300)).join('\n'), { prioritate: 'cand', amanat: true, lot: mici.length, panou: mici.find((x) => x.extra?.panou)?.extra.panou ?? null }, mici[0].id);
      n += mici.length; ultimLot = t;
    }
    coada = deLot ? [] : mici;
    return n;
  };
  return {
    trece, pas,
    /** Pagina spune că omul s-a oprit din scris sau vorbit: pauza începe acum. */
    liber() { liberDe = Math.min(liberDe, acum() - PAUZA_MIN); },
    stare: () => ({ asteapta: coada.length, motiv: ocupat(), cand: coada.filter((x) => x.grad === 'cand').length }),
    coada: () => coada.map(({ id, text, grad, la }) => ({ id, text, grad, la })),
  };
}

/* ---------- Anunțurile respinse ---------- */
// Un anunț nechemat poate fi respins din butonul de sub el. După trei respingeri ale aceluiași fel, Jarvis întreabă o singură dată dacă să renunțe la el.
// Felul e panoul anunțului (vreme, generări, pregătit…) sau `extra.fel`; anunțurile fără fel și cele urgente nu se pot opri așa.
export const felAnunt = (extra = {}) => { const f = String(extra?.fel ?? extra?.panou ?? '').trim(); return /^[a-z0-9-]{2,40}$/.test(f) ? f : null; };
export const PRAG_RESPINS = 3;
export function creeazaRespingeri(fisier) {
  const citeste = () => { try { const o = parseJson(readFileSync(fisier, 'utf8')); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
  const scrie = (o) => { mkdirSync(dirname(fisier), { recursive: true }); writeFileSync(fisier + '.nou', JSON.stringify(o)); renameSync(fisier + '.nou', fisier); };
  return {
    /** Încă o respingere. Întoarce { numar, intreaba }: `intreaba` e true o singură dată, la a treia. */
    respinge(fel) {
      if (!felAnunt({ fel })) return { numar: 0, intreaba: false };
      const o = citeste(), x = o[fel] ?? { numar: 0, intrebat: false, renuntat: false }; x.numar++; x.ultima = new Date().toISOString();
      const intreaba = !x.intrebat && !x.renuntat && x.numar >= PRAG_RESPINS; if (intreaba) x.intrebat = true; o[fel] = x; scrie(o); return { numar: x.numar, intreaba };
    },
    renuntat: (fel) => !!fel && citeste()[fel]?.renuntat === true,
    renunta(fel) { const o = citeste(); o[fel] = { ...(o[fel] ?? { numar: 0 }), intrebat: true, renuntat: true }; scrie(o); },
    /** Pornește din nou un fel (sau toate, fără fel): numărătoarea o ia de la capăt. */
    reporneste(fel = null) { const o = citeste(); for (const k of Object.keys(o)) if (!fel || k === fel) delete o[k]; scrie(o); },
    oprite: () => Object.entries(citeste()).filter(([, x]) => x.renuntat).map(([k]) => k),
  };
}

// „Nu deranja”: pornit de mână, după un program zilnic sau, dacă e pus un calendar, cât ține o filmare din el.
// Cât e activ, paginile tac: fără sunete, fără notificări Windows și fără voce, în afară de acordurile urgente.
// Sursa calendarului (un fișier .ics sau adresa iCal secretă) e doar a calculatorului: stă în liniste.json, nu în setări, și nu ajunge pe telefon.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { PRIVAT } from './config.mjs';
import { setari } from './setari.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'liniste.json'), CUVINTE = 'filmare, filmări, filmari, shoot, shooting, sedinta foto, ședință foto';
const citeste = () => { try { return { calendar: '', cuvinte: CUVINTE, ...parseJson(readFileSync(FISIER, 'utf8')) }; } catch { return { calendar: '', cuvinte: CUVINTE }; } };
const curat = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- Calendarul (iCalendar, RFC 5545: doar ce trebuie aici) ---------- */
/** „20261217T100000Z”, „20261217T100000” (ora locală sau cu TZID, luată ca locală), „20261217” (toată ziua). */
function data(v) {
  const m = String(v ?? '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/); if (!m) return null;
  const [, a, l, z, o = '00', mi = '00', s = '00', utc] = m;
  return utc ? Date.UTC(+a, l - 1, +z, +o, +mi, +s) : new Date(+a, l - 1, +z, +o, +mi, +s).getTime();
}
/** Evenimentele dintr-un text .ics: { titlu, categorii, de, pana }. Evenimentele care se repetă (RRULE) se iau doar la prima apariție. */
export function citesteIcs(text) {
  const linii = String(text ?? '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/), ev = []; let e = null;
  for (const l of linii) {
    if (l === 'BEGIN:VEVENT') e = {}; else if (l === 'END:VEVENT') { if (e?.de) ev.push({ titlu: e.titlu ?? '', categorii: e.categorii ?? '', de: e.de, pana: e.pana ?? (e.ziIntreaga ? e.de + 864e5 : e.de + 3600e3), ...(e.loc ? { loc: e.loc } : {}), ...(e.ziIntreaga ? { ziIntreaga: true } : {}) }); e = null; }
    else if (e) {
      const i = l.indexOf(':'); if (i < 0) continue; const [nume, ...param] = l.slice(0, i).split(';'), v = l.slice(i + 1);
      if (nume === 'SUMMARY') e.titlu = v.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').slice(0, 200);
      else if (nume === 'CATEGORIES') e.categorii = v.slice(0, 200);
      else if (nume === 'LOCATION') e.loc = v.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ', ').trim().slice(0, 200); // pentru modul filmare (filmare.mjs)
      else if (nume === 'DTSTART') { e.de = data(v); e.ziIntreaga = param.includes('VALUE=DATE'); }
      else if (nume === 'DTEND') e.pana = data(v);
    }
  }
  return ev;
}
/** Filmarea în curs, dacă e una: titlul sau categoria conține unul din cuvinte. */
export function filmareAcum(evenimente, cuvinte = CUVINTE, acum = Date.now()) {
  const c = String(cuvinte).split(',').map(curat).map((x) => x.trim()).filter(Boolean);
  return evenimente.find((e) => e.de <= acum && acum < e.pana && c.some((k) => curat(e.titlu + ' ' + e.categorii).includes(k))) ?? null;
}

let cache = { sursa: null, la: 0, ev: [], eroare: '' }, incarc = null;
/** Citește calendarul cel mult o dată la 15 minute. Un fișier de pe disc sau o adresă https (iCal secret din Google, Outlook…). */
export async function reincarcaCalendar(fortat = false) {
  const { calendar } = citeste(); if (!calendar) { cache = { sursa: '', la: Date.now(), ev: [], eroare: '' }; return cache; }
  if (!fortat && cache.sursa === calendar && Date.now() - cache.la < 15 * 60_000) return cache;
  return (incarc ??= (async () => {
    try {
      const text = /^https:\/\//i.test(calendar) ? await (await fetch(calendar, { signal: AbortSignal.timeout(20_000) })).text() : readFileSync(calendar, 'utf8');
      cache = { sursa: calendar, la: Date.now(), ev: citesteIcs(text.slice(0, 5_000_000)), eroare: '' };
    } catch { cache = { sursa: calendar, la: Date.now(), ev: [], eroare: 'Nu pot citi calendarul.' }; }
    return cache;
  })().finally(() => { incarc = null; }));
}

/* ---------- Starea ---------- */
const minute = (t) => { const [o, m] = t.split(':').map(Number); return o * 60 + m; };
/** E acum în program? `de`–`pana` poate trece peste miezul nopții (22:00–07:00). */
export function inProgram(de, pana, acum = new Date()) {
  const x = acum.getHours() * 60 + acum.getMinutes(), a = minute(de), b = minute(pana);
  return a === b ? false : a < b ? x >= a && x < b : x >= a || x < b;
}
/** Starea „nu deranja”: activ, de ce și până când. `pc` adaugă sursa calendarului (doar pentru pagina de pe calculator). */
export function stareLiniste({ acum = new Date(), pc = false, s = setari().nuDeranja } = {}) {
  const f = citeste(), areCalendar = !!f.calendar, film = s.calendar && areCalendar ? filmareAcum(cache.sursa === f.calendar ? cache.ev : [], f.cuvinte, acum.getTime()) : null;
  const motiv = s.manual ? 'manual' : film ? 'calendar' : s.program && inProgram(s.de, s.pana, acum) ? 'program' : null;
  return { activ: !!motiv, motiv, eveniment: motiv === 'calendar' ? film.titlu : '', pana: motiv === 'calendar' ? film.pana : null, areCalendar, ...(pc ? { calendar: f.calendar, cuvinte: f.cuvinte, eroare: cache.sursa === f.calendar ? cache.eroare : '' } : {}) };
}
export const linisteActiva = () => stareLiniste().activ; // pentru alte părți (de exemplu notificările de pe telefon)

/** Schimbă sursa calendarului sau cuvintele. Doar de pe calculator. */
export async function puneCalendar({ calendar, cuvinte } = {}) {
  const f = citeste();
  if (calendar !== undefined) {
    const c = String(calendar).trim().replace(/^"|"$/g, '');
    if (c && !/^https:\/\/\S+$/i.test(c) && !(isAbsolute(c) && /\.ics$/i.test(c) && existsSync(c))) throw new Error('Calendarul: o adresă https (iCal) sau calea completă a unui fișier .ics care există.');
    f.calendar = c.slice(0, 2000);
  }
  if (cuvinte !== undefined) f.cuvinte = String(cuvinte).replace(/[\r\n]/g, ' ').slice(0, 300) || CUVINTE;
  writeFileSync(FISIER + '.nou', JSON.stringify(f)); renameSync(FISIER + '.nou', FISIER);
  await reincarcaCalendar(true); return stareLiniste({ pc: true });
}

/** Verifică o dată pe minut; când starea se schimbă, o află toate ecranele. */
export function pornesteLiniste(semnaleaza) {
  let vechi = JSON.stringify(stareLiniste());
  const pas = async () => { try { await reincarcaCalendar(); const s = stareLiniste(), n = JSON.stringify(s); if (n !== vechi) { vechi = n; semnaleaza({ tip: 'liniste', liniste: s }); } } catch (e) { console.error(e); } };
  pas(); const ceas = setInterval(pas, 60_000); ceas.unref();
  return { acum: pas, opreste: () => clearInterval(ceas) };
}

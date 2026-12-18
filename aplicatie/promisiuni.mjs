// Promisiuni → mementouri. Jarvis prinde promisiunile cu termen din ce scrii sau dictezi („îi trimit mâine varianta”, „revin vineri”) și din ciornele lui,
// apoi propune un memento pe care îl confirmi cu un „Da”. Fără confirmare nu ține minte nimic, ca lista să nu se umple de promisiuni false.
// Dacă promisiunea pomenește un client din evidență, mementoul ajunge la clientul acela (Clienți); altfel stă aici și e anunțat în ziua termenului.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { parseJson } from './json-sigur.mjs';
const ZI = 86_400_000;
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');
const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };

// Verbele unei promisiuni, la persoana I (omul) sau cu „îți/vă” (o ciornă a lui Jarvis către client). Și englezește.
const VERBE = /\b(?:(?:ii|iti|va|le|o|il|i-l|i-o|ti-l|ti-o|vi-l|vi-o)\s+)?(?:trimit|predau|livrez|termin|revin|raspund|sun|scriu|aduc|fac|pregatesc|finalizez|confirm|verific|pun|incarc|urc|platesc|achit|caut|corectez|refac|dau)\b|\bte (?:sun|anunt|caut)\b|\bva (?:trimit|anunt|contactez|revin)\b|\bvoi (?:trimite|reveni|livra|preda|termina|raspunde|suna|face|pregati|finaliza|confirma|verifica)\b|\bo sa (?:trimit|revin|livrez|termin|raspund|sun|fac|pregatesc|finalizez|confirm)\b|\bi(?:'|’)?ll (?:send|deliver|finish|get back|reply|call|do|prepare|confirm|check|have)\b|\bwill (?:send|deliver|finish|get back|reply|call)\b/;
const ZILE = { duminica: 0, luni: 1, marti: 2, miercuri: 3, joi: 4, vineri: 5, sambata: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const LUNI = { ianuarie: 0, februarie: 1, martie: 2, aprilie: 3, mai: 4, iunie: 5, iulie: 6, august: 7, septembrie: 8, octombrie: 9, noiembrie: 10, decembrie: 11, jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  ian: 0, iun: 5, iul: 6, sept: 8, noi: 10, noie: 10 }; // prescurtările românești („5 ian”, „3 iun”, „2 noi”)

/** Termenul dintr-o frază, ca zi (AAAA-LL-ZZ), sau null. Doar termene clare: mâine, poimâine, azi/diseară, o zi a săptămânii, săptămâna viitoare, „pe 20”, „20 decembrie”, „20.12”. */
export function termen(text, acum = Date.now()) {
  const t = simplu(text), d0 = new Date(acum); d0.setHours(12, 0, 0, 0);
  const plus = (n) => ziua(d0.getTime() + n * ZI);
  if (/\b(poimaine|day after tomorrow)\b/.test(t)) return plus(2);
  if (/\b(maine|tomorrow)\b/.test(t)) return plus(1);
  if (/\b(azi|astazi|diseara|today|tonight|in seara asta|pana la sfarsitul zilei|end of day|eod)\b/.test(t)) return plus(0);
  if (/\b(saptamana viitoare|next week)\b/.test(t)) return plus(((8 - d0.getDay()) % 7) || 7); // lunea care vine
  // „la 10”, „la 16:30”: o oră de azi; dacă a trecut, mâine.
  const o = t.match(/\b(?:la|pana la|pe la|at|by) (\d{1,2})(?:[:.](\d{2}))?(?! *(?:%|de |lei|euro|ron|sute|mii|la suta|zile|saptamani|luni|ani|minute|clipuri|poze))\b/);
  // „sâmbătă la 7” e sâmbătă, nu azi la 7: ora singură contează doar fără o zi a săptămânii.
  const cuZi = new RegExp(`\\b(${Object.keys(ZILE).join('|')})\\b`).test(t);
  if (o && !cuZi && Number(o[1]) >= 6 && Number(o[1]) <= 23 && !/\b(\d{1,2})[./](\d{1,2})\b/.test(t) && !/\b\d{1,2}\s+[a-z]{3,}/.test(t.replace(o[0], ''))) { const ora = new Date(acum); ora.setHours(Number(o[1]), Number(o[2] ?? 0), 0, 0); return plus(ora.getTime() > acum ? 0 : 1); }
  let m = t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if (m) { const an = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : d0.getFullYear(), d = new Date(an, Number(m[2]) - 1, Number(m[1]), 12); if (d.getMonth() !== Number(m[2]) - 1) return null; // „31.02” nu există: nu devine altă zi
    if (!m[3] && d.getTime() < d0.getTime()) d.setFullYear(an + 1); return ziua(d.getTime()); }
  m = t.match(new RegExp(`\\b(\\d{1,2})\\s+(${Object.keys(LUNI).sort((a, b) => b.length - a.length).join('|')})[a-z]*\\b`));
  if (m) { const d = new Date(d0.getFullYear(), LUNI[m[2]], Number(m[1]), 12); if (d.getMonth() !== LUNI[m[2]]) return null; if (d.getTime() < d0.getTime()) d.setFullYear(d.getFullYear() + 1); return ziua(d.getTime()); }
  m = t.match(/\bpe (\d{1,2})\b(?!\s*(?:%|de|ore|minute|lei|euro))/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) { const d = new Date(d0.getFullYear(), d0.getMonth(), Number(m[1]), 12); if (d.getTime() < d0.getTime()) d.setMonth(d.getMonth() + 1); return ziua(d.getTime()); }
  m = t.match(new RegExp(`\\b(?:pana |by |on |this |next |de |pe )?(${Object.keys(ZILE).join('|')})\\b`));
  if (m) { const z = ZILE[m[1]]; let n = (z - d0.getDay() + 7) % 7; if (n === 0) n = 7; return plus(n); }
  return null;
}

// Negația („nu trimit mâine”, „n-am cum să…”), condiția („dacă termin mâine…”) și „văd eu ce fac luni” nu sunt promisiuni.
const NU_E_PROMISIUNE = /(?:^|[\s,;])(?:nu|n-am|n-o|nici|nu mai|won't|wont|can't|cant|don't|dont)\s|^(?:jarvis\s*,?\s*)?(?:daca|in caz ca|if|unless)\b|\bvad (?:eu )?(?:ce|cum|daca)\b/;
/**
 * Promisiunile dintr-un text: propozițiile cu un verb de promisiune și un termen clar. `clienti`: numele din evidență, ca promisiunea să fie legată de unul.
 * Întoarce [{ text, termen, client }]. O întrebare nu e promisiune; „mi-a promis” sau „îmi trimite” (promisiunea altcuiva) nici atât.
 */
export function gasestePromisiuni(text, { acum = Date.now(), clienti = [] } = {}) {
  const gasite = [];
  for (const prop of String(text ?? '').split(/(?<=[.!?\n])\s+|\n+/)) {
    const p = prop.trim(); if (p.length < 8 || p.length > 400 || /\?\s*$/.test(p)) continue;
    const s = simplu(p); if (!VERBE.test(s) || NU_E_PROMISIUNE.test(s) || /\b(mi-a promis|mi-au promis|imi trimite|ne trimite|promised me|will send me)\b/.test(s)) continue;
    const z = termen(p, acum); if (!z || z < ziua(acum)) continue;
    const client = clienti.find((c) => c && simplu(c).length >= 3 && new RegExp(`(^|[^a-z0-9])${simplu(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(s)) ?? '';
    gasite.push({ text: peRand(p, 200), termen: z, client });
  }
  return gasite.slice(0, 3);
}

/*
 * O frază care e ea însăși o promisiune („îi trimit clientului mâine oferta”, „revin vineri cu varianta”, „termin montajul până joi”), nu o cerere către Jarvis.
 * Întoarce promisiunea ({ text, termen, client }) sau null. O întrebare, o cerere („scrie-i că…”, „trimite acum oferta”) sau o frază fără termen nu e.
 */
const CERERE = /^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*[,.!]?\s*)?(?:te rog\s+)?(?:scrie|redacteaza|fa|pregateste|ajuta|cauta|trimite|trimiteti|deschide|verifica|spune|zi|cum|ce|cand|unde|de ce|cine|cat|poti|vrei|aminteste|noteaza|pune|programeaza|daca|si daca)\b/;
export function promisiuneDirecta(text, { acum = Date.now(), clienti = [] } = {}) {
  const brut = String(text ?? '').trim(), s = simplu(brut).replace(/^(?:memento|promisiune)\s*:\s*/, '');
  if (!s || s.length > 220 || /\?\s*$/.test(brut) || CERERE.test(s) || /\b(acum|imediat|now)\b/.test(s)) return null;
  const m = s.replace(/^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*[,.!]?\s*)?/, '').match(VERBE); if (!m || m.index > 40) return null; // verbul de promisiune stă la începutul frazei, nu într-o subordonată
  return gasestePromisiuni(brut.replace(/^(?:memento|promisiune)\s*:\s*/i, ''), { acum, clienti })[0] ?? null;
}

/* ---------- Mementourile fără client: un fișier mic al lui Jarvis ---------- */
export function creeazaPromisiuni(fisier) {
  // Un fișier stricat (tăiat la scriere, editat de mână) nu se suprascrie în tăcere: înainte de prima scriere rămâne o copie .stricat.
  let stricat = null;
  const citeste = () => { let brut; try { brut = readFileSync(fisier, 'utf8'); } catch { stricat = null; return { lista: [] }; } try { const d = parseJson(brut); if (Array.isArray(d?.lista)) { stricat = null; return d; } } catch {} stricat = brut.trim() ? brut : null; return { lista: [] }; };
  const scrie = (d) => { mkdirSync(dirname(fisier), { recursive: true }); if (stricat != null) { try { writeFileSync(fisier + '.stricat', stricat); } catch {} stricat = null; } writeFileSync(fisier + '.nou', JSON.stringify(d)); renameSync(fisier + '.nou', fisier); };
  return {
    lista: () => citeste().lista,
    adauga({ text, termen: z, sursa = 'tu' }) { const d = citeste(), x = { id: randomUUID(), text: peRand(text, 300), termen: z, sursa, creat: new Date().toISOString(), anuntat: '' }; d.lista.push(x); d.lista = d.lista.slice(-200); scrie(d); return x; },
    gata(id) { const d = citeste(), x = d.lista.find((y) => y.id === id); if (x) { x.gata = true; scrie(d); } return !!x; },
    sterge(id) { const d = citeste(), n = d.lista.length; d.lista = d.lista.filter((y) => y.id !== id); scrie(d); return n !== d.lista.length; },
    /** Cele de anunțat acum: termen azi sau mâine (seara dinainte), încă neanunțate în ziua asta. Le marchează. */
    deAnuntat(acum = Date.now()) {
      const d = citeste(), azi = ziua(acum), maine = ziua(acum + ZI), seara = new Date(acum).getHours() >= 17, l = [];
      for (const x of d.lista) if (!x.gata && x.anuntat !== azi && (x.termen <= azi || (seara && x.termen === maine))) { x.anuntat = azi; l.push(x); }
      if (l.length) scrie(d); return l;
    },
  };
}
/** Cum sună amintirea. */
export const textPromisiune = (x, acum = Date.now()) => `Ai promis ${x.termen === ziua(acum) ? 'pentru azi' : x.termen < ziua(acum) ? `pentru ${x.termen}, iar termenul a trecut` : 'pentru mâine'}: „${peRand(x.text, 200)}”.`;

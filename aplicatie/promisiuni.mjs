// Promisiuni → mementouri. Jarvis prinde promisiunile cu termen din ce scrii sau dictezi („îi trimit mâine varianta”, „revin vineri”) și din ciornele lui,
// apoi propune un memento pe care îl confirmi cu un „Da”. Fără confirmare nu ține minte nimic, ca lista să nu se umple de promisiuni false.
// Dacă promisiunea pomenește un client din evidență, mementoul ajunge la clientul acela (Clienți); altfel stă aici și e anunțat în ziua termenului.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const ZI = 86_400_000;
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');
const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };

// Verbele unei promisiuni, la persoana I (omul) sau cu „îți/vă” (o ciornă a lui Jarvis către client). Și englezește.
const VERBE = /\b(?:(?:ii|iti|va|le|o|il|i-l|i-o|ti-l|ti-o|vi-l|vi-o)\s+)?(?:trimit|predau|livrez|termin|revin|raspund|sun|scriu|aduc|fac|pregatesc|finalizez|confirm|verific|pun|incarc|urc|platesc|achit|caut|corectez|refac|dau)\b|\bte (?:sun|anunt|caut)\b|\bva (?:trimit|anunt|contactez|revin)\b|\bvoi (?:trimite|reveni|livra|preda|termina|raspunde|suna|face|pregati|finaliza|confirma|verifica)\b|\bo sa (?:trimit|revin|livrez|termin|raspund|sun|fac|pregatesc|finalizez|confirm)\b|\bi(?:'|’)?ll (?:send|deliver|finish|get back|reply|call|do|prepare|confirm|check|have)\b|\bwill (?:send|deliver|finish|get back|reply|call)\b/;
const ZILE = { duminica: 0, luni: 1, marti: 2, miercuri: 3, joi: 4, vineri: 5, sambata: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const LUNI = { ianuarie: 0, februarie: 1, martie: 2, aprilie: 3, mai: 4, iunie: 5, iulie: 6, august: 7, septembrie: 8, octombrie: 9, noiembrie: 10, decembrie: 11, jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Termenul dintr-o frază, ca zi (AAAA-LL-ZZ), sau null. Doar termene clare: mâine, poimâine, azi/diseară, o zi a săptămânii, săptămâna viitoare, „pe 20”, „20 decembrie”, „20.12”. */
export function termen(text, acum = Date.now()) {
  const t = simplu(text), d0 = new Date(acum); d0.setHours(12, 0, 0, 0);
  const plus = (n) => ziua(d0.getTime() + n * ZI);
  if (/\b(poimaine|day after tomorrow)\b/.test(t)) return plus(2);
  if (/\b(maine|tomorrow)\b/.test(t)) return plus(1);
  if (/\b(azi|astazi|diseara|today|tonight|in seara asta|pana la sfarsitul zilei|end of day|eod)\b/.test(t)) return plus(0);
  if (/\b(saptamana viitoare|next week)\b/.test(t)) return plus(((8 - d0.getDay()) % 7) || 7); // lunea care vine
  let m = t.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if (m) { const an = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : d0.getFullYear(), d = new Date(an, Number(m[2]) - 1, Number(m[1]), 12); if (d.getMonth() === Number(m[2]) - 1) { if (!m[3] && d.getTime() < acum - ZI) d.setFullYear(an + 1); return ziua(d.getTime()); } }
  m = t.match(new RegExp(`\\b(\\d{1,2})\\s+(${Object.keys(LUNI).join('|')})[a-z]*\\b`));
  if (m) { const d = new Date(d0.getFullYear(), LUNI[m[2]], Number(m[1]), 12); if (d.getTime() < acum - ZI) d.setFullYear(d.getFullYear() + 1); return ziua(d.getTime()); }
  m = t.match(/\bpe (\d{1,2})\b(?!\s*(?:%|de|ore|minute|lei|euro))/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 31) { const d = new Date(d0.getFullYear(), d0.getMonth(), Number(m[1]), 12); if (d.getTime() < acum - ZI) d.setMonth(d.getMonth() + 1); return ziua(d.getTime()); }
  m = t.match(new RegExp(`\\b(?:pana |by |on |this |next |de |pe )?(${Object.keys(ZILE).join('|')})\\b`));
  if (m) { const z = ZILE[m[1]]; let n = (z - d0.getDay() + 7) % 7; if (n === 0) n = 7; return plus(n); }
  return null;
}

/**
 * Promisiunile dintr-un text: propozițiile cu un verb de promisiune și un termen clar. `clienti`: numele din evidență, ca promisiunea să fie legată de unul.
 * Întoarce [{ text, termen, client }]. O întrebare nu e promisiune; „mi-a promis” sau „îmi trimite” (promisiunea altcuiva) nici atât.
 */
export function gasestePromisiuni(text, { acum = Date.now(), clienti = [] } = {}) {
  const gasite = [];
  for (const prop of String(text ?? '').split(/(?<=[.!?\n])\s+|\n+/)) {
    const p = prop.trim(); if (p.length < 8 || p.length > 400 || /\?\s*$/.test(p)) continue;
    const s = simplu(p); if (!VERBE.test(s) || /\b(mi-a promis|mi-au promis|imi trimite|ne trimite|promised me|will send me)\b/.test(s)) continue;
    const z = termen(p, acum); if (!z || z < ziua(acum)) continue;
    const client = clienti.find((c) => c && simplu(c).length >= 3 && new RegExp(`(^|[^a-z0-9])${simplu(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(s)) ?? '';
    gasite.push({ text: peRand(p, 200), termen: z, client });
  }
  return gasite.slice(0, 3);
}

/* ---------- Mementourile fără client: un fișier mic al lui Jarvis ---------- */
export function creeazaPromisiuni(fisier) {
  const citeste = () => { try { const d = JSON.parse(readFileSync(fisier, 'utf8')); return Array.isArray(d.lista) ? d : { lista: [] }; } catch { return { lista: [] }; } };
  const scrie = (d) => { mkdirSync(dirname(fisier), { recursive: true }); writeFileSync(fisier + '.nou', JSON.stringify(d)); renameSync(fisier + '.nou', fisier); };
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

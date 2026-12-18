// Calendarul lui Jarvis: o singură listă pentru tot ce e programat. O dată („sâmbătă la 7, sesiune de pescuit la lac”) sau repetat.
// Un eveniment poate avea un loc și verificarea vremii (prognoza se adaugă la amintire) și un șablon (de exemplu pescuit: locul din lista de locuri de pescuit).
// Sarcini programate și declanșatoare: „în fiecare luni la 9 …”, „în fiecare zi la 8:30 …”, „când termină exportul …”, „când apare un fișier nou în … ”, „când primesc mail de la …”.
// Ce pornesc: o rețetă (pașii care scriu pe disc cer acord, ca de obicei), o cerere obișnuită către Jarvis (fără modul Autonom: orice schimbare cere acord),
// un memento sau transcrierea fișierului nou. Nimic nu trimite, nu șterge și nu plătește fără „Da”. Totul stă în programate.json, cu jurnalul rulărilor.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'programate.json');
export const ZILE = ['duminica', 'luni', 'marti', 'miercuri', 'joi', 'vineri', 'sambata'];
export const FELURI = ['data', 'orar', 'export', 'fisier', 'mail'], ACTIUNI = ['reteta', 'cerere', 'anunt', 'transcrie'];
const scurt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[șş]/g, 's').replace(/[țţ]/g, 't');

/* ---------- Fraza ---------- */
const ORA = /(?:la|la ora)\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*(dimineata|seara|dupa-?amiaza))?/;
const ziua = (w) => ZILE.findIndex((z) => w.startsWith(z.slice(0, 3)) && (z === 'marti' || z === 'miercuri' ? w.startsWith(z.slice(0, 4)) : true));
/**
 * Din „în fiecare luni la 9 pornește rețeta X”: { declansator, rest }. Null dacă fraza nu are un declanșator cunoscut.
 * `rest` e ce trebuie făcut; `original` păstrează diacriticele pentru rest.
 */
export function dinFraza(text) {
  const orig = scurt(text, 1000), t = simplu(orig); let m, d = null, lung = 0;
  const ora = (s) => { const o = s.match(ORA); if (!o) return null; let h = +o[1]; const min = +(o[2] ?? 0); if (o[3] && /seara|dupa/.test(o[3]) && h < 12) h += 12; return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null; };
  if ((m = t.match(/^(?:in )?fiecare (zi|dimineata|seara|(?:luni|marti|miercuri|joi|vineri|sambata|duminica)(?:\s*(?:,|si)\s*(?:luni|marti|miercuri|joi|vineri|sambata|duminica))*)(?: (?:dimineata|seara|dupa-?amiaza))?,?(?: (la(?: ora)? \d{1,2}(?:[:.]\d{2})?(?: (?:dimineata|seara|dupa-?amiaza))?))?(?:\s*[,:]\s*|\s+)/))) {
    const zile = m[1] === 'zi' || m[1] === 'dimineata' || m[1] === 'seara' ? [0, 1, 2, 3, 4, 5, 6] : m[1].split(/\s*(?:,|si)\s*/).map(ziua).filter((x) => x >= 0);
    const o = (m[2] && ora(m[2])) || (m[1] === 'seara' ? '19:00' : m[1] === 'dimineata' ? '08:00' : null); if (!o) return null;
    d = { fel: 'orar', zile: [...new Set(zile)].sort(), ora: o }; lung = m[0].length;
  } else if ((m = t.match(/^(?:in )?zilele lucratoare,? (la(?: ora)? \d{1,2}(?:[:.]\d{2})?(?: (?:dimineata|seara|dupa-?amiaza))?)(?:\s*[,:]\s*|\s+)/))) { d = { fel: 'orar', zile: [1, 2, 3, 4, 5], ora: ora(m[1]) }; lung = m[0].length; }
  else if ((m = t.match(/^cand (?:se )?(?:termina|e gata|gata) (?:un |o |)(?:exportul|export|randarea|randare)\b(?:\s*[,:]\s*|\s+)/))) { d = { fel: 'export' }; lung = m[0].length; }
  else if ((m = t.match(/^cand (?:apare|vine|intra) (?:un )?fisier(?: nou)? in (.+?)(?:\s*[,:]\s+)/))) { const dosar = orig.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length).trim().replace(/^["„]|["”]$/g, ''); d = { fel: 'fisier', dosar }; lung = m[0].length; }
  else if ((m = t.match(/^cand (?:primesc|vine|apare|am) (?:un )?(?:mail|email|e-mail) de la (.+?)(?:\s*[,:]\s+)/))) { d = { fel: 'mail', de: orig.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length).trim() }; lung = m[0].length; }
  // Aceleași fraze în engleză.
  const EN_ZI = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }, oraEn = (h, min, ap) => { h = +h; if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; return h < 24 && +(min ?? 0) < 60 ? `${String(h).padStart(2, '0')}:${min ?? '00'}` : null; };
  if (!d && (m = t.match(/^every (day|morning|evening|(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\s*(?:,|and)\s*(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))*)(?: at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?(?:\s*[,:]\s*|\s+)/))) {
    const zile = ['day', 'morning', 'evening'].includes(m[1]) ? [0, 1, 2, 3, 4, 5, 6] : m[1].split(/\s*(?:,|and)\s*/).map((z) => EN_ZI[z]);
    d = { fel: 'orar', zile: [...new Set(zile)].sort(), ora: m[2] ? oraEn(m[2], m[3], m[4]) : m[1] === 'evening' ? '19:00' : m[1] === 'morning' ? '08:00' : null }; lung = m[0].length;
  } else if (!d && (m = t.match(/^(?:on )?weekdays at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*[,:]\s*|\s+)/))) { d = { fel: 'orar', zile: [1, 2, 3, 4, 5], ora: oraEn(m[1], m[2], m[3]) }; lung = m[0].length; }
  else if (!d && (m = t.match(/^when (?:the |an |a )?(?:export|render) (?:finishes|is done|ends)(?:\s*[,:]\s*|\s+)/))) { d = { fel: 'export' }; lung = m[0].length; }
  else if (!d && (m = t.match(/^when a (?:new )?file (?:appears|lands|arrives|shows up) in (.+?)(?:\s*[,:]\s+)/))) { d = { fel: 'fisier', dosar: orig.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length).trim() }; lung = m[0].length; }
  else if (!d && (m = t.match(/^when (?:i get |i receive |there is )?(?:an |a )?(?:e-?mail|mail) from (.+?)(?:\s*[,:]\s+)/))) { d = { fel: 'mail', de: orig.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length).trim() }; lung = m[0].length; }
  if (!d || (d.fel === 'orar' && !d.ora)) return null;
  const rest = orig.slice(lung).replace(/^[\s,:]+/, '').trim();
  return { declansator: d, rest };
}

/**
 * O singură dată: „sâmbătă la 7 …”, „mâine la 9 …”, „pe 20 decembrie la 8 …”, „programează … sâmbătă la 7 …”. Ora lipsă: 9:00.
 * Întoarce { declansator: { fel: 'data', la }, rest } sau null. `termen` vine din promisiuni.mjs (aceeași citire a zilelor peste tot).
 */
export function dinFrazaOData(text, termen, acum = Date.now()) {
  const orig = scurt(text, 1000), t = simplu(orig); const zi = termen(orig, acum); if (!zi) return null;
  const o = t.match(/\b(?:la|la ora|pe la|de la)\s+(\d{1,2})(?:[:.](\d{2}))?(?:\s*(dimineata|seara|dupa-?amiaza|pm|am))?\b(?!\s*(?:lei|ron|euro|%|grade))/);
  let h = o ? +o[1] : 9; const min = o ? +(o[2] ?? 0) : 0; if (o?.[3] && /seara|dupa|pm/.test(o[3]) && h < 12) h += 12; if (h > 23 || min > 59) return null;
  const [an, lu, zz] = zi.split('-').map(Number), la = new Date(an, lu - 1, zz, h, min, 0, 0);
  if (la.getTime() < acum - 60_000) return null;
  const rest = orig.replace(/^\s*(?:programeaza(?:-mi)?|programează(?:-mi)?|pune(?:-mi)? in calendar|pune(?:-mi)? în calendar|planifica|planifică|schedule)\s*/i, '').trim();
  return { declansator: { fel: 'data', la: la.toISOString() }, rest };
}

/** Acțiunea din restul frazei: o rețetă cunoscută (după nume sau după frază), un memento („amintește-mi …”), transcrierea, altfel o cerere obișnuită. */
export function actiuneDin(rest, retete = []) {
  const t = simplu(rest);
  if (/^remind me\b/.test(t)) return { fel: 'anunt', text: scurt(rest.replace(/^remind me\s*(?:to\s+|about\s+)?/i, ''), 400) || scurt(rest, 400) };
  if (/^(aminteste-?mi|adu-?mi aminte)\b/.test(t)) return { fel: 'anunt', text: scurt(rest.replace(/^(?:\S+\s+aminte|\S+)\s*(?:de\s+)?/i, ''), 400) || scurt(rest, 400) };
  if (/^(transcrie|transcribe)\b/.test(t)) return { fel: 'transcrie' };
  const m = t.match(/^(?:porneste |ruleaza |fa )?reteta\s+(.+)$/) ?? t.match(/^(?:run |start )?(?:the )?recipe\s+(.+)$/); const dupaNume = m ? retete.find((r) => simplu(r.nume) === m[1].trim() || m[1].startsWith(simplu(r.nume))) : null;
  const r = dupaNume ?? retete.find((x) => x.fraza && t.startsWith(simplu(x.fraza).split('{')[0].trim()) && simplu(x.fraza).split('{')[0].trim().length > 4);
  if (r) return { fel: 'reteta', id: r.id, nume: r.nume };
  if (!rest) return null;
  return { fel: 'cerere', text: scurt(rest, 1000) };
}

/* ---------- Ce urmează ---------- */
/** Următoarea pornire a unui orar, după `dupa` (ms). */
export function urmatoarea(d, dupa = Date.now()) {
  if (d.fel === 'data') { const t = Date.parse(d.la) - (d.inainte ?? 0) * 60_000; return t > dupa ? t : null; }
  if (d.fel !== 'orar') return null; const [h, m] = d.ora.split(':').map(Number);
  for (let i = 0; i < 8; i++) { const x = new Date(dupa); x.setDate(x.getDate() + i); x.setHours(h, m, 0, 0); if (x.getTime() > dupa && d.zile.includes(x.getDay())) return x.getTime(); }
  return null;
}

/* ---------- Lista ---------- */
const citeste = () => { try { const d = parseJson(readFileSync(FISIER, 'utf8')); return Array.isArray(d?.lista) ? d : { lista: [] }; } catch { return { lista: [] }; } };
const scrie = (d) => { mkdirSync(PRIVAT, { recursive: true }); writeFileSync(FISIER + '.nou', JSON.stringify(d, null, 1)); renameSync(FISIER + '.nou', FISIER); return d; };
export const lista = () => citeste().lista;

/** Verifică și curăță o programare. Aruncă erori pentru om. */
export function verifica(p) {
  const d = p?.declansator, a = p?.actiune; if (!d || !FELURI.includes(d.fel)) throw new Error('Nu știu când să pornească. Începe cu „în fiecare luni la 9”, „când termină exportul”, „când apare un fișier nou în …” sau „când primesc mail de la …”.');
  if (!a || !ACTIUNI.includes(a.fel)) throw new Error('Spune și ce să fac atunci.');
  const dec = { fel: d.fel };
  if (d.fel === 'data') { const t = Date.parse(d.la); if (!Number.isFinite(t)) throw new Error('Spune ziua și ora.'); const ina = Math.max(0, Math.min(7 * 1440, Math.round(Number(d.inainte) || 0))); Object.assign(dec, { la: new Date(t).toISOString(), inainte: ina }); }
  if (d.fel === 'orar') { const z = [...new Set((d.zile ?? []).map(Number))].filter((x) => x >= 0 && x <= 6).sort(); if (!z.length || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.ora ?? '')) throw new Error('Orarul are nevoie de zile și de o oră.'); Object.assign(dec, { zile: z, ora: d.ora }); }
  if (d.fel === 'fisier') { const f = String(d.dosar ?? ''); if (!isAbsolute(f) || !existsSync(f) || !statSync(f).isDirectory()) throw new Error('Nu găsesc dosarul ' + f + '. Scrie calea completă.'); dec.dosar = f; }
  if (d.fel === 'mail') { const de = scurt(d.de, 120); if (de.length < 2) throw new Error('Spune de la cine e mailul.'); dec.de = de; }
  const act = { fel: a.fel };
  if (a.fel === 'reteta') { if (!a.id) throw new Error('Rețeta lipsește.'); Object.assign(act, { id: scurt(a.id, 40), nume: scurt(a.nume, 60) }); }
  if (a.fel === 'cerere' || a.fel === 'anunt') { const tx = scurt(a.text, 1000); if (!tx) throw new Error('Spune ce să fac.'); act.text = tx; }
  if (a.fel === 'transcrie' && d.fel !== 'fisier' && d.fel !== 'export') throw new Error('Transcrierea merge doar la un fișier nou sau la un export terminat.');
  // Locul, vremea și șablonul (pescuit, vânt, filmare…): aceleași câmpuri pentru orice eveniment.
  const extra = {}; const loc = scurt(p.loc, 80); if (loc) extra.loc = loc; if (p.vreme === true && loc) extra.vreme = true; const sab = scurt(p.sablon, 30); if (sab) extra.sablon = sab;
  return { declansator: dec, actiune: act, ...extra };
}
export function adauga(p, { acum = Date.now() } = {}) {
  const v = verifica(p), d = citeste(); if (d.lista.length >= 100) throw new Error('Sunt deja 100 de programări. Scoate din cele vechi.');
  if (v.declansator.fel === 'data' && Date.parse(v.declansator.la) < acum - 60_000) throw new Error('Ziua aleasă a trecut.');
  const x = { id: randomUUID().slice(0, 8), nume: scurt(p.nume || p.fraza || '', 160), fraza: scurt(p.fraza, 1000), ...v, pornit: true, facut: new Date(acum).toISOString(), ultima: null, rulari: [], vazute: v.declansator.fel === 'fisier' ? fisiereDin(v.declansator.dosar) : [], dela: acum };
  d.lista.push(x); scrie(d); return x;
}
export function schimba(id, o = {}) {
  const d = citeste(), x = d.lista.find((y) => y.id === id); if (!x) throw new Error('Programarea aceasta nu mai există.');
  if (typeof o.pornit === 'boolean') { x.pornit = o.pornit; if (o.pornit) x.dela = Date.now(); }
  if (o.nume != null) x.nume = scurt(o.nume, 160);
  if (o.declansator || o.actiune || o.loc !== undefined) Object.assign(x, verifica({ declansator: o.declansator ?? x.declansator, actiune: o.actiune ?? x.actiune, loc: o.loc ?? x.loc, vreme: o.vreme ?? x.vreme, sablon: x.sablon }));
  scrie(d); return x;
}
export function sterge(id) { const d = citeste(), n = d.lista.length; d.lista = d.lista.filter((x) => x.id !== id); if (d.lista.length === n) throw new Error('Programarea aceasta nu mai există.'); scrie(d); }
const fisiereDin = (dosar) => { try { return readdirSync(dosar).filter((f) => { try { return statSync(join(dosar, f)).isFile(); } catch { return false; } }).slice(0, 5000); } catch { return []; } };

/**
 * O trecere a ceasului (la un minut): orarele ajunse, exporturile terminate de la ultima trecere, fișierele noi, mailurile (cel mult la 30 de minute).
 * `deps`: { exporturi() → [{ id, titlu, cale? }] terminate, mail({ de, dupa }) → { nou, rezumat } sau null, porneste(programare, context) }.
 * Întoarce câte au pornit.
 */
export async function trece(deps, { acum = Date.now() } = {}) {
  const d = citeste(); let pornite = 0, schimbat = false;
  const ruleaza = async (x, ctx) => { x.ultima = new Date(acum).toISOString(); x.rulari = [{ la: x.ultima, ce: scurt(ctx.despre ?? '', 160) }, ...(x.rulari ?? [])].slice(0, 20); schimbat = true; pornite++; try { await deps.porneste(x, ctx); } catch (e) { x.rulari[0].eroare = scurt(e.message, 200); } };
  const exporturi = d.lista.some((x) => x.pornit && x.declansator.fel === 'export') ? (deps.exporturi?.() ?? []) : [];
  for (const x of d.lista) {
    if (!x.pornit) continue; const dec = x.declansator;
    if (dec.fel === 'data') { const u = urmatoarea(dec, 0); if (u && u <= acum) { x.pornit = false; x.facuta = true; await ruleaza(x, { despre: 'calendar' }); } continue; }
    if (dec.fel === 'orar') { const u = urmatoarea(dec, Math.max(x.dela ?? 0, Date.parse(x.ultima ?? 0) || 0)); if (u && u <= acum && acum - u < 6 * 3600_000) await ruleaza(x, { despre: 'orar ' + dec.ora }); else if (u && acum - u >= 6 * 3600_000) { x.dela = acum; schimbat = true; } continue; }
    if (dec.fel === 'export') { const vazute = new Set(x.vazute ?? []); for (const e of exporturi) if (!vazute.has(e.id)) { vazute.add(e.id); if (Date.parse(e.la ?? 0) >= (x.dela ?? 0) || !e.la) await ruleaza(x, { despre: 'export: ' + e.titlu, fisier: e.cale, nume: e.titlu }); } x.vazute = [...vazute].slice(-200); schimbat = true; continue; }
    if (dec.fel === 'fisier') { const acumF = fisiereDin(dec.dosar), vechi = new Set(x.vazute ?? []); for (const f of acumF) if (!vechi.has(f)) await ruleaza(x, { despre: 'fișier nou: ' + f, fisier: join(dec.dosar, f), nume: f }); if (acumF.length !== vechi.size || acumF.some((f) => !vechi.has(f))) { x.vazute = acumF; schimbat = true; } continue; }
    if (dec.fel === 'mail' && deps.mail && acum - (x.mailVerificat ?? 0) >= 30 * 60_000) {
      const dupa = x.mailVerificat ?? x.dela ?? acum; x.mailVerificat = acum; schimbat = true;
      const r = await deps.mail({ de: dec.de, dupa }).catch(() => null); if (r?.nou) await ruleaza(x, { despre: 'mail de la ' + dec.de, mail: scurt(r.rezumat, 600) });
    }
  }
  if (schimbat) scrie(d);
  return pornite;
}
/** Programarea pe scurt, în română, pentru listă și pentru carduri. */
export function descrie(x) {
  const d = x.declansator, z = d.zile?.length === 7 ? 'în fiecare zi' : d.zile?.join(',') === '1,2,3,4,5' ? 'în zilele lucrătoare' : 'în fiecare ' + (d.zile ?? []).map((i) => ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'][i]).join(', ');
  const cand = d.fel === 'data' ? new Date(d.la).toLocaleString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + (x.loc ? ` la ${x.loc}` : '') : d.fel === 'orar' ? `${z} la ${d.ora}` : d.fel === 'export' ? 'când se termină un export' : d.fel === 'fisier' ? `când apare un fișier nou în ${basename(d.dosar)}` : `când primești mail de la ${d.de}`;
  const a = x.actiune, ce = a.fel === 'reteta' ? `pornesc rețeta „${a.nume}”` : a.fel === 'anunt' ? `îți amintesc: ${a.text}` : a.fel === 'transcrie' ? 'transcriu fișierul' : `fac: ${a.text}`;
  return `${cand}, ${ce}`;
}

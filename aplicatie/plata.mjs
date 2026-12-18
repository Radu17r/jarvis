// Plata și ce știe Jarvis despre el însuși: limita abonamentului, contorul local și uneltele `plata` și `despre_mine`.
// Fără legături cu restul aplicației, ca să meargă la fel în server și în procesul de unelte al motorului.
import { closeSync, fstatSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { parseJson } from './json-sigur.mjs';
const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis');
const PLAN = join(PRIVAT, 'plan.json'), CONSUM = join(PRIVAT, 'consum.json'), CONFIG = join(PRIVAT, 'config.json'), ISTORIC = join(PRIVAT, 'istoric.jsonl');
const citeste = (f) => { try { const o = parseJson(readFileSync(f, 'utf8')); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
const scrie = (f, o) => { writeFileSync(f + '.nou', JSON.stringify(o)); renameSync(f + '.nou', f); };
export const VERSIUNE = (() => { try { return parseJson(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version; } catch { return '?'; } })();
export const NUME_PLATA = { automat: 'Automat', api: 'Credit plătit', abonament: 'Abonament' };
export const NUME_PORTOFEL = { api: 'credit plătit', abonament: 'abonament', gratuit: 'fără cost', chatgpt: 'cont ChatGPT', openai: 'cheie OpenAI' };

/* ---------- Limita abonamentului ---------- */
// Textele cu care Claude spune că planul e plin: „You've hit your 5-hour limit · resets 4am (Europe/Bucharest)”, „weekly limit”, „usage limit”, „Opus limit”.
const LIMITA = /\b(?:hit|reached|exceeded)\s+(?:your\s+|the\s+)?[\w -]{0,30}?limit|\b(?:usage|weekly|5-hour|session|opus|sonnet|fable)\s+limit|limit reached|out of (?:extra )?usage/i;
const LUNI = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], ZILE = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** Când se eliberează limita, din textul erorii: „resets 4am”, „resets 4:30pm”, „resets Dec 22 at 9am”, „resets Mon 9am”, un timp Unix sau o dată ISO. Null dacă nu scrie. */
export function candSeReseteaza(text, acum = new Date()) {
  const t = String(text ?? '');
  const unix = t.match(/\|(\d{10})(?!\d)/) ?? t.match(/\bresets?(?:At|_at)?\D{0,4}(\d{10})(?!\d)/i); if (unix) return Number(unix[1]) * 1000;
  const iso = t.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/); if (iso && !Number.isNaN(Date.parse(iso[0]))) return Date.parse(iso[0]);
  const m = t.match(/\bresets?\s+(?:at\s+|on\s+)?(?:(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?![\d:])/i);
  if (!m) return null;
  let ora = Number(m[4]); const minut = Number(m[5] ?? 0), ap = m[6]?.toLowerCase(), luna = m[2] ? LUNI.indexOf(m[2].toLowerCase()) : -1, zi = m[1] ? ZILE.indexOf(m[1].toLowerCase()) : -1;
  if (ap === 'pm' && ora < 12) ora += 12; if (ap === 'am' && ora === 12) ora = 0;
  if (ora > 23 || minut > 59 || (m[2] && luna < 0)) return null;
  const d = new Date(acum); d.setHours(ora, minut, 0, 0);
  if (luna >= 0) { d.setMonth(luna, Number(m[3])); if (d <= acum) d.setFullYear(d.getFullYear() + 1); }
  else if (zi >= 0) { d.setDate(d.getDate() + ((zi - d.getDay() + 7) % 7)); if (d <= acum) d.setDate(d.getDate() + 7); }
  else if (d <= acum) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/** Eroarea spune că abonamentul e plin? Întoarce { fel, pana } (pana poate fi null) sau null. Merge pe text aruncat de SDK, pe rezultatul cu is_error și pe codul `rate_limit`. */
export function eLimita(eroare, acum = new Date()) {
  const t = String(eroare?.message ?? eroare ?? ''); if (t !== 'rate_limit' && !LIMITA.test(t)) return null;
  return { fel: /5-hour|session/i.test(t) ? 'five_hour' : /weekly|week/i.test(t) ? 'seven_day' : /opus|sonnet|fable/i.test(t) ? 'model' : '', pana: candSeReseteaza(t, acum) };
}
/** Ține minte că abonamentul e plin până la `pana`. Fără oră știută, încearcă din nou peste o jumătate de oră. `nou` e true doar prima dată. */
export function marcheazaPlin({ pana = null, fel = '' } = {}, acum = Date.now()) {
  const p = citeste(PLAN), vechi = p.plin?.pana > acum ? p.plin : null, stiut = pana > acum && pana < acum + 8 * 864e5;
  p.plin = stiut ? { pana, stiut: true, fel: fel || vechi?.fel || '' } : vechi ?? { pana: acum + 30 * 60_000, stiut: false, fel }; scrie(PLAN, p);
  return { ...p.plin, nou: !vechi };
}
export function planPlin(acum = Date.now()) { const p = citeste(PLAN).plin; return p?.pana > acum ? p : null; }
export function planLiber() { const p = citeste(PLAN); if (p.plin) { delete p.plin; scrie(PLAN, p); } }
/** Cât la sută din ferestrele planului e folosit (five_hour, seven_day…), cum l-a spus ultima cerere pe abonament. */
export function noteazaLimite(ferestre, acum = Date.now()) { const p = citeste(PLAN); p.limite = { ...(p.limite ?? {}), ...ferestre }; p.limiteLa = acum; scrie(PLAN, p); }
const doua = (n) => String(n).padStart(2, '0');
/** „la 4:00”, „mâine la 9:30” sau „joi la 9:00”. */
export function candRo(ms, acum = new Date()) {
  const d = new Date(ms), ora = `${d.getHours()}:${doua(d.getMinutes())}`, zile = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(acum).setHours(0, 0, 0, 0)) / 864e5);
  return zile <= 0 || (zile === 1 && ms - acum < 12 * 3600_000) ? 'la ' + ora : zile === 1 ? 'mâine la ' + ora : d.toLocaleDateString('ro-RO', { weekday: 'long' }) + ' la ' + ora;
}
export const textPlin = (p, acum = new Date()) => (p?.stiut ? `Abonamentul e plin până ${candRo(p.pana, acum)}` : 'Abonamentul e plin acum');

/* ---------- Plata aleasă cu vorba, pentru puțin timp ---------- */
// Ține doar cât setarea din Setări rămâne cea de atunci: o schimbare făcută de om între timp are ultimul cuvânt.
export function plataTemporara(acum = Date.now()) { const t = citeste(PLAN).temporar; return t?.pana > acum && NUME_PLATA[t.plata] && t.peste === contor().plata ? t.plata : null; }
export function punePlataTemporara(plata, minute = 30, acum = Date.now()) { const p = citeste(PLAN); if (plata) p.temporar = { plata, peste: contor().plata, pana: acum + minute * 60_000 }; else delete p.temporar; scrie(PLAN, p); }

/* ---------- Contorul local ---------- */
export const ciclu = (zi = 1, d = new Date()) => new Date(d.getFullYear(), d.getMonth() - (d.getDate() < zi ? 1 : 0), zi).toLocaleDateString('sv-SE');
/** Ce s-a cheltuit luna asta din cheia API, după contorul aplicației, și plafonul. */
export function contor(acum = new Date()) {
  const c = citeste(CONFIG), k = citeste(CONSUM), zi = c.personal?.ziCredit ?? 1, inCiclu = k.ciclu === ciclu(zi, acum);
  return { cheltuit: inCiclu ? Number(k.dolari) || 0 : 0, cautari: inCiclu ? Number(k.cautari) || 0 : 0, plafon: c.personal?.creditLunar ?? c.plafonLunar ?? 10, zi, plata: c.setari?.plata ?? 'automat', mod: c.setari?.mod ?? 'automat', motor: c.motor ?? null };
}
const bani = (n) => (n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2));

/* ---------- Ultimul răspuns ---------- */
function ultimulRaspuns() {
  let f; try { f = openSync(ISTORIC, 'r'); const n = fstatSync(f).size, cat = Math.min(n, 200_000), b = Buffer.alloc(cat); readSync(f, b, 0, cat, n - cat);
    for (const l of b.toString('utf8').split('\n').reverse()) { try { const x = JSON.parse(l); if (x.model && !x.anunt) return x; } catch {} } } catch {} finally { if (f !== undefined) closeSync(f); }
  return null;
}
/** „Haiku 5.5 · credit plătit · $0.0007” */
export const eticheta = (x) => (x?.model ? [x.model === 'Local' && x.modelLocal ? 'Local (' + x.modelLocal + ')' : x.model, NUME_PORTOFEL[x.portofel], x.portofel === 'api' && x.cost > 0 ? '$' + bani(x.cost) : ''].filter(Boolean).join(' · ') : '');

/* ---------- Starea vie: serverul o dă direct, procesul de unelte o primește la pornire ---------- */
let viu = null;
/** Serverul leagă aici starea de acum și funcția care schimbă plata pentru totdeauna (după acord). */
export function leagaJarvis(o) { viu = o; }
const stareVie = () => { try { return viu?.stare?.() ?? JSON.parse(process.env.JARVIS_STARE || '{}'); } catch { return {}; } };

/** Ce știe Jarvis despre plată: modul, contorul local, plafonul, cât din abonament e folosit și când se eliberează. */
export function desprePlata(acum = new Date()) {
  const k = contor(acum), p = citeste(PLAN), plin = planPlin(acum.getTime()), temp = plataTemporara(acum.getTime()), v = stareVie(), l = p.limiteLa > acum - 6 * 3600_000 ? p.limite ?? {} : {};
  const linii = [`Plata: ${NUME_PLATA[k.plata] ?? k.plata}${temp && temp !== k.plata ? `; pentru puțin timp, la cererea lui: ${NUME_PLATA[temp]}` : ''}.`,
    `Credit plătit, după contorul aplicației: cheltuit luna asta ${bani(k.cheltuit)} $ din plafonul de ${k.plafon} $; rămân cam ${bani(Math.max(0, k.plafon - k.cheltuit))} $.${k.cautari ? ` Căutări pe web plătite din credit luna asta: ${k.cautari}.` : ''} Contorul pornește din nou pe ${k.zi} ale lunii.`,
    'Soldul adevărat al cheii API nu se poate citi din aplicație: se vede în Claude Console, la Billing (console.anthropic.com).'];
  if (v.api === false) linii.push('Nu e pusă nicio cheie API.');
  if (v.abonament === false) linii.push('Abonamentul Claude nu e conectat.');
  else if (plin) linii.push(textPlin(plin, acum) + '. Până atunci, pe Automat, cererile merg pe creditul plătit.');
  else { const f = [l.five_hour != null ? `fereastra de 5 ore ${Math.round(l.five_hour)}%` : '', l.seven_day != null ? `săptămâna ${Math.round(l.seven_day)}%` : ''].filter(Boolean); linii.push(f.length ? `Abonament folosit: ${f.join(', ')}.` : 'Cât din abonament e folosit nu știu încă: aflu la prima cerere plătită din el.'); }
  return linii.join('\n');
}
/** Ce știe Jarvis despre el: versiunea, motorul, modul, cine a răspuns ultima dată, internetul, modelul local, telefonul. */
export function despreMine(acum = new Date()) {
  const k = contor(acum), v = stareVie(), u = ultimulRaspuns();
  return [`Jarvis ${VERSIUNE}. Motor: ${{ claude: 'Claude', chatgpt: 'ChatGPT' }[v.motor ?? k.motor] ?? 'niciunul'}. Unde rulează: ${{ automat: 'Automat', internet: 'Internet', local: 'Local' }[k.mod] ?? k.mod}. Plata: ${NUME_PLATA[k.plata] ?? k.plata}.`,
    v.acum ? `Cererea de acum: ${v.acum}.` : '', u ? `Ultimul răspuns dat: ${eticheta(u)}.` : '',
    v.online === undefined ? '' : `Internet: ${v.online ? 'da' : 'nu'}. Model local: ${v.local ? v.local + ', disponibil' : 'nu e disponibil'}.`,
    v.telefon === undefined ? '' : `Telefon: ${v.telefon ? 'aplicația Jarvis e conectată' + (typeof v.telefon === 'string' ? ' (' + v.telefon + ')' : '') + '; pe telefon lucrezi cu unealta telefon' : 'aplicația Jarvis de pe telefon nu e conectată acum'}.`,
    v.cautare === undefined ? '' : `Căutare pe internet: ${v.cautare ? 'da' : 'nu acum'}.`].filter(Boolean).join('\n');
}

/* ---------- Uneltele ---------- */
/** Aceleași pentru Claude, ChatGPT și modelul local. Schimbarea pentru totdeauna se face doar după cardul de acord, pe care îl arată aplicația. */
export const unelteProprii = () => [
  { nume: 'plata', descriere: 'Din ce se plătesc cererile și cât s-a cheltuit. actiune „citeste”: modul de plată, cheltuiala lunii din contorul local, plafonul, cât din abonament e folosit și când se eliberează. actiune „pune”: schimbă plata (automat, api = creditul plătit, abonament); fără `permanent` ține 30 de minute, cu `permanent: true` rămâne așa și aplicația îi cere întâi acordul. O folosești la „cât mai am”, „cât am cheltuit”, „folosește creditul”, „treci pe abonament”.', citeste: false,
    schema: { type: 'object', required: ['actiune'], properties: { actiune: { type: 'string', enum: ['citeste', 'pune'] }, plata: { type: 'string', enum: Object.keys(NUME_PLATA) }, permanent: { type: 'boolean' } } },
    acordMereu: (a) => (a?.actiune === 'pune' && a.permanent === true && NUME_PLATA[a.plata] ? intrebarePlata(a.plata) : null),
    ruleaza: (a, ctx) => {
      if (a?.actiune !== 'pune') return desprePlata();
      if (!NUME_PLATA[a.plata]) return 'Spune pe ce: automat, api sau abonament.';
      if (a.permanent !== true) { punePlataTemporara(a.plata); return `Bine. Cererea de acum a pornit deja; de la următoarea și timp de 30 de minute plata e pe ${NUME_PLATA[a.plata]}. Apoi revine la ${NUME_PLATA[contor().plata]}.`; }
      if (viu?.punePlata) { viu.punePlata(a.plata, ctx?.emite); return `Gata: plata rămâne pe ${NUME_PLATA[a.plata]} până o schimbă el.`; } // doar în server, după acordul cerut de aplicație
      return contor().plata === a.plata ? `Gata: plata rămâne pe ${NUME_PLATA[a.plata]} până o schimbă el.` : `Nu am schimbat nimic: pentru o schimbare care rămâne e nevoie de acordul lui. Îi spui să scrie „treci definitiv pe ${a.plata === 'api' ? 'credit' : a.plata}” sau să aleagă din Setări, la Model și plată.`;
    } },
  { nume: 'despre_mine', descriere: 'Ce știi despre tine: versiunea aplicației, motorul, modul, ce model și ce portofel au răspuns ultima dată, dacă ai internet, modelul local, telefonul. O folosești când te întreabă de tine, în loc să spui că nu știi.', citeste: true,
    schema: { type: 'object', properties: {} }, ruleaza: () => despreMine() + '\n' + desprePlata() },
];
/** Cardul de acord pentru o schimbare care rămâne. */
export const intrebarePlata = (plata) => ({ intrebare: `Schimb plata pe ${NUME_PLATA[plata]}?`, text: plata === 'api' ? 'Toate cererile se plătesc din creditul plătit, până o schimbi tu. La plafon mă opresc și îți spun.' : plata === 'abonament' ? 'Toate cererile merg pe abonamentul Claude, până o schimbi tu. Când e plin, îți spun și nu trec singur pe credit.' : 'Cererile mici merg pe creditul plătit, lucrările mari pe abonament, iar când abonamentul e plin trec singur pe credit.' });

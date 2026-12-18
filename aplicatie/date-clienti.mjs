// „Date de clienți doar pe API” (Setări › Confidențialitate): cererile care ating date de clienți merg pe cheia API Claude,
// unde termenii comerciali Anthropic includ contractul de prelucrare (DPA), nu pe abonament (termeni de consumator, fără DPA).
// Recunoașterea e după reguli simple, fără model: agentul ales, cuvintele cererii, numele și adresele clienților din evidență.
// Informare, nu consultanță juridică.
import { citeste, simplu } from './clienti.mjs';

/** Agenții care lucrează mereu cu date de clienți. */
export const AGENTI_CLIENTI = new Set(['clienti', 'gmail', 'documente', 'aliasmail', 'yahoo']);
const CUVINTE = /\b(client(a|ul|ului|ii|ilor|i|e|ei)?|buget(ul|e|ele)?|contract(ul|e|ele|ului)?|factur(a|i|ile|ii)|ofert(a|e|ele|ei)|devize?|mail(ul|uri|urile)?|e-?mail(ul|uri)?|gdpr|date personale)\b/;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const CALE = /(^|[\\/])(clien[tț]i|contracte|oferte|facturi)([\\/]|$)/i;

/**
 * Atinge cererea date de clienți?
 * @param {string} text @param {{agent?: string|null, clienti?: {nume: string, email?: string}[]}} o `clienti` vine din evidență (altul doar la teste)
 * @returns {string} motivul, sau '' dacă nu
 */
export function atingeDateClienti(text, { agent = null, clienti } = {}) {
  if (agent && AGENTI_CLIENTI.has(agent)) return 'agent';
  const brut = String(text ?? ''), t = simplu(brut);
  if (CUVINTE.test(t)) return 'cuvant';
  if (EMAIL.test(brut)) return 'adresa';
  if (brut.split(/\s+/).some((x) => CALE.test(x.replace(/^["'„]|["'”]$/g, '')))) return 'cale';
  let lista = clienti; if (!lista) { try { lista = citeste().clienti; } catch { lista = []; } }
  for (const c of lista ?? []) {
    const n = simplu(c.nume); if (n.length >= 3 && new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(t)) return 'nume';
    if (c.email && t.includes(simplu(c.email))) return 'adresa';
  }
  return '';
}

/**
 * Mută pe API o decizie care ar fi mers pe abonament, dacă cererea atinge date de clienți și setarea e pornită.
 * Agenții care merg doar cu abonamentul (conectorii claude.ai, de exemplu Gmail) rămân pe el: acolo datele trec oricum prin contul claude.ai; motivul se vede sub răspuns.
 * @returns {{d: object} | {eroare: string}}
 */
export function aplicaDateClienti(d, s, { pornit, motiv, numeAgent = 'Agentul', text = '' }) {
  if (!pornit || !motiv || d.portofel !== 'abonament') return { d };
  // Lucrul cu mailul însuși („am mailuri noi?”, „caută mailul cu factura”) rămâne la contul de mail, care merge doar prin claude.ai; motivul se vede sub răspuns.
  if (d.doarAbonament && (motiv === 'agent' || /\b(e-?mail\w*|mail\w*|inbox|gmail|yahoo|posta)\b/.test(simplu(text)))) return { d: { ...d, dece: `${numeAgent} merge doar cu abonamentul; datele trec prin contul claude.ai` } };
  // Un agent care merge doar cu abonamentul (conectorii claude.ai, de exemplu Mail › Facturi) ar trimite datele de clienți prin contul de consumator:
  // cu setarea pornită, cererea o face Jarvis însuși, pe cheia API, fără acel agent (QA R22). Fără cheie sau fără credit, o spune limpede.
  if (d.doarAbonament) {
    if (!s.api || !(s.creditApi > 0)) return { eroare: `Cererea atinge date de clienți, iar „Date de clienți doar pe cheia Claude” e pornit. ${numeAgent} merge doar cu abonamentul, deci nu-l folosesc${!s.api ? ', și nu e pusă nicio cheie API' : ', iar creditul plătit e la plafon'}. Pune o cheie sau ridică plafonul din Setări, ori oprește setarea din Setări › Confidențialitate.` };
    return { d: { ...d, agent: null, doarAbonament: false, pasi: [], portofel: 'api', dece: `date de clienți: ${numeAgent} merge doar cu abonamentul, așa că am răspuns eu, pe API` } };
  }
  if (!s.api) return { eroare: 'Cererea atinge date de clienți, iar „Date de clienți doar pe cheia Claude” e pornit, dar nu e pusă nicio cheie Claude. Pune una din Setări sau oprește setarea din Setări › Confidențialitate.' };
  if (!(s.creditApi > 0)) return { eroare: 'Cererea atinge date de clienți și merge doar pe cheia Claude, dar creditul plătit e la plafon. Ridică plafonul din Setări sau oprește setarea din Setări › Confidențialitate.' };
  return { d: { ...d, portofel: 'api', dece: 'date de clienți' } };
}

// Mascarea datelor sensibile înainte să plece la model: IBAN, numere de card, CNP, telefoane, adrese de mail, parole și chei.
// Fiecare valoare găsită devine un semn ca [IBAN_1]; semnul rămâne la fel în toată cererea, iar răspunsul și uneltele de pe calculator primesc înapoi valoarea adevărată.
// Harta semn → valoare stă doar în memorie, cât ține cererea. Setarea pe tip de date e în Atelier › Mascare (atelier.json).
import { AsyncLocalStorage } from 'node:async_hooks';
import { setariAtelier } from './atelier-setari.mjs';

/* ---------- Verificări ---------- */
const cifre = (s) => s.replace(/\D/g, '');
/** IBAN valid după cifra de control (mod 97). */
export function ibanValid(s) {
  const t = s.replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(t)) return false;
  const r = (t.slice(4) + t.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55)); let m = 0; for (const c of r) m = (m * 10 + +c) % 97; return m === 1;
}
/** Număr de card valid după Luhn, 13–19 cifre. */
export function cardValid(s) { const d = cifre(s); if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false; let sum = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; } return sum % 10 === 0; }
/** CNP valid: sex/secol, dată, județ și cifra de control. */
export function cnpValid(s) {
  if (!/^[1-9]\d{12}$/.test(s)) return false; const k = '279146358279'; let sum = 0; for (let i = 0; i < 12; i++) sum += +s[i] * +k[i];
  const c = sum % 11 === 10 ? 1 : sum % 11; if (c !== +s[12]) return false;
  const luna = +s.slice(3, 5), zi = +s.slice(5, 7), jud = +s.slice(7, 9); return luna >= 1 && luna <= 12 && zi >= 1 && zi <= 31 && ((jud >= 1 && jud <= 52) || jud === 70 || jud === 51 || jud === 52);
}

/* ---------- Tiparele, în ordinea în care se caută ---------- */
// Parolele și cheile întâi (o cheie poate conține cifre care ar arăta a telefon), apoi ce are verificare (IBAN, CNP, card), apoi mailul și telefonul.
export const TIPARE = [
  { tip: 'parola', eticheta: 'PAROLA', re: /\b(?:sk-ant-[\w-]{10,}|sk-(?:proj-)?[\w-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,}|AIza[\w-]{30,})/g, grup: 0 },
  { tip: 'parola', eticheta: 'PAROLA', re: /\b(?:parol[aăe]|password|passwd|pass|pwd|parola\s+de\s+acces|cod(?:ul)?\s+pin|pin|token|api[ _-]?key|cheia(?:\s+api)?|secret)\b\s*(?:este|e|is|=|:|-)?\s*[„"'`]?([^\s"'”`,;]{4,128})/gi, grup: 1 },
  { tip: 'iban', eticheta: 'IBAN', re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g, grup: 0, ok: ibanValid },
  { tip: 'cnp', eticheta: 'CNP', re: /(?<!\d)[1-9]\d{12}(?!\d)/g, grup: 0, ok: cnpValid },
  { tip: 'card', eticheta: 'CARD', re: /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g, grup: 0, ok: cardValid },
  { tip: 'email', eticheta: 'EMAIL', re: /\b[\w.%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,24}\b/g, grup: 0 },
  { tip: 'telefon', eticheta: 'TELEFON', re: /(?<![\w+])(?:(?:\+|00)\d{1,3}[ .-]?)?(?:\(?0\)?[ .-]?)?[237]\d{2}[ .-]?\d{3}[ .-]?\d{3}(?!\d)|(?<![\w+])(?:\+|00)\d{1,3}(?:[ .-]?\d{2,4}){2,4}(?!\d)/g, grup: 0, ok: (s) => cifre(s).length >= 9 && cifre(s).length <= 15 },
];
const SEMN = /\[(PAROLA|IBAN|CNP|CARD|EMAIL|TELEFON)_(\d{1,3})\]/g;

/** O mască nouă: aceeași valoare primește mereu același semn. `tipuri`: ce se caută (implicit din setări). */
export function creeaza(tipuri = activ(), { laPrima = null } = {}) {
  let anuntat = false; const valoare = new Map(), semnPentru = new Map(), numar = {}, gasite = {};
  const semn = (tip, eticheta, v) => { if (semnPentru.has(v)) return semnPentru.get(v); numar[eticheta] = (numar[eticheta] ?? 0) + 1; const s = `[${eticheta}_${numar[eticheta]}]`; semnPentru.set(v, s); valoare.set(s, v); gasite[tip] = (gasite[tip] ?? 0) + 1; return s; };
  const ascunde = (text) => {
    if (typeof text !== 'string' || !text || !tipuri.length) return text;
    let t = text;
    for (const p of TIPARE) {
      if (!tipuri.includes(p.tip)) continue;
      t = t.replace(p.re, (...m) => {
        const tot = m[0], v = p.grup ? m[p.grup] : tot; if (!v || SEMN.test(v) || (p.ok && !p.ok(v))) { SEMN.lastIndex = 0; return tot; } SEMN.lastIndex = 0;
        const v0 = v.replace(/[.,;:)]+$/, ''); const s = semn(p.tip, p.eticheta, v0); return p.grup ? tot.replace(v0, s) : tot.replace(v0, s);
      });
    }
    if (!anuntat && valoare.size && laPrima) { anuntat = true; try { laPrima({ ...gasite }); } catch {} }
    return t;
  };
  const arata = (text) => (typeof text === 'string' && valoare.size ? text.replace(SEMN, (s) => valoare.get(s) ?? s) : text);
  const aratAdanc = (x) => (typeof x === 'string' ? arata(x) : Array.isArray(x) ? x.map(aratAdanc) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, aratAdanc(v)])) : x);
  return { ascunde, arata, aratAdanc, gasite: () => ({ ...gasite }), are: () => valoare.size > 0 };
}
/** Tipurile pornite din setări; nimic dacă mascarea e oprită. */
export function activ() { try { const m = setariAtelier().mascare; return m.pornit ? Object.entries(m.tipuri).filter(([, v]) => v).map(([k]) => k) : []; } catch { return []; } }

/** Textul care vine pe bucăți: un semn rupt între două bucăți se ține până se întregește. */
export function fluxArata(masca) {
  let rest = '';
  return { bucata(b) { let t = rest + b; rest = ''; const i = t.lastIndexOf('['); if (i >= 0 && !t.includes(']', i) && t.length - i <= 14 && /^\[[A-Z]*_?\d*$/.test(t.slice(i))) { rest = t.slice(i); t = t.slice(0, i); } return masca.arata(t); }, gol() { const r = rest; rest = ''; return masca.arata(r); } };
}

/* ---------- Legarea de o cerere ---------- */
const cerere = new AsyncLocalStorage();
/** Ascunde în textul care pleacă acum la model, cu masca cererii în curs. Fără cerere în curs (sau mascarea oprită), textul rămâne. */
export const ascunde = (text) => cerere.getStore()?.ascunde(text) ?? text;
/** Masca cererii în curs, dacă există. */
export const curenta = () => cerere.getStore() ?? null;

/**
 * Rulează `f(o)` cu o mască pentru cererea aceasta: evenimentele spre ecrane (`o.emite`) și intrările uneltelor aprobate (`o.cereAcord`) primesc valorile adevărate.
 */
// Masca fiecărei lucrări în curs, după id: unealta telefon vine pe alt drum (un POST local), dar trebuie să trimită telefonului numărul adevărat (QA A2).
const peLucrare = new Map();
/** Valorile adevărate pentru lucrarea `id`, dacă a ascuns ceva; altfel `x` neschimbat. */
export const arataPentru = (id, x) => peLucrare.get(id)?.aratAdanc(x) ?? x;
export function cuMasca(o, f) {
  const tipuri = activ(); if (!tipuri.length) return f(o);
  // Ce s-a ascuns se spune o dată, chiar când pleacă cererea, înaintea oricărui text: doar tipurile și câte, niciodată valorile.
  const m = creeaza(tipuri, { laPrima: (g) => o.emite({ tip: 'unealta', nume: 'date ascunse: ' + Object.entries(g).map(([k, n]) => `${k} ×${n}`).join(', ') }) }), flux = fluxArata(m);
  const emite = (e) => {
    if (e?.tip === 'text') { const b = flux.bucata(e.bucata ?? ''); if (b) o.emite({ ...e, bucata: b }); return; }
    const r = flux.gol(); if (r) o.emite({ tip: 'text', bucata: r });
    o.emite(m.aratAdanc(e));
  };
  const cereAcord = o.cereAcord ? (unealta, intrare, x) => o.cereAcord(unealta, m.aratAdanc(intrare), x) : o.cereAcord;
  if (o.lucrare) peLucrare.set(o.lucrare, m);
  const gata = () => { if (o.lucrare && peLucrare.get(o.lucrare) === m) peLucrare.delete(o.lucrare); };
  let r; try { r = cerere.run(m, () => f({ ...o, emite, cereAcord })); } catch (e) { gata(); throw e; }
  return r && typeof r.then === 'function' ? r.finally(gata) : (gata(), r);
}

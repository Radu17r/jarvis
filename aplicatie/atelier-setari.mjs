// Setările Atelierului (markere, transcriere, generări, programări, dictare, mascarea datelor), într-un singur fișier din folderul de date: atelier.json.
// Fiecare parte își citește aici setările; schimbările trec prin verificaAtelier, care aruncă un mesaj pentru om dacă ceva nu e bun.
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
export const FISIER = join(PRIVAT, 'atelier.json');
export const TIPURI_MASCA = ['iban', 'card', 'cnp', 'telefon', 'email', 'parola'];
export const IMPLICITE = {
  // Mascarea e pornită din start pentru tot ce e sigur sensibil; telefonul și mailul se pot opri dacă încurcă.
  mascare: { pornit: true, tipuri: { iban: true, card: true, cnp: true, telefon: true, email: true, parola: true } },
  transcriere: { limba: 'ro', traducere: '', langa: true, noaptea: true },
  generari: { dosar: '', tipar: 'higgsfield, hf_', pret: 0, pornit: true },
  dictare: { pornit: false, tasta: { mod: 3, vk: 0x44, nume: 'Ctrl+Alt+D' }, rescrie: { mod: 3, vk: 0x52, nume: 'Ctrl+Alt+R' } },
  markere: { culoare: 'rosu' },
  // Trierea foto: câte stele primesc pozele păstrate și unde se scriu notele (lângă RAW-uri, doar fișiere noi, sau în dosarul Jarvis).
  triere: { stele: 3, unde: 'langa', ochi: true },
};
const copie = (o) => JSON.parse(JSON.stringify(o));
const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
let cache = null;

export function setariAtelier() {
  if (cache) return copie(cache);
  let d = {}; try { if (existsSync(FISIER)) d = parseJson(readFileSync(FISIER, 'utf8')) ?? {}; } catch { d = {}; }
  const r = copie(IMPLICITE);
  for (const k of Object.keys(r)) if (eObiect(d[k])) for (const [c, v] of Object.entries(d[k])) if (c in r[k]) r[k][c] = eObiect(r[k][c]) && eObiect(v) ? { ...r[k][c], ...v } : v;
  cache = r; return copie(r);
}

const tasta = (t, nume) => {
  if (!eObiect(t)) throw new Error(`Tasta pentru ${nume} nu e bună.`);
  const mod = Number(t.mod), vk = Number(t.vk), n = String(t.nume ?? '').slice(0, 30);
  if (!Number.isInteger(mod) || mod < 1 || mod > 15 || !Number.isInteger(vk) || vk < 8 || vk > 254 || !n) throw new Error(`Tasta pentru ${nume} trebuie să aibă cel puțin Ctrl, Alt, Shift sau Win și o tastă.`);
  return { mod, vk, nume: n };
};
/** Verifică o schimbare și o întoarce curățată. Aruncă erori cu mesaj pentru om. */
export function verificaAtelier(o) {
  if (!eObiect(o)) throw new Error('Setările nu sunt bune.');
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    if (!(k in IMPLICITE) || !eObiect(v)) throw new Error('Setare necunoscută: ' + k);
    r[k] = {};
    for (const [c, x] of Object.entries(v)) {
      if (!(c in IMPLICITE[k])) throw new Error(`Setare necunoscută: ${k}.${c}`);
      const cale = k + '.' + c;
      if (cale === 'mascare.tipuri') { if (!eObiect(x)) throw new Error('Tipurile de date nu sunt bune.'); r[k][c] = {}; for (const [t, b] of Object.entries(x)) { if (!TIPURI_MASCA.includes(t)) throw new Error('Tip de date necunoscut: ' + t); r[k][c][t] = b === true; } continue; }
      if (['mascare.pornit', 'transcriere.langa', 'transcriere.noaptea', 'generari.pornit', 'dictare.pornit'].includes(cale)) { r[k][c] = x === true; continue; }
      if (cale === 'transcriere.limba') { if (!['ro', 'en', 'auto'].includes(x)) throw new Error('Limba transcrierii: ro, en sau auto.'); r[k][c] = x; continue; }
      if (cale === 'transcriere.traducere') { if (!['', 'ro', 'en'].includes(x)) throw new Error('Traducerea: în română, în engleză sau deloc.'); r[k][c] = x; continue; }
      if (cale === 'generari.dosar') {
        const d = String(x ?? '').trim(); if (d && !isAbsolute(d)) throw new Error('Scrie calea completă a dosarului de descărcări.');
        if (d) { let e = false; try { e = statSync(d).isDirectory(); } catch {} if (!e) throw new Error('Nu găsesc dosarul ' + d); }
        r[k][c] = d; continue;
      }
      if (cale === 'generari.tipar') { const t = String(x ?? '').trim().slice(0, 60); if (!t) throw new Error('Scrie un cuvânt din numele fișierelor generate (de exemplu higgsfield).'); r[k][c] = t; continue; }
      if (cale === 'generari.pret') { const n = Number(String(x).replace(',', '.')); if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error('Prețul unei generări, în dolari, între 0 și 1000.'); r[k][c] = Math.round(n * 1e4) / 1e4; continue; }
      if (cale === 'dictare.tasta' || cale === 'dictare.rescrie') { r[k][c] = tasta(x, c === 'tasta' ? 'dictare' : 'rescriere'); continue; }
      if (cale === 'triere.stele') { const n = Number(x); if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error('Pozele păstrate primesc între 1 și 5 stele.'); r[k][c] = n; continue; }
      if (cale === 'triere.unde') { if (!['langa', 'jarvis'].includes(x)) throw new Error('Notele se scriu lângă poze sau în dosarul Jarvis.'); r[k][c] = x; continue; }
      if (cale === 'triere.ochi') { r[k][c] = x === true; continue; }
      if (cale === 'markere.culoare') { if (!['rosu', 'galben', 'verde', 'albastru', 'mov'].includes(x)) throw new Error('Culoare necunoscută.'); r[k][c] = x; continue; }
    }
  }
  return r;
}
/** Pune o schimbare și o scrie pe disc. Întoarce setările întregi. */
export function puneSetariAtelier(o) {
  const v = verificaAtelier(o), s = setariAtelier();
  for (const [k, x] of Object.entries(v)) for (const [c, y] of Object.entries(x)) s[k][c] = eObiect(s[k][c]) && eObiect(y) && c !== 'tasta' && c !== 'rescrie' ? { ...s[k][c], ...y } : y;
  const d = s.dictare; if (d.tasta.mod === d.rescrie.mod && d.tasta.vk === d.rescrie.vk) throw new Error('Dictarea și rescrierea au nevoie de taste diferite.');
  mkdirSync(PRIVAT, { recursive: true }); writeFileSync(FISIER + '.nou', JSON.stringify(s, null, 1)); renameSync(FISIER + '.nou', FISIER);
  cache = s; return copie(s);
}
export const _test = { uita: () => { cache = null; } };

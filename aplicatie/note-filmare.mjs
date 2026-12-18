// Cutia neagră a filmării: notele dictate în timpul filmării (de pe telefon, din cască sau spuse lui Jarvis) primesc ora exactă,
// iar seara se potrivesc cu clipurile după ora lor: nota merge la clipul în timpul căruia a fost spusă, sau la cel dinainte, dacă ai vorbit între duble.
// Clipurile doar se citesc (numele, ora, durata). Lista ajunge în folderul de lucru al lui Jarvis, ca .md și .csv.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { PRIVAT, config } from './config.mjs';
import { listeaza } from './card.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const FISIER = join(PRIVAT, 'note-filmare.json'), MAX = 3000;
export const CLIPURI = /\.(mp4|mov|mxf|mts|m2ts|avi|mkv|braw|r3d|crm|insv|360|lrf|wav)$/i;

/* ---------- Notele ---------- */
const citeste = () => { try { const o = parseJson(readFileSync(FISIER, 'utf8')); return Array.isArray(o) ? o : []; } catch { return []; } };
const scrie = (l) => { writeFileSync(FISIER + '.nou', JSON.stringify(l)); renameSync(FISIER + '.nou', FISIER); };
/** Toate notele, cele mai noi întâi. */
export const note = () => citeste().sort((a, b) => Date.parse(b.la) - Date.parse(a.la));
/** O notă nouă, cu ora de acum (sau `la`, dacă vine de pe telefon cu ora la care a fost spusă). */
export function adaugaNota({ text, la, deLa = 'calculator' }, acum = Date.now()) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 600); if (!t) throw new Error('Nota e goală.');
  // Ora venită de pe telefon e crezută doar dacă e din ultimele 12 ore: altfel e a calculatorului.
  const cand = Date.parse(la), ora = Number.isFinite(cand) && cand <= acum + 60_000 && cand > acum - 12 * 3600e3 ? cand : acum;
  const n = { id: randomUUID(), la: new Date(ora).toISOString(), text: t, deLa: deLa === 'telefon' ? 'telefon' : 'calculator' };
  scrie([...citeste(), n].slice(-MAX)); return n;
}
export function stergeNota(id) { const l = citeste(), r = l.filter((n) => n.id !== String(id ?? '')); if (r.length === l.length) throw new Error('Nu găsesc nota aceasta.'); scrie(r); }

/* ---------- Clipurile ---------- */
/** Din ce spune ffprobe: { durata (s), creat (ms) }. */
export function dinFfprobe(text) {
  let o; try { o = JSON.parse(text); } catch { return { durata: null, creat: null }; }
  const d = Number(o?.format?.duration), c = Date.parse(o?.format?.tags?.creation_time ?? '');
  return { durata: Number.isFinite(d) && d > 0 ? d : null, creat: Number.isFinite(c) && c > 0 ? c : null };
}
const probeaza = (ffprobe, cale) => new Promise((gata) => execFile(ffprobe, ['-v', 'quiet', '-print_format', 'json', '-show_entries', 'format=duration:format_tags=creation_time', cale], { windowsHide: true, timeout: 20_000 }, (e, out) => gata(e ? { durata: null, creat: null } : dinFfprobe(out))));
/**
 * Clipurile dintr-un dosar, cu începutul și sfârșitul în ora camerei: [{ nume, rel, de, pana, sursa: 'ffprobe' | 'fisier' }].
 * Fără ffprobe, ora e cea a fișierului (camerele o scriu la sfârșitul înregistrării); fără durată, clipul e doar o clipă.
 */
export async function clipuri(dosar, { ffprobe = null, probe = probeaza } = {}) {
  const l = (await listeaza(dosar)).filter((f) => !f.eroare && CLIPURI.test(f.rel)), r = [];
  for (const f of l) {
    const p = ffprobe ? await probe(ffprobe, f.cale) : { durata: null, creat: null }, dur = p.durata ?? 0;
    const de = p.creat ?? f.mtime - dur * 1000;
    r.push({ nume: basename(f.rel), rel: f.rel, de, pana: de + dur * 1000, durata: dur, sursa: p.creat ? 'ffprobe' : 'fisier' });
  }
  return r.sort((a, b) => a.de - b.de);
}

/* ---------- Potrivirea ---------- */
/**
 * Pune fiecare notă la clipul ei. `decalajSec`: cu cât e ceasul camerei înaintea celui real. `fereastraMin`: cât după sfârșitul unui clip o notă mai e a lui.
 * Întoarce { clipuri: [{ …clip, deReal, panaReal, note: [{ …nota, fel: 'in' | 'dupa', laSec }] }], fara: [note nepotrivite din perioada filmării] }.
 */
export function potriveste(listaClipuri, listaNote, { decalajSec = 0, fereastraMin = 10, margineMin = 60 } = {}) {
  const c = listaClipuri.map((x) => ({ ...x, deReal: x.de - decalajSec * 1000, panaReal: x.pana - decalajSec * 1000, note: [] })).sort((a, b) => a.deReal - b.deReal);
  if (!c.length) return { clipuri: [], fara: [] };
  const inceput = c[0].deReal - margineMin * 60e3, sfarsit = c[c.length - 1].panaReal + margineMin * 60e3, fara = [];
  for (const n of [...listaNote].sort((a, b) => Date.parse(a.la) - Date.parse(b.la))) {
    const t = Date.parse(n.la); if (!(t >= inceput && t <= sfarsit)) continue;
    const in_ = c.find((x) => t >= x.deReal && t <= Math.max(x.panaReal, x.deReal + 1000));
    if (in_) { in_.note.push({ ...n, fel: 'in', laSec: Math.max(0, Math.round((t - in_.deReal) / 1000)) }); continue; }
    const inainte = c.filter((x) => x.panaReal <= t).pop();
    if (inainte && t - inainte.panaReal <= fereastraMin * 60e3) inainte.note.push({ ...n, fel: 'dupa', laSec: null }); else fara.push(n);
  }
  return { clipuri: c, fara };
}
const ora = (ms) => new Date(ms).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
/** Lista în markdown și în CSV (cu „;”, cum o deschide Excel în română). */
export function texte(rez, { dosar, decalajSec }) {
  const cu = rez.clipuri.filter((x) => x.note.length), md = [`# Note de filmare: ${basename(dosar)}`, '', `Clipurile din ${dosar}. Ceasul camerei: ${decalajSec ? `${decalajSec > 0 ? '+' : ''}${decalajSec} s față de ora reală` : 'socotit corect'}. ${cate(rez.clipuri.length, '1 clip', 'clipuri')}, ${cu.length} cu note.`, ''];
  for (const c of cu) { md.push(`## ${c.nume}`, `${ora(c.deReal)}–${ora(c.panaReal)}${c.sursa === 'fisier' ? ' (ora fișierului)' : ''}`, ''); for (const n of c.note) md.push(`- ${n.fel === 'in' ? `la ${mmss(n.laSec)} în clip` : 'între duble, după clip'} (${ora(Date.parse(n.la))}): ${n.text}`); md.push(''); }
  if (rez.fara.length) { md.push('## Fără clip', ''); for (const n of rez.fara) md.push(`- ${ora(Date.parse(n.la))}: ${n.text}`); md.push(''); }
  const rand = ['clip;inceput;sfarsit;unde;ora notei;nota'];
  for (const c of cu) for (const n of c.note) rand.push([csv(c.rel), csv(ora(c.deReal)), csv(ora(c.panaReal)), csv(n.fel === 'in' ? mmss(n.laSec) : 'după clip'), csv(new Date(n.la).toLocaleString('ro-RO')), csv(n.text)].join(';'));
  for (const n of rez.fara) rand.push(['""', '""', '""', csv('fără clip'), csv(new Date(n.la).toLocaleString('ro-RO')), csv(n.text)].join(';'));
  return { md: md.join('\n'), csv: '﻿' + rand.join('\r\n') + '\r\n' };
}
/** Potrivește notele cu clipurile din `dosar` și scrie lista în folderul de lucru. Întoarce { clipuri, cuNote, note, fara, md, csv }. */
export async function faLista(dosar, { decalajSec = 0, fereastraMin = 10, ffprobe = null, iesire = join(config().folder || PRIVAT, 'Note filmare') } = {}) {
  const c = await clipuri(dosar, { ffprobe }); if (!c.length) throw new Error('Nu am găsit clipuri video în dosarul acesta.');
  const rez = potriveste(c, citeste(), { decalajSec, fereastraMin }), t = texte(rez, { dosar, decalajSec }), nume = basename(dosar).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'clipuri';
  mkdirSync(iesire, { recursive: true });
  const md = join(iesire, `${nume} - note filmare.md`), cs = join(iesire, `${nume} - note filmare.csv`);
  for (const [f, x] of [[md, t.md], [cs, t.csv]]) { writeFileSync(f + '.nou', x); renameSync(f + '.nou', f); }
  return { clipuri: c.length, cuNote: rez.clipuri.filter((x) => x.note.length).length, note: rez.clipuri.reduce((s, x) => s + x.note.length, 0), fara: rez.fara.length, md, csv: cs, faraFfprobe: !ffprobe };
}
/** Decalajul ceasului camerei, din ce arăta camera când a filmat ceasul telefonului: „14:03:20” pe cameră când telefonul arăta „14:02:05” → +75 s. */
export function decalajDin(oraCamera, oraReala) {
  const s = (t) => { const m = String(t ?? '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : null; };
  const a = s(oraCamera), b = s(oraReala); if (a == null || b == null) throw new Error('Scrie orele ca 14:03:20.');
  let d = a - b; if (d > 43200) d -= 86400; if (d < -43200) d += 86400; return d;
}
export const _test = { FISIER };

// Urmărirea randărilor și a exporturilor: privește dosarele alese și anunță când un fișier nou a terminat de crescut, când a rămas pe loc sau când a eșuat.
// Doar citește: listează dosarele, se uită la mărime și la dată și întreabă ffprobe cât ține clipul. Nu deschide proiecte, nu mută și nu șterge nimic.
// Higgsfield nu are un proces pe calculator: se vede prin fișierele descărcate, dacă dosarul lor e pe listă.
import { ceasActiv } from './module.mjs';
import { execFile } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PRIVAT } from './config.mjs';
import { setariMedia } from './media-setari.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const FISIER = join(PRIVAT, 'randari.json'), PASTREZ = 60;
// Ce socotim export: clipuri și sunet. Bucățile de lucru ale programelor (m4v + aac la Media Encoder, .tmp, .part, .crdownload) nu intră.
export const EXTENSII = ['mp4', 'mov', 'mxf', 'mkv', 'avi', 'webm', 'wav', 'mp3', 'flac', 'gif'];
const VIDEO = ['mp4', 'mov', 'mxf', 'mkv', 'avi', 'webm'];
const ext = (c) => extname(c).slice(1).toLowerCase();
export const eVideo = (cale) => VIDEO.includes(ext(cale));
// Programele care exportă; numele procesului, fără .exe, cu litere mici.
export const PROGRAME = { 'adobe premiere pro': 'Premiere Pro', 'adobe media encoder': 'Media Encoder', afterfx: 'After Effects', aerender: 'After Effects', 'topaz video ai': 'Topaz Video AI', 'topaz video': 'Topaz Video', 'topaz photo ai': 'Topaz Photo AI', resolve: 'DaVinci Resolve', handbrake: 'HandBrake', ffmpeg: 'ffmpeg' };

/* ---------- Ce e pe disc și ce rulează ---------- */
/** Fișierele-export dintr-un dosar și din subdosarele lui directe: [{ cale, marime, mtime }]. Un dosar care lipsește (disc scos) dă null. */
export async function instantaneu(dosar, { adanc = 1, limita = 3000 } = {}) {
  const r = [];
  async function intra(d, nivel) {
    let intrari; try { intrari = await readdir(d, { withFileTypes: true }); } catch { return nivel === 0 ? null : undefined; }
    for (const x of intrari) {
      if (r.length >= limita) return;
      if (x.isDirectory()) { if (nivel < adanc && !x.name.startsWith('.') && !x.name.startsWith('$')) await intra(join(d, x.name), nivel + 1); continue; }
      if (!x.isFile() || !EXTENSII.includes(ext(x.name))) continue;
      const s = await stat(join(d, x.name)).catch(() => null); if (s) r.push({ cale: join(d, x.name), marime: s.size, mtime: Math.round(s.mtimeMs) });
    }
  }
  return (await intra(dosar, 0)) === null ? null : r;
}
/** Din lista de procese a Windows (tasklist, CSV): numele programelor de export care rulează. */
export function dinTasklist(text) {
  const r = new Set();
  for (const l of String(text ?? '').split(/\r?\n/)) { const m = l.match(/^"([^"]+?)(?:\.exe)?"/i), n = m && PROGRAME[m[1].toLowerCase()]; if (n) r.add(n); }
  return [...r];
}
export const procese = () => new Promise((gata) => execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 15_000, maxBuffer: 4 * 1048576 }, (e, out) => gata(e ? [] : dinTasklist(out))));

/* ---------- Logica, fără disc și fără ceas ---------- */
/** Starea goală a unei urmăriri. */
export const stareNoua = () => ({ vazute: new Map(), active: new Map(), pornite: new Set() });
/**
 * Compară un dosar cu ce se știa. Prima privire doar ține minte ce e acolo; un fișier atins în ultimele secunde e socotit export în curs.
 * Întoarce { incepute: [activ], candidati: [activ], disparute: [activ] }: candidații nu s-au mai schimbat de `stabilSec` și trebuie verificați.
 */
export function observa(st, dosar, fisiere, { acum, stabilSec = 20 }) {
  const prima = !st.pornite.has(dosar), incepute = [], candidati = [], disparute = [], aici = new Set();
  st.pornite.add(dosar);
  for (const f of fisiere) {
    aici.add(f.cale); const v = st.vazute.get(f.cale); let a = st.active.get(f.cale);
    const schimbat = !v || v.marime !== f.marime || v.mtime !== f.mtime;
    st.vazute.set(f.cale, { marime: f.marime, mtime: f.mtime });
    if (prima && !a) { if (acum - f.mtime < stabilSec * 1000) { a = { cale: f.cale, dosar, inceput: f.mtime, marime: f.marime, schimbat: acum, viteza: 0 }; st.active.set(f.cale, a); incepute.push(a); } continue; }
    if (schimbat) {
      if (!a) { a = { cale: f.cale, dosar, inceput: acum, marime: f.marime, schimbat: acum, viteza: 0 }; st.active.set(f.cale, a); incepute.push(a); }
      else { const dt = (acum - a.schimbat) / 1000; if (dt > 0 && f.marime > a.marime) a.viteza = Math.round((f.marime - a.marime) / dt); a.marime = f.marime; a.schimbat = acum; if (a.blocat) { a.blocat = false; a.reluat = true; } }
    } else if (a && acum - a.schimbat >= stabilSec * 1000) candidati.push(a);
  }
  for (const a of [...st.active.values()]) if (a.dosar === dosar && !aici.has(a.cale)) { st.active.delete(a.cale); st.vazute.delete(a.cale); disparute.push(a); }
  for (const c of [...st.vazute.keys()]) if (!aici.has(c) && c.startsWith(dosar)) st.vazute.delete(c);
  return { incepute, candidati, disparute };
}
/**
 * Hotărăște ce e cu un fișier care nu s-a mai schimbat. `proba`: ce a spus ffprobe ({ ok, durata… }), sau null dacă nu avem ffprobe ori nu e clip.
 * Întoarce 'gata', 'asteapta', 'blocat' sau 'esuat' (cu `motiv`: 'gol' sau 'neterminat').
 */
export function hotaraste(a, proba, { acum, exportActiv = false, stabilSec = 20, blocatMin = 10 }) {
  const liniste = acum - a.schimbat, blocat = liniste >= blocatMin * 60_000;
  if (!a.marime) return blocat ? { fel: 'esuat', motiv: 'gol' } : { fel: 'asteapta' };
  if (!proba || proba.ok) return { fel: 'gata' };
  // Fișierul nu se poate citi încă: programul poate scrie sfârșitul la urmă sau exportul a murit.
  if (exportActiv) return blocat ? { fel: 'blocat' } : { fel: 'asteapta' };
  return liniste >= Math.max(3 * stabilSec * 1000, 60_000) ? { fel: 'esuat', motiv: 'neterminat' } : { fel: 'asteapta' };
}

/* ---------- Lista „Randări” ---------- */
let lista = null;
const incarca = () => { if (lista) return lista; try { const o = parseJson(readFileSync(FISIER, 'utf8')); lista = o?.v === 1 && Array.isArray(o.lista) ? o.lista : []; } catch { lista = []; } return lista; };
const salveaza = () => { try { writeFileSync(FISIER + '.nou', JSON.stringify({ v: 1, lista })); renameSync(FISIER + '.nou', FISIER); } catch (e) { console.error(e); } };
const rand = (cale) => incarca().find((r) => r.cale === cale && ['lucru', 'blocat'].includes(r.stare));
function noteaza(a, schimbari) {
  let r = rand(a.cale);
  if (!r) { r = { id: randomUUID().slice(0, 12), cale: a.cale, nume: basename(a.cale), dosar: a.dosar, stare: 'lucru', inceput: a.inceput }; incarca().unshift(r); if (lista.length > PASTREZ) lista.length = PASTREZ; }
  Object.assign(r, { marime: a.marime, viteza: a.viteza }, schimbari); salveaza(); return r;
}
/** Lista pentru ecran, cele mai noi întâi. `cuCai`: doar pagina de pe calculator află unde sunt fișierele. */
export const randari = ({ cuCai = true } = {}) => incarca().map(({ cale, dosar, ...r }) => ({ ...r, ...(cuCai ? { cale, dosar } : {}) }));
export const randare = (id) => incarca().find((r) => r.id === id) ?? null;
/** Ultimul clip terminat, pentru „previzualizarea ultimului export”. */
export const ultimulExport = () => incarca().find((r) => r.stare === 'gata' && eVideo(r.cale)) ?? null;

/* ---------- Ceasul ---------- */
let st = stareNoua(), inPas = false, programe = [];
export const programeActive = () => programe;
/**
 * Un pas: privește fiecare dosar și întoarce ce s-a întâmplat: [{ fel: 'inceput'|'gata'|'esuat'|'blocat'|'anulat'|'reluat', rand }].
 * `deps`: proba(cale) → ffprobe sau null; procese() → programele de export care rulează; acum().
 */
export async function pas({ s = setariMedia().randari, proba = async () => null, procese: ceRuleaza = procese, acum = Date.now, stare = st } = {}) {
  const ev = [], t = acum(); let rulate = null;
  for (const { cale: dosar } of s.foldere) {
    const f = await instantaneu(dosar); if (!f) continue; // discul nu e pus: nu tragem nicio concluzie
    const o = observa(stare, dosar, f, { acum: t, stabilSec: s.stabilSec });
    for (const a of o.incepute) ev.push({ fel: 'inceput', rand: noteaza(a, { stare: 'lucru' }) });
    // După o repornire a lui Jarvis: ce rămăsese „în lucru” se ia de unde e (fișierul mai există) sau se trece ca oprit (a dispărut).
    for (const r of incarca()) if (r.dosar === dosar && ['lucru', 'blocat'].includes(r.stare) && !stare.active.has(r.cale)) {
      const x = f.find((y) => y.cale === r.cale);
      if (x) stare.active.set(r.cale, { cale: r.cale, dosar, inceput: r.inceput, marime: x.marime, schimbat: Math.max(x.mtime, r.inceput), viteza: 0, blocat: r.stare === 'blocat' });
      else { Object.assign(r, { stare: 'anulat', sfarsit: t }); salveaza(); ev.push({ fel: 'anulat', rand: r }); }
    }
    for (const a of o.disparute) { const r = rand(a.cale); if (r) { Object.assign(r, { stare: 'anulat', sfarsit: t }); salveaza(); ev.push({ fel: 'anulat', rand: r }); } }
    for (const a of stare.active.values()) if (a.dosar === dosar && a.reluat) { a.reluat = false; ev.push({ fel: 'reluat', rand: noteaza(a, { stare: 'lucru' }) }); } else if (a.dosar === dosar && !o.candidati.includes(a)) noteaza(a, {});
    for (const a of o.candidati) {
      rulate ??= await ceRuleaza(); programe = rulate;
      const p = eVideo(a.cale) || ['wav', 'mp3', 'flac'].includes(ext(a.cale)) ? await proba(a.cale) : null, h = hotaraste(a, p, { acum: t, exportActiv: rulate.length > 0, stabilSec: s.stabilSec, blocatMin: s.blocatMin });
      if (h.fel === 'asteapta') continue;
      if (h.fel === 'blocat') { if (!a.blocat) { a.blocat = true; ev.push({ fel: 'blocat', rand: noteaza(a, { stare: 'blocat', minute: Math.round((t - a.schimbat) / 60_000) }) }); } continue; }
      stare.active.delete(a.cale);
      ev.push({ fel: h.fel, rand: noteaza(a, h.fel === 'gata' ? { stare: 'gata', sfarsit: a.schimbat, ...(p?.ok ? { durata: p.durata, w: p.w, h: p.h, fps: p.fps } : {}) } : { stare: 'esuat', sfarsit: t, motiv: h.motiv }) });
    }
  }
  if (!stare.active.size) programe = rulate ?? programe;
  return ev;
}

const MB = 1048576;
export const marimeText = (o) => (o >= 1024 * MB ? (o / 1024 / MB).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' GB' : o >= MB ? Math.round(o / MB) + ' MB' : Math.max(1, Math.round(o / 1024)) + ' KB');
export const durataText = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s % 60).padStart(2, '0'); };
/** Ce spune Jarvis în conversație despre un eveniment; null pentru cele care nu se anunță (început, anulat, reluat). */
export function textEveniment({ fel, rand: r }) {
  if (fel === 'gata') return `Exportul „${r.nume}” e gata: ${marimeText(r.marime)}${r.durata ? `, durează ${durataText(r.durata)}` : ''}.`;
  if (fel === 'esuat') return `Exportul „${r.nume}” pare eșuat: ${r.motiv === 'gol' ? 'fișierul a rămas gol' : 'fișierul nu e întreg și niciun program de export nu mai rulează'}.`;
  if (fel === 'blocat') return `Exportul „${r.nume}” stă pe loc de ${cate(r.minute, '1 minut', 'minute')}, la ${marimeText(r.marime)}. Uită-te la el.`;
  return null;
}

/** Pornește urmărirea: un pas la câteva secunde. `laEveniment(ev)` primește fiecare eveniment. */
export function pornesteRandari({ laEveniment, proba, interval = 5000 }) {
  const tura = async () => {
    if (inPas || !ceasActiv('urmarire-exporturi')) return; const s = setariMedia().randari; if (!s.pornit || !s.foldere.length) return;
    inPas = true; try { for (const e of await pas({ s, proba })) { try { laEveniment(e); } catch (x) { console.error(x); } } } catch (e) { console.error(e); } finally { inPas = false; }
  };
  const ceas = setInterval(tura, interval); ceas.unref(); setTimeout(tura, 1500).unref();
  return { acum: tura, opreste: () => clearInterval(ceas) };
}
export const _test = { reseteaza: () => { st = stareNoua(); lista = null; programe = []; } };

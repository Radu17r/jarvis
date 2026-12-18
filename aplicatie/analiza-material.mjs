// Analiza materialului filmat, pentru tura de noapte: pentru un dosar de clipuri, lista de cadre cu timecode, bucățile clare, neclare și tremurate,
// și clipurile cu sunet puse în coada de transcriere. Totul local, fără model: ffprobe pentru date, o singură trecere ffmpeg pe clip, la câteva cadre
// pe secundă, în imagini mici gri. Clipurile doar se citesc; raportul se scrie în dosarul turei, niciodată lângă clipuri (discul cu material nu are copie).
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { program } from './previzualizare.mjs';
import * as IM from './imagine-masuri.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)

export const VIDEO = /\.(mp4|mov|mxf|mkv|avi|webm|m4v|mts|m2ts|mpg|mpeg|3gp|braw|r3d)$/i;
export const MAX_CLIPURI = 400;
const L = 160, I = 90; // mărimea cadrelor analizate
/** Pragurile, alese pe clipuri de probă: tăietura după histogramă, tremuratul în pixeli (la 160 lățime), neclar față de mediana clipului. */
export const PRAGURI = { taietura: 0.32, tremurat: 1.1, neclarRel: 0.4, neclarAbs: 6, minBun: 2 };

/** Clipurile din dosar (și subdosare, cel mult trei niveluri), în ordinea numelui. Fișierele ascunse și cele de sistem nu intră. */
export function clipuri(dosar, { max = MAX_CLIPURI } = {}) {
  const r = [], umbla = (d, adanc) => {
    let l = []; try { l = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of l.sort((a, b) => a.name.localeCompare(b.name, 'ro', { numeric: true }))) {
      if (r.length >= max) return;
      if (e.isDirectory()) { if (adanc < 3 && !e.name.startsWith('.')) umbla(join(d, e.name), adanc + 1); }
      else if (e.isFile() && VIDEO.test(e.name) && !e.name.startsWith('._')) r.push(join(d, e.name));
    }
  };
  umbla(dosar, 0); return r;
}

/* ---------- Timecode ---------- */
const fractie = (t) => { const [a, b] = String(t ?? '').split('/').map(Number); return b ? a / b : a || 0; };
/** Timecode-ul HH:MM:SS:FF la `sec` secunde după începutul clipului, pornind de la timecode-ul lui (dacă are). */
export function timecod(sec, fps = 25, start = null) {
  const f = Math.max(1, Math.round(fps || 25));
  let baza = 0; const m = /^(\d\d):(\d\d):(\d\d)[:;.](\d\d)$/.exec(start ?? ''); if (m) baza = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * f + +m[4];
  const n = baza + Math.round(sec * f), ff = n % f, s = Math.floor(n / f);
  const p = (x) => String(x).padStart(2, '0'); return `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(ff)}`;
}
/** Datele clipului din ffprobe: durata, mărimea, fps, sunet, timecode, data. Null dacă nu se poate citi. */
export function dinProba(text) {
  let o; try { o = JSON.parse(text); } catch { return null; }
  const st = o.streams ?? [], v = st.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1), a = st.find((s) => s.codec_type === 'audio');
  const tc = [...st.map((s) => s.tags?.timecode), o.format?.tags?.timecode].find((x) => /^\d\d:\d\d:\d\d[:;.]\d\d$/.test(x ?? '')) ?? null;
  const durata = Number(o.format?.duration) || Number(v?.duration) || 0; if (!v || !(durata > 0)) return null;
  return { durata: Math.round(durata * 1000) / 1000, w: v.width | 0, h: v.height | 0, fps: Math.round(fractie(v.avg_frame_rate || v.r_frame_rate) * 1000) / 1000, codec: v.codec_name ?? '', sunet: !!a, timecode: tc,
    data: o.format?.tags?.creation_time ?? v.tags?.creation_time ?? null };
}
const proba = (ffprobe, cale) => new Promise((gata) => execFile(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', cale], { windowsHide: true, timeout: 60_000, maxBuffer: 8 * 1048576 }, (e, out) => gata(e ? null : dinProba(out))));

/* ---------- Cadrele ---------- */
/**
 * Citește clipul la `fps` cadre pe secundă, în imagini gri L × I, și dă fiecare cadru lui `laCadru(gri, i)`, pe măsură ce vin.
 * Clipul se deschide doar pentru citit; ffmpeg nu scrie nimic pe disc.
 */
export function citesteCadre(ffmpeg, cale, { fps = 4, laCadru, semnal }) {
  return new Promise((ok, nu) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-v', 'error', '-nostdin', '-i', cale, '-an', '-sn', '-dn', '-vf', `fps=${fps},scale=${L}:${I}:flags=area,format=gray`, '-f', 'rawvideo', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const marime = L * I; let rest = Buffer.alloc(0), n = 0, err = '';
    const opreste = () => { try { p.kill(); } catch {} }; semnal?.addEventListener('abort', opreste, { once: true });
    p.stdout.on('data', (b) => { rest = rest.length ? Buffer.concat([rest, b]) : b; while (rest.length >= marime) { laCadru(new Uint8Array(rest.subarray(0, marime)), n++); rest = rest.subarray(marime); } });
    p.stderr.on('data', (b) => { err = (err + b).slice(-1500); });
    p.on('error', nu);
    p.on('close', (cod) => { semnal?.removeEventListener('abort', opreste); if (semnal?.aborted) return nu(new Error('oprit')); cod === 0 || n > 0 ? ok(n) : nu(new Error(err.trim().split(/\r?\n/).at(-1) || 'ffmpeg a ieșit cu codul ' + cod)); });
  });
}

const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
/** Din măsurătorile pe cadre ({ clar, dif, dx, dy }, la `fps` pe secundă): cadrele (între tăieturi) și bucățile pe secunde. Funcție pură. */
export function judeca(cadre, { fps = 4, durata = cadre.length / fps, praguri = {} } = {}) {
  const p = { ...PRAGURI, ...praguri };
  // tăieturile: o schimbare mare de histogramă; un cadru are cel puțin o secundă
  const taieturi = [0]; cadre.forEach((c, i) => { if (i > 0 && c.dif >= p.taietura && (i - taieturi.at(-1)) / fps >= 1) taieturi.push(i); });
  // tremuratul: cât se abate mișcarea fiecărui cadru de la mișcarea netedă din jur (panoramarea lentă nu e tremurat), fără cadrele de la tăieturi
  const tai = new Set(taieturi), jit = cadre.map((c, i) => {
    if (tai.has(i)) return null; const v = [];
    for (let k = i - 2; k <= i + 2; k++) if (k > 0 && k < cadre.length && !tai.has(k)) v.push(cadre[k]);
    if (v.length < 3) return null; const mx = mediana(v.map((x) => x.dx)), my = mediana(v.map((x) => x.dy)); return Math.hypot(c.dx - mx, c.dy - my);
  });
  const secunde = Math.max(1, Math.ceil(durata)), pe = [];
  for (let s = 0; s < secunde; s++) {
    const idx = []; for (let i = Math.floor(s * fps); i < Math.min(cadre.length, Math.floor((s + 1) * fps)); i++) idx.push(i);
    const j = idx.map((i) => jit[i]).filter((x) => x != null);
    pe.push({ clar: idx.length ? idx.reduce((a, i) => a + cadre[i].clar, 0) / idx.length : 0, trem: j.length ? j.reduce((a, b) => a + b, 0) / j.length : 0, are: idx.length > 0 });
  }
  const med = mediana(pe.filter((x) => x.are).map((x) => x.clar)), pragClar = Math.max(p.neclarAbs, p.neclarRel * med);
  const eticheta = (x) => (!x.are ? null : x.clar < pragClar ? 'neclar' : x.trem >= p.tremurat ? 'tremurat' : 'bun');
  const bucati = []; pe.forEach((x, s) => { const e = eticheta(x); if (!e) return; const u = bucati.at(-1); if (u && u.fel === e && u.pana === s) u.pana = s + 1; else bucati.push({ fel: e, de: s, pana: s + 1 }); });
  for (const b of bucati) b.pana = Math.min(b.pana, durata);
  const shots = taieturi.map((i, k) => ({ de: Math.round((i / fps) * 100) / 100, pana: Math.round(((taieturi[k + 1] ?? cadre.length) / fps) * 100) / 100 }));
  if (shots.length) shots.at(-1).pana = Math.round(durata * 100) / 100;
  for (const sh of shots) {
    const din = bucati.filter((b) => b.pana > sh.de && b.de < sh.pana), cat = (f) => din.filter((b) => b.fel === f).reduce((a, b) => a + Math.min(b.pana, sh.pana) - Math.max(b.de, sh.de), 0);
    const lung = sh.pana - sh.de || 1; sh.tremurat = Math.round((cat('tremurat') / lung) * 100); sh.neclar = Math.round((cat('neclar') / lung) * 100);
  }
  return { cadre: shots, bucati, pragClar: Math.round(pragClar * 10) / 10, medianaClar: Math.round(med * 10) / 10 };
}

/** Un clip: datele, apoi o trecere prin cadre. Întoarce raportul lui. */
export async function analizeazaClip(cale, { ffmpeg, ffprobe, semnal, praguri } = {}) {
  const d = await proba(ffprobe, cale); if (!d) return { cale, nume: basename(cale), eroare: 'nu am putut citi clipul' };
  const fps = d.durata > 3 * 3600 ? 1 : d.durata > 1800 ? 2 : 4, cadre = []; let ant = null;
  await citesteCadre(ffmpeg, cale, { fps, semnal, laCadru: (g) => {
    const clar = IM.claritate(g, L, I, { bucati: 4 }).varf;
    if (!ant) cadre.push({ clar, dif: 0, dx: 0, dy: 0 });
    else { const m = IM.miscare(ant, g, L, I, { raza: 6, pas: 2 }); cadre.push({ clar, dif: IM.diferentaHistograma(ant, g), dx: m.dx, dy: m.dy }); }
    ant = g;
  } });
  const j = judeca(cadre, { fps, durata: d.durata, praguri });
  return { cale, nume: basename(cale), ...d, fpsAnaliza: fps, ...j };
}

/* ---------- Raportul ---------- */
const durataText = (s) => { s = Math.round(s); return s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`; };
const FEL = { bun: 'clar și stabil', tremurat: 'tremurat', neclar: 'neclar' };
/** Raportul în Markdown, pentru om. Timecode-urile pornesc de la timecode-ul clipului, dacă îl are. */
export function raportMd(r) {
  const l = [`# Analiza materialului: ${basename(r.dosar)}`, '', `Dosar: ${r.dosar}`, `Analizat: ${new Date(r.la).toLocaleString('ro-RO')}, în ${durataText(r.durataSec)}. ${cate(r.clipuri.length, '1 clip', 'clipuri')}, ${durataText(r.clipuri.reduce((a, c) => a + (c.durata || 0), 0))} de material.`,
    r.transcriere ? `Puse la transcriere (în coada din Atelier, rezultatele în folderul de lucru, nu lângă clipuri): ${r.transcriere}.` : '',
    '', 'Măsurat pe calculator, fără model: claritatea, tremuratul (mișcare smucită, nu panoramare) și tăieturile, la câteva cadre pe secundă. E o hartă pentru selecție, nu un verdict.', ''];
  for (const c of r.clipuri) {
    l.push(`## ${c.nume}`);
    if (c.eroare) { l.push('', `Nu l-am putut analiza: ${c.eroare}.`, ''); continue; }
    const tc = (s) => timecod(s, c.fps, c.timecode);
    l.push('', `${c.w}×${c.h}, ${c.fps} fps, ${c.codec}, ${durataText(c.durata)}${c.sunet ? ', cu sunet' : ', fără sunet'}${c.timecode ? `, timecode ${c.timecode}` : ''}.`, '');
    const bune = c.bucati.filter((b) => b.fel === 'bun' && b.pana - b.de >= PRAGURI.minBun), rele = c.bucati.filter((b) => b.fel !== 'bun');
    l.push(`Bune de folosit: ${bune.length ? bune.map((b) => `${tc(b.de)}–${tc(b.pana)}`).join(', ') : 'nicio bucată de cel puțin două secunde clară și stabilă'}.`);
    if (rele.length) l.push(`De evitat: ${rele.map((b) => `${tc(b.de)}–${tc(b.pana)} (${FEL[b.fel]})`).join(', ')}.`);
    if (c.cadre.length > 1) { l.push('', '| Cadru | Intră | Iese | Durată | Tremurat | Neclar |', '|---|---|---|---|---|---|'); c.cadre.forEach((s, i) => l.push(`| ${i + 1} | ${tc(s.de)} | ${tc(s.pana)} | ${durataText(s.pana - s.de)} | ${s.tremurat}% | ${s.neclar}% |`)); }
    l.push('');
  }
  return l.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
}

/**
 * Analizează un dosar și scrie raportul (raport.md și material.json) în `iesire`, care nu are voie să fie în dosarul cu clipuri.
 * `transcrie(cale)`: pune clipul în coada de transcriere și întoarce câte a pus (din Atelier); `laProgres(i, n, nume)`.
 */
export async function analizeaza(dosar, { iesire, semnal, laProgres = () => {}, transcrie = null, ffmpeg = null, ffprobe = null, praguri } = {}) {
  dosar = resolve(String(dosar ?? '')); if (!existsSync(dosar) || !statSync(dosar).isDirectory()) throw new Error('Nu găsesc dosarul cu material.');
  iesire = resolve(String(iesire ?? '')); const rel = relative(dosar, iesire);
  if (!rel || (!rel.startsWith('..') && !/^[a-z]:/i.test(rel))) throw new Error('Raportul nu se scrie lângă clipuri: alege alt dosar pentru el.');
  const ff = ffmpeg ?? (await program('ffmpeg')), fp = ffprobe ?? (await program('ffprobe')); if (!ff || !fp) throw new Error('Pentru analiza materialului am nevoie de ffmpeg și ffprobe pe calculator.');
  const lista = clipuri(dosar); if (!lista.length) throw new Error('În dosarul acesta nu am găsit niciun clip video.');
  const t0 = Date.now(), r = { v: 1, dosar, la: new Date().toISOString(), clipuri: [], transcriere: 0, durataSec: 0 };
  for (const [i, c] of lista.entries()) {
    if (semnal?.aborted) { r.oprit = true; break; }
    laProgres(i, lista.length, basename(c));
    try { r.clipuri.push(await analizeazaClip(c, { ffmpeg: ff, ffprobe: fp, semnal, praguri })); } catch (e) { if (semnal?.aborted) { r.oprit = true; break; } r.clipuri.push({ cale: c, nume: basename(c), eroare: String(e.message).slice(0, 160) }); }
    const ultim = r.clipuri.at(-1); if (transcrie && ultim?.sunet && !ultim.eroare) { try { r.transcriere += transcrie(c) | 0; } catch {} }
  }
  r.durataSec = Math.round((Date.now() - t0) / 1000);
  mkdirSync(iesire, { recursive: true });
  const md = join(iesire, 'raport.md'), js = join(iesire, 'material.json');
  writeFileSync(md, raportMd(r)); writeFileSync(js, JSON.stringify(r, null, 1));
  return { ...r, fisier: md, json: js };
}
/** Pe scurt, pentru lista de la noapte și pentru Jarvis. */
export function rezumat(r) {
  const bune = r.clipuri.reduce((a, c) => a + (c.bucati ?? []).filter((b) => b.fel === 'bun' && b.pana - b.de >= PRAGURI.minBun).length, 0);
  const trem = r.clipuri.filter((c) => (c.bucati ?? []).some((b) => b.fel === 'tremurat')).length, necl = r.clipuri.filter((c) => (c.bucati ?? []).some((b) => b.fel === 'neclar')).length, rele = r.clipuri.filter((c) => c.eroare).length;
  return `${cate(r.clipuri.length, '1 clip', 'clipuri')} analizate${r.oprit ? ' (oprit înainte de capăt)' : ''}: ${cate(r.clipuri.reduce((a, c) => a + (c.cadre?.length ?? 0), 0), '1 cadru', 'cadre')}, ${cate(bune, '1 bucată', 'bucăți')} bune de folosit; ${cate(trem, '1 clip', 'clipuri')} cu părți tremurate, ${necl} cu părți neclare${rele ? `, ${rele} necitite` : ''}${r.transcriere ? `; ${r.transcriere} puse la transcriere` : ''}.`;
}
export const _test = { L, I };

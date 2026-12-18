// Observațiile cu timecode (fișierul „<nume> - observatii.md” din Studio › Previzualizări) devin markere pe care Premiere le poate importa:
//   • „<nume> - markere.xml”: un XML Final Cut Pro 7 cu o secvență nouă (clipul și markerele), deschis în Premiere cu File › Import; proiectul tău nu e atins;
//   • „<nume> - markere.csv”: lista de markere, cu coloanele pe care le folosește Premiere când exportă markere (nume, descriere, intrare, ieșire, durată, tip).
// Jarvis nu deschide și nu salvează proiectul Premiere. La cerere, lista poate merge la agentul Premiere, care pune markerele prin conectorul lui, după acordul tău.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const LIMITA = 400;
const TC = /^\s*-\s*\*\*(\d{1,2}):(\d{2}):(\d{2})(?::(\d{2}))?\*\*\s*(.+?)\s*$/;
const fara = (n) => n.slice(0, n.length - extname(n).length);

/** Cadența ca în XML-ul FCP: baza întreagă și dacă e NTSC (29,97 → 30 cu ntsc). */
export function cadenta(fps) {
  const f = Number(fps) || 25, tb = Math.round(f) || 25; return { tb, ntsc: Math.abs(f - tb) > 0.01, fps: f };
}
/** „00:01:23:12” → cadre, la baza dată. Fără cadre („00:01:23”), secundele întregi. */
export function cadre(tc, tb) {
  const m = String(tc ?? '').match(/^(\d{1,2}):(\d{2}):(\d{2})(?::(\d{2}))?$/); if (!m) return null;
  return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * tb + Math.min(tb - 1, +(m[4] ?? 0));
}
const tcDin = (n, tb) => { const d = (x) => String(x).padStart(2, '0'), s = Math.floor(n / tb); return `${d(Math.floor(s / 3600))}:${d(Math.floor((s % 3600) / 60))}:${d(s % 60)}:${d(n % tb)}`; };

/** Citește un fișier de observații: clipul, cadența din antet și observațiile (timecode, text). „Aprobat” nu e marker. */
export function citesteObservatii(text) {
  const t = String(text ?? ''), clip = t.match(/^Clipul:\s*(.+)$/m)?.[1]?.trim() ?? '', fps = Number(t.match(/la (\d+(?:[.,]\d+)?) cadre pe secundă/)?.[1]?.replace(',', '.')) || 0;
  const note = [];
  for (const linie of t.split(/\r?\n/)) {
    const m = linie.match(TC); if (!m) continue;
    const text = m[5].replace(/\s*_\((?:de pe|from)[^)]*\)_\s*$/, '').trim(); if (!text) continue;
    note.push({ timecod: `${m[1].padStart(2, '0')}:${m[2]}:${m[3]}${m[4] ? ':' + m[4] : ''}`, text: text.slice(0, 2000) });
    if (note.length >= LIMITA) break;
  }
  return { clip, fps, note };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const csvCamp = (s) => /[",\r\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s);
/** Numele scurt al markerului: primele cuvinte ale observației. */
const numeMarker = (text) => { const c = text.split(/\s+/).slice(0, 6).join(' '); return c.length > 40 ? c.slice(0, 39) + '…' : c; };

/** Markerele, gata calculate: cadre la baza clipului, nume, descriere. */
export function markere({ note, fps }) {
  const c = cadenta(fps);
  return note.map((n) => ({ ...n, cadru: cadre(n.timecod, c.tb) })).filter((m) => m.cadru != null).sort((a, b) => a.cadru - b.cadru).map((m) => ({ ...m, nume: numeMarker(m.text) }));
}

/** CSV în forma în care Premiere își exportă markerele (UTF-8 cu semn, separat prin virgulă). */
export function csv(lista, fps) {
  const { tb } = cadenta(fps);
  return '﻿' + ['Marker Name,Description,In,Out,Duration,Marker Type', ...lista.map((m) => [csvCamp(m.nume), csvCamp(m.text), tcDin(m.cadru, tb), tcDin(m.cadru, tb), '00:00:00:00', 'Comment'].join(','))].join('\r\n') + '\r\n';
}

/** XML Final Cut Pro 7 (xmeml 4): o secvență nouă cu clipul pe V1/A1 și markerele pe secvență. Premiere îl importă ca secvență nouă. */
export function xml(lista, { clip, fps, durata = 0, w = 1920, h = 1080, nume }) {
  const c = cadenta(fps), dur = Math.max(1, Math.round((Number(durata) || 0) * c.fps) || (lista.length ? lista[lista.length - 1].cadru + c.tb : c.tb)), rate = `<rate><timebase>${c.tb}</timebase><ntsc>${c.ntsc ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
  const numeClip = clip ? basename(clip) : nume, url = clip ? pathToFileURL(clip).href.replace(/^file:\/\/\//, 'file://localhost/') : '';
  const fisier = clip ? `<file id="f1"><name>${esc(numeClip)}</name><pathurl>${esc(url)}</pathurl>${rate}<duration>${dur}</duration><media><video><samplecharacteristics><width>${w}</width><height>${h}</height></samplecharacteristics></video><audio/></media></file>` : '';
  const element = (fel) => clip ? `<clipitem id="${fel}1"><name>${esc(numeClip)}</name><duration>${dur}</duration>${rate}<start>0</start><end>${dur}</end><in>0</in><out>${dur}</out>${fel === 'v' ? fisier : '<file id="f1"/>'}${fel === 'a' ? '<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>' : ''}</clipitem>` : '';
  const mk = lista.map((m) => `<marker><name>${esc(m.nume)}</name><comment>${esc(m.text)}</comment><in>${m.cadru}</in><out>-1</out></marker>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence id="secventa"><name>${esc(nume)}</name><duration>${dur}</duration>${rate}<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>`
    + `<media><video><format><samplecharacteristics>${rate}<width>${w}</width><height>${h}</height></samplecharacteristics></format><track>${element('v')}</track></video><audio><track>${element('a')}</track></audio></media>${mk}</sequence></xmeml>\n`;
}

/** Durata și mărimea clipului, cu ffprobe, dacă e pe calculator. */
function sonda(ffprobe, clip) {
  return new Promise((r) => { if (!ffprobe || !clip || !existsSync(clip)) return r(null);
    execFile(ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', clip], { timeout: 20_000, windowsHide: true }, (e, out) => {
      if (e) return r(null); try { const j = JSON.parse(out), s = j.streams?.[0] ?? {}, [a, b] = String(s.r_frame_rate ?? '').split('/').map(Number); r({ w: s.width, h: s.height, fps: b ? a / b : 0, durata: Number(j.format?.duration) || 0 }); } catch { r(null); } }); });
}

/**
 * Face fișierele de markere lângă fișierul de observații. `fisier` = calea observațiilor; `previz` (opțional) dă clipul, cadența și durata.
 * Întoarce { csv, xml, markere, nume }. Nu scrie nimic altundeva și nu atinge clipul sau proiectul.
 */
export async function faMarkere({ fisier, previz = null, ffprobe = null }) {
  if (!fisier || !existsSync(fisier)) throw new Error('Nu găsesc fișierul de observații.');
  if (!/\.md$/i.test(fisier)) throw new Error('Observațiile sunt într-un fișier .md.');
  const o = citesteObservatii(readFileSync(fisier, 'utf8')), clip = previz?.sursa || o.clip, info = previz ? { fps: previz.fps, durata: previz.durata, w: previz.w, h: previz.h } : await sonda(ffprobe, clip);
  const fps = info?.fps || o.fps || 25, lista = markere({ note: o.note, fps });
  if (!lista.length) throw new Error('Fișierul nu are nicio observație cu timecode.');
  const baza = fara(basename(fisier)).replace(/ - observatii$/i, ''), dosar = dirname(fisier), iesire = { csv: join(dosar, `${baza} - markere.csv`), xml: join(dosar, `${baza} - markere.xml`) };
  writeFileSync(iesire.csv, csv(lista, fps));
  writeFileSync(iesire.xml, xml(lista, { clip, fps, durata: info?.durata ?? 0, w: info?.w || 1920, h: info?.h || 1080, nume: `${baza} - observatii` }));
  return { ...iesire, markere: lista, nume: baza, fps };
}

/** Cererea pentru agentul Premiere: markerele, cu timecode și text, pe secvența activă, fără salvare. */
export function cererePremiere({ nume, markere: lista, fps }) {
  return `Agentul Premiere: pune pe secvența activă ${lista.length === 1 ? 'un marker' : lista.length + ' markere'} din observațiile la „${nume}” (timecode la ${Math.round(fps)} cadre pe secundă), cu add_markers_batch dacă există, altfel cu add_marker, culoarea pentru „de făcut”. `
    + 'Nu salva proiectul și nu schimba nimic altceva: proiectul îl salvează omul. Dacă secvența activă nu pare să fie cea a clipului, întreabă înainte.\n'
    + lista.map((m) => `${m.timecod}: ${m.text}`).join('\n');
}

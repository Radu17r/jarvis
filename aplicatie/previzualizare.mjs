// Previzualizarea pe telefon: dintr-un clip face cu ffmpeg o copie mică (H.264, cel mult 720p), tăiată în bucăți de cel mult 8 MB, ca să încapă prin releu.
// Pe telefon omul o vede, apasă „Aprob” sau dictează observații; fiecare observație primește timecodul la care era clipul și se scrie într-un fișier .md lângă clip sau lângă proiect.
// Clipul și proiectul nu sunt atinse niciodată: se citește doar sursa, iar copia mică stă în folderul de date al lui Jarvis.
import { execFile, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { PRIVAT, config } from './config.mjs';
import { setariMedia } from './media-setari.mjs';

import { parseJson } from './json-sigur.mjs';
const DOSAR = join(PRIVAT, 'previzualizari'), FISIER = join(DOSAR, 'lista.json'), PASTREZ = 12;
export const LIMITE = { segment: 8 * 1048576, bucata: 96_000, nota: 2000, note: 400 };

/* ---------- ffmpeg și ffprobe ---------- */
const gasite = {};
/** Calea programului (ffmpeg sau ffprobe), dacă e pe calculator: din variabila de mediu, din PATH sau din locurile obișnuite. Null dacă lipsește. */
export async function program(nume) {
  if (nume in gasite) return gasite[nume];
  const dinMediu = process.env['JARVIS_' + nume.toUpperCase()]; if (dinMediu) return (gasite[nume] = existsSync(dinMediu) ? dinMediu : null);
  const unde = await new Promise((gata) => execFile('where.exe', [nume], { windowsHide: true, timeout: 10_000 }, (e, out) => gata(e ? '' : String(out).split(/\r?\n/)[0].trim())));
  const altele = [join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Links', nume + '.exe'), join(process.env.ProgramFiles ?? '', 'ffmpeg', 'bin', nume + '.exe'), 'C:\\ffmpeg\\bin\\' + nume + '.exe'];
  return (gasite[nume] = unde && existsSync(unde) ? unde : altele.find((c) => existsSync(c)) ?? null);
}
export const areFfmpeg = async () => !!(await program('ffmpeg')) && !!(await program('ffprobe'));
const fractie = (t) => { const [a, b] = String(t ?? '').split('/').map(Number); return b ? a / b : a || 0; };
/** Din răspunsul JSON al lui ffprobe: { ok, durata, w, h, fps, video, audio }. `ok` = se poate citi și are durată. */
export function dinFfprobe(text) {
  let o; try { o = JSON.parse(text); } catch { return { ok: false }; }
  const v = (o.streams ?? []).find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1), a = (o.streams ?? []).find((s) => s.codec_type === 'audio'), durata = Number(o.format?.duration) || Number(v?.duration) || 0;
  if (!(durata > 0) || (!v && !a)) return { ok: false };
  return { ok: true, durata: Math.round(durata * 1000) / 1000, w: v?.width ?? 0, h: v?.height ?? 0, fps: v ? Math.round(fractie(v.avg_frame_rate || v.r_frame_rate) * 1000) / 1000 : 0, video: v?.codec_name ?? '', audio: a?.codec_name ?? '' };
}
/** Întreabă ffprobe despre un fișier. Null dacă ffprobe lipsește; { ok: false } dacă fișierul nu se poate citi (neterminat sau stricat). */
export async function proba(cale) {
  const p = await program('ffprobe'); if (!p) return null;
  return new Promise((gata) => execFile(p, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', cale], { windowsHide: true, timeout: 30_000, maxBuffer: 4 * 1048576 }, (e, out) => gata(e ? { ok: false } : dinFfprobe(out))));
}

/* ---------- Planul și timecodul ---------- */
/**
 * Cum se face copia mică: înălțimea (cel mult 720, niciodată mai mare decât sursa), debitul și lungimea unei bucăți.
 * Debitul e plafonat, deci o bucată de `segSec` secunde nu trece de 8 MB nici la scenele grele.
 */
export function plan({ h = 720, audio = true } = {}, { inaltime = 720, kbps = 900, segSec = 45 } = {}) {
  const sus = Math.max(144, Math.min(inaltime, h || inaltime)), ina = sus - (sus % 2), abit = audio ? 96 : 0;
  const maxim = Math.round((kbps * segSec + kbps * 1.5 + abit * segSec) * 1000 / 8 * 1.08); // cel mai rău caz: debitul maxim tot timpul, plus tamponul și ambalajul mp4
  return { inaltime: ina, kbps, abit, segSec, maxim };
}
/** Argumentele ffmpeg pentru copia mică, într-un singur fișier cu cadre-cheie la fiecare `segSec` (ca tăierea în bucăți să nu recodeze). */
export function argumente(sursa, iesire, p) {
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', sursa, '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
    '-vf', `scale=-2:${p.inaltime}:flags=bicubic,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-crf', '27', '-maxrate', p.kbps + 'k', '-bufsize', Math.round(p.kbps * 1.5) + 'k',
    '-force_key_frames', `expr:gte(t,n_forced*${p.segSec})`, ...(p.abit ? ['-c:a', 'aac', '-b:a', p.abit + 'k', '-ac', '2'] : ['-an']), '-movflags', '+faststart', '-progress', 'pipe:1', iesire];
}
/** „00:01:23:12”: ore, minute, secunde și cadre, la cadența sursei (fără drop-frame). Fără cadență: „00:01:23”. */
export function timecod(sec, fps = 0) {
  sec = Math.max(0, Number(sec) || 0); const f = Math.round(fps), cadre = f ? Math.floor(sec * f + 1e-6) : 0, s = f ? Math.floor(cadre / f) : Math.floor(sec), doua = (n) => String(n).padStart(2, '0');
  return `${doua(Math.floor(s / 3600))}:${doua(Math.floor((s % 3600) / 60))}:${doua(s % 60)}` + (f ? ':' + doua(cadre % f) : '');
}

/* ---------- Lista previzualizărilor ---------- */
let lista = null;
const incarca = () => { if (lista) return lista; try { const o = parseJson(readFileSync(FISIER, 'utf8')); lista = o?.v === 1 && Array.isArray(o.lista) ? o.lista : []; } catch { lista = []; } for (const p of lista) if (p.stare === 'lucru') { p.stare = 'esuat'; p.eroare = 'oprit'; } return lista; };
const salveaza = () => { mkdirSync(DOSAR, { recursive: true }); writeFileSync(FISIER + '.nou', JSON.stringify({ v: 1, lista })); renameSync(FISIER + '.nou', FISIER); };
export const previzualizare = (id) => incarca().find((p) => p.id === id) ?? null;
/** Ce află ecranul. Calea sursei și a fișierului de observații ajung doar la pagina de pe calculator. */
export const pentruEcran = (p, { cuCai = true } = {}) => { const { cheie, sursa, fisierNote, proiect, ...r } = p; return { ...r, tcDurata: timecod(p.durata, p.fps), ...(cuCai ? { sursa, fisierNote, proiect } : { areNote: !!fisierNote }) }; };
export const previzualizari = (o) => incarca().map((p) => pentruEcran(p, o));
const dosarul = (id) => join(DOSAR, id);

/* ---------- Facerea copiei mici ---------- */
const ruleaza = (prog, arg, { cwd, laProgres } = {}) => new Promise((ok, nu) => {
  const p = spawn(prog, arg, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let err = '';
  p.stdout.on('data', (b) => { const m = [...String(b).matchAll(/out_time_(?:us|ms)=(\d+)/g)].at(-1); if (m) laProgres?.(Number(m[1]) / 1e6); });
  p.stderr.on('data', (b) => { err = (err + b).slice(-2000); });
  p.on('error', nu); p.on('close', (cod) => (cod === 0 ? ok() : nu(new Error(err.trim().split(/\r?\n/).at(-1) || 'ffmpeg a ieșit cu codul ' + cod))));
});
let coada = Promise.resolve();
/**
 * Face previzualizarea unui clip. Întoarce imediat fișa ei (stare „lucru”); `laSchimbare(p)` e chemat la progres și la sfârșit.
 * `proiect`: opțional, proiectul sau dosarul lângă care se scriu observațiile.
 */
export async function faPrevizualizare({ sursa, proiect = '' }, { laSchimbare = () => {}, optiuni = {} } = {}) {
  const brut = String(sursa ?? '').trim().replace(/^"|"$/g, ''), cale = resolve(brut);
  if (!brut || !isAbsolute(brut) || !existsSync(cale) || !statSync(cale).isFile()) throw new Error('Nu găsesc clipul acesta.');
  if (!(await areFfmpeg())) throw new Error('Pentru previzualizare am nevoie de ffmpeg pe calculator. Nu l-am găsit.');
  const info = await proba(cale); if (!info?.ok || !info.w) throw new Error('Fișierul nu e un clip pe care îl pot citi.');
  let pr = String(proiect ?? '').trim().replace(/^"|"$/g, ''); if (pr && (!isAbsolute(pr) || !existsSync(pr))) pr = '';
  const id = randomUUID().slice(0, 12), p = { id, cheie: randomBytes(18).toString('hex'), sursa: cale, nume: basename(cale), proiect: pr ? resolve(pr) : '', facut: new Date().toISOString(), stare: 'lucru', progres: 0, durata: info.durata, fps: info.fps, w: info.w, h: info.h, segmente: [], aprobat: null, note: [], fisierNote: '' };
  incarca().unshift(p);
  // Cele vechi pleacă: doar copiile mici din folderul lui Jarvis, niciodată sursa sau observațiile.
  for (const v of lista.splice(PASTREZ)) rmSync(dosarul(v.id), { recursive: true, force: true });
  salveaza();
  coada = coada.then(async () => {
    const d = dosarul(id), pl = plan({ h: info.h, audio: !!info.audio }, optiuni); mkdirSync(d, { recursive: true });
    try {
      await ruleaza(await program('ffmpeg'), argumente(cale, 'complet.mp4', pl), { cwd: d, laProgres: (s) => { const pc = Math.min(99, Math.round((s / info.durata) * 100)); if (pc !== p.progres) { p.progres = pc; laSchimbare(p); } } });
      await ruleaza(await program('ffmpeg'), ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', 'complet.mp4', '-c', 'copy', '-f', 'segment', '-segment_time', String(pl.segSec), '-reset_timestamps', '1', '-segment_format', 'mp4', '-segment_format_options', 'movflags=+faststart', 's%03d.mp4'], { cwd: d });
      const fis = readdirSync(d).filter((f) => /^s\d{3}\.mp4$/.test(f)).sort(); let de = 0; p.segmente = [];
      for (const f of fis) { const o = statSync(join(d, f)).size, dur = (await proba(join(d, f)))?.durata ?? pl.segSec; if (o > LIMITE.segment) throw new Error('O bucată a ieșit mai mare de 8 MB.'); p.segmente.push({ octeti: o, de: Math.round(de * 1000) / 1000, dur }); de += dur; }
      if (!p.segmente.length) throw new Error('Nu a ieșit nicio bucată.');
      Object.assign(p, { stare: 'gata', progres: 100, octeti: statSync(join(d, 'complet.mp4')).size, inaltime: pl.inaltime });
    } catch (e) { Object.assign(p, { stare: 'esuat', eroare: String(e.message).slice(0, 300) }); rmSync(d, { recursive: true, force: true }); }
    salveaza(); laSchimbare(p);
  });
  Object.defineProperty(p, 'gata', { value: coada, enumerable: false }); // pentru teste: se așteaptă sfârșitul fără să ajungă în listă
  return p;
}
/** O bucată din previzualizare, ca octeți. */
export function segment(id, n) {
  const p = previzualizare(String(id ?? '')); if (p?.stare !== 'gata' || !Number.isInteger(n) || n < 0 || n >= p.segmente.length) throw new Error('Previzualizarea nu mai e pe calculator.');
  return readFileSync(join(dosarul(p.id), `s${String(n).padStart(3, '0')}.mp4`));
}
/** Șterge o previzualizare: doar copia mică. Clipul și fișierul de observații rămân. */
export function stergePrevizualizare(id) { const i = incarca().findIndex((p) => p.id === id && p.stare !== 'lucru'); if (i < 0) return false; rmSync(dosarul(lista[i].id), { recursive: true, force: true }); lista.splice(i, 1); salveaza(); return true; }

/* ---------- Observațiile și aprobarea ---------- */
const cand = (d = new Date()) => d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const fara = (nume) => nume.slice(0, nume.length - extname(nume).length);
/** Unde se scriu observațiile: lângă proiect (dacă a fost dat), altfel lângă clip; cu setarea „jarvis”, în folderul de lucru. Mereu un fișier .md nou, al lui Jarvis. */
export function caleNote(p, s = setariMedia().previz) {
  const nume = `${fara(p.proiect && !esteDosar(p.proiect) ? basename(p.proiect) : p.nume)} - observatii.md`;
  if (s.note === 'jarvis') return join(config().folder || PRIVAT, 'Observatii', nume);
  return join(p.proiect ? (esteDosar(p.proiect) ? p.proiect : dirname(p.proiect)) : dirname(p.sursa), nume);
}
const esteDosar = (c) => { try { return statSync(c).isDirectory(); } catch { return false; } };
function scrie(p, linie) {
  const incearca = (f) => { mkdirSync(dirname(f), { recursive: true }); if (!existsSync(f)) writeFileSync(f, `# Observații: ${p.nume}\n\nClipul: ${p.sursa}\nPrevizualizare văzută în Jarvis. Timecodul e al clipului, la ${Math.round(p.fps) || '?'} cadre pe secundă.\n\n`, { flag: 'wx' }); appendFileSync(f, linie + '\n'); return f; };
  // Dacă lângă clip nu se poate scrie (disc plin, doar citire), observația nu se pierde: ajunge în folderul lui Jarvis.
  for (const f of [p.fisierNote || caleNote(p), join(dosarul(p.id), 'observatii.md')]) { try { p.fisierNote = incearca(f); return; } catch {} }
  throw new Error('Nu am putut scrie observația.');
}
/** O observație la secunda `tc` a clipului. */
export function adaugaNota(id, { tc, text }, dePe = 'calculator') {
  const p = previzualizare(String(id ?? '')); if (!p || p.stare !== 'gata') throw new Error('Previzualizarea nu mai e pe calculator.');
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, LIMITE.nota), sec = Math.min(p.durata, Math.max(0, Number(tc) || 0)); if (!t) throw new Error('Observația e goală.');
  if (p.note.length >= LIMITE.note) throw new Error('Prea multe observații la acest clip.');
  const n = { la: new Date().toISOString(), tc: Math.round(sec * 1000) / 1000, timecod: timecod(sec, p.fps), text: t, dePe };
  scrie(p, `- **${n.timecod}** ${t} _(de pe ${dePe === 'telefon' ? 'telefon' : 'calculator'}, ${cand()})_`);
  p.note.push(n); if (p.aprobat) p.aprobat = null; salveaza(); return p;
}
/** „Aprob”: se notează în listă și în fișierul de observații. */
export function aproba(id, dePe = 'calculator') {
  const p = previzualizare(String(id ?? '')); if (!p || p.stare !== 'gata') throw new Error('Previzualizarea nu mai e pe calculator.');
  if (p.aprobat) return p;
  scrie(p, `- **Aprobat** pe ${cand()}, de pe ${dePe === 'telefon' ? 'telefon' : 'calculator'}${p.note.length ? `, după ${p.note.length === 1 ? 'o observație' : p.note.length + ' observații'}` : ''}.`);
  p.aprobat = new Date().toISOString(); salveaza(); return p;
}

/* ---------- Legătura din rețeaua de acasă (opțională) ---------- */
// Un server mic, doar pentru previzualizări: ascultă pe adresa din rețeaua locală, dă doar fișierul „complet.mp4” al unei previzualizări și doar cui are cheia ei lungă, primită prin releul criptat.
const PRIVATA = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
// Doar o adresă din plajele private (10.x, 172.16–31.x, 192.168.x). Unele routere de acasă împart altfel de adrese, care arată ca unele publice: pe o asemenea rețea
// legătura pornește doar dacă omul a spus anume că e rețeaua lui (`siNeprivata`, setarea previz.lanNeprivat), și atunci tot numai într-o rețea mică (mască de cel puțin 255.255.0.0), nu pe o adresă dată direct de furnizor.
export function adresaLocala(ni = networkInterfaces(), { siNeprivata = false } = {}) {
  const toate = Object.values(ni ?? networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
  return (toate.find((a) => PRIVATA.test(a.address)) ?? (siNeprivata ? toate.find((a) => /^255\.255\.\d+\.\d+$/.test(a.netmask ?? '') && a.netmask !== '255.255.255.255') : undefined))?.address ?? null;
}
/** Ce fel de rețea are calculatorul, pentru avertizarea din setări: { are, privata }. Adresa însăși nu pleacă nicăieri. */
export function reteaLocala(ni) { const a = adresaLocala(ni, { siNeprivata: true }); return { are: !!a, privata: !!a && PRIVATA.test(a) }; }
const PAGINA = (nume) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${nume.replace(/[<>&"]/g, '')}</title><style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%}</style></head><body><video src="complet.mp4" controls playsinline autoplay></video></body></html>`;
let lan = null;
/** Răspunde unei cereri din rețeaua locală. Exportat pentru teste. */
export function raspundeLan(req, res) {
  const m = new URL(req.url, 'http://x').pathname.match(/^\/v\/([0-9a-f]{36})\/(complet\.mp4)?$/), p = m && incarca().find((x) => x.cheie === m[1] && x.stare === 'gata');
  const cap = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  if (req.method !== 'GET' || !p) return void res.writeHead(404, cap).end();
  if (!m[2]) return void res.writeHead(200, { ...cap, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'" }).end(PAGINA(p.nume));
  const f = join(dosarul(p.id), 'complet.mp4'), total = statSync(f).size, r = String(req.headers.range ?? '').match(/^bytes=(\d*)-(\d*)$/);
  let de = 0, pana = total - 1; if (r && (r[1] || r[2])) { if (r[1]) { de = Number(r[1]); if (r[2]) pana = Math.min(pana, Number(r[2])); } else de = Math.max(0, total - Number(r[2])); if (de > pana || de >= total) return void res.writeHead(416, { ...cap, 'content-range': `bytes */${total}` }).end(); }
  res.writeHead(r ? 206 : 200, { ...cap, 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': pana - de + 1, ...(r ? { 'content-range': `bytes ${de}-${pana}/${total}` } : {}) });
  createReadStream(f, { start: de, end: pana }).pipe(res);
}
/** Pornește sau oprește serverul din rețeaua locală, după setare. Întoarce adresa lui de bază sau null. */
export async function legaturaLan({ pornit = setariMedia().previz.lan, port = Number(process.env.JARVIS_PORT_LAN) || 0, gazda = adresaLocala(undefined, { siNeprivata: setariMedia().previz.lanNeprivat === true }) } = {}) {
  if (!pornit || !gazda) { lan?.server.close(); lan = null; return null; }
  if (lan?.gazda === gazda) return lan.baza;
  lan?.server.close();
  const server = createServer(raspundeLan); await new Promise((ok, nu) => { server.once('error', nu); server.listen(port, gazda, ok); }); server.unref();
  lan = { server, gazda, baza: `http://${gazda}:${server.address().port}` }; return lan.baza;
}
/** Linkul unei previzualizări pentru rețeaua de acasă, sau null dacă legătura e oprită. */
export async function linkLan(id) { const p = previzualizare(String(id ?? '')), baza = await legaturaLan().catch(() => null); return p?.stare === 'gata' && baza ? `${baza}/v/${p.cheie}/` : null; }
export const _test = { reseteaza: () => { lista = null; lan?.server.close(); lan = null; }, DOSAR, uita: (n) => { delete gasite[n]; } };

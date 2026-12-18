// Trierea foto: pentru un dosar de poze, Jarvis măsoară pe calculator claritatea, expunerea, dublurile și seriile (și ochii închiși, dacă e pe calculator
// un detector local), apoi propune ce rămâne și ce pleacă. Omul hotărăște pe pagina de triere; abia la cererea lui se scriu notele pentru Lightroom.
// Pozele nu se deschid niciodată pentru scris, nu se mută și nu se șterg: discul cu material nu are copie. Tot ce face trierea (miniaturi, sesiuni,
// liste, XMP-uri „în dosarul Jarvis”) stă în PRIVAT\triere. Lângă poze ajung doar fișiere .xmp noi, pentru RAW, la cerere și fără să suprascrie nimic.
import { spawn, execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { basename, dirname, extname, join, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIVAT } from './config.mjs';
import { program } from './previzualizare.mjs';
import * as IM from './imagine-masuri.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
export const DOSAR = join(PRIVAT, 'triere');
export const FOTO = /\.(jpe?g|png|tiff?|webp|heic|heif|cr2|cr3|nef|nrw|arw|srf|sr2|dng|raf|orf|rw2|pef|srw|3fr|iiq|x3f)$/i;
/** RAW-uri proprietare: Lightroom citește notele lor din fișierul .xmp de lângă. JPEG, DNG, TIFF și HEIC își țin notele în ele, deci nu primesc .xmp. */
export const RAW = /\.(cr2|cr3|nef|nrw|arw|srf|sr2|raf|orf|rw2|pef|srw|3fr|iiq|x3f)$/i;
export const MAX_POZE = 3000;
const AICI = dirname(fileURLToPath(import.meta.url));
const scrieJson = (f, o) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.nou', JSON.stringify(o)); renameSync(f + '.nou', f); };
const citesteJson = (f) => { try { return parseJson(readFileSync(f, 'utf8')); } catch { return null; } };
/** Paza discului cu material: orice fișier scris de triere e în PRIVAT\triere, în afară de .xmp-urile noi de lângă RAW-uri. */
const inDosarulMeu = (f) => resolve(f).toLowerCase().startsWith(resolve(DOSAR).toLowerCase() + sep);

/** Pragurile, de reglat din setări. `stele`: nota pozelor păstrate; etichetele sunt cele implicite din Lightroom și Bridge. */
export const IMPLICITE = { neclarAbs: 25, neclarRel: 0.35, dubluraBiti: 5, serieBiti: 14, serieSec: 4, stele: 3, etichetaPastrate: 'Green', etichetaRespinse: 'Red', ochi: true };

/* ---------- Dosarul ---------- */
/** Pozele din dosar (și din subdosare, dacă `recursiv`), în ordinea numelui. Doar citește lista. */
export function listeaza(dosar, { recursiv = false, max = MAX_POZE } = {}) {
  const r = [], umbla = (d, adanc) => {
    let l = []; try { l = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of l.sort((a, b) => a.name.localeCompare(b.name, 'ro', { numeric: true }))) {
      if (r.length >= max) return;
      if (e.isDirectory()) { if (recursiv && adanc < 3 && !e.name.startsWith('.')) umbla(join(d, e.name), adanc + 1); }
      else if (e.isFile() && FOTO.test(e.name) && !e.name.startsWith('._')) r.push(join(d, e.name));
    }
  };
  umbla(dosar, 0); return r;
}

/* ---------- O poză ---------- */
// Începutul unui fișier, fără să-l deschidă altfel decât pentru citire (EXIF-ul stă la început).
function inceput(cale, n = 512 * 1024) { const fd = openSync(cale, 'r'); try { const b = Buffer.alloc(n), k = readSync(fd, b, 0, n, 0); return b.subarray(0, k); } finally { closeSync(fd); } }
const ruleazaFfmpeg = (prog, arg, intrare) => new Promise((ok, nu) => {
  const p = spawn(prog, arg, { windowsHide: true, stdio: [intrare ? 'pipe' : 'ignore', 'pipe', 'pipe'] }), out = []; let err = '';
  p.stdout.on('data', (b) => out.push(b)); p.stderr.on('data', (b) => { err = (err + b).slice(-1500); });
  p.on('error', nu); p.on('close', (cod) => (cod === 0 ? ok(Buffer.concat(out)) : nu(new Error(err.trim().split(/\r?\n/).at(-1) || 'ffmpeg a ieșit cu codul ' + cod))));
  if (intrare) { p.stdin.on('error', () => {}); p.stdin.end(intrare); }
});

/**
 * Măsoară o poză: claritatea, expunerea, amprenta, ora din EXIF; face miniatura (și, pentru detectorul de ochi, o copie mijlocie) în `dosarMic`.
 * Un RAW se citește prin JPEG-ul lui ascuns (previzualizarea de la cameră): nu e nevoie de niciun program de RAW.
 */
export async function masoara(cale, { id, dosarMic, mijlocie = false, ffmpeg }) {
  const st = statSync(cale), raw = RAW.test(cale) || /\.dng$/i.test(cale);
  let intrare = null, ex = {};
  if (raw) {
    const buf = readFileSync(cale); ex = IM.exif(buf); intrare = IM.jpegIncorporat(buf);
    if (!intrare) throw new Error('RAW fără previzualizare încorporată');
    if (!ex.data) ex = { ...IM.exif(intrare), ...ex };
  } else ex = IM.exif(inceput(cale));
  const miniatura = join(dosarMic, 'm', id + '.jpg'), mijloc = join(dosarMic, 'o', id + '.jpg');
  if (!inDosarulMeu(miniatura)) throw new Error('Miniatura ar ieși din dosarul trierii.');
  mkdirSync(dirname(miniatura), { recursive: true }); if (mijlocie) mkdirSync(dirname(mijloc), { recursive: true });
  const rot = IM.filtruOrientare(ex.orientare), pre = rot ? rot + ',' : '';
  const graf = `[0:v]${pre}split=${mijlocie ? 3 : 2}[a][b]${mijlocie ? '[c]' : ''};[a]scale=640:640:force_original_aspect_ratio=decrease:flags=area,format=gray[g];[b]scale=360:360:force_original_aspect_ratio=decrease,format=yuvj420p[t]${mijlocie ? ';[c]scale=1280:1280:force_original_aspect_ratio=decrease,format=yuvj420p[o]' : ''}`;
  const arg = ['-hide_banner', '-v', 'error', '-nostdin', ...(intrare ? ['-f', 'jpeg_pipe', '-i', 'pipe:0'] : ['-i', cale]), '-filter_complex', graf,
    '-map', '[g]', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'pgm', 'pipe:1', '-map', '[t]', '-frames:v', '1', '-q:v', '5', '-y', miniatura, ...(mijlocie ? ['-map', '[o]', '-frames:v', '1', '-q:v', '3', '-y', mijloc] : [])];
  const out = await ruleazaFfmpeg(ffmpeg, arg, intrare), img = IM.pgm(out);
  if (!img) throw new Error('Nu am putut citi imaginea');
  return { marime: st.size, data: ex.data ?? null, ora: ex.data ? null : Math.round(st.mtimeMs), aparat: ex.aparat ?? '', raw: RAW.test(cale), w: img.w, h: img.h,
    claritate: IM.claritate(img.gri, img.w, img.h), expunere: IM.expunere(img.gri), amprenta: IM.amprenta(img.gri, img.w, img.h), ...(mijlocie ? { mijloc } : {}) };
}

/* ---------- Ochii închiși (opțional) ---------- */
// Doar dacă pe calculator e Python cu OpenCV: un detector mic de fețe și ochi (Haar), local. Altfel trierea merge fără el și o spune.
let areOchi = null;
const python = () => process.env.JARVIS_PYTHON || 'python';
export function detectorOchi() {
  if (areOchi) return areOchi;
  return (areOchi = new Promise((gata) => execFile(python(), ['-I', '-c', 'import cv2; print(cv2.__version__)'], { windowsHide: true, timeout: 20_000 }, (e, out) => gata(e ? null : String(out).trim() || null))));
}
/** Pentru fiecare imagine mijlocie: { id: { fete, ochi, inchisi } }. `inchisi`: o față mare în care nu se vede niciun ochi deschis. */
export async function verificaOchi(lista) {
  if (!lista.length || !(await detectorOchi())) return null;
  const script = join(AICI, 'triere-ochi.py');
  return new Promise((gata) => {
    const p = spawn(python(), ['-I', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); let out = '';
    p.stdout.on('data', (b) => { out += b; }); p.on('error', () => gata(null));
    p.on('close', () => { const r = {}; for (const l of out.split('\n')) { try { const x = JSON.parse(l); if (x?.id) r[x.id] = { fete: x.fete | 0, ochi: x.ochi | 0, inchisi: !!x.inchisi }; } catch {} } gata(r); });
    p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify(lista.map((x) => ({ id: x.id, cale: x.mijloc }))));
  });
}

/* ---------- Ce se propune ---------- */
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const ora = (x) => x.data ?? x.ora ?? null;
/**
 * Din măsurători: grupurile (dubluri și serii), apoi propunerea pentru fiecare poză, cu motivele.
 * `sugestie`: 'pastreaza' | 'respinge' | 'verifica'. În fiecare grup rămâne cea mai clară poză fără probleme; celelalte sunt propuse la respins.
 */
export function propune(poze, praguri = {}) {
  const p = { ...IMPLICITE, ...praguri }, bune = poze.filter((x) => !x.eroare);
  const med = mediana(bune.map((x) => x.claritate.varf)), prag = Math.max(p.neclarAbs, p.neclarRel * med);
  // Grupuri: o poză intră în grupul uneia dintre ultimele șase dacă amprentele sunt foarte apropiate (dublură), sau apropiate și făcute la câteva secunde (serie).
  const ord = [...bune].sort((a, b) => (ora(a) ?? 0) - (ora(b) ?? 0) || a.nume.localeCompare(b.nume, 'ro', { numeric: true }));
  const grup = new Map(); let urm = 1;
  ord.forEach((x, i) => {
    for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
      const y = ord[k], d = IM.distanta(x.amprenta, y.amprenta), dt = x.data != null && y.data != null ? Math.abs(x.data - y.data) / 1000 : null; // ora fișierului nu spune când s-a făcut poza (copierea o schimbă)
      if (d <= p.dubluraBiti || (d <= p.serieBiti && dt != null && dt <= p.serieSec)) { grup.set(x.id, grup.get(y.id)); return; }
    }
    grup.set(x.id, urm++);
  });
  const membri = new Map(); for (const x of ord) { const g = grup.get(x.id); if (!membri.has(g)) membri.set(g, []); membri.get(g).push(x); }
  const probleme = (x) => {
    const m = [], e = IM.verdictExpunere(x.expunere);
    // O poză arsă sau întunecată are puțin contrast, deci laplacianul mic: acolo doar pragul absolut spune „neclară”.
    if (x.claritate.varf < (e ? p.neclarAbs : prag)) m.push('neclara');
    if (e) m.push(e === 'supra' ? 'supraexpusa' : 'subexpusa');
    if (x.ochi?.inchisi) m.push('ochi');
    return m;
  };
  const scor = (x) => x.claritate.varf * (probleme(x).length ? 0.3 : 1) * (x.ochi?.inchisi ? 0.5 : 1);
  const rez = new Map();
  for (const [g, l] of membri) {
    const cel = [...l].sort((a, b) => scor(b) - scor(a))[0];
    for (const x of l) {
      const m = probleme(x), motive = [...m];
      let s = m.includes('neclara') || m.includes('ochi') ? 'respinge' : m.length ? 'verifica' : 'pastreaza';
      if (l.length > 1) {
        if (x === cel) motive.push('cea-mai-buna'); else { s = 'respinge'; motive.push(IM.distanta(x.amprenta, cel.amprenta) <= p.dubluraBiti ? 'dublura' : 'serie'); }
      }
      rez.set(x.id, { grup: l.length > 1 ? g : null, inGrup: l.length, sugestie: s, motive, ...(l.length > 1 && x !== cel ? { maiBuna: cel.id } : {}) });
    }
  }
  for (const x of poze) if (x.eroare) rez.set(x.id, { grup: null, inGrup: 1, sugestie: 'verifica', motive: ['necitita'] });
  return { prag: Math.round(prag * 10) / 10, mediana: Math.round(med * 10) / 10, rez };
}

/* ---------- Sesiunea ---------- */
// O sesiune = un dosar trecut prin triere. Rămân ultimele cinci; miniaturile celor vechi se șterg (doar din PRIVAT\triere).
const fSesiune = (sid) => join(DOSAR, sid, 'sesiune.json');
export const sesiune = (sid) => (/^[a-z0-9-]{6,40}$/.test(String(sid)) ? citesteJson(fSesiune(sid)) : null);
export function sesiuni() {
  let l = []; try { l = readdirSync(DOSAR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => citesteJson(fSesiune(e.name))).filter(Boolean); } catch {}
  return l.sort((a, b) => Date.parse(b.pornit) - Date.parse(a.pornit));
}
function curataVechi(pastreaza = 5) { for (const s of sesiuni().slice(pastreaza)) { const d = join(DOSAR, s.id); if (inDosarulMeu(join(d, 'x'))) rmSync(d, { recursive: true, force: true }); } }
const salveaza = (s) => { s.schimbat = new Date().toISOString(); scrieJson(fSesiune(s.id), s); return s; };
export const finala = (x) => x.decizie ?? (x.sugestie === 'verifica' ? null : x.sugestie);

let curenta = null; // { id, oprit }
export const ruleaza = () => curenta?.id ?? null;
/**
 * Trece un dosar prin triere, în fundal. `laProgres(s)` la fiecare câteva poze. Întoarce sesiunea terminată.
 * `praguri`: din setări; `concurenta`: câte ffmpeg deodată.
 */
export async function triaza(dosar, { recursiv = false, praguri = {}, concurenta = 3, laProgres = () => {}, ffmpeg = null } = {}) {
  if (curenta) throw new Error('O triere rulează deja. Așteaptă să termine sau oprește-o.');
  dosar = resolve(String(dosar ?? '')); if (!existsSync(dosar) || !statSync(dosar).isDirectory()) throw new Error('Dosarul nu există.');
  const ff = ffmpeg ?? (await program('ffmpeg')); if (!ff) throw new Error('Pentru triere am nevoie de ffmpeg pe calculator. Nu l-am găsit.');
  const cai = listeaza(dosar, { recursiv }); if (!cai.length) throw new Error('În dosarul acesta nu am găsit nicio poză.');
  const p = { ...IMPLICITE, ...praguri }, ochi = p.ochi && !!(await detectorOchi());
  const id = new Date().toISOString().slice(0, 10) + '-' + randomUUID().slice(0, 8), dosarMic = join(DOSAR, id);
  const s = { v: 1, id, dosar, recursiv, pornit: new Date().toISOString(), stare: 'lucru', total: cai.length, facute: 0, ochi: ochi ? 'da' : 'indisponibil', poze: cai.map((c, i) => ({ id: 'p' + (i + 1), nume: c.slice(dosar.length + 1), cale: c })) };
  curenta = { id, oprit: false }; salveaza(s); laProgres(s);
  try {
    let k = 0;
    const lucrator = async () => { while (k < s.poze.length && !curenta.oprit) { const x = s.poze[k++]; try { Object.assign(x, await masoara(x.cale, { id: x.id, dosarMic, mijlocie: ochi, ffmpeg: ff })); } catch (e) { x.eroare = String(e.message).slice(0, 160); } s.facute++; if (s.facute % 10 === 0) { salveaza(s); laProgres(s); } } };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(6, concurenta)) }, lucrator));
    if (ochi && !curenta.oprit) {
      const r = await verificaOchi(s.poze.filter((x) => x.mijloc)); if (r) for (const x of s.poze) if (r[x.id]) x.ochi = r[x.id];
      for (const x of s.poze) if (x.mijloc) { try { rmSync(x.mijloc, { force: true }); } catch {} delete x.mijloc; }
    }
    const pr = propune(s.poze, p); s.prag = pr.prag; s.mediana = pr.mediana;
    for (const x of s.poze) Object.assign(x, pr.rez.get(x.id) ?? {});
    s.stare = curenta.oprit ? 'oprit' : 'gata'; s.terminat = new Date().toISOString(); salveaza(s); laProgres(s);
    curataVechi();
    return s;
  } finally { curenta = null; }
}
export const opreste = () => { if (curenta) curenta.oprit = true; return !!curenta; };

/** Hotărârea omului pentru o poză (sau pentru mai multe): 'pastreaza', 'respinge' sau null (înapoi la propunere). */
export function decide(sid, ids, decizie) {
  const s = sesiune(sid); if (!s) throw new Error('Sesiunea de triere nu mai există.');
  if (![null, 'pastreaza', 'respinge'].includes(decizie)) throw new Error('Decizie necunoscută.');
  const l = new Set((Array.isArray(ids) ? ids : [ids]).map(String)); let n = 0;
  for (const x of s.poze) if (l.has(x.id)) { if (decizie) x.decizie = decizie; else delete x.decizie; n++; }
  salveaza(s); return n;
}
/** Totalurile sesiunii, pentru pagină și pentru Jarvis. */
export function totaluri(s) {
  const t = { total: s.poze.length, pastrate: 0, respinse: 0, deVazut: 0, neclare: 0, dubluri: 0, serii: 0, expunere: 0, ochi: 0, necitite: 0, hotarate: 0 };
  const grupuri = new Set();
  for (const x of s.poze) {
    const f = finala(x); if (f === 'pastreaza') t.pastrate++; else if (f === 'respinge') t.respinse++; else t.deVazut++;
    if (x.decizie) t.hotarate++;
    const m = x.motive ?? []; if (m.includes('neclara')) t.neclare++; if (m.includes('dublura')) t.dubluri++; if (x.grup) grupuri.add(x.grup);
    if (m.includes('supraexpusa') || m.includes('subexpusa')) t.expunere++; if (m.includes('ochi')) t.ochi++; if (m.includes('necitita')) t.necitite++;
  }
  t.serii = grupuri.size; return t;
}
export const rezumat = (s) => { const t = totaluri(s); return `${cate(t.total, '1 poză', 'poze')}: ${t.pastrate} păstrate, ${t.respinse} respinse, ${t.deVazut} de văzut (${t.neclare} neclare, ${t.dubluri} dubluri, ${t.serii} serii, ${t.expunere} cu expunere slabă${s.ochi === 'da' ? `, ${t.ochi} cu ochii închiși` : ''})`; };

/** O pagină din sesiune pentru ecran, cu miniaturile ca date (pagina nu are voie la fișiere). Căile doar pe calculator. */
export function pagina(sid, { filtru = 'toate', de = 0, cate = 48, cuCai = true, cuMiniaturi = true } = {}) {
  const s = sesiune(sid); if (!s) throw new Error('Sesiunea de triere nu mai există.');
  const potriveste = { toate: () => true, pastrate: (x) => finala(x) === 'pastreaza', respinse: (x) => finala(x) === 'respinge', devazut: (x) => finala(x) == null, serii: (x) => !!x.grup, neclare: (x) => (x.motive ?? []).includes('neclara') }[filtru] ?? (() => true);
  const l = s.poze.filter(potriveste), bucata = l.slice(Math.max(0, de | 0), Math.max(0, de | 0) + Math.min(120, Math.max(1, cate | 0)));
  const mini = (x) => { if (!cuMiniaturi) return null; try { return 'data:image/jpeg;base64,' + readFileSync(join(DOSAR, s.id, 'm', x.id + '.jpg')).toString('base64'); } catch { return null; } };
  return { id: s.id, dosar: cuCai ? s.dosar : basename(s.dosar), stare: s.stare, total: l.length, de, totaluri: totaluri(s), ochi: s.ochi, prag: s.prag,
    poze: bucata.map((x) => ({ id: x.id, nume: x.nume, raw: !!x.raw, sugestie: x.sugestie ?? 'verifica', decizie: x.decizie ?? null, motive: x.motive ?? [], grup: x.grup ?? null, maiBuna: x.maiBuna ?? null,
      claritate: x.claritate?.varf ?? null, expunere: x.expunere?.medie ?? null, eroare: x.eroare ?? null, miniatura: mini(x) })) };
}

/* ---------- Notele pentru Lightroom ---------- */
const esc = (t) => String(t).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
/** Un fișier .xmp mic, cu nota și eticheta: Lightroom și Bridge îl citesc lângă RAW. */
export function xmp({ nota, eticheta }) {
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Jarvis">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about=""\n    xmlns:xmp="http://ns.adobe.com/xap/1.0/"\n    xmp:Rating="${nota | 0}"${eticheta ? `\n    xmp:Label="${esc(eticheta)}"` : ''}/>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>\n`;
}
/**
 * Ce s-ar scrie, fără să scrie nimic. `mod`: 'langa' (lângă RAW-uri; doar fișiere noi) sau 'jarvis' (toate în PRIVAT\triere\<sesiune>\xmp, de copiat de mână).
 * Doar pozele hotărâte (de om sau de propunere, fără cele „de văzut”) primesc notă. Întoarce { scrie: [{ tinta, continut, nume }], existente, faraXmp, cheie }.
 */
export function planXmp(sid, { mod = 'langa', praguri = {} } = {}) {
  const s = sesiune(sid); if (!s) throw new Error('Sesiunea de triere nu mai există.');
  const p = { ...IMPLICITE, ...praguri }, scrie = [], existente = [], faraXmp = [], vazute = new Set();
  for (const x of s.poze) {
    const f = finala(x); if (!f || x.eroare) continue;
    if (!RAW.test(x.cale)) { faraXmp.push(x.nume); continue; }
    const pp = parse(x.cale), tinta = mod === 'jarvis' ? join(DOSAR, s.id, 'xmp', x.nume.replace(/[\\/]/g, '__').replace(/\.[^.]+$/, '') + '.xmp') : join(pp.dir, pp.name + '.xmp');
    if (vazute.has(tinta.toLowerCase())) continue; vazute.add(tinta.toLowerCase());
    if (existsSync(tinta)) { existente.push(x.nume); continue; } // poate avea reglajele din Camera Raw: nu se atinge
    scrie.push({ tinta, nume: x.nume, continut: xmp(f === 'pastreaza' ? { nota: p.stele, eticheta: p.etichetaPastrate } : { nota: -1, eticheta: p.etichetaRespinse }) });
  }
  const cheie = createHash('sha256').update(mod + '\n' + scrie.map((x) => x.tinta + '\n' + x.continut).join('\n')).digest('hex').slice(0, 16);
  return { mod, scrie, existente, faraXmp, cheie };
}
/** Scrie planul, dacă `cheie` e cea arătată omului (nimic nu s-a schimbat între timp). Fișierele existente nu se suprascriu niciodată ('wx'). */
export function scrieXmp(sid, { mod = 'langa', cheie, praguri = {} } = {}) {
  const pl = planXmp(sid, { mod, praguri }); if (!cheie || cheie !== pl.cheie) throw new Error('Lista s-a schimbat de când ai văzut-o. Uită-te din nou înainte să scriu.');
  const scrise = [], sarite = [];
  for (const x of pl.scrie) {
    if (mod === 'jarvis' && !inDosarulMeu(x.tinta)) { sarite.push(x.nume); continue; }
    if (mod === 'langa' && (!RAW.test(x.nume) || extname(x.tinta).toLowerCase() !== '.xmp')) { sarite.push(x.nume); continue; }
    try { mkdirSync(dirname(x.tinta), { recursive: true }); writeFileSync(x.tinta, x.continut, { flag: 'wx' }); scrise.push(x.tinta); } catch { sarite.push(x.nume); }
  }
  const s = sesiune(sid); s.xmp = [...(s.xmp ?? []), { la: new Date().toISOString(), mod, scrise: scrise.length, sarite: sarite.length + pl.existente.length }]; salveaza(s);
  const jurnal = join(DOSAR, sid, 'xmp-scrise.txt'); try { writeFileSync(jurnal, scrise.join('\n') + '\n', { flag: 'a' }); } catch {}
  return { scrise: scrise.length, sarite: [...pl.existente, ...sarite], faraXmp: pl.faraXmp.length, jurnal, dosar: mod === 'jarvis' ? join(DOSAR, sid, 'xmp') : s.dosar };
}
/** Lista în dosarul Jarvis (CSV pentru tabel, plus numele păstrate, câte unul pe rând). Nu atinge dosarul cu poze. */
export function exportaListe(sid) {
  const s = sesiune(sid); if (!s) throw new Error('Sesiunea de triere nu mai există.');
  const d = join(DOSAR, sid), q = (t) => `"${String(t ?? '').replace(/"/g, '""')}"`;
  const csv = ['nume,decizie,sugestie,motive,claritate,expunere,grup', ...s.poze.map((x) => [q(x.nume), finala(x) ?? 'de vazut', x.sugestie ?? '', q((x.motive ?? []).join(' ')), x.claritate?.varf ?? '', x.expunere?.medie ?? '', x.grup ?? ''].join(','))].join('\n');
  writeFileSync(join(d, 'triere.csv'), '﻿' + csv + '\n'); writeFileSync(join(d, 'pastrate.txt'), s.poze.filter((x) => finala(x) === 'pastreaza').map((x) => x.nume).join('\n') + '\n');
  return { csv: join(d, 'triere.csv'), pastrate: join(d, 'pastrate.txt') };
}
export const _test = { inDosarulMeu, reseteaza: () => { curenta = null; areOchi = null; } };

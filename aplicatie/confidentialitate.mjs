// Confidențialitatea, pe calculator: ce pleacă și unde (harta din Setări › Confidențialitate), cât se păstrează,
// exportul care se poate citi (zip necriptat: Markdown, JSON, CSV) și „Șterge tot” (folderul de date mutat în Coșul de reciclare).
// Fișierele omului (folderul de lucru, proiectele, documentele) nu se ating niciodată: aici se lucrează doar în folderul de date al lui Jarvis.
// Informare, nu consultanță juridică.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, parse, relative, resolve, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { PRIVAT } from './config.mjs';
import { marcheazaText } from './eticheta-ai.mjs';
import { eSecret } from './clase-actiuni.mjs';

import { parseJson } from './json-sigur.mjs';
/* ---------- Harta: ce pleacă de pe calculator, acum ---------- */
/**
 * Rândurile ecranului, ca coduri: pagina le scrie în limba ei. Fiecare rând: { id, fel, bine } (bine = nu pleacă nimic sau pleacă doar criptat).
 * @param {{motor: string|null, mod: string, plata: string, abonament: boolean, api: boolean, contChatGPT: boolean, voci: {online: boolean}[], doarVociOffline: boolean, stt: boolean, vreme: string, releu: boolean, pc: boolean, capturi: string, clientiDoarApi: boolean, pastrare: number}} o
 */
export function harta(o) {
  const r = [];
  // Modelul: unde pleacă cererile și ce citește Jarvis pentru ele.
  let model;
  if (o.mod === 'local' || !o.motor) model = o.mod === 'local' ? 'local' : 'neconectat';
  else if (o.motor === 'chatgpt') model = o.contChatGPT ? 'openai-cont' : 'openai-api';
  else if (o.plata === 'api' || !o.abonament) model = 'anthropic-api';
  else if (o.plata === 'abonament' || !o.api) model = 'anthropic-abonament';
  else model = 'anthropic-ambele';
  r.push({ id: 'model', fel: model, bine: model === 'local' || model === 'neconectat' ? true : null });
  // Datele de clienți: pe cheia API (DPA) sau după regula obișnuită.
  if (o.motor === 'claude' && o.mod !== 'local') r.push({ id: 'clienti', fel: o.clientiDoarApi ? (o.api ? 'api' : 'faracheie') : 'obisnuit', bine: o.clientiDoarApi && o.api ? true : o.clientiDoarApi ? false : null });
  // Vocea lui Jarvis: Microsoft online (neoficial) sau doar de pe calculator.
  const online = o.voci.some((v) => v.online), offline = o.voci.some((v) => !v.online);
  r.push({ id: 'voce', fel: !o.voci.length ? 'browser' : o.doarVociOffline ? (offline ? 'offline' : 'browser') : online ? 'microsoft' : 'offline', bine: !o.voci.length ? null : o.doarVociOffline || !online });
  r.push({ id: 'dictare', fel: o.stt ? 'ambele' : 'browser', bine: null });
  r.push({ id: 'trezire', fel: 'local', bine: true });
  r.push({ id: 'vreme', fel: o.vreme === 'met-norway' ? 'met-norway' : 'open-meteo', bine: null });
  r.push({ id: 'telefon', fel: o.releu ? 'releu' : 'fara', bine: true });
  r.push({ id: 'ecran', fel: o.pc ? (o.capturi === 'sterge' ? 'sterge' : 'pastreaza') : 'oprit', bine: o.pc ? null : true });
  r.push({ id: 'local', fel: o.pastrare ? 'zile' : 'mereu', zile: o.pastrare, bine: true });
  return r;
}

/* ---------- Păstrarea ---------- */
/**
 * Șterge conversațiile mai vechi de `zile` din istoric și, dacă așa e setat, capturile de ecran.
 * Rulează la pornire și o dată pe zi. Întoarce câte s-au șters.
 */
export function aplicaPastrarea({ zile = 0, capturi = 'pastreaza', dosar = PRIVAT, acum = Date.now() } = {}) {
  const r = { conversatii: 0, capturi: 0 };
  // Istoricul de acum și bucățile mutate în istoric-arhiva/ (QA P1) urmează aceeași regulă de păstrare.
  const arhiva = join(dosar, 'istoric-arhiva');
  const fisiere = [join(dosar, 'istoric.jsonl'), ...(() => { try { return readdirSync(arhiva).filter((n) => n.endsWith('.jsonl')).map((n) => join(arhiva, n)); } catch { return []; } })()];
  for (const ist of fisiere) if (zile > 0 && existsSync(ist)) {
    const prag = acum - zile * 864e5, linii = readFileSync(ist, 'utf8').split('\n').filter((l) => l.trim());
    const raman = linii.filter((l) => { try { const x = JSON.parse(l), la = Date.parse(x.la); return !Number.isFinite(la) || la >= prag; } catch { return true; } });
    const sterse = linii.length - raman.length; r.conversatii += sterse;
    if (sterse && !raman.length && ist.startsWith(arhiva)) rmSync(ist, { force: true });
    else if (sterse) { writeFileSync(ist + '.nou', raman.length ? raman.join('\n') + '\n' : ''); renameSync(ist + '.nou', ist); }
  }
  if (capturi === 'sterge') r.capturi = stergeCapturi({ dosar, acum });
  return r;
}
/** Capturile de ecran din folderul de date, mai vechi de câteva minute (cea folosită chiar acum de un răspuns rămâne până termină). */
export function stergeCapturi({ dosar = PRIVAT, acum = Date.now(), dupa = 5 * 60_000 } = {}) {
  const d = join(dosar, 'ecran'); let n = 0;
  if (!existsSync(d)) return 0;
  for (const f of readdirSync(d)) {
    if (!/^ecran-.*\.(jpg|png)$/i.test(f)) continue;
    try { if (acum - statSync(join(d, f)).mtimeMs >= dupa) { rmSync(join(d, f), { force: true }); n++; } } catch {}
  }
  return n;
}

/* ---------- Exportul care se poate citi ---------- */
// Nu intră: cheile (criptate de Windows, oricum nefolositoare pe alt calculator), legătura cu telefonul, motoarele descărcate, sunetele ținute minte,
// profilul de browser al HUD-ului și copiile de siguranță (sunt deja copii).
// La fel cheia serverului local (acces.json), cheile legăturii cu telefoanele (telefoane.json, chei.json) și profilul ferestrei lui Jarvis, în care stă cookie-ul cu cheia (R1, M7, M15).
const FARA_DOSARE = new Set(['motoare', 'voce-cache', 'hud-profil', 'pagina-profil', 'copii', 'releu', 'control']);
const FARA_FISIERE = /^(cheie-.*\.txt|releu.*\.json|acces\.json|chei\.json|telefoane\.json.*|port\.txt|.*\.stricat\.json|.*\.nou|.*\.tmp)$/i;
const MAX_FISIER = 50 * 1048576, MAX_TOTAL = 400 * 1048576;

/** Un zip obișnuit (deflate), fără parolă: se deschide cu Windows. `intrari`: [{ nume, date: Buffer, la?: Date }]. */
export function zipSimplu(intrari, acum = new Date()) {
  const parti = [], central = []; let loc = 0;
  for (const { nume, date, la = acum } of intrari) {
    const d = la instanceof Date && !Number.isNaN(la.getTime()) ? la : acum;
    const ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), zi = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const strans = deflateRawSync(date, { level: 6 }), metoda = strans.length < date.length ? 8 : 0, corp = metoda ? strans : date, n = Buffer.from(nume, 'utf8'), crc = crc32(date) >>> 0;
    const cap = Buffer.alloc(30); cap.writeUInt32LE(0x04034b50, 0); cap.writeUInt16LE(20, 4); cap.writeUInt16LE(0x0800, 6); cap.writeUInt16LE(metoda, 8); cap.writeUInt16LE(ora, 10); cap.writeUInt16LE(zi, 12);
    cap.writeUInt32LE(crc, 14); cap.writeUInt32LE(corp.length, 18); cap.writeUInt32LE(date.length, 22); cap.writeUInt16LE(n.length, 26); cap.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); cap.copy(c, 6, 4, 30); c.writeUInt32LE(loc, 42);
    parti.push(cap, n, corp); central.push(c, n); loc += 30 + n.length + corp.length;
  }
  const dir = Buffer.concat(central), sf = Buffer.alloc(22);
  sf.writeUInt32LE(0x06054b50, 0); sf.writeUInt16LE(intrari.length, 8); sf.writeUInt16LE(intrari.length, 10); sf.writeUInt32LE(dir.length, 12); sf.writeUInt32LE(loc, 16);
  return Buffer.concat([...parti, dir, sf]);
}

const csv = (rows) => rows.map((r) => r.map((x) => { const t = x == null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x); return /[",;\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n') + '\r\n';
/** Clienții ca tabel: un rând pe proiect (sau unul pe client fără proiecte), cu câmpurile simple ale fiecăruia. */
export function clientiCsv(d) {
  const lista = Array.isArray(d?.clienti) ? d.clienti : [], simple = (o) => Object.entries(o ?? {}).filter(([, v]) => v == null || typeof v !== 'object');
  const cc = [...new Set(lista.flatMap((c) => simple(c).map(([k]) => k)))], cp = [...new Set(lista.flatMap((c) => (c.proiecte ?? []).flatMap((p) => simple(p).map(([k]) => k))))];
  const rows = [[...cc.map((k) => 'client.' + k), ...cp.map((k) => 'proiect.' + k), 'proiect.facturi', 'proiect.oferte']];
  for (const c of lista) {
    const proiecte = c.proiecte?.length ? c.proiecte : [null];
    for (const p of proiecte) rows.push([...cc.map((k) => c[k]), ...cp.map((k) => p?.[k]), p?.facturi?.length ? p.facturi : '', p?.oferte?.length ? p.oferte : '']);
  }
  return csv(rows);
}
/** Conversația cu Jarvis, ca Markdown, cu răspunsurile marcate ca generate de AI. */
export function conversatiiMd(linii, limba = 'ro') {
  const en = limba === 'en', parti = [`# ${en ? 'Conversation with Jarvis' : 'Conversația cu Jarvis'}`, ''];
  for (const x of linii) {
    parti.push(`## ${x.la ?? ''}${x.deLa ? ` · ${x.deLa}` : ''}`, '', `**${en ? 'You' : 'Tu'}:** ${String(x.cerere ?? '').trim()}`, '');
    if (x.raspuns) parti.push(`**Jarvis (${en ? 'AI assistant' : 'asistent AI'}${x.model ? ', ' + x.model : ''}):** ${String(x.raspuns).trim()}`, '');
    if (x.eroare) parti.push(`*${String(x.eroare).trim()}*`, '');
  }
  return marcheazaText(parti.join('\n'), { format: 'md', limba });
}

/** Ce intră în export: fișierele lui Jarvis din folderul de date, plus variantele care se pot citi. */
export function intrariExport({ dosar = PRIVAT, limba = 'ro', acum = new Date() } = {}) {
  const intrari = [], total = { m: 0 }, sarite = [];
  const adauga = (nume, date, la) => { if (total.m + date.length > MAX_TOTAL) { sarite.push(nume); return; } total.m += date.length; intrari.push({ nume, date, la }); };
  (function prin(d) {
    let lista; try { lista = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const x of lista) {
      const f = join(d, x.name), rel = relative(dosar, f).split(sep).join('/');
      if (x.isDirectory()) { if (!FARA_DOSARE.has(rel.split('/')[0])) prin(f); continue; }
      if (!x.isFile() || FARA_FISIERE.test(x.name) || eSecret(x.name)) continue; // și orice altceva trecut la căi secrete (clase-actiuni.mjs)
      try { const s = statSync(f); if (s.size > MAX_FISIER) { sarite.push(rel); continue; } adauga('date/' + rel, readFileSync(f), s.mtime); } catch { sarite.push(rel); }
    }
  })(dosar);
  // Variantele care se citesc fără Jarvis.
  const json = (f) => { try { return parseJson(readFileSync(join(dosar, f), 'utf8')); } catch { return null; } };
  const ist = (() => { try { return readFileSync(join(dosar, 'istoric.jsonl'), 'utf8').split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); } catch { return []; } })();
  if (ist.length) { adauga('conversatii.md', Buffer.from(conversatiiMd(ist, limba)), acum); adauga('conversatii.json', Buffer.from(JSON.stringify(ist, null, 1)), acum); }
  const cl = json('clienti.json'); if (cl) adauga('clienti.csv', Buffer.from('﻿' + clientiCsv(cl)), acum); // cu semnul UTF-8, ca Excel să citească diacriticele
  const en = limba === 'en';
  adauga(en ? 'README.txt' : 'CITESTE.txt', Buffer.from((en
    ? ['Export of your Jarvis data, made on ' + acum.toISOString() + '.', 'conversatii.md / conversatii.json: the conversation; clienti.csv: clients and projects; date/: the original files from the Jarvis data folder.', 'Not included: API keys, the phone link, downloaded engines, cached voice audio and backups.', `Skipped (too large or unreadable): ${sarite.join(', ') || 'nothing'}.`, 'Jarvis replies are AI-generated (AI assistant).']
    : ['Exportul datelor tale din Jarvis, făcut pe ' + acum.toISOString() + '.', 'conversatii.md / conversatii.json: conversația; clienti.csv: clienții și proiectele; date/: fișierele originale din folderul de date al lui Jarvis.', 'Nu intră: cheile API, legătura cu telefonul, motoarele descărcate, sunetele de voce ținute minte și copiile de siguranță.', `Sărite (prea mari sau necitibile): ${sarite.join(', ') || 'nimic'}.`, 'Răspunsurile lui Jarvis sunt generate de AI (asistent AI).']).join('\r\n') + '\r\n'), acum);
  return { intrari, sarite };
}
/** Scrie exportul în folderul ales (implicit folderul de lucru) și întoarce calea. */
export function exporta({ dosar = PRIVAT, spre, limba = 'ro', acum = new Date() }) {
  if (!spre) throw new Error('Nu am unde să scriu exportul. Alege un folder de lucru din pașii de configurare.');
  mkdirSync(spre, { recursive: true });
  const { intrari, sarite } = intrariExport({ dosar, limba, acum }), cale = join(spre, `Jarvis-export-${acum.toISOString().slice(0, 10)}-${String(acum.getHours()).padStart(2, '0')}${String(acum.getMinutes()).padStart(2, '0')}.zip`);
  writeFileSync(cale + '.nou', zipSimplu(intrari, acum)); renameSync(cale + '.nou', cale);
  return { cale, fisiere: intrari.length, sarite };
}

/* ---------- Șterge tot ---------- */
/** Folderul de date poate fi mutat întreg doar dacă e chiar al lui Jarvis: nu un disc, nu profilul, nu un folder fără config.json. */
export function poateSterge(dosar = PRIVAT) {
  const d = resolve(dosar), acasa = resolve(homedir());
  if (parse(d).root === d || d.toLowerCase() === acasa.toLowerCase() || acasa.toLowerCase().startsWith(d.toLowerCase() + sep)) return 'Folderul de date e prea larg ca să-l șterg întreg.';
  if (!existsSync(join(d, 'config.json'))) return 'Nu găsesc folderul de date al lui Jarvis.';
  return '';
}
const ps = (script, arg) => new Promise((ok, nu) => { execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script, arg], { windowsHide: true, timeout: 120_000 }, (e, out, err) => (e ? nu(new Error(String(err || e.message).trim().slice(0, 300))) : ok(out))); });
/** Mută un folder în Coșul de reciclare (Windows), de unde omul îl poate scoate înapoi. */
export const laCos = (f) => ps("param($p) Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin')", f);
/**
 * Mută tot folderul de date în Coșul de reciclare. Întâi îl redenumește: dacă un fișier e ținut deschis, nu se mută nimic.
 * `inainte`: ce se face înainte (de exemplu dezlegarea telefoanelor de pe releu). `cos`: mutarea propriu-zisă (alta doar la teste).
 */
export async function stergeTot({ dosar = PRIVAT, inainte = async () => {}, cos = laCos, acum = new Date() } = {}) {
  const motiv = poateSterge(dosar); if (motiv) throw new Error(motiv);
  const d = resolve(dosar), mutat = join(dirname(d), `${basename(d)}-sters-${acum.toISOString().replace(/[^\d]/g, '').slice(0, 14)}`);
  await inainte();
  try { renameSync(d, mutat); } catch { throw new Error('Unele fișiere sunt încă deschise (de exemplu HUD-ul sau o copie de siguranță în lucru). Închide-le și încearcă din nou; nu am șters nimic.'); }
  try { await cos(mutat); } catch (e) { try { renameSync(mutat, d); } catch {} throw new Error('Nu am putut muta datele în Coșul de reciclare: ' + e.message); }
  return { mutat: basename(mutat) };
}

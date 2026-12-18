// Fișierele trase în chat. Ajung pe calculator în folderul de lucru, la „Primite”; cele alese de pe disc rămân unde sunt, fără copie.
// Jarvis primește pentru fiecare calea și câteva date (nume, fel, mărime). Pozele și PDF-urile mici merg și ca atașamente la Claude.
// De pe telefon vin în bucăți, prin releul criptat, cu limita lui de mărime.
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { PRIVAT, config } from './config.mjs';

import { parseJson, scrieAtomic } from './json-sigur.mjs';
const MB = 1048576;
// `bucata`: cât încape într-un plic al releului (în caractere base64). `poza`, `pdf`, `atasate`: ce merge ca atașament la Claude, restul rămâne cale + date.
export const LIMITE = { pc: 500 * MB, telefon: 8 * MB, bucata: 220_000, poza: 4 * MB, pdf: 8 * MB, atasate: 12 * MB, cate: 10 };
const FELURI = {
  imagine: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'heic', 'svg', 'psd', 'raw', 'cr2', 'cr3', 'arw', 'nef', 'dng'], clip: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'mxf', 'm4v', 'mts'],
  sunet: ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac', 'aif', 'aiff'], pdf: ['pdf'], document: ['doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'json', 'srt'], arhiva: ['zip', 'rar', '7z'],
};
const NUME_FEL = { imagine: 'imagine', clip: 'clip video', sunet: 'sunet', pdf: 'PDF', document: 'document', arhiva: 'arhivă', fisier: 'fișier' };
const ATASABIL = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf' };
const ext = (nume) => extname(nume).slice(1).toLowerCase();
export const felul = (nume) => Object.keys(FELURI).find((f) => FELURI[f].includes(ext(nume))) ?? 'fisier';
export const marimeText = (o) => (o >= MB ? (o / MB).toLocaleString('ro-RO', { maximumFractionDigits: o >= 10 * MB ? 0 : 1 }) + ' MB' : Math.max(1, Math.round(o / 1024)) + ' KB');

const gresit = (m) => new Error(m);
const registru = new Map(), inLucru = new Map(), aleCererii = new Map(); // id fișier → fișier; id urcare de pe telefon → stare; id cerere → fișierele ei
const tine = (m, k, v, max) => { m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); return v; };
export const dosarPrimite = () => join(config().folder || PRIVAT, 'Primite'); // fără folder de lucru (înainte de configurare), în folderul de date

// Fișierele primite care s-ar putea rula (programe, scripturi, scurtături) se păstrează cu „.txt” la coadă: se pot citi, dar nu pornesc (R1, S10).
export const EXECUTABIL = /\.(exe|com|bat|cmd|ps1|psm1|psd1|ps1xml|psc1|vbs|vbe|js|jse|wsf|wsh|wsc|msi|msp|mst|scr|pif|lnk|url|hta|cpl|reg|jar|appref-ms|application|gadget|msc|inf|sct|chm|dll|ocx|sys|scf|library-ms|settingcontent-ms|xll|iso|img|vhd|vhdx|appx|msix|appxbundle|msixbundle|diagcab)$/i;
/** Numele, fără cale și fără semnele pe care Windows nu le primește. */
export function numeCurat(nume) {
  const n = basename(String(nume ?? '').replace(/\\/g, '/')).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '').replace(/[. ]+$/, '').trim().slice(-120);
  return !n ? 'fisier' : EXECUTABIL.test(n) ? n + '.txt' : n;
}
/** O cale liberă în „Primite”: „poza.jpg”, apoi „poza (2).jpg”. */
function caleLibera(nume) {
  const d = dosarPrimite(); mkdirSync(d, { recursive: true });
  const e = extname(nume), b = nume.slice(0, nume.length - e.length);
  for (let i = 1; ; i++) { const c = join(d, i === 1 ? nume : `${b} (${i})${e}`); if (!existsSync(c)) return c; }
}
function inregistreaza(cale, { copiat }) {
  const st = statSync(cale), nume = basename(cale), id = randomUUID();
  if (copiat) noteazaCopia(cale, st);
  return tine(registru, id, { id, nume, cale, marime: st.size, fel: felul(nume), copiat }, 500);
}
/* ---------- Curățenia din „Primite” ---------- */
// Doar copiile făcute de Jarvis (fișierele trase în chat sau trimise de pe telefon) sunt ale lui. Fiecare e trecută într-o listă, cu mărimea și clipa primirii.
// După numărul de zile ales în Setări (0 = niciodată, cum e la început), copiile vechi pleacă în Coșul de reciclare, de unde se pot lua înapoi.
// Nu se atinge nimic altceva: fișierele alese de pe disc (rămân unde sunt și nu intră în listă), ce a pus omul cu mâna lui în „Primite” și copiile schimbate după primire.
const LISTA_COPII = join(PRIVAT, 'primite.json');
const copii = () => { try { const l = parseJson(readFileSync(LISTA_COPII, 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } };
const scrieCopii = (l) => { try { scrieAtomic(LISTA_COPII, JSON.stringify(l.slice(-5000))); } catch (e) { console.error(e); } };
function noteazaCopia(cale, st) { scrieCopii([...copii().filter((c) => c.cale !== cale), { cale, marime: st.size, la: Date.now() }]); }
/**
 * Trimite în Coș copiile din „Primite” mai vechi de `zile` zile. `laCos(cai)` e cel care mută (verificari.mjs); întoarce { mutate, octeti }.
 * O copie pleacă doar dacă e încă în dosarul „Primite”, are aceeași mărime ca la primire și nu a fost schimbată de atunci; altfel iese doar din listă și rămâne pe disc.
 */
export async function curataPrimite({ zile, laCos, acum = Date.now() } = {}) {
  if (!(zile > 0) || typeof laCos !== 'function') return { mutate: 0, octeti: 0 };
  const dosar = resolve(dosarPrimite()).toLowerCase(), l = copii(), vechi = l.filter((c) => acum - c.la >= zile * 86_400_000), deDus = [];
  if (!vechi.length) return { mutate: 0, octeti: 0 };
  for (const c of vechi) { try { const st = statSync(c.cale); if (st.isFile() && resolve(dirname(c.cale)).toLowerCase() === dosar && st.size === c.marime && st.mtimeMs <= c.la + 60_000) deDus.push(c); } catch {} }
  if (deDus.length) await laCos(deDus.map((c) => c.cale));
  const plecate = deDus.filter((c) => !existsSync(c.cale));
  // Din listă ies toate cele vechi: cele plecate, cele dispărute și cele care nu mai sunt „ale lui” (schimbate sau mutate). Cele pe care Coșul nu le-a putut lua rămân pentru data viitoare.
  const raman = new Set(deDus.filter((c) => existsSync(c.cale)).map((c) => c.cale)); scrieCopii(l.filter((c) => !vechi.includes(c) || raman.has(c.cale)));
  for (const [id, f] of registru) if (plecate.some((c) => c.cale === f.cale)) registru.delete(id);
  return { mutate: plecate.length, octeti: plecate.reduce((a, c) => a + c.marime, 0) };
}

/** Ce află pagina despre un fișier primit. Calea rămâne pe calculator: pe ecran ajunge doar în textul cererii. */
export const pentruEcran = ({ id, nume, marime, fel }) => ({ id, nume, marime, fel });

/** Un fișier tras în pagina de pe calculator: corpul cererii se scrie direct pe disc, cu limită. */
export async function primesteFlux(flux, { nume, limita = LIMITE.pc } = {}) {
  const cale = caleLibera(numeCurat(nume)), temp = cale + '.parte', iesire = createWriteStream(temp); let marime = 0;
  try {
    await pipeline(flux, async function* (sursa) { for await (const b of sursa) { marime += b.length; if (marime > limita) throw gresit(`Fișierul e prea mare pentru tras în chat (cel mult ${marimeText(limita)}). Alege-l de pe disc cu agrafa: rămâne unde e.`); yield b; } }, iesire);
    if (!marime) throw gresit('Fișierul e gol sau e un folder.');
    renameSync(temp, cale);
  } catch (e) {
    if (!iesire.closed) await new Promise((gata) => iesire.once('close', gata)); // fișierul se șterge abia după ce s-a închis, altfel rămâne pe jumătate
    rmSync(temp, { force: true }); throw e;
  }
  return inregistreaza(cale, { copiat: true });
}
/** Un fișier ales de pe disc, din fereastra Windows: rămâne unde e, fără copie. */
export function primesteCale(cale) {
  const c = resolve(String(cale ?? '').trim());
  if (!isAbsolute(String(cale ?? '').trim()) || !existsSync(c) || !statSync(c).isFile()) throw gresit('Nu găsesc fișierul ales.');
  return inregistreaza(c, { copiat: false });
}
/** O bucată venită de pe telefon. Bucățile vin pe rând; aceeași bucată primită de două ori nu strică nimic. */
export function primesteBucata({ id, nume, parte, din, date } = {}) {
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id) || !Number.isInteger(parte) || !Number.isInteger(din) || parte < 1 || parte > din || din > 400 || typeof date !== 'string' || date.length > LIMITE.bucata) throw gresit('Bucata de fișier nu e bună.');
  let u = inLucru.get(id);
  if (u?.fisier) return { fisier: pentruEcran(u.fisier) }; // ultima bucată, retrimisă
  if (!u) { if (parte !== 1) throw gresit('Fișierul a rămas neterminat. Trimite-l din nou.'); const cale = caleLibera(numeCurat(nume)); u = tine(inLucru, id, { cale, temp: cale + '.parte', urmatoarea: 1, marime: 0 }, 20); writeFileSync(u.temp, ''); }
  if (parte < u.urmatoarea) return { primit: parte };
  if (parte !== u.urmatoarea) throw gresit('Bucățile fișierului au venit amestecat. Trimite-l din nou.');
  const b = Buffer.from(date, 'base64'); u.marime += b.length;
  if (u.marime > LIMITE.telefon) { rmSync(u.temp, { force: true }); inLucru.delete(id); throw gresit(`De pe telefon încap cel mult ${marimeText(LIMITE.telefon)}.`); }
  appendFileSync(u.temp, b); u.urmatoarea++;
  if (parte < din) return { primit: parte };
  if (!u.marime) { rmSync(u.temp, { force: true }); inLucru.delete(id); throw gresit('Fișierul e gol.'); }
  renameSync(u.temp, u.cale); u.fisier = inregistreaza(u.cale, { copiat: true });
  return { fisier: pentruEcran(u.fisier) };
}

/** Ce scrie în cerere despre fișiere: Jarvis află unde sunt și ce sunt, cu orice motor. */
export const textFisiere = (lista) => lista.map((f) => `[Fișier atașat: ${f.nume} (${NUME_FEL[f.fel]}, ${marimeText(f.marime)}), calea: ${f.cale}]`).join('\n');
/** Leagă fișierele de cererea `idCerere` și întoarce textul cererii cu ele pomenite. Aruncă dacă un fișier nu mai e cunoscut. */
export function leagaFisiere(idCerere, text, ids) {
  if (!Array.isArray(ids) || ids.length > LIMITE.cate || ids.some((x) => typeof x !== 'string')) throw gresit(`Poți atașa cel mult ${LIMITE.cate} fișiere la o cerere.`);
  const lista = [...new Set(ids)].map((x) => registru.get(x)); if (!ids.length) return text;
  if (lista.some((f) => !f || !existsSync(f.cale))) throw gresit('Un fișier atașat nu mai e pe calculator. Pune-l din nou.');
  tine(aleCererii, idCerere, lista, 200);
  const t = typeof text === 'string' ? text.trim() : '';
  return (t ? t + '\n\n' : '') + textFisiere(lista);
}
/** Atașamentele pentru Claude ale unei cereri: pozele și PDF-urile mici, în limita de mărime. Restul rămân doar ca text. */
export function atasamente(idCerere) {
  const r = []; let total = 0;
  for (const f of aleCererii.get(idCerere) ?? []) {
    const tip = ATASABIL[ext(f.nume)]; if (!tip || !existsSync(f.cale)) continue;
    const marime = statSync(f.cale).size, e = tip === 'application/pdf';
    if (!marime || marime > (e ? LIMITE.pdf : LIMITE.poza) || total + marime > LIMITE.atasate) continue;
    total += marime; r.push({ type: e ? 'document' : 'image', source: { type: 'base64', media_type: tip, data: readFileSync(f.cale).toString('base64') } });
  }
  return r;
}

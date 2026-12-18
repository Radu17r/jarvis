// Exportul din claude.ai, adus singur: când apare în folderul Descărcări, e importat în indexul de conversații.
// Folderul doar se citește: nimic nu e șters, mutat sau redenumit acolo. Despachetarea se face în folderul privat al aplicației.
import { execFile } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis'), DOSAR = join(PRIVAT, 'conversatii'), STARE = join(DOSAR, 'import-auto.json');
const DESCARCARI = () => process.env.JARVIS_DESCARCARI || join(homedir(), 'Downloads'); // variabila e pentru teste
const MAX_ZIP = 4 * 2 ** 30, PROASPAT = 20_000, VECHI = 60 * 86_400_000;

function citeste() { try { const o = parseJson(readFileSync(STARE, 'utf8')); return o?.v === 1 ? o : { v: 1, vazute: {}, ultimul: null }; } catch { return { v: 1, vazute: {}, ultimul: null }; } }
function scrie(o) { mkdirSync(DOSAR, { recursive: true }); writeFileSync(STARE + '.nou', JSON.stringify(o)); renameSync(STARE + '.nou', STARE); }

/** Când s-a adus ultima dată un export și câte conversații avea. */
export const ultimulImport = () => citeste().ultimul;
/** Ține minte un import reușit, automat sau ales de mână din panou. Se păstrează doar numele fișierului, nu calea. */
export function noteazaImport(r, nume, automat = false) { const st = citeste(); st.ultimul = { la: new Date().toISOString(), fisier: String(nume).slice(0, 120), conversatii: r.conversatii | 0, mesaje: r.mesaje | 0, automat }; scrie(st); return st.ultimul; }

const continut = (zip) => new Promise((gata) => execFile(join(process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-tf', zip], { windowsHide: true, timeout: 30_000, maxBuffer: 16 << 20 }, (e, out) => gata(e ? [] : String(out).split(/\r?\n/))));
// Exportul Claude are conversations.json lângă users.json. Arhiva ChatGPT are și ea conversations.json, dar cu chat.html alături: aceea nu e pentru noi.
const eExport = (nume) => nume.some((n) => /(^|[\\/])conversations\.json$/i.test(n)) && nume.some((n) => /(^|[\\/])users\.json$/i.test(n)) && !nume.some((n) => /(^|[\\/])chat\.html$/i.test(n));
function incepeCu(f, tipar) { const fd = openSync(f, 'r'); try { const b = Buffer.alloc(65536); return tipar.test(b.subarray(0, readSync(fd, b, 0, b.length, 0)).toString('utf8')); } finally { closeSync(fd); } }

/** Se uită o dată în Descărcări și aduce exporturile noi. `importa(cale)` e importul obișnuit. Întoarce ce a adus. */
export async function verificaDescarcari({ importa, acum = Date.now() }) {
  const d = DESCARCARI(), st = citeste(), aduse = []; let intrari = [], schimbat = false;
  try { intrari = readdirSync(d, { withFileTypes: true }); } catch { return aduse; }
  for (const x of intrari) {
    const cale = join(d, x.name); let s, tinta = null;
    try {
      if (x.isDirectory()) { const c = join(cale, 'conversations.json'); if (!existsSync(c)) continue; s = statSync(c); }
      else if (/\.zip$/i.test(x.name) || /^conversations.*\.json$/i.test(x.name)) s = statSync(cale); else continue;
      const cheie = `${x.name}|${s.size}|${Math.floor(s.mtimeMs)}`;
      if (st.vazute[cheie] || acum - s.mtimeMs < PROASPAT) continue; // văzut deja, sau încă se descarcă
      st.vazute[cheie] = 1; schimbat = true;
      if (acum - s.mtimeMs > VECHI) continue;
      if (x.isDirectory()) { if (eExport(readdirSync(cale))) tinta = cale; }
      else if (/\.zip$/i.test(x.name)) { if (s.size <= MAX_ZIP && eExport(await continut(cale))) tinta = cale; }
      else if (incepeCu(cale, /"chat_messages"/)) tinta = cale;
      if (!tinta) continue;
      const r = await importa(tinta); if (r.conversatii) { aduse.push({ fisier: x.name, ...r }); st.ultimul = { la: new Date().toISOString(), fisier: x.name.slice(0, 120), conversatii: r.conversatii | 0, mesaje: r.mesaje | 0, automat: true }; }
    } catch { /* fișier blocat sau arhivă stricată: rămâne cum e, utilizatorul îl poate alege de mână */ }
  }
  if (schimbat) { const chei = Object.keys(st.vazute); if (chei.length > 3000) st.vazute = Object.fromEntries(chei.slice(-2000).map((k) => [k, 1])); scrie(st); }
  return aduse;
}

/** Verifică la pornire, apoi la fiecare cinci minute. */
export function porneste({ importa, jurnal = console.error, pornit = () => true }) {
  const o = () => !pornit() ? null : verificaDescarcari({ importa }).then((l) => { for (const x of l) jurnal(`Export claude.ai adus singur: ${cate(x.conversatii, '1 conversație', 'conversații')}.`); }, (e) => jurnal(e));
  setTimeout(o, 20_000).unref(); setInterval(o, 300_000).unref();
}

// Paznicul cardurilor și garda discurilor.
// La un card nou (un disc care apare și are DCIM, PRIVATE, CLIP…), Jarvis propune copierea într-un dosar nou din destinația aleasă de om,
// copiază fiecare fișier, îi face suma de control (SHA-256) și pe card și în copie, numără fișierele și octeții și dă un verdict: „copiat sigur” sau „probleme”.
// De pe card doar citește: nu formatează, nu șterge, nu mută și nu redenumește nimic. În destinație scrie numai în dosarul nou, făcut de el, și nu suprascrie nimic.
// Garda discurilor: starea de sănătate raportată de Windows (Get-PhysicalDisk, Get-StorageReliabilityCounter, doar citire) și planul pentru discurile fără a doua copie.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, statfsSync, utimesSync, writeFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, join, parse, relative, resolve, sep } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const ISTORIC = join(PRIVAT, 'card-copieri.json'), F_SANATATE = join(PRIVAT, 'disc-sanatate.json'), GB = 1073741824, TB = 1e12;
// Dosarele de la rădăcina unui card după care îl recunoaștem: DCIM (foto, GoPro, DJI, telefoane), PRIVATE/M4ROOT (Sony), CLIP/XDROOT (Sony XDCAM), CONTENTS (Canon Cinema), AVCHD, MP_ROOT.
export const SEMNE_CARD = ['DCIM', 'PRIVATE', 'AVCHD', 'M4ROOT', 'CLIP', 'XDROOT', 'MP_ROOT', 'CONTENTS', 'BPAV'];
// Ce nu se copiază de pe un card: urmele lăsate de Windows și de macOS, nu de cameră.
const SARITE = /^(System Volume Information|\$RECYCLE\.BIN|\.Trashes|\.Spotlight-V100|\.fseventsd|\.TemporaryItems)$/i;
// Fișierele scrise de Jarvis în copie, după verificare. Nu intră în numărătoare.
export const RAPORT = '_JARVIS verificare.md', SUME = '_JARVIS sha256.txt';

/* ---------- Recunoașterea unui card ---------- */
/** Semnele de card de la rădăcina unui disc sau dosar: lista dosarelor găsite din SEMNE_CARD (goală = nu arată a card). */
export function semneCard(radacina, { citesteDosar = readdirSync } = {}) {
  try { const nume = new Set(citesteDosar(radacina).map((x) => String(x).toUpperCase())); return SEMNE_CARD.filter((s) => nume.has(s)); } catch { return []; }
}
/** Literele de disc prezente acum: ['E:', …]. `statfs` și literele se pot da din teste. */
export function litereAcum({ litere = 'CDEFGHIJKLMNOPQRSTUVWXYZ', statfs = statfsSync } = {}) {
  const r = []; for (const l of litere) { try { const s = statfs(l + ':\\'); if (s.blocks > 0) r.push({ disc: l + ':', total: s.blocks * s.bsize, liber: s.bavail * s.bsize }); } catch {} } return r;
}
/** Discurile noi față de lista de dinainte care arată a card. */
export function carduriNoi(inainte, acum, { semne = semneCard } = {}) {
  const vechi = new Set(inainte.map((d) => d.disc));
  return acum.filter((d) => !vechi.has(d.disc)).map((d) => ({ ...d, semne: semne(d.disc + '\\') })).filter((d) => d.semne.length);
}

/* ---------- Lista fișierelor ---------- */
/** Toate fișierele de sub un dosar: [{ rel, cale, marime, mtime }], în ordine. Doar citește. Legăturile simbolice se sar. */
export async function listeaza(radacina, { sari = (n) => SARITE.test(n) } = {}) {
  const r = [];
  async function mergi(d) {
    let intrari; try { intrari = await readdir(d, { withFileTypes: true }); } catch (e) { if (d === radacina) throw e; r.push({ rel: relative(radacina, d), cale: d, eroare: 'dosar necitit' }); return; }
    intrari.sort((a, b) => a.name.localeCompare(b.name));
    for (const x of intrari) {
      if (x.isSymbolicLink() || sari(x.name)) continue;
      const c = join(d, x.name);
      if (x.isDirectory()) await mergi(c);
      else if (x.isFile()) { const s = await stat(c).catch(() => null); r.push(s ? { rel: relative(radacina, c), cale: c, marime: s.size, mtime: s.mtimeMs } : { rel: relative(radacina, c), cale: c, eroare: 'fișier necitit' }); }
    }
  }
  await mergi(radacina); return r;
}
/** Suma SHA-256 a unui fișier, citit în bucăți. */
export async function sumaFisier(cale, semnal) { const h = createHash('sha256'); for await (const b of createReadStream(cale, { signal: semnal })) h.update(b); return h.digest('hex'); }
/** Copiază un fișier fără să suprascrie nimic și întoarce suma lui, calculată din ce s-a citit de pe sursă. */
async function copiazaFisier(sursa, tinta, semnal, laOcteti) {
  const h = createHash('sha256'), numara = new Transform({ transform(b, _, gata) { h.update(b); laOcteti(b.length); gata(null, b); } });
  await pipeline(createReadStream(sursa), numara, createWriteStream(tinta, { flags: 'wx' }), { signal: semnal });
  return h.digest('hex');
}

/* ---------- Destinația ---------- */
const curatNume = (t) => String(t ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');
/** Calea dosarului nou: „<baza>\2026-12-18 <eticheta>”, cu „ (2)”, „ (3)”… dacă există deja. Nu creează nimic. */
export function dosarNou(baza, eticheta, acum = Date.now(), exista = existsSync) {
  const nume = `${ziua(acum)} ${curatNume(eticheta) || 'card'}`; let c = join(baza, nume);
  for (let i = 2; exista(c); i++) { if (i > 99) throw new Error('Prea multe copii cu același nume în destinație.'); c = join(baza, `${nume} (${i})`); }
  return c;
}
const inauntru = (a, b) => { const x = resolve(a).toLowerCase() + sep, y = resolve(b).toLowerCase() + sep; return x.startsWith(y) || y.startsWith(x); };
/** Verificările dinaintea copierii. Aruncă o eroare cu mesaj pentru om. */
export function verificaInainte({ sursa, baza, octeti, liber }) {
  if (!sursa || !existsSync(sursa) || !statSync(sursa).isDirectory()) throw new Error('Nu mai găsesc cardul sau dosarul de copiat.');
  if (!baza || !existsSync(baza) || !statSync(baza).isDirectory()) throw new Error('Alege întâi destinația copiilor (un dosar care există).');
  if (inauntru(sursa, baza)) throw new Error('Destinația nu poate fi pe card sau în dosarul copiat.');
  if (liber != null && liber < octeti * 1.01 + 64 * 1048576) throw new Error(`Nu e loc în destinație: trebuie ${Math.ceil(octeti / GB)} GB, sunt liberi ${Math.floor(liber / GB)} GB.`);
}

/* ---------- Copierea cu verificare ---------- */
/**
 * Copiază `sursa` într-un dosar nou din `baza`, apoi verifică fiecare fișier după sumă. Nu aruncă după ce a început: problemele ajung în rezultat.
 * `laProgres({ facut, total, fisier })` din când în când; `semnal` oprește copierea (verdictul devine „oprit”).
 * Întoarce { id, sursa, destinatie, inceput, sfarsit, fisiere, octeti, verificate, probleme: [{ rel, motiv }], verdict: 'sigur' | 'probleme' | 'oprit', raport }.
 */
export async function copiaza({ sursa, baza, eticheta = '', laProgres = () => {}, semnal, acum = Date.now, liber = null }) {
  sursa = resolve(sursa); baza = resolve(baza);
  if (!existsSync(sursa) || !statSync(sursa).isDirectory()) throw new Error('Nu mai găsesc cardul sau dosarul de copiat.');
  const lista = await listeaza(sursa), deCopiat = lista.filter((f) => !f.eroare), octeti = deCopiat.reduce((s, f) => s + f.marime, 0);
  let spatiu = liber; if (spatiu == null) { try { const s = statfsSync(baza); spatiu = s.bavail * s.bsize; } catch { spatiu = null; } }
  verificaInainte({ sursa, baza, octeti, liber: spatiu });
  const destinatie = dosarNou(baza, eticheta || basename(sursa) || parse(sursa).root.replace(/[:\\]/g, ''), acum());
  mkdirSync(destinatie); // dosarul nou; dacă a apărut între timp, mkdir aruncă și nu scriem peste el
  const r = { id: `${acum()}-${Math.random().toString(36).slice(2, 8)}`, sursa, destinatie, inceput: new Date(acum()).toISOString(), sfarsit: null, fisiere: deCopiat.length, octeti, copiate: 0, verificate: 0, probleme: lista.filter((f) => f.eroare).map((f) => ({ rel: f.rel, motiv: f.eroare })), verdict: 'probleme', raport: '' };
  const sume = []; let facut = 0, ultim = 0;
  const progres = (fisier) => { const t = Date.now(); if (t - ultim > 500) { ultim = t; try { laProgres({ facut, total: octeti, fisier }); } catch {} } };
  for (const f of deCopiat) {
    if (semnal?.aborted) break;
    const tinta = join(destinatie, f.rel);
    try {
      mkdirSync(dirname(tinta), { recursive: true });
      const suma = await copiazaFisier(f.cale, tinta, semnal, (n) => { facut += n; progres(f.rel); });
      r.copiate++;
      try { utimesSync(tinta, new Date(f.mtime), new Date(f.mtime)); } catch {} // ora fișierului rămâne a camerei: de ea au nevoie notele de filmare
      const dupa = statSync(f.cale), copie = statSync(tinta);
      if (dupa.size !== f.marime || dupa.mtimeMs !== f.mtime) { r.probleme.push({ rel: f.rel, motiv: 'fișierul s-a schimbat pe card în timpul copierii' }); continue; }
      if (copie.size !== f.marime) { r.probleme.push({ rel: f.rel, motiv: `mărimea diferă (${copie.size} în loc de ${f.marime})` }); continue; }
      const verif = await sumaFisier(tinta, semnal);
      if (verif !== suma) { r.probleme.push({ rel: f.rel, motiv: 'suma de control diferă' }); continue; }
      r.verificate++; sume.push(`${suma}  ${f.rel.split(sep).join('/')}`);
    } catch (e) {
      if (semnal?.aborted) break;
      r.probleme.push({ rel: f.rel, motiv: e.code === 'EEXIST' ? 'există deja în destinație (nu suprascriu)' : e.code === 'ENOSPC' ? 'destinația s-a umplut' : 'nu am putut copia: ' + String(e.code || e.message).slice(0, 80) });
      if (e.code === 'ENOSPC') break;
    }
  }
  // Numărătoarea din copie, ca a doua privire: aceleași fișiere, aceiași octeți (fără rapoartele lui Jarvis).
  let inCopie = []; try { inCopie = (await listeaza(destinatie)).filter((f) => !f.eroare); } catch {}
  const octetiCopie = inCopie.reduce((s, f) => s + f.marime, 0);
  r.sfarsit = new Date(acum()).toISOString(); r.inCopie = { fisiere: inCopie.length, octeti: octetiCopie };
  r.verdict = semnal?.aborted ? 'oprit' : r.probleme.length === 0 && r.verificate === r.fisiere && inCopie.length === r.fisiere && octetiCopie === octeti ? 'sigur' : 'probleme';
  if (r.verdict === 'probleme' && !r.probleme.length) r.probleme.push({ rel: '', motiv: `în copie sunt ${cate(inCopie.length, '1 fișier', 'fișiere')} și ${octetiCopie} octeți, pe card ${r.fisiere} și ${octeti}` });
  try { writeFileSync(join(destinatie, SUME), sume.join('\n') + (sume.length ? '\n' : ''), { flag: 'wx' }); writeFileSync(join(destinatie, RAPORT), textRaport(r), { flag: 'wx' }); r.raport = join(destinatie, RAPORT); } catch {}
  noteaza(r); return r;
}
const marimeText = (o) => (o >= TB ? (o / TB).toFixed(2) + ' TB' : o >= GB ? (o / GB).toFixed(1) + ' GB' : Math.max(1, Math.round(o / 1048576)) + ' MB');
/** Raportul scris în copie, în română, de citit și peste ani. */
export function textRaport(r) {
  const v = r.verdict === 'sigur' ? 'COPIAT SIGUR: fiecare fișier are aceeași sumă SHA-256 pe card și în copie.' : r.verdict === 'oprit' ? 'OPRIT înainte de sfârșit: copia NU e întreagă.' : 'PROBLEME: copia NU e sigură. Nu formata cardul.';
  return [`# Verificarea copiei`, '', `Verdict: **${v}**`, '', `- Sursa: ${r.sursa}`, `- Copia: ${r.destinatie}`, `- Început: ${r.inceput}`, `- Sfârșit: ${r.sfarsit}`,
    `- Pe card: ${cate(r.fisiere, '1 fișier', 'fișiere')}, ${marimeText(r.octeti)} (${r.octeti} octeți)`, `- În copie: ${cate(r.inCopie?.fisiere ?? '?', '1 fișier', 'fișiere')}, ${r.inCopie?.octeti ?? '?'} octeți`, `- Verificate după sumă: ${r.verificate} din ${r.fisiere}`,
    '', r.probleme.length ? '## Probleme\n\n' + r.probleme.slice(0, 500).map((p) => `- ${p.rel || '(copia întreagă)'}: ${p.motiv}`).join('\n') : 'Nicio problemă.', '',
    `Sumele de control sunt în „${SUME}”. Jarvis nu a scris, nu a șters și nu a formatat nimic pe card.`, ''].join('\n');
}

/* ---------- Istoricul copierilor ---------- */
const citesteIstoric = () => { try { const o = parseJson(readFileSync(ISTORIC, 'utf8')); return Array.isArray(o) ? o : []; } catch { return []; } };
function noteaza(r) { try { const l = [{ ...r, probleme: r.probleme.slice(0, 50) }, ...citesteIstoric()].slice(0, 40); writeFileSync(ISTORIC + '.nou', JSON.stringify(l)); renameSync(ISTORIC + '.nou', ISTORIC); } catch (e) { console.error(e); } }
export const copieri = () => citesteIstoric();

/* ---------- Sănătatea discurilor (doar citire) ---------- */
// Get-StorageReliabilityCounter cere de obicei drepturi de administrator și multe carcase USB nu dau nimic: atunci rămâne doar starea generală.
export const SCRIPT_SANATATE = "$d = @(Get-PhysicalDisk | ForEach-Object { $r = $null; try { $r = $_ | Get-StorageReliabilityCounter -ErrorAction Stop } catch {}; $l = @(); try { $l = @(Get-Partition -DiskNumber ([int]$_.DeviceId) -ErrorAction Stop | Where-Object { $_.DriveLetter } | ForEach-Object { [string]$_.DriveLetter + ':' }) } catch {}; [pscustomobject]@{ nume = [string]$_.FriendlyName; tip = [string]$_.MediaType; magistrala = [string]$_.BusType; sanatate = [string]$_.HealthStatus; operational = [string]($_.OperationalStatus -join ','); marime = [int64]$_.Size; litere = $l; temperatura = $r.Temperature; uzura = $r.Wear; eroriCitire = $r.ReadErrorsUncorrected; eroriScriere = $r.WriteErrorsUncorrected; ore = $r.PowerOnHours } }); ConvertTo-Json -InputObject $d -Depth 3 -Compress";
const nrSauNull = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
/** Ce a răspuns PowerShell, curățat: [{ nume, tip, magistrala, sanatate, operational, marime, litere, temperatura, uzura, eroriCitire, eroriScriere, ore }]. */
export function dinPowerShell(text) {
  let o; try { o = JSON.parse(String(text ?? '').trim() || '[]'); } catch { return []; }
  return (Array.isArray(o) ? o : [o]).filter((x) => x && typeof x === 'object').map((x) => ({ nume: String(x.nume ?? '').trim().slice(0, 80) || '?', tip: String(x.tip ?? ''), magistrala: String(x.magistrala ?? ''), sanatate: String(x.sanatate ?? ''), operational: String(x.operational ?? ''), marime: nrSauNull(x.marime) ?? 0,
    litere: (Array.isArray(x.litere) ? x.litere : x.litere ? [x.litere] : []).map(String).filter((l) => /^[A-Z]:$/.test(l)), temperatura: nrSauNull(x.temperatura), uzura: nrSauNull(x.uzura), eroriCitire: nrSauNull(x.eroriCitire), eroriScriere: nrSauNull(x.eroriScriere), ore: nrSauNull(x.ore) }));
}
/** Verdictul unui disc: { nivel: 'bun' | 'atentie' | 'rau' | 'necunoscut', motive: [cod] }. Codurile se traduc în pagină. */
export function verdictDisc(d) {
  const m = [], s = d.sanatate.toLowerCase();
  if (s === 'unhealthy') m.push('nesanatos'); else if (s === 'warning') m.push('avertizare');
  if (/(predictive|failure|degraded|lost|error)/i.test(d.operational)) m.push('operational');
  if (d.eroriCitire > 0 || d.eroriScriere > 0) m.push('erori');
  if (d.uzura >= 90) m.push('uzura-mare'); else if (d.uzura >= 70) m.push('uzura');
  if (d.temperatura >= 60) m.push('cald');
  const rau = m.some((x) => ['nesanatos', 'operational', 'erori', 'uzura-mare'].includes(x));
  return { nivel: rau ? 'rau' : m.length ? 'atentie' : s === 'healthy' ? 'bun' : 'necunoscut', motive: m };
}
/** Citește starea discurilor cu `ps` (config.mjs) și o ține minte. Întoarce { la, discuri: [{ …, verdict }], schimbate: [nume] } — `schimbate`: discurile al căror nivel s-a înrăutățit. */
export async function citesteSanatatea(ps, acum = Date.now()) {
  const discuri = dinPowerShell(await ps(SCRIPT_SANATATE, '', 60_000)).map((d) => ({ ...d, verdict: verdictDisc(d) }));
  const vechi = ultimaSanatate(), RANG = { necunoscut: 0, bun: 0, atentie: 1, rau: 2 }, schimbate = discuri.filter((d) => RANG[d.verdict.nivel] > RANG[vechi?.discuri?.find((x) => x.nume === d.nume)?.verdict?.nivel ?? 'bun']).map((d) => d.nume);
  const o = { la: acum, discuri }; try { writeFileSync(F_SANATATE + '.nou', JSON.stringify(o)); renameSync(F_SANATATE + '.nou', F_SANATATE); } catch {}
  return { ...o, schimbate };
}
export const ultimaSanatate = () => { try { return parseJson(readFileSync(F_SANATATE, 'utf8')); } catch { return null; } };

/* ---------- Planul pentru discurile fără a doua copie ---------- */
// Mărimi obișnuite de discuri externe, în TB. Planul doar spune ce mărime ar ajunge; Jarvis nu cumpără și nu recomandă un magazin.
const MARIMI_TB = [1, 2, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24];
/** Pentru discurile marcate „fără copie”: cât e ocupat, ce mărime ar trebui să aibă discul de copii (ocupatul + 30% pentru un an de lucru) și pașii. */
export function planCopie({ discuri, faraCopie }) {
  const ale = discuri.filter((d) => faraCopie.includes(d.disc)).map((d) => ({ disc: d.disc, total: d.total, ocupat: d.total - d.liber }));
  if (!ale.length) return null;
  const ocupat = ale.reduce((s, d) => s + d.ocupat, 0), nevoie = ocupat * 1.3, tb = MARIMI_TB.find((m) => m * TB >= nevoie) ?? Math.ceil(nevoie / TB);
  return { discuri: ale, ocupat, recomandatTB: tb, pasi: ['disc', 'prima', 'verificare', 'ritm', 'al-treilea'] };
}
export const _test = { ISTORIC, F_SANATATE, marimeText };

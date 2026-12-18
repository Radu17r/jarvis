// Configurarea și cheile. Totul stă în profilul utilizatorului, în afara aplicației: installerul nu conține nimic personal.
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, parse, resolve } from 'node:path';

import { citesteJson } from './json-sigur.mjs';
export const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis');
mkdirSync(PRIVAT, { recursive: true });
const FISIER = join(PRIVAT, 'config.json');

/** Rulează PowerShell. Datele secrete intră doar prin `intrare` (stdin), ca să nu apară în lista de procese. */
export const ps = (script, intrare, timeout = 30000) => new Promise((ok, nu) => {
  const p = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' + script], { windowsHide: true, timeout }, (e, out) => (e ? nu(e) : ok(out.trim())));
  p.stdin.end(intrare ?? '');
});

/* ---------- Configurarea ---------- */
// `personal` se scrie doar de mână, pe calculatorul propriu. Interfața nu îl poate seta.
// `autonom`: cât de liber lucrează. Implicit Autonom (2.0.5): după acordul de la început, pașii obișnuiți nu mai cer voie; doar cei critici.
// `liberV`: configurările dinainte de 2.0.5 aveau „Mă întreabă” scris din oficiu; la prima citire trec pe noul implicit, o singură dată.
const LIBER_V = 2;
const IMPLICIT = { nume: '', motor: null, folder: '', siteuri: [], plafonLunar: 10, gata: false, autonom: true, liberV: LIBER_V, agentiOpriti: [], raport: { zi: 0, ora: 20, pornit: true }, setari: null, personal: null };
let curent = null, stricata = null;
// Listele scrise de mână sau de versiuni vechi cu alt tip („agentiOpriti”: 5, un obiect) devin liste de texte, ca graful de agenți să nu cadă (QA D12).
const LISTE = ['agentiOpriti', 'siteuri', 'agentiAdaugati', 'agentiScosi'];
function listeBune(c) {
  for (const k of LISTE) if (c[k] !== undefined && !Array.isArray(c[k])) c[k] = c[k] && typeof c[k] === 'object' ? Object.keys(c[k]).filter((x) => c[k][x]) : [];
  for (const k of ['agentiOpriti', 'agentiScosi']) if (Array.isArray(c[k])) c[k] = c[k].filter((x) => typeof x === 'string' || typeof x === 'number').map(String);
  if (c.setari != null && (typeof c.setari !== 'object' || Array.isArray(c.setari))) c.setari = null;
  return c;
}
export function config() {
  if (curent) return curent;
  let f = null, bun = true;
  try { if (existsSync(FISIER)) { f = citesteJson(FISIER); bun = f !== null && typeof f === 'object' && !Array.isArray(f); } } catch { bun = false; }
  if (bun) { curent = f ? listeBune({ ...IMPLICIT, ...f, ...(f.liberV === LIBER_V ? {} : { autonom: true, liberV: LIBER_V }) }) : { ...IMPLICIT }; return curent; }
  // Stricată (tăiată, alt tip, un dosar în locul ei): pornim în modul cel mai sigur („Mă întreabă”), păstrăm fișierul deoparte
  // fără să suprascriem o copie mai veche și îi spunem omului (QA D4, D8).
  const prima = join(PRIVAT, 'config.stricat.json'), copie = existsSync(prima) ? join(PRIVAT, `config.stricat-${new Date().toISOString().replace(/[:.]/g, '-')}.json`) : prima;
  try { copyFileSync(FISIER, copie); } catch { try { renameSync(FISIER, copie); } catch {} }
  stricata = { copie, la: new Date().toISOString() };
  curent = { ...IMPLICIT, autonom: false, liberV: LIBER_V };
  return curent;
}
/** Dacă la pornire configurarea era stricată: unde e copia ei. Pagina și anunțul o arată omului. */
export const configStricata = () => stricata;
export const MESAJ_STRICATA = 'Nu am putut citi configurarea de pe disc (fișierul era stricat), așa că am pornit pe „Mă întreabă”, cu setările de bază. Am păstrat fișierul vechi deoparte, în dosarul meu de date.';
function salveaza(schimbari) {
  // Întâi pe disc, apoi în memorie: dacă scrierea nu merge, pagina arată în continuare ce e salvat, nu o schimbare care s-ar pierde la repornire (QA D9).
  const nou = { ...config(), ...schimbari };
  try { writeFileSync(FISIER + '.nou', JSON.stringify(nou, null, 2)); renameSync(FISIER + '.nou', FISIER); }
  catch { throw Object.assign(new Error('Nu am putut salva configurarea pe disc (fișierul e blocat sau doar pentru citire), așa că n-am schimbat nimic.'), { status: 423 }); }
  curent = nou; return curent;
}
export async function pregateste() {
  if (!config().folder) { const doc = await ps("[Environment]::GetFolderPath('MyDocuments')").catch(() => ''); salveaza({ folder: join(doc || join(homedir(), 'Documents'), 'Jarvis') }); }
  if (config().gata) mkdirSync(config().folder, { recursive: true }); // înainte de configurare nu lăsăm foldere goale în urmă
}

/** Primește doar câmpurile cunoscute din interfață și le verifică. Aruncă o eroare cu mesaj pentru utilizator. */
export function dinInterfata(o) {
  const n = {};
  if (o.nume !== undefined) n.nume = String(o.nume).replace(/[\r\n<>]/g, ' ').trim().slice(0, 40).replace(/[\uD800-\uDBFF]$/, ''); // fără jumătate de emoji la tăiere (QA A4)
  if (o.motor !== undefined) { if (!['claude', 'chatgpt'].includes(o.motor)) throw new Error('Alege Claude sau ChatGPT.'); n.motor = o.motor; }
  if (o.folder !== undefined) {
    const f = resolve(String(o.folder).trim()), jos = (f + '\\').toLowerCase();
    if (!isAbsolute(String(o.folder).trim())) throw new Error('Scrie calea completă a folderului, de exemplu C:\\Users\\Nume\\Documents\\Jarvis.');
    // În folderul ăsta are voie să scrie, deci nu poate fi tot discul, tot profilul sau Windows.
    if (parse(f).root === f || (homedir() + '\\').toLowerCase().startsWith(jos) || jos.startsWith((PRIVAT + '\\').toLowerCase()) || [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)']].some((x) => x && jos.startsWith(x.toLowerCase() + '\\'))) throw new Error('Alege un folder obișnuit, nu tot discul sau un folder de sistem.');
    try { mkdirSync(f, { recursive: true }); } catch { throw new Error('Nu pot crea folderul acesta. Alege altul.'); }
    n.folder = f;
  }
  if (o.siteuri !== undefined) {
    n.siteuri = [...new Set([].concat(o.siteuri).map((x) => String(x).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean))].slice(0, 20);
    const gresit = n.siteuri.find((x) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(x)); if (gresit) throw new Error(`„${gresit}” nu arată ca o adresă de site.`);
  }
  if (o.plafonLunar !== undefined) { const p = Number(o.plafonLunar); if (!(p >= 1 && p <= 1000)) throw new Error('Plafonul lunar trebuie să fie între 1 și 1000 de dolari.'); n.plafonLunar = p; }
  if (o.gata !== undefined) n.gata = o.gata === true;
  if (o.autonom !== undefined) { n.autonom = o.autonom === true; n.liberV = LIBER_V; }
  if (o.raport !== undefined) { // când se face raportul săptămânal: ziua (0 = duminică) și ora
    const zi = Number(o.raport?.zi), ora = Number(o.raport?.ora); if (!Number.isInteger(zi) || zi < 0 || zi > 6 || !Number.isInteger(ora) || ora < 0 || ora > 23) throw new Error('Alege o zi a săptămânii și o oră între 0 și 23.');
    n.raport = { zi, ora, pornit: o.raport.pornit !== false };
  }
  return salveaza(n);
}

/** Configurarea a fost scrisă pe disc de altcineva (restaurarea dintr-o copie de siguranță): se citește din nou. */
export const reciteste = () => { curent = null; return config(); };

/** Setările din meniul Setări, deja verificate de setari.mjs. */
export const scrieSetari = (s) => salveaza({ setari: s }).setari;
/** Semnul că funcțiile au fost potrivite o dată după ce folosea omul deja (module.mjs). */
export const puneModuleV = (v) => salveaza({ moduleV: v }).moduleV;
/** Echipa: sub-agenții adăugați de om și agenții scoși din echipă (datele lor rămân). */
export const salveazaEchipa = (o) => { const p = {}; if (Array.isArray(o.agentiAdaugati)) p.agentiAdaugati = o.agentiAdaugati.slice(0, 200); if (Array.isArray(o.agentiScosi)) p.agentiScosi = [...new Set(o.agentiScosi.map(String))].slice(0, 300); return salveaza(p); };

/** Agenții opriți din pagina Agenți. Lista vine deja verificată de cine o schimbă. */
export const puneAgentiOpriti = (lista) => salveaza({ agentiOpriti: [...new Set(lista.map(String))].slice(0, 100) }).agentiOpriti;

/* ---------- Cheile API, criptate de Windows pentru acest utilizator (DPAPI) ---------- */
const CHEI = { claude: 'cheie-api.txt', chatgpt: 'cheie-openai.txt' }, citite = {};
const cale = (m) => join(PRIVAT, CHEI[m]);
export const areCheie = (m) => existsSync(cale(m));
export async function cheia(m) {
  if (citite[m] || !areCheie(m)) return citite[m] ?? null;
  try { citite[m] = await ps(`$s = Get-Content -LiteralPath '${cale(m).replace(/'/g, "''")}' | ConvertTo-SecureString; [Net.NetworkCredential]::new('', $s).Password`); } catch { return null; }
  return citite[m];
}
export async function puneCheia(m, valoare) {
  valoare = String(valoare).trim();
  if (!CHEI[m]) throw new Error('Motor necunoscut.');
  if (!(m === 'claude' ? /^sk-ant-[\w-]{20,}$/ : /^sk-(?!ant-)[\w-]{20,}$/).test(valoare)) throw new Error(m === 'claude' ? 'Cheia Claude începe cu „sk-ant-”. Copiaz-o întreagă.' : 'Cheia OpenAI începe cu „sk-”. Copiaz-o întreagă.');
  const r = await fetch(m === 'claude' ? 'https://api.anthropic.com/v1/models' : 'https://api.openai.com/v1/models', { signal: AbortSignal.timeout(15000),
    headers: m === 'claude' ? { 'x-api-key': valoare, 'anthropic-version': '2023-06-01' } : { authorization: 'Bearer ' + valoare } }).catch(() => { throw new Error('Nu pot verifica cheia acum. Verifică internetul și încearcă din nou.'); });
  if (r.status === 401) throw new Error('Cheia nu e bună sau a fost ștearsă. Creează alta și lipește-o aici.');
  await scrieCheia(m, valoare);
}
/** Păstrează cheia criptată pentru acest utilizator, fără s-o mai verifice la furnizor (așa o pune la loc restaurarea dintr-o copie de siguranță). */
export async function scrieCheia(m, valoare) {
  if (!CHEI[m]) throw new Error('Motor necunoscut.');
  await ps(`$k = [Console]::In.ReadToEnd().Trim(); ConvertTo-SecureString $k -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath '${cale(m).replace(/'/g, "''")}'`, valoare);
  citite[m] = valoare;
}
/**
 * M7: o cheie de 32 de octeți pentru un fișier de pe disc (de exemplu telefoane.json), ținută criptată de Windows (DPAPI) pentru acest utilizator.
 * Fără PowerShell (teste, alt sistem) întoarce null, iar fișierul rămâne cum era.
 */
export async function cheieDisc(nume) {
  const f = join(PRIVAT, `${nume}.cheie`), q = f.replace(/'/g, "''");
  try {
    if (existsSync(f)) { const h = await ps(`$s = Get-Content -LiteralPath '${q}' | ConvertTo-SecureString; [Net.NetworkCredential]::new('', $s).Password`); return /^[0-9a-f]{64}$/.test(h) ? Buffer.from(h, 'hex') : null; }
    const h = (await import('node:crypto')).randomBytes(32).toString('hex');
    mkdirSync(PRIVAT, { recursive: true });
    await ps(`$k = [Console]::In.ReadToEnd().Trim(); ConvertTo-SecureString $k -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath '${q}'`, h);
    return Buffer.from(h, 'hex');
  } catch { return null; }
}
export function stergeCheia(m) { if (!CHEI[m]) return; delete citite[m]; rmSync(cale(m), { force: true }); }

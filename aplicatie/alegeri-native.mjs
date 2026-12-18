// Ferestrele Windows de alegere a unui dosar sau a unor fișiere, într-un singur loc, pentru toate butoanele „Alege…”.
// Fereastra vine în fața tuturor: un formular mic, invizibil, deasupra tuturor, adus în față și folosit ca părinte.
// Fără el, dialogul se deschidea în spatele ferestrei Jarvis și părea că butonul nu face nimic.
// Limita e de 4 minute, sub cele 5 ale unei cereri HTTP, ca pagina să primească mereu un răspuns. Renunțarea întoarce un text gol.
import { statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { ps } from './config.mjs';

export const PICKER_MS = 240_000;
const sir = (x) => String(x ?? '').replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
const FATA = "Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.Application]::EnableVisualStyles(); $f = New-Object Windows.Forms.Form -Property @{TopMost=$true; ShowInTaskbar=$false; StartPosition='CenterScreen'; Width=1; Height=1; Opacity=0; FormBorderStyle='None'}; $f.Show(); $f.Activate(); $f.BringToFront(); ";

/** Scriptul PowerShell pentru un dosar. */
export const scriptDosar = (titlu) => `${FATA}$d = New-Object Windows.Forms.FolderBrowserDialog; $d.Description = '${sir(titlu)}'; $d.ShowNewFolderButton = $true; $r = $d.ShowDialog($f); $f.Close(); if ($r -eq 'OK') { $d.SelectedPath }`;
/** Scriptul PowerShell pentru unul sau mai multe fișiere; cu `multi`, căile vin pe rânduri separate. */
export const scriptFisier = (titlu, filtru = '', multi = false) => `${FATA}$d = New-Object Windows.Forms.OpenFileDialog; $d.Title = '${sir(titlu)}';${filtru ? ` $d.Filter = '${sir(filtru)}';` : ''}${multi ? ' $d.Multiselect = $true;' : ''} $r = $d.ShowDialog($f); $f.Close(); if ($r -eq 'OK') { ${multi ? '$d.FileNames -join "`n"' : '$d.FileName'} }`;

function deOm(e, ce) {
  return new Error(e?.killed
    ? `Fereastra de alegere a stat deschisă prea mult și s-a închis. Încearcă din nou${ce ? ` sau scrie calea ${ce} de mână` : ''}.`
    : `Nu am putut deschide fereastra de alegere${ce ? `. Scrie calea ${ce} de mână` : ''}.`);
}
// Testele pot înlocui fereastra adevărată (nu se deschide nimic pe ecran).
let rulare = ps;
export const _test = { ruleaza: (f) => { rulare = f ?? ps; } };

/** Alege un dosar. Întoarce calea sau '' dacă omul a renunțat. */
export async function alegeDosar(titlu, { ms = PICKER_MS } = {}) {
  try { return String(await rulare(scriptDosar(titlu), '', ms) ?? '').trim(); } catch (e) { throw deOm(e, 'dosarului'); }
}
/** Alege un fișier (sau mai multe, cu `multi`: întoarce o listă). '' sau [] dacă omul a renunțat. */
export async function alegeFisier(titlu, filtru = '', { multi = false, ms = PICKER_MS } = {}) {
  let r; try { r = String(await rulare(scriptFisier(titlu, filtru, multi), '', ms) ?? '').trim(); } catch (e) { throw deOm(e, 'fișierului'); }
  return multi ? r.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : r;
}

/** O cale scrisă de mână, în locul ferestrei: trebuie să existe pe calculator (`fel`: 'dosar' sau 'fisier'). */
export function caleScrisa(v, fel = 'dosar') {
  const c = String(v ?? '').trim().replace(/^"(.*)"$/, '$1'), ex = fel === 'dosar' ? 'D:\\Proiecte\\Exporturi' : 'D:\\Proiecte\\clip.mp4';
  if (!c) throw new Error(`Scrie calea, de exemplu ${ex}.`);
  if (!isAbsolute(c)) throw new Error(`Scrie calea întreagă, cu litera discului, de exemplu ${ex}.`);
  let st = null; try { st = statSync(c); } catch {}
  if (!st || (fel === 'dosar' ? !st.isDirectory() : !st.isFile())) throw new Error(`Nu găsesc ${fel === 'dosar' ? 'dosarul' : 'fișierul'} „${c.slice(0, 120)}”.`);
  return resolve(c);
}

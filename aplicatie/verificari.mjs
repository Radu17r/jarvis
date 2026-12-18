// Verificările săptămânale de pe PC. Toate doar citesc: actualizări disponibile, spațiu pe discuri, dosare mari, aplicații nefolosite, ce pornește cu Windows.
// Nimic de aici nu instalează, nu dezinstalează și nu șterge. Singura ștergere din aplicație e `laCos`, cerută de om și trimisă în Coșul de reciclare.
import { execFile } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, parse, resolve, sep } from 'node:path';
import { ps } from './config.mjs';

const ZI = 86_400_000, MB = 1048576, GB = 1073741824;
const jos = (c) => resolve(c).toLowerCase();
export const inauntru = (cale, radacina) => (jos(cale) + sep).startsWith(jos(radacina) + sep) && jos(cale) !== jos(radacina);
const SISTEM = () => parse(process.env.SystemRoot || 'C:\\Windows').root; // de obicei C:\

/* ---------- Mărimea dosarelor, cu limită de timp ---------- */
/**
 * Parcurge un dosar și adună octeții pe fiecare subdosar până la `adancime`. Sare peste scurtături și legături, ca să nu iasă din dosar.
 * Întoarce { total, fisiere, partial, dosare: Map(cale → { octeti, fisiere }) }. `partial` = timpul s-a terminat, deci cifrele sunt „cel puțin”.
 */
export async function masoara(radacina, { adancime = 0, buget = 20_000, acum = Date.now } = {}) {
  const pana = acum() + buget, dosare = new Map(); let partial = false;
  async function intra(d, nivel, stramosi) {
    let intrari; try { intrari = await readdir(d, { withFileTypes: true }); } catch { return; }
    const eu = nivel <= adancime && nivel > 0 ? dosare.set(d, { octeti: 0, fisiere: 0 }).get(d) : null, lant = eu ? [...stramosi, eu] : stramosi, fisiere = [];
    for (const x of intrari) {
      if (acum() > pana) { partial = true; return; }
      if (x.isSymbolicLink()) continue;
      if (x.isDirectory()) await intra(join(d, x.name), nivel + 1, lant); else if (x.isFile()) fisiere.push(x.name);
    }
    for (let i = 0; i < fisiere.length; i += 32) {
      if (acum() > pana) { partial = true; return; }
      for (const s of await Promise.all(fisiere.slice(i, i + 32).map((f) => stat(join(d, f)).catch(() => null)))) if (s) for (const a of lant) { a.octeti += s.size; a.fisiere++; }
    }
  }
  const tot = { octeti: 0, fisiere: 0 }; await intra(radacina, 0, [tot]);
  return { total: tot.octeti, fisiere: tot.fisiere, partial, dosare };
}

/** Fișierele dintr-un dosar (doar primul nivel) mai vechi de `zile`, cu mărimea lor. */
export async function fisiereVechi(dosar, { zile, tipar = /./, acum = Date.now() }) {
  let intrari; try { intrari = await readdir(dosar, { withFileTypes: true }); } catch { return []; }
  const l = [];
  for (const x of intrari) { if (!x.isFile() || !tipar.test(x.name)) continue; const s = await stat(join(dosar, x.name)).catch(() => null); if (s && acum - Math.max(s.mtimeMs, s.birthtimeMs) > zile * ZI) l.push({ nume: x.name, octeti: s.size, la: Math.max(s.mtimeMs, s.birthtimeMs) }); }
  return l.sort((a, b) => b.octeti - a.octeti);
}

/* ---------- Ce se poate curăța: o listă fixă de locuri, toate în profilul utilizatorului, pe discul sistemului ---------- */
// Fiecare loc are un nume, de ce se poate șterge și dacă Jarvis are voie să o facă (cu acord). Ce cere drepturi de administrator sau e al altui program rămâne doar ca informație.
const L = () => process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), R = () => process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
export const LOCURI = () => [
  { id: 'temp', nume: 'Fișiere temporare', cale: tmpdir(), vechime: 7, curat: true, dece: 'Resturi lăsate de programe. Se șterg doar cele mai vechi de 7 zile.' },
  { id: 'adobe-cache', nume: 'Cache media Adobe', cai: ['Media Cache Files', 'Media Cache', 'Peak Files'].map((x) => join(R(), 'Adobe', 'Common', x)), curat: true, dece: 'Premiere și After Effects îl refac singure la nevoie. Închide-le înainte.' },
  { id: 'npm', nume: 'Cache npm', cale: join(L(), 'npm-cache'), curat: true, dece: 'Pachete descărcate de npm. Se descarcă din nou când e nevoie.' },
  { id: 'pip', nume: 'Cache pip', cale: join(L(), 'pip', 'Cache'), curat: true, dece: 'Pachete Python descărcate. Se descarcă din nou când e nevoie.' },
  { id: 'yarn', nume: 'Cache Yarn', cale: join(L(), 'Yarn', 'Cache'), curat: true, dece: 'Pachete descărcate de Yarn.' },
  { id: 'pnpm', nume: 'Cache pnpm', cale: join(L(), 'pnpm-cache'), curat: true, dece: 'Pachete descărcate de pnpm.' },
  { id: 'dumps', nume: 'Rapoarte de blocări', cale: join(L(), 'CrashDumps'), curat: true, dece: 'Fișiere scrise când un program s-a blocat. Nu mai folosesc la nimic.' },
  { id: 'chrome', nume: 'Cache Chrome', cale: join(L(), 'Google', 'Chrome', 'User Data'), tipar: /^(Cache|Code Cache|GPUCache)$/i, dece: 'Se golește din Chrome: Setări, Confidențialitate, Șterge datele de navigare.' },
  { id: 'edge', nume: 'Cache Edge', cale: join(L(), 'Microsoft', 'Edge', 'User Data'), tipar: /^(Cache|Code Cache|GPUCache)$/i, dece: 'Se golește din Edge: Setări, Confidențialitate, Șterge datele de navigare.' },
  { id: 'wintemp', nume: 'Temporare Windows', cale: join(process.env.SystemRoot || 'C:\\Windows', 'Temp'), dece: 'Se curăță din Windows: Setări, Sistem, Stocare, Fișiere temporare.' },
  { id: 'winupdate', nume: 'Descărcări Windows Update', cale: join(process.env.SystemRoot || 'C:\\Windows', 'SoftwareDistribution', 'Download'), dece: 'Se curăță din Windows: Setări, Sistem, Stocare, Fișiere temporare.' },
];
const INSTALATOARE = /\.(exe|msi|msix|msixbundle|appx|iso)$/i;
export const DESCARCARI = () => process.env.JARVIS_DESCARCARI || join(homedir(), 'Downloads');

/** Ce are voie să atingă o curățare. Orice altă cale e refuzată, oricine ar cere-o: discul sistemului, în profilul utilizatorului, într-unul din locurile din listă. */
export function caiPermise(id) {
  if (id === 'instalatoare') return [DESCARCARI()];
  const l = LOCURI().find((x) => x.id === id && x.curat); return l ? (l.cai ?? [l.cale]) : [];
}
export function ePermis(cale, id) {
  const c = resolve(String(cale)), radacini = caiPermise(id);
  if (!radacini.length || parse(c).root.toLowerCase() !== SISTEM().toLowerCase()) return false; // niciodată pe alt disc
  if (!inauntru(c, homedir()) && !inauntru(c, tmpdir())) return false;
  return radacini.some((r) => inauntru(c, r));
}

/** Mărimea fiecărui loc din listă. Pentru temporare numără doar ce e mai vechi de `vechime` zile. */
export async function locuri({ buget = 15_000, acum = Date.now() } = {}) {
  const r = [];
  for (const l of LOCURI()) {
    let octeti = 0, partial = false, elemente = null;
    if (l.vechime) {
      // Doar primul nivel hotărăște vechimea: un dosar întreg e „vechi” dacă nu a mai fost atins.
      let intrari = []; try { intrari = await readdir(l.cale, { withFileTypes: true }); } catch {}
      elemente = []; const pana = Date.now() + buget;
      for (const x of intrari) {
        if (Date.now() > pana) { partial = true; break; }
        const c = join(l.cale, x.name), s = await stat(c).catch(() => null); if (!s || x.isSymbolicLink() || acum - s.mtimeMs < l.vechime * ZI) continue;
        const m = x.isDirectory() ? (await masoara(c, { buget: 3000 })).total : s.size; octeti += m; elemente.push(x.name);
      }
    } else if (l.tipar) {
      // Cache-urile browserelor stau în fiecare profil, un nivel sau două mai jos.
      const m = await masoara(l.cale, { adancime: 3, buget }); partial = m.partial;
      const prinse = [...m.dosare].filter(([c]) => l.tipar.test(basename(c)) && !l.tipar.test(basename(dirname(c))));
      octeti = prinse.reduce((a, [, x]) => a + x.octeti, 0);
    } else for (const c of l.cai ?? [l.cale]) { const m = await masoara(c, { buget }); octeti += m.total; partial ||= m.partial; }
    if (octeti > 0) r.push({ id: l.id, nume: l.nume, octeti, partial, curat: !!l.curat, dece: l.dece, ...(elemente ? { elemente: elemente.length } : {}) });
  }
  const vechi = await fisiereVechi(DESCARCARI(), { zile: 90, tipar: INSTALATOARE, acum });
  if (vechi.length) r.push({ id: 'instalatoare', nume: 'Instalatoare vechi din Descărcări', octeti: vechi.reduce((a, f) => a + f.octeti, 0), partial: false, curat: true, dece: 'Programe de instalare mai vechi de 90 de zile. Aplicațiile rămân instalate.', fisiere: vechi.slice(0, 40).map((f) => f.nume), elemente: vechi.length });
  return r;
}

/* ---------- Ștergerea, doar în Coșul de reciclare ---------- */
/** Trimite în Coș fișierele și dosarele date. Întoarce câte au plecat; ce e ținut deschis de un program rămâne pe loc. */
export async function laCosWindows(cai) {
  const r = await ps("Add-Type -AssemblyName Microsoft.VisualBasic; $n = 0; foreach ($c in ([Console]::In.ReadToEnd() -split \"`n\")) { $c = $c.Trim(); if (-not $c) { continue }; try { if (Test-Path -LiteralPath $c -PathType Container) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($c, 'OnlyErrorDialogs', 'SendToRecycleBin', 'ThrowException') } elseif (Test-Path -LiteralPath $c) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($c, 'OnlyErrorDialogs', 'SendToRecycleBin', 'ThrowException') } else { continue }; $n++ } catch {} }; $n", cai.join('\n'), 600_000);
  return Number(r) || 0;
}
/**
 * Curăță un loc din listă: ce e în el pleacă în Coșul de reciclare. `fisiere` e folosit doar la instalatoare (numele din raport).
 * Fiecare cale e verificată din nou aici, chiar înainte de ștergere. Întoarce { mutate, octeti }.
 */
export async function curata(id, { fisiere = [], laCos = laCosWindows, acum = Date.now() } = {}) {
  let tinte = [];
  if (id === 'instalatoare') {
    const vechi = new Map((await fisiereVechi(DESCARCARI(), { zile: 90, tipar: INSTALATOARE, acum })).map((f) => [f.nume, f]));
    tinte = fisiere.filter((n) => vechi.has(n) && basename(n) === n).map((n) => ({ cale: join(DESCARCARI(), n), octeti: vechi.get(n).octeti }));
  } else {
    const l = LOCURI().find((x) => x.id === id && x.curat); if (!l) throw new Error('Locul acesta nu se curăță din Jarvis.');
    for (const d of l.cai ?? [l.cale]) {
      let intrari = []; try { intrari = await readdir(d, { withFileTypes: true }); } catch {}
      for (const x of intrari) {
        const c = join(d, x.name), s = await stat(c).catch(() => null); if (!s || x.isSymbolicLink()) continue;
        if (l.vechime && acum - s.mtimeMs < l.vechime * ZI) continue;
        tinte.push({ cale: c, octeti: x.isDirectory() ? (await masoara(c, { buget: 3000 })).total : s.size });
      }
    }
  }
  tinte = tinte.filter((t) => ePermis(t.cale, id));
  if (!tinte.length) return { mutate: 0, octeti: 0 };
  const inainte = tinte.reduce((a, t) => a + t.octeti, 0), mutate = await laCos(tinte.map((t) => t.cale));
  let ramas = 0; for (const t of tinte) { const s = await stat(t.cale).catch(() => null); if (s) ramas += s.isDirectory() ? (await masoara(t.cale, { buget: 2000 })).total : s.size; }
  return { mutate, octeti: Math.max(0, inainte - ramas) };
}

/* ---------- Dosarele mari și cele care par dubluri (doar citire, pe orice disc) ---------- */
const COPIE = /(\s-\s(copy|copie)(\s\(\d+\))?|\s\(\d+\)|[\s_-](copy|copie|backup|bkp|vechi|old))$/i;
/** Cele mai mari dosare de pe un disc, două niveluri, și perechile care par dubluri: aceeași mărime și același număr de fișiere, sau nume de copie lângă original. */
export async function dosareMari(radacina, { buget = 90_000, cate = 12, pragDublura = 200 * MB } = {}) {
  let sus = []; try { sus = (await readdir(radacina, { withFileTypes: true })).filter((x) => x.isDirectory() && !x.isSymbolicLink() && !/^(\$|System Volume Information|Windows$|Recovery$|PerfLogs$|Config\.Msi$)/i.test(x.name)); } catch {}
  const toate = [], inceput = Date.now(); let partial = false;
  for (const [i, x] of sus.entries()) {
    // Fiecare dosar de sus primește o parte egală din timpul rămas, ca unul uriaș să nu le lase pe celelalte nemăsurate.
    const rest = buget - (Date.now() - inceput), c = join(radacina, x.name), m = await masoara(c, { adancime: 1, buget: Math.max(300, rest / (sus.length - i)) });
    partial ||= m.partial; toate.push({ cale: c, octeti: m.total, fisiere: m.fisiere, partial: m.partial, nivel: 1 });
    for (const [d, v] of m.dosare) toate.push({ cale: d, octeti: v.octeti, fisiere: v.fisiere, partial: m.partial, nivel: 2 });
  }
  const mari = toate.filter((d) => d.nivel === 1).sort((a, b) => b.octeti - a.octeti).slice(0, cate).map(({ nivel, ...d }) => d);
  const dubluri = [], vazut = new Set(), intregi = toate.filter((d) => !d.partial && d.octeti >= pragDublura);
  const dupa = new Map(); for (const d of intregi) { const k = d.octeti + ':' + d.fisiere; (dupa.get(k) ?? dupa.set(k, []).get(k)).push(d); }
  for (const g of dupa.values()) { const l = g.filter((d) => !g.some((p) => p !== d && inauntru(d.cale, p.cale))); if (l.length > 1) { dubluri.push({ cai: l.map((d) => d.cale), octeti: l[0].octeti, motiv: 'aceeași mărime și același număr de fișiere' }); l.forEach((d) => vazut.add(d.cale)); } }
  for (const d of intregi) {
    if (vazut.has(d.cale) || !COPIE.test(basename(d.cale))) continue;
    const original = toate.find((p) => p !== d && dirname(p.cale) === dirname(d.cale) && basename(p.cale).toLowerCase() === basename(d.cale).replace(COPIE, '').toLowerCase());
    if (original) dubluri.push({ cai: [original.cale, d.cale], octeti: d.octeti, motiv: 'nume de copie lângă original' });
  }
  return { mari, dubluri: dubluri.sort((a, b) => b.octeti - a.octeti).slice(0, 8), partial };
}

/* ---------- Actualizări (doar lista) ---------- */
/** Citește tabelul scris de „winget upgrade”. Coloanele se află după antet, deci merge și când Windows e în altă limbă. */
export function citesteWinget(text) {
  const linii = String(text).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split(/\r?\n/).map((l) => l.slice(l.lastIndexOf('\r') + 1)), r = [], grele = []; let col = null, tabel = 0;
  for (const [i, l] of linii.entries()) {
    if (/^-{20,}\s*$/.test(l)) { const antet = linii[i - 1] ?? ''; col = [...antet.matchAll(/\S+/g)].map((m) => m.index); tabel++; if (col.length < 4) col = null; continue; }
    if (!col) continue;
    if (!l.trim() || l.length < col[2]) { col = null; continue; }
    const c = col.map((de, k) => l.slice(de, col[k + 1] ?? undefined).trim());
    if (!c[1] || /\s/.test(c[1]) || !c[3]) continue;
    (tabel === 1 ? r : grele).push({ nume: c[0].replace(/…$/, ''), id: c[1].replace(/…$/, ''), versiune: c[2], noua: c[3] });
  }
  return { lista: r, deMana: grele };
}
const ruleaza = (f, a, timeout) => new Promise((gata) => execFile(f, a, { windowsHide: true, timeout, encoding: 'utf8', maxBuffer: 4 * MB }, (e, out) => gata({ ok: !e || !!out, text: String(out ?? '') })));
export async function actualizariAplicatii() {
  const r = await ruleaza('winget', ['upgrade', '--include-unknown', '--disable-interactivity'], 120_000);
  if (!r.ok || !/-{20,}/.test(r.text)) return /-{20,}/.test(r.text) || /No installed package|Nu .*pachet/i.test(r.text) ? { lista: [], deMana: [] } : { lista: [], deMana: [], eroare: 'Nu am putut citi lista de la winget.' };
  return citesteWinget(r.text);
}
/** Actualizările Windows care așteaptă, cum le vede serviciul Windows Update. Căutarea durează până la un minut și nu instalează nimic. */
export async function actualizariWindows() {
  try {
    const t = await ps("$s = New-Object -ComObject Microsoft.Update.Session; $r = $s.CreateUpdateSearcher().Search('IsInstalled=0 and IsHidden=0'); ConvertTo-Json -Compress -InputObject @($r.Updates | ForEach-Object { @{ titlu = $_.Title; octeti = [double]$_.MaxDownloadSize; tip = [int]$_.Type; descarcat = [bool]$_.IsDownloaded } })", '', 180_000);
    return { lista: (JSON.parse(t || '[]') ?? []).map((u) => ({ titlu: String(u.titlu).slice(0, 160), octeti: Number(u.octeti) || 0, driver: u.tip === 2, descarcat: !!u.descarcat })) };
  } catch { return { lista: [], eroare: 'Nu am putut întreba Windows Update.' }; }
}

/* ---------- Sistemul: discuri, placa video, ce pornește cu Windows, aplicații instalate și când au fost folosite ---------- */
const SISTEM_PS = String.raw`
$r = @{}
$r.sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$r.discuri = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { @{ litera = $_.DeviceID; total = [double]$_.Size; liber = [double]$_.FreeSpace } })
$r.video = @(Get-CimInstance Win32_VideoController | ForEach-Object { @{ nume = $_.Name; versiune = $_.DriverVersion; data = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { '' }) } })
$r.pornire = @(Get-CimInstance Win32_StartupCommand | ForEach-Object { @{ nume = $_.Name; comanda = $_.Command; loc = $_.Location } })
$ap = @{}
foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run32') {
  $p = Get-Item $k -ErrorAction SilentlyContinue; if ($p) { foreach ($n in $p.GetValueNames()) { $v = $p.GetValue($n); if ($v -is [byte[]] -and $v.Length) { $ap[$n] = [int]$v[0] } } }
}
$r.aprobate = $ap
$r.instalate = @(foreach ($k in 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*') {
  Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } | ForEach-Object { @{ nume = [string]$_.DisplayName; kb = [double]$_.EstimatedSize; loc = [string]$_.InstallLocation; data = [string]$_.InstallDate; editor = [string]$_.Publisher; versiune = [string]$_.DisplayVersion } }
})
$ua = @()
Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist' -ErrorAction SilentlyContinue | ForEach-Object {
  $c = Get-Item ($_.PSPath + '\Count') -ErrorAction SilentlyContinue
  if ($c) { foreach ($n in $c.GetValueNames()) { $v = $c.GetValue($n); if ($v -is [byte[]] -and $v.Length -ge 68) { $ua += ,@($n, [string][BitConverter]::ToInt64($v, 60), [BitConverter]::ToInt32($v, 4)) } } }
}
$r.folosite = $ua
ConvertTo-Json -Depth 4 -Compress -InputObject $r
`;
const rot13 = (t) => t.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); });
const DOSARE_WINDOWS = () => ({ '{6d809377-6af0-444b-8957-a3773f02200e}': process.env.ProgramW6432 || process.env.ProgramFiles, '{7c5a40ef-a0fb-4bfc-874a-c0f2e0b9fa8e}': process.env['ProgramFiles(x86)'], '{f38bf404-1d43-42f2-9305-67de0b28fc23}': process.env.SystemRoot, '{1ac14e77-02e7-4e5d-b744-2eb1ae5198b7}': join(process.env.SystemRoot || '', 'System32'), '{d65231b0-b2f1-4857-a4ce-a8e7c6ea7d27}': join(process.env.SystemRoot || '', 'SysWOW64') });
/** Ultima pornire a fiecărui program, cum o ține minte Windows pentru meniul Start (UserAssist). Întoarce [{ cale, la (ms), porniri }]. */
export function ultimelePorniri(folosite) {
  const d = DOSARE_WINDOWS();
  return (folosite ?? []).map(([n, ft, porniri]) => {
    let cale = rot13(String(n)); const g = cale.match(/^\{[0-9a-f-]{36}\}/i)?.[0].toLowerCase(); if (g && d[g]) cale = d[g] + cale.slice(g.length);
    const la = Number(BigInt(ft) / 10000n) - 11_644_473_600_000; return { cale: cale.toLowerCase(), la: la > 0 ? la : 0, porniri: Number(porniri) || 0 };
  }).filter((x) => x.la > 0 && /^[a-z]:\\/.test(x.cale));
}
const DE_SISTEM = /redistributable|runtime|driver|\bsdk\b|\.net|webview|update|c\+\+|firmware|chipset|bluetooth|audio|graphics|physx|vulkan|windows|microsoft 365|office|defender|redist|visual studio|helper|service|component|framework/i, EDITORI_SISTEM = /^(microsoft|intel|nvidia|advanced micro devices|amd|realtek|asus|dolby|qualcomm|mediatek)/i;
/** Aplicațiile instalate care nu au mai fost pornite de 30 de zile. Doar cele la care Windows știe ultima pornire și care nu sunt componente de sistem. */
export function nefolosite(instalate, porniri, { acum = Date.now(), zile = 30, colector = new Map() } = {}) {
  const r = [];
  for (const a of instalate ?? []) {
    if (!a.loc || DE_SISTEM.test(a.nume) || EDITORI_SISTEM.test(a.editor ?? '')) continue;
    const loc = a.loc.replace(/["]/g, '').replace(/[\\/]+$/, '').toLowerCase(); if (loc.length < 8) continue;
    const ale = porniri.filter((p) => p.cale.startsWith(loc + '\\')); if (!ale.length) continue; // fără nicio pornire înregistrată nu știm nimic sigur
    const ultima = Math.max(...ale.map((p) => p.la), colector.get(a.nume.toLowerCase()) ?? 0);
    if (acum - ultima >= zile * ZI) r.push({ nume: a.nume.slice(0, 80), octeti: (a.kb || 0) * 1024, loc: a.loc, zile: Math.floor((acum - ultima) / ZI), versiune: a.versiune ?? '' });
  }
  const unice = new Map(); for (const x of r) if (!unice.has(x.nume) || unice.get(x.nume).octeti < x.octeti) unice.set(x.nume, x);
  return [...unice.values()].sort((a, b) => b.octeti - a.octeti);
}
export async function sistem() {
  const o = JSON.parse(await ps(SISTEM_PS, '', 90_000));
  const aprobate = o.aprobate ?? {};
  return {
    sid: String(o.sid ?? ''), discuri: (o.discuri ?? []).map((d) => ({ litera: String(d.litera), total: Number(d.total) || 0, liber: Number(d.liber) || 0 })),
    video: (o.video ?? []).filter((v) => v.nume).map((v) => ({ nume: String(v.nume), versiune: String(v.versiune ?? ''), data: String(v.data ?? '') })),
    // Primul octet din StartupApproved: par = pornit, impar = oprit de utilizator din Task Manager.
    pornire: (o.pornire ?? []).filter((p) => p.nume).map((p) => ({ nume: String(p.nume).slice(0, 80), activ: aprobate[p.nume] === undefined || aprobate[p.nume] % 2 === 0, program: basename(String(p.comanda ?? '').replace(/^"([^"]+)".*$/, '$1').replace(/\s+[-/].*$/, '')).slice(0, 60) })),
    instalate: o.instalate ?? [], porniri: ultimelePorniri(o.folosite),
  };
}
/** Mărimea Coșului de reciclare al utilizatorului, pe fiecare disc. */
export async function cos(discuri, sid, { buget = 8000 } = {}) {
  let total = 0; for (const d of discuri) total += (await masoara(join(d.litera + '\\', '$Recycle.Bin', sid), { buget })).total;
  return total;
}

/**
 * Toate verificările la un loc. Discul sistemului se măsoară amănunțit; celelalte discuri doar se citesc (dosare mari, dubluri) și nu primesc nicio propunere de ștergere.
 * `fara` sare peste părțile lente (pentru teste): 'winget', 'windows', 'discuri'.
 */
export async function verifica({ fara = [], bugetDisc = 90_000, acum = Date.now(), colector } = {}) {
  const lipsa = [], s = await sistem().catch((e) => { lipsa.push('Nu am putut citi starea Windows: ' + String(e.message).slice(0, 80)); return { sid: '', discuri: [], video: [], pornire: [], instalate: [], porniri: [] }; });
  const [winget, windows] = await Promise.all([fara.includes('winget') ? { lista: [], deMana: [], sarit: true } : actualizariAplicatii(), fara.includes('windows') ? { lista: [], sarit: true } : actualizariWindows()]);
  for (const x of [winget, windows]) if (x.eroare) lipsa.push(x.eroare);
  const radSistem = SISTEM().slice(0, 2).toUpperCase(), curatabile = await locuri({ acum }), cosOcteti = s.sid ? await cos(s.discuri, s.sid) : 0;
  const profil = await masoara(homedir(), { adancime: 1, buget: fara.includes('discuri') ? 2000 : 45_000 });
  const profilMari = [...profil.dosare].map(([cale, v]) => ({ cale, octeti: v.octeti, partial: profil.partial })).sort((a, b) => b.octeti - a.octeti).slice(0, 10);
  const alte = [];
  if (!fara.includes('discuri')) for (const d of s.discuri.filter((d) => d.litera.toUpperCase() !== radSistem).slice(0, 3)) alte.push({ litera: d.litera, ...(await dosareMari(d.litera + '\\', { buget: bugetDisc })) });
  const video = s.video.map((v) => ({ ...v, luni: v.data ? Math.floor((acum - Date.parse(v.data)) / (30.4 * ZI)) : null }));
  return {
    discuri: s.discuri.map((d) => ({ ...d, sistem: d.litera.toUpperCase() === radSistem })), curatabile, cos: cosOcteti, profil: { mari: profilMari, total: profil.total, partial: profil.partial }, alte,
    actualizari: { aplicatii: winget.lista, deMana: winget.deMana ?? [], windows: windows.lista.filter((u) => !u.driver), drivere: windows.lista.filter((u) => u.driver), video },
    pornire: s.pornire, nefolosite: nefolosite(s.instalate, s.porniri, { acum, colector }), instalate: s.instalate.length, lipsa,
  };
}
export const _test = { GB, MB, ZI };

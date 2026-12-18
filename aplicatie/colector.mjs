// Colectorul de pe PC: ce aplicație e în față, cât timp, de câte ori a fost deschisă, cât trafic a trecut prin rețea și ce procese apasă pe procesor și memorie.
// Un singur ajutor PowerShell rămâne pornit și dă câte o linie la 30 de secunde; nu pornește un proces la fiecare măsurătoare.
// Nu se păstrează titluri de ferestre, nume de fișiere sau adrese: doar numele aplicației și minutele, pe zi și pe oră, în PRIVAT\raport\utilizare.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { parseJson } from './json-sigur.mjs';
const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis');
export const DOSAR_RAPORT = join(PRIVAT, 'raport'), DOSAR_ZILE = join(DOSAR_RAPORT, 'utilizare');
export const INTERVAL = 30, PLECAT = 300; // secunde între măsurători; după atâtea secunde fără tastatură și mouse, timpul nu se mai socotește
const PROCESE_LA = 4; // lista de procese se citește la fiecare a patra măsurătoare (două minute)
// Ferestre care nu sunt „o aplicație folosită”: ecranul de blocare, căutarea, bara de activități.
const NU_SUNT = new Set(['lockapp', 'logonui', 'searchhost', 'searchapp', 'startmenuexperiencehost', 'shellexperiencehost', 'textinputhost', 'idle', 'screenclippinghost']);
const NUME = { explorer: 'File Explorer', applicationframehost: 'Aplicație Windows', msedge: 'Microsoft Edge', chrome: 'Google Chrome', code: 'Visual Studio Code', windowsterminal: 'Terminal', powershell: 'PowerShell', cmd: 'Linia de comandă' };

export const ziua = (d) => new Date(d).toLocaleDateString('sv-SE');
const gol24 = () => Array(24).fill(0);
export const ziGoala = (zi) => ({ v: 1, zi, nuclee: 1, activ: gol24(), urmarit: 0, sirMax: 0, apl: {}, retea: gol24(), proc: {}, procSec: 0 });
const fisierZi = (zi, dosar = DOSAR_ZILE) => join(dosar, zi + '.json');
/** O zi de pe disc, sau null. Fișierele stricate se ignoră. */
export function citesteZi(zi, dosar = DOSAR_ZILE) {
  try { const o = parseJson(readFileSync(fisierZi(zi, dosar), 'utf8')); return o?.v === 1 && o.zi === zi && o.apl ? { ...ziGoala(zi), ...o } : null; } catch { return null; }
}
export const zileleCuDate = (dosar = DOSAR_ZILE) => { try { return readdirSync(dosar).map((f) => f.match(/^(\d{4}-\d\d-\d\d)\.json$/)?.[1]).filter(Boolean).sort(); } catch { return []; } };

const curat = (t, n = 60) => String(t ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** Numele pe care îl vede omul: descrierea programului, fără versiune și fără „(64 bit)”. */
export function numeAplicatie(proces, descriere) {
  const p = curat(proces).replace(/\.exe$/i, '').replace(/\.root$/i, '').replace(/^[a-z]/, (c) => c.toUpperCase()), d = curat(descriere).replace(/\s*\((32|64)[- ]?bit\)/i, '').replace(/\s+(20\d\d|v?\d+(\.\d+)+)$/i, '').trim();
  return NUME[p.toLowerCase()] ?? (d && d.length <= 40 && !/^(host process|runtime broker)/i.test(d) ? d : p);
}

/**
 * Jurnalul de utilizare: primește măsurătorile și ține ziua curentă în memorie. Fără ceasuri și fără procese aici, ca să poată fi testat.
 * O măsurătoare: { t (ms), idle (s), fg: { p: proces, d: descriere } | null, net: octeți de la pornirea Windows, nuclee, procese: [[nume, cpuMs, ramOcteti, ioOcteti, areFereastra]] | null }.
 */
export function creeazaJurnal({ dosar = DOSAR_ZILE, interval = INTERVAL, plecat = PLECAT } = {}) {
  let azi = null, ultim = null, masura = null, inFata = null, sir = 0, cuFereastra = null, procVechi = null, procLa = 0, murdar = false;
  const zi = (t) => { const z = ziua(t); if (azi?.zi !== z) { scrie(); azi = citesteZi(z, dosar) ?? ziGoala(z); } return azi; };
  function scrie() {
    if (!azi || !murdar) return; murdar = false;
    mkdirSync(dosar, { recursive: true }); writeFileSync(fisierZi(azi.zi, dosar) + '.nou', JSON.stringify(azi)); renameSync(fisierZi(azi.zi, dosar) + '.nou', fisierZi(azi.zi, dosar));
  }
  function adauga(e) {
    const t = Number(e.t); if (!(t > 0)) return;
    const z = zi(t), ora = new Date(t).getHours(), trecut = ultim ? (t - ultim.t) / 1000 : 0, legat = trecut > 0 && trecut <= interval * 2.5; // după somn sau o pană, golul nu se socotește
    if (e.nuclee > 0) z.nuclee = e.nuclee;
    if (legat) {
      z.urmarit += trecut;
      if (Number.isFinite(e.net) && Number.isFinite(ultim.net) && e.net >= ultim.net) z.retea[ora] += e.net - ultim.net;
    }
    const id = e.fg?.p ? curat(e.fg.p).replace(/\.exe$/i, '').toLowerCase() : '', prezent = e.idle < plecat && id && !NU_SUNT.has(id);
    if (prezent) {
      const a = z.apl[id] ??= { n: numeAplicatie(e.fg.p, e.fg.d), s: gol24(), d: 0, p: 0 };
      if (e.fg.d && a.n === id) a.n = numeAplicatie(e.fg.p, e.fg.d);
      if (legat) { a.s[ora] += trecut; z.activ[ora] += trecut; sir += trecut; if (sir > z.sirMax) z.sirMax = Math.round(sir); }
      if (inFata !== id) a.d++; // o deschidere = aplicația vine în față după alta sau după o pauză
      inFata = id;
    } else { inFata = null; sir = 0; }
    if (Array.isArray(e.procese)) {
      const acum = new Map(), ferestre = new Set();
      for (const [nume, cpu, ram, io, fereastra] of e.procese) { const k = curat(nume).toLowerCase(); if (!k) continue; acum.set(k, { cpu, ram, io }); if (fereastra) ferestre.add(k); }
      const sec = procVechi ? (t - procLa) / 1000 : 0;
      if (procVechi && sec > 0 && sec <= interval * PROCESE_LA * 2.5) {
        z.procSec += sec;
        for (const [k, x] of acum) {
          const v = procVechi.get(k), p = z.proc[k] ??= { cpu: 0, ram: 0, k: 0, io: 0 };
          p.ram += x.ram; p.k++;
          if (v) { if (x.cpu >= v.cpu) p.cpu += x.cpu - v.cpu; if (x.io >= v.io) p.io += x.io - v.io; }
        }
      }
      // O pornire = programul are fereastră acum și nu avea la citirea dinainte.
      if (cuFereastra) for (const k of ferestre) if (!cuFereastra.has(k) && !NU_SUNT.has(k)) (z.apl[k] ??= { n: numeAplicatie(k, ''), s: gol24(), d: 0, p: 0 }).p++;
      cuFereastra = ferestre; procVechi = acum; procLa = t;
    }
    ultim = { t, net: e.net }; murdar = true;
    masura = { t, idle: Number(e.idle) || 0, aplicatie: id }; // ultima măsurătoare, pentru pauzele naturale și predarea de dimineață (idei-server.mjs)
  }
  return { adauga, scrie, azi: () => azi, acum: () => masura };
}

/* ---------- Ajutorul PowerShell ---------- */
// C# compilat o dată la pornire: fereastra din față, secundele de la ultima atingere, traficul plăcilor de rețea și, la cerere, procesele adunate pe nume.
const AJUTOR = String.raw`
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Diagnostics; using System.Runtime.InteropServices; using System.Collections.Generic; using System.Net.NetworkInformation;
public static class JarvisColector {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint cb; public uint t; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII l);
  [StructLayout(LayoutKind.Sequential)] struct IOC { public ulong ro, wo, oo, rt, wt, ot; }
  [DllImport("kernel32.dll")] static extern bool GetProcessIoCounters(IntPtr h, out IOC c);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acces, bool mosteneste, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref uint n);
  static Dictionary<string, string> descrieri = new Dictionary<string, string>();
  static string J(string s) { var b = new StringBuilder("\""); foreach (char c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ') b.Append(' '); else b.Append(c); } return b.Append('"').ToString(); }
  static string Descriere(uint pid) {
    IntPtr h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return "";
    try {
      var s = new StringBuilder(1024); uint n = 1024; if (!QueryFullProcessImageName(h, 0, s, ref n)) return "";
      string cale = s.ToString(), d; if (descrieri.TryGetValue(cale, out d)) return d;
      try { d = FileVersionInfo.GetVersionInfo(cale).FileDescription ?? ""; } catch { d = ""; }
      descrieri[cale] = d; return d;
    } finally { CloseHandle(h); }
  }
  public static string Masoara(bool procese) {
    var b = new StringBuilder("{\"t\":"); b.Append((long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds);
    var l = new LII(); l.cb = 8; GetLastInputInfo(ref l); b.Append(",\"idle\":").Append(unchecked((uint)Environment.TickCount - l.t) / 1000);
    b.Append(",\"nuclee\":").Append(Environment.ProcessorCount);
    uint pid; IntPtr f = GetForegroundWindow(); GetWindowThreadProcessId(f, out pid);
    if (f != IntPtr.Zero && pid != 0) { try { using (var p = Process.GetProcessById((int)pid)) b.Append(",\"fg\":{\"p\":").Append(J(p.ProcessName)).Append(",\"d\":").Append(J(Descriere(pid))).Append("}"); } catch {} }
    long net = 0; try { foreach (var n in NetworkInterface.GetAllNetworkInterfaces()) { if (n.OperationalStatus != OperationalStatus.Up || n.NetworkInterfaceType == NetworkInterfaceType.Loopback || n.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue; var st = n.GetIPStatistics(); net += st.BytesReceived + st.BytesSent; } } catch {}
    b.Append(",\"net\":").Append(net);
    if (procese) {
      var pe = new Dictionary<string, double[]>();
      foreach (var p in Process.GetProcesses()) { try {
        double[] x; if (!pe.TryGetValue(p.ProcessName, out x)) pe[p.ProcessName] = x = new double[4];
        x[1] += p.WorkingSet64; if (p.MainWindowHandle != IntPtr.Zero) x[3] = 1;
        try { x[0] += p.TotalProcessorTime.TotalMilliseconds; IOC c; if (GetProcessIoCounters(p.Handle, out c)) x[2] += c.rt + c.wt; } catch {}
      } catch {} finally { p.Dispose(); } }
      b.Append(",\"procese\":["); bool prim = true;
      foreach (var k in pe) { if (!prim) b.Append(','); prim = false; b.Append('[').Append(J(k.Key)).Append(',').Append((long)k.Value[0]).Append(',').Append((long)k.Value[1]).Append(',').Append((long)k.Value[2]).Append(',').Append((int)k.Value[3]).Append(']'); }
      b.Append(']');
    }
    return b.Append('}').ToString();
  }
}
'@
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$i = 0
while ($true) {
  if (-not (Get-Process -Id $env:JARVIS_PARINTE -ErrorAction SilentlyContinue)) { break }
  [Console]::Out.WriteLine([JarvisColector]::Masoara(($i % [int]$env:JARVIS_PROCESE_LA) -eq 0)); [Console]::Out.Flush()
  $i++; Start-Sleep -Seconds ([int]$env:JARVIS_INTERVAL)
}
`;

/** Pornește ajutorul și scrie ziua pe disc din două în două minute. Dacă ajutorul moare, e repornit, cel mult de câteva ori pe oră. */
export function porneste({ jurnal = console.error, interval = INTERVAL, plecat = PLECAT } = {}) {
  const j = creeazaJurnal({ interval, plecat }); let p = null, oprit = false, caderi = 0, rest = '';
  const start = () => {
    if (oprit) return;
    p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(AJUTOR, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, JARVIS_PARINTE: String(process.pid), JARVIS_INTERVAL: String(interval), JARVIS_PROCESE_LA: String(PROCESE_LA) } });
    let err = ''; p.stderr.on('data', (b) => (err = (err + b).slice(-600)));
    p.stdout.setEncoding('utf8').on('data', (b) => { rest += b; const linii = rest.split('\n'); rest = linii.pop(); for (const l of linii) { try { j.adauga(JSON.parse(l)); } catch {} } });
    p.on('error', () => {}); p.on('close', () => { p = null; if (oprit) return; err = err.replace(/#< CLIXML[\s\S]*?<\/Objs>/g, '').trim(); if (err) jurnal('Colector: ' + err.replace(/\s+/g, ' ').slice(0, 300)); if (++caderi <= 5) setTimeout(start, 60_000 * caderi).unref(); });
  };
  start();
  const ceas = setInterval(() => { try { j.scrie(); } catch (e) { jurnal(e); } }, 120_000); ceas.unref(); setInterval(() => { caderi = 0; }, 3_600_000).unref();
  process.on('exit', () => { try { j.scrie(); } catch {} });
  return { scrie: () => j.scrie(), azi: () => j.azi(), acum: () => j.acum(), merge: () => !!p, opreste() { oprit = true; clearInterval(ceas); p?.kill(); try { j.scrie(); } catch {} } };
}

/* ---------- Citirea pentru raport și pentru unealta lui Jarvis ---------- */
export const zileIntre = (deLa, panaLa) => { const l = []; for (let d = new Date(deLa + 'T12:00:00'); ziua(d) <= panaLa; d.setDate(d.getDate() + 1)) l.push(ziua(d)); return l; };
const suma = (l) => l.reduce((a, b) => a + b, 0);
/**
 * Adună zilele cerute într-o formă comună pentru PC și telefon: minute pe zi, pe oră, pe aplicație.
 * `azi` (opțional) e ziua curentă din memorie, mai proaspătă decât fișierul ei.
 */
export function adunaPC(zile, { dosar = DOSAR_ZILE, azi = null } = {}) {
  const apl = new Map(), cald = [], peZi = [], retea = [], proc = new Map(); let urmarit = 0, procSec = 0, sirMax = 0, nuclee = 1, cuDate = 0;
  zile.forEach((zi, i) => {
    const z = (azi?.zi === zi ? azi : null) ?? citesteZi(zi, dosar);
    cald.push((z?.activ ?? gol24()).map((s) => Math.round(s / 60))); peZi.push({ zi, min: Math.round(suma(z?.activ ?? []) / 60) }); retea.push(Math.round(suma(z?.retea ?? [])));
    if (!z) return; cuDate++; urmarit += z.urmarit; procSec += z.procSec; sirMax = Math.max(sirMax, z.sirMax); nuclee = Math.max(nuclee, z.nuclee);
    for (const [id, a] of Object.entries(z.apl)) {
      const x = apl.get(id) ?? apl.set(id, { id, nume: a.n, sec: 0, deschideri: 0, porniri: 0, peZi: zile.map(() => 0) }).get(id);
      const s = suma(a.s); x.sec += s; x.deschideri += a.d; x.porniri += a.p; x.peZi[i] += Math.round(s / 60); x.nume = a.n;
    }
    for (const [k, p] of Object.entries(z.proc)) { const x = proc.get(k) ?? proc.set(k, { nume: k, cpu: 0, ram: 0, k: 0, io: 0 }).get(k); x.cpu += p.cpu; x.ram += p.ram; x.k += p.k; x.io += p.io; }
  });
  const totalSec = suma([...apl.values()].map((a) => a.sec));
  return {
    zile, cuDate, totalMin: Math.round(totalSec / 60), peZi, cald, urmaritMin: Math.round(urmarit / 60), sirMaxMin: Math.round(sirMax / 60),
    aplicatii: [...apl.values()].filter((a) => a.sec >= 30 || a.porniri).sort((a, b) => b.sec - a.sec).map(({ sec, ...a }) => ({ ...a, min: Math.round(sec / 60), parte: totalSec ? sec / totalSec : 0 })),
    retea: { total: suma(retea), peZi: retea },
    // Procesorul: cât la sută din tot procesorul, în medie, cât a fost urmărit. Memoria: media citirilor în care procesul exista.
    procese: [...proc.values()].map((p) => ({ nume: p.nume, cpu: procSec ? p.cpu / 10 / procSec / nuclee : 0, ramMB: p.k ? Math.round(p.ram / p.k / 1048576) : 0, io: p.io })).filter((p) => p.cpu >= 0.05 || p.ramMB >= 100),
  };
}
export const areDate = (dosar = DOSAR_ZILE) => existsSync(dosar) && zileleCuDate(dosar).length > 0;

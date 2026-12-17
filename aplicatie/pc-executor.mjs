// Pornește JarvisControl.exe (control/JarvisControl.cs) și vorbește cu el: o comandă JSON pe rând, un răspuns pe rând.
// În aplicația instalată programul vine gata făcut, lângă server. Din sursă se construiește o singură dată, cu compilatorul C# pe care îl are orice Windows.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url));
export const SURSA = join(AICI, 'control', 'JarvisControl.cs');
const CADRU = () => join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
/** Argumentele pentru csc.exe: aceleași la construirea installerului și la prima pornire din sursă. */
export const argumenteCsc = (iesire, sursa = SURSA) => ['/nologo', '/codepage:65001', '/target:winexe', '/optimize+', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll',
  ...['UIAutomationClient.dll', 'UIAutomationTypes.dll', 'WindowsBase.dll'].map((d) => '/r:' + join(CADRU(), 'WPF', d)), '/out:' + iesire, sursa];
export const csc = () => join(CADRU(), 'csc.exe');

/** Calea programului: cel din pachet sau cel construit din sursă în `dosar` (numele ține de conținutul sursei, deci o sursă nouă se reconstruiește singură). */
export async function programul(dosar) {
  const gata = join(AICI, 'JarvisControl.exe'); if (existsSync(gata)) return gata;
  if (!existsSync(SURSA)) throw new Error('Lipsește JarvisControl.exe.');
  const exe = join(dosar, `JarvisControl-${createHash('sha1').update(readFileSync(SURSA)).digest('hex').slice(0, 12)}.exe`); if (existsSync(exe)) return exe;
  if (!existsSync(csc())) throw new Error('Nu găsesc compilatorul C# din Windows (.NET Framework 4).');
  mkdirSync(dosar, { recursive: true });
  await new Promise((ok, nu) => execFile(csc(), argumenteCsc(exe), { windowsHide: true, timeout: 120_000 }, (e, out) => (e ? nu(new Error('Construirea a eșuat: ' + String(out || e.message).slice(0, 400))) : ok())));
  return exe;
}

/** @param dosar unde se ține programul construit din sursă */
export function creeazaExecutor({ dosar, asteptare = 25_000 }) {
  let proces = null, pornire = null, nr = 0; const cereri = new Map(), ascultatori = new Set();
  const cade = (motiv) => { for (const [, q] of cereri) { clearTimeout(q.ceas); q.gata({ ok: false, cod: 'fara-executor', mesaj: motiv }); } cereri.clear(); proces = null; pornire = null; };
  async function porneste() {
    if (process.platform !== 'win32') throw new Error('Controlul calculatorului merge doar pe Windows.');
    const p = spawn(await programul(dosar), [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    p.on('error', (e) => { console.error(e); if (proces === p) cade('Programul de control nu a pornit.'); });
    p.on('exit', () => { if (proces === p) cade('Programul de control s-a oprit.'); });
    p.stdin.on('error', () => {});
    createInterface({ input: p.stdout }).on('line', (l) => {
      let m; try { m = JSON.parse(l); } catch { return; }
      if (m?.ev) { for (const f of ascultatori) { try { f(m); } catch (e) { console.error(e); } } return; }
      const q = cereri.get(m?.id); if (!q) return; cereri.delete(m.id); clearTimeout(q.ceas); delete m.id; q.gata(m);
    });
    proces = p; return p;
  }
  return {
    /** Trimite o comandă și așteaptă răspunsul. Întoarce mereu un obiect { ok, … }; aruncă doar dacă programul nu poate porni deloc. */
    async cere(cmd, parametri = {}) {
      const p = proces ?? await (pornire ??= porneste()), id = ++nr;
      return new Promise((gata) => {
        const ceas = setTimeout(() => { cereri.delete(id); gata({ ok: false, cod: 'fara-raspuns', mesaj: 'Pasul nu s-a încheiat la timp.' }); }, asteptare);
        cereri.set(id, { gata, ceas }); p.stdin.write(JSON.stringify({ ...parametri, id, cmd }) + '\n');
      });
    },
    laEveniment(f) { ascultatori.add(f); return () => ascultatori.delete(f); },
    /** La ieșirea serverului. Programul se oprește și singur când i se închide intrarea. */
    opreste() { const p = proces; proces = null; pornire = null; try { p?.stdin.end(); } catch {} setTimeout(() => { try { p?.kill(); } catch {} }, 300).unref?.(); },
    pornit: () => !!proces,
  };
}

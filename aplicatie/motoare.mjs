// Motoarele (Claude, ChatGPT) nu vin în installer: se descarcă din sursa oficială, doar cel ales, cu versiune și sumă de control fixe.
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PRIVAT, areCheie, config } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const AICI = dirname(fileURLToPath(import.meta.url)), UNDE = join(PRIVAT, 'motoare');
const M = {
  claude: { nume: 'Claude', pachet: '@anthropic-ai/claude-agent-sdk', mb: 330, exe: ['@anthropic-ai', 'claude-agent-sdk-win32-x64', 'claude.exe'] },
  chatgpt: { nume: 'ChatGPT', pachet: '@openai/codex-sdk', mb: 470, exe: ['@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe'] },
};
export const exe = (m) => join(UNDE, m, 'node_modules', ...M[m].exe);
const versiuneCeruta = (m) => parseJson(readFileSync(join(AICI, 'motoare', m, 'package.json'), 'utf8')).dependencies[M[m].pachet];
export function instalat(m) {
  try { return existsSync(exe(m)) && parseJson(readFileSync(join(UNDE, m, 'package.json'), 'utf8')).dependencies[M[m].pachet] === versiuneCeruta(m); } catch { return false; }
}
export const incarca = (m) => import(pathToFileURL(join(UNDE, m, 'incarca.mjs')).href);

// Fără variabilele moștenite: o cheie sau o adresă rămasă în mediu ar schimba cine plătește.
export const mediuCurat = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC|OPENAI|CODEX|NPM_CONFIG)/i.test(k)));

const marime = (d) => { let s = 0; try { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) s += marime(p); else try { s += statSync(p).size; } catch {} } } catch {} return s; };
let inCurs = null;
export async function instaleaza(m, emite) {
  if (!M[m]) throw new Error('Motor necunoscut.');
  if (instalat(m)) return;
  if (inCurs) throw new Error('O instalare e deja în curs.');
  const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'); if (!existsSync(npm)) throw new Error('Lipsește o componentă a aplicației. Reinstalează Jarvis.');
  const nou = join(UNDE, m + '.nou'), final = join(UNDE, m); inCurs = m;
  const ceas = setInterval(() => emite({ tip: 'progres', procent: Math.min(98, Math.round(marime(nou) / 1048576 / M[m].mb * 100)) }), 1500);
  try {
    rmSync(nou, { recursive: true, force: true }); mkdirSync(nou, { recursive: true }); cpSync(join(AICI, 'motoare', m), nou, { recursive: true });
    await new Promise((ok, nu) => {
      let err = ''; const p = spawn(process.execPath, [npm, 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error', '--registry=https://registry.npmjs.org/'], { cwd: nou, env: mediuCurat(), windowsHide: true });
      p.stderr.on('data', (b) => (err = (err + b).slice(-2000))); p.stdout.resume(); p.on('error', nu);
      p.on('close', (cod) => (cod === 0 ? ok() : (console.error(err), nu(new Error(/ENOSPC/.test(err) ? 'Nu mai e loc pe disc.' : /ENOTFOUND|ETIMEDOUT|ECONN|EAI_AGAIN/.test(err) ? 'Descărcarea s-a întrerupt. Verifică internetul și încearcă din nou.' : 'Descărcarea nu a reușit. Detaliile sunt în jarvis.log.')))));
    });
    writeFileSync(join(nou, 'incarca.mjs'), `export * from '${M[m].pachet}';\n`);
    rmSync(final, { recursive: true, force: true });
    for (let i = 0; ; i++) { try { renameSync(nou, final); break; } catch (e) { if (i > 20) throw e; await new Promise((r) => setTimeout(r, 500)); } } // antivirusul poate ține fișierele ocupate câteva secunde
    emite({ tip: 'progres', procent: 100 });
  } finally { clearInterval(ceas); inCurs = null; }
}

/* ---------- Conturile ---------- */
const ruleaza = (f, a, o = {}) => new Promise((gata) => execFile(f, a, { env: mediuCurat(), windowsHide: true, timeout: 20000, ...o }, (e, out, err) => gata({ ok: !e, text: String(out) + String(err) })));
let logat = {};
/** Contul ChatGPT se leagă prin programul oficial OpenAI. Contul claude.ai e folosit doar dacă proprietarul l-a activat manual pe calculatorul lui. */
export async function cont(m, proaspat = false) {
  if (!instalat(m)) return false;
  if (m === 'claude' && !config().personal?.abonamentClaude) return false;
  if (logat[m] !== undefined && !(proaspat && !logat[m])) return logat[m];
  const r = m === 'claude' ? await ruleaza(exe('claude'), ['auth', 'status']) : await ruleaza(exe('chatgpt'), ['login', 'status']);
  if (m === 'claude') { try { logat.claude = JSON.parse(r.text).loggedIn === true; } catch { logat.claude = false; } } else logat.chatgpt = r.ok && /logged in using chatgpt/i.test(r.text);
  return logat[m];
}
export const uitaConturi = () => { logat = {}; };
let login = null;
export function conecteazaChatGPT() {
  login?.kill(); uitaConturi();
  return new Promise((ok, nu) => {
    const p = login = spawn(exe('chatgpt'), ['login'], { env: mediuCurat(), windowsHide: true, stdio: 'ignore' }), ceas = setTimeout(() => p.kill(), 300_000);
    p.on('error', nu); p.on('close', async () => { clearTimeout(ceas); if (login === p) login = null; (await cont('chatgpt', true)) ? ok() : nu(new Error('Conectarea nu s-a terminat. Apasă din nou și intră în cont în fereastra de browser.')); });
  });
}
export const conectat = async (m, proaspat) => instalat(m) && (areCheie(m) || (await cont(m, proaspat)));
export const stareMotoare = async () => Object.fromEntries(await Promise.all(Object.keys(M).map(async (m) => [m, { nume: M[m].nume, mb: M[m].mb, instalat: instalat(m), cheie: areCheie(m), cont: await cont(m, true) }])));

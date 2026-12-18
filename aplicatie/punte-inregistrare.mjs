// Pornirea și oprirea legăturii cu Claude Code. Se scriu și se scot DOAR intrările lui Jarvis:
//   - serverul MCP „jarvis”, cu `claude mcp add/remove --scope user` (programul Claude își scrie singur fișierul lui);
//   - cârligele SessionStart și SessionEnd din settings.json, adăugate lângă ce e deja acolo. Înainte de orice scriere, fișierul e copiat alături, cu data în nume.
// Comenzile arată spre Jarvis cel instalat (folderul din care rulează acum), nu spre surse.
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const AICI = dirname(fileURLToPath(import.meta.url)), STARE = join(PRIVAT, 'punte', 'stare.json');
const SEMN_HOOK = 'punte-hook.mjs', SEMN_MCP = 'punte-mcp.mjs', NUME_MCP = 'jarvis';
const EVENIMENTE = { SessionStart: { ce: 'start', matcher: 'startup|resume|clear|compact' }, SessionEnd: { ce: 'sfarsit' } };

/** Folderul de configurare al lui Claude Code și fișierul în care el ține serverele MCP. CLAUDE_CONFIG_DIR le mută pe amândouă (așa se și testează). */
export function locuri(mediu = process.env) {
  const d = mediu.CLAUDE_CONFIG_DIR;
  return { dosar: d || join(homedir(), '.claude'), setari: join(d || join(homedir(), '.claude'), 'settings.json'), mcp: d ? join(d, '.claude.json') : join(homedir(), '.claude.json') };
}
/** Jarvis rulează din folderul în care a fost instalat (are propriul node alături), nu din surse. */
export const eInstalat = () => process.execPath.toLowerCase() === join(AICI, 'node', 'node.exe').toLowerCase();

/* ---------- Comenzile ---------- */
const drept = (p) => p.replaceAll('\\', '/'); // merge la fel în cmd și în bash, fără bare de scăpat
/** Comenzile care se înregistrează. `date` se trece doar când folderul de date nu e cel obișnuit. */
export function comenzi({ node = process.execPath, aici = AICI, date = process.env.JARVIS_DATE ? PRIVAT : '' } = {}) {
  for (const p of [node, aici, date]) if (/["`$\r\n]/.test(p)) throw new Error('Calea aplicației are semne pe care nu le pot pune într-o comandă.');
  return { hook: (ce) => `"${drept(node)}" "${drept(join(aici, SEMN_HOOK))}" ${ce}${date ? ` --date "${drept(date)}"` : ''}`,
    mcp: { command: node, args: [join(aici, SEMN_MCP)], env: date ? { JARVIS_DATE: date } : {} } };
}

/* ---------- settings.json: doar cârligele noastre ---------- */
const alNostru = (h) => typeof h?.command === 'string' && h.command.includes(SEMN_HOOK);
/** Setările fără cârligele lui Jarvis. Tot restul rămâne neatins, în aceeași ordine. */
export function scoate(setari) {
  if (!setari?.hooks || typeof setari.hooks !== 'object') return setari;
  if (!Object.values(setari.hooks).some((g) => Array.isArray(g) && g.some((x) => Array.isArray(x?.hooks) && x.hooks.some(alNostru)))) return setari; // nimic de-al nostru: neschimbat
  const hooks = {};
  for (const [ev, grupuri] of Object.entries(setari.hooks)) {
    if (!Array.isArray(grupuri)) { hooks[ev] = grupuri; continue; }
    const r = grupuri.flatMap((g) => { if (!Array.isArray(g?.hooks) || !g.hooks.some(alNostru)) return [g]; const rest = g.hooks.filter((h) => !alNostru(h)); return rest.length ? [{ ...g, hooks: rest }] : []; });
    if (r.length) hooks[ev] = r;
  }
  const { hooks: _, ...rest } = setari;
  return Object.keys(hooks).length ? { ...setari, hooks } : rest;
}
/** Setările cu cârligele lui Jarvis adăugate (și cele vechi ale lui, dacă erau, înlocuite). */
export function uneste(setari, cmd = comenzi()) {
  const s = scoate(setari ?? {}), hooks = { ...(s.hooks ?? {}) };
  for (const [ev, { ce, matcher }] of Object.entries(EVENIMENTE)) hooks[ev] = [...(Array.isArray(hooks[ev]) ? hooks[ev] : []), { ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: cmd.hook(ce), timeout: 5 }] }];
  return { ...s, hooks };
}
/** Sunt cârligele noastre acolo, cu exact comenzile de acum? `vechi` = sunt, dar arată spre alt folder (altă instalare). */
export function stareCarlige(setari, cmd = comenzi()) {
  const ale = Object.entries(EVENIMENTE).map(([ev, { ce }]) => { const l = (Array.isArray(setari?.hooks?.[ev]) ? setari.hooks[ev] : []).flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : [])).filter(alNostru); return { are: l.length > 0, bun: l.length === 1 && l[0].command === cmd.hook(ce) }; });
  return { pornite: ale.every((x) => x.bun), vechi: ale.some((x) => x.are) && !ale.every((x) => x.bun), are: ale.some((x) => x.are) };
}

function citesteSetari(fisier) {
  if (!existsSync(fisier)) return { text: null, o: {} };
  const text = readFileSync(fisier, 'utf8'); let o;
  try { o = JSON.parse(text.replace(/^﻿/, '')); } catch { throw new Error('Fișierul settings.json al lui Claude Code nu poate fi citit ca JSON. Nu îl ating; repară-l și încearcă din nou.'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Fișierul settings.json al lui Claude Code are o formă neașteptată. Nu îl ating.');
  return { text, o };
}
const stampila = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
/** Scrie setările noi doar dacă diferă. Înainte, copia veche rămâne lângă fișier: settings.json.jarvis-AAAALLZZ-OOMMSS.bak. Întoarce calea copiei sau null. */
function scrieSetari(fisier, vechi, nou) {
  if (JSON.stringify(vechi.o) === JSON.stringify(nou)) return null;
  const indentare = vechi.text?.match(/^\{\r?\n(\s+)"/)?.[1] ?? '  ', sfarsit = vechi.text?.includes('\r\n') ? '\r\n' : '\n';
  let copie = null; if (vechi.text !== null) { copie = `${fisier}.jarvis-${stampila()}.bak`; copyFileSync(fisier, copie); }
  const text = JSON.stringify(nou, null, indentare).replace(/\n/g, sfarsit) + (vechi.text === null || /\n$/.test(vechi.text) ? sfarsit : '');
  writeFileSync(fisier + '.jarvis-nou', text); renameSync(fisier + '.jarvis-nou', fisier);
  return copie;
}

/* ---------- Serverul MCP ---------- */
/** Ce scrie acum în fișierul lui Claude despre serverul „jarvis”. Doar citește. */
export function stareMcp(cmd = comenzi(), loc = locuri()) {
  let s = null; try { s = parseJson(readFileSync(loc.mcp, 'utf8')).mcpServers?.[NUME_MCP] ?? null; } catch {}
  if (!s) return { pornit: false, strain: false, vechi: false };
  const alNostru = Array.isArray(s.args) && s.args.some((a) => String(a).includes(SEMN_MCP));
  const bun = alNostru && s.command === cmd.mcp.command && s.args.length === 1 && s.args[0] === cmd.mcp.args[0] && (s.env?.JARVIS_DATE ?? '') === (cmd.mcp.env.JARVIS_DATE ?? '');
  return { pornit: bun, strain: !alNostru, vechi: alNostru && !bun };
}
/** Rulează programul Claude cu argumentele date. Mediul e curat, dar folderul lui de configurare rămâne cel al utilizatorului. */
export const ruleazaClaude = (exe) => (argumente) => new Promise((gata) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC|OPENAI|CODEX|NPM_CONFIG|JARVIS_)/i.test(k))); if (process.env.CLAUDE_CONFIG_DIR) env.CLAUDE_CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR;
  execFile(exe, argumente, { env, windowsHide: true, timeout: 30_000 }, (e, out, err) => gata({ ok: !e, text: (String(out) + String(err)).trim().slice(0, 600) }));
});

/* ---------- Pornit, oprit, stare ---------- */
const citesteStare = () => { try { const o = parseJson(readFileSync(STARE, 'utf8')); return o?.v === 1 ? o : { v: 1, ales: null }; } catch { return { v: 1, ales: null }; } };
function scrieStare(o) { mkdirSync(dirname(STARE), { recursive: true }); writeFileSync(STARE + '.nou', JSON.stringify({ ...citesteStare(), ...o, v: 1 })); renameSync(STARE + '.nou', STARE); }

/** Starea legăturii, fără să schimbe nimic. `ales`: 'pornit', 'oprit' sau null (nealeasă încă: la proprietar înseamnă pornit). */
export function stare({ cmd = comenzi(), loc = locuri() } = {}) {
  const st = citesteStare(); let carlige = { pornite: false, vechi: false, are: false }, eroare = '';
  try { carlige = stareCarlige(citesteSetari(loc.setari).o, cmd); } catch (e) { eroare = e.message; }
  const mcp = stareMcp(cmd, loc);
  return { ales: st.ales ?? null, areClaudeCode: existsSync(loc.dosar), carlige: carlige.pornite, mcp: mcp.pornit, pornita: carlige.pornite && mcp.pornit, deReparat: carlige.vechi || mcp.vechi || (carlige.pornite !== mcp.pornit), mcpStrain: mcp.strain, eroare: eroare || st.eroare || '', la: st.la ?? null, copie: st.copie ?? null, instalat: eInstalat() };
}

/**
 * Pornește legătura: cârligele în settings.json și serverul MCP la nivel de utilizator. `claude` rulează programul Claude (se dă altul la teste).
 * Aruncă o eroare cu mesaj pentru utilizator dacă nu se poate; ce a apucat să scrie rămâne valabil și se repară la următoarea pornire.
 */
export async function porneste({ claude, cmd = comenzi(), loc = locuri(), tineMinte = true } = {}) {
  if (!existsSync(loc.dosar)) throw new Error('Nu găsesc Claude Code pe acest calculator (lipsește folderul lui de setări). Deschide-l o dată, apoi încearcă din nou.');
  if (stareMcp(cmd, loc).strain) throw new Error('În Claude Code există deja un server MCP numit „jarvis” care nu e al meu. Nu îl ating; redenumește-l sau scoate-l, apoi încearcă din nou.');
  const vechi = citesteSetari(loc.setari), copie = scrieSetari(loc.setari, vechi, uneste(vechi.o, cmd));
  let mcp = stareMcp(cmd, loc);
  if (!mcp.pornit) {
    if (!claude) throw new Error('Nu găsesc programul Claude ca să înregistrez uneltele. Instalează-l din pașii de configurare.');
    if (mcp.vechi) await claude(['mcp', 'remove', '--scope', 'user', NUME_MCP]);
    const r = await claude(['mcp', 'add', '--scope', 'user', NUME_MCP, ...Object.entries(cmd.mcp.env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), '--', cmd.mcp.command, ...cmd.mcp.args]);
    mcp = stareMcp(cmd, loc);
    if (!mcp.pornit) { const mesaj = 'Cârligele sunt puse, dar uneltele MCP nu s-au înregistrat: ' + (r.text || 'programul Claude nu a răspuns.'); if (tineMinte) scrieStare({ eroare: mesaj }); throw new Error(mesaj); }
  }
  if (tineMinte) scrieStare({ ales: 'pornit', la: new Date().toISOString(), eroare: '', ...(copie ? { copie } : {}) });
  return { ...stare({ cmd, loc }), copieNoua: copie };
}
/** Oprește legătura: scoate cârligele lui Jarvis și serverul lui MCP. Restul setărilor rămân cum erau. */
export async function opreste({ claude, cmd = comenzi(), loc = locuri(), tineMinte = true } = {}) {
  let copie = null;
  if (existsSync(loc.setari)) { const vechi = citesteSetari(loc.setari); copie = scrieSetari(loc.setari, vechi, scoate(vechi.o)); }
  const mcp = stareMcp(cmd, loc);
  if ((mcp.pornit || mcp.vechi) && claude) await claude(['mcp', 'remove', '--scope', 'user', NUME_MCP]);
  const ramas = stareMcp(cmd, loc);
  if (tineMinte) scrieStare({ ales: 'oprit', la: new Date().toISOString(), eroare: ramas.pornit || ramas.vechi ? 'Uneltele MCP nu s-au putut scoate; scoate-le cu „claude mcp remove jarvis”.' : '', ...(copie ? { copie } : {}) });
  return { ...stare({ cmd, loc }), copieNoua: copie };
}

/**
 * La pornirea lui Jarvis: dacă legătura trebuie să fie pornită (aleasă de utilizator, sau nealeasă la proprietar) și lipsește ori arată spre altă instalare, o pune la loc.
 * Doar din Jarvis cel instalat și doar dacă există Claude Code. Nu aruncă: întoarce ce a făcut.
 */
export async function laPornire({ proprietar = false, claude, fortat = false } = {}) {
  try {
    const s = stare(), vrea = s.ales === 'pornit' || (s.ales === null && proprietar);
    if (!vrea || !s.areClaudeCode || (!s.instalat && !fortat)) return { facut: false, motiv: !vrea ? 'oprita' : !s.areClaudeCode ? 'fara-claude-code' : 'din-surse' };
    if (s.pornita && !s.deReparat) return { facut: false, motiv: 'la-zi' };
    await porneste({ claude }); return { facut: true };
  } catch (e) { return { facut: false, motiv: 'eroare', eroare: e.message }; }
}

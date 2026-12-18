// Ce face o unealtă cerută de model, pe clase (R2, M1, M3, M9 din auditul v1.8). Acordul nu mai depinde doar de numele uneltei:
// - citirile și scrisul în folderul de lucru pot trece fără card (pe Autonom);
// - comenzile Bash/PowerShell trec doar dacă doar citesc (o listă scurtă de comenzi, fără înlănțuiri și redirecționări);
// - tot ce trimite, șterge, cheltuie, postează, pornește programe sau e necunoscut cere card, oricum ar fi setat Claude Code pe calculator.
// - fișierele cu chei și parole nu se citesc deloc.
// Din 2.0.5, pe Autonom (implicit, după acordul de la început) trece fără card tot ce e lucru obișnuit: deschis aplicații, citit, comenzi, clicuri, navigare.
// Cardul rămâne doar la pașii grei de întors: trimis, șters sau suprascris, plătit, instalat, securitate și parole (`CRITICE`).
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/* ---------- Căi secrete (M1) ---------- */
// Aceleași ca la tura de noapte, plus fișierele lui Jarvis cu chei: legătura cu telefoanele, cheia serverului local, releul, configurarea.
const SECRETE = /(^|[\\/])(\.ssh|\.aws|\.gnupg|\.azure|\.kube|\.docker|\.env(\.[\w.-]+)?|\.npmrc|\.netrc|\.git-credentials|\.pgpass|id_(rsa|ed25519|ecdsa|dsa)[^\\/]*|[^\\/]*\.(pem|pfx|p12|kdbx|key|jks|keystore|ppk)|\.?credentials(\.json)?|cheie-[^\\/]*\.txt|releu[^\\/]*\.(json|txt|php)|telefoane\.json|acces\.json|chei\.json|config\.php|semnare\.properties|\.claude\.json|parol[ae][^\\/]*|passwords?[^\\/]*|login data|cookies|local state|web data|wallet\.dat)($|[\\/"'\s])/i;
/** Calea (sau comanda) atinge un fișier cu chei, parole sau datele de legătură ale lui Jarvis. */
export const eSecret = (t) => SECRETE.test(String(t ?? '').replace(/\//g, '\\'));

/* ---------- Comenzi care doar citesc (M9, R2) ---------- */
const DOAR_CITIRE = new Set(['dir', 'ls', 'gci', 'get-childitem', 'type', 'cat', 'gc', 'get-content', 'more', 'echo', 'write-output', 'pwd', 'get-location', 'cd', 'set-location', 'sl', 'where', 'where.exe', 'which', 'whoami', 'hostname', 'tree',
  'findstr', 'select-string', 'sls', 'sort-object', 'select-object', 'select', 'measure-object', 'measure', 'format-table', 'ft', 'format-list', 'fl', 'out-string', 'get-item', 'gi', 'get-itemproperty', 'gp', 'test-path', 'resolve-path', 'split-path', 'join-path',
  'get-process', 'gps', 'tasklist', 'get-service', 'gsv', 'get-date', 'systeminfo', 'get-computerinfo', 'ffprobe', 'ffprobe.exe', 'head', 'tail', 'wc', 'grep', 'rg', 'du', 'df', 'get-volume', 'get-psdrive', 'get-filehash', 'get-command', 'gcm', 'get-help',
  'convertto-json', 'convertfrom-json', 'where-object', '?', 'foreach-object', '%', 'group-object', 'get-acl', 'get-culture', 'get-host', '$psversiontable', 'node', 'npm', 'git', 'ipconfig', 'nvidia-smi', 'get-ciminstance', 'gcim', 'get-wmiobject', 'gwmi', 'get-netadapter', 'get-netipaddress', 'get-printer', 'get-disk', 'get-physicaldisk', 'get-uptime', 'uptime']);
// Unele comenzi citesc doar cu anumite argumente.
const ARGUMENTE = {
  git: /^git\s+(status|log|diff|show|branch(\s+(-a|-r|--list|-v|-vv))*|remote\s+-v|rev-parse|ls-files|blame|describe|tag(\s+(-l|--list))?)(\s|$)/i,
  node: /^node(\.exe)?\s+(-v|--version)\s*$/i, npm: /^npm(\.cmd)?\s+(-v|--version|ls|list|view|outdated)(\s|$)/i,
  ipconfig: /^ipconfig(\.exe)?(\s+\/all)?\s*$/i,
  'foreach-object': /^(foreach-object|%)\s*\{\s*\$_(\.\w+)*\s*\}\s*$/i, '%': /^(foreach-object|%)\s*\{\s*\$_(\.\w+)*\s*\}\s*$/i, // doar „{ $_.Nume }”, nu cod oarecare
  'where-object': /^(where-object|\?)\s*\{[^{}`;()]*\}\s*$|^(where-object|\?)\s+[\w.]+\s+-\w+\s+[^\s()]+\s*$/i, '?': /^(where-object|\?)\s*\{[^{}`;()]*\}\s*$/i,
};
const PERICULOS = /[;`\r\n]|&&|\|\||(^|[^<>|])[<>]|\$\(|@\(|\[(system\.)?(io|diagnostics|net|reflection|convert|text\.encoding|scriptblock|runtime)|::|\binvoke-|\biex\b|\bstart-process\b|-enc(odedcommand)?\b|\s-e\s|-exec(ute)?\b|-delete\b|-outfile\b|-ok\b|\bset-|\bnew-|\bremove-|\bcopy-|\bmove-|\brename-|\bout-file\b|\btee(-object)?\b|\badd-content\b|\bclear-|\bstop-|\brestart-|\bexport-|\bsend-|--output\b|--ext-diff\b|--pre\b|--exec\b|-wait\b/i;
/** Comanda Bash/PowerShell doar citește: fiecare bucată din pipeline începe cu o comandă de citire, fără înlănțuiri, redirecționări sau cod oarecare. */
export function doarCitire(comanda) {
  const c = String(comanda ?? '').trim(); if (!c || c.length > 2000 || PERICULOS.test(c)) return false;
  // `&` singur (cmd) leagă două comenzi; în ghilimele e rar și nu merită riscul.
  if (/&/.test(c)) return false;
  return c.split('|').map((x) => x.trim()).every((b) => {
    if (!b) return false; const prim = b.split(/\s+/)[0].toLowerCase().replace(/^["']|["']$/g, '');
    if (!DOAR_CITIRE.has(prim)) return false;
    const r = ARGUMENTE[prim.replace(/\.(exe|cmd)$/, '')]; return r ? r.test(b) : true;
  });
}

/* ---------- Clase ---------- */
// Comenzi grele de întors, și pe Autonom: instalări, securitate și conturi, oprirea calculatorului, scrisul peste fișiere.
const INSTALEAZA = /\b(?:winget|choco|scoop|msiexec|appx|Add-AppxPackage|Install-(?:Package|Module|Script)|Uninstall-\w+|pip3?\s+(?:install|uninstall)|npm(?:\.cmd)?\s+(?:i|install|uninstall|remove)\s+(?:-g|--global)|Enable-WindowsOptionalFeature|Disable-WindowsOptionalFeature|dism)\b|\.(?:msi|exe)\s*["']?\s*\/(?:i|quiet|s|silent)\b/i;
const SECURITATE = /\b(?:Set-MpPreference|Add-MpPreference|Set-ExecutionPolicy|netsh|New-NetFirewallRule|Set-NetFirewall\w*|Disable-NetFirewall\w*|bcdedit|cmdkey|net\s+(?:user|localgroup|accounts)|(?:New|Set|Remove|Enable|Disable)-LocalUser|Add-LocalGroupMember|icacls|takeown|cacls|Set-Acl|reg(?:\.exe)?\s+(?:add|delete|import)|Set-ItemProperty\s+[^|]*HK(?:LM|CU)|New-ItemProperty\s+[^|]*HK(?:LM|CU)|schtasks|Register-ScheduledTask|New-Service|sc(?:\.exe)?\s+(?:create|config|delete)|manage-bde|BitLocker|Disable-\w+|Enable-PSRemoting|certutil|Import-Certificate|Set-Service|Stop-Computer|Restart-Computer|shutdown|logoff|Remove-Computer|Add-Computer)\b/i;
const SUPRASCRIE = /\b(?:Set-Content|Out-File|Add-Content|Copy-Item|cp|copy|xcopy|robocopy|Move-Item|mv|move|Rename-Item|ren|rename|tee(?:-object)?)\b|(?:^|[^0-9<>|=-])>{1,2}(?!\s*(?:\$null|nul)\b|&)/i;
// Unelte MCP fără clasă după nume care totuși pot trimite, șterge, plăti sau instala: pe Autonom ele întreabă, restul trece.
const MCP_CRITIC = /(send|reply|forward|post|publish|share|invite|upload|delete|remove|trash|purge|erase|pay|purchase|buy|order|checkout|subscribe|install|transfer|tweet|comment|deploy|submit|message|email|mail|password|credential|secret|token|permission|grant|revoke)/i;
const STERGE = /(?:^|[\s;&|(`])(?:rm|rmdir|rd|del|erase|unlink|shred|ri|Remove-Item|Clear-Content|Clear-RecycleBin|format|diskpart|mkfs|truncate)(?:\.exe)?(?=\s|$)|\bgit\s+(?:clean\b|reset\s+--hard|push\b.*(?:--force|\s-f\b|--delete))/i;
const TRIMITE = /\bgit\s+push\b|\bgh\s+\w+\s+(?:create|comment|merge|close|edit|delete)\b|\b(?:npm|pnpm|yarn|cargo|twine|gem)\s+(?:publish|upload|push)\b|\bcurl(?:\.exe)?\b|\bwget\b|\b(?:Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b|\bSend-MailMessage\b|\b(?:scp|sftp|ftp|rsync|rclone|ssh)(?:\.exe)?\s|\b(?:vercel|netlify|firebase|wrangler|flyctl|heroku)\b/i;
const MCP_TRIMITE = /__(?:send|reply|forward|share|post|publish|respond|invite|upload|tweet|comment|create_event|update_event|delete_event|deploy|submit|update_project_sharing|website_|tiktok_|meta_ads_write|apps_invoke)/i;
const MCP_STERGE = /__(?:delete|trash|remove|archive|unpublish|cancel|purge|empty|revoke|uninstall|clear|discard)/i;
const MCP_CUMPARA = /__(?:buy|purchase|checkout|pay|subscribe|order|license|rent|top_?up|generate|upscale|gpu_|outpaint|reframe|remove_background|voice_change|create_voice|separate_stems|motion_control|execute_preset|ads_studio_generate|ai_influencer_generate|build_ai_influencer|scene_builder_3d_generate|video_analysis_create|editing_room_render|render_|export_editing_room|media_enhance|image_(fill|generative|vectorize|apply)|pdf_)/i;
// Unelte MCP care doar citesc, după nume. Restul uneltelor MCP necunoscute întreabă din oficiu.
const MCP_CITIRE = /__(?:get|list|search|read|find|show|inspect|describe|query|fetch|verify|check|status|preview|estimate|balance|count|analyze|detect|plan|audit|ping|tabs_context|get_page_text|read_page|read_console|read_network|screenshot|zoom|cursor_position|suggest|recommend|explore)[\w-]*$/i;
// Aplicațiile locale de lucru: schimbă doar proiectul deschis, nu ajung la alți oameni. Salvarea, exportul și ștergerea întreabă.
const MCP_LOCAL = /^mcp__premiere-pro__/i, LOCAL_RISCANT = /save|delete|remove|export|encode|render|publish|close_project|consolidate|scratch|relink|set_offline|batch_encode|undo|multiple_undo/i;
const CITIRE_INTERNA = new Set(['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'Skill', 'ToolSearch', 'TodoWrite', 'Task', 'Agent', 'ExitPlanMode', 'BashOutput', 'KillShell', 'KillBash', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'NotebookRead', 'LS']);
const SCRIERE = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
// Uneltele lui Jarvis care schimbă ceva au paznicii lor (plata, curățarea); memoria permanentă cere card (M3).
const JARVIS_ACORD = /^mcp__jarvis__(tine_minte|noapte_adauga|nota)$/;

const inFolder = (cale, foldere) => { const f = resolve(String(cale ?? '')).toLowerCase(); return foldere.filter(Boolean).some((d) => f === resolve(d).toLowerCase() || f.startsWith(resolve(d).toLowerCase().replace(/[\\/]$/, '') + sep)); };

/**
 * Clasa unei unelte: 'secret' (refuzat), 'liber' (citire sau scris în folderul de lucru), 'trimite', 'sterge', 'cumpara', 'comanda', 'memorie', 'scriere-afara', 'necunoscut'.
 * @param o { foldere: folderele de lucru }
 */
export function clasa(unealta, intrare = {}, { foldere = [] } = {}) {
  const u = String(unealta ?? ''), i = intrare ?? {};
  const cai = [i.file_path, i.path, i.notebook_path, u === 'Glob' ? i.pattern : null].filter((x) => typeof x === 'string');
  if (['Read', 'Glob', 'Grep', 'NotebookRead', 'LS'].includes(u)) return cai.some(eSecret) ? 'secret' : 'liber';
  if (SCRIERE.has(u)) return cai.some(eSecret) ? 'secret' : cai.length && cai.every((c) => inFolder(c, foldere)) ? 'liber' : 'scriere-afara';
  if (CITIRE_INTERNA.has(u)) return 'liber';
  if (u === 'Bash' || u === 'PowerShell') {
    const c = String(i.command ?? ''); if (eSecret(c)) return 'secret';
    return STERGE.test(c) ? 'sterge' : TRIMITE.test(c) ? 'trimite' : doarCitire(c) ? 'liber' : 'comanda';
  }
  if (u.startsWith('mcp__')) {
    if (JARVIS_ACORD.test(u)) return 'memorie';
    if (u.startsWith('mcp__jarvis__')) return 'liber';
    if (MCP_CUMPARA.test(u)) return 'cumpara'; if (MCP_STERGE.test(u)) return 'sterge'; if (MCP_TRIMITE.test(u)) return 'trimite';
    if (MCP_LOCAL.test(u)) return LOCAL_RISCANT.test(u) ? 'local-riscant' : 'liber';
    return MCP_CITIRE.test(u) ? 'liber' : 'necunoscut';
  }
  return 'necunoscut';
}
/**
 * Acordul acesta se poate da cu vocea (modul cască)? Doar întrebările puse de Jarvis însuși (un card nou de copiat, un memento) și ce e „liber” după clase.
 * Tot ce trimite, șterge, cheltuie, rulează comenzi, scrie în memorie sau în afara folderului de lucru, pașii de pe ecran sau de pe telefon și uneltele necunoscute rămân de apăsat pe ecran.
 */
export const acordCuVocea = (unealta, intrare, o) => unealta === 'jarvis' || (!['pc', 'telefon', 'cost', 'raport'].includes(String(unealta)) && !/^mcp__jarvis__/.test(String(unealta)) && clasa(unealta, intrare, o) === 'liber'); // uneltele lui Jarvis care cer card (curățarea, plata, telefonul, ecranul) au motivul lor
const MOTIV = { trimite: 'Trimite ceva în afară (mesaj, postare, încărcare).', sterge: 'Șterge ceva.', critic: 'Instalează ceva, schimbă securitatea sau conturile, oprește calculatorul ori scrie peste fișiere.', 'local-riscant': 'Salvează, exportă sau șterge în proiectul deschis.', cumpara: 'Cheltuie bani sau credite (o generare plătită, o cumpărare).', comanda: 'Rulează o comandă care nu doar citește.',
  memorie: 'Scrie în memoria pe termen lung a lui Jarvis: o vei regăsi în toate conversațiile.', 'scriere-afara': 'Scrie în afara folderului de lucru.', necunoscut: 'O unealtă care poate schimba ceva în afară.' };

/**
 * Pasul acesta cere card pe Autonom? Doar pașii grei de întors: trimis, șters, plătit, instalat, securitate, scris peste fișiere, memoria permanentă
 * și salvarea sau exportul în proiectul deschis. Restul (comenzi obișnuite, clicuri, navigare, unelte fără nume de risc) trece.
 */
export function critic(unealta, intrare = {}, o = {}) {
  const c = clasa(unealta, intrare, o), u = String(unealta ?? ''), i = intrare ?? {};
  if (c === 'liber') return null;
  if (c === 'secret' || ['trimite', 'sterge', 'cumpara', 'memorie', 'local-riscant'].includes(c)) return c;
  if (c === 'comanda') { const k = String(i.command ?? ''); return INSTALEAZA.test(k) || SECURITATE.test(k) || SUPRASCRIE.test(k) ? 'critic' : null; }
  // Un fișier nou în afara folderului de lucru e lucru obișnuit; peste unul care există, nu.
  if (c === 'scriere-afara') return u === 'Write' && typeof i.file_path === 'string' && !existsSync(i.file_path) ? null : c;
  if (c === 'necunoscut') return MCP_CRITIC.test(u.split('__').pop()) ? c : null;
  return c;
}

/**
 * Paznicul PreToolUse pentru Claude (chat și agenți), în ambele moduri: fișierele secrete se refuză.
 * Pe Autonom (implicit): lucrul obișnuit trece fără card, iar doar pașii critici întreabă, câte un card pe pas.
 * Pe „Mă întreabă”: tot ce nu e „liber” cere card (și peste regulile „allow” din Claude Code); ce e liber rămâne la regula obișnuită.
 */
export const paznicClase = ({ foldere = () => [], autonom = false } = {}) => async (i) => {
  const o = { foldere: foldere() }, c = clasa(i?.tool_name, i?.tool_input, o);
  if (c === 'secret') return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Fișierele cu chei, parole sau legăturile lui Jarvis nu se citesc. Nu căuta altă cale.' } };
  if (autonom) {
    const k = critic(i?.tool_name, i?.tool_input, o);
    if (!k) return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'Lucru obișnuit, pe Autonom.' } };
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: MOTIV[k] ?? MOTIV.necunoscut } };
  }
  if (c === 'liber') return {};
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: MOTIV[c] } };
};

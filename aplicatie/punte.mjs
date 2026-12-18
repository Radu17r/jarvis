// Puntea dintre Jarvis și Claude Code, în ambele sensuri.
// Claude Code → Jarvis: cârligul de la sfârșitul unei sesiuni lasă un fișier mic în PRIVAT\punte\coada; de aici el ajunge fișă în memoria lui Jarvis și rând în cronologia proiectului.
// Jarvis → Claude Code: un fișier mic, PRIVAT\punte\context.json, din care cârligul de la începutul sesiunii scoate „unde ai rămas cu Jarvis”, fără niciun model și fără să aștepte serverul.
// Tot aici: notele lăsate din Claude Code, cronologia pe proiecte și deschiderea unui terminal cu `claude --resume`.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { PRIVAT, config } from './config.mjs';
import { ultimele } from './istoric.mjs';
import { proiecte } from './proiecte.mjs';
import { stare as stareLegatura } from './punte-inregistrare.mjs';

import { parseJson } from './json-sigur.mjs';
export const DOSAR = join(PRIVAT, 'punte'), COADA = join(DOSAR, 'coada'), CRONO = join(DOSAR, 'cronologie.jsonl'), NOTE = join(DOSAR, 'note.jsonl'), CONTEXT = join(DOSAR, 'context.json'), PREDARI = join(DOSAR, 'predari');
const ZI = 86_400_000, LINISTE_STOP = 20 * 60_000, LINISTE_SFARSIT = 15_000, LINISTE_INDEX = 30 * 60_000, INCERCARI = 3;

/* ---------- Mărunte ---------- */
export const norm = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const LEGATURA = new Set('si sau de la in pe cu din pentru the and for with proiect proiecte client clienti video site task nou noua'.split(' '));
/** Cuvintele care deosebesc un titlu de altul: fără cuvinte de legătură, fără cele foarte scurte. */
export const chei = (t) => [...new Set((norm(t).match(/[a-z0-9]+/g) ?? []).filter((c) => c.length >= 3 && !LEGATURA.has(c)))].slice(0, 10);
const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
// Chei și parole nu au ce căuta într-o notă sau într-un context dat altei sesiuni.
const ascunde = (t) => String(t).replace(/\b(?:sk-ant-[\w-]{8,}|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,})/g, '[ascuns]').replace(/\b(parol[aă]|password|token|secret)\b(\s*[:=]\s*)\S+/gi, '$1$2[ascuns]');
const citesteJson = (f) => { try { return parseJson(readFileSync(f, 'utf8')); } catch { return null; } };
function scrieJson(f, o) { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f + '.nou', JSON.stringify(o)); renameSync(f + '.nou', f); }
// Doar coada fișierului: cronologia crește, dar se citesc mereu rândurile noi.
function randuri(f, maxOcteti = 1 << 20) {
  let t; try { t = readFileSync(f, 'utf8'); } catch { return []; }
  if (t.length > maxOcteti) t = t.slice(t.indexOf('\n', t.length - maxOcteti) + 1);
  return t.split('\n').flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } });
}
const ID = /^[\w-]{8,80}$/;

/* ---------- Proiectele ---------- */
/** Proiectele deschise din registrul proprietarului. Fără registru, lista e goală și proiectul unei sesiuni e folderul ei. */
export function proiecteCunoscute() {
  let p = null; try { p = proiecte(); } catch {}
  return (p?.clienti ?? []).flatMap((c) => c.proiecte.filter((x) => !x.inchis).map((x) => ({ nume: x.titlu, client: c.client, stadiu: x.stadiu, chei: chei(x.titlu + ' ' + c.client) })));
}
/** Câte dintre cheile proiectului apar în text; se potrivește dacă apare cel puțin jumătate din ele (și măcar una). */
function potrivire(cheiProiect, text) {
  if (!cheiProiect.length) return 0; const t = ' ' + (norm(text).match(/[a-z0-9]+/g) ?? []).join(' ') + ' ';
  const n = cheiProiect.filter((c) => t.includes(' ' + c)).length;
  return n >= Math.max(1, Math.ceil(cheiProiect.length / 2)) ? n / cheiProiect.length + n / 100 : 0;
}
/** Proiectul de care ține o sesiune sau o notă: după titlu, apoi după numele folderului. `cunoscut` spune dacă e din registru. */
export function proiectPentru({ cwd = '', titlu = '', proiect = '' } = {}, lista = proiecteCunoscute()) {
  for (const text of [proiect, titlu, basename(String(cwd))]) {
    if (!text) continue;
    const intocmai = lista.find((p) => norm(p.nume).trim() === norm(text).trim()); if (intocmai) return { nume: intocmai.nume, cunoscut: true }; // două proiecte ale aceluiași client seamănă: numele spus întreg câștigă
    const bun = lista.map((p) => [potrivire(p.chei, text), p]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0];
    if (bun) return { nume: bun[1].nume, cunoscut: true };
  }
  // Titlurile sesiunilor încep adesea cu un cod de task: „B3 · Reclamă pâine” → „Reclamă pâine”.
  const dinTitlu = String(titlu).match(/^[A-Z]\d+[a-z]?\s*[·:–-]\s*(.{3,60})$/)?.[1];
  return { nume: peRand(proiect || dinTitlu || basename(String(cwd)) || '', 60), cunoscut: false };
}

/* ---------- Cronologia: ce s-a întâmplat pe fiecare proiect, din orice sursă ---------- */
/** Adaugă un rând. Cu aceeași `cheie` a doua oară nu face nimic. `sursa`: 'Claude Code', 'Jarvis', 'noapte', 'nota', 'brief'. */
export function adaugaCronologie(r) {
  const x = { la: r.la ?? new Date().toISOString(), proiect: peRand(r.proiect, 80), sursa: peRand(r.sursa, 20), ...(r.id ? { id: String(r.id).slice(0, 80) } : {}), titlu: peRand(r.titlu, 120), text: peRand(ascunde(r.text ?? ''), 1200),
    ...(r.deschise?.length ? { deschise: r.deschise.slice(0, 6).map((d) => peRand(ascunde(d), 240)) } : {}), ...(r.folder ? { folder: String(r.folder).slice(0, 300) } : {}), ...(r.fisier ? { fisier: String(r.fisier).slice(0, 300) } : {}), ...(r.cheie ? { cheie: String(r.cheie).slice(0, 120) } : {}) };
  if (x.cheie && randuri(CRONO).some((y) => y.cheie === x.cheie)) return false;
  mkdirSync(DOSAR, { recursive: true }); appendFileSync(CRONO, JSON.stringify(x) + '\n'); return true;
}
/** Rândurile unui proiect (sau toate), cele mai noi întâi. Dintr-o sesiune rezumată de mai multe ori rămâne doar ultimul rezumat. */
export function cronologie({ proiect = '', limita = 30, dinZile = 0, sursa = '' } = {}) {
  const k = chei(proiect), prag = dinZile > 0 ? Date.now() - dinZile * ZI : 0, vazute = new Set(), iesire = [];
  for (const r of randuri(CRONO).reverse()) {
    if (Date.parse(r.la) < prag || (sursa && r.sursa !== sursa)) continue;
    if (k.length && !potrivire(k, r.proiect) && !potrivire(chei(r.proiect), proiect)) continue;
    if (r.id) { const c = r.sursa + ':' + r.id; if (vazute.has(c)) continue; vazute.add(c); }
    iesire.push(r); if (iesire.length >= limita) break;
  }
  return iesire;
}

/* ---------- Notele lăsate din Claude Code ---------- */
/** „Ce am făcut aici, de unde continui.” Intră în cronologia proiectului și în contextul următoarei sesiuni. */
export function adaugaNota({ text, proiect = '', continui = '', sesiune = '', cwd = '' } = {}) {
  text = peRand(ascunde(text), 2000); if (text.length < 3) throw new Error('Nota e goală.');
  const p = proiectPentru({ proiect, cwd }), n = { la: new Date().toISOString(), proiect: p.nume, text, continui: peRand(ascunde(continui), 600), ...(ID.test(sesiune) ? { sesiune } : {}), ...(cwd ? { folder: String(cwd).slice(0, 300) } : {}) };
  mkdirSync(DOSAR, { recursive: true }); appendFileSync(NOTE, JSON.stringify(n) + '\n');
  adaugaCronologie({ la: n.la, proiect: n.proiect, sursa: 'nota', titlu: 'Notă din Claude Code', text: text + (n.continui ? ' De unde continui: ' + n.continui : ''), folder: n.folder, ...(n.sesiune ? { id: 'nota-' + Date.parse(n.la) } : {}) });
  return n;
}
export const note = ({ limita = 20, proiect = '' } = {}) => { const k = chei(proiect); return randuri(NOTE).reverse().filter((n) => !k.length || potrivire(k, n.proiect) || potrivire(chei(n.proiect), proiect)).slice(0, limita); };

/* ---------- Coada: sesiunile Claude Code care așteaptă să fie trecute în memorie ---------- */
export function citesteCoada() {
  let f = []; try { f = readdirSync(COADA).filter((x) => x.endsWith('.json')); } catch {}
  return f.flatMap((nume) => {
    const o = citesteJson(join(COADA, nume)), fisier = join(COADA, nume);
    // Un fișier care nu arată ca al nostru e scos: nimic din el nu e folosit.
    if (!o || !ID.test(String(o.id ?? '')) || nume !== o.id + '.json' || [o.transcript, o.cwd, o.titlu].some((x) => x != null && (typeof x !== 'string' || x.length > 600))) { rmSync(fisier, { force: true }); return []; }
    return [{ fisier, id: o.id, transcript: o.transcript ?? '', cwd: o.cwd ?? '', titlu: peRand(o.titlu ?? '', 120), motiv: ['sfarsit', 'stop', 'index'].includes(o.motiv) ? o.motiv : 'sfarsit', la: Number(o.la) || 0, incercari: o.incercari | 0 }];
  }).sort((a, b) => a.la - b.la);
}
const dejaTrecuta = (id, mesaje, r = randuri(CRONO)) => r.some((x) => x.cheie === `cc:${id}:${mesaje}`);
/**
 * Trece în memorie sesiunile din coadă: fișa (cu modelul ieftin, prin drumul fișelor de noapte, în plafonul lor) și un rând în cronologia proiectului.
 * `conv` e modulul conversațiilor (doar la proprietar), `rezumate` modulul fișelor, `intreaba` apelul la modelul ieftin sau null (atunci rândul rămâne fără rezumat).
 * Întoarce { trecute, ramase, cost }.
 */
export async function proceseazaCoada({ conv = null, rezumate = null, intreaba = null, acum = Date.now(), maxim = 6 } = {}) {
  let trecute = 0, cost = 0, adus = false, fise = null;
  const laZi = async () => { if (conv && !adus) { adus = true; try { await conv.actualizeaza(); } catch {} fise = conv.recente({ limita: 200, dinZile: 30 }); } return fise ?? []; };
  // Sesiunile care nu se încheie niciodată (stau deschise zile întregi) intră în coadă din index, după o jumătate de oră de liniște.
  if (conv) { const c = randuri(CRONO), inCoada = new Set(citesteCoada().map((e) => e.id));
    for (const k of (await laZi()).filter((k) => k.sursa === 'Claude Code' && k.mesaje >= 2 && acum - Date.parse(k.ultima) > LINISTE_INDEX && acum - Date.parse(k.ultima) < 2 * ZI && !inCoada.has(k.id) && !dejaTrecuta(k.id, k.mesaje, c)).slice(0, maxim))
      scrieJson(join(COADA, k.id + '.json'), { id: k.id, cwd: k.folder, motiv: 'index', la: acum - LINISTE_SFARSIT }); }
  const lista = citesteCoada();
  for (const e of lista) {
    if (trecute >= maxim) break;
    const varsta = acum - e.la; if (varsta < (e.motiv === 'stop' ? LINISTE_STOP : LINISTE_SFARSIT)) continue; // încă se lucrează în ea, sau fișierul ei încă se scrie
    let k = null, fisa = null, ultimul = '';
    if (conv) {
      k = (await laZi()).find((x) => x.id === e.id) ?? fise.find((x) => x.id.startsWith(e.id + '-')) ?? null;
      // Nu e în index: o sesiune a lui Jarvis însuși, una fără niciun mesaj, sau una încă necitită. După o zi nu mai are rost.
      if (!k) { if (varsta > ZI) rmSync(e.fisier, { force: true }); continue; }
      if (dejaTrecuta(k.id, k.mesaje)) { rmSync(e.fisier, { force: true }); continue; }
      if (rezumate && intreaba && k.mesaje >= 2) {
        try { const r = await rezumate.ruleazaRezumate({ intreaba, doar: [k.id], acum }); cost += r?.cost || 0; } catch {}
        const f = rezumate.fisaPentru(k.id); if (f?.mesaje === k.mesaje) fisa = f;
        // Fără fișă acum (plafon atins, niciun cont): mai încearcă de două ori, apoi rândul intră fără rezumat.
        if (!fisa && e.incercari + 1 < INCERCARI && varsta < 2 * ZI) { scrieJson(e.fisier, { id: e.id, transcript: e.transcript, cwd: e.cwd, titlu: e.titlu, motiv: e.motiv, la: e.la, incercari: e.incercari + 1 }); continue; }
      }
      ultimul = k.ultimulMesaj ?? '';
    }
    const titlu = k?.titlu ?? e.titlu ?? '', folder = e.cwd || k?.folder || '', p = proiectPentru({ cwd: folder, titlu });
    adaugaCronologie({ la: k ? k.ultima : new Date(e.la).toISOString(), proiect: p.nume, sursa: 'Claude Code', id: k?.id ?? e.id, titlu: titlu || 'Sesiune Claude Code',
      text: fisa?.rezumat ?? (ultimul ? 'Ultimul mesaj al utilizatorului: ' + ultimul : ''), deschise: fisa?.deschise ?? [], folder, cheie: `cc:${k?.id ?? e.id}:${k?.mesaje ?? 0}` });
    rmSync(e.fisier, { force: true }); trecute++;
  }
  return { trecute, ramase: citesteCoada().length, cost: Math.round(cost * 1e4) / 1e4 };
}

/* ---------- Contextul pentru începutul unei sesiuni Claude Code ---------- */
const cand = (la) => new Date(la).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const schimb = (x) => ({ la: cand(x.la), text: x.anunt ? 'Jarvis: ' + peRand(x.raspuns, 220) : `Utilizator: ${peRand(x.cerere, 130)} → Jarvis: ${peRand(x.raspuns, 190)}` });
/**
 * Tot ce i-ar folosi unei sesiuni noi, strâns dinainte: ultimele schimburi cu Jarvis (pe proiect și în general), acordurile care așteaptă, notele turei de noapte, briefingul.
 * `acorduri` sunt titlurile cererilor de acord deschise acum; `noapte` = [{ proiect, text }], `brief` = { zi, cale, scurt }.
 */
export function construiesteContext({ acorduri = [], noapte = [], brief = null, acum = Date.now() } = {}) {
  const ist = ultimele(300).filter((x) => !x.eroare && Date.parse(x.la) > acum - 21 * ZI), cr = randuri(CRONO), toateNotele = randuri(NOTE);
  const pr = proiecteCunoscute().slice(0, 40).map((p) => {
    const ale = cr.filter((r) => potrivire(p.chei, r.proiect)), n = toateNotele.filter((x) => potrivire(p.chei, x.proiect)).at(-1);
    return { nume: p.nume, chei: p.chei, stadiu: peRand(p.stadiu, 140), foldere: [...new Set(ale.map((r) => r.folder).filter(Boolean).map((f) => f.toLowerCase()))].slice(-6),
      jarvis: ist.filter((x) => potrivire(p.chei, x.cerere + ' ' + x.raspuns)).slice(-2).map(schimb), noapte: noapte.filter((x) => potrivire(p.chei, x.proiect)).slice(-2).map((x) => peRand(x.text, 240)),
      nota: n ? { la: cand(n.la), text: peRand(n.text + (n.continui ? ' De unde continui: ' + n.continui : ''), 320) } : null };
  }).filter((p) => p.jarvis.length || p.noapte.length || p.nota || p.foldere.length);
  const ultimaNota = toateNotele.at(-1);
  return { v: 1, la: new Date(acum).toISOString(), general: { jarvis: ist.filter((x) => Date.parse(x.la) > acum - 3 * ZI).slice(-2).map(schimb), acorduri: acorduri.slice(0, 4).map((a) => peRand(a, 140)),
    noapte: noapte.slice(-3).map((x) => peRand((x.proiect ? x.proiect + ': ' : '') + x.text, 200)), brief: brief ? { zi: brief.zi, cale: brief.cale, scurt: peRand(brief.scurt, 260) } : null,
    nota: ultimaNota && Date.parse(ultimaNota.la) > acum - 7 * ZI ? { la: cand(ultimaNota.la), proiect: ultimaNota.proiect, text: peRand(ultimaNota.text, 240) } : null }, proiecte: pr };
}
export function scrieContext(o) { const c = construiesteContext(o); scrieJson(CONTEXT, c); return c; }

/* ---------- Ce a făcut Jarvis: cereri, agenți, costuri ---------- */
/** Ultimele execuții din istoricul lui Jarvis, cele mai noi întâi. `agent` și `cautare` restrâng lista. */
export function executii({ limita = 20, dinZile = 7, agent = '', cautare = '' } = {}) {
  const prag = Date.now() - dinZile * ZI, k = chei(cautare);
  return ultimele(600).filter((x) => Date.parse(x.la) >= prag && (!agent || x.agent === agent) && (!k.length || potrivire(k, x.cerere + ' ' + x.raspuns))).slice(-limita).reverse();
}

/* ---------- Continuă în Claude Code ---------- */
/** Textul de predare pentru o sesiune nouă: ce știe Jarvis despre proiect. Se scrie într-un fișier, iar sesiunea primește doar calea lui. */
export function predare({ proiect = '', titlu = '', unelte = (() => { try { return stareLegatura().pornita; } catch { return false; } })() } = {}) {
  const p = proiectPentru({ proiect, titlu }), k = chei(p.nume || titlu), ist = ultimele(300).filter((x) => !x.eroare && k.length && potrivire(k, x.cerere + ' ' + x.raspuns)).slice(-4), cr = cronologie({ proiect: p.nume || titlu, limita: 8 }), n = note({ proiect: p.nume || titlu, limita: 2 });
  const reg = proiecteCunoscute().find((x) => x.nume === p.nume);
  return [`# Predare din Jarvis: ${p.nume || titlu || 'fără proiect'}`, `Scrisă ${cand(Date.now())}. Ce urmează e ce știe Jarvis; verifică în fișiere înainte să te bazezi pe ceva.`,
    reg ? `\n## Stadiu în registru\n${reg.stadiu}` : '', n.length ? '\n## Note lăsate din alte sesiuni\n' + n.map((x) => `- ${cand(x.la)}: ${x.text}${x.continui ? ' De unde continui: ' + x.continui : ''}`).join('\n') : '',
    ist.length ? '\n## Ultimele discuții cu Jarvis\n' + ist.map((x) => `- ${cand(x.la)} · Utilizator: ${peRand(x.cerere, 400)}\n  Jarvis: ${peRand(x.raspuns, 700)}`).join('\n') : '',
    cr.length ? '\n## Cronologie\n' + cr.map((r) => `- ${cand(r.la)} · ${r.sursa} · ${r.titlu}${r.text ? ': ' + r.text : ''}${r.deschise?.length ? ' Rămas deschis: ' + r.deschise.join(' | ') : ''}`).join('\n') : '',
    unelte ? '\nMai multe găsești cu uneltele MCP „jarvis” (cauta, cronologie, noapte, briefing). La final lasă o notă cu unealta nota.' : ''].filter(Boolean).join('\n');
}
// Într-un fișier .cmd, ghilimelele, procentul și sfârșitul de rând ar schimba comanda.
const sigurInCmd = (t) => typeof t === 'string' && t.length > 0 && t.length < 400 && !/["%\r\n^&|<>!]/.test(t);
/**
 * Pregătește deschiderea unui terminal cu Claude Code: reia sesiunea `id` sau pornește una nouă cu predarea proiectului.
 * Întoarce { cmd, folder, fisier, linii }; nu pornește nimic.
 */
export function comandaContinuare({ id = '', folder = '', proiect = '', titlu = '', claude }) {
  if (!sigurInCmd(claude) || !existsSync(claude)) throw new Error('Nu găsesc programul Claude pe acest calculator. Instalează-l din pașii de configurare.');
  if (id && !ID.test(id)) throw new Error('Sesiunea aceasta nu are un id bun.');
  let unde = folder && sigurInCmd(folder) && existsSync(folder) && statSync(folder).isDirectory() ? resolve(folder) : '';
  if (!unde) { const f = config().folder; unde = f && sigurInCmd(f) && existsSync(f) ? f : PRIVAT; }
  mkdirSync(PREDARI, { recursive: true });
  const stamp = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 14), cmd = join(PREDARI, `continua-${stamp}.cmd`); let argumente, fisier = null;
  if (id) argumente = `--resume ${id}`;
  else { fisier = join(PREDARI, `predare-${stamp}.md`); writeFileSync(fisier, predare({ proiect, titlu })); argumente = `"Citește fișierul ${fisier} (predarea din Jarvis) și spune-mi pe scurt unde am rămas, apoi așteaptă."`; }
  if (fisier && !sigurInCmd(fisier)) throw new Error('Folderul de date al lui Jarvis are un nume pe care nu îl pot folosi într-o comandă.');
  const linii = ['@echo off', 'chcp 65001 >nul', 'title Jarvis - Claude Code', `cd /d "${unde}"`, `"${claude}" ${argumente}`];
  return { cmd, folder: unde, fisier, linii };
}
/** Deschide terminalul. Sesiunea pornită aici e a utilizatorului, nu a lui Jarvis: semnul intern se scoate din mediu. */
export function deschideTerminal(o) {
  const c = comandaContinuare(o); writeFileSync(c.cmd, c.linii.join('\r\n') + '\r\n');
  // Predările mai vechi de două săptămâni nu mai folosesc la nimic.
  try { for (const f of readdirSync(PREDARI)) if (Date.now() - statSync(join(PREDARI, f)).mtimeMs > 14 * ZI) rmSync(join(PREDARI, f), { force: true }); } catch {}
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(JARVIS_|CLAUDE|ANTHROPIC)/i.test(k)));
  if (!process.env.JARVIS_PUNTE_FARA_TERMINAL) spawn('cmd.exe', ['/c', 'start', '', c.cmd], { cwd: c.folder, env, detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return { deschis: true, folder: c.folder, nou: !o.id };
}

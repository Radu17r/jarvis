// Lipiciul dintre server și cele trei lucruri noi: legătura cu Claude Code, tura de noapte și briefingul de dimineață.
// Serverul primește de aici un singur obiect: `cere(ce, date, dePe)` pentru pagină și telefon, plus ceasurile pornite.
import { readFileSync } from 'node:fs';
import { agent } from './agenti.mjs';
import * as B from './brief.mjs';
import { PRIVAT, cheia, config } from './config.mjs';
import { exe, incarca, instalat, mediuCurat } from './motoare.mjs';
import * as N from './noapte.mjs';
import * as P from './punte.mjs';
import * as I from './punte-inregistrare.mjs';
import { gustPentruPropuneri, sectiuniBrief } from './evidenta-server.mjs';
import { prognoza } from './unelte.mjs';
import { adaugaInCoada } from './transcriere.mjs';
import { setariAtelier } from './atelier-setari.mjs';
import { ps } from './config.mjs';

// Sesiunile pe care le pornește Jarvis însuși (motorul moștenește mediul) nu primesc context de la el și nu intră în coada lui.
process.env.JARVIS_SESIUNE = '1';

/**
 * `d`: { conv, fise, intreaba, stare, anunta, sesiune, proiecte, noteazaApi, setari, semnaleaza }, toate de la server.
 * `ceasuri: false` la teste: nimic nu pornește singur.
 */
export function creeazaPunte(d, { ceasuri = true } = {}) {
  const proprietar = () => !!config().personal, claude = () => (instalat('claude') ? I.ruleazaClaude(exe('claude')) : null);
  const jurnal = (e) => console.error(e);
  const titluri = () => { try { return (d.proiecte()?.clienti ?? []).flatMap((c) => c.proiecte.filter((p) => !p.inchis).map((p) => `${p.titlu} (${c.client}): ${p.stadiu}`)); } catch { return []; } };
  const laTine = () => { try { return (d.proiecte()?.laTine ?? []).map((t) => `${t.cod} ${t.task}: ${t.stadiu}`); } catch { return []; } };
  const acorduri = () => { try { return d.sesiune().lucrari.flatMap((l) => (l.acorduri ?? []).map((q) => q.titlu)); } catch { return []; } };
  const intreaba = (o) => d.intreaba(o);

  /* ---------- Contextul pentru Claude Code și coada sesiunilor încheiate ---------- */
  const legaturaDorita = () => { const s = I.stare(); return s.ales === 'pornit' || (s.ales === null && proprietar()) || s.pornita; };
  function improspateaza() {
    try {
      const q = N.rezultate(), b = B.ultimulBrief();
      P.scrieContext({ acorduri: acorduri(), noapte: (q?.taskuri ?? []).filter((t) => t.stare === 'gata').map((t) => ({ proiect: t.proiect, text: `${t.ce}: ${t.rezumat} (${t.fisier})` })), brief: b?.cale ? { zi: b.zi, cale: b.cale, scurt: b.scurt } : null });
    } catch (e) { jurnal(e); }
  }
  let trece = null;
  const treceCoada = () => (trece ??= P.proceseazaCoada({ conv: d.conv, rezumate: d.fise, intreaba: d.fise && d.setari().memorie.rezumate ? intreaba : null }).catch((e) => { jurnal(e); return null; }).finally(() => { trece = null; }));

  /* ---------- Tura de noapte ---------- */
  const cont = async () => { const s = await d.stare(); return { claude: config().motor === 'claude' && instalat('claude'), abonament: !!s.abonament, api: !!s.api && s.creditApi > 0 }; };
  const motorPentru = async (portofel) => { if (!instalat('claude')) return null; return { query: (await incarca('claude')).query, exe: exe('claude'), env: { ...mediuCurat(), ...(portofel === 'api' ? { ANTHROPIC_API_KEY: await cheia('claude') } : {}) } }; };
  const depsTura = { motorPentru, cont, masoara: N.masoara, foldere: () => config().personal?.foldere ?? [config().folder].filter(Boolean), noteazaApi: d.noteazaApi,
    // Analiza de material pune clipurile cu sunet în coada de transcriere a Atelierului, „noaptea”, cu rezultatele în folderul de lucru, nu lângă clipuri.
    transcrie: (cale) => { const s = setariAtelier().transcriere; return adaugaInCoada(cale, { cand: 'noaptea', limba: s.limba, traducere: s.traducere, langa: false }).length; } };
  const datePropuneri = () => {
    let conversatii = [], taskuri = '';
    try { conversatii = (d.conv?.recente({ limita: 12, dinZile: 7 }) ?? []).map((c) => `${c.titlu}${c.ultimulMesaj ? ': ' + c.ultimulMesaj : ''}`); } catch {}
    try { const f = config().personal?.taskuri; if (f) taskuri = readFileSync(f, 'utf8').slice(0, 3000); } catch {}
    return { proiecte: titluri(), laTine: laTine(), conversatii, note: P.note({ limita: 6 }).map((n) => `${n.proiect}: ${n.text}`), taskuri, gust: (() => { try { return gustPentruPropuneri(); } catch { return []; } })() };
  };
  const propuneri = async () => ({ intreaba: (await cont()).claude ? intreaba : null, date: datePropuneri() });
  const laPropuneri = (noi, s) => { const singure = noi.filter((t) => N.ruleazaSingur(t, s) && !t.interzis).length; d.anunta(`Am ${noi.length === 1 ? 'o propunere' : noi.length + ' propuneri'} pentru tura de noapte (${s.deLa}–${s.panaLa}). ${singure ? (singure === noi.length ? 'Rulează singure' : `${singure} rulează singure`) + ', dacă nu le scoți.' : 'Niciuna nu rulează până nu o bifezi.'} Le vezi la Noaptea.`, { panou: 'noapte' }); };

  /* ---------- Briefingul ---------- */
  // Mailurile intră doar dacă agentul Gmail al proprietarului e pornit. Sesiunea are voie doar să caute și să citească: orice altă unealtă e refuzată.
  const CITIT_MAIL = /^(ToolSearch|Read|mcp__.*__(search_threads|get_thread|get_message|list_labels|list_drafts|get_draft))$/;
  async function mailuri() {
    const a = agent('gmail'); if (!a || a.oprit || a.prompt || !(await cont()).abonament) return null;
    const { query } = await incarca('claude'), opreste = new AbortController(), ceas = setTimeout(() => opreste.abort(), 120_000);
    const paznic = async (i) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...(CITIT_MAIL.test(i.tool_name) ? { permissionDecision: 'allow' } : { permissionDecision: 'deny', permissionDecisionReason: 'Pentru briefing doar citești mailurile.' }) } });
    try {
      let r = null;
      for await (const m of query({ prompt: 'Pentru briefingul de dimineață: caută mailurile primite în ultimele 24 de ore și spune în cel mult 5 rânduri care cer un răspuns sau o decizie (de la cine, despre ce). Dacă nu e nimic important, spune asta într-un rând. Doar citești: nu răspunzi, nu marchezi, nu ștergi nimic.',
        options: { model: 'claude-haiku-5-5', effort: 'low', env: { ...mediuCurat(), ENABLE_TOOL_SEARCH: 'true' }, pathToClaudeCodeExecutable: exe('claude'), cwd: PRIVAT, persistSession: false, settingSources: ['user'], agent: 'jarvis-gmail', title: 'Jarvis', maxTurns: 10, permissionMode: 'default',
          canUseTool: async (u, intrare) => (CITIT_MAIL.test(u) ? { behavior: 'allow', updatedInput: intrare } : { behavior: 'deny', message: 'Pentru briefing doar citești mailurile.' }), hooks: { PreToolUse: [{ hooks: [paznic] }] }, abortController: opreste } })) if (m.type === 'result' && m.subtype === 'success' && !m.is_error) r = String(m.result ?? '').trim();
      return r || null;
    } catch { return null; } finally { clearTimeout(ceas); }
  }
  const depsBrief = { stare: d.stare, intreaba, proiecte: titluri, laTine, acorduri, vreme: (loc) => prognoza(loc, 1), mailuri, sectiuni: async () => [...sectiuniBrief(), ...(await import('./teren-server.mjs').then((m) => m.sectiuniTeren(), () => []))] };
  const pentruEcran = (b) => (b ? { zi: b.zi, la: b.la, scurt: b.scurt, text: b.text, cale: b.cale } : null);

  /* ---------- Ce cere pagina ---------- */
  const paginaNoapte = async (dePe) => {
    const s = N.setariNoapte(), q = N.coada(Date.now(), s), pc = dePe === 'calculator';
    return { tip: 'punte', pePC: pc, proprietar: proprietar(), noapte: { setari: pc ? s : { ...s, dosar: '' }, dosar: pc ? N.dosarIesire(s) : '', zi: q.zi, propusLa: q.propusLa, taskuri: q.taskuri.map((t) => ({ ...t, singur: N.ruleazaSingur(t, s) && !t.interzis, ...(pc ? {} : { fisier: t.fisier ? '(pe calculator)' : undefined, dosar: t.dosar ? '(pe calculator)' : undefined }) })), tura: N.stareTura(), jurnal: N.jurnal({ limita: 25 }), trecut: (() => { const r = N.rezultate(); return r && r.zi !== q.zi ? { zi: r.zi, taskuri: r.taskuri } : null; })() },
      brief: pentruEcran(B.ultimulBrief()), ...(pc ? { legatura: I.stare() } : {}) };
  };
  const doarPC = (dePe) => { if (dePe !== 'calculator') throw new Error('Asta se face doar de pe calculator.'); };
  /** Toate cererile paginii Noaptea și ale butoanelor „Continuă în Claude Code”. Aruncă erori cu mesaj pentru utilizator. */
  async function cere(ce, date = {}, dePe = 'calculator') {
    date = date && typeof date === 'object' ? date : {};
    if (ce === 'stare') return paginaNoapte(dePe);
    if (ce === 'setari-jarvis') { if (!d.setariJarvis) throw new Error('Setările nu se pot schimba de aici.'); return d.setariJarvis(date); }
    if (ce === 'noapte-adauga') { if (date.dosar) doarPC(dePe); N.adaugaTask({ ce: date.ce, dece: date.dece, rezultat: date.rezultat, proiect: date.proiect, ...(date.dosar ? { dosar: date.dosar } : {}) }, { sursa: 'tu' }); return paginaNoapte(dePe); }
    // Analiza materialului: dosarul se alege pe calculator; lucrarea rulează la noapte, fără model.
    if (ce === 'noapte-material') {
      doarPC(dePe);
      const f = date.dosar ? String(date.dosar) : await ps(`Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d = New-Object Windows.Forms.FolderBrowserDialog; $d.Description = 'Alege dosarul cu material de analizat la noapte'; if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath }`, '', 600_000).then((x) => String(x ?? '').trim(), () => '');
      if (f) N.adaugaTask({ dosar: f }, { sursa: 'tu' }); return paginaNoapte(dePe);
    }
    if (ce === 'noapte-schimba') { N.schimbaTask(date.id, { ...(date.ales !== undefined ? { ales: date.ales } : {}), ...(date.ce !== undefined ? { ce: date.ce } : {}), ...(date.model !== undefined ? { model: date.model } : {}) }); return paginaNoapte(dePe); }
    if (ce === 'noapte-scoate') { N.scoateTask(date.id); return paginaNoapte(dePe); }
    // De pe telefon răspunsul trebuie să vină repede: ce durează (modelul) pornește aici și se anunță când e gata.
    if (ce === 'noapte-propune') { const p = (async () => N.propune({ ...(await propuneri()), fortat: true }))(); if (dePe === 'calculator') await p; else p.then((noi) => { if (noi.length) laPropuneri(noi, N.setariNoapte()); }, jurnal); return paginaNoapte(dePe); }
    if (ce === 'noapte-setari') { N.puneSetariNoapte(date.pune, dePe); return paginaNoapte(dePe); }
    if (ce === 'brief') {
      const u = B.ultimulBrief(), areAzi = u?.zi === N.ziua(Date.now()) && date.proaspat !== true;
      if (dePe !== 'calculator' && !areAzi) { B.briefAzi(depsBrief, { proaspat: true }).then((b) => { improspateaza(); d.anunta('Briefingul e gata. ' + b.scurt, { panou: 'brief' }); }, jurnal); return { tip: 'punte', brief: pentruEcran(u), inLucru: true }; }
      const b = await B.briefAzi(depsBrief, { proaspat: date.proaspat === true }); improspateaza(); return { tip: 'punte', brief: pentruEcran(b) };
    }
    if (ce === 'legatura') {
      doarPC(dePe);
      // Din surse, comenzile ar arăta spre folderul de lucru al cuiva, nu spre Jarvis cel instalat.
      if (date.pornit === true && !I.eInstalat() && !process.env.JARVIS_PUNTE_DEV) throw new Error('Legătura se pornește din Jarvis cel instalat, nu din surse.');
      if (date.pornit === true) { await I.porneste({ claude: claude() }); improspateaza(); } else await I.opreste({ claude: claude() });
      return paginaNoapte(dePe);
    }
    if (ce === 'continua') { doarPC(dePe); if (!instalat('claude')) throw new Error('Nu găsesc programul Claude pe acest calculator.'); return { tip: 'punte', ...P.deschideTerminal({ id: String(date.id ?? ''), folder: String(date.folder ?? ''), proiect: String(date.proiect ?? '').slice(0, 120), titlu: String(date.titlu ?? '').slice(0, 160), claude: exe('claude') }) }; }
    throw new Error('Cerere necunoscută.');
  }

  let tura = null;
  if (ceasuri) {
    // La pornire: legătura se pune la loc dacă lipsește (la proprietar e pornită din oficiu), apoi contextul și coada, din două în două minute.
    setTimeout(async () => { const r = await I.laPornire({ proprietar: proprietar(), claude: claude(), fortat: !!process.env.JARVIS_PUNTE_DEV }); if (r.facut) console.log('Legătura cu Claude Code: pornită.'); else if (r.eroare) console.error('Legătura cu Claude Code: ' + r.eroare); improspateaza(); }, 6000).unref();
    setInterval(() => { if (!legaturaDorita()) return; improspateaza(); treceCoada(); }, 120_000).unref();
    tura = N.porneste({ ...depsTura, propuneri, laPropuneri, jurnal });
    B.porneste({ ...depsBrief, anunta: (t, extra) => { improspateaza(); d.anunta(t, extra); }, jurnal });
  }
  return { cere, legatura: () => I.stare(), improspateaza, treceCoada, depsTura, depsBrief, propuneri, tura };
}

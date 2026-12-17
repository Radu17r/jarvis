// Pagina Agenți: cine sunt agenții, ce au lucrat azi și cât a costat, ce au învățat și care sunt opriți.
// Starea vie (cine lucrează chiar acum) nu stă aici: ecranele o află din evenimentele conversației comune.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { agenti } from './agenti.mjs';
import { config, puneAgentiOpriti } from './config.mjs';
import { ultimele } from './istoric.mjs';

const scurt = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const ziua = (d) => new Date(d).toLocaleDateString('sv-SE');

/** Lista pentru graf. Costul e doar ce s-a plătit din cheia API; lucrul pe abonament nu are preț pe cerere. */
export function grafAgenti() {
  const azi = ziua(Date.now()), pe = new Map(), ia = (id) => pe.get(id) ?? pe.set(id, { cost: 0, cereri: 0, ultima: null }).get(id);
  for (const x of ultimele(3000)) {
    if (x.anunt) continue; // anunțurile lui Jarvis nu sunt cereri
    const a = ia(x.agent ?? ''); a.ultima = { la: x.la, cerere: scurt(x.cerere, 90), eroare: !!x.eroare };
    if (ziua(x.la) === azi) { a.cost += Number(x.cost) || 0; a.cereri++; }
  }
  const nod = (id) => { const a = pe.get(id) ?? { cost: 0, cereri: 0, ultima: null }; return { costAzi: Math.round(a.cost * 1e4) / 1e4, cereriAzi: a.cereri, ultima: a.ultima }; };
  return { tip: 'agenti', memorii: !!config().personal, main: nod(''), agenti: agenti().map(({ id, nume, val, oprit, descriere }) => ({ id, nume, val: val === 2 ? 2 : 1, oprit: !!oprit, descriere: descriere ?? '', ...nod(id) })) };
}

/** Ce a lucrat un agent în ultima vreme și, doar la proprietar, ce și-a notat în memoria lui (numai citire). `id` gol înseamnă Jarvis însuși. */
export function detaliiAgent(id) {
  id = String(id ?? ''); const a = id ? agenti().find((x) => x.id === id) : { id: '', nume: 'Jarvis' };
  if (!a) throw new Error('Nu cunosc agentul acesta.');
  const lucrari = ultimele(3000).filter((x) => !x.anunt && (x.agent ?? '') === id).slice(-12).reverse().map((x) => ({ la: x.la, cerere: scurt(x.cerere, 300), raspuns: scurt(x.raspuns, 500), eroare: !!x.eroare, model: x.model ?? '', cost: Number(x.cost) || 0 }));
  let memorie = null, memorieLa = null;
  if (config().personal) {
    const f = id ? join(process.env.JARVIS_MEMORII_AGENTI || join(homedir(), '.claude', 'agent-memory'), `jarvis-${id.replace(/[^\w-]/g, '')}`, 'MEMORY.md') // variabila e pentru teste
       : join(process.env.JARVIS_DATE || join(homedir(), '.jarvis'), 'memorie.md');
    if (existsSync(f)) { memorie = readFileSync(f, 'utf8').slice(0, 30_000); memorieLa = statSync(f).mtime.toISOString(); } else memorie = '';
  }
  return { tip: 'agent', id, nume: a.nume, val: a.val === 2 ? 2 : 1, oprit: !!a.oprit, lucrari, memorie, memorieLa };
}

/** Pornește sau oprește un agent. Întoarce noua stare; cei încă neconectați nu au ce opri. */
export function comutaAgent(id, pornit) {
  const a = agenti().find((x) => x.id === id); if (!a) throw new Error('Nu cunosc agentul acesta.');
  if (a.val === 2) throw new Error(`${a.nume} nu e conectat încă.`);
  const opriti = new Set(agenti().filter((x) => x.oprit).map((x) => x.id)); if (pornit === true) opriti.delete(id); else opriti.add(id);
  puneAgentiOpriti([...opriti]); return { id, oprit: opriti.has(id) };
}

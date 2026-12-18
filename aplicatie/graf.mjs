// Pagina Agenți: cine sunt agenții, ce au lucrat azi și cât a costat, ce au învățat și care sunt opriți.
// Starea vie (cine lucrează chiar acum) nu stă aici: ecranele o află din evenimentele conversației comune.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { agenti } from './agenti.mjs';
import { config, puneAgentiOpriti, salveazaEchipa } from './config.mjs';
import { puneSetari, setari } from './setari.mjs';
import { MODULE, pornit } from './web/module.mjs';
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
  const l = agenti(), propriu = new Map(l.map((a) => [a.id, nod(a.id)]));
  // Costul și cererile urcă la părinți: un grup arată cât au costat azi toți ai lui.
  const total = (id) => { const p = propriu.get(id); return l.filter((x) => x.parinte === id).reduce((s, x) => { const c = total(x.id); return { cost: s.cost + c.cost, cereri: s.cereri + c.cereri }; }, { cost: p.costAzi, cereri: p.cereriAzi }); };
  return { tip: 'agenti', memorii: !!config().personal, main: nod(''), agenti: l.map(({ id, nume, val, oprit, descriere, parinte, fel, copii, modul, nucleu, chei }) => { const t = total(id); return { id, nume, val: val === 2 ? 2 : 1, oprit: !!oprit, descriere: descriere ?? '', parinte: parinte ?? null, fel: fel ?? 'agent', copii: copii ?? 0, ...(modul ? { modul, nucleu: !!nucleu } : {}), chei: (chei ?? []).slice(0, 12), ...propriu.get(id), costTotal: Math.round(t.cost * 1e4) / 1e4, cereriTotal: t.cereri }; }) };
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
  const opriti = new Set(config().agentiOpriti ?? []); if (pornit === true) opriti.delete(id); else opriti.add(id); // doar alegerile omului; copiii se opresc singuri, în cascadă
  puneAgentiOpriti([...opriti]); return { id, oprit: opriti.has(id) || !!agenti().find((x) => x.id === id)?.oprit };
}

/* ---------- Echipa: sub-agenți noi, scoși din echipă, angajați din catalog ---------- */
const slugId = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
/** `ce`: adauga (un sub-agent sub `parinte`), scoate (din echipă; datele rămân), reia (îl aduce înapoi), angajeaza / concediaza (`modul`, un agent din catalog), catalog. */
export function schimbaEchipa(ce, date = {}) {
  const c = config(), adaugati = [...(c.agentiAdaugati ?? [])], scosi = new Set(c.agentiScosi ?? []);
  if (ce === 'catalog') return { tip: 'echipa', catalog: catalog() };
  if (ce === 'adauga') {
    const nume = String(date.nume ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (!nume) throw new Error('Scrie numele sub-agentului.');
    const p = agenti().find((x) => x.id === date.parinte); if (!p) throw new Error('Nu găsesc agentul de deasupra.');
    if (p.fel === 'functie') throw new Error('Sub acest agent nu se pot pune alți agenți.');
    const id = (p.id + '-' + slugId(nume)).slice(0, 80); if (agenti().some((x) => x.id === id)) throw new Error(`Există deja „${nume}” sub „${p.nume}”.`);
    const descriere = String(date.descriere ?? '').trim().slice(0, 200), chei = String(date.chei ?? '').split(',').map((x) => slugId(x).replace(/-/g, ' ')).filter((x) => x.length > 1).slice(0, 12);
    adaugati.push({ id, nume, descriere, chei: chei.length ? chei : [slugId(nume).replace(/-/g, ' ')], fel: 'rol', parinte: p.id, val: 1, rol: `Ești sub-agentul ${nume}${descriere ? ': ' + descriere : ''}.` });
    salveazaEchipa({ agentiAdaugati: adaugati }); return { tip: 'echipa', adaugat: { id, nume, parinte: p.nume }, ...grafAgenti() };
  }
  if (ce === 'scoate') {
    const a = agenti().find((x) => x.id === date.id); if (!a) throw new Error('Nu cunosc agentul acesta.');
    if (a.fel === 'functie') { if (a.nucleu) throw new Error(`${a.nume} face parte din Jarvis și nu se scoate.`); const st = setari().module, legati = MODULE.filter((m) => (m.depinde ?? []).includes(a.modul) && pornit(m.id, st)); puneSetari({ module: { [a.modul]: false, ...Object.fromEntries(legati.map((m) => [m.id, false])) } }); return { tip: 'echipa', scos: { id: a.id, nume: a.nume, cuEi: legati.map((m) => m.id) }, ...grafAgenti() }; }
    const i = adaugati.findIndex((x) => x.id === a.id); if (i >= 0) adaugati.splice(i, 1); else scosi.add(a.id);
    salveazaEchipa({ agentiAdaugati: adaugati, agentiScosi: [...scosi] }); return { tip: 'echipa', scos: { id: a.id, nume: a.nume }, ...grafAgenti() };
  }
  if (ce === 'reia') { scosi.delete(String(date.id ?? '')); salveazaEchipa({ agentiScosi: [...scosi] }); return { tip: 'echipa', ...grafAgenti() }; }
  if (ce === 'angajeaza' || ce === 'concediaza') {
    const m = MODULE.find((x) => x.id === date.modul && !x.setare && !x.nucleu); if (!m) throw new Error('Nu cunosc agentul acesta.');
    puneSetari({ module: { [m.id]: ce === 'angajeaza', ...(ce === 'angajeaza' ? Object.fromEntries((m.depinde ?? []).map((d) => [d, true])) : {}) } });
    return { tip: 'echipa', ...grafAgenti() };
  }
  throw new Error('Nu știu ce să fac cu echipa.');
}
/** Agenții pe care îi poți angaja: cei din catalog încă neangajați și cei scoși din echipă. */
// Semnele din conversații că un agent ar prinde bine: cuvinte de zi cu zi spuse de cel puțin două ori în ultimele 300 de cereri.
// Jarvis doar propune (cu Da sau Nu în catalog); nu angajează singur.
const SEMNE = {
  ore: ['cronometru', 'ore lucrate', 'cate ore', 'pe ora'], clienti: ['client', 'factur', 'ofert'], retete: ['rutina', 'de fiecare data', 'in fiecare zi'],
  noapte: ['la noapte', 'peste noapte', 'cat dorm'], gust: ['prefer', 'imi place', 'nu-mi place'], dictare: ['dictez', 'dictare'], card: ['cardul', 'copiaza pozele'],
  randari: ['randare', 'videoclipul e gata', 'export video'], note: ['noteaza', 'notita'], filmare: ['bagaj', 'ce iau cu mine', 'spatiu pe disc'],
  atelier: ['subtitr', 'transcri', 'alege pozele'], aerliber: ['drumeti', 'pescuit', 'bicicleta', 'munte', 'vant'], jurnal: ['am fost la', 'iesirea de'], casca: ['casti'],
};
const fara = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function propuneri(lista = null) {
  let cereri = lista; if (!cereri) { try { cereri = ultimele(300).map((x) => x.cerere); } catch { cereri = []; } }
  const texte = cereri.map(fara), st = setari().module;
  return Object.entries(SEMNE).filter(([id]) => MODULE.some((m) => m.id === id) && !pornit(id, st)).filter(([, c]) => texte.filter((t) => c.some((w) => t.includes(w))).length >= 2).map(([id]) => id);
}
export function catalog() {
  const st = setari().module, scosi = config().agentiScosi ?? [], toti = new Map(agenti().map((a) => [a.id, a])), propuse = new Set(propuneri());
  return { propuse: [...propuse], liberi: MODULE.filter((m) => !m.setare && !m.nucleu && !pornit(m.id, st)).map((m) => ({ modul: m.id, cost: m.cost ?? 'gratuit', depinde: m.depinde ?? [], cere: m.cere ?? [], propus: propuse.has(m.id) })).sort((a, b) => b.propus - a.propus), scosi: scosi.map((id) => ({ id, nume: toti.get(id)?.nume ?? id })) };
}

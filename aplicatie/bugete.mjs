// Bugetul pe proiect și pe client pentru cheltuiala cu AI: un buget lunar pe proiect, ce s-a dus din creditul plătit (din contoarele lui Jarvis, costuri.mjs)
// și costurile din afară trecute de mână (credite la un serviciu de generare, o placă video închiriată). Avertizare la 80%, totaluri pe client.
// Totul în dolari, ca și creditul plătit. Datele stau în bugete.json, în folderul de date al lui Jarvis; nimic nu pleacă de pe calculator.
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';
import { citesteData, proiecteleClientilor, simplu, ziua } from './clienti.mjs';
import { proiecte } from './proiecte.mjs';

import { parseJson } from './json-sigur.mjs';
export const FISIER = join(PRIVAT, 'bugete.json');
export const PRAG = 80; // la cât la sută din buget vine avertizarea
const rotunjit = (n) => Math.round(n * 1e4) / 1e4;
/** „$8.40”, „$0.0042”. */
export const dolari = (n) => '$' + (n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2));
const scurt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function citeste() {
  let d = null;
  if (existsSync(FISIER)) { try { d = parseJson(readFileSync(FISIER, 'utf8')); } catch { try { copyFileSync(FISIER, join(PRIVAT, 'bugete.stricat.json')); } catch { /* rămâne cum e */ } } }
  return { v: 1, bugete: d?.bugete && typeof d.bugete === 'object' ? d.bugete : {}, externe: Array.isArray(d?.externe) ? d.externe : [], anuntate: d?.anuntate && typeof d.anuntate === 'object' ? d.anuntate : {} };
}
function scrie(d) { mkdirSync(PRIVAT, { recursive: true }); writeFileSync(FISIER + '.nou', JSON.stringify(d, null, 1)); renameSync(FISIER + '.nou', FISIER); return d; }

/** O sumă în dolari, cum o scrie omul: „12,5”, „$40”, „12.50 USD”. Null dacă nu e un număr. */
export function citesteDolari(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? rotunjit(v) : null;
  const t = String(v ?? '').replace(/\$|usd|dolari/gi, '').replace(/\s+/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? rotunjit(Number(t)) : null;
}

/** Proiectele cunoscute, cu clientul lor: din Clienți, din registrul de proiecte și din bugetele puse. Pentru legat o cheltuială de client. */
export function registru(d = citeste()) {
  const r = new Map(), pune = (titlu, client) => { const k = simplu(titlu); if (k && (!r.has(k) || (!r.get(k).client && client))) r.set(k, { titlu, client: client ?? '' }); };
  for (const b of Object.values(d.bugete)) pune(b.nume, b.client);
  try { for (const p of proiecteleClientilor()) pune(p.titlu, p.client); } catch { /* fără clienți */ }
  try { for (const c of proiecte()?.clienti ?? []) for (const p of c.proiecte) pune(p.titlu, c.client); } catch { /* fără registru */ }
  return r;
}
/** Numele de proiecte după care costuri.mjs leagă o cerere de un proiect („… pentru Clip de prezentare”). */
export const proiecteleCuBuget = () => { try { return [...registru().values()]; } catch { return []; } };

/** Schimbările: `buget-pune` (suma 0 sau goală îl scoate), `extern-pune`, `extern-sterge`. */
export function schimba(ce, date = {}, { acum = Date.now() } = {}) {
  const d = citeste();
  if (ce === 'buget-pune') {
    const nume = scurt(date.proiect, 60), k = simplu(nume); if (!k) throw new Error('Spune pentru ce proiect e bugetul.');
    const gol = date.suma === '' || date.suma == null, suma = gol ? 0 : citesteDolari(date.suma); if (suma == null) throw new Error('Scrie bugetul lunar în dolari, cu cifre.');
    if (suma > 100000) throw new Error('Bugetul e prea mare.');
    if (!suma) { if (!d.bugete[k]) throw new Error(`Proiectul ${nume} nu are buget.`); delete d.bugete[k]; }
    else d.bugete[k] = { nume: d.bugete[k]?.nume ?? registru(d).get(k)?.titlu ?? nume, client: scurt(date.client, 60) || d.bugete[k]?.client || registru(d).get(k)?.client || '', suma };
    for (const a of Object.keys(d.anuntate)) if (a.split('|')[1] === k) delete d.anuntate[a]; // un buget schimbat se judecă din nou
    scrie(d); return d.bugete[k] ?? null;
  }
  if (ce === 'extern-pune') {
    const nume = scurt(date.proiect, 60), k = simplu(nume), suma = citesteDolari(date.suma); if (!k) throw new Error('Spune pe ce proiect a fost costul.');
    if (!suma) throw new Error('Scrie costul în dolari, cu cifre.'); if (suma > 100000) throw new Error('Costul e prea mare.');
    const ceEste = scurt(date.pentru, 80); if (!ceEste) throw new Error('Spune pe ce s-au dus banii (de exemplu: credite de generare, placă video închiriată).');
    const la = date.la ? citesteData(date.la) : ziua(acum); if (!la) throw new Error('Data nu e una pe care s-o înțeleg. Scrie-o ca 2026-03-15.');
    const r = registru(d).get(k), x = { id: randomUUID().slice(0, 8), la, proiect: d.bugete[k]?.nume ?? r?.titlu ?? nume, client: scurt(date.client, 60) || d.bugete[k]?.client || r?.client || '', suma, pentru: ceEste, nota: scurt(date.nota, 200) };
    d.externe.push(x); if (d.externe.length > 5000) d.externe.splice(0, d.externe.length - 5000); scrie(d); return x;
  }
  if (ce === 'extern-sterge') { const i = d.externe.findIndex((x) => x.id === date.id); if (i < 0) throw new Error('Nu găsesc costul acela.'); const [x] = d.externe.splice(i, 1); scrie(d); return x; }
  throw new Error('Schimbare necunoscută la bugete.');
}

/**
 * Adaugă bugetele la datele panoului de costuri (`c` = costuri() din costuri.mjs): pe proiect creditul plătit, costurile din afară, totalul,
 * cât la sută din buget și starea („aproape” de la 80%, „depasit” de la 100%); pe client, suma proiectelor lui (procentul doar când toate proiectele lui cu cheltuială au buget). Totul pe ciclul de facturare din `c`.
 */
export function cuBugete(c, d = citeste()) {
  const sf = new Date(c.start + 'T12:00:00'); sf.setMonth(sf.getMonth() + 1); const pana = ziua(sf);
  const reg = registru(d), pr = new Map();
  const ia = (nume, client) => { const k = simplu(nume); if (!pr.has(k)) pr.set(k, { cheie: k, nume: d.bugete[k]?.nume ?? reg.get(k)?.titlu ?? nume, client: d.bugete[k]?.client || client || reg.get(k)?.client || '', buget: d.bugete[k]?.suma ?? 0, api: 0, extern: 0, cereri: 0 }); const p = pr.get(k); if (!p.client && client) p.client = client; return p; };
  for (const b of Object.values(d.bugete)) ia(b.nume, b.client);
  for (const x of c.peProiect ?? []) { const p = ia(x.cheie, x.client); p.api += x.cost; p.cereri += x.cereri; }
  const externe = d.externe.filter((x) => x.la >= c.start && x.la < pana).sort((a, b) => (a.la < b.la ? 1 : -1));
  for (const x of externe) ia(x.proiect, x.client).extern += x.suma;
  const stare = (total, buget) => (!buget ? '' : total >= buget ? 'depasit' : total >= buget * PRAG / 100 ? 'aproape' : 'ok');
  const proiecteL = [...pr.values()].map((p) => { const total = rotunjit(p.api + p.extern); return { ...p, api: rotunjit(p.api), extern: rotunjit(p.extern), total, procent: p.buget ? Math.round(total / p.buget * 100) : null, stare: stare(total, p.buget) }; })
    .sort((a, b) => (b.procent ?? -1) - (a.procent ?? -1) || b.total - a.total || a.nume.localeCompare(b.nume, 'ro'));
  const cl = new Map();
  for (const p of proiecteL) { if (!p.client) continue; const k = simplu(p.client), v = cl.get(k) ?? cl.set(k, { client: p.client, buget: 0, api: 0, extern: 0, total: 0, proiecte: 0, faraBuget: 0 }).get(k); if (!p.buget && p.total) v.faraBuget++; v.buget += p.buget; v.api += p.api; v.extern += p.extern; v.total += p.total; v.proiecte++; }
  const clienti = [...cl.values()].map((v) => ({ ...v, buget: rotunjit(v.buget), api: rotunjit(v.api), extern: rotunjit(v.extern), total: rotunjit(v.total), procent: v.buget && !v.faraBuget ? Math.round(v.total / v.buget * 100) : null, stare: v.faraBuget ? '' : stare(v.total, v.buget) })).sort((a, b) => b.total - a.total || a.client.localeCompare(b.client, 'ro'));
  return { ...c, bugete: { prag: PRAG, proiecte: proiecteL, clienti, externe, totalExtern: rotunjit(externe.reduce((a, x) => a + x.suma, 0)), totalBuget: rotunjit(proiecteL.reduce((a, p) => a + p.buget, 0)), cunoscute: [...reg.values()].map((r) => r.titlu).sort((a, b) => a.localeCompare(b, 'ro')) } };
}

/** O propoziție despre bugetul unui proiect. */
export function textBuget(p) {
  const parti = `${dolari(p.api)} din creditul plătit${p.extern ? ` și ${dolari(p.extern)} costuri din afară` : ''}`, cine = p.nume + (p.client ? ` (${p.client})` : '');
  if (!p.buget) return `${cine}: ${dolari(p.total)} luna asta (${parti}), fără buget pus.`;
  const cap = p.stare === 'depasit' ? 'a depășit bugetul lunii' : p.stare === 'aproape' ? 'e aproape de bugetul lunii' : 'e în buget';
  return `${cine} ${cap}: ${dolari(p.total)} din ${dolari(p.buget)}, adică ${p.procent}% (${parti}).`;
}

/** Proiectele care au trecut de 80% sau de 100% și nu au fost încă anunțate în ciclul acesta. */
export function deAnuntat(c, d = citeste()) {
  return (c.bugete?.proiecte ?? []).filter((p) => p.stare === 'aproape' || p.stare === 'depasit').map((p) => ({ ...p, semn: `${c.start}|${p.cheie}|${p.stare === 'depasit' ? 100 : PRAG}` })).filter((p) => !d.anuntate[p.semn]);
}
export function marcheazaAnuntate(lista, start) {
  const d = citeste(); for (const p of lista) d.anuntate[p.semn] = 1;
  for (const k of Object.keys(d.anuntate)) if (k.split('|')[0] < start) delete d.anuntate[k]; // ciclurile trecute nu mai contează
  scrie(d);
}

/** Uneltele lui Jarvis: citește bugetele și notează un cost din afară sau un buget. `costuri` e costuri() din costuri.mjs, dat de cine le leagă. */
export function unelteBugete(costuri) {
  const stare = () => cuBugete(costuri()).bugete;
  const gaseste = (b, nume) => { const q = simplu(nume); return b.proiecte.filter((p) => p.cheie === q).concat(b.proiecte.filter((p) => p.cheie !== q && (p.cheie.includes(q) || simplu(p.client) === q))); };
  return [
    { nume: 'buget', citeste: true, descriere: 'Bugetul lunar pentru cheltuiala cu AI, pe proiect și pe client: cât s-a dus din creditul plătit și din costurile din afară trecute de om (credite de generare, placă video închiriată), cât la sută din buget. Fără `proiect` întoarce toate proiectele și totalurile pe client. Doar evidență: nu dai sfaturi fiscale.',
      schema: { type: 'object', properties: { proiect: { type: 'string', description: 'numele proiectului sau al clientului; gol pentru toate' } } },
      ruleaza: (a = {}) => {
        const b = stare(); if (!b.proiecte.length) return 'Nu e niciun buget pus și nicio cheltuială legată de un proiect luna asta.';
        if (a.proiect) { const l = gaseste(b, a.proiect); if (!l.length) throw new Error(`Nu găsesc niciun proiect sau client cu numele „${scurt(a.proiect, 60)}” la bugete.`); return l.map(textBuget).join('\n'); }
        return [...b.proiecte.map(textBuget), ...(b.clienti.length ? ['', 'Pe client:', ...b.clienti.map((v) => `${v.client}: ${dolari(v.total)}${v.procent != null ? ` din ${dolari(v.buget)} (${v.procent}%)` : v.buget ? `, cu bugete puse de ${dolari(v.buget)}` : ''}`)] : [])].join('\n');
      } },
    { nume: 'buget_noteaza', citeste: false, descriere: 'Notează, când omul o spune: un cost din afara lui Jarvis pe un proiect (actiune „cost_extern”: proiect, suma în dolari, pentru = pe ce s-au dus banii) sau bugetul lunar al unui proiect (actiune „buget”: proiect, suma în dolari; suma 0 scoate bugetul). Nu plătește și nu cumpără nimic: doar ține evidența.',
      schema: { type: 'object', required: ['actiune', 'proiect', 'suma'], properties: { actiune: { type: 'string', enum: ['cost_extern', 'buget'] }, proiect: { type: 'string' }, client: { type: 'string' }, suma: { type: ['number', 'string'], description: 'în dolari' }, pentru: { type: 'string', description: 'la cost_extern: pe ce s-au dus banii' }, data: { type: 'string', description: 'la cost_extern: ziua, AAAA-LL-ZZ; lipsă = azi' } } },
      ruleaza: (a = {}, _ctx, acum = Date.now()) => {
        if (a.actiune === 'buget') { const b = schimba('buget-pune', { proiect: a.proiect, client: a.client, suma: a.suma }, { acum }); return b ? `Am pus bugetul lunar de ${dolari(b.suma)} pentru ${b.nume}. Te anunț la ${PRAG}%.` : `Am scos bugetul pentru ${scurt(a.proiect, 60)}.`; }
        if (a.actiune !== 'cost_extern') throw new Error('Acțiune necunoscută. Alege „cost_extern” sau „buget”.');
        const x = schimba('extern-pune', { proiect: a.proiect, client: a.client, suma: a.suma, pentru: a.pentru, la: a.data }, { acum }), p = stare().proiecte.find((y) => y.cheie === simplu(x.proiect));
        return `Am notat ${dolari(x.suma)} pentru ${x.pentru}, pe ${x.proiect}. ${p ? textBuget(p) : ''}`.trim();
      } },
  ];
}

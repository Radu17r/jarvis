// Panoul de costuri: cât s-a cheltuit pe zi, pe agent, pe model, pe portofel și pe proiect, plus estimarea pe lună.
// Totul vine din istoricul conversației și din contorul aplicației (plata.mjs). Doar citire; nimic nu pleacă de pe calculator.
import { agenti } from './agenti.mjs';
import { proiecteleCuBuget } from './bugete.mjs';
import { ultimele } from './istoric.mjs';
import { ciclu, contor } from './plata.mjs';
import { proiecte } from './proiecte.mjs';

const ziua = (d) => new Date(d).toLocaleDateString('sv-SE');
const rotunjit = (n) => Math.round(n * 1e4) / 1e4;
const curat = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Proiectul de care ține o cerere: câmpul `proiect`, dacă l-a pus cine a cerut; apoi o etichetă „#nume” din text;
 * apoi, la proprietar, titlul unui proiect din registrul lui pomenit în cerere. Null dacă nu ține de niciunul.
 */
export function proiectulCererii(x, registru = []) {
  if (x.proiect) return { nume: String(x.proiect).slice(0, 60), client: x.client ? String(x.client).slice(0, 60) : '' };
  const eticheta = String(x.cerere ?? '').match(/(?:^|\s)#([\p{L}\p{N}][\p{L}\p{N}_-]{1,40})/u)?.[1];
  if (eticheta) return { nume: eticheta.toLowerCase(), client: '' };
  const t = curat(x.cerere);
  const p = registru.find((r) => r.titlu.length >= 4 && t.includes(curat(r.titlu)));
  return p ? { nume: p.titlu, client: p.client } : null;
}

/** Datele panoului. `zile`: câte zile în graficul pe zile. Agenții, modelele, portofelele și proiectele sunt pe ciclul de facturare de acum. */
export function costuri({ acum = new Date(), zile = 30, istoric = ultimele(1e7) } = {}) {
  const k = contor(acum), start = ciclu(k.zi, acum), azi = ziua(acum), nume = new Map(agenti().map((a) => [a.id, a.nume]));
  const reg = [...(proiecte()?.clienti ?? []).flatMap((c) => c.proiecte.map((p) => ({ titlu: p.titlu, client: c.client }))), ...proiecteleCuBuget()]; // și proiectele din Clienți și cele cu buget
  const deLa = ziua(new Date(acum).setDate(new Date(acum).getDate() - zile + 1)), peZi = new Map();
  for (let d = new Date(deLa + 'T12:00:00'); ziua(d) <= azi; d.setDate(d.getDate() + 1)) peZi.set(ziua(d), { zi: ziua(d), cost: 0, cereri: 0 });
  const grupe = { agent: new Map(), model: new Map(), portofel: new Map(), proiect: new Map() };
  const pune = (g, cheie, x, extra) => { const v = grupe[g].get(cheie) ?? grupe[g].set(cheie, { cheie, cereri: 0, cost: 0, ...extra }).get(cheie); v.cereri++; v.cost += x; };
  let apiLuna = 0, cereriLuna = 0;
  for (const x of istoric) {
    if (x.anunt || !x.la) continue;
    const z = ziua(x.la), cost = x.portofel === 'api' ? Number(x.cost) || 0 : 0;
    const zi = peZi.get(z); if (zi) { zi.cost += cost; zi.cereri++; }
    if (z < start || z > azi) continue;
    cereriLuna++; apiLuna += cost;
    pune('agent', x.agent ?? '', cost, { nume: x.agent ? nume.get(x.agent) ?? x.agent[0].toUpperCase() + x.agent.slice(1) : 'Jarvis' });
    if (x.model) pune('model', x.model === 'Local' && x.modelLocal ? `Local (${x.modelLocal})` : x.model, cost);
    if (x.portofel) pune('portofel', x.portofel, cost);
    const p = proiectulCererii(x, reg); if (p) pune('proiect', p.nume, cost, { client: p.client });
  }
  // Contorul aplicației prinde și ce nu e o cerere în istoric (alegerea nivelului, căutările, rezumatele de noapte).
  const zileTrecute = Math.max(1, Math.round((new Date(azi + 'T12:00:00') - new Date(start + 'T12:00:00')) / 864e5) + 1);
  const sf = new Date(start + 'T12:00:00'); sf.setMonth(sf.getMonth() + 1); const zileCiclu = Math.round((sf - new Date(start + 'T12:00:00')) / 864e5);
  const cheltuit = Math.max(k.cheltuit, apiLuna), estimare = cheltuit / zileTrecute * zileCiclu;
  const lista = (g) => [...grupe[g].values()].map((v) => ({ ...v, cost: rotunjit(v.cost) })).sort((a, b) => b.cost - a.cost || b.cereri - a.cereri);
  return {
    tip: 'costuri', azi, start, zileTrecute, zileCiclu, plafon: k.plafon, cereri: cereriLuna,
    luna: { cheltuit: rotunjit(cheltuit), dinCereri: rotunjit(apiLuna), alte: rotunjit(Math.max(0, k.cheltuit - apiLuna)), estimare: rotunjit(estimare), cautari: k.cautari },
    zile: [...peZi.values()].map((z) => ({ ...z, cost: rotunjit(z.cost) })),
    peAgent: lista('agent'), peModel: lista('model'), pePortofel: lista('portofel'), peProiect: lista('proiect'),
  };
}

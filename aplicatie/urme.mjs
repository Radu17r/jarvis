// Urmele unei cereri, strânse cât lucrează: decizia, uneltele și sursele lor, ce a venit din afară, estimarea, cât a durat.
// Sesiunea le pune în istoric odată cu răspunsul (câmpul `meta`), ca „analiză” și semnul „conținut din afară” să meargă și după repornire, pe orice ecran.
// Modul fără dependențe: îl folosesc și creierul (cârligul de carantină), și sesiunea.

const urme = new Map(), MAX = 200;
let publica = null;
/** Sesiunea leagă aici semnul către ecrane, ca un conținut din afară să se vadă pe loc. */
export const leagaUrme = (f) => { publica = f; };

const una = (id) => { let u = urme.get(id); if (!u) { u = { inceput: Date.now(), unelte: [], dinAfara: [], injectie: [] }; urme.set(id, u); while (urme.size > MAX) urme.delete(urme.keys().next().value); } return u; };

/** Un eveniment al unei lucrări, așa cum pleacă spre ecrane. */
export function noteaza(id, e) {
  if (!id || !e) return;
  if (e.tip === 'cerere') { una(id).inceput = Date.now(); return; }
  if (!urme.has(id) && !['decizie', 'unealta', 'estimare'].includes(e.tip)) return;
  const u = una(id);
  if (e.tip === 'decizie') u.decizie = { model: e.model, effort: e.effort ?? null, nivel: e.nivel ?? null, motiv: e.motiv ?? '', portofel: e.portofel ?? '', ...(e.sigur ? { sigur: true } : {}), ...(e.motor ? { motor: e.motor } : {}) };
  else if (e.tip === 'unealta' && u.unelte.length < 40) u.unelte.push({ nume: String(e.nume ?? '').slice(0, 80), ...(e.agent ? { agent: e.agent } : {}), ...(e.sursa ? { sursa: String(e.sursa).slice(0, 160) } : {}) });
  else if (e.tip === 'estimare') u.estimare = { tokeni: e.tokeni, cost: e.cost, minute: e.minute, model: e.model, portofel: e.portofel };
}

/** Cârligul de carantină a văzut text din afară într-o lucrare: se notează și se arată pe loc. */
export function afara(id, { unealta, sursa, ce = '', injectie = [] }) {
  if (!id) return;
  const u = una(id), nou = !u.dinAfara.some((x) => x.sursa === sursa);
  if (u.dinAfara.length < 20) u.dinAfara.push({ unealta, sursa, ...(ce ? { ce } : {}) });
  for (const x of injectie) if (u.injectie.length < 3) u.injectie.push(String(x).slice(0, 200));
  if (nou || injectie.length) try { publica?.(id, { tip: 'afara', surse: [...new Set(u.dinAfara.map((x) => x.sursa))], injectie: u.injectie.length > 0 }); } catch (e) { console.error(e); }
}

/** Ce se scrie în istoric la sfârșitul cererii; null dacă nu s-a strâns nimic de folos. Urma se șterge. */
export function incheieUrma(id) {
  const u = urme.get(id); if (!u) return null; urme.delete(id);
  const o = { durataMs: Date.now() - u.inceput, ...(u.unelte.length ? { unelte: u.unelte } : {}), ...(u.dinAfara.length ? { dinAfara: u.dinAfara } : {}), ...(u.injectie.length ? { injectie: u.injectie } : {}), ...(u.estimare ? { estimare: u.estimare } : {}), ...(u.decizie?.sigur ? { decizie: { sigur: true, ...(u.decizie.motor ? { motor: u.decizie.motor } : {}) } } : u.decizie?.motor ? { decizie: { motor: u.decizie.motor } } : {}) };
  return o;
}
/** Urma unei lucrări încă în curs (pentru „analiză” cerută cât lucrează). */
export const urma = (id) => urme.get(id) ?? null;

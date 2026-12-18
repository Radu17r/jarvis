// Ce arată modul HUD, socotit din conversația comună: starea sferei, lucrările în curs, acordurile care așteaptă, notificările, planul și vremea.
// Fără pagină: primește evenimente și întoarce ce e de desenat, deci se poate proba fără browser. Desenul e în hud.mjs.
import { numeAgent, t, tn } from './i18n.mjs';
import { alegeInel } from './inel.mjs';
import './texte-interfata.mjs';

const ERORE_TINE = 4000, NOTIFICARI = 5, RANDURI = 7;
const scurt = (x, n) => { x = String(x ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1).trimEnd() + '…' : x; };
const ms = (la) => { const v = typeof la === 'number' ? la : Date.parse(la); return Number.isFinite(v) ? v : Date.now(); };

export const stareNoua = () => ({ cereri: new Map(), lucrari: [], noapte: [], anunturi: [], ultim: null, eroarePana: 0, online: true, legat: true, agentActiv: null });

/** Ecranul se reface din ce știe calculatorul: lucrările în curs, cu acordurile lor, și ultimele anunțuri. */
export function dinSesiune(s, ses) {
  s.cereri = new Map((ses?.lucrari ?? []).map((l) => [l.id, { id: l.id, text: l.text ?? '', la: ms(l.la), agent: l.agent ?? null, unealta: l.unealta ?? null, pas: null, acorduri: [...(l.acorduri ?? [])] }]));
  const ist = ses?.istoric ?? [], ultim = [...ist].reverse().find((x) => !x.anunt && x.raspuns);
  s.ultim = ultim ? { text: ultim.raspuns, la: ms(ultim.la), eroare: !!ultim.eroare } : null;
  s.anunturi = ist.filter((x) => x.anunt).slice(-NOTIFICARI).reverse().map((x) => ({ id: x.id ?? 'nr-' + x.nr, text: x.raspuns ?? '', la: ms(x.la) }));
  s.agentActiv = [...s.cereri.values()].map((c) => c.agent).filter(Boolean).at(-1) ?? null; s.legat = true;
  return s;
}
/** Ce vine de la /api/hud: tabla de lucrări (cu ale turei de noapte), internetul și anunțurile mai vechi decât istoricul scurt al sesiunii. */
export function dinHud(s, h) {
  const l = h?.lucrari ?? []; s.noapte = l.filter((x) => String(x.id).startsWith('noapte:')); s.lucrari = l.filter((x) => !String(x.id).startsWith('noapte:'));
  if (typeof h?.online === 'boolean') s.online = h.online;
  for (const a of [...(h?.anunturi ?? [])].reverse()) if (!s.anunturi.some((x) => x.id === a.id)) s.anunturi.push({ id: a.id, text: a.text ?? '', la: ms(a.la) });
  s.anunturi.sort((a, b) => b.la - a.la); s.anunturi.length = Math.min(s.anunturi.length, NOTIFICARI);
  return s;
}
/** Un eveniment din conversația comună. Întoarce true dacă s-a schimbat ceva de desenat. */
export function aplica(s, e, acum = Date.now()) {
  if (!e || typeof e !== 'object') return false;
  if (e.tip === 'lucrari') {
    // Lucrările turei de noapte ajunse pe tablă se țin la zi de aici; cele știute doar din /api/hud rămân până la următoarea citire.
    const l = e.lista ?? [], n = l.filter((x) => String(x.id).startsWith('noapte:')); s.lucrari = l.filter((x) => !String(x.id).startsWith('noapte:'));
    s.noapte = [...s.noapte.filter((x) => !n.some((y) => y.id === x.id)), ...n]; return true;
  }
  if (e.tip === 'retea') { s.online = e.online !== false; return true; }
  if (e.tip === 'anunt') { if (!s.anunturi.some((x) => x.id === e.id)) { s.anunturi.unshift({ id: e.id, text: e.text ?? '', la: ms(e.la ?? acum) }); s.anunturi.length = Math.min(s.anunturi.length, NOTIFICARI); } return true; }
  if (e.tip === 'cerere') { s.cereri.set(e.id, { id: e.id, text: e.text ?? '', la: ms(e.la ?? acum), agent: null, unealta: null, pas: null, acorduri: [] }); return true; }
  const c = s.cereri.get(e.tip === 'pc' || e.tip === 'telefon' ? e.lucrare : e.id); if (!c) return false;
  if (e.tip === 'pas') { c.agent = s.agentActiv = e.agent ?? null; return true; }
  if (e.tip === 'unealta') { c.unealta = e.nume ?? null; c.pas = null; if (e.agent) c.agent = s.agentActiv = e.agent; return true; }
  if (e.tip === 'pc') { c.pas = { pas: e.pas, din: e.din, ce: e.ce ?? '' }; return true; }
  if (e.tip === 'acord') { if (e.acord?.id && !c.acorduri.some((q) => q.id === e.acord.id)) c.acorduri.push(e.acord); return true; }
  if (e.tip === 'acord-inchis') { c.acorduri = c.acorduri.filter((q) => q.id !== e.acord); return true; }
  if (e.tip === 'gata' || e.tip === 'eroare') {
    s.cereri.delete(c.id); s.ultim = { text: e.raspuns ?? e.mesaj ?? '', la: acum, eroare: e.tip === 'eroare' }; if (e.tip === 'eroare') s.eroarePana = acum + ERORE_TINE;
    if (!s.cereri.size) s.agentActiv = null; return true;
  }
  return false;
}

/** Numele unei unelte, pe înțelesul omului: „mcp__jarvis__tine_minte” → „jarvis · tine minte”. */
export const numeUnealta = (n) => String(n ?? '').replace(/^mcp__/, '').replaceAll('__', ' · ').replaceAll('_', ' ');
const FEL = { 'claude-code': 'cod' };
export const etichetaFel = (fel) => t('i.hud.fel.' + (FEL[fel] ?? (['cerere', 'noapte', 'randare', 'export', 'generare', 'copie'].includes(fel) ? fel : 'altele')));
/** De cât timp merge ceva: „de câteva secunde”, „de 12 min”, „de 2 h 05 min”. */
export function deCat(durata) {
  const min = Math.floor(Math.max(0, durata) / 60_000);
  return min < 1 ? t('i.hud.de.sec') : min < 60 ? t('i.hud.de.min', min) : t('i.hud.de.ore', Math.floor(min / 60), String(min % 60).padStart(2, '0'));
}

/** Tot ce se desenează acum. */
export function vedere(s, acum = Date.now()) {
  const cereri = [...s.cereri.values()], acorduri = cereri.flatMap((c) => c.acorduri.map((q) => ({ ...q, cerere: c.id })));
  const inel = alegeInel({ acord: acorduri.length > 0, eroarePana: s.eroarePana, offline: !s.online || !s.legat, acum });
  const dinCereri = cereri.map((c) => ({ id: c.id, fel: 'cerere', eticheta: etichetaFel('cerere'), titlu: scurt(c.text, 110), stare: c.acorduri.length ? 'asteapta' : 'ruleaza', progres: c.pas?.din ? Math.min(1, c.pas.pas / c.pas.din) : null,
    detalii: c.pas ? `${t('i.hud.pas', c.pas.pas, c.pas.din)}${c.pas.ce ? ' · ' + scurt(c.pas.ce, 60) : ''}` : c.unealta ? t('i.hud.cu', numeUnealta(c.unealta)) : t('i.hud.gandeste'), cat: deCat(acum - c.la) }));
  const dinTabla = [...s.noapte, ...s.lucrari].map((l) => ({ id: l.id, fel: l.fel, eticheta: etichetaFel(l.fel), titlu: scurt(l.titlu, 110), stare: l.stare, progres: typeof l.progres === 'number' ? l.progres : null,
    detalii: [l.stare !== 'ruleaza' ? t('i.hud.stare.' + l.stare) : '', l.detalii].filter(Boolean).join(' · '), cat: l.stare === 'ruleaza' && l.inceput ? deCat(acum - l.inceput) : '' }));
  const randuri = [...dinCereri, ...dinTabla];
  return { st: cereri.length ? 'gandesc' : 'repaus', inel, textStare: inel ? t('i.hud.st.' + inel) : t(cereri.length ? 'st.gandesc' : 'st.repaus'), randuri: randuri.slice(0, RANDURI), inPlus: Math.max(0, randuri.length - RANDURI), acorduri,
    notificari: s.anunturi.map((a) => ({ id: a.id, text: scurt(a.text, 170), la: a.la })), ultim: s.ultim ? { ...s.ultim, text: scurt(String(s.ultim.text).split(/\n\s*\n/)[0].replace(/[*_#`]/g, ''), 240) } : null, agentActiv: s.agentActiv };
}

/** Planul și creditul, câte un rând scurt. */
export function randuriPlan(c = {}) {
  const r = [], bani = (x) => Number(x ?? 0).toFixed(2), nume = { claude: 'Claude', chatgpt: 'ChatGPT' }[c.motor];
  if (c.motor === 'claude') { if (c.abonament) r.push(t('i.hud.plan.abonament') + (c.ore5 != null ? ' · ' + t('i.hud.plan.ore5', c.ore5) : '')); else if (!c.api) r.push(t('i.hud.plan.neconectat', nume)); }
  else if (c.motor === 'chatgpt') r.push(c.conectat ? t('i.hud.plan.chatgpt') : t('i.hud.plan.neconectat', nume));
  if (c.api) r.push(c.areCredit ? t('i.hud.plan.api', bani(c.ramas), c.plafon) + (c.zile != null ? ' · ' + tn(c.zile, 'i.hud.plan.zile') : '') : t('i.hud.plan.cheltuit', bani(c.cheltuit)));
  return r.length ? r : [t('i.hud.plan.nimic')];
}
/** Cât din creditul plătit e folosit, între 0 și 1, pentru linia de sub rând. Null când nu e un credit cu plafon. */
export const partePlan = (c = {}) => (c.api && c.areCredit && c.plafon > 0 ? Math.min(1, Math.max(0, 1 - c.ramas / c.plafon)) : c.ore5 != null ? Math.min(1, c.ore5 / 100) : null);
/** Rândul de vreme, sau îndemnul de a pune locul. */
export const randVreme = (v) => (v ? t('i.hud.vreme', v.loc, v.acum, v.min, v.max, v.ploaie ?? 0, v.vant ?? 0, v.din ?? '').trim() : t('i.hud.vreme.lipsa'));
/** Ceasul și data, în limba aleasă. */
export function ceas(d, loc) {
  return { ora: d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false }), secunde: String(d.getSeconds()).padStart(2, '0'), data: d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) };
}
/**
 * Graful mic al agenților: Jarvis în mijloc, agenții porniți pe un arc deasupra lui. Coordonatele sunt într-un pătrat de 100 × 60.
 * Starea unui nod: 'lucreaza' (agentul cererii de acum), 'oprit', sau 'gata'.
 */
export function grafMic(graf, agentActiv = null, max = 9) {
  const toti = (graf?.agenti ?? []).filter((a) => a.val !== 2), aratati = toti.slice(0, max), n = aratati.length;
  const noduri = aratati.map((a, i) => { const u = n === 1 ? Math.PI / 2 : Math.PI * (0.08 + 0.84 * (i / (n - 1))); return { id: a.id, nume: numeAgent(a), x: Math.round((50 - Math.cos(u) * 44) * 10) / 10, y: Math.round((54 - Math.sin(u) * 44) * 10) / 10, stare: a.oprit ? 'oprit' : a.id === agentActiv ? 'lucreaza' : 'gata', cereri: a.cereriAzi ?? 0 }; });
  return { miez: { x: 50, y: 54 }, noduri, porniti: toti.filter((a) => !a.oprit).length, toti: toti.length, cereriAzi: toti.reduce((s, a) => s + (a.cereriAzi ?? 0), graf?.main?.cereriAzi ?? 0) };
}

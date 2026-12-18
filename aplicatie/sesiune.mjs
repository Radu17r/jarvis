// Conversația comună. Tot ce se întâmplă primește un număr de ordine și trece pe aici, ca PC-ul, telefonul și orice alt ecran să vadă același lucru.
// Lucrările nu țin de ecranul care le-a cerut: telefonul se poate închide, iar lucrul continuă.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { PRIVAT, config, dinInterfata } from './config.mjs';
import { lucrareReala, noteazaCheltuiala, ruleaza } from './creier.mjs';
import { cheia } from './config.mjs';
import { setari } from './setari.mjs';
import { creeazaCorectura } from './corectura.mjs';
import { comutaAgent } from './graf.mjs';
import { leagaFisiere } from './fisiere.mjs';
import { adauga, ultimele } from './istoric.mjs';
import { aplica, daAcord, descriereActiune } from './raport.mjs';
import { puneSetari } from './setari.mjs';
import { creeazaTelefon } from './telefon-pc.mjs';
import { pornestePC } from './pc-legatura.mjs';
import { CITIRE } from './pc-control.mjs';
import { acorduri as acorduriLegale } from './acorduri-legale.mjs';
import { citesteVoce, vorbire } from './vorbire.mjs';
import { laIncheiere, leagaPoarta, metaPentru, observa } from './idei-server.mjs'; // anunțurile la pauze, urmele pentru analiză, promisiunile
import { leagaUrme } from './urme.mjs';
import { acordCuVocea } from './clase-actiuni.mjs';
import * as Masca from './mascare.mjs';

const epoca = randomUUID().slice(0, 8), PASTREZ = 3000, LOT = 60_000, RASPUNS = 30_000;
const flux = [], treziri = new Set(), lucrari = new Map(), terminate = new Set(), acorduri = new Map();
let n = 0;

function publica(id, e) {
  flux.push({ n: ++n, id, ...e }); if (flux.length > PASTREZ) flux.splice(0, flux.length - PASTREZ);
  try { observa(id, e); } catch (x) { console.error(x); }
  for (const t of [...treziri]) t();
}
/** Un semn pentru toate ecranele, fără legătură cu o lucrare anume (de exemplu: a sosit rezumatul telefonului). */
export const semnaleaza = (e) => publica(null, e);
// Cererea de acord, pe înțelesul oricui: ce vrea să facă și exact cu ce.
const VREAU = { Write: 'să scriu fișierul acesta', Edit: 'să modific fișierul acesta', NotebookEdit: 'să modific fișierul acesta', Bash: 'să rulez comanda aceasta', PowerShell: 'să rulez comanda aceasta', WebFetch: 'să deschid pagina aceasta', Read: 'să citesc fișierul acesta', mcp__jarvis__tine_minte: 'să țin minte asta' };
const titluAcord = (u, o) => (o.intrebare ? o.intrebare : VREAU[u] ? 'Îmi dai voie ' + VREAU[u] + '?' : 'Îmi dai voie? ' + (o.title ?? o.displayName ?? u.replace(/^mcp__/, '').replaceAll('__', ' · ')));
const detaliiAcord = (i) => (i.file_path ? [i.file_path, i.content ?? (i.new_string !== undefined ? `Scot:\n${i.old_string}\n\nPun:\n${i.new_string}` : null)].filter((x) => x != null).join('\n\n') : String(i.command ?? i.url ?? i.text ?? JSON.stringify(i, null, 1))).slice(0, 20_000);
const scurt = (t, max) => (t.length > max ? t.slice(0, max) + '\n[… restul e pe calculator, în istoricul lui Jarvis]' : t);

/* ---------- Ce vede un ecran când se deschide ---------- */
const pentruEcran = ({ nr, id, la, deLa, cerere, original, raspuns, eroare, model, modelLocal, effort, nivel, motiv, portofel, dece, agent, cost, anunt, raport, panou, meta, pregatit }) => ({ nr, id, la, deLa, cerere: scurt(cerere, 4000), ...(original ? { original: scurt(original, 4000) } : {}), raspuns: scurt(raspuns, 6000), eroare, model, modelLocal, effort, nivel, motiv, portofel, dece, agent, cost, ...(anunt ? { anunt: true, raport, panou, ...(pregatit ? { pregatit } : {}) } : {}), ...(meta?.dinAfara ? { meta: { dinAfara: meta.dinAfara.map((x) => x.sursa), ...(meta.injectie ? { injectie: true } : {}) } } : {}) });
// Cât încape într-un mesaj spre telefon: dacă schimburile sunt lungi, vin mai puține, iar restul la cerere.
export function istoric(inainte, cate = 20) {
  const l = ultimele(cate, inainte).map(pentruEcran); let loc = 110_000, i = l.length;
  while (i && (loc -= Buffer.byteLength(JSON.stringify(l[i - 1]))) > 0) i--;
  return l.slice(Math.min(i, l.length - 1));
}
export const sesiune = () => ({ tip: 'sesiune', epoca, n, autonom: config().autonom === true, istoric: istoric(), lucrari: [...lucrari.values()].map(({ id, text, original, deLa, la, decizie, agent, unealta, curent, intrebari }) => ({ id, text: scurt(text, 4000), ...(original ? { original: scurt(original, 4000) } : {}), deLa, la, decizie, agent, unealta, curent, acorduri: intrebari })) });

/** Trimite tot ce s-a întâmplat după `de`, apoi ce urmează, în loturi. Se oprește la `durata` sau când ecranul pleacă. */
export async function urmareste({ epoca: e, de }, emite, { semnal, durata = Infinity } = {}) {
  de = Number(de); if (e !== epoca || !(de >= 0 && de <= n) || (flux.length && de < flux[0].n - 1)) return emite({ tip: 'lot', reincarca: true });
  const pana = Date.now() + durata;
  while (!semnal?.aborted && Date.now() < pana) {
    const lista = []; let marime = 0;
    for (let i = flux.length ? Math.max(0, de - flux[0].n + 1) : 0; i < flux.length && marime < LOT; i++) { lista.push(flux[i]); marime += JSON.stringify(flux[i]).length; }
    if (lista.length) { de = lista.at(-1).n; emite({ tip: 'lot', lista }); continue; }
    await new Promise((gata) => {
      const sf = () => { clearTimeout(c); treziri.delete(sf); semnal?.removeEventListener('abort', sf); gata(); };
      const c = setTimeout(sf, Math.min(pana - Date.now(), 60_000)); treziri.add(sf); semnal?.addEventListener('abort', sf);
    });
  }
}

/* ---------- Lucrările ---------- */
/** Pornește o cerere și întoarce imediat id-ul ei. Aceeași cerere trimisă de două ori (rețea proastă) pornește o singură dată. */
export function trimite({ id, text, autonom, conversatie, voce, fisiere, speculativ }, deLa) {
  if (fisiere != null) { if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) id = randomUUID(); text = leagaFisiere(id, text, fisiere); } // fișierele trase în chat: calea și datele lor intră în cerere
  if (typeof text !== 'string' || !text.trim() || text.length > 100_000) throw new Error('Nu am primit niciun text.');
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) id = randomUUID();
  if (lucrari.has(id) || terminate.has(id)) return { tip: 'primit', id };
  if (pc.inPauza() && CONTINUA.test(text)) return reiaPC(id, text.trim(), deLa);
  // Ce a fost rostit trece întâi prin ce s-a învățat despre vorbirea omului (vorbire.mjs); ce a fost scris doar îl învață pe Jarvis.
  // Cererea speculativă (pagina a trimis-o la o tăcere scurtă, înainte să fie sigur că omul a terminat) nu învață pauzele: dacă e retrasă, cea întreagă le învață.
  speculativ = speculativ === true && !conversatie && fisiere == null;
  const v = vorbire.laCerere({ text: text.trim(), voce: speculativ ? null : citesteVoce(voce) });
  const l = { id, text: v.text, ...(v.original ? { original: v.original } : {}), deLa, la: new Date().toISOString(), decizie: null, agent: null, unealta: null, curent: '', tampon: '', ceas: null, intrebari: [], opreste: new AbortController(), vorbit: voce != null && voce !== false };
  lucrari.set(id, l); publica(id, { tip: 'cerere', text: l.text, ...(l.original ? { original: l.original } : {}), deLa, la: l.la });
  // De pe telefon nu se pornește Autonom (M8): o cerere de acolo poate fi doar mai prudentă decât setarea de pe calculator.
  autonom = typeof autonom === 'boolean' && !(deLa === 'telefon' && autonom) ? autonom : config().autonom === true;
  // „Fă tu în Claude Code”, o rețetă pornită cu fraza ei: lucrarea o face flux-server.mjs, tot aici, în conversație.
  const porneste = () => {
    let lucru = null; if (!conversatie) { try { lucru = legat.prinde?.(l.text, { deLa }) ?? null; } catch (e) { console.error(e); } }
    if (speculativ && !lucru) asteaptaConfirmarea(l);
    executa(l, lucru ? cuLucru(l, lucru, autonom) : { autonom, conversatie });
  };
  // Ce a fost rostit și pare auzit greșit (un nume care seamănă cu unul din vocabular) trece și prin corectura cu Claude: cel mult ~600 ms,
  // apoi lucrarea pornește oricum. Textul nou înlocuiește pe ecran pe cel auzit, care rămâne vizibil la „corectat”.
  if (l.vorbit && !speculativ) corectura.corecteaza(l.text).then((r) => {
    if (r.original && !l.opreste.signal.aborted) { l.original ??= r.original; l.text = r.text; publica(id, { tip: 'cerere', text: l.text, original: l.original, deLa, la: l.la, corectat: 'claude' }); }
  }, () => {}).finally(porneste);
  else porneste();
  return { tip: 'primit', id };
}

/* ---------- Corectura vorbirii ---------- */
const corectura = creeazaCorectura({
  cheie: () => cheia('claude'), pornit: () => setari().voce.corectura !== false, noteaza: noteazaCheltuiala,
  vocabular: () => vorbire.hotwords(40),
  replici: () => { try { return ultimele(6).filter((x) => !x.anunt).slice(-3).map((x) => ({ tu: x.cerere, jarvis: x.raspuns })); } catch { return []; } },
});
export const _corectura = corectura;

/* ---------- Cererea speculativă ---------- */
// Pleacă la o tăcere scurtă după o frază încheiată. Calea rapidă (fără unelte care schimbă ceva) poate lucra deja; orice altceva așteaptă confirmarea (creier.mjs).
// Răspunsul nu se încheie și nu intră în istoric până nu e confirmată. Dacă omul mai vorbește, pagina o retrage: dispare de pe ecrane, fără urmă în istoric.
// Neconfirmată în 15 secunde (pagina s-a închis), se retrage singură.
const SPECULATIV_MAX = 15_000;
function asteaptaConfirmarea(l) {
  let da; const p = new Promise((ok, nu) => { da = ok; l.opreste.signal.addEventListener('abort', () => nu(new Error('oprit')), { once: true }); }); p.catch(() => {});
  const ceas = setTimeout(() => retrage(l.id), SPECULATIV_MAX); ceas.unref?.();
  l.speculativ = { confirmat: false, p, da: () => { clearTimeout(ceas); l.speculativ.confirmat = true; da(); } };
}
/** Cererea speculativă devine cea adevărată. */
export const confirma = (id) => { const l = lucrari.get(String(id ?? '')); if (!l?.speculativ) return terminate.has(String(id ?? '')) ? false : false; l.speculativ.da(); return true; };
/** Omul a continuat să vorbească: cererea speculativă se oprește și dispare. */
export const retrage = (id) => { const l = lucrari.get(String(id ?? '')); if (!l?.speculativ || l.speculativ.confirmat) return false; l.opreste.abort('retras'); return true; };

/* ---------- Lucrări făcute de alte module (flux-server.mjs: Claude Code, rețete) ---------- */
let legat = {};
/** `prinde(text)` întoarce lucrarea de făcut pentru un text sau null; `laAcord({ lucrare, titlu, da })` află fiecare răspuns la un card de acord. */
export function leagaFluxul(o) { legat = o ?? {}; }
const cuLucru = (l, lucru, autonom) => ({ autonom, lucru: (x) => lucru({ ...x, opreste: l.opreste, id: l.id, autonom: autonom === true, deLa: l.deLa, lucrare: l }) });
/**
 * O lucrare al cărei lucru îl dă altă parte a aplicației (un buton din Rețete sau Claude Code, „Ce e pe ecran”), nu routerul: apare în conversație ca orice cerere, cu acordurile și oprirea ei.
 * `lucru({ emite, cereAcord, opreste, id, autonom, deLa, lucrare })` o face; poate veni și ca al doilea argument. `doarPrivit`: pașii care ar schimba ceva pe ecran sunt refuzați (pasPC).
 */
export function lucrareProprie({ id, text, deLa = 'calculator', autonom, lucru: dat, doarPrivit = false }, lucru = dat) {
  if (typeof text !== 'string' || !text.trim() || typeof lucru !== 'function') throw new Error('Nu am primit niciun text.');
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) id = randomUUID();
  if (lucrari.has(id) || terminate.has(id)) return { tip: 'primit', id };
  const l = { id, text: text.trim().slice(0, 8000), deLa, la: new Date().toISOString(), decizie: null, agent: null, unealta: null, curent: '', tampon: '', ceas: null, intrebari: [], opreste: new AbortController(), doarPrivit: doarPrivit === true };
  lucrari.set(id, l); publica(id, { tip: 'cerere', text: l.text, deLa, la: l.la });
  executa(l, cuLucru(l, lucru, l.doarPrivit ? false : typeof autonom === 'boolean' ? autonom : config().autonom === true));
  return { tip: 'primit', id };
}
/** Oprește o singură lucrare; celelalte merg mai departe. */
export const opresteLucrare = (id) => { const l = lucrari.get(String(id ?? '')); l?.opreste.abort('utilizator'); return !!l; };

/** Jarvis spune ceva din proprie inițiativă (raportul e gata). Apare în conversație pe toate ecranele și rămâne în istoric. Trece întâi prin poarta pauzelor (anunturi.mjs): `extra.prioritate` urgent, azi sau cand. */
export const anunta = (text, extra = {}) => prinPoarta(text, extra);
function anuntaAcum(text, extra = {}, id = randomUUID()) {
  const la = new Date().toISOString(); text = String(text).slice(0, 2000);
  try { adauga({ id, la, deLa: 'jarvis', cerere: '', raspuns: text, anunt: true, ...extra }); } catch (e) { console.error(e); }
  publica(id, { tip: 'anunt', text, la, ...extra }); return id;
}
const prinPoarta = leagaPoarta(anuntaAcum);
leagaUrme((id, e) => publica(id, e));

/** O acțiune din raportul săptămânal, cerută dintr-un buton. Nu trece prin model: întreabă cu același card de acord și abia apoi o face. */
export function actiuneRaport({ raport, id: propunere }, deLa) {
  const d = descriereActiune(raport, propunere), id = randomUUID(); // aruncă dacă propunerea nu există sau nu are acțiune
  const l = { id, text: d.text, deLa, la: new Date().toISOString(), decizie: null, agent: null, unealta: null, curent: '', tampon: '', ceas: null, intrebari: [], opreste: new AbortController() };
  lucrari.set(id, l); publica(id, { tip: 'cerere', text: l.text, deLa, la: l.la });
  executa(l, { lucru: async ({ emite, cereAcord }) => {
    emite({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv: 'acțiune din raportul săptămânal', portofel: 'gratuit', dece: '' });
    const r = await cereAcord('raport', { text: d.detalii }, { signal: l.opreste.signal, intrebare: d.titlu });
    if (r.behavior !== 'allow') return emite({ tip: 'gata', raspuns: 'Bine, nu am atins nimic.' });
    emite({ tip: 'unealta', nume: 'curățenie' }); emite({ tip: 'gata', raspuns: await aplica(raport, propunere) });
  } });
  return { tip: 'primit', id };
}

/** O întrebare pusă de Jarvis din proprie inițiativă (de exemplu „Fac o previzualizare pentru telefon?”). Nu trece prin model: apare cu același card de acord pe toate ecranele (pe telefon, ca notificare cu Da și Nu), iar `fa()` rulează doar după Da și întoarce răspunsul. */
export function intreabaSiFa({ text, titlu, detalii = '', motiv = 'întrebare de la Jarvis', unealta = '', fa, altfel = 'Bine, las așa.' }) {
  const id = randomUUID(), l = { id, text: String(text).slice(0, 400), deLa: 'calculator', la: new Date().toISOString(), decizie: null, agent: null, unealta: null, curent: '', tampon: '', ceas: null, intrebari: [], opreste: new AbortController() };
  lucrari.set(id, l); publica(id, { tip: 'cerere', text: l.text, deLa: l.deLa, la: l.la });
  executa(l, { lucru: async ({ emite, cereAcord }) => {
    emite({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv, portofel: 'gratuit', dece: '' });
    const r = await cereAcord('jarvis', { text: detalii }, { signal: l.opreste.signal, intrebare: titlu });
    if (r.behavior !== 'allow') return emite({ tip: 'gata', raspuns: altfel });
    if (unealta) emite({ tip: 'unealta', nume: unealta }); emite({ tip: 'gata', raspuns: await fa() });
  } });
  return id;
}

async function executa(l, { autonom, conversatie, lucru }) {
  const { id } = l; let gata = false; l.autonom = autonom === true; l.telefon = { permis: false };
  // Textul vine literă cu literă; îl adunăm puțin, ca telefonul să nu primească sute de mesaje.
  const goleste = () => { clearTimeout(l.ceas); l.ceas = null; if (!l.tampon) return; const bucata = l.tampon; l.tampon = ''; l.curent += bucata; publica(id, { tip: 'text', bucata }); };
  const incheie = (raspuns, eroare, cost = 0) => {
    if (gata) return;
    // Speculativă: încheierea așteaptă confirmarea; retrasă, nu se mai încheie deloc.
    if (l.speculativ && !l.speculativ.confirmat) { gata = true; l.speculativ.p.then(() => { gata = false; incheie(raspuns, eroare, cost); }, retrasa); return; }
    gata = true; goleste();
    for (const q of [...l.intrebari]) acorduri.get(q.id)?.(false);
    const { tip, pasi, sigur, aplicatie, actiune, intrebare, doarAbonament, treapta, ...d } = l.decizie ?? {};
    let meta = null; try { meta = metaPentru(id); } catch (e) { console.error(e); }
    try { adauga({ id, la: l.la, deLa: l.deLa, cerere: l.text, ...(l.original ? { original: l.original } : {}), raspuns, ...(eroare ? { eroare: true } : {}), ...d, cost, ...(meta ? { meta } : {}) }); } catch (e) { console.error(e); }
    try { laIncheiere({ id, cerere: l.text, raspuns, deLa: l.deLa, eroare }); } catch (e) { console.error(e); }
    if (l.pc) pc.gata(id).catch((e) => console.error(e));
    lucrari.delete(id); terminate.add(id); if (terminate.size > 500) terminate.delete(terminate.values().next().value);
    publica(id, eroare ? { tip: 'eroare', mesaj: raspuns } : { tip: 'gata', raspuns: scurt(raspuns, RASPUNS), cost });
  };
  const emite = (e) => {
    if (gata) return;
    if (e.tip === 'text') { l.tampon += e.bucata; l.ceas ??= setTimeout(goleste, 120); return; }
    goleste();
    if (e.tip === 'gata') return incheie(e.raspuns, false, e.cost);
    if (e.tip === 'eroare') return incheie(e.mesaj, true);
    if (e.tip === 'decizie') l.decizie = e; else if (e.tip === 'pas') l.agent = e.agent; else if (e.tip === 'unealta') { l.unealta = e.nume; l.curent = ''; if (e.agent) l.agent = e.agent; }
    publica(id, e);
  };
  const cereAcord = (unealta, intrare, o) => new Promise((raspunde) => {
    // Curățarea cerută de model prin unealtă: cardul arată ce scrie în raport, nu ce a scris modelul.
    let dinRaport = null; if (unealta === 'mcp__jarvis__aplica_curatare') { try { dinRaport = descriereActiune(intrare?.raport, intrare?.id); } catch {} }
    const q = { id: randomUUID(), titlu: dinRaport?.titlu ?? titluAcord(unealta, o), detalii: dinRaport?.detalii ?? detaliiAcord(intrare), ...(o.voce ? { voce: String(o.voce).slice(0, 200) } : {}), ...(o.urgent ? { urgent: true } : {}), ...(o.reteta ? { reteta: { nume: String(o.reteta.nume ?? '').slice(0, 80), pas: String(o.reteta.pas ?? '').slice(0, 12) } } : {}), ...(acordCuVocea(unealta, intrare, { foldere: [config().folder] }) ? {} : { faraVoce: true }) }; // urgent: trece și de „nu deranja”; faraVoce: în modul cască nu se răspunde cu „da” spus (clase-actiuni.mjs)
    const inchide = (da, motiv) => { if (!acorduri.delete(q.id)) return; clearTimeout(ceas); if (da && dinRaport) { try { daAcord(intrare?.raport, intrare?.id); } catch { da = false; motiv = 'Propunerea nu mai există în raport.'; } } l.intrebari = l.intrebari.filter((x) => x !== q); publica(id, { tip: 'acord-inchis', acord: q.id }); try { legat.laAcord?.({ lucrare: id, titlu: q.titlu, da: !!da }); } catch (e) { console.error(e); } raspunde(da ? { behavior: 'allow', updatedInput: intrare } : { behavior: 'deny', message: motiv }); };
    const ceas = setTimeout(() => inchide(false, 'Utilizatorul nu a răspuns în 10 minute.'), 600_000);
    acorduri.set(q.id, (da) => { if (da === 'opreste') { inchide(false, 'Utilizatorul a oprit toată lucrarea.'); try { l.opreste.abort(); } catch {} return; } inchide(da, 'Utilizatorul a spus nu. Nu încerca pe altă cale.'); });
    o.signal.addEventListener('abort', () => inchide(false, 'Oprit.'));
    goleste(); l.intrebari.push(q); publica(id, { tip: 'acord', acord: q });
  });
  l.cereAcord = cereAcord;
  const confirmare = l.speculativ ? () => l.speculativ.p : null;
  let plecat = false; const retrasa = () => { if (plecat) return; plecat = true; clearTimeout(l.ceas); for (const q of [...l.intrebari]) acorduri.get(q.id)?.(false); lucrari.delete(id); terminate.add(id); publica(id, { tip: 'retras' }); };
  try { await (lucru ? lucru({ emite, cereAcord }) : ruleaza(l.text, { autonom, conversatie, emite, cereAcord, opreste: l.opreste, lucrare: id, deLa: l.deLa, confirmare, vorbit: l.vorbit === true })); if (!gata) incheie('Nu am primit niciun răspuns.', true); }
  catch (e) {
    if (l.opreste.signal.reason === 'retras') { gata = true; return retrasa(); }
    const oprit = l.opreste.signal.reason === 'utilizator'; if (!oprit) console.error(e); incheie(oprit ? 'M-am oprit.' : 'A apărut o eroare: ' + String(e.message).slice(0, 300), true); }
}

/* ---------- Telefonul cu aplicația Jarvis pentru Android ---------- */
export const telefon = creeazaTelefon({ publica, fisier: join(PRIVAT, 'telefon-stare.json') });
/** Un pas pe telefon, cerut de unealta `telefon` a unei lucrări în curs. Acordul, unde trebuie, apare în lucrarea aceea. */
export async function pasTelefon(idLucrare, cerere) {
  const l = lucrari.get(lucrareReala(String(idLucrare ?? ''))); // un proces pornit dinainte are numărul lui
  if (!l?.cereAcord) return { ok: false, cod: 'eroare', mesaj: 'Cererea din care venea pasul acesta s-a încheiat.' };
  return telefon.pas({ id: l.id, autonom: l.autonom, cereAcord: l.cereAcord, semnal: l.opreste.signal, telefon: l.telefon, arata: (x) => Masca.arataPentru(l.id, x) }, cerere);
}
/** telefon-stare: aplicația de pe telefon spune ce poate. Ecranele află doar dacă s-a schimbat ceva de arătat. */
export function stareTelefon(info) { if (telefon.primesteStare(info)) publica(null, { tip: 'telefon-stare' }); }

/* ---------- Ecranul calculatorului (pc-control.mjs) ---------- */
// Tasta de oprire sau Esc: se opresc pe loc lucrările care folosesc ecranul. Celelalte merg mai departe.
export const pc = pornestePC({ publica, laOprire: () => { for (const l of lucrari.values()) if (l.pc) l.opreste.abort('utilizator'); } });
/** Un pas pe ecranul calculatorului, cerut de unealta `pc` a unei lucrări în curs. Acordul și pauza apar în lucrarea aceea. */
export async function pasPC(idLucrare, cerere) {
  const l = lucrari.get(lucrareReala(String(idLucrare ?? '')));
  if (!l?.cereAcord) return { ok: false, cod: 'eroare', mesaj: 'Cererea din care venea pasul acesta s-a încheiat.' };
  // „Ce e pe ecran”: cererea doar privește, deci orice pas care ar schimba ceva e refuzat aici, oricât ar insista modelul.
  if (l.doarPrivit && !CITIRE.has(cerere?.actiune)) return { ok: false, cod: 'doar-privit', mesaj: 'În cererea asta doar te uiți la ecran. Nu apăsa, nu scrie și nu schimba nimic; răspunde din ce vezi.' };
  // Prima privire pe ecran: întâi omul află ce se întâmplă cu capturile și dă acordul (o dată, ținut minte cu data; se retrage din Setări › Confidențialitate).
  if (!acorduriLegale.are('ecran')) { semnaleaza({ tip: 'acord-legal', fel: 'ecran' }); return { ok: false, cod: 'fara-acord', mesaj: 'Întâi e nevoie de acordul tău pentru lucrul pe ecran: ți l-am arătat în pagina Jarvis. După ce apeși „Sunt de acord”, cere din nou.' }; }
  return pc.pas({ id: l.id, autonom: l.autonom === true, cereAcord: l.cereAcord, semnal: l.opreste.signal, pc: (l.pc ??= {}) }, cerere);
}
// „Continuă”, spus sau scris cât lucrul pe ecran e în pauză: reia lucrarea aceea, nu pornește alta.
const CONTINUA = /^\s*(?:(?:hei|hey|ok)\s+)?(?:jarvis[\s,.!]*)?(?:continu[aă]|po[țt]i continua|mergi mai departe|reia|d[aă]-i drumul|continue|go on)[\s.!]*$/i;
function reiaPC(id, text, deLa) {
  const l = { id, text, deLa, la: new Date().toISOString(), decizie: null, agent: null, unealta: null, curent: '', tampon: '', ceas: null, intrebari: [], opreste: new AbortController() };
  lucrari.set(id, l); publica(id, { tip: 'cerere', text, deLa, la: l.la });
  executa(l, { lucru: async ({ emite }) => { emite({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv: 'reia lucrul de pe ecran', portofel: 'gratuit', dece: '' }); emite({ tip: 'gata', raspuns: pc.continua() ? 'Continui.' : 'Nu mai era nimic în pauză.' }); } });
  return { tip: 'primit', id };
}
/** Acordul se poate da de pe orice ecran; primul răspuns contează. */
// `da`: true, false sau „opreste” (oprește toată lucrarea, de exemplu o rețetă).
export const acord = (id, da) => { const f = acorduri.get(id); f?.(da === 'opreste' ? 'opreste' : da === true); return !!f; };
export const opresteTot = () => { for (const l of lucrari.values()) l.opreste.abort('utilizator'); return lucrari.size; };
export function puneAutonom(v) { dinInterfata({ autonom: v === true }); publica(null, { tip: 'autonom', v: v === true }); }

/** O setare schimbată de pe un ecran: o află toate. `dePe` spune ce are voie să schimbe ecranul acela. */
export function schimbaSetari(o, dePe = 'calculator') { const s = puneSetari(o, dePe); publica(null, { tip: 'setari', setari: s }); return s; }

/** Agent pornit sau oprit de pe un ecran: îl află toate. */
export function puneAgent(id, pornit) { const r = comutaAgent(String(id ?? ''), pornit === true); publica(null, { tip: 'agent-comutat', agent: r.id, oprit: r.oprit }); return { tip: 'agent-comutat', agent: r.id, oprit: r.oprit }; }

/** Pagina de telefon dinainte de versiunea 1.1 cere răspunsul pe aceeași legătură. */
export async function mesajVechi({ text, autonom }, emite, semnal) {
  const de = n, sfarsit = new AbortController(); semnal?.addEventListener('abort', () => sfarsit.abort());
  let id; try { ({ id } = trimite({ text, autonom }, 'telefon')); } catch (e) { return emite({ tip: 'eroare', mesaj: e.message }); }
  await urmareste({ epoca, de }, ({ lista = [] }) => { for (const { n: _, id: x, ...e } of lista) {
    if (x !== id || e.tip === 'cerere') continue;
    emite(e.tip === 'acord' ? { tip: 'acord', ...e.acord } : e.tip === 'acord-inchis' ? { tip: 'acord-inchis', id: e.acord } : e);
    if (e.tip === 'gata' || e.tip === 'eroare') sfarsit.abort();
  } }, { semnal: sfarsit.signal });
}

import { creeazaGraf } from './graf.mjs';
import { aplicaLimba, dinServer, inLei, limba, limbaAscultare, numeAgent, puneCurs, puneLimba, t as T } from './i18n.mjs';
import { creeazaRaport } from './raport.mjs';
import { asteptareTacere, curata, cheamaJarvis, corecteazaNumele, textRostit } from './router.mjs';
import { scena } from './scena.mjs';
import { creeazaSetari } from './setari.mjs';
import { paragrafe } from './text.mjs';
import { creeazaVoceLocala } from './voce-locala.mjs';
import { creeazaVoceJarvis, primaFraza } from './voce-jarvis.mjs';
import { creeazaPaznic, eOprire } from './intrerupere.mjs';
import { creeazaAcorduriTelefon, notificariWeb } from './acorduri-telefon.mjs';
import * as mici from './mici.mjs';
import * as idei from './idei.mjs';
import './texte-flux.mjs';
import * as media from './media.mjs';
import { leagaAcorduri } from './acorduri-legal.mjs';
import * as teren from './teren.mjs';
import * as casca from './casca.mjs';
import * as atelier from './atelier.mjs';
import { creeazaActivitate } from './activitate.mjs';
import { creeazaCautare, creeazaUrmeaza, turul } from './cauta.mjs';
import { deschideClienti, deschideGust } from './evidenta.mjs';
import { MODULE } from './module.mjs';
import './texte-locuri.mjs';
const PC = ['127.0.0.1', 'localhost'].includes(location.hostname), tactil = matchMedia('(pointer: coarse)').matches;
// Acordurile de la prima folosire (microfon, ecran, notificări, ce pleacă de pe calculator): acorduri-legal.mjs.
const acL = leagaAcorduri({ cere: (cale, date) => local(cale, date), pePC: PC });
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const h = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Stare ---------- */
let st = 'repaus', mod = 'scris', vocea = 'Emil', tura = 0;
function pune(s) { st = scena.st = s; document.body.dataset.st = s; $('#stare').textContent = T('st.' + s); }

/* ---------- Aspectul și limba: din Setări, aceleași pe toate ecranele ---------- */
// Ultimele valori se țin și în browser, ca pagina să pornească direct cu tema și limba alese.
const sistemLuminos = matchMedia('(prefers-color-scheme: light)');
let S = { limba: 'ro', tema: 'intunecat', text: 'normal', voce: { nume: 'Emil', viteza: 1.05, sensibilitate: 0.5, tasta: '', intrerupere: false, ro: '', en: '', efect: false, invata: true }, mod: 'automat', plata: 'automat', notificari: {}, local: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem('jarvis-aspect') ?? '{}')); } catch {}
function aplicaAspectul() {
  const luminos = S.tema === 'luminos' || (S.tema === 'sistem' && sistemLuminos.matches), r = document.documentElement;
  r.dataset.tema = luminos ? 'luminos' : 'intunecat'; r.dataset.text = S.text; scena.luminos = luminos;
  const fond = getComputedStyle(r).getPropertyValue('--fond').trim(); if (fond) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fond); // bara browserului ia culoarea fondului din temă
}
sistemLuminos.addEventListener('change', aplicaAspectul);
/** Limba s-a schimbat: textele fixe din pagină și cele care depind de stare se rescriu. */
function aplicaTextele() {
  puneLimba(S.limba); aplicaLimba(); pune(st); puneLiber(liber); camp.placeholder = MODURI()[mod]; puneZilele(); if (ultimaDecizie) arata(ultimaDecizie); if (stareJ) arataConturile(stareJ); puneRetea(); punctRaport(!$('#raport-punct').hidden); setari.redeseneaza(); mici.laLimba(); media.laLimba(); teren.laLimba(); atelier.laLimba();
  if (stareJ) { agentiPusi = ''; puneAgentii(stareJ.agenti); } graf.laLimba(); raport.laLimba(); activitate.laLimba(); urmeaza.deseneaza();
}
function aplicaSetari(nou) {
  const veche = S.limba; S = { ...S, ...nou }; puneCurs(Number(S.cursLei)); try { localStorage.setItem('jarvis-aspect', JSON.stringify({ limba: S.limba, tema: S.tema, text: S.text })); } catch {}
  aplicaAspectul(); if (S.limba !== veche) aplicaTextele();
  if (S.voce.nume !== vocea) { vocea = S.voce.nume; marcheazaVocea(); }
  trezire?.prag?.(1 - S.voce.sensibilitate);
  $$('[data-rulare]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rulare === S.mod)); $$('[data-plata]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.plata === S.plata));
  puneRetea();
}
const linisteste = () => pune(ocupat() ? 'gandesc' : 'repaus');
let ceasAnunt = null;
/** Un mesaj scurt sub antet. Dispare singur, dacă nu descrie o stare care ține. */
function anunta(m, ramane) {
  const e = $('#legatura'); clearTimeout(ceasAnunt); e.textContent = m;
  if (m && !ramane) ceasAnunt = setTimeout(() => { if (e.textContent === m) e.textContent = ''; }, 9000);
}

let agentiPusi = '';
function puneAgentii(lista) {
  const semn = JSON.stringify(lista); if (semn === agentiPusi) return; agentiPusi = semn;
  $$('#agenti ul').forEach((u) => u.replaceChildren());
  for (const a of lista) { const li = h('li', a.oprit ? 'oprit' : ''); li.id = 'ag-' + a.id; li.append(h('span', '', numeAgent(a))); $('#agenti .val' + (a.val === 2 ? 2 : 1)).append(li); }
  $('#al2lea').hidden = !lista.some((a) => a.val === 2);
}
function activ(id) { $$('#agenti li').forEach((l) => l.classList.toggle('activ', l.id === 'ag-' + id)); }

/* ---------- Conversația ---------- */
// Fiecare cerere e o „tură”: ce ai spus, ce face Jarvis acum, ce a răspuns. Aceeași pe toate ecranele, recunoscută după id.
const zona = $('#discutie'), turele = new Map();
const loc = () => (limba() === 'en' ? 'en-GB' : 'ro-RO');
const ora = (la) => new Date(la).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
function numeZi(z) {
  const azi = new Date(), ieri = new Date(); ieri.setDate(azi.getDate() - 1);
  return z === azi.toDateString() ? T('zi.azi') : z === ieri.toDateString() ? T('zi.ieri') : new Date(z).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
}
// Dacă ai derulat în sus ca să citești, un mesaj nou nu te trage înapoi jos.
let lipit = true;
zona.addEventListener('scroll', () => { lipit = zona.scrollHeight - zona.scrollTop - zona.clientHeight < 80; });
function jos(sigur) { if (sigur) lipit = true; if (lipit) zona.scrollTop = zona.scrollHeight; }
new ResizeObserver(() => jos()).observe(zona);

// Un mesaj rostit și corectat din ce a învățat Jarvis despre vorbirea ta: ce a auzit de fapt se vede ținând cursorul pe el.
function puneOriginal(p, original) { if (original) { p.title = T('asculta.corectat', original); p.classList.add('corectat'); } return p; }
function turaNoua(id, { text, original, la, deLa, anunt }, inainteDe = null) {
  const el = h('article', 'tura' + (anunt ? ' anunt' : '')); el.dataset.zi = new Date(la).toDateString();
  // Un anunț e ceva spus de Jarvis din proprie inițiativă: nu are partea „tu”.
  if (anunt) el.append(h('p', 'cand', 'Jarvis, ' + ora(la))); else el.append(puneOriginal(h('p', 'tu', text), original), h('p', 'cand', ora(la) + (deLa && (deLa === 'calculator') !== PC ? T('de.pe', T('dev.' + (deLa === 'telefon' ? 'telefon' : 'calculator'))) : '')));
  const t = { id, el, lucreaza: false, netrimisa: false, curent: '', viu: null }; turele.set(id, t); $('#ture').insertBefore(el, inainteDe); return t;
}
function incepe(t) { t.lucreaza = true; t.el.classList.add('lucreaza'); t.el.querySelectorAll('.alarma').forEach((x) => x.remove()); }
// Sub fiecare răspuns: cine a răspuns și din ce s-a plătit, de exemplu „Haiku 5.5 · credit plătit · $0.0007”.
function sursa(m) {
  if (!m?.model || !['gratuit', 'api', 'abonament', 'chatgpt', 'openai'].includes(m.portofel)) return '';
  const model = m.model === 'Local' ? T('model.local') + (m.modelLocal ? ' (' + m.modelLocal + ')' : '') : m.model === 'Fără model' ? T('model.faramodel') : m.model;
  return [m.model === 'Fără model' ? '' : T('l.ai'), model, T('sursa.' + m.portofel), m.portofel === 'api' && m.cost > 0 ? '$' + (m.cost < 0.01 ? m.cost.toFixed(4) : m.cost.toFixed(2)) + (m.cost >= 0.01 ? ' (' + inLei(m.cost) + ')' : '') : ''].filter(Boolean).join(' · ');
}
function incheie(t, text, eroare, meta) {
  scrieUmplutura(t, ''); t.viu?.remove(); Object.assign(t, { viu: null, curent: '', lucreaza: false, netrimisa: false }); t.el.classList.remove('lucreaza'); t.el.querySelectorAll('.acord, .alarma').forEach((x) => x.remove());
  if (eroare) t.el.append(h('p', 'jarvis alarma', text)); else t.el.append(...paragrafe(text));
  const s = eroare ? '' : sursa(meta); if (s) t.el.append(h('p', 'sursa', s));
  idei.subRaspuns(t.el, t.id, meta, eroare); // „conținut din afară” și „Analiză” (idei.mjs)
}
// Umplutura scrisă: „Mă uit acum.” apare pe loc sub cerere, în orice mod (și în Scris), cât lucrează o cerere mare sau caută pe internet.
// Pleacă la primul text al răspunsului. Cu voce se spune doar în Conversație (umple, mai jos).
function scrieUmplutura(t, fraza) {
  if (!fraza || t.terminata || t.curent) { t.umplutura?.remove(); t.umplutura = null; return; }
  if (!t.umplutura) t.el.append(t.umplutura = h('p', 'jarvis viu umplutura')); t.umplutura.textContent = fraza;
}
function scrieViu(t) {
  if (!t.curent) { t.viu?.remove(); t.viu = null; return; }
  if (!t.viu) t.el.append(t.viu = h('p', 'jarvis viu')); t.viu.textContent = t.curent.replace(/\*\*/g, '');
}
function puneZilele() {
  $$('#ture .zi').forEach((x) => x.remove()); let z = null;
  for (const el of $$('#ture .tura[data-zi]')) if (el.dataset.zi !== z) { z = el.dataset.zi; el.before(h('p', 'zi', numeZi(z))); }
}

// Ce aude microfonul, până se hotărăște dacă e o cerere.
let auzit = null;
function scrieAuzit(text) { if (!auzit) $('#ture').append(auzit = h('article', 'tura')); auzit.replaceChildren(h('p', 'tu viu', text)); jos(true); }
function stergeAuzit() { auzit?.remove(); auzit = null; }

let ultimaDecizie = null;
function arata(d) {
  if (!d?.model) return; ultimaDecizie = d; const peLocal = d.motor === 'local';
  $('#model').textContent = d.model === 'Local' ? T('model.local') : d.model === 'Fără model' ? T('model.faramodel') : d.model; $('#efort').textContent = peLocal ? d.modelLocal ?? '' : d.effort ? T('model.efort', d.effort) : T('model.fara');
  $$('#scara i').forEach((e, i) => e.classList.toggle('da', i <= (peLocal ? 0 : d.nivel ?? -1)));
  const motiv = dinServer(d.motiv ?? ''), dece = dinServer(d.dece ?? ''); // texte fixe ale routerului, arătate în limba aleasă
  $('#motiv').textContent = motiv ? motiv[0].toUpperCase() + motiv.slice(1) + '.' : '';
  const din = d.portofel === 'api' && stareJ && !stareJ.areCredit ? T('plata.cheie') : ['gratuit', 'api', 'abonament', 'chatgpt', 'openai'].includes(d.portofel) ? T('plata.' + d.portofel) : '';
  $('#portofel').textContent = din + (dece ? ': ' + dece + '.' : '.');
}

/* ---------- Legătura cu creierul ---------- */
const OPRIT = () => T('oprit');
const cere = (cale, date) => fetch(cale, { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify(date ?? {}) });
async function local(cale, date) {
  let r; try { r = await (date ? cere(cale, date) : fetch(cale)); } catch { throw new Error(OPRIT()); }
  const o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? T('gresit')); return o;
}
// Pe PC vorbește direct cu serverul local. Pe telefon, același lucru trece criptat prin releu.
let leg = {
  stare: () => local('/api/stare'), sesiune: () => local('/api/sesiune'), proiecte: () => local('/api/proiecte'), conversatii: (cautare) => local('/api/conversatii', { cautare }),
  trimite: (m) => local('/api/trimite', m), istoric: async (inainte) => (await local('/api/istoric', { inainte })).lista,
  agenti: () => local('/api/agenti'), agent: (id) => local('/api/agent', { id }), comutaAgent: (id, pornit) => local('/api/agent/comuta', { id, pornit }), echipa: (ce, date) => local('/api/echipa', { ce, date }),
  punte: (ce, date) => local('/api/punte', { ce, date }),
  flux: (ce, date) => local('/api/flux', { ce, date }),
  raport: (id, vazut) => local('/api/raport', { id, vazut }), raportActiune: (raport, id) => local('/api/raport/actiune', { raport, id }), raportAcum: () => local('/api/raport/acum', {}), raportSetari: (s) => local('/api/raport/setari', s),
  setari: (pune, alt) => local('/api/setari', { ...(pune ? { pune } : {}), ...(alt ?? {}) }), memorie: () => local('/api/memorie', {}),
  // Vocea lui Jarvis: sunetul unei fraze, cu vocea aleasă de calculator după limbă. Ce a învățat despre vorbire: citire și ștergere.
  voce: async (o) => { const r = await cere('/api/voce/spune', o).catch(() => { throw new Error(OPRIT()); }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).mesaj ?? T('gresit')); return { audio: await r.arrayBuffer(), voce: r.headers.get('x-voce') ?? '', motor: r.headers.get('x-motor') ?? '', ms: Number(r.headers.get('x-ms')) || 0, cache: r.headers.get('x-cache') === '1' }; },
  vorbire: (o) => local('/api/vorbire', o ?? {}),
  autonom: (v) => local('/api/autonom', { v }), incalzeste: (autonom) => cere('/api/incalzeste', { autonom }), acord: (id, da) => cere('/api/acord', { id, da }), opreste: () => cere('/api/stop'),
  confirma: (id) => local('/api/confirma', { id }), retrage: (id) => local('/api/retrage', { id }),
  async *urmareste({ epoca, n }) {
    const cititor = (await cere('/api/urmareste', { epoca, de: n })).body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
    for (;;) { const { done, value } = await cititor.read(); if (done) return; rest += value; const linii = rest.split('\n'); rest = linii.pop(); for (const l of linii) if (l) yield JSON.parse(l); }
  },
};
// Pagina Agenți vorbește cu calculatorul prin legătura de acum (pe telefon ea se schimbă după pornire).
// Echipa: agenții pe carduri. „Vorbește cu …” pune începutul cererii în câmp, pe Acasă; paginile unui agent deschid foaia lui, doar pe partea lui.
const graf = creeazaGraf({ leg: { agenti: () => leg.agenti(), agent: (id) => leg.agent(id), comutaAgent: (id, p) => leg.comutaAgent(id, p), echipa: (ce, d) => leg.echipa(ce, d) },
  setariAgent: (id) => setari.pentruAgent(id), laClaudeCode: () => deschideFluxul('cc'), laPagina: (p, titlu) => deschidePagina(p, titlu), laVorbeste: (t) => { arataVederea(null); puneText(t); camp.focus(); } });
/** O pagină a unui agent: aceeași foaie ca peste tot, fără celelalte file, cu titlul paginii. */
async function deschidePagina(p, titlu) {
  inchidePanourile();
  if (p.foaie === 'teren') teren.deschide(p.fila, { doar: p.parte ?? null, fel: p.fel ?? null });
  else if (p.foaie === 'atelier') atelier.deschide(p.fila, { sablon: p.sablon ?? null });
  else if (p.foaie === 'media') media.deschide(p.fila);
  else if (p.foaie === 'flux') await deschideFluxul(p.fila);
  else if (p.foaie === 'noaptea') await deschideNoaptea();
  else if (p.foaie === 'clienti') await deschideClienti();
  else if (p.foaie === 'gust') await deschideGust();
  const f = $('#sertar'); if (!f.open) return;
  f.classList.add('una'); const ti = f.querySelector('#sertar-titlu'); if (ti && titlu) ti.textContent = titlu;
  f.addEventListener('close', () => f.classList.remove('una'), { once: true });
}
const calendar = (ce, date = {}) => (PC ? local('/api/atelier', { ce, date }) : leg.mici('atelier', { ce, date }));
const activitate = creeazaActivitate({ calendar, istoric: () => leg.istoric(), costuri: () => (PC ? local('/api/costuri') : leg.mici('costuri')), numara: () => graf.numara(),
  laDiscutie: () => arataVederea(null), laConversatii: () => $('#b-conversatii').click(), laCosturi: () => mici.costuri(), laRaport: () => arataVederea('raport'), opreste: () => $('#opreste').click(),
  laCalendar: () => deschidePagina(MODULE.find((m) => m.id === 'calendar').pagini[0], T('ag.calendar.p.programari')) });
const urmeaza = creeazaUrmeaza({ numara: () => graf.numara(), puneText: (t) => { puneText(t); camp.focus(); }, laActivitate: () => arataVederea('activitate'), gol: () => !$('#ture').children.length,
  programate: async () => ((await calendar('stare')).programate?.lista ?? []).filter((x) => x.pornit && x.urmatoarea && x.urmatoarea - Date.now() < 7 * 864e5).sort((a, b) => a.urmatoarea - b.urmatoarea).slice(0, 3).map((x) => ({ descriere: x.descriere, la: x.urmatoarea })) });
function punctRaport(v) { $('#raport-punct').hidden = !v; $('#b-raport').setAttribute('aria-label', v ? T('b.raport.nou') : T('b.raport')); }
const raport = creeazaRaport({ leg: { raport: (id, v) => leg.raport(id, v), raportActiune: (r, id) => leg.raportActiune(r, id), raportAcum: () => leg.raportAcum(), raportSetari: (s) => leg.raportSetari(s) }, pePC: PC, laDiscutie: () => arataVederea(null), laPunct: punctRaport, nativ: window.JarvisAndroid });
let liber = false;
function puneLiber(v) {
  liber = v; $$('[data-liber]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.liber === '1') === v));
  $('#permisiuni-nota').textContent = v ? T('liber.da') : T('liber.nu');
}
$$('[data-liber]').forEach((b) => b.onclick = () => { const v = b.dataset.liber === '1', vechi = liber; puneLiber(v); leg.autonom(v).catch((e) => { puneLiber(vechi); anunta(e.message); }); });

let stareJ = null;
// Ce a învățat calculatorul despre vorbirea ta: cuvintele date recunoașterii și cât se așteaptă după tăcere.
let vorb = { hotwords: [], tacere: { scurt: 1200, lung: 2000, local: 1100, scurtSens: 600 } };
const numeMotor = { claude: 'Claude', chatgpt: 'ChatGPT' };
async function arataStarea() {
  let s; try { s = stareJ = await leg.stare(); } catch (e) { if (PC) anunta(e.message, true); return; }
  puneAgentii(s.agenti);
  if (!s.proprii) return anunta(T('nota.vechi'), true);
  if (s.setari) aplicaSetari(s.setari);
  if (s.vorbire) vorb = { hotwords: s.vorbire.hotwords ?? [], tacere: { ...vorb.tacere, ...s.vorbire.tacere } };
  $('#nota').textContent = s.conectat || (s.local?.disponibil && s.mod !== 'internet') ? '' : T('nota.neconectat');
  if (PC) anunta('');
  $('#b-proiecte').hidden = !s.proprii.proiecte; $('#b-conversatii').hidden = !s.proprii.conversatii;
  if (!raport.deschis) punctRaport(s.raportNou === true);
  arataConturile(s); puneRetea();
}
function arataConturile(s) {
  const randuri = [numeMotor[s.motor] ? T(s.conectat ? 'cont.conectat' : 'cont.neconectat', numeMotor[s.motor]) : '',
    s.api ? (s.areCredit ? T('cont.credit', Math.round(s.creditApi)) : T('cont.cheltuit', s.cheltuit.toFixed(2), s.plafon)) : '',
    s.ore5 != null ? T('cont.ore5', Math.round(s.ore5)) : '',
    s.local ? (s.local.disponibil ? T('cont.local.da', s.local.model) : T('cont.local.nu')) : '',
    s.coada ? T('cont.coada', s.coada) : ''].filter(Boolean);
  $('#conturi').replaceChildren(...randuri.map((x) => h('li', '', x)));
  $('#g-plata').hidden = s.motor !== 'claude';
}
// Semnul de lângă nume: „Offline” când nu se ajunge la internet, „Local” când modul Local e ales de om.
function puneRetea() {
  const e = $('#retea'), offline = stareJ && stareJ.online === false, local = S.mod === 'local';
  e.hidden = !offline && !local; e.textContent = offline ? T('retea.offline') : T('retea.local'); e.dataset.fel = offline ? 'offline' : 'local';
  e.title = offline ? (stareJ.local?.disponibil && S.mod !== 'internet' ? T('retea.offline.local') : T('retea.offline.fara')) : T('retea.local.nota');
  $('#rulare-nota').textContent = local ? (stareJ?.local?.disponibil === false ? T('rulare.local.lipsa') : T('rulare.local')) : offline ? e.title : S.mod === 'internet' ? T('rulare.internet') : T('rulare.automat');
}
$$('[data-rulare]').forEach((b) => b.onclick = () => leg.setari({ mod: b.dataset.rulare }).then((r) => aplicaSetari(r.setari), (e) => anunta(e.message)));
$$('[data-plata]').forEach((b) => b.onclick = () => leg.setari({ plata: b.dataset.plata }).then((r) => aplicaSetari(r.setari), (e) => anunta(e.message)));

function cardAcord(t, q) {
  if (document.getElementById('acord-' + q.id)) return;
  // Un pas de rețetă are trei răspunsuri: Da, Sari pasul și Oprește rețeta (pe calculator; telefonul trimite doar da sau nu).
  const r = q.reteta && PC ? q.reteta : null;
  const d = h('div', 'acord'), da = h('button', 'da', T('acord.da')), nu = h('button', '', r ? T('lc.acord.sari') : T('acord.nu')), stop = r ? h('button', '', T('lc.acord.opreste')) : null, gresit = h('p', 'alarma');
  d.id = 'acord-' + q.id; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', T('acord.eticheta'));
  const butoane = [da, nu, stop].filter(Boolean), raspund = (v) => { for (const b of butoane) b.disabled = true; gresit.textContent = ''; leg.acord(q.id, v).catch((x) => { for (const b of butoane) b.disabled = false; gresit.textContent = PC ? OPRIT() : x.message; }); };
  da.onclick = () => raspund(true); nu.onclick = () => raspund(false); if (stop) stop.onclick = () => raspund('opreste');
  d.append(r ? h('p', 'nota', T('lc.acord.reteta', r.nume, r.pas)) : '', h('div', '', dinServer(q.titlu)), h('pre', '', String(q.detalii ?? '').slice(0, 3000) + (String(q.detalii ?? '').length > 3000 ? `\n… (+${String(q.detalii).length - 3000})` : '')), ...butoane, gresit); t.el.append(d); jos(true);
}

/* ---------- Ce vine de la calculator ---------- */
// Răspunsul se aude doar pe ecranul de pe care ai cerut; pe celelalte apare scris.
const mele = new Map(); // id → tura de voce
const ocupat = () => [...turele.values()].some((t) => t.lucreaza);
function arataOcupat() {
  const o = ocupat(); $('#opreste').hidden = !o; acorduriTel?.lucru(o);
  if (!o) { $('#lucru').textContent = ''; activ(null); if (st === 'gandesc') pune('repaus'); } else if (st === 'repaus') pune('gandesc');
}
let acorduriTel = null; // cardurile de acord ca notificări, doar pe telefon
let widgetTel = null, ultimaSesiune = null; // widgetul aplicației Android
let android = null; // legătura cu aplicația Jarvis pentru Android; rămâne null în orice browser obișnuit
// Cererea speculativă: evenimentele ei se țin deoparte până e confirmată (atunci se joacă pe ecran) sau retrasă (atunci se aruncă).
const amanate = new Map(), plecate = new Map(); let spec = null; // id → promisiunea trimiterii dinainte
function aplica(e) {
  if (e.tip === 'retras') { amanate.delete(e.id); const t = turele.get(e.id); if (t) { t.el.remove(); turele.delete(e.id); } mele.delete(e.id); return arataOcupat(); }
  if (e.id && amanate.has(e.id)) return void amanate.get(e.id).push(e);
  graf.eveniment(e); activitate.eveniment(e); urmeaza.eveniment(e); raport.eveniment(e); setari.eveniment(e); acL.eveniment(e); acorduriTel?.aplica(e); widgetTel?.aplica(e); mici.eveniment(e); idei.eveniment(e, (id) => turele.get(id)?.el); foaieFlux?.eveniment(e); media.eveniment(e); teren.eveniment(e); casca.eveniment(e); atelier.eveniment(e);
  if (e.tip === 'setari') return aplicaSetari(e.setari);
  if (e.tip === 'retea') { if (stareJ) stareJ.online = e.online; puneRetea(); arataStarea(); if (e.online) recCazut = false; return; }
  if (android?.aplica(e)) return; // un pas cerut de Jarvis pe acest telefon: îl execută aplicația
  // Pe celelalte ecrane, pasul de pe telefon se vede doar ca stare.
  if (e.tip === 'telefon') { if (turele.get(e.lucrare)?.lucreaza) $('#lucru').textContent = T('lucru.telefon', e.ce ?? T('lucru.lucrez')); return; }
  if (e.tip === 'telefon-gata' || e.tip === 'telefon-stare' || e.tip === 'raport-telefon' || e.tip === 'pc-pauza') return;
  // Un pas pe ecranul calculatorului: se vede ca stare, cu numărul lui.
  if (e.tip === 'pc') { if (turele.get(e.lucrare)?.lucreaza) $('#lucru').textContent = T('lucru.pc', e.ce ?? T('lucru.lucrez'), e.pas, e.din); return; }
  if (e.tip === 'autonom') return puneLiber(e.v);
  if (e.tip === 'anunt') { if (!turele.has(e.id)) { anunt(e.id, e); casca.laAnunt(e); puneZilele(); jos(); if (e.panou && document.hidden && S.notificari?.sistem && globalThis.Notification?.permission === 'granted') { try { new Notification('Jarvis', { body: e.text.slice(0, 160), tag: 'jarvis-' + e.panou }); } catch {} } } return; }
  if (e.tip === 'agent-comutat') return void arataStarea();
  let t = turele.get(e.id); const a = mele.get(e.id);
  if (e.tip === 'cerere') { if (t && e.original) { const p = t.el.querySelector('.tu'); if (p) { p.textContent = e.text; puneOriginal(p, e.original); } } t ??= turaNoua(e.id, e); t.netrimisa = false; incepe(t); puneZilele(); jos(a !== undefined); return arataOcupat(); }
  if (!t) return;
  if (e.tip === 'decizie') { t.decizie = e; arata(e); if ((e.nivel >= 2 || e.agent) && !t.curent) { const f = [T('umpl.uit'), T('umpl.clipa'), T('umpl.ocup')][(a ?? turele.size) % 3]; scrieUmplutura(t, f); if (a && a === tura) { clearTimeout(t.ceasUmplutura); t.ceasUmplutura = setTimeout(() => umple(t, a, f), UMPLUTURA_MS); } } }
  else if (e.tip === 'pas') activ(e.agent);
  else if (e.tip === 'unealta') { if (e.nume === 'WebSearch' && !t.curent) { scrieUmplutura(t, T('umpl.caut')); if (a && a === tura) umple(t, a, T('umpl.caut')); } $('#lucru').textContent = T('lucru.cu', e.nume.replace(/^mcp__/, '').replaceAll('__', ' · ').replaceAll('_', ' ')); if (e.agent) activ(e.agent); t.curent = ''; scrieViu(t); }
  else if (e.tip === 'text') { clearTimeout(t.ceasUmplutura); scrieUmplutura(t, ''); t.curent += e.bucata; scrieViu(t); jos(); if (a && a === tura) dinMers(t, a); }
  else if (e.tip === 'acord') { cardAcord(t, e.acord); if (casca.laAcord(e.acord)) { /* modul cască întreabă el, cu vocea */ } else if (a && a === tura) vorbeste(e.acord.voce ?? T('acord.voce'), a).then(() => a === tura && linisteste()); }
  else if (e.tip === 'acord-inchis') document.getElementById('acord-' + e.acord)?.remove();
  else if (e.tip === 'gata' || e.tip === 'eroare') {
    clearTimeout(t.ceasUmplutura); const text = e.raspuns ?? e.mesaj; incheie(t, text, e.tip === 'eroare', t.decizie && { ...t.decizie, cost: e.cost }); jos(); arataOcupat(); arataStarea(); mele.delete(e.id);
    if (a && a === tura) spune(text, a, t);
    // Fereastra e ascunsă: o notificare Windows spune că a terminat, dacă a fost cerută din Setări.
    if (a && document.hidden && S.notificari?.sistem && mici.poateNotifica() && globalThis.Notification?.permission === 'granted') { try { new Notification('Jarvis', { body: text.slice(0, 160), tag: 'jarvis-' + e.id }); } catch {} }
  }
}
const pentruVoce = (t) => t.split(/\n\s*\n/)[0].replace(/```[\s\S]*?```/g, '').replace(/https?:\/\/\S+/g, 'link').replace(/[*_#`|>]/g, '').slice(0, 700);
// Vocea pornește de la prima frază întreagă, cât restul răspunsului încă se scrie: primul sunet nu mai așteaptă tot răspunsul.
// Doar la răspunsurile scurte (nivelurile 0–2) și cu vocea lui Jarvis; restul vine la „gata”, cu aceeași voce. Pe răspuns mut nu pornește deloc.
// Umplutura: o frază scurtă, pregătită dinainte pe calculator (voce.mjs), cât lucrează o cerere mare (nivel 2+ sau un agent) și încă n-a venit niciun text.
// Scrisă apare mereu (scrieUmplutura); spusă doar în Conversație, cu vocea lui Jarvis, nu pe răspuns mut și nu pe „nu deranja”. Răspunsul adevărat așteaptă s-o termine, nu o taie.
const UMPLUTURA_MS = 1200;
function umple(t, a, fraza) {
  if (a !== tura || t.umplut || t.rostit != null || t.terminata || mod !== 'conversatie' || vocea === '' || idei.mut() || !areVoceJarvis() || !mici.poateVorbi()) return;
  t.umplut = vj.spune(fraza, { laStart: () => { if (a === tura) pune('vorbesc'); } }).catch(() => {}).then(() => { t.umplutGata = true; if (a === tura && !t.rostit && !t.terminata) pune('gandesc'); });
}
function dinMers(t, a) {
  if (t.umplut && !t.umplutGata) { if (!t.dupaUmplutura) { t.dupaUmplutura = true; t.umplut.then(() => a === tura && !t.terminata && dinMers(t, a)); } return; }
  if (t.rostit != null || !(t.decizie?.nivel <= 2) || vocea === '' || idei.mut() || !areVoceJarvis() || !mici.poateVorbi()) return;
  const f = primaFraza(pentruVoce(t.curent)); if (!f) return;
  t.rostit = f; const rest = new Promise((g) => (t.daRest = g));
  t.vorbit = vj.spune(f, { maiVine: rest, laStart: () => { if (a === tura) { pune('vorbesc'); pazeste(); } } }).then(() => { if (!vj.vorbeste) paznic.opreste(); }, async (e) => { paznic.opreste(); if (a !== tura) return; const r = [e.rest, e.asteapta ? await rest : ''].filter(Boolean).join(' '); return a === tura && r ? vorbesteVechi(r, a) : undefined; });
}
async function spune(text, a, t) {
  if (idei.mut()) { t?.daRest?.(''); if (a === tura) linisteste(); return; } // răspuns mut: doar scris și sunetul de final
  if (t) t.terminata = true; if (t?.umplut && !t.umplutGata) { await t.umplut; if (a !== tura) return; }
  // Prima frază s-a spus deja din mers: urmează doar ce nu s-a auzit. Dacă răspunsul final e altul (prima frază era dinaintea unei unelte), se spune întreg.
  if (t?.daRest) { const tot = pentruVoce(text); t.daRest(tot.replace(/\s+/g, ' ').trimStart().startsWith(t.rostit) ? tot.replace(/\s+/g, ' ').trimStart().slice(t.rostit.length) : tot); await t.vorbit; }
  else await vorbeste(pentruVoce(text), a);
  if (a !== tura) return;
  linisteste(); if (mod === 'conversatie') { treazPana = Date.now() + 12000; asculta(); }
}

/** Reface ecranul din ce știe calculatorul: ultimele schimburi și lucrările în curs. */
let celMaiVechi = 0;
function dinIstoric(x, inainteDe = null) { if (x.anunt) return anunt(x.id ?? 'nr-' + x.nr, { text: x.raspuns, la: x.la, raport: x.raport, panou: x.panou, pregatit: x.pregatit, prioritate: x.prioritate, fel: x.fel, lot: x.lot }, inainteDe); incheie(turaNoua(x.id ?? 'nr-' + x.nr, { text: x.cerere, original: x.original, la: x.la, deLa: x.deLa }, inainteDe), x.raspuns, x.eroare, x); }
function anunt(id, e, inainteDe = null) {
  const t = turaNoua(id, { text: '', la: e.la, anunt: true }, inainteDe); incheie(t, e.text);
  if (e.raport) { const b = h('button', 'legatura', T('raport.deschide')); b.type = 'button'; b.onclick = () => arataVederea('raport'); t.el.append(b); }
  if (e.panou === 'noapte' || e.panou === 'brief') { const b = h('button', 'legatura', e.panou === 'brief' ? T('n.deschide.brief') : T('n.deschide')); b.type = 'button'; b.onclick = () => deschideNoaptea(e.panou); t.el.append(b); }
  if (e.panou === 'flux-cc') { const b = h('button', 'legatura', T('f.anunt.cc')); b.type = 'button'; b.onclick = () => deschideFluxul('cc'); t.el.append(b); }
  media.laAnunt(e, t.el); // anunțurile Studioului deschid fila lor
  teren.laAnunt(e, t.el); // la fel cele din Teren (carduri, vreme)
  atelier.laAnunt(e, t.el); // la fel cele ale Atelierului
  { const b = mici.butonAnunt(e.panou) ?? idei.butonAnunt(e); if (b) t.el.append(b); } // clienții și bugetele (evidenta.mjs), ciornele și predarea (idei.mjs)
  { const b = idei.butonRespinge(e); if (b) t.el.append(b); } // „Nu mă interesează”: după trei, o singură întrebare dacă să renunțe la felul acesta
}
function refa(s) {
  const ramase = [...turele.values()].filter((t) => t.netrimisa); turele.clear(); $('#ture').replaceChildren(); auzit = null; graf.sesiune(s);
  for (const x of s.istoric) dinIstoric(x);
  for (const l of s.lucrari) { const t = turaNoua(l.id, l); incepe(t); t.curent = l.curent; scrieViu(t); if (l.decizie) { t.decizie = l.decizie; arata(l.decizie); } if (l.agent) activ(l.agent); for (const q of l.acorduri) cardAcord(t, q); }
  for (const t of ramase) if (!turele.has(t.id)) { turele.set(t.id, t); $('#ture').append(t.el); }
  if (!s.lucrari.length && s.istoric.length) arata(s.istoric.at(-1));
  celMaiVechi = s.istoric[0]?.nr ?? 0; $('#mai-vechi').hidden = !celMaiVechi; puneLiber(s.autonom); puneZilele(); jos(true); arataOcupat(); acorduriTel?.sesiune(s); ultimaSesiune = s; widgetTel?.sesiune(s);
  // Un răspuns venit cât legătura era căzută se spune acum, ca discuția cu voce să nu rămână suspendată.
  for (const [id, a] of mele) { const x = s.istoric.find((y) => y.id === id); if (x) { mele.delete(id); if (a === tura) spune(x.raspuns, a); } }
}
$('#mai-vechi').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true;
  try {
    const l = await leg.istoric(celMaiVechi), primul = $('#ture').firstElementChild, rest = zona.scrollHeight - zona.scrollTop;
    for (const x of l) dinIstoric(x, primul); celMaiVechi = l[0]?.nr ?? 0; b.hidden = !celMaiVechi; puneZilele(); zona.scrollTop = zona.scrollHeight - rest;
  } catch (x) { anunta(x.message); }
  b.disabled = false;
};

/** Ține ecranul la zi cât e deschis. După o pană reia exact de unde a rămas. */
async function traieste() {
  let loc = null, rateu = 0;
  for (;;) {
    if (!PC && document.visibilityState === 'hidden') await new Promise((gata) => document.addEventListener('visibilitychange', gata, { once: true }));
    const inceput = Date.now();
    try {
      if (!loc) { const s = await leg.sesiune(); refa(s); loc = { epoca: s.epoca, n: s.n }; if (rateu) arataStarea(); android?.laConectare(); } // și după repornirea calculatorului, el află iar starea telefonului
      for await (const l of leg.urmareste(loc)) { rateu = 0; if (l.reincarca) { loc = null; break; } for (const e of l.lista) { loc.n = e.n; aplica(e); } }
      if (PC && loc) throw new Error(OPRIT()); // pe PC fluxul se termină singur doar când se oprește serverul
      rateu = 0;
    } catch { rateu++; if (PC) { loc = null; anunta(OPRIT(), true); } }
    await pauza(rateu ? Math.min(15_000, 1000 * 2 ** (rateu - 1)) : Math.max(0, 500 - (Date.now() - inceput)));
  }
}

/* ---------- Trimiterea ---------- */
let deContinuat = null; const netrimise = new Map(); // text → id: aceeași cerere retrimisă nu pornește de două ori
function continua(c) { deContinuat = c; $('#continua').hidden = !c; $('#continua span').textContent = c ? T('continua', c.titlu) : ''; if (c) camp.focus(); }
$('#continua button').onclick = () => continua(null);
async function trimite(text, rostit = null, dinainte = null) {
  text = text.trim(); if (!mici.poateTrimite(text)) { if (dinainte) retrageSpec(); return; }
  if (!acL.are('date') && !(await acL.asigura('date'))) return; // prima cerere: întâi ce pleacă de pe calculator
  if (ocupat() && /^(stop|opreste|opreste-te|gata opreste)$/.test(curata(text))) { leg.opreste().catch(() => {}); return; }
  if (dinainte) spec = null; // confirmată mai jos, nu retrasă de oprirea ascultării
  const fisiere = mici.iaFisiere(); // fișierele trase în chat pleacă odată cu cererea
  if (dinainte && fisiere.length) mici.inapoiFisiere(fisiere.splice(0)); // cea trimisă dinainte a plecat fără ele: rămân pentru următoarea
  const id = dinainte ?? netrimise.get(text) ?? crypto.randomUUID(), a = ++tura, conversatie = deContinuat;
  taci(); opresteAscultarea(); continua(null); turele.get(id)?.el.remove(); mele.set(id, a);
  const t = turaNoua(id, { text: [text, ...fisiere.map((f) => `[${f.nume}]`)].filter(Boolean).join('\n'), la: new Date().toISOString() }); t.netrimisa = true; incepe(t); puneZilele(); jos(true); pune('gandesc'); arataOcupat();
  // Plecată deja, speculativ: ce a lucrat până acum apare pe ecran, iar calculatorul o primește ca pe cea adevărată.
  if (dinainte) { const ev = amanate.get(id) ?? []; amanate.delete(id); for (const x of ev) aplica(x); }
  try { if (dinainte) { await plecate.get(id); plecate.delete(id); if (!(await leg.confirma(id)).ok) throw new Error(T('gresit')); t.netrimisa = false; return; }
    await leg.trimite({ id, text, autonom: liber, ...(conversatie ? { conversatie: conversatie.id } : {}), ...(rostit ? { voce: rostit } : {}), ...(fisiere.length ? { fisiere: fisiere.map((f) => f.id) } : {}) }); t.netrimisa = false; netrimise.delete(text); }
  catch (e) {
    if (turele.get(id) !== t || !t.netrimisa) return; // cererea a ajuns totuși: evenimentele ei au venit deja
    netrimise.set(text, id); incheie(t, e.message, true); arataOcupat(); if (conversatie) continua(conversatie); mici.inapoiFisiere(fisiere); if (!camp.value) puneText(text);
    if (a === tura && mod === 'conversatie') spune(e.message, a);
  }
}
$('#opreste').onclick = () => leg.opreste().catch((x) => anunta(PC ? OPRIT() : x.message));

/* ---------- Câmpul de scris ---------- */
const camp = $('#camp');
function potriveste() { camp.style.height = '46px'; camp.style.height = camp.scrollHeight + 'px'; $('#trimite').disabled = !mici.poateTrimite(camp.value); jos(); }
function puneText(t) { camp.value = t; potriveste(); camp.scrollTop = camp.scrollHeight; }
camp.addEventListener('input', potriveste); addEventListener('resize', potriveste);
// Urmează o cerere: calculatorul pornește dinainte procesul care răspunde, ca primul cuvânt să vină mai repede. Cel mult o dată la 20 de secunde.
let incalzitLa = 0;
function incalzeste() { if (Date.now() - incalzitLa < 20000 || document.visibilityState === 'hidden') return; incalzitLa = Date.now(); leg.incalzeste(liber).catch(() => {}); }
camp.addEventListener('input', () => { if (camp.value.length === 1) incalzeste(); }); camp.addEventListener('focus', incalzeste); addEventListener('focus', incalzeste);
// Pe calculator Enter trimite, iar Shift+Enter face rând nou. Pe telefon Enter face rând nou și se trimite din buton.
camp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !tactil) { e.preventDefault(); $('#intrare').requestSubmit(); } });

/* ---------- Vocea lui Jarvis ---------- */
let voci = [];
const citesteVoci = () => {
  voci = speechSynthesis.getVoices().filter((v) => /^ro/i.test(v.lang));
  // Emil și Alina există doar în Edge. În rest rămâne vocea românească a telefonului sau a browserului.
  const areEmil = voci.some((v) => /Emil|Alina/.test(v.name)), [unu, doi] = $$('#voci button'); unu.textContent = areEmil || (PC && !voci.length) ? 'Emil' : T('voce.una'); doi.hidden = !areEmil && (!PC || voci.length > 0);
};
// Vocea fără internet (doar pe calculator): când serverele locale de voce răspund și fie modul e Local, fie nu e internet, fie recunoașterea browserului a căzut.
const vl = PC ? creeazaVoceLocala({ laNivel: (n) => { if (st === 'ascult') scena.mic = n; }, laPuls: () => { scena.puls = 1; } }) : null;
let recCazut = false, inregistrez = false;
const faraNet = () => S.mod === 'local' || stareJ?.online === false || recCazut;
// Pe calculator, cu serverul local pornit, urechea e Whisper, cu limba fixată (româna): recunoașterea din Edge scria în engleză ce i se spunea în română.
// Pe telefon și fără server local rămâne recunoașterea browserului, tot cu limba fixată (limbaAscultare).
const sttLocal = () => !!vl && stareJ?.local?.stt === true && (PC || faraNet());
const ttsLocal = () => !!vl && stareJ?.local?.tts === true && (S.mod === 'local' || stareJ?.online === false);
function marcheazaVocea() { const b = $$('#voci button'), are = b.some((x) => x.dataset.voce === vocea); b.forEach((x) => x.setAttribute('aria-pressed', are ? x.dataset.voce === vocea : (x.dataset.voce === '') === (vocea === ''))); }
speechSynthesis.addEventListener('voiceschanged', citesteVoci); citesteVoci();
// Vocea lui Jarvis (voce-jarvis.mjs): sunetul vine de la calculator, cu vocea potrivită limbii răspunsului. Când lipsește, rămân vocea locală veche și a browserului.
const vj = creeazaVoceJarvis({ adu: (o) => leg.voce(o), laPuls: () => { scena.puls = 1; }, efect: () => S.voce.efect === true });
const areVoceJarvis = () => stareJ?.areVoce === true && typeof leg.voce === 'function';
/* ---------- Întreruperea: cât vorbește, vocea ta sau numele lui îl opresc pe loc (intrerupere.mjs) ---------- */
// Pe calculator păzește microfonul deja deschis (cu anularea ecoului); pe telefon îl deschide doar cât ține rostirea, în Conversație.
let intreruptLa = 0, rostitLa = 0;
const paznic = creeazaPaznic({ flux: () => flux, deschide: !PC, laIntrerupere: () => intrerupe() });
function pazeste() { if (S.voce.intrerupere && (PC ? !!flux : mod === 'conversatie')) paznic.porneste(); }
function intrerupe() {
  if (st !== 'vorbesc') return; tura++; taci(); intreruptLa = trezitLa = Date.now(); treazPana = intreruptLa + 12000; scena.puls = 1;
  if (mod === 'scris') return linisteste();
  camp.placeholder = T('asculta.da'); linisteste(); opresteAscultarea(); asculta();
}
/** Ce s-a rostit pleacă cu semnul „voce” (durată, pauze, dacă ai fost tăiat), din care calculatorul învață cum vorbești. După o întrerupere, „stop” doar oprește. */
let rostire = { inceput: 0, ultim: 0, pauze: [] };
function trimiteRostit(text) {
  const r = rostire, taiat = intreruptLa > rostitLa && intreruptLa - rostitLa < 20000; rostire = { inceput: 0, ultim: 0, pauze: [] };
  if (Date.now() - intreruptLa < 8000 && eOprire(text) && !ocupat()) { intreruptLa = 0; camp.placeholder = MODURI()[mod]; if (mod === 'conversatie' && !sttLocal()) asculta(); return; }
  text = textRostit(text); // „Jarvis” scris corect și punctuația, înainte să apară și să plece (router.mjs)
  rostitLa = Date.now(); const dinainte = spec?.text === text ? spec.id : null; if (!dinainte) retrageSpec();
  trimite(text, JSON.stringify({ ms: Math.round(r.ultim - r.inceput), pauze: r.pauze.slice(0, 40), taiat }), dinainte);
}
/** Ce ar pleca acum, dacă tăcerea s-ar încheia: textul curat sau null. Nu schimbă nimic. */
function deTrimis() {
  const t = strans.trim(); if (!t || tinTasta) return null;
  const rest = cheamaJarvis(t); if (!(!PC || rest !== null || Date.now() < treazPana)) return null;
  const curat = (rest ?? t).trim(); if (!curat || (rest === null && Date.now() - trezitLa < 5000 && t.split(/\s+/).length <= 2)) return null;
  return textRostit(curat);
}
// La o frază încheiată, cererea pleacă dinainte, la o tăcere și mai scurtă; dacă mai vine vorbire, e retrasă (sesiune.mjs). Doar pe calculator, în Conversație.
function speculeaza() {
  const text = deTrimis(); if (!text || spec || ocupat() || deContinuat || !mici.poateTrimite(text) || !acL.are('date') || Date.now() - intreruptLa < 8000) return;
  const f = mici.iaFisiere(); mici.inapoiFisiere(f); if (f.length) return;
  const id = crypto.randomUUID(); spec = { id, text }; amanate.set(id, []);
  const p = leg.trimite({ id, text, autonom: liber, voce: true, speculativ: true }).catch(() => { if (spec?.id === id) { spec = null; amanate.delete(id); } });
  plecate.set(id, p); p.finally(() => setTimeout(() => plecate.delete(id), 20_000));
}
function retrageSpec() { const s = spec; spec = null; if (!s) return; amanate.delete(s.id); Promise.resolve(plecate.get(s.id)).then(() => leg.retrage(s.id)).catch(() => {}); }
function taci() { speechSynthesis.cancel(); vl?.taci(); vj.taci(); paznic.opreste(); }
function vorbeste(text, a) {
  if (!mici.poateVorbi()) return pauza(300); // „nu deranja”: răspunsul rămâne scris
  if (vocea !== '' && areVoceJarvis()) return vj.spune(text, { laStart: () => { if (a === tura) { pune('vorbesc'); pazeste(); } } }).then(() => { if (!vj.vorbeste) paznic.opreste(); }, (e) => { paznic.opreste(); return a === tura && e.rest ? vorbesteVechi(e.rest, a) : undefined; });
  return vorbesteVechi(text, a);
}
/** O frază de probă cu o voce anume, pentru Setări. Întoarce cât a durat până la primul sunet. */
function probaVoce(limba, nume) {
  const a = ++tura; taci();
  return new Promise((ok, nu) => vj.spune(limba === 'en' ? 'Good evening. This is how I sound.' : 'Bună seara. Așa sună vocea mea.', { limba, nume, laMasura: ok, laStart: () => { if (a === tura) pune('vorbesc'); } }).then(() => { if (a === tura) linisteste(); }, (e) => { if (a === tura) linisteste(); nu(e); }));
}
function vorbesteVechi(text, a) {
  if (vocea && ttsLocal()) return vl.spune(text, { viteza: S.voce.viteza, laStart: () => { if (a === tura) { pune('vorbesc'); pazeste(); } } }).then(() => paznic.opreste(), () => { paznic.opreste(); return vorbesteBrowser(text, a); });
  return vorbesteBrowser(text, a);
}
function vorbesteBrowser(text, a) {
  const lista = S.legal?.doarVociOffline ? voci.filter((x) => x.localService) : voci, v = lista.find((x) => x.name.includes(vocea)) ?? lista[0]; // „doar voci offline”: nu și vocile „Online” ale browserului
  if (!vocea || !v) {
    if (vocea && !voci.length) $('#nota').textContent = PC ? T('voce.fara.pc') : T('voce.fara.tel');
    return pauza(500);
  }
  return new Promise((gata) => {
    const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = S.voce.viteza || 1.05;
    u.onstart = () => { if (a === tura) pune('vorbesc'); };
    u.onboundary = () => { scena.puls = 1; };
    u.onend = u.onerror = () => gata();
    setTimeout(gata, 4000 + text.length * 110); // unele voci online nu mai trimit „end"
    speechSynthesis.speak(u);
  });
}

/* ---------- Urechea ---------- */
const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let faraIndicii = false, rec = null, vreau = false, treazPana = 0, flux = null, baza = '', strans = '', ceasTacere = 0, ceasSpec = 0, ceasOprire = 0;
const MODURI = () => ({ conversatie: T(PC ? 'mod.conversatie.pc' : 'mod.conversatie.tel'), dictare: T(tactil ? 'mod.dictare.tactil' : 'mod.dictare'), scris: T('mod.scris') });
function eroare(m) { anunta(m); opresteAscultarea(); linisteste(); }

async function masoaraMicrofonul() {
  if (!flux && PC && !acL.are('microfon')) { if (await acL.asigura('microfon')) return masoaraMicrofonul(); return; } // prima dată: ce se întâmplă cu sunetul
  if (flux || !PC) { if (flux) pornesteTrezirea(); return; } // pe telefon microfonul îl poate folosi doar recunoașterea vocii
  try {
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); pornesteTrezirea();
    const x = new AudioContext(), an = x.createAnalyser(); an.fftSize = 512; x.createMediaStreamSource(flux).connect(an);
    const b = new Uint8Array(an.fftSize);
    (function citeste() {
      an.getByteTimeDomainData(b); let s = 0; for (const v of b) s += (v - 128) ** 2;
      scena.mic = Math.min(1, Math.sqrt(s / b.length) / 22); requestAnimationFrame(citeste);
    })();
  } catch { eroare(T('mic.blocat')); }
}

/* ---------- Cuvântul de trezire (doar pe PC, în Conversație): „hey Jarvis”, recunoscut pe loc, fără internet ---------- */
// Dacă nu pornește (browser vechi, fișiere lipsă), rămâne potrivirea numelui în textul recunoscut.
let trezire = null, trezitLa = 0;
async function pornesteTrezirea() {
  if (!PC || trezire || !flux || mod !== 'conversatie') return;
  trezire = 'porneste';
  try { const tr = await (await import('./trezire.mjs')).porneste(flux, laTrezire); if (mod === 'conversatie') { trezire = tr; tr.prag?.(1 - S.voce.sensibilitate); } else { tr.opreste(); trezire = null; } }
  catch (e) { console.warn('Cuvântul de trezire nu a pornit:', e.message); trezire = 'lipsa'; }
}
function opresteTrezirea() { if (trezire?.opreste) { trezire.opreste(); trezire = null; } }
function laTrezire() {
  if (mod !== 'conversatie') return;
  // Cât vorbește, propria voce nu îl trezește. Cu „întrerupere” pornită din Setări, chemarea îl oprește din vorbit și te ascultă.
  if (st === 'vorbesc') { if (!S.voce.intrerupere) return; if (paznic.activ) return void paznic.trezire(); tura++; taci(); intreruptLa = Date.now(); } // paznicul hotărăște dacă era vocea ta sau ecoul lui
  mici.trezit(); trezitLa = Date.now(); treazPana = trezitLa + 12000; scena.puls = 1; camp.placeholder = T('asculta.da'); incalzeste();
  if (!rec) asculta();
}

/* ---------- Urechea fără internet: înregistrare până la tăcere, recunoscută pe calculator ---------- */
async function ascultaLocal({ tinut = false } = {}) {
  if (inregistrez) return; inregistrez = true; baza = camp.value ? camp.value.trimEnd() + ' ' : '';
  try {
    await masoaraMicrofonul(); if (!flux || (tinut && !tinTasta)) return;
    $('#mic').setAttribute('aria-pressed', 'true'); pune('ascult'); const dictez = mod === 'dictare' && !tinut;
    const sunet = await vl.inregistreaza(flux, tinut ? { tacere: 60_000, faraVoce: 60_000 } : dictez ? { tacere: 2200 } : { tacere: vorb.tacere.local });
    $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste();
    if (!sunet) { camp.placeholder = MODURI()[mod]; return; }
    camp.placeholder = T('asculta.scriu'); const text = await vl.transcrie(sunet); camp.placeholder = MODURI()[mod];
    if (!text) return;
    if (dictez) return puneText(baza + textRostit(text));
    const corect = corecteazaNumele(text); trimiteRostit((cheamaJarvis(corect) || corect).trim());
  } catch (e) { anunta(e.message); } finally { inregistrez = false; scena.mic = 0; $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste(); }
}

function asculta() {
  if (!acL.are('microfon')) return void acL.asigura('microfon').then((da) => { if (da) asculta(); });
  if (sttLocal()) return void ascultaLocal({ tinut: tinTasta });
  if (!Rec) return eroare(PC ? T('rec.lipsa.pc') : T('rec.lipsa.tel'));
  if (rec) return;
  vreau = true; baza = camp.value ? camp.value.trimEnd() + ' ' : ''; masoaraMicrofonul();
  const r = rec = new Rec(); r.lang = limbaAscultare(); r.continuous = PC; r.interimResults = true; let auzitCeva = false;
  // Numele învățate merg la recunoaștere ca indicii, acolo unde browserul le primește.
  // „Jarvis” e mereu primul, cu greutate mare, ca să nu iasă „Charles”.
  if (!faraIndicii && 'phrases' in r && window.SpeechRecognitionPhrase) { try { r.phrases = [...new Set(['Jarvis', ...vorb.hotwords])].map((x) => new window.SpeechRecognitionPhrase(x, x === 'Jarvis' ? 6 : 3)); } catch { faraIndicii = true; } }
  r.onstart = () => { $('#mic').setAttribute('aria-pressed', 'true'); pune('ascult'); };
  r.onresult = (e) => {
    if (rec !== r) return; auzitCeva = true;
    { const acum = performance.now(); if (!rostire.inceput) rostire.inceput = acum; else if (acum - rostire.ultim > 350 && rostire.pauze.length < 60) rostire.pauze.push(Math.round(acum - rostire.ultim)); rostire.ultim = acum; }
    let fix = '', curs = '';
    for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fix += e.results[i][0].transcript) : (curs += e.results[i][0].transcript));
    if (mod !== 'conversatie' && !tinTasta) { if (fix) baza += textRostit(fix.trim()) + ' '; puneText(baza + corecteazaNumele(curs)); return; }
    // În conversație răspunde doar dacă îi spui pe nume sau continui imediat după răspunsul lui.
    // Ce aude fără nume apare în câmpul de jos, ca să se vadă că ascultă.
    // Recunoașterea taie fraza la fiecare pauză scurtă: bucățile se adună și pleacă împreună după o tăcere.
    if (fix) strans += corecteazaNumele(fix.trim()) + ' ';
    const t = corecteazaNumele((strans + curs).trim());
    if (!PC || tinTasta || cheamaJarvis(t) !== null || Date.now() < treazPana) scrieAuzit(t); else camp.placeholder = T('asculta.aud', t.slice(-70));
    // Cât așteaptă după tăcere: mai puțin când fraza pare încheiată (router.mjs). Orice cuvânt nou retrage cererea plecată dinainte.
    clearTimeout(ceasTacere); clearTimeout(ceasSpec); clearTimeout(ceasOprire); if (spec && (curs || deTrimis() !== spec.text)) retrageSpec();
    // Pe telefon recunoașterea se oprește singură doar după tăcerea ei (1,5–3 s, după telefon). Pagina o oprește mai devreme, după sens:
    // la o frază încheiată după `scurtSens` de la ultimul cuvânt provizoriu, după una neterminată („și”, „pentru”, „ăă”) după `scurt`. Telefonul dă apoi textul final pe loc.
    if (!PC && curs && !tinTasta && mod === 'conversatie') { const o = asteptareTacere({ text: t, tacere: vorb.tacere }); ceasOprire = setTimeout(() => { if (rec === r) try { r.stop(); } catch {} }, o.ms); }
    if (!tinTasta) { const a = asteptareTacere({ text: cheamaJarvis(t) ?? t, provizoriu: !!curs, tacere: vorb.tacere }); ceasTacere = setTimeout(gataDeTrimis, a.ms); if (a.speculativ && PC && mod === 'conversatie') ceasSpec = setTimeout(speculeaza, a.speculativ); }
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { vreau = false; eroare(T('mic.blocat')); }
    else if (e.error === 'network') {
      // Recunoașterea browserului are nevoie de internet. Dacă există cea locală, de acum ascultă ea până revine internetul.
      vreau = false; recCazut = true;
      if (sttLocal()) { opresteAscultarea(); anunta(T('rec.trec.local')); if (mod === 'conversatie') masoaraMicrofonul(); else ascultaLocal(); } else eroare(T('rec.retea'));
    }
    else if (e.error === 'audio-capture') { vreau = false; eroare(T('mic.lipsa')); }
    else if (e.error === 'phrases-not-supported') faraIndicii = true; // repornește singură, fără indicii
  };
  r.onend = () => { clearTimeout(ceasOprire); if (rec !== r) return; rec = null; if (!PC && mod === 'conversatie') gataDeTrimis(); if (vreau && (PC || (mod === 'dictare' && auzitCeva))) setTimeout(() => vreau && asculta(), 250); else { $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste(); } };
  r.start();
}
function gataDeTrimis() {
  clearTimeout(ceasTacere); clearTimeout(ceasSpec); const t = strans.trim(); strans = ''; if (!t) { rostire = { inceput: 0, ultim: 0, pauze: [] }; return; }
  const rest = cheamaJarvis(t), chemat = !PC || tinTasta || rest !== null || Date.now() < treazPana; // pe telefon ai apăsat deja microfonul
  stergeAuzit();
  if (!chemat) { retrageSpec(); camp.placeholder = T('asculta.incepe', t.slice(0, 70)); rostire = { inceput: 0, ultim: 0, pauze: [] }; return; }
  camp.placeholder = MODURI()[mod]; const curat = (rest ?? t).trim();
  if (tinTasta) { if (curat) trimiteRostit(curat); return; }
  // Trezit de sunet, iar recunoașterea a prins doar chemarea, stâlcită: nu e încă o cerere.
  if (!curat || (rest === null && Date.now() - trezitLa < 5000 && t.split(/\s+/).length <= 2)) { retrageSpec(); treazPana = Date.now() + 12000; camp.placeholder = T('asculta.da'); return; }
  trimiteRostit(curat);
}
function opresteAscultarea() {
  clearTimeout(ceasTacere); clearTimeout(ceasSpec); clearTimeout(ceasOprire); retrageSpec(); strans = ''; vreau = false; const r = rec; rec = null; r?.abort(); vl?.renunta(); stergeAuzit(); scena.mic = 0;
  $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste();
}

/* ---------- Comenzi ---------- */
function alegeMod(m) {
  mod = m; $$('#moduri button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mod === m)); camp.placeholder = MODURI()[m];
  // Fără internet, în Conversație ascultă doar cuvântul de trezire; înregistrarea pornește când e chemat.
  opresteAscultarea(); if (m === 'conversatie') { if (sttLocal()) masoaraMicrofonul(); else asculta(); } else { opresteTrezirea(); if (m === 'scris') camp.focus(); }
}
$('#moduri').onclick = (e) => e.target.dataset.mod && alegeMod(e.target.dataset.mod);
$('#voci').onclick = (e) => {
  if (e.target.dataset.voce === undefined) return;
  // Pe telefon butonul „Voce” înseamnă vocea românească a telefonului; numele ales pe calculator rămâne neschimbat.
  const nume = e.target.dataset.voce === '' ? '' : e.target.textContent === T('voce.una') ? (vocea || 'Emil') : e.target.dataset.voce;
  vocea = nume; S.voce = { ...S.voce, nume }; marcheazaVocea(); taci(); leg.setari?.({ voce: { nume } }).catch(() => {});
  probaVocii();
};
function probaVocii() { if (vocea && st === 'repaus') { const a = ++tura; vorbeste(T('voce.proba'), a).then(() => { if (a === tura) { linisteste(); if (mod === 'conversatie' && !sttLocal()) asculta(); } }); } }
$('#mic').onclick = () => {
  if (inregistrez) return vl.opresteInregistrarea();
  if (rec) return opresteAscultarea();
  if (st === 'vorbesc') { tura++; taci(); linisteste(); }
  if (mod === 'scris') alegeMod(PC ? 'dictare' : 'conversatie');
  asculta();
};
$('#intrare').onsubmit = (e) => { e.preventDefault(); const t = camp.value; if (!mici.poateTrimite(t)) return; puneText(''); baza = ''; trimite(t); };

/* ---------- Tasta de vorbit (din Setări): ții apăsat, vorbești, dai drumul și cererea pleacă ---------- */
let tinTasta = false;
addEventListener('keydown', (e) => {
  if (!S.voce.tasta || e.code !== S.voce.tasta || e.repeat || tinTasta || !$('#panou').hidden) return;
  if (/^(Key|Digit|Space|Backquote)/.test(e.code) && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // tastele de scris rămân de scris
  e.preventDefault(); tinTasta = true; if (st === 'vorbesc') { tura++; taci(); } opresteAscultarea(); strans = ''; asculta();
});
addEventListener('keyup', (e) => {
  if (!tinTasta || e.code !== S.voce.tasta) return; e.preventDefault();
  if (inregistrez) { vl.opresteInregistrarea(); tinTasta = false; return; } // înregistrarea locală se încheie și pleacă la recunoaștere
  // Recunoașterea browserului mai dă ultimele cuvinte după oprire; abia apoi pleacă cererea.
  vreau = false; rec?.stop(); setTimeout(() => { gataDeTrimis(); const trimis = ocupat(); tinTasta = false; if (!trimis) { opresteAscultarea(); if (mod === 'conversatie') asculta(); } }, 900);
});

const inchidePanourile = (fara) => $$('[data-panou]').forEach((x) => { if (x === fara) return; x.setAttribute('aria-expanded', 'false'); $('#' + x.dataset.panou).classList.remove('deschis'); });
$$('[data-panou]').forEach((b) => b.onclick = () => { inchidePanourile(b); const d = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', d); $('#' + b.dataset.panou).classList.toggle('deschis', d); });
addEventListener('pointerdown', (e) => { if (!e.target.closest('aside, [data-panou]')) inchidePanourile(); });
// Meniul de panouri: foile secundare (Rețete, Cronologie, Studio, Clienți, Gust, Noaptea, Costuri) stau sub un singur buton, ca antetul să încapă și pe telefon. Fiecare modul își pune singur butonul în listă.
const bPanouri = $('#b-panouri'), listaPanouri = $('#lista-panouri');
// Meniul cu trei linii (doar pe telefon): toate butoanele antetului, plus Setările, într-o singură listă.
{
  const cap = $('header'), bMeniu = $('#b-hamburger'), lista = $('#butoane'), bSetari = $('#b-setari'), locSetari = bSetari.nextSibling;
  const meniu = (d) => {
    cap.classList.toggle('meniu-deschis', d); bMeniu.setAttribute('aria-expanded', d);
    if (d) lista.append(bSetari); else cap.insertBefore(bSetari, locSetari);
  };
  bMeniu.onclick = () => meniu(!cap.classList.contains('meniu-deschis'));
  lista.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b !== bPanouri && cap.classList.contains('meniu-deschis')) setTimeout(() => meniu(false)); });
  addEventListener('pointerdown', (e) => { if (cap.classList.contains('meniu-deschis') && !e.target.closest('#butoane, #b-hamburger')) meniu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && cap.classList.contains('meniu-deschis')) { meniu(false); bMeniu.focus(); } });
}
const meniuPanouri = (d) => { bPanouri.setAttribute('aria-expanded', d); listaPanouri.hidden = !d; };
bPanouri.onclick = () => { const d = listaPanouri.hidden; inchidePanourile(); meniuPanouri(d); };
listaPanouri.addEventListener('click', (e) => { if (e.target.closest('button')) meniuPanouri(false); });
// Săgețile merg prin listă; din buton, săgeata în jos o deschide.
$('#meniu-panouri').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); if (listaPanouri.hidden) meniuPanouri(true);
  const b = [...listaPanouri.querySelectorAll('button:not([hidden])')], i = b.indexOf(document.activeElement); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus();
});
addEventListener('pointerdown', (e) => { if (!e.target.closest('#meniu-panouri')) meniuPanouri(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!listaPanouri.hidden) { meniuPanouri(false); if (listaPanouri.contains(document.activeElement)) bPanouri.focus(); } tura++; taci(); opresteAscultarea(); linisteste(); inchidePanourile(); if ((graf.deschis || activitate.deschis || raport.deschis || setari.deschis) && !$('#sertar').open && $('#panou').hidden) arataVederea(null); } });
/** O singură vedere odată peste discuție: 'agenti', 'raport', 'setari' sau niciuna. */
function arataVederea(v, id) {
  inchidePanourile(); $('#b-agenti').setAttribute('aria-pressed', v === 'agenti'); $('#b-raport').setAttribute('aria-pressed', v === 'raport'); $('#b-setari').setAttribute('aria-pressed', v === 'setari');
  // Bara de navigare: Acasă, Echipa, Activitate, Setări (raportul ține de Activitate).
  const acum = v === 'raport' ? 'activitate' : v ?? '';
  for (const b of document.querySelectorAll('#navigare [data-nav]')) { if (b.dataset.nav === acum) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (v !== 'agenti' && graf.deschis) graf.inchide(); if (v !== 'activitate' && activitate.deschis) activitate.inchide(); if (v !== 'raport' && raport.deschis) raport.inchide(); if (v !== 'setari' && setari.deschis) setari.inchide();
  if (v === 'agenti' && (!graf.deschis || id !== undefined)) graf.deschide(id); if (v === 'activitate' && !activitate.deschis) activitate.deschide(); if (v === 'raport' && !raport.deschis) raport.deschide(); if (v === 'setari' && !setari.deschis) setari.deschide();
  potriveste(); if (!v) { jos(true); urmeaza.deseneaza(); }
}
for (const b of document.querySelectorAll('#navigare [data-nav]')) b.onclick = () => arataVederea(b.dataset.nav || null, b.dataset.nav === 'agenti' ? null : undefined);
const arataGraful = (v) => arataVederea(v ? 'agenti' : null);
$('#b-agenti').onclick = () => arataGraful(!graf.deschis);
$('#b-raport').onclick = () => arataVederea(raport.deschis ? null : 'raport');
$('#b-setari').onclick = () => arataVederea(setari.deschis ? null : 'setari');
const panouri = () => import('./panouri.mjs');
// Noaptea: tura de noapte, briefingul și legătura cu Claude Code, în aceeași foaie ca proiectele.
async function deschideNoaptea(la) { inchidePanourile(); (await import('./noaptea.mjs')).noaptea({ leg, pePC: PC, la, spune: (t) => { const a = ++tura; vorbeste(pentruVoce(t), a).then(() => a === tura && linisteste()); } }); }
$('#b-noaptea').onclick = () => deschideNoaptea();
// Rețetele, „Fă tu în Claude Code” și cronologia pe proiect: aceeași foaie, cu trei file.
let foaieFlux = null;
async function deschideFluxul(la) { inchidePanourile(); foaieFlux ??= await import('./flux.mjs'); foaieFlux.flux({ leg, pePC: PC, la }); }
$('#b-retete').onclick = () => deschideFluxul('retete');
$('#b-cronologie').onclick = () => deschideFluxul('cronologie');
$('#b-proiecte').onclick = async () => { inchidePanourile(); (await panouri()).proiecte({ leg, pePC: PC, intreaba: (t) => { puneText(t); camp.focus(); } }); };
$('#b-conversatii').onclick = async () => { inchidePanourile(); (await panouri()).conversatii({ leg, continua, pePC: PC, adu: () => local('/api/conversatii/adu', {}) }); };

/* ---------- Setările ---------- */
// Pașii de configurare (doar pe calculator) se deschid la prima pornire și din Setări.
async function configureaza(pas) { opresteAscultarea(); taci(); (await import('./configurare.mjs')).deschide({ cere, pas, vorbeste: (x) => vorbeste(x, ++tura), laInchidere: () => { linisteste(); arataStarea(); if (setari.deschis) setari.deschide(); } }); }
const setari = creeazaSetari({ leg: { setari: (p, alt) => leg.setari(p, alt).then((r) => { aplicaSetari(r.setari); if (stareJ) Object.assign(stareJ, { local: r.local, online: r.online, coada: r.coada.length }); puneRetea(); return r; }), memorie: () => leg.memorie(), autonom: (v) => leg.autonom(v).then(() => puneLiber(v)), raportSetari: (x) => leg.raportSetari(x) },
  pePC: PC, laDiscutie: () => arataVederea(null), configureaza: PC ? configureaza : null, voci: () => voci.map((v) => v.name.replace(/^Microsoft /, '').replace(/ Online.*$| - .*$/, '')), proba: () => probaVocii(), cere: (cale, date) => local(cale, date), voceJarvis: { proba: probaVoce, vorbire: (o) => leg.vorbire(o) } });
aplicaAspectul(); puneLimba(S.limba); aplicaLimba(); pune(st); puneLiber(false); camp.placeholder = MODURI()[mod];

/* ---------- Căutarea și turul ---------- */
// Ținte fixe: ce caută de obicei un om nou („schimb vocea”, „pun un memento”…), cu cuvintele lor în tabelul de texte (cauta.s.<id>).
const are = async (id) => (await graf.agenti()).some((a) => a.id === id);
const laAgent = async (id) => arataVederea('agenti', (await are(id)) ? id : '@catalog');
const laSetareAgent = async (id) => { if (!(await are(id))) return arataVederea('agenti', null); graf.laSetari(id); arataVederea('agenti', id); };
const TINTE = {
  voce: ['setari', () => { arataVederea('setari'); setari.la('voce'); }], limba: ['setari', () => { arataVederea('setari'); setari.la('general'); }], aspect: ['setari', () => { arataVederea('setari'); setari.la('general'); }],
  telefon: ['setari', () => { arataVederea('setari'); setari.la('dispozitive'); }], conturi: ['functii', () => laAgent('mail')], buget: ['setari', () => mici.costuri()],
  confidentialitate: ['setari', () => { arataVederea('setari'); setari.la('confidentialitate'); }], notificari: ['setari', () => { arataVederea('setari'); setari.la('notificari'); }],
  memento: ['functii', () => deschidePagina(MODULE.find((m) => m.id === 'calendar').pagini[0], T('ag.calendar.p.programari'))], cronometru: ['functii', () => laAgent('mod-ore')],
  opreste: ['functii', () => arataVederea('activitate')], activitate: ['locuri', () => arataVederea('activitate')], noaptea: ['functii', () => deschideNoaptea()],
  angajeaza: ['agenti', () => arataVederea('agenti', '@catalog')], conversatii: ['locuri', () => $('#b-conversatii').click()], raport: ['locuri', () => arataVederea('raport')],
  vreme: ['functii', () => laAgent('vreme')],
  // Setările unui singur agent: căutarea duce în pagina lui, cu „Reguli și setări” deschise.
  ecranmare: ['setari', () => laSetareAgent('calculator')], sursavreme: ['setari', () => laSetareAgent('vreme')], unde: ['setari', () => laSetareAgent('jarvis')], vorbire: ['setari', () => laSetareAgent('@vorbire')],
  tur: ['locuri', () => pornesteTurul(true)],
};
const cautare = creeazaCautare({
  intreaba: (q) => { arataVederea(null); trimite(q); },
  tinte: async () => {
    const ag = await graf.agenti();
    const fixe = Object.entries(TINTE).map(([id, [grup, fa]]) => ({ grup, titlu: T('cauta.t.' + id), cuvinte: T('cauta.s.' + id), fa }));
    const agenti = ag.map((a) => ({ grup: 'agenti', titlu: a.nume, descriere: a.descriere, fa: () => arataVederea('agenti', a.id) }));
    // Paginile agenților angajați (aceleași foi, deschise doar pe partea lor).
    const pagini = ag.filter((a) => a.modul).flatMap((a) => (MODULE.find((m) => m.id === a.modul)?.pagini ?? []).map((p) => ({ grup: 'functii', titlu: T('ag.' + a.modul + '.p.' + p.id), descriere: a.nume, fa: () => deschidePagina(p, T('ag.' + a.modul + '.p.' + p.id)) })));
    // Foile care au încă un buton în pagină (proiectele, costurile…), după textul butonului.
    const foi = [...document.querySelectorAll('#lista-panouri button, #b-proiecte')].filter((b) => !b.hidden && b.textContent.trim()).map((b) => ({ grup: 'locuri', titlu: b.textContent.trim(), fa: () => b.click() }));
    return [...agenti, ...fixe, ...pagini, ...foi];
  },
});
$('#b-cauta').onclick = () => cautare.deschide();
function pornesteTurul(fortat = false) {
  turul({ fortat, propuneri: async () => { try { return ((await leg.echipa('catalog')).catalog.propuse ?? []).map((id) => ({ titlu: T('ag.' + id), fa: () => leg.echipa('angajeaza', { modul: id }) })); } catch { return []; } }, laFinal: () => { urmeaza.deseneaza(); camp.focus({ preventScroll: true }); } });
}

/* ---------- Pornirea ---------- */
if (PC) {
  camp.focus({ preventScroll: true });
  arataStarea().then(() => { if (stareJ && !stareJ.gata) configureaza(); else pornesteTurul(); urmeaza.incarca(); });
  if (location.hash === '#agenti' || location.hash === '#echipa') arataGraful(true); // adresa cu #echipa deschide direct Echipa
  if (location.hash === '#activitate') arataVederea('activitate');
  if (location.hash === '#raport') arataVederea('raport');
  if (location.hash === '#setari') arataVederea('setari');
} else {
  // Turul de bun venit apare doar după prima conectare reușită: nu peste formularul de legare sau peste mesajul „deconectat” (QA A5).
  let turPornit = false;
  const { porneste } = await import('./telefon.mjs'); leg = await porneste({ laConectare: (o) => { arataStarea(); android?.laConectare(); urmeaza.incarca(); if (!turPornit && !o?.initial) { turPornit = true; pornesteTurul(); } } });
  // În aplicația Jarvis pentru Android: pașii ceruți de Jarvis se execută pe telefon, iar la fiecare conectare pleacă starea telefonului și rezumatul săptămânii, dacă e unul netrimis.
  // În orice alt browser leagaAndroid întoarce null și pagina rămâne cum era.
  // Cardurile de acord devin notificări cu Da și Nu: în aplicația Android le arată ea, în browserul telefonului pagina.
  try { acorduriTel = creeazaAcorduriTelefon({ leg, web: window.JarvisAndroid ? null : notificariWeb(), pornit: () => S.notificari?.acorduri !== false }); } catch (e) { console.warn('Acordurile prin notificare nu au pornit:', e.message); }
  if (window.JarvisAndroid) {
    try { const { leagaAndroid } = await import('./android.mjs'); android = leagaAndroid({ leg, trimite }); } catch (e) { console.warn('Legătura cu aplicația Android nu a pornit:', e.message); }
    if (android) { android.laConectare(); setInterval(() => android.laConectare(), 4 * 60_000); } // calculatorul socotește telefonul conectat 10 minute de la ultimul semn
    // Widgetul de pe ecranul principal: primește starea de arătat, iar butonul lui „Vorbește” pornește ascultarea aici.
    try { const { creeazaWidgetTelefon } = await import('./widget-telefon.mjs'); widgetTel = creeazaWidgetTelefon({ vorbeste: () => { if ($('#mic').getAttribute('aria-pressed') !== 'true') $('#mic').click(); }, cereLucrari: () => leg.mici('lucrari') }); if (ultimaSesiune) widgetTel?.sesiune(ultimaSesiune); } catch (e) { console.warn(e.message); }
  }
}
media.porneste({ pePC: PC, leg: () => leg, local });
teren.porneste({ pePC: PC, leg: () => leg, local });
// Modul cască (doar pe telefon): citește anunțurile importante și întreabă acordurile cu vocea.
casca.porneste({ pePC: PC, rosteste: (x) => vorbeste(x, null), acord: (id, v) => leg.acord(id, v), cere: (ce, date) => leg.mici('teren', { ce, date }), dinServer, nativ: window.JarvisAndroid ?? null });
atelier.porneste({ pePC: PC, leg: () => leg, local });
if (PC) import('./interfata-butoane.mjs').then((m) => m.porneste({ local, camp, anunta })).catch((e) => console.warn(e.message)); // butoanele HUD și „Ce e pe ecran”
idei.porneste({ pePC: PC, leg: () => leg, local, setari: () => S, camp }); // însoțitorul: pauzele, analiza, ciornele (idei.mjs)
mici.porneste({ scena, setari: () => S, pePC: PC, leg: () => leg, local, inchide: () => inchidePanourile(), laFisiere: () => potriveste(), redeseneaza: () => setari.redeseneaza(), puneSetari: (x) => leg.setari(x).then((r) => aplicaSetari(r.setari), (e) => anunta(e.message)) });
traieste();

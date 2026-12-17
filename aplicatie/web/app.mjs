import { creeazaGraf } from './graf.mjs';
import { creeazaRaport } from './raport.mjs';
import { curata, cheamaJarvis } from './router.mjs';
import { scena } from './scena.mjs';
import { paragrafe } from './text.mjs';
const PC = ['127.0.0.1', 'localhost'].includes(location.hostname), tactil = matchMedia('(pointer: coarse)').matches;
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const h = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Stare ---------- */
const NUME_STARE = { repaus: 'în așteptare', ascult: 'te ascult', gandesc: 'mă gândesc', vorbesc: 'vorbesc' };
let st = 'repaus', mod = 'scris', vocea = 'Emil', tura = 0;
function pune(s) { st = scena.st = s; document.body.dataset.st = s; $('#stare').textContent = NUME_STARE[s]; }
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
  for (const a of lista) { const li = h('li', a.oprit ? 'oprit' : ''); li.id = 'ag-' + a.id; li.append(h('span', '', a.nume)); $('#agenti .val' + (a.val === 2 ? 2 : 1)).append(li); }
  $('#al2lea').hidden = !lista.some((a) => a.val === 2);
}
function activ(id) { $$('#agenti li').forEach((l) => l.classList.toggle('activ', l.id === 'ag-' + id)); }

/* ---------- Conversația ---------- */
// Fiecare cerere e o „tură”: ce ai spus, ce face Jarvis acum, ce a răspuns. Aceeași pe toate ecranele, recunoscută după id.
const zona = $('#discutie'), turele = new Map();
const ora = (la) => new Date(la).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
function numeZi(z) {
  const azi = new Date(), ieri = new Date(); ieri.setDate(azi.getDate() - 1);
  return z === azi.toDateString() ? 'Azi' : z === ieri.toDateString() ? 'Ieri' : new Date(z).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
}
// Dacă ai derulat în sus ca să citești, un mesaj nou nu te trage înapoi jos.
let lipit = true;
zona.addEventListener('scroll', () => { lipit = zona.scrollHeight - zona.scrollTop - zona.clientHeight < 80; });
function jos(sigur) { if (sigur) lipit = true; if (lipit) zona.scrollTop = zona.scrollHeight; }
new ResizeObserver(() => jos()).observe(zona);

function turaNoua(id, { text, la, deLa, anunt }, inainteDe = null) {
  const el = h('article', 'tura' + (anunt ? ' anunt' : '')); el.dataset.zi = new Date(la).toDateString();
  // Un anunț e ceva spus de Jarvis din proprie inițiativă: nu are partea „tu”.
  if (anunt) el.append(h('p', 'cand', 'Jarvis, ' + ora(la))); else el.append(h('p', 'tu', text), h('p', 'cand', ora(la) + (deLa && (deLa === 'calculator') !== PC ? ', de pe ' + deLa : '')));
  const t = { id, el, lucreaza: false, netrimisa: false, curent: '', viu: null }; turele.set(id, t); $('#ture').insertBefore(el, inainteDe); return t;
}
function incepe(t) { t.lucreaza = true; t.el.classList.add('lucreaza'); t.el.querySelectorAll('.alarma').forEach((x) => x.remove()); }
function incheie(t, text, eroare) {
  t.viu?.remove(); Object.assign(t, { viu: null, curent: '', lucreaza: false, netrimisa: false }); t.el.classList.remove('lucreaza'); t.el.querySelectorAll('.acord, .alarma').forEach((x) => x.remove());
  if (eroare) t.el.append(h('p', 'jarvis alarma', text)); else t.el.append(...paragrafe(text));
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

const PORTOFELE = { gratuit: 'Fără cost', api: 'Din creditul API Claude', abonament: 'Din abonamentul Claude', chatgpt: 'Din contul ChatGPT', openai: 'Din cheia OpenAI' };
function arata(d) {
  if (!d?.model) return; $('#model').textContent = d.model; $('#efort').textContent = d.effort ? 'efort ' + d.effort : 'fără model';
  $$('#scara i').forEach((e, i) => e.classList.toggle('da', i <= (d.nivel ?? -1)));
  $('#motiv').textContent = d.motiv ? d.motiv[0].toUpperCase() + d.motiv.slice(1) + '.' : '';
  $('#portofel').textContent = (d.portofel === 'api' && stareJ && !stareJ.areCredit ? 'Din cheia API Claude' : PORTOFELE[d.portofel] ?? '') + (d.dece ? ': ' + d.dece + '.' : '.');
}

/* ---------- Legătura cu creierul ---------- */
const OPRIT = 'Jarvis s-a oprit. Pornește-l din meniul Start.';
const cere = (cale, date) => fetch(cale, { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify(date ?? {}) });
async function local(cale, date) {
  let r; try { r = await (date ? cere(cale, date) : fetch(cale)); } catch { throw new Error(OPRIT); }
  const o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? 'Nu am reușit. Încearcă din nou.'); return o;
}
// Pe PC vorbește direct cu serverul local. Pe telefon, același lucru trece criptat prin releu.
let leg = {
  stare: () => local('/api/stare'), sesiune: () => local('/api/sesiune'), proiecte: () => local('/api/proiecte'), conversatii: (cautare) => local('/api/conversatii', { cautare }),
  trimite: (m) => local('/api/trimite', m), istoric: async (inainte) => (await local('/api/istoric', { inainte })).lista,
  agenti: () => local('/api/agenti'), agent: (id) => local('/api/agent', { id }), comutaAgent: (id, pornit) => local('/api/agent/comuta', { id, pornit }),
  raport: (id, vazut) => local('/api/raport', { id, vazut }), raportActiune: (raport, id) => local('/api/raport/actiune', { raport, id }), raportAcum: () => local('/api/raport/acum', {}), raportSetari: (s) => local('/api/raport/setari', s),
  autonom: (v) => local('/api/autonom', { v }), acord: (id, da) => cere('/api/acord', { id, da }), opreste: () => cere('/api/stop'),
  async *urmareste({ epoca, n }) {
    const cititor = (await cere('/api/urmareste', { epoca, de: n })).body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
    for (;;) { const { done, value } = await cititor.read(); if (done) return; rest += value; const linii = rest.split('\n'); rest = linii.pop(); for (const l of linii) if (l) yield JSON.parse(l); }
  },
};
// Pagina Agenți vorbește cu calculatorul prin legătura de acum (pe telefon ea se schimbă după pornire).
const graf = creeazaGraf({ leg: { agenti: () => leg.agenti(), agent: (id) => leg.agent(id), comutaAgent: (id, p) => leg.comutaAgent(id, p) }, scena, anunta: null, laDiscutie: () => arataVederea(null), laRaport: () => arataVederea('raport') });
function punctRaport(v) { $('#raport-punct').hidden = !v; $('#b-raport').setAttribute('aria-label', v ? 'Raport, unul nou' : 'Raport'); }
const raport = creeazaRaport({ leg: { raport: (id, v) => leg.raport(id, v), raportActiune: (r, id) => leg.raportActiune(r, id), raportAcum: () => leg.raportAcum(), raportSetari: (s) => leg.raportSetari(s) }, pePC: PC, laDiscutie: () => arataVederea(null), laPunct: punctRaport, nativ: window.JarvisAndroid });
let liber = false;
function puneLiber(v) {
  liber = v; $$('[data-liber]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.liber === '1') === v));
  $('#permisiuni-nota').textContent = v ? 'Lucrează singur. Un verificator oprește acțiunile riscante și te întreabă doar la ele.' : 'Citește singur, dar cere acordul înainte de orice modificare.';
}
$$('[data-liber]').forEach((b) => b.onclick = () => { const v = b.dataset.liber === '1', vechi = liber; puneLiber(v); leg.autonom(v).catch((e) => { puneLiber(vechi); anunta(e.message); }); });
puneLiber(false);

let stareJ = null;
const numeMotor = { claude: 'Claude', chatgpt: 'ChatGPT' };
async function arataStarea() {
  let s; try { s = stareJ = await leg.stare(); } catch (e) { if (PC) anunta(e.message, true); return; }
  puneAgentii(s.agenti); $('#nota').textContent = s.conectat ? '' : 'Neconectat. Deschide Configurare.';
  if (!s.proprii) return anunta('Jarvis de pe calculator e mai vechi decât pagina asta. Instalează versiunea nouă pe calculator.', true);
  if (PC) anunta('');
  $('#b-proiecte').hidden = !s.proprii.proiecte; $('#b-conversatii').hidden = !s.proprii.conversatii;
  if (!raport.deschis) punctRaport(s.raportNou === true);
  const randuri = [numeMotor[s.motor] ? numeMotor[s.motor] + (s.conectat ? ' conectat' : ' neconectat') : '',
    s.api ? (s.areCredit ? `Credit API rămas, estimat: ${Math.round(s.creditApi)} $` : `Cheltuit luna asta, estimat: ${s.cheltuit.toFixed(2)} din ${s.plafon} $`) : '',
    s.ore5 != null ? `Limita de 5 ore a abonamentului: ${Math.round(s.ore5)}%` : ''].filter(Boolean);
  $('#conturi').replaceChildren(...randuri.map((t) => h('li', '', t)));
}

function cardAcord(t, q) {
  if (document.getElementById('acord-' + q.id)) return;
  const d = h('div', 'acord'), da = h('button', 'da', 'Da'), nu = h('button', '', 'Nu'), gresit = h('p', 'alarma');
  d.id = 'acord-' + q.id; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'Cerere de acord');
  const raspund = (v) => { da.disabled = nu.disabled = true; gresit.textContent = ''; leg.acord(q.id, v).catch((x) => { da.disabled = nu.disabled = false; gresit.textContent = PC ? OPRIT : x.message; }); };
  da.onclick = () => raspund(true); nu.onclick = () => raspund(false);
  d.append(h('div', '', q.titlu), h('pre', '', q.detalii.slice(0, 3000)), da, nu, gresit); t.el.append(d); jos(true);
}

/* ---------- Ce vine de la calculator ---------- */
// Răspunsul se aude doar pe ecranul de pe care ai cerut; pe celelalte apare scris.
const mele = new Map(); // id → tura de voce
const ocupat = () => [...turele.values()].some((t) => t.lucreaza);
function arataOcupat() {
  const o = ocupat(); $('#opreste').hidden = !o;
  if (!o) { $('#lucru').textContent = ''; activ(null); if (st === 'gandesc') pune('repaus'); } else if (st === 'repaus') pune('gandesc');
}
let android = null; // legătura cu aplicația Jarvis pentru Android; rămâne null în orice browser obișnuit
function aplica(e) {
  graf.eveniment(e); raport.eveniment(e);
  if (android?.aplica(e)) return; // un pas cerut de Jarvis pe acest telefon: îl execută aplicația
  // Pe celelalte ecrane, pasul de pe telefon se vede doar ca stare.
  if (e.tip === 'telefon') { if (turele.get(e.lucrare)?.lucreaza) $('#lucru').textContent = 'Telefon: ' + (e.ce ?? 'lucrez'); return; }
  if (e.tip === 'telefon-gata' || e.tip === 'telefon-stare' || e.tip === 'raport-telefon') return;
  if (e.tip === 'autonom') return puneLiber(e.v);
  if (e.tip === 'anunt') { if (!turele.has(e.id)) { anunt(e.id, e); puneZilele(); jos(); } return; }
  if (e.tip === 'agent-comutat') return void arataStarea();
  let t = turele.get(e.id); const a = mele.get(e.id);
  if (e.tip === 'cerere') { t ??= turaNoua(e.id, e); t.netrimisa = false; incepe(t); puneZilele(); jos(a !== undefined); return arataOcupat(); }
  if (!t) return;
  if (e.tip === 'decizie') arata(e);
  else if (e.tip === 'pas') activ(e.agent);
  else if (e.tip === 'unealta') { $('#lucru').textContent = 'Lucrează cu ' + e.nume.replace(/^mcp__/, '').replaceAll('__', ' · '); if (e.agent) activ(e.agent); t.curent = ''; scrieViu(t); }
  else if (e.tip === 'text') { t.curent += e.bucata; scrieViu(t); jos(); }
  else if (e.tip === 'acord') { cardAcord(t, e.acord); if (a && a === tura) vorbeste('Am nevoie de acordul tău.', a).then(() => a === tura && linisteste()); }
  else if (e.tip === 'acord-inchis') document.getElementById('acord-' + e.acord)?.remove();
  else if (e.tip === 'gata' || e.tip === 'eroare') {
    const text = e.raspuns ?? e.mesaj; incheie(t, text, e.tip === 'eroare'); jos(); arataOcupat(); arataStarea(); mele.delete(e.id);
    if (a && a === tura) spune(text, a);
  }
}
const pentruVoce = (t) => t.split(/\n\s*\n/)[0].replace(/```[\s\S]*?```/g, '').replace(/https?:\/\/\S+/g, 'link').replace(/[*_#`|>]/g, '').slice(0, 700);
async function spune(text, a) {
  await vorbeste(pentruVoce(text), a); if (a !== tura) return;
  linisteste(); if (mod === 'conversatie') { treazPana = Date.now() + 12000; asculta(); }
}

/** Reface ecranul din ce știe calculatorul: ultimele schimburi și lucrările în curs. */
let celMaiVechi = 0;
function dinIstoric(x, inainteDe = null) { if (x.anunt) return anunt(x.id ?? 'nr-' + x.nr, { text: x.raspuns, la: x.la, raport: x.raport }, inainteDe); incheie(turaNoua(x.id ?? 'nr-' + x.nr, { text: x.cerere, la: x.la, deLa: x.deLa }, inainteDe), x.raspuns, x.eroare); }
function anunt(id, e, inainteDe = null) {
  const t = turaNoua(id, { text: '', la: e.la, anunt: true }, inainteDe); incheie(t, e.text);
  if (e.raport) { const b = h('button', 'legatura', 'Deschide raportul'); b.type = 'button'; b.onclick = () => arataVederea('raport'); t.el.append(b); }
}
function refa(s) {
  const ramase = [...turele.values()].filter((t) => t.netrimisa); turele.clear(); $('#ture').replaceChildren(); auzit = null; graf.sesiune(s);
  for (const x of s.istoric) dinIstoric(x);
  for (const l of s.lucrari) { const t = turaNoua(l.id, l); incepe(t); t.curent = l.curent; scrieViu(t); if (l.decizie) arata(l.decizie); if (l.agent) activ(l.agent); for (const q of l.acorduri) cardAcord(t, q); }
  for (const t of ramase) if (!turele.has(t.id)) { turele.set(t.id, t); $('#ture').append(t.el); }
  if (!s.lucrari.length && s.istoric.length) arata(s.istoric.at(-1));
  celMaiVechi = s.istoric[0]?.nr ?? 0; $('#mai-vechi').hidden = !celMaiVechi; puneLiber(s.autonom); puneZilele(); jos(true); arataOcupat();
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
      if (PC && loc) throw new Error(OPRIT); // pe PC fluxul se termină singur doar când se oprește serverul
      rateu = 0;
    } catch { rateu++; if (PC) { loc = null; anunta(OPRIT, true); } }
    await pauza(rateu ? Math.min(15_000, 1000 * 2 ** (rateu - 1)) : Math.max(0, 500 - (Date.now() - inceput)));
  }
}

/* ---------- Trimiterea ---------- */
let deContinuat = null; const netrimise = new Map(); // text → id: aceeași cerere retrimisă nu pornește de două ori
function continua(c) { deContinuat = c; $('#continua').hidden = !c; $('#continua span').textContent = c ? 'Mesajul următor continuă: ' + c.titlu : ''; if (c) camp.focus(); }
$('#continua button').onclick = () => continua(null);
async function trimite(text) {
  text = text.trim(); if (!text) return;
  if (ocupat() && /^(stop|opreste|opreste-te|gata opreste)$/.test(curata(text))) { leg.opreste().catch(() => {}); return; }
  const id = netrimise.get(text) ?? crypto.randomUUID(), a = ++tura, conversatie = deContinuat;
  taci(); opresteAscultarea(); continua(null); turele.get(id)?.el.remove(); mele.set(id, a);
  const t = turaNoua(id, { text, la: new Date().toISOString() }); t.netrimisa = true; incepe(t); puneZilele(); jos(true); pune('gandesc'); arataOcupat();
  try { await leg.trimite({ id, text, autonom: liber, ...(conversatie ? { conversatie: conversatie.id } : {}) }); t.netrimisa = false; netrimise.delete(text); }
  catch (e) {
    if (turele.get(id) !== t || !t.netrimisa) return; // cererea a ajuns totuși: evenimentele ei au venit deja
    netrimise.set(text, id); incheie(t, e.message, true); arataOcupat(); if (conversatie) continua(conversatie); if (!camp.value) puneText(text);
    if (a === tura && mod === 'conversatie') spune(e.message, a);
  }
}
$('#opreste').onclick = () => leg.opreste().catch((x) => anunta(PC ? OPRIT : x.message));

/* ---------- Câmpul de scris ---------- */
const camp = $('#camp');
function potriveste() { camp.style.height = '46px'; camp.style.height = camp.scrollHeight + 'px'; $('#trimite').disabled = !camp.value.trim(); jos(); }
function puneText(t) { camp.value = t; potriveste(); camp.scrollTop = camp.scrollHeight; }
camp.addEventListener('input', potriveste); addEventListener('resize', potriveste);
// Pe calculator Enter trimite, iar Shift+Enter face rând nou. Pe telefon Enter face rând nou și se trimite din buton.
camp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !tactil) { e.preventDefault(); $('#intrare').requestSubmit(); } });

/* ---------- Vocea lui Jarvis ---------- */
let voci = [];
const citesteVoci = () => {
  voci = speechSynthesis.getVoices().filter((v) => /^ro/i.test(v.lang));
  // Emil și Alina există doar în Edge. În rest rămâne vocea românească a telefonului sau a browserului.
  const areEmil = voci.some((v) => /Emil|Alina/.test(v.name)), [unu, doi] = $$('#voci button'); unu.textContent = areEmil || (PC && !voci.length) ? 'Emil' : 'Voce'; doi.hidden = !areEmil && (!PC || voci.length > 0);
};
speechSynthesis.addEventListener('voiceschanged', citesteVoci); citesteVoci();
function taci() { speechSynthesis.cancel(); }
function vorbeste(text, a) {
  const v = voci.find((x) => x.name.includes(vocea)) ?? voci[0];
  if (!vocea || !v) {
    if (vocea && !voci.length) $('#nota').textContent = PC ? 'Acest browser nu are voce românească. Deschide Jarvis în Microsoft Edge.' : 'Telefonul nu are voce românească. O poți descărca din setările lui, la Text în vorbire.';
    return pauza(500);
  }
  return new Promise((gata) => {
    const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1.06;
    u.onstart = () => { if (a === tura) pune('vorbesc'); };
    u.onboundary = () => { scena.puls = 1; };
    u.onend = u.onerror = () => gata();
    setTimeout(gata, 4000 + text.length * 110); // unele voci online nu mai trimit „end"
    speechSynthesis.speak(u);
  });
}

/* ---------- Urechea ---------- */
const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let rec = null, vreau = false, treazPana = 0, flux = null, baza = '', strans = '', ceasTacere = 0;
const MODURI = {
  conversatie: PC ? 'Spune „Jarvis" și cererea ta' : 'Apasă microfonul și vorbește',
  dictare: tactil ? 'Apasă microfonul și dictează' : 'Apasă microfonul, dictează, corectează, apoi Enter',
  scris: 'Scrie-i lui Jarvis',
};
function eroare(m) { anunta(m); opresteAscultarea(); linisteste(); }

async function masoaraMicrofonul() {
  if (flux || !PC) { if (flux) pornesteTrezirea(); return; } // pe telefon microfonul îl poate folosi doar recunoașterea vocii
  try {
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); pornesteTrezirea();
    const x = new AudioContext(), an = x.createAnalyser(); an.fftSize = 512; x.createMediaStreamSource(flux).connect(an);
    const b = new Uint8Array(an.fftSize);
    (function citeste() {
      an.getByteTimeDomainData(b); let s = 0; for (const v of b) s += (v - 128) ** 2;
      scena.mic = Math.min(1, Math.sqrt(s / b.length) / 22); requestAnimationFrame(citeste);
    })();
  } catch { eroare('Microfonul e blocat. Permite-l din bara de adresă.'); }
}

/* ---------- Cuvântul de trezire (doar pe PC, în Conversație): „hey Jarvis”, recunoscut pe loc, fără internet ---------- */
// Dacă nu pornește (browser vechi, fișiere lipsă), rămâne potrivirea numelui în textul recunoscut.
let trezire = null, trezitLa = 0;
async function pornesteTrezirea() {
  if (!PC || trezire || !flux || mod !== 'conversatie') return;
  trezire = 'porneste';
  try { const t = await (await import('./trezire.mjs')).porneste(flux, laTrezire); if (mod === 'conversatie') trezire = t; else { t.opreste(); trezire = null; } }
  catch (e) { console.warn('Cuvântul de trezire nu a pornit:', e.message); trezire = 'lipsa'; }
}
function opresteTrezirea() { if (trezire?.opreste) { trezire.opreste(); trezire = null; } }
function laTrezire() {
  if (mod !== 'conversatie' || st === 'vorbesc') return; // propria voce nu îl trezește
  trezitLa = Date.now(); treazPana = trezitLa + 12000; scena.puls = 1; camp.placeholder = 'Da? Te ascult.';
  if (!rec) asculta();
}

function asculta() {
  if (!Rec) return eroare(PC ? 'Acest browser nu recunoaște vocea. Deschide Jarvis în Microsoft Edge sau Chrome.' : 'Aici folosește microfonul de pe tastatură.');
  if (rec) return;
  vreau = true; baza = camp.value ? camp.value.trimEnd() + ' ' : ''; masoaraMicrofonul();
  const r = rec = new Rec(); r.lang = 'ro-RO'; r.continuous = PC; r.interimResults = true; let auzitCeva = false;
  r.onstart = () => { $('#mic').setAttribute('aria-pressed', 'true'); pune('ascult'); };
  r.onresult = (e) => {
    if (rec !== r) return; auzitCeva = true;
    let fix = '', curs = '';
    for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fix += e.results[i][0].transcript) : (curs += e.results[i][0].transcript));
    if (mod !== 'conversatie') { if (fix) baza += fix.trim() + ' '; puneText(baza + curs); return; }
    // În conversație răspunde doar dacă îi spui pe nume sau continui imediat după răspunsul lui.
    // Ce aude fără nume apare în câmpul de jos, ca să se vadă că ascultă.
    // Recunoașterea taie fraza la fiecare pauză scurtă: bucățile se adună și pleacă împreună după o tăcere.
    if (fix) strans += fix.trim() + ' ';
    const t = (strans + curs).trim();
    if (!PC || cheamaJarvis(t) !== null || Date.now() < treazPana) scrieAuzit(t); else camp.placeholder = 'Aud: ' + t.slice(-70);
    clearTimeout(ceasTacere); ceasTacere = setTimeout(gataDeTrimis, curs ? 2200 : 1400);
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { vreau = false; eroare('Microfonul e blocat. Permite-l din bara de adresă.'); }
    else if (e.error === 'network') { vreau = false; eroare('Recunoașterea vocii nu a putut porni. Încearcă în Chrome.'); }
    else if (e.error === 'audio-capture') { vreau = false; eroare('Nu găsesc microfonul. Verifică dacă e pornit în Windows.'); }
  };
  r.onend = () => { if (rec !== r) return; rec = null; if (!PC && mod === 'conversatie') gataDeTrimis(); if (vreau && (PC || (mod === 'dictare' && auzitCeva))) setTimeout(() => vreau && asculta(), 250); else { $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste(); } };
  r.start();
}
function gataDeTrimis() {
  clearTimeout(ceasTacere); const t = strans.trim(); strans = ''; if (!t) return;
  const rest = cheamaJarvis(t), chemat = !PC || rest !== null || Date.now() < treazPana; // pe telefon ai apăsat deja microfonul
  stergeAuzit();
  if (!chemat) { camp.placeholder = `Am auzit „${t.slice(0, 70)}”. Începe cu „Jarvis”.`; return; }
  camp.placeholder = MODURI.conversatie; const curat = (rest ?? t).trim();
  // Trezit de sunet, iar recunoașterea a prins doar chemarea, stâlcită: nu e încă o cerere.
  if (!curat || (rest === null && Date.now() - trezitLa < 5000 && t.split(/\s+/).length <= 2)) { treazPana = Date.now() + 12000; camp.placeholder = 'Da? Te ascult.'; return; }
  trimite(curat);
}
function opresteAscultarea() {
  clearTimeout(ceasTacere); strans = ''; vreau = false; const r = rec; rec = null; r?.abort(); stergeAuzit(); scena.mic = 0;
  $('#mic').setAttribute('aria-pressed', 'false'); if (st === 'ascult') linisteste();
}

/* ---------- Comenzi ---------- */
function alegeMod(m) {
  mod = m; $$('#moduri button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mod === m)); camp.placeholder = MODURI[m];
  opresteAscultarea(); if (m === 'conversatie') asculta(); else { opresteTrezirea(); if (m === 'scris') camp.focus(); }
}
$('#moduri').onclick = (e) => e.target.dataset.mod && alegeMod(e.target.dataset.mod);
$('#voci').onclick = (e) => {
  if (e.target.dataset.voce === undefined) return;
  vocea = e.target.dataset.voce; $$('#voci button').forEach((b) => b.setAttribute('aria-pressed', b === e.target)); taci();
  if (vocea && st === 'repaus') { const a = ++tura; vorbeste('Așa sună vocea mea.', a).then(() => { if (a === tura) { linisteste(); if (mod === 'conversatie') asculta(); } }); }
};
$('#mic').onclick = () => {
  if (rec) return opresteAscultarea();
  if (st === 'vorbesc') { tura++; taci(); linisteste(); }
  if (mod === 'scris') alegeMod(PC ? 'dictare' : 'conversatie');
  asculta();
};
$('#intrare').onsubmit = (e) => { e.preventDefault(); const t = camp.value; if (!t.trim()) return; puneText(''); baza = ''; trimite(t); };

const inchidePanourile = (fara) => $$('[data-panou]').forEach((x) => { if (x === fara) return; x.setAttribute('aria-expanded', 'false'); $('#' + x.dataset.panou).classList.remove('deschis'); });
$$('[data-panou]').forEach((b) => b.onclick = () => { inchidePanourile(b); const d = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', d); $('#' + b.dataset.panou).classList.toggle('deschis', d); });
addEventListener('pointerdown', (e) => { if (!e.target.closest('aside, [data-panou]')) inchidePanourile(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { tura++; taci(); opresteAscultarea(); linisteste(); inchidePanourile(); if ((graf.deschis || raport.deschis) && !$('#sertar').open) arataVederea(null); } });
/** O singură vedere odată peste discuție: 'agenti', 'raport' sau niciuna. */
function arataVederea(v) {
  inchidePanourile(); $('#b-agenti').setAttribute('aria-pressed', v === 'agenti'); $('#b-raport').setAttribute('aria-pressed', v === 'raport');
  if (v !== 'agenti' && graf.deschis) graf.inchide(); if (v !== 'raport' && raport.deschis) raport.inchide();
  if (v === 'agenti' && !graf.deschis) graf.deschide(); if (v === 'raport' && !raport.deschis) raport.deschide();
  potriveste(); if (!v) jos(true);
}
const arataGraful = (v) => arataVederea(v ? 'agenti' : null);
$('#b-agenti').onclick = () => arataGraful(!graf.deschis);
$('#b-raport').onclick = () => arataVederea(raport.deschis ? null : 'raport');
const panouri = () => import('./panouri.mjs');
$('#b-proiecte').onclick = async () => { inchidePanourile(); (await panouri()).proiecte({ leg, intreaba: (t) => { puneText(t); camp.focus(); } }); };
$('#b-conversatii').onclick = async () => { inchidePanourile(); (await panouri()).conversatii({ leg, continua, pePC: PC, adu: () => local('/api/conversatii/adu', {}) }); };

/* ---------- Pornirea ---------- */
if (PC) {
  camp.focus({ preventScroll: true });
  const configureaza = async () => (await import('./configurare.mjs')).deschide({ cere, vorbeste: (t) => vorbeste(t, ++tura), laInchidere: () => { linisteste(); arataStarea(); } });
  $('#configurare').hidden = false; $('#configurare').onclick = () => { opresteAscultarea(); taci(); configureaza(); };
  arataStarea().then(() => { if (stareJ && !stareJ.gata) configureaza(); });
  if (location.hash === '#agenti') arataGraful(true); // adresa cu #agenti deschide direct pagina Agenți
  if (location.hash === '#raport') arataVederea('raport');
} else {
  const { porneste } = await import('./telefon.mjs'); leg = await porneste({ laConectare: () => { arataStarea(); android?.laConectare(); } });
  // În aplicația Jarvis pentru Android: pașii ceruți de Jarvis se execută pe telefon, iar la fiecare conectare pleacă starea telefonului și rezumatul săptămânii, dacă e unul netrimis.
  // În orice alt browser leagaAndroid întoarce null și pagina rămâne cum era.
  if (window.JarvisAndroid) {
    try { const { leagaAndroid } = await import('./android.mjs'); android = leagaAndroid({ leg, trimite }); } catch (e) { console.warn('Legătura cu aplicația Android nu a pornit:', e.message); }
    if (android) { android.laConectare(); setInterval(() => android.laConectare(), 4 * 60_000); } // calculatorul socotește telefonul conectat 10 minute de la ultimul semn
  }
}
traieste();

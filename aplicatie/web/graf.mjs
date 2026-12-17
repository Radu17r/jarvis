// Pagina Agenți: Jarvis în mijloc, agenții în jur. Starea vie vine din aceleași evenimente ca discuția, deci e la fel pe orice ecran.
// Desenat de mână (SVG pentru fire, butoane pentru noduri): fără nicio bibliotecă, merge și fără internet.
// Telefonul cu aplicația Jarvis pentru Android e și el un nod: conectat sau nu, bateria, și ce pas face Jarvis pe el chiar acum.
import { descriereAgent, limba, loc, numeAgent, t as T, tn } from './i18n.mjs';

const $ = (s) => document.querySelector(s), SVG = 'http://www.w3.org/2000/svg';
const h = (tag, p = {}, ...copii) => { const e = Object.assign(document.createElement(tag), p); e.append(...copii.filter((x) => x != null)); return e; };
const s = (tag, atribute = {}) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(atribute)) e.setAttribute(k, v); return e; };

const POSTA = 'M3.5 6h17v12h-17zM3.5 7l8.5 6.5L20.5 7', TOPAZ = 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.800L3 12l6.800-2.200z';
const SEMNE = {
  windows: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', conectari: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5',
  watchtower: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  premiere: 'M4 5h16v14H4zM10 9.5v5l4.5-2.5z', lightroom: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  documente: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', gmail: POSTA, gmail2: POSTA, yahoo: POSTA, aliasmail: POSTA,
  siteuri: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18',
  social: 'M6 3.5h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM10 9v6l5-3z',
  clienti: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M18 8v6M15 11h6',
  cumparaturi: 'M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8', vreme: 'M7 18.5a4 4 0 0 1-.5-7.970A5.500 5.500 0 0 1 17 9.500a4.500 4.500 0 0 1 .5 8.970z',
  topazvideo: TOPAZ, topazimage: TOPAZ, cyberfolks: 'M4 5h16v6H4zM4 13h16v6H4zM7.5 8h.01M7.5 16h.01',
  instagram: 'M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.500H7A3.500 3.500 0 0 1 3.500 17V7A3.500 3.500 0 0 1 7 3.500zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM17 6.800h.01',
};
const TEL = '@telefon'; // nodul telefonului; nu se poate ciocni cu id-ul unui agent
SEMNE[TEL] = 'M8.5 2.5h7A1.5 1.5 0 0 1 17 4v16a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 20V4a1.5 1.5 0 0 1 1.5-1.500zM10.500 18.500h3';
const VOR = '@vorbire'; // „Cum vorbește”: agentul care învață din mesajele rostite; lucrează pe calculator, fără model și fără cost
SEMNE[VOR] = 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M4 6.500v3M20 6.500v3';
const CC = '@claude-code'; // lucrările date lui Claude Code („Fă tu în Claude Code”): sesiuni pornite de Jarvis în folderul proiectului
SEMNE[CC] = 'M4 5.500h16a1.500 1.500 0 0 1 1.500 1.500v10a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 17V7A1.500 1.500 0 0 1 4 5.500zM7 10l3 2.500L7 15M12.500 15h4.500';
const SEMN_ORICE = 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z';
const numeStare = (st) => ({ liber: T('g.st.liber'), lucreaza: T('g.st.lucreaza'), asteapta: T('g.st.asteapta'), eroare: T('g.st.eroare'), oprit: T('g.st.oprit'), invata: T('g.st.invata'), urmeaza: T('g.st.neconectat'), conectat: T('g.st.conectat'), offline: T('g.st.offline'), neconectat: T('g.st.neconectat') })[st];
const CULOARE = { invata: 'liber', conectat: 'liber', offline: 'oprit', neconectat: 'oprit' }; // stările telefonului se desenează ca cele ale agenților
const scurt = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const bani = (x) => (x >= 0.005 ? T('bani', x.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : x > 0 ? T('bani.sub') : T('bani', 0));
const cand = (la) => { const d = new Date(la), azi = new Date().toDateString() === d.toDateString(); return (azi ? T('azi') : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' })) + ', ' + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const unealta = (n) => String(n).replace(/^mcp__/, '').replaceAll('__', ' · ');

/** `leg` e legătura cu calculatorul (aceeași pe PC și pe telefon), `scena` sfera, `anunta` mesajul scurt de sub antet. */
export function creeazaGraf({ leg, scena, anunta, laDiscutie, laRaport, laSetari = null, laClaudeCode = null }) {
  const sectiune = $('#graf'), plansa = $('#graf-plansa'), fire = $('#graf-fire'), noduri = $('#graf-noduri'), miez = $('#graf-miez'), detalii = $('#graf-detalii'), total = $('#graf-total'), cereAcord = $('#graf-acord');
  cereAcord.onclick = () => laDiscutie?.(); // cererea de acord se citește și se aprobă în discuție
  $('#graf-raport').onclick = () => laRaport?.();
  const vii = new Map(), greseli = new Map(), el = new Map(); // lucrări în curs, ultima eroare pe agent, elementele fiecărui nod
  const pasi = new Map(); // pașii în curs pe telefon: id → { ce, lucrare }
  let date = null, deschis = false, ales = null, ceas = null, ceasViu = null, turaDetalii = 0, limbaDesen = limba();

  /* ---------- Starea fiecărui nod, din evenimente ---------- */
  const aleLui = (id) => [...vii.values()].filter((v) => v.agent === id);
  function stare(a) {
    if (a.id === TEL) return pasi.size ? 'lucreaza' : !date.telefon.viu ? 'neconectat' : date.telefon.offline ? 'offline' : 'conectat';
    if (a.id === VOR) return date.vorbire.pornit ? 'invata' : 'oprit';
    if (a.id === CC && !aleLui(CC).length) return date.claudeCode.lucreaza ? 'lucreaza' : greseli.has(CC) ? 'eroare' : 'liber';
    if (a.val === 2) return 'urmeaza';
    const l = a.id === '' ? [...vii.values()] : aleLui(a.id); // Jarvis lucrează cât lucrează oricare: el împarte și adună
    if (l.some((v) => v.acorduri.size)) return 'asteapta';
    if (l.length) return 'lucreaza';
    return a.oprit ? 'oprit' : greseli.has(a.id) ? 'eroare' : 'liber';
  }
  const incarcare = (tel) => (tel.baterie == null ? '' : tel.baterie + '%' + (tel.laIncarcat ? T('g.baterie.incarca') : ''));
  const baterie = (tel) => (tel.baterie == null ? '' : T('g.baterie', incarcare(tel)));
  function acum(a, st) {
    if (a.id === TEL) { const tel = date.telefon; return st === 'lucreaza' ? [...pasi.values()].at(-1).ce : st === 'neconectat' ? T('g.vazut', cand(tel.la)) : [tel.model, baterie(tel)].filter(Boolean).join(' · ') || T('g.tel.deschisa'); }
    if (a.id === CC && st !== 'lucreaza' && st !== 'asteapta' && st !== 'eroare') { const u = date.claudeCode.ultima; return u ? `${cand(u.la)}: ${u.titlu}` : T('f.g.cc.gol'); }
    if (a.id === CC && st === 'lucreaza' && !aleLui(CC).length) return date.claudeCode.ultima?.titlu ?? T('g.st.lucreaza');
    if (a.id === VOR) { const v = date.vorbire; return v.mesaje ? tn(v.corectii, 'g.corecturi') + ' · ' + tn(v.cuvinte, 'g.cuvinte') : T('g.vorb.asculta'); }
    if (st === 'urmeaza') return T('g.urmeaza');
    if (st === 'oprit') return T('g.oprit');
    if (st === 'eroare') return scurt(greseli.get(a.id), 70);
    if (st === 'asteapta') return T('g.asteapta');
    if (st === 'lucreaza') {
      if (a.id === '') { const altii = [...new Set([...vii.values()].map((v) => v.agent).filter(Boolean))].map((id) => { const x = date.agenti.find((y) => y.id === id); return x ? numeAgent(x) : id; }); if (altii.length) return T('g.dat', altii.join(', ')); }
      const v = (a.id === '' ? [...vii.values()] : aleLui(a.id)).at(-1); return v.unealta ? T('g.cu', scurt(unealta(v.unealta), 40)) : a.id === '' ? T('g.gandeste') : T('g.preia');
    }
    return a.ultima ? `${cand(a.ultima.la)}: ${a.ultima.cerere}` : descriereAgent(a) || '';
  }
  const cost = (a) => (a.cereriAzi ? T('g.cost', bani(a.costAzi), tn(a.cereriAzi, 'g.cereri')) : '');
  // Numele nodurilor se scriu în limba aleasă; agenții puși de om rămân cum i-a numit el.
  const nodTelefon = () => (date?.telefon ? [{ id: TEL, nume: T('g.telefon'), val: 1, oprit: false, descriere: '', costAzi: 0, cereriAzi: 0, ultima: null }] : []);
  const nodVorbire = () => (date?.vorbire ? [{ id: VOR, nume: T('g.vorbire'), val: 1, oprit: false, descriere: '', costAzi: 0, cereriAzi: 0, ultima: null }] : []);
  const nodCC = () => (date?.claudeCode ? [{ id: CC, nume: 'Claude Code', val: 1, oprit: false, descriere: '', costAzi: 0, cereriAzi: 0, ultima: null }] : []);
  const toti = () => (date ? [{ id: '', nume: 'Jarvis', val: 1, oprit: false, descriere: '', ...date.main }, ...date.agenti.map((a) => ({ ...a, nume: numeAgent(a) })), ...nodCC(), ...nodTelefon(), ...nodVorbire()] : []);

  /* ---------- Desenul ---------- */
  function deseneaza() {
    noduri.replaceChildren(); fire.replaceChildren(); el.clear();
    for (const a of toti()) {
      const semn = s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); semn.append(s('path', { d: SEMNE[a.id] ?? SEMN_ORICE }));
      const n = { fir: null, curge: null, nume: h('b', { textContent: a.nume }), stare: h('span', { className: 'st' }), acum: h('span', { className: 'acum' }), cost: h('span', { className: 'cost' }) };
      n.buton = h('button', { type: 'button', className: 'nod' + (a.id === '' ? ' main' : a.id === TEL || a.id === VOR || a.id === CC ? ' telefon' : ''), onclick: () => alege(a.id) }, a.id === '' ? null : h('i', {}, semn), n.nume, n.stare, n.acum, n.cost);
      if (a.id !== '') { n.fir = s('line', { class: 'fir' }); n.curge = s('line', { class: 'curge' }); fire.append(n.fir, n.curge); }
      noduri.append(n.buton); el.set(a.id, n);
    }
    asaza(); improspateaza();
  }
  function improspateaza() {
    cereAcord.hidden = ![...vii.values()].some((v) => v.acorduri.size);
    if (!date) return; let lucru = 0, platit = 0, cereri = 0;
    for (const a of toti()) {
      const n = el.get(a.id), st = stare(a); if (!n) continue;
      n.buton.dataset.st = CULOARE[st] ?? st; if (a.id === TEL) n.buton.dataset.tel = st; n.buton.setAttribute('aria-label', `${a.nume}: ${numeStare(st)}`); n.buton.setAttribute('aria-pressed', ales === a.id);
      n.stare.textContent = numeStare(st); n.acum.textContent = acum(a, st); n.cost.textContent = a.val === 2 ? '' : cost(a); n.cost.classList.toggle('are', a.cereriAzi > 0);
      n.fir?.setAttribute('data-st', CULOARE[st] ?? st); n.curge?.setAttribute('data-st', CULOARE[st] ?? st);
      if (a.id !== '' && a.id !== TEL && a.id !== VOR && (st === 'lucreaza' || st === 'asteapta')) lucru++;
      platit += a.costAzi; cereri += a.cereriAzi;
    }
    total.textContent = T('g.total', lucru ? tn(lucru, 'g.total') : vii.size ? T('g.total.jarvis') : T('g.total.liberi'), tn(cereri, 'g.cereri'), bani(platit));
  }
  // Agenții activi pe un inel în jurul lui Jarvis. Cei încă neconectați stau mai departe: pe lateral când e loc pe lat, sus și jos când ecranul e înalt.
  function asaza() {
    const W = plansa.clientWidth, H = plansa.clientHeight; if (!W || !H || !date) return;
    const inalt = W / H < 1, mic = W < 620, cx = W / 2, cy = H / 2 - (inalt ? 22 : 16), activi = [...date.agenti.filter((a) => a.val !== 2), ...nodCC(), ...nodTelefon(), ...nodVorbire()], viitori = date.agenti.filter((a) => a.val === 2);
    plansa.dataset.marime = mic ? 'mic' : W >= 1500 && H >= 700 ? 'mare' : 'mediu';
    const pune = (id, x, y) => { const n = el.get(id); if (!n) return; n.buton.style.left = x + 'px'; n.buton.style.top = y + 'px'; for (const l of [n.fir, n.curge]) if (l) { l.setAttribute('x1', cx); l.setAttribute('y1', cy); l.setAttribute('x2', x); l.setAttribute('y2', y); } };
    miez.style.left = cx + 'px'; miez.style.top = cy + 'px'; pune('', cx, cy);
    const rx = W * (inalt ? .36 : .31), ry = H * (inalt ? .285 : .33);
    activi.forEach((a, i) => { const u = -Math.PI / 2 + i * 2 * Math.PI / activi.length; pune(a.id, cx + rx * Math.cos(u), cy + ry * Math.sin(u)); });
    const RX = W * .455, RY = H * (inalt ? .41 : .40), pas = 23 * Math.PI / 180, unu = Math.ceil(viitori.length / 2);
    viitori.forEach((a, i) => {
      const primii = i < unu, k = primii ? i : i - unu, cati = primii ? unu : viitori.length - unu, u = (primii ? 0 : Math.PI) + (k - (cati - 1) / 2) * pas;
      if (inalt) pune(a.id, W * (k + .5) / cati, cy + (primii ? RY : -RY)); else pune(a.id, cx + RX * Math.cos(u), cy + RY * Math.sin(u));
    });
  }
  new ResizeObserver(asaza).observe(plansa);

  /* ---------- Datele de pe calculator ---------- */
  async function incarca() {
    try {
      const d = await leg.agenti(), semn = (x) => JSON.stringify([x.agenti.map((a) => [a.id, a.nume, a.val]), !!x.telefon, !!x.vorbire]), refac = !date || semn(d) !== semn(date) || limbaDesen !== limba();
      date = d; limbaDesen = limba(); if (refac) deseneaza(); else improspateaza(); anunta?.(''); if (ales === TEL || ales === VOR || ales === CC) arataDetalii(ales, true);
    } catch (e) { if (!date) total.textContent = e.message; }
  }
  const incarcaCurand = () => { clearTimeout(ceas); ceas = setTimeout(() => { if (deschis) incarca(); if (deschis && ales !== null) arataDetalii(ales, true); }, 600); };

  /* ---------- Panoul unui agent ---------- */
  function alege(id) { ales = ales === id ? null : id; improspateaza(); if (ales === null) inchideDetalii(); else arataDetalii(ales); }
  function inchideDetalii() { ales = null; detalii.hidden = true; detalii.replaceChildren(); sectiune.classList.remove('cu-detalii'); improspateaza(); }
  async function arataDetalii(id, pastreaza) {
    const a = toti().find((x) => x.id === id), tura = ++turaDetalii; if (!a) return inchideDetalii();
    const corp = h('div', { className: 'corp' }, h('p', { className: 'nota', textContent: T('s.incarca') }));
    if (!pastreaza || detalii.hidden) {
      detalii.replaceChildren(h('div', { className: 'cap' }, h('h2', { textContent: a.nume }), h('button', { type: 'button', className: 'buton', textContent: T('s.inchide'), onclick: inchideDetalii })), corp);
      detalii.hidden = false; sectiune.classList.add('cu-detalii'); detalii.scrollTop = 0;
    }
    if (id === VOR) return void (detalii.querySelector('.corp') ?? corp).replaceChildren(...detaliiVorbire());
    if (id === CC) { const st = stare(a), cap = h('p', { className: 'acum-mare' }, h('span', { className: 'st', textContent: numeStare(st) }), ' · ' + acum(a, st)); cap.dataset.st = st; return void (detalii.querySelector('.corp') ?? corp).replaceChildren(cap, h('p', { className: 'nota', textContent: T('f.g.cc.nota') }), h('p', {}, h('button', { type: 'button', className: 'buton', textContent: T('f.g.cc.vezi'), onclick: () => laClaudeCode?.() }))); }
    if (id === TEL) return void (detalii.querySelector('.corp') ?? corp).replaceChildren(...detaliiTelefon()); // tot ce se știe despre telefon a venit deja cu graful
    let d; try { d = await leg.agent(id); } catch (e) { if (tura === turaDetalii && !pastreaza) corp.replaceChildren(h('p', { className: 'nota', textContent: e.message })); return; }
    if (tura !== turaDetalii || ales !== id) return;
    const st = stare(a), parti = [h('p', { className: 'acum-mare' }, h('span', { className: 'st', textContent: numeStare(st) }), ' · ' + acum(a, st))];
    parti[0].dataset.st = st;
    if (id !== '' && d.val !== 2) {
      const gresit = h('p', { className: 'alarma' }), nota = h('p', { className: 'nota', textContent: d.oprit ? T('g.oprit.nota') : T('g.pornit.nota') });
      const buton = (text, pornit) => h('button', { type: 'button', textContent: text, ariaPressed: String(d.oprit !== pornit), onclick: async (e) => {
        if (d.oprit !== pornit) return; grup.querySelectorAll('button').forEach((b) => (b.disabled = true)); gresit.textContent = '';
        try { await leg.comutaAgent(id, pornit); aplicaComutare(id, !pornit); } catch (x) { gresit.textContent = x.message; grup.querySelectorAll('button').forEach((b) => (b.disabled = false)); }
      } });
      const grup = h('div', { className: 'grup', role: 'group', ariaLabel: T('g.comuta') }, buton(T('g.pornit'), true), buton(T('g.oprit.b'), false));
      parti.push(grup, nota, gresit);
    } else if (d.val === 2) parti.push(h('p', { className: 'nota', textContent: T('g.val2') }));
    parti.push(h('h3', { textContent: T('g.lucrari') }), d.lucrari.length ? h('ul', {}, ...d.lucrari.map((l) => h('li', { className: l.eroare ? 'gresita' : '' }, h('span', { className: 'nota', textContent: `${cand(l.la)}${l.model ? ' · ' + l.model : ''}${l.cost ? ' · ' + bani(l.cost) : ''}` }), h('b', { textContent: l.cerere }), h('p', { textContent: l.raspuns })))) : h('p', { className: 'nota', textContent: T('g.lucrari.gol') }));
    if (d.memorie !== null && d.memorie !== undefined) parti.push(h('h3', { textContent: id === '' ? T('g.memorie.main') : T('g.memorie') }), d.memorie.trim() ? h('pre', { className: 'memorie', textContent: d.memorie.trim(), tabIndex: 0 }) : h('p', { className: 'nota', textContent: T('g.memorie.gol') }),
      d.memorieLa ? h('p', { className: 'nota', textContent: T('g.memorie.la', cand(d.memorieLa)) }) : null);
    const cap = detalii.querySelector('.corp') ?? corp; cap.replaceChildren(...parti.filter(Boolean));
  }
  function detaliiTelefon() {
    const tel = date.telefon, st = stare({ id: TEL }), da = (v) => (v ? T('g.da') : T('g.nu')), cap = h('p', { className: 'acum-mare' }, h('span', { className: 'st', textContent: numeStare(st) }), ' · ' + acum({ id: TEL }, st)); cap.dataset.st = CULOARE[st] ?? st;
    const randuri = [[T('g.telefon'), [tel.model, tel.android && 'Android ' + tel.android].filter(Boolean).join(', ')], [T('g.tel.baterie'), incarcare(tel)], [T('g.tel.ecran'), da(tel.acces.ecran)], [T('g.tel.notificari'), da(tel.acces.notificari)], [T('g.tel.utilizare'), da(tel.acces.utilizare)], [T('g.tel.aplicatie'), tel.versiune], [T('g.tel.semn'), cand(tel.la)]];
    return [cap, h('ul', {}, ...randuri.filter((r) => r[1]).map(([nume, v]) => h('li', {}, h('span', { className: 'nota', textContent: nume }), h('b', { textContent: v })))),
      h('p', { className: 'nota', textContent: tel.viu ? T('g.tel.viu') : T('g.tel.mort') }),
      tel.viu && !tel.acces.ecran ? h('p', { className: 'nota', textContent: T('g.tel.faraecran') }) : null].filter(Boolean);
  }
  function detaliiVorbire() {
    const v = date.vorbire, st = stare({ id: VOR }), cap = h('p', { className: 'acum-mare' }, h('span', { className: 'st', textContent: numeStare(st) }), ' · ' + acum({ id: VOR }, st)); cap.dataset.st = CULOARE[st] ?? st;
    const randuri = [[T('g.vorb.mesaje'), String(v.mesaje)], [T('g.vorb.sigure'), String(v.corectii)], [T('g.vorb.proba'), String(v.inProba)], [T('g.vorb.cuvinte'), String(v.cuvinte)], [T('g.vorb.la'), v.la ? cand(v.la) : '']];
    return [cap, h('ul', {}, ...randuri.filter((r) => r[1]).map(([nume, x]) => h('li', {}, h('span', { className: 'nota', textContent: nume }), h('b', { textContent: x })))),
      h('p', { className: 'nota', textContent: T('g.vorb.nota') }),
      h('p', {}, h('button', { type: 'button', className: 'buton', textContent: T('g.vorb.vezi'), onclick: () => laSetari?.() }))];
  }
  function aplicaComutare(id, oprit) { const a = date?.agenti.find((x) => x.id === id); if (!a) return; a.oprit = oprit; improspateaza(); if (ales === id) arataDetalii(id, true); }

  return {
    get deschis() { return deschis; },
    deschide() { deschis = true; sectiune.hidden = false; document.body.dataset.vedere = 'agenti'; scena.loc = miez; incarca(); clearInterval(ceasViu); ceasViu = setInterval(incarca, 60_000); }, // starea telefonului se învechește singură
    inchide() { deschis = false; clearInterval(ceasViu); inchideDetalii(); sectiune.hidden = true; if (document.body.dataset.vedere === 'agenti') delete document.body.dataset.vedere; scena.loc = null; },
    /** Limba s-a schimbat: nodurile și panoul deschis se rescriu. */
    laLimba() { if (!date) return; limbaDesen = limba(); deseneaza(); if (deschis && ales !== null) arataDetalii(ales); },
    /** Ce știe calculatorul la deschidere sau după o pană de legătură. */
    sesiune(x) { vii.clear(); pasi.clear(); for (const l of x.lucrari) vii.set(l.id, { agent: l.agent ?? '', unealta: l.unealta ?? null, acorduri: new Set(l.acorduri.map((q) => q.id)) }); improspateaza(); if (deschis) incarcaCurand(); },
    /** Fiecare eveniment al conversației comune trece și pe aici. */
    eveniment(e) {
      if (e.tip === 'agent-comutat') return aplicaComutare(e.agent, e.oprit);
      // Pașii de pe telefon au id-ul lor; lucrarea din care vin e în `lucrare`.
      if (e.tip === 'telefon') { pasi.set(e.id, { ce: e.ce ?? T('g.st.lucreaza'), lucrare: e.lucrare }); return improspateaza(); }
      if (e.tip === 'telefon-gata') { pasi.delete(e.id); return improspateaza(); }
      if (e.tip === 'telefon-stare') { if (deschis) incarcaCurand(); return; }
      if (e.tip === 'cerere') vii.set(e.id, { agent: '', unealta: null, acorduri: new Set() });
      const v = vii.get(e.id); if (!v) return;
      if (e.tip === 'pas') { v.agent = e.agent ?? ''; v.unealta = null; greseli.delete(v.agent); }
      else if (e.tip === 'unealta') { v.unealta = e.nume; if (e.agent) v.agent = e.agent; }
      else if (e.tip === 'acord') v.acorduri.add(e.acord.id);
      else if (e.tip === 'acord-inchis') v.acorduri.delete(e.acord);
      else if (e.tip === 'gata' || e.tip === 'eroare') { if (e.tip === 'eroare') greseli.set(v.agent, e.mesaj ?? T('g.st.eroare')); else greseli.delete(v.agent); vii.delete(e.id); for (const [k, p] of pasi) if (p.lucrare === e.id) pasi.delete(k); if (deschis) incarcaCurand(); }
      else if (e.tip !== 'cerere') return;
      improspateaza();
    },
  };
}

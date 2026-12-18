// Echipa: agenții lui Jarvis, pe carduri, cel mult două niveluri deodată (Echipa → agent → sub-agenții lui, ca carduri în pagina agentului).
// Starea vie (cine lucrează acum, cine așteaptă un „Da”) vine din aceleași evenimente ca discuția, deci e la fel pe orice ecran.
// Pagina fiecărui agent are aceeași formă: ce face, „Vorbește cu …”, ce poate face, sub-agenții, ce a lucrat, apoi „Reguli și setări” pliate.
// Catalogul „Angajează un agent” e tot aici: fiecare card spune ce face, o frază de încercat, ce folosește și cât costă.
// Telefonul, „Cum vorbește” și Claude Code sunt și ei carduri, sub Jarvis.
import { descriereAgent, limba, loc, numeAgent, t as T, tn } from './i18n.mjs';
import { MODULE } from './module.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
// replaceChildren scrie „null” pentru golurile lăsate de condiții: le scoatem înainte.
const pune = (el, ...copii) => el.replaceChildren(...copii.flat(Infinity).filter((x) => x != null && x !== false));
const TEL = '@telefon', VOR = '@vorbire', CC = '@claude-code', CATALOG = '@catalog';
const SPECIALI = new Set([TEL, VOR, CC]);
// Zonele Echipei: puține grupe, după cum trăiește omul (nu după cum e făcută aplicația).
const ZONE = ['zi', 'lucru', 'hobby', 'jarvis'];
const ZONA = { 'mod-calendar': 'zi', vreme: 'zi', 'mod-jurnal': 'zi', 'mod-aerliber': 'hobby', jarvis: 'jarvis', [TEL]: 'jarvis', [VOR]: 'jarvis', [CC]: 'jarvis' };
const PREA_MULTI = 8; // de aici în sus apare căutarea în echipă
const scurt = (t, n) => { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const bani = (x) => (x >= 0.005 ? T('bani', x.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : x > 0 ? T('bani.sub') : T('bani', 0));
const cand = (la) => { const d = new Date(la), azi = new Date().toDateString() === d.toDateString(); return (azi ? T('azi') : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' })) + ', ' + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const simplu = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Descrierea din tabel, când configurarea agentului nu are una.
const dinTabel = (k) => { const x = T(k); return x === k ? '' : x; };
const ingust = () => matchMedia('(max-width: 560px)').matches;

/**
 * `leg`: legătura cu calculatorul (agenti, agent, comutaAgent, echipa). `laPagina(pagina, titlu)` deschide o pagină a unui agent (o foaie, într-o singură filă);
 * `laVorbeste(text)` pune începutul unei cereri în câmpul de scris; `laClaudeCode` duce în altă parte; `setariAgent(id)` dă setările care țin doar de acel agent.
 */
export function creeazaGraf({ leg, laClaudeCode = null, laPagina = null, laVorbeste = null, setariAgent = null }) {
  const sectiune = $('#graf');
  const vii = new Map(), greseli = new Map(), pasi = new Map();
  let date = null, catalog = null, deschis = false, ales = null, cautare = '', mesaj = null, ceasViu = null, ceas = null, tura = 0, laReguli = null;
  const reguliDeschise = new Set(); // „Reguli și setări” rămân deschise la redesenare (la fiecare minut și la fiecare eveniment)

  /* ---------- Cine e cine ---------- */
  const nodTelefon = () => (date?.telefon ? [{ id: TEL, nume: T('g.telefon'), val: 1, fel: 'special', descriere: T('ag.telefon.d'), costAzi: 0, cereriAzi: 0 }] : []);
  const nodVorbire = () => (date?.vorbire ? [{ id: VOR, nume: T('g.vorbire'), val: 1, fel: 'special', descriere: T('g.vorb.nota'), costAzi: 0, cereriAzi: 0 }] : []);
  const nodCC = () => (date?.claudeCode ? [{ id: CC, nume: 'Claude Code', val: 1, fel: 'special', descriere: '', costAzi: 0, cereriAzi: 0 }] : []);
  function toti() {
    if (!date) return [];
    const ag = date.agenti.map((a) => ({ ...a, nume: a.modul ? T('ag.' + a.modul) : numeAgent(a), descriere: a.modul ? T('ag.' + a.modul + '.d') : descriereAgent(a) || dinTabel('srv.ag.' + a.id + '.d') }));
    const subJarvis = ag.some((a) => a.id === 'jarvis') ? 'jarvis' : null;
    return [...ag, ...[...nodCC(), ...nodTelefon(), ...nodVorbire()].map((x) => ({ ...x, parinte: subJarvis, copii: 0 }))];
  }
  const nod = (id) => toti().find((a) => a.id === id);
  const copiiLui = (id) => toti().filter((a) => (a.parinte ?? null) === id);
  const urmasi = (id) => copiiLui(id).flatMap((c) => [c, ...urmasi(c.id)]);
  const lant = (id) => { const r = []; let a = nod(id); const vazut = new Set(); while (a && !vazut.has(a.id)) { vazut.add(a.id); r.unshift(a); a = a.parinte ? nod(a.parinte) : null; } return r; };

  /* ---------- Starea fiecăruia, din evenimente ---------- */
  const aleLui = (id) => [...vii.values()].filter((v) => v.agent === id);
  function stare(a) {
    if (a.id === TEL) return pasi.size ? 'lucreaza' : !date.telefon.viu ? 'neconectat' : 'liber';
    if (a.id === VOR) return date.vorbire.pornit ? 'liber' : 'oprit';
    if (a.id === CC) return date.claudeCode.lucreaza ? 'lucreaza' : 'liber';
    if (a.val === 2) return 'neconectat';
    const ids = new Set([a.id, ...urmasi(a.id).map((x) => x.id)]), l = [...vii.values()].filter((v) => ids.has(v.agent));
    if (l.some((v) => v.acorduri.size)) return 'asteapta';
    if (l.length) return 'lucreaza';
    if (a.oprit) return 'oprit';
    return [...ids].some((i) => greseli.has(i)) ? 'eroare' : 'liber';
  }
  const randStare = (a) => {
    const st = stare(a);
    if (st !== 'liber') return T('ec.st.' + st);
    if (a.id === TEL) return [date.telefon.model, date.telefon.baterie != null ? date.telefon.baterie + '%' : ''].filter(Boolean).join(' · ') || T('ec.st.liber');
    if (a.id === VOR) return date.vorbire.mesaje ? tn(date.vorbire.corectii, 'g.corecturi') : T('g.vorb.asculta');
    if (a.id === CC) return date.claudeCode.ultima ? scurt(date.claudeCode.ultima.titlu, 60) : T('f.g.cc.gol');
    if (a.ultima && Date.now() - Date.parse(a.ultima.la) < 7 * 864e5) return `${cand(a.ultima.la)}: ${scurt(a.ultima.cerere, 60)}`;
    return scurt(a.descriere, 90);
  };

  /* ---------- Bucățile de pagină ---------- */
  const buton = (text, f, cls = 'buton') => h('button', { type: 'button', className: cls, textContent: text, onclick: f });
  const nota = (text, cls = 'nota') => h('p', { className: cls, textContent: text });
  function card(a) {
    const st = stare(a), sub = a.copii ? tn(a.copii, 'ec.sub') : '';
    const b = h('button', { type: 'button', className: 'ec-card', onclick: () => arata(a.id) },
      h('b', { textContent: a.nume }), h('span', { className: 'ec-st', textContent: randStare(a) }),
      sub || a.cereriTotal ? h('span', { className: 'ec-mic', textContent: [sub, a.cereriTotal ? T('ec.cost', bani(a.costTotal ?? 0)) : ''].filter(Boolean).join(' · ') }) : null);
    b.dataset.st = st; b.setAttribute('aria-label', `${a.nume}: ${T('ec.st.' + st)}`); return b;
  }
  const zonaDe = (a) => ZONA[a.id] ?? 'lucru';

  function paginaEchipa() {
    const sus = toti().filter((a) => !a.parinte), filtru = simplu(cautare).trim();
    const potriviti = filtru ? toti().filter((a) => simplu(a.nume + ' ' + (a.descriere ?? '')).includes(filtru)) : null;
    const azi = new Date().toDateString(), recenti = sus.length > 4 ? toti().filter((a) => a.ultima && new Date(a.ultima.la).toDateString() === azi && !a.copii).slice(0, 3) : [];
    return [
      h('div', { className: 'ec-cap' }, h('h2', { id: 'ec-titlu', tabIndex: -1, textContent: T('ec.titlu') }), nota(T('ec.d'))),
      toti().length >= PREA_MULTI ? h('input', { type: 'search', className: 'ec-cauta', value: cautare, placeholder: T('ec.cauta'), 'aria-label': T('ec.cauta'), oninput: (e) => { cautare = e.target.value; deseneaza(true); } }) : null,
      potriviti ? (potriviti.length ? h('div', { className: 'ec-grila' }, potriviti.map(card)) : nota(T('ec.cauta.gol'))) : [
        recenti.length ? [h('h3', { textContent: T('ec.recent') }), h('div', { className: 'ec-grila' }, recenti.map(card))] : null,
        ZONE.map((z) => { const l = sus.filter((a) => zonaDe(a) === z); return l.length ? [h('h3', { textContent: T('ec.zona.' + z) }), h('div', { className: 'ec-grila' }, l.map(card))] : null; }),
      ],
      h('div', { className: 'ec-grila' }, h('button', { type: 'button', className: 'ec-card ec-nou', onclick: () => arata(CATALOG) }, h('b', { textContent: '+ ' + T('ec.angajeaza') }), h('span', { className: 'ec-st', textContent: T('cat.d') }))),
    ];
  }

  function inapoi(a) {
    const l = lant(a.id), parinte = l.length > 1 ? l.at(-2) : null;
    return h('div', { className: 'ec-sus' },
      buton('‹ ' + T('ec.inapoi', parinte ? parinte.nume : T('ec.titlu')), () => arata(parinte ? parinte.id : null), 'buton ec-inapoi'),
      // Pe PC, de la al treilea nivel: și drumul întreg.
      !ingust() && l.length >= 3 ? h('nav', { className: 'ec-drum', 'aria-label': T('ec.titlu') }, buton(T('ec.titlu'), () => arata(null), 'legatura'), l.slice(0, -1).map((x) => [' › ', buton(x.nume, () => arata(x.id), 'legatura')]), ' › ', h('span', { textContent: a.nume })) : null);
  }

  function paginaAgent(a, t0) {
    const st = stare(a), copii = copiiLui(a.id), m = a.modul ? MODULE.find((x) => x.id === a.modul) : null;
    const parti = [inapoi(a), h('div', { className: 'ec-cap' }, h('h2', { id: 'ec-titlu', tabIndex: -1, textContent: a.nume }), a.descriere ? nota(a.descriere) : null, h('p', { className: 'ec-stare', textContent: T('ec.st.' + st) }))];
    if (mesaj) parti.push(mesaj instanceof Node ? mesaj : nota(mesaj, 'nota ec-mesaj'));
    // Vorbește cu el: conversația principală, cu cererea îndreptată spre el.
    // Și funcțiile cu pagină proprie (Calendar, Jurnal de ieșiri…): se vorbește cu ele la fel (QA UX).
    if ((a.fel !== 'functie' || a.modul) && !SPECIALI.has(a.id) && a.val !== 2 && !a.oprit) parti.push(h('div', { className: 'butoane' }, buton(T('ec.vorbeste', a.nume), () => laVorbeste?.(T('ec.vorbeste.prefix', a.nume)), 'buton plin')));
    if (a.val === 2) parti.push(nota(T('ec.neconectat')), h('div', { className: 'butoane' }, buton(T('ec.leaga'), () => laVorbeste?.(T('ec.leaga.fraza', a.nume)), 'buton plin')));
    // Ce poate face: paginile lui (aceleași foi ca peste tot, deschise doar pe partea lui).
    if (m?.pagini?.length) {
      parti.push(h('h3', { textContent: T('ec.functii') }), h('div', { className: 'ec-grila' }, m.pagini.map((p) => h('button', { type: 'button', className: 'ec-card ec-functie', onclick: () => laPagina?.(p, T('ag.' + m.id + '.p.' + p.id)) }, h('b', { textContent: T('ag.' + m.id + '.p.' + p.id) })))));
      if (m.foloseste?.length) parti.push(nota(T('ec.foloseste', m.foloseste.map((c) => T('ec.cap.' + c)).join(', '))));
    }
    if (a.id === TEL) parti.push(...detaliiTelefon());
    if (a.id === VOR) { parti.push(...detaliiVorbire()); const st = setariAgent?.(VOR); if (st) parti.push(h('h3', { id: 'ec-reguli', tabIndex: -1, textContent: T('ec.reguli') }), st); }
    if (a.id === CC) parti.push(nota(date.claudeCode.ultima ? `${cand(date.claudeCode.ultima.la)}: ${date.claudeCode.ultima.titlu}` : T('f.g.cc.gol')), h('div', { className: 'butoane' }, buton(T('f.g.cc.vezi'), () => laClaudeCode?.())));
    // Sub-agenții: instanțe reale (conturi, clienți, proiecte), câte un card.
    if (copii.length) parti.push(h('h3', { textContent: T('ec.sub') }), h('div', { className: 'ec-grila' }, copii.map(card)));
    if (SPECIALI.has(a.id)) return parti;
    // Ce a lucrat și ce a ținut minte (doar agenții care lucrează cu modelul au memorie).
    const activ = h('div', {}, nota(T('s.incarca')));
    parti.push(h('h3', { textContent: T('ec.activitate') }), activ);
    const reguli = h('details', { className: 'ec-reguli', id: 'ec-reguli', open: reguliDeschise.has(a.id), ontoggle: (e) => { if (e.currentTarget.open) reguliDeschise.add(a.id); else reguliDeschise.delete(a.id); } }, h('summary', { textContent: T('ec.reguli') }));
    // Setările care țin doar de acest agent (din Setări au plecat aici): ecranul pe tot monitorul la Calculator, sursa vremii la Vreme…
    const proprii = setariAgent?.(a.id); if (proprii) reguli.append(proprii);
    if (a.fel !== 'grup' && a.val !== 2 && !a.nucleu) {
      const p = nota(a.oprit ? T('ec.comuta.nu') : T('ec.comuta.da'));
      const c = h('input', { type: 'checkbox', className: 'comutator', checked: !a.oprit, onchange: async (e) => { e.target.disabled = true; try { await leg.comutaAgent(a.id, e.target.checked); await incarca(); } catch (x) { mesaj = x.message; e.target.checked = !e.target.checked; deseneaza(true); } finally { e.target.disabled = false; } } });
      reguli.append(h('label', { className: 'ec-comuta' }, h('span', { textContent: T('ec.comuta') }), c), p);
    }
    if (a.fel !== 'functie') reguli.append(formAdauga(a));
    if (a.nucleu) reguli.append(nota(T('ec.nucleu')));
    else if (a.fel !== 'grup') reguli.append(nota(T('ec.scoate.nota')), h('div', { className: 'butoane' }, buton(T('ec.scoate'), async (e) => {
      e.target.disabled = true; try { aplica(await leg.echipa('scoate', { id: a.id })); arata(a.parinte ?? null, T('ec.scos', a.nume)); } catch (x) { mesaj = x.message; deseneaza(true); }
    }, 'buton pericol')));
    parti.push(reguli);
    (async () => {
      let d; try { d = await leg.agent(a.id); } catch (e) { if (t0 === tura) pune(activ, nota(e.message)); return; }
      if (t0 !== tura) return;
      pune(activ, d.lucrari.length ? h('ul', { className: 'ec-lista' }, d.lucrari.slice(0, 5).map((l) => h('li', { className: l.eroare ? 'gresita' : '' }, h('span', { className: 'nota', textContent: cand(l.la) }), h('p', { textContent: scurt(l.cerere, 160) })))) : nota(T('ec.activitate.gol')));
      if (a.fel === 'agent' && d.memorie != null) reguli.append(h('h4', { textContent: T('ec.memorie') }), d.memorie.trim() ? h('pre', { className: 'memorie', textContent: d.memorie.trim(), tabIndex: 0 }) : nota(T('ec.memorie.gol')));
    })();
    return parti;
  }
  function formAdauga(a) {
    const camp = (et, ph, max) => { const i = h('input', { type: 'text', maxLength: max, placeholder: ph ?? '' }); return { i, el: h('label', { className: 'ec-camp' }, h('span', { textContent: et }), i) }; };
    const n = camp(T('ec.nume'), T('ec.nume.ph'), 60), d = camp(T('ec.desc'), '', 200), c = camp(T('ec.cuvinte'), T('ec.cuvinte.ph'), 300);
    return h('details', { className: 'ec-adauga' }, h('summary', { textContent: T('ec.adauga') }), nota(T('ec.adauga.nota')), n.el, d.el, c.el,
      h('div', { className: 'butoane' }, buton(T('ec.adauga'), async (e) => {
        e.target.disabled = true; try { const r = await leg.echipa('adauga', { parinte: a.id, nume: n.i.value, descriere: d.i.value, chei: c.i.value }); aplica(r); mesaj = T('ec.adaugat', r.adaugat.nume, r.adaugat.parinte); deseneaza(true); } catch (x) { mesaj = x.message; deseneaza(true); } finally { e.target.disabled = false; }
      }, 'buton plin')));
  }

  function paginaCatalog(t0) {
    const parti = [h('div', { className: 'ec-sus' }, buton('‹ ' + T('ec.inapoi', T('ec.titlu')), () => arata(null), 'buton ec-inapoi')), h('div', { className: 'ec-cap' }, h('h2', { id: 'ec-titlu', tabIndex: -1, textContent: T('cat.titlu') }), nota(T('cat.d')))];
    if (mesaj) parti.push(mesaj instanceof Node ? mesaj : nota(mesaj, 'nota ec-mesaj'));
    const lista = h('div', { className: 'ec-grila ec-catalog' }, nota(T('s.incarca'))); parti.push(lista);
    (async () => {
      try { catalog = (await leg.echipa('catalog')).catalog; } catch (e) { if (t0 === tura) pune(lista, nota(e.message)); return; }
      if (t0 !== tura) return;
      pune(lista, ...(catalog.liberi.length ? catalog.liberi.map((x) => h('div', { className: 'ec-card ec-oferta' + (x.propus ? ' propus' : '') },
        h('b', { textContent: T('ag.' + x.modul) }), x.propus ? nota(T('cat.propus'), 'nota ec-propus') : null, h('p', { textContent: T('ag.' + x.modul + '.d') }),
        nota(T('cat.exemplu', T('ag.' + x.modul + '.ex'))), nota(T('cat.acces', T('ag.' + x.modul + '.acces'))), nota(T('cat.cost', T('cat.cost.' + (x.cost === 'model' ? 'model' : 'gratuit')))),
        x.cere.length ? nota(T('cat.cere', x.cere.map((c) => T('cat.cere.' + c)).join(', '))) : null,
        x.depinde.length ? nota(T('cat.depinde', x.depinde.map((d) => T('ag.' + d)).join(', '))) : null,
        h('div', { className: 'butoane' }, buton(T('cat.angajeaza'), async (e) => {
          e.target.disabled = true;
          try {
            aplica(await leg.echipa('angajeaza', { modul: x.modul }));
            // Agentul nou vine cu o primă sarcină: o frază de încercat, pusă în conversație dintr-o apăsare.
            mesaj = h('div', { className: 'ec-mesaj' }, nota(T('cat.angajat', T('ag.' + x.modul))), h('div', { className: 'butoane' }, buton(T('cat.incearca') + ': „' + T('ag.' + x.modul + '.ex') + '”', () => { mesaj = null; laVorbeste?.(T('ag.' + x.modul + '.ex')); }, 'buton plin')));
            deseneaza(true);
          } catch (y) { mesaj = y.message; deseneaza(true); }
        }, 'buton plin')))) : [nota(T('cat.gol'))]),
      catalog.scosi.length ? [h('h3', { textContent: T('cat.scosi') }), ...catalog.scosi.map((x) => h('div', { className: 'ec-card ec-oferta' }, h('b', { textContent: x.nume }), h('div', { className: 'butoane' }, buton(T('cat.reia'), async () => { aplica(await leg.echipa('reia', { id: x.id })); deseneaza(true); }))))] : null);
    })();
    return parti;
  }

  function detaliiTelefon() {
    const tel = date.telefon, da = (v) => (v ? T('g.da') : T('g.nu'));
    const randuri = [[T('g.telefon'), [tel.model, tel.android && 'Android ' + tel.android].filter(Boolean).join(', ')], [T('g.tel.baterie'), tel.baterie == null ? '' : tel.baterie + '%'], [T('g.tel.ecran'), da(tel.acces?.ecran)], [T('g.tel.notificari'), da(tel.acces?.notificari)]];
    return [h('ul', { className: 'ec-lista' }, randuri.filter((r) => r[1]).map(([n, v]) => h('li', {}, h('span', { className: 'nota', textContent: n }), h('b', { textContent: v })))), nota(tel.viu ? T('g.tel.viu') : T('g.tel.mort'))];
  }
  function detaliiVorbire() {
    const v = date.vorbire, randuri = [[T('g.vorb.mesaje'), String(v.mesaje)], [T('g.vorb.sigure'), String(v.corectii)], [T('g.vorb.cuvinte'), String(v.cuvinte)]];
    return [h('ul', { className: 'ec-lista' }, randuri.map(([n, x]) => h('li', {}, h('span', { className: 'nota', textContent: n }), h('b', { textContent: x })))), nota(T('g.vorb.nota'))];
  }

  /* ---------- Desenul ---------- */
  let corp = null;
  function deseneaza(pastreaza = false) {
    if (!deschis || !date) return;
    const t0 = ++tura, sus = pastreaza && corp ? corp.scrollTop : 0, focus = document.activeElement?.classList.contains('ec-cauta');
    const a = ales && ales !== CATALOG ? nod(ales) : null; if (ales && ales !== CATALOG && !a) ales = null;
    const parti = ales === CATALOG ? paginaCatalog(t0) : a ? paginaAgent(a, t0) : paginaEchipa();
    corp = h('div', { className: 'ec-corp' }, parti);
    pune(sectiune, corp); corp.scrollTop = sus;
    if (focus) { const i = corp.querySelector('.ec-cauta'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }
    // Venit din căutare la o setare: „Reguli și setări” deschise și aduse în vedere.
    if (laReguli && a?.id === laReguli) { laReguli = null; const r = corp.querySelector('#ec-reguli'); if (r) { if (r.tagName === 'DETAILS') r.open = true; requestAnimationFrame(() => { r.scrollIntoView({ block: 'start' }); r.classList.add('gasit'); setTimeout(() => r.classList.remove('gasit'), 1600); }); } }
  }
  function arata(id, text = null) { if (id !== ales || text) mesaj = text; ales = id; deseneaza(); corp?.querySelector('h2')?.focus({ preventScroll: true }); }
  const aplica = (r) => { if (r?.agenti) date = { ...date, ...r, tip: 'agenti' }; };

  /* ---------- Datele de pe calculator ---------- */
  async function incarca() {
    try { date = await leg.agenti(); deseneaza(true); }
    catch (e) { if (!date) pune(sectiune, h('div', { className: 'ec-corp' }, nota(e.message))); }
  }
  const incarcaCurand = () => { clearTimeout(ceas); ceas = setTimeout(() => { if (deschis) incarca(); }, 600); };

  return {
    get deschis() { return deschis; },
    /** `id`: deschide direct pagina unui agent (din căutare); '@catalog' deschide catalogul. */
    /** `id` și „Reguli și setări” deschise (din căutare, la o setare a agentului). */
    laSetari(id) { reguliDeschise.add(id); laReguli = id; },
    deschide(id) { deschis = true; sectiune.hidden = false; document.body.dataset.vedere = 'agenti'; if (id !== undefined) { ales = id; mesaj = null; } incarca(); clearInterval(ceasViu); ceasViu = setInterval(incarca, 60_000); },
    inchide() { deschis = false; clearInterval(ceasViu); sectiune.hidden = true; if (document.body.dataset.vedere === 'agenti') delete document.body.dataset.vedere; },
    /** Toți agenții (pentru căutare). */
    async agenti() { if (!date) { try { date = await leg.agenti(); } catch { return []; } } return toti().map(({ id, nume, descriere, modul }) => ({ id, nume, descriere, modul })); },
    /** Câte cereri așteaptă un „Da” și câte lucrări merg acum (pentru Acasă și Activitate). */
    numara: () => ({ acorduri: [...vii.values()].reduce((s, v) => s + v.acorduri.size, 0), lucrari: vii.size }),
    laLimba() { if (date && deschis) deseneaza(true); },
    sesiune(x) { vii.clear(); pasi.clear(); for (const l of x.lucrari) vii.set(l.id, { agent: l.agent ?? '', unealta: l.unealta ?? null, acorduri: new Set(l.acorduri.map((q) => q.id)) }); if (deschis) incarcaCurand(); },
    eveniment(e) {
      if (e.tip === 'agent-comutat' || e.tip === 'echipa') { if (deschis) incarcaCurand(); else date = null; return; }
      if (e.tip === 'telefon') { pasi.set(e.id, { lucrare: e.lucrare }); return; }
      if (e.tip === 'telefon-gata') { pasi.delete(e.id); return; }
      if (e.tip === 'cerere') vii.set(e.id, { agent: '', unealta: null, acorduri: new Set() });
      const v = vii.get(e.id); if (!v) return;
      if (e.tip === 'pas') { v.agent = e.agent ?? ''; v.unealta = null; greseli.delete(v.agent); }
      else if (e.tip === 'unealta') { v.unealta = e.nume; if (e.agent) v.agent = e.agent; }
      else if (e.tip === 'acord') v.acorduri.add(e.acord.id);
      else if (e.tip === 'acord-inchis') v.acorduri.delete(e.acord);
      else if (e.tip === 'gata' || e.tip === 'eroare') { if (e.tip === 'eroare') greseli.set(v.agent, e.mesaj ?? ''); else greseli.delete(v.agent); vii.delete(e.id); if (deschis) incarcaCurand(); return; }
      else if (e.tip !== 'cerere') return;
      if (deschis && corp && !corp.contains(document.activeElement)) deseneaza(true);
    },
  };
}

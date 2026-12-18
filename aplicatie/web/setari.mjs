// Ecranul Setări, același pe calculator și pe telefon. Ce se schimbă aici ajunge pe toate ecranele prin evenimentele sesiunii.
// Adresele și comenzile de pe calculator se pot schimba doar de pe calculator; pe telefon apar doar ca stare.
import { dinServer, t, limba } from './i18n.mjs';
import { parteVoci, parteVorbire } from './setari-voce.mjs';
import { PARTI_MICI } from './setari-mici.mjs';
import { PARTI_INTERFATA } from './setari-interfata.mjs';
import { PARTI_LEGAL } from './setari-legal.mjs';
import { acorduriLegale } from './acorduri-legal.mjs';
import { PARTI_IDEI } from './setari-idei.mjs';

const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role' || k === 'for') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
// Cel mult șase secțiuni, cu nume de zi cu zi; fiecare adună părțile vechi care țin de ea. Setările unui agent stau în pagina lui din Echipa, nu aici.
const SECTIUNI = { voce: ['general', 'voce'], dispozitive: ['dispozitive', 'acces'], model: ['model'], confidentialitate: ['confidentialitate', 'memorie'], notificari: ['notificari', 'raport'], despre: ['despre'] };
const GRUPURI = Object.keys(SECTIUNI);
const TASTE = ['', 'F2', 'F4', 'F8', 'F9', 'Insert', 'ControlRight', 'AltRight'];
const TASTE_PC = ['Ctrl+Alt+Esc', 'Ctrl+Alt+Pause', 'Ctrl+Alt+F12', 'Ctrl+Shift+F12', 'Ctrl+Alt+Q', ''];
const cand = (d) => new Date(d).toLocaleString(limba() === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** @param {{leg: object, pePC: boolean, laDiscutie: Function, configureaza?: Function, voci?: Function, proba?: Function, cere?: Function}} o */
export function creeazaSetari({ leg, pePC, laDiscutie, configureaza, voci = () => [], proba, cere, voceJarvis = null }) {
  const $ = (q) => document.querySelector(q), sectiune = $('#setari'), corp = $('#setari-corp');
  let d = null, deschis = false, tura = 0, memorie = null, stareText = '', pozitie = 0, pref = 'set-';
  const agentVii = new Set(); // setările unui agent, desenate în pagina lui din Echipa: { el, id } // pozitie: unde era lista, ținută de derulare, nu citită în timpul unei derulări line

  const stare = (m, gresit) => { stareText = m; for (const e of [corp.querySelector('.setari-stare'), ...[...agentVii].map((x) => x.el.querySelector('.setari-stare'))]) if (e) { e.textContent = m; e.classList.toggle('alarma', !!gresit); } };
  /** Trimite o schimbare și redesenează cu ce a răspuns calculatorul. La eroare, ecranul revine la valorile adevărate. */
  async function pune(schimbare, alt) {
    const a = ++tura;
    try { const r = await leg.setari(schimbare, alt); if (a !== tura) return; d = r; stareText = t('s.salvat'); deseneaza(); deseneazaAgenti(); }
    catch (e) { if (a === tura) { deseneaza(); deseneazaAgenti(); stare(e.message, true); } }
  }
  async function incarca() { const a = ++tura; try { const r = await leg.setari(); if (a !== tura) return; d = r; deseneaza(); deseneazaAgenti(); } catch (e) { console.error(e); if (a === tura) (deschis ? corp : null)?.replaceChildren(h('p', { className: 'nota', textContent: e.message })); } }

  /* ---------- Piese ---------- */
  let nr = 0;
  // Eticheta se leagă de câmpul adevărat: la glisoare și la alte învelitori, de input-ul din ele, nu de div (QA X1). Grupurile de butoane primesc aria-labelledby.
  const rand = (titlu, nota, control, extra) => {
    const id = pref + ++nr, camp = control?.matches?.('input,select,textarea') ? control : control?.querySelector?.('input,select,textarea') ?? null;
    if (camp && !camp.id) camp.id = id;
    const eticheta = h('label', { for: camp?.id, textContent: titlu, id: id + '-e' });
    if (!camp && control && !control.getAttribute?.('aria-label')) control.setAttribute?.('aria-labelledby', id + '-e');
    return h('div', { className: 'set-rand' + (extra ? ' ' + extra : '') }, h('div', { className: 'set-text' }, eticheta, nota ? h('p', { className: 'nota', textContent: nota }) : null), control ? h('div', { className: 'set-control' }, control) : null); };
  const alegere = (valoare, optiuni, laAles, eticheta) => h('div', { className: 'grup', role: 'group', 'aria-label': eticheta }, optiuni.map(([v, text, oprit]) => h('button', { type: 'button', textContent: text, ariaPressed: String(v === valoare), disabled: !!oprit, onclick: () => v !== valoare && laAles(v) })));
  const comutator = (pornit, laSchimbare, oprit) => h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: !!pornit, disabled: !!oprit, onchange: (e) => laSchimbare(e.target.checked) });
  const lista = (valoare, optiuni, laAles, oprit) => { const s = h('select', { disabled: !!oprit, onchange: (e) => laAles(e.target.value) }, optiuni.map(([v, text]) => h('option', { value: v, textContent: text }))); s.value = String(valoare); return s; };
  // `eticheta`: numele glisorului pentru cititorul de ecran (pe lângă <label for> pus de rand()).
  const glisor = (valoare, min, max, pas, laSchimbare, arata, eticheta) => { const iesire = h('output', { textContent: arata(valoare) }), g = h('input', { type: 'range', 'aria-label': eticheta, min, max, step: pas, value: valoare, oninput: (e) => { iesire.textContent = arata(Number(e.target.value)); }, onchange: (e) => laSchimbare(Number(e.target.value)) }); return h('div', { className: 'set-glisor' }, g, iesire); };
  const campText = (valoare, laSchimbare, p = {}) => h('input', { type: 'text', value: valoare ?? '', spellcheck: false, autocomplete: 'off', onchange: (e) => laSchimbare(e.target.value.trim()), ...p });
  const buton = (text, onclick, p = {}) => h('button', { type: 'button', className: 'buton mic', textContent: text, onclick, ...p });
  const semn = (bine, text) => h('p', { className: 'set-semn ' + (bine === true ? 'bine' : bine === false ? 'rau' : 'neutru') }, h('i', { 'aria-hidden': 'true' }), h('span', { textContent: text }));
  const doarPC = (e) => (pePC ? e : null);
  // Legătura cu Claude Code: comutatorul scrie sau scoate doar intrările lui Jarvis din setările Claude Code.
  const legaturaClaude = (p) => {
    const text = p.eroare || (!p.areClaudeCode ? t('s.punte.fara') : p.pornita && !p.deReparat ? t('s.punte.pornita') : p.carlige || p.mcp ? t('s.punte.reparat') : t('s.punte.oprita'));
    return [rand(t('s.punte'), text, comutator(p.carlige || p.mcp, async (x) => { stare(t('s.punte.lucrez')); let mesaj = t('s.salvat'); try { await cere('/api/punte', { ce: 'legatura', date: { pornit: x } }); } catch (e) { mesaj = e.message; } await incarca(); stare(mesaj, mesaj !== t('s.salvat')); }, !p.areClaudeCode)),
      h('p', { className: 'nota', textContent: t('s.punte.nota') + (p.copie ? ' ' + t('s.punte.copie', p.copie) : '') })];
  };
  // Piesele, date și rândurilor funcțiilor mici (setari-mici.mjs).
  const u = { h, rand, alegere, comutator, lista, glisor, campText, buton, semn, doarPC, pePC, cere, pune: (x, alt) => pune(x, alt), stare: (m, g) => stare(m, g), date: () => d, deseneaza: () => { deseneaza(); deseneazaAgenti(); } };

  /* ---------- Setările care țin de un singur agent: stau în pagina lui din Echipa („Reguli și setări”), nu aici ---------- */
  // Cheile din config rămân aceleași (interfata.*, legal.vreme, insotitor.*, vorbire), deci nu e nevoie de migrare.
  const DE_AGENT = {
    calculator: (s) => (pePC ? PARTI_INTERFATA.general(s, u) : []),
    vreme: (s) => PARTI_LEGAL.vreme(s, u),
    jarvis: (s) => PARTI_IDEI.jarvis(s, u),
    '@vorbire': () => (voceJarvis ? parteVorbire({ h, rand, lista, comutator, buton, pune, stare }, d, voceJarvis.vorbire, (nou) => { d.vorbire = nou; stareText = t('s.salvat'); deseneazaAgenti(); }) : []),
  };
  function deseneazaAgent(x) {
    if (!d) return;
    const el = document.activeElement, toate = () => [...x.el.querySelectorAll(FOCUSABILE)], al = el && x.el.contains(el) ? toate().indexOf(el) : -1;
    const vechiPref = pref, vechiNr = nr; pref = 'sa-' + x.id.replace(/\W/g, '') + '-'; nr = 0;
    try { x.el.replaceChildren(h('p', { className: 'setari-stare', role: 'status', textContent: stareText }), ...DE_AGENT[x.id](d.setari).flat(Infinity).filter(Boolean)); }
    finally { pref = vechiPref; nr = vechiNr; }
    if (al >= 0) toate()[al]?.focus({ preventScroll: true });
  }
  function deseneazaAgenti() { for (const x of [...agentVii]) { if (!x.el.isConnected && x.desenat) agentVii.delete(x); else deseneazaAgent(x); x.desenat = true; } }

  /* ---------- Grupurile ---------- */
  const PARTI = {
    general: (s) => [
      rand(t('s.limba'), t('s.limba.nota'), alegere(s.limba, [['ro', 'Română'], ['en', 'English']], (v) => pune({ limba: v }), t('s.limba'))),
      rand(t('s.tema'), null, alegere(s.tema, [['intunecat', t('s.tema.intunecat')], ['luminos', t('s.tema.luminos')], ['sistem', t('s.tema.sistem')]], (v) => pune({ tema: v }), t('s.tema'))),
      rand(t('s.text'), null, alegere(s.text, [['mic', t('s.text.mic')], ['normal', t('s.text.normal')], ['mare', t('s.text.mare')]], (v) => pune({ text: v }), t('s.text'))),
      rand(t('s.locatie'), t('s.locatie.nota'), campText(s.locatie?.oras ?? '', (x) => pune({ locatie: { oras: x } }), { placeholder: t('s.locatie.exemplu'), maxLength: 60 })),
      doarPC(configureaza ? rand(t('s.configurare'), t('s.configurare.nota'), buton(t('s.deschide'), () => configureaza(0))) : null),
    ],
    voce: (s) => {
      const v = voci(), nume = [...new Set(['Emil', 'Alina', ...v, s.voce.nume].filter(Boolean))], loc = d.local, piese = { h, rand, lista, comutator, buton, pune, stare };
      return [
        // Vocile lui Jarvis, pe limbi (setari-voce.mjs); vocea browserului rămâne ca rezervă și ca buton de „mut”.
        ...(voceJarvis ? parteVoci(piese, d, voceJarvis.proba) : []),
        rand(d.voce?.are ? t('s.voce.rezerva') : t('s.voce.nume'), t('s.voce.nume.nota'), h('div', { className: 'set-sir' }, lista(s.voce.nume, [...nume.map((n) => [n, n]), ['', t('s.voce.mut')]], (x) => pune({ voce: { nume: x } })), proba ? buton(t('s.voce.asculta'), () => proba()) : null)),
        rand(t('s.voce.viteza'), null, glisor(s.voce.viteza, 0.6, 1.6, 0.05, (x) => pune({ voce: { viteza: x } }), (x) => x.toFixed(2).replace(/0$/, '') + '×', t('s.voce.viteza'))),
        rand(t('s.voce.sensibilitate'), t('s.voce.sensibilitate.nota'), glisor(s.voce.sensibilitate, 0.1, 0.9, 0.05, (x) => pune({ voce: { sensibilitate: x } }), (x) => Math.round(x * 100) + '%', t('s.voce.sensibilitate'))),
        rand(t('s.voce.tasta'), t('s.voce.tasta.nota'), lista(s.voce.tasta, TASTE.map((k) => [k, k ? t('s.tasta.' + k) : t('s.voce.tasta.fara')]), (x) => pune({ voce: { tasta: x } }))),
        rand(t('s.voce.intrerupere'), t('s.voce.intrerupere.nota'), comutator(s.voce.intrerupere, (x) => pune({ voce: { intrerupere: x } }))),
        ...PARTI_IDEI.voce(s, u), // caracterul și modul mut (setari-idei.mjs)
        h('h3', { textContent: t('s.voce.local') }),
        semn(loc.stt, loc.stt === true ? t('s.voce.stt.da') : loc.stt === false ? t('s.voce.stt.nu') : t('s.voce.stt.lipsa')),
        semn(loc.tts, loc.tts === true ? t('s.voce.tts.da') : loc.tts === false ? t('s.voce.tts.nu') : t('s.voce.tts.lipsa')),
        h('p', { className: 'nota', textContent: t('s.voce.local.nota') }),
        doarPC(rand(t('s.voce.stt.adresa'), null, campText(s.local.stt, (x) => pune({ local: { stt: x } }), { placeholder: 'http://127.0.0.1:8791' }), 'lat')),
        doarPC(rand(t('s.voce.tts.adresa'), null, campText(s.local.tts, (x) => pune({ local: { tts: x } }), { placeholder: 'http://127.0.0.1:8792' }), 'lat')),
        doarPC(rand(t('s.voce.porneste'), t('s.voce.porneste.nota'), campText(s.local.pornesteVoce, (x) => pune({ local: { pornesteVoce: x } }), { placeholder: 'C:\\Jarvis\\voce\\porneste-voce.cmd' }), 'lat')),
      ];
    },
    model: (s) => {
      const loc = d.local, claude = d.motor === 'claude';
      const acum = s.mod === 'local' ? t('s.mod.acum.local') : !d.online ? (loc.disponibil && s.mod === 'automat' ? t('s.mod.acum.offline.local') : t('s.mod.acum.offline')) : !d.conectat ? t('s.mod.acum.neconectat') : t('s.mod.acum.internet', d.motor === 'chatgpt' ? 'ChatGPT' : 'Claude');
      return [
        rand(t('s.mod'), t('s.mod.nota'), alegere(s.mod, [['automat', t('s.automat')], ['internet', t('s.mod.internet')], ['local', t('s.mod.local'), !loc.disponibil && s.mod !== 'local']], (v) => pune({ mod: v }), t('s.mod'))),
        semn(s.mod === 'local' ? loc.disponibil : d.online ? (d.conectat ? true : null) : loc.disponibil && s.mod === 'automat' ? null : false, acum),
        h('h3', { textContent: t('s.local') }),
        semn(loc.disponibil, loc.disponibil ? t('s.local.da', loc.model) : t('s.local.nu', dinServer(loc.motiv))),
        doarPC(rand(t('s.local.ollama'), t('s.local.ollama.nota'), campText(s.local.ollama, (x) => pune({ local: { ollama: x } }), { placeholder: 'http://127.0.0.1:11434' }), 'lat')),
        doarPC(loc.modele?.length ? rand(t('s.local.model'), null, lista(s.local.model, [['', t('s.local.model.auto')], ...loc.modele.map((m) => [m, m])], (x) => pune({ local: { model: x } }))) : null),
        rand(t('s.local.mici'), t('s.local.mici.nota'), comutator(s.local.pentruMici, (x) => pune({ local: { pentruMici: x } }), !loc.disponibil && !s.local.pentruMici)),
        d.coada.length ? h('div', { className: 'set-bloc' }, h('p', { textContent: t('s.coada', d.coada.length) }), h('ul', { className: 'set-lista' }, d.coada.map((x) => h('li', {}, h('span', { textContent: x.text }), doarPC(buton(t('s.sterge'), async () => { try { d = await cere('/api/coada/sterge', { id: x.id }); deseneaza(); } catch (e) { stare(e.message, true); } })))))) : null,
        h('h3', { textContent: t('s.plata') }),
        rand(t('s.plata.din'), claude ? t('s.plata.nota') : t('s.plata.doarclaude'), alegere(s.plata, [['automat', t('s.automat')], ['api', t('s.plata.api')], ['abonament', t('s.plata.abonament')]].map(([v, x]) => [v, x, !claude]), (v) => pune({ plata: v }), t('s.plata.din'))),
        claude ? semn(null, [d.api ? (d.areCredit ? t('s.plata.credit', Math.max(0, Math.round(d.plafon - d.cheltuit)), d.plafon) : t('s.plata.cheltuit', d.cheltuit.toFixed(2), d.plafon)) : t('s.plata.faracheie'), d.abonament ? t('s.plata.abonament.da') : t('s.plata.abonament.nu')].join(' ')) : null,
        claude && !d.areCredit ? doarPC(rand(t('s.plafon'), t('s.plafon.nota'), h('input', { type: 'number', min: 1, max: 1000, value: d.plafonLunar, onchange: (e) => pune(null, { plafonLunar: e.target.value }) }))) : null,
        claude ? rand(t('s.avertizare'), null, comutator(s.avertizare80, (x) => pune({ avertizare80: x }))) : null,
        claude ? rand(t('s.curs'), t('s.curs.nota'), h('input', { type: 'number', min: 1, max: 20, step: 0.01, inputMode: 'decimal', value: s.cursLei ?? 4.6, onchange: (e) => pune({ cursLei: e.target.value }) })) : null,
      ];
    },
    acces: (s) => {
      // Lucrul pe ecranul calculatorului. Se schimbă doar de pe calculator; pe telefon se vede ca stare.
      const ecran = (s) => { const p = s.pc; if (!p) return []; const fara = d.pc?.disponibil === false; return [
        h('h3', { textContent: t('s.pc.titlu') }),
        rand(t('s.pc'), fara ? t('s.pc.doarwindows') : t('s.pc.nota'), comutator(p.pornit && !fara, (x) => pune({ pc: { pornit: x } }), !pePC || fara)),
        // Cât de liber lucrează pe ecran urmează setarea de mai sus („Cât de liber lucrează”): una singură pentru tot.
        h('p', { className: 'nota', textContent: t('s.pc.mereu') + ' ' + t('s.pc.pauza') }),
        rand(t('s.pc.tasta'), t('s.pc.tasta.nota'), lista(p.tasta, TASTE_PC.map((k) => [k, k || t('s.pc.tasta.fara')]), (x) => pune({ pc: { tasta: x } }), !pePC || !p.pornit || fara)),
        rand(t('s.pc.overlay'), t('s.pc.overlay.nota'), comutator(p.overlay, (x) => pune({ pc: { overlay: x } }), !pePC || !p.pornit || fara)),
        pePC ? null : h('p', { className: 'nota', textContent: t('s.doarpc') }),
      ]; };
      const nou = h('input', { type: 'text', placeholder: t('s.blocate.exemplu'), 'aria-label': t('s.blocate.adauga'), maxLength: 40, autocomplete: 'off' });
      const adauga = () => { const v = nou.value.trim(); if (v) pune({ aplicatiiBlocate: [...s.aplicatiiBlocate, v] }); };
      nou.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); adauga(); } };
      return [
        rand(t('s.acces'), d.autonom ? t('liber.da') : t('liber.nu'), alegere(d.autonom ? '1' : '0', [['0', t('perm.intreaba')], ['1', t('perm.autonom')]], async (v) => { try { await leg.autonom(v === '1'); d.autonom = v === '1'; deseneaza(); } catch (e) { stare(e.message, true); } }, t('s.acces'))),
        h('p', { className: 'nota', textContent: t('s.acces.mereu') }),
        ...ecran(s),
        h('h3', { textContent: t('s.blocate') }), h('p', { className: 'nota', textContent: t('s.blocate.nota') }),
        s.aplicatiiBlocate.length ? h('ul', { className: 'set-jetoane' }, s.aplicatiiBlocate.map((a) => h('li', {}, h('span', { textContent: a }), h('button', { type: 'button', textContent: '×', 'aria-label': t('s.blocate.scoate', a), onclick: () => pune({ aplicatiiBlocate: s.aplicatiiBlocate.filter((x) => x !== a) }) })))) : null,
        h('div', { className: 'set-sir' }, nou, buton(t('s.blocate.adauga'), adauga)),
        s.pc ? h('p', { className: 'nota', textContent: t('s.pc.blocate.mereu') }) : null,
      ];
    },
    memorie: (s) => {
      const m = d.memorie, zona = h('div', { className: 'set-bloc', hidden: !memorie });
      const umple = () => { zona.hidden = !memorie; if (!memorie) return; zona.replaceChildren(memorie.length ? h('ul', { className: 'set-lista' }, memorie.map((l) => h('li', {}, h('span', { textContent: l.replace(/^- /, '') }), doarPC(buton(t('s.sterge'), async () => { try { memorie = (await cere('/api/memorie', { sterge: { linie: l } })).linii; d.memorie.linii = memorie.length; deseneaza(); } catch (e) { stare(e.message, true); } }))))) : h('p', { className: 'nota', textContent: t('s.memorie.gol') })); };
      umple();
      return [
        rand(t('s.memorie.note'), t('s.memorie.note.nota', m.linii), h('div', { className: 'set-sir' },
          buton(memorie ? t('s.ascunde') : t('s.vezi'), async () => { if (memorie) { memorie = null; return deseneaza(); } try { memorie = (await leg.memorie()).linii; deseneaza(); } catch (e) { stare(e.message, true); } }),
          doarPC(m.linii ? buton(t('s.memorie.sterge.tot'), async (e) => { if (e.currentTarget.dataset.sigur !== '1') { e.currentTarget.dataset.sigur = '1'; e.currentTarget.textContent = t('s.memorie.sigur'); return; } try { memorie = (await cere('/api/memorie', { sterge: { tot: true } })).linii; d.memorie.linii = 0; deseneaza(); } catch (x) { stare(x.message, true); } }) : null))),
        zona,
        m.are ? rand(t('s.memorie.noapte'), m.fise ? t('s.memorie.noapte.nota', m.fise.fise) : t('s.memorie.noapte.nota0'), comutator(s.memorie.rezumate, (x) => pune({ memorie: { rezumate: x } }), !pePC)) : null,
        m.are ? rand(t('s.memorie.import'), m.import ? t('s.memorie.import.ultim', cand(m.import.la), m.import.conversatii) : t('s.memorie.import.nota'), comutator(s.memorie.importAuto, (x) => pune({ memorie: { importAuto: x } }), !pePC)) : null,
        pePC ? rand(t('s.primite'), t('s.primite.nota'), lista(s.primite?.zile ?? 0, [0, 7, 30, 90, 365].map((z) => [z, z ? t('s.primite.zile', ({ 7: t('per.7'), 30: t('per.30'), 90: t('per.90'), 365: t('per.365') })[z]) : t('s.primite.niciodata')]), (x) => pune({ primite: { zile: Number(x) } }))) : null,
        m.are ? null : h('p', { className: 'nota', textContent: t('s.memorie.fara') }),
        ...(pePC && d.punte ? legaturaClaude(d.punte) : []),
        ...PARTI_MICI.memorie(s, u),
      ];
    },
    dispozitive: () => {
      const tel = d.telefoane;
      return [
        h('h3', { textContent: t('s.telefoane') }),
        tel === null ? h('p', { className: 'nota', textContent: t('s.telefoane.fara') }) : tel.length ? h('ul', { className: 'set-lista' }, tel.map((x) => h('li', {}, h('span', { textContent: x.nume + (x.vazut ? ' · ' + t('s.telefoane.folosit', cand(x.vazut)) : '') }), doarPC(buton(t('s.telefoane.scoate'), async () => { try { await cere('/api/telefon/sterge', { id: x.id }); await incarca(); } catch (e) { stare(e.message, true); } }))))) : h('p', { className: 'nota', textContent: t('s.telefoane.niciunul') }),
        doarPC(tel !== null && configureaza ? h('div', {}, buton(t('s.telefoane.adauga'), () => configureaza(4))) : null),
        pePC ? null : h('p', { className: 'nota', textContent: t('s.doarpc') }),
        h('h3', { textContent: t('s.android') }),
        semn(d.android ? d.android.viu : null, d.android ? (d.android.viu ? t('s.android.da', d.android.model || 'Android') : t('s.android.nu')) : t('s.android.lipsa')),
      ];
    },
    raport: () => {
      const r = d.raport, zile = [1, 2, 3, 4, 5, 6, 0].map((z) => [z, new Date(2024, 0, 7 + z).toLocaleDateString(limba() === 'en' ? 'en-GB' : 'ro-RO', { weekday: 'long' })]);
      const schimba = async (x) => { try { await leg.raportSetari({ ...r, ...x }); d.raport = { ...r, ...x }; stareText = t('s.salvat'); deseneaza(); } catch (e) { deseneaza(); stare(e.message, true); } };
      return [
        rand(t('s.raport.pornit'), t('s.raport.nota'), comutator(r.pornit, (x) => schimba({ pornit: x }), !pePC)),
        rand(t('s.raport.zi'), null, lista(r.zi, zile, (x) => schimba({ zi: Number(x) }), !pePC || !r.pornit)),
        rand(t('s.raport.ora'), null, lista(r.ora, [...Array(24)].map((_, o) => [o, String(o).padStart(2, '0') + ':00']), (x) => schimba({ ora: Number(x) }), !pePC || !r.pornit)),
        pePC ? null : h('p', { className: 'nota', textContent: t('s.doarpc') }),
      ];
    },
    notificari: (s) => [
      rand(t('s.notif.retea'), t('s.notif.retea.nota'), comutator(s.notificari.retea, (x) => pune({ notificari: { retea: x } }))),
      rand(t('s.notif.raport'), null, comutator(s.notificari.raport, (x) => pune({ notificari: { raport: x } }))),
      rand(t('s.notif.plafon'), null, comutator(s.notificari.plafon, (x) => pune({ notificari: { plafon: x } }))),
      rand(t('s.notif.acorduri'), t('s.notif.acorduri.nota'), comutator(s.notificari.acorduri, (x) => pune({ notificari: { acorduri: x } }))),
      rand(t('s.notif.sistem'), t('s.notif.sistem.nota'), comutator(s.notificari.sistem, async (x) => {
        if (x && !(await acorduriLegale.asigura('notificari'))) { deseneaza(); return; } // întâi ce înseamnă, apoi cererea browserului
        if (x && globalThis.Notification && Notification.permission !== 'granted') { const r = await Notification.requestPermission().catch(() => 'denied'); if (r !== 'granted') { deseneaza(); return stare(t('s.notif.sistem.refuzat'), true); } }
        pune({ notificari: { sistem: x } });
      }, !globalThis.Notification)),
      ...PARTI_MICI.notificari(s, u),
      ...PARTI_IDEI.notificari(s, u), // când vorbește singur (setari-idei.mjs)
    ],
    // Harta a ce pleacă de pe calculator, alegerile, acordurile, exportul și „Șterge tot” (setari-legal.mjs).
    confidentialitate: (s) => PARTI_LEGAL.confidentialitate(s, u, [rand(t('s.conf.doarlocal'), t('s.conf.doarlocal.nota'), comutator(s.mod === 'local', (x) => pune({ mod: x ? 'local' : 'automat' }), !d.local.disponibil && s.mod !== 'local'))]),
    despre: () => [
      h('p', { className: 'set-versiune' }, 'Jarvis ', h('b', { textContent: d.versiune })),
      d.pagina ? h('p', {}, h('a', { href: d.pagina.replace(/\/+$/, '') + '/releases', target: '_blank', rel: 'noopener noreferrer', textContent: t('s.despre.actualizari') }), h('span', { className: 'nota', textContent: ' ' + t('s.despre.actualizari.nota') })) : null,
      d.pagina ? h('p', {}, h('a', { href: d.pagina, target: '_blank', rel: 'noopener noreferrer', textContent: t('s.despre.pagina') })) : null,
      ...PARTI_LEGAL.despre(d.setari, u), // eticheta „asistent AI” și licențele, din licente.json
    ],
  };

  const FOCUSABILE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
  function deseneaza() {
    if (!d || !deschis) return;
    const s = d.setari;
    // Lista se redesenează la fiecare schimbare: rămâne unde era și cu același câmp în focus, pe calculator și pe telefon.
    const vechi = corp.querySelector('.set-continut'), sus = vechi ? Math.max(vechi.scrollTop, pozitie) : pozitie, activ = corp.querySelector('.set-nav [aria-current]')?.dataset.grup ?? GRUPURI[0];
    const el = document.activeElement, focus = el && vechi?.contains(el) ? { id: el.id, al: [...vechi.querySelectorAll(FOCUSABILE)].indexOf(el) } : null; nr = 0;
    const sectiuni = GRUPURI.map((g) => h('section', { id: 'set-' + g, className: 'set-grup', 'aria-labelledby': 'set-t-' + g }, h('h2', { id: 'set-t-' + g, textContent: t('set.t.' + g) }), SECTIUNI[g].map((p, i) => [i && SECTIUNI[g].length > 1 ? h('h3', { id: 'set-p-' + p, className: 'set-sub', textContent: t('s.g.' + p) }) : null, PARTI[p](s).filter(Boolean)]), g === 'despre' ? h('p', { className: 'nota', textContent: t('set.agenti') }) : null));
    const continut = h('div', { className: 'set-continut', tabIndex: -1 }, sectiuni);
    const nav = h('nav', { className: 'set-nav', 'aria-label': t('s.titlu') }, GRUPURI.map((g) => h('button', { type: 'button', textContent: t('set.t.' + g), onclick: () => { continut.querySelector('#set-' + g).scrollIntoView({ block: 'start' }); marcheaza(g); } })));
    nav.querySelectorAll('button').forEach((b, i) => { b.dataset.grup = GRUPURI[i]; });
    const marcheaza = (g) => nav.querySelectorAll('button').forEach((b) => { if (b.dataset.grup === g) { b.setAttribute('aria-current', 'true'); if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = b.offsetLeft - 16; } else b.removeAttribute('aria-current'); });
    // Grupul din capul listei e cel marcat în meniu.
    continut.addEventListener('scroll', () => { pozitie = continut.scrollTop; let g = GRUPURI[0]; for (const x of sectiuni) if (x.offsetTop - continut.offsetTop <= continut.scrollTop + 40) g = x.id.slice(4); if (continut.scrollTop + continut.clientHeight >= continut.scrollHeight - 4) g = GRUPURI.at(-1); marcheaza(g); }, { passive: true });
    corp.replaceChildren(h('div', { className: 'set-cap' }, h('h2', { textContent: t('s.titlu') }), h('p', { className: 'setari-stare', role: 'status', textContent: stareText }), h('button', { type: 'button', className: 'buton mic', textContent: t('s.inchide'), onclick: () => laDiscutie?.() })), nav, continut);
    // Fără derulare lină aici: altfel lista pornește de sus și o redesenare venită în timpul animației citește poziția greșită.
    continut.style.scrollBehavior = 'auto'; continut.scrollTop = sus; pozitie = sus; requestAnimationFrame(() => { continut.style.scrollBehavior = ''; });
    marcheaza(activ);
    if (focus) (focus.id && continut.querySelector('#' + CSS.escape(focus.id)) || continut.querySelectorAll(FOCUSABILE)[focus.al])?.focus({ preventScroll: true });
  }

  return {
    get deschis() { return deschis; },
    deschide() { deschis = true; pozitie = 0; sectiune.hidden = false; document.body.dataset.vedere = 'setari'; stareText = ''; if (d) deseneaza(); else corp.replaceChildren(h('p', { className: 'nota', textContent: t('s.incarca') })); incarca(); sectiune.focus({ preventScroll: true }); },
    inchide() { deschis = false; sectiune.hidden = true; memorie = null; if (document.body.dataset.vedere === 'setari') delete document.body.dataset.vedere; },
    /** Setările s-au schimbat pe alt ecran, internetul a căzut sau a revenit: ecranul deschis se aduce la zi. */
    eveniment(e) { if (!d || (!deschis && !agentVii.size)) return; if (e.tip === 'setari') { d.setari = { ...e.setari, local: { ...e.setari.local, pornesteVoce: pePC ? e.setari.local.pornesteVoce : d.setari.local.pornesteVoce } }; deseneaza(); deseneazaAgenti(); } else if (e.tip === 'retea' || e.tip === 'autonom' || e.tip === 'telefon-stare' || e.tip === 'vorbire') incarca(); },
    /** Setările care țin de agentul `id`, pentru pagina lui din Echipa; null dacă nu are. Se aduc la zi singure la fiecare schimbare. */
    pentruAgent(id) {
      if (!DE_AGENT[id]) return null;
      const x = { el: h('div', { className: 'set-agent' }), id, desenat: false }; agentVii.add(x);
      if (d) { deseneazaAgent(x); x.desenat = true; } else { x.el.append(h('p', { className: 'nota', textContent: t('s.incarca') })); incarca(); }
      return x.el;
    },
    redeseneaza() { deseneaza(); },
    /** Deschide setările la o secțiune sau parte (din căutare): voce, general, dispozitive, model, confidentialitate, notificari, despre… */
    la(parte) { if (!deschis) this.deschide(); const g0 = GRUPURI.find((g) => g === parte || SECTIUNI[g][0] === parte); const mergi = () => { const x = corp.querySelector('#set-p-' + parte) ?? (g0 ? corp.querySelector('#set-' + g0) : null); if (x) { x.scrollIntoView({ block: 'start' }); x.classList.add('gasit'); setTimeout(() => x.classList.remove('gasit'), 1600); return true; } }; if (!mergi()) { let n = 0; const c = setInterval(() => { if (mergi() || ++n > 30) clearInterval(c); }, 100); } },
  };
}

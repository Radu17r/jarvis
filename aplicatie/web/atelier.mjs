// Atelierul, în foaia din dreapta: markere din observații, transcriere locală, generările descărcate, programări, dictare și mascarea datelor.
// Aceeași pagină pe calculator și pe telefon; datele le face calculatorul (atelier-server.mjs). app.mjs cheamă porneste() o dată, eveniment(e) și laLimba().
// Folosește clasele Studioului (media.css), deci merge pe ambele teme fără culori noi.
import { cuFereastra, scrieCalea } from './alege-cale.mjs';
import { loc, t, tn } from './i18n.mjs';
import './texte-atelier.mjs';

let o = { pePC: true, leg: () => null, local: null }, S = null, fila = 'markere', ceas = null;
const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role' || k === 'for') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
const nota = (text, clasa = 'nota') => h('p', { className: clasa, textContent: text });
const buton = (text, onclick, clasa = 'buton mic') => h('button', { type: 'button', className: clasa, textContent: text, onclick });
const cand = (iso) => { const d = new Date(iso); return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const comutator = (eticheta, v, laSchimbare, lamurire) => h('label', { className: 'md-rand' }, h('span', {}, eticheta, lamurire ? h('small', { textContent: lamurire }) : null), h('input', { type: 'checkbox', className: 'comutator', checked: !!v, onchange: (e) => laSchimbare(e.target.checked) }));
const camp = (eticheta, valoare, laSchimbare, p = {}) => h('label', { className: 'md-rand' }, h('span', { textContent: eticheta }), h('input', { value: valoare ?? '', onchange: (e) => laSchimbare(e.target.value.trim()), ...p }));
const doarPC = () => (o.pePC ? null : nota(t('at.doarpc')));

/** O cerere a Atelierului: pe calculator direct, pe telefon prin releu. */
const cere = (ce, date = {}) => (o.pePC ? o.local('/api/atelier', { ce, date }) : o.leg().mici('atelier', { ce, date }));
let corp = null, stare = null;
const spune = (text, rau = false) => { if (stare) { stare.textContent = text ?? ''; stare.classList.toggle('alarma', !!rau); } };
const incearca = async (f, gata) => { try { spune(''); const r = await f(); if (r?.tip === 'atelier' && r.setari) S = r; deseneaza(); if (gata) spune(typeof gata === 'function' ? gata(r) : gata); return r; } catch (e) { spune(e.message, true); return null; } };
const pune = (schimbare) => incearca(() => cere('setari', { pune: schimbare }), t('at.salvat'));
async function incarca() { try { S = await cere('stare'); deseneaza(); } catch (e) { if (corp && !S) corp.replaceChildren(nota(e.message)); } }

/* ---------- Markere ---------- */
function randMarkere(s) {
  const f = s.facut, despre = [tn(s.note, 'at.m.note'), s.aprobat ? t('at.m.aprobat') : null, f ? t('at.m.facut', tn(f.markere, 'at.m.markere'), cand(f.la)) : null].filter(Boolean).join(' · ');
  return h('li', {}, h('b', { textContent: s.nume }), h('p', { className: 'stadiu', textContent: despre }), f?.xml ? nota(f.xml) : null,
    h('div', { className: 'butoane' }, buton(t('at.m.fa'), () => incearca(() => cere('markere-fa', { id: s.id }), (r) => t('at.m.gata', tn(r.facut.markere, 'at.m.markere')))),
      buton(t('at.m.premiere'), () => incearca(() => cere('markere-premiere', { id: s.id }), t('at.m.intrebat')), 'intreaba')));
}
function filaMarkere() {
  const m = S.markere;
  return [nota(t('at.m.nota')),
    m.surse.length ? h('ul', { className: 'md-lista' }, m.surse.map(randMarkere)) : nota(t('at.m.gol')),
    o.pePC ? h('div', { className: 'butoane' }, buton(t('at.m.alege'), () => incearca(cuFereastra(spune, () => cere('markere-alege')), (r) => (r.facut ? t('at.m.gata', tn(r.facut.markere, 'at.m.markere')) : '')))) : null,
    o.pePC ? scrieCalea({ fel: 'fisier', ph: 'D:\\Proiecte\\observatii.md', laFolosire: (c) => incearca(() => cere('markere-fa', { fisier: c }), (r) => (r?.facut ? t('at.m.gata', tn(r.facut.markere, 'at.m.markere')) : '')) }) : null,
    m.alese.length ? h('ul', { className: 'md-lista' }, m.alese.map((x) => h('li', {}, h('b', { textContent: x.nume }), h('p', { className: 'stadiu', textContent: t('at.m.facut', tn(x.markere, 'at.m.markere'), cand(x.la)) }), nota(x.xml)))) : null,
    nota(t('at.m.import'))];
}

/* ---------- Transcriere ---------- */
const STARE_TR = { asteapta: 'at.t.asteapta', lucru: 'at.t.lucru', gata: 'at.t.gata', esuat: 'at.t.esuat' };
const alegere = (eticheta, valoare, optiuni, laSchimbare) => h('label', { className: 'md-rand' }, h('span', { textContent: eticheta }), h('select', { onchange: (e) => laSchimbare(e.target.value) }, optiuni.map(([v, text]) => h('option', { value: v, textContent: text, selected: v === valoare }))));
function randTranscriere(x) {
  const despre = [t(STARE_TR[x.stare] ?? 'at.t.asteapta'), x.stare === 'asteapta' ? t(x.cand === 'noaptea' ? 'at.t.noaptea' : 'at.t.acum') : null, x.stare === 'lucru' && x.progres != null ? Math.round(x.progres * 100) + '%' : null,
    x.stare === 'gata' ? tn(x.replici ?? 0, 'at.t.replici') : null, x.stare === 'esuat' ? x.eroare : null, x.faraTraducere ? t('at.t.faratraducere') : null].filter(Boolean).join(' · ');
  return h('li', { className: x.stare === 'esuat' ? 'md-esuat' : '' }, h('b', { textContent: x.nume }), h('p', { className: 'stadiu', textContent: despre }),
    x.stare === 'lucru' && x.progres != null ? h('progress', { max: 1, value: x.progres }) : null, x.srt ? nota(x.srt) : null, x.text && x.stare === 'gata' ? h('details', {}, h('summary', { textContent: t('at.t.text') }), nota(x.text)) : null,
    x.stare === 'asteapta' || x.stare === 'esuat' ? h('div', { className: 'butoane' }, buton(t('at.scoate'), () => incearca(() => cere('tr-scoate', { id: x.id })))) : null);
}
function filaTranscriere() {
  const T = S.transcriere, s = S.setari.transcriere, asteapta = T.coada.some((x) => x.stare === 'asteapta'), terminate = T.coada.some((x) => ['gata', 'esuat'].includes(x.stare));
  return [nota(t('at.t.nota')), !T.stt ? nota(t('at.t.farastt'), 'nota alarma') : null, !T.ffmpeg ? nota(t('at.t.faraffmpeg'), 'nota alarma') : null,
    o.pePC ? h('div', { className: 'butoane' }, buton(t('at.t.fisier'), () => incearca(cuFereastra(spune, () => cere('tr-alege')), (r) => (r?.puse ? tn(r.puse, 'at.t.puse') : ''))), buton(t('at.t.dosar'), () => incearca(cuFereastra(spune, () => cere('tr-dosar')), (r) => (r?.puse ? tn(r.puse, 'at.t.puse') : '')))) : null,
    o.pePC ? scrieCalea({ fel: 'oricare', laFolosire: (c) => incearca(() => cere('tr-adauga', { cale: c }), (r) => (r?.puse ? tn(r.puse, 'at.t.puse') : '')) }) : null,
    T.coada.length ? h('ul', { className: 'md-lista' }, [...T.coada].reverse().map(randTranscriere)) : nota(t('at.t.gol')),
    asteapta || terminate ? h('div', { className: 'butoane' }, asteapta && !T.ruleaza ? buton(t('at.t.acum.buton'), () => incearca(() => cere('tr-porneste'))) : null, terminate ? buton(t('at.t.goleste'), () => incearca(() => cere('tr-goleste'))) : null) : null,
    h('h3', { textContent: t('at.t.setari') }),
    o.pePC ? [comutator(t('at.t.noaptea.setare'), s.noaptea, (v) => pune({ transcriere: { noaptea: v } }), t('at.t.noaptea.nota', T.noapte)),
      alegere(t('at.t.limba'), s.limba, [['ro', t('at.t.ro')], ['en', t('at.t.en')], ['auto', t('at.t.auto')]], (v) => pune({ transcriere: { limba: v } })),
      alegere(t('at.t.traducere'), s.traducere, [['', t('at.t.fara')], ['en', t('at.t.spre.en')], ['ro', t('at.t.spre.ro')]], (v) => pune({ transcriere: { traducere: v } })),
      comutator(t('at.t.langa'), s.langa, (v) => pune({ transcriere: { langa: v } }), t('at.t.langa.nota'))] : doarPC()];
}

/* ---------- Generări ---------- */
const bani = (n) => '$' + Number(n).toFixed(2);
function randGenerare(x, proiecte) {
  const despre = [cand(x.la), x.credite != null ? t('at.g.credite', x.credite) : null, x.dolari != null ? bani(x.dolari) + (x.costDin === 'nume' ? ' ' + t('at.g.dinnume') : '') : t('at.g.faracost'), x.inBuget ? t('at.g.inbuget') : null].filter(Boolean).join(' · ');
  const lista = 'at-proiecte-' + x.id;
  return h('li', {}, h('b', { textContent: x.nume }), h('p', { className: 'stadiu', textContent: despre }),
    h('details', {}, h('summary', { textContent: x.proiect ? t('at.g.proiect.e', x.proiect) : t('at.g.leaga') }),
      camp(t('at.g.proiect'), x.proiect, (v) => incearca(() => cere('gen-pune', { id: x.id, proiect: v }), t('at.salvat')), { list: lista, maxLength: 60 }), h('datalist', { id: lista }, proiecte.map((p) => h('option', { value: p }))),
      x.inBuget ? null : camp(t('at.g.dolari'), x.dolari ?? '', (v) => incearca(() => cere('gen-pune', { id: x.id, dolari: v }), t('at.salvat')), { inputMode: 'decimal' }),
      camp(t('at.g.credite.camp'), x.credite ?? '', (v) => incearca(() => cere('gen-pune', { id: x.id, credite: v }), t('at.salvat')), { inputMode: 'decimal' }),
      h('label', { className: 'md-sub' }, h('span', { textContent: t('at.g.prompt') }), h('textarea', { className: 'md-text', value: x.prompt ?? '', maxLength: 2000, onchange: (e) => incearca(() => cere('gen-pune', { id: x.id, prompt: e.target.value }), t('at.salvat')) })),
      h('div', { className: 'butoane' }, !x.inBuget && x.proiect && x.dolari > 0 ? buton(t('at.g.buget'), () => incearca(() => cere('gen-buget', { id: x.id }), (r) => t('at.g.bugetat', bani(r.bugetat), x.proiect))) : null, buton(t('at.g.ascunde'), () => incearca(() => cere('gen-ascunde', { id: x.id }))))));
}
function filaGenerari() {
  const G = S.generari, s = S.setari.generari;
  return [nota(t('at.g.nota')), o.pePC ? nota(t('at.g.dosar', G.dosar, s.tipar)) : null,
    h('div', { className: 'butoane' }, buton(t('at.g.cauta'), () => incearca(() => cere('gen-scaneaza'), (r) => tn(r.noi, 'at.g.noi')))),
    G.totaluri.length ? h('ul', { className: 'md-lista' }, G.totaluri.map((x) => h('li', {}, h('b', { textContent: x.proiect || t('at.g.faraproiect') }), h('p', { className: 'stadiu', textContent: [tn(x.n, 'at.g.n'), x.dolari ? bani(x.dolari) : null, x.credite ? t('at.g.credite', x.credite) : null].filter(Boolean).join(' · ') })))) : null,
    G.lista.length ? h('ul', { className: 'md-lista' }, G.lista.map((x) => randGenerare(x, G.proiecte))) : nota(t('at.g.gol')),
    h('h3', { textContent: t('at.g.setari') }),
    o.pePC ? [comutator(t('at.g.pornit'), s.pornit, (v) => pune({ generari: { pornit: v } }), t('at.g.pornit.nota')),
      h('div', { className: 'butoane' }, buton(t('at.g.alegedosar'), () => incearca(cuFereastra(spune, () => cere('gen-dosar'))))), scrieCalea({ laFolosire: (c) => incearca(() => cere('gen-dosar', { cale: c })) }),
      camp(t('at.g.tipar'), s.tipar, (v) => pune({ generari: { tipar: v } }), { maxLength: 60 }),
      camp(t('at.g.pret'), s.pret || '', (v) => pune({ generari: { pret: v || 0 } }), { inputMode: 'decimal' })] : doarPC()];
}

/* ---------- Programări ---------- */
let ciorna = null, fraza = '', sablon = null; // `sablon`: agentul care a deschis calendarul (de exemplu ieșirile în aer liber) își pune exemplul în câmp
const ziSapt = (i) => new Date(2026, 0, 4 + i).toLocaleDateString(loc(), { weekday: 'long' });
/** Programarea pe scurt, în limba paginii. */
function descriere(dec, act) {
  const z = dec.zile ?? [], cand0 = dec.fel === 'orar' ? (z.length === 7 ? t('at.p.d.zi', dec.ora) : z.join() === '1,2,3,4,5' ? t('at.p.d.lucru', dec.ora) : t('at.p.d.zile', z.map(ziSapt).join(', '), dec.ora)) : dec.fel === 'export' ? t('at.p.d.export') : dec.fel === 'fisier' ? t('at.p.d.fisier', dec.dosar) : t('at.p.d.mail', dec.de);
  const ce = act.fel === 'reteta' ? t('at.p.a.reteta', act.nume) : act.fel === 'anunt' ? t('at.p.a.anunt', act.text) : act.fel === 'transcrie' ? t('at.p.a.transcrie') : t('at.p.a.cerere', act.text);
  return cand0 + ', ' + ce;
}
function randProgramare(x) {
  const despre = [x.pornit ? (x.urmatoarea ? t('at.p.urmatoarea', cand(new Date(x.urmatoarea).toISOString())) : t('at.p.asteapta.' + x.fel)) : t('at.p.oprita'), x.ultima ? t('at.p.ultima', cand(x.ultima)) : null, x.rulari[0]?.eroare ? t('at.p.eroare', x.rulari[0].eroare) : null].filter(Boolean).join(' · ');
  return h('li', { className: x.rulari[0]?.eroare ? 'md-esuat' : '' }, h('b', { textContent: descriere(x.dec, x.act) }), h('p', { className: 'stadiu', textContent: despre }),
    comutator(t('at.p.pornita'), x.pornit, (v) => incearca(() => cere('pr-comuta', { id: x.id, pornit: v }))),
    h('div', { className: 'butoane' }, o.pePC ? buton(t('at.p.acum'), () => incearca(() => cere('pr-acum', { id: x.id }), t('at.p.pornit'))) : null, buton(t('at.p.sterge'), () => incearca(() => cere('pr-sterge', { id: x.id }), t('at.p.stearsa')))));
}
function filaProgramate() {
  const P = S.programate, camp0 = h('input', { value: fraza, maxLength: 1000, placeholder: t(sablon ? 'at.p.ph.' + sablon : 'at.p.ph'), 'aria-label': t('at.p.fraza'), oninput: (e) => { fraza = e.target.value; ciorna = null; } });
  return [nota(t('at.p.nota')),
    o.pePC ? [h('label', { className: 'md-sub' }, h('span', { textContent: t('at.p.fraza') }), camp0), nota(t('at.p.exemple')),
      h('div', { className: 'butoane' }, buton(t('at.p.intelege'), async () => { const r = await incearca(() => cere('pr-intelege', { fraza })); if (r?.ciorna) { ciorna = r.ciorna; deseneaza(); } }),
        ciorna ? buton(t('at.p.adauga'), async () => { if (await incearca(() => cere('pr-adauga', { fraza }), t('at.p.adaugata'))) { fraza = ''; ciorna = null; deseneaza(); } }, 'intreaba') : null),
      ciorna ? nota(t('at.p.inteles', descriere(ciorna.declansator, ciorna.actiune))) : null,
      ciorna?.declansator.fel === 'mail' && !P.gmail ? nota(t('at.p.faragmail'), 'nota alarma') : null] : doarPC(),
    P.lista.length ? h('ul', { className: 'md-lista' }, P.lista.map(randProgramare)) : nota(t('at.p.gol')), nota(t('at.p.reguli'))];
}

/* ---------- Mascarea datelor ---------- */
const TIPURI = ['iban', 'card', 'cnp', 'telefon', 'email', 'parola'];
let proba = '', probaRez = null;
function filaMascare() {
  const m = S.setari.mascare, camp0 = h('textarea', { className: 'md-text', value: proba, maxLength: 4000, placeholder: t('at.x.proba.ph'), 'aria-label': t('at.x.proba'), oninput: (e) => { proba = e.target.value; } });
  return [nota(t('at.x.nota')),
    o.pePC ? [comutator(t('at.x.pornit'), m.pornit, (v) => pune({ mascare: { pornit: v } }), t('at.x.pornit.nota')),
      m.pornit ? TIPURI.map((x) => comutator(t('at.x.tip.' + x), m.tipuri[x], (v) => pune({ mascare: { tipuri: { [x]: v } } }), t('at.x.ex.' + x))) : null,
      h('h3', { textContent: t('at.x.proba') }), camp0,
      h('div', { className: 'butoane' }, buton(t('at.x.incearca'), async () => { const r = await incearca(() => cere('mascare-proba', { text: proba })); if (r) { probaRez = r; deseneaza(); } })),
      probaRez ? [h('p', { className: 'nota', textContent: probaRez.proba }), nota(Object.keys(probaRez.gasite).length ? Object.entries(probaRez.gasite).map(([k, n]) => `${t('at.x.tip.' + k)}: ${n}`).join(' · ') : t('at.x.nimic'))] : null] : doarPC(),
    nota(t('at.x.limite'))];
}

/* ---------- Dictare și rescriere ---------- */
function filaDictare() {
  const D = S.dictare, copiaza = (text) => incearca(async () => { await navigator.clipboard.writeText(text); return {}; }, t('at.d.copiat'));
  return [nota(t('at.d.nota')),
    o.pePC ? [comutator(t('at.d.pornit'), D.pornit, (v) => pune({ dictare: { pornit: v } }), t('at.d.pornit.nota')),
      !D.stt ? nota(t('at.d.faraStt'), 'nota alarma') : null,
      D.pornit ? [camp(t('at.d.tasta'), D.tasta, (v) => pune({ dictare: { tasta: v } }), { maxLength: 30, placeholder: 'Ctrl+Alt+D' }), nota(t('at.d.tasta.nota')),
        camp(t('at.d.rescrie'), D.rescrie, (v) => pune({ dictare: { rescrie: v } }), { maxLength: 30, placeholder: 'Ctrl+Alt+R' }), nota(t('at.d.rescrie.nota'))] : null] : doarPC(),
    D.istoric.length ? [h('h3', { textContent: t('at.d.istoric') }), h('ul', { className: 'md-lista' }, D.istoric.map((x) => h('li', {},
      h('b', { textContent: t('at.d.fel.' + x.fel) + (x.stil ? ' · ' + t('at.d.stil.' + x.stil) : '') + (x.aplicatie ? ' · ' + x.aplicatie : '') }), h('p', { className: 'stadiu', textContent: cand(x.la) }),
      x.text ? nota(x.text) : null,
      o.pePC && x.original ? h('div', { className: 'butoane' }, buton(t('at.d.original'), () => copiaza(x.original)), buton(t('at.d.nou'), () => copiaza(x.text))) : null)))] : nota(t('at.d.gol')),
    nota(t('at.d.reguli'))];
}

/* ---------- Triere foto ---------- */
// Doar pe calculator: căile și miniaturile nu pleacă pe telefon. Hotărârile se salvează pe loc; notele pentru Lightroom se scriu abia după plan.
let tri = { id: null, filtru: 'toate', pagina: null, plan: null, recursiv: false };
const MOTIVE = ['neclara', 'supraexpusa', 'subexpusa', 'ochi', 'dublura', 'serie', 'cea-mai-buna', 'necitita'];
const textMotive = (l) => l.filter((m) => MOTIVE.includes(m)).map((m) => t('at.f.motiv.' + m)).join(' · ');
const despreTotaluri = (x) => (x ? t('at.f.totaluri', x.total, x.pastrate, x.respinse, x.deVazut) + ' · ' + t('at.f.detalii', x.neclare, x.dubluri, x.serii, x.expunere) : '');
async function deschideTriere(id, filtru = tri.filtru, adauga = false) {
  const de = adauga && tri.pagina ? tri.pagina.poze.length : 0;
  const r = await cere('fo-pagina', { id, filtru, de, cate: 48 });
  tri = { ...tri, id, filtru, plan: null, pagina: adauga && tri.pagina ? { ...r.triere, poze: [...tri.pagina.poze, ...r.triere.poze] } : r.triere };
  return r;
}
async function hotaraste(x, decizie) {
  const nou = x.decizie === decizie ? null : decizie;
  const r = await cere('fo-decide', { id: tri.id, poze: [x.id], decizie: nou });
  x.decizie = nou; tri.pagina.totaluri = r.totaluri; tri.plan = null; return r;
}
function cardPoza(x) {
  const f = x.decizie ?? (x.sugestie === 'verifica' ? null : x.sugestie), cls = f === 'pastreaza' ? 'tf-pastrat' : f === 'respinge' ? 'tf-respins' : 'tf-vezi';
  return h('li', { className: 'tf-poza ' + cls },
    x.miniatura ? h('img', { src: x.miniatura, alt: x.nume, loading: 'lazy', decoding: 'async' }) : h('div', { className: 'tf-fara', textContent: x.eroare ? t('at.f.motiv.necitita') : '' }),
    h('b', { textContent: x.nume + (x.raw ? ' · RAW' : '') }),
    h('p', { className: 'stadiu', textContent: [t('at.f.sug.' + (f ?? 'verifica')) + (x.decizie ? ' · ' + t('at.f.ales') : ''), textMotive(x.motive)].filter(Boolean).join(' · ') }),
    h('div', { className: 'butoane' },
      h('button', { type: 'button', className: 'buton mic', 'aria-pressed': String(x.decizie === 'pastreaza'), textContent: t('at.f.pastreaza'), onclick: () => incearca(() => hotaraste(x, 'pastreaza')) }),
      h('button', { type: 'button', className: 'buton mic', 'aria-pressed': String(x.decizie === 'respinge'), textContent: t('at.f.respinge'), onclick: () => incearca(() => hotaraste(x, 'respinge')) })));
}
function vedereTriere() {
  const P = tri.pagina, st = S.setari.triere, pl = tri.plan;
  return [h('div', { className: 'butoane' }, buton(t('at.f.inapoi'), () => { tri = { ...tri, id: null, pagina: null, plan: null }; deseneaza(); })),
    nota(P.dosar, 'nota tf-cale'), h('p', { className: 'stadiu', role: 'status', textContent: despreTotaluri(P.totaluri) }),
    P.ochi !== 'da' ? nota(t('at.f.faraochi')) : null,
    alegere(t('at.f.arata'), tri.filtru, ['toate', 'devazut', 'pastrate', 'respinse', 'serii', 'neclare'].map((v) => [v, t('at.f.filtru.' + v)]), (v) => incearca(() => deschideTriere(tri.id, v))),
    P.poze.length ? h('ul', { className: 'tf-grila' }, P.poze.map(cardPoza)) : nota(t('at.f.nimic')),
    P.poze.length < P.total ? h('div', { className: 'butoane' }, buton(t('at.f.maimulte', P.total - P.poze.length), () => incearca(() => deschideTriere(tri.id, tri.filtru, true)))) : null,
    h('h3', { textContent: t('at.f.lr') }), nota(t('at.f.lr.nota')),
    alegere(t('at.f.stele'), String(st.stele), [1, 2, 3, 4, 5].map((n) => [String(n), '★'.repeat(n)]), (v) => pune({ triere: { stele: Number(v) } })),
    alegere(t('at.f.unde'), st.unde, [['langa', t('at.f.unde.langa')], ['jarvis', t('at.f.unde.jarvis')]], (v) => { tri.plan = null; pune({ triere: { unde: v } }); }),
    h('div', { className: 'butoane' }, buton(t('at.f.plan'), () => incearca(async () => { const r = await cere('fo-plan', { id: tri.id, unde: st.unde }); tri.plan = r.plan; return r; })),
      buton(t('at.f.liste'), () => incearca(() => cere('fo-liste', { id: tri.id }), (r) => t('at.f.liste.gata', r.liste.csv)))),
    pl ? [h('p', { className: 'stadiu', textContent: t('at.f.plan.text', pl.deScris, pl.existente, pl.faraXmp) }), pl.exemple.length ? nota(pl.exemple.join('\n')) : null,
      pl.deScris ? h('div', { className: 'butoane' }, buton(t('at.f.scrie', pl.deScris), () => incearca(async () => { const r = await cere('fo-scrie', { id: tri.id, unde: pl.unde, cheie: pl.cheie }); tri.plan = null; return r; }, (r) => t('at.f.scris', r.scris.scrise, r.scris.sarite.length, r.scris.dosar)), 'intreaba')) : null] : null];
}
function filaTriere() {
  if (!o.pePC) return [nota(t('at.f.nota')), doarPC()];
  const T = S.triere; if (!T) return [nota(t('at.f.nota'))];
  if (tri.id && tri.pagina) return vedereTriere();
  const R = T.ruleaza;
  return [nota(t('at.f.nota')), !T.ffmpeg ? nota(t('at.t.faraffmpeg'), 'nota alarma') : null, nota(T.ochi ? t('at.f.cuochi') : t('at.f.faraochi')),
    R ? [h('p', { className: 'stadiu', textContent: t('at.f.lucru', R.facute, R.total || '…') }), h('progress', { max: R.total || 1, value: R.facute }), h('div', { className: 'butoane' }, buton(t('at.f.opreste'), () => incearca(() => cere('fo-opreste'))))]
      : [comutator(t('at.f.subdosare'), tri.recursiv, (v) => { tri.recursiv = v; }), h('div', { className: 'butoane' }, buton(t('at.f.alege'), () => incearca(cuFereastra(spune, () => cere('fo-alege', { recursiv: tri.recursiv })), t('at.f.pornit')))), scrieCalea({ laFolosire: (c) => incearca(() => cere('fo-porneste', { dosar: c, recursiv: tri.recursiv }), t('at.f.pornit')) })],
    T.sesiuni.length ? h('ul', { className: 'md-lista' }, T.sesiuni.map((x) => h('li', {}, h('b', { textContent: x.dosar.split(/[\\/]/).filter(Boolean).pop() ?? x.dosar }), nota(x.dosar, 'nota tf-cale'),
      h('p', { className: 'stadiu', textContent: [cand(x.pornit), x.stare === 'lucru' ? t('at.f.lucru', x.facute, x.total) : despreTotaluri(x.totaluri), x.stare === 'oprit' ? t('at.f.oprit') : null, x.xmp.length ? t('at.f.xmpfacute', x.xmp.reduce((a, y) => a + y.scrise, 0)) : null].filter(Boolean).join(' · ') }),
      x.stare !== 'lucru' ? h('div', { className: 'butoane' }, buton(t('at.f.deschide'), () => incearca(() => deschideTriere(x.id, 'toate')))) : null))) : nota(t('at.f.gol')),
    nota(t('at.f.reguli'))];
}

/* ---------- Foaia ---------- */
const FILE = { markere: filaMarkere, transcriere: filaTranscriere, triere: filaTriere, generari: filaGenerari, programate: filaProgramate, dictare: filaDictare, mascare: filaMascare };
/** Deschide Atelierul, la fila cerută. `sablon`: un agent care folosește calendarul (exemplul din câmp e al lui). */
export function deschide(care, { sablon: s0 = null } = {}) {
  if (FILE[care]) fila = care; sablon = s0;
  const foaie = $('#sertar');
  stare = h('p', { className: 'nota md-stare', role: 'status' }); corp = h('div', { className: 'md-corp' }, nota(t('s.incarca')));
  const file = h('div', { className: 'md-file', role: 'tablist', 'aria-label': t('at.titlu') }, Object.keys(FILE).map((f) => h('button', { type: 'button', role: 'tab', id: 'at-fila-' + f, 'aria-selected': String(f === fila), textContent: t('at.fila.' + f), onclick: () => { fila = f; deschide(f); } })));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: t('at.titlu') }), buton(t('s.inchide'), () => foaie.close(), 'buton')), file, stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  if (S) deseneaza(); incarca();
}
const deschis = () => !!corp?.isConnected && $('#sertar')?.open;
function deseneaza() {
  if (!deschis() || !S) return;
  const sus = $('#sertar').scrollTop; corp.replaceChildren(...FILE[fila]().flat(Infinity).filter(Boolean)); $('#sertar').scrollTop = sus;
}

/* ---------- Legăturile cu pagina ---------- */
/** `pePC`: pagina e cea de pe calculator; `leg`: legătura de acum; `local`: cererea către serverul de pe calculator. Pune butonul „Atelier” în meniul de panouri. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  const loc0 = $('#lista-panouri'); if (loc0 && !$('#b-atelier')) loc0.insertBefore(h('button', { type: 'button', id: 'b-atelier', textContent: t('at.titlu'), onclick: () => deschide() }), $('#b-noaptea') ?? null);
}
export function laLimba() { const b = $('#b-atelier'); if (b) b.textContent = t('at.titlu'); if (deschis()) deschide(fila); }
/** Un eveniment de la calculator: ce ține de Atelier aduce foaia deschisă la zi. */
export function eveniment(e) {
  if (e?.tip !== 'atelier' || !deschis()) return;
  if (document.activeElement?.matches?.('#sertar textarea, #sertar input:not([type="checkbox"])')) return; // nu redesenăm peste ce scrie omul
  clearTimeout(ceas); ceas = setTimeout(incarca, 500);
}
/** Un anunț al Atelierului în conversație primește un buton care deschide fila lui. */
export function laAnunt(e, el) {
  const f = typeof e?.panou === 'string' && e.panou.startsWith('atelier-') ? e.panou.slice(8) : null; if (!f || !FILE[f] || !el) return;
  el.append(h('button', { type: 'button', className: 'legatura', textContent: t('at.deschide'), onclick: () => deschide(f) }));
}
export const _test = { FILE };

// Foaia cu trei file: Rețete (rutinele învățate), Claude Code („fă tu în Claude Code”, cu lucrările în curs) și Cronologie (tot ce s-a întâmplat la un proiect).
// Aceeași foaie din dreapta ca la Noaptea. Pe telefon arată la fel, fără căile de pe calculator și fără alegerea folderului.
import { dinServer, loc, t as T, tn } from './i18n.mjs';
import './texte-flux.mjs';

const $ = (s) => document.querySelector(s), foaie = $('#sertar');
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; }; // aria-* și role ca atribute (QA X2)
const nota = (t, cls = '') => h('p', { className: 'nota' + (cls ? ' ' + cls : ''), textContent: t });
const buton = (text, onclick, cls = 'buton mic') => h('button', { type: 'button', className: cls, textContent: text, onclick });
const cand = (la) => { const d = new Date(la), azi = new Date().toDateString() === d.toDateString(); return (azi ? T('azi') : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' })) + ', ' + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const bani = (x) => T('bani', Number(x).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const durata = (sec) => (sec < 90 ? T('f.sec', Math.max(1, Math.round(sec))) : T('f.min', Math.round(sec / 60)));
const felPas = (f) => ({ dosare: T('f.pas.dosare'), fisier: T('f.pas.fisier'), rand: T('f.pas.rand'), verifica: T('f.pas.verifica'), lista: T('f.pas.lista'), ciorna: T('f.pas.ciorna'), scrie: T('f.pas.scrie'), cere: T('f.pas.cere') })[f] ?? f;
const indiciuPas = (f) => ({ dosare: T('f.ind.dosare'), fisier: T('f.ind.fisier'), rand: T('f.ind.rand'), verifica: T('f.ind.verifica'), lista: T('f.ind.lista'), ciorna: T('f.ind.ciorna'), scrie: T('f.ind.scrie'), cere: T('f.ind.cere') })[f] ?? '';
const stareCC = (s) => ({ pregatesc: T('f.cc.st.pregatesc'), lucreaza: T('f.cc.st.lucreaza'), gata: T('f.cc.st.gata'), oprit: T('f.cc.st.oprit'), eroare: T('f.cc.st.eroare') })[s] ?? s;
const FELURI = ['jarvis', 'claude-code', 'noapte', 'executie', 'acord'];
const numeFel = (f) => ({ jarvis: 'Jarvis', 'claude-code': 'Claude Code', noapte: T('f.cr.noapte'), executie: T('f.cr.executie'), acord: T('f.cr.acord') })[f] ?? f;
const cate = (c) => FELURI.filter((f) => c[f]).map((f) => `${c[f]} ${numeFel(f)}`).join(' · ');

let vie = null; // foaia deschisă acum: primește semnalele de la calculator
/** Evenimentele conversației trec și pe aici: lista se reface când se schimbă ceva la rețete sau la o lucrare din Claude Code. */
export function eveniment(e) { if (vie && foaie.open && (e.tip === 'flux' || ((e.tip === 'gata' || e.tip === 'eroare' || e.tip === 'unealta') && vie.fila() === 'cc'))) vie.curand(); }

/** @param {{leg: object, pePC: boolean, la?: 'retete' | 'cc' | 'cronologie', proiect?: string, cerere?: string}} o */
export async function flux({ leg, pePC, la = 'retete', proiect = null, cerere = '' }) {
  const corp = h('div', { className: 'noaptea flux' }, nota(T('s.incarca'))), stare = h('p', { className: 'nota', role: 'status' });
  const file = h('div', { className: 'butoane flux-file', role: 'group', ariaLabel: T('f.file') });
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: T('f.titlu') }), buton(T('s.inchide'), () => foaie.close(), 'buton')), file, stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  if (!leg.flux) return void corp.replaceChildren(nota(T('n.veche')));
  let d = null, fila = la, ceas = null;
  // Rețetele: ce e deschis acum
  let editata = null, pornita = null, invat = false;
  // Claude Code: formularul rămâne cum l-a scris omul cât foaia se reface
  const cc = { cerere, proiect: proiect ?? '', folder: '', model: '', brief: null };
  // Cronologia
  const cr = { proiect, lista: null, linie: null, fel: new Set(), zile: 90, cautare: '', limita: 60, deschise: new Map() };

  async function cere(ce, date, mesaj) { stare.textContent = mesaj ?? ''; try { const r = await leg.flux(ce, date); if (r.retete) d = r; stare.textContent = ''; return r; } catch (e) { stare.textContent = dinServer(e.message); return null; } }
  const laFila = async (f) => { fila = f; deseneaza(); if (f === 'cronologie') await incarcaCronologia(); };
  function deseneazaFilele() { file.replaceChildren(...[['retete', T('f.fila.retete')], ['cc', 'Claude Code'], ['cronologie', T('f.fila.cronologie')]].map(([f, nume]) => h('button', { type: 'button', className: 'buton mic', textContent: nume, ariaPressed: String(fila === f), onclick: () => laFila(f) }))); }

  /* ---------- Rețete ---------- */
  function randReteta(r) {
    const deschisa = pornita?.id === r.id;
    return h('li', { className: 'lucrare' }, h('b', { textContent: r.exemplu ? dinServer(r.nume) : r.nume }), h('p', { textContent: T('f.r.fraza', r.fraza) }),
      r.descriere ? nota(r.exemplu ? dinServer(r.descriere) : r.descriere) : null, nota(tn(r.pasi.length, 'f.r.pasi') + (r.exemplu ? ' · ' + T('f.r.exemplu') : '')),
      deschisa ? formularPornire(r) : h('div', { className: 'butoane' }, buton(T('f.r.porneste'), () => { if (r.parametri.length) { pornita = { id: r.id, valori: {} }; deseneaza(); } else porneste(r, {}); }), buton(T('f.r.schimba'), () => { editata = { noua: false, r: structuredClone(r) }; deseneaza(); }, 'intreaba'),
        buton(r.exemplu ? T('f.r.ascunde') : T('f.r.sterge'), async (e) => { if (!r.exemplu && e.currentTarget.dataset.sigur !== '1') { e.currentTarget.dataset.sigur = '1'; e.currentTarget.textContent = T('f.r.sterge.sigur'); return; } await cere('reteta-sterge', { id: r.id }); deseneaza(); }, 'intreaba'),
        !r.exemplu && r.dinExemplu ? buton(T('f.r.refa'), async () => { await cere('reteta-refa', { id: r.id }); deseneaza(); }, 'intreaba') : null));
  }
  function formularPornire(r) {
    const campuri = r.parametri.map((p) => h('input', { type: 'text', value: pornita.valori[p.nume] ?? p.implicit ?? '', placeholder: p.intrebare ? (r.exemplu ? dinServer(p.intrebare) : p.intrebare) : p.nume, ariaLabel: p.nume, maxLength: 500, oninput: (e) => { pornita.valori[p.nume] = e.target.value; } }));
    return h('div', {}, campuri, h('div', { className: 'butoane' }, buton(T('f.r.porneste.acum'), () => porneste(r, Object.fromEntries(r.parametri.map((p, i) => [p.nume, campuri[i].value.trim()]))), 'buton mic plin'), buton(T('f.renunta'), () => { pornita = null; deseneaza(); }, 'intreaba')));
  }
  async function porneste(r, parametri) { const x = await cere('reteta-ruleaza', { id: r.id, parametri }, T('f.r.pornesc')); if (x?.pornit) foaie.close(); } // lucrarea se vede în conversație, cu acordurile ei
  function editor() {
    const r = editata.r, camp = (eticheta, cheie, max, ph = '') => h('label', {}, nota(eticheta), h('input', { type: 'text', value: r[cheie] ?? '', maxLength: max, placeholder: ph, oninput: (e) => { r[cheie] = e.target.value; } }));
    const pas = (p, i) => {
      const indiciu = nota(indiciuPas(p.tip)), alege = h('select', { ariaLabel: T('f.e.fel'), onchange: (e) => { p.tip = e.target.value; indiciu.textContent = indiciuPas(p.tip); } }, d.feluri.map((f) => h('option', { value: f, textContent: felPas(f), selected: f === p.tip })));
      const muta = (cu) => { const j = i + cu; if (j < 0 || j >= r.pasi.length) return; [r.pasi[i], r.pasi[j]] = [r.pasi[j], r.pasi[i]]; deseneaza(); };
      return h('li', { className: 'lucrare' }, h('b', { textContent: T('f.e.pas', i + 1) }), alege, h('input', { type: 'text', value: p.titlu ?? '', maxLength: 80, placeholder: T('f.e.pas.titlu'), ariaLabel: T('f.e.pas.titlu'), oninput: (e) => { p.titlu = e.target.value; } }),
        h('textarea', { value: p.text ?? '', rows: Math.min(10, Math.max(3, String(p.text ?? '').split('\n').length + 1)), maxLength: 4000, ariaLabel: T('f.e.pas.text'), oninput: (e) => { p.text = e.target.value; } }), indiciu,
        h('div', { className: 'butoane' }, i ? buton(T('f.e.sus'), () => muta(-1), 'intreaba') : null, i < r.pasi.length - 1 ? buton(T('f.e.jos'), () => muta(1), 'intreaba') : null, buton(T('f.e.scoate'), () => { r.pasi.splice(i, 1); deseneaza(); }, 'intreaba')));
    };
    return h('section', {}, h('h3', { textContent: editata.noua ? T('f.e.noua') : T('f.e.schimba', r.nume ?? '') }), editata.faraModel ? nota(T('f.e.faramodel')) : null,
      camp(T('f.e.nume'), 'nume', 60), camp(T('f.e.fraza'), 'fraza', 160, T('f.e.fraza.ph')), nota(T('f.e.fraza.nota')), camp(T('f.e.descriere'), 'descriere', 200),
      h('ul', {}, r.pasi.map(pas)), h('div', { className: 'butoane' }, buton(T('f.e.adauga'), () => { r.pasi.push({ tip: 'cere', titlu: '', text: '' }); deseneaza(); }),
        buton(T('f.salveaza'), async () => { const x = await cere('reteta-salveaza', { reteta: r, noua: editata.noua }); if (x) { editata = null; deseneaza(); } }, 'buton mic plin'), buton(T('f.renunta'), () => { editata = null; deseneaza(); }, 'intreaba')));
  }
  function invatare() {
    const nume = h('input', { type: 'text', maxLength: 60, placeholder: T('f.i.nume'), ariaLabel: T('f.i.nume') }), text = h('textarea', { rows: 6, maxLength: 6000, placeholder: T('f.i.ph'), ariaLabel: T('f.i.text') });
    return h('section', {}, h('h3', { textContent: T('f.i.titlu') }), nota(T('f.i.nota')), nume, text, h('div', { className: 'butoane' },
      buton(T('f.i.fa'), async (e) => { e.currentTarget.disabled = true; const x = await cere('reteta-invata', { nume: nume.value.trim(), text: text.value }, T('f.i.lucrez')); if (x?.ciorna) { invat = false; editata = { noua: true, r: x.ciorna, faraModel: !x.cuModel }; } deseneaza(); }, 'buton mic plin'),
      buton(T('f.renunta'), () => { invat = false; deseneaza(); }, 'intreaba')));
  }
  function retete() {
    if (editata) return [editor()];
    if (invat) return [invatare()];
    return [h('section', {}, nota(T('f.r.nota')), d.retete.length ? h('ul', {}, d.retete.map(randReteta)) : nota(T('f.r.gol')),
      h('div', { className: 'butoane' }, buton(T('f.r.invata'), () => { invat = true; deseneaza(); }), buton(T('f.r.goala'), () => { editata = { noua: true, r: { nume: '', fraza: '', descriere: '', parametri: [], pasi: [{ tip: 'cere', titlu: '', text: '' }] } }; deseneaza(); }, 'intreaba')),
      nota(T('f.r.vorba')))];
  }

  /* ---------- Claude Code ---------- */
  function randRulare(r) {
    const viu = r.stare === 'pregatesc' || r.stare === 'lucreaza';
    return h('li', { className: 'lucrare ' + (r.stare === 'eroare' ? 'esuat' : r.stare) }, h('b', { textContent: r.titlu }),
      nota([r.proiect, r.model, viu ? T('f.cc.de', cand(r.inceput)) : cand(r.sfarsit ?? r.inceput), r.durataSec ? durata(r.durataSec) : '', r.nrPasi ? tn(r.nrPasi, 'f.cc.pasi') : '', r.echivalent ? T('f.cc.echivalent', bani(r.echivalent)) : ''].filter(Boolean).join(' · ')),
      h('p', { className: 'stadiu', textContent: stareCC(r.stare) + (viu && r.pasi.length ? ': ' + r.pasi.at(-1) : '') }),
      viu && r.pasi.length > 1 ? h('ul', { className: 'marunte' }, r.pasi.slice(-6, -1).map((p) => h('li', { textContent: p }))) : null,
      r.rezumat ? h('div', { className: 'brief-text', textContent: r.rezumat }) : r.eroare ? nota(r.eroare, 'alarma') : null,
      pePC && r.folder ? nota(T('f.cc.folder', r.folder)) : null,
      h('div', { className: 'butoane' }, viu ? buton(T('f.cc.opreste'), async (e) => { e.currentTarget.disabled = true; await cere('cc-opreste', { id: r.id }); deseneaza(); }) : null,
        !viu && r.sesiune && pePC && leg.punte ? buton(T('f.cc.continua'), async (e) => { e.currentTarget.disabled = true; try { await leg.punte('continua', { id: r.sesiune, folder: r.folder, proiect: r.proiect, titlu: r.titlu }); stare.textContent = T('f.cc.deschis'); } catch (x) { stare.textContent = dinServer(x.message); } }) : null),
      !viu && r.sesiune && !pePC ? nota(T('f.cc.continua.tel')) : null);
  }
  function claudeCode() {
    const c = d.cc, motiv = c.motiv === 'fara-abonament' ? T('f.cc.faraabonament') : c.motiv === 'fara-claude' ? T('f.cc.faraclaude') : '';
    const text = h('textarea', { value: cc.cerere, rows: 5, maxLength: 8000, placeholder: T('f.cc.ph'), ariaLabel: T('f.cc.cerere'), oninput: (e) => { cc.cerere = e.target.value; cc.brief = null; } });
    const lista = h('datalist', { id: 'flux-proiecte' }, d.proiecte.map((p) => h('option', { value: p })));
    const pr = h('input', { type: 'text', value: cc.proiect, maxLength: 80, placeholder: T('f.cc.proiect'), ariaLabel: T('f.cc.proiect'), oninput: (e) => { cc.proiect = e.target.value; } }); pr.setAttribute('list', 'flux-proiecte');
    const folder = pePC ? h('input', { type: 'text', value: cc.folder, maxLength: 300, placeholder: T('f.cc.folder.ph', c.folder || '…'), ariaLabel: T('f.cc.folder.aria'), oninput: (e) => { cc.folder = e.target.value; } }) : null;
    const model = h('select', { ariaLabel: T('f.cc.model'), onchange: (e) => { cc.model = e.target.value; } }, [['', T('f.cc.model.auto')], ['opus', 'Opus 5.5'], ['fable', 'Fable 5.2']].map(([v, n]) => h('option', { value: v, textContent: n, selected: v === cc.model })));
    const date = () => ({ cerere: cc.cerere, proiect: cc.proiect.trim(), folder: cc.folder.trim(), model: cc.model });
    return [h('section', {}, nota(T('f.cc.nota')), motiv ? nota(motiv, 'alarma') : null, text, pr, lista, folder, model, nota(T('f.cc.limite')),
      h('div', { className: 'butoane' }, buton(T('f.cc.porneste'), async (e) => { e.currentTarget.disabled = true; const x = await cere('cc-porneste', date(), T('f.cc.pornesc')); if (x?.pornit) { cc.cerere = ''; cc.brief = null; } deseneaza(); }, 'buton mic plin'),
        buton(T('f.cc.brief'), async () => { const x = await cere('cc-brief', date()); if (x?.brief) { cc.brief = x.brief; deseneaza(); } }, 'intreaba')),
      cc.brief ? h('div', {}, nota(T('f.cc.brief.nota', cc.brief.model, dinServer(cc.brief.motiv))), h('div', { className: 'brief-text', textContent: cc.brief.text })) : null),
    h('section', {}, h('h3', { textContent: T('f.cc.lucrari') }), c.rulari.length ? h('ul', {}, c.rulari.map(randRulare)) : nota(T('f.cc.gol')))];
  }

  /* ---------- Cronologie ---------- */
  async function incarcaCronologia() {
    if (cr.proiect == null) { const r = await cere('cronologie-proiecte', { zile: cr.zile }, T('s.incarca')); cr.lista = r?.proiecte ?? []; }
    else { const r = await cere('cronologie', { proiect: cr.proiect, fel: [...cr.fel], zile: cr.zile, limita: cr.limita, cautare: cr.cautare }, T('s.incarca')); cr.linie = r?.cronologie ?? { randuri: [], total: { cate: {}, toate: 0, cost: 0, echivalent: 0 }, mai: false }; }
    if (fila === 'cronologie') deseneaza();
  }
  const zile = () => h('select', { ariaLabel: T('f.cr.zile'), onchange: (e) => { cr.zile = Number(e.target.value); incarcaCronologia(); } }, [30, 90].concat(365).map((z) => h('option', { value: String(z), textContent: T('f.cr.zile.n', z), selected: z === cr.zile })));
  function randCronologie(r) {
    const intreg = cr.deschise.get(r.id), cap = [cand(r.la), numeFel(r.fel) + (r.cu === 'claude-code' ? ' · ' + T('f.cr.cu.cc') : r.cu === 'reteta' ? ' · ' + T('f.cr.cu.reteta') : r.nota ? ' · ' + T('f.cr.nota.rand') : ''), r.model, r.cost ? bani(r.cost) : '', r.echivalent ? T('f.cc.echivalent', bani(r.echivalent)) : '', r.durataSec ? durata(r.durataSec) : ''];
    return h('li', { className: 'lucrare' + (r.eroare ? ' esuat' : '') }, nota(cap.filter(Boolean).join(' · ')), h('b', { textContent: r.fel === 'acord' ? dinServer(r.titlu) : intreg?.titlu ?? r.titlu }),
      r.fel === 'acord' ? h('p', { className: 'stadiu', textContent: r.da ? T('f.cr.acord.da') : T('f.cr.acord.nu') }) : null,
      intreg ? h('div', { className: 'brief-text', textContent: intreg.text }) : r.text ? h('p', { textContent: r.text.length > 260 ? r.text.slice(0, 259).trimEnd() + '…' : r.text }) : null,
      r.deschise?.length ? h('div', {}, nota(T('f.cr.deschise')), h('ul', { className: 'marunte' }, r.deschise.map((x) => h('li', { textContent: x })))) : null,
      pePC && r.fisier ? nota(T('n.fisier', r.fisier)) : null,
      h('div', { className: 'butoane' }, r.fel !== 'acord' && (r.text || r.titlu.length > 150) ? buton(intreg ? T('s.ascunde') : T('f.cr.deschide'), async () => { if (intreg) cr.deschise.delete(r.id); else { const x = await cere('cronologie-element', { id: r.id }); if (x?.element) cr.deschise.set(r.id, x.element); } deseneaza(); }, 'intreaba') : null,
        r.sesiune && pePC && leg.punte ? buton(T('f.cc.continua'), async (e) => { e.currentTarget.disabled = true; try { await leg.punte('continua', { id: r.sesiune, folder: r.folder ?? '', proiect: r.proiect, titlu: r.titlu }); stare.textContent = T('f.cc.deschis'); } catch (x) { stare.textContent = dinServer(x.message); } }, 'intreaba') : null));
  }
  function cronologie() {
    if (cr.proiect == null) {
      if (!cr.lista) return [nota(T('s.incarca'))];
      return [h('section', {}, nota(T('f.cr.nota')), zile(), cr.lista.length ? h('ul', {}, cr.lista.map((p) => h('li', { className: 'lucrare' }, h('b', { textContent: p.nume || T('f.cr.fara') }), p.stadiu ? h('p', { textContent: p.stadiu }) : null,
        nota([T('f.cr.ultima', cand(p.ultima)), cate(p.cate), p.cost ? T('f.cr.cost', bani(p.cost)) : ''].filter(Boolean).join(' · ')),
        buton(T('f.cr.linia'), () => { cr.proiect = p.nume; cr.linie = null; cr.fel.clear(); cr.cautare = ''; cr.limita = 60; cr.deschise.clear(); deseneaza(); incarcaCronologia(); }, 'intreaba')))) : nota(T('f.cr.gol')))];
    }
    const l = cr.linie, cauta = h('input', { type: 'search', value: cr.cautare, maxLength: 80, placeholder: T('f.cr.cauta'), ariaLabel: T('f.cr.cauta'), onkeydown: (e) => { if (e.key === 'Enter') { cr.cautare = e.target.value.trim(); incarcaCronologia(); } } });
    return [h('section', {}, h('div', { className: 'butoane' }, buton(T('f.cr.inapoi'), () => { cr.proiect = null; cr.lista = null; deseneaza(); incarcaCronologia(); }, 'intreaba'), zile()),
      h('h3', { textContent: cr.proiect || T('f.cr.fara') }),
      l ? nota([tn(l.total.toate, 'f.cr.randuri'), l.total.cost ? T('f.cr.cost', bani(l.total.cost)) : '', l.total.echivalent ? T('f.cr.abonament', bani(l.total.echivalent)) : ''].filter(Boolean).join(' · ')) : null,
      h('div', { className: 'butoane', role: 'group', ariaLabel: T('f.cr.filtru') }, FELURI.map((f) => h('button', { type: 'button', className: 'buton mic', textContent: numeFel(f) + (l?.total.cate[f] ? ` (${l.total.cate[f]})` : ''), ariaPressed: String(cr.fel.has(f)), onclick: () => { if (cr.fel.has(f)) cr.fel.delete(f); else cr.fel.add(f); incarcaCronologia(); } }))),
      cauta, !l ? nota(T('s.incarca')) : l.randuri.length ? h('ul', {}, l.randuri.map(randCronologie)) : nota(cr.fel.size || cr.cautare ? T('f.cr.gol.filtru') : T('f.cr.gol')),
      l?.mai ? buton(T('f.cr.mai'), () => { cr.limita = Math.min(200, cr.limita + 60); incarcaCronologia(); }) : null)];
  }

  function deseneaza() { deseneazaFilele(); if (!d) return; const sus = foaie.scrollTop; corp.replaceChildren(...(fila === 'retete' ? retete() : fila === 'cc' ? claudeCode() : cronologie())); foaie.scrollTop = sus; }
  vie = { fila: () => fila, curand: () => { clearTimeout(ceas); ceas = setTimeout(async () => { if (!foaie.open || vie?.curand !== curand) return; if (editata || invat || pornita) return; if (corp.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return; await cere('stare'); deseneaza(); }, 700); } };
  const curand = vie.curand;
  await cere('stare'); if (!d) return void corp.replaceChildren(nota(stare.textContent || T('n.veche')));
  deseneaza(); if (fila === 'cronologie') await incarcaCronologia();
}

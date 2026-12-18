// Căutarea „Caută în Jarvis…” (Ctrl+K sau butonul Caută), turul de început și rândul „Ce urmează” de pe Acasă.
// Căutarea găsește agenți, ce poate face Jarvis și setări, după nume și după cuvintele de zi cu zi din tabelul de texte („cauta.s.<id>”).
// Dacă nu găsește nimic, cererea merge la Jarvis, în conversație.
import { t as T, tn } from './i18n.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
// replaceChildren scrie „null” pentru golurile lăsate de condiții: le scoatem înainte.
const pune = (el, ...copii) => el.replaceChildren(...copii.flat(Infinity).filter((x) => x != null && x !== false));
const simplu = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const GRUPE = ['agenti', 'functii', 'setari', 'locuri'];

/** Cât se potrivește o țintă cu ce s-a scris: 0 = deloc. Contează titlul, apoi cuvintele-sinonim, apoi descrierea. */
export function potrivire(intrebare, tinta) {
  const q = simplu(intrebare); if (!q) return 0;
  const cuv = q.split(' ').filter((w) => w.length > 1), titlu = simplu(tinta.titlu), sin = simplu(tinta.cuvinte ?? ''), desc = simplu(tinta.descriere ?? '');
  if (!cuv.length) return 0;
  let s = titlu === q ? 100 : titlu.startsWith(q) ? 60 : titlu.includes(q) ? 40 : 0;
  // O frază întreagă din sinonime („pun un memento”) bate cuvintele răzlețe.
  for (const f of (tinta.cuvinte ?? '').split(',').map(simplu).filter(Boolean)) if (q.includes(f) || (f.length > 3 && f.includes(q))) s = Math.max(s, 50 + Math.min(f.length, 20));
  const toate = cuv.filter((w) => (titlu + ' ' + sin + ' ' + desc).split(' ').some((x) => x.startsWith(w.slice(0, Math.max(3, w.length - 2)))));
  if (toate.length) s = Math.max(s, Math.round((toate.length / cuv.length) * 30));
  return s;
}

/** Căutarea. `tinte()`: [{ grup, titlu, descriere, cuvinte, fa }]; `intreaba(text)`: trimite întrebarea lui Jarvis. */
export function creeazaCautare({ tinte, intreaba }) {
  let fereastra = null, inapoi = null;
  function deschide() {
    if (fereastra?.open) return fereastra.querySelector('input').focus();
    inapoi = document.activeElement;
    const camp = h('input', { type: 'search', className: 'cauta-camp', placeholder: T('cauta.ph'), 'aria-label': T('cauta.eticheta'), autocomplete: 'off', spellcheck: false });
    const lista = h('div', { className: 'cauta-rez', role: 'listbox', 'aria-label': T('cauta.eticheta') });
    // Clic pe fundal închide; din tastatură închide Esc (și butonul „Închide”).
    fereastra = h('dialog', { className: 'cauta', 'aria-label': T('cauta.eticheta'), role: 'dialog', tabIndex: -1, onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); inchide(); } } }, h('div', { className: 'cauta-sus' }, camp, h('button', { type: 'button', className: 'buton', textContent: T('s.inchide'), 'aria-label': T('cauta.inchide'), onclick: () => inchide() })), lista);
    document.body.append(fereastra);
    let rezultate = [], ales = 0;
    const aplica = (r) => { inchide(); r.fa(); };
    async function umple() {
      const q = camp.value, toate = await tinte();
      rezultate = q.trim() ? toate.map((x) => ({ ...x, s: potrivire(q, x) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 12) : [];
      ales = 0;
      const grupe = GRUPE.map((g) => [g, rezultate.filter((r) => r.grup === g)]).filter(([, l]) => l.length);
      rezultate = grupe.flatMap(([, l]) => l);
      pune(lista, 
        ...grupe.map(([g, l]) => h('section', {}, h('h3', { textContent: T('cauta.g.' + g) }), l.map((r) => h('button', { type: 'button', className: 'cauta-r', role: 'option', onclick: () => aplica(r) }, h('b', { textContent: r.titlu }), r.descriere ? h('span', { textContent: r.descriere }) : null)))),
        q.trim() && !rezultate.length ? h('p', { className: 'nota', textContent: T('cauta.nimic') }) : null,
        q.trim() ? h('button', { type: 'button', className: 'cauta-r cauta-intreaba', onclick: () => { inchide(); intreaba(q.trim()); } }, h('b', { textContent: T('cauta.intreaba', q.trim()) })) : null);
      marcheaza();
    }
    const butoane = () => [...lista.querySelectorAll('.cauta-r')];
    const marcheaza = () => butoane().forEach((b, i) => b.setAttribute('aria-selected', String(i === ales)));
    camp.addEventListener('input', umple);
    camp.addEventListener('keydown', (e) => {
      const b = butoane();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (b.length) { ales = (ales + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; marcheaza(); b[ales].scrollIntoView({ block: 'nearest' }); } }
      else if (e.key === 'Enter') { e.preventDefault(); b[ales]?.click(); }
    });
    fereastra.addEventListener('close', () => { fereastra.remove(); fereastra = null; inapoi?.focus?.({ preventScroll: true }); });
    fereastra.addEventListener('click', (e) => { if (e.target === fereastra) inchide(); });
    // Același lucru de la tastatură: Esc închide fereastra și întoarce focusul de unde a plecat (QA: clicul pe fundal nu era singura cale).
    fereastra.addEventListener('cancel', (e) => { e.preventDefault(); inchide(); });
    fereastra.showModal(); camp.focus();
  }
  const inchide = () => fereastra?.close();
  addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); deschide(); } });
  return { deschide, inchide };
}

/* ---------- Turul de început ---------- */
const TUR = 'jarvis-tur-vazut';
/** Turul scurt, o singură dată pe acest ecran. Ultimul pas întreabă „Ce vrei să facă Jarvis pentru tine?” și propune agenți. `propuneri()`: [{ titlu, fa }]. */
export function turul({ fortat = false, propuneri = async () => [], laFinal = () => {} } = {}) {
  try { if (!fortat && localStorage.getItem(TUR)) return; } catch {}
  const pasi = ['tur.pa', 'tur.pb', 'tur.pc', 'tur.pd'];
  let i = 0;
  const corp = h('div', { className: 'tur-corp' });
  const d = h('dialog', { className: 'tur', 'aria-labelledby': 'tur-titlu' }, h('h2', { id: 'tur-titlu', textContent: T('tur.titlu') }), corp);
  const gata = () => { try { localStorage.setItem(TUR, '1'); } catch {} d.close(); };
  d.addEventListener('close', () => { d.remove(); laFinal(); });
  async function arata() {
    if (i < pasi.length) {
      pune(corp, h('p', { textContent: T(pasi[i]) }), h('p', { className: 'nota', textContent: `${i + 1} / ${pasi.length + 1}` }),
        h('div', { className: 'butoane' }, h('button', { type: 'button', className: 'buton plin', textContent: T('tur.urmator'), onclick: () => { i++; arata(); } }), h('button', { type: 'button', className: 'buton', textContent: T('tur.sari'), onclick: gata })));
      corp.querySelector('.plin').focus(); return;
    }
    // Ultimul pas: ce vrea omul. Sugestiile vin din ce folosește deja (conversații, fișiere), plus câteva fraze de încercat.
    const p = await propuneri().catch(() => []);
    pune(corp, h('p', { textContent: T('tur.ce') }),
      p.length ? h('div', { className: 'tur-propuneri' }, h('p', { className: 'nota', textContent: T('cat.propus') }), p.map((x) => h('div', { className: 'tur-rand' }, h('span', { textContent: x.titlu }), h('button', { type: 'button', className: 'buton plin', textContent: T('g.da'), onclick: async (e) => { e.target.disabled = true; await x.fa(); e.target.closest('.tur-rand').remove(); } }), h('button', { type: 'button', className: 'buton', textContent: T('g.nu'), onclick: (e) => e.target.closest('.tur-rand').remove() })))) : null,
      h('div', { className: 'butoane' }, h('button', { type: 'button', className: 'buton plin', textContent: T('tur.gata'), onclick: gata })));
    corp.querySelector('.plin').focus();
  }
  document.body.append(d); d.showModal(); arata();
}

/* ---------- Acasă: „Ce urmează” și sugestiile ---------- */
/** `numara()`: { acorduri, lucrari }; `programate()`: următoarele lucruri din calendar [{ descriere, la }]; `puneText(t)`; `laActivitate()`; `gol()`: conversația e goală. */
export function creeazaUrmeaza({ numara, programate, puneText, laActivitate, gol }) {
  const loc = $('#urmeaza');
  let lista = [], ceas = null;
  const cand = (la) => { const d = new Date(la), azi = new Date().toDateString() === d.toDateString(); return (azi ? T('azi') : d.toLocaleDateString(document.documentElement.lang || 'ro', { weekday: 'short', day: 'numeric' })) + ', ' + d.toLocaleTimeString(document.documentElement.lang || 'ro', { hour: '2-digit', minute: '2-digit' }); };
  function deseneaza() {
    if (!loc) return;
    const n = numara(), randuri = [];
    if (n.acorduri) randuri.push(h('button', { type: 'button', className: 'urm-rand urgent', onclick: laActivitate }, tn(n.acorduri, 'urm.acorduri')));
    for (const x of lista.slice(0, 3 - randuri.length)) randuri.push(h('button', { type: 'button', className: 'urm-rand', onclick: laActivitate }, h('span', { className: 'urm-cand', textContent: cand(x.la) }), ' ', x.descriere));
    const sugestii = gol() ? ['urm.ex.a', 'urm.ex.b', 'urm.ex.c', 'urm.ex.d'].map((k) => h('button', { type: 'button', className: 'sugestie', textContent: T(k), onclick: () => puneText(T(k)) })) : [];
    pune(loc, randuri.length ? h('div', { className: 'urm' }, h('h2', { textContent: T('urm.titlu') }), randuri) : null, sugestii.length ? h('div', { className: 'sugestii', 'aria-label': T('urm.sugestii') }, sugestii) : null);
    loc.hidden = !randuri.length && !sugestii.length;
  }
  async function incarca() { try { lista = await programate(); } catch { lista = []; } deseneaza(); }
  return {
    deseneaza, incarca,
    eveniment(e) { if (['acord', 'acord-inchis', 'gata', 'eroare', 'cerere'].includes(e.tip)) deseneaza(); if (e.tip === 'atelier' || e.tip === 'gata') { clearTimeout(ceas); ceas = setTimeout(incarca, 800); } },
  };
}

// Studio, în foaia din dreapta: randările și exporturile, previzualizarea cu „Aprob” și observații pe timecod, spațiul pe discuri și modul filmare.
// Aceeași pagină pe calculator și pe telefon; datele le face calculatorul (media-server.mjs). app.mjs cheamă porneste() o dată, eveniment(e) pentru ce vine de la calculator și laLimba().
import { cuFereastra, scrieCalea } from './alege-cale.mjs';
import { limbaAscultare, loc, t, tn } from './i18n.mjs';
import './texte-media.mjs';

let o = { pePC: true, leg: () => null, local: null }, S = null, fila = 'randari', vazut = null, ceasReincarcare = null;
const $ = (s) => document.querySelector(s), GB = 1073741824, MB = 1048576;
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role' || k === 'for') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
const nota = (text, clasa = 'nota') => h('p', { className: clasa, textContent: text });
const buton = (text, onclick, clasa = 'buton mic') => h('button', { type: 'button', className: clasa, textContent: text, onclick });

/* ---------- Cifre pe înțeles ---------- */
const nr = (n, zecimale = 1) => n.toLocaleString(loc(), { maximumFractionDigits: zecimale });
/** „1,2 GB”, „340 MB”, „3,6 TB”. */
export const marime = (oct) => (oct >= 1024 * GB ? nr(oct / 1024 / GB) + ' TB' : oct >= GB ? nr(oct / GB, oct >= 100 * GB ? 0 : 1) + ' GB' : oct >= MB ? Math.round(oct / MB) + ' MB' : Math.max(1, Math.round(oct / 1024)) + ' KB');
/** „3:24”, „1:02:05”. */
export const durata = (s) => { s = Math.round(s); const ore = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (ore ? ore + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s % 60).padStart(2, '0'); };
/** Timecodul clipului la secunda dată: „00:01:23:12” (cu cadre, dacă se știe cadența). La fel ca pe calculator (previzualizare.mjs). */
export function timecod(sec, fps = 0) {
  sec = Math.max(0, Number(sec) || 0); const f = Math.round(fps), cadre = f ? Math.floor(sec * f + 1e-6) : 0, s = f ? Math.floor(cadre / f) : Math.floor(sec), doua = (n) => String(n).padStart(2, '0');
  return `${doua(Math.floor(s / 3600))}:${doua(Math.floor((s % 3600) / 60))}:${doua(s % 60)}` + (f ? ':' + doua(cadre % f) : '');
}
const cand = (ms) => { const d = new Date(ms), azi = d.toDateString() === new Date().toDateString(); return (azi ? '' : d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ') + d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }); };
const ziLunga = (ms) => new Date(ms).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
const ora = (ms) => new Date(ms).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
const numeDosar = (cale) => String(cale ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';

/* ---------- Legătura cu calculatorul ---------- */
/** O cerere a Studioului: pe calculator direct, pe telefon prin releu. */
const cere = (ce, date = {}) => (o.pePC ? o.local('/api/media', { ce, date }) : o.leg().mici('media', { ce, date }));
/** O bucată din previzualizare, ca Blob. Pe telefon vine prin releu, în părți care se lipesc aici. */
async function bucata(id, seg) {
  if (o.pePC) { const r = await fetch('/api/media/segment', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify({ id, seg }) }); if (!r.ok) throw new Error(t('md.p.e.bucata')); return r.blob(); }
  const parti = []; let din = 0;
  for await (const e of o.leg().flux({ tip: 'media', ce: 'segment', date: { id, seg } })) { if (e.tip === 'eroare') throw new Error(e.mesaj); if (e.tip === 'media-bucata' && e.seg === seg) { parti[e.parte] = Uint8Array.from(atob(e.date), (c) => c.charCodeAt(0)); din = e.din; if (parti.filter(Boolean).length === din) break; } }
  if (!din || parti.filter(Boolean).length !== din) throw new Error(t('md.p.e.bucata'));
  return new Blob(parti, { type: 'video/mp4' });
}

/* ---------- Foaia ---------- */
const FILE = ['randari', 'previz', 'disc', 'filmare'];
let corp = null, stare = null, player = null;
const spune = (text, rau = false) => { if (stare) { stare.textContent = text ?? ''; stare.classList.toggle('alarma', !!rau); } };
const incearca = async (f) => { try { spune(''); const r = await f(); if (r?.tip === 'media' && r.randari) S = r; else if (r?.previz && S) S.previz = r.previz; deseneaza(); return r; } catch (e) { spune(e.message, true); return null; } };
async function incarca() { try { S = await cere('stare'); deseneaza(); } catch (e) { if (corp && !S) corp.replaceChildren(nota(e.message)); } }

/** Deschide Studioul, la fila cerută. */
export function deschide(care) {
  if (FILE.includes(care)) fila = care;
  const foaie = $('#sertar'); inchidePlayer();
  stare = h('p', { className: 'nota md-stare', role: 'status' }); corp = h('div', { className: 'md-corp' }, nota(t('s.incarca')));
  const file = h('div', { className: 'md-file', role: 'tablist', 'aria-label': t('md.titlu') }, FILE.map((f) => h('button', { type: 'button', role: 'tab', id: 'md-fila-' + f, 'aria-selected': String(f === fila), textContent: t('md.fila.' + f), onclick: () => { fila = f; inchidePlayer(); vazut = null; for (const b of file.children) b.setAttribute('aria-selected', String(b.id === 'md-fila-' + f)); deseneaza(); } })));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: t('md.titlu') }), buton(t('s.inchide'), () => foaie.close(), 'buton')), file, stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  foaie.addEventListener('close', inchidePlayer, { once: true });
  if (S) deseneaza(); incarca();
}
const deschis = () => !!corp?.isConnected && $('#sertar')?.open;
function deseneaza() {
  if (!deschis() || !S) return;
  if (player && fila === 'previz') return player.aduLaZi(S.previz.find((p) => p.id === player.id));
  const sus = $('#sertar').scrollTop;
  corp.replaceChildren(...({ randari: filaRandari, previz: filaPreviz, disc: filaDisc, filmare: filaFilmare })[fila]().flat(Infinity).filter(Boolean));
  $('#sertar').scrollTop = sus;
}
const pune = (schimbare) => incearca(() => cere('setari', { pune: schimbare }));
const comutator = (eticheta, v, laSchimbare, lamurire) => h('label', { className: 'md-rand' }, h('span', {}, eticheta, lamurire ? h('small', { textContent: lamurire }) : null), h('input', { type: 'checkbox', className: 'comutator', checked: !!v, onchange: (e) => laSchimbare(e.target.checked) }));
const camp = (eticheta, valoare, laSchimbare, p = {}) => h('label', { className: 'md-rand' }, h('span', { textContent: eticheta }), h('input', { value: valoare ?? '', onchange: (e) => laSchimbare(e.target.value.trim()), ...p }));
const doarPC = () => (o.pePC ? null : nota(t('md.doarpc')));

/* ---------- Randări ---------- */
const STARE_RANDARE = { lucru: 'md.r.lucru', gata: 'md.r.gata', esuat: 'md.r.esuat', blocat: 'md.r.blocat', anulat: 'md.r.anulat' };
function randRandare(r) {
  const amanunte = [t(STARE_RANDARE[r.stare] ?? 'md.r.lucru'), r.marime ? marime(r.marime) : null, r.stare === 'lucru' && r.viteza ? t('md.r.viteza', marime(r.viteza)) : null, r.durata ? durata(r.durata) : null, r.w ? `${r.w}×${r.h}` : null,
    r.stare === 'esuat' ? t(r.motiv === 'gol' ? 'md.r.motiv.gol' : 'md.r.motiv.neterminat') : null, r.stare === 'blocat' ? tn(r.minute ?? 0, 'md.r.minute') : null, r.sfarsit ? cand(r.sfarsit) : t('md.r.dela', cand(r.inceput))].filter(Boolean).join(' · ');
  return h('li', { className: 'md-' + r.stare }, h('b', { textContent: r.nume }), h('p', { className: 'stadiu', textContent: amanunte }), r.dosar ? nota(r.dosar) : null,
    r.stare === 'gata' && S.ffmpeg && /\.(mp4|mov|mxf|mkv|avi|webm)$/i.test(r.nume) ? h('div', { className: 'butoane' }, buton(t('md.r.previz'), async () => { if (await incearca(() => cere('previz-fa', { randare: r.id, anunta: false }))) { fila = 'previz'; deschide('previz'); } }, 'intreaba')) : null);
}
function filaRandari() {
  const R = S.randari, f = S.setari.randari;
  return [
    R.foldere.length ? nota(R.programe.length ? t('md.r.programe', R.programe.join(', ')) : t('md.r.nimic.deschis')) : nota(o.pePC ? t('md.r.farafoldere') : t('md.r.farafoldere.tel')),
    R.lista.length ? h('ul', { className: 'md-lista' }, R.lista.map(randRandare)) : R.foldere.length ? nota(t('md.r.gol')) : null,
    h('h3', { textContent: t('md.r.foldere') }), nota(t('md.r.foldere.nota')),
    o.pePC ? [f.foldere.length ? h('ul', { className: 'md-lista' }, f.foldere.map((d) => h('li', {}, h('b', { textContent: d.nume || numeDosar(d.cale) }), nota(d.cale), h('div', { className: 'butoane' }, buton(t('md.scoate'), () => pune({ randari: { foldere: f.foldere.filter((x) => x.cale !== d.cale) } }), 'intreaba'))))) : null,
      h('div', { className: 'butoane' }, buton(t('md.r.adauga'), () => incearca(cuFereastra(spune, () => cere('folder-alege'))))), o.pePC ? scrieCalea({ laFolosire: (c) => incearca(() => cere('folder-alege', { cale: c })) }) : null,
      comutator(t('md.r.pornit'), f.pornit, (v) => pune({ randari: { pornit: v } })),
      comutator(t('md.r.intreaba'), f.intreaba, (v) => pune({ randari: { intreaba: v } }), t('md.r.intreaba.nota')),
      camp(t('md.r.stabil'), f.stabilSec, (v) => pune({ randari: { stabilSec: Number(v) } }), { type: 'number', min: 5, max: 600, inputMode: 'numeric' }),
      camp(t('md.r.blocatmin'), f.blocatMin, (v) => pune({ randari: { blocatMin: Number(v) } }), { type: 'number', min: 2, max: 240, inputMode: 'numeric' })]
      : [R.foldere.length ? h('ul', { className: 'md-lista' }, R.foldere.map((d, i) => h('li', {}, h('b', { textContent: d.nume || t('md.r.folder.nr', i + 1) })))) : null, doarPC()],
  ];
}

/* ---------- Previzualizări ---------- */
function randPreviz(p) {
  const st = p.stare === 'lucru' ? t('md.p.lucru', p.progres ?? 0) : p.stare === 'esuat' ? t('md.p.esuat', p.eroare === 'oprit' ? t('md.p.oprit') : p.eroare ?? '') : [durata(p.durata), p.octeti ? marime(p.octeti) : null, p.inaltime ? p.inaltime + 'p' : null, tn(p.segmente.length, 'md.p.bucati')].filter(Boolean).join(' · ');
  return h('li', { className: 'md-' + p.stare }, h('b', { textContent: p.nume }), h('p', { className: 'stadiu', textContent: st }),
    p.stare === 'lucru' ? h('progress', { max: 100, value: p.progres ?? 0, 'aria-label': t('md.p.lucru', p.progres ?? 0) }) : null,
    p.stare === 'gata' ? nota([p.aprobat ? t('md.p.aprobat', cand(Date.parse(p.aprobat))) : t('md.p.neaprobat'), p.note.length ? tn(p.note.length, 'md.p.note') : null, cand(Date.parse(p.facut))].filter(Boolean).join(' · ')) : null,
    h('div', { className: 'butoane' }, p.stare === 'gata' ? buton(t('md.p.deschide'), () => deschidePlayer(p), 'intreaba') : null, p.stare !== 'lucru' ? buton(t('md.sterge'), (e) => { if (e.currentTarget.dataset.sigur !== '1') { e.currentTarget.dataset.sigur = '1'; e.currentTarget.textContent = t('md.p.sterge.sigur'); return; } incearca(() => cere('previz-sterge', { id: p.id })); }, 'intreaba') : null));
}
function filaPreviz() {
  const f = S.setari.previz, areExport = S.randari.lista.some((r) => r.stare === 'gata');
  const fa = (date) => incearca(() => cere('previz-fa', { ...date, anunta: false }));
  return [
    S.ffmpeg ? nota(t('md.p.nota')) : nota(t('md.p.faraffmpeg'), 'nota alarma'),
    S.ffmpeg ? h('div', { className: 'butoane' }, areExport ? buton(t('md.p.ultimul'), () => fa({})) : null, o.pePC ? buton(t('md.p.alege'), async () => { const r = await incearca(cuFereastra(spune, () => cere('clip-alege'))); if (r?.fisier) fa({ sursa: r.fisier }); }) : null) : null,
    S.ffmpeg && o.pePC ? scrieCalea({ fel: 'fisier', laFolosire: (c) => fa({ sursa: c }) }) : null,
    S.previz.length ? h('ul', { className: 'md-lista' }, S.previz.map(randPreviz)) : nota(t('md.p.gol')),
    o.pePC ? [h('h3', { textContent: t('md.p.setari') }),
      comutator(t('md.p.lan'), f.lan, (v) => pune({ previz: { lan: v } }), t('md.p.lan.nota')),
      // Rețeaua nu are adrese private: legătura rămâne oprită până la al doilea acord, dat cu avertizarea în față.
      S.retea?.are && !S.retea.privata ? [nota(t(f.lan && f.lanNeprivat ? 'md.p.lan.neprivat.pornit' : 'md.p.lan.neprivat'), 'nota alarma'), f.lan ? comutator(t('md.p.lan.oricum'), f.lanNeprivat, (v) => pune({ previz: { lanNeprivat: v } }), t('md.p.lan.oricum.nota')) : null] : null,
      comutator(t('md.p.notejarvis'), f.note === 'jarvis', (v) => pune({ previz: { note: v ? 'jarvis' : 'langa' } }), t('md.p.notejarvis.nota'))] : null,
  ];
}
function inchidePlayer() { player?.inchide(); player = null; }
/** Playerul: bucățile se aduc pe rând și se leagă una de alta; timpul arătat e al clipului întreg. */
function deschidePlayer(p0) {
  inchidePlayer(); let p = p0, seg = 0, pornitDeOm = false, tcNota = null, rec = null;
  const adrese = new Map(), cereri = new Map(), video = h('video', { controls: true, playsInline: true, preload: 'auto', className: 'md-video' });
  const ceas = h('p', { className: 'md-timecod', role: 'timer' }), cursor = h('input', { type: 'range', min: 0, max: Math.max(1, Math.floor(p.durata)), step: 1, value: 0, className: 'md-cursor', 'aria-label': t('md.pl.cursor') });
  const acum = () => Math.min(p.durata, (p.segmente[seg]?.de ?? 0) + (video.currentTime || 0));
  const adu = (n) => { if (!cereri.has(n)) cereri.set(n, bucata(p.id, n).then((b) => { const u = URL.createObjectURL(b); adrese.set(n, u); return u; }, (e) => { cereri.delete(n); throw e; })); return cereri.get(n); };
  async function arata(n, la = 0, canta = false) {
    n = Math.max(0, Math.min(p.segmente.length - 1, n)); seg = n; spune(adrese.has(n) ? '' : t('md.pl.aduc', n + 1, p.segmente.length));
    try { const u = await adu(n); if (seg !== n || !player) return; video.src = u; video.currentTime = la; spune(''); if (canta) video.play().catch(() => {}); if (n + 1 < p.segmente.length) adu(n + 1).catch(() => {}); } catch (e) { spune(e.message, true); }
  }
  const sari = (sec, canta = !video.paused) => { let n = p.segmente.findIndex((s) => sec < s.de + s.dur); if (n < 0) n = p.segmente.length - 1; if (n === seg && video.src) { video.currentTime = sec - p.segmente[n].de; return; } arata(n, Math.max(0, sec - p.segmente[n].de), canta); };
  const scrieCeas = () => { ceas.textContent = `${timecod(acum(), p.fps)} / ${p.tcDurata}`; if (document.activeElement !== cursor) cursor.value = Math.floor(acum()); };
  // Telecomanda (Teren): pe calculator, playerul își spune starea, ca telefonul să-l poată porni, opri și muta.
  let spusLa = 0; const spuneTc = (acum0 = false) => { if (!o.pePC || (!acum0 && Date.now() - spusLa < 3000)) return; spusLa = Date.now(); o.local('/api/teren', { ce: 'tc-stare', date: { id: p.id, nume: p.nume, sec: acum(), durata: p.durata, canta: !video.paused, timecod: timecod(acum(), p.fps) } }).catch(() => {}); };
  video.ontimeupdate = () => { scrieCeas(); spuneTc(); }; video.onplay = () => { pornitDeOm = true; spuneTc(true); }; video.onpause = () => spuneTc(true); video.onseeked = () => spuneTc(true);
  const ceasTc = o.pePC ? setInterval(() => spuneTc(true), 45_000) : null; // și pe pauză, ca telefonul să știe că previzualizarea e tot deschisă
  video.onended = () => { if (seg + 1 < p.segmente.length) arata(seg + 1, 0, pornitDeOm); };
  cursor.oninput = () => sari(Number(cursor.value));

  // Observația: timecodul e cel de la care omul a început să scrie sau să dicteze; clipul se oprește cât scrie.
  const text = h('textarea', { rows: 2, className: 'md-text', placeholder: t('md.pl.nota.ph'), 'aria-label': t('md.pl.nota'), maxLength: 2000 }), semn = h('span', { className: 'md-semn' });
  const prinde = () => { if (tcNota == null) { tcNota = acum(); video.pause(); } semn.textContent = t('md.pl.la', timecod(tcNota, p.fps)); };
  const lasa = () => { tcNota = null; semn.textContent = ''; };
  text.onfocus = prinde; text.oninput = () => { if (text.value.trim()) prinde(); else lasa(); };
  const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  const dicteaza = Rec ? buton(t('md.pl.dicteaza'), () => {
    if (rec) return rec.stop();
    prinde(); const baza = text.value.trim() ? text.value.trim() + ' ' : ''; rec = new Rec(); rec.lang = limbaAscultare(); rec.interimResults = true; rec.continuous = true;
    rec.onresult = (e) => { text.value = baza + [...e.results].map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); };
    rec.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') spune(t('md.pl.dictare.e'), true); };
    rec.onend = () => { rec = null; dicteaza.textContent = t('md.pl.dicteaza'); dicteaza.setAttribute('aria-pressed', 'false'); if (!text.value.trim()) lasa(); };
    try { rec.start(); dicteaza.textContent = t('md.pl.dicteaza.stop'); dicteaza.setAttribute('aria-pressed', 'true'); } catch { rec = null; spune(t('md.pl.dictare.e'), true); }
  }) : null;
  const trimite = buton(t('md.pl.adauga'), async () => {
    const tx = text.value.trim(); if (!tx) return text.focus();
    rec?.stop(); trimite.disabled = true;
    const r = await incearca(() => cere('previz-nota', { id: p.id, tc: tcNota ?? acum(), text: tx })); trimite.disabled = false;
    if (r) { text.value = ''; lasa(); spune(t('md.pl.notat')); }
  });
  const aprob = buton(t('md.pl.aprob'), async () => { aprob.disabled = true; if (await incearca(() => cere('previz-aproba', { id: p.id }))) spune(t('md.pl.aprobat.gata')); aprob.disabled = false; }, 'buton plin');
  const note = h('ul', { className: 'md-lista md-note' }), sub = h('div', { className: 'md-sub' }), legatura = h('p', { className: 'nota' });
  function aduLaZi(nou) {
    if (!nou) { inchidePlayer(); return deseneaza(); } p = nou;
    note.replaceChildren(...(p.note.length ? p.note.map((n) => h('li', {}, h('div', { className: 'butoane' }, buton(n.timecod, () => sari(n.tc, false), 'intreaba'), h('small', { className: 'nota', textContent: t(n.dePe === 'telefon' ? 'md.pl.depe.tel' : 'md.pl.depe.pc') + ' · ' + cand(Date.parse(n.la)) })), h('p', { textContent: n.text }))) : [h('li', {}, nota(t('md.pl.note.gol')))]));
    aprob.hidden = !!p.aprobat;
    sub.replaceChildren(...[p.aprobat ? nota(t('md.p.aprobat', cand(Date.parse(p.aprobat))), 'stadiu') : null, p.fisierNote ? nota(t('md.pl.fisier', p.fisierNote)) : p.areNote ? nota(t('md.pl.fisier.tel')) : nota(t('md.pl.fisier.viitor'))].filter(Boolean));
  }
  const lan = S.lan ? buton(t('md.pl.lan'), async () => { const r = await incearca(() => cere('previz-link', { id: p.id })); legatura.replaceChildren(...(r?.link ? [...(S.retea?.privata === false ? [h('strong', { className: 'md-atentie', textContent: t('md.pl.lan.atentie') + ' ' })] : []), t('md.pl.lan.nota') + ' ', h('a', { href: r.link, target: '_blank', rel: 'noopener noreferrer', textContent: r.link })] : [t('md.pl.lan.fara')])); }, 'intreaba') : null;
  corp.replaceChildren(h('div', { className: 'butoane' }, buton(t('md.pl.inapoi'), () => { inchidePlayer(); deseneaza(); }, 'intreaba')), h('h3', { textContent: p.nume }), video, ceas, cursor,
    h('div', { className: 'md-forma' }, text, h('div', { className: 'butoane' }, semn, dicteaza, trimite, aprob)), sub, h('h3', { textContent: t('md.pl.note') }), note, lan ? h('div', { className: 'butoane' }, lan) : null, legatura);
  const comanda = (c) => { if (c.id && c.id !== p.id) return; if (c.fel === 'canta') { pornitDeOm = true; video.play().catch(() => {}); } else if (c.fel === 'pauza') video.pause(); else if (c.fel === 'sari') sari(Math.max(0, Math.min(p.durata, Number(c.sec) || 0))); else if (c.fel === 'inapoi' || c.fel === 'inainte') sari(Math.max(0, Math.min(p.durata, acum() + (c.fel === 'inapoi' ? -5 : 5)))); };
  player = { id: p.id, aduLaZi, comanda, inchide() { clearInterval(ceasTc); if (o.pePC) o.local('/api/teren', { ce: 'tc-stare', date: {} }).catch(() => {}); rec?.abort?.(); video.pause(); video.removeAttribute('src'); video.load?.(); for (const u of adrese.values()) URL.revokeObjectURL(u); adrese.clear(); } };
  aduLaZi(p); scrieCeas(); arata(0); spuneTc(true); $('#sertar').scrollTop = 0;
}

/* ---------- Spațiu ---------- */
const NIVEL = { ok: 'md.d.ok', atentie: 'md.d.atentie', critic: 'md.d.critic' };
function filaDisc() {
  const D = S.disc, f = S.setari.disc, pr = D.propuneri ?? {}, principal = D.discuri.find((d) => d.disc === D.principal);
  const luna = (ms) => new Date(ms).toLocaleDateString(loc(), { month: 'long', year: 'numeric' });
  return [
    D.discuri.length ? h('ul', { className: 'md-lista' }, D.discuri.map((d) => h('li', { className: 'md-' + d.nivel }, h('b', { textContent: d.disc + (d.disc === D.principal ? ' · ' + t('md.d.principal') : '') }),
      h('progress', { max: d.total, value: d.total - d.liber, 'aria-label': t('md.d.liber', marime(d.liber), marime(d.total)) }),
      h('p', { className: d.nivel === 'ok' ? 'nota' : 'nota alarma', textContent: [t('md.d.liber', marime(d.liber), marime(d.total)), t(NIVEL[d.nivel] ?? 'md.d.ok', marime(d.prag))].join(' · ') }),
      d.disc === D.principal ? h('p', { className: 'stadiu', textContent: t('md.d.ore', nr(d.ore), D.bitrate) }) : null))) : nota(t('md.d.gol')),
    h('h3', { textContent: t('md.d.muta') }), nota(t('md.d.muta.nota', f.luni)),
    h('div', { className: 'butoane' }, buton(pr.inLucru ? t('md.d.cauta.lucru') : t('md.d.cauta', D.principal), () => incearca(() => cere('disc-cauta', { disc: D.principal })), 'buton mic'), pr.inLucru ? h('progress', { 'aria-label': t('md.d.cauta.lucru') }) : null),
    pr.la ? nota(t(pr.partial ? 'md.d.cautat.partial' : 'md.d.cautat', pr.disc ?? '', cand(pr.la))) : null,
    pr.propuneri?.length ? h('ul', { className: 'md-lista' }, pr.propuneri.map((x) => h('li', {}, h('b', { textContent: x.cale }), h('p', { className: 'stadiu', textContent: [marime(x.octeti), tn(x.fisiere, 'md.d.fisiere'), t('md.d.neatins', luna(x.recent))].join(' · ') })))) : pr.la && !pr.inLucru ? nota(t('md.d.nimic')) : null,
    h('h3', { textContent: t('md.d.setari') }),
    o.pePC ? [comutator(t('md.d.pornit'), f.pornit, (v) => pune({ disc: { pornit: v } })),
      camp(t('md.d.procent'), f.pragProcent, (v) => pune({ disc: { pragProcent: Number(v) } }), { type: 'number', min: 1, max: 50, inputMode: 'numeric' }),
      principal ? camp(t('md.d.praggb', principal.disc), f.praguri[principal.disc] ?? '', (v) => pune({ disc: { praguri: { ...f.praguri, [principal.disc]: v === '' ? null : Number(v) } } }), { type: 'number', min: 1, inputMode: 'numeric', placeholder: String(Math.round(principal.prag / GB)) }) : null,
      camp(t('md.d.bitrate'), f.bitrate, (v) => pune({ disc: { bitrate: Number(v) } }), { type: 'number', min: 1, max: 2000, inputMode: 'numeric' }),
      camp(t('md.d.principal.care'), f.principal, (v) => pune({ disc: { principal: v } }), { placeholder: D.principal, maxLength: 3 }),
      camp(t('md.d.luni'), f.luni, (v) => pune({ disc: { luni: Number(v) } }), { type: 'number', min: 1, max: 60, inputMode: 'numeric' })] : doarPC(),
  ];
}

/* ---------- Filmare ---------- */
function filaFilmare() {
  const F = S.filmare, u = F.urmatoarea, f = S.setari.filmare;
  const candFilm = (e) => ziLunga(e.de) + ', ' + (e.ziIntreaga ? t('md.f.toatazi') : `${ora(e.de)}–${ora(e.pana)}`);
  const lista = () => { let grup = null; const r = []; F.lista.forEach((x, i) => {
    if (x.startsWith('#')) { grup = h('ul', { className: 'md-bife' }); r.push(h('h4', { textContent: x.replace(/^#+\s*/, '') }), grup); return; }
    if (!grup) { grup = h('ul', { className: 'md-bife' }); r.push(grup); }
    const id = 'md-bifa-' + i; grup.append(h('li', { className: 'md-bifa' }, h('input', { type: 'checkbox', id, checked: !!u?.bife.includes(i), disabled: !u, onchange: (e) => { const v = e.target.checked; cere('filmare-bifa', { cheie: u.cheie, i, v }).then((x) => { u.bife = x.bife; numar.textContent = cate(); }, (x) => { e.target.checked = !v; spune(x.message, true); }); } }), h('label', { for: id, textContent: x })));
  }); return r; };
  const lucruri = F.lista.filter((x) => !x.startsWith('#')).length, cate = () => t('md.f.bifate', u?.bife.length ?? 0, lucruri), numar = nota(cate());
  const editor = h('textarea', { rows: 12, className: 'md-text', value: F.lista.join('\n'), 'aria-label': t('md.f.lista.schimba') });
  return [
    !F.areCalendar ? nota(t('md.f.faracalendar')) : F.eroare ? nota(t('md.f.calendar.e'), 'nota alarma') : null,
    u ? [h('h3', { textContent: u.titlu }), h('p', { className: 'stadiu', textContent: (u.inCurs ? t('md.f.incurs') + ' · ' : '') + candFilm(u) }), u.loc ? nota(u.loc) : null,
      u.vreme ? [h('p', { textContent: u.vreme.text }), h('p', { textContent: u.vreme.filmare }), u.vreme.soare ? nota(t('md.f.soare', u.vreme.soare.rasarit, u.vreme.soare.apus)) : null, nota(t('md.f.vreme.la', cand(u.vreme.la)))] : nota(t('md.f.vreme.fara')),
      h('div', { className: 'butoane' }, buton(t('md.f.vreme.acum'), () => incearca(() => cere('filmare-vreme')), 'intreaba')),
      nota(F.pornit ? t('md.f.mesaje', cand(u.momente.seara), cand(u.momente.dimineata)) : t('md.f.oprit')),
      nota(F.nuDeranja ? t('md.f.nd.da') : t('md.f.nd.nu'), F.nuDeranja ? 'nota' : 'nota alarma')]
      : F.areCalendar ? nota(t('md.f.nimic')) : null,
    h('h3', { textContent: t('md.f.lista') }), u ? numar : nota(t('md.f.lista.fara')), lista(),
    F.altele.length ? [h('h3', { textContent: t('md.f.altele') }), h('ul', { className: 'md-lista' }, F.altele.map((e) => h('li', {}, h('b', { textContent: e.titlu }), nota(candFilm(e) + (e.loc ? ' · ' + e.loc : '')))))] : null,
    h('details', {}, h('summary', { textContent: t('md.f.lista.schimba') }), nota(t('md.f.lista.nota')), editor, h('div', { className: 'butoane' }, buton(t('md.salveaza'), () => incearca(() => cere('filmare-lista', { lista: editor.value.split('\n') }))))),
    h('h3', { textContent: t('md.f.setari') }),
    o.pePC ? [comutator(t('md.f.pornit'), f.pornit, (v) => pune({ filmare: { pornit: v } }), t('md.f.pornit.nota')),
      camp(t('md.f.seara'), f.seara, (v) => pune({ filmare: { seara: v } }), { type: 'time' }), camp(t('md.f.dimineata'), f.dimineata, (v) => pune({ filmare: { dimineata: v } }), { type: 'time' }),
      camp(t('md.f.loc'), f.loc, (v) => pune({ filmare: { loc: v } }), { maxLength: 80, placeholder: t('md.f.loc.ph') })] : doarPC(),
  ];
}

/* ---------- Legăturile cu pagina ---------- */
/** `pePC`: pagina e cea de pe calculator; `leg`: legătura de acum; `local`: cererea către serverul de pe calculator. Pune butonul „Studio” în meniul de panouri. */
export function porneste(optiuni) {
  o = { ...o, ...optiuni };
  const b = h('button', { type: 'button', id: 'b-studio', textContent: t('md.titlu'), onclick: () => deschide() }), loc0 = $('#lista-panouri');
  if (loc0 && !$('#b-studio')) loc0.insertBefore(b, $('#b-clienti') ?? $('#b-noaptea') ?? null); // în meniul de panouri, după Cronologie
}
/** Limba s-a schimbat. */
export function laLimba() { const b = $('#b-studio'); if (b) b.textContent = t('md.titlu'); if (deschis() && !player) deschide(fila); }
/** Un eveniment de la calculator: ce ține de Studio aduce foaia deschisă la zi (cel mult o dată pe secundă). */
export function eveniment(e) {
  if (e?.tip !== 'media' || !deschis()) return;
  if (e.ce === 'previz' && S && e.id && e.stare === 'lucru') { const p = S.previz.find((x) => x.id === e.id); if (p) { p.progres = e.progres; if (fila === 'previz' && !player) deseneaza(); return; } }
  if (e.ce === 'disc' && S && e.disc) { S.disc = { ...e.disc, propuneri: S.disc.propuneri }; if (fila === 'disc') deseneaza(); return; }
  if (document.activeElement?.matches?.('#sertar textarea, #sertar input:not([type="checkbox"])') && !player) return; // nu redesenăm peste ce scrie omul
  clearTimeout(ceasReincarcare); ceasReincarcare = setTimeout(incarca, 600);
}
/** O comandă de la telecomanda de pe telefon (Teren), pentru previzualizarea deschisă acum pe calculator. */
export function telecomanda(c) { if (c && player?.comanda) player.comanda(c); }
/** Un anunț al Studioului în conversație primește un buton care deschide fila lui. */
export function laAnunt(e, el) {
  const f = { 'media-randari': 'randari', 'media-previz': 'previz', 'media-disc': 'disc', 'media-filmare': 'filmare' }[e?.panou]; if (!f || !el) return;
  el.append(h('button', { type: 'button', className: 'legatura', textContent: t('md.deschide'), onclick: () => deschide(f) }));
}

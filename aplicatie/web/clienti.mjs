// Foaia „Clienți”: contactul, proiectele cu oferta și rundele de revizie, facturile, următoarea acțiune și mementourile fiecărui client.
// Datele stau pe calculator (clienti.mjs de acolo); pe telefon foaia arată la fel, fără căile contractelor și fără aducerea din tabel.
// Mesajele sunt ciorne de copiat: de aici nu se trimite nimic.
import { limba, loc, t as T, tn } from './i18n.mjs';
import './texte-evidenta.mjs';
import { randOre } from './teren.mjs'; // orele și tariful real pe oră (Teren › Ore)

const $ = (s) => document.querySelector(s);
export const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p ?? {})) { if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for') { if (v != null) e.setAttribute(k, v); } else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null && x !== false)); return e; }; // aria-* și role ca atribute (QA X2)
export const nota = (t, cls = '') => h('p', { className: 'nota' + (cls ? ' ' + cls : ''), textContent: t });
export const buton = (text, onclick, cls = 'buton mic') => h('button', { type: 'button', className: cls, textContent: text, onclick });
/** „2.500 RON”, în scrierea limbii alese. */
export const bani = (n, moneda) => `${new Intl.NumberFormat(loc(), { maximumFractionDigits: 2 }).format(n)} ${moneda}`;
const ziua = (d) => new Date(d + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
const MONEDE = ['RON', 'EUR', 'USD'], STARI = ['ciorna', 'trimisa', 'acceptata', 'refuzata'];
const stareaOfertei = (s) => ({ ciorna: T('k.of.ciorna'), trimisa: T('k.of.trimisa'), acceptata: T('k.of.acceptata'), refuzata: T('k.of.refuzata') })[s] ?? s;

/** O amintire (scadență, acțiune, memento, ofertă fără răspuns), în limba aleasă. Exportată pentru teste. */
export function amintire(x) {
  const suma = x.suma != null ? bani(x.suma, x.moneda) : '', de = x.zile === 0 ? T('k.am.azi') : tn(x.zile, 'k.zile');
  if (x.fel === 'factura-restanta') return T('k.am.restanta', x.numar, x.client, suma, de);
  if (x.fel === 'factura-scadenta') return x.zile === 0 ? T('k.am.scadenta.azi', x.numar, x.client, suma) : T('k.am.scadenta', x.numar, x.client, suma, de);
  if (x.fel === 'actiune') return x.zile === 0 ? T('k.am.actiune.azi', x.client, x.text) : T('k.am.actiune', x.client, x.text, ziua(x.data));
  if (x.fel === 'memento') return x.zile === 0 ? T('k.am.memento.azi', x.client, x.text) : T('k.am.memento', x.client, x.text, ziua(x.data));
  return T('k.am.oferta', x.proiect, x.client, de);
}
/** Rundele unui proiect, într-un rând: „1 folosită din 3 · 2 rămase”. */
export const textRunde = (r) => `${tn(r.folosite, 'k.runde.folosite', r.total)} · ${r.ramase ? tn(r.ramase, 'k.runde.ramase') : T('k.runde.gata')}${r.extra ? ' · ' + T('k.runde.cuextra') : ''}`;

/** Un câmp cu eticheta lui deasupra. */
function camp(eticheta, p = {}, optiuni = null) {
  const i = optiuni ? h('select', {}, optiuni.map(([v, nume]) => h('option', { value: v, textContent: nume }))) : h('input', { type: 'text', ...p });
  if (optiuni && p.value !== undefined) i.value = p.value;
  return { el: h('label', { className: 'st-camp' + (p.type === 'checkbox' ? ' bifa' : '') }, h('span', { textContent: eticheta }), i), i };
}
/** Un formular mic: câmpuri pe un rând, apoi butonul. `trimite(valori)` primește valorile după nume. */
export function formular(campuri, textButon, trimite, extra = []) {
  const c = campuri.map(([nume, eticheta, p, optiuni]) => ({ nume, ...camp(eticheta, p ?? {}, optiuni) }));
  const valori = () => Object.fromEntries(c.map((x) => [x.nume, x.i.type === 'checkbox' ? x.i.checked : x.i.value.trim()]));
  const f = h('form', { className: 'st-formular', onsubmit: (e) => { e.preventDefault(); trimite(valori()); } }, c.map((x) => x.el), h('div', { className: 'butoane' }, h('button', { type: 'submit', className: 'buton mic', textContent: textButon }), extra));
  f.pune = (nume, v) => { const x = c.find((y) => y.nume === nume); if (x) x.i.value = v; };
  return f;
}

/** @param {{cere: Function, pePC: boolean, alege?: Function}} o  `cere(ce, date)` întoarce foaia întreagă; `alege(fel)` deschide fereastra de fișiere, pe calculator. */
export async function clienti({ cere, pePC, alege }) {
  const foaie = $('#sertar'), stare = h('p', { className: 'nota', role: 'status' }), corp = h('div', { className: 'st-foaie' }, nota(T('s.incarca')));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: T('k.titlu') }), buton(T('s.inchide'), () => foaie.close(), 'buton')), stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  let d = null, ciorna = null; const deschisi = new Set(), sigur = new Set();
  // Fiecare schimbare întoarce foaia întreagă; la eroare ecranul rămâne cum era și mesajul apare sus.
  async function fa(ce, date, mesaj = '') { stare.textContent = ''; try { const r = await cere(ce, date); if (r.clienti) d = r; if (r.ciorna) ciorna = r.ciorna; deseneaza(); stare.textContent = typeof mesaj === 'function' ? mesaj(r) : mesaj; return r; } catch (e) { stare.textContent = e.message; return null; } }
  // Ștergerile cer a doua apăsare, ca un deget scăpat să nu șteargă un client.
  const sterge = (cheie, text, f) => buton(sigur.has(cheie) ? T('k.sigur') : text, () => { if (sigur.has(cheie)) { sigur.delete(cheie); f(); } else { sigur.add(cheie); deseneaza(); } }, 'intreaba');

  function sus() {
    const total = d.neincasate.map((x) => `${bani(x.suma, x.moneda)} (${tn(x.cate, 'k.facturi')})`).join(', ');
    return h('section', {},
      d.clienti.length ? nota(total ? T('k.neincasat', total) + (d.restante ? ' ' + tn(d.restante, 'k.restante') : '') : T('k.neincasat.nimic'), d.restante ? 'alarma' : '') : nota(T('k.gol')),
      d.deFacut.length ? h('div', {}, h('h3', { textContent: T('k.defacut') }), h('ul', { className: 'marunte' }, d.deFacut.map((x) => h('li', { className: x.urgent ? 'st-urgent' : '', textContent: amintire(x) })))) : null);
  }

  function cardCiorna() {
    if (!ciorna) return null;
    const text = h('textarea', { className: 'st-text', value: ciorna.text, rows: 9, ariaLabel: T('k.ciorna.titlu') }), copiat = h('span', { className: 'nota', role: 'status' });
    return h('section', { className: 'st-ciorna' }, h('h3', { textContent: T('k.ciorna.titlu') }), ciorna.catre ? nota(T('k.ciorna.catre', ciorna.catre)) : null, text,
      h('div', { className: 'butoane' }, buton(T('k.copiaza'), async () => { try { await navigator.clipboard.writeText(text.value); copiat.textContent = T('k.copiat'); } catch { text.select(); copiat.textContent = T('k.copiaza.mana'); } }), buton(T('s.inchide'), () => { ciorna = null; deseneaza(); }, 'intreaba'), copiat),
      nota(T('k.ciorna.nota')));
  }
  const cereCiorna = (date) => fa('ciorna', { ...date, limba: limba() }).then((r) => { if (r) foaie.querySelector('.st-ciorna')?.scrollIntoView({ block: 'nearest' }); });

  function proiect(c, p) {
    const r = p.runde, motiv = camp(T('k.runde.motiv'), { maxLength: 300 });
    const semne = h('span', { className: 'st-runde', ariaHidden: 'true', textContent: '●'.repeat(Math.min(r.folosite, r.total)) + '○'.repeat(r.ramase) });
    const schimba = formular([['titlu', T('k.pr.titlu'), { value: p.titlu, maxLength: 100, required: true }], ['ofertaSuma', T('k.of.suma'), { value: p.oferta ? String(p.oferta.suma) : '', inputMode: 'decimal' }], ['ofertaMoneda', T('k.moneda'), { value: p.oferta?.moneda ?? 'RON' }, MONEDE.map((m) => [m, m])],
      ['ofertaData', T('k.of.data'), { type: 'date', value: p.oferta?.data ?? '' }], ['ofertaStare', T('k.of.stare'), { value: p.oferta?.stare ?? 'ciorna' }, STARI.map((s) => [s, stareaOfertei(s)])],
      ...(pePC ? [['contract', T('k.contract.cale'), { value: p.contract ?? '', spellcheck: false }]] : []), ['incheiat', T('k.pr.incheiat'), { type: 'checkbox', checked: p.incheiat }]],
    T('k.salveaza'), (v) => fa('proiect-pune', { client: c.id, id: p.id, ...v, ...(v.ofertaSuma === '' && !p.oferta ? { ofertaSuma: undefined, ofertaStare: undefined, ofertaData: undefined, ofertaMoneda: undefined } : {}) }, T('s.salvat')),
    [pePC && alege ? buton(T('k.contract.alege'), async () => { try { const f = (await alege('contract')).fisier; if (f) schimba.pune('contract', f); } catch (e) { stare.textContent = e.message; } }, 'intreaba') : null, sterge('p' + p.id, T('k.pr.sterge'), () => fa('proiect-sterge', { client: c.id, id: p.id }))]);
    return h('li', { className: 'st-proiect' + (p.incheiat ? ' inchis' : '') }, h('b', { textContent: p.titlu + (p.incheiat ? ` (${T('k.pr.incheiat.scurt')})` : '') }),
      h('p', { className: 'stadiu', textContent: p.oferta ? T('k.of.rand', bani(p.oferta.suma, p.oferta.moneda), stareaOfertei(p.oferta.stare)) + (p.oferta.data ? ' · ' + ziua(p.oferta.data) : '') : T('k.of.lipsa') }),
      (() => { const o = randOre(d.ore?.find((x) => x.id === p.id)); return o ? h('p', { className: 'stadiu', textContent: o }) : null; })(),
      h('p', {}, semne, ' ', T('k.runde', textRunde(r))), r.extra ? nota(T('k.runde.extra.motiv', r.motiv)) : null,
      nota(pePC ? (p.contract ? T('k.contract', p.contract) : T('k.contract.lipsa')) : p.areContract ? T('k.contract.pc') : T('k.contract.lipsa')),
      h('div', { className: 'butoane' }, r.ramase ? buton(T('k.runde.foloseste'), () => fa('runda', { client: c.id, proiect: p.id, fel: 'foloseste' })) : null, r.folosite || r.extra ? buton(T('k.runde.anuleaza'), () => fa('runda', { client: c.id, proiect: p.id, fel: 'anuleaza' }), 'intreaba') : null),
      r.extra ? null : h('details', {}, h('summary', { textContent: T('k.runde.extra') }), nota(T('k.runde.extra.nota')), motiv.el, buton(T('k.runde.extra.da'), () => fa('runda', { client: c.id, proiect: p.id, fel: 'extra', motiv: motiv.i.value.trim() }))),
      h('div', { className: 'butoane' }, p.oferta ? buton(T('k.ciorna.oferta'), () => cereCiorna({ fel: 'oferta', client: c.id, proiect: p.id }), 'intreaba') : null, buton(T('k.ciorna.runde'), () => cereCiorna({ fel: 'runde', client: c.id, proiect: p.id }), 'intreaba'), buton(T('k.ciorna.aprobare'), () => cereCiorna({ fel: 'aprobare', client: c.id, proiect: p.id }), 'intreaba')),
      h('details', {}, h('summary', { textContent: T('k.pr.schimba') }), schimba));
  }

  function factura(c, f) {
    const p = c.proiecte.find((x) => x.id === f.proiect), bifa = h('input', { type: 'checkbox', checked: f.platita, ariaLabel: T('k.fa.incasata.aria', f.numar), onchange: (e) => fa('factura-pune', { client: c.id, id: f.id, platita: e.target.checked }) });
    const cand = f.platita ? T('k.fa.incasata.la', f.platitaLa ? ziua(f.platitaLa) : '') : f.restanta ? T('k.fa.restanta', tn(f.zile, 'k.zile')) : f.scadenta ? T('k.fa.scadenta', ziua(f.scadenta)) : T('k.fa.farascadenta');
    return h('li', { className: 'st-factura' }, h('label', { className: 'st-bifa' }, bifa, h('b', { textContent: `${f.numar} · ${bani(f.suma, f.moneda)}` })), nota(cand + (p ? ' · ' + p.titlu : ''), f.restanta ? 'alarma' : ''),
      h('div', { className: 'butoane' }, f.platita ? null : buton(T('k.ciorna.factura'), () => cereCiorna({ fel: 'factura', client: c.id, factura: f.id }), 'intreaba'), sterge('f' + f.id, T('s.sterge'), () => fa('factura-sterge', { client: c.id, id: f.id }))));
  }

  function client(c) {
    const neincasate = c.facturi.filter((f) => !f.platita).length, k = c.contact;
    const det = h('details', { className: 'st-client', open: deschisi.has(c.id), ontoggle: () => { if (det.open === deschisi.has(c.id)) return; if (det.open) deschisi.add(c.id); else deschisi.delete(c.id); deseneaza(); } },
      h('summary', {}, h('b', { textContent: c.nume }), h('span', { className: 'nota', textContent: [tn(c.proiecte.filter((p) => !p.incheiat).length, 'k.proiecte'), neincasate ? tn(neincasate, 'k.neincasate') : ''].filter(Boolean).join(' · ') })));
    if (!deschisi.has(c.id)) return det; // conținutul se desenează doar la clientul deschis: lista rămâne ușoară și cu mulți clienți
    det.append(...[
      nota([k.persoana, k.email, k.telefon].filter(Boolean).join(' · ') || T('k.contact.lipsa')), k.nota ? nota(k.nota) : null,
      h('h3', { textContent: T('k.urmeaza') }), c.actiune ? h('p', { textContent: c.actiune.text + (c.actiune.data ? ` · ${ziua(c.actiune.data)}` : '') }) : null,
      formular([['text', T('k.urmeaza.text'), { value: c.actiune?.text ?? '', maxLength: 300 }], ['data', T('k.pana'), { type: 'date', value: c.actiune?.data ?? '' }]], T('k.pune'), (v) => fa('actiune', { client: c.id, ...v })),
      h('h3', { textContent: T('k.mementouri') }),
      c.mementouri.length ? h('ul', { className: 'marunte' }, c.mementouri.map((m) => h('li', { className: 'st-memento' }, h('label', { className: 'st-bifa' }, h('input', { type: 'checkbox', checked: m.gata, onchange: (e) => fa('memento-pune', { client: c.id, id: m.id, gata: e.target.checked }) }), h('span', { textContent: `${m.text} · ${ziua(m.data)}` })), buton('×', () => fa('memento-sterge', { client: c.id, id: m.id }), 'intreaba st-x')))) : null,
      formular([['text', T('k.memento.text'), { maxLength: 300, required: true }], ['data', T('k.memento.data'), { type: 'date', required: true }]], T('k.adauga'), (v) => fa('memento-pune', { client: c.id, ...v })),
      h('h3', { textContent: T('k.proiectele') }), c.proiecte.length ? h('ul', {}, c.proiecte.map((p) => proiect(c, p))) : nota(T('k.proiecte.gol')),
      h('details', {}, h('summary', { textContent: T('k.pr.nou') }), formular([['titlu', T('k.pr.titlu'), { maxLength: 100, required: true }], ['ofertaSuma', T('k.of.suma'), { inputMode: 'decimal' }], ['ofertaMoneda', T('k.moneda'), { value: 'RON' }, MONEDE.map((m) => [m, m])], ['ofertaData', T('k.of.data'), { type: 'date' }]], T('k.adauga'),
        (v) => fa('proiect-pune', { client: c.id, titlu: v.titlu, ...(v.ofertaSuma ? { ofertaSuma: v.ofertaSuma, ofertaMoneda: v.ofertaMoneda, ofertaData: v.ofertaData } : {}) }))),
      h('h3', { textContent: T('k.facturile') }), c.facturi.length ? h('ul', {}, c.facturi.map((f) => factura(c, f))) : nota(T('k.facturi.gol')),
      h('details', {}, h('summary', { textContent: T('k.fa.noua') }), formular([['numar', T('k.fa.numar'), { maxLength: 40, required: true }], ['suma', T('k.fa.suma'), { inputMode: 'decimal', required: true }], ['moneda', T('k.moneda'), { value: 'RON' }, MONEDE.map((m) => [m, m])], ['scadenta', T('k.fa.scadenta.camp'), { type: 'date' }],
        ['proiect', T('k.fa.proiect'), { value: '' }, [['', T('k.fa.proiect.niciunul')], ...c.proiecte.map((p) => [p.id, p.titlu])]]], T('k.adauga'), (v) => fa('factura-pune', { client: c.id, ...v }))),
      h('details', {}, h('summary', { textContent: T('k.contact.schimba') }), formular([['nume', T('k.nume'), { value: c.nume, maxLength: 80, required: true }], ['persoana', T('k.persoana'), { value: k.persoana ?? '', maxLength: 80 }], ['email', T('k.email'), { type: 'email', value: k.email ?? '', maxLength: 120 }], ['telefon', T('k.telefon'), { type: 'tel', value: k.telefon ?? '', maxLength: 40 }], ['nota', T('k.nota'), { value: k.nota ?? '', maxLength: 400 }]],
        T('k.salveaza'), (v) => fa('client-pune', { id: c.id, ...v }, T('s.salvat')), [sterge('c' + c.id, T('k.client.sterge'), () => fa('client-sterge', { id: c.id }))]))].filter(Boolean));
    return det;
  }

  function nou() {
    return h('details', {}, h('summary', { textContent: T('k.client.nou') }), formular([['nume', T('k.nume'), { maxLength: 80, required: true }], ['persoana', T('k.persoana'), { maxLength: 80 }], ['email', T('k.email'), { type: 'email', maxLength: 120 }], ['telefon', T('k.telefon'), { type: 'tel', maxLength: 40 }]], T('k.adauga'),
      async (v) => { const inainte = new Set(d.clienti.map((c) => c.id)), r = await fa('client-pune', v); const noul = r?.clienti?.find((c) => !inainte.has(c.id)); if (noul) { deschisi.add(noul.id); deseneaza(); } }));
  }
  function adu() {
    if (!pePC) return nota(T('k.adu.pc'));
    const calea = camp(T('k.adu.cale'), { spellcheck: false }), text = h('textarea', { className: 'st-text', rows: 5, ariaLabel: T('k.adu.text'), placeholder: T('k.adu.text') });
    const gata = (r) => (r.import ? T('k.adu.gata', r.import.clientiNoi, r.import.clientiCompletati, r.import.proiecte, r.import.facturi) + (r.import.sarite.length ? ' ' + T('k.adu.sarite', r.import.sarite.map((x) => x.rand).join(', ')) : '') + (r.import.necunoscute.length ? ' ' + T('k.adu.necunoscute', r.import.necunoscute.join(', ')) : '') : '');
    return h('details', {}, h('summary', { textContent: T('k.adu') }), nota(T('k.adu.nota')), calea.el,
      h('div', { className: 'butoane' }, alege ? buton(T('k.adu.alege'), async () => { try { const f = (await alege('tabel')).fisier; if (f) calea.i.value = f; } catch (e) { stare.textContent = e.message; } }, 'intreaba') : null, buton(T('k.adu.fa'), () => calea.i.value.trim() && fa('importa', { cale: calea.i.value.trim() }, gata))),
      text, buton(T('k.adu.fa.text'), () => text.value.trim() && fa('importa', { text: text.value }, gata)));
  }

  function deseneaza() { if (!d) return; const loc0 = foaie.scrollTop; corp.replaceChildren(...[sus(), cardCiorna(), d.clienti.length ? h('div', {}, d.clienti.map(client)) : null, nou(), adu(), nota(T('k.subsol'))].filter(Boolean)); foaie.scrollTop = loc0; }
  try { d = await cere('stare'); deseneaza(); } catch (e) { corp.replaceChildren(nota(e.message)); }
  return { reia: async () => { if (!foaie.open || !corp.isConnected || (corp.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) return; try { d = await cere('stare'); deseneaza(); } catch {} } };
}

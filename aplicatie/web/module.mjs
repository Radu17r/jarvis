// Agenții lui Jarvis care țin de o funcție a aplicației: cei de bază (nucleu, mereu în echipă) și cei pe care îi angajezi din catalog.
// Același fișier pe calculator (server) și în pagină. Un agent scos din echipă nu apare în meniuri, nu are ceasuri pornite,
// comenzile lui răspund că nu e în echipă, iar uneltele și cuvintele lui nu mai ajung la Jarvis. Datele rămân.
//
// O capacitate există o singură dată: Calendarul programează orice (o ieșire la pescuit e un eveniment din calendar cu șablonul „aerliber”),
// Locurile sunt o singură listă, Jurnalul de ieșiri unul singur, Vremea una. Agenții de domeniu (de exemplu Ieșiri în aer liber) sunt doar șabloane peste ele:
// `foloseste` spune ce capacități refolosesc, iar paginile lor deschid aceleași foi, filtrate pe felul lor.
//
// Câmpuri: `id`; `implicit` (în echipă la o instalare nouă); `nucleu` (nu se scoate, nu e în catalog); `setare` (nu e agent: un comutator din Setări);
// `depinde` (are nevoie de alți agenți în echipă); `parinte` (sub cine stă în Echipa; null = sus); `foloseste` (capacitățile generale pe care le refolosește);
// `pagini` (ce deschide pagina lui: foaia, fila, partea, felul locurilor sau șablonul calendarului); `carduri`, `unelte`, `ceasuri`, `comenzi` (ce ține de el);
// `cere` (ce trebuie instalat pe calculator). Numele și descrierile sunt în texte-locuri.mjs (mod.<id>, mod.<id>.d, mod.<id>.<pagina>).
// Cuvintele după care Jarvis recunoaște o cerere pentru un agent care nu e în echipă sunt în ../module.mjs (doar pe calculator).
const P = (id, foaie, extra = {}) => ({ id, foaie, ...extra });
export const MODULE = [
  // Capacitățile generale.
  { id: 'calendar', nucleu: true, implicit: true, parinte: null, pagini: [P('programari', 'atelier', { fila: 'programate' })],
    carduri: ['programari'], comenzi: { atelier: ['pr-'] } },
  { id: 'jurnal', implicit: false, parinte: null, foloseste: ['vreme'], pagini: [P('iesiri', 'teren', { fila: 'vreme', parte: 'jurnal' })],
    carduri: ['jurnal'], unelte: ['jurnal_iesire', 'jurnal_tipare'], comenzi: { teren: ['iesire', 'tipare'] } },
  // Afaceri.
  { id: 'clienti', implicit: false, parinte: 'afaceri', foloseste: ['calendar'], pagini: [P('registru', 'clienti')],
    carduri: ['clienti'], unelte: ['clienti', 'clienti_noteaza', 'buget', 'buget_noteaza'], ceasuri: ['mementouri'] },
  { id: 'ore', implicit: false, depinde: ['clienti'], parinte: 'afaceri', pagini: [P('cronometru', 'teren', { fila: 'ore' })],
    carduri: ['ore'], unelte: ['ore_proiect', 'teren_stare'], ceasuri: ['estimare-ore'], comenzi: { teren: ['ore-'] } },
  // Cum lucrează Jarvis.
  { id: 'retete', cost: 'model', implicit: true, parinte: 'jarvis', foloseste: ['calendar'], pagini: [P('retete', 'flux', { fila: 'retete' })], carduri: ['retete'] },
  { id: 'noapte', cost: 'model', implicit: true, parinte: 'jarvis', pagini: [P('noaptea', 'noaptea')],
    carduri: ['noaptea'], unelte: ['noapte_lista', 'noapte_adauga', 'noapte_alege', 'noapte_rezultate'], ceasuri: ['noapte'] },
  { id: 'gust', implicit: false, parinte: 'jarvis', pagini: [P('gust', 'gust')], carduri: ['gust'], unelte: ['gust', 'gust_noteaza'] },
  { id: 'dictare', implicit: false, parinte: 'jarvis', cere: ['stt-local'], pagini: [P('dictare', 'atelier', { fila: 'dictare' })], carduri: ['dictare'] },
  { id: 'telefon', implicit: true, parinte: 'jarvis', pagini: [P('telecomanda', 'teren', { fila: 'tc' })], carduri: [] },
  { id: 'casca', implicit: false, parinte: 'mod-telefon', pagini: [P('casca', 'teren', { fila: 'casca' })], carduri: ['casca'], comenzi: { teren: ['casca'] } },
  { id: 'mascare', setare: true, implicit: true, carduri: ['mascare'], comenzi: { atelier: ['mascare-'] } },
  // Video și foto.
  { id: 'randari', implicit: false, parinte: 'video', cere: ['ffmpeg'], pagini: [P('exporturi', 'media', { fila: 'randari' }), P('previzualizari', 'media', { fila: 'previz' })],
    carduri: ['randari', 'previz'], unelte: ['previzualizare', 'studio_stare'], ceasuri: ['urmarire-exporturi'],
    comenzi: { media: ['folder-', 'clip-', 'previz-', 'segment', 'rezumat'], teren: ['tc-'] } },
  { id: 'card', implicit: false, parinte: 'video', pagini: [P('copiere', 'teren', { fila: 'card' })],
    carduri: ['card'], unelte: ['teren_stare'], ceasuri: ['card-nou', 'sanatate-discuri'], comenzi: { teren: ['card-', 'sanatate'] } },
  { id: 'note', implicit: false, parinte: 'video', pagini: [P('note', 'teren', { fila: 'note' })],
    carduri: ['note'], unelte: ['nota_filmare'], comenzi: { teren: ['nota', 'note-'] } },
  { id: 'filmare', implicit: false, parinte: 'video', foloseste: ['calendar', 'vreme'], pagini: [P('echipament', 'media', { fila: 'filmare' }), P('spatiu', 'media', { fila: 'disc' })],
    carduri: ['filmare', 'spatiu'], unelte: ['studio_stare'], ceasuri: ['spatiu', 'filmare'], comenzi: { media: ['filmare-', 'disc-'] } },
  { id: 'atelier', cost: 'model', implicit: false, parinte: 'video', cere: ['stt-local'],
    pagini: ['transcriere', 'triere', 'generari', 'markere'].map((f) => P(f, 'atelier', { fila: f })),
    carduri: ['markere', 'transcriere', 'triere', 'generari'], ceasuri: ['generari', 'transcriere'], comenzi: { atelier: ['markere-', 'tr-', 'fo-', 'gen-'] } },
  // Un agent de domeniu generic: ieșirile în aer liber (pescuit, drumeții, vânt, alergare…). Doar șabloane peste Calendar, Locuri, Vreme și Jurnal.
  { id: 'aerliber', implicit: false, parinte: null, depinde: ['jurnal'], foloseste: ['calendar', 'vreme', 'jurnal'],
    pagini: [P('calendar', 'atelier', { fila: 'programate', sablon: 'aerliber' }), P('locuri', 'teren', { fila: 'vreme', parte: 'locuri' }), P('ferestre', 'teren', { fila: 'vreme', parte: 'vant' }), P('cadre', 'teren', { fila: 'vreme', parte: 'cadre' }), P('jurnal', 'teren', { fila: 'vreme', parte: 'jurnal' })],
    carduri: ['vant', 'cadre'], unelte: ['teren_stare'], ceasuri: ['vant-seara'], comenzi: { teren: ['vreme-cadru', 'vreme-cauta'] } },
];

export const MODUL = Object.fromEntries(MODULE.map((m) => [m.id, m]));
/** Șabloanele calendarului: aceleași nume ca agenții de domeniu. */
export const SABLOANE_CALENDAR = ['aerliber'];
/** Valorile la o instalare nouă: { id: true/false }. */
export const IMPLICITE_MODULE = Object.fromEntries(MODULE.map((m) => [m.id, m.implicit]));

/** E pornită funcția? `stare` = setarea `module` ({ id: bool }). Un id necunoscut (nucleul) e mereu pornit. O funcție cu dependențe oprite e oprită. */
export function pornit(id, stare = {}) {
  const m = MODUL[id]; if (!m) return true;
  if (m.nucleu) return true;
  const v = stare?.[id] ?? m.implicit;
  return !!v && (m.depinde ?? []).every((d) => pornit(d, stare));
}
/** Funcția de care ține un card (null = cardul e al nucleului). */
export const modulCard = (card) => MODULE.find((m) => m.carduri.includes(card))?.id ?? null;
/** E vizibil cardul? */
export const cardPornit = (card, stare) => { const m = modulCard(card); return !m || pornit(m, stare); };

/** Funcția oprită de care ține o comandă a paginii, sau null dacă se poate face. `grup`: teren, media, atelier. */
export function comandaOprita(grup, ce, stare) {
  const c = String(ce ?? '');
  const ale = MODULE.filter((m) => (m.comenzi?.[grup] ?? []).some((p) => (p.endsWith('-') ? c.startsWith(p) : c === p || c.startsWith(p + '-'))));
  if (!ale.length || ale.some((m) => pornit(m.id, stare))) return null;
  return ale[0];
}
/** Uneltele lui Jarvis scoase: ale funcțiilor oprite, dacă nicio funcție pornită nu le mai folosește. */
export function unelteOprite(stare) {
  const pornite = new Set(MODULE.filter((m) => pornit(m.id, stare)).flatMap((m) => m.unelte ?? []));
  return new Set(MODULE.filter((m) => !pornit(m.id, stare)).flatMap((m) => m.unelte ?? []).filter((u) => !pornite.has(u)));
}
/** Ceasul pornește doar dacă e al nucleului sau al măcar unei funcții pornite. */
export function ceasPornit(nume, stare) {
  const ale = MODULE.filter((m) => (m.ceasuri ?? []).includes(nume));
  return !ale.length || ale.some((m) => pornit(m.id, stare));
}

/* ---------- În pagină: starea primită de la calculator ---------- */
let curenta = null; const asculta = new Set();
/** Pagina primește setarea `module` (din stare sau din Setări); cei care ascultă își redesenează meniurile. */
export function puneModule(stare) {
  if (!stare || typeof stare !== 'object') return;
  const nou = JSON.stringify(stare) !== JSON.stringify(curenta); curenta = { ...stare };
  if (nou) for (const f of asculta) { try { f(curenta); } catch (e) { console.error(e); } }
}
export const laModule = (f) => { asculta.add(f); return () => asculta.delete(f); };
/** În pagină: e pornită funcția? Până sosește starea, se iau valorile implicite. */
export const activ = (id) => pornit(id, curenta ?? {});
export const cardActiv = (card) => cardPornit(card, curenta ?? {});
// Filele foilor vechi (Teren, Studio, Atelier) și funcția de care ține fiecare.
export const FILE_MODUL = {
  teren: { card: ['card'], note: ['note'], ore: ['ore'], vreme: ['aerliber', 'jurnal'], casca: ['casca'], tc: ['randari', 'telefon'] },
  media: { randari: ['randari'], previz: ['randari'], disc: ['filmare'], filmare: ['filmare'] },
  atelier: { markere: ['atelier'], transcriere: ['atelier'], triere: ['atelier'], generari: ['atelier'], programate: ['calendar'], dictare: ['dictare'], mascare: ['mascare'] },
};
/** Fila se arată dacă măcar una dintre funcțiile ei e pornită (Telecomanda le cere pe amândouă). */
export function filaActiva(foaie, fila) {
  const l = FILE_MODUL[foaie]?.[fila]; if (!l) return true;
  return foaie === 'teren' && fila === 'tc' ? l.every(activ) : l.some(activ);
}

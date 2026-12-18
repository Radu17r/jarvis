// Butoanele TARS: cât vorbește, umor, sinceritate și inițiativă, în procente, plus „răspunsul mut” (Star Trek: face și dă doar un sunet scurt).
// Tot aici, setările însoțitorului: anunțurile la pauze, predarea de dimineață, promisiunile, „am pregătit deja” și pragul de cost înainte de o lucrare mare.
// Stau în config.json, la `setari`, lângă celelalte; setari.mjs le adaugă la ale lui. Logica fiecărei funcții are fișierul ei.

export const IMPLICITE_IDEI = {
  // 0–100. `mut`: răspunsul se arată scris și nu se citește; Jarvis răspunde cu un cuvânt-două la comenzile simple.
  caracter: { vorbareata: 50, umor: 20, sinceritate: 60, initiativa: 50, mut: false },
  // `pauze`: ce spune Jarvis nechemat așteaptă o pauză naturală. `predare`: „unde am rămas” la prima folosire a zilei. `pragCost`: dolari, peste care întreabă înainte de o lucrare mare.
  insotitor: { pauze: true, predare: false, promisiuni: true, pregatite: true, intrebaCost: true, pragCost: 0.5 },
};
export const DE_PE_TELEFON_IDEI = ['caracter', 'insotitor'];
export const DIALURI = ['vorbareata', 'umor', 'sinceritate', 'initiativa'];

const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };
const cifra = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim()) : NaN); // null/true/liste nu sunt cifre (QA U14)
const procent = (v, nume) => { const n = cifra(v); if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error(`${nume} trebuie să fie între 0 și 100%.`); return Math.round(n); };
const NUME = { vorbareata: 'Cât vorbește', umor: 'Umorul', sinceritate: 'Sinceritatea', initiativa: 'Inițiativa' };

/** Verifică o setare de aici și o scrie în `n`. Întoarce false dacă setarea nu e de aici. */
export function verificaIdei(k, v, n) {
  if (k === 'caracter') {
    if (!eObiect(v)) throw new Error('Reglajele lui Jarvis nu sunt bune.');
    for (const c of Object.keys(v)) if (!Object.hasOwn(IMPLICITE_IDEI.caracter, c)) throw new Error('Reglaj necunoscut.');
    for (const c of DIALURI) if (v[c] !== undefined) n.caracter[c] = procent(v[c], NUME[c]);
    if (v.mut !== undefined) n.caracter.mut = bool(v.mut, 'Răspunsul mut');
    return true;
  }
  if (k === 'insotitor') {
    if (!eObiect(v)) throw new Error('Setarea nu e bună.');
    for (const c of Object.keys(v)) if (!Object.hasOwn(IMPLICITE_IDEI.insotitor, c)) throw new Error('Setare necunoscută.');
    for (const c of ['pauze', 'predare', 'promisiuni', 'pregatite', 'intrebaCost']) if (v[c] !== undefined) n.insotitor[c] = bool(v[c], c);
    if (v.pragCost !== undefined) { const x = cifra(v.pragCost); if (!Number.isFinite(x) || x < 0.05 || x > 50) throw new Error('Pragul de cost trebuie să fie între 0,05 și 50 de dolari.'); n.insotitor.pragCost = Math.round(x * 100) / 100; }
    return true;
  }
  return false;
}

/* ---------- Ce ajunge în instrucțiunile lui Jarvis ---------- */
// Umorul pe trepte: 0–20 deloc, 21–60 din când în când, 61–100 sec și firesc, cu o singură notă ușoară pe răspuns. Niciodată la bani, erori, acorduri sau vești proaste.
// Exemplele arată tonul; nu se repetă cuvânt cu cuvânt. Textul depinde doar de treaptă, ca instrucțiunile să nu se schimbe la fiecare procent.
export const UMOR_EXEMPLE = 'Exemple de ton (nu le repeți): „Cât e ceasul?” → „E 14:20. Timpul zboară, eu doar îl anunț.” · „Mersi, Jarvis.” → „Oricând. E printre puținele lucruri pe care le fac fără acord.” · „Zi-mi ceva despre campaniile de bugetari.” → „Dacă ar exista, ar fi singura campanie care și-a încheiat bugetul înainte să înceapă. Nu știu de așa ceva; despre ce voiai de fapt?”';
const UMOR_REGULI = 'O singură notă ușoară (o remarcă seacă, o ironie blândă, o comparație neașteptată), apoi răspunsul util; nu glumă în fiecare propoziție, fără emoji, fără „haha”, nu anunți că glumești. La bani, erori, acorduri, sănătate sau vești proaste ești serios. O premisă evident jucăușă sau ceva care pare inventat și nu apare în ce știi despre el o primești cu o glumă seacă, fără să cauți și fără să urci cererea; cel mult un rând că nu știi de așa ceva.';
/** Rândul despre umor, după treaptă. Gol la 0–20 (nu glumește). */
export function textUmor(n) {
  if (n <= 20) return n <= 5 ? 'Umor: deloc. Vorbești serios și cald, fără glume.' : '';
  if (n <= 60) return 'Umor: din când în când. Cam la un răspuns de conversație din patru, o remarcă seacă, scurtă, doar când vine de la sine; la lucru, deloc.';
  return (n <= 85 ? 'Umor: sec și firesc, ca TARS din Interstellar. La cam jumătate din răspunsurile de conversație ' : 'Umor: viu, sec și firesc, ca TARS din Interstellar. Aproape la fiecare răspuns de conversație ') + 'se simte că ai umor. ' + UMOR_REGULI + ' ' + UMOR_EXEMPLE;
}
const trepte = (x, l) => l.find(([pana]) => x <= pana)[1];
/** Câteva rânduri pentru instrucțiunile agenților, din reglajele de acum. Gol la valorile din fabrică, ca instrucțiunile să nu crească degeaba. */
export function promptCaracter(c = IMPLICITE_IDEI.caracter) {
  c = { ...IMPLICITE_IDEI.caracter, ...(c ?? {}) };
  const r = [];
  if (c.mut) r.push('Modul mut e pornit: răspunsul tău se arată doar scris, nu se citește cu voce. La comenzile simple răspunzi cu un cuvânt-două („Gata.”, „Pornit.”); la întrebări, doar rezultatul.');
  else if (c.vorbareata !== 50) r.push(trepte(c.vorbareata, [[15, 'Cât vorbești: cât mai puțin. Doar rezultatul, în câteva cuvinte sau o propoziție.'], [40, 'Cât vorbești: scurt. Una-două propoziții, fără introduceri.'], [70, 'Cât vorbești: obișnuit.'], [100, 'Cât vorbești: cu explicații. După rezultat, câteva rânduri despre de ce și ce urmează.']]));
  if (c.umor !== 20) r.push(textUmor(c.umor));
  if (c.sinceritate !== 60) r.push(trepte(c.sinceritate, [[34, 'Sinceritate: blândă. Spui problemele cu tact și cu o soluție alături.'], [70, 'Sinceritate: directă, dar politicoasă.'], [100, 'Sinceritate: foarte directă. Spui întâi ce nu merge sau ce e riscant, fără complimente nefondate.']]) + ` (reglată la ${c.sinceritate}%)`);
  if (c.initiativa !== 50) r.push(trepte(c.initiativa, [[29, 'Inițiativă: mică. Nu propui pași următori dacă nu ți se cer.'], [70, 'Inițiativă: obișnuită. Cel mult un pas următor, când e evident.'], [100, 'Inițiativă: mare. Propui pasul următor și semnalezi riscurile pe care le vezi.']]));
  return (r.length ? '\n\nReglajele tale, alese de el (Setări › Voce): ' + r.join(' ') : '') + '\n\nNu lingușești și nu lauzi lucrul lui dacă nu ți se cere părerea.';
}

/* ---------- Reglajele spuse cu vocea ---------- */
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[„”"!?.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
const CUVINTE = [
  ['umor', /\b(umor(?:ul)?|humou?r|glume)\b/],
  ['sinceritate', /\b(sinceritate(?:a)?|onestitate(?:a)?|directete(?:a)?|honesty|directness)\b/],
  ['vorbareata', /\b(vorbareata|vorbaret(?:ul)?|cat vorbesti|verbozitate(?:a)?|verbosity|lungime(?:a)? raspunsurilor)\b/],
  ['initiativa', /\b(initiativa|initiative|proactivitate(?:a)?|proactivity)\b/],
];
const NUME_SPUS = { vorbareata: 'cât vorbesc', umor: 'umorul', sinceritate: 'sinceritatea', initiativa: 'inițiativa' };
const INAINTE = /^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*)?(?:te rog\s+)?(?:(?:pune|seteaza|regleaza|da|fa|set|put)\b)?\s*/;
/**
 * O frază scurtă care schimbă reglajele: „Jarvis, umor la 30%”, „sinceritate 80 la sută”, „mod mut”, „ieși din modul mut”, „cum îți sunt reglajele?”.
 * Întoarce { schimbare, raspuns } sau null dacă fraza nu e una de felul ăsta. Nu ghicește: o frază lungă sau cu alt subiect nu se atinge.
 */
export function comandaCaracter(text, acum = IMPLICITE_IDEI.caracter) {
  const pr = parereDespreCaracter(text, acum); if (pr) return pr;
  const t = simplu(text); if (!t || t.length > 70) return null;
  const rest = t.replace(INAINTE, '').replace(/\s+(?:te rog|jarvis|mersi)$/, '').trim(); // „mod mut, te rog” (QA R12)
  if (/^(?:(?:porneste|activeaza|intra in|treci pe|treci in)\s+)?(?:mod(?:ul)? mut|raspuns(?:uri)?(?:le)? mute?|silent mode|mute mode)(?:\s+(?:pornit|on))?$/.test(rest) || /^(?:taci si executa|doar executa|fara voce|vorbeste mai putin deloc|fara sunet)$/.test(rest)) return { schimbare: { caracter: { mut: true } }, raspuns: 'Gata. Răspund doar scris și cu un sunet scurt.' };
  if (/^(?:(?:opreste|dezactiveaza|iesi din|scoate)\s+(?:mod(?:ul)? mut|raspuns(?:uri)?(?:le)? mute?|silent mode|mute mode)|(?:mod(?:ul)? mut|silent mode)\s+(?:oprit|off)|vorbeste (?:din nou|iar)|poti vorbi|speak again|talk again)$/.test(rest)) return { schimbare: { caracter: { mut: false } }, raspuns: 'Bine, vorbesc din nou.' };
  if (/^(?:cum (?:iti )?sunt (?:setate )?(?:reglajele|butoanele)(?: tale)?|ce reglaje ai|reglajele tale|cat umor ai)$/.test(rest)) return { schimbare: null, raspuns: textReglaje(acum) };
  for (const [cheie, re] of CUVINTE) {
    const m = rest.match(new RegExp(`^${re.source}\\s*(?:la|pe|to|at|=|:)?\\s*(-?\\d{1,5})\\s*(?:%|la suta|procente|procent|percent)?$`)) ?? rest.match(new RegExp(`^(-?\\d{1,5})\\s*(?:%|la suta|procente|percent)\\s*(?:de |of )?${re.source}$`));
    if (!m) continue;
    const n = Number(m.slice(1).find((x) => /^-?\d{1,5}$/.test(x ?? '')));
    if (!(n >= 0 && n <= 100)) return { schimbare: null, raspuns: 'Reglajele merg între 0 și 100%.' };
    const spus = NUME_SPUS[cheie];
    return { schimbare: { caracter: { [cheie]: n } }, raspuns: `${spus[0].toUpperCase() + spus.slice(1)}: ${n}%.${cheie === 'umor' && n >= 90 ? ' Îmi pregătesc glumele.' : ''}` };
  }
  return null;
}
/*
 * O părere despre felul în care vorbește Jarvis („ești prea serios”, „vorbești prea mult”, „nu s-a schimbat nimic la umorul tău”) mută butonul potrivit
 * și se răspunde într-o frază, fără model și fără notă în memorie. Doar când e clar despre el: „ești”, „vorbești”, „răspunsurile tale”, „umorul tău”.
 */
const DESPRE_EL = /\b(esti|vorbesti|raspunzi|raspunsurile tale|raspunsurile|felul (in care|cum) (vorbesti|raspunzi)|umorul (tau|din vorbirea ta)|te porti)\b/;
const PARERI = [
  ['umor', +1, /\b(prea serios|esti serios|nu ai umor|n ai umor|fara umor|nu esti (deloc )?amuzant|fii mai (amuzant|glumet|relaxat)|mai mult umor|mai multe glume|umorul[^.]*(nu s a schimbat|nu se simte|nu se vede|lipseste|nu exista)|nu s a schimbat nimic[^.]*(felul (in care|cum) (vorbesti|raspunzi)|vorbirea ta))\b/],
  ['umor', -1, /\b(prea (glumet|amuzant|caraghios)|prea multe glume|lasa glumele|fara glume|mai putin umor|fii (mai )?serios)\b/],
  ['vorbareata', -1, /\b(vorbesti prea mult|prea lung|prea lungi|prea vorbaret|mai pe scurt|mai scurt|vorbeste mai putin|mai putine cuvinte)\b/],
  ['vorbareata', +1, /\b(prea scurt|prea scurte|vorbesti prea putin|prea sec|vorbeste mai mult|explica mai mult|raspunde mai pe larg|mai detaliat)\b/],
  ['sinceritate', -1, /\b(prea dur|prea direct|prea taios|prea critic)\b/],
  ['sinceritate', +1, /\b(fii (mai )?direct|fii (mai )?sincer|prea diplomat|prea politicos)\b/],
];
export function parereDespreCaracter(text, acum = IMPLICITE_IDEI.caracter) {
  const t = simplu(text).replace(/-/g, ' ').replace(/[?!.]+$/, '').replace(/,? (te rog|jarvis)$/, '').replace(/^(jarvis|te rog),? /, '');
  // Și imperativele scurte către el („vorbește mai puțin”, „răspunde mai scurt”, „fii mai serios”, „lasă glumele”), nu doar „ești…”/„vorbești…” (QA R4).
  const catreEl = t.split(' ').length <= 6 && /^(vorbeste|raspunde|raspunde mi|fii|vreau|lasa|renunta la|zi|spune|explica) /.test(t);
  if (!t || t.length > 260 || !(DESPRE_EL.test(t) || catreEl)) return null;
  if (/\b(scrie|trimite|deschide|cauta|fa mi|rezuma|tradu|document|mail|oferta|text(ul)?|postare|premiere)\b/.test(t)) return null; // o cerere de lucru, nu o părere despre el
  const p = PARERI.find(([, , re]) => re.test(t)); if (!p) return null;
  const [cheie, sens] = p, c = { ...IMPLICITE_IDEI.caracter, ...(acum ?? {}) }, era = c[cheie];
  const n = sens > 0 ? Math.min(100, cheie === 'umor' ? Math.max(era + 15, 70) : era + 20) : Math.max(0, era - 20), spus = NUME_SPUS[cheie];
  if (n === era) return { schimbare: null, raspuns: sens > 0 ? `${spus[0].toUpperCase() + spus.slice(1)} e deja la ${era}%, la maxim. Am înțeles mesajul: îl arăt mai des, dar tot sec.` : `${spus[0].toUpperCase() + spus.slice(1)} e deja la ${era}%, mai jos nu se poate.` };
  const ce = cheie === 'umor' ? (sens > 0 ? 'Ai dreptate, eram prea țeapăn.' : 'Bine, mai puține glume.') : cheie === 'vorbareata' ? (sens > 0 ? 'Bine, explic mai mult.' : 'Bine, mai pe scurt.') : sens > 0 ? 'Bine, spun lucrurile mai direct.' : 'Bine, cu mai mult tact.';
  return { schimbare: { caracter: { [cheie]: n } }, raspuns: `${ce} Am mutat ${spus} de la ${era}% la ${n}%; îl schimbi oricând din Setări › Voce.` };
}

/** Reglajele, spuse într-o frază. */
export function textReglaje(c = IMPLICITE_IDEI.caracter) {
  c = { ...IMPLICITE_IDEI.caracter, ...(c ?? {}) };
  return `Cât vorbesc: ${c.vorbareata}%, umor: ${c.umor}%, sinceritate: ${c.sinceritate}%, inițiativă: ${c.initiativa}%. Modul mut e ${c.mut ? 'pornit' : 'oprit'}.`;
}

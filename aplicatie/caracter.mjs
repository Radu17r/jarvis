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
const procent = (v, nume) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error(`${nume} trebuie să fie între 0 și 100%.`); return Math.round(n); };
const NUME = { vorbareata: 'Cât vorbește', umor: 'Umorul', sinceritate: 'Sinceritatea', initiativa: 'Inițiativa' };

/** Verifică o setare de aici și o scrie în `n`. Întoarce false dacă setarea nu e de aici. */
export function verificaIdei(k, v, n) {
  if (k === 'caracter') {
    if (!eObiect(v)) throw new Error('Reglajele lui Jarvis nu sunt bune.');
    for (const c of Object.keys(v)) if (!(c in IMPLICITE_IDEI.caracter)) throw new Error('Reglaj necunoscut.');
    for (const c of DIALURI) if (v[c] !== undefined) n.caracter[c] = procent(v[c], NUME[c]);
    if (v.mut !== undefined) n.caracter.mut = bool(v.mut, 'Răspunsul mut');
    return true;
  }
  if (k === 'insotitor') {
    if (!eObiect(v)) throw new Error('Setarea nu e bună.');
    for (const c of Object.keys(v)) if (!(c in IMPLICITE_IDEI.insotitor)) throw new Error('Setare necunoscută.');
    for (const c of ['pauze', 'predare', 'promisiuni', 'pregatite', 'intrebaCost']) if (v[c] !== undefined) n.insotitor[c] = bool(v[c], c);
    if (v.pragCost !== undefined) { const x = Number(v.pragCost); if (!Number.isFinite(x) || x < 0.05 || x > 50) throw new Error('Pragul de cost trebuie să fie între 0,05 și 50 de dolari.'); n.insotitor.pragCost = Math.round(x * 100) / 100; }
    return true;
  }
  return false;
}

/* ---------- Ce ajunge în instrucțiunile lui Jarvis ---------- */
const trepte = (x, l) => l.find(([pana]) => x <= pana)[1];
/** Câteva rânduri pentru instrucțiunile agenților, din reglajele de acum. Gol la valorile din fabrică, ca instrucțiunile să nu crească degeaba. */
export function promptCaracter(c = IMPLICITE_IDEI.caracter) {
  c = { ...IMPLICITE_IDEI.caracter, ...(c ?? {}) };
  const r = [];
  if (c.mut) r.push('Modul mut e pornit: răspunsul tău se arată doar scris, nu se citește cu voce. La comenzile simple răspunzi cu un cuvânt-două („Gata.”, „Pornit.”); la întrebări, doar rezultatul.');
  else if (c.vorbareata !== 50) r.push(trepte(c.vorbareata, [[15, 'Cât vorbești: cât mai puțin. Doar rezultatul, în câteva cuvinte sau o propoziție.'], [40, 'Cât vorbești: scurt. Una-două propoziții, fără introduceri.'], [70, 'Cât vorbești: obișnuit.'], [100, 'Cât vorbești: cu explicații. După rezultat, câteva rânduri despre de ce și ce urmează.']]));
  if (c.umor !== 20) r.push(trepte(c.umor, [[5, 'Umor: deloc. Fără glume.'], [35, 'Umor: rar, o remarcă seacă din când în când.'], [70, 'Umor: sec, ca TARS din Interstellar, fără să încurce lucrul.'], [100, 'Umor: glumeț, dar niciodată în acorduri, bani, erori sau vești proaste.']]) + ` (reglat la ${c.umor}%)`);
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
const INAINTE = /^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*)?(?:te rog\s+)?(?:pune|seteaza|regleaza|da|fa|set|put)?\s*/;
/**
 * O frază scurtă care schimbă reglajele: „Jarvis, umor la 30%”, „sinceritate 80 la sută”, „mod mut”, „ieși din modul mut”, „cum îți sunt reglajele?”.
 * Întoarce { schimbare, raspuns } sau null dacă fraza nu e una de felul ăsta. Nu ghicește: o frază lungă sau cu alt subiect nu se atinge.
 */
export function comandaCaracter(text, acum = IMPLICITE_IDEI.caracter) {
  const t = simplu(text); if (!t || t.length > 70) return null;
  const rest = t.replace(INAINTE, '').trim();
  if (/^(?:(?:porneste|activeaza|intra in|treci pe|treci in)\s+)?(?:mod(?:ul)? mut|raspuns(?:uri)?(?:le)? mute?|silent mode|mute mode)(?:\s+(?:pornit|on))?$/.test(rest) || /^(?:taci si executa|doar executa|fara voce)$/.test(rest)) return { schimbare: { caracter: { mut: true } }, raspuns: 'Gata. Răspund doar scris și cu un sunet scurt.' };
  if (/^(?:(?:opreste|dezactiveaza|iesi din|scoate)\s+(?:mod(?:ul)? mut|raspuns(?:uri)?(?:le)? mute?|silent mode|mute mode)|(?:mod(?:ul)? mut|silent mode)\s+(?:oprit|off)|vorbeste (?:din nou|iar)|poti vorbi|speak again|talk again)$/.test(rest)) return { schimbare: { caracter: { mut: false } }, raspuns: 'Bine, vorbesc din nou.' };
  if (/^(?:cum (?:iti )?sunt (?:setate )?(?:reglajele|butoanele)(?: tale)?|ce reglaje ai|reglajele tale|cat umor ai)$/.test(rest)) return { schimbare: null, raspuns: textReglaje(acum) };
  for (const [cheie, re] of CUVINTE) {
    const m = rest.match(new RegExp(`^${re.source}\\s*(?:la|pe|to|at|=|:)?\\s*(\\d{1,3})\\s*(?:%|la suta|procente|procent|percent)?$`)) ?? rest.match(new RegExp(`^(\\d{1,3})\\s*(?:%|la suta|procente|percent)\\s*(?:de |of )?${re.source}$`));
    if (!m) continue;
    const n = Number(m.slice(1).find((x) => /^\d{1,3}$/.test(x ?? '')));
    if (!(n >= 0 && n <= 100)) return { schimbare: null, raspuns: 'Reglajele merg între 0 și 100%.' };
    const spus = NUME_SPUS[cheie];
    return { schimbare: { caracter: { [cheie]: n } }, raspuns: `${spus[0].toUpperCase() + spus.slice(1)}: ${n}%.${cheie === 'umor' && n >= 90 ? ' Îmi pregătesc glumele.' : ''}` };
  }
  return null;
}
/** Reglajele, spuse într-o frază. */
export function textReglaje(c = IMPLICITE_IDEI.caracter) {
  c = { ...IMPLICITE_IDEI.caracter, ...(c ?? {}) };
  return `Cât vorbesc: ${c.vorbareata}%, umor: ${c.umor}%, sinceritate: ${c.sinceritate}%, inițiativă: ${c.initiativa}%. Modul mut e ${c.mut ? 'pornit' : 'oprit'}.`;
}

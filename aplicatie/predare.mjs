// „Unde am rămas?” și predarea de tură: un rezumat scurt, spus și scris, pe proiect sau peste tot: ce s-a făcut ultima dată, ce așteaptă acordul tău, ce urmează.
// Fără model și fără cost: totul se adună din ce știe deja Jarvis (istoricul, cronologia pe proiect, tabla de lucrări, clienții, tura de noapte).
// Dimineața, la prima folosire după o pauză lungă, îl poate spune singur (Setări › Notificări, oprit din start).

const ORA = 3_600_000, ZI = 24 * ORA;
const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const cand = (la, acum) => { const d = acum - Date.parse(la); if (d < ORA) return 'acum puțin'; if (d < ZI && new Date(la).getDate() === new Date(acum).getDate()) return 'azi la ' + new Date(la).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }); if (d < 2 * ZI) return 'ieri'; return `acum ${Math.round(d / ZI)} zile`; };

/** Fraza care cere rezumatul: „unde am rămas?”, „unde am rămas cu Site de prezentare?”, „predarea de tură”, „ce am lăsat neterminat”. Întoarce { proiect } sau null. */
export function prindeUndeAmRamas(text) {
  const t = simplu(text).replace(/[?!.„”"]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!t || t.length > 120) return null;
  const r = t.replace(/^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*,?\s*)?(?:te rog\s*,?\s*)?/, '').replace(/\s*,?\s*(?:te rog|jarvis|mersi)\s*$/, '').replace(/,$/, '').trim();
  const m = r.match(/^(?:unde (?:am|ramasesem|am ramas|rămăsesem)(?: ramas)?|unde ramasesem|predarea(?: de tura)?|predare(?: de tura)?|ce am lasat (?:neterminat|deschis)|where (?:did|was) i(?: leave off| left off)?|where did we leave off)(?:\s+(?:cu|la|pe|with|on)\s+(.{2,80}))?$/);
  return m ? { proiect: (m[1] ?? '').trim() } : null;
}

/**
 * Seara: „gata pe azi”, „gata pe azi cu Site de prezentare”, „am terminat pe azi; mâine: culorile la clipul doi”, „done for today”.
 * Întoarce { proiect, ramane } sau null. `ramane` e ce ai spus pentru mâine, dacă l-ai spus deja.
 */
export function prindeGataPeAzi(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (!t || t.length > 400) return null;
  // Dictarea pune punct sau semn de exclamare; omul mai adaugă „mersi”, „te rog”, „Jarvis” la coadă (QA R3). Se taie din text, la aceeași lungime.
  for (let i = 0; i < 4; i++) { const c = simplu(t).match(/(?:[\s.!?…]+|[\s,;]+(?:mersi|multumesc|merci|ms|te rog|jarvis|pa|noapte buna)[\s.!?…]*)$/); if (!c || !c[0].length) break; t = t.slice(0, t.length - c[0].length).trim(); }
  if (!t) return null;
  const s = simplu(t), m = s.match(/^(?:(?:hei|hey|ok|bun)\s+)?(?:jarvis\s*,?\s*)?(?:gata(?: (?:cu lucrul|de lucru))? pe (?:azi|ziua de azi|astazi)|am terminat pe (?:azi|astazi)|inchid (?:ziua|pe azi)|done for (?:today|the day)|that'?s it for today)(?:\s+(?:cu|la|with|on)\s+(?!maine\b)([^,;:.]{2,80}?)|\s+pe\s+(?!maine\b)([^,;:.]{2,80}?))??\s*(?:(?:[,;:.]\s*|\s+)(?:iar\s+)?(?:(?:pentru maine|maine)(?:\s*[:,-]?\s*ramane\b)?|ramane(?: pentru maine)?|tomorrow|for tomorrow)\s*[:,-]?\s*(.*))?$/d);
  if (!m) return null;
  // Numele și textul pentru mâine se iau din original (cu diacritice și majuscule), de la aceleași poziții.
  const din = (k) => (m[k] ? t.slice(...m.indices[k]).trim() : '');
  return { proiect: din(1) || din(2), ramane: din(3).replace(/[.!]+$/, '').slice(0, 300) };
}
/** „Mâine: …”, „pentru mâine: …”, „rămâne: …”: răspunsul la întrebarea de seară. Întoarce textul sau null. */
export function prindePentruMaine(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(), m = simplu(t).match(/^(?:pentru maine|maine|ramane(?: pentru maine)?|for tomorrow|tomorrow)\s*[:,-]\s*(.{3,300})$/);
  return m ? t.slice(t.length - m[1].length).replace(/[.!]+$/, '').trim() : null;
}
/**
 * Nota de predare de seară: ce s-a făcut azi (din cronologie sau din conversație) și ce rămâne pentru mâine. Fără model.
 * Întoarce { titlu, text, scurt, deschise } pentru cronologie.
 */
export function notaPredare({ proiect = '', ramane = '', istoric = [], cronologie = () => null, acum = Date.now() } = {}) {
  const azi = new Date(acum).toDateString(), deAzi = (la) => new Date(la).toDateString() === azi;
  let facute = proiect ? (cronologie(proiect)?.randuri ?? []).filter((r) => deAzi(r.la) && r.sursa !== 'predare').slice(0, 6).map((r) => peRand(r.titlu, 120)) : [];
  if (!facute.length) facute = lucrateRecent(istoric.filter((x) => deAzi(x.la)), proiect).reverse().map((x) => subiect(x.cerere));
  const text = [facute.length ? `Azi:\n${facute.map((x) => '• ' + x).join('\n')}` : 'Azi: nimic notat în conversație.', ramane ? `Rămâne pentru mâine: ${ramane}` : ''].filter(Boolean).join('\n\n');
  return { titlu: proiect ? `Predarea de azi: ${proiect}` : 'Predarea de azi', text, scurt: ramane ? `Am notat pentru mâine: ${peRand(ramane, 160)}.` : 'Am notat ce ai făcut azi.', deschise: ramane ? [ramane] : [] };
}

// Ce nu e lucru: setări, versiuni, calcule, „unde am rămas” însuși, mulțumiri, comenzi locale. Nu intră în „ultima dată ai lucrat la…”.
const MARUNT = /\b(unde am ramas|unde ramasesem|gata pe azi|^memento|umor|reglaj|mod(ul)? mut|vorbeste din nou|ce versiune|cat am cheltuit|cat mai am|repeta|analiza|ce ai zis|ce ora|cat e ceasul|vizionare|subtitrare|multumesc|mersi|salut|buna ziua|bun gasit|test(ez)?$)\b|^(da|nu|ok|bine|super|perfect|gata)\b|^cat (fac|e|face) [\d(]/;
/** Ce s-a lucrat de fapt, din istoric: fără anunțuri, erori, răspunsuri locale și lucruri mărunte. Cele mai noi întâi. */
export function lucrateRecent(istoric = [], numeP = '') {
  return istoric.filter((x) => !x.anunt && !x.eroare && x.cerere && x.model !== 'Fără model' && !MARUNT.test(simplu(x.cerere).replace(/^(?:jarvis\s*,?\s*)/, '').replace(/[?!.]+$/, '')) && simplu(x.cerere).split(' ').length >= 3
    && (!numeP || simplu(x.cerere + ' ' + x.raspuns).includes(simplu(numeP)))).slice(-6).reverse();
}
// Subiectul unei cereri, fără „Jarvis,”, fără semnele de la capăt și fără ghilimele: „oferta pentru client”, nu tot schimbul.
const subiect = (c) => { const t = String(c ?? '').replace(/^\s*(?:hei|ok)?\s*jarvis\s*[,.!]?\s*/i, '').replace(/[„”"«»]/g, '').replace(/[?!.…]+\s*$/, '').trim(); return peRand(t.charAt(0).toLowerCase() + t.slice(1), 70); };
const cuPunct = (t) => (/[.!?…]$/.test(t) ? t : t + '.');

/**
 * Rezumatul. `date` vine de la server, ca funcția să se poată proba fără disc:
 *   istoric: ultimele schimburi { la, cerere, raspuns, eroare, anunt, model }
 *   cronologie(proiect): rândurile unui proiect (cronologie-proiect.mjs), cele mai noi întâi
 *   proiecte: proiectele cu activitate { nume, stadiu, ultima }
 *   acorduri: cererile de acord deschise acum { titlu }
 *   lucrari: tabla de lucrări { titlu, stare, fel, detalii }
 *   amintiri: ce e de făcut la clienți { text } (cele mai urgente întâi)
 *   mementouri: promisiunile confirmate, încă deschise { text, termen }
 *   noapte: { taskuri, ruleaza }
 *   predare: nota de seară { la, proiect, ramane }
 * Întoarce { scurt, text, detalii, proiect }: `scurt` și `text` sunt 2–4 propoziții (ce s-a lucrat, pasul următor, ce te așteaptă), `detalii` e lista pentru foaie.
 * Pasul următor, în ordine: ce ai lăsat la „gata pe azi”, mementourile de azi și de mâine, apoi pașii deschiși ai proiectului. Stadiul unui proiect nu e un pas.
 */
export function undeAmRamas({ proiect = '', istoric = [], cronologie = () => null, proiecte = [], acorduri = [], lucrari = [], amintiri = [], mementouri = [], noapte = null, predare = null, acum = Date.now() } = {}) {
  const sectiuni = [], spus = [];
  const p = proiect ? proiecte.find((x) => simplu(x.nume) === simplu(proiect)) ?? proiecte.find((x) => x.nume && (simplu(x.nume).includes(simplu(proiect)) || simplu(proiect).includes(simplu(x.nume)))) : null;
  const numeP = p?.nume || proiect;
  // Ce s-a lucrat: din cronologia proiectului sau, fără proiect, din conversație (fără lucrurile mărunte).
  let ultime = [], subiecte = [];
  if (numeP) { const c = (cronologie(numeP)?.randuri ?? []).filter((r) => r.sursa !== 'predare').slice(0, 4); ultime = c.map((r) => `${cand(r.la, acum)}: ${peRand(r.titlu, 120)}`); subiecte = c.slice(0, 2).map((r) => subiect(r.titlu)); }
  if (!ultime.length) { const l = lucrateRecent(istoric, numeP); ultime = l.slice(0, 4).map((x) => `${cand(x.la, acum)}: ${subiect(x.cerere)}`); subiecte = l.slice(0, 2).map((x) => subiect(x.cerere)); }
  if (subiecte.length) { sectiuni.push(['Ultima dată', ultime]); spus.push(`Ultimele lucruri${numeP ? ` la ${numeP}` : ''}: ${subiecte.join('; ')}.`); }
  else spus.push(numeP ? `Nu găsesc nimic recent despre ${numeP}.` : 'Nu am încă nimic de lucru recent în conversație.');
  // Pasul următor.
  const urm = [], azi = new Date(acum).toLocaleDateString('sv-SE'), maine = new Date(acum + ZI).toLocaleDateString('sv-SE');
  let pas = '';
  const predareBuna = predare?.ramane && acum - Date.parse(predare.la) < 3 * ZI && (!numeP || !predare.proiect || simplu(predare.proiect) === simplu(numeP));
  if (predareBuna) {
    const deAzi = new Date(predare.la).toLocaleDateString('sv-SE') === azi, unde = predare.proiect && !numeP ? ` (${predare.proiect})` : '';
    pas = deAzi ? `Pentru mâine ai lăsat${unde}: ${peRand(predare.ramane, 160)}` : `Ai lăsat pentru azi${unde}: ${peRand(predare.ramane, 160)}`; urm.push(pas);
  }
  const mem = mementouri.filter((m) => m?.text && m.termen && m.termen <= maine && !prindeGataPeAzi(m.text.replace(/^memento:\s*/i, '')) && !(predareBuna && simplu(m.text).includes(simplu(predare.ramane))) && (!numeP || simplu(m.text).includes(simplu(numeP).split(' ')[0]))).slice(0, 3);
  urm.push(...mem.map((m) => `${m.termen <= azi ? 'Azi' : 'Mâine'}: ${peRand(m.text, 140)}`));
  if (!pas && mem.length) pas = `${mem[0].termen <= azi ? 'Azi ai de făcut' : 'Mâine ai de făcut'}: ${peRand(mem[0].text, 140)}`;
  const deschise = numeP ? (cronologie(numeP)?.randuri ?? []).filter((r) => r.sursa !== 'predare' || !predareBuna).flatMap((r) => r.deschise ?? []).slice(0, 3) : [];
  urm.push(...deschise.map((d) => peRand(d, 160)));
  if (!pas && deschise.length) pas = `Următorul pas: ${peRand(deschise[0], 140)}`;
  const am = (numeP ? amintiri.filter((a) => simplu(a.text).includes(simplu(numeP).split(' ')[0])) : amintiri).slice(0, 3).map((a) => peRand(a.text, 160));
  urm.push(...am); if (!pas && am.length) pas = `Următorul pas: ${am[0]}`;
  if (!numeP && noapte?.taskuri) urm.push(noapte.taskuri === 1 ? 'O lucrare e pregătită pentru tura de noapte.' : `${noapte.taskuri} lucrări sunt pregătite pentru tura de noapte.`);
  if (pas) spus.push(cuPunct(pas));
  if (urm.length) sectiuni.push(['Ce urmează', urm]);
  // Ce te așteaptă acum: acordurile și lucrările care rulează, într-o singură propoziție.
  const vii = lucrari.filter((l) => l.stare === 'ruleaza' || l.stare === 'asteapta'), gata = lucrari.filter((l) => l.stare === 'gata' || l.stare === 'eroare').slice(0, 3);
  const asteapta = [acorduri.length === 1 ? 'un acord te așteaptă' : acorduri.length ? `${acorduri.length} acorduri te așteaptă` : '', vii.length === 1 ? `rulează ${peRand(vii[0].titlu, 60)}` : vii.length ? `${vii.length} lucrări rulează` : ''].filter(Boolean);
  if (asteapta.length) spus.push(cuPunct(asteapta.join('; ').replace(/^./, (c) => c.toUpperCase())));
  if (acorduri.length) sectiuni.push(['Așteaptă acordul tău', acorduri.map((a) => peRand(a.titlu, 160))]);
  if (vii.length || gata.length) sectiuni.push(['Lucrări', [...vii.map((l) => `${peRand(l.titlu, 100)}: ${l.stare === 'ruleaza' ? 'rulează' : 'așteaptă'}`), ...gata.map((l) => `${peRand(l.titlu, 100)}: ${l.stare === 'gata' ? 'gata' : 'eroare'}`)]]);
  if (spus.length < 4 && !numeP && noapte?.taskuri) spus.push(urm.at(-1));
  if (p?.stadiu) sectiuni.push(['Stadiul proiectului', [peRand(p.stadiu, 200)]]);
  const titlu = numeP ? `Unde ai rămas cu ${numeP}` : 'Unde ai rămas', scurt = spus.slice(0, 4).join(' ');
  return { titlu, scurt, text: scurt, detalii: sectiuni.map(([t, l]) => `${t}:\n${l.map((x) => '• ' + x).join('\n')}`).join('\n\n'), proiect: numeP, gasit: !!p || ultime.length > 0 };
}

/** Dimineața: prima mișcare după o pauză lungă (PC deblocat, întors la birou). `inactivSec`: cât n-a atins tastatura; `ultimaZi`: ziua ultimei predări spuse. */
export function ePrimaDinZi({ inactivSec, acum = Date.now(), ultimaZi = '', pauzaMin = 4 * 3600 }) {
  const d = new Date(acum), zi = d.toLocaleDateString('sv-SE');
  return inactivSec >= pauzaMin && d.getHours() >= 5 && d.getHours() < 13 && ultimaZi !== zi;
}

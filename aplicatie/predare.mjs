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
  const r = t.replace(/^(?:(?:hei|hey|ok)\s+)?(?:jarvis\s*,?\s*)?/, '');
  const m = r.match(/^(?:unde (?:am|ramasesem|am ramas|rămăsesem)(?: ramas)?|unde ramasesem|predarea(?: de tura)?|predare(?: de tura)?|ce am lasat (?:neterminat|deschis)|where (?:did|was) i(?: leave off| left off)?|where did we leave off)(?:\s+(?:cu|la|pe|with|on)\s+(.{2,80}))?$/);
  return m ? { proiect: (m[1] ?? '').trim() } : null;
}

/**
 * Seara: „gata pe azi”, „gata pe azi cu Site de prezentare”, „am terminat pe azi; mâine: culorile la clipul doi”, „done for today”.
 * Întoarce { proiect, ramane } sau null. `ramane` e ce ai spus pentru mâine, dacă l-ai spus deja.
 */
export function prindeGataPeAzi(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (!t || t.length > 400) return null;
  const s = simplu(t), m = s.match(/^(?:(?:hei|hey|ok|bun)\s+)?(?:jarvis\s*,?\s*)?(?:gata(?: (?:cu lucrul|de lucru))? pe (?:azi|ziua de azi|astazi)|am terminat pe (?:azi|astazi)|inchid (?:ziua|pe azi)|done for (?:today|the day)|that'?s it for today)(?:\s+(?:cu|la|pe|with|on)\s+([^,;:.]{2,80}))?\s*(?:[,;:.]\s*(?:iar\s+)?(?:pentru maine|maine|ramane(?: pentru maine)?|tomorrow|for tomorrow)\s*[:,-]?\s*(.*))?$/d);
  if (!m) return null;
  // Numele și textul pentru mâine se iau din original (cu diacritice și majuscule), de la aceleași poziții.
  const din = (k) => (m[k] ? t.slice(...m.indices[k]).trim() : '');
  return { proiect: din(1), ramane: din(2).replace(/[.!]+$/, '').slice(0, 300) };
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
  if (!facute.length) facute = istoric.filter((x) => !x.anunt && !x.eroare && x.cerere && deAzi(x.la) && (!proiect || simplu(x.cerere + ' ' + x.raspuns).includes(simplu(proiect)))).slice(-6).map((x) => peRand(x.cerere, 120));
  const text = [facute.length ? `Azi:\n${facute.map((x) => '• ' + x).join('\n')}` : 'Azi: nimic notat în conversație.', ramane ? `Rămâne pentru mâine: ${ramane}` : ''].filter(Boolean).join('\n\n');
  return { titlu: proiect ? `Predarea de azi: ${proiect}` : 'Predarea de azi', text, scurt: ramane ? `Am notat pentru mâine: ${peRand(ramane, 160)}.` : 'Am notat ce ai făcut azi.', deschise: ramane ? [ramane] : [] };
}

/**
 * Rezumatul. `date` vine de la server, ca funcția să se poată proba fără disc:
 *   istoric: ultimele schimburi { la, cerere, raspuns, eroare, anunt, proiect }
 *   cronologie(proiect): rândurile unui proiect (cronologie-proiect.mjs), cele mai noi întâi
 *   proiecte: proiectele cu activitate { nume, stadiu, ultima }
 *   acorduri: cererile de acord deschise acum { titlu }
 *   lucrari: tabla de lucrări { titlu, stare, fel, detalii }
 *   amintiri: ce e de făcut la clienți { text } (cele mai urgente întâi)
 *   noapte: { taskuri, ruleaza }
 * Întoarce { scurt, text, proiect }: `scurt` se spune cu voce, `text` e cel scris.
 */
export function undeAmRamas({ proiect = '', istoric = [], cronologie = () => null, proiecte = [], acorduri = [], lucrari = [], amintiri = [], noapte = null, predare = null, acum = Date.now() } = {}) {
  const sectiuni = [], spus = [];
  const p = proiect ? proiecte.find((x) => simplu(x.nume) === simplu(proiect)) ?? proiecte.find((x) => x.nume && (simplu(x.nume).includes(simplu(proiect)) || simplu(proiect).includes(simplu(x.nume)))) : null;
  const numeP = p?.nume || proiect;
  // Ultimele acțiuni: din cronologia proiectului sau, fără proiect, din conversație.
  let ultime = [];
  if (numeP) { const c = cronologie(numeP); ultime = (c?.randuri ?? []).slice(0, 4).map((r) => `${cand(r.la, acum)}: ${peRand(r.titlu, 120)}${r.text ? ' — ' + peRand(r.text, 140) : ''}`); }
  if (!ultime.length) {
    const ale = istoric.filter((x) => !x.anunt && !x.eroare && x.cerere && x.model !== 'Fără model' && (!numeP || simplu(x.cerere + ' ' + x.raspuns).includes(simplu(numeP)))).slice(-4).reverse();
    ultime = ale.map((x) => `${cand(x.la, acum)}: ${peRand(x.cerere, 110)}${x.raspuns ? ' — ' + peRand(String(x.raspuns).split(/\n\s*\n/)[0], 140) : ''}`);
  }
  if (ultime.length) { sectiuni.push(['Ultima dată', ultime]); { const u = peRand(ultime[0].replace(/^[^:]+:\s*/, ''), 140); spus.push(`Ultima dată${numeP ? ` la ${numeP}` : ''}: ${u}${/[.!?…]$/.test(u) ? '' : '.'}`); } }
  else spus.push(numeP ? `Nu găsesc nimic recent despre ${numeP}.` : 'Nu am încă nimic recent în conversație.');
  // Ce așteaptă acordul.
  if (acorduri.length) { sectiuni.push(['Așteaptă acordul tău', acorduri.map((a) => peRand(a.titlu, 160))]); spus.push(acorduri.length === 1 ? 'Un acord te așteaptă.' : `${acorduri.length} acorduri te așteaptă.`); }
  // Lucrările în curs sau terminate de curând.
  const vii = lucrari.filter((l) => l.stare === 'ruleaza' || l.stare === 'asteapta'), gata = lucrari.filter((l) => l.stare === 'gata' || l.stare === 'eroare').slice(0, 3);
  if (vii.length || gata.length) sectiuni.push(['Lucrări', [...vii.map((l) => `${peRand(l.titlu, 100)}: ${l.stare === 'ruleaza' ? 'rulează' : 'așteaptă'}${l.detalii ? ' (' + peRand(l.detalii, 60) + ')' : ''}`), ...gata.map((l) => `${peRand(l.titlu, 100)}: ${l.stare === 'gata' ? 'gata' : 'eroare'}`)]]);
  if (vii.length) spus.push(vii.length === 1 ? `Rulează: ${peRand(vii[0].titlu, 60)}.` : `${vii.length} lucrări rulează.`);
  // Pasul următor: stadiul din registru, apoi ce e de făcut la clienți, apoi ce a rămas deschis în cronologie.
  const urm = [];
  // Ce ai lăsat aseară pentru azi (nota de predare, cel mult trei zile), pe primul loc.
  const lasat = predare?.ramane && acum - Date.parse(predare.la) < 3 * ZI && (!numeP || !predare.proiect || simplu(predare.proiect) === simplu(numeP)) ? `Ai lăsat pentru azi${predare.proiect && !numeP ? ` (${predare.proiect})` : ''}: ${peRand(predare.ramane, 200)}` : null;
  if (lasat) urm.push(lasat);
  if (p?.stadiu) urm.push(peRand(p.stadiu, 200));
  const deschise = numeP ? (cronologie(numeP)?.randuri ?? []).filter((r) => r.sursa !== 'predare' || !lasat).flatMap((r) => r.deschise ?? []).slice(0, 3) : [];
  urm.push(...deschise.map((d) => peRand(d, 160)));
  const am = (numeP ? amintiri.filter((a) => simplu(a.text).includes(simplu(numeP).split(' ')[0])) : amintiri).slice(0, 3).map((a) => peRand(a.text, 160));
  urm.push(...am);
  if (!numeP && noapte?.taskuri) urm.push(noapte.taskuri === 1 ? 'O lucrare e pregătită pentru tura de noapte.' : `${noapte.taskuri} lucrări sunt pregătite pentru tura de noapte.`);
  if (!numeP && !urm.length) urm.push(...proiecte.filter((x) => x.nume).slice(0, 3).map((x) => `${x.nume}${x.stadiu ? ': ' + peRand(x.stadiu, 120) : ''} (${cand(x.ultima, acum)})`));
  if (urm.length) { sectiuni.push(['Ce urmează', urm]); spus.push(`Următorul pas: ${peRand(urm[0], 140)}${/[.!?]$/.test(urm[0]) ? '' : '.'}`); }
  const titlu = numeP ? `Unde ai rămas cu ${numeP}` : 'Unde ai rămas';
  const text = [spus.join(' '), ...sectiuni.map(([t, l]) => `${t}:\n${l.map((x) => '• ' + x).join('\n')}`)].join('\n\n');
  return { titlu, scurt: spus.join(' '), text, proiect: numeP, gasit: !!p || ultime.length > 0 };
}

/** Dimineața: prima mișcare după o pauză lungă (PC deblocat, întors la birou). `inactivSec`: cât n-a atins tastatura; `ultimaZi`: ziua ultimei predări spuse. */
export function ePrimaDinZi({ inactivSec, acum = Date.now(), ultimaZi = '', pauzaMin = 4 * 3600 }) {
  const d = new Date(acum), zi = d.toLocaleDateString('sv-SE');
  return inactivSec >= pauzaMin && d.getHours() >= 5 && d.getHours() < 13 && ultimaZi !== zi;
}

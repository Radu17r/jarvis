// Routerul lui Jarvis: prima trecere, cu reguli locale (0 tokeni, sub 1 ms).
// Când regulile nu sunt sigure, `sigur` e false: acolo decide un model mic. Lista de agenți vine din configurare.

// Scara: de la gratuit la capacitatea maximă. Nimic nu e interzis, doar ales.
export const TREPTE = [
  { model: 'Local',      effort: null,     treapta: 0 },
  { model: 'Haiku 5.5',  effort: 'low',    treapta: 1 },
  { model: 'Sonnet 5.5', effort: 'medium', treapta: 2 },
  { model: 'Opus 5.5',   effort: 'medium', treapta: 3 },
  { model: 'Opus 5.5',   effort: 'xhigh',  treapta: 3 },
  { model: 'Fable 5.2',  effort: 'high',   treapta: 4 },
  { model: 'Fable 5.2',  effort: 'max',    treapta: 4 },
];

export const curata = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// Recunoașterea în română aude „Jarvis" în multe feluri: Djarvis, Jervis, Ciarvis, Jarviz, „jar vis".
const distanta = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let stanga = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const sus = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, stanga + (a[i - 1] === b[j - 1] ? 0 : 1)); stanga = sus; }
  }
  return d[b.length];
};
const eNumele = (c) => c.length >= 4 && c.length <= 8 && (c.startsWith('jarv') || distanta(c, 'jarvis') <= 1 || (/^[jgdch]/.test(c) && /rv|rw|vis/.test(c) && distanta(c, 'jarvis') <= 2));
/** Dacă textul îl cheamă pe Jarvis, întoarce ce urmează după nume (poate fi gol); altfel null. */
export function cheamaJarvis(text) {
  const bucati = text.trim().split(/\s+/), simple = bucati.map((b) => curata(b).replace(/[^a-z]/g, ''));
  for (let i = 0; i < bucati.length; i++) {
    const lungime = eNumele(simple[i]) ? 1 : i + 1 < bucati.length && eNumele(simple[i] + simple[i + 1]) ? 2 : 0;
    if (lungime) return bucati.slice(i + lungime).join(' ').replace(/^[\s,.!?;:-]+/, '').trim();
  }
  return null;
}

/* ---------- Textul rostit: numele corect și punctuația ---------- */
// Recunoașterea scrie uneori „Charles”, „Charlie”, „Jervis”, „Jar vis” în loc de „Jarvis”. Se corectează doar ca nume: la început (și după „hei”, „ok”),
// după cuvintele cu care omul i se adresează („mersi Charles”, „setările lui Charles”) sau când forma e aproape de „Jarvis” (eNumele).
const AUZIT_GRESIT = new Set(['charles', 'charlie', 'sharles', 'jarvi', 'jarvas', 'giarvis', 'djarvis', 'ciarvis', 'jervis', 'jarviz', 'jarvys', 'jarwis', 'garvis', 'jarvisu', 'jarvice', 'jarviss']);
const INAINTE_DE_NUME = new Set(['hei', 'hey', 'ok', 'okay', 'salut', 'mersi', 'multumesc', 'lui', 'setarile', 'pa', 'buna', 'alo', 'da', 'nu', 'bine', 'auzi', 'asculta']);
/** Textul cu „Jarvis” scris corect acolo unde recunoașterea l-a stâlcit ca nume. Restul rămâne neatins. */
export function corecteazaNumele(text) {
  const b = String(text ?? '').split(/(\s+)/), cuv = [];
  for (let i = 0; i < b.length; i++) if (b[i].trim()) cuv.push(i);
  const simplu = (i) => curata(b[i]).replace(/[^a-z]/g, ''), pastreaza = (i, nou) => { b[i] = b[i].replace(/^[^\p{L}]*/u, (m) => m).replace(/[\p{L}]+(?:-[\p{L}]+)?/u, nou); };
  for (let k = 0; k < cuv.length; k++) {
    const i = cuv[k], w = simplu(i), prev = k ? simplu(cuv[k - 1]) : '', laInceput = k === 0 || (k === 1 && ['hei', 'hey', 'ok', 'okay', 'salut', 'buna', 'alo'].includes(prev));
    // „jar vis” în două bucăți
    if (k + 1 < cuv.length && w === 'jar' && /^vis\b/.test(simplu(cuv[k + 1]))) { pastreaza(i, 'Jarvis'); b[cuv[k + 1]] = b[cuv[k + 1]].replace(/^vis/i, ''); b[i + 1] = b[cuv[k + 1]] ? b[i + 1] : ''; continue; }
    if (w === 'jarvis') { if (b[i].includes('jarvis')) pastreaza(i, 'Jarvis'); continue; }
    const aproape = w !== 'jarvis' && eNumele(w) && w.length >= 5;
    // „Charles”, „Charlie” sunt și nume adevărate: doar la început, după „hei”, „mersi”, „lui”, „setările” sau urmate de virgulă. Formele stâlcite („Jervis”), oriunde.
    const nume = ['charles', 'charlie', 'sharles'].includes(w);
    if ((AUZIT_GRESIT.has(w) || aproape) && (!nume || laInceput || INAINTE_DE_NUME.has(prev) || /,\s*$/.test(b[i]))) pastreaza(i, 'Jarvis');
  }
  return b.join('').replace(/\s+/g, ' ').trim();
}
// Punctuația: dacă recunoașterea a pus-o deja (Chrome, Whisper, Android 13+), rămâne a ei; altfel una simplă, fără model: majusculă,
// virgulă după „Jarvis” de la început și înainte de „dar”, „iar”, „însă”, „că”, semnul întrebării după cuvintele de întrebare, altfel punct.
const INTREBARE = /^(ce|cum|cand|unde|de ce|cine|care|cat|cata|cati|cate|poti|poate|puteti|ai|aveti|este|e|esti|sunt|stii|stiti|vrei|exista|oare|mai ai|mai e|nu-i|nu e|imi poti|ma poti|imi spui|imi zici|il|o|se poate|merge|pot|putem|trebuie sa)\b/;
export function punctueaza(text) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (!t) return t;
  const areDeja = /[.?!,;:]/.test(t);
  if (!areDeja) {
    t = t.replace(/^((?:hei |hey |ok )?jarvis)(?=\s)/i, '$1,');
    t = t.replace(/\s(dar|iar|însă|insa|că|deci)\s/gi, (m, c) => `, ${c} `).replace(/,\s*,/g, ',');
    const corp = curata(t.replace(/^((?:hei |hey |ok )?jarvis),?\s*/i, ''));
    t += corp && INTREBARE.test(corp) ? '?' : '.';
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** Ce pleacă din vorbire: numele corect, apoi punctuația. */
export const textRostit = (t) => punctueaza(corecteazaNumele(t));

/* ---------- Sfârșitul vorbirii după sens, nu doar după ceas ---------- */
// O frază cu cel puțin trei cuvinte care nu se termină într-un cuvânt de legătură („și”, „pentru”, „când”) sau într-un „ăă” e, foarte probabil, încheiată:
// pleacă după o tăcere scurtă (`scurtSens`, ~0,6 s). Altfel se așteaptă ca până acum (`scurt`, sau `lung` cât recunoașterea mai are text provizoriu).
const LEGATURI = new Set(['si', 'sau', 'dar', 'ca', 'de', 'la', 'pe', 'cu', 'in', 'din', 'pentru', 'care', 'apoi', 'daca', 'cand', 'sa', 'iar', 'ori', 'ci', 'spre', 'despre', 'fara', 'prin', 'dupa', 'pana', 'catre', 'ce', 'cum', 'unde', 'cat', 'al', 'ai', 'ale', 'a', 'lui', 'un', 'o', 'niste', 'mai', 'foarte', 'cel', 'cea', 'cei', 'cele', 'adica', 'deci', 'gen', 'and', 'or', 'but', 'the', 'to', 'of', 'with', 'for', 'if', 'when', 'that', 'a', 'an']);
const EZITARE = /^(a{2,}|e{2,}|m{2,}|hm+|hmm+|aham?|ă+)$/;
/** Fraza pare încheiată: cel puțin trei cuvinte, ultimul nu e de legătură și nu e o ezitare. */
export function frazaIncheiata(text) {
  const c = curata(String(text ?? '')).replace(/[^a-z0-9\s'-]/g, ' ').split(/\s+/).filter(Boolean);
  if (c.length < 3) return false;
  const u = c.at(-1); return !LEGATURI.has(u) && !EZITARE.test(u);
}
/**
 * Cât se așteaptă după ultimul cuvânt auzit. `provizoriu`: recunoașterea mai are text nefinal. `tacere`: ce a învățat calculatorul (vorbire.mjs).
 * La o frază încheiată întoarce și `speculativ`: după câte ms poate pleca cererea dinainte, anulată dacă mai vine vorbire până la `ms`.
 */
export function asteptareTacere({ text, provizoriu = false, tacere = {} }) {
  const t = { scurt: 1200, lung: 2000, scurtSens: 600, ...tacere }; // 2.0.6: 1400/2200/700 → 1200/2000/600, răspunsul pornește mai repede după o frază încheiată
  if (provizoriu) return { ms: t.lung, sens: false, speculativ: null };
  if (!frazaIncheiata(text)) return { ms: t.scurt, sens: false, speculativ: null };
  return { ms: t.scurtSens, sens: true, speculativ: Math.max(300, t.scurtSens - 350) };
}

// Început de cuvânt, ca „site" să nu prindă „vizite", dar „secvent" să prindă „secvența".
const are = (t, cheie) => new RegExp('(^|[^a-z0-9])' + cheie.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t);
const areUna = (t, lista) => lista.find((c) => are(t, c));

const APLICATII = ['premiere', 'premier', 'lightroom', 'photoshop', 'word', 'topaz', 'blender', 'chrome', 'edge', 'spotify', 'excel', 'powerpoint', 'notepad', 'after effects', 'davinci', 'resolve', 'explorer'];

// Cereri care se fac pe ecran, cu mouse-ul și tastatura, nu cu o comandă: locul („pe ecran”, „în fereastra asta”), gestul („apasă pe”, „dă click”) sau o aplicație în care se lucrează („scrie în Notepad”).
const IN_APLICATIE = '(notepad|word|excel|powerpoint|paint|photoshop|lightroom|premiere|blender|chrome|edge|browser|explorer|setari|settings|calculator|spotify|whatsapp|outlook|teams|discord|telegram)';
const PE_ECRAN = [
  /\b(pe|de pe) (ecran(ul)?( meu)?|desktop|monitor(ul)?)\b/, /\b(in|din) fereastra\b|\bfereastra (asta|aceasta|din fata|deschisa|activa)\b/, /\bunde e (mouse|cursor)/, /\bce (e|este|vezi|scrie|apare|am) (pe ecran|aici|in fata)\b|\bce e gresit aici\b|\buita te (pe|la) (ecran|fereastra|ce)\b/,
  /^(te rog )?(apasa|da click|da clic|fa click|fa clic|click|clic|dublu click|deruleaza|tasteaza|bifeaza|debifeaza|muta mouse|misca mouse)\b/,
  /\b(apasa|deschide|scrie|cauta|arata|deruleaza|inchide|selecteaza|completeaza|lipeste|fa)\b.*\b(pe|de pe) (calculator(ul)?|pc|laptop)\b/,
  new RegExp('\\b(deschide|scrie|cauta|apasa|pune|lipeste|completeaza|selecteaza|tasteaza|citeste)\\b.+\\b(in|din) (aplicatia |programul )?' + IN_APLICATIE + '\\b'),
];
// Întrebări la care Jarvis doar se uită la ecran și răspunde („ce e pe ecran?”, „ce scrie în fereastra asta?”): un singur pas, fără apăsat și fără scris.
const DOAR_PRIVIT = /\bce (e|este|vezi|scrie|apare|am) (pe ecran|aici|in fata)\b|\bce e gresit aici\b|\buita.te (pe|la) (ecran|fereastra|ce)\b|\bunde e (mouse|cursor)|\bce (e|este|vezi|scrie|apare) (in|pe|din) (fereastra|ecranul|desktop|monitor)/;
// Calculatorul numit în cerere: locul („pe calculator”, „pe PC”) sau o aplicație care există doar pe calculator („în Premiere”).
const SPUNE_PC = /\b(pe|de pe|din|in|la) (calculator(ul)?|pc(-ul|ul)?|laptop(ul)?|desktop|monitor(ul)?|windows)\b|\b(premiere|premier pro|after effects|davinci|resolve|blender|topaz|photoshop|lightroom|notepad|explorer|powershell|terminal)\b/;
// Ce se face pe un aparat, nu cu o căutare: un gest la început („deschide…”, „apasă…”) sau un lucru care ține de aparat (alarme, notificări, ecran, lanternă).
const LA_TELEFON = /^(te rog )?(deschide|porneste|inchide|apasa|da (click|clic)|fa (click|clic)|click|clic|deruleaza|tasteaza|seteaza|aprinde|stinge|suna|mareste|micsoreaza|activeaza|dezactiveaza|intra in|mergi (la|in))\b|\b(alarm(a|e|ele|ei)|ceas(ul)? (desteptator|cu alarma)|notificar(e|i|ile)|ecran(ul)?|aplicati(a|ile)|lantern(a|ei)|volum(ul)?|nu deranja|cronometr(u|ul)|wi-?fi|bluetooth|luminozitate(a)?)\b/;
// De pe calculator, telefonul pomenit nu ajunge: trebuie și un gest pe el („verifică”, „citește”, „ce am pe…”). Întrebările despre telefoane (știri, prețuri, modele) nu țin de telefonul lui.
const GEST_TELEFON = /\b(verifica|uita.te|vezi|citeste|arata(.mi)?|cauta|trimite|scrie|fa|ia|porneste|opreste|ce (e|am|scrie|apare|vezi))\b/;
const DESPRE_TELEFOANE = /\b(telefoane(le)?|smartphone|cost(a|ul)?|pret(ul)?|cumpar|husa|lansa(t|re)|a scos|au scos|scoate|recenzi|compara|mai bun|merita|model(ul|e)? no(u|i))\b/;
const PARERE_DESPRE_EL = /\b(esti|vorbesti|raspunzi|te porti)\b[^.?!]*\b(prea|deloc|nu prea|ciudat|altfel|la fel)\b|\bmi se pare ca (esti|vorbesti|raspunzi|nu s.?a schimbat)\b|\b(umorul|felul) (tau|din vorbirea ta|in care vorbesti|cum vorbesti)\b/;
const SCHIMBA_CEVA = /\b(apasa|click|clic|deruleaza|tasteaza|bifeaza|debifeaza|muta|misca|deschide|inchide|porneste|completeaza|lipeste|selecteaza|trimite|sterge|salveaza|rezolva|repara|corecteaza|schimba|modifica|instaleaza)\b|(?<!\bce )\bscrie (in|pe)\b|\b(apoi|dupa aceea|si dupa|iar la final)\b/;

const REGULI = [
  { nivel: 5, motiv: 'lucrare lungă, cu mulți pași', chei: ['de la zero', 'montaj complet', 'tot montajul', 'videoclipul intreg', 'tot videoclipul', 'construieste', 'pipeline', 'tot proiectul', 'aplicatie noua', 'site nou', 'refa tot'] },
  { nivel: 4, motiv: 'cere analiză și verificări', chei: ['analizeaza', 'strategie', 'de ce nu merge', 'nu merge', 'nu porneste', 'nu functioneaza', 'depaneaza', 'audit', 'planific', 'plan pentru', 'optimizeaza', 'compara toate', 'arhitectura', 'verifica tot'] },
  { nivel: 3, motiv: 'lucru în aplicație, câțiva pași', chei: ['monteaza', 'taie', 'color', 'grade', 'sincron', 'subtitr', 'editeaza', 'contract', 'oferta', 'modifica', 'repara', 'configureaza', 'secvent', 'retuseaza', 'pune', 'schimba', 'seteaza'] },
  { nivel: 2, motiv: 'redactare sau căutare obișnuită', chei: ['rezum', 'scrie', 'raspunde la', 'cauta', 'gaseste', 'compara', 'tradu', 'descriere', 'verifica', 'posteaza', 'sorteaza', 'organizeaza', 'instaleaza', 'conecteaza'] },
  { nivel: 1, motiv: 'întrebare scurtă', chei: ['ce e ', 'ce inseamna', 'cat e', 'cat costa', 'cati ', 'cate ', 'cat am ', 'cat mai am', 'cine', 'cand', 'unde', 'cum e', 'cum va fi', 'am mail', 'ce mai am', 'bate vantul', 'ploua', 'status', 'in ce stadiu', 'lista'] },
];

/**
 * Echipa pe niveluri: agentul cu cheia cea mai lungă, apoi coborârea la cel mai adânc sub-agent care se potrivește.
 * Doi copii la fel de potriviți: rămâne la părinte. Un grup (Mail, Calculator) nu lucrează singur: merge la singurul copil activ sau la cel implicit;
 * altfel întoarce `intreaba` (copiii între care trebuie ales, cu o întrebare de un rând). Agenții „după conectare” (val 2) nu primesc cereri singuri.
 */
export function alegeInEchipa(t, lista) {
  const scor = (a) => Math.max(0, ...(a.chei ?? []).filter((c) => are(t, c)).map((c) => c.length));
  const ids = new Set(lista.map((x) => x.id)), copii = (id) => lista.filter((x) => (id === null ? !x.parinte || !ids.has(x.parinte) : x.parinte === id));
  // Valoarea unei ramuri: potrivirea agentului plus cea mai bună potrivire de sub el (un drum cu mai multe cuvinte potrivite bate unul cu mai puține).
  const memo = new Map(), val = (a) => { if (!memo.has(a.id)) { memo.set(a.id, 0); memo.set(a.id, scor(a) + Math.max(0, ...copii(a.id).map(val))); } return memo.get(a.id); };
  const activ = (x) => x.val !== 2 && x.fel !== 'functie';
  let agent = null;
  for (let pas = 0; pas < 10; pas++) {
    const c = copii(agent?.id ?? null).map((x) => [val(x), x]).filter(([s, x]) => s > 0 && (activ(x) || scor(x) > 0)).sort((p, q) => q[0] - p[0]);
    if (c.length && (c.length === 1 || c[0][0] > c[1][0])) { agent = c[0][1]; continue; }
    if (c.length > 1) { if (!agent) { agent = c.map(([, x]) => x).sort((p, q) => scor(q) - scor(p))[0]; continue; } break; } // la egalitate rămâne la părinte
    if (!agent || agent.fel !== 'grup') break;
    const activi = copii(agent.id).filter(activ), imp = activi.find((x) => x.id === agent.implicit);
    if (imp) { agent = imp; continue; }
    if (activi.length === 1) { agent = activi[0]; continue; }
    break;
  }
  if (agent?.fel === 'grup') return { agent, intreaba: copii(agent.id).filter(activ).map((x) => x.nume) };
  return { agent, intreaba: null };
}

/** @param {string} text @param {{agenti?: object[], ore5?: number|null, creditApi?: number|null, zileRamase?: number|null}} [stare] */
export function ruteaza(text, stare = {}) {
  const AGENTI = stare.agenti ?? [];
  const t = curata(text).replace(/^(hei |hey |ok |salut )?jarvis[ ,.!?]*/, '');
  const cuvinte = t.split(' ').filter(Boolean).length;
  let nivel = null, motiv = '', sigur = true, efort = null;

  // 1. Ce cere utilizatorul explicit bate orice regulă.
  if (stare.nivelFix) { nivel = stare.nivelFix; motiv = 'a decis Haiku'; }
  // Un nume de model doar pomenit („câți parametri are Fable?”) nu e o cerere de a-l folosi. E cerere când vine cu „cu”, „pe”, „folosește”, „treci pe”, cu un efort după el sau singur.
  const NUME = '(fable|opus|sonnet|haiku)', EFORT = '(?:[^a-z]+(?:pe |cu |la )?(?:efort )?(max|maxim|xhigh|mare|mediu|medium|mic|low)(?![a-z]))';
  const cerut = t.match(new RegExp(`\\b(?:cu|pe|prin|folosind|foloseste(?:-l pe)?|folosesti|treci pe|vreau|raspunde cu|intreaba(?:-l)?(?: pe)?)(?: modelul)? ${NUME}\\b${EFORT}?`)) ?? t.match(new RegExp(`\\b${NUME}\\b${EFORT}`)) ?? t.match(new RegExp(`^(?:modelul )?${NUME}[.!]?$`));
  if (cerut) {
    const mare = ['max', 'maxim', 'xhigh', 'mare'].includes(cerut[2]);
    nivel = { fable: ['max', 'maxim'].includes(cerut[2]) ? 6 : 5, opus: mare ? 4 : 3, sonnet: 2, haiku: 1 }[cerut[1]];
    motiv = 'ai cerut tu modelul';
  } else if (areUna(t, ['capacitate maxima', 'cat de mult poti', 'gandeste la maxim'])) {
    nivel = 6; motiv = 'ai cerut capacitatea maximă';
  }

  // 2. Agentul potrivit: cheia cea mai lungă câștigă, apoi se coboară în echipă până la cel mai adânc sub-agent sigur (alegeInEchipa).
  const ales = alegeInEchipa(t, AGENTI);
  let agent = ales.agent, intreabaPe = ales.intreaba;

  // „Pentru <agent>: …” (butonul „Vorbește cu …” din Echipa): cererea merge la agentul numit, ca și cum l-ai fi ales.
  const pentru = t.match(/^(?:pentru|for) ([^:]{1,80}):/), numit = pentru ? AGENTI.find((x) => curata(x.nume ?? '') === pentru[1].trim()) : null;
  if (numit && !stare.agentFix) stare = { ...stare, agentFix: numit.id };
  if (stare.agentFix) { agent = AGENTI.find((a) => a.id === stare.agentFix) ?? agent; intreabaPe = null; }

  // Întrebările despre ce s-a lucrat sau s-a vorbit țin de memorie, nu de agentul aplicației pomenite.
  const amintire = areUna(t, ['unde am ramas', 'am ramas', 'am hotarat', 'am decis', 'am stabilit', 'ce prefer', 'ce am vorbit', 'am vorbit', 'ti-am spus', 'ce am facut', 'ce am lucrat', 'conversati', 'proiectele', 'proiect', 'taskuri', 'task-uri', 'ce am de facut', 'ce mai am de']) && !areUna(t, ['premiere', 'lightroom', 'prproj']);
  if (amintire && !stare.agentFix) agent = null;

  // Lucrul pe telefon („deschide setările pe telefon”) îl face Jarvis însuși, cu unealta telefon: nu agentul Windows și nu o aplicație de pe calculator.
  // Întrebările despre cât a fost folosit telefonul țin de raport, nu de asta.
  // Aparatul implicit e cel de pe care vine cererea: de pe telefon, „deschide ceasul” sau „ce scrie pe ecran” se fac pe telefon;
  // calculatorul doar când o spune („pe calculator”, „pe PC”, „în Premiere”). De pe calculator, invers: telefonul doar când spune „pe telefon”.
  // Un agent anume (mailul, vremea, documentele) nu ține de ecranul telefonului; cuvintele generale ale agentului Windows („deschide”) nu contează.
  const spuneTelefon = /\b(pe|de pe|din|in|la) telefon(ul)?\b|\btelefonul(ui)? meu\b/.test(t);
  const spunePC = SPUNE_PC.test(t);
  const deTelefon = stare.deLa === 'telefon' && !spunePC && !(agent && agent.id !== 'windows') && (LA_TELEFON.test(t) || PE_ECRAN.some((r) => r.test(t)));
  const ceruTelefon = spuneTelefon && !DESPRE_TELEFOANE.test(t) && (stare.deLa === 'telefon' || LA_TELEFON.test(t) || PE_ECRAN.some((r) => r.test(t)) || GEST_TELEFON.test(t));
  const peTelefon = (ceruTelefon || (deTelefon && !DESPRE_TELEFOANE.test(t))) && !/\b(cat am stat|cat timp|am folosit|folosesc|raport|rezumat)/.test(t);
  if (peTelefon && (!stare.agentFix || agent?.id === 'windows')) agent = null;

  // Lucrul pe ecranul calculatorului („apasă pe…”, „ce e pe ecran”, „scrie în Notepad…”) îl face tot Jarvis, cu unealta pc.
  // `stare.doarPrivit`: cererea vine din butonul „Ce e pe ecran”, cu captura atașată și regula „doar privești” în text.
  // De pe telefon, ecranul calculatorului doar când îl numește.
  const pePC = !peTelefon && (stare.doarPrivit === true || ((stare.deLa !== 'telefon' || spunePC) && PE_ECRAN.some((r) => r.test(t))));
  const doarPrivit = pePC && (stare.doarPrivit === true || (cuvinte <= 30 && DOAR_PRIVIT.test(t) && !SCHIMBA_CEVA.test(t)));
  if (pePC && !stare.agentFix) agent = null;

  // O privire la ecran e o singură întrebare cu o imagine: treapta medie, nu lucrul pas cu pas.
  if (nivel === null && doarPrivit) { nivel = 2; motiv = 'doar se uită la ecran'; }

  // 3. Comenzi care nu au nevoie de niciun model.
  const deschide = !peTelefon && !pePC && /^(te rog )?(deschide|porneste|inchide)\b/.test(t) && cuvinte <= 6 && areUna(t, APLICATII);
  if (nivel === null) {
    if (/\b(cat e ceasul|ce ora|ce data|ce zi)\b/.test(t)) { nivel = 0; motiv = 'se răspunde local, fără model'; agent = null; }
    else if (deschide) { nivel = 0; motiv = 'comandă directă pentru Windows'; agent = AGENTI.find((a) => a.id === 'windows') ?? null; }
    else if (cuvinte <= 4 && /^(salut|buna|hei|multumesc|mersi|ok|bine|perfect|super|gata|da|nu)\b/.test(t)) { nivel = 1; motiv = 'replică scurtă'; agent = null; }
    // O părere despre felul lui Jarvis („ești prea serios”, „mi se pare că vorbești ciudat”): un răspuns de o frază, pe modelul mic, nu lucru cu pași.
    else if (!peTelefon && !pePC && cuvinte <= 40 && PARERE_DESPRE_EL.test(t) && !/^(te rog )?(scrie|trimite|deschide|cauta|fa|rezuma|tradu|pune|schimba|modifica)\b/.test(t)) { nivel = 1; motiv = 'o părere despre felul lui Jarvis'; agent = null; }
  }

  // 4. Dificultatea, de la greu la ușor.
  if (nivel === null) {
    const r = REGULI.find((x) => areUna(t, x.chei));
    // Întrebările de memorie („unde am rămas cu…”) merg pe modelul mic, cu efort mediu: unealta ce_stiu_despre adună singură, modelul doar spune rezultatul.
    if (amintire && !(r?.nivel > 2)) { nivel = 1; motiv = 'caută în ce știe despre lucrul tău'; efort = 'medium'; }
    else if (r) { nivel = r.nivel; motiv = r.motiv; }
    else if (agent && cuvinte <= 8) { nivel = 1; motiv = 'întrebare scurtă'; }
    else { nivel = 2; motiv = 'neclar din reguli, decide Haiku'; sigur = false; }
    // Cereri lungi sau înlănțuite urcă o treaptă, dar nu ajung singure la max.
    if ((cuvinte > 45 || /\b(apoi|dupa aceea|si dupa|iar la final)\b/.test(t)) && nivel < 5) { nivel++; motiv += ', mai mulți pași'; }
  }

  // Pe telefon se lucrează pas cu pas, cu ecrane scrise de alții: nu sub nivelul 3, dacă nu a cerut el alt model.
  if (peTelefon && nivel > 0 && nivel < 3 && !cerut && !stare.nivelFix) { nivel = 3; motiv = 'lucru pe telefon, pas cu pas'; sigur = true; }

  if (pePC && !doarPrivit && nivel > 0 && nivel < 3 && !cerut && !stare.nivelFix) { nivel = 3; motiv = 'lucru pe ecranul calculatorului, pas cu pas'; sigur = true; }

  // Unele domenii cer judecată chiar și la întrebări scurte (mailurile vin de la străini).
  if (agent?.nivelMinim > nivel && nivel > 0 && !cerut) { nivel = agent.nivelMinim; motiv = 'domeniul cere atenție'; }

  // 5. Cine lucrează și în ce ordine.
  const pasi = [];
  if (agent) {
    if (agent.porneste) pasi.push({ agent: 'windows', ce: `pornește ${agent.nume}, dacă e închis` });
    pasi.push({ agent: agent.id, ce: deschide ? 'execută comanda' : 'preia cererea' });
  }

  // 6. Din ce se plătește.
  const doarAbonament = agent?.doarAbonament; // conectorii claude.ai cer contul, nu cheia API
  let portofel = 'abonament', dece = '';
  if (nivel === 0) { portofel = 'gratuit'; }
  else if (doarAbonament) { dece = `${agent.nume} merge doar cu abonamentul`; }
  else if (stare.creditApi === 0) { dece = stare.api ? 'creditul API s-a terminat' : ''; }
  else if (nivel <= 2) { portofel = 'api'; dece = 'cereri mici și dese'; }
  else if (nivel <= 4 && stare.ore5 >= 80) { portofel = 'api'; dece = 'limita de 5 ore e aproape plină'; }
  else if (nivel <= 4 && stare.zileRamase <= 7 && stare.creditApi >= 30) { portofel = 'api'; dece = 'creditul ar expira nefolosit'; }
  else { dece = 'lucrare mare, ar consuma repede creditul'; }

  if (!agent) intreabaPe = null;
  return { ...TREPTE[nivel], ...(efort && nivel === 1 ? { effort: efort } : {}), nivel, motiv, sigur, agent: agent?.id ?? null, ...(intreabaPe?.length ? { intreabaPe } : {}), pasi, portofel, dece, doarAbonament: !!doarAbonament, ...(peTelefon ? { telefon: true } : {}), ...(pePC ? { pc: true } : {}),
    aplicatie: nivel === 0 && deschide ? deschide : null, actiune: /^(te rog )?inchide/.test(t) ? 'inchide' : 'deschide', intrebare: /\b(ce data|ce zi)\b/.test(t) ? 'data' : 'ora' };
}

// Alegerile dinaintea unei cereri, fără niciun efect: pe ce motor rulează (internet sau local), din ce se plătește și ce fel de eroare a fost.
// Sunt funcții simple, ca să poată fi testate fără rețea și fără model.

/** Agentul are nevoie de internet: caută pe web, citește vremea, verifică site-uri sau lucrează prin conectorii contului. Windows și Documente lucrează pe calculator. */
const PE_CALCULATOR = new Set(['windows', 'documente']);
export const areNevoieDeNet = (a) => !!a && !PE_CALCULATOR.has(a.id) && (!a.prompt || (a.unelte ?? []).some((u) => /^Web|prognoza|verifica_site/.test(u)));

/**
 * Pe ce motor rulează cererea.
 * @param {{mod: 'automat'|'internet'|'local', online: boolean, local: boolean, nivel: number, sigur?: boolean, agent?: object|null, pentruMici?: boolean}} o
 * @returns {{motor: 'internet'|'local', motiv: string} | {motor: null, cod: 'local-indisponibil'|'fara-internet'|'cere-internet', coada: boolean}}
 */
export function alegeMotor({ mod = 'automat', online, local, nivel, sigur = true, agent = null, pentruMici = false }) {
  const cuNet = areNevoieDeNet(agent);
  const peLocal = (motiv) => (cuNet ? { motor: null, cod: 'cere-internet', coada: true } : { motor: 'local', motiv });
  if (mod === 'local') return local ? peLocal('ai ales modul Local') : { motor: null, cod: 'local-indisponibil', coada: false };
  if (mod === 'internet') return online ? { motor: 'internet', motiv: '' } : { motor: null, cod: 'fara-internet', coada: true };
  if (online) return pentruMici && local && nivel === 1 && sigur && !agent ? { motor: 'local', motiv: 'cerere mică, rulează pe calculator' } : { motor: 'internet', motiv: '' };
  return local ? peLocal('nu am internet acum') : { motor: null, cod: 'fara-internet', coada: true };
}

/**
 * Din ce se plătește o cerere Claude, după setarea `plata`.
 * `d` e decizia routerului, `s` starea conturilor. Întoarce decizia nouă sau `eroare`, cu text pentru utilizator.
 */
export function aplicaPlata(d, s, plata = 'automat', numeAgent = 'Agentul') {
  if (plata === 'api') {
    if (!s.api) return { eroare: 'Ai ales plata doar din creditul plătit, dar nu e pusă nicio cheie API. Pune una din Setări, la pașii de configurare, sau schimbă plata.' };
    if (s.creditApi <= 0) return { eroare: 'Creditul API s-a terminat. Dacă vrei să continui, schimbă plata pe Abonament sau pe Automat, din Setări.' };
    if (d.doarAbonament) return { eroare: `${numeAgent} merge doar cu abonamentul Claude, iar plata e pusă doar pe creditul plătit. O poți schimba din Setări.` };
    return { d: { ...d, portofel: 'api', dece: 'ai ales doar creditul plătit' } };
  }
  if (plata === 'abonament') {
    if (!s.abonament) return { eroare: 'Ai ales plata doar din abonament, dar contul Claude nu e conectat. Schimbă plata din Setări.' };
    return { d: { ...d, portofel: 'abonament', dece: 'ai ales doar abonamentul' } };
  }
  if (d.portofel === 'abonament' && !s.abonament) { if (d.doarAbonament) return { eroare: `Pentru ${numeAgent} am nevoie de contul Claude conectat, nu de cheia API.` }; d = { ...d, portofel: 'api', dece: '' }; }
  if (d.portofel === 'api' && (!s.api || s.creditApi <= 0)) d = { ...d, portofel: 'abonament', dece: s.api ? 'creditul plătit s-a terminat' : '' };
  return { d };
}

/**
 * Abonamentul e plin: ce se întâmplă cu o cerere care ar fi mers pe el. `plin` e textul „Abonamentul e plin până la 4:00”, făcut de plata.mjs.
 * Pe Automat trece pe creditul plătit, dacă mai e; ce era pe Fable coboară la Opus 5.5 high, în afară de cazul în care Fable a fost cerut cu numele.
 * Întoarce { d, linie } sau { eroare }.
 */
export function laPlanPlin(d, s, plata = 'automat', plin = 'Abonamentul e plin acum', numeAgent = 'Agentul') {
  if (plata === 'abonament') return { eroare: `${plin}, iar plata e pusă doar pe abonament. Dacă vrei să continui acum, spune „folosește creditul” sau schimbă plata din Setări.` };
  if (d.doarAbonament) return { eroare: `${plin}, iar ${numeAgent} merge doar cu abonamentul. Încearcă după aceea.` };
  if (!s.api) return { eroare: `${plin} și nu e pusă nicio cheie API. Încearcă după aceea sau pune o cheie din Setări.` };
  if (!(s.creditApi > 1)) return { eroare: `${plin}, iar creditul plătit e la plafon. Încearcă după aceea sau ridică plafonul din Setări.` };
  const cerut = d.motiv === CERUT_MODELUL, coboara = d.nivel >= 5 && !cerut;
  return { d: { ...d, portofel: 'api', dece: 'abonamentul e plin' + (coboara ? `, Opus 5.5 în loc de ${d.model}` : ''), ...(coboara ? { model: 'Opus 5.5', effort: 'high', treapta: 3 } : {}) },
    linie: `${plin}; răspund din creditul plătit${coboara ? `, cu Opus 5.5 în loc de ${d.model}` : ''}.` };
}
export const CERUT_MODELUL = 'ai cerut tu modelul';

/**
 * Modelul pe trepte: o lucrare de nivel 3 plătită din creditul plătit merge pe Sonnet 5.5 cu efort mare, la jumătate din prețul lui Opus.
 * Rămâne pe Opus când modelul a fost cerut pe nume, când lucrează un agent (aplicațiile cer modelul mare) și la lucrul pas cu pas pe ecran sau pe telefon.
 * Pe abonament nu se schimbă nimic. Motivul apare sub răspuns, în `dece`.
 */
export function treaptaDinCredit(d) {
  if (d.nivel !== 3 || d.portofel !== 'api' || d.model !== 'Opus 5.5' || d.motiv === CERUT_MODELUL || d.agent || d.pc || d.telefon) return d;
  return { ...d, model: 'Sonnet 5.5', effort: 'high', treapta: 2, dece: [d.dece, 'Sonnet 5.5 în loc de Opus 5.5, ca să țină creditul'].filter(Boolean).join('; ') };
}

/**
 * Utilizatorul spune cu vorbe din ce să se plătească: „folosește creditul”, „din cei 100$”, „treci pe credit”, „pe abonament”.
 * Întoarce { plata: 'api'|'abonament', permanent, doar } sau null. `doar` = cererea e numai comanda asta. Întrebările („cât mai am din credit?”) nu sunt comenzi.
 */
export function cerePlata(text) {
  const t = String(text ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().replace(/^(hei |hey |ok |salut )?jarvis[ ,.!?]*/, '');
  if (/\b(cat|cati|cate|ce) (mai am|am cheltuit|am consumat|am folosit|a ramas|mi-a ramas|am ramas|costa)\b/.test(t)) return null;
  const VERB = '(?:foloseste|folosesti|folositi|plateste|platesti|raspunde|raspunzi|treci|mergi|comuta|ramai|(?:schimba|pune) plata)', INTRE = "[^.?!]{0,40}?";
  const API = "(?:credit(?:e|ul|ele|ului)?(?: api)?|cheia api|api(?:-ul)?|cei 100 ?(?:\\$|de dolari|dolari|usd)?|100 ?(?:\\$|de dolari|dolari|usd))(?![a-z0-9])", AB = 'abonament(?:ul|ului)?(?![a-z0-9])';
  const cauta = (ce) => t.match(new RegExp(`\\b${VERB}\\b${INTRE}(?<![a-z0-9])${ce}`)) ?? t.match(new RegExp(`(?:^|[,.;:!?] ?)(?:te rog )?(?:pe|din|cu) ${ce}`)) ?? t.match(new RegExp(`\\b(?:pe|din|cu) ${ce}[.!]?$`));
  const api = cauta(API) ?? t.match(/\bdin cei 100 ?(?:\$|de dolari|dolari|usd)?(?![a-z0-9])/), ab = cauta(AB);
  if (!api && !ab) return null;
  const g = api && ab ? (api.index <= ab.index ? api : ab) : api ?? ab, plata = g === api ? 'api' : 'abonament';
  const permanent = /\b(de acum|mereu|permanent|definitiv|intotdeauna|tot timpul|ramai pe|pana iti spun|de fiecare data)\b/.test(t);
  const rest = (t.slice(0, g.index) + ' ' + t.slice(g.index + g[0].length)).replace(/\b(te rog|pai|deci|hai|de acum(?: inainte| incolo)?|mereu|permanent|definitiv|intotdeauna|tot timpul|pana iti spun|de fiecare data|claude|api|doar|numai|plata|inainte|incolo)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  return { plata, permanent, doar: rest.split(' ').filter(Boolean).length <= 1 };
}

/** Ce fel de eroare a dat motorul: 'retea' (nu ajunge la serviciu), 'serviciu' (serviciul e căzut sau aglomerat) sau null (altceva: cont, limită, model). */
export function clasificaEroare(e) {
  const t = String(e?.message ?? e ?? '').toLowerCase();
  if (/enotfound|econnrefused|econnreset|etimedout|eai_again|enetunreach|ehostunreach|fetch failed|getaddrinfo|socket hang up|network|connection error|connection refused|unable to connect|offline|dns/.test(t)) return 'retea';
  if (/overloaded|api_error|server_error|internal server error|service unavailable|bad gateway|gateway timeout|\b(500|502|503|504|529)\b/.test(t)) return 'serviciu';
  return null;
}

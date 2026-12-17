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
    if (!s.api) return { eroare: 'Ai ales plata doar din creditul API, dar nu e pusă nicio cheie API. Pune una din Setări, la pașii de configurare, sau schimbă plata.' };
    if (s.creditApi <= 0) return { eroare: 'Creditul API s-a terminat. Dacă vrei să continui, schimbă plata pe Abonament sau pe Automat, din Setări.' };
    if (d.doarAbonament) return { eroare: `${numeAgent} merge doar cu abonamentul Claude, iar plata e pusă doar pe creditul API. O poți schimba din Setări.` };
    return { d: { ...d, portofel: 'api', dece: 'ai ales doar creditul API' } };
  }
  if (plata === 'abonament') {
    if (!s.abonament) return { eroare: 'Ai ales plata doar din abonament, dar contul Claude nu e conectat. Schimbă plata din Setări.' };
    return { d: { ...d, portofel: 'abonament', dece: 'ai ales doar abonamentul' } };
  }
  if (d.portofel === 'abonament' && !s.abonament) { if (d.doarAbonament) return { eroare: `Pentru ${numeAgent} am nevoie de contul Claude conectat, nu de cheia API.` }; d = { ...d, portofel: 'api', dece: '' }; }
  if (d.portofel === 'api' && (!s.api || s.creditApi <= 0)) d = { ...d, portofel: 'abonament', dece: s.api ? 'creditul API s-a terminat' : '' };
  return { d };
}

/** Limita abonamentului e plină: trece singur pe creditul API doar pe Automat, pentru cereri până la Opus xhigh, dacă mai e credit. */
export const treceLaApi = (d, s, plata = 'automat') => plata === 'automat' && d.portofel === 'abonament' && !!s.api && s.creditApi > 1 && d.nivel <= 4 && !d.doarAbonament;
export const LIMITA_ABONAMENT = 'Ai atins limita abonamentului Claude. Dacă vrei să continui acum, schimbă plata pe Credit API sau pe Automat, din Setări.';

/** Ce fel de eroare a dat motorul: 'retea' (nu ajunge la serviciu), 'serviciu' (serviciul e căzut sau aglomerat) sau null (altceva: cont, limită, model). */
export function clasificaEroare(e) {
  const t = String(e?.message ?? e ?? '').toLowerCase();
  if (/enotfound|econnrefused|econnreset|etimedout|eai_again|enetunreach|ehostunreach|fetch failed|getaddrinfo|socket hang up|network|connection error|connection refused|unable to connect|offline|dns/.test(t)) return 'retea';
  if (/overloaded|api_error|server_error|internal server error|service unavailable|bad gateway|gateway timeout|\b(500|502|503|504|529)\b/.test(t)) return 'serviciu';
  return null;
}

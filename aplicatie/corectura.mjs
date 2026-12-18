// Corectura cu Claude a ce a auzit recunoașterea vorbirii. Pornește doar când textul pare nesigur: un cuvânt seamănă cu unul din vocabularul
// personal fără să fie la fel („Hixel” lângă „Higgsfield”), sau apare o greșeală știută („Charles” în loc de „Jarvis”).
// Haiku primește textul, vocabularul și ultimele 2–3 replici și întoarce doar textul corectat, în aceeași limbă. Are la dispoziție ~600 ms:
// dacă nu răspunde la timp, rămâne textul auzit. Costul intră în contorul lunar. Se oprește din Setări › Voce.
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const cuvinte = (t) => String(t ?? '').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
export const RABDARE_MS = 600, MODEL = 'claude-haiku-5-5', PRET = [0.10, 0.50]; // $ pe milion de jetoane, intrare / ieșire

// Distanța de editare, cu ieșire devreme peste prag.
function distanta(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let min = i;
    for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); min = Math.min(min, c[j]); }
    if (min > max) return max + 1; p = c;
  }
  return p[b.length];
}
// Seamănă la auz: aceeași primă literă (sau aceeași consoană de început ca sunet) și cel mult o treime din litere diferite.
const SUNETE = { c: 'k', k: 'k', q: 'k', ch: 'k', s: 's', z: 's', j: 'j', g: 'j', h: 'h', x: 'h' };
const inceput = (w) => SUNETE[w.slice(0, 2)] ?? SUNETE[w[0]] ?? w[0];
function seamana(auzit, bun) {
  const a = simplu(auzit), b = simplu(bun); if (a === b || a.length < 4 || b.length < 4) return false;
  const prag = Math.max(2, Math.floor(Math.max(a.length, b.length) / 3));
  return distanta(a, b, prag) <= prag || (inceput(a) === inceput(b) && distanta(a.slice(0, 4), b.slice(0, 4), 2) <= 2 && Math.abs(a.length - b.length) <= 4);
}
// Greșeli știute ale recunoașterii pe numele lui Jarvis.
const STIUTE = /\b(charles|jervis|jarvi|jarviz|garvis|harvis)\b/i;

/** Textul pare nesigur? Întoarce cuvintele suspecte (gol = nu e nevoie de corectură). */
export function nesigur(text, vocab = []) {
  const v = vocab.filter((x) => !/\s/.test(x)), bune = new Set(vocab.map(simplu)), r = [];
  if (STIUTE.test(text)) r.push(text.match(STIUTE)[0]);
  for (const w of cuvinte(text)) if (!bune.has(simplu(w)) && v.some((x) => seamana(w, x))) r.push(w);
  // Un nume propriu în mijlocul frazei (recunoașterea îl scrie cu majusculă) care nu e în vocabular: poate fi un nume auzit greșit („Business” în loc de „Seedance”).
  if (vocab.length) for (const m of String(text).matchAll(/(?<![.!?]\s*|^)(?<=\s)(\p{Lu}[\p{L}'’-]{3,})/gu)) if (!bune.has(simplu(m[1]))) r.push(m[1]);
  return [...new Set(r)];
}

const SISTEM = 'Corectezi transcrierea unei cereri vorbite către asistentul Jarvis. Recunoașterea vorbirii greșește numele proprii: le înlocuiești cu forma corectă din vocabular doar când contextul o cere clar. '
  + 'Reguli stricte: păstrezi limba textului (nu traduci nimic); nu reformulezi, nu adaugi și nu scoți cuvinte; nu răspunzi la cerere; dacă nu ești sigur, lași cuvântul cum e. '
  + 'Întorci doar textul corectat, pe un singur rând, fără ghilimele și fără explicații.';

/** Pare în altă limbă decât originalul? (un text românesc întors în engleză e respins) */
const ROMANA = /[ăâîșțşţ]|\b(si|sa|că|ca|de|la|pe|cu|nu|în|in|ce|mi|îmi|imi|este|vreau|fă|fa|pune|deschide|caută|cauta)\b/i;
const ENGLEZA = /\b(the|and|please|open|with|my|for|what|is|to)\b/i;
function acceptabil(original, nou) {
  if (!nou || nou.length > original.length * 1.5 + 20 || nou.length < original.length * 0.5) return false;
  if (ROMANA.test(original) && !ROMANA.test(nou) && ENGLEZA.test(nou)) return false;
  const o = cuvinte(original).length, n = cuvinte(nou).length; return Math.abs(o - n) <= Math.max(2, Math.ceil(o * 0.25));
}

/**
 * `cere`: fetch (sau unul fals în teste); `cheie`: async () => cheia API sau null; `vocabular`: () => string[];
 * `replici`: () => [{ tu, jarvis }] (ultimele); `pornit`: () => bool; `noteaza`: (dolari) => void.
 */
export function creeazaCorectura({ cere = fetch, cheie = async () => null, vocabular = () => [], replici = () => [], pornit = () => true, noteaza = () => {}, rabdare = RABDARE_MS, acum = () => Date.now() } = {}) {
  let ultima = null;
  async function corecteaza(text) {
    text = String(text ?? '').trim(); const t0 = acum();
    if (!text || text.length > 600 || !pornit()) return { text };
    const vocab = vocabular(), suspecte = nesigur(text, vocab); if (!suspecte.length) return { text };
    const k = await cheie().catch(() => null); if (!k) return { text };
    const context = replici().slice(-3).map((r) => `Tu: ${String(r.tu ?? '').slice(0, 200)}\nJarvis: ${String(r.jarvis ?? '').slice(0, 200)}`).join('\n');
    const mesaj = `Vocabular: ${vocab.join(', ')}\n${context ? 'Ultimele replici:\n' + context + '\n' : ''}Cuvinte nesigure: ${suspecte.join(', ')}\nTranscrierea: """${text}"""`;
    try {
      const r = await cere('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(rabdare),
        headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: MODEL, max_tokens: 200, system: SISTEM, messages: [{ role: 'user', content: mesaj }] }) });
      if (!r.ok) return { text, motiv: 'raspuns ' + r.status };
      const m = await r.json(), u = m.usage ?? {}, cost = ((u.input_tokens ?? 0) * PRET[0] + (u.output_tokens ?? 0) * PRET[1]) / 1e6; noteaza(cost);
      const nou = (m.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim().replace(/^["„“]+|["”]+$/g, '');
      ultima = { ms: acum() - t0, cost };
      if (!acceptabil(text, nou) || nou === text) return { text, cost, ...(nou === text ? {} : { motiv: 'respins' }) };
      return { text: nou, original: text, cost };
    } catch (e) { return { text, motiv: e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'prea încet' : 'eroare' }; }
  }
  return { corecteaza, ultima: () => ultima };
}

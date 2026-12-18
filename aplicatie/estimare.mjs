// Costul spus înainte de o lucrare mare: tokeni, dolari și timp, înainte de orice cerere de nivel 3 sau mai mare, de o rulare Claude Code sau de o lucrare de noapte.
// Când estimarea trece de pragul ales în Setări (și se plătește din creditul plătit), Jarvis întreabă înainte să pornească. Pe abonament spune doar cât ar fi echivalentul.
// Estimarea pornește de la un tabel pe nivel și se ajustează după ce au costat de fapt cererile de același nivel și model din istoric.
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)

// Dolari pe un milion de tokeni (intrare, ieșire), doar pentru estimare. Aceleași cifre ca în tura de noapte.
export const PRETURI = { 'Haiku 5.5': [0.10, 0.50], 'Sonnet 5.5': [2, 10], 'Opus 5.5': [4, 20], 'Fable 5.2': [10, 50] };
// Tokeni tipici pe nivel (intrare cu tot contextul și uneltele, ieșire) și minute.
export const TIPIC = { 1: { tokeni: 12_000, min: 0.2 }, 2: { tokeni: 30_000, min: 0.5 }, 3: { tokeni: 120_000, min: 3 }, 4: { tokeni: 250_000, min: 6 }, 5: { tokeni: 700_000, min: 20 } };
const IESIRE = 0.12; // cam atât din tokeni sunt scriși de model; restul sunt citiți
const rot = (n, z = 2) => Math.round(n * 10 ** z) / 10 ** z;
const mediana = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Costul unui număr de tokeni pe un model, în dolari. */
export const costTokeni = (model, tokeni) => { const [i, o] = PRETURI[model] ?? PRETURI['Sonnet 5.5']; return (tokeni * (1 - IESIRE) * i + tokeni * IESIRE * o) / 1e6; };

/**
 * Estimarea unei cereri după decizia routerului: { nivel, model, portofel }. `istoric`: schimburile trecute, cu nivel, model, portofel, cost.
 * Întoarce { tokeni, cost, minute, model, portofel, dinIstoric, cate } sau null sub nivelul 3 (cererile mici nu se estimează).
 */
// Cât de mare e lucrarea, din vorbele cererii: un raport sau un rezumat peste multe lucruri, o cercetare, „tot ce am lucrat luna asta” e mare;
// o frază scurtă de conversație e mică. Restul: după nivelul ales.
const MARE = /\b(raport|rapoarte|studiu|cercetare|cerceteaza|documenteaza-te|rezumat (lung|complet|detaliat)|analiza (completa|detaliata|amanuntita)|tot ce (am|ai|s-a|s a|am mai) (lucrat|facut|discutat|vorbit)|toate (proiectele|conversatiile|notele|mailurile|fisierele|documentele|clipurile)|pe larg|in detaliu|lung|detaliat|amanuntit)\b/;
const fara = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
// „cât de lung e clipul”, „cât de detaliat”: o întrebare despre lungime, nu o cerere de lucrare lungă.
const INTREBARE_MARIME = /\b(?:cat|cit|how) (?:de |is )?(?:lung|lunga|lungi|detaliat|long)\b/;
export function marimeLucrare(text) { const t = fara(text), n = t ? t.split(' ').length : 0; return n >= 4 && MARE.test(t.replace(INTREBARE_MARIME, ' ')) ? 'mare' : n <= 15 ? 'mica' : 'medie'; }
export function estimeaza(d, istoric = [], { text = null } = {}) {
  if (!d?.model || d.model === 'Fără model' || d.model === 'Local') return null;
  // Cu textul cererii: o lucrare mare se estimează pe orice model ales (ca o lucrare de nivel 3); o frază scurtă, fără agent, sub nivelul 4, niciodată.
  const marime = text == null ? null : marimeLucrare(text);
  let nivel = Number(d.nivel);
  if (marime === 'mare') nivel = Math.max(3, nivel || 0);
  else if (!(nivel >= 3) || (marime === 'mica' && nivel < 4 && !d.agent)) return null;
  const tip = TIPIC[Math.min(5, nivel)], baza = costTokeni(d.model, tip.tokeni);
  // Ce au costat de fapt cererile la fel (același nivel și model, plătite din credit), din ultimele luni: mediana, ca o cerere neobișnuită să nu strice estimarea.
  const la = istoric.filter((x) => x && !x.eroare && !x.rapid && x.nivel === nivel && x.model === d.model && x.portofel === 'api' && Number(x.cost) > 0).slice(-30).map((x) => Number(x.cost));
  const standard = la.length >= 3 ? mediana(la) : baza, cost = d.rapid ? standard * 2 : standard; // Opus rapid (1.9): preț dublu
  const tokeni = Math.round(la.length >= 3 ? tip.tokeni * (standard / baza) : tip.tokeni);
  return { tokeni, cost: rot(cost, cost < 0.1 ? 3 : 2), minute: tip.min, model: d.model, portofel: d.portofel ?? '', dinIstoric: la.length >= 3, cate: la.length, ...(d.rapid ? { rapid: true } : {}) };
}

/** O rulare Claude Code: multe ture, citire de fișiere. Pe abonament nu costă nimic în plus; echivalentul se spune doar ca informație. */
export function estimeazaCC(model = 'Opus 5.5', portofel = 'abonament', istoricCC = []) {
  const la = istoricCC.map((x) => Number(x.cost ?? x.echivalent)).filter((x) => x > 0).slice(-20);
  const cost = la.length >= 3 ? mediana(la) : costTokeni(model, 1_500_000), min = istoricCC.map((x) => Number(x.durataSec)).filter((x) => x > 0).slice(-20);
  return { tokeni: Math.round(cost / costTokeni(model, 1) ), cost: rot(cost), minute: min.length >= 3 ? Math.max(1, Math.round(mediana(min) / 60)) : 15, model, portofel, dinIstoric: la.length >= 3, cate: la.length };
}

/** Merită arătată sub cerere? Doar la lucrările mari: cel puțin un minut sau cel puțin 10 cenți (echivalentul, pe abonament). */
export const meritaArata = (e) => !!e && (Number(e.minute) >= 1 || Number(e.cost) >= 0.1);
/** Trebuie întrebat? Doar când se plătește chiar din creditul plătit și estimarea trece de prag. */
// Un prag lipsă sau stricat din config.json (null, text) înseamnă pragul din fabrică, nu „întreabă la orice sumă”.
export const trebuieIntrebat = (e, { intrebaCost = true, pragCost = 0.5 } = {}) => { const prag = pragCost != null && pragCost !== '' && Number.isFinite(Number(pragCost)) ? Number(pragCost) : 0.5; return !!e && (intrebaCost ?? true) && e.portofel === 'api' && e.cost > prag; };

const mii = (n) => (n >= 1e6 ? rot(n / 1e6, 1) + ' milioane' : n >= 1000 ? ((k) => (k === 1 ? 'o mie' : k < 20 ? k + ' mii' : k + ' de mii'))(Math.round(n / 1000)) : String(n));
const minuteText = (m) => (m < 1 ? 'sub un minut' : m < 60 ? `cam ${Math.round(m)} ${Math.round(m) === 1 ? 'minut' : 'minute'}` : (rot(m / 60, 1) === 1 ? 'cam o oră' : `cam ${rot(m / 60, 1)} ore`));
/** Estimarea într-o frază, pentru cardul de acord și pentru sub răspuns. */
export function textEstimare(e) {
  if (!e) return '';
  const bani = e.portofel === 'api' ? `cam ${e.cost < 0.1 ? e.cost.toFixed(3) : e.cost.toFixed(2)} $ din creditul plătit` : `pe abonament (echivalent cam ${e.cost.toFixed(2)} $)`;
  return `Estimare: ${bani}, ~${mii(e.tokeni)} tokeni, ${minuteText(e.minute)}, cu ${e.model}${e.rapid ? ' în modul rapid (preț dublu)' : ''}${e.dinIstoric ? `, după ${cate(e.cate, '1 cerere', 'cereri')} asemănătoare` : ''}.`;
}

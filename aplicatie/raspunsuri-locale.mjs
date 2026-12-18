// Răspunsuri fără model (1.9): calcule simple, versiunea, cât s-a cheltuit, internetul, ce model a răspuns, „repetă” și vremea ținută minte.
// Răspund pe loc (20–25 ms în loc de 1,6–4 s) și nu costă nimic. Se potrivesc doar pe toată cererea, nu pe o bucată din ea: orice nesiguranță rămâne la model.
import { curata } from './web/router.mjs';

const fara = (t) => curata(String(t ?? '')).replace(/^(hei |hey |ok |salut )?jarvis[ ,.!?]*/, '').replace(/^(te rog|spune-mi|zi-mi|spune mi|zi mi)[ ,]+/, '').replace(/[?!.\s]+$/, '').replace(/(?:[ ,]+(?:te rog|jarvis))+$/, '').trim(); // și „…, Jarvis” sau „…, te rog” la coadă (QA R12)
const numar = (x) => (Number.isInteger(x) ? x : Math.round(x * 1e6) / 1e6).toLocaleString('ro-RO', { maximumFractionDigits: 6 });

/* ---------- Calcule: un parser mic, fără eval ---------- */
const OPERATORI = [[/\binmultit(?:a)? cu\b|\bori\b|×|\bx\b/g, '*'], [/\bimpartit(?:a)? (?:la|cu)\b|\bsupra\b|÷|:/g, '/'], [/\bplus\b|\bsi\b/g, '+'], [/\bminus\b|−/g, '-'], [/\bla puterea\b|\bla patrat\b/g, (m) => (m.includes('patrat') ? '^2' : '^')]];
/** Valoarea unei expresii cu + - * / ^ și paranteze, sau null dacă nu e una. */
export function evalueaza(expr) {
  const tok = String(expr).replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?|[-+*/^()]|\S/g) ?? []; let i = 0;
  const vezi = () => tok[i], ia = () => tok[i++];
  function baza() {
    const t = ia(); if (t === '(') { const v = suma(); if (ia() !== ')') throw 0; return v; }
    if (t === '-') return -baza(); if (t === '+') return baza();
    if (t != null && /^\d/.test(t)) return Number(t); throw 0;
  }
  function putere() { const b = baza(); if (vezi() === '^') { ia(); const e = putere(); if (Math.abs(e) > 64) throw 0; return b ** e; } return b; }
  function produs() { let v = putere(); while (vezi() === '*' || vezi() === '/') { const o = ia(), w = putere(); if (o === '/' && w === 0) throw 0; v = o === '*' ? v * w : v / w; } return v; }
  function suma() { let v = produs(); while (vezi() === '+' || vezi() === '-') { const o = ia(), w = produs(); v = o === '+' ? v + w : v - w; } return v; }
  try { const v = suma(); return i === tok.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
/** „cât fac 17 ori 23”, „cât e 2,5 plus 4”, „20% din 350”, „calculează (3+4)*2”: textul de rostit sau null. */
export function calcul(text) {
  const t = fara(text), m = t.match(/^(?:cat (?:fac|face|fa|e|este|inseamna|da)|calculeaza|socoteste)\s+(.+)$/); if (!m) return null;
  const e = m[1].trim(), proc = e.match(/^(\d+(?:[.,]\d+)?)\s*(?:%|la suta|procente)\s*din\s*(\d+(?:[.,]\d+)?)$/);
  if (proc) { const a = Number(proc[1].replace(',', '.')), b = Number(proc[2].replace(',', '.')); return `${numar(a)}% din ${numar(b)} înseamnă ${numar((a * b) / 100)}.`; }
  let x = e; for (const [re, cu] of OPERATORI) x = x.replace(re, cu);
  if (!/^[\d\s.,+\-*/^()]+$/.test(x) || !/\d\s*[-+*/^]\s*[\d(-]|\)\s*[-+*/^]/.test(x)) return null; // doar cifre și semne, cu cel puțin o operație
  const v = evalueaza(x); if (v == null) return null;
  // Peste 2^53 cifrele de la coadă nu mai sunt exacte: rezultatul se spune aproximativ, nu cu cifre greșite (QA U25).
  if (Math.abs(v) > Number.MAX_SAFE_INTEGER) { const [m, p] = v.toExponential(3).split('e'); return `${e.replace(/\s+/g, ' ')} fac aproximativ ${m.replace('.', ',')} × 10 la puterea ${Number(p)}.`; }
  return `${e.replace(/\s+/g, ' ')} fac ${numar(v)}.`;
}

/* ---------- Lucrurile de azi, din briefingul lui Jarvis ---------- */
// „Ce am de făcut azi?”, „care sunt cele 16 lucruri?”, „lista de azi”: lista e chiar în briefingul de dimineață, deci răspunsul vine de acolo, fără model.
// Ce cere o acțiune („trimite-mi lista pe mail”, „adaugă…”) rămâne la model.
const ACTIUNE = /\b(trimite|trimit|scrie|pune|adauga|sterge|muta|bifeaza|programeaza|mail|email|e-mail|sms|printeaza|salveaza|copiaza|noteaza)\b/;
const DE_AZI = [/\b(cele )?\d+ (de )?(lucruri|chestii|taskuri|sarcini|treburi)\b/, /\bce (mai )?am de facut\b/, /\b(lista|lucrurile|taskurile|sarcinile|treburile|chestiile) (de azi|de astazi|pe azi|pentru azi|de facut)\b/,
  /\bce (ma|te) (mai )?asteapta\b/, /\b(lucruri|taskuri|treburi) (am )?(de facut )?azi\b/];
export const intrebareDeAzi = (text) => { const t = fara(text); return !!t && t.split(' ').length <= 20 && !ACTIUNE.test(t) && DE_AZI.some((r) => r.test(t)); };
/** Răspunsul din briefingul de azi (`b` = { cate, linii } din brief.mjs lucrurileDeAzi), sau null. */
export function raspunsDeAzi(text, b) {
  if (!b?.linii?.length || !intrebareDeAzi(text)) return null;
  const n = b.cate, cap = n === 1 ? 'Azi te așteaptă un lucru, din briefingul de dimineață:' : `Azi te așteaptă ${n} lucruri, din briefingul de dimineață:`;
  const rest = n > b.linii.length ? `\nÎncă ${n - b.linii.length} nu au încăput în briefing; le vezi în Proiecte.` : '';
  return [cap, ...b.linii.map((l, i) => `${i + 1}. ${l.length > 170 ? l.slice(0, 168).replace(/\s+\S*$/, '') + '…' : l}`)].join('\n') + rest;
}

/* ---------- Despre Jarvis ---------- */
const PORTOFEL = { api: 'din creditul plătit', abonament: 'din abonament', gratuit: 'fără cost', chatgpt: 'din abonamentul ChatGPT', openai: 'din cheia OpenAI' };
/**
 * Răspunsul fără model, dacă cererea e întreagă una dintre întrebările de mai jos; altfel null.
 * `o`: { versiune, stare (din creier.stare), online, ultimele: (n) => intrările din istoric, vreme: (text) => răspunsul din prognoza ținută minte sau null,
 *   azi: () => lucrurile de azi din briefing ({ cate, linii }) sau null }.
 */
// „Ce versiune ai?” în orice formă: toate cuvintele sunt din lista asta și unul e „versiune”/„version”. „Care e ultima versiune de iPhone?” nu e.
const CUV_VERSIUNE = new Set('ce care e este versiune versiunea versiunii de a al jarvis asta aceasta esti ai rulezi folosesti aplicatiei aplicatia aplicatie are pe telefon telefonul calculator calculatorul pc acum ta instalata ruleaza am mi what version is this are you running of the app which on phone do have'.split(' '));
// Greșelile de dictare sau de tastare la „telefon” („telefoul”, „telfonul”) se citesc tot ca telefon (QA A1).
const TELEFON_SCRIS_GRESIT = /^tel[ef]{1,2}o?n?u?l?$|^telefo\w{0,3}$/;
export const eVersiune = (t) => { const c = String(t ?? '').split(' ').filter(Boolean).map((x) => (TELEFON_SCRIS_GRESIT.test(x) ? 'telefon' : x)); return c.length > 0 && c.length <= 10 && c.some((x) => /^(versiun|version)/.test(x)) && c.every((x) => CUV_VERSIUNE.has(x)); };
/** Răspunsul la „ce versiune”: de pe telefon (sau când întrebarea pomenește telefonul) spune ambele; versiunea telefonului vine din starea trimisă de aplicație. */
export const versiuneCeruta = (text) => eVersiune(fara(text));
export function textVersiune(versiune, { deLa = 'calculator', telefon = null, t = '' } = {}) {
  t = String(t ?? '').split(' ').map((x) => (TELEFON_SCRIS_GRESIT.test(x) ? 'telefon' : x)).join(' ');
  if (deLa !== 'telefon' && !/\b(telefon|telefonul|phone)\b/.test(t)) return `Rulez versiunea ${versiune} a aplicației Jarvis.`;
  const tel = telefon?.versiune ? `aplicația ${telefon.versiune}${Number.isInteger(telefon.cod) ? ` (build ${telefon.cod})` : ''}` : 'nu știu încă versiunea aplicației, nu mi-a trimis-o';
  return `Pe telefon: ${tel}. Pe calculator: Jarvis ${versiune}.`;
}
export function raspunsLocal(text, { versiune = '?', stare = {}, online = true, ultimele = () => [], vreme = () => null, azi = () => null, deLa = 'calculator', telefon = null } = {}) {
  if (intrebareDeAzi(text)) { const r = raspunsDeAzi(text, azi()); if (r) return r; }
  const t = fara(text); if (!t || t.split(' ').length > 12) return null;
  const c = calcul(text); if (c) return c;
  if (eVersiune(t)) return textVersiune(versiune, { deLa, telefon, t });
  if (/^(cat|cati bani) (am cheltuit|am consumat|s-a cheltuit)( (luna (asta|aceasta)|pana acum|din credit(ul)?( api)?|pe api))?$/.test(t)) {
    if (!stare.api || typeof stare.cheltuit !== 'number') return null;
    return `Luna asta ai cheltuit ${stare.cheltuit.toFixed(2)} $ din creditul plătit${stare.plafon ? `, din plafonul de ${stare.plafon} $` : ''}.`;
  }
  if (/^cat (mai am|mi-a ramas|a ramas|mai e)( din credit(ul)?( api)?| din plafon| din bani| pe api)$/.test(t)) {
    if (!stare.api || typeof stare.creditApi !== 'number') return null;
    return `Mai ai cam ${Math.max(0, stare.creditApi).toFixed(2)} $ din creditul plătit luna asta, după contorul meu.`;
  }
  if (/^(esti online|ai internet|esti conectat la internet|merge internetul)$/.test(t)) return online ? 'Da, am internet.' : 'Nu am internet acum. Răspund cu modelul de pe calculator, dacă e pornit, iar restul îl păstrez pentru când revine.';
  const ultim = () => ultimele(6).filter((x) => !x.eroare && x.raspuns).at(-1);
  if (/^(cu )?ce model (ai folosit|a raspuns|ai raspuns|ai avut|a fost)( (acum|ultima data|mai devreme|adineauri|la ultima( intrebare)?))?$/.test(t)) {
    const x = ultimele(6).filter((y) => !y.eroare && !y.anunt && y.model).at(-1); if (!x) return null;
    return x.model === 'Fără model' ? 'Ultimul răspuns l-am dat fără model, direct de pe calculator.' : `Ultimul răspuns l-a dat ${x.model}${x.modelLocal ? ` (${x.modelLocal})` : ''}${PORTOFEL[x.portofel] ? ', ' + PORTOFEL[x.portofel] : ''}.`;
  }
  if (/^(repeta|repeta( ce ai zis| ce ai spus| te rog)?|mai spune o data|mai zi o data|ce ai zis|ce ai spus|poti sa repeti|poti repeta|nu am auzit|n-am auzit|nu te-am auzit)$/.test(t)) { const x = ultim(); return x ? String(x.raspuns).slice(0, 1500) : null; }
  return vreme(text) ?? null;
}

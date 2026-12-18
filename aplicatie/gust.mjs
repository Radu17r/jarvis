// Gustul învățat: reguli despre cum îi place omului să arate lucrul lui (montaj, culoare, fotografii), fiecare cu încrederea ei:
// „explicit” (a spus-o el), „repetat” (s-a văzut de mai multe ori), „o-data” (văzută o singură dată: doar o presupunere).
// Vin din două locuri: fișierul lui de gust (calea e a lui; Jarvis doar îl citește) și ce a hotărât sau a spus în Jarvis (deciziile notate și cererile din istoric).
// Regulile ajung în cererile agenților de montaj și de fotografie și la propunerile pentru tura de noapte. Omul le vede, le confirmă sau le șterge în foaia Gust.
// Fișierul lui de gust nu se schimbă niciodată singur: Jarvis propune adăugiri, omul le vede ca diferență și doar ce aprobă el se scrie (aplicaPropunere).
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { config, PRIVAT } from './config.mjs';
import { simplu, ziua } from './clienti.mjs';
import { ultimele } from './istoric.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
export const FISIER = join(PRIVAT, 'gust.json');
export const DOMENII = ['video', 'foto', 'general'];
export const INCREDERI = ['explicit', 'repetat', 'o-data'];
const NUME_INCREDERE = { explicit: 'spus de el', repetat: 'repetat', 'o-data': 'văzut o dată' };
const NIVEL = { S: 'explicit', P: 'repetat', I: 'o-data' }, LITERA = { explicit: 'S', repetat: 'P', 'o-data': 'I' };
const scurt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function citeste() {
  let d = null;
  if (existsSync(FISIER)) { try { d = parseJson(readFileSync(FISIER, 'utf8')); } catch { try { copyFileSync(FISIER, join(PRIVAT, 'gust.stricat.json')); } catch { /* rămâne cum e */ } } }
  return { v: 1, fisier: typeof d?.fisier === 'string' ? d.fisier : '', decizii: Array.isArray(d?.decizii) ? d.decizii : [], stari: d?.stari && typeof d.stari === 'object' ? d.stari : {} };
}
function scrie(d) { mkdirSync(PRIVAT, { recursive: true }); writeFileSync(FISIER + '.nou', JSON.stringify(d, null, 1)); renameSync(FISIER + '.nou', FISIER); return d; }

/** Calea fișierului de gust: cea aleasă în foaie, altfel cea din configurarea proprietarului (`personal.gust`). Goală dacă nu e niciuna. */
export const caleFisier = (d = citeste()) => d.fisier || String(config().personal?.gust ?? '');

/* ---------- Domeniul și asemănarea ---------- */
const VIDEO = /video|montaj|premiere|secvent|timeline|cadr|taietur|tranzit|ritm|muzic|sunet|sfx|titl|subtitr|reel|clip|film|zoom|slow|export|edit|footage|cut|shot|transition|music|sound/;
const FOTO = /foto|lightroom|portret|piele|retus|preset|expuner|raw|poz|photo|portrait|skin|retouch/;
/** Domeniul unui text: video, foto sau general. */
export function domeniul(text, implicit = 'general') { const t = simplu(text); return FOTO.test(t) && !VIDEO.test(t) ? 'foto' : VIDEO.test(t) ? 'video' : implicit; }
const GOALE = new Set(['pentru', 'care', 'sunt', 'este', 'vreau', 'mai', 'din', 'cand', 'unde', 'fara', 'the', 'and', 'for', 'with', 'that', 'this', 'jarvis', 'niciodata', 'mereu', 'intotdeauna', 'never', 'always', 'te', 'rog', 'sa', 'se', 'la', 'in', 'pe', 'cu', 'de', 'nu', 'un', 'o', 'si', 'uri', 'urile', 'ul', 'lui', 'cele', 'cel', 'are', 'ales']);
/** Cuvintele care contează dintr-o regulă, tăiate la rădăcină: două reguli care spun același lucru cu alte terminații se recunosc. */
export const cuvinte = (text) => new Set(simplu(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !GOALE.has(w)).map((w) => w.slice(0, 4)));
/** Cât de mult seamănă două reguli, între 0 și 1. */
export function asemanare(a, b) { const x = cuvinte(a), y = cuvinte(b); if (!x.size || !y.size) return 0; let comune = 0; for (const w of x) if (y.has(w)) comune++; return comune / Math.min(x.size, y.size) >= 0.75 && comune >= Math.min(2, x.size, y.size) ? comune / (x.size + y.size - comune) : 0; }
const aceeasi = (a, b) => asemanare(a, b) >= (Math.min(cuvinte(a).size, cuvinte(b).size) < 2 ? 0.5 : 0.4);
const cheia = (text) => [...cuvinte(text)].sort().join('-').slice(0, 80) || simplu(text).slice(0, 80);

/* ---------- Fișierul de gust ---------- */
/**
 * Regulile dintr-un fișier de gust scris în markdown. Înțelege tabelele cu coloanele „Nivel” (S = spus, P = repetat, I = presupunere), „Regulă”
 * și, la alegere, „De unde știu”, și listele cu liniuță (o regulă scrisă de om e explicită; „[P]” sau „[I]” în față îi schimbă nivelul).
 * Titlurile „## …” dau secțiunea și, după cuvinte, domeniul.
 */
export function parseazaFisier(text) {
  const reguli = [], sectiuni = []; let sectiune = '', col = null, tabel = null;
  const linii = String(text ?? '').replace(/^﻿/, '').split(/\r?\n/);
  linii.forEach((l, i) => {
    const titlu = l.match(/^#{1,4}\s+(.+?)\s*#*$/); if (titlu) { sectiune = scurt(titlu[1], 80); col = null; tabel = null; sectiuni.push({ titlu: sectiune, linie: i, domeniu: domeniul(sectiune), tabel: null, lista: null }); return; }
    const s = sectiuni.at(-1);
    if (/^\s*\|/.test(l)) {
      const celule = l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (celule.every((c) => /^:?-{2,}:?$/.test(c))) return;
      if (!col) { const cap = celule.map(simplu), nivel = cap.findIndex((c) => /^(nivel|level|incredere)/.test(c)), regula = cap.findIndex((c) => /^(regula|rule|ce)/.test(c)); if (regula >= 0) { col = { nivel, regula, deUnde: cap.findIndex((c) => /de unde|sursa|source|why/.test(c)), cate: celule.length }; tabel = { ultima: i, col }; if (s) s.tabel = tabel; } return; }
      const t = scurt(celule[col.regula]?.replace(/\*\*|__|`/g, ''), 300); if (tabel) tabel.ultima = i; if (!t) return;
      const lit = col.nivel >= 0 ? celule[col.nivel]?.replace(/[^A-Za-z]/g, '').toUpperCase()[0] : 'S';
      reguli.push({ text: t, incredere: NIVEL[lit] ?? 'o-data', sectiune, domeniu: domeniul(sectiune + ' ' + t, s?.domeniu ?? 'general'), deUnde: col.deUnde >= 0 ? scurt(celule[col.deUnde], 200) : '', linie: i }); return;
    }
    col = null; tabel = null;
    const b = l.match(/^\s*[-*+]\s+(?:\[([SPI])\]\s*)?(.+)$/i);
    if (b && sectiune) { const t = scurt(b[2].replace(/\*\*|__|`/g, ''), 300); if (s) s.lista = { ultima: i }; if (t.length >= 6) reguli.push({ text: t, incredere: NIVEL[(b[1] ?? 'S').toUpperCase()], sectiune, domeniu: domeniul(sectiune + ' ' + t, s?.domeniu ?? 'general'), deUnde: '', linie: i }); }
  });
  return { reguli, sectiuni, linii };
}
/** Citește fișierul de gust. Întoarce { cale, exista, text, reguli, sectiuni } și nu aruncă: un fișier lipsă înseamnă doar că nu sunt reguli din el. */
export function fisierulDeGust(d = citeste()) {
  const cale = caleFisier(d); if (!cale) return { cale: '', exista: false, text: '', reguli: [], sectiuni: [] };
  try { if (statSync(cale).size > 1024 * 1024) return { cale, exista: true, preaMare: true, text: '', reguli: [], sectiuni: [] }; const text = readFileSync(cale, 'utf8'); return { cale, exista: true, text, ...parseazaFisier(text) }; } catch { return { cale, exista: false, text: '', reguli: [], sectiuni: [] }; }
}

/* ---------- Ce a spus sau a hotărât în Jarvis ---------- */
const PARERE = /\b(nu (mai )?(vreau|pune|puneti|folosi|face|adauga|baga)|fara |nu-mi place|nu imi place|imi place|mi-a placut|prefer|evita|de acum (inainte|incolo)|intotdeauna|mereu|niciodata|tine minte|ca regula|prea (mult|multa|multe|tare|lent|rapid|lung|scurt|saturat|contrast)|don't|do not|never|always|i prefer|i like|no more|too (much|many|fast|slow|long|short)|from now on|avoid)\b/;
const HOTARAT = /\b(tine minte|ca regula|de acum (inainte|incolo)|intotdeauna|mereu|niciodata|always|never|from now on|remember)\b/;
/** Părerile despre montaj și fotografii din cererile lui: [{ text, domeniu, explicit, la }]. Doar cele scurte și doar cele despre video sau foto (după cuvinte sau după agentul care a lucrat). */
export function dinIstoric(istoric = ultimele(3000)) {
  const r = [];
  for (const x of istoric) {
    if (x.anunt || !x.cerere || x.cerere.length > 300) continue;
    const t = simplu(x.cerere); if (!PARERE.test(t) || /\?\s*$/.test(x.cerere)) continue;
    const dom = /premiere|montaj|video/.test(x.agent ?? '') ? 'video' : /lightroom|foto/.test(x.agent ?? '') ? 'foto' : domeniul(t, ''); if (!dom) continue;
    r.push({ text: scurt(x.cerere.replace(/^\s*(hey\s+)?jarvis[,:]?\s*/i, ''), 240), domeniu: dom, explicit: HOTARAT.test(t), la: ziua(x.la ?? Date.now()) });
  }
  return r;
}

/* ---------- Regulile, adunate ---------- */
const treapta = (r) => INCREDERI.indexOf(r.incredere);
/**
 * Toate regulile, din fișier și din Jarvis, cu încrederea lor. O regulă din Jarvis care spune ce spune una din fișier se lipește de ea (și îi poate ridica încrederea).
 * `stare`: '' | 'confirmata' (omul a confirmat-o: devine explicită) | 'stearsa' (nu mai ajunge la agenți; în fișierul lui rămâne cum e).
 */
export function reguli({ d = citeste(), fisier = fisierulDeGust(d), istoric } = {}) {
  const l = [];
  for (const r of fisier.reguli) { if (l.some((x) => aceeasi(x.text, r.text))) continue; l.push({ cheie: cheia(r.text), text: r.text, domeniu: r.domeniu, incredere: r.incredere, sursa: 'fisier', sectiune: r.sectiune, deUnde: r.deUnde, vazuta: 0, prima: '', ultima: '' }); }
  const vazute = [...d.decizii.map((x) => ({ text: x.text, domeniu: x.domeniu, explicit: !!x.explicit, la: x.la, id: x.id })), ...dinIstoric(istoric)];
  for (const v of vazute) {
    let r = l.find((x) => aceeasi(x.text, v.text));
    if (!r) { r = { cheie: cheia(v.text), text: v.text, domeniu: DOMENII.includes(v.domeniu) ? v.domeniu : domeniul(v.text), incredere: 'o-data', sursa: 'jarvis', sectiune: '', deUnde: '', vazuta: 0, prima: v.la, ultima: v.la, zile: new Set() }; l.push(r); }
    r.zile ??= new Set(); r.zile.add(v.la + '|' + simplu(v.text)); r.vazuta = r.zile.size; if (v.la && (!r.prima || v.la < r.prima)) r.prima = v.la; if (v.la && v.la > r.ultima) r.ultima = v.la;
    const noua = v.explicit ? 'explicit' : r.vazuta >= 2 ? 'repetat' : 'o-data'; if (INCREDERI.indexOf(noua) < treapta(r)) r.incredere = noua;
    if (r.sursa === 'fisier' && r.incredere === 'o-data' && r.vazuta >= 1) r.incredere = 'repetat'; // presupunerea din fișier, văzută din nou în Jarvis
  }
  return l.map(({ zile, ...r }) => { const stare = d.stari[r.cheie] ?? ''; return { ...r, stare, incredere: stare === 'confirmata' ? 'explicit' : r.incredere }; })
    .sort((a, b) => treapta(a) - treapta(b) || DOMENII.indexOf(a.domeniu) - DOMENII.indexOf(b.domeniu) || b.vazuta - a.vazuta || a.text.localeCompare(b.text, 'ro'));
}
const active = (o) => reguli(o).filter((r) => r.stare !== 'stearsa');

/* ---------- Schimbările din foaie și din unelte ---------- */
export const eSchimbare = (ce) => ['noteaza', 'confirma', 'sterge', 'reda', 'fisier-pune'].includes(ce);
/** `noteaza` (o regulă sau o observație), `confirma`, `sterge`, `reda` (o regulă ștearsă revine), `fisier-pune` (calea fișierului de gust; doar de pe calculator). */
export function schimba(ce, date = {}, { acum = Date.now(), pePC = true } = {}) {
  const d = citeste();
  if (ce === 'noteaza') {
    const text = scurt(date.text, 240); if (text.length < 6) throw new Error('Scrie regula în câteva cuvinte.');
    const x = { id: randomUUID().slice(0, 8), la: ziua(acum), text, domeniu: DOMENII.includes(date.domeniu) ? date.domeniu : domeniul(text), explicit: date.explicit !== false, sursa: scurt(date.sursa, 20) || 'om' };
    d.decizii.push(x); if (d.decizii.length > 2000) d.decizii.splice(0, d.decizii.length - 2000);
    const r = reguli({ d }).find((y) => aceeasi(y.text, text)); if (r && d.stari[r.cheie] === 'stearsa') delete d.stari[r.cheie]; // spusă din nou, regula ștearsă revine
    scrie(d); return reguli({ d }).find((y) => aceeasi(y.text, text)) ?? x;
  }
  if (ce === 'confirma' || ce === 'sterge' || ce === 'reda') {
    const r = reguli({ d }).find((x) => x.cheie === date.cheie); if (!r) throw new Error('Nu găsesc regula aceea.');
    if (ce === 'reda') delete d.stari[r.cheie]; else d.stari[r.cheie] = ce === 'confirma' ? 'confirmata' : 'stearsa';
    if (ce === 'sterge' && r.sursa === 'jarvis') d.decizii = d.decizii.filter((x) => !aceeasi(x.text, r.text)); // observațiile notate dispar; cele din istoric rămân ascunse prin stare
    scrie(d); return { ...r, stare: d.stari[r.cheie] ?? '' };
  }
  if (ce === 'fisier-pune') {
    if (!pePC) throw new Error('Fișierul de gust se alege doar de pe calculator.');
    const cale = scurt(date.cale, 500).replace(/^"|"$/g, '');
    if (cale) { if (!['.md', '.txt', '.markdown'].includes(extname(cale).toLowerCase())) throw new Error('Fișierul de gust e un text simplu: .md sau .txt.'); if (!existsSync(cale) || !statSync(cale).isFile()) throw new Error('Nu găsesc fișierul acela.'); }
    d.fisier = cale; scrie(d); return { fisier: caleFisier(d) };
  }
  throw new Error('Schimbare necunoscută la gust.');
}

/* ---------- Pentru agenți și pentru tura de noapte ---------- */
/** Domeniile de care are nevoie un agent: montajul primește regulile video, fotografia pe cele foto; amândoi pe cele generale. Null pentru ceilalți. */
export const domeniileAgentului = (id) => (/premiere|montaj|video|resolve|davinci/i.test(id ?? '') ? ['video', 'general'] : /lightroom|foto|photo/i.test(id ?? '') ? ['foto', 'general'] : null);
const randuri = (l, max, lungime) => { const r = []; let n = 0; for (const x of l) { const rand = `- [${NUME_INCREDERE[x.incredere]}] ${x.text}`; if (r.length >= max || n + rand.length > lungime) break; r.push(rand); n += rand.length; } return r; };
/** Regulile de gust de pus în cererea unui agent. Gol pentru agenții care nu lucrează la montaj sau la fotografii, sau când nu e nicio regulă. */
export function textPentruAgent(id, o) {
  const dom = domeniileAgentului(id); if (!dom) return '';
  let l; try { l = active(o).filter((r) => dom.includes(r.domeniu)); } catch { return ''; }
  const r = randuri(l, 40, 5000); if (!r.length) return '';
  return `<gustul_lui>\nCum îi place lui să arate lucrul. Regulile „spus de el” le respecți; cele „repetat” le urmezi dacă cererea nu spune altfel; cele „văzut o dată” sunt doar presupuneri: ține cont de ele, dar nu le lua drept reguli. Dacă cererea de acum spune altceva, cererea câștigă.\n${r.join('\n')}\n</gustul_lui>`;
}
/** Regulile sigure (spuse sau repetate), pe scurt, pentru propunerile turei de noapte. */
export function pentruPropuneri(o) { try { return randuri(active(o).filter((r) => r.incredere !== 'o-data'), 15, 2000).map((x) => x.slice(2)); } catch { return []; } }

/* ---------- Propunerea de adăugiri în fișierul lui ---------- */
/**
 * Ce ar adăuga Jarvis în fișierul de gust: regulile învățate în Jarvis care nu sunt acolo (spuse, repetate sau confirmate; presupunerile nu),
 * scrise în felul fișierului (rând de tabel sau liniuță), fiecare la secțiunea domeniului ei. Doar o propunere: nu scrie nimic.
 */
export function propunere({ d = citeste(), istoric, acum = Date.now() } = {}) {
  const f = fisierulDeGust(d); if (!f.cale || !f.exista || f.preaMare) return { fisier: f.cale, exista: f.exista, adaugiri: [] };
  const noi = reguli({ d, fisier: f, istoric }).filter((r) => r.sursa === 'jarvis' && r.stare !== 'stearsa' && r.incredere !== 'o-data');
  const cuTabel = f.sectiuni.some((s) => s.tabel), adaugiri = noi.map((r) => {
    const s = f.sectiuni.find((x) => x.domeniu === r.domeniu && (cuTabel ? x.tabel : x.lista)) ?? null;
    const deUnde = r.stare === 'confirmata' ? `confirmat în Jarvis, ${ziua(acum)}` : r.incredere === 'explicit' ? `spus lui Jarvis, ${r.ultima || ziua(acum)}` : `văzut de ${cate(r.vazuta, 'o dată', 'ori')} în Jarvis`;
    const text = r.text.replace(/\|/g, '/'); let linie;
    if (cuTabel) { const col = s?.tabel.col ?? { nivel: 0, regula: 1, deUnde: 2, cate: 3 }, celule = Array(col.cate).fill(''); if (col.nivel >= 0) celule[col.nivel] = LITERA[r.incredere]; celule[col.regula] = text; if (col.deUnde >= 0) celule[col.deUnde] = deUnde; linie = '| ' + celule.join(' | ') + ' |'; }
    else linie = `- ${r.incredere === 'repetat' ? '[P] ' : ''}${text}`;
    return { cheie: r.cheie, text: r.text, incredere: r.incredere, domeniu: r.domeniu, sectiune: s?.titlu ?? SECTIUNE_NOUA, dupaLinia: s ? (cuTabel ? s.tabel.ultima : s.lista.ultima) : -1, linie };
  });
  return { fisier: f.cale, exista: true, cuTabel, adaugiri };
}
const SECTIUNE_NOUA = 'Învățate în Jarvis';
/** Textul nou al fișierului, cu adăugirile alese puse la locul lor. Fără efecte: doar socotește. */
export function cuAdaugiri(text, p, chei) {
  const alese = p.adaugiri.filter((a) => chei.includes(a.cheie)); if (!alese.length) return text;
  const capat = /\r\n/.test(text) ? '\r\n' : '\n', linii = text.split(/\r?\n/), laLoc = alese.filter((a) => a.dupaLinia >= 0).sort((a, b) => b.dupaLinia - a.dupaLinia), laCoada = alese.filter((a) => a.dupaLinia < 0);
  for (const a of laLoc) linii.splice(a.dupaLinia + 1, 0, a.linie);
  if (laCoada.length) { while (linii.length && !linii.at(-1).trim()) linii.pop(); linii.push('', `## ${SECTIUNE_NOUA}`, '', ...(p.cuTabel ? ['| Nivel | Regulă | De unde știu |', '|---|---|---|'] : []), ...laCoada.map((a) => a.linie), ''); }
  return linii.join(capat);
}
/**
 * Scrie în fișierul de gust adăugirile pe care omul le-a aprobat, una câte una, din foaia de pe calculator. Singurul loc din Jarvis care scrie în fișierul lui.
 * Fără `aprobat: true` și fără lista de chei nu face nimic. Înainte de scriere păstrează o copie a fișierului în folderul de date al lui Jarvis.
 */
export function aplicaPropunere(chei, { aprobat = false, pePC = true, acum = Date.now(), istoric } = {}) {
  if (!pePC) throw new Error('Fișierul de gust se schimbă doar de pe calculator.');
  if (aprobat !== true || !Array.isArray(chei) || !chei.length) throw new Error('Fișierul tău de gust se schimbă doar cu aprobarea ta: alege ce se adaugă și apasă Aprob.');
  const d = citeste(), p = propunere({ d, istoric, acum }); if (!p.exista) throw new Error('Nu găsesc fișierul de gust.');
  const alese = p.adaugiri.filter((a) => chei.includes(a.cheie)); if (!alese.length) throw new Error('Adăugirile acelea nu mai sunt de făcut.');
  const vechi = readFileSync(p.fisier, 'utf8'), nou = cuAdaugiri(vechi, p, chei);
  mkdirSync(PRIVAT, { recursive: true }); writeFileSync(join(PRIVAT, 'gust-inainte.md'), vechi);
  writeFileSync(p.fisier, nou); // aprobat de om, rând cu rând
  return { adaugate: alese.length, fisier: p.fisier };
}

/* ---------- Foaia ---------- */
/** Datele foii Gust. Pe telefon nu pleacă nici calea fișierului, nici propunerea de adăugiri. */
export function pagina({ pePC = true, acum = Date.now(), istoric } = {}) {
  const d = citeste(), f = fisierulDeGust(d), toate = reguli({ d, fisier: f, istoric }), p = pePC ? propunere({ d, istoric, acum }) : { adaugiri: [] };
  return { tip: 'gust', pePC, fisier: pePC ? f.cale : '', areFisier: !!f.cale, fisierGasit: f.exista, preaMare: !!f.preaMare, dinConfigurare: !d.fisier && !!f.cale,
    reguli: toate.filter((r) => r.stare !== 'stearsa'), sterse: toate.filter((r) => r.stare === 'stearsa'), propunere: p.adaugiri.map(({ cheie, text, incredere, sectiune, linie }) => ({ cheie, text, incredere, sectiune, linie })) };
}

/* ---------- Uneltele lui Jarvis ---------- */
export function unelteGust() {
  return [
    { nume: 'gust', citeste: true, descriere: 'Regulile de gust ale omului pentru montaj video și fotografii, cu încrederea fiecăreia: „spus de el”, „repetat” sau „văzut o dată” (doar o presupunere). Citește-le înainte să alegi cadre, tranziții, culoare sau retuș.',
      schema: { type: 'object', properties: { domeniu: { type: 'string', enum: DOMENII, description: 'gol pentru toate' } } },
      ruleaza: (a = {}) => { const l = active().filter((r) => !a.domeniu || r.domeniu === a.domeniu || r.domeniu === 'general'); return l.length ? l.slice(0, 60).map((r) => `- [${NUME_INCREDERE[r.incredere]}; ${r.domeniu}] ${r.text}`).join('\n') : 'Nu am nicio regulă de gust notată încă.'; } },
    { nume: 'gust_noteaza', citeste: false, descriere: 'Notează o regulă de gust când omul o spune sau judecă un rezultat („fără zoom-uri bruște”, „prea saturat”, „așa îmi place”). `explicit` e true când a spus-o ca regulă și false când e doar o observație din ce a ales. Se scrie doar în Jarvis: fișierul lui de gust nu se atinge; adăugirile i se propun în foaia Gust.',
      schema: { type: 'object', required: ['text'], properties: { text: { type: 'string', description: 'regula, pe scurt, în cuvintele lui' }, domeniu: { type: 'string', enum: DOMENII }, explicit: { type: 'boolean' } } },
      ruleaza: (a = {}, _ctx, acum = Date.now()) => { const r = schimba('noteaza', { text: a.text, domeniu: a.domeniu, explicit: a.explicit === true, sursa: 'unealta' }, { acum }); return `Am notat (${NUME_INCREDERE[r.incredere] ?? 'văzut o dată'}, ${r.domeniu}): ${r.text}`; } },
  ];
}

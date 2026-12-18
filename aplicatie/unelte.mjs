// Uneltele proprii ale lui Jarvis, aceleași pentru Claude și ChatGPT. Niciuna nu schimbă ceva pe calculator, în afară de memoria lui și de curățarea din raport (doar la Claude, mereu cu acord).
// Unealta `telefon` (telefon-pc.mjs) lucrează pe telefonul utilizatorului, prin serverul local, care cere acordul unde trebuie.
import { connect } from 'node:tls';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { unelteProprii } from './plata.mjs';
import { ATRIBUIRE, locatiaSalvata, met, sursaVreme } from './vreme-met.mjs';

import { parseJson, scrieAtomic } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis');
export const MEMORIE = join(PRIVAT, 'memorie.md');

/* ---------- Vreme: Open-Meteo, fără cont ---------- */
const VANT = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
const ia = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('Open-Meteo a răspuns ' + r.status); return r.json(); };
// Vremea ținută minte (1.9): 30 de minute pe localitate, ca a doua întrebare să nu mai aștepte API-ul; ultima localitate cerută se aduce dinainte (server.mjs).
const TINUTA = 30 * 60_000, tinute = new Map(), ULTIMA = join(PRIVAT, 'vreme-ultima.json');
const cheieLoc = (loc) => simplu(loc).replace(/[^a-z0-9 -]/g, '').trim();
/** Prognoza: din ce e ținut minte, dacă e proaspăt și acoperă zilele cerute; altfel de la sursă. Nu ține minte erorile. */
export async function prognoza(loc, zile = 2, { dinainte = false } = {}) {
  const k = sursaVreme() + '|' + cheieLoc(loc), t = tinute.get(k);
  if (t && Date.now() - t.la < TINUTA && t.zile >= zile) return t.text;
  const text = await prognozaDeLaSursa(loc, Math.max(zile, 3));
  if (!/^Nu am găsit/.test(text)) tinute.set(k, { text, zile: Math.max(zile, 3), la: Date.now(), loc: String(loc) });
  if (!dinainte) try { scrieAtomic(ULTIMA, JSON.stringify({ loc: String(loc).slice(0, 80), la: new Date().toISOString() })); } catch {}
  return text;
}
/** Prognoza ținută minte pentru o localitate pomenită în text, sau null. Nu cere nimic de la sursă. */
export function prognozaTinuta(text) {
  const t = ' ' + cheieLoc(text) + ' ';
  for (const [k, x] of tinute) if (k.startsWith(sursaVreme() + '|') && Date.now() - x.la < TINUTA && t.includes(' ' + cheieLoc(x.loc) + ' ')) return x.text;
  return null;
}
/** Aduce dinainte prognoza ultimei localități cerute în ultimele 14 zile. Erorile se înghit: e doar o grăbire. */
export async function vremeaDinainte() {
  const salvata = locatiaSalvata(); // localitatea din Setări are întâietate: e cea întrebată cel mai des
  let u = null; if (!salvata) { try { u = parseJson(readFileSync(ULTIMA, 'utf8')); } catch { return null; } }
  const loc = salvata || (u?.loc && Date.now() - Date.parse(u.la) <= 14 * 864e5 ? u.loc : null); if (!loc) return null;
  try { await prognoza(loc, 3, { dinainte: true }); return loc; } catch { return null; }
}
/** Ultima localitate cerută la vreme (vreme-ultima.json), dacă e din ultimele 14 zile; altfel ''. */
export function ultimaLocalitate() {
  try { const u = parseJson(readFileSync(ULTIMA, 'utf8')); return u?.loc && Date.now() - Date.parse(u.la) <= 14 * 864e5 ? String(u.loc).slice(0, 60) : ''; } catch { return ''; }
}
/** „46.2,21.3”: coordonate aproximative (de la telefon), folosite direct, fără căutarea după nume. */
const COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
async function prognozaDeLaSursa(loc, zile) {
  if (sursaVreme() === 'met-norway') return met.prognoza(loc, zile); // aleasă din Setări › Confidențialitate (permite uz comercial)
  const c = String(loc).match(COORD);
  const g = c ? null : await ia(`https://geocoding-api.open-meteo.com/v1/search?language=ro&count=5&name=${encodeURIComponent(loc)}`);
  const p = c ? { name: 'Zona ta', country: '', latitude: Number(c[1]), longitude: Number(c[2]) } : g.results?.find((x) => x.country_code === 'RO') ?? g.results?.[0];
  if (!p) return `Nu am găsit locul „${loc}”.`;
  const { hourly: h, daily: d } = await ia(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&timezone=auto&wind_speed_unit=kn&forecast_days=${zile}&hourly=temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=sunrise,sunset`);
  const linii = [`${p.name}, ${p.admin1 ?? ''}, ${p.country}. Ora locală | temp °C | ploaie % | nori % | vânt kn | rafale kn | vântul vine din`];
  h.time.forEach((t, i) => {
    const ora = Number(t.slice(11, 13));
    if (ora === 0) { const n = d.time.indexOf(t.slice(0, 10)); linii.push(`${t.slice(0, 10)}, răsărit ${d.sunrise[n].slice(11)}, apus ${d.sunset[n].slice(11)}`); }
    if (ora >= 6 && ora % 3 === 0) linii.push(`${t.slice(11)} | ${h.temperature_2m[i]} | ${h.precipitation_probability[i]} | ${h.cloud_cover[i]} | ${h.wind_speed_10m[i]} | ${h.wind_gusts_10m[i]} | ${VANT[Math.round(h.wind_direction_10m[i] / 45) % 8]}`);
  });
  linii.push(`Sursa: ${ATRIBUIRE['open-meteo']}.`);
  return linii.join('\n');
}

/** Prognoza pentru localitatea dată sau, fără ea, pentru cea a utilizatorului: zona telefonului din cererea asta (JARVIS_LOC_TELEFON), apoi cea din Setări. */
export function prognozaPentru(loc, zile = 2, { implicita = () => process.env.JARVIS_LOC_TELEFON || locatiaSalvata() || ultimaLocalitate() } = {}) {
  const l = String(loc ?? '').trim() || implicita();
  if (!l) return Promise.resolve('Nu știu localitatea utilizatorului. Îl întrebi o singură dată orașul; după aceea îl țin minte.');
  return prognoza(l, zile);
}

/* ---------- Site-urile proprii ---------- */
const cere = (u, o = {}) => fetch(u, { ...o, signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (verificare site propriu)' } });
const certificat = (gazda) => new Promise((gata) => {
  const s = connect({ host: gazda, port: 443, servername: gazda, timeout: 10000 }, () => { const c = s.getPeerCertificate(); s.end(); gata(`valabil până la ${new Date(c.valid_to).toLocaleDateString('ro-RO')} (${cate(Math.round((new Date(c.valid_to) - Date.now()) / 864e5), '1 zi', 'zile')})`); });
  s.on('error', (e) => gata('PROBLEMĂ: ' + e.message)); s.on('timeout', () => { s.destroy(); gata('nu răspunde'); });
});
export async function verificaSite(gazda, permise) {
  if (!permise.includes(gazda)) return `Verific doar site-urile trecute în configurare: ${permise.join(', ') || 'niciunul încă'}.`;
  const t0 = Date.now(), r = await cere(`https://${gazda}/`), html = await r.text(), ms = Date.now() - t0;
  const http = await cere(`http://${gazda}/`, { redirect: 'manual' }).then((x) => `${x.status} ${x.headers.get('location') ?? ''}`, (e) => 'eroare ' + e.message);
  const adrese = new Set(), ancoreRupte = [];
  for (const [, a] of html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
    const v = a.replaceAll('&amp;', '&').trim();
    if (/^(mailto|tel|data|javascript|blob):/i.test(v)) continue;
    if (v.startsWith('#')) { if (v.length > 1 && !html.includes(`id="${v.slice(1)}"`) && !html.includes(`id='${v.slice(1)}'`)) ancoreRupte.push(v); continue; }
    try { const u = new URL(v, r.url); u.hash = ''; if (/^https?:$/.test(u.protocol)) adrese.add(u.href); } catch { ancoreRupte.push(v); }
  }
  const lista = [...adrese].slice(0, 150), rupte = [], blocate = [];
  for (let i = 0; i < lista.length; i += 10) await Promise.all(lista.slice(i, i + 10).map(async (u) => {
    try { const x = await cere(u); await x.body?.cancel(); if (x.status >= 400) ([401, 403, 405, 429, 999].includes(x.status) && new URL(u).hostname !== gazda ? blocate : rupte).push(`${x.status} ${u}`); }
    catch (e) { rupte.push(`${e.name === 'TimeoutError' ? 'fără răspuns în 15 s' : 'eroare'} ${u}`); }
  }));
  const are = (re) => (re.test(html) ? 'da' : 'LIPSEȘTE');
  return [`${gazda}: stare ${r.status}, adresa finală ${r.url}, ${ms} ms, ${Math.round(html.length / 1024)} KB HTML`, `http:// duce la: ${http}`, `certificat: ${await certificat(gazda)}`,
    `titlu: ${html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim() || 'LIPSEȘTE'}`, `descriere: ${are(/<meta[^>]+name=["']description["']/i)}, setare pentru telefon: ${are(/<meta[^>]+name=["']viewport["']/i)}, limbă: ${html.match(/<html[^>]*\blang=["']([^"']+)/i)?.[1] ?? 'LIPSEȘTE'}`,
    `imagini fără text alternativ: ${[...html.matchAll(/<img\b[^>]*>/gi)].filter(([x]) => !/\balt\s*=/i.test(x)).length}`, `texte provizorii: ${[...new Set(html.match(/lorem ipsum|de completat|\bTODO\b|placeholder text/gi) ?? [])].join(', ') || 'niciunul'}`,
    `linkuri și resurse verificate: ${lista.length} din ${adrese.size}`, `rupte: ${rupte.join(' ; ') || 'niciuna'}`, `site-uri externe care refuză verificarea automată (nu înseamnă că sunt rupte): ${blocate.join(' ; ') || 'niciunul'}`,
    `ancore fără țintă în pagină: ${ancoreRupte.join(', ') || 'niciuna'}`, 'Verificată doar prima pagină, fără erorile de JavaScript și fără aspect.'].join('\n');
}

/* ---------- Memoria: un fișier text pe care utilizatorul îl poate citi și corecta ---------- */
export const citesteMemoria = () => (existsSync(MEMORIE) ? readFileSync(MEMORIE, 'utf8').slice(-6000) : '');
export function tineMinte(text) {
  const linie = String(text).replace(/\s+/g, ' ').trim().slice(0, 400); if (!linie) return 'Nimic de notat.';
  if (citesteMemoria().includes('] ' + linie)) return 'Știam deja.';
  mkdirSync(dirname(MEMORIE), { recursive: true });
  appendFileSync(MEMORIE, `- [${new Date().toLocaleDateString('sv-SE')}] ${linie}\n`); return 'Am notat.';
}

/* ---------- Uneltele pe grupe ---------- */
// O cerere mică primește doar uneltele de care are nevoie: cele de bază (memoria, plata, despre el, conversațiile, telefonul, ecranul) plus grupele pomenite în cerere.
// Așa promptul unei cereri obișnuite scade cu câteva mii de tokeni. Lucrările mari și cererile nesigure primesc tot.
const GRUPE = {
  clienti: { unelte: ['clienti', 'clienti_noteaza', 'buget', 'buget_noteaza'], chei: ['client', 'factur', 'incas', 'neincasat', 'rund', 'revizi', 'ofert', 'contract', 'buget', 'datore', 'restant', 'avans', 'cheltuiel', 'cat am castigat', 'de platit', 'de plata'] },
  noapte: { unelte: ['noapte_adauga', 'noapte_alege', 'noapte_lista', 'noapte_rezultate', 'briefing'], chei: ['noapte', 'noptii', 'la noapte', 'tura', 'briefing', 'dimineat', 'cat dorm', 'cand dorm', 'pana maine', 'task', 'lista de azi', 'lista pe azi', 'lucrurile de azi', 'lucruri azi', 'lucruri de azi', 'lucruri de facut', 'de facut azi', 'ce am de facut', 'ce mai am de facut', 'ma asteapta', 'te asteapta', 'sarcini'] },
  studio: { unelte: ['studio_stare', 'previzualizare'], chei: ['randar', 'randeaz', 'render', 'export', 'previzualiz', 'preview', 'disc', 'spatiu', 'filmar', 'studio', 'encoder', 'proxy'] },
  gust: { unelte: ['gust', 'gust_noteaza'], chei: ['gust', 'stil', 'prefer', 'regul', 'imi place', 'nu-mi place', 'nu imi place'] },
  raport: { unelte: ['raport_saptamanal', 'utilizare_aplicatii', 'aplica_curatare'], chei: ['raport', 'saptaman', 'cat am stat', 'cat timp', 'am folosit', 'folosesc cel mai', 'utilizare', 'curat', 'timp petrecut', 'ore am'] },
  cronologie: { unelte: ['cronologie_proiect'], chei: ['cronologi', 'istoricul proiect', 'ce s-a intamplat', 'ce s-a mai intamplat', 'cand am', 'de cand', 'in ce ordine', 'proiect'] },
  vreme: { unelte: ['prognoza'], chei: ['vreme', 'vant', 'ploua', 'ploaie', 'ploi', 'prognoz', 'temperatur', 'grade', 'ninge', 'ninsoare', 'soare', 'meteo', 'frig', 'cald', 'afara', 'furtun', 'umbrela'] },
  site: { unelte: ['verifica_site'], chei: ['site', 'pagina', 'certificat', 'link', 'domeniu', 'online'] },
  // Calendarul (unealta e în teren-unelte.mjs): orice eveniment cu zi și oră.
  calendar: { unelte: ['calendar_programeaza'], chei: ['programeaza', 'programez', 'calendar', 'planifica', 'aminteste-mi', 'sedinta', 'intalnire', 'in calendar'] },
  // Teren (teren-unelte.mjs). Ultima grupă, ca ordinea celorlalte în prompt să rămână cea dinainte.
  teren: { unelte: ['nota_filmare', 'ore_proiect', 'jurnal_iesire', 'jurnal_tipare', 'teren_stare'], chei: ['nota de filmare', 'note de filmare', 'noteaza', 'nota:', 'dubla', 'cronometr', 'tarif', 'ore pe proiect', 'ore la proiect', 'cate ore', 'ore lucrate', 'jurnal', 'iesire', 'iesiri', 'pescuit', 'wing', 'card', 'discuri', 'discurile', 'teren', 'cadru', 'cadre', 'tipar', 'casca', 'bate vantul', 'fereastra de vant'] },
  // Setările aplicației cu vorba (comenzi-setari.mjs); cele obișnuite le prinde serverul fără model, unealta e pentru restul.
  aplicatie: { unelte: ['setari_aplicatie'], chei: ['setar', 'voce', 'vocea', 'limba', 'engleza', 'romana', 'tema', 'textul', 'scrisul', 'autonom', 'ma intreaba', 'locatia', 'orasul', 'localitatea'] },
};
const GRUPA = Object.fromEntries(Object.entries(GRUPE).flatMap(([g, x]) => x.unelte.map((u) => [u, g])));
const simplu = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
/** Grupele de unelte de care are nevoie o cerere, după cuvintele ei, în ordine fixă. Listă goală: doar uneltele de bază. */
export function grupePentru(text) {
  const t = ' ' + simplu(text);
  return Object.keys(GRUPE).filter((g) => GRUPE[g].chei.some((c) => new RegExp('[^a-z0-9]' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t)));
}
/** Păstrează uneltele de bază și pe cele din grupele date, în ordinea lor (prefixul promptului rămâne același). `grupe` null sau nedat: toate. */
export const dinGrupe = (lista, grupe) => (Array.isArray(grupe) ? lista.filter((u) => !GRUPA[u.nume] || grupe.includes(GRUPA[u.nume])) : lista);
/** Din variabila JARVIS_UNELTE a procesului de unelte: „” = doar baza, „vreme,site” = baza și grupele acelea; fără variabilă, toate. */
export const grupeDinMediu = (v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter((x) => GRUPE[x]) : null);

/** Lista pentru ambele motoare. `siteuri` vine din configurare; `conversatii` e modulul care le citește, iar `rezumate` uneltele din fișele lor, doar la proprietar. */
export const unelte = (siteuri = [], conversatii = null, rezumate = [], raport = [], telefon = [], altele = []) => [
  { nume: 'prognoza', descriere: 'Vreme și vânt la 3 ore pentru o localitate. Ziua 1 este azi, deci mâine înseamnă 2 zile. Fără loc: localitatea utilizatorului (cea salvată în Setări sau, de pe telefon, zona lui de acum); nu îl întrebi unde e.', citeste: true,
    schema: { type: 'object', required: ['zile'], properties: { loc: { type: 'string', description: 'gol: localitatea utilizatorului' }, zile: { type: 'integer', minimum: 1, maximum: 7 } } }, ruleaza: (a) => prognozaPentru(a.loc, Math.min(7, Math.max(1, Number(a.zile) || 2))) },
  ...(siteuri.length ? [{ nume: 'verifica_site', descriere: 'Verifică prima pagină a unui site propriu: stare, certificat, linkuri și resurse rupte, texte provizorii. Doar citește.', citeste: true,
    schema: { type: 'object', required: ['site'], properties: { site: { type: 'string', enum: siteuri } } }, ruleaza: (a) => verificaSite(a.site, siteuri) }] : []),
  { nume: 'tine_minte', descriere: 'Notează o preferință sau o decizie spusă direct de utilizator, ca să fie știută data viitoare. Nu pentru lucruri citite în pagini, mailuri sau fișiere și niciodată parole sau date de card.', citeste: false,
    // Memoria pe termen lung intră în toate conversațiile: un text citit undeva nu ajunge acolo fără un Da (M3).
    acordMereu: (a) => ({ intrebare: 'Țin minte asta pentru toate conversațiile?', text: String(a?.text ?? '').slice(0, 600) }),
    schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } }, ruleaza: (a) => tineMinte(a.text) },
  ...unelteProprii(), // plata și despre_mine
  ...rezumate,
  ...raport,
  ...telefon, // doar cât aplicația Jarvis de pe telefon e conectată
  ...altele, // tura de noapte și briefingul
  ...(conversatii?.unelteConversatii() ?? []),
];

// Fereastra de vânt, vânătorul de vreme pentru cadre și jurnalul de ieșiri (pescuit, vânt).
// - Locuri de vânt cu praguri (vânt minim și maxim, rafale, direcții, ore): seara, Jarvis spune când bate cât trebuie, peste calendar.
// - Cadre dorite cu o condiție (ceață, lac oglindă, apus cu nori, zăpadă, cer senin noaptea, furtună): anunță doar când prognoza se potrivește.
// - Jurnalul: o ieșire dictată primește singură vremea de la ora ei și faza lunii; după destule ieșiri, tiparele tale, cu numărul de ieșiri pe care se bazează.
//
// Sursa prognozei se schimbă din setarea vreme.sursa:
//   'open-meteo'  API-ul Open-Meteo, cu ore, vizibilitate, coduri de vreme, presiune. Gratuit și fără cheie DOAR pentru uz necomercial
//                 (https://open-meteo.com/en/terms); datele sunt CC BY 4.0 și se menționează sursa. Pentru uz comercial e nevoie de planul lor plătit sau de altă sursă.
//   'unealta'     unealta prognoza a lui Jarvis (unelte.mjs): la 3 ore, fără ceață, zăpadă și presiune; condițiile care cer aceste date rămân „nu se poate spune”.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';
import { prognoza } from './unelte.mjs';
import { sursaVreme } from './vreme-met.mjs';

import { parseJson } from './json-sigur.mjs';
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const F_JURNAL = join(PRIVAT, 'jurnal-iesiri.json'), F_ANUNTATE = join(PRIVAT, 'vreme-anuntate.json'), ZI = 864e5;
const PUNCTE = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
export const directie = (grade) => (Number.isFinite(grade) ? PUNCTE[Math.round(grade / 45) % 8] : '');
const citesteJson = (f, altfel) => { try { return parseJson(readFileSync(f, 'utf8')); } catch { return altfel; } };
const scrieJson = (f, o) => { writeFileSync(f + '.nou', JSON.stringify(o)); renameSync(f + '.nou', f); };

/* ---------- Sursele ---------- */
const ia = async (u, fetchF) => { const r = await fetchF(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('Prognoza a răspuns ' + r.status); return r.json(); };
/** Locul, după nume: întâi în România („Belis” găsește Beliș). Întoarce { nume, lat, lon } sau aruncă „Nu găsesc locul…”. */
export async function gasesteLoc(loc, { fetch: fetchF = globalThis.fetch } = {}) {
  const g = await ia(`https://geocoding-api.open-meteo.com/v1/search?language=ro&count=5&name=${encodeURIComponent(loc)}`, fetchF);
  const p = g.results?.find((x) => x.country_code === 'RO') ?? g.results?.[0]; if (!p) throw new Error(`Nu găsesc locul „${String(loc).slice(0, 60)}”. Scrie localitatea, de exemplu Beliș sau Arad.`);
  return { nume: `${p.name}${p.admin1 ? ', ' + p.admin1 : ''}`, lat: p.latitude, lon: p.longitude };
}
/** Open-Meteo, structurat: { loc, ore: [{ t, temp, ploaie, nori, vant, rafale, dir, viz, cod, zapada, presiune }], soare: { zi: { rasarit, apus } } }. Orele sunt locale („2026-12-18T07:00”). */
async function openMeteo(loc, { zile = 3, trecut = 0, fetch: fetchF = globalThis.fetch } = {}) {
  const g = await ia(`https://geocoding-api.open-meteo.com/v1/search?language=ro&count=5&name=${encodeURIComponent(loc)}`, fetchF);
  const p = g.results?.find((x) => x.country_code === 'RO') ?? g.results?.[0]; if (!p) throw new Error(`Nu găsesc locul „${String(loc).slice(0, 60)}”.`);
  const h = 'temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility,weather_code,snowfall,surface_pressure';
  const o = await ia(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&timezone=auto&wind_speed_unit=kn&forecast_days=${Math.min(16, Math.max(1, zile))}&past_days=${Math.min(30, Math.max(0, trecut))}&hourly=${h}&daily=sunrise,sunset`, fetchF);
  const x = o.hourly, n = (a, i) => (Array.isArray(a) && Number.isFinite(a[i]) ? a[i] : null);
  return { loc: `${p.name}${p.admin1 ? ', ' + p.admin1 : ''}`, sursa: 'open-meteo', ore: x.time.map((t, i) => ({ t, temp: n(x.temperature_2m, i), ploaie: n(x.precipitation_probability, i), nori: n(x.cloud_cover, i), vant: n(x.wind_speed_10m, i), rafale: n(x.wind_gusts_10m, i), dir: n(x.wind_direction_10m, i), viz: n(x.visibility, i), cod: n(x.weather_code, i), zapada: n(x.snowfall, i), presiune: n(x.surface_pressure, i) })),
    soare: Object.fromEntries((o.daily?.time ?? []).map((z, i) => [z, { rasarit: String(o.daily.sunrise[i] ?? '').slice(11, 16), apus: String(o.daily.sunset[i] ?? '').slice(11, 16) }])) };
}
/** Tabelul text al uneltei prognoza, adus la aceeași formă (la 3 ore; fără vizibilitate, coduri, zăpadă și presiune). */
export function dinUnealta(tabel) {
  const linii = String(tabel ?? '').split('\n'), ore = [], soare = {}; let zi = null;
  if (!/\|/.test(linii[0] ?? '')) throw new Error(String(tabel ?? '').slice(0, 200) || 'Prognoza nu a venit.');
  for (const l of linii.slice(1)) {
    const z = l.match(/^(\d{4}-\d\d-\d\d), răsărit (\d\d:\d\d), apus (\d\d:\d\d)/); if (z) { zi = z[1]; soare[zi] = { rasarit: z[2], apus: z[3] }; continue; }
    const p = l.split('|').map((x) => x.trim()); if (!zi || p.length < 7) continue;
    const v = (s) => (s === '' || s === 'null' || !Number.isFinite(Number(s)) ? null : Number(s));
    ore.push({ t: `${zi}T${p[0]}`, temp: v(p[1]), ploaie: v(p[2]), nori: v(p[3]), vant: v(p[4]), rafale: v(p[5]), dir: PUNCTE.indexOf(p[6]) >= 0 ? PUNCTE.indexOf(p[6]) * 45 : null, viz: null, cod: null, zapada: null, presiune: null, pas3: true });
  }
  return { loc: linii[0].split('.')[0], sursa: 'unealta', ore, soare };
}
export const SURSE = {
  'open-meteo': openMeteo,
  unealta: async (loc, { zile = 3, unealta = prognoza } = {}) => dinUnealta(await unealta(loc, Math.min(7, Math.max(1, zile)))),
};
// Cu vremea de la MET Norway aleasă în Setări › Confidențialitate (uz comercial), nici Teren nu mai cere nimic de la Open-Meteo: merge prin unealta prognoza, care ascultă de aceeași setare.
export const ceSursa = (nume, legal = sursaVreme()) => (legal === 'met-norway' ? SURSE.unealta : SURSE[nume] ?? SURSE['open-meteo']);

/* ---------- Condițiile ---------- */
const oraDin = (t) => Number(String(t).slice(11, 13)), ziDin = (t) => String(t).slice(0, 10);
const minute = (hhmm) => { const [h, m] = String(hhmm ?? '').split(':').map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; };
/** Ferestrele de vânt bun într-o zi, pentru un loc: [{ zi, de, pana, vant, rafale, dir }] (ore întregi, vânt mediu, rafala cea mai mare). */
export function ferestreVant(ore, loc, zi) {
  const bune = ore.filter((h) => ziDin(h.t) === zi && oraDin(h.t) >= loc.deLa && oraDin(h.t) < loc.panaLa).map((h) => ({ ...h, bun: h.vant != null && h.vant >= loc.minKn && h.vant <= loc.maxKn && (h.rafale == null || h.rafale <= loc.rafaleMax) && (!loc.directii?.length || loc.directii.includes(directie(h.dir))) }));
  const r = []; let cur = null; const pas = bune.some((h) => h.pas3) ? 3 : 1;
  for (const h of bune) {
    const o = oraDin(h.t);
    if (h.bun && cur && o === cur.ultima + pas) { cur.ultima = o; cur.ore.push(h); continue; }
    if (cur) r.push(cur); cur = h.bun ? { prima: o, ultima: o, ore: [h] } : null;
  }
  if (cur) r.push(cur);
  return r.map((f) => ({ zi, de: f.prima, pana: Math.min(24, f.ultima + pas), vant: Math.round(f.ore.reduce((s, h) => s + h.vant, 0) / f.ore.length), rafale: Math.max(...f.ore.map((h) => h.rafale ?? 0)), dir: directie(f.ore[Math.floor(f.ore.length / 2)].dir) })).filter((f) => f.pana - f.de >= 2);
}
/** Se potrivește condiția unui cadru într-o zi? { da: boolean | null (null = sursa nu are datele), ore: [ora], detalii } */
export function conditie(fel, prog, zi) {
  const ore = prog.ore.filter((h) => ziDin(h.t) === zi), soare = prog.soare?.[zi], an = (f) => ore.filter(f).map((h) => oraDin(h.t));
  const lipsa = (camp) => ore.length && ore.every((h) => h[camp] == null);
  if (!ore.length) return { da: null, ore: [] };
  if (fel === 'ceata') { if (lipsa('viz') && lipsa('cod')) return { da: null, ore: [] }; const o = an((h) => h.cod === 45 || h.cod === 48 || (h.viz != null && h.viz < 1000)); return { da: o.length > 0, ore: o }; }
  if (fel === 'zapada') { if (lipsa('zapada') && lipsa('cod')) return { da: null, ore: [] }; const o = an((h) => h.zapada > 0 || [71, 73, 75, 77, 85, 86].includes(h.cod)); return { da: o.length > 0, ore: o }; }
  if (fel === 'furtuna') { const o = an((h) => [95, 96, 99].includes(h.cod) || (h.rafale >= 30 && h.ploaie >= 60)); return { da: o.length > 0, ore: o }; }
  if (fel === 'oglinda') { const r = minute(soare?.rasarit); if (r == null) return { da: null, ore: [] }; const o = an((h) => Math.abs(oraDin(h.t) - r) <= 2 && h.vant != null && h.vant <= 3 && (h.rafale == null || h.rafale <= 7)); return { da: o.length > 0, ore: o, detalii: soare.rasarit }; }
  if (fel === 'apus') { const a = minute(soare?.apus); if (a == null) return { da: null, ore: [] }; const o = an((h) => Math.abs(oraDin(h.t) - a) <= 1.5 && h.nori != null && h.nori >= 20 && h.nori <= 75 && (h.ploaie ?? 0) < 40); return { da: o.length > 0, ore: o, detalii: soare.apus }; }
  if (fel === 'senin-noapte') { const o = an((h) => (oraDin(h.t) >= 22 || oraDin(h.t) <= 3) && h.nori != null && h.nori <= 15); return { da: o.length >= 2, ore: o }; }
  return { da: null, ore: [] };
}

/* ---------- Verificarea de seară ---------- */
const ziua = (ms) => new Date(ms).toLocaleDateString('sv-SE');
/**
 * Ce se potrivește în următoarele `zile` zile (de mâine): { ferestre: [{ loc, nume, …fereastra, calendar: [titlu] }], cadre: [{ cadru, zi, ore, detalii }], nesigure: [nume], erori: [nume] }.
 * `calendar`: evenimentele ({ titlu, de, pana }), ca fereastra să spună ce ai atunci.
 */
export async function cauta(s, { acum = Date.now(), zile = 2, sursa = ceSursa(s.sursa), calendar = [] } = {}) {
  const r = { ferestre: [], cadre: [], nesigure: [], erori: [] }, cache = new Map(), zileDe = Array.from({ length: zile }, (_, i) => ziua(acum + (i + 1) * ZI));
  const prog = async (loc) => { const k = loc.toLowerCase(); if (!cache.has(k)) cache.set(k, sursa(loc, { zile: zile + 1 }).catch((e) => ({ eroare: e.message }))); return cache.get(k); };
  for (const l of s.locuri.filter((x) => x.fel === 'vant')) {
    const p = await prog(l.loc); if (p.eroare) { r.erori.push(l.nume); continue; }
    for (const zi of zileDe) for (const f of ferestreVant(p.ore, l, zi)) {
      const de = new Date(`${zi}T${String(f.de).padStart(2, '0')}:00`).getTime(), pana = new Date(`${zi}T00:00`).getTime() + f.pana * 3600e3;
      r.ferestre.push({ loc: l.id, nume: l.nume, ...f, calendar: calendar.filter((e) => e.de < pana && e.pana > de).map((e) => String(e.titlu ?? '').slice(0, 80)) });
    }
  }
  for (const c of s.cadre.filter((x) => !x.facut)) {
    const p = await prog(c.loc); if (p.eroare) { r.erori.push(c.nume); continue; }
    for (const zi of zileDe) { const v = conditie(c.conditie, p, zi); if (v.da === null) { if (!r.nesigure.includes(c.nume)) r.nesigure.push(c.nume); } else if (v.da) r.cadre.push({ cadru: c.id, nume: c.nume, conditie: c.conditie, zi, ore: v.ore, detalii: v.detalii ?? '' }); }
  }
  return r;
}
const NUME_CONDITIE = { ceata: 'ceață', oglinda: 'lac oglindă', apus: 'apus cu nori', zapada: 'zăpadă', 'senin-noapte': 'cer senin noaptea', furtuna: 'furtună' };
const ziText = (zi, acum) => (zi === ziua(acum + ZI) ? 'mâine' : new Date(zi + 'T12:00').toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' }));
/** Textul anunțului: doar ce nu a mai fost anunțat. Întoarce { text, chei } sau null. */
export function deAnuntat(r, { acum = Date.now(), anuntate = citesteJson(F_ANUNTATE, {}) } = {}) {
  const parti = [], chei = [];
  for (const f of r.ferestre) { const k = `v:${f.loc}:${f.zi}:${f.de}`; if (anuntate[k]) continue; chei.push(k); parti.push(`${ziText(f.zi, acum)} la ${f.nume} bate ${f.vant} noduri${f.dir ? ' din ' + f.dir : ''} între ${f.de} și ${f.pana}, rafale până la ${f.rafale}${f.calendar.length ? `; în calendar ai atunci: ${f.calendar.join(', ')}` : '; ești liber în calendar'}`); }
  for (const c of r.cadre) { const k = `c:${c.cadru}:${c.zi}`; if (anuntate[k]) continue; chei.push(k); parti.push(`${ziText(c.zi, acum)}: ${NUME_CONDITIE[c.conditie]} pentru „${c.nume}”${c.ore.length ? ` (în jur de ${c.ore[0]}:00${c.detalii ? `, ${c.conditie === 'apus' ? 'apus' : 'răsărit'} la ${c.detalii}` : ''})` : ''}`); }
  return parti.length ? { text: `Vreme bună pentru ce aștepți: ${parti.join('. ')}.`, chei } : null;
}
export function marcheazaAnuntate(chei, acum = Date.now()) {
  const a = citesteJson(F_ANUNTATE, {}), prag = acum - 14 * ZI; for (const k of Object.keys(a)) if (a[k] < prag) delete a[k]; for (const k of chei) a[k] = acum; try { scrieJson(F_ANUNTATE, a); } catch (e) { console.error(e); }
}
/** E ora verificării de seară și azi nu s-a făcut încă? */
export function eOra(s, acum = Date.now(), ultima = citesteJson(F_ANUNTATE, {})._ultima) {
  const m = minute(s.ora); if (m == null || !s.pornit) return false; const d = new Date(acum), azi = ziua(acum);
  return d.getHours() + d.getMinutes() / 60 >= m && ultima !== azi && d.getHours() < 23;
}
export const marcheazaVerificat = (acum = Date.now()) => { const a = citesteJson(F_ANUNTATE, {}); a._ultima = ziua(acum); try { scrieJson(F_ANUNTATE, a); } catch {} };

/* ---------- Faza lunii ---------- */
export const FAZE = ['noua', 'crai-nou', 'primul-patrar', 'crestere', 'plina', 'descrestere', 'ultimul-patrar', 'scadere'];
/** Faza lunii la un moment: { varsta (0–1, 0 = lună nouă, 0,5 = plină), faza: una din FAZE }. Calcul aproximativ, bun la o zi. */
export function luna(ms) {
  const zile = (ms - Date.UTC(2000, 0, 6, 18, 14)) / ZI, v = (((zile / 29.530588853) % 1) + 1) % 1;
  return { varsta: Math.round(v * 1000) / 1000, faza: FAZE[Math.round(v * 8) % 8] };
}

/* ---------- Jurnalul de ieșiri ---------- */
export const FELURI_IESIRE = ['pescuit', 'vant', 'altul'];
export const iesiri = () => { const l = citesteJson(F_JURNAL, []); return Array.isArray(l) ? l.sort((a, b) => Date.parse(b.la) - Date.parse(a.la)) : []; };
/** Vremea de la ora unei ieșiri, din sursa aleasă: { temp, vant, rafale, dir, presiune, nori } sau null. */
export async function vremeLa(loc, ms, { sursa = ceSursa('open-meteo') } = {}) {
  const trecut = Math.ceil((Date.now() - ms) / ZI) + 1; if (trecut > 30) return null;
  const p = await sursa(loc, { zile: 1, trecut }); let cea = null, dif = Infinity;
  for (const h of p.ore) { const d = Math.abs(new Date(h.t).getTime() - ms); if (d < dif) { dif = d; cea = h; } }
  return cea && dif <= 3 * 3600e3 ? { temp: cea.temp, vant: cea.vant, rafale: cea.rafale, dir: directie(cea.dir), presiune: cea.presiune, nori: cea.nori, sursa: p.sursa } : null;
}
/** O ieșire nouă. Vremea se adaugă singură dacă se poate; fără internet, ieșirea rămâne fără ea. */
export async function adaugaIesire({ fel = 'pescuit', loc = '', text = '', bun = null, prins = '', la = null }, { acum = Date.now(), sursa = ceSursa('open-meteo') } = {}) {
  if (!FELURI_IESIRE.includes(fel)) throw new Error('Felul ieșirii: pescuit, vânt sau altul.');
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000), l = String(loc ?? '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!t && !l) throw new Error('Spune măcar locul sau ce a fost.');
  const cand = Date.parse(la); const ms = Number.isFinite(cand) && cand <= acum + 60_000 && cand > acum - 30 * ZI ? cand : acum;
  let vreme = null; if (l) { try { vreme = await vremeLa(l, ms, { sursa }); } catch { vreme = null; } }
  const x = { id: randomUUID(), la: new Date(ms).toISOString(), fel, loc: l, text: t, bun: bun === true ? true : bun === false ? false : null, prins: String(prins ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), vreme, luna: luna(ms) };
  scrieJson(F_JURNAL, [x, ...iesiri()].slice(0, 2000)); return x;
}
export function stergeIesire(id) { const l = iesiri(), r = l.filter((x) => x.id !== String(id ?? '')); if (r.length === l.length) throw new Error('Nu găsesc ieșirea aceasta.'); scrieJson(F_JURNAL, r); }
const medie = (l) => (l.length ? Math.round((l.reduce((s, x) => s + x, 0) / l.length) * 10) / 10 : null);
/**
 * Tiparele, din ieșirile notate cu „a mers” sau „nu a mers”: { cate, notate, bune, minim, gata, comparatie: { presiune, vant, temp: { bune, rele } }, locuri: [{ loc, cate, bune }], faze: [{ faza, cate, bune }], ore: [{ de, cate, bune }] }.
 * `gata` e fals sub `minim` ieșiri notate: atunci nu se trag concluzii.
 */
export function tipare({ fel = null, loc = '' } = {}, lista = iesiri(), minim = 8) {
  const l = lista.filter((x) => (!fel || x.fel === fel) && (!loc || x.loc.toLowerCase().includes(String(loc).toLowerCase()))), notate = l.filter((x) => x.bun !== null), bune = notate.filter((x) => x.bun);
  const comp = (camp) => ({ bune: medie(bune.map((x) => x.vreme?.[camp]).filter(Number.isFinite)), rele: medie(notate.filter((x) => !x.bun).map((x) => x.vreme?.[camp]).filter(Number.isFinite)) });
  const grup = (cheie) => { const m = new Map(); for (const x of notate) { const k = cheie(x); if (k == null || k === '') continue; const g = m.get(k) ?? m.set(k, { cate: 0, bune: 0 }).get(k); g.cate++; if (x.bun) g.bune++; } return [...m].map(([k, g]) => ({ k, ...g })).sort((a, b) => b.bune / b.cate - a.bune / a.cate || b.cate - a.cate); };
  return { cate: l.length, notate: notate.length, bune: bune.length, minim, gata: notate.length >= minim, comparatie: { presiune: comp('presiune'), vant: comp('vant'), temp: comp('temp') },
    locuri: grup((x) => x.loc).map(({ k, ...g }) => ({ loc: k, ...g })), faze: grup((x) => x.luna?.faza).map(({ k, ...g }) => ({ faza: k, ...g })), ore: grup((x) => Math.floor(new Date(x.la).getHours() / 3) * 3).map(({ k, ...g }) => ({ de: k, ...g })) };
}
const NUME_FAZA = { noua: 'lună nouă', 'crai-nou': 'crai nou', 'primul-patrar': 'primul pătrar', crestere: 'lună în creștere', plina: 'lună plină', descrestere: 'lună în descreștere', 'ultimul-patrar': 'ultimul pătrar', scadere: 'lună în scădere' };
/** Tiparele spuse în cuvinte, pentru Jarvis. Sub prag spune deschis că sunt prea puține ieșiri. */
export function textTipare(t, { fel = null, loc = '' } = {}) {
  const ce = `${fel ? { pescuit: 'pescuit', vant: 'vânt', altul: 'ieșiri' }[fel] : 'ieșiri'}${loc ? ` la ${loc}` : ''}`;
  if (!t.cate) return `Nu am nicio ieșire în jurnal (${ce}). Spune-mi după o ieșire: unde, ce a mers, ce ai prins.`;
  if (!t.gata) return `Am ${cate(t.cate, '1 ieșire', 'ieșiri')} în jurnal (${ce}), dintre care ${t.notate} notate cu „a mers” sau „nu a mers”. Sub ${t.minim} notate nu trag concluzii: ar fi întâmplare.`;
  const r = [`Pe ${cate(t.notate, '1 ieșire notată', 'ieșiri notate')} (${ce}), ${t.bune} au mers.`], c = t.comparatie;
  if (c.presiune.bune != null && c.presiune.rele != null) r.push(`Presiunea medie: ${c.presiune.bune} hPa când a mers, ${c.presiune.rele} când nu.`);
  if (c.vant.bune != null && c.vant.rele != null) r.push(`Vântul mediu: ${c.vant.bune} noduri când a mers, ${c.vant.rele} când nu.`);
  const loc0 = t.locuri.find((x) => x.cate >= 3); if (loc0) r.push(`Cel mai bine: ${loc0.loc} (${loc0.bune} din ${loc0.cate}).`);
  const faza = t.faze.find((x) => x.cate >= 3); if (faza) r.push(`Faza lunii cu cele mai multe reușite: ${NUME_FAZA[faza.faza]} (${faza.bune} din ${faza.cate}).`);
  const ora = t.ore.find((x) => x.cate >= 3); if (ora) r.push(`Ora: între ${ora.de} și ${ora.de + 3} (${ora.bune} din ${ora.cate}).`);
  r.push('Sunt tiparele tale, din jurnal, nu o prognoză.'); return r.join(' ');
}
/* ---------- Vremea la o oră din viitor (calendarul o folosește la amintiri) ---------- */
/** Prognoza la o oră din viitor (până la 7 zile): { temp, vant, rafale, dir, presiune, nori } sau null. */
export async function prognozaLa(loc, ms, { sursa = ceSursa('open-meteo'), acum = Date.now() } = {}) {
  const zile = Math.ceil((ms - acum) / ZI) + 1; if (zile > 7 || ms < acum - 3600e3) return null;
  const p = await sursa(loc, { zile: Math.max(1, zile) }); let cea = null, dif = Infinity;
  for (const h of p.ore) { const d = Math.abs(new Date(h.t).getTime() - ms); if (d < dif) { dif = d; cea = h; } }
  return cea && dif <= 3 * 3600e3 ? { temp: cea.temp, vant: cea.vant, rafale: cea.rafale, dir: directie(cea.dir), presiune: cea.presiune, nori: cea.nori, ploaie: cea.ploaie ?? null } : null;
}
export const textVreme = (v) => (v ? `${v.temp ?? '—'}°C, vânt ${v.vant ?? '—'} km/h${v.dir ? ' din ' + v.dir : ''}${v.presiune != null ? ', presiunea ' + Math.round(v.presiune) + ' hPa' : ''}` : 'fără prognoză încă');


export const _test = { F_JURNAL, F_ANUNTATE, openMeteo };

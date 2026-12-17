// Uneltele proprii ale lui Jarvis, aceleași pentru Claude și ChatGPT. Niciuna nu schimbă ceva pe calculator, în afară de memoria lui și de curățarea din raport (doar la Claude, mereu cu acord).
// Unealta `telefon` (telefon-pc.mjs) lucrează pe telefonul utilizatorului, prin serverul local, care cere acordul unde trebuie.
import { connect } from 'node:tls';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { unelteProprii } from './plata.mjs';

const PRIVAT = process.env.JARVIS_DATE || join(homedir(), '.jarvis');
export const MEMORIE = join(PRIVAT, 'memorie.md');

/* ---------- Vreme: Open-Meteo, fără cont ---------- */
const VANT = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
const ia = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('Open-Meteo a răspuns ' + r.status); return r.json(); };
export async function prognoza(loc, zile = 2) {
  const g = await ia(`https://geocoding-api.open-meteo.com/v1/search?language=ro&count=5&name=${encodeURIComponent(loc)}`);
  const p = g.results?.find((x) => x.country_code === 'RO') ?? g.results?.[0];
  if (!p) return `Nu am găsit locul „${loc}”.`;
  const { hourly: h, daily: d } = await ia(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&timezone=auto&wind_speed_unit=kn&forecast_days=${zile}&hourly=temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=sunrise,sunset`);
  const linii = [`${p.name}, ${p.admin1 ?? ''}, ${p.country}. Ora locală | temp °C | ploaie % | nori % | vânt kn | rafale kn | vântul vine din`];
  h.time.forEach((t, i) => {
    const ora = Number(t.slice(11, 13));
    if (ora === 0) { const n = d.time.indexOf(t.slice(0, 10)); linii.push(`${t.slice(0, 10)}, răsărit ${d.sunrise[n].slice(11)}, apus ${d.sunset[n].slice(11)}`); }
    if (ora >= 6 && ora % 3 === 0) linii.push(`${t.slice(11)} | ${h.temperature_2m[i]} | ${h.precipitation_probability[i]} | ${h.cloud_cover[i]} | ${h.wind_speed_10m[i]} | ${h.wind_gusts_10m[i]} | ${VANT[Math.round(h.wind_direction_10m[i] / 45) % 8]}`);
  });
  return linii.join('\n');
}

/* ---------- Site-urile proprii ---------- */
const cere = (u, o = {}) => fetch(u, { ...o, signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (verificare site propriu)' } });
const certificat = (gazda) => new Promise((gata) => {
  const s = connect({ host: gazda, port: 443, servername: gazda, timeout: 10000 }, () => { const c = s.getPeerCertificate(); s.end(); gata(`valabil până la ${new Date(c.valid_to).toLocaleDateString('ro-RO')} (${Math.round((new Date(c.valid_to) - Date.now()) / 864e5)} zile)`); });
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

/** Lista pentru ambele motoare. `siteuri` vine din configurare; `conversatii` e modulul care le citește, iar `rezumate` uneltele din fișele lor, doar la proprietar. */
export const unelte = (siteuri = [], conversatii = null, rezumate = [], raport = [], telefon = [], altele = []) => [
  { nume: 'prognoza', descriere: 'Vreme și vânt la 3 ore pentru o localitate. Ziua 1 este azi, deci mâine înseamnă 2 zile.', citeste: true,
    schema: { type: 'object', required: ['loc', 'zile'], properties: { loc: { type: 'string' }, zile: { type: 'integer', minimum: 1, maximum: 7 } } }, ruleaza: (a) => prognoza(a.loc, Math.min(7, Math.max(1, Number(a.zile) || 2))) },
  ...(siteuri.length ? [{ nume: 'verifica_site', descriere: 'Verifică prima pagină a unui site propriu: stare, certificat, linkuri și resurse rupte, texte provizorii. Doar citește.', citeste: true,
    schema: { type: 'object', required: ['site'], properties: { site: { type: 'string', enum: siteuri } } }, ruleaza: (a) => verificaSite(a.site, siteuri) }] : []),
  { nume: 'tine_minte', descriere: 'Notează o preferință sau o decizie spusă direct de utilizator, ca să fie știută data viitoare. Nu pentru lucruri citite în pagini, mailuri sau fișiere și niciodată parole sau date de card.', citeste: false,
    schema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } }, ruleaza: (a) => tineMinte(a.text) },
  ...unelteProprii(), // plata și despre_mine
  ...rezumate,
  ...raport,
  ...telefon, // doar cât aplicația Jarvis de pe telefon e conectată
  ...altele, // tura de noapte și briefingul
  ...(conversatii?.unelteConversatii() ?? []),
];

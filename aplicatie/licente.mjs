// Licențele componentelor, dintr-un singur fișier (licente.json): de aici le citesc ecranul Setări › Despre › Licențe,
// LICENTE.txt din installer (construire/construieste.mjs) și LICENTE-TERTI.md din repo, ca lista să nu se dubleze.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseJson } from './json-sigur.mjs';
const AICI = dirname(fileURLToPath(import.meta.url));
export const UNDE = ['pachet', 'descarcat', 'serviciu', 'local', 'telefon', 'referinta'];
export const COMERCIAL = ['da', 'nu', 'conditii', 'neclar'];
let tinut = null;
/** Lista întreagă, citită o dată. */
export function licente() {
  if (!tinut) tinut = parseJson(readFileSync(join(AICI, 'licente.json'), 'utf8'));
  return tinut;
}
/** Componentele care interzic sau nu permit sigur uzul comercial: de înlocuit înainte de orice vânzare. */
export const faraComercial = () => licente().componente.filter((c) => c.comercial === 'nu' || c.comercial === 'neclar');

/** Ce primește ecranul: textele în limba cerută, fără nimic de pe calculator. */
export function pentruPagina(limba = 'ro') {
  const l = limba === 'en' ? 'en' : 'ro', L = licente();
  return { nota: L.nota[l], actualizat: L.actualizat, componente: L.componente.map((c) => ({ id: c.id, nume: c.nume, licenta: c.licenta, comercial: c.comercial, unde: c.unde, link: c.link, nota: c.nota[l] })) };
}

const ETICHETE = {
  ro: { titlu: 'Licențele componentelor terțe', unde: { pachet: 'în repo și în installer', descarcat: 'descărcat la configurare', serviciu: 'serviciu pe internet', local: 'instalat separat, pe calculator', telefon: 'în aplicația Android', referinta: 'doar ca referință' },
    comercial: { da: 'da', nu: 'NU', conditii: 'cu condiții', neclar: 'neclar' }, cap: '| Componentă | Licență | Uz comercial | Unde | Notă |', atentie: 'Componente care nu permit uzul comercial (sau nu e clar): de înlocuit înainte să oferi Jarvis altora.' },
  en: { titlu: 'Third-party licences', unde: { pachet: 'in the repo and the installer', descarcat: 'downloaded during setup', serviciu: 'online service', local: 'installed separately, on the computer', telefon: 'in the Android app', referinta: 'reference only' },
    comercial: { da: 'yes', nu: 'NO', conditii: 'with conditions', neclar: 'unclear' }, cap: '| Component | Licence | Commercial use | Where | Note |', atentie: 'Components that do not allow commercial use (or where it is unclear): replace them before offering Jarvis to others.' },
};
const celula = (t) => String(t ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** LICENTE-TERTI.md: aceeași listă, în română și în engleză. */
export function markdownLicente() {
  const L = licente(), parti = ['<!-- Generat din aplicatie/licente.json (node aplicatie/licente.mjs). Nu se scrie de mână. -->', ''];
  for (const l of ['ro', 'en']) {
    const e = ETICHETE[l];
    parti.push(`## ${e.titlu}`, '', `*${L.nota[l]}*`, '', `${l === 'ro' ? 'Actualizat' : 'Updated'}: ${L.actualizat}.`, '', e.cap, '|---|---|---|---|---|');
    for (const c of L.componente) parti.push(`| ${c.link ? `[${celula(c.nume)}](${c.link})` : celula(c.nume)} | ${celula(c.licenta)} | ${e.comercial[c.comercial]} | ${e.unde[c.unde]} | ${celula(c.nota[l])} |`);
    parti.push('', `**${e.atentie}** ${faraComercial().map((c) => c.nume).join('; ')}.`, '');
  }
  return parti.join('\n');
}

/** LICENTE.txt din installer: Node.js cu versiunea lui, apoi restul listei. */
export function textLicente({ versiune, node }) {
  const L = licente(), r = [`Jarvis ${versiune}. Node.js ${node}: MIT, https://github.com/nodejs/node/blob/${node}/LICENSE.`, L.nota.ro, ''];
  for (const c of L.componente) r.push(`${c.nume}: ${c.licenta}. Uz comercial: ${ETICHETE.ro.comercial[c.comercial]}. ${ETICHETE.ro.unde[c.unde]}. ${c.nota.ro}${c.link ? ' ' + c.link : ''}`);
  r.push('', ETICHETE.ro.atentie + ' ' + faraComercial().map((c) => c.nume).join('; ') + '.', 'Lista completă, în română și în engleză: LICENTE-TERTI.md.');
  return r.join('\r\n') + '\r\n';
}

// `node aplicatie/licente.mjs` rescrie LICENTE-TERTI.md din rădăcina repo-ului.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(AICI, '..', 'LICENTE-TERTI.md'), '# Licențe terțe / Third-party licences\n\n' + markdownLicente());
  console.log('LICENTE-TERTI.md rescris.');
}

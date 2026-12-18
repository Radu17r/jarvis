// Acordurile de la prima folosire (microfonul, lucrul pe ecran, notificările, ce pleacă de pe calculator), ținute minte cu data și versiunea textului.
// Se retrag din Setări › Confidențialitate. Acordul cerut de Windows sau de browser rămâne separat: acesta spune doar că omul a citit ce se întâmplă.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PRIVAT } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
export const FELURI = ['date', 'microfon', 'ecran', 'notificari'];
// Crește când se schimbă textul unui acord: acordul vechi nu mai ține și omul îl vede din nou.
export const VERSIUNE_TEXTE = 1;

/** @param {{fisier?: string, acum?: () => number}} o */
export function creeazaAcorduri({ fisier = join(PRIVAT, 'acorduri.json'), acum = () => Date.now() } = {}) {
  const citeste = () => { try { const o = parseJson(readFileSync(fisier, 'utf8')); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const scrie = (o) => { mkdirSync(dirname(fisier), { recursive: true }); writeFileSync(fisier + '.nou', JSON.stringify(o, null, 1)); renameSync(fisier + '.nou', fisier); };
  const verifica = (fel) => { if (!FELURI.includes(fel)) throw new Error('Acord necunoscut.'); return fel; };
  return {
    /** Toate, pentru ecran: { fel: { la, versiune, valabil } }. */
    lista() { const o = citeste(); return Object.fromEntries(FELURI.map((f) => [f, o[f] ? { la: o[f].la, versiune: o[f].versiune, valabil: o[f].versiune === VERSIUNE_TEXTE } : null])); },
    are(fel) { const x = citeste()[fel]; return !!x && x.versiune === VERSIUNE_TEXTE; },
    da(fel) { verifica(fel); const o = citeste(); o[fel] = { la: new Date(acum()).toISOString(), versiune: VERSIUNE_TEXTE }; scrie(o); return this.lista(); },
    retrage(fel) { verifica(fel); const o = citeste(); if (o[fel]) { delete o[fel]; scrie(o); } return this.lista(); },
    exista: () => existsSync(fisier),
  };
}
export const acorduri = creeazaAcorduri();

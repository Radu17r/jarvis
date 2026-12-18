// Funcțiile opționale, pe calculator: registrul e în web/module.mjs (același și în pagină); aici e legătura cu setările,
// poarta pentru comenzile paginii și potrivirea de la prima pornire după actualizare.
import { config, puneModuleV } from './config.mjs';
import { puneSetari, setari } from './setari.mjs';
import { MODULE, ceasPornit, comandaOprita, pornit as pornitIn, unelteOprite } from './web/module.mjs';
import { TEXTE_LOCURI } from './web/texte-locuri.mjs';

/** Numele funcției, în română (pe calculator mesajele sunt în română; pagina le traduce după cheie). */
export const numeModul = (m) => TEXTE_LOCURI.ro['ag.' + (m?.id ?? m)] ?? String(m?.id ?? m);
export const textOprit = (m) => TEXTE_LOCURI.ro['ag.oprit'].replace('{0}', numeModul(m));
// Cuvintele după care o cerere ține clar de o funcție (textul curățat: fără diacritice, litere mici). Cu funcția oprită, Jarvis spune pe loc că e oprită.
export const CUVINTE = {
  ore: ['porneste cronometrul', 'opreste cronometrul', 'ore pe proiect'], retete: ['reteta'], noapte: ['tura de noapte'], gust: ['gustul meu'],
  card: ['copiaza cardul', 'sanatatea discurilor'], note: ['nota de filmare', 'noteaza dubla'], filmare: ['lista de echipament'],
  atelier: ['transcrie', 'trieaza pozele', 'markere din observatii'], aerliber: ['fereastra de vant', 'locurile de vant', 'cand bate vantul'], jurnal: ['jurnal de iesiri', 'jurnalul de iesiri', 'am fost la pescuit', 'noteaza iesirea'],
};
/** Funcția oprită pomenită în cerere, sau null. */
export function cuvantOprit(textCurat, stare) {
  for (const m of MODULE) if (!pornitIn(m.id, stare) && (CUVINTE[m.id] ?? []).some((c) => new RegExp('(^|[^a-z0-9])' + c).test(textCurat))) return m;
  return null;
}

export * from './web/module.mjs';
/** Starea de acum: { id: bool } din Setări. */
// JARVIS_TOATE_MODULELE=1: toate pornite (doar pentru testele care încearcă fiecare funcție pe rând).
export const stareModule = () => (process.env.JARVIS_TOATE_MODULELE === '1' ? Object.fromEntries(MODULE.map((m) => [m.id, true])) : setari().module);
export const pornit = (id) => pornitIn(id, stareModule());
/** Ceasul cu numele dat are voie să lucreze acum? */
export const ceasActiv = (nume) => ceasPornit(nume, stareModule());
/** Comanda paginii ține de o funcție oprită: aruncă o eroare cu codul 409 și un mesaj pe înțeles. */
export function poarta(grup, ce) {
  const m = comandaOprita(grup, ce, stareModule());
  if (m) throw Object.assign(new Error(textOprit(m)), { status: 409, modul: m.id });
}
/** Uneltele lui Jarvis care nu mai ajung la el. */
export const unelteScoase = () => unelteOprite(stareModule());

/**
 * Prima pornire după actualizarea care aduce funcțiile: ce folosea omul deja rămâne pornit, chiar dacă la o instalare nouă ar fi oprit.
 * `are`: id → are date? (funcții care citesc fișierele fiecărei părți). Se face o singură dată (config.moduleV).
 */
export const MODULE_V = 2; // 2: Pescuit, Vânt și Cadre au devenit un singur agent, Ieșiri în aer liber, plus Jurnalul de ieșiri
export async function potrivesteModule(are = null) {
  if (config().moduleV >= MODULE_V) return null;
  const verif = are ?? (await semneDeFolosire());
  const pune = {}, vechi = setari().module ?? {};
  if (vechi.pescuit || vechi.vant || vechi.cadre) Object.assign(pune, { aerliber: true, jurnal: true }); // cei din versiunea 1
  for (const m of MODULE) {
    if (m.implicit) continue;
    let da = false; try { da = !!(await verif[m.id]?.()); } catch {}
    if (da) pune[m.id] = true;
  }
  if (Object.keys(pune).length) puneSetari({ module: pune });
  puneModuleV(MODULE_V);
  return pune;
}
/** Semnele că o funcție a fost folosită: date în fișierele ei. */
async function semneDeFolosire() {
  const T = await import('./teren-setari.mjs'), Me = await import('./media-setari.mjs'), A = await import('./atelier-setari.mjs');
  const st = () => T.setariTeren(), sm = () => Me.setariMedia(), sa = () => A.setariAtelier();
  return {
    clienti: async () => (await import('./clienti.mjs')).citeste().clienti.length > 0,
    ore: async () => { const { existsSync } = await import('node:fs'), { join } = await import('node:path'), { PRIVAT } = await import('./config.mjs'); return existsSync(join(PRIVAT, 'ore.json')); },
    card: async () => !!st().card.destinatie || (await import('./card.mjs')).copieri().length > 0,
    aerliber: async () => st().vreme.locuri.length > 0 || st().vreme.cadre.length > 0 || (await import('./vant.mjs')).iesiri().length > 0,
    jurnal: async () => (await import('./vant.mjs')).iesiri().length > 0,
    note: async () => (await import('./note-filmare.mjs')).note().length > 0,
    casca: () => st().casca.pornit === true,
    randari: async () => sm().randari.foldere.length > 0 || (await import('./previzualizare.mjs')).previzualizari({ cuCai: false }).length > 0,
    filmare: () => Me.listaFilmareProprie() || !!sm().filmare.loc, // lista implicită nu e un semn de folosire
    atelier: async () => !!sa().generari.dosar || (await import('./transcriere.mjs')).listaCoada().length > 0 || (await import('./triere-foto.mjs')).sesiuni().length > 0,
    dictare: () => sa().dictare.pornit === true,
    gust: async () => { const G = await import('./gust.mjs'); const d = G.citeste(); return !!G.caleFisier(d) || d.decizii.length > 0; },
  };
}
export const _test = { semneDeFolosire };
/** Cererea ține de funcția `id`: dacă e oprită, aruncă eroarea 409 cu mesajul pe înțeles. */
export function cerePornit(id) {
  if (!pornit(id)) throw Object.assign(new Error(textOprit(MODULE.find((m) => m.id === id))), { status: 409, modul: id });
}

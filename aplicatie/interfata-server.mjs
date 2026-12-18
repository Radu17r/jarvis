// Leagă HUD-ul, paleta și „Ce e pe ecran” (interfata.mjs) de server: fișierele paginilor, citirile, comenzile și tabla de lucrări.
// server.mjs le adaugă cu câte o linie; regulile rămân în interfata.mjs.
import { randomUUID } from 'node:crypto';
import { ruleaza } from './creier.mjs';
import { leagaFisiere, primesteCale } from './fisiere.mjs';
import { creeazaInterfata, lucruEcran, INTREBARE_ECRAN } from './interfata.mjs';
import { lucrari } from './lucrari.mjs';
import { coada as coadaNoapte, setariNoapte, stareTura } from './noapte.mjs';
import { ultimele } from './istoric.mjs';
import { lucrareProprie, pasPC, schimbaSetari, semnaleaza } from './sesiune.mjs';
import { setari } from './setari.mjs';

/** Fișierele paginilor HUD și paletă, pe lângă cele ale paginii principale. */
export const WEB_INTERFATA = ['hud.html', 'hud.mjs', 'hud-nucleu.mjs', 'paleta.html', 'paleta.mjs', 'paleta-nucleu.mjs', 'legatura-mica.mjs', 'interfata.css', 'texte-interfata.mjs', 'interfata-butoane.mjs', 'setari-interfata.mjs', 'widget-telefon.mjs'];

let I = null;
/** @param d { stare, online, graf, versiune, port } de la server */
export function pornesteInterfata(d) {
  lucrari.leaga(semnaleaza);
  I = creeazaInterfata({ ...d, setari, puneSetari: (o) => { schimbaSetari(o, 'calculator'); I.scrieTaste(); }, coadaNoapte: () => coadaNoapte(), turaNoapte: () => stareTura(), locVreme: () => setariNoapte().brief?.loc ?? '',
    // Ultimele lucruri spuse de Jarvis din proprie inițiativă: notificările din HUD.
    anunturi: () => ultimele(200).filter((x) => x.anunt).slice(-6).map((x) => ({ id: x.id ?? 'nr-' + x.nr, la: x.la, text: String(x.raspuns ?? '').slice(0, 300), panou: x.panou ?? null })) });
  I.scrieTaste();
  return I;
}
/** După orice schimbare de setări: tastele globale ajung la pictograma Jarvis. */
export const laSetariNoi = () => I?.scrieTaste();

/** „Ce e pe ecran”: face captura pe loc (cu regulile uneltei pc), apoi îl întreabă pe Jarvis, care doar privește. */
export function intreabaEcranul({ id, intrebare } = {}, deLa = 'calculator') {
  const q = String(intrebare ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  return lucrareProprie({ id, text: q || INTREBARE_ECRAN, deLa, doarPrivit: true, lucru: ({ emite, cereAcord, lucrare }) => lucruEcran({ intrebare: q, pas: (c) => pasPC(lucrare.id, c),
    atasaza: (cale, text) => leagaFisiere(lucrare.id, text, [primesteCale(cale).id]),
    ruleaza: (text, o) => ruleaza(text, { autonom: false, ...o, doarPrivit: true, opreste: lucrare.opreste, lucrare: lucrare.id, deLa }) })({ emite, cereAcord }) });
}

/** Citirile (GET) ale paginilor HUD și paletă. */
export const CITIRI_INTERFATA = {
  '/api/hud': () => I.stareHud(),
  '/api/paleta': () => I.starePaleta(),
};
/** Comenzile POST: (corp, res, json) → răspuns. */
export const COMENZI_INTERFATA = {
  '/api/interfata/hud': async (b, res, json) => json(res, 200, await I.deschideHud(typeof b.monitor === 'string' ? { monitor: b.monitor } : {})),
  '/api/interfata/hud/loc': async (b, res, json) => json(res, 200, await I.locHud(b)),
  // „Ce e pe ecran” fără pictogramă: serverul pornește el lucrarea (ca pictograma), iar paleta doar o arată, după id. Adresa paletei nu mai pornește nimic singură (QA S-G2).
  '/api/interfata/paleta': async (b, res, json) => { let ecran = false; if (b.ecran === true) { ecran = 'e' + randomUUID().replace(/-/g, '').slice(0, 20); intreabaEcranul({ id: ecran }, 'calculator'); } json(res, 200, await I.deschidePaleta({ ecran })); },
  '/api/interfata/monitoare': async (b, res, json) => json(res, 200, { monitoare: await I.monitoare(), ales: setari().interfata.hud.monitor }),
  '/api/ecran': async (b, res, json) => json(res, 200, intreabaEcranul(b, 'calculator')),
  // Tabla de lucrări: citire, sau o lucrare pusă de o altă parte a aplicației de pe același calculator.
  '/api/lucrari': async (b, res, json) => { if (b.pune) { if (!lucrari.pune(b.pune)) throw new Error('Lucrarea nu e bună: are nevoie de id, titlu și o stare cunoscută.'); } else if (b.scoate) lucrari.scoate(b.scoate); json(res, 200, { tip: 'lucrari', lista: lucrari.lista() }); },
};

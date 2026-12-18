// Leagă confidențialitatea de server: datele ecranului Setări › Confidențialitate și Despre › Licențe, acordurile de la prima folosire,
// exportul, „Șterge tot” și păstrarea. Informare, nu consultanță juridică.
import { acorduri } from './acorduri-legale.mjs';
import { PRIVAT, config } from './config.mjs';
import { aplicaPastrarea, exporta, harta, stergeCapturi, stergeTot } from './confidentialitate.mjs';
import { pentruPagina as licente } from './licente.mjs';
import { cont } from './motoare.mjs';
import { setari } from './setari.mjs';
import { voce } from './voce.mjs';

/**
 * @param {{releu?: () => object|null, semnaleaza?: Function, iesi?: Function, ceasuri?: boolean, sterge?: Function}} o
 * `iesi`: ce se face după „Șterge tot” (serverul se oprește: datele lui nu mai există). `sterge`: altul doar la teste.
 */
export function creeazaLegal({ releu = () => null, semnaleaza = () => {}, iesi = () => setTimeout(() => process.exit(0), 800), ceasuri = true, sterge = stergeTot } = {}) {
  const pastreaza = () => { try { const l = setari().legal; return aplicaPastrarea({ zile: l.pastrare, capturi: l.capturi }); } catch (e) { console.error(e); return null; } };
  if (ceasuri) { setTimeout(pastreaza, 5000).unref(); setInterval(pastreaza, 864e5).unref(); }

  /** Ce adaugă ecranul Setări: harta de acum, acordurile, licențele. Telefonul nu primește calea folderului de date. */
  async function pentruSetari({ st = {}, dePe = 'calculator' } = {}) {
    const c = config(), s = setari(), voci = await voce.voci().catch(() => []);
    const contChatGPT = c.motor === 'chatgpt' ? await cont('chatgpt').catch(() => false) : false;
    return {
      harta: harta({ motor: c.motor, mod: s.mod, plata: s.plata, abonament: !!st.abonament, api: !!st.api, contChatGPT: !!contChatGPT, voci, doarVociOffline: s.legal.doarVociOffline, stt: !!s.local.stt,
        vreme: s.legal.vreme, releu: !!releu(), pc: !!s.pc?.pornit && process.platform === 'win32', capturi: s.legal.capturi, clientiDoarApi: s.legal.clientiDoarApi, pastrare: s.legal.pastrare }),
      acorduri: acorduri.lista(), licente: licente(s.limba), dosar: dePe === 'calculator' ? PRIVAT : null,
    };
  }

  const COMENZI_LEGAL = {
    '/api/legal/acorduri': async (_, res, json) => json(res, 200, { acorduri: acorduri.lista() }),
    // Acordul dat sau retras; toate ecranele deschise află.
    '/api/legal/acord': async (b, res, json) => { const fel = String(b.fel ?? ''), l = b.da === false ? acorduri.retrage(fel) : acorduri.da(fel); semnaleaza({ tip: 'acorduri-legale', acorduri: l }); json(res, 200, { acorduri: l }); },
    // Exportul care se poate citi, în folderul de lucru.
    '/api/legal/export': async (_, res, json) => json(res, 200, exporta({ spre: config().folder, limba: setari().limba })),
    '/api/legal/capturi': async (_, res, json) => json(res, 200, { sterse: stergeCapturi({ dupa: 0 }) }),
    '/api/legal/pastreaza': async (_, res, json) => json(res, 200, pastreaza() ?? {}),
    // Șterge tot: confirmarea se cere de două ori pe ecran și încă o dată aici, scrisă.
    '/api/legal/sterge-tot': async (b, res, json) => {
      if (b.confirmare !== 'STERGE') throw new Error('Ștergerea are nevoie de confirmare.');
      const r = await sterge({ inainte: async () => { const rl = releu(); for (const t of rl?.dispozitive?.() ?? []) await rl.sterge(t.id).catch(() => {}); } });
      json(res, 200, { ...r, oprit: true }); iesi();
    },
  };
  return { COMENZI_LEGAL, pentruSetari, pastreaza };
}

// Acordurile de la prima folosire, în pagină: înainte de microfon, de lucrul pe ecran, de notificări și de primul pas care trimite ceva,
// omul vede pe scurt ce se întâmplă și alege „Sunt de acord” sau „Nu acum”. Pe calculator acordul se ține în folderul de date, cu data;
// pe telefon, în browserul telefonului. Se retrag din Setări › Confidențialitate.
import { t } from './i18n.mjs';
import './texte-legal.mjs';

const LOCAL = 'jarvis-acorduri', VERSIUNE = 1;
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.filter((x) => x != null)); return e; };

/** @param {{cere?: Function, pePC?: boolean, foaie?: () => HTMLDialogElement|null, stoc?: Storage}} o */
export function creeazaAcorduriLegale({ cere = null, pePC = false, foaie = () => document.querySelector('#sertar'), stoc = globalThis.localStorage } = {}) {
  let stare = null, rand = Promise.resolve();
  const dinStoc = () => { try { const o = JSON.parse(stoc?.getItem(LOCAL) || '{}'); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...v, valabil: v?.versiune === VERSIUNE }])); } catch { return {}; } };
  async function incarca() {
    if (pePC && cere) { try { stare = (await cere('/api/legal/acorduri', {})).acorduri ?? {}; } catch { stare = stare ?? {}; } }
    else stare = dinStoc();
    return stare;
  }
  const are = (fel) => !!stare?.[fel]?.valabil;
  async function pune(fel, da) {
    if (pePC && cere) stare = (await cere('/api/legal/acord', { fel, da })).acorduri;
    else { const o = (() => { try { return JSON.parse(stoc?.getItem(LOCAL) || '{}'); } catch { return {}; } })(); if (da) o[fel] = { la: new Date().toISOString(), versiune: VERSIUNE }; else delete o[fel]; stoc?.setItem(LOCAL, JSON.stringify(o)); stare = dinStoc(); }
    return stare;
  }
  /** Foaia cu textul acordului. Întoarce true la „Sunt de acord”; Esc, clic pe fundal sau „Nu acum” înseamnă nu. */
  function arata(fel) {
    const f = foaie(); if (!f) return Promise.resolve(false);
    return new Promise((gata) => {
      let ales = false;
      const inchide = (da) => { if (ales) return; ales = true; f.removeEventListener('close', laInchidere); if (f.open) f.close(); gata(da); };
      const laInchidere = () => inchide(false);
      const da = h('button', { type: 'button', className: 'buton', textContent: t('l.ac.accept'), onclick: () => inchide(true) });
      f.replaceChildren(
        h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: t(`l.ac.${fel}.titlu`) })),
        h('p', { textContent: t(`l.ac.${fel}.text${fel === 'microfon' && globalThis.JarvisAndroid ? '.telefon' : ''}`) }), // în aplicația Android: textul despre telefon (QA A4)
        h('p', { className: 'nota', textContent: t('l.informare') }),
        h('div', { className: 'butoane' }, da, h('button', { type: 'button', className: 'buton', textContent: t('l.ac.renunta'), onclick: () => inchide(false) })));
      f.addEventListener('close', laInchidere);
      if (!f.open) f.showModal(); f.scrollTop = 0; da.focus();
    });
  }
  /** Acordul există sau omul îl dă acum. Câte o foaie pe rând, chiar dacă le cer mai multe locuri deodată. */
  function asigura(fel) {
    const p = rand.then(async () => {
      if (!stare) await incarca();
      if (are(fel)) return true;
      const da = await arata(fel);
      if (da) await pune(fel, true).catch(() => {});
      return da;
    });
    rand = p.catch(() => false);
    return p;
  }
  return {
    incarca, are, asigura, pune, stare: () => stare,
    /** Evenimentele sesiunii: acordurile s-au schimbat pe alt ecran, sau serverul cere unul (lucrul pe ecran). */
    eveniment(e) { if (e?.tip === 'acorduri-legale' && pePC) stare = e.acorduri; if (e?.tip === 'acord-legal' && pePC) asigura(e.fel); },
  };
}

/** Cel folosit de pagină; app.mjs îl leagă de calculator la pornire. */
export let acorduriLegale = creeazaAcorduriLegale();
export const leagaAcorduri = (o) => { acorduriLegale = creeazaAcorduriLegale(o); return acorduriLegale; };

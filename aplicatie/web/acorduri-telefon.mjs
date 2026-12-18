// Cardurile de acord ca notificări pe telefon, cu butoanele Da și Nu.
// În aplicația Jarvis pentru Android le arată aplicația (android/INTEGRARE_PC.md, §1.1); în browserul telefonului, notificarea paginii.
// Răspunsul dat acolo pleacă la calculator pe același drum ca apăsarea pe card, deci cardul se închide pe toate ecranele.
// Regulile de acord nu se schimbă aici: ce cere mereu acord și ce e blocat rămân hotărâte pe calculator și în aplicație.
import { dinServer, t as T } from './i18n.mjs';

const pauza = (ms) => new Promise((gata) => setTimeout(gata, ms));
const DETALII = 1000, REAMINTIRE = 4 * 60_000;

/**
 * @param leg legătura cu calculatorul: `acord(id, da)`
 * @param A window.JarvisAndroid (altul doar la teste); folosit doar de la versiunea 2 în sus
 * @param web notificările paginii, pentru browserul telefonului: { arata({id, titlu, detalii}), inchide(id), inchideTot(), laRaspuns(f) } sau null
 * @param pornit () => boolean: setarea „Acorduri prin notificare”
 */
export function creeazaAcorduriTelefon({ leg, A = globalThis.JarvisAndroid, web = null, pornit = () => true, asteapta = pauza }) {
  const nativ = A && Number(A.versiune) >= 2 ? A : null; if (!nativ && !web) return null;
  const aratate = new Set(), raspunse = new Set(); let lucreaza = false, ceas = null;

  async function raspunde(id, da) {
    if (typeof id !== 'string' || raspunse.has(id)) return; raspunse.add(id); if (raspunse.size > 300) raspunse.delete(raspunse.values().next().value);
    // Legătura cu calculatorul poate lipsi o clipă: câteva încercări, apoi cardul rămâne de apăsat pe ecran.
    for (let i = 0; i < 4; i++) { try { await leg.acord(id, da === true); break; } catch { if (i === 3) raspunse.delete(id); else await asteapta(1500 * (i + 1)); } }
    inchide(id);
  }
  async function arata(q) {
    if (!q || typeof q.id !== 'string' || aratate.has(q.id) || raspunse.has(q.id) || !pornit()) return;
    aratate.add(q.id); const o = { id: q.id, titlu: String(q.titlu ? dinServer(q.titlu) : T('acord.notificare')).slice(0, 120), detalii: (String(q.detalii ?? '').length > DETALII ? String(q.detalii).slice(0, DETALII - 1) + '…' : String(q.detalii ?? '')) }; // „…”: restul e pe ecranul calculatorului
    try { if (nativ) await nativ.cere('acord-arata', o); else await web.arata(o); } catch {}
  }
  function inchide(id) {
    if (!aratate.delete(id)) return;
    try { (nativ ? nativ.cere('acord-inchide', { id }) : Promise.resolve(web.inchide(id))).catch(() => {}); } catch {}
  }
  function inchideTot() { aratate.clear(); try { (nativ ? nativ.cere('acord-inchide-tot') : Promise.resolve(web.inchideTot())).catch(() => {}); } catch {} }

  const opresteAscultarea = nativ ? nativ.laEveniment((m) => { if (m?.ev === 'acord-raspuns') raspunde(m.id, m.da); }) : web.laRaspuns((id, da) => raspunde(id, da));

  return {
    /** De chemat pentru fiecare eveniment al conversației. */
    aplica(e) { if (e?.tip === 'acord') arata(e.acord); else if (e?.tip === 'acord-inchis') inchide(e.acord); },
    /** Ecranul s-a refăcut din starea calculatorului: rămân doar notificările pentru cardurile încă deschise. */
    sesiune(s) {
      const vii = new Map((s?.lucrari ?? []).flatMap((l) => (l.acorduri ?? []).map((q) => [q.id, q])));
      for (const id of [...aratate]) if (!vii.has(id)) inchide(id);
      for (const q of vii.values()) arata(q);
    },
    /** O lucrare e în curs sau s-a terminat: cât lucrează, aplicația ține pagina trează și în fundal, ca acordul să poată deveni notificare. */
    lucru(activ) {
      activ = !!activ; if (!nativ || activ === lucreaza) return; lucreaza = activ; clearInterval(ceas); ceas = null;
      const spune = () => nativ.cere('lucru', { activ: lucreaza }).catch(() => {});
      spune(); if (activ) { ceas = setInterval(spune, REAMINTIRE); ceas.unref?.(); }
    },
    inchideTot,
    opreste() { clearInterval(ceas); opresteAscultarea?.(); },
    get aratate() { return [...aratate]; },
  };
}

/** Notificările paginii (browserul telefonului, cu aplicația pusă pe ecran): le arată lucrătorul de serviciu, ca să aibă butoane. */
export function notificariWeb({ sw = globalThis.navigator?.serviceWorker, N = globalThis.Notification, ascuns = () => globalThis.document?.hidden === true } = {}) {
  if (!sw || !N) return null;
  const ascultatori = new Set(), da = (m) => { if (m?.tip === 'acord-raspuns' && typeof m.id === 'string') for (const f of ascultatori) f(m.id, m.da === true); };
  sw.addEventListener?.('message', (e) => da(e.data));
  // Răspunsuri date cât pagina era închisă: lucrătorul le-a păstrat și le dă acum.
  sw.ready?.then((r) => r.active?.postMessage({ tip: 'acorduri-pastrate' })).catch(() => {});
  const cu = async (f) => { const r = await sw.ready; return f(r); };
  return {
    // Cu pagina în față cardul e deja pe ecran; notificarea e pentru când telefonul arată altceva.
    arata: (q) => (N.permission === 'granted' && ascuns() ? cu((r) => r.showNotification(q.titlu, { body: q.detalii.slice(0, 300) + (q.detalii.length > 300 ? '…' : ''), tag: 'acord-' + q.id, data: { acord: q.id }, requireInteraction: true, actions: [{ action: 'da', title: 'Da' }, { action: 'nu', title: 'Nu' }] })) : Promise.resolve()),
    inchide: (id) => cu(async (r) => { for (const n of await r.getNotifications({ tag: 'acord-' + id })) n.close(); }),
    inchideTot: () => cu(async (r) => { for (const n of await r.getNotifications()) if (n.tag?.startsWith('acord-')) n.close(); }),
    laRaspuns(f) { ascultatori.add(f); return () => ascultatori.delete(f); },
  };
}

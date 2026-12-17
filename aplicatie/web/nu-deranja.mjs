// „Nu deranja” în pagină: semnul de lângă nume, butonul din panoul Model și ce are voie să sune, să vorbească sau să notifice.
// Starea o știe calculatorul (liniste.mjs); pagina o cere la pornire, după fiecare schimbare de setări și o primește când se schimbă singură.
import { t } from './i18n.mjs';
import './texte-mici.mjs';

let L = { activ: false, motiv: null, eveniment: '', pana: null, areCalendar: false }, urgentPana = 0, laSchimbare = () => {};
export const stareLiniste = () => L;

/** Poate să se audă sau să apară? Cât e activ, doar ce e urgent. */
export const poate = (urgent = false) => !L.activ || urgent === true;
/** Un acord urgent a sosit acum: vocea lui („Am nevoie de acordul tău”) trece câteva secunde. */
export const marcheazaUrgent = () => { urgentPana = Date.now() + 5000; };
export const poateVorbi = () => !L.activ || Date.now() < urgentPana;

/** De ce e activ, pe scurt, pentru semn și pentru Setări. */
export function motivText(l = L) {
  if (!l.activ) return t('m.nd.oprit');
  if (l.motiv === 'calendar') return t('m.nd.motiv.calendar', l.eveniment || t('m.nd.filmare'));
  return t(l.motiv === 'program' ? 'm.nd.motiv.program' : 'm.nd.motiv.manual');
}

function deseneaza(setariAcum) {
  if (!globalThis.document) return;
  const semn = document.querySelector('#liniste'), b = document.querySelector('#b-liniste'), manual = !!setariAcum()?.nuDeranja?.manual;
  if (semn) { semn.hidden = !L.activ; semn.textContent = t('m.nd.semn'); semn.title = motivText(); }
  if (b) { b.textContent = t('m.nd.semn'); b.setAttribute('aria-pressed', String(manual)); b.title = motivText(); }
  if (L.activ) document.body.dataset.liniste = L.motiv; else delete document.body.dataset.liniste;
}

/** Pune semnul și butonul în pagină. `ia()` aduce starea de la calculator; `puneManual(v)` schimbă setarea. */
export function pornesteLiniste({ ia, puneManual, setari, laSchimbare: f }) {
  laSchimbare = f ?? laSchimbare;
  const retea = document.querySelector('#retea');
  if (retea && !document.querySelector('#liniste')) retea.after(Object.assign(document.createElement('span'), { id: 'liniste', className: 'insigna', hidden: true, role: 'status' }));
  const b = Object.assign(document.createElement('button'), { type: 'button', id: 'b-liniste', className: 'buton mic', onclick: () => puneManual(b.getAttribute('aria-pressed') !== 'true') });
  document.querySelector('#plata')?.append(b);
  const reia = () => ia().then((r) => primeste(r.liniste ?? r, setari)).catch(() => {});
  deseneaza(setari); reia();
  return { reia, deseneaza: () => deseneaza(setari) };
}

/** Starea venită de la calculator (la cerere sau din evenimentul `liniste`). */
export function primeste(l, setari) { if (!l || typeof l.activ !== 'boolean') return; L = { ...L, ...l }; deseneaza(setari); laSchimbare(L); }

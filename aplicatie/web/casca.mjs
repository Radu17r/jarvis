// Modul cască (în mașină, cu căștile în urechi): pe telefon, Jarvis citește singur anunțurile importante și întreabă cu voce acordurile,
// iar „da” sau „nu” spus cu voce tare răspunde la ele. Ce trimite, șterge, plătește sau rulează comenzi rămâne de apăsat pe ecran.
// Răspunsurile scurte le cere calculatorul modelului (teren-setari.mjs, indiciuCasca). Setările stau pe calculator, în Teren › Cască.
// În aplicația Android, căștile conectate pot porni modul singure (comutatorul „Modul cască automat” din ecranul telefonului).
import { limba, t } from './i18n.mjs';

/* ---------- Partea fără pagină (o verifică testele) ---------- */
const DA = /^(da|sigur|ok|okay|confirm|confirmat|fa-o|fă-o|da,? fa|da,? fă|accept|yes|yeah|yep|sure|go ahead|do it)(?=$|[\s,.!?])/i;
const NU = /^(nu|stop|anuleaza|anulează|lasa|lasă|renunta|renunță|no|nope|cancel|don't|dont)(?=$|[\s,.!?])/i;
/** Ce a spus omul la o întrebare de acord: true (da), false (nu) sau null (nu s-a înțeles). */
export function raspunsVoce(text) {
  const x = String(text ?? '').trim().toLowerCase().replace(/^(jarvis|hey jarvis)[,!. ]*/, '').replace(/[.!?,]+$/, '');
  if (!x) return null;
  if (NU.test(x)) return false;
  if (DA.test(x)) return true;
  return null;
}
// Acordurile care nu se dau cu vocea: trimiteri, ștergeri, plăți, cumpărături, publicări, comenzi și instalări.
const DOAR_PE_ECRAN = /(trimit|mail|post[aăe]|publi|pl[aă]t|cump[aă]r|[sș]terg|[sș]ter[gs]|co[sș]ul|reciclare|comand|instal|push|format|send|delete|pay|buy|purchase|publish|install|command)/i;
/** Se poate răspunde cu vocea la acordul acesta? Întâi hotărăște calculatorul, după clasa acțiunii (`faraVoce`, din clase-actiuni.mjs); apoi titlul și textul de rostit, nu detaliile. */
export const poateCuVocea = (q) => !!q && q.faraVoce !== true && !DOAR_PE_ECRAN.test(`${q.titlu ?? ''} ${q.voce ?? ''}`);
const IMPORTANTE = new Set(['teren-card', 'teren-vreme', 'media-randari', 'media-previz', 'media-disc', 'media-filmare', 'noapte', 'brief']);
/** Textul de citit dintr-un anunț, scurtat la primele propoziții, sau null dacă anunțul nu e destul de important pentru mașină. */
export function deCitit(e, { maxim = 240 } = {}) {
  const text = String(e?.text ?? '').replace(/https?:\/\/\S+/g, '').replace(/[*_#`|>]/g, '').replace(/\s+/g, ' ').trim();
  if (!text || !(IMPORTANTE.has(e?.panou) || e?.urgent)) return null;
  if (text.length <= maxim) return text;
  const p = text.slice(0, maxim), capat = Math.max(p.lastIndexOf('. '), p.lastIndexOf('! '), p.lastIndexOf('? '));
  return capat > 30 ? p.slice(0, capat + 1) : p.replace(/\s+\S*$/, '') + '…';
}

/* ---------- Pe pagină ---------- */
let o = null, setari = { pornit: false, scurt: true, anunturi: true, acordVoce: true }, casti = null, coada = Promise.resolve(), ascult = null;
/** Modul e pornit pe acest ecran: doar pe telefon. */
export const activ = () => !!o && !o.pePC && setari.pornit;
const spuneTare = (text) => { coada = coada.then(() => o.rosteste(text)).catch(() => {}); return coada; };
/** O singură ascultare scurtă după întrebare. Întoarce textul auzit sau ''. */
function asculta(ms = 7000) {
  const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition; if (!Rec) return Promise.resolve('');
  ascult?.abort?.();
  return new Promise((gata) => {
    let auzit = '', r; try { r = new Rec(); } catch { return gata(''); }
    ascult = r; r.lang = limba() === 'en' ? 'en-US' : 'ro-RO'; r.interimResults = false; r.maxAlternatives = 3;
    const ceas = setTimeout(() => { try { r.stop(); } catch {} }, ms);
    r.onresult = (e) => { auzit = [...e.results].map((x) => x[0].transcript).join(' '); };
    r.onerror = () => {}; r.onend = () => { clearTimeout(ceas); if (ascult === r) ascult = null; gata(auzit); };
    try { r.start(); } catch { clearTimeout(ceas); gata(''); }
  });
}
/**
 * Un card de acord nou. Întoarce true dacă modul cască s-a ocupat de el (pagina nu mai spuneTare întrebarea obișnuită).
 * Ce nu se dă cu vocea e doar anunțat: „uită-te pe ecran când oprești”.
 */
export function laAcord(q) {
  if (!activ() || !q?.id) return false;
  if (!setari.acordVoce || !poateCuVocea(q)) { spuneTare(t('tr.m.ecran', o.dinServer(q.titlu))); return true; }
  (async () => {
    for (let i = 0; i < 2; i++) {
      await spuneTare(i ? t('tr.m.repeta') : t('tr.m.intreb', o.dinServer(q.titlu)));
      if (!document.getElementById('acord-' + q.id)) return; // s-a răspuns între timp, de pe alt ecran
      const v = raspunsVoce(await asculta());
      if (v === null) continue;
      try { await o.acord(q.id, v); await spuneTare(v ? t('tr.m.da') : t('tr.m.nu')); } catch (e) { await spuneTare(e.message); }
      return;
    }
    await spuneTare(t('tr.m.neinteles'));
  })();
  return true;
}
/** Un anunț nou: cele importante se citesc singure. */
export function laAnunt(e) { if (activ() && setari.anunturi) { const x = deCitit(e); if (x) spuneTare(o.dinServer(x)); } }
/** Evenimentele: setările modului (de la calculator) și căștile (de la aplicația Android). */
export function eveniment(e) {
  if (e?.tip === 'teren' && e.ce === 'casca' && e.casca) setari = { ...setari, ...e.casca };
}
async function laCasti(m) {
  if (m?.ev !== 'casca' || typeof m.conectat !== 'boolean' || casti === m.conectat) return; casti = m.conectat;
  if (!m.automat || setari.pornit === m.conectat) return;
  try { const r = await o.cere('casca', { pornit: m.conectat }); if (r?.setari?.casca) setari = r.setari.casca; if (m.conectat) spuneTare(t('tr.m.pornit.voce')); } catch {}
}
/**
 * `pePC`; `rosteste(text)` → Promise (vocea paginii); `acord(id, da)` → Promise; `cere(ce, date)` → cererea Teren; `dinServer`; `nativ`: window.JarvisAndroid sau null.
 */
export function porneste(optiuni) {
  o = optiuni; if (o.pePC) return;
  o.nativ?.laEveniment?.(laCasti);
  // Setările de la început; apoi le aduc evenimentele.
  setTimeout(() => o.cere('stare').then((r) => { if (r?.setari?.casca) setari = r.setari.casca; }, () => {}), 4000);
  o.nativ?.cere?.('casca-stare').then((m) => laCasti({ ev: 'casca', ...m }), () => {});
}

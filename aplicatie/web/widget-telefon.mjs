// Widgetul aplicației Jarvis pentru Android (ecranul principal al telefonului): pagina îi trimite starea de arătat, gata scrisă în limba ei.
// Starea lui Jarvis, ultimul răspuns, lucrările în curs și cererile de acord; butonul „Vorbește” al widgetului pornește ascultarea în pagină.
// Aplicația hotărăște ce mai e de crezut după un timp și duce Da / Nu pe drumul notificărilor de acord (android/INTEGRARE_PC.md, §1.2).
import { dinServer, t } from './i18n.mjs';
import './texte-interfata.mjs';

const scurt = (x, n) => { x = String(x ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1).trimEnd() + '…' : x; };
const FEL = { 'claude-code': 'cod' }, FELURI = ['noapte', 'randare', 'export', 'generare', 'copie'];
const eticheta = (fel) => t('i.hud.fel.' + (FEL[fel] ?? (FELURI.includes(fel) ? fel : 'altele')));

export const stareNoua = () => ({ cereri: new Map(), acorduri: new Map(), lucrari: [], ultim: '' });
/** Ecranul s-a refăcut din starea calculatorului. */
export function dinSesiune(s, ses) {
  s.cereri = new Map((ses?.lucrari ?? []).map((l) => [l.id, l.text ?? '']));
  s.acorduri = new Map((ses?.lucrari ?? []).flatMap((l) => (l.acorduri ?? []).map((q) => [q.id, q.titlu ?? ''])));
  const ultim = [...(ses?.istoric ?? [])].reverse().find((x) => x.raspuns); if (ultim) s.ultim = ultim.raspuns;
  return s;
}
/** Un eveniment al conversației. Întoarce true dacă s-a schimbat ceva din ce arată widgetul. */
export function aplica(s, e) {
  if (!e || typeof e !== 'object') return false;
  if (e.tip === 'lucrari') { s.lucrari = Array.isArray(e.lista) ? e.lista : []; return true; }
  if (e.tip === 'cerere') { s.cereri.set(e.id, e.text ?? ''); return true; }
  if (e.tip === 'acord') { if (!e.acord?.id) return false; s.acorduri.set(e.acord.id, e.acord.titlu ?? ''); return true; }
  if (e.tip === 'acord-inchis') return s.acorduri.delete(e.acord);
  if (e.tip === 'anunt') { s.ultim = e.text ?? s.ultim; return true; }
  if (e.tip === 'gata' || e.tip === 'eroare') { s.cereri.delete(e.id); s.ultim = e.raspuns ?? e.mesaj ?? s.ultim; return true; }
  return false;
}
/** Ce primește aplicația: texte scurte, în limba paginii. */
export function pentruWidget(s) {
  const lucrari = [...[...s.cereri.values()].map((text) => `${t('i.hud.fel.cerere')}: ${scurt(text, 60)}`),
    ...s.lucrari.filter((l) => l.stare === 'ruleaza' || l.stare === 'asteapta').map((l) => `${eticheta(l.fel)}: ${scurt(l.titlu, 50)}${typeof l.progres === 'number' ? ` · ${Math.round(l.progres * 100)}%` : ''}`)];
  return { stare: s.acorduri.size ? t('i.hud.st.acord') : lucrari.length ? t('st.gandesc') : t('st.repaus'),
    raspuns: scurt(String(s.ultim ?? '').replace(/```[\s\S]*?```/g, ' ').replace(/[*_#`]/g, ''), 400), lucrari: lucrari.slice(0, 6),
    acorduri: [...s.acorduri].slice(0, 5).map(([id, titlu]) => ({ id, titlu: scurt(titlu ? dinServer(titlu) : t('acord.notificare'), 120) })) };
}

/**
 * @param A window.JarvisAndroid (altul doar la teste); widgetul există de la versiunea 3 a punții (aplicația 1.2.0)
 * @param vorbeste () => void: pornește ascultarea în pagină, la apăsarea pe „Vorbește” din widget
 * @param cereLucrari () => Promise<{ lista }>: tabla de lucrări a calculatorului, la pornire
 */
export function creeazaWidgetTelefon({ A = globalThis.JarvisAndroid, vorbeste = () => {}, cereLucrari = null, intarziere = 400, laCeas = setTimeout } = {}) {
  if (!A || Number(A.versiune) < 3) return null;
  const s = stareNoua(); let trimis = '', ceas = null;
  const trimite = () => { ceas = null; const o = pentruWidget(s), text = JSON.stringify(o); if (text === trimis) return; trimis = text; try { A.cere('widget', o).catch(() => { trimis = ''; }); } catch { trimis = ''; } };
  // Textul unui răspuns vine bucată cu bucată; widgetul primește starea o dată, după ce s-a liniștit.
  const curand = () => { if (!ceas) ceas = laCeas(trimite, intarziere); };
  const oprit = A.laEveniment((m) => { if (m?.ev === 'vorbeste') { try { vorbeste(); } catch {} } });
  const ia = () => cereLucrari?.().then((r) => { if (aplica(s, { tip: 'lucrari', lista: r?.lista })) curand(); }, () => {});
  ia();
  return {
    aplica(e) { if (aplica(s, e)) curand(); },
    sesiune(ses) { dinSesiune(s, ses); ia(); curand(); },
    opreste() { oprit?.(); },
    acum: trimite,
  };
}

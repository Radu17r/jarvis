// Ce arată paleta de comenzi: cererea trimisă din ea, răspunsul pe scurt și cardurile de acord care așteaptă. Fără pagină, ca să se poată proba fără browser.
import { t } from './i18n.mjs';
import './texte-interfata.mjs';

const SCURT = 420;
export const stareNoua = () => ({ id: null, faza: 'gol', text: '', viu: '', unealta: null, pc: false, lung: false, decizie: null, acorduri: new Map() });

/** Răspunsul pe scurt: primul paragraf (sau primele, cât încap), fără semnele de formatare. `lung` spune că restul e în fereastra mare. */
export function scurteaza(text, max = SCURT) {
  const curat = String(text ?? '').replace(/```[\s\S]*?```/g, '').replace(/[*_#`]/g, '').trim(), paragrafe = curat.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let r = ''; for (const p of paragrafe) { if (r && r.length + p.length + 2 > max) break; r += (r ? '\n\n' : '') + p; }
  if (r.length > max) r = r.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  return { text: r, lung: r.length < curat.length };
}
/** O cerere a plecat din paletă: de acum răspunsul ei se vede aici. */
export function incepe(s, id) { Object.assign(s, { id, faza: 'lucreaza', text: '', viu: '', unealta: null, pc: false, lung: false, decizie: null }); return s; }
function incheie(s, text, eroare) { const r = scurteaza(text); Object.assign(s, { faza: eroare ? 'eroare' : 'raspuns', text: r.text || String(text ?? ''), lung: r.lung, viu: '', unealta: null, pc: false }); }
/** La deschidere și după o pană: acordurile care așteaptă (ale oricărei cereri) și, dacă cererea paletei s-a încheiat între timp, răspunsul ei. */
export function dinSesiune(s, ses) {
  s.acorduri = new Map((ses?.lucrari ?? []).flatMap((l) => (l.acorduri ?? []).map((q) => [q.id, { ...q, cerere: l.id }])));
  if (!s.id || s.faza !== 'lucreaza') return s;
  const l = (ses?.lucrari ?? []).find((x) => x.id === s.id); if (l) { s.viu = l.curent ?? ''; s.unealta = l.unealta ?? null; return s; }
  const x = (ses?.istoric ?? []).find((y) => y.id === s.id); if (x) incheie(s, x.raspuns, !!x.eroare);
  return s;
}
/** Un eveniment din conversația comună. Întoarce true dacă s-a schimbat ceva de arătat. */
export function aplica(s, e) {
  if (!e || typeof e !== 'object') return false;
  if (e.tip === 'acord') { if (e.acord?.id) s.acorduri.set(e.acord.id, { ...e.acord, cerere: e.id }); return true; }
  if (e.tip === 'acord-inchis') return s.acorduri.delete(e.acord);
  if (!s.id || (e.tip === 'pc' ? e.lucrare : e.id) !== s.id) return false;
  if (e.tip === 'decizie') { s.decizie = e; return false; }
  if (e.tip === 'unealta') { s.unealta = e.nume ?? null; s.pc = false; s.viu = ''; return true; }
  if (e.tip === 'pc') { s.pc = true; return true; }
  if (e.tip === 'text') { s.viu += e.bucata ?? ''; return true; }
  if (e.tip === 'gata') { incheie(s, e.raspuns, false); return true; }
  if (e.tip === 'eroare') { incheie(s, e.mesaj, true); return true; }
  return false;
}
const numeUnealta = (n) => String(n ?? '').replace(/^mcp__/, '').replaceAll('__', ' · ').replaceAll('_', ' ');
/** Ce se desenează: rândul de stare, textul (viu sau final) și cardurile. Cardurile cererii din paletă vin primele. */
export function vedere(s, { ascult = false } = {}) {
  const acorduri = [...s.acorduri.values()].sort((a, b) => (b.cerere === s.id) - (a.cerere === s.id));
  if (ascult) return { stare: t('i.pal.ascult'), text: '', fel: '', lung: false, acorduri };
  if (s.faza === 'lucreaza') return { stare: s.viu ? '' : s.pc ? t('i.pal.pc') : s.unealta ? t('i.pal.lucru', numeUnealta(s.unealta)) : t('i.pal.gandesc'), text: scurteaza(s.viu, 600).text, fel: 'viu', lung: false, acorduri };
  if (s.faza === 'raspuns' || s.faza === 'eroare') return { stare: '', text: s.text, fel: s.faza === 'eroare' ? 'alarma' : '', lung: s.lung, acorduri };
  return { stare: '', text: '', fel: '', lung: false, acorduri };
}

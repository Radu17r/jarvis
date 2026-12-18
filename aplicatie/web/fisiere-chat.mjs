// Fișierele trase în chat: le lași peste pagină, le lipești sau le alegi cu agrafa; apar ca etichete deasupra câmpului și pleacă odată cu cererea.
// Pe calculator ajung direct la serverul local (sau rămân pe disc, dacă le alegi cu agrafa). Pe telefon pleacă în bucăți, prin releul criptat.
import { limba, t } from './i18n.mjs';
import './texte-mici.mjs';

const MB = 1048576;
// Aceleași limite ca pe calculator (fisiere.mjs); `bucata` e în octeți, înainte de base64, ca să încapă într-un plic al releului.
export const LIMITE = { pc: 500 * MB, telefon: 8 * MB, bucata: 150_000, cate: 10 };
export const marimeText = (o) => (o >= MB ? (o / MB).toFixed(o >= 10 * MB ? 0 : 1).replace('.', limba() === 'en' ? '.' : ',') + ' MB' : Math.max(1, Math.round(o / 1024)) + ' KB');
/** Bucățile unui fișier pentru releu: [început, sfârșit) în octeți. */
export const bucati = (marime, cat = LIMITE.bucata) => Array.from({ length: Math.max(1, Math.ceil(marime / cat)) }, (_, i) => [i * cat, Math.min(marime, (i + 1) * cat)]);
const inBase64 = async (blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };

/** Trimite un fișier de pe telefon, bucată cu bucată. `cere(date)` trimite o bucată și întoarce răspunsul calculatorului. */
export async function urcaInBucati(fisier, cere, laProgres = () => {}) {
  const id = crypto.randomUUID(), parti = bucati(fisier.size); let r = null;
  for (const [i, [de, pana]] of parti.entries()) { r = await cere({ id, nume: fisier.name, parte: i + 1, din: parti.length, date: await inBase64(fisier.slice(de, pana)) }); laProgres((i + 1) / parti.length); }
  if (!r?.fisier) throw new Error(t('m.fis.esuat'));
  return r.fisier;
}

/**
 * Pune agrafa și etichetele în pagină și prinde fișierele lăsate peste ea.
 * `pePC`; `local(cale, date)`: cererea către serverul de pe calculator; `leg()`: legătura telefonului; `laSchimbare()`: s-a schimbat ce e atașat.
 */
export function pornesteFisiere({ pePC, local, leg, laSchimbare = () => {} }) {
  const $ = (s) => document.querySelector(s), forma = $('#intrare'), camp = $('#camp'); if (!forma) return null;
  const el = (tag, p = {}, ...copii) => { const e = Object.assign(document.createElement(tag), p); e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
  let lista = []; // { cheie, nume, marime, stare: 'urc' | 'gata' | 'rau', procent, mesaj, fisier }
  const zona = el('div', { id: 'fisiere', hidden: true }); zona.setAttribute('role', 'list'); forma.before(zona);
  const alegere = el('input', { type: 'file', multiple: true, hidden: true, id: 'fisier-ales' }); forma.after(alegere);
  const agrafa = el('button', { type: 'button', id: 'b-fisier' }); agrafa.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.4 3.4 0 0 1 4.8 4.8l-8.1 8.1a1.8 1.8 0 0 1-2.5-2.5l7.4-7.4"/></svg>';
  $('#mic') ? $('#mic').before(agrafa) : forma.append(agrafa);

  function deseneaza() {
    agrafa.setAttribute('aria-label', t('m.fis.ataseaza')); agrafa.title = t(pePC ? 'm.fis.ataseaza.pc' : 'm.fis.ataseaza.tel', marimeText(LIMITE.telefon));
    zona.hidden = !lista.length;
    zona.replaceChildren(...lista.map((x) => {
      const sterge = el('button', { type: 'button', textContent: '×', onclick: () => { lista = lista.filter((y) => y !== x); deseneaza(); laSchimbare(); camp?.focus(); } }); sterge.setAttribute('aria-label', t('m.fis.scoate', x.nume));
      const e = el('span', { className: 'fisier ' + x.stare }, el('b', { textContent: x.nume }), el('small', { textContent: x.stare === 'rau' ? x.mesaj : x.stare === 'urc' ? (x.procent ? Math.round(x.procent * 100) + '%' : t('m.fis.urc')) : marimeText(x.marime) }), sterge);
      e.setAttribute('role', 'listitem'); return e;
    }));
  }
  async function adauga(fisiere) {
    for (const f of [...fisiere]) {
      if (lista.length >= LIMITE.cate) { lista.push({ nume: f.name, marime: f.size, stare: 'rau', mesaj: t('m.fis.preamulte', LIMITE.cate) }); break; }
      const x = { nume: f.name || t('m.fis.faranume'), marime: f.size, stare: 'urc', procent: 0 }; lista.push(x); deseneaza(); laSchimbare();
      const limita = pePC ? LIMITE.pc : LIMITE.telefon;
      try {
        if (f.size > limita) throw new Error(t(pePC ? 'm.fis.preamare.pc' : 'm.fis.preamare.tel', marimeText(limita)));
        if (pePC) {
          const r = await fetch('/api/fisier/urca', { method: 'POST', headers: { 'x-jarvis': '1', 'x-nume': encodeURIComponent(x.nume), 'content-type': 'application/octet-stream' }, body: f }), o = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(o.mesaj ?? t('m.fis.esuat')); x.fisier = o.fisier;
        } else x.fisier = await urcaInBucati(f, async (date) => leg().mici('fisier', date), (p) => { x.procent = p; if (lista.includes(x)) deseneaza(); });
        Object.assign(x, { stare: 'gata', nume: x.fisier.nume, marime: x.fisier.marime });
      } catch (e) { Object.assign(x, { stare: 'rau', mesaj: e.message }); }
      if (lista.includes(x)) { deseneaza(); laSchimbare(); }
    }
  }
  // Pe calculator agrafa deschide fereastra Windows: fișierul rămâne unde e, oricât de mare. Pe telefon, alegerea obișnuită a browserului.
  agrafa.onclick = async () => {
    if (!pePC) return alegere.click();
    agrafa.disabled = true;
    try { const r = await local('/api/fisier/alege', {}); for (const f of r.fisiere ?? []) lista.push({ nume: f.nume, marime: f.marime, stare: 'gata', fisier: f }); }
    catch (e) { lista.push({ nume: t('m.fis.faranume'), marime: 0, stare: 'rau', mesaj: e.message }); }
    agrafa.disabled = false; deseneaza(); laSchimbare(); camp?.focus();
  };
  alegere.onchange = () => { adauga(alegere.files); alegere.value = ''; };
  const areFisiere = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  let adancime = 0; const semn = (v) => { if (v) { document.body.dataset.trag = '1'; document.body.dataset.tragText = t('m.fis.lasa'); } else delete document.body.dataset.trag; };
  addEventListener('dragenter', (e) => { if (!areFisiere(e)) return; e.preventDefault(); adancime++; semn(true); });
  addEventListener('dragover', (e) => { if (!areFisiere(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  addEventListener('dragleave', (e) => { if (!areFisiere(e)) return; adancime = Math.max(0, adancime - 1); if (!adancime) semn(false); });
  addEventListener('drop', (e) => { if (!areFisiere(e)) return; e.preventDefault(); adancime = 0; semn(false); adauga(e.dataTransfer.files); camp?.focus(); });
  camp?.addEventListener('paste', (e) => { const f = e.clipboardData?.files; if (f?.length) { e.preventDefault(); adauga(f); } });
  deseneaza();

  return {
    deseneaza,
    /** Se poate trimite? Nimic în curs de urcare și măcar un text sau un fișier gata. */
    poateTrimite: (text) => !lista.some((x) => x.stare === 'urc') && (!!String(text ?? '').trim() || lista.some((x) => x.stare === 'gata')),
    /** Fișierele gata pleacă odată cu cererea; etichetele dispar. */
    ia() { const gata = lista.filter((x) => x.stare === 'gata').map((x) => x.fisier); lista = []; deseneaza(); return gata; },
    /** Cererea nu a plecat: fișierele se pun înapoi. */
    inapoi(fisiere) { lista = [...fisiere.map((f) => ({ nume: f.nume, marime: f.marime, stare: 'gata', fisier: f })), ...lista]; deseneaza(); laSchimbare(); },
  };
}

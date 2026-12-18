// Copia de siguranță în pagină: rândurile din Setări › Memorie și formularul de restaurare (folosit și la prima pornire, în pașii de configurare).
// Totul se face pe calculator (copie.mjs); pagina trimite parola doar serverului de pe același calculator și nu o ține minte.
import { limba, t } from './i18n.mjs';
import './texte-mici.mjs';

const el = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) { if (v == null) continue; if (k.startsWith('aria-') || k === 'role' || k === 'for') e.setAttribute(k, v); else e[k] = v; } e.append(...copii.flat(Infinity).filter((x) => x != null)); return e; };
const cand = (d) => new Date(d).toLocaleString(limba() === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const parolaNoua = (eticheta) => el('input', { type: 'password', autocomplete: 'new-password', spellcheck: false, placeholder: eticheta, 'aria-label': eticheta, className: 'copie-parola' });

/**
 * Formularul de restaurare: fișierul copiei, parola și butonul. `cere(cale, date)` vorbește cu serverul de pe calculator și aruncă eroarea lui;
 * `laGata(r)` e chemat după ce copia a fost pusă la loc.
 */
export function formularRestaurare({ cere, laGata }) {
  const cale = el('input', { type: 'text', spellcheck: false, autocomplete: 'off', placeholder: t('m.copie.rest.cale'), 'aria-label': t('m.copie.rest.cale'), className: 'copie-cale' });
  const parola = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: t('m.copie.rest.parola'), 'aria-label': t('m.copie.rest.parola'), className: 'copie-parola' });
  const mesaj = el('p', { className: 'nota copie-mesaj', role: 'status' }), spune = (m, rau) => { mesaj.textContent = m; mesaj.classList.toggle('alarma', !!rau); };
  const alege = el('button', { type: 'button', className: 'buton mic', textContent: t('m.copie.rest.alege'), onclick: async () => { try { const r = await cere('/api/copie/alege', {}); if (r.fisier) { cale.value = r.fisier; parola.focus(); } } catch (e) { spune(e.message, true); } } });
  const fa = el('button', { type: 'button', className: 'buton mic', textContent: t('m.copie.rest.fa'), onclick: async () => {
    if (!cale.value.trim() || !parola.value) return spune(t('m.copie.rest.lipsa'), true);
    // Restaurarea înlocuiește ce e acum: se cere a doua apăsare.
    if (fa.dataset.sigur !== '1') { fa.dataset.sigur = '1'; fa.textContent = t('m.copie.rest.sigur'); return; }
    fa.disabled = true; spune('');
    try { const r = await cere('/api/copie/restaureaza', { fisier: cale.value.trim(), parola: parola.value }); parola.value = ''; spune(t('m.copie.rest.gata', r.fisiere)); await laGata?.(r); }
    catch (e) { spune(e.message, true); }
    finally { fa.disabled = false; delete fa.dataset.sigur; fa.textContent = t('m.copie.rest.fa'); }
  } });
  return el('div', { className: 'copie-rest' }, el('div', { className: 'copie-sir' }, cale, alege), el('div', { className: 'copie-sir' }, parola, fa), mesaj);
}

/** La prima pornire: „Am o copie de siguranță”, sub primul pas din configurare. */
export function restaurareLaInceput({ cere, laGata }) {
  const zona = el('div', { hidden: true }, formularRestaurare({ cere, laGata }));
  const b = el('button', { type: 'button', className: 'buton mic', textContent: t('m.copie.rest.inceput'), onclick: () => { zona.hidden = !zona.hidden; if (!zona.hidden) zona.querySelector('input').focus(); } });
  b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', () => b.setAttribute('aria-expanded', String(!zona.hidden)));
  return el('div', { className: 'copie-inceput' }, el('p', { className: 'nota', textContent: t('m.copie.rest.inceput.nota') }), el('div', {}, b), zona);
}

let st = null, cer = false, mesaj = '';
/** Rândurile din Setări › Memorie. `u` sunt piesele ecranului Setări. */
export function randuriCopie(u) {
  const titlu = u.h('h3', { textContent: t('m.copie.titlu') });
  if (!u.pePC) return [titlu, u.h('p', { className: 'nota', textContent: t('m.copie.doarpc') })];
  if (!st && !cer) { cer = true; u.cere('/api/copie', {}).then((r) => { st = r; }, () => {}).finally(() => { cer = false; if (st) u.deseneaza(); }); }
  if (!st) return [titlu, u.h('p', { className: 'nota', textContent: t('m.copie.incarca') })];
  const schimba = async (x) => { try { st = await u.cere('/api/copie', x); u.deseneaza(); u.stare(t('m.copie.salvat')); } catch (e) { u.deseneaza(); u.stare(e.message, true); } };

  const pExport = parolaNoua(t('m.copie.parola', st.parolaMin)), cuChei = u.h('input', { type: 'checkbox', id: 'copie-chei', className: 'comutator', role: 'switch' }); // comutator: țintă de 64×44 px (QA C16b)
  const fa = u.buton(t('m.copie.fa'), async () => {
    fa.disabled = true;
    try { const r = await u.cere('/api/copie/export', { parola: pExport.value, chei: cuChei.checked }); st = r; mesaj = t('m.copie.gata', r.fisier); u.deseneaza(); }
    catch (e) { fa.disabled = false; u.stare(e.message, true); }
  });
  const pAuto = parolaNoua(t('m.copie.parola', st.parolaMin));
  return [
    titlu,
    u.semn(st.ultima ? true : null, st.ultima ? t('m.copie.ultima', cand(st.ultima)) : t('m.copie.niciuna')),
    mesaj ? u.h('p', { className: 'nota copie-mesaj', role: 'status', textContent: mesaj }) : null,
    u.rand(t('m.copie.acum'), t('m.copie.acum.nota'), u.h('div', { className: 'copie-sir' }, pExport, u.h('label', { className: 'copie-bifa', for: 'copie-chei' }, cuChei, u.h('span', { textContent: t('m.copie.chei') })), fa), 'lat'),
    u.rand(t('m.copie.auto'), st.areParola ? t('m.copie.auto.nota') : t('m.copie.auto.faraparola'), u.comutator(st.auto && st.areParola, (x) => schimba({ auto: x }), !st.areParola)),
    u.rand(t('m.copie.auto.parola'), t('m.copie.auto.parola.nota'), u.h('div', { className: 'copie-sir' }, pAuto,
      u.buton(t(st.areParola ? 'm.copie.schimba' : 'm.copie.pune'), () => schimba({ parola: pAuto.value, ...(st.areParola ? {} : { auto: true }) })),
      st.areParola ? u.buton(t('m.copie.scoate'), () => schimba({ faraParola: true })) : null), 'lat'),
    u.rand(t('m.copie.folder'), st.implicit ? t('m.copie.folder.implicit') : null, u.campText(st.folder, (x) => schimba({ folder: x })), 'lat'),
    u.rand(t('m.copie.rest'), t('m.copie.rest.nota'), null),
    formularRestaurare({ cere: u.cere, laGata: async () => { st = null; await new Promise((r) => setTimeout(r, 1200)); location.reload(); } }),
  ];
}

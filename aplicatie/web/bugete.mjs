// Bugetele pe proiect, în panoul de costuri: cât s-a dus din bugetul lunii (credit plătit plus costurile din afară trecute de mână), cu avertizare la 80%, și totalul pe client.
// Aceeași secțiune pe calculator și pe telefon; socotelile le face calculatorul (bugete.mjs).
import { loc, t } from './i18n.mjs';
import './texte-evidenta.mjs';
import { buton, formular, h, nota } from './clienti.mjs';
import { bani } from './panou-costuri.mjs';

/** Rândul unui proiect sau al unui client: „$8.40 din $10.00 · 84%”. Exportat pentru teste. */
export const textRand = (p) => (p.buget && p.procent != null ? t('k.bg.rand', bani(p.total), bani(p.buget), p.procent) : p.buget ? t('k.bg.rand.partial', bani(p.total), bani(p.buget)) : t('k.bg.rand.fara', bani(p.total)));
const stare = (p) => (p.stare === 'depasit' ? t('k.bg.depasit') : p.stare === 'aproape' ? t('k.bg.aproape') : '');

function lista(randuri, nume) {
  return h('ul', { className: 'c-lista' }, randuri.map((p) => {
    const bara = h('i'); bara.style.width = Math.max(1.5, Math.min(100, p.procent ?? 0)) + '%';
    return h('li', {}, h('span', { className: 'c-nume', textContent: nume(p) }), h('span', { className: 'c-cifra', textContent: textRand(p) }),
      p.procent != null ? h('span', { className: 'c-pista' }, bara) : null,
      h('span', { className: 'st-rand' + (stare(p) ? ' st-urgent' : ''), textContent: [stare(p), t('k.bg.parti', bani(p.api), bani(p.extern))].filter(Boolean).join(' · ') }));
  }));
}

/**
 * Secțiunea de bugete din panoul Costuri. `d` = datele panoului (cu `d.bugete`); `cere(ce, date)` trimite o schimbare și întoarce panoul întreg;
 * `umple(date)` redesenează panoul. Întoarce nodurile de pus în panou.
 */
export function bugete(d, { cere, umple }) {
  const b = d.bugete; if (!b) return [];
  const mesaj = nota('', 'alarma'); mesaj.hidden = true; mesaj.setAttribute('role', 'alert');
  const fa = async (ce, date) => { try { mesaj.hidden = true; umple((await cere(ce, date)).costuri); } catch (e) { mesaj.textContent = e.message; mesaj.hidden = false; } };
  const cuLista = (f) => { const i = f.querySelector('input'); i.setAttribute('list', 'st-proiecte'); return f; };
  return [
    h('h3', { textContent: t('k.bg.titlu') }), nota(t('k.bg.nota', b.prag)),
    b.proiecte.length ? lista(b.proiecte, (p) => (p.client ? `${p.nume} (${p.client})` : p.nume)) : nota(t('k.bg.gol')),
    b.clienti.length ? [h('h3', { textContent: t('k.bg.client.titlu') }), lista(b.clienti, (p) => p.client)] : null,
    mesaj, h('datalist', { id: 'st-proiecte' }, b.cunoscute.map((x) => h('option', { value: x }))),
    h('details', {}, h('summary', { textContent: t('k.bg.pune') }), nota(t('k.bg.pune.nota')),
      cuLista(formular([['proiect', t('k.bg.proiect'), { maxLength: 60, required: true }], ['client', t('k.bg.client'), { maxLength: 60 }], ['suma', t('k.bg.suma'), { inputMode: 'decimal' }]], t('k.salveaza'), (v) => fa('buget-pune', v)))),
    h('details', {}, h('summary', { textContent: t('k.bg.extern') }),
      cuLista(formular([['proiect', t('k.bg.proiect'), { maxLength: 60, required: true }], ['suma', t('k.bg.extern.suma'), { inputMode: 'decimal', required: true }], ['pentru', t('k.bg.extern.pentru'), { maxLength: 80, required: true }], ['la', t('k.bg.extern.data'), { type: 'date', value: d.azi }], ['nota', t('k.nota'), { maxLength: 200 }]], t('k.adauga'), (v) => fa('extern-pune', v)))),
    b.externe.length ? [h('h3', { textContent: t('k.bg.externe.titlu', bani(b.totalExtern)) }), h('ul', { className: 'marunte' }, b.externe.map((x) => h('li', { className: 'st-memento' },
      h('span', { textContent: [new Date(x.la + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'short' }), x.proiect, x.pentru, bani(x.suma), x.nota].filter(Boolean).join(' · ') }),
      Object.assign(buton('×', () => fa('extern-sterge', { id: x.id }), 'intreaba st-x'), { ariaLabel: t('k.bg.sterge.aria', x.pentru) }))))] : null,
  ].flat(Infinity).filter(Boolean);
}

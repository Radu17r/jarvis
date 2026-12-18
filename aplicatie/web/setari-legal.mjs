// Setări › Confidențialitate și Despre › Licențe. setari.mjs le cheamă cu piesele lui (rand, comutator, alegere…), ca totul să arate la fel.
// Datele vin de la calculator (d.legal: harta de acum, acordurile, licențele). Informare, nu consultanță juridică.
import { acorduriLegale } from './acorduri-legal.mjs';
import { loc, t } from './i18n.mjs';
import './texte-legal.mjs';

const FELURI = ['date', 'microfon', 'ecran', 'notificari'];
const IMPLICIT = { pastrare: 0, capturi: 'pastreaza', doarVociOffline: false, faraAlan: false, vreme: 'open-meteo', clientiDoarApi: false };
const cand = (d) => new Date(d).toLocaleString(loc(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const PARTI_LEGAL = {
  /** Harta de acum, alegerile, acordurile, exportul și ștergerea. `inainte`: rândurile existente („Doar local”). */
  confidentialitate: (s, u, inainte = []) => {
    const d = u.date(), L = d.legal, g = { ...IMPLICIT, ...(s.legal ?? {}) }, pc = u.pePC, nota = (x) => u.h('p', { className: 'nota', textContent: x });
    if (!L) return [...inainte, nota(t('l.informare'))];
    const pune = (x) => u.pune({ legal: x });
    const cere = async (cale, date, laGata) => { try { const r = await u.cere(cale, date); laGata(r); } catch (e) { u.stare(e.message, true); } };
    const acorduri = pc ? L.acorduri : acorduriLegale.stare() ?? {};
    return [
      nota(t('l.informare')),
      u.h('h3', { textContent: t('l.t.harta') }),
      ...L.harta.map((r) => u.semn(r.bine, `${t('l.h.' + r.id)}: ${t(`l.h.${r.id}.${r.fel}`, r.zile)}`)),
      u.h('h3', { textContent: t('l.t.alegeri') }),
      ...inainte,
      u.rand(t('l.offline'), t('l.offline.nota'), u.comutator(g.doarVociOffline, (x) => pune({ doarVociOffline: x }), !pc)),
      d.motor === 'claude' ? u.rand(t('l.clienti'), t('l.clienti.nota'), u.comutator(g.clientiDoarApi, (x) => pune({ clientiDoarApi: x }), !pc)) : null,
      u.rand(t('l.pastrare'), t('l.pastrare.nota'), u.lista(g.pastrare, [0, 30, 90, 365].map((z) => [z, z ? ({ 7: t('per.7'), 30: t('per.30'), 90: t('per.90'), 365: t('per.365') })[z] : t('l.pastrare.0')]), (x) => pune({ pastrare: Number(x) }), !pc)),
      u.rand(t('l.capturi'), t('l.capturi.nota'), u.h('div', { className: 'set-sir' },
        u.alegere(g.capturi, [['pastreaza', t('l.capturi.pastreaza'), !pc], ['sterge', t('l.capturi.sterge'), !pc]], (v) => pune({ capturi: v }), t('l.capturi')),
        u.doarPC(u.buton(t('l.capturi.acum'), () => cere('/api/legal/capturi', {}, (r) => u.stare(t('l.capturi.sterse', r.sterse))))))),
      u.h('h3', { textContent: t('l.t.acorduri') }), nota(t('l.ac.nota')),
      ...FELURI.map((f) => { const a = acorduri?.[f]; return u.rand(t('l.ac.' + f), a ? (a.valabil === false ? t('l.ac.vechi') : t('l.ac.dat', cand(a.la))) : t('l.ac.nedat'),
        a && (pc || f === 'microfon') ? u.buton(t('l.ac.retrage'), async () => { try { await acorduriLegale.pune(f, false); if (pc) d.legal.acorduri = acorduriLegale.stare(); u.deseneaza(); u.stare(t('l.ac.revocat')); } catch (e) { u.stare(e.message, true); } }) : null); }),
      u.h('h3', { textContent: t('l.t.date') }),
      pc && L.dosar ? nota(t('l.dosar', L.dosar)) : null,
      u.doarPC(u.rand(t('l.export'), t('l.export.nota'), u.buton(t('l.export.buton'), (e) => { e.currentTarget.disabled = true; u.stare(t('l.export.lucrez')); cere('/api/legal/export', {}, (r) => u.stare(t('l.export.gata', r.cale))); }))),
      u.doarPC(u.rand(t('l.sterge'), t('l.sterge.nota'), u.buton(t('l.sterge.buton'), async (e) => {
        const b = e.currentTarget;
        if (b.dataset.sigur !== '1') { b.dataset.sigur = '1'; b.textContent = t('l.sterge.sigur'); b.classList.add('alarma'); u.stare(t('l.sterge.intrebare'), true); return; }
        b.disabled = true; cere('/api/legal/sterge-tot', { confirmare: 'STERGE' }, (r) => u.stare(t('l.sterge.gata', r.mutat)));
      }))),
      nota(t('l.drepturi')),
      u.h('h3', { textContent: t('l.t.comercial') }),
      u.rand(t('l.alan'), t('l.alan.nota'), u.comutator(g.faraAlan, (x) => pune({ faraAlan: x }), !pc)),
      nota(t('l.trezire.plan')),
      pc ? null : nota(t('s.doarpc')),
    ];
  },
  /** Sursa vremii: stă în pagina agentului Vreme (Echipa), nu în Setări. Cheia rămâne setari.legal.vreme. */
  vreme: (s, u) => {
    const g = { ...IMPLICIT, ...(s.legal ?? {}) }, pc = u.pePC;
    return [
      u.rand(t('l.vreme'), t('l.vreme.nota'), u.alegere(g.vreme, [['open-meteo', 'Open-Meteo', !pc], ['met-norway', 'MET Norway', !pc]], (v) => u.pune({ legal: { vreme: v } }), t('l.vreme'))),
      pc ? null : u.h('p', { className: 'nota', textContent: t('s.doarpc') }),
    ];
  },
  /** Despre: eticheta „asistent AI” și licențele, din licente.json. */
  despre: (s, u) => {
    const L = u.date().legal?.licente; if (!L) return [];
    const fara = L.componente.filter((c) => c.comercial === 'nu' || c.comercial === 'neclar').map((c) => c.nume);
    return [
      u.h('p', { className: 'nota', textContent: t('l.ai.nota') }),
      u.h('h3', { textContent: t('l.lic.titlu') }),
      u.h('p', { className: 'nota', textContent: L.nota }),
      fara.length ? u.semn(false, t('l.lic.faracom', fara.join('; '))) : null,
      u.h('ul', { className: 'set-puncte' }, L.componente.map((c) => u.h('li', {},
        u.h('b', { textContent: c.nume }), ` · ${c.licenta} · ${t('l.lic.c.' + c.comercial)} · ${t('l.lic.u.' + c.unde)}. ${c.nota} `,
        c.link ? u.h('a', { href: c.link, target: '_blank', rel: 'noopener noreferrer', textContent: t('l.lic.link') }) : null))),
    ];
  },
};

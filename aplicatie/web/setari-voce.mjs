// Bucățile din Setări › Voce care țin de vocile lui Jarvis și de ce a învățat despre vorbirea omului. Le desenează setari.mjs.
import { limba, t } from './i18n.mjs';

const secunde = (ms) => (ms / 1000).toFixed(1).replace('.', limba() === 'en' ? '.' : ',');

/**
 * Vocea pe limbă, efectul și măsura până la primul sunet.
 * @param u piesele ecranului Setări: { h, rand, lista, comutator, buton, pune, stare }
 * @param d datele paginii (d.voce = { are, voci, acum }, d.setari)
 * @param proba (limba, id) => Promise<{ ms, voce, motor, cache }>: rostește o frază de probă
 */
export function parteVoci(u, d, proba) {
  const { h, rand, lista, comutator, buton, pune, stare } = u, s = d.setari, v = d.voce;
  if (!v?.are) return [h('p', { className: 'nota', textContent: t('s.voce.fara') })];
  const nume = (x) => x.nume.replace(/\s*\(offline\)$/i, '') + (x.online ? '' : ' · ' + t('s.voce.offline'));
  const asculta = (limba) => async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { const r = await proba(limba, s.voce[limba] || undefined), n = v.voci.find((x) => x.id === r.voce); stare(t(r.cache ? 's.voce.masura.cache' : 's.voce.masura', secunde(r.ms), n ? nume(n) : r.voce ?? '')); }
    catch (x) { stare(t('s.voce.proba.esec', x.message), true); }
    b.disabled = false;
  };
  const alegere = (limba) => {
    const auto = v.voci.find((x) => x.id === v.acum?.[limba]), optiuni = [['', auto && !s.voce[limba] ? t('s.voce.auto', nume(auto)) : t('s.voce.auto.fara')], ...v.voci.filter((x) => x.limba === limba).map((x) => [x.id, nume(x)])];
    if (s.voce[limba] && !optiuni.some(([id]) => id === s.voce[limba])) optiuni.push([s.voce[limba], s.voce[limba]]);
    return h('div', { className: 'set-sir' }, lista(s.voce[limba], optiuni, (x) => pune({ voce: { [limba]: x } })), buton(t('s.voce.asculta'), asculta(limba)));
  };
  return [
    rand(t('s.voce.ro'), t('s.voce.limba.nota'), alegere('ro')),
    rand(t('s.voce.en'), null, alegere('en')),
    rand(t('s.voce.efect'), t('s.voce.efect.nota'), comutator(s.voce.efect, (x) => pune({ voce: { efect: x } }))),
    rand(t('s.voce.rapid'), t('s.voce.rapid.nota'), comutator(!!s.voce.rapid, (x) => pune({ voce: { rapid: x } }))),
  ];
}

/**
 * „Ce am învățat despre cum vorbești”: corecturi, cuvinte pentru recunoaștere, așteptarea după tăcere. Totul se poate șterge.
 * @param vorbire (o) => Promise<date noi>: { sterge: {corectie|cuvant|tot} } sau { adauga: {gresit, corect, context} }
 * @param laDate (date noi) => void: ecranul se redesenează cu ele
 */
export function parteVorbire(u, d, vorbire, laDate) {
  const { h, rand, comutator, buton, pune, stare } = u, s = d.setari, v = d.vorbire; if (!v) return [];
  const fa = async (o) => { try { laDate(await vorbire(o)); } catch (e) { stare(e.message, true); } };
  const felul = (c) => (!c.sigura ? t('s.vorb.proba') : c.sursa === 'personal' ? t('s.vorb.personal') : c.sursa === 'manual' ? t('s.vorb.manual') : t('s.vorb.invatat', c.vazut));
  const gresit = h('input', { type: 'text', placeholder: t('s.vorb.gresit'), 'aria-label': t('s.vorb.gresit'), maxLength: 60, autocomplete: 'off', spellcheck: false }), corect = h('input', { type: 'text', placeholder: t('s.vorb.corect'), 'aria-label': t('s.vorb.corect'), maxLength: 60, autocomplete: 'off', spellcheck: false });
  // Contextul e opțional: „video” sau câteva cuvinte; cu el, corectura se aplică doar când vorbești despre acel lucru.
  const context = h('input', { type: 'text', placeholder: t('s.vorb.context'), 'aria-label': t('s.vorb.context'), maxLength: 200, autocomplete: 'off', spellcheck: false });
  const adauga = () => { if (gresit.value.trim() && corect.value.trim()) fa({ adauga: { gresit: gresit.value.trim(), corect: corect.value.trim(), ...(context.value.trim() ? { context: context.value.trim() } : {}) } }); };
  corect.onkeydown = context.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); adauga(); } };
  const are = v.corectii.length || v.cuvinte.length || v.mesaje;
  return [
    h('h3', { textContent: t('s.vorb.titlu') }),
    rand(t('s.vorb.invata'), t('s.vorb.invata.nota'), comutator(s.voce.invata, (x) => pune({ voce: { invata: x } }))),
    // Cuvintele tale: nume pe care recunoașterea trebuie să le scrie corect. Se salvează la ieșirea din câmp.
    rand(t('s.vorb.ale'), t('s.vorb.ale.nota'), h('textarea', { className: 'set-cuvinte', rows: 2, maxLength: 600, spellcheck: false, value: s.voce.cuvinte ?? '', placeholder: t('s.vorb.ale.ex'), 'aria-label': t('s.vorb.ale'),
      onchange: (e) => pune({ voce: { cuvinte: e.currentTarget.value } }) })),
    rand(t('s.vorb.claude'), t('s.vorb.claude.nota'), comutator(s.voce.corectura !== false, (x) => pune({ voce: { corectura: x } }))),
    h('p', { className: 'nota', textContent: t('s.vorb.stare', v.mesaje, secunde(v.tacere.scurt)) + (v.cuvintePeMinut ? t('s.vorb.stare.ritm', v.cuvintePeMinut) : '') }),
    h('div', { className: 'set-bloc' }, h('p', { textContent: t('s.vorb.corectii') }),
      v.corectii.length ? h('ul', { className: 'set-lista' }, v.corectii.map((c) => h('li', {}, h('span', {}, h('b', { textContent: c.gresit }), ' → ', h('b', { textContent: c.corect }), h('span', { className: 'nota', textContent: ' · ' + felul(c) + (c.context ? ' · ' + t('s.vorb.doar', c.context) : '') })), buton(t('s.sterge'), () => fa({ sterge: { corectie: c.gresit } }), { 'aria-label': t('s.vorb.scoate', c.gresit) })))) : h('p', { className: 'nota', textContent: t('s.vorb.corectii.gol') }),
      h('div', { className: 'set-sir' }, gresit, corect, context, buton(t('s.vorb.adauga'), adauga)),
      h('p', { className: 'nota', textContent: t('s.vorb.context.nota') })),
    h('div', { className: 'set-bloc' }, h('p', { textContent: t('s.vorb.cuvinte') }),
      v.hotwords.length ? h('ul', { className: 'set-jetoane' }, v.hotwords.map((c) => h('li', {}, h('span', { textContent: c }), v.cuvinte.some((x) => x.cuvant === c) ? h('button', { type: 'button', textContent: '×', 'aria-label': t('s.vorb.scoate', c), onclick: () => fa({ sterge: { cuvant: c } }) }) : h('span', { className: 'jeton-fix', textContent: ' ' })))) : h('p', { className: 'nota', textContent: t('s.vorb.cuvinte.gol') })),
    are ? h('div', {}, buton(t('s.vorb.sterge.tot'), (e) => { const b = e.currentTarget; if (b.dataset.sigur !== '1') { b.dataset.sigur = '1'; b.textContent = t('s.memorie.sigur'); return; } fa({ sterge: { tot: true } }); })) : null,
  ];
}

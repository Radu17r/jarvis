// Foaia din dreapta: proiectele și conversațiile vechi cu Claude. Apar doar la cine le are configurate.
const $ = (s) => document.querySelector(s), foaie = $('#sertar');
const h = (tag, p = {}, ...copii) => { const e = Object.assign(document.createElement(tag), p); e.append(...copii.filter((x) => x != null)); return e; };
const data = (d) => new Date(d).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const nota = (t) => h('p', { className: 'nota', textContent: t });
const inchide = () => foaie.close();
foaie.addEventListener('click', (e) => { if (e.target === foaie) inchide(); }); // click pe fundal

/** Deschide foaia pe loc și o umple când vine răspunsul; pe telefon drumul până la calculator poate dura o secundă. */
async function deschide(titlu, ia, arata) {
  const corp = h('div', {}, nota('Se încarcă…'));
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: titlu }), h('button', { type: 'button', className: 'buton', textContent: 'Închide', onclick: inchide })), corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  try { corp.replaceChildren(...arata(await ia()).filter(Boolean)); } catch (e) { corp.replaceChildren(nota(e.message)); }
}

// Deschide un terminal cu Claude Code pe calculator: reia sesiunea dată sau pornește una nouă, cu predarea proiectului scrisă de Jarvis.
function inClaudeCode(leg, date, eticheta) {
  const stare = h('span', { className: 'nota', role: 'status' });
  const b = h('button', { type: 'button', className: 'intreaba', textContent: 'Continuă în Claude Code', ariaLabel: 'Continuă în Claude Code: ' + eticheta, onclick: async () => { b.disabled = true; stare.textContent = ''; try { const r = await leg.punte('continua', date); stare.textContent = r.nou ? 'Am deschis un terminal cu o sesiune nouă și predarea de la Jarvis.' : 'Am deschis terminalul cu sesiunea aceasta.'; } catch (e) { stare.textContent = e.message; } b.disabled = false; } });
  return [b, stare];
}

export function proiecte({ leg, intreaba, pePC }) {
  const unde = (t) => h('button', { type: 'button', className: 'intreaba', textContent: 'Unde am rămas?', ariaLabel: 'Unde am rămas cu ' + t, onclick: () => { inchide(); intreaba(`Unde am rămas cu ${t}?`); } });
  const buton = (t) => (pePC && leg.punte ? h('div', { className: 'butoane' }, unde(t), ...inClaudeCode(leg, { proiect: t }, t)) : unde(t));
  const rand = (p) => h('li', { className: p.inchis ? 'inchis' : '' }, h('b', { textContent: p.titlu }), p.stadiu ? h('p', { className: 'stadiu', textContent: p.stadiu }) : null, p.rest ? nota(p.rest) : null, buton(p.titlu));
  return deschide('Proiecte', () => leg.proiecte(), ({ clienti, laTine, actualizat }) => {
    const inchise = clienti.flatMap((c) => c.proiecte.filter((p) => p.inchis).map((p) => ({ ...p, titlu: `${p.titlu} (${c.client})` })));
    return [
      ...(laTine.length ? [h('h3', { textContent: 'Așteaptă la tine' }), h('ul', {}, ...laTine.map((t) => h('li', {}, h('b', { textContent: t.task }), nota(t.stadiu), buton(`${t.task} (${t.cod})`))))] : []),
      ...clienti.flatMap((c) => { const l = c.proiecte.filter((p) => !p.inchis); return l.length ? [h('h3', { textContent: c.client }), h('ul', {}, ...l.map(rand))] : []; }),
      inchise.length ? h('details', {}, h('summary', { textContent: `Încheiate (${inchise.length})` }), h('ul', {}, ...inchise.map(rand))) : null,
      actualizat ? nota('Registrul a fost actualizat pe ' + data(actualizat) + '.') : null,
    ];
  });
}

export function conversatii({ leg, continua, pePC, adu }) {
  return deschide('Conversații', () => leg.conversatii(''), (prima) => {
    const lista = h('ul', {}), cauta = h('input', { type: 'search', placeholder: 'Caută după titlu sau cuvinte', ariaLabel: 'Caută în conversații' }); let ceas, tura = 0;
    const rand = (c) => h('li', {}, h('b', { textContent: c.titlu }), nota(`${data(c.ultima)} · ${c.sursa} · ${c.mesaje} ${c.mesaje === 1 ? 'mesaj' : 'mesaje'}`), c.ultimulMesaj ? h('p', { textContent: c.ultimulMesaj }) : null,
      h('div', { className: 'butoane' }, h('button', { type: 'button', className: 'intreaba', textContent: 'Continuă aici', ariaLabel: 'Continuă aici conversația ' + c.titlu, onclick: () => { inchide(); continua({ id: c.id, titlu: c.titlu }); } }),
        // O sesiune Claude Code se poate relua în terminal; una din claude.ai nu are unde, deci pornește una nouă cu predarea.
        ...(pePC && leg.punte ? inClaudeCode(leg, c.sursa === 'Claude Code' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(c.id) ? { id: c.id, folder: c.folder } : { titlu: c.titlu }, c.titlu) : [])));
    const umple = ({ lista: l }) => lista.replaceChildren(...(l.length ? l.map(rand) : [h('li', {}, nota(cauta.value.trim() ? 'Nimic găsit. Încearcă alt cuvânt.' : 'Conversațiile se citesc acum pentru prima dată. Revino peste un minut.'))]));
    const reia = async () => { const a = ++tura; try { const r = await leg.conversatii(cauta.value.trim()); if (a === tura) umple(r); } catch (e) { if (a === tura) lista.replaceChildren(h('li', {}, nota(e.message))); } };
    cauta.oninput = () => { clearTimeout(ceas); ceas = setTimeout(reia, 300); };
    umple(prima);
    // Când s-a adus ultima dată exportul din claude.ai și câte fișe de noapte există.
    const adus = prima.import ? `Ultimul export din claude.ai a fost adus pe ${data(prima.import.la)}: ${prima.import.conversatii === 1 ? "o conversație" : prima.import.conversatii + " conversații"}${prima.import.automat ? ', luat singur din Descărcări' : ''}.` : prima.import === null ? 'Niciun export din claude.ai adus încă.' : '';
    const fise = prima.fise ? (prima.fise.fise ? `Fișe cu decizii și lucruri deschise: ${prima.fise.fise} conversații${prima.fise.ultima ? ', ultima rulare pe ' + data(prima.fise.ultima.la) : ''}.` : 'Fișele cu decizii se fac noaptea; prima rulare încă nu a avut loc.') : '';
    const stareMemorie = adus || fise ? h('div', { className: 'memorie-stare' }, adus ? nota(adus) : null, fise ? nota(fise) : null) : null;
    if (!pePC) return [cauta, stareMemorie, lista];
    const stare = nota(''); stare.setAttribute('role', 'status');
    const alege = h('button', { type: 'button', className: 'buton', textContent: 'Alege fișierul', onclick: async () => {
      alege.disabled = true; stare.textContent = 'Alege fișierul în fereastra deschisă.';
      try { const r = await adu(); stare.textContent = r.renuntat ? '' : `Gata: ${r.conversatii} conversații aduse.`; if (!r.renuntat) await reia(); } catch (e) { stare.textContent = e.message; }
      alege.disabled = false;
    } });
    return [cauta, h('details', {}, h('summary', { textContent: 'Adu și conversațiile din claude.ai' }),
      nota('Conversațiile din claude.ai nu stau pe calculator. Pe claude.ai deschide Settings, apoi Privacy, apoi Export data. Primești pe mail un link care merge o singură dată, 24 de ore. Descarcă arhiva în folderul Descărcări și las-o acolo: Jarvis o găsește singur în câteva minute și o aduce, fără să o mute sau să o șteargă. Fă un export nou din când în când, ca să fie la zi.'),
      nota('Dacă ai salvat-o în alt loc, alege-o de aici:'), alege, stare), stareMemorie, lista];
  });
}

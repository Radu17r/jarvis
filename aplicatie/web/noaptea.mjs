// Foaia „Noaptea”: briefingul de dimineață, lista turei de noapte cu propunerile lui Jarvis, rezultatele și setările ei.
// Aceeași foaie din dreapta ca la Proiecte și Conversații. Pe telefon arată la fel, fără căile de pe calculator.
const $ = (s) => document.querySelector(s), foaie = $('#sertar');
const h = (tag, p = {}, ...copii) => { const e = Object.assign(document.createElement(tag), p); e.append(...copii.flat().filter((x) => x != null)); return e; };
const nota = (t, cls = '') => h('p', { className: 'nota' + (cls ? ' ' + cls : ''), textContent: t });
const buton = (text, onclick, cls = 'buton mic') => h('button', { type: 'button', className: cls, textContent: text, onclick });
const ora = (d) => new Date(d).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const ziLunga = (zi) => new Date(zi + 'T12:00:00').toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
const mii = (n) => (n >= 1000 ? Math.round(n / 1000) + ' mii' : String(n));
const FELURI = { documentare: 'documentare', citire: 'citit și rezumat', redactare: 'ciornă', pregatire: 'pregătire' };
const STARI = { ruleaza: 'rulează acum', gata: 'gata', esuat: 'nu a reușit', amanat: 'rămâne pentru dimineață' };
const MOTIVE = { baterie: 'Aștept: calculatorul e pe baterie.', export: 'Aștept: un export sau o randare lucrează acum.', activ: 'Aștept: ești la calculator.', limita: 'Aștept: limita planului e plină.', 'fara-abonament': 'Nu pot rula: tura merge pe abonamentul Claude.', 'fara-claude': 'Nu pot rula: Claude nu e conectat.' };
// Doar adrese web obișnuite devin linkuri; orice altceva rămâne text.
const link = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', textContent: u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60) }) : null);

/** @param {{leg: object, pePC: boolean, la?: string, spune?: Function}} o  `la: 'brief'` deschide direct pe briefing. */
export async function noaptea({ leg, pePC, la, spune }) {
  const corp = h('div', { className: 'noaptea' }, nota('Se încarcă…')), stare = h('p', { className: 'nota', role: 'status' });
  foaie.replaceChildren(h('div', { className: 'cap' }, h('h2', { id: 'sertar-titlu', textContent: 'Noaptea' }), buton('Închide', () => foaie.close(), 'buton')), stare, corp);
  if (!foaie.open) foaie.showModal(); foaie.scrollTop = 0;
  if (!leg.punte) return void corp.replaceChildren(nota('Legătura cu calculatorul e mai veche decât pagina. Repornește Jarvis pe calculator.'));
  let d = null, tot = la === 'brief', setariDeschise = false;
  // Fiecare cerere întoarce pagina întreagă; la eroare ecranul rămâne cum era și mesajul apare sus.
  async function cere(ce, date, mesaj) { stare.textContent = mesaj ?? ''; try { const r = await leg.punte(ce, date); if (r.noapte) d = r; else if ('brief' in r) { d.brief = r.brief ?? d.brief; if (r.inLucru) stare.textContent = 'Fac briefingul. Apare în conversație când e gata.'; } if (!r.inLucru) stare.textContent = ''; deseneaza(); return r; } catch (e) { stare.textContent = e.message; deseneaza(); return null; } }

  function brief() {
    const b = d.brief, azi = b && b.zi === new Date().toLocaleDateString('sv-SE'), s = d.noapte.setari.brief;
    return h('section', {}, h('h3', { textContent: 'Briefingul de dimineață' }),
      b ? h('p', { className: 'scurt', textContent: b.scurt }) : nota(s.pornit ? `Primul briefing vine dimineața, la ${s.ora}.` : 'Briefingul de dimineață e oprit. Îl poți cere oricând de aici sau spunând „Jarvis, briefing”.'),
      b ? nota(`${azi ? 'Făcut azi' : 'Din ' + ziLunga(b.zi)}, la ${ora(b.la)}.${pePC && b.cale ? ' Fișier: ' + b.cale : ''}`) : null,
      h('div', { className: 'butoane' }, b ? buton(tot ? 'Ascunde' : 'Arată tot', () => { tot = !tot; deseneaza(); }) : null, b && spune ? buton('Spune-l', () => spune(b.scurt)) : null, buton(azi ? 'Refă-l acum' : 'Fă-l acum', (e) => { e.currentTarget.disabled = true; cere('brief', { proaspat: true }, 'Fac briefingul. Durează până la un minut.'); })),
      b && tot ? h('div', { className: 'brief-text', textContent: b.text }) : null);
  }

  function rand(t, s) {
    const asteapta = t.stare === 'asteapta', bifa = h('input', { type: 'checkbox', checked: t.interzis ? false : t.ales === true || (t.ales == null && t.singur), disabled: !asteapta || !!t.interzis, ariaLabel: 'Rulează la noapte: ' + t.ce, onchange: (e) => cere('noapte-schimba', { id: t.id, ales: e.target.checked }) });
    const cine = t.sursa === 'tu' ? '' : t.sursa === 'claude-code' ? 'din Claude Code · ' : 'propusă de Jarvis · ';
    return h('li', { className: 'lucrare ' + t.stare }, h('label', { className: 'ce' }, asteapta ? bifa : null, h('b', { textContent: t.ce })),
      t.dece ? h('p', { textContent: 'De ce: ' + t.dece }) : null, asteapta ? h('p', { textContent: 'Iese: ' + t.rezultat }) : null,
      nota(`${cine}${FELURI[t.fel] ?? t.fel} · ${t.model} · ~${mii(t.tokeni)} tokeni (~${t.cost} $ pe API, 0 pe abonament)${t.proiect ? ' · ' + t.proiect : ''}`),
      nota('Risc: ' + t.risc + (asteapta && !t.interzis && t.ales == null ? (t.singur ? ' Rulează singură dacă nu o scoți.' : ' Nu rulează până nu o bifezi.') : ''), t.interzis ? 'alarma' : ''),
      asteapta ? null : h('p', { className: 'stadiu', textContent: (STARI[t.stare] ?? t.stare) + (t.stare === 'esuat' ? ': ' + t.eroare : '') }),
      t.stare === 'gata' ? rezultat(t) : null,
      asteapta || t.stare === 'amanat' ? buton('Scoate', () => cere('noapte-scoate', { id: t.id }), 'intreaba') : null);
  }
  const rezultat = (t) => h('div', { className: 'rezultat' }, h('p', { textContent: t.rezumat }), pePC && t.fisier ? nota('Fișier: ' + t.fisier) : null,
    t.linkuri?.length ? h('p', { className: 'linkuri' }, t.linkuri.slice(0, 6).map(link)) : null,
    t.dimineata?.length ? h('div', {}, nota('Propuneri pentru dimineață:'), h('ul', { className: 'marunte' }, t.dimineata.map((x) => h('li', { textContent: x })))) : null,
    nota(`${t.model}, ${mii((t.tokeniFolositi?.intrare ?? 0) + (t.tokeniFolositi?.iesire ?? 0))} tokeni, ${Math.max(1, Math.round((t.durataSec ?? 0) / 60))} min, ${t.portofel === 'api' ? t.costReal + ' $ din creditul API' : 'pe abonament'}${t.refuzate?.length ? `. Refuzate: ${t.refuzate.length} încercări în afara regulilor.` : ''}`));

  function tura() {
    const n = d.noapte, s = n.setari, camp = h('input', { type: 'text', placeholder: 'Ce să fac la noapte? De exemplu: caută prețuri pentru…', ariaLabel: 'Lucrare nouă pentru la noapte', maxLength: 300 });
    const adauga = () => { const ce = camp.value.trim(); if (ce) cere('noapte-adauga', { ce }); }; camp.onkeydown = (e) => { if (e.key === 'Enter') adauga(); };
    const cand = s.pornit ? `Rulează între ${s.deLa} și ${s.panaLa}, doar la priză și când nu ești la calculator, pe abonament${s.plafonApi > 0 ? ` (din creditul API cel mult ${s.plafonApi} $ pe noapte)` : ''}.` : 'E oprită. Lista se păstrează, dar nu rulează nimic.';
    return h('section', {}, h('h3', { textContent: `Tura de noapte, ${ziLunga(n.zi)}` }),
      h('div', { className: 'rand-comutator' }, nota(cand), h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.pornit, ariaLabel: 'Tura de noapte', onchange: (e) => cere('noapte-setari', { pune: { pornit: e.target.checked } }) })),
      n.tura.ruleaza ? nota('Lucrează acum.') : MOTIVE[n.tura.ultimulMotiv] && s.pornit ? nota(MOTIVE[n.tura.ultimulMotiv]) : null,
      n.taskuri.length ? h('ul', {}, n.taskuri.map((t) => rand(t, s))) : nota(n.propusLa ? 'Nimic în listă.' : `Lista e goală. Jarvis propune lucrări în fiecare seară după ora ${s.propuneLa}.`),
      camp, h('div', { className: 'butoane' }, buton('Adaugă', adauga), buton(n.propusLa ? 'Propune altele' : 'Propune acum', (e) => { e.currentTarget.disabled = true; cere('noapte-propune', {}, 'Mă gândesc la propuneri…'); })),
      nota('Poți și să spui: „Jarvis, la noapte caută…”. Noaptea Jarvis doar caută, citește și scrie ciorne în dosarul turei. Nu șterge, nu trimite, nu cumpără, nu pornește generări, nu salvează în Premiere, nu instalează și nu schimbă fișiere din proiecte: așa ceva devine propunere pentru dimineață.'));
  }

  function trecut() {
    const t = d.noapte.trecut; if (!t?.taskuri?.some((x) => x.stare !== 'asteapta')) return null;
    return h('details', {}, h('summary', { textContent: `Noaptea dinainte, ${ziLunga(t.zi)}` }), h('ul', {}, t.taskuri.filter((x) => x.stare !== 'asteapta').map((x) => h('li', { className: 'lucrare ' + x.stare }, h('b', { textContent: x.ce }), h('p', { className: 'stadiu', textContent: (STARI[x.stare] ?? x.stare) + (x.eroare ? ': ' + x.eroare : '') }), x.stare === 'gata' ? rezultat(x) : null))));
  }

  function jurnal() {
    const j = d.noapte.jurnal.filter((x) => ['gata', 'esuat', 'limita', 'asteapta', 'tura', 'eroare'].includes(x.ce)); if (!j.length) return null;
    const rand = (x) => `${new Date(x.la).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })} ${ora(x.la)} · ${({ gata: 'gata', esuat: 'nereușită', limita: 'limita planului', asteapta: 'în așteptare', tura: `tură încheiată, ${x.rulate} lucrări`, eroare: 'eroare' })[x.ce]}${x.text ? ': ' + x.text : ''}${x.tokeni ? ` · ${mii(x.tokeni.intrare + x.tokeni.iesire)} tokeni` : ''}${x.durataSec ? ` · ${Math.max(1, Math.round(x.durataSec / 60))} min` : ''}${x.eroare ? ' · ' + x.eroare : ''}`;
    return h('details', {}, h('summary', { textContent: 'Jurnalul turei' }), h('ul', { className: 'marunte' }, j.map((x) => h('li', { textContent: rand(x) }))));
  }

  function setari() {
    const s = d.noapte.setari, pune = (o) => cere('noapte-setari', { pune: o });
    const r = (titlu, control, sub) => h('label', { className: 'rand-setare' }, h('span', {}, titlu, sub ? h('small', { textContent: sub }) : null), control);
    const timp = (v, f) => h('input', { type: 'time', value: v, disabled: !pePC, onchange: (e) => e.target.value && f(e.target.value) });
    const numar = (v, min, max, pas, f) => h('input', { type: 'number', value: v, min, max, step: pas, disabled: !pePC, onchange: (e) => f(Number(e.target.value)) });
    const auto = h('select', { onchange: (e) => pune({ auto: e.target.value }) }, [['documentare', 'documentarea și cititul'], ['toate', 'toate propunerile'], ['nimic', 'nimic, doar ce bifez']].map(([v, t]) => h('option', { value: v, textContent: t }))); auto.value = s.auto;
    const det = h('details', { open: setariDeschise, ontoggle: () => { setariDeschise = det.open; } }, h('summary', { textContent: 'Setările turei și ale briefingului' }),
      r('Începe la', timp(s.deLa, (v) => pune({ deLa: v }))), r('Se oprește la', timp(s.panaLa, (v) => pune({ panaLa: v }))),
      r('Propunerile lui Jarvis rulează singure', auto, 'Ce bifezi tu rulează oricum.'),
      r('Plafon de noapte din creditul API, în dolari', numar(s.plafonApi, 0, 50, 0.5, (v) => pune({ plafonApi: v })), '0 înseamnă doar pe abonament.'),
      r('Minute fără activitate înainte să pornească', numar(s.inactivMin, 2, 120, 1, (v) => pune({ inactivMin: v }))),
      pePC ? r('Dosarul cu rezultate', h('input', { type: 'text', value: s.dosar, placeholder: d.noapte.dosar, spellcheck: false, onchange: (e) => pune({ dosar: e.target.value.trim() }) }), 'Câte un dosar pe noapte, cu data în nume. Gol înseamnă „Noaptea” din folderul de lucru.') : null,
      r('Briefing în fiecare dimineață', h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.brief.pornit, onchange: (e) => pune({ brief: { pornit: e.target.checked } }) })),
      r('Ora briefingului', timp(s.brief.ora, (v) => pune({ brief: { ora: v } }))),
      r('Localitatea pentru vreme', h('input', { type: 'text', value: s.brief.loc, placeholder: 'de exemplu Cluj-Napoca', disabled: !pePC, onchange: (e) => pune({ brief: { loc: e.target.value.trim() } }) }), 'Goală înseamnă fără vreme în briefing.'),
      r('Mailurile în briefing', h('input', { type: 'checkbox', className: 'comutator', role: 'switch', checked: s.brief.mailuri, disabled: !pePC, onchange: (e) => pune({ brief: { mailuri: e.target.checked } }) }), 'Doar dacă agentul Gmail e pornit. Doar citește.'),
      pePC ? null : nota('Orele, plafonul și dosarul se schimbă de pe calculator.'));
    return det;
  }

  function deseneaza() { if (!d) return; const sus = foaie.scrollTop; corp.replaceChildren(...[brief(), tura(), trecut(), jurnal(), setari()].filter(Boolean)); foaie.scrollTop = sus; }
  try { d = await leg.punte('stare'); deseneaza(); } catch (e) { corp.replaceChildren(nota(e.message)); }
}

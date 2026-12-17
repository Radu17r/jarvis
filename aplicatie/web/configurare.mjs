// Pașii de configurare. Apar singuri la prima pornire și se pot redeschide oricând. Există doar pe calculator.
import { restaurareLaInceput } from './copie-ui.mjs';
import { deseneaza } from './qr.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) if (k.startsWith('aria-')) e.setAttribute(k, v); else e[k] = v; e.append(...copii.filter((x) => x != null)); return e; };
const p = (text, className = '') => h('p', { textContent: text, className });
const buton = (text, onclick, plin) => h('button', { type: 'button', className: 'buton' + (plin ? ' plin' : ''), textContent: text, onclick });
const camp = (id, eticheta, props) => h('div', {}, h('label', { htmlFor: id, textContent: eticheta }), h('input', { id, autocomplete: 'off', spellcheck: false, ...props }));
const PASI = ['Tu', 'Inteligența', 'Folderul', 'Vocea', 'Telefonul'];

let c = null, pas = 0, cere = null, vorbeste = null, laInchidere = null, ceas = null, ales = null;
async function trimite(cale, date) {
  const r = await cere(cale, date), o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? 'Nu am reușit. Încearcă din nou.'); return o;
}
const conectat = (m) => c.motoare[m]?.instalat && (c.motoare[m].cont || c.motoare[m].cheie);

/** Construiește pasul: titlu, conținut, mesajul de eroare și butoanele de jos. `inainte` poate arunca o eroare cu mesaj. */
function foaie(titlu, continut, { inainte, textInainte = 'Continuă', faraInainte } = {}) {
  const gresit = h('p', { className: 'gresit', role: 'alert' });
  const urm = faraInainte ? null : buton(textInainte, async () => { urm.disabled = true; gresit.textContent = ''; try { await inainte?.(); if (pas < PASI.length - 1) arata(pas + 1); else await termina(); } catch (e) { gresit.textContent = e.message; } finally { urm.disabled = false; } }, true);
  const nav = h('nav', { 'aria-label': 'Pașii configurării' }, h('ol', {}, ...PASI.map((n, i) => { const b = h('button', { type: 'button', textContent: n, disabled: !c.gata && i > pas, onclick: () => arata(i) }); if (i === pas) b.setAttribute('aria-current', 'step'); return h('li', {}, b); })));
  const corp = h('section', { className: 'pas' }, h('h2', { id: 'panou-titlu', textContent: titlu }), ...continut, gresit,
    h('div', { className: 'subsol' }, c.gata ? buton('Închide', inchide) : pas ? buton('Înapoi', () => arata(pas - 1)) : null, urm));
  $('#panou').replaceChildren(h('div', { className: 'foaie' }, nav, corp)); $('#panou').hidden = false;
  (corp.querySelector('input') ?? urm)?.focus(); return { gresit, urm };
}

const ECRANE = [
  () => foaie('Bună! Eu sunt Jarvis.', [
    p('Îmi ceri ceva cu vocea sau în scris, iar eu caut, scriu, verific și lucrez pe acest calculator. Configurarea durează câteva minute.'),
    camp('c-nume', 'Cum îți spun? (poți lăsa gol)', { value: c.nume, maxLength: 40 }),
    c.gata ? null : restaurareLaInceput({ cere: trimite, laGata: () => location.reload() }), // vii de pe alt calculator: copia de siguranță pune totul la loc
  ], { inainte: async () => { c = await trimite('/api/config', { nume: $('#c-nume').value }); } }),

  () => {
    ales ??= c.motor ?? 'chatgpt'; const m = c.motoare[ales], gata = conectat(ales);
    const alegere = (id, titlu, text) => { const b = h('button', { type: 'button', onclick: () => { ales = id; arata(1); } }, h('b', { textContent: titlu }), h('span', { textContent: text })); b.setAttribute('aria-pressed', ales === id); return b; };
    const parte = [h('div', { className: 'alegeri' },
      alegere('chatgpt', 'ChatGPT', 'Cu contul tău ChatGPT, dacă are acces la Codex, sau cu o cheie OpenAI.'),
      alegere('claude', 'Claude', c.propriu ? 'Cu abonamentul tău și cheia API.' : 'Cu o cheie API Claude. Plătești doar cât folosești.'))];
    const st = {};
    if (!m.instalat) {
      const bara = h('progress', { max: 100, value: 0, hidden: true, 'aria-label': 'Descărcare' }), stare = p(`Se descarcă o singură dată, de la sursa oficială, și ocupă cam ${m.mb} MB.`, 'nota');
      const b = buton(`Descarcă ${m.nume}`, async () => {
        b.disabled = true; bara.hidden = false; st.gresit.textContent = ''; stare.textContent = 'Se descarcă. Poate dura câteva minute.';
        const cititor = (await cere('/api/motor/instaleaza', { motor: ales })).body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', bine = false;
        for (;;) { const { done, value } = await cititor.read(); if (done) break; rest += value; const l = rest.split('\n'); rest = l.pop(); for (const x of l) { const e = JSON.parse(x); if (e.tip === 'progres') bara.value = e.procent; if (e.tip === 'gata') bine = true; if (e.tip === 'eroare') st.gresit.textContent = e.mesaj; } }
        if (bine) { c = await (await fetch('/api/config')).json(); arata(1); } else { b.disabled = false; bara.hidden = true; if (!st.gresit.textContent) st.gresit.textContent = 'Descărcarea s-a întrerupt. Încearcă din nou.'; }
      }, true);
      parte.push(stare, bara, h('div', {}, b));
    } else if (gata) parte.push(p(m.cont ? `Contul ${m.nume} e conectat.` : `Cheia ${m.nume} e pusă și păstrată criptat pe acest calculator.`, 'bine'), m.cheie ? h('div', {}, buton('Șterge cheia', async () => { c = await trimite('/api/cheie', { motor: ales, sterge: true }); arata(1); })) : null);
    const cuCheie = (link, text) => [
      h('p', { className: 'nota' }, 'Creează o cheie pe ', h('a', { href: link, target: '_blank', rel: 'noopener', textContent: new URL(link).hostname }), ' și lipește-o aici. ' + text),
      h('form', { className: 'rand', onsubmit: async (e) => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; st.gresit.textContent = ''; try { c = await trimite('/api/cheie', { motor: ales, cheie: $('#c-cheie').value }); arata(1); } catch (x) { st.gresit.textContent = x.message; b.disabled = false; } } },
        camp('c-cheie', 'Cheia API', { type: 'password' }), h('button', { className: 'buton', textContent: 'Verifică' }))];
    if (m.instalat && !gata && ales === 'chatgpt') {
      const b = buton('Conectează contul ChatGPT', async () => { b.disabled = true; st.gresit.textContent = ''; b.textContent = 'Intră în cont în fereastra deschisă'; try { c = await trimite('/api/motor/conecteaza'); arata(1); } catch (x) { st.gresit.textContent = x.message; b.disabled = false; b.textContent = 'Conectează contul ChatGPT'; } }, true);
      parte.push(p('Se deschide pagina OpenAI. Parola o scrii doar acolo; Jarvis nu o vede.', 'nota'), h('div', {}, b), ...cuCheie('https://platform.openai.com/api-keys', 'Se plătește separat de abonament.'));
    }
    if (m.instalat && !gata && ales === 'claude') parte.push(...cuCheie('https://platform.claude.com/settings/keys', 'Cheia rămâne criptată pe acest calculator.'));
    if (ales === 'claude' && !c.propriu && m.instalat) parte.push(camp('c-plafon', 'Cât poate cheltui pe lună, cel mult (în dolari)', { type: 'number', min: 1, max: 1000, value: c.plafonLunar }));
    Object.assign(st, foaie('Cu ce inteligență lucrez?', parte, { inainte: async () => {
      if (!conectat(ales)) throw new Error(m.instalat ? `Conectează întâi ${m.nume}.` : `Descarcă întâi ${m.nume}.`);
      c = await trimite('/api/config', { motor: ales, ...($('#c-plafon') ? { plafonLunar: $('#c-plafon').value } : {}) });
    } }));
  },

  () => foaie('Unde am voie să lucrez?', [
    p('Aici pun documentele pe care le fac. În alte locuri doar citesc, iar înainte de orice modificare te întreb.'),
    h('div', { className: 'rand' }, camp('c-folder', 'Folderul de lucru', { value: c.folder }), buton('Alege', async () => { const { folder } = await trimite('/api/folder'); if (folder) $('#c-folder').value = folder; })),
    camp('c-site', 'Site-urile tale, dacă vrei să le verific (separate prin virgulă)', { value: c.siteuri.join(', '), placeholder: 'exemplu.ro' }),
  ], { inainte: async () => { c = await trimite('/api/config', { folder: $('#c-folder').value, siteuri: $('#c-site').value.split(/[,\s]+/) }); } }),

  () => {
    const rezultat = p('', 'bine'); rezultat.setAttribute('role', 'status');
    const asculta = () => {
      const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition; if (!Rec) { rezultat.textContent = 'Browserul acesta nu recunoaște vocea. Deschide Jarvis în Microsoft Edge.'; return; }
      const r = new Rec(); r.lang = 'ro-RO'; r.interimResults = true; rezultat.textContent = 'Te ascult. Spune ceva.';
      r.onresult = (e) => { rezultat.textContent = `Am auzit: „${[...e.results].map((x) => x[0].transcript).join(' ')}”`; };
      r.onerror = (e) => { rezultat.textContent = { 'not-allowed': 'Microfonul e blocat. Permite-l din bara de sus a ferestrei, apoi încearcă din nou.', 'no-speech': 'Nu am auzit nimic. Verifică microfonul ales în Windows.', 'audio-capture': 'Nu găsesc microfonul. Verifică dacă e pornit în Windows.', network: 'Recunoașterea vocii nu a putut porni. Verifică internetul.' }[e.error] ?? 'Nu a mers. Încearcă din nou.'; };
      r.start();
    };
    foaie('Mă auzi? Te aud?', [
      p('Prima dată, fereastra te întreabă dacă Jarvis poate folosi microfonul. Alege Permite. Recunoașterea vocii o face browserul, prin serviciul lui de pe internet.'),
      h('div', { className: 'rand' }, buton('Ascultă vocea lui Jarvis', () => vorbeste('Bună! Sunt Jarvis și abia aștept să lucrăm împreună.')), buton('Testează microfonul', asculta)), rezultat,
      p('Poți sări peste. Merge și doar în scris.', 'nota'),
    ]);
  },

  () => {
    const zona = h('div', { className: 'cod' }), lista = h('ul', { className: 'telefoane' });
    const arataLista = () => lista.replaceChildren(...(c.telefoane ?? []).map((t) => h('li', {}, h('span', { textContent: `${t.nume}${t.vazut ? ', folosit ' + new Date(t.vazut).toLocaleString('ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''}` }), buton('Deconectează', async () => { c = await trimite('/api/telefon/sterge', { id: t.id }); arataLista(); }))));
    const continut = c.telefoane === null ? [p('Versiunea asta nu include legătura cu telefonul.')] : [
      p('Telefonul vorbește cu acest calculator de oriunde, iar mesajele sunt criptate între ele. Calculatorul trebuie să fie pornit.'), zona, lista];
    const { gresit } = foaie('Jarvis pe telefon', continut, { textInainte: c.gata ? 'Gata' : 'Pornește Jarvis' });
    if (c.telefoane === null) return;
    const nou = buton('Arată codul pentru telefon', async () => {
      nou.disabled = true; gresit.textContent = '';
      try {
        const { link, expira } = await trimite('/api/telefon/nou'), qr = h('canvas', { role: 'img', 'aria-label': 'Cod QR pentru telefon' }), cate = c.telefoane.length; deseneaza(qr, link);
        zona.replaceChildren(qr, h('div', {}, h('ol', {}, h('li', { textContent: 'Scanează codul cu camera telefonului.' }), h('li', { textContent: 'Deschide linkul în Chrome (pe iPhone, în Safari).' }), h('li', { textContent: 'Apasă Instalează. Jarvis apare lângă celelalte aplicații.' })),
          p(`Codul merge o singură dată, până la ${new Date(expira).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}. Nu-l trimite nimănui.`, 'nota'), buton('Copiază linkul', (e) => navigator.clipboard.writeText(link).then(() => { e.target.textContent = 'Copiat'; }))));
        ceas = setInterval(async () => { try { c = await (await fetch('/api/config')).json(); } catch { return; } if (c.telefoane.length > cate) { clearInterval(ceas); zona.replaceChildren(p('Telefonul e conectat.', 'bine')); arataLista(); } else if (Date.now() > new Date(expira)) { clearInterval(ceas); arata(4); } }, 2000);
      } catch (e) { gresit.textContent = e.message; nou.disabled = false; }
    });
    zona.append(nou); arataLista();
  },
];

function arata(i) { clearInterval(ceas); pas = i; ECRANE[i](); }
async function termina() { if (!c.gata) c = await trimite('/api/config', { gata: true }); inchide(); }
function inchide() { clearInterval(ceas); ales = null; $('#panou').hidden = true; $('#panou').replaceChildren(); laInchidere(); }

export async function deschide(o) {
  ({ cere, vorbeste, laInchidere } = o); c = await (await fetch('/api/config')).json(); arata(c.gata && Number.isInteger(o.pas) && ECRANE[o.pas] ? o.pas : 0);
}

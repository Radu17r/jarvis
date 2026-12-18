// Pașii de configurare. Apar singuri la prima pornire și se pot redeschide oricând. Există doar pe calculator.
import { restaurareLaInceput } from './copie-ui.mjs';
import { limbaAscultare, loc, t as T } from './i18n.mjs';
import { deseneaza } from './qr.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, p = {}, ...copii) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(p)) if (k.startsWith('aria-')) e.setAttribute(k, v); else e[k] = v; e.append(...copii.filter((x) => x != null)); return e; };
const p = (text, className = '') => h('p', { textContent: text, className });
const buton = (text, onclick, plin) => h('button', { type: 'button', className: 'buton' + (plin ? ' plin' : ''), textContent: text, onclick });
const camp = (id, eticheta, props) => h('div', {}, h('label', { htmlFor: id, textContent: eticheta }), h('input', { id, autocomplete: 'off', spellcheck: false, ...props }));
const PASI = () => [T('c.pas.tu'), T('c.pas.motor'), T('c.pas.folder'), T('c.pas.voce'), T('c.pas.telefon')];

let c = null, pas = 0, cere = null, vorbeste = null, laInchidere = null, ceas = null, ales = null;
async function trimite(cale, date) {
  const r = await cere(cale, date), o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? T('gresit')); return o;
}
const conectat = (m) => c.motoare[m]?.instalat && (c.motoare[m].cont || c.motoare[m].cheie);

/** Construiește pasul: titlu, conținut, mesajul de eroare și butoanele de jos. `inainte` poate arunca o eroare cu mesaj. */
function foaie(titlu, continut, { inainte, textInainte = T('c.continua'), faraInainte } = {}) {
  const gresit = h('p', { className: 'gresit', role: 'alert' });
  const urm = faraInainte ? null : buton(textInainte, async () => { urm.disabled = true; gresit.textContent = ''; try { await inainte?.(); if (pas < ECRANE.length - 1) arata(pas + 1); else await termina(); } catch (e) { gresit.textContent = e.message; } finally { urm.disabled = false; } }, true);
  const nav = h('nav', { 'aria-label': T('c.pasi') }, h('ol', {}, ...PASI().map((n, i) => { const b = h('button', { type: 'button', textContent: n, disabled: !c.gata && i > pas, onclick: () => arata(i) }); if (i === pas) b.setAttribute('aria-current', 'step'); return h('li', {}, b); })));
  const corp = h('section', { className: 'pas' }, h('h2', { id: 'panou-titlu', textContent: titlu }), ...continut, gresit,
    h('div', { className: 'subsol' }, c.gata ? buton(T('s.inchide'), inchide) : pas ? buton(T('c.inapoi'), () => arata(pas - 1)) : null, urm));
  $('#panou').replaceChildren(h('div', { className: 'foaie' }, nav, corp)); $('#panou').hidden = false;
  // Esc închide doar după prima configurare (înainte, pașii trebuie parcurși).
  $('#panou').onkeydown = (e) => { if (e.key === 'Escape' && c?.gata) { e.preventDefault(); inchide(); } };
  (corp.querySelector('input') ?? urm)?.focus(); return { gresit, urm };
}

const ECRANE = [
  () => foaie(T('c.tu.titlu'), [
    p(T('c.tu.text')),
    camp('c-nume', T('c.tu.nume'), { value: c.nume, maxLength: 40 }),
    c.gata ? null : restaurareLaInceput({ cere: trimite, laGata: () => location.reload() }), // vii de pe alt calculator: copia de siguranță pune totul la loc
  ], { inainte: async () => { c = await trimite('/api/config', { nume: $('#c-nume').value }); } }),

  () => {
    ales ??= c.motor ?? 'chatgpt'; const m = c.motoare[ales], gata = conectat(ales);
    const alegere = (id, titlu, text) => { const b = h('button', { type: 'button', onclick: () => { ales = id; arata(1); } }, h('b', { textContent: titlu }), h('span', { textContent: text })); b.setAttribute('aria-pressed', ales === id); return b; };
    const parte = [h('div', { className: 'alegeri' },
      alegere('chatgpt', 'ChatGPT', T('c.motor.chatgpt')),
      alegere('claude', 'Claude', c.propriu ? T('c.motor.claude.propriu') : T('c.motor.claude')))];
    const st = {};
    if (!m.instalat) {
      const bara = h('progress', { max: 100, value: 0, hidden: true, 'aria-label': T('c.descarca.eticheta') }), stare = p(T('c.descarca.nota', m.mb), 'nota');
      const b = buton(T('c.descarca', m.nume), async () => {
        b.disabled = true; bara.hidden = false; st.gresit.textContent = ''; stare.textContent = T('c.descarca.merge');
        const cititor = (await cere('/api/motor/instaleaza', { motor: ales })).body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', bine = false;
        for (;;) { const { done, value } = await cititor.read(); if (done) break; rest += value; const l = rest.split('\n'); rest = l.pop(); for (const x of l) { const e = JSON.parse(x); if (e.tip === 'progres') bara.value = e.procent; if (e.tip === 'gata') bine = true; if (e.tip === 'eroare') st.gresit.textContent = e.mesaj; } }
        if (bine) { c = await (await fetch('/api/config')).json(); arata(1); } else { b.disabled = false; bara.hidden = true; if (!st.gresit.textContent) st.gresit.textContent = T('c.descarca.intrerupt'); }
      }, true);
      parte.push(stare, bara, h('div', {}, b));
    } else if (gata) parte.push(p(m.cont ? T('c.cont.conectat', m.nume) : T('c.cheie.pusa', m.nume), 'bine'), m.cheie ? h('div', {}, buton(T('c.cheie.sterge'), async () => { c = await trimite('/api/cheie', { motor: ales, sterge: true }); arata(1); })) : null);
    const [inainteDeLink, dupaLink] = T('c.cheie.creeaza').split('{0}');
    const cuCheie = (link, text) => [
      h('p', { className: 'nota' }, inainteDeLink, h('a', { href: link, target: '_blank', rel: 'noopener', textContent: new URL(link).hostname }), dupaLink + ' ' + text),
      h('form', { className: 'rand', onsubmit: async (e) => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; st.gresit.textContent = ''; try { c = await trimite('/api/cheie', { motor: ales, cheie: $('#c-cheie').value }); arata(1); } catch (x) { st.gresit.textContent = x.message; b.disabled = false; } } },
        camp('c-cheie', T('c.cheie.eticheta'), { type: 'password' }), h('button', { className: 'buton', textContent: T('c.verifica') }))];
    if (m.instalat && !gata && ales === 'chatgpt') {
      const b = buton(T('c.chatgpt.conecteaza'), async () => { b.disabled = true; st.gresit.textContent = ''; b.textContent = T('c.chatgpt.asteapta'); try { c = await trimite('/api/motor/conecteaza'); arata(1); } catch (x) { st.gresit.textContent = x.message; b.disabled = false; b.textContent = T('c.chatgpt.conecteaza'); } }, true);
      parte.push(p(T('c.chatgpt.nota'), 'nota'), h('div', {}, b), ...cuCheie('https://platform.openai.com/api-keys', T('c.cheie.openai')));
    }
    if (m.instalat && !gata && ales === 'claude') parte.push(...cuCheie('https://platform.claude.com/settings/keys', T('c.cheie.claude')));
    // Un om nou poate sări peste descărcarea mare (~330 MB): Jarvis pornește cu răspunsurile locale, iar motorul îl descarcă mai târziu, din Setări (QA UX).
    if (!gata && !m.instalat) parte.push(h('p', { className: 'nota' }, h('button', { type: 'button', className: 'legatura', textContent: T('c.motor.mai.tarziu'), onclick: () => arata(pas + 1) })));
    if (ales === 'claude' && !c.propriu && m.instalat) parte.push(camp('c-plafon', T('c.plafon'), { type: 'number', min: 1, max: 1000, value: c.plafonLunar }));
    Object.assign(st, foaie(T('c.motor.titlu'), parte, { inainte: async () => {
      if (!conectat(ales)) throw new Error(m.instalat ? T('c.motor.conecteaza', m.nume) : T('c.motor.descarca', m.nume));
      c = await trimite('/api/config', { motor: ales, ...($('#c-plafon') ? { plafonLunar: $('#c-plafon').value } : {}) });
    } }));
  },

  () => foaie(T('c.folder.titlu'), [
    p(T('c.folder.text')),
    h('div', { className: 'rand' }, camp('c-folder', T('c.folder.eticheta'), { value: c.folder }), buton(T('c.alege'), async () => { const { folder } = await trimite('/api/folder'); if (folder) $('#c-folder').value = folder; })),
    camp('c-site', T('c.site'), { value: c.siteuri.join(', '), placeholder: T('c.site.exemplu') }),
  ], { inainte: async () => { c = await trimite('/api/config', { folder: $('#c-folder').value, siteuri: $('#c-site').value.split(/[,\s]+/) }); } }),

  () => {
    const rezultat = p('', 'bine'); rezultat.setAttribute('role', 'status');
    const asculta = () => {
      const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition; if (!Rec) { rezultat.textContent = T('c.voce.fararec'); return; }
      const r = new Rec(); r.lang = limbaAscultare(); r.interimResults = true; rezultat.textContent = T('c.voce.ascult');
      r.onresult = (e) => { rezultat.textContent = T('c.voce.auzit', [...e.results].map((x) => x[0].transcript).join(' ')); };
      r.onerror = (e) => { rezultat.textContent = { 'not-allowed': T('c.voce.e.blocat'), 'no-speech': T('c.voce.e.nimic'), 'audio-capture': T('mic.lipsa'), network: T('c.voce.e.retea') }[e.error] ?? T('c.voce.e.alta'); };
      r.start();
    };
    foaie(T('c.voce.titlu'), [
      p(T('c.voce.text')),
      h('div', { className: 'rand' }, buton(T('c.voce.asculta'), () => vorbeste(T('c.voce.salut'))), buton(T('c.voce.test'), asculta)), rezultat,
      p(T('c.voce.sari'), 'nota'),
    ]);
  },

  () => {
    const zona = h('div', { className: 'cod' }), lista = h('ul', { className: 'telefoane' });
    const arataLista = () => lista.replaceChildren(...(c.telefoane ?? []).map((tel) => h('li', {}, h('span', { textContent: tel.nume + (tel.vazut ? ', ' + T('s.telefoane.folosit', new Date(tel.vazut).toLocaleString(loc(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) : '') }), buton(T('s.telefoane.scoate'), async () => { c = await trimite('/api/telefon/sterge', { id: tel.id }); arataLista(); }))));
    const continut = c.telefoane === null ? [p(T('s.telefoane.fara'))] : [
      p(T('c.tel.text')), zona, lista];
    const { gresit } = foaie(T('c.tel.titlu'), continut, { textInainte: c.gata ? T('c.gata') : T('c.porneste') });
    if (c.telefoane === null) return;
    const nou = buton(T('c.tel.cod'), async () => {
      nou.disabled = true; gresit.textContent = '';
      try {
        const { link, expira } = await trimite('/api/telefon/nou'), qr = h('canvas', { role: 'img', 'aria-label': T('c.tel.qr') }), cate = c.telefoane.length; deseneaza(qr, link);
        zona.replaceChildren(qr, h('div', {}, h('ol', {}, h('li', { textContent: T('c.tel.pas1') }), h('li', { textContent: T('c.tel.pas2') }), h('li', { textContent: T('c.tel.pas3') })),
          p(T('c.tel.expira', new Date(expira).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })), 'nota'), buton(T('c.tel.copiaza'), (e) => navigator.clipboard.writeText(link).then(() => { e.target.textContent = T('c.tel.copiat'); }))));
        ceas = setInterval(async () => { try { c = await (await fetch('/api/config')).json(); } catch { return; }
          // M6: legătura nouă se confirmă aici, după codul scurt arătat și pe telefon.
          const nouT = (c.telefoaneDeConfirmat ?? [])[0];
          if (nouT && !zona.querySelector('.confirma-cod')) { const raspunde = async (da) => { try { c = await trimite('/api/telefon/confirma', { id: nouT.id, da }); } catch (e) { gresit.textContent = e.message; } };
            zona.replaceChildren(h('div', { className: 'confirma-cod' }, p(T('c.tel.confirma', nouT.cod)), buton(T('c.tel.da'), () => raspunde(true)), buton(T('c.tel.nu'), async () => { await raspunde(false); clearInterval(ceas); arata(4); }))); return; }
          if (c.telefoane.length > cate) { clearInterval(ceas); zona.replaceChildren(p(T('c.tel.conectat'), 'bine')); arataLista(); } else if (Date.now() > new Date(expira)) { clearInterval(ceas); arata(4); } }, 2000);
      } catch (e) { gresit.textContent = e.message; nou.disabled = false; }
    });
    zona.append(nou); arataLista();
  },
];

function arata(i) { clearInterval(ceas); pas = i; ECRANE[i](); }
async function termina() { if (!c.gata) c = await trimite('/api/config', { gata: true }); inchide(); }
function inchide() { clearInterval(ceas); ales = null; $('#panou').onkeydown = null; $('#panou').hidden = true; $('#panou').replaceChildren(); laInchidere(); }

export async function deschide(o) {
  ({ cere, vorbeste, laInchidere } = o); c = await (await fetch('/api/config')).json(); arata(c.gata && Number.isInteger(o.pas) && ECRANE[o.pas] ? o.pas : 0);
}

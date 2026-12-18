// Modul HUD: Jarvis pe tot ecranul unui al doilea monitor. Sfera cu inelul stării, ceasul, vremea, planul, lucrările în curs, agenții, notificările și acordurile care așteaptă.
// Doar desenează ce socotește hud-nucleu.mjs din conversația comună; nu ascultă și nu vorbește.
import { dinServer, loc, t, tn } from './i18n.mjs';
import { aplicaAspect, cere, local, traieste } from './legatura-mica.mjs';
import { aplica, ceas, dinHud, dinSesiune, grafMic, partePlan, randVreme, randuriPlan, stareNoua, vedere } from './hud-nucleu.mjs';
import { scena } from './scena.mjs';

const $ = (s) => document.querySelector(s);
const h = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
const S = stareNoua(); let hud = null, semn = '';
scena.loc = $('#loc'); // sfera se așază din nou la fiecare cadru: blocurile din jur își schimbă mărimea odată cu lucrările

/* ---------- Ceasul ---------- */
function bate() { const c = ceas(new Date(), loc()), o = $('#hud-ora'); if (o.dataset.ora !== c.ora + c.secunde) { o.dataset.ora = c.ora + c.secunde; o.replaceChildren(c.ora, h('span', '', c.secunde)); } if ($('#hud-data').textContent !== c.data) $('#hud-data').textContent = c.data; }

/* ---------- Desenul ---------- */
function rand(r) {
  const li = h('li', 'hud-rand'); li.dataset.stare = r.stare;
  const linie = h('div', 'hud-linie' + (r.stare === 'ruleaza' && r.progres == null ? ' curge' : '')), plin = h('i'); if (r.progres != null) plin.style.width = Math.round(r.progres * 100) + '%'; linie.append(plin);
  li.append(h('span', 'hud-fel', r.eticheta), h('span', 'hud-cat', r.cat), h('p', 'hud-titlu', r.titlu), h('p', 'hud-detalii', r.detalii), linie); return li;
}
function cardAcord(q) {
  const d = h('div', 'acord'), da = h('button', 'da', t('acord.da')), nu = h('button', '', t('acord.nu')); d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', t('acord.eticheta'));
  const raspund = (v) => { da.disabled = nu.disabled = true; cere('/api/acord', { id: q.id, da: v }).catch(() => { da.disabled = nu.disabled = false; }); };
  da.onclick = () => raspund(true); nu.onclick = () => raspund(false);
  d.append(h('div', '', dinServer(q.titlu)), da, nu, h('pre', '', String(q.detalii ?? '').slice(0, 600) + (String(q.detalii ?? '').length > 600 ? `\n… (+${String(q.detalii).length - 600})` : ''))); return d;
}
function graful(g) {
  const cutie = $('#hud-graf'), L = cutie.clientWidth || 300, H = cutie.clientHeight || 200, px = (p) => [p.x / 100 * L, p.y / 70 * H], [mx, my] = px(g.miez), piese = [];
  for (const n of g.noduri) {
    const [x, y] = px(n), fir = h('div', 'hud-fir'); fir.dataset.st = n.stare;
    Object.assign(fir.style, { left: mx + 'px', top: my + 'px', width: Math.hypot(x - mx, y - my) + 'px', transform: `rotate(${Math.atan2(y - my, x - mx)}rad)` });
    const nod = h('div', 'hud-nod'); nod.dataset.st = n.stare; Object.assign(nod.style, { left: x + 'px', top: y + 'px' }); nod.append(h('i'), h('span', '', n.nume)); piese.push(fir, nod);
  }
  const miez = h('div', 'hud-nod miez'); Object.assign(miez.style, { left: mx + 'px', top: my + 'px' }); miez.append(h('i'));
  cutie.replaceChildren(...piese, miez);
  $('#hud-agenti').textContent = [t('i.hud.agenti.activi', g.porniti, g.toti), tn(g.cereriAzi, 'i.hud.azi')].join(' · ');
}
function deseneaza() {
  const v = vedere(S), ora = (la) => new Date(la).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  scena.st = v.st; scena.inel = v.inel; document.body.dataset.st = v.st; if (v.inel) document.body.dataset.inel = v.inel; else delete document.body.dataset.inel;
  $('#hud-stare').textContent = v.textStare;
  // Restul se rescrie doar când s-a schimbat ceva, ca barele care curg să nu o ia de la capăt la fiecare secundă.
  const nou = JSON.stringify([v.randuri, v.inPlus, v.acorduri.map((q) => q.id), v.notificari, v.ultim, v.agentActiv, hud?.credit, hud?.vreme, hud?.noapte, hud?.agenti, loc()]);
  if (nou === semn) return; semn = nou;
  $('#hud-lucrari').replaceChildren(...(v.randuri.length ? v.randuri.map(rand) : [h('li', 'hud-gol', t('i.hud.lucrari.gol'))]));
  const n = hud?.noapte; $('#hud-noapte').textContent = n?.ruleaza ? t('i.hud.noapte.ruleaza') : n?.inCoada ? tn(n.inCoada, 'i.hud.noapte') : '';
  $('#hud-notificari').replaceChildren(...(v.notificari.length ? v.notificari.map((a) => { const li = h('li'); li.append(h('time', '', ora(a.la)), a.text); return li; }) : [h('li', 'hud-gol', t('i.hud.notificari.gol'))]));
  $('#hud-acorduri').replaceChildren(...v.acorduri.slice(0, 2).map(cardAcord));
  const u = $('#hud-ultim'); u.className = 'hud-ultim' + (v.ultim?.eroare ? ' alarma' : ''); u.replaceChildren(...(v.ultim && !v.acorduri.length ? [h('b', '', t('i.hud.ultim')), v.ultim.text] : []));
  if (hud) {
    const parte = partePlan(hud.credit), masura = h('div', 'hud-masura'), plin = h('i'); if (parte != null) { plin.style.width = Math.round(parte * 100) + '%'; masura.append(plin); }
    $('#hud-plan').replaceChildren(...randuriPlan(hud.credit).map((x) => h('p', '', x)), ...(parte != null ? [masura] : []), ...(S.online ? [] : [h('p', 'alarma', t('i.hud.offline'))]));
    $('#hud-vreme').textContent = randVreme(hud.vreme);
    if (hud.agenti) graful(grafMic(hud.agenti, v.agentActiv));
  }
}

/* ---------- Datele ---------- */
async function improspateaza() {
  try { hud = await local('/api/hud'); dinHud(S, hud); aplicaAspect(hud.setari, scena); } catch { /* serverul e oprit: rămâne ce era, iar inelul arată lipsa legăturii */ }
  deseneaza();
}
let ceasImprospatare = null;
const cuRabdare = () => { clearTimeout(ceasImprospatare); ceasImprospatare = setTimeout(improspateaza, 1200); }; // după un răspuns se schimbă și creditul, și cifrele agenților

// Fereastra spune unde a ajuns, ca monitorul pe care o muți să fie cel ținut minte.
// Doar o mutare făcută după deschidere se ține minte: locul de la început e cel ales deja din Setări.
let pozitie = null;
function spuneLocul() { const p = `${screenX},${screenY}`; if (document.hidden || p === pozitie) return; const prima = pozitie === null; pozitie = p; if (!prima) cere('/api/interfata/hud/loc', { x: screenX, y: screenY }).catch(() => {}); }

$('#hud-inchide').onclick = () => window.close();
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
addEventListener('resize', () => { semn = ''; deseneaza(); });
bate(); setInterval(bate, 1000); setInterval(deseneaza, 15_000); setInterval(improspateaza, 60_000); setInterval(spuneLocul, 5000); setTimeout(spuneLocul, 1500);
await improspateaza();
traieste({
  refa: (s) => { dinSesiune(S, s); improspateaza(); },
  aplica: (e) => { if (e.tip === 'setari') { if (hud) hud.setari = e.setari; aplicaAspect(e.setari, scena); semn = ''; bate(); } if (aplica(S, e)) deseneaza(); if (['gata', 'eroare', 'agent-comutat', 'retea', 'anunt'].includes(e.tip)) cuRabdare(); if (e.tip === 'eroare') setTimeout(deseneaza, 4100); },
  laLegatura: (vie) => { S.legat = vie; deseneaza(); },
});

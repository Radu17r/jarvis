// Testul de fum al paginii: deschide fiecare vedere (Acasă, Echipa, pagina fiecărui agent, catalogul, Activitate, Setări, Raport, căutarea)
// la 1280 px și la 412 px, într-un Edge sau Chrome fără fereastră, și cade la: erori în consolă, „[object”, „undefined”/„null” ca text,
// pagină mai lată decât ecranul sau „Se încarcă…” rămas pe loc.
//
// Cum se rulează (pe un server de probă, niciodată pe cel adevărat):
//   1. pornește un server cu date de probă: JARVIS_DATE=<dosar gol> USERPROFILE=<dosar gol> JARVIS_FARA_CEASURI=1 PORT=4795 node server.mjs
//   2. node test/fum-ui.mjs http://127.0.0.1:4795 <dosarul JARVIS_DATE al probei>   (de acolo ia cheia paginii, acces.json)
// Nu face parte din `test-*.mjs` (are nevoie de un browser și de un server pornit), deci nu intră în verificarea de la construire.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ADRESA = process.argv[2] ?? 'http://127.0.0.1:4795', DATE = process.argv[3];
const { citesteCheia } = await import('../acces-local.mjs'), CHEIE = DATE ? citesteCheia(DATE) : null;
if (!CHEIE) { console.log('Lipsește dosarul de date al probei (al doilea argument): fără cheie pagina nu se deschide.'); process.exit(2); }
const BROWSER = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!BROWSER) { console.log('Nu am găsit Edge sau Chrome: sar peste.'); process.exit(0); }
const PROFIL = mkdtempSync(join(tmpdir(), 'jarvis-fum-')), PORT = 9300 + Math.floor(Math.random() * 500);
const b = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFIL}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const asteapta = (ms) => new Promise((r) => setTimeout(r, ms));
let tinta = null; for (let i = 0; i < 60 && !tinta; i++) { await asteapta(250); try { tinta = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page'); } catch {} }
if (!tinta) { b.kill(); throw new Error('browserul nu a pornit'); }
const ws = new WebSocket(tinta.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nr = 0; const asteptari = new Map(), erori = [];
ws.addEventListener('message', (m) => {
  const x = JSON.parse(m.data);
  if (x.id && asteptari.has(x.id)) { asteptari.get(x.id)(x); asteptari.delete(x.id); }
  if (x.method === 'Runtime.exceptionThrown') erori.push(x.params.exceptionDetails.exception?.description ?? x.params.exceptionDetails.text);
  if (x.method === 'Runtime.consoleAPICalled' && x.params.type === 'error') erori.push(x.params.args.map((a) => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise((r) => { const id = ++nr; asteptari.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eroare'); return r.result?.result?.value; };
await cdp('Runtime.enable'); await cdp('Page.enable');

// Ce se verifică pe fiecare vedere.
const VERIFICA = `(() => {
  const vizibil = (e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed';
  const texte = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; if (n.parentElement && vizibil(n.parentElement) && !n.parentElement.closest('script,style')) texte.push(n.textContent); }
  const tot = texte.join(' ');
  const rele = [];
  if (/\\[object/.test(tot)) rele.push('[object');
  { const r = texte.find((x) => /^\\s*(undefined|null|NaN)\\s*$/.test(x) || /\\b(undefined|NaN)\\b/.test(x)); if (r !== undefined) rele.push('undefined/null/NaN în text: „' + r.trim().slice(0, 80) + '”'); }
  if (document.documentElement.scrollWidth > innerWidth + 2) rele.push('mai lată decât ecranul: ' + document.documentElement.scrollWidth + ' > ' + innerWidth);
  for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (vizibil(e) && r.width > 0 && r.right > innerWidth + 2 && getComputedStyle(e).overflowWrap !== 'x' && getComputedStyle(e).position !== 'fixed' && !e.closest('[style*="overflow"], .ec-corp, #discutie, .set-nav, .md-file, .sugestii, dialog')) { rele.push('iese din ecran: ' + (e.id || e.className || e.tagName)); break; } }
  const mici = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), summary')].filter((e) => vizibil(e) && !e.closest('#scena, .set-nav, .md-file') && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40 && e.getBoundingClientRect().width < 40).map((e) => e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20));
  return { rele, incarca: /Se încarcă…/.test(tot), mici: mici.slice(0, 5) };
})()`;

const rezultate = []; let picate = 0;
async function verifica(nume) {
  for (let i = 0; i < 12; i++) { const r = await ev(VERIFICA); if (!r.incarca || i === 11) { const probleme = [...r.rele, ...(r.incarca ? ['„Se încarcă…” rămas pe loc'] : []), ...erori.splice(0)]; rezultate.push([nume, probleme, r.mici]); if (probleme.length) picate++; return; } await asteapta(400); }
}
const click = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('lipsește ' + ${JSON.stringify(sel)}); e.click(); return true; })()`);
const inchideFoaia = () => ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);

for (const [latime, inaltime] of [[1280, 860], [412, 900]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: latime, height: inaltime, deviceScaleFactor: 1, mobile: latime < 600 });
  await cdp('Page.navigate', { url: `${ADRESA}/intra?k=${CHEIE}&spre=/` }); await asteapta(1800);
  await ev(`localStorage.setItem('jarvis-tur-vazut', '1')`); await cdp('Page.reload'); await asteapta(1800); erori.splice(0);
  const L = `@${latime}`;
  await verifica('Acasă ' + L);
  await click('#b-cauta'); await asteapta(200); await ev(`(() => { const i = document.querySelector('.cauta-camp'); i.value = 'schimb vocea'; i.dispatchEvent(new Event('input')); })()`); await asteapta(500); await verifica('Caută „schimb vocea” ' + L);
  const gasit = await ev(`document.querySelector('.cauta-r b')?.textContent ?? ''`); if (!gasit) { rezultate.push(['Caută ' + L, ['niciun rezultat'], []]); picate++; } await inchideFoaia();
  await click('[data-nav="agenti"]'); await asteapta(900); await verifica('Echipa ' + L);
  const agenti = await ev(`[...document.querySelectorAll('.ec-card:not(.ec-nou)')].length`);
  for (let i = 0; i < agenti; i++) {
    await ev(`document.querySelectorAll('.ec-card:not(.ec-nou)')[${i}]?.click()`); await asteapta(500);
    const nume = await ev(`document.querySelector('#ec-titlu')?.textContent ?? '?'`); await verifica('Echipa › ' + nume + ' ' + L);
    // Paginile lui (foile), câte una.
    const pagini = await ev(`document.querySelectorAll('.ec-functie').length`);
    for (let j = 0; j < pagini; j++) { await ev(`document.querySelectorAll('.ec-functie')[${j}].click()`); await asteapta(900); const pn = await ev(`document.querySelector('#sertar-titlu')?.textContent ?? '?'`); await verifica('  pagina ' + nume + ' › ' + pn + ' ' + L); await inchideFoaia(); await asteapta(150); }
    // Sub-agenții: un nivel mai jos și înapoi.
    const sub = await ev(`[...document.querySelectorAll('.ec-corp h3')].some((h) => h.nextElementSibling?.classList.contains('ec-grila') && h.nextElementSibling.querySelector('.ec-card:not(.ec-functie)'))`);
    if (sub) { await ev(`document.querySelector('.ec-grila .ec-card:not(.ec-functie)')?.click()`); await asteapta(400); await verifica('  sub-agent ' + (await ev(`document.querySelector('#ec-titlu')?.textContent`)) + ' ' + L); await click('.ec-inapoi'); await asteapta(300); }
    await click('[data-nav="agenti"]'); await asteapta(400);
    if (await ev(`!!document.querySelector('.ec-inapoi')`)) { await click('.ec-inapoi'); await asteapta(300); }
  }
  await click('.ec-nou'); await asteapta(900); await verifica('Catalogul ' + L);
  await click('[data-nav="activitate"]'); await asteapta(1200); await verifica('Activitate ' + L);
  await click('[data-nav="setari"]'); await asteapta(1500); await verifica('Setări ' + L);
  await click('[data-nav=""]'); await asteapta(400); await verifica('Înapoi Acasă ' + L);
}
ws.close(); b.kill(); await asteapta(400); try { rmSync(PROFIL, { recursive: true, force: true }); } catch {}
for (const [n, p, mici] of rezultate) console.log((p.length ? '  PICAT ' : '  ok    ') + n + (p.length ? '\n        ' + p.join('\n        ') : '') + (mici.length ? '\n        (ținte mai mici de 40 px: ' + mici.join(', ') + ')' : ''));
console.log(`\n${rezultate.length - picate} din ${rezultate.length} vederi curate.`); if (picate) process.exitCode = 1;

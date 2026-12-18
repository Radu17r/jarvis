// Pagina Agenți, partea de pe calculator: costul de azi, lucrările, memoria doar la proprietar, pornit/oprit și routerul care sare agenții opriți.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PRIETEN = !!process.env.GRAF_PRIETEN, D = PRIETEN ? process.env.JARVIS_DATE : mkdtempSync(join(tmpdir(), 'jarvis-graf-'));
if (!PRIETEN) {
  process.env.JARVIS_DATE = D; process.env.JARVIS_MEMORII_AGENTI = join(D, 'memorii');
  const agenti = [{ id: 'vreme', nume: 'Vreme', val: 1, chei: ['vreme', 'vant'] }, { id: 'posta', nume: 'Poștă', val: 1, chei: ['mail'] }, { id: 'altul', nume: 'Altul', val: 2, chei: ['altul'] }];
  writeFileSync(join(D, 'config.json'), JSON.stringify({ motor: 'claude', gata: true, folder: join(D, 'lucru'), personal: { agenti } }));
  const acum = Date.now(), r = (ore, agent, cost, alt = {}) => JSON.stringify({ id: 'i' + ore, la: new Date(acum - ore * 3600_000).toISOString(), cerere: 'cererea de acum ' + ore + ' ore', raspuns: 'răspuns ' + ore, model: 'Haiku 5.5', agent, cost, ...alt });
  writeFileSync(join(D, 'istoric.jsonl'), [r(50, 'vreme', 0.5), r(49, null, 0.25), r(0.03, 'vreme', 0.01), r(0.02, 'vreme', 0.02, { eroare: true }), r(0.01, null, 0.004)].join('\n') + '\n');
  mkdirSync(join(D, 'memorii', 'jarvis-vreme'), { recursive: true }); writeFileSync(join(D, 'memorii', 'jarvis-vreme', 'MEMORY.md'), 'Vrea vântul în noduri.');
}
const { grafAgenti, detaliiAgent, comutaAgent } = await import('../graf.mjs');
if (PRIETEN) { // rulat ca alt proces, pe o configurare fără `personal`
  mkdirSync(join(process.env.JARVIS_MEMORII_AGENTI, 'jarvis-vreme'), { recursive: true }); writeFileSync(join(process.env.JARVIS_MEMORII_AGENTI, 'jarvis-vreme', 'MEMORY.md'), 'SECRET');
  console.log(JSON.stringify({ memorii: grafAgenti().memorii, agenti: grafAgenti().agenti.map((a) => a.id), memorie: detaliiAgent('vreme').memorie, main: detaliiAgent('').memorie })); process.exit(0);
}
const { agentiActivi } = await import('../agenti.mjs'), { ruteaza } = await import('../web/router.mjs'), S = await import('../sesiune.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);

test('graful: costul și cererile de azi pe fiecare agent, ultima lucrare, cei neconectați marcați', async () => {
  const g = grafAgenti(), v = g.agenti.find((a) => a.id === 'vreme');
  assert.equal(g.tip, 'agenti'); assert.equal(g.memorii, true); assert.deepEqual(g.agenti.filter((a) => a.fel === 'agent').map((a) => [a.id, a.val, a.oprit]), [['vreme', 1, false], ['posta', 1, false], ['altul', 2, false]]); // plus funcțiile angajate și grupele, testate în test-echipa.mjs
  assert.equal(v.costAzi, 0.03); assert.equal(v.cereriAzi, 2); assert.equal(v.ultima.eroare, true); // cele de acum două zile nu intră la azi
  assert.equal(g.main.costAzi, 0.004); assert.equal(g.main.cereriAzi, 1); assert.equal(g.agenti.find((a) => a.id === 'posta').ultima, null);
});
test('detaliile: lucrările cele mai noi întâi și memoria agentului, doar citită', async () => {
  const d = detaliiAgent('vreme'); assert.equal(d.lucrari.length, 3); assert.equal(d.lucrari[0].eroare, true); assert.ok(d.lucrari[2].cerere.includes('50')); assert.equal(d.memorie, 'Vrea vântul în noduri.');
  assert.equal(detaliiAgent('posta').memorie, ''); assert.equal(detaliiAgent('').nume, 'Jarvis'); assert.equal(detaliiAgent('').lucrari.length, 2);
  for (const rau of ['nimeni', '../vreme', 'vreme/..']) assert.throws(() => detaliiAgent(rau), /Nu cunosc/);
});
test('pe un calculator fără configurare proprie memoria agenților nu se citește deloc', async () => {
  const d2 = mkdtempSync(join(tmpdir(), 'jarvis-graf2-')); writeFileSync(join(d2, 'config.json'), JSON.stringify({ motor: 'chatgpt', gata: true, folder: join(d2, 'lucru') }));
  try { const r = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, GRAF_PRIETEN: '1', JARVIS_DATE: d2, JARVIS_MEMORII_AGENTI: join(d2, 'memorii') }, encoding: 'utf8' }));
    assert.equal(r.memorii, false); assert.equal(r.memorie, null); assert.equal(r.main, null); assert.ok(r.agenti.includes('vreme')); } finally { rmSync(d2, { recursive: true, force: true }); }
});
test('oprit: rămâne în configurare, routerul nu îi mai dă cereri, iar repornit le primește din nou', async () => {
  const cere = () => ruteaza('cum e vremea mâine', { agenti: agentiActivi() }).agent;
  assert.equal(cere(), 'vreme'); assert.deepEqual(comutaAgent('vreme', false), { id: 'vreme', oprit: true });
  assert.deepEqual(JSON.parse(readFileSync(join(D, 'config.json'), 'utf8')).agentiOpriti, ['vreme']); assert.equal(cere(), null); assert.equal(grafAgenti().agenti.find((a) => a.id === 'vreme').oprit, true);
  assert.deepEqual(comutaAgent('vreme', true), { id: 'vreme', oprit: false }); assert.equal(cere(), 'vreme');
  assert.throws(() => comutaAgent('altul', false), /nu e conectat/); assert.throws(() => comutaAgent('nimeni', false), /Nu cunosc/);
});
test('comutarea de pe un ecran ajunge la toate', async () => {
  const { epoca, n } = S.sesiune(), l = [], c = new AbortController(), u = S.urmareste({ epoca, de: n }, (x) => { l.push(...x.lista); c.abort(); }, { semnal: c.signal });
  assert.deepEqual(S.puneAgent('posta', false), { tip: 'agent-comutat', agent: 'posta', oprit: true }); await u;
  assert.deepEqual(l.map(({ tip, agent, oprit }) => ({ tip, agent, oprit })), [{ tip: 'agent-comutat', agent: 'posta', oprit: true }]); S.puneAgent('posta', true);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

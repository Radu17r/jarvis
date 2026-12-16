// Conversația comună: ordine, reluare după o pană, dubluri, istoric. Folosește doar răspunsurile fără model (ceasul).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-sesiune-')); process.env.JARVIS_DATE = D;
writeFileSync(join(D, 'istoric.jsonl'), [...Array(30)].map((_, i) => JSON.stringify({ la: new Date(1.79e12 + i * 6e4).toISOString(), cerere: 'veche ' + i, raspuns: i === 29 ? 'x'.repeat(9000) : 'da ' + i, model: 'Haiku 5.5' })).join('\n') + '\n{"linie": stricata\n');
const S = await import('../sesiune.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);
/** Adună evenimentele până la condiție. */
async function urmaresc(loc, gata, ms = 8000) {
  const l = [], c = new AbortController(), ceas = setTimeout(() => c.abort(), ms);
  await S.urmareste(loc, (x) => { l.push(...(x.reincarca ? [x] : x.lista)); if (gata(l)) c.abort(); }, { semnal: c.signal }); clearTimeout(ceas); return l;
}
const sfarsit = (id) => (l) => l.some((e) => e.id === id && (e.tip === 'gata' || e.tip === 'eroare')), loc = () => { const { epoca, n } = S.sesiune(); return { epoca, de: n }; };

test('istoricul: ultimele 20, în ordine, scurtate, cu pagina mai veche', async () => {
  const s = S.sesiune(); assert.equal(s.istoric.length, 20); assert.equal(s.istoric[0].cerere, 'veche 10'); assert.equal(s.istoric.at(-1).nr, 29); assert.ok(s.istoric.at(-1).raspuns.length < 6100);
  const v = S.istoric(s.istoric[0].nr); assert.equal(v.length, 10); assert.equal(v[0].nr, 0); assert.deepEqual(S.istoric(0), []);
});
test('o cerere ajunge la toate ecranele, în ordine, cu numere crescătoare', async () => {
  const l0 = loc(), id = 'cerere-000001', doi = [urmaresc(l0, sfarsit(id)), urmaresc(l0, sfarsit(id))];
  assert.deepEqual(S.trimite({ id, text: ' cât e ceasul ' }, 'telefon'), { tip: 'primit', id });
  const [a, b] = await Promise.all(doi); assert.deepEqual(a, b); assert.equal(a[0].tip, 'cerere'); assert.equal(a[0].text, 'cât e ceasul'); assert.equal(a[0].deLa, 'telefon'); assert.equal(a.at(-1).tip, 'gata');
  assert.deepEqual(a.map((e) => e.n), a.map((_, i) => l0.de + 1 + i));
  const u = S.sesiune(); assert.equal(u.istoric.at(-1).id, id); assert.equal(u.lucrari.length, 0);
});
test('aceeași cerere trimisă de două ori pornește o singură dată', async () => {
  const l0 = loc(), id = 'cerere-000002'; S.trimite({ id, text: 'cât e ceasul' }, 'telefon'); S.trimite({ id, text: 'cât e ceasul' }, 'telefon');
  await urmaresc(l0, sfarsit(id)); S.trimite({ id, text: 'cât e ceasul' }, 'telefon');
  const t = await urmaresc(l0, () => false, 600); assert.equal(t.filter((e) => e.tip === 'cerere').length, 1);
  assert.equal(readFileSync(join(D, 'istoric.jsonl'), 'utf8').split('\n').filter((x) => x.includes(id)).length, 1);
});
test('reluare de la mijloc: primește exact ce a pierdut', async () => {
  const l0 = loc(), id = 'cerere-000003'; S.trimite({ id, text: 'ce dată e azi' }, 'calculator'); const tot = await urmaresc(l0, sfarsit(id));
  const rest = await urmaresc({ epoca: l0.epoca, de: tot[0].n }, sfarsit(id)); assert.deepEqual(rest, tot.slice(1));
});
test('după repornirea calculatorului sau cu un loc imposibil, ecranul e trimis să reîncarce', async () => {
  for (const l of [{ epoca: 'alta', de: 0 }, { epoca: loc().epoca, de: 1e9 }, { epoca: loc().epoca, de: 'x' }]) assert.deepEqual(await urmaresc(l, () => true, 500), [{ tip: 'lot', reincarca: true }]);
});
test('cereri goale sau uriașe sunt refuzate limpede', async () => { for (const text of ['', '   ', undefined, 5, 'a'.repeat(100_001)]) assert.throws(() => S.trimite({ text }, 'telefon'), /text/); });
test('pagina veche de telefon primește răspunsul pe aceeași legătură', async () => {
  const l = []; await S.mesajVechi({ text: 'cât e ceasul', autonom: false }, (e) => l.push(e)); assert.equal(l.at(-1).tip, 'gata'); assert.ok(l.every((e) => e.tip !== 'cerere' && e.n === undefined));
});
test('accesul ales pe un ecran apare pe toate și rămâne după repornire', async () => {
  const l0 = loc(), u = urmaresc(l0, (l) => l.length > 0); S.puneAutonom(true); assert.deepEqual((await u).map(({ tip, v }) => ({ tip, v })), [{ tip: 'autonom', v: true }]);
  assert.equal(S.sesiune().autonom, true); assert.equal(JSON.parse(readFileSync(join(D, 'config.json'), 'utf8')).autonom, true); S.puneAutonom('da'); assert.equal(S.sesiune().autonom, false);
});
test('un acord necunoscut nu face nimic', async () => { assert.equal(S.acord('inexistent', true), false); });

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

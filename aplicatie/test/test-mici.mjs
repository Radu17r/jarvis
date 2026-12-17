// Funcțiile mici: inelul sferei, sunetele, panoul de costuri, „nu deranja”, copia de siguranță, fișierele trase în chat. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-mici-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web'), sursa = (f) => readFileSync(join(WEB, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Inelul sferei ---------- */
const { alegeInel } = await import('../web/inel.mjs');
test('inelul: acordul are întâietate, eroarea ține câteva secunde, apoi lipsa internetului', () => {
  const acum = 1_000_000;
  assert.equal(alegeInel({ acum }), '');
  assert.equal(alegeInel({ offline: true, acum }), 'offline');
  assert.equal(alegeInel({ offline: true, eroarePana: acum + 10, acum }), 'eroare');
  assert.equal(alegeInel({ offline: true, eroarePana: acum - 1, acum }), 'offline', 'eroarea veche nu mai contează');
  assert.equal(alegeInel({ acord: true, offline: true, eroarePana: acum + 10, acum }), 'acord');
});
test('inelul: fiecare stare are culoare, mișcare proprie și varianta pentru tema luminoasă; mișcarea redusă e respectată', () => {
  const s = sursa('scena.mjs'), tinte = s.match(/const TINTE = \{([^}]*)\}/)[1];
  for (const st of ['repaus', 'ascult', 'gandesc', 'vorbesc', 'acord', 'eroare', 'offline']) assert.match(tinte, new RegExp(`\\b${st}: \\[`), st);
  const culori = [...tinte.matchAll(/: \[(\w+),/g)].map((m) => m[1]); for (const c of new Set(culori)) assert.match(s, new RegExp(`\\[${c}, \\[\\d+, \\d+, \\d+\\]\\]`), 'cerneala pentru ' + c);
  for (const st of ['acord', 'eroare', 'offline', 'gandesc']) assert.match(s, new RegExp(`st === '${st}'`), 'desen propriu pentru ' + st);
  assert.match(s, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/); assert.match(s, /linistit \? \.75/); assert.match(s, /gandesc' && !linistit/);
  assert.match(sursa('app.mjs'), /mici\.porneste\(\{ scena/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

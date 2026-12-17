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

/* ---------- Sunetele și setările lor ---------- */
const { NOTE, DURATA_MAX, suna } = await import('../web/sunete.mjs');
const { TEXTE } = await import('../web/i18n.mjs');
const { TEXTE_MICI } = await import('../web/texte-mici.mjs');
const { IMPLICITE, setari, puneSetari, verificaSetari } = await import('../setari.mjs');
test('sunetele: patru, scurte (sub o jumătate de secundă), încete, făcute pe loc, fără fișiere', () => {
  assert.deepEqual(Object.keys(NOTE).sort(), ['acord', 'eroare', 'gata', 'trezire']);
  assert.ok(DURATA_MAX <= 0.5, 'cel mai lung: ' + DURATA_MAX);
  for (const l of Object.values(NOTE)) for (const [f, , , forma, tarie] of l) { assert.ok(f >= 200 && f <= 2000); assert.ok(['sine', 'triangle'].includes(forma)); assert.ok(tarie <= 1); }
  assert.equal(suna('gata', 0.5), false, 'fără Web Audio (aici, în Node) tace, fără eroare'); assert.equal(suna('nimic'), false);
  assert.doesNotMatch(sursa('sunete.mjs'), /\.(mp3|wav|ogg)\b|fetch\(/, 'niciun fișier de sunet descărcat');
});
test('sunetele: pornite implicit, volumul 0–100%, se pot schimba și de pe telefon; valorile greșite sunt refuzate', () => {
  assert.deepEqual(IMPLICITE.sunete, { pornit: true, volum: 0.5 }); assert.equal(setari().sunete.pornit, true);
  assert.equal(puneSetari({ sunete: { volum: 0.3 } }).sunete.volum, 0.3); assert.equal(setari().sunete.pornit, true, 'restul rămâne');
  assert.equal(verificaSetari({ sunete: { pornit: false } }, { dePe: 'telefon' }).sunete.pornit, false);
  for (const rau of [{ sunete: { volum: 2 } }, { sunete: { volum: 'tare' } }, { sunete: { pornit: 'da' } }, { sunete: { altceva: 1 } }, { sunete: 3 }]) assert.throws(() => puneSetari(rau), Error, JSON.stringify(rau));
});
test('textele funcțiilor mici: aceleași chei în română și engleză, niciuna goală, toate folosite, și ajung în tabelul paginii', () => {
  const ro = Object.keys(TEXTE_MICI.ro).sort(); assert.deepEqual(Object.keys(TEXTE_MICI.en).sort(), ro);
  for (const k of ro) { assert.ok(k.startsWith('m.') && TEXTE_MICI.ro[k].trim() && TEXTE_MICI.en[k].trim(), k); assert.deepEqual((TEXTE_MICI.en[k].match(/\{\d\}/g) ?? []).sort(), (TEXTE_MICI.ro[k].match(/\{\d\}/g) ?? []).sort(), k); assert.equal(TEXTE.ro[k], TEXTE_MICI.ro[k]); }
  const surse = ['mici.mjs', 'setari-mici.mjs', 'inel.mjs', 'panou-costuri.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs'].map((f) => { try { return sursa(f); } catch { return ''; } }).join('\n');
  const folosite = new Set([...surse.matchAll(/'(m\.[\w.]+[\w])'/g)].map((m) => m[1]));
  assert.deepEqual(ro.filter((k) => !folosite.has(k) && !ro.some((x) => x !== k && false)), [], 'chei nefolosite');
  assert.deepEqual([...folosite].filter((k) => !(k in TEXTE_MICI.ro)), [], 'chei lipsă');
});
test('Setări › Notificări: rândurile pentru sunete apar sub notificări', async () => {
  const { PARTI_MICI } = await import('../web/setari-mici.mjs'), randuri = [];
  const u = { h: (...a) => a, rand: (titlu) => (randuri.push(titlu), titlu), comutator: () => null, glisor: () => null, buton: () => null, pune: () => {} };
  PARTI_MICI.notificari(setari(), u); assert.ok(randuri.includes(TEXTE.ro['m.sunete']) && randuri.includes(TEXTE.ro['m.sunete.volum']));
  assert.match(sursa('setari.mjs'), /\.\.\.PARTI_MICI\.notificari\(s, u\)/); assert.match(sursa('app.mjs'), /mici\.trezit\(\)/); assert.match(sursa('app.mjs'), /mici\.eveniment\(e\)/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

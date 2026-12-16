// Cuvântul de trezire: detectorul din pagină, rulat aici pe trei înregistrări făcute cu vocea sintetică din Windows (test/sunete).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), T = join(AICI, '..', 'web', 'trezire');
const ort = await import('../web/trezire/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = readFileSync(join(T, 'ort-wasm-simd-threaded.wasm'));
const { creeazaDetector, BUCATA } = await import('../web/trezire-nucleu.mjs');
const m = (f) => readFileSync(join(T, f)), modele = () => ({ mel: m('melspectrogram.onnx'), emb: m('embedding_model.onnx'), cuvant: m('hey_jarvis_v0.1.onnx') });
function sunet(nume) { const b = readFileSync(join(AICI, 'sunete', nume + '.wav')), i = b.indexOf('data') + 8, n = (b.length - i) >> 1, a = new Float32Array(n); for (let k = 0; k < n; k++) a[k] = b.readInt16LE(i + 2 * k) / 32768; return a; }
async function asculta(esantioane) { const d = await creeazaDetector(ort, modele()); let max = 0; for (let i = 0; i + BUCATA <= esantioane.length; i += BUCATA) max = Math.max(max, await d.asculta(esantioane.subarray(i, i + BUCATA))); return { max, ...d.masura() }; }
const cuLiniste = (a) => { const t = new Float32Array(16000 + a.length + 16000); t.set(a, 16000); return t; };

const teste = [], test = (n, f) => teste.push([n, f]);
test('„hey Jarvis” trezește', async () => { const r = await asculta(cuLiniste(sunet('hey-jarvis'))); assert.ok(r.max > 0.8, 'scor ' + r.max); });
test('și doar „Jarvis”, la început de propoziție', async () => { const r = await asculta(cuLiniste(sunet('jarvis'))); assert.ok(r.max > 0.5, 'scor ' + r.max); });
test('altă propoziție nu trezește', async () => { const r = await asculta(cuLiniste(sunet('altceva'))); assert.ok(r.max < 0.2, 'scor ' + r.max); });
test('zgomotul nu trezește, iar calculul unei bucăți de 80 ms rămâne mic', async () => {
  let s = 12345; const zar = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); // același zgomot la fiecare rulare
  const z = new Float32Array(16000 * 6); for (let i = 0; i < z.length; i++) z[i] = (zar() - 0.5) * 0.3;
  const r = await asculta(z); assert.ok(r.max < 0.5, 'scor ' + r.max); assert.ok(r.lucrate > 60); assert.ok(r.msPeBucata < 80, r.msPeBucata + ' ms'); console.log(`        zgomot: scor ${r.max.toFixed(3)}, ${r.msPeBucata.toFixed(1)} ms pe bucată`);
});
test('în liniște nu calculează nimic', async () => { const r = await asculta(new Float32Array(16000 * 6)); assert.equal(r.max, 0); assert.equal(r.lucrate, 0); });

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

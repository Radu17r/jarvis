// Firul în care rulează detectorul de trezire, ca pagina să nu sacadeze. Primește bucăți de sunet, anunță când aude „hey Jarvis”.
import * as ort from './trezire/ort.wasm.min.mjs';
import { creeazaDetector } from './trezire-nucleu.mjs';

const PAUZA = 2000; let PRAG = 0.5; // scorul de la care e socotit chemat (se schimbă din Setări, la sensibilitate); după o trezire tace două secunde
ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = new URL('./trezire/', import.meta.url).href; // totul din fișierele aplicației
const ia = async (f) => { const r = await fetch(new URL('./trezire/' + f, import.meta.url)); if (!r.ok) throw new Error('lipsește ' + f); return new Uint8Array(await r.arrayBuffer()); };
let detector = null, coada = 0, ultima = 0, bucati = 0;
const gata = (async () => {
  const [mel, emb, cuvant] = await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx'].map(ia));
  detector = await creeazaDetector(ort, { mel, emb, cuvant }); postMessage({ tip: 'gata' });
})().catch((e) => postMessage({ tip: 'eroare', mesaj: String(e?.message ?? e) }));

let rand = Promise.resolve();
onmessage = (e) => {
  if (e.data?.tip === 'prag') { const v = Number(e.data.v); if (v >= 0.1 && v <= 0.9) PRAG = v; return; }
  if (!(e.data instanceof Float32Array) || e.data.length !== 1280 || coada > 12) return; // rămas în urmă: mai bine sare decât să adune întârziere
  coada++;
  rand = rand.then(async () => {
    await gata; if (!detector) return;
    const scor = await detector.asculta(e.data), acum = Date.now();
    if (scor >= PRAG && acum - ultima > PAUZA) { ultima = acum; postMessage({ tip: 'trezit', scor }); }
    if (++bucati % 125 === 0) postMessage({ tip: 'masura', ...detector.masura() }); // la fiecare 10 secunde
  }).catch(() => {}).finally(() => { coada--; });
};

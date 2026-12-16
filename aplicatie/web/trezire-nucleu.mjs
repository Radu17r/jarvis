// Detectorul „hey Jarvis” (openWakeWord, model pre-antrenat): trei rețele mici rulate pe loc, fără internet.
// Primește sunet la 16 kHz în bucăți de 80 ms și dă, pentru fiecare, un scor între 0 și 1. Același cod rulează în pagină și în teste.
export const RATA = 16000, BUCATA = 1280;
const CONTEXT = 480, CADRE = 76, FERESTRE = 16, LINISTE = 0.003, TINE = 25, INAPOI = 3;

/** `ort` e onnxruntime-web; `modele` are octeții celor trei fișiere: mel, emb, cuvant. */
export async function creeazaDetector(ort, modele) {
  const [mel, emb, cuv] = await Promise.all([modele.mel, modele.emb, modele.cuvant].map((b) => ort.InferenceSession.create(b, { executionProviders: ['wasm'] })));
  const T = (date, forma) => new ort.Tensor('float32', date, forma), prima = async (s, t) => Object.values(await s.run({ [s.inputNames[0]]: t }))[0];
  const brut = new Float32Array(CONTEXT + BUCATA), spectru = new Float32Array(CADRE * 32).fill(1), urme = new Float32Array(FERESTRE * 96), sarite = [];
  let linistite = TINE, bucati = 0, ms = 0, lucrate = 0;

  async function lucreaza(bucata) {
    // Spectrul bucății noi, cu puțin din cea dinainte, ca ferestrele să se lege.
    brut.copyWithin(0, BUCATA); for (let i = 0; i < BUCATA; i++) brut[CONTEXT + i] = bucata[i] * 32767;
    const s = (await prima(mel, T(brut.slice(), [1, brut.length]))).data, n = s.length;
    spectru.copyWithin(0, n); for (let i = 0; i < n; i++) spectru[spectru.length - n + i] = s[i] / 10 + 2;
    const u = (await prima(emb, T(spectru.slice(), [1, CADRE, 32, 1]))).data;
    urme.copyWithin(0, 96); urme.set(u.subarray(0, 96), urme.length - 96);
    return (await prima(cuv, T(urme.slice(), [1, FERESTRE, 96]))).data[0];
  }

  return {
    /** O bucată de exact 1280 de eșantioane, între -1 și 1. În liniște nu calculează nimic: de acolo vine consumul mic. */
    async asculta(bucata) {
      let p = 0; for (let i = 0; i < BUCATA; i++) p += bucata[i] * bucata[i];
      linistite = Math.sqrt(p / BUCATA) < LINISTE ? linistite + 1 : 0;
      if (linistite > TINE) { sarite.push(bucata.slice()); if (sarite.length > INAPOI) sarite.shift(); return 0; }
      const t0 = performance.now(); let scor = 0;
      // Primele bucăți de după liniște se dau și ele, ca începutul cuvântului să nu se piardă.
      for (const b of sarite.splice(0)) await lucreaza(b);
      scor = await lucreaza(bucata); ms += performance.now() - t0; lucrate++;
      return ++bucati < 5 ? 0 : scor;
    },
    /** Cât a costat: milisecunde de calcul pe bucata de 80 ms și câte bucăți au fost calculate. */
    masura() { const r = { msPeBucata: lucrate ? ms / lucrate : 0, lucrate }; ms = 0; lucrate = 0; return r; },
  };
}

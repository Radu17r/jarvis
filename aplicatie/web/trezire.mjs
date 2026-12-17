// Cuvântul de trezire, pe PC: microfonul e ascultat pe loc, fără internet, până se aude „hey Jarvis” (merge și doar „Jarvis”).
// Model pre-antrenat openWakeWord, rulat cu onnxruntime-web din folderul trezire/. Nimic din sunet nu pleacă de pe calculator.
export async function porneste(flux, laTrezire) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    if (ctx.sampleRate !== 16000) throw new Error('browserul nu poate asculta la 16 kHz');
    await ctx.audioWorklet.addModule('trezire-sunet.mjs');
    const w = new Worker('trezire-lucrator.mjs', { type: 'module' });
    try { await new Promise((ok, nu) => { w.onmessage = (e) => (e.data.tip === 'gata' ? ok() : e.data.tip === 'eroare' ? nu(new Error(e.data.mesaj)) : 0); w.onerror = (e) => nu(new Error(e.message || 'detectorul nu a pornit')); }); } catch (e) { w.terminate(); throw e; }
    let masura = null;
    w.onmessage = (e) => { if (e.data.tip === 'trezit') laTrezire(e.data.scor); else if (e.data.tip === 'masura') masura = e.data; };
    const sursa = ctx.createMediaStreamSource(flux), nod = new AudioWorkletNode(ctx, 'jarvis-bucati'), mut = ctx.createGain(); mut.gain.value = 0;
    nod.port.onmessage = (e) => w.postMessage(e.data, [e.data.buffer]);
    sursa.connect(nod).connect(mut).connect(ctx.destination); // legat la ieșire, dar mut: altfel browserul nu îl rulează
    return { prag(v) { w.postMessage({ tip: 'prag', v }); }, opreste() { nod.port.onmessage = null; sursa.disconnect(); nod.disconnect(); w.terminate(); ctx.close().catch(() => {}); }, masura: () => masura };
  } catch (e) { ctx.close().catch(() => {}); throw e; }
}

// Sunetele scurte ale lui Jarvis: trezire, gata, acord, eroare. Nu sunt fișiere: se fac pe loc, din câteva note (Web Audio), deci nu au licență străină și nu ocupă nimic.
// Fiecare sună sub o jumătate de secundă și încet; volumul și pornirea vin din Setări › Notificări.

/** Notele fiecărui sunet: [frecvență Hz, început s, durată s, formă, tărie 0–1]. Exportate pentru teste. */
export const NOTE = {
  trezire: [[659.25, 0, 0.11, 'sine', 0.8], [880, 0.09, 0.16, 'sine', 0.8]], // două note care urcă: „da?”
  gata: [[880, 0, 0.32, 'sine', 0.6], [1318.5, 0, 0.26, 'sine', 0.18]], // un clopoțel scurt
  acord: [[987.77, 0, 0.12, 'triangle', 0.7], [987.77, 0.17, 0.16, 'triangle', 0.7]], // două atingeri egale: „uită-te aici”
  eroare: [[329.63, 0, 0.13, 'triangle', 0.8], [246.94, 0.12, 0.2, 'triangle', 0.8]], // două note care coboară
};
export const DURATA_MAX = Math.max(...Object.values(NOTE).flatMap((l) => l.map(([, de, cat]) => de + cat)));

let ctx = null;
/** Cântă un sunet. `volum` 0–1. Fără Web Audio sau înainte de primul gest al omului, browserul poate să nu-l lase: atunci tace. */
export function suna(fel, volum = 0.5) {
  const note = NOTE[fel]; if (!note || !(volum > 0)) return false;
  try {
    ctx ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t0 = ctx.currentTime + 0.01, iesire = ctx.createGain(); iesire.gain.value = 0.22 * volum; iesire.connect(ctx.destination);
    for (const [f, de, cat, forma, tarie] of note) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = forma; o.frequency.value = f;
      // Intrare de 8 ms și stingere lină: fără pocnituri.
      g.gain.setValueAtTime(0, t0 + de); g.gain.linearRampToValueAtTime(tarie, t0 + de + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + de + cat);
      o.connect(g).connect(iesire); o.start(t0 + de); o.stop(t0 + de + cat + 0.02);
    }
    return true;
  } catch { return false; }
}

// Vocea lui Jarvis în pagină: sunetul vine de la calculator (voce.mjs), frază cu frază, și se redă aici.
// Prima frază pleacă singură, ca primul sunet să vină repede; următoarele se cer cât se aude cea dinainte.
// „Efect Jarvis” e un tratament ușor, opțional: puțină claritate și o cameră mică. Fără voce de robot.
import { t as T } from './i18n.mjs';

/** Taie textul în fraze de rostit. Prima rămâne scurtă; celelalte se lipesc până la ~`tinta` caractere. */
export function imparte(text, tinta = 180) {
  const brut = String(text ?? '').replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*["”')\]]*\s*/g) ?? [];
  const lungi = brut.map((x) => x.trim()).filter(Boolean).flatMap((p) => {
    if (p.length <= tinta * 1.6) return [p];
    // O frază foarte lungă se rupe la virgule sau, la nevoie, la spații.
    const r = []; let acum = '';
    for (const b of p.split(/(?<=[,;:])\s+/).flatMap((x) => (x.length > tinta * 1.6 ? x.match(new RegExp(`.{1,${tinta}}(\\s|$)`, 'g')) ?? [x] : [x]))) { if (acum && (acum + ' ' + b).length > tinta) { r.push(acum.trim()); acum = b; } else acum = acum ? acum + ' ' + b : b; }
    if (acum.trim()) r.push(acum.trim()); return r;
  });
  const r = [];
  for (const [i, p] of lungi.entries()) { if (i > 1 && (r.at(-1) + ' ' + p).length <= tinta) r[r.length - 1] += ' ' + p; else r.push(p); }
  return r;
}

/**
 * Prima frază întreagă dintr-un răspuns care încă se scrie: de la 20 de caractere în sus, încheiată cu punct, semnul întrebării sau al exclamării și urmată de spațiu
 * (ca „3.5” sau o frază abia începută să nu fie luate drept sfârșit). Null cât nu există una.
 */
export function primaFraza(text) { return String(text ?? '').replace(/\s+/g, ' ').trimStart().match(/^(.{20,}?[.!?…]["”')\]]*)\s/)?.[1] ?? null; }

/** Ecoul scurt al unei camere mici, făcut pe loc: zgomot care se stinge în ~0,22 s. */
function camera(ctx) {
  const n = Math.floor(ctx.sampleRate * 0.22), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let s = 12345 + c * 777; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648 - 1) * (1 - i / n) ** 3; } }
  return b;
}

/**
 * @param {{adu: (o: {text: string, limba?: string, nume?: string}) => Promise<{audio: ArrayBuffer|Uint8Array, voce?: string, motor?: string, ms?: number, cache?: boolean}>, laPuls?: Function, efect?: () => boolean}} o
 */
export function creeazaVoceJarvis({ adu, laPuls = () => {}, efect = () => false }) {
  let ctx = null, lant = null, rostire = 0, sursa = null, gataAcum = null, ceasPuls = 0;
  function pregateste() {
    ctx ??= new AudioContext();
    if (!lant) {
      // Calea simplă și calea cu efect stau amândouă legate; se alege una la fiecare frază.
      const simplu = ctx.createGain(), intrare = ctx.createGain(), jos = ctx.createBiquadFilter(), prezenta = ctx.createBiquadFilter(), aer = ctx.createBiquadFilter(), comp = ctx.createDynamicsCompressor(), ud = ctx.createGain(), conv = ctx.createConvolver(), an = ctx.createAnalyser();
      jos.type = 'highpass'; jos.frequency.value = 95; prezenta.type = 'peaking'; prezenta.frequency.value = 2800; prezenta.Q.value = 0.9; prezenta.gain.value = 2.5; aer.type = 'highshelf'; aer.frequency.value = 7500; aer.gain.value = 1.5;
      comp.threshold.value = -20; comp.ratio.value = 2.2; comp.attack.value = 0.008; comp.release.value = 0.18; conv.buffer = camera(ctx); ud.gain.value = 0.11; an.fftSize = 512;
      intrare.connect(jos).connect(prezenta).connect(aer).connect(comp).connect(an); comp.connect(conv).connect(ud).connect(an);
      simplu.connect(an); an.connect(ctx.destination);
      lant = { simplu, intrare, an, b: new Uint8Array(an.fftSize) };
    }
  }
  const octeti = (a) => (a instanceof ArrayBuffer ? a : a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));

  function taci() {
    rostire++; clearInterval(ceasPuls); ceasPuls = 0;
    const s = sursa, g = gataAcum; sursa = null; gataAcum = null; if (s) { try { s.onended = null; s.stop(); } catch {} } g?.();
  }

  /**
   * Rostește textul. Se încheie când s-a spus tot sau la `taci()`.
   * Aruncă dacă sunetul nu poate fi adus sau redat; eroarea are `rest` = ce a rămas nespus, ca altă voce să poată continua.
   * `laStart()` e chemat la primul sunet; `laMasura({ms, voce, motor, cache})` spune cât a durat până la el.
   * `maiVine`: promisiunea restului de text, pentru un răspuns care încă se scrie. Prima frază se aude pe loc, iar restul urmează cu aceeași voce când sosește.
   * Dacă rostirea cade înainte să fi sosit restul, eroarea are `asteapta` = true: cine o prinde îl adaugă singur.
   */
  async function spune(text, { limba, nume, laStart = () => {}, laMasura = () => {}, maiVine = null } = {}) {
    taci(); const eu = rostire, fraze = imparte(text), t0 = performance.now(); if (!fraze.length) return;
    const esec = (e, i) => Object.assign(e instanceof Error ? e : new Error(String(e)), { rest: fraze.slice(i).join(' '), asteapta: !sosit });
    let sosit = !maiVine, asteptat = null;
    try { pregateste(); if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]); } catch (e) { throw esec(e, 0); }
    if (ctx.state !== 'running') throw esec(new Error(T('vj.blocat')), 0);
    const cere = (i) => adu({ text: fraze[i], limba, nume }).then(async (r) => ({ ...r, tampon: await ctx.decodeAudioData(octeti(r.audio)) }));
    let urmatoarea = cere(0);
    for (let i = 0; i < fraze.length; i++) {
      let r; try { r = await urmatoarea; } catch (e) { if (eu !== rostire) return; throw esec(e, i); }
      if (eu !== rostire) return;
      // Aceeași voce pe toată rostirea: dacă prima frază a ieșit cu o rezervă, celelalte o cer direct pe aceea.
      if (i === 0) nume ??= r.voce || undefined;
      if (i + 1 < fraze.length) { urmatoarea = cere(i + 1); urmatoarea.catch(() => {}); }
      // Ultima frază știută: restul răspunsului se așteaptă cât se aude ea, iar fraza lui următoare se cere de îndată ce sosește.
      else if (!sosit) asteptat ??= Promise.resolve(maiVine).then((rest) => { sosit = true; if (eu !== rostire) return; fraze.push(...imparte(rest)); if (i + 1 < fraze.length) { urmatoarea = cere(i + 1); urmatoarea.catch(() => {}); } }, () => { sosit = true; });
      await new Promise((gata) => {
        const s = ctx.createBufferSource(); s.buffer = r.tampon; s.connect(efect() ? lant.intrare : lant.simplu); sursa = s; gataAcum = gata;
        s.onended = () => { if (sursa === s) { sursa = null; gataAcum = null; } gata(); };
        s.start();
        if (i === 0) { laMasura({ ms: Math.round(performance.now() - t0), voce: r.voce, motor: r.motor, cache: r.cache === true }); laStart(); }
        if (!ceasPuls) ceasPuls = setInterval(() => { lant.an.getByteTimeDomainData(lant.b); let m = 0; for (const v of lant.b) m = Math.max(m, Math.abs(v - 128)); if (m > 14) laPuls(m / 128); }, 90);
      });
      if (eu !== rostire) return;
      if (i + 1 >= fraze.length && asteptat) { const a = asteptat; asteptat = null; await a; if (eu !== rostire) return; }
    }
    clearInterval(ceasPuls); ceasPuls = 0;
  }

  return { spune, taci, get vorbeste() { return !!sursa; } };
}

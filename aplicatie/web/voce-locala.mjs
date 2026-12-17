// Vocea fără internet, pe calculator: microfonul se înregistrează până la tăcere și merge la serverul local de recunoaștere,
// iar răspunsul e rostit de serverul local de voce. Totul trece prin serverul Jarvis de pe acest calculator; nimic nu pleacă în internet.
import { t as T } from './i18n.mjs';

const PRAG = 0.018, pauza = (ms) => new Promise((r) => setTimeout(r, ms));

export function creeazaVoceLocala({ laNivel = () => {}, laPuls = () => {} } = {}) {
  let inregistrare = null, sunet = null;

  /** Înregistrează din `flux` până când vorbitorul tace. Întoarce sunetul sau null dacă nu s-a auzit nimic. `opreste()` o încheie mai devreme. */
  function inregistreaza(flux, { tacere = 1300, faraVoce = 7000, maxim = 30_000 } = {}) {
    if (inregistrare) return inregistrare.gata;
    const tip = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '';
    const rec = new MediaRecorder(flux, tip ? { mimeType: tip } : {}), bucati = [], ctx = new AudioContext(), an = ctx.createAnalyser(), b = new Float32Array(1024); an.fftSize = 1024;
    ctx.createMediaStreamSource(flux).connect(an);
    let vorbit = false, ultimaVoce = 0, renuntat = false; const inceput = performance.now();
    rec.ondataavailable = (e) => { if (e.data.size) bucati.push(e.data); };
    const gata = new Promise((ok) => {
      rec.onstop = () => { clearInterval(ceas); ctx.close().catch(() => {}); inregistrare = null; laNivel(0); ok(!renuntat && vorbit && bucati.length ? new Blob(bucati, { type: rec.mimeType || 'audio/webm' }) : null); };
      const ceas = setInterval(() => {
        an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; const nivel = Math.sqrt(s / b.length), acum = performance.now();
        laNivel(Math.min(1, nivel * 6));
        if (nivel > PRAG) { vorbit = true; ultimaVoce = acum; }
        if ((vorbit && acum - ultimaVoce > tacere) || (!vorbit && acum - inceput > faraVoce) || acum - inceput > maxim) { if (rec.state !== 'inactive') rec.stop(); }
      }, 60);
    });
    rec.start(250);
    inregistrare = { gata, opreste: () => { if (rec.state !== 'inactive') rec.stop(); }, renunta: () => { renuntat = true; if (rec.state !== 'inactive') rec.stop(); } };
    return gata;
  }

  async function transcrie(blob) {
    const r = await fetch('/api/voce/stt', { method: 'POST', headers: { 'content-type': blob.type || 'application/octet-stream', 'x-jarvis': '1' }, body: blob });
    const o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? T('vl.stt')); return String(o.text ?? '').trim();
  }

  /** Rostește textul cu vocea locală. Se termină când s-a spus tot sau la `taci()`. */
  async function spune(text, { viteza = 1, laStart = () => {} } = {}) {
    taci();
    const r = await fetch('/api/voce/tts', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify({ text }) });
    if (!r.ok) throw new Error(T('vl.tts'));
    const adresa = URL.createObjectURL(await r.blob()), a = new Audio(adresa); a.playbackRate = Math.min(1.6, Math.max(0.6, viteza)); a.preservesPitch = true;
    const eu = sunet = { a, gata: null };
    await new Promise((gata) => {
      eu.gata = gata; const puls = setInterval(() => laPuls(), 170);
      const sfarsit = () => { clearInterval(puls); URL.revokeObjectURL(adresa); if (sunet === eu) sunet = null; gata(); };
      a.onplay = () => laStart(); a.onended = a.onerror = a.onpause = sfarsit;
      a.play().catch(sfarsit);
    });
    await pauza(60);
  }
  function taci() { const s = sunet; sunet = null; if (s) { s.a.pause(); s.gata?.(); } }

  return { inregistreaza, transcrie, spune, taci, opresteInregistrarea: () => inregistrare?.opreste(), renunta: () => inregistrare?.renunta(), get inregistreaza_acum() { return !!inregistrare; } };
}

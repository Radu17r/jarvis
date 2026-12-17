// Întreruperea: cât vorbește Jarvis, dacă începi să vorbești sau îi spui pe nume, tace pe loc și te ascultă.
// Microfonul e cel cu anularea ecoului pornită (getUserMedia), deci vocea lui Jarvis din boxe ajunge aici mult slăbită.
// Ce mai rămâne din ea se măsoară în primele clipe ale fiecărei rostiri și devine pragul peste care trebuie să treacă vocea ta.
// Partea de sus e doar logică (aceeași în pagină și în teste); partea de jos citește microfonul.

/**
 * Mașina de stări: 'repaus' → incepe() → 'vorbeste' → (voce susținută sau nume) → 'intrerupt'.
 * `pragMinim`: nivelul sub care nu e voce; `factor`: de câte ori peste ecoul rămas; `tine`: cât trebuie să dureze vocea (ms);
 * `gol`: pauza care anulează un început (ms); `protectie`: la începutul rostirii doar se măsoară ecoul (ms).
 */
export function creeazaIntrerupere({ pragMinim = 0.02, factor = 3, tine = 260, gol = 140, protectie = 350 } = {}) {
  let stare = 'repaus', inceput = 0, ecou = 0, deLa = 0, ultima = 0, peste = 0, toate = 0, nivelAcum = 0;
  const prag = () => Math.max(pragMinim, ecou * factor);
  return {
    get stare() { return stare; },
    get prag() { return prag(); },
    /** Jarvis începe să vorbească la momentul `t` (ms). */
    incepe(t) { stare = 'vorbeste'; inceput = t; ecou = 0; deLa = 0; peste = toate = 0; nivelAcum = 0; },
    /** Jarvis a terminat singur sau a fost oprit din altă parte. */
    opreste() { stare = 'repaus'; },
    /** Un nivel al microfonului (RMS, 0–1) la momentul `t`. Întoarce 'voce' în clipa în care trebuie întrerupt, altfel null. */
    esantion(nivel, t) {
      if (stare !== 'vorbeste') return null; nivelAcum = nivel;
      // La început se aude doar ecoul propriei voci: cel mai mare nivel de acum devine reper.
      if (t - inceput < protectie) { ecou = Math.max(ecou, nivel); return null; }
      const p = prag();
      if (nivel > p) {
        if (!deLa) { deLa = t; peste = toate = 0; }
        peste++; toate++; ultima = t;
        // Un ecou tare și continuu (boxe fără anulare) ridică încet reperul, ca să nu se întrerupă singur la nesfârșit.
        ecou += (nivel / factor - ecou) * 0.004;
        if (t - deLa >= tine && peste / toate >= 0.7) { stare = 'intrerupt'; return 'voce'; }
      } else {
        ecou += (nivel - ecou) * 0.03;
        if (deLa) { toate++; if (t - ultima > gol) deLa = 0; }
      }
      return null;
    },
    /** Detectorul de nume a auzit „Jarvis”. Contează doar dacă microfonul aude ceva peste ecou (altfel s-a auzit pe el însuși). */
    trezire(t) {
      if (stare !== 'vorbeste') return null;
      if (t - inceput < protectie || nivelAcum <= Math.max(pragMinim * 0.6, ecou * 1.4)) return null;
      stare = 'intrerupt'; return 'nume';
    },
  };
}

const curat = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
/** După o întrerupere: textul e doar o comandă de oprire („stop”, „gata”, „Jarvis”), nu o cerere nouă? */
export const eOprire = (text) => /^((hey |hei |ok )?jarvis ?)?(stop|opreste|opreste te|gata|taci|liniste|destul|ajunge|ok|bine|lasa)?( jarvis)?$/.test(curat(text));

/**
 * Paznicul din pagină: cât vorbește Jarvis, citește microfonul și cheamă `laIntrerupere(motiv)` o singură dată.
 * `flux()` dă microfonul deja deschis (pe calculator, în Conversație). Fără el, cu `deschide: true`, îl deschide doar cât ține rostirea (telefon).
 */
export function creeazaPaznic({ flux = () => null, laIntrerupere, deschide = false, optiuni } = {}) {
  const m = creeazaIntrerupere(optiuni); let ctx = null, ceas = 0, propriu = null, rand = 0;
  function inchide() { clearInterval(ceas); ceas = 0; ctx?.close().catch(() => {}); ctx = null; propriu?.getTracks().forEach((t) => t.stop()); propriu = null; }
  return {
    masina: m,
    get activ() { return m.stare === 'vorbeste'; },
    /** De chemat când începe sunetul. Nu aruncă: fără microfon pur și simplu nu păzește. */
    async porneste() {
      const eu = ++rand; inchide(); let f = flux();
      if (!f && deschide) { try { f = propriu = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { return false; } if (eu !== rand) { propriu?.getTracks().forEach((t) => t.stop()); propriu = null; return false; } }
      if (!f) return false;
      try {
        ctx = new AudioContext(); const an = ctx.createAnalyser(), b = new Float32Array(1024); an.fftSize = 1024; an.smoothingTimeConstant = 0; ctx.createMediaStreamSource(f).connect(an);
        m.incepe(performance.now());
        ceas = setInterval(() => {
          an.getFloatTimeDomainData(b); let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i];
          if (m.esantion(Math.sqrt(s / b.length), performance.now())) { inchide(); laIntrerupere?.('voce'); }
        }, 20);
        return true;
      } catch { inchide(); return false; }
    },
    /** Detectorul „hey Jarvis” a sărit: întrerupe doar dacă paznicul e de acord. Întoarce true dacă a întrerupt. */
    trezire() { if (!m.trezire(performance.now())) return false; inchide(); laIntrerupere?.('nume'); return true; },
    opreste() { rand++; m.opreste(); inchide(); },
  };
}

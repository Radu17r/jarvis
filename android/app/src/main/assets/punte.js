// Puntea dintre pagina Jarvis și aplicația Android. Rulează înaintea paginii, doar pe adresa ei și doar în fereastra principală.
// Dă paginii: window.JarvisAndroid (cereri către telefon), vocea și recunoașterea vorbirii ale telefonului
// (WebView nu le are pe ale browserului) și spune aplicației dacă mai răspunde calculatorul.
(() => {
  'use strict';
  if (window.top !== window || window.JarvisAndroid) return;
  const nativ = window.__jarvisNativ;
  if (!nativ) return;

  let urm = 1;
  const astept = new Map(), ascultatori = new Set();
  const trimite = (o) => { try { nativ.postMessage(JSON.stringify(o)); } catch {} };
  const cere = (tip, date) => new Promise((ok, nu) => { const id = urm++; astept.set(id, [ok, nu]); trimite({ id, tip, date: date ?? null }); });

  nativ.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.r !== undefined) {
      const a = astept.get(m.r); if (!a) return; astept.delete(m.r);
      if (m.ok) a[0](m.date); else a[1](Object.assign(new Error(m.eroare || 'Telefonul nu a putut face asta.'), { cod: m.cod }));
      return;
    }
    if (!m.ev) return;
    try { intern(m); } catch {}
    for (const f of ascultatori) { try { f(m); } catch {} }
  };

  window.JarvisAndroid = Object.freeze({
    versiune: 5,
    /** cere('actiune', {actiune: 'ecran.citeste'}) și restul tipurilor din INTEGRARE_PC.md. */
    cere,
    /** Evenimente venite de la aplicație. Întoarce funcția care oprește ascultarea. */
    laEveniment(f) { ascultatori.add(f); return () => ascultatori.delete(f); },
  });

  /* ---------- Mai răspunde calculatorul? ---------- */
  // Pagina vorbește cu releul prin fetch. Din răspunsuri se vede când a fost văzut ultima dată calculatorul.
  const fetchVechi = window.fetch.bind(window), PC_VIU = 45000;
  const spune = (stare) => trimite({ tip: 'stare-pagina', date: { stare } });
  window.fetch = async function (...a) {
    let schimb = false;
    try { schimb = /\/api\.php(\?|#|$)/.test(String(a[0]?.url ?? a[0])) && typeof a[1]?.body === 'string' && JSON.parse(a[1].body).a === 'schimb'; } catch {}
    if (!schimb) return fetchVechi(...a);
    let r;
    try { r = await fetchVechi(...a); }
    catch (e) { if (e?.name !== 'AbortError') spune('fara-internet'); throw e; }
    r.clone().json().then((j) => {
      if (r.status === 200 && j?.ok) spune(j.pereche && j.acum - j.pereche < PC_VIU ? 'conectat' : 'pc-oprit');
      else if (r.status === 507) spune('pc-oprit');
      else if (r.status === 403 && j?.eroare === 'refuzat') spune('revocat');
      else if (r.status >= 500) spune('fara-internet');
    }).catch(() => { if (r.status >= 500) spune('fara-internet'); });
    return r;
  };

  /* ---------- Pagina rămâne trează cât lucrează Jarvis pe telefon ---------- */
  // Când Jarvis deschide altă aplicație, pagina ajunge în spate. Cât ține lucrul, ea trebuie să primească în continuare cererile.
  let treaz = false;
  const vs = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState'), hid = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  if (vs?.get) Object.defineProperty(document, 'visibilityState', { configurable: true, get() { return treaz ? 'visible' : vs.get.call(document); } });
  if (hid?.get) Object.defineProperty(document, 'hidden', { configurable: true, get() { return treaz ? false : hid.get.call(document); } });

  /* ---------- Vocea telefonului în locul speechSynthesis ---------- */
  let areVoce = true, ttsId = 1;
  const rostiri = new Map();
  class Rostire extends EventTarget {
    constructor(text) { super(); this.text = text ?? ''; this.lang = 'ro-RO'; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.onstart = this.onend = this.onerror = this.onboundary = null; }
  }
  const VOCE = Object.freeze({ name: 'Vocea telefonului', lang: 'ro-RO', default: true, localService: true, voiceURI: 'jarvis-android-ro' });
  const sinteza = new EventTarget();
  Object.assign(sinteza, {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices: () => (areVoce ? [VOCE] : []),
    speak(u) { const id = ttsId++; rostiri.set(id, u); sinteza.speaking = true; trimite({ tip: 'tts-spune', date: { id, text: String(u?.text ?? ''), viteza: Number(u?.rate) || 1 } }); },
    cancel() { rostiri.clear(); sinteza.speaking = false; trimite({ tip: 'tts-taci' }); },
    pause() {}, resume() {},
  });
  try {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: sinteza });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, writable: true, value: Rostire });
  } catch {}

  /* ---------- Recunoașterea vorbirii a telefonului ---------- */
  let activa = null, asrId = 1;
  const rezultat = (text, final) => ({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence: final ? 0.9 : 0 }], { isFinal: final })] });
  class Recunoastere extends EventTarget {
    constructor() { super(); this.lang = 'ro-RO'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.phrases = []; this.onstart = this.onresult = this.onerror = this.onend = this.onspeechend = null; this._id = 0; }
    start() {
      if (activa) throw new DOMException('Recunoașterea e deja pornită.', 'InvalidStateError');
      activa = this; this._id = asrId++;
      // Vocabularul personal (vorbire.hotwords din setările paginii) ajunge la serviciul de voce al telefonului ca indicii.
      const indicii = Array.from(this.phrases || [], (f) => String(typeof f === 'string' ? f : f?.phrase ?? '').trim()).filter((x) => x && x.length <= 60).slice(0, 100);
      trimite({ tip: 'asr-porneste', date: { id: this._id, limba: this.lang || 'ro-RO', partial: !!this.interimResults, indicii } });
    }
    stop() { if (activa === this) trimite({ tip: 'asr-opreste', date: { id: this._id } }); }
    abort() { if (activa !== this) return; trimite({ tip: 'asr-anuleaza', date: { id: this._id } }); activa = null; queueMicrotask(() => this.onend?.(new Event('end'))); }
  }
  try {
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, writable: true, value: Recunoastere });
    Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, writable: true, value: Recunoastere });
    // Pagina dă vocabularul prin „phrases” doar dacă există SpeechRecognitionPhrase (API-ul din browser); în WebView îl facem noi.
    if (!window.SpeechRecognitionPhrase) Object.defineProperty(window, 'SpeechRecognitionPhrase', { configurable: true, writable: true, value: class SpeechRecognitionPhrase { constructor(phrase, boost = 1) { this.phrase = String(phrase); this.boost = Number(boost) || 1; } } });
  } catch {}

  /* ---------- Cererile strânse cât a lipsit calculatorul ---------- */
  const pauza = (ms) => new Promise((gata) => setTimeout(gata, ms));
  let trimit = false;
  async function trimiteCoada(lista) {
    if (trimit) return; trimit = true;
    try {
      for (const c of lista) {
        if (window.JarvisPagina?.trimite) await window.JarvisPagina.trimite(c.text);
        else {
          // Pagina veche, fără legătura cu aplicația: cererea se scrie în câmp și se trimite ca de mână.
          const camp = document.querySelector('#camp'), f = document.querySelector('#intrare');
          if (!camp || !f || camp.value.trim()) return;
          camp.value = c.text; camp.dispatchEvent(new Event('input', { bubbles: true })); f.requestSubmit();
        }
        trimite({ tip: 'coada-trimisa', date: { id: c.id } });
        await pauza(1500);
      }
    } catch {} finally { trimit = false; }
  }

  function intern(m) {
    if (m.ev === 'tts') {
      const u = rostiri.get(m.id); if (!u) return;
      if (m.faza === 'start') u.onstart?.(new Event('start'));
      else if (m.faza === 'cuvant') u.onboundary?.(new Event('boundary'));
      else { rostiri.delete(m.id); sinteza.speaking = rostiri.size > 0; (m.faza === 'eroare' ? u.onerror : u.onend)?.(new Event(m.faza === 'eroare' ? 'error' : 'end')); }
    } else if (m.ev === 'tts-voci') {
      areVoce = !!m.are; const e = new Event('voiceschanged'); sinteza.dispatchEvent(e); sinteza.onvoiceschanged?.(e);
    } else if (m.ev === 'asr') {
      const r = activa; if (!r || r._id !== m.id) return;
      if (m.faza === 'start') r.onstart?.(new Event('start'));
      else if (m.faza === 'partial') r.onresult?.(rezultat(m.text || '', false));
      else if (m.faza === 'final') r.onresult?.(rezultat(m.text || '', true));
      else if (m.faza === 'eroare') r.onerror?.(Object.assign(new Event('error'), { error: m.cod || 'aborted' }));
      else if (m.faza === 'gata') { activa = null; r.onend?.(new Event('end')); }
    } else if (m.ev === 'treaz') {
      const era = treaz; treaz = !!m.v; if (era !== treaz) document.dispatchEvent(new Event('visibilitychange'));
    } else if (m.ev === 'coada') {
      trimiteCoada(Array.isArray(m.lista) ? m.lista : []);
    }
  }

  trimite({ tip: 'gata' });
})();

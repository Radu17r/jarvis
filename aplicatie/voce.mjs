// Vocile lui Jarvis: ce voce spune un răspuns (după limba lui și după ce e la îndemână), cu rezervă și cu fraze ținute minte.
// Sunetul îl face serverul de voce de pe calculator (adresa din Setări): voci Microsoft online, gratuite, și voci offline (Kokoro, Piper).
// Dacă serverul e unul vechi, fără listă de voci, rămâne vocea lui românească; dacă lipsește de tot, pagina folosește vocea browserului.
// Contractul serverului de voce: GET /voci → { voci: [{ id, nume, limba: 'ro'|'en', motor, online }] }; POST /tts cu textul simplu în corp și antetele
// x-voce (id-ul vocii) și x-viteza (0.6–1.6) → audio/wav sau audio/mpeg; GET /health. Recunoașterea (POST /stt) primește în x-hotwords cuvintele învățate.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT } from './config.mjs';
import { online as areNet } from './retea.mjs';
import { setari } from './setari.mjs';

/** Vocile preferate, în ordine, pe limbă: întâi cele online, apoi cele care merg fără internet (cea mai rapidă întâi: George sună mai bine, dar abia ține pasul cu vorbirea). */
export const PREFERATE = {
  ro: ['ro-RO-EmilNeural', 'ro_RO-mihai', 'ro-RO-AlinaNeural'],
  en: ['en-GB-RyanNeural', 'en-GB-ThomasNeural', 'en_GB-alan', 'bm_george', 'en-GB-OliverNeural', 'bm_lewis'],
};
export const VOCI_NECOMERCIALE = ['en_GB-alan']; // setul de date: „not licensed for commercial use” (licente.json)
const VECHE = [{ id: '', nume: 'Vocea locală', limba: 'ro', motor: 'piper', online: false }]; // server de voce dinainte de lista de voci

/* ---------- Limba unui text ---------- */
const RO = new Set('și sau este sunt pentru care din cu la în pe nu da că mai am ai are fost fi să se de un o cel cea ce cum când unde acum aici foarte bine gata după până fără încă doar deja poate trebuie vreau fac făcut îți îmi ți mi te eu tu el ea noi voi lor lui ei asta acest această tot toate nimic ceva azi mâine ieri bună ziua seara mulțumesc'.split(' '));
const EN = new Set('the and is are was were for with from this that these those you your have has had not but what when where which who how can could will would should there here been being done ready now just about into over than then them they its it of to in on at by an a be do does did yes no please thanks sir good evening morning all'.split(' '));
/** 'ro' sau 'en', după cuvintele textului. La egalitate sau text prea scurt întoarce `implicit`. */
export function limbaTextului(text, implicit = 'ro') {
  const t = String(text ?? '').toLowerCase(); if (/[ăâîșşțţ]/.test(t)) return 'ro';
  let ro = 0, en = 0; for (const c of t.split(/[^a-zăâîșşțţ']+/).filter(Boolean)) { if (RO.has(c)) ro++; if (EN.has(c)) en++; }
  return ro === en ? (implicit === 'en' ? 'en' : 'ro') : ro > en ? 'ro' : 'en';
}

/**
 * Vocile de încercat, în ordine, pentru o limbă. Întâi cea aleasă în Setări, apoi rezervele; fără internet rămân doar cele offline.
 * `ocolite`: vocile scoase din Setări › Confidențialitate (de exemplu Piper „alan”, necomercială); vorbesc doar dacă sunt cerute anume, la probă.
 * @param {{limba: 'ro'|'en', alese?: {ro?: string, en?: string}, voci: {id: string, limba: string, online: boolean}[], online: boolean, ceruta?: string, ocolite?: string[]}} o
 */
export function alegeVocea({ limba, alese = {}, voci, online, ceruta, ocolite = [] }) {
  const pe = new Map(voci.map((v) => [v.id, v])), bune = (id) => { const v = pe.get(id); return v && v.limba === limba && (online || !v.online) && (id === ceruta || !ocolite.includes(id)); };
  const ordine = [ceruta, alese[limba], ...(PREFERATE[limba] ?? []), ...voci.filter((v) => v.limba === limba).map((v) => v.id)];
  const r = [...new Set(ordine.filter((id) => id != null && bune(id)))];
  // Nicio voce pentru limba asta: mai bine vocea românească (sau oricare) decât tăcere.
  return r.length ? r : [...new Set(voci.filter((v) => online || !v.online).sort((a, b) => (a.limba === 'ro' ? -1 : 0) - (b.limba === 'ro' ? -1 : 0)).map((v) => v.id))].slice(0, 2);
}

/* ---------- Frazele ținute minte ---------- */
// Aceeași frază cu aceeași voce și viteză nu se mai cere a doua oară. Stau pe disc, în folderul de date, până la o limită de spațiu.
export function creeazaCache({ dosar, maxOcteti = 40 * 1048576, maxFraza = 400 }) {
  let pregatit = false; const tine = (text) => text.length <= maxFraza;
  const pregateste = () => { if (!pregatit) { mkdirSync(dosar, { recursive: true }); pregatit = true; } };
  const cheie = (voce, viteza, text) => createHash('sha256').update(`${voce}\n${Number(viteza).toFixed(2)}\n${text}`).digest('hex').slice(0, 40);
  function curata() {
    const f = readdirSync(dosar).map((n) => { try { const s = statSync(join(dosar, n)); return { n, m: s.size, la: s.mtimeMs }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.la - a.la);
    let total = 0; for (const x of f) { total += x.m; if (total > maxOcteti) rmSync(join(dosar, x.n), { force: true }); }
  }
  return {
    cheie,
    ia(voce, viteza, text) {
      if (!tine(text)) return null; pregateste(); const k = cheie(voce, viteza, text);
      for (const [ext, tip] of [['mp3', 'audio/mpeg'], ['wav', 'audio/wav']]) { const f = join(dosar, `${k}.${ext}`); if (existsSync(f)) { try { const acum = new Date(); utimesSync(f, acum, acum); return { audio: readFileSync(f), tip }; } catch {} } }
      return null;
    },
    pune(voce, viteza, text, audio, tip) {
      if (!tine(text) || !audio?.length || audio.length > maxOcteti / 4) return false; pregateste();
      try { writeFileSync(join(dosar, `${cheie(voce, viteza, text)}.${tip === 'audio/mpeg' ? 'mp3' : 'wav'}`), audio); curata(); return true; } catch { return false; }
    },
    marime() { pregateste(); return readdirSync(dosar).reduce((s, n) => { try { return s + statSync(join(dosar, n)).size; } catch { return s; } }, 0); },
    goleste() { rmSync(dosar, { recursive: true, force: true }); pregatit = false; },
  };
}

/* ---------- Serverul de voce ---------- */
const ia = (u, o = {}, ms = 1500) => fetch(u, { ...o, signal: AbortSignal.timeout(ms) });
/**
 * @param {{adresa: () => string, areNet?: () => boolean, alese?: () => object, viteza?: () => number, cache?: object, cere?: Function, rabdare?: number, lent?: number}} o `cere` e fetch-ul (altul doar la teste)
 * `rabdare`: cât se așteaptă o voce online aleasă automat înainte să vorbească cea offline (ms); `lent`: cât e ocolită apoi (ms).
 * `prag`: o voce online aleasă automat a cărei latență mediană (ultimele rostiri, cel puțin trei) trece de atât (ms) nu mai e așteptată deloc: vorbește întâi cea offline (Piper).
 */
// Vocea neurală online (Emil) răspunde în 2–3 secunde pe frază, iar Piper în 0,15: cu răbdarea veche de 1,2 secunde vorbea mereu Piper, care sună robotic.
// Acum, cu internet, vocea online e așteptată până la 4 secunde; Piper rămâne pentru lipsa internetului sau când cea online chiar nu răspunde.
export function creeazaVoce({ adresa, areNet: net = () => true, alese = () => ({}), viteza = () => 1, cache = null, cere = ia, rabdare = 4000, lent = 120_000, prag = 4000, ocolite = () => [] }) {
  let lista = { la: 0, u: '', voci: null }; const masuri = new Map(), incete = new Map(), probate = new Map(), mediana = (l) => (l?.length ? [...l].sort((x, y) => x - y)[Math.floor(l.length / 2)] : null); // voce → ultimele latențe (ms); voce → până când e ocolită
  /** Vocile pe care le are serverul de voce acum. Listă goală: nu e niciun server. */
  async function voci(proaspat = false) {
    const u = adresa(); if (!u) return [];
    if (!proaspat && lista.voci && lista.u === u && Date.now() - lista.la < 30_000) return lista.voci;
    let v;
    try { const r = await cere(u + '/voci', {}, 1500); v = r.ok ? ((await r.json()).voci ?? []).filter((x) => typeof x?.id === 'string' && ['ro', 'en'].includes(x.limba)).map((x) => ({ id: x.id, nume: String(x.nume ?? x.id).slice(0, 40), limba: x.limba, motor: String(x.motor ?? ''), online: x.online === true })) : null; } catch { v = undefined; }
    // Fără /voci dar cu /health: server vechi, cu o singură voce. Fără nimic: nu răspunde.
    if (v === null) v = VECHE; else if (v === undefined) v = await cere(u + '/health', {}, 1500).then((r) => (r.ok ? VECHE : []), () => []);
    lista = { la: Date.now(), u, voci: v }; return v;
  }
  const noteaza = (voce, ms) => { const l = masuri.get(voce) ?? []; l.push(ms); if (l.length > 20) l.shift(); masuri.set(voce, l); };

  /**
   * Text → sunet. Încearcă vocile pe rând; prima care răspunde câștigă. Aruncă doar dacă niciuna nu merge.
   * @returns {Promise<{audio: Buffer, tip: string, voce: string, motor: string, limba: string, ms: number, cache: boolean, rezerva: boolean}>}
   */
  async function rosteste({ text, limba, voce: ceruta, viteza: v = viteza() }) {
    text = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 1500); if (!text) throw new Error('Nu am ce rosti.');
    const u = adresa(); if (!u) throw new Error('Vocea lui Jarvis nu e configurată pe acest calculator.');
    const toate = await voci(); if (!toate.length) throw new Error('Serverul de voce nu răspunde.');
    limba = limba === 'ro' || limba === 'en' ? limba : limbaTextului(text, 'ro'); v = Math.min(1.6, Math.max(0.6, Number(v) || 1));
    const a = alese(), dorite = alegeVocea({ limba, alese: a, voci: toate, online: net(), ceruta, ocolite: ocolite() }), info = (id) => toate.find((x) => x.id === id), t0 = Date.now(); let ultima = null;
    // O frază ținută minte vine pe loc: cu vocea aleasă de om, dacă a ales una; altfel cu cea mai bună care a spus-o vreodată.
    for (const [i, id] of (dorite[0] === ceruta || dorite[0] === a[limba] ? dorite.slice(0, 1) : dorite).entries()) { const pastrat = cache?.ia(id, v, text); if (pastrat) return { ...pastrat, voce: id, motor: info(id).motor, limba, ms: Date.now() - t0, cache: true, rezerva: i > 0 }; }
    // Vocea aleasă de om (în Setări sau la probă) se așteaptă oricât. Una online aleasă automat are răbdare scurtă: dacă întârzie, vorbește cea offline,
    // iar cea online e ocolită o vreme, ca frazele aceluiași răspuns să nu schimbe vocea între ele. Sunetul ei întârziat tot se ține minte.
    const aleasa = (id) => id === ceruta || id === a[limba], areOffline = dorite.some((id) => !info(id).online), acum = Date.now();
    // Vocea online care e de obicei lentă (mediana peste prag) nu mai face pe nimeni să aștepte: cea offline vorbește prima.
    const inceata = (id) => (masuri.get(id)?.length ?? 0) >= 3 && mediana(masuri.get(id)) > prag;
    const ocolita = (id) => info(id).online && !aleasa(id) && areOffline && ((incete.get(id) ?? 0) > acum || inceata(id)), ordine = [...dorite.filter((id) => !ocolita(id)), ...dorite.filter(ocolita)];
    const adu = async (id) => {
      const inceput = Date.now(), r = await cere(u + '/tts', { method: 'POST', headers: { 'content-type': 'text/plain; charset=utf-8', ...(id ? { 'x-voce': id } : {}), 'x-viteza': String(v) }, body: text }, info(id).online ? 15_000 : 30_000);
      if (!r.ok) throw new Error(`serverul de voce a răspuns ${r.status}`);
      const audio = Buffer.from(await r.arrayBuffer()), tip = /mpeg/.test(r.headers.get('content-type') ?? '') ? 'audio/mpeg' : 'audio/wav';
      if (audio.length < 100) throw new Error('sunet gol');
      noteaza(id, Date.now() - inceput); cache?.pune(id, v, text, audio, tip); return { audio, tip };
    };
    // Din când în când e încercată pe lângă, fără să fie așteptată: dacă și-a revenit, mediana scade și vorbește iar ea. Sunetul ei se ține minte.
    for (const id of dorite) if (ocolita(id) && inceata(id) && (incete.get(id) ?? 0) <= acum && (probate.get(id) ?? 0) + lent <= acum && dorite.some((x) => !ocolita(x))) { probate.set(id, acum); adu(id).catch(() => {}); }
    for (const id of ordine) {
      const i = dorite.indexOf(id), cerut = adu(id).then((x) => ({ x }), (e) => ({ e })), grabit = info(id).online && !aleasa(id) && ordine.slice(ordine.indexOf(id) + 1).some((x) => !info(x).online);
      let ceas; const r = grabit ? await Promise.race([cerut, new Promise((g) => { ceas = setTimeout(g, rabdare, null); })]) : await cerut; clearTimeout(ceas);
      if (r === null) { incete.set(id, Date.now() + lent); ultima = new Error('vocea online întârzie'); continue; }
      if (r.x) { incete.delete(id); return { ...r.x, voce: id, motor: info(id).motor, limba, ms: Date.now() - t0, cache: false, rezerva: i > 0 }; }
      ultima = r.e; if (info(id).online) lista.la = Math.min(lista.la, Date.now() - 25_000);
    }
    throw new Error('Nicio voce nu a răspuns: ' + String(ultima?.message ?? 'nu există voce pentru limba aceasta').slice(0, 120));
  }

  /** Ce arată Setări › Voce: vocile pe limbi, ce s-ar folosi acum și cât a durat până la sunet (mediana ultimelor rostiri). */
  async function pentruPagina() {
    const toate = await voci(true), a = alese(), on = net();
    return { are: toate.length > 0, voci: toate.map((x) => ({ ...x, ms: mediana(masuri.get(x.id)) })), acum: Object.fromEntries(['ro', 'en'].map((l) => [l, toate.length ? alegeVocea({ limba: l, alese: a, voci: toate, online: on, ocolite: ocolite() })[0] ?? null : null])) };
  }
  return { voci, rosteste, pentruPagina, uita: () => { lista = { la: 0, u: '', voci: null }; incete.clear(); } };
}

/** Vocea acestui Jarvis: adresa și alegerile vin din Setări, frazele se țin în folderul de date. */
// Setări › Confidențialitate: „doar voci offline” înseamnă că vocile Microsoft online nu se mai cer; „Kokoro în loc de Alan” scoate vocea Piper necomercială.
export const voce = creeazaVoce({ ocolite: () => (setari().legal?.faraAlan ? VOCI_NECOMERCIALE : []), adresa: () => setari().local.tts, areNet: () => areNet() && !setari().legal?.doarVociOffline, alese: () => ({ ro: setari().voce.ro, en: setari().voce.en }), viteza: () => setari().voce.viteza, cache: creeazaCache({ dosar: join(PRIVAT, 'voce-cache') }) });

// Umpluturile (1.9): frazele scurte spuse cât lucrează o cerere mare se sintetizează dinainte, cu vocea aleasă (Piper sau edge, prin cache-ul de mai sus), ca pagina să le audă pe loc.
export const UMPLUTURI = ['umpl.uit', 'umpl.clipa', 'umpl.ocup', 'umpl.caut'];
/** Sintetizează umpluturile în limba paginii. Întoarce cheile reușite; fără voce pornită nu face nimic rău. */
export async function pregatesteUmpluturile({ rosteste = (o) => voce.rosteste(o), limba = setari().limba } = {}) {
  const { TEXTE } = await import('./web/i18n.mjs'), l = TEXTE[limba] ? limba : 'ro', gata = [];
  for (const k of UMPLUTURI) { const text = TEXTE[l][k]; if (!text) continue; try { await rosteste({ text }); gata.push(k); } catch { /* vocea nu e pornită acum */ } }
  return gata;
}

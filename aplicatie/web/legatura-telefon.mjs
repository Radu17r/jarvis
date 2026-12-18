// Transportul de pe telefon: aceleași cereri și evenimente ca pe PC, dar criptate cap la cap și duse prin releu.
import * as C from './cripto.mjs';
import { t as T } from './i18n.mjs';

const CHEIE = 'jarvis-legatura', PLIC_MAX = 349_000, VALABIL = 5 * 60_000;
// Tot ce ține de mediu se poate înlocui la teste; în aplicație rămân valorile de aici.
const mediu = { url: null, memorie: null, fetch: null, acum: () => Date.now(), pcViu: 45_000, rabdare: 15_000, verificare: 20_000 };
export function configureaza(o) { Object.assign(mediu, o); }

const mem = () => mediu.memorie ?? globalThis.localStorage;
const citeste = () => { try { const s = JSON.parse(mem().getItem(CHEIE)); return s?.v === 1 ? s : null; } catch { return null; } };
const schimba = (f) => { const s = citeste(); if (s) { f(s); mem().setItem(CHEIE, JSON.stringify(s)); } return s; };
const pauza = (ms) => new Promise((gata) => setTimeout(gata, ms));
const chei = new Map(), cheie = async (brut) => chei.get(brut) ?? (chei.set(brut, await C.cheie(brut)), chei.get(brut));
let scos = null; // canalul despre care releul a spus deja că nu mai există

async function cere(corp, token, ms = 15_000, semnal) {
  const ctl = new AbortController(), ceas = setTimeout(() => ctl.abort(), ms), stop = () => ctl.abort();
  semnal?.addEventListener('abort', stop); if (semnal?.aborted) ctl.abort();
  try {
    // Tokenul merge în antet, niciodată în adresă: adresele ajung în jurnalele serverului.
    const r = await (mediu.fetch ?? globalThis.fetch)(mediu.url ?? new URL('api.php', globalThis.location.href).href, { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis-token': token }, body: JSON.stringify(corp), cache: 'no-store', signal: ctl.signal });
    let j = null; try { j = await r.json(); } catch {}
    return { cod: r.status, r: j };
  } finally { clearTimeout(ceas); semnal?.removeEventListener('abort', stop); }
}

export function esteImperecheat() { return !!citeste(); }

/**
 * R10: în aplicația Android (puntea nativă de la versiunea 5), cheile legăturii stau în seiful aplicației, criptate cu o cheie din Android Keystore
 * care nu iese niciodată din telefon; pagina le ține doar în memorie cât e deschisă. O legătură veche din localStorage se mută în seif și se șterge de acolo.
 * Fără punte (browser, PC) nu schimbă nimic. Întoarce 'seif' sau 'local'.
 */
export async function pregatesteSeif(nativ, local = globalThis.localStorage) {
  if (!nativ || Number(nativ.versiune) < 5 || typeof nativ.cere !== 'function') return 'local';
  let text = null; try { text = (await nativ.cere('seif-citeste', { nume: 'legatura' }))?.text ?? null; } catch { return 'local'; }
  const vechi = (() => { try { return local?.getItem(CHEIE) ?? null; } catch { return null; } })();
  if (!text && vechi) { try { await nativ.cere('seif-scrie', { nume: 'legatura', text: vechi }); text = vechi; } catch { return 'local'; } }
  if (vechi) { try { local.removeItem(CHEIE); } catch {} }
  const m = new Map(text ? [[CHEIE, text]] : []);
  mediu.memorie = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, String(v)); if (k === CHEIE) nativ.cere('seif-scrie', { nume: 'legatura', text: String(v) }).catch(() => {}); },
    removeItem: (k) => { m.delete(k); if (k === CHEIE) nativ.cere('seif-sterge', { nume: 'legatura' }).catch(() => {}); },
  };
  return 'seif';
}

/** Șterge cheile locale. Releul e anunțat, dacă se poate, ca și PC-ul să scoată telefonul din listă. */
export function uita() {
  const s = citeste(); mem().removeItem(CHEIE); chei.clear();
  if (s && s.canal !== scos) cere({ a: 'sterge', canal: s.canal }, s.tok, 8000).catch(() => {});
}

const numeAparat = () => { const u = globalThis.navigator?.userAgent ?? ''; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : 'Telefon'; };

/** Leagă telefonul și întoarce codul scurt (M6), de arătat omului: pe calculator trebuie să apară același. */
export async function imperecheaza(cod) {
  let citit; try { citit = C.citesteCod(cod); } catch { throw new Error(T('tel.e.intreg')); } // cripto.mjs e comun cu calculatorul și nu știe de limbi
  const { canal, secret } = citit, ki = await C.cheiImperechere(canal, secret);
  // Secretul telefonului nu pleacă nicăieri: din el ies tokenul pentru releu și partea trimisă, criptat, PC-ului.
  // S-E1: numărul aleator al telefonului (nTel) pleacă acum doar ca angajament; îl arătăm abia după ce calculatorul și-l arată pe al lui.
  const local = C.aleator(32), tok = await C.token(local, 'token-tel'), st = await C.hkdf(local, new Uint8Array(0), 'secret-tel'), ec = await C.perecheEcdh(), nTel = C.b64(C.aleator(32));
  let x;
  try { x = await cere({ a: 'imperecheaza', canal, tokTel: tok, cheie: await C.sigileaza(ki.sprePc, canal, 'ip', 0, { pub: ec.public, t: C.b64(st), nume: numeAparat(), c: await C.angajament(C.dinB64(nTel)) }) }, ki.token); }
  catch { throw new Error(T('tel.e.releu')); }
  if (x.cod === 403) throw new Error(T('tel.e.folosit'));
  if (x.cod === 429) throw new Error(T('tel.e.multe'));
  if (x.cod !== 200 || !x.r?.cheie) throw new Error(T('tel.e.raspuns'));
  let k, cPc;
  try { const pc = (await C.desigileaza(ki.spreTel, canal, 'it', x.r.cheie)).date; if (typeof pc.c !== 'string') throw 0; cPc = pc.c; k = await C.cheiSesiune(canal, secret, await C.secretComun(ec.privat, pc.pub), st); }
  catch { throw new Error(T('tel.e.cod')); }
  // Gata abia când PC-ul răspunde cu cheia nouă: așa știm că exact el a primit secretul nostru.
  const s = { v: 1, canal, tok, kTP: k.tp, kPT: k.pt, nT: 0, nP: 0, id: 0, creat: Date.now() }, kP = await C.cheie(k.pt), pana = Date.now() + 2 * mediu.rabdare;
  while (Date.now() < pana) {
    let y; try { y = await cere({ a: 'schimb', canal, rol: 'tel', confirm: s.id, asteapta: 10 }, tok, 25_000); } catch { await pauza(1000); continue; }
    if (y.cod !== 200) break;
    for (const m of y.r?.mesaje ?? []) {
      s.id = Math.max(s.id, m.i);
      let imp = null;
      try { const p = await C.desigileaza(kP, canal, 'pt', m.d); if (p.n > s.nP) { s.nP = p.n; imp = p.date?.l?.find((e) => e?.imp) ?? null; } } catch {}
      if (!imp) continue;
      // Numărul calculatorului trebuie să fie exact cel la care s-a angajat; altfel cineva s-a pus la mijloc.
      let bun = false; try { bun = typeof imp.n === 'string' && (await C.angajament(C.dinB64(imp.n))) === cPc; } catch {}
      if (!bun) { cere({ a: 'sterge', canal }, tok, 8000).catch(() => {}); throw new Error(T('tel.e.cod')); }
      const n = s.nT + 1; s.nT = n;
      const plic = await C.sigileaza(await C.cheie(s.kTP), canal, 'tp', n, { c: C.b64(C.aleator(9)), nt: nTel });
      let trimis = false; for (let i = 0; i < 4 && !trimis; i++) { try { trimis = (await cere({ a: 'schimb', canal, rol: 'tel', trimite: [plic], confirm: s.id }, tok, 15_000)).cod === 200; } catch {} if (!trimis) await pauza(1000 * (i + 1)); }
      if (!trimis) break;
      const vechi = citeste(); mem().setItem(CHEIE, JSON.stringify(s)); scos = null; if (vechi && vechi.canal !== canal) cere({ a: 'sterge', canal: vechi.canal }, vechi.tok, 8000).catch(() => {});
      return C.codScurt(s.kTP, s.kPT, imp.n, nTel);
    }
  }
  cere({ a: 'sterge', canal }, tok, 8000).catch(() => {});
  throw new Error(T('tel.e.neconfirmat'));
}

export function creeazaLegatura({ laStare } = {}) {
  const oprire = new AbortController(), lucru = new Map(), acum = () => mediu.acum();
  let inchis = false, revocat = false, stareAcum = null, bucla = null, lant = Promise.resolve(), sir = Promise.resolve(), ceas = null;

  // Starea se anunță mereu după ce apelul curent s-a terminat, ca aplicația să aibă deja legătura în mână.
  const pune = (s) => { if (inchis || s === stareAcum) return; stareAcum = s; queueMicrotask(() => { try { Promise.resolve(laStare?.(s)).catch(() => {}); } catch {} }); };
  const scoate = (canal) => { scos = canal; revocat = true; pune('revocat'); for (const f of lucru.values()) f({ revocat: 1 }); };
  const eroare = (mesaj, fix) => Object.assign(new Error(mesaj), { fix });

  // Două cereri pot aduce aceleași mesaje (ridicarea și o trimitere): le trecem pe rând, iar dublurile cad la numărul de ordine și la contor.
  const primeste = (mesaje) => (sir = sir.then(async () => {
    for (const m of mesaje) {
      const s = citeste(); if (!s || !(m?.i > s.id)) continue;
      let p = null; try { p = await C.desigileaza(await cheie(s.kPT), s.canal, 'pt', m.d); } catch {}
      schimba((x) => { x.id = Math.max(x.id, m.i); if (p && p.n > x.nP) x.nP = p.n; else p = null; });
      for (const e of p?.date?.l ?? []) lucru.get(e?.c)?.(e);
    }
  }).catch(() => {}));

  async function schimb({ trimite = [], asteapta = 0, viu } = {}) {
    const s = citeste(); if (!s || revocat) { if (!revocat) scoate(null); throw eroare(T('tel.e.neconectat'), true); }
    let x;
    try { x = await cere({ a: 'schimb', canal: s.canal, rol: 'tel', trimite, confirm: s.id, asteapta, viu }, s.tok, (asteapta + 15) * 1000, oprire.signal); }
    catch { if (!inchis) pune('fara-internet'); throw eroare(T('tel.faranet')); }
    // Doar refuzul scris de releu înseamnă „scos": o pagină 403 a hostingului nu trebuie să rupă împerecherea.
    if (x.cod === 403 && x.r?.eroare === 'refuzat') { scoate(s.canal); throw eroare(T('tel.e.scos'), true); }
    if (x.cod === 413) throw eroare(T('tel.e.lung'), true);
    if (x.cod === 507) { pune('pc-oprit'); return { pus: false }; } // coada plină: PC-ul nu mai ridică nimic
    if (x.cod !== 200 || !x.r?.ok) { pune('fara-internet'); throw eroare(T('tel.e.releu.tace')); }
    await primeste(x.r.mesaje ?? []);
    pune(x.r.pereche && x.r.acum - x.r.pereche < mediu.pcViu ? 'conectat' : 'pc-oprit');
    return x.r;
  }

  // Trimiterile merg strict pe rând: PC-ul acceptă doar contoare crescătoare.
  const trimite = (date, viu) => (lant = lant.catch(() => {}).then(async () => {
    const s = citeste(); if (!s) { scoate(null); throw eroare(T('tel.e.neconectat'), true); }
    const n = C.urmator(s.nT, acum()); schimba((x) => { x.nT = n; });
    const plic = await C.sigileaza(await cheie(s.kTP), s.canal, 'tp', n, date);
    if (plic.length > PLIC_MAX) throw eroare(T('tel.e.lung'), true);
    // Același plic la fiecare reîncercare: dacă a ajuns totuși de două ori, PC-ul îl aruncă pe al doilea.
    for (let i = 0; ; i++) { try { return await schimb({ trimite: [plic], viu }); } catch (e) { if (e.fix || inchis || i >= 3) throw e; await pauza([1000, 2000, 4000][i]); } }
  }));

  async function ridica() {
    let rateu = 0;
    while (lucru.size && !inchis && !revocat) {
      try { await schimb({ asteapta: 20 }); rateu = 0; }
      catch { if (inchis || revocat) break; await pauza(Math.min(15_000, 1000 * 2 ** rateu++)); }
    }
    bucla = null; if (lucru.size && !inchis && !revocat) bucla = ridica();
  }
  function deschide() {
    const c = C.b64(C.aleator(9)), coada = []; let trezeste = null;
    lucru.set(c, (x) => { coada.push(x); trezeste?.(); });
    bucla ??= ridica();
    const urm = (ms) => coada.length ? Promise.resolve(coada.shift()) : new Promise((gata) => { const t = setTimeout(() => { trezeste = null; gata(null); }, ms); trezeste = () => { clearTimeout(t); trezeste = null; gata(coada.shift()); }; });
    return { c, urm, inchide: () => lucru.delete(c) };
  }

  const refuz = (x) => {
    const d = Math.round((acum() - x.ora) / 60_000);
    if (x.refuz === 'viitor') schimba((s) => { s.nT = 0; }); // contorul fugise înainte odată cu ceasul; PC-ul ține minte ce a respins
    return Math.abs(d) >= 2 ? T('tel.e.ora', Math.abs(d), d > 0 ? T('tel.e.ora.inainte') : T('tel.e.ora.urma')) : T('tel.e.tarziu');
  };

  /** Trimite o cerere și dă pe rând ce răspunde PC-ul. Se termină la semnul de sfârșit sau cu un eveniment de eroare. */
  async function* asculta(cerere) {
    const d = deschide(), gresit = (mesaj) => ({ tip: 'eroare', mesaj });
    try {
      let r; try { r = await trimite({ c: d.c, cerere }, mediu.pcViu); } catch (e) { yield gresit(e.message); return; }
      if (!r.pus) { yield gresit(T('tel.e.pcoprit')); return; }
      const trimis = Date.now(); let primit = false, semn = trimis;
      for (;;) {
        const x = await d.urm(30_000);
        if (inchis) return;
        if (revocat || x?.revocat) { yield gresit(T('tel.e.scos.din')); return; }
        if (!x) {
          // Neconfirmată în 5 minute, cererea nu mai poate fi executată: PC-ul o refuză ca veche.
          if (!primit && Date.now() - trimis > VALABIL) { yield gresit(T('tel.e.expirat')); return; }
          if (primit && Date.now() - semn > 2 * VALABIL) { yield gresit(T('tel.e.pierdut')); return; }
          if (primit) trimite({ c: d.c, intreb: 1 }).catch(() => {}); // liniște lungă: mai lucrează la cererea asta?
          continue;
        }
        semn = Date.now();
        if (x.p) primit = true;
        else if (x.e) yield x.e;
        else if (x.sf) return;
        else if (x.refuz) { yield gresit(refuz(x)); return; }
        else if (x.activ === 0) { yield gresit(T('tel.e.pierdut.drum')); return; }
      }
    } finally { d.inchide(); }
  }
  // Pentru cererile scurte: primul eveniment sau sfârșitul, în limita răbdării.
  async function scurt(cerere, tip) {
    const it = asculta(cerere), ceas = new Promise((gata) => setTimeout(gata, mediu.rabdare, 'tarziu'));
    try {
      for (;;) {
        const r = await Promise.race([it.next(), ceas]);
        if (r === 'tarziu') throw new Error(T('tel.e.latimp'));
        if (r.done) return null;
        if (r.value.tip === 'eroare') throw new Error(r.value.mesaj);
        if (!tip || r.value.tip === tip) return r.value;
      }
    } finally { it.return?.().catch(() => {}); }
  }

  const cerut = (e) => { if (!e) throw new Error(T('nota.vechi')); return e; };

  // Cât nu e nicio cerere în lucru, o verificare scurtă din când în când ține starea la zi fără să ocupe releul.
  const vizibil = () => globalThis.document?.visibilityState !== 'hidden';
  const verifica = () => { if (!inchis && !revocat && !bucla && vizibil()) schimb().catch(() => {}); };
  const offline = () => pune('fara-internet');
  ceas = setInterval(verifica, mediu.verificare); ceas.unref?.();
  globalThis.addEventListener?.('online', verifica); globalThis.addEventListener?.('offline', offline); globalThis.document?.addEventListener?.('visibilitychange', verifica);
  verifica();

  return {
    tip: 'telefon',
    async stare() { const e = await scurt({ tip: 'stare' }, 'stare'); if (!e) throw new Error(T('tel.e.stare')); const { tip, ...rest } = e; return rest; },
    async sesiune() { return cerut(await scurt({ tip: 'sesiune' }, 'sesiune')); },
    /** Dă loturi de evenimente cât ține o tură (~1 minut). Apelantul o reia de unde a rămas. */
    async *urmareste({ epoca, n }) { for await (const e of asculta({ tip: 'urmareste', epoca, de: n })) { if (e.tip === 'eroare') throw new Error(e.mesaj); if (e.tip === 'lot') yield e; } },
    async trimite({ id, text, autonom, conversatie, voce, fisiere }) { return cerut(await scurt({ tip: 'trimite', id, text, ...(autonom === undefined ? {} : { autonom }), ...(conversatie ? { conversatie } : {}), ...(voce ? { voce } : {}), ...(fisiere?.length ? { fisiere } : {}) }, 'primit')); },
    async istoric(inainte) { return cerut(await scurt({ tip: 'istoric', inainte }, 'istoric')).lista; },
    async autonom(v) { await scurt({ tip: 'autonom', v }); },
    // Setările: fără argument le citește; cu `pune` schimbă ce are voie telefonul să schimbe.
    async setari(pune) { return cerut(await scurt({ tip: 'setari', ...(pune ? { pune: JSON.stringify(pune) } : {}) }, 'setari-pagina')); },
    // Vocea lui Jarvis: sunetul unei fraze, adus în bucăți (base64) și lipit aici. Ce a învățat despre vorbire: citire, ștergere, adăugare.
    async voce({ text, limba, nume }) {
      const parti = []; let cap = null;
      for await (const e of asculta({ tip: 'voce', text: String(text ?? ''), ...(limba ? { limba } : {}), ...(nume ? { nume } : {}) })) { if (e.tip === 'eroare') throw new Error(e.mesaj); if (e.tip === 'voce') { cap ??= e; parti[e.parte] = e.date; if (parti.filter(Boolean).length === e.din) break; } }
      if (!cap) throw new Error(T('tel.e.voce'));
      const b = parti.map((p) => atob(p)).join(''), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); // fiecare bucată e un base64 întreg
      return { audio: o, tip: cap.sunet, voce: cap.voce, motor: cap.motor, limba: cap.limba, ms: cap.ms, cache: cap.cache === true };
    },
    async vorbire(o = {}) { return cerut(await scurt({ tip: 'vorbire', ...(o.sterge ? { sterge: JSON.stringify(o.sterge) } : {}), ...(o.adauga ? { adauga: JSON.stringify(o.adauga) } : {}) }, 'vorbire')); },
    async memorie() { return cerut(await scurt({ tip: 'memorie' }, 'memorie')); },
    async proiecte() { return cerut(await scurt({ tip: 'proiecte' }, 'proiecte')); },
    async conversatii(cautare) { return cerut(await scurt({ tip: 'conversatii', cautare: cautare ?? '' }, 'conversatii')); },
    async agenti() { return cerut(await scurt({ tip: 'agenti' }, 'agenti')); },
    async agent(id) { return cerut(await scurt({ tip: 'agent', id: String(id ?? '') }, 'agent')); },
    async comutaAgent(id, pornit) { return cerut(await scurt({ tip: 'comutaAgent', id: String(id), pornit: pornit === true }, 'agent-comutat')); },
    async echipa(ce, date) { return cerut(await scurt({ tip: 'echipa', ce: String(ce), date: date ?? {} }, 'echipa')); },
    async raport(id, vazut) { return cerut(await scurt({ tip: 'raport', ...(id ? { id: String(id) } : {}), vazut: vazut === true }, 'raport')); },
    async punte(ce, date) { return cerut(await scurt({ tip: 'punte', ce: String(ce), date: date ?? {} }, 'punte')); },
    async flux(ce, date) { return cerut(await scurt({ tip: 'flux', ce: String(ce), date: date ?? {} }, 'flux')); },
    async raportActiune(raport, id) { return cerut(await scurt({ tip: 'raportActiune', raport: String(raport), id: String(id) }, 'primit')); },
    // Aplicația Android (android.mjs): rezultatul unui pas cerut de Jarvis, rezumatul săptămânii în bucăți și starea telefonului, toate ca text JSON.
    async telefonRezultat(id, date) { return cerut(await scurt({ tip: 'telefon-rezultat', id, date }, 'primit')); },
    async telefonRaport({ id, parte, din, date }) { return cerut(await scurt({ tip: 'telefon-raport', id, parte, din, date }, 'primit')); },
    async telefonStare(info) { return cerut(await scurt({ tip: 'telefon-stare', info }, 'primit')); },
    // Funcțiile mici: panoul de costuri, bucățile unui fișier tras în chat.
    async mici(tip, date) { return cerut(await scurt({ tip, ...(date ?? {}) }, tip)); }, // răspunsul are același `tip` ca cererea
    // Studio (media.mjs): cereri cu mai multe răspunsuri, de exemplu bucățile unei previzualizări.
    flux(cerere) { return asculta(cerere); },
    mesaj({ text, autonom }) { return asculta({ tip: 'mesaj', text: String(text ?? ''), autonom: autonom === true }); },
    async acord(id, da) { await scurt({ tip: 'acord', id, da: da === true }); },
    async opreste() { await scurt({ tip: 'stop' }); },
    inchide() {
      inchis = true; clearInterval(ceas); oprire.abort(); for (const f of lucru.values()) f({ revocat: 0 });
      globalThis.removeEventListener?.('online', verifica); globalThis.removeEventListener?.('offline', offline); globalThis.document?.removeEventListener?.('visibilitychange', verifica);
    },
  };
}

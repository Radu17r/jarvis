// Clientul de pe PC al releului: câte un canal criptat cu fiecare telefon împerecheat.
// PC-ul nu deschide niciun port: el sună la releu, ridică cererile telefonului și trimite înapoi evenimentele.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as C from './web/cripto.mjs';
import { CERERI_TELEFON_MICI } from './setari-mici.mjs';

import { faraBom } from './json-sigur.mjs';
const VALABIL = 5 * 60_000, IMPERECHERE = 10 * 60_000, TTL = 10 * 60_000, CLAR_MAX = 180_000, TEXT_MAX = 40_000, PAUZE = [1, 2, 4, 8, 15, 30];
const marime = (x) => Buffer.byteLength(JSON.stringify(x));
// Un răspuns cinstit al releului are cel mult ~1,5 MB; peste 4 MB citirea se oprește (un releu stricat nu umple memoria lui Jarvis, QA S-E8).
const RASPUNS_MAX = 4 * 1024 * 1024;
async function jsonLimitat(r) {
  if (!r.body) return null;
  const cititor = r.body.getReader(), bucati = []; let n = 0;
  for (;;) { const { done, value } = await cititor.read(); if (done) break; n += value.length; if (n > RASPUNS_MAX) { await cititor.cancel().catch(() => {}); return null; } bucati.push(value); }
  try { return JSON.parse(Buffer.concat(bucati).toString('utf8')); } catch { return null; }
}
// Releul doar pe https (în afară de calculatorul local, la probe): invitația și tokenurile nu pleacă în clar (QA S-E10).
const adresaSigura = (u) => /^https:\/\/[^\s/]+/i.test(u) || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/i.test(u);

// Celelalte comenzi permise de pe telefon și câmpurile lor. Ce nu e aici nu ajunge mai departe.
const SCURTE = Object.assign(Object.create(null), { stare: {}, stop: {}, sesiune: {}, urmareste: { epoca: 'string', de: 'number' }, trimite: { id: 'string', text: 'string', autonom: 'boolean', conversatie: 'string', voce: 'string', fisiere: 'object' }, istoric: { inainte: 'number' }, autonom: { v: 'boolean' }, proiecte: {}, conversatii: { cautare: 'string' }, agenti: {}, agent: { id: 'string' }, comutaAgent: { id: 'string', pornit: 'boolean' },
  // Raportul săptămânal: citirea lui, o acțiune din el (PC-ul cere mereu acordul) și rezumatul strâns de telefon, ca text JSON.
  raport: { id: 'string', vazut: 'boolean' }, raportActiune: { raport: 'string', id: 'string' }, 'telefon-raport': { id: 'string', parte: 'number', din: 'number', date: 'string' },
  // Aplicația Android: rezultatul unui pas cerut de Jarvis și starea telefonului, tot ca text JSON (android/INTEGRARE_PC.md).
  'telefon-rezultat': { id: 'string', date: 'string' }, 'telefon-stare': { info: 'string' },
  // Setările (schimbarea vine ca text JSON), notele ținute minte, vocea lui Jarvis (sunetul pleacă în bucăți) și ce a învățat despre vorbire.
  setari: { pune: 'string' }, memorie: {}, voce: { text: 'string', limba: 'string', nume: 'string' }, vorbire: { sterge: 'string', adauga: 'string' },
  // Pagina Noaptea și briefingul, de pe telefon (punte-server.mjs hotărăște ce are voie telefonul).
  punte: { ce: 'string', date: 'object' },
  // Rețetele, „Fă tu în Claude Code” și cronologia pe proiect (flux-server.mjs hotărăște ce are voie telefonul).
  flux: { ce: 'string', date: 'object' } }, CERERI_TELEFON_MICI); // și funcțiile mici
SCURTE.media = { ce: 'string', date: 'object' }; // și Studioul: randări, previzualizări, discuri, filmare (media-server.mjs hotărăște ce are voie telefonul)
SCURTE.teren = { ce: 'string', date: 'object' }; // și Teren: carduri, note de filmare, ore, vreme, modul cască, telecomanda (teren-server.mjs hotărăște ce are voie telefonul)
SCURTE.atelier = { ce: 'string', date: 'object' }; // și Atelierul (atelier-server.mjs hotărăște ce are voie telefonul)
// M7: cheile legăturilor stau pe disc criptate (AES-256-GCM), cu o cheie ținută de Windows (DPAPI, config.cheieDisc). Un fișier vechi, în clar, se citește și se rescrie criptat.
export const criptatDisc = (cheie, text) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cheie, iv), o = Buffer.concat([c.update(text, 'utf8'), c.final()]); return JSON.stringify({ v: 2, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), date: o.toString('base64') }); };
export const decriptatDisc = (cheie, brut) => { const p = JSON.parse(brut); if (p?.v !== 2) return brut; if (!cheie) throw new Error('fără cheie'); const d = createDecipheriv('aes-256-gcm', cheie, Buffer.from(p.iv, 'base64')); d.setAuthTag(Buffer.from(p.tag, 'base64')); return Buffer.concat([d.update(Buffer.from(p.date, 'base64')), d.final()]).toString('utf8'); };
export function creeazaReleu({ dosar, url, invitatie, gestioneaza, laSchimbare, fetch: cerereHttp = globalThis.fetch, acum = Date.now, cheieDisc = null }) {
  const baza = String(url).replace(/\/+$/, ''), fisier = join(dosar, 'telefoane.json'), vii = new Map();
  let oprit = false, date = { v: 1, telefoane: [], deSters: [] }, ceasSalvare = null, ceasSters = null, inClar = false;
  // Cheile criptate pe disc și fără cheia Windows: releul nu pornește. Altfel telefoanele ar dispărea și cheile noi s-ar scrie în clar (QA S-E6).
  let brutDisc = null; try { brutDisc = faraBom(readFileSync(fisier, 'utf8')); } catch {}
  if (brutDisc && !cheieDisc) { let v2 = false; try { v2 = JSON.parse(brutDisc)?.v === 2; } catch {} if (v2) throw new Error('Cheile telefoanelor sunt criptate, iar cheia Windows nu a răspuns. Repornește Jarvis; telefoanele legate rămân la locul lor.'); }
  try { const brut = faraBom(readFileSync(fisier, 'utf8')), d = JSON.parse(decriptatDisc(cheieDisc, brut)); inClar = JSON.parse(brut)?.v === 1; if (d?.v === 1 && Array.isArray(d.telefoane)) date = { ...d, deSters: d.deSters ?? [] }; }
  catch (e) { if (e?.message !== 'ENOENT' && e?.code !== 'ENOENT') { try { renameSync(fisier, `${fisier}.necitit-${Date.now()}`); } catch {} } } // nu se poate citi (altă cheie): se păstrează deoparte, nu se suprascrie

  // Scriere întreagă sau deloc: o pană de curent nu lasă cheile pe jumătate.
  const salveaza = () => { clearTimeout(ceasSalvare); ceasSalvare = null; mkdirSync(dosar, { recursive: true }); writeFileSync(fisier + '.tmp', cheieDisc ? criptatDisc(cheieDisc, JSON.stringify(date)) : JSON.stringify(date), { mode: 0o600 }); renameSync(fisier + '.tmp', fisier); };
  const salveazaCurand = () => { if (!ceasSalvare) { ceasSalvare = setTimeout(() => { try { salveaza(); } catch {} }, 1000); ceasSalvare.unref(); } };
  const anunta = () => { try { laSchimbare?.(); } catch {} };
  const stareLeg = (v, ok) => { if (v.ok !== ok) { v.ok = ok; anunta(); } };

  async function cere(corp, antete, ms, semnal) {
    if (!adresaSigura(baza)) throw new Error('Adresa releului trebuie să înceapă cu https://.');
    const r = await cerereHttp(baza + '/api.php', { method: 'POST', headers: { 'content-type': 'application/json', ...antete }, body: JSON.stringify(corp), redirect: 'error', signal: semnal ? AbortSignal.any([AbortSignal.timeout(ms), semnal]) : AbortSignal.timeout(ms) });
    let j = null; try { j = await jsonLimitat(r); } catch {}
    return { cod: r.status, r: j };
  }
  const dormi = (v, ms, trezibil) => new Promise((gata) => {
    const sf = () => { clearTimeout(c); v.ctl.signal.removeEventListener('abort', sf); v.trezeste = null; gata(); }, c = setTimeout(sf, ms);
    v.ctl.signal.addEventListener('abort', sf); if (v.ctl.signal.aborted) sf(); else if (trezibil) v.trezeste = sf;
  });

  /* ---------- Spre telefon ---------- */
  // Un eveniment trebuie să încapă într-un singur plic; ce e prea lung se scurtează, nu se pierde în tăcere.
  function incape(x) {
    if (!x.e || marime(x) <= CLAR_MAX) return x;
    const e = Object.fromEntries(Object.entries(x.e).map(([k, val]) => [k, typeof val === 'string' && val.length > TEXT_MAX ? val.slice(0, TEXT_MAX) + '\n[… scurtat pentru telefon]' : val]));
    return marime(e) <= CLAR_MAX ? { c: x.c, e } : { c: x.c, e: { tip: 'eroare', mesaj: 'Un răspuns a fost prea mare pentru legătura cu telefonul.' } };
  }
  function pune(v, x) {
    const u = v.iesire.at(-1), text = (y) => y?.e?.tip === 'text' && typeof y.e.bucata === 'string' && Object.keys(y.e).length === 2;
    // Bucățile de text vecine se lipesc: pleacă împreună la următoarea cerere, nu câte una.
    if (text(x) && text(u) && u.c === x.c && u.e.bucata.length + x.e.bucata.length < TEXT_MAX) u.e = { tip: 'text', bucata: u.e.bucata + x.e.bucata };
    else { v.iesire.push(incape(x)); if (!text(x)) v.trezeste?.(); v.asteptare?.abort(); }
  }
  async function impacheteaza(v) {
    while (v.iesire.length && v.zbor.length < 4) {
      const l = []; let m = 0;
      while (v.iesire.length) { const k = marime(v.iesire[0]) + 1; if (l.length && m + k > CLAR_MAX) break; l.push(v.iesire.shift()); m += k; }
      const n = v.t.nT = C.urmator(v.t.nT, acum());
      v.zbor.push({ la: Date.now(), plic: await C.sigileaza(v.kT, v.t.canal, 'pt', n, { l }) });
      salveazaCurand();
    }
  }

  /* ---------- De la telefon ---------- */
  async function leaga(v, plic) {
    const t = v.t;
    try {
      const secret = C.dinB64(t.secret), ki = await C.cheiImperechere(t.canal, secret), d = (await C.desigileaza(ki.sprePc, t.canal, 'ip', plic)).date;
      if (typeof d?.c !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(d.c) || typeof t.nPc !== 'string') return; // fără angajamentul telefonului nu legăm (S-E1)
      const k = await C.cheiSesiune(t.canal, secret, await C.secretComun(t.privat, d.pub), C.dinB64(d.t));
      // Din clipa asta codul din QR nu mai deschide nimic: secretul lui se șterge, iar cheia nouă depinde și de telefon.
      // M6: legătura nouă așteaptă confirmarea pe calculator (codul scurt de pe ambele ecrane); până atunci telefonul nu poate cere nimic.
      // Codul apare abia după ce telefonul își arată numărul (vezi `primeste`); până atunci nu e nimic de confirmat.
      Object.assign(t, { stare: 'confirma', kTP: k.tp, kPT: k.pt, cod: null, cTel: d.c, nume: t.nume || String(d.nume ?? '').slice(0, 40) || 'Telefon', vazut: acum(), expira: acum() + IMPERECHERE });
      delete t.secret; delete t.privat;
      v.kT = await C.cheie(t.kPT); v.kP = await C.cheie(t.kTP);
      pune(v, { imp: 1, n: t.nPc }); anunta();
    } catch {} // un plic care nu se potrivește cu secretul din cod nu leagă nimic
  }

  async function primeste(v, m) {
    // Numărul de ordine al releului se crede doar dacă e un întreg mic, după cel de acum: un „2^53” trimis o dată nu mai blochează telefonul (QA S-E7).
    const t = v.t; if (!Number.isSafeInteger(m?.i) || !(m.i > t.idPrimit) || m.i > t.idPrimit + 1_000_000 || typeof m.d !== 'string') return;
    t.idPrimit = m.i; salveazaCurand();
    if (m.d.startsWith('imp.')) { if (t.stare === 'asteapta') { await leaga(v, m.d.slice(4)); salveaza(); } return; } // doar primul telefon
    if (t.stare !== 'legat' && t.stare !== 'confirma') return;
    let p; try { p = await C.desigileaza(v.kP, t.canal, 'tp', m.d); } catch { return; } // modificat pe drum sau scris cu altă cheie
    const { n, date: d } = p, ora = acum(), c = d?.c;
    if (n <= t.nP || t.respinse.includes(n) || typeof c !== 'string' || c.length > 32) return; // reluat
    if (n > ora + VALABIL) {
      // Ceasul telefonului e înainte. Ținem minte plicul, altfel ar putea fi reluat când îi vine ora.
      // Lista ține plicurile până trece fereastra lor; contorul sare înainte doar la peste 1000 (altfel 51 de cereri cu ceasul înainte ar bloca legătura, QA S-E5).
      t.respinse = t.respinse.filter((r) => r >= ora - VALABIL); t.respinse.push(n);
      if (t.respinse.length > 1000) { t.respinse.sort((a, b) => a - b); t.nP = Math.max(t.nP, t.respinse.shift()); }
      salveaza(); return pune(v, { c, refuz: 'viitor', ora });
    }
    // Contorul ajunge pe disc înainte de execuție: același plic, reluat după o repornire, e respins.
    t.nP = n; t.respinse = t.respinse.filter((r) => r > n); t.vazut = ora; salveaza();
    if (t.stare === 'confirma' && !t.cod) {
      // Telefonul își arată (cu contorul 1, nu cu ora: așa ora greșită a telefonului se vede la prima cerere adevărată) numărul la care s-a angajat; dacă nu se potrivește, legătura se strică (cineva s-a pus la mijloc).
      let bun = false; try { bun = typeof d.nt === 'string' && typeof t.cTel === 'string' && (await C.angajament(C.dinB64(d.nt))) === t.cTel; } catch {}
      if (!bun) return d.nt !== undefined ? scoate(v, true) : undefined;
      t.cod = await C.codScurt(t.kTP, t.kPT, t.nPc, d.nt); delete t.nPc; delete t.cTel; salveaza(); anunta(); return;
    }
    if (n < ora - VALABIL) return pune(v, { c, refuz: 'vechi', ora });
    if (t.stare === 'confirma') { pune(v, { c, e: { tip: 'eroare', mesaj: `Confirmă legătura pe calculator: acolo trebuie să apară codul ${t.cod}, același ca pe telefon.` } }); return pune(v, { c, sf: 1 }); } // a stat în coadă cât PC-ul era oprit, sau ceasul telefonului e în urmă
    if (d.intreb) return pune(v, { c, activ: v.lucru.has(c) ? 1 : 0 });
    // Tipul trebuie să fie text: o listă („["stare"]”) sau un obiect nu trec de lista permisă (QA S-E9).
    const q = d.cerere, bun = q && typeof q === 'object' && typeof q.tip === 'string' && ((q.tip === 'mesaj' && typeof q.text === 'string') || (q.tip === 'acord' && typeof q.id === 'string' && typeof q.da === 'boolean') || SCURTE[q.tip]);
    if (!bun || v.lucru.has(c) || v.lucru.size >= 20) return pune(v, { c, sf: 1 });
    // Doar câmpurile din contract ajung mai departe, orice ar mai fi pus telefonul în cerere.
    const cerere = q.tip === 'mesaj' ? { tip: 'mesaj', text: q.text, autonom: q.autonom === true } : q.tip === 'acord' ? { tip: 'acord', id: q.id, da: q.da } : { tip: q.tip, ...Object.fromEntries(Object.entries(SCURTE[q.tip]).flatMap(([k, fel]) => (typeof q[k] === fel ? [[k, q[k]]] : []))) };
    const emite = (e) => { if (v.lucru.has(c) && e && typeof e === 'object') pune(v, { c, e }); };
    const urmarire = cerere.tip === 'urmareste' ? 1 : 0; v.urmariri += urmarire;
    v.lucru.add(c); pune(v, { c, p: 1 }); if (!urmarire) anunta();
    Promise.resolve().then(() => gestioneaza(cerere, emite, v.ctl.signal))
      .catch((e) => emite({ tip: 'eroare', mesaj: 'A apărut o eroare pe calculator: ' + String(e?.message ?? e).slice(0, 300) }))
      .finally(() => { v.lucru.delete(c); v.urmariri -= urmarire; pune(v, { c, sf: 1 }); });
  }

  /* ---------- Bucla unui telefon: o singură cerere în curs ---------- */
  async function bucla(v) {
    const t = v.t; let rateu = 0;
    while (!v.ctl.signal.aborted) {
      if ((t.stare === 'asteapta' || t.stare === 'confirma') && acum() > t.expira) return scoate(v, true);
      // Textul se adună ~150 ms (1.9: era 300); primul text al unui răspuns pleacă pe loc. Orice alt eveniment pleacă la prima cerere liberă.
      if (v.iesire.length && v.iesire.every((x) => x.e?.tip === 'text')) { const lipi = Date.now() - v.textLa > 1500 ? 0 : 150, rest = lipi - (Date.now() - v.trimisLa); if (rest > 0) await dormi(v, rest, true); v.textLa = Date.now(); }
      const activ = v.lucru.size > 0 || v.iesire.length > 0 || v.zbor.length > 0;
      await impacheteaza(v);
      v.zbor = v.zbor.filter((z) => Date.now() - z.la < TTL);
      // Prima cerere (și prima după o pană) nu așteaptă: starea legăturii se află pe loc.
      // În repaus, o așteptare lungă la releu. În lucru, scurtă, ca evenimentele noi să plece repede; se lungește cât e liniște.
      // Un telefon care doar urmărește conversația (pagina deschisă, nimic în lucru) nu ține releul ocupat: așteptarea se lungește, iar un eveniment nou o întrerupe.
      const urmarit = v.urmariri === v.lucru.size, asteapta = v.ok !== true ? 0 : t.stare === 'asteapta' ? Math.max(0.2, Math.min(20, (t.expira - acum()) / 1000 + 0.3)) : !activ ? 20 : v.zbor.length ? 0.3 : Math.min(urmarit ? 20 : 2, 0.3 * 2 ** v.liniste), inceput = Date.now();
      const intrerupere = v.asteptare = asteapta > 0 && !v.zbor.length ? new AbortController() : null; if (v.iesire.length) intrerupere?.abort(); // 1.9: și așteptările scurte se întrerup la un eveniment nou
      let x;
      try { x = await cere({ a: 'schimb', canal: t.canal, rol: 'pc', trimite: v.zbor.map((z) => z.plic), confirm: t.idPrimit, asteapta }, { 'x-jarvis-token': t.tok }, (asteapta + 15) * 1000, intrerupere ? AbortSignal.any([v.ctl.signal, intrerupere.signal]) : v.ctl.signal); }
      catch { v.asteptare = null; if (v.ctl.signal.aborted) return; if (intrerupere?.signal.aborted) { v.liniste = 0; continue; } stareLeg(v, false); await dormi(v, PAUZE[Math.min(rateu++, 5)] * 1000); continue; }
      v.asteptare = null;
      // Doar refuzul scris de releu înseamnă că acest canal nu mai există (telefonul a renunțat sau releul l-a șters).
      if (x.cod === 403 && x.r?.eroare === 'refuzat') return scoate(v, false);
      if (x.cod === 413) v.zbor = [];
      if (x.cod !== 200 || !x.r?.ok) { stareLeg(v, false); await dormi(v, PAUZE[Math.min(rateu++, 5)] * 1000); continue; }
      rateu = 0; stareLeg(v, true);
      // Un răspuns ciudat al releului nu oprește bucla: doar o listă se citește, iar un mesaj care aruncă e sărit (QA S-E4).
      const trimise = v.zbor.length, primite = Array.isArray(x.r.mesaje) ? x.r.mesaje : []; v.zbor = []; if (trimise) v.trimisLa = Date.now();
      for (const m of primite) { try { await primeste(v, m); } catch {} }
      if (x.r.pereche > (t.vazut ?? 0)) { t.vazut = x.r.pereche; salveazaCurand(); }
      v.liniste = trimise || primite.length ? 0 : v.liniste + 1;
      if (!trimise && !primite.length && Date.now() - inceput < 150) await dormi(v, 300, true); // releul nu a așteptat: nu îl bombardăm
    }
  }
  function porneste(t) {
    const v = { t, ctl: new AbortController(), iesire: [], zbor: [], lucru: new Set(), urmariri: 0, asteptare: null, kT: null, kP: null, ok: null, liniste: 0, trimisLa: 0, textLa: 0, trezeste: null };
    vii.set(t.id, v);
    // Dacă bucla se oprește dintr-o eroare neașteptată, starea devine „fără internet” și bucla pornește din nou după o pauză (QA S-E4).
    (async () => { if (t.stare === 'legat' || t.stare === 'confirma') { v.kT = await C.cheie(t.kPT); v.kP = await C.cheie(t.kTP); }
      for (;;) { try { await bucla(v); return; } catch { if (v.ctl.signal.aborted) return; stareLeg(v, false); await dormi(v, 5000); if (v.ctl.signal.aborted) return; } } })().catch(() => {});
  }
  // Scos de aici = oprit pe loc: bucla moare, cheile dispar de pe disc, cererile în lucru primesc semnalul de oprire.
  function scoate(v, peReleu) {
    date.telefoane = date.telefoane.filter((x) => x !== v.t); vii.delete(v.t.id); v.ctl.abort();
    if (peReleu) date.deSters.push({ canal: v.t.canal, tok: v.t.tok, la: Date.now() });
    salveaza(); anunta();
    return peReleu ? curataReleul() : undefined;
  }
  // Ștergerea de pe releu se reîncearcă până reușește: fără ea, canalul ar rămâne acolo până la curățenia de 60 de zile.
  async function curataReleul() {
    clearTimeout(ceasSters); ceasSters = null;
    for (const s of [...date.deSters]) {
      let gata = Date.now() - s.la > 7 * 86_400_000;
      try { const x = await cere({ a: 'sterge', canal: s.canal }, { 'x-jarvis-token': s.tok }, 10_000); gata ||= x.cod === 200 || (x.cod === 403 && x.r?.eroare === 'refuzat'); } catch {}
      if (gata) { date.deSters = date.deSters.filter((y) => y !== s); salveaza(); }
    }
    if (date.deSters.length && !oprit) { ceasSters = setTimeout(() => curataReleul().catch(() => {}), 600_000); ceasSters.unref(); }
  }

  async function imperechere(nume) {
    if (oprit) throw new Error('Legătura cu telefonul este oprită.');
    if (!adresaSigura(baza)) throw new Error('Adresa releului trebuie să înceapă cu https://. Nu trimit invitația pe o legătură necriptată.');
    const canalO = C.aleator(8), secret = C.aleator(16), canal = C.b64(canalO), tok = await C.token(C.aleator(32), 'token-pc');
    const ki = await C.cheiImperechere(canal, secret), ec = await C.perecheEcdh(), nPc = C.aleator(32);
    let x;
    try { x = await cere({ a: 'creeaza', canal, tokPc: tok, tokImp: ki.token, cheie: await C.sigileaza(ki.spreTel, canal, 'it', 0, { pub: ec.public, c: await C.angajament(nPc) }) }, { 'x-jarvis-invitatie': C.b64(new TextEncoder().encode(String(invitatie ?? ''))) }, 15_000); }
    catch { throw new Error(`Nu am ajuns la ${baza.replace(/^https?:\/\//, '')}. Verifică internetul și încearcă din nou.`); }
    if (x.cod === 403) throw new Error('Releul a refuzat codul de invitație.');
    if (x.cod === 429) throw new Error('Prea multe încercări greșite. Așteaptă zece minute.');
    if (x.cod === 507) throw new Error('Releul este plin: prea multe telefoane legate.');
    if (x.cod !== 200 || !x.r?.ok) throw new Error(`Releul a răspuns cu o eroare (${x.cod}).`);
    // Expirarea o dă releul, dar socotită pe ceasul nostru, ca o diferență de oră să nu o lungească.
    const ramas = Math.min(IMPERECHERE, Number(x.r.expira - x.r.acum) || IMPERECHERE);
    const t = { id: canal, canal, nume: String(nume ?? '').slice(0, 40), creat: acum(), vazut: 0, stare: 'asteapta', expira: acum() + ramas, tok, secret: C.b64(secret), privat: ec.privat, nPc: C.b64(nPc), nT: 0, nP: 0, respinse: [], idPrimit: 0 };
    date.telefoane.push(t); salveaza(); porneste(t); anunta();
    return { id: t.id, link: `${baza}/#${C.scrieCod(canalO, secret)}`, expira: t.expira };
  }

  if (inClar && cheieDisc) { try { salveaza(); } catch {} } // M7: fișierul vechi, în clar, se rescrie criptat
  // Fără telefoane și fără împerechere în curs nu pornește nicio buclă, deci nicio cerere pe rețea.
  for (const t of date.telefoane) porneste(t);
  if (date.deSters.length) curataReleul().catch(() => {});

  return {
    dispozitive: () => date.telefoane.filter((t) => t.stare === 'legat').map(({ id, nume, creat, vazut }) => ({ id, nume, creat, vazut })),
    /** Legăturile noi care așteaptă confirmarea pe calculator, cu codul lor scurt (M6). */
    deConfirmat: () => date.telefoane.filter((t) => t.stare === 'confirma' && t.cod).map(({ id, nume, cod, expira }) => ({ id, nume, cod, expira })),
    /** Confirmarea de pe calculator: da = legătura începe să lucreze; nu = telefonul e scos pe loc. */
    async confirma(id, da) {
      const v = vii.get(id); if (!v || v.t.stare !== 'confirma' || !v.t.cod) throw new Error('Nu e nicio legătură de confirmat cu acest cod.');
      if (!da) return scoate(v, true);
      v.t.stare = 'legat'; delete v.t.expira; delete v.t.cod; delete v.t.nPc; delete v.t.cTel; salveaza(); anunta();
    },
    imperechere,
    async sterge(id) { const v = vii.get(id); if (v) await scoate(v, true); },
    stare: () => { const s = [...vii.values()]; return oprit || !s.length ? 'oprit' : s.some((v) => v.ok) ? 'conectat' : 'fara-internet'; },
    opreste() { oprit = true; clearTimeout(ceasSters); for (const v of vii.values()) v.ctl.abort(); vii.clear(); if (ceasSalvare) { try { salveaza(); } catch {} } },
  };
}

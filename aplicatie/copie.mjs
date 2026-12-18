// Copia de siguranță: memoria, setările, istoricul și proiectele lui Jarvis într-un singur zip criptat (AES-256, formatul WinZip AE-2, deci se deschide și cu 7-Zip).
// Parola o alege omul și nu se păstrează nicăieri. Pentru copia automată săptămânală se ține doar o cheie publică făcută din parolă:
// cu ea se poate închide o copie, dar nu se poate deschide niciuna. Cheile API intră doar dacă se cere, și niciodată în copia automată.
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, pbkdf2Sync, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { PRIVAT, config } from './config.mjs';

import { eSecret } from './clase-actiuni.mjs';
import { parseJson } from './json-sigur.mjs';
const STARE = join(PRIVAT, 'copie.json'), IMPLICIT = join(PRIVAT, 'copii');
const VERSIUNE = (() => { try { return parseJson(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'package.json'), 'utf8')).version; } catch { return '?'; } })();
export const PAROLA_MIN = 8, SAPTAMANA = 7 * 864e5, PASTREZ_AUTO = 8;
const FISIER_MAX = 1024 ** 3; // un fișier mai mare de 1 GB nu intră în copie
// Ce intră: tot folderul de date al lui Jarvis (QA D15: orele, notele, mementourile, rețetele, locurile, programările, vorbirea), în afară de
// chei și legături (telefoane, releu, cheia paginii, cheile DPAPI), cache-uri, motoarele descărcate, conversațiile vechi importate, copiile însele
// și fișierele de lucru (.nou, .stricat, jurnale). Toate acestea se refac pe calculatorul nou.
const DOSARE_AFARA = new Set(['motoare', 'copii', 'inainte-de-restaurare', 'conversatii', 'voce-cache', 'cache', 'descarcari', 'claude', 'lucru', 'node_modules', 'tmp', 'temp']);
const FISIER_AFARA = (n) => eSecret('\\' + n) || /(^|\/)(port\.txt|lacat|.*\.(nou|log|tmp|lock|bak)|.*\.stricat[^/]*|copie\.json)$/i.test(n);
const PERMIS = (n) => ['manifest.json', 'chei.json', 'proiecte/registru.md', 'proiecte/taskuri.md'].includes(n) || (!DOSARE_AFARA.has(n.split('/')[0]) && !FISIER_AFARA(n));

/* ---------- Zip cu AES-256 (AE-2) ---------- */
const SEMN = { local: 0x04034b50, central: 0x02014b50, sfarsit: 0x06054b50 };
/** AES în modul CTR cu numărătorul scris de la coadă la cap, pornit de la 1, cum cere formatul. */
function ctr(cheie, date) {
  const blocuri = Math.ceil(date.length / 16), nr = Buffer.alloc(blocuri * 16);
  for (let i = 0; i < blocuri; i++) nr.writeUInt32LE(i + 1, i * 16); // sub 64 GB ajung primii 4 octeți
  const c = createCipheriv('aes-256-ecb', cheie, null); c.setAutoPadding(false);
  const sir = Buffer.concat([c.update(nr), c.final()]), r = Buffer.allocUnsafe(date.length);
  for (let i = 0; i < date.length; i++) r[i] = date[i] ^ sir[i];
  return r;
}
const chei = (parola, sare) => { const k = pbkdf2Sync(Buffer.from(String(parola), 'utf8'), sare, 1000, 66, 'sha1'); return { cripta: k.subarray(0, 32), semn: k.subarray(32, 64), proba: k.subarray(64, 66) }; };
const dataDos = (d) => ({ ora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), zi: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() });
const EXTRA_AES = (metoda) => { const b = Buffer.alloc(11); b.writeUInt16LE(0x9901, 0); b.writeUInt16LE(7, 2); b.writeUInt16LE(2, 4); b.write('AE', 6, 'latin1'); b[8] = 3; b.writeUInt16LE(metoda, 9); return b; };

/** Face zipul. `intrari`: [{ nume, date: Buffer }]. `comentariu` e text la vedere (acolo stă plicul copiei automate). */
export function faZip(intrari, parola, { comentariu = '', acum = new Date() } = {}) {
  const parti = [], central = [], { ora, zi } = dataDos(acum); let loc = 0;
  for (const { nume, date } of intrari) {
    const strans = deflateRawSync(date, { level: 6 }), metoda = strans.length < date.length ? 8 : 0, clar = metoda ? strans : date;
    const sare = randomBytes(16), k = chei(parola, sare), cifrat = ctr(k.cripta, clar), mac = createHmac('sha1', k.semn).update(cifrat).digest().subarray(0, 10);
    const corp = Buffer.concat([sare, k.proba, cifrat, mac]), n = Buffer.from(nume, 'utf8'), extra = EXTRA_AES(metoda);
    const cap = Buffer.alloc(30); cap.writeUInt32LE(SEMN.local, 0); cap.writeUInt16LE(51, 4); cap.writeUInt16LE(0x0801, 6); cap.writeUInt16LE(99, 8); cap.writeUInt16LE(ora, 10); cap.writeUInt16LE(zi, 12);
    cap.writeUInt32LE(0, 14); cap.writeUInt32LE(corp.length, 18); cap.writeUInt32LE(date.length, 22); cap.writeUInt16LE(n.length, 26); cap.writeUInt16LE(extra.length, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(SEMN.central, 0); c.writeUInt16LE(51, 4); cap.copy(c, 6, 4, 30); c.writeUInt32LE(loc, 42);
    parti.push(cap, n, extra, corp); central.push(c, n, extra); loc += 30 + n.length + extra.length + corp.length;
  }
  const dir = Buffer.concat(central), com = Buffer.from(comentariu, 'utf8'), sf = Buffer.alloc(22);
  sf.writeUInt32LE(SEMN.sfarsit, 0); sf.writeUInt16LE(intrari.length, 8); sf.writeUInt16LE(intrari.length, 10); sf.writeUInt32LE(dir.length, 12); sf.writeUInt32LE(loc, 16); sf.writeUInt16LE(com.length, 20);
  return Buffer.concat([...parti, dir, sf, com]);
}

const gresit = (m) => Object.assign(new Error(m), { pentruOm: true });
/** Cuprinsul unui zip: comentariul și intrările, încă închise. */
function cuprins(zip) {
  let s = -1; for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) if (zip.readUInt32LE(i) === SEMN.sfarsit) { s = i; break; }
  if (s < 0) throw gresit('Fișierul nu e o copie de siguranță Jarvis.');
  const cate = zip.readUInt16LE(s + 10), comentariu = zip.subarray(s + 22, s + 22 + zip.readUInt16LE(s + 20)).toString('utf8'), intrari = []; let p = zip.readUInt32LE(s + 16);
  for (let i = 0; i < cate; i++) {
    if (p + 46 > zip.length || zip.readUInt32LE(p) !== SEMN.central) throw gresit('Copia e stricată.');
    const lNume = zip.readUInt16LE(p + 28), lExtra = zip.readUInt16LE(p + 30), lCom = zip.readUInt16LE(p + 32), extra = zip.subarray(p + 46 + lNume, p + 46 + lNume + lExtra);
    intrari.push({ nume: zip.subarray(p + 46, p + 46 + lNume).toString('utf8'), metoda: zip.readUInt16LE(p + 10), stransa: zip.readUInt32LE(p + 20), marime: zip.readUInt32LE(p + 24), loc: zip.readUInt32LE(p + 42), extra });
    p += 46 + lNume + lExtra + lCom;
  }
  return { comentariu, intrari };
}
/** Deschide zipul cu parola. Întoarce [{ nume, date }]. Parola greșită și fișierul modificat dau erori pe înțelesul omului. */
export function citesteZip(zip, parola) {
  const { intrari } = cuprins(zip), r = [];
  for (const e of intrari) {
    if (e.metoda !== 99 || e.extra.length < 11 || e.extra.readUInt16LE(0) !== 0x9901 || e.extra[8] !== 3) throw gresit('Copia nu e criptată cum o face Jarvis.');
    const lNume = zip.readUInt16LE(e.loc + 26), lExtra = zip.readUInt16LE(e.loc + 28), d = e.loc + 30 + lNume + lExtra, corp = zip.subarray(d, d + e.stransa);
    if (zip.readUInt32LE(e.loc) !== SEMN.local || corp.length !== e.stransa || corp.length < 28) throw gresit('Copia e stricată.');
    const k = chei(parola, corp.subarray(0, 16)); if (!timingSafeEqual(k.proba, corp.subarray(16, 18))) throw gresit('Parola nu e bună.');
    const cifrat = corp.subarray(18, corp.length - 10), mac = createHmac('sha1', k.semn).update(cifrat).digest().subarray(0, 10);
    if (!timingSafeEqual(mac, corp.subarray(corp.length - 10))) throw gresit('Parola nu e bună sau copia a fost modificată.');
    const clar = ctr(k.cripta, cifrat), metoda = e.extra.readUInt16LE(9);
    let date; try { date = metoda === 8 ? inflateRawSync(clar, { maxOutputLength: Math.max(1, e.marime) }) : clar; } catch { throw gresit('Copia e stricată.'); }
    if (date.length !== e.marime) throw gresit('Copia e stricată.');
    r.push({ nume: e.nume, date });
  }
  return r;
}

/* ---------- Plicul copiei automate: parola nu se păstrează, doar o cheie publică făcută din ea ---------- */
const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex'), MARCA = 'jarvis-copie:1:';
const cheiePrivata = (parola, sare) => createPrivateKey({ key: Buffer.concat([PKCS8_X25519, scryptSync(Buffer.from(String(parola), 'utf8'), sare, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })]), format: 'der', type: 'pkcs8' });
const cheieComuna = (privata, publica, efemera) => createHash('sha256').update(diffieHellman({ privateKey: privata, publicKey: publica })).update(efemera).update('jarvis-copie').digest();
/** Din parolă: ce se păstrează pentru copia automată (sarea și cheia publică). */
export function faCheiePublica(parola) {
  const sare = randomBytes(16), pub = createPublicKey(cheiePrivata(parola, sare)).export({ type: 'spki', format: 'der' });
  return { sare: sare.toString('base64'), pub: pub.toString('base64') };
}
/** O parolă de zip făcută pe loc și plicul ei, pe care îl deschide doar parola omului. */
function inchidePlic({ sare, pub }) {
  const ef = generateKeyPairSync('x25519'), efPub = ef.publicKey.export({ type: 'spki', format: 'der' }), parolaZip = randomBytes(24).toString('base64url');
  const k = cheieComuna(ef.privateKey, createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' }), efPub), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv);
  const cifrat = Buffer.concat([c.update(parolaZip, 'utf8'), c.final()]);
  return { parolaZip, comentariu: MARCA + Buffer.from(JSON.stringify({ sare, ef: efPub.toString('base64'), iv: iv.toString('base64'), c: cifrat.toString('base64'), semn: c.getAuthTag().toString('base64') })).toString('base64') };
}
function deschidePlic(comentariu, parola) {
  let p; try { p = JSON.parse(Buffer.from(comentariu.slice(MARCA.length), 'base64').toString('utf8')); } catch { throw gresit('Copia e stricată.'); }
  try {
    const efPub = Buffer.from(p.ef, 'base64'), k = cheieComuna(cheiePrivata(parola, Buffer.from(p.sare, 'base64')), createPublicKey({ key: efPub, format: 'der', type: 'spki' }), efPub);
    const d = createDecipheriv('aes-256-gcm', k, Buffer.from(p.iv, 'base64')); d.setAuthTag(Buffer.from(p.semn, 'base64'));
    return Buffer.concat([d.update(Buffer.from(p.c, 'base64')), d.final()]).toString('utf8');
  } catch { throw gresit('Parola nu e bună.'); }
}

/* ---------- Ce intră în copie ---------- */
function dinDosar(baza, rel, lista) {
  let intrari = []; try { intrari = readdirSync(rel ? join(baza, rel) : baza, { withFileTypes: true }); } catch { return; }
  for (const e of intrari) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!(rel === '' && DOSARE_AFARA.has(e.name))) dinDosar(baza, r, lista); }
    else if (e.isFile() && PERMIS(r) && !['manifest.json', 'chei.json'].includes(r)) { try { if (statSync(join(baza, r)).size <= FISIER_MAX) lista.push({ nume: r, date: readFileSync(join(baza, r)) }); } catch {} }
  }
}
/** Strânge fișierele. `chei`: { claude, chatgpt } în clar, doar dacă omul a bifat; ajung numai în zipul criptat. */
export function aduna({ chei: cheiApi = null, dosar = PRIVAT, acum = new Date() } = {}) {
  const lista = [];
  dinDosar(dosar, '', lista);
  // Registrul de proiecte și lista de taskuri ale proprietarului stau în afara folderului de date; intră ca fișiere, ca să poată fi mutate.
  const p = config().personal ?? {};
  for (const [nume, cale] of [['proiecte/registru.md', p.proiecte], ['proiecte/taskuri.md', p.taskuri]]) if (cale && existsSync(cale) && statSync(cale).size <= FISIER_MAX) lista.push({ nume, date: readFileSync(cale) });
  const cuChei = !!cheiApi && Object.values(cheiApi).some(Boolean);
  if (cuChei) lista.push({ nume: 'chei.json', date: Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(cheiApi).filter(([, v]) => v)))) });
  lista.unshift({ nume: 'manifest.json', date: Buffer.from(JSON.stringify({ aplicatie: 'jarvis', versiune: VERSIUNE, facut: acum.toISOString(), cuChei, fisiere: lista.map((x) => x.nume) }, null, 1)) });
  return lista;
}

/* ---------- Starea și setările copiei (doar pe calculator) ---------- */
const citeste = () => { try { return { folder: '', auto: true, ...parseJson(readFileSync(STARE, 'utf8')) }; } catch { return { folder: '', auto: true }; } };
const scrie = (s) => { writeFileSync(STARE + '.nou', JSON.stringify(s)); renameSync(STARE + '.nou', STARE); return s; };
const folderul = (s = citeste()) => s.folder || IMPLICIT;
const E_COPIE = /^jarvis-copie-(auto-)?\d{4}-\d\d-\d\d-\d{4,6}\.zip$/;
/** Zipul e întreg: are sfârșitul, cuprinsul și fiecare intrare în marginile fișierului (o copie tăiată de un disc plin nu e). */
function intreaga(fisier) {
  try { const z = readFileSync(fisier), { intrari } = cuprins(z); return intrari.length > 0 && intrari.every((e) => e.loc + 30 <= z.length && z.readUInt32LE(e.loc) === SEMN.local && e.loc + 30 + z.readUInt16LE(e.loc + 26) + z.readUInt16LE(e.loc + 28) + e.stransa <= z.length); } catch { return false; }
}
/** Scrie copia, o redeschide și o verifică; o copie care nu se deschide întreagă se șterge și dă eroare. */
function scrieVerificat(fisier, zip, parola, cate) {
  writeFileSync(fisier + '.nou', zip);
  try { if (citesteZip(readFileSync(fisier + '.nou'), parola).length !== cate) throw 0; renameSync(fisier + '.nou', fisier); }
  catch { rmSync(fisier + '.nou', { force: true }); throw gresit('Copia nu s-a scris întreagă (poate discul e plin). Nu am păstrat-o; încearcă din nou sau alege alt folder.'); }
}
function copiile(folder) {
  try { return readdirSync(folder).filter((n) => E_COPIE.test(n)).map((n) => { const st = statSync(join(folder, n)); return { nume: n, la: st.mtimeMs, marime: st.size, auto: n.includes('-auto-') }; }).sort((a, b) => b.la - a.la); } catch { return []; }
}
export function stareCopie() {
  const s = citeste(), folder = folderul(s), l = copiile(folder);
  return { tip: 'copie', folder, implicit: !s.folder, auto: s.auto !== false, areParola: !!s.pub, ultima: l[0]?.la ?? null, copii: l.slice(0, 5), parolaMin: PAROLA_MIN };
}
function verificaFolder(f) {
  const c = String(f ?? '').trim().replace(/^"|"$/g, ''); if (!c) return '';
  if (!isAbsolute(c) || parse(resolve(c)).root === resolve(c)) throw gresit('Scrie calea completă a unui folder, de exemplu D:\\Copii\\Jarvis.');
  try { mkdirSync(resolve(c), { recursive: true }); } catch { throw gresit('Nu pot crea folderul acesta. Alege altul.'); }
  return resolve(c);
}
const verificaParola = (p) => { if (typeof p !== 'string' || p.length < PAROLA_MIN || p.length > 200) throw gresit(`Parola trebuie să aibă cel puțin ${PAROLA_MIN} caractere.`); return p; };
/** Schimbă folderul, pornește sau oprește copia automată, pune sau șterge parola ei. */
export function puneCopie({ folder, auto, parola, faraParola } = {}) {
  const s = citeste();
  if (folder !== undefined) s.folder = verificaFolder(folder);
  if (auto !== undefined) { if (typeof auto !== 'boolean') throw gresit('Copia automată poate fi doar pornită sau oprită.'); s.auto = auto; }
  if (parola !== undefined) Object.assign(s, faCheiePublica(verificaParola(parola)));
  if (faraParola === true) { delete s.pub; delete s.sare; }
  scrie(s); return stareCopie();
}

/* ---------- Export ---------- */
const numeFisier = (acum, auto) => `jarvis-copie-${auto ? 'auto-' : ''}${acum.toLocaleDateString('sv-SE')}-${String(acum.getHours()).padStart(2, '0')}${String(acum.getMinutes()).padStart(2, '0')}${String(acum.getSeconds()).padStart(2, '0')}.zip`;
/** Copia cerută de om: parola lui închide zipul direct, deci se deschide și cu 7-Zip. */
export function exporta({ parola, chei: cheiApi = null, acum = new Date() } = {}) {
  verificaParola(parola); const folder = folderul(); mkdirSync(folder, { recursive: true });
  const lista = aduna({ chei: cheiApi, acum }), fisier = join(folder, numeFisier(acum, false));
  scrieVerificat(fisier, faZip(lista, parola, { acum }), parola, lista.length);
  return { ...stareCopie(), fisier, fisiere: lista.length, cuChei: lista.some((x) => x.nume === 'chei.json') };
}
/** Copia automată: fără chei API, închisă cu o parolă făcută pe loc, pusă în plicul pe care îl deschide doar parola omului. Păstrează ultimele opt. */
export function exportaAuto({ acum = new Date() } = {}) {
  const s = citeste(); if (!s.pub) return null;
  const folder = folderul(s); mkdirSync(folder, { recursive: true });
  const { parolaZip, comentariu } = inchidePlic(s), fisier = join(folder, numeFisier(acum, true));
  const lista = aduna({ acum }); scrieVerificat(fisier, faZip(lista, parolaZip, { comentariu, acum }), parolaZip, lista.length);
  // Doar copiile întregi se socotesc între cele opt păstrate: una tăiată nu împinge afară una bună.
  for (const v of copiile(folder).filter((x) => x.auto && intreaga(join(folder, x.nume))).slice(PASTREZ_AUTO)) rmSync(join(folder, v.nume), { force: true });
  return fisier;
}
/** E timpul pentru copia săptămânii? */
export function trebuieAuto(acum = Date.now()) {
  const s = citeste(); if (s.auto === false || !s.pub) return false;
  const f = folderul(s), ultima = copiile(f).find((x) => x.auto && intreaga(join(f, x.nume)))?.la ?? 0;
  return acum - ultima >= SAPTAMANA;
}
export function pornesteCopie(jurnal = console.error) {
  const pas = () => { try { if (trebuieAuto()) exportaAuto(); } catch (e) { jurnal(e); } };
  const intai = setTimeout(pas, 5 * 60_000), ceas = setInterval(pas, 3600_000); intai.unref(); ceas.unref();
  return { acum: pas, opreste: () => { clearTimeout(intai); clearInterval(ceas); } };
}

/* ---------- Restaurare ---------- */
/**
 * Pune la loc ce e în copie. Ce era înainte se mută în „inainte-de-restaurare”, nu se șterge.
 * `scrieCheia(motor, valoare)` păstrează o cheie API criptată pentru acest calculator; `dupa()` e chemat la sfârșit (serverul își recitește configurarea).
 */
export async function restaureaza({ fisier, parola, scrieCheia = null, dupa = null, dosar = PRIVAT, acum = new Date() } = {}) {
  const cale = String(fisier ?? '').trim().replace(/^"|"$/g, '');
  if (!isAbsolute(cale) || !existsSync(cale) || !statSync(cale).isFile()) throw gresit('Nu găsesc fișierul copiei.');
  if (statSync(cale).size > 2 * FISIER_MAX) throw gresit('Fișierul e prea mare ca să fie o copie Jarvis.');
  if (typeof parola !== 'string' || !parola) throw gresit('Scrie parola copiei.');
  const zip = readFileSync(cale), { comentariu } = cuprins(zip), intrari = citesteZip(zip, comentariu.startsWith(MARCA) ? deschidePlic(comentariu, parola) : parola);
  const dupaNume = new Map(intrari.map((x) => [x.nume, x.date]));
  let manifest; try { manifest = parseJson(dupaNume.get('manifest.json')); } catch { manifest = null; }
  if (manifest?.aplicatie !== 'jarvis') throw gresit('Fișierul nu e o copie de siguranță Jarvis.');
  for (const n of dupaNume.keys()) if (!PERMIS(n) || n.includes('..') || n.includes('\\') || n.startsWith('/') || n.includes(':')) throw gresit('Copia are fișiere pe care nu le cunosc. Nu am atins nimic.');

  const vechi = join(dosar, 'inainte-de-restaurare', acum.toISOString().replace(/[:.]/g, '-'));
  const pune = (rel, date) => {
    const tinta = join(dosar, rel);
    if (existsSync(tinta)) { mkdirSync(dirname(join(vechi, rel)), { recursive: true }); copyFileSync(tinta, join(vechi, rel)); }
    mkdirSync(dirname(tinta), { recursive: true }); writeFileSync(tinta + '.nou', date); renameSync(tinta + '.nou', tinta);
  };
  // Configurarea: folderul de lucru rămâne cel din copie doar dacă poate exista și aici; registrele proprietarului care lipsesc aici se pun în folderul de date.
  let cfg = null; try { cfg = parseJson(dupaNume.get('config.json')); } catch {}
  if (cfg && typeof cfg === 'object') {
    const acumCfg = existsSync(join(dosar, 'config.json')) ? (() => { try { return parseJson(readFileSync(join(dosar, 'config.json'), 'utf8')); } catch { return {}; } })() : {};
    let folder = cfg.folder; try { if (!folder || !isAbsolute(folder)) throw 0; mkdirSync(folder, { recursive: true }); } catch { folder = acumCfg.folder ?? ''; }
    cfg.folder = folder;
    // O copie poate veni de la altcineva (M5): setările trec prin aceleași verificări ca din pagină; comanda de pornire a vocii, Autonom și partea „personal”
    // rămân cele de pe calculatorul acesta (partea „personal” vine din copie doar dacă instalarea de aici o are deja: proprietarul mutat pe alt calculator).
    { const { verificaSetari, IMPLICITE } = await import('./setari.mjs');
      let s = {}; try { const brut = cfg.setari && typeof cfg.setari === 'object' && !Array.isArray(cfg.setari) ? structuredClone(cfg.setari) : {}; if (brut.local && typeof brut.local === 'object') delete brut.local.pornesteVoce; s = verificaSetari(brut, { acum: structuredClone(IMPLICITE) }); } catch { s = acumCfg.setari ?? {}; }
      s.local = { ...(s.local ?? {}), pornesteVoce: acumCfg.setari?.local?.pornesteVoce ?? '' }; cfg.setari = s;
      cfg.autonom = acumCfg.liberV === 2 ? acumCfg.autonom === true : true; cfg.liberV = 2; // cât de liber lucrează rămâne cel de aici (o configurare de dinainte de 2.0.5 trece pe Autonom)
      if (!acumCfg.personal) delete cfg.personal; }
    if (cfg.personal && typeof cfg.personal === 'object') for (const [cheie, nume] of [['proiecte', 'proiecte/registru.md'], ['taskuri', 'proiecte/taskuri.md']]) {
      if (cfg.personal[cheie] && !existsSync(cfg.personal[cheie]) && dupaNume.has(nume)) { pune(nume, dupaNume.get(nume)); cfg.personal[cheie] = join(dosar, nume); }
    }
    pune('config.json', Buffer.from(JSON.stringify(cfg, null, 2)));
  }
  let puse = cfg ? 1 : 0;
  for (const [n, date] of dupaNume) { if (['manifest.json', 'config.json', 'chei.json'].includes(n) || n.startsWith('proiecte/')) continue; pune(n, date); puse++; }
  let cheiPuse = 0;
  if (dupaNume.has('chei.json') && scrieCheia) { let k = {}; try { k = JSON.parse(dupaNume.get('chei.json').toString('utf8')); } catch {} for (const m of ['claude', 'chatgpt']) if (typeof k[m] === 'string' && /^sk-[\w-]{20,300}$/.test(k[m])) { await scrieCheia(m, k[m]); cheiPuse++; } }
  await dupa?.();
  return { tip: 'copie-restaurata', fisiere: puse, chei: cheiPuse, din: manifest.facut ?? null, versiune: manifest.versiune ?? '' };
}

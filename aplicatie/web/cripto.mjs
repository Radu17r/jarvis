// Criptarea comună PC + telefon. Doar WebCrypto, ca același fișier să meargă și în Node, și în browser.
const s = globalThis.crypto.subtle, te = new TextEncoder(), td = new TextDecoder();
const VERSIUNE = 'jarvis/1', P256 = { name: 'ECDH', namedCurve: 'P-256' };

export const aleator = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const lipeste = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
// base64url fără „=": intră în linkuri, în JSON și în antete fără nicio altă codare.
export const b64 = (o) => { let t = ''; for (let i = 0; i < o.length; i += 0x8000) t += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const dinB64 = (t) => { if (typeof t !== 'string' || !/^[A-Za-z0-9_-]*$/.test(t) || t.length % 4 === 1) throw new Error('base64'); const b = atob(t.replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };

export async function hkdf(secret, sare, info, n = 32) {
  const k = await s.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await s.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sare, info: te.encode(`${VERSIUNE} ${info}`) }, k, n * 8));
}
export const cheie = (brut) => s.importKey('raw', typeof brut === 'string' ? dinB64(brut) : brut, 'AES-GCM', false, ['encrypt', 'decrypt']);
export const token = async (secret, info) => b64(await hkdf(secret, new Uint8Array(0), info));

// Codul din QR: 8 octeți id de canal + 16 octeți secret = 32 de caractere. Stă doar în fragmentul linkului.
export const scrieCod = (canal, secret) => b64(lipeste(canal, secret));
export function citesteCod(text) {
  const t = String(text ?? '').trim(), c = (t.includes('#') ? t.slice(t.lastIndexOf('#') + 1) : t).replace(/\s+/g, '');
  let o = null; try { o = dinB64(c); } catch {}
  if (o?.length !== 24) throw new Error('Codul nu este întreg. Copiază tot linkul de pe PC și lipește-l din nou.');
  return { canal: b64(o.subarray(0, 8)), secret: o.slice(8) };
}

// Din secretul din cod ies trei lucruri separate: câte o cheie pe direcție și tokenul cu care telefonul se prezintă o singură dată la releu.
export async function cheiImperechere(canal, secret) {
  const o = await hkdf(secret, dinB64(canal), 'imperechere', 96);
  return { spreTel: await cheie(o.subarray(0, 32)), sprePc: await cheie(o.subarray(32, 64)), token: b64(o.subarray(64)) };
}
export async function perecheEcdh() {
  const p = await s.generateKey(P256, true, ['deriveBits']);
  return { privat: b64(new Uint8Array(await s.exportKey('pkcs8', p.privateKey))), public: b64(new Uint8Array(await s.exportKey('raw', p.publicKey))) };
}
export async function secretComun(privat, publicStrain) {
  const a = await s.importKey('pkcs8', dinB64(privat), P256, false, ['deriveBits']), b = await s.importKey('raw', dinB64(publicStrain), P256, false, []);
  return new Uint8Array(await s.deriveBits({ name: 'ECDH', public: b }, a, 256));
}
// Cheia de lucru amestecă schimbul ECDH cu secretul din cod și cu al telefonului: o poză ulterioară a codului,
// chiar împreună cu tot ce a trecut prin releu, nu ajunge pentru a o reface.
export async function cheiSesiune(canal, secret, comun, secretTel) {
  const o = await hkdf(lipeste(comun, secret, secretTel), dinB64(canal), 'sesiune', 64);
  return { tp: b64(o.subarray(0, 32)), pt: b64(o.subarray(32)) };
}

// Angajamentul la un număr aleator (S-E1): fiecare parte își fixează numărul înainte să-l vadă pe al celeilalte și îl arată abia după.
export const angajament = async (nonce) => b64(new Uint8Array(await s.digest('SHA-256', lipeste(te.encode(`${VERSIUNE}|angajament|`), nonce))));
// M6: codul scurt al legăturii, din cheile de sesiune și din numerele aleatoare ale ambelor părți. Apare pe telefon și pe calculator; omul îl confirmă pe calculator.
// S-E1: înainte codul era doar un hash al cheilor, iar cine vedea QR-ul și ținea releul putea încerca chei până ieșea același cod pe ambele ecrane.
// Acum calculatorul se angajează la numărul lui (nPc) înainte ca telefonul să trimită ceva, iar telefonul la al lui (nTel) înainte să-l primească pe cel al
// calculatorului; numerele se arată abia după. Un om-la-mijloc trebuie să-și aleagă cheile înainte să afle ce cod iese, deci are o șansă la un milion.
export async function codScurt(kTP, kPT, nPc = '', nTel = '') {
  const h = new Uint8Array(await s.digest('SHA-256', te.encode(`${VERSIUNE}|cod|${kTP}|${kPT}|${nPc}|${nTel}`))), n = new DataView(h.buffer).getUint32(0) % 1_000_000, t = String(n).padStart(6, '0');
  return t.slice(0, 3) + ' ' + t.slice(3);
}

// Contor bazat pe timp, strict crescător: spune și cât de vechi e mesajul, și că nu a mai fost văzut.
export const urmator = (ultim, acum = Date.now()) => Math.max(Math.floor(acum), (ultim || 0) + 1);
const aad = (canal, dir, n) => te.encode(`${VERSIUNE}|${canal}|${dir}|${n}`);

// Plic = contor (8 octeți) + IV aleator (12) + text criptat cu etichetă. Direcții: tp telefon→PC, pt PC→telefon, ip și it la împerechere.
export async function sigileaza(k, canal, dir, n, date) {
  const cap = new Uint8Array(20), iv = aleator(12); new DataView(cap.buffer).setBigUint64(0, BigInt(n)); cap.set(iv, 8);
  return b64(lipeste(cap, new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv, additionalData: aad(canal, dir, n) }, k, te.encode(JSON.stringify(date))))));
}
export async function desigileaza(k, canal, dir, plic) {
  const o = dinB64(plic); if (o.length < 36) throw new Error('plic scurt');
  const n = Number(new DataView(o.buffer, o.byteOffset, 8).getBigUint64(0)); if (!Number.isSafeInteger(n)) throw new Error('contor');
  const clar = await s.decrypt({ name: 'AES-GCM', iv: o.subarray(8, 20), additionalData: aad(canal, dir, n) }, k, o.subarray(20));
  return { n, date: JSON.parse(td.decode(clar)) };
}

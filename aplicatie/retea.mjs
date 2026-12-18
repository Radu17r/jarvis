// Internetul: o verificare ieftină dacă se ajunge la serviciul motorului și coada cererilor care așteaptă întoarcerea lui.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT, config } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
/* ---------- Se ajunge la internet? ---------- */
// O cerere HEAD la serviciul motorului ales. Orice răspuns, chiar și o eroare HTTP, înseamnă că se ajunge acolo.
// JARVIS_NET_URL schimbă adresa verificată (teste, rețele care blochează adresa obișnuită).
const ADRESE = { claude: 'https://api.anthropic.com/', chatgpt: 'https://api.openai.com/' };
const adresa = () => process.env.JARVIS_NET_URL || ADRESE[config().motor] || ADRESE.claude;
const PROASPAT = 45_000, CAZUT = 8_000, RABDARE = 2500;
let st = { online: true, la: 0 }, inCurs = null, ascultatori = new Set();

const oData = async () => { try { await fetch(adresa(), { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(RABDARE) }); return true; } catch { return false; } };
// O singură încercare ratată nu înseamnă pană: înainte să treacă pe „fără internet” mai încearcă o dată.
async function incearca() { return (await oData()) || (st.online && st.la > 0 ? oData() : false); }
function noteaza(online) {
  const schimbat = st.online !== online; st = { online, la: Date.now() };
  if (schimbat) for (const f of [...ascultatori]) { try { f(online); } catch (e) { console.error(e); } }
  return online;
}
/** Întoarce dacă se ajunge la internet. Folosește ultima verificare cât e proaspătă; `proaspat` cere una nouă acum. */
export function verificaNet({ proaspat = false } = {}) {
  if (!proaspat && Date.now() - st.la < (st.online ? PROASPAT : CAZUT)) return Promise.resolve(st.online);
  return (inCurs ??= incearca().then(noteaza).finally(() => { inCurs = null; }));
}
export const online = () => st.online;
/** Motorul a dat o eroare de rețea: verifică pe loc, fără să aștepte ceasul. */
export const verificaDupaEroare = () => verificaNet({ proaspat: true });
/** Urmărește internetul și anunță doar schimbările. Întoarce funcția care oprește urmărirea. */
export function urmaresteNet(laSchimbare, { fiecare = 30_000 } = {}) {
  ascultatori.add(laSchimbare);
  const ceas = setInterval(() => verificaNet({ proaspat: true }), fiecare); ceas.unref(); verificaNet({ proaspat: true });
  return () => { clearInterval(ceas); ascultatori.delete(laSchimbare); };
}

/* ---------- Coada: cereri care au nevoie de internet, păstrate până revine ---------- */
const FISIER = join(PRIVAT, 'coada.json'), MAXIM = 50;
const citeste = () => { try { const l = parseJson(readFileSync(FISIER, 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } };
const scrie = (l) => { writeFileSync(FISIER + '.nou', JSON.stringify(l, null, 1)); renameSync(FISIER + '.nou', FISIER); };
export const coada = () => (existsSync(FISIER) ? citeste() : []);
/** Păstrează o cerere. Aceeași cerere pusă de două ori rămâne o singură dată. */
export function punInCoada(text, deLa = 'calculator') {
  text = String(text ?? '').trim().slice(0, 20_000); if (!text) return null;
  const l = coada(), are = l.find((x) => x.text === text); if (are) return are;
  const x = { id: randomUUID(), text, deLa, la: new Date().toISOString() }; scrie([...l, x].slice(-MAXIM)); return x;
}
export function scoateDinCoada(id) { const l = coada(), r = l.filter((x) => x.id !== id); if (r.length !== l.length) scrie(r); return l.length - r.length; }
/** Scoate toate cererile și le întoarce, ca să fie rulate. */
export function iaCoada() { const l = coada(); if (l.length) scrie([]); return l; }

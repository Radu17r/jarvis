// Piesele care merg fără internet, pe acest calculator: modelul local (prin Ollama) și serverele de voce.
// Nimic de aici nu e obligatoriu: unde lipsesc, modul local apare „indisponibil”, cu motivul într-o propoziție.
import { corecteazaNumele } from './web/router.mjs';
import { spawn } from 'node:child_process';
import { ps } from './config.mjs';
import { setari } from './setari.mjs';

const ia = (u, o = {}, ms = 1500) => fetch(u, { ...o, signal: o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms) });

/* ---------- Ce există pe acest calculator ---------- */
let vazut = { la: 0, r: null }, inCurs = null;
async function cauta() {
  const l = setari().local, r = { disponibil: false, model: '', modele: [], motiv: '', stt: null, tts: null };
  // Vocea: null = nu e configurată, true/false = răspunde sau nu.
  const viu = async (u) => (u ? ia(u + '/health').then((x) => x.ok, () => false) : null);
  const [modele, stt, tts] = await Promise.all([
    l.ollama ? ia(l.ollama + '/api/tags').then((x) => x.json()).then((j) => (j.models ?? []).map((m) => m.name), () => null) : Promise.resolve(null), viu(l.stt), viu(l.tts)]);
  Object.assign(r, { stt, tts });
  if (!l.ollama) r.motiv = 'Nu e trecută nicio adresă pentru Ollama.';
  else if (!modele) r.motiv = 'Ollama nu rulează pe acest calculator.';
  else if (!modele.length) r.motiv = 'Ollama rulează, dar nu are niciun model descărcat.';
  else {
    r.modele = modele;
    // Modelul ales în setări; altfel unul din familia Gemma, altfel primul găsit.
    r.model = l.model ? (modele.find((m) => m === l.model || m === l.model + ':latest') ?? '') : (modele.find((m) => /gemma/i.test(m)) ?? modele[0]);
    if (r.model) r.disponibil = true; else r.motiv = `Modelul ${l.model} nu e descărcat în Ollama.`;
  }
  return r;
}
/** Starea pieselor locale. Se reverifică la cel mult 10 secunde sau când se cere `proaspat`. */
export function stareLocal(proaspat = false) {
  if (!proaspat && vazut.r && Date.now() - vazut.la < 10_000) return Promise.resolve(vazut.r);
  return (inCurs ??= cauta().then((r) => { vazut = { la: Date.now(), r }; return r; }).finally(() => { inCurs = null; }));
}
export const uitaStareaLocala = () => { vazut = { la: 0, r: null }; };

/* ---------- Modelul local ---------- */
/**
 * O discuție cu modelul local, cu unelte. `unelte` au forma din unelte.mjs; `ruleazaUnealta(u, argumente)` o execută (și cere acordul, dacă trebuie).
 * Întoarce textul final. Setările recomandate de măsurători se trimit la fiecare cerere; configurarea Ollama rămâne neatinsă.
 */
export async function discuta({ model, sistem, cerere, unelte = [], ruleazaUnealta, emite = () => {}, semnal, adresa = setari().local.ollama, runde = 6 }) {
  const mesaje = [{ role: 'system', content: sistem }, { role: 'user', content: cerere }];
  const tools = unelte.map((u) => ({ type: 'function', function: { name: u.nume, description: u.descriere, parameters: u.schema } }));
  let ultimulRezultat = '';
  for (let runda = 0; runda < runde; runda++) {
    // Prima încărcare a modelului poate dura zeci de secunde; după aceea rămâne în memorie 30 de minute.
    const r = await ia(adresa + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: semnal,
      body: JSON.stringify({ model, messages: mesaje, ...(tools.length ? { tools } : {}), stream: true, think: false, keep_alive: '30m', options: { num_ctx: 8192, temperature: 0.3 } }) }, 180_000);
    if (!r.ok) throw new Error(`Modelul local a răspuns ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`);
    let text = '', chemari = [], rest = '';
    const linie = (l) => { if (!l.trim()) return; const m = JSON.parse(l); if (m.error) throw new Error('Modelul local: ' + String(m.error).slice(0, 200)); const b = m.message?.content ?? ''; if (b) { text += b; emite({ tip: 'text', bucata: b }); } if (m.message?.tool_calls?.length) chemari.push(...m.message.tool_calls); };
    for await (const b of r.body.pipeThrough(new TextDecoderStream())) { rest += b; const linii = rest.split('\n'); rest = linii.pop(); for (const l of linii) linie(l); }
    linie(rest);
    if (!chemari.length) return text.trim() || ultimulRezultat;
    mesaje.push({ role: 'assistant', content: text, tool_calls: chemari });
    for (const c of chemari) {
      const nume = c.function?.name, u = unelte.find((x) => x.nume === nume); let rezultat;
      if (!u) rezultat = 'Unealta aceasta nu există. Folosește doar uneltele din listă sau spune că nu poți.';
      else { let a = c.function.arguments ?? {}; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } } try { rezultat = String(await ruleazaUnealta(u, a)); } catch (e) { if (semnal?.aborted) throw e; rezultat = 'Eroare: ' + String(e.message).slice(0, 300); } }
      ultimulRezultat = rezultat; mesaje.push({ role: 'tool', tool_name: nume, content: rezultat.slice(0, 6000) });
    }
  }
  return ultimulRezultat || 'Nu am reușit să termin cererea cu modelul local.';
}

/* ---------- Vocea locală ---------- */
const MAX_AUDIO = 12 * 1048576;
/** Sunet (wav, webm, ogg, mp3) → text, cu serverul local de recunoaștere. */
/** Limba trimisă serverului local de recunoaștere (antetul X-Limba din local/stt.py): cea aleasă de om, altfel româna. Niciodată „auto”, care scria în engleză. */
export const limbaStt = (l = setari().limba) => (l === 'en' ? 'en' : 'ro');
export async function recunoaste(sunet, tip = 'application/octet-stream', { hotwords = [], limba = limbaStt() } = {}) {
  const u = setari().local.stt; if (!u) throw new Error('Recunoașterea locală a vocii nu e configurată.');
  if (!sunet?.length || sunet.length > MAX_AUDIO) throw new Error('Înregistrarea e goală sau prea lungă.');
  hotwords = [...new Set(['Jarvis', ...hotwords])]; // numele lui întâi: Whisper îl primește ca indiciu și nu mai scrie „Charles”
  const r = await ia(u + '/stt', { method: 'POST', headers: { 'content-type': tip, 'x-limba': limbaStt(limba), ...(hotwords.length ? { 'x-hotwords': encodeURIComponent(hotwords.join(', ')).slice(0, 1200) } : {}) }, body: sunet }, 60_000).catch(() => { throw new Error('Serverul local de recunoaștere a vocii nu răspunde.'); });
  if (!r.ok) throw new Error('Serverul local de recunoaștere a vocii a dat o eroare.');
  const j = await r.json(); return { text: corecteazaNumele(String(j.text ?? '').trim()), ms: j.ms ?? null };
}
/** Text → wav, cu serverul local de voce. */
export async function rosteste(text) {
  const u = setari().local.tts; if (!u) throw new Error('Vocea locală nu e configurată.');
  const r = await ia(u + '/tts', { method: 'POST', headers: { 'content-type': 'text/plain; charset=utf-8' }, body: String(text).slice(0, 1500) }, 30_000).catch(() => { throw new Error('Serverul local de voce nu răspunde.'); });
  if (!r.ok) throw new Error('Serverul local de voce a dat o eroare.');
  return Buffer.from(await r.arrayBuffer());
}

/* ---------- Pornirea serverelor de voce, dacă utilizatorul a dat o comandă pentru asta ---------- */
// Jarvis oprește la ieșire doar ce a pornit el: procesele care ascultă pe porturile de voce și care nu existau înaintea comenzii.
const pornite = new Set();
const portul = (u) => { try { const x = new URL(u); return Number(x.port) || (x.protocol === 'https:' ? 443 : 80); } catch { return 0; } };
const cineAsculta = async (porturi) => { if (!porturi.length) return []; const t = await ps(`Get-NetTCPConnection -State Listen -LocalPort ${porturi.join(',')} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`).catch(() => ''); return t.split(/\s+/).map(Number).filter((n) => n > 4); };
// O singură pornire odată: două porniri suprapuse ar lăsa două rânduri de servere pe aceleași porturi.
let vocePorneste = null;
export function pornesteVocea(o) { return (vocePorneste ??= pornesteVoceaAcum(o).finally(() => { vocePorneste = null; })); }
async function pornesteVoceaAcum({ asteapta = 60_000 } = {}) {
  const l = setari().local, s = await stareLocal(true);
  if (!l.pornesteVoce || (!l.stt && !l.tts) || [s.stt, s.tts].every((x) => x !== false)) return { pornit: false };
  const porturi = [l.stt, l.tts].filter(Boolean).map(portul).filter(Boolean), inainte = new Set(await cineAsculta(porturi));
  spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', l.pornesteVoce], { windowsHide: true, detached: false, stdio: 'ignore' }).on('error', (e) => console.error('Vocea locală nu a pornit:', e.message));
  for (const pana = Date.now() + asteapta; Date.now() < pana;) {
    await new Promise((r) => setTimeout(r, 1500)); const acum = await stareLocal(true);
    if ([acum.stt, acum.tts].every((x) => x !== false)) break;
  }
  for (const pid of await cineAsculta(porturi)) if (!inainte.has(pid)) pornite.add(pid);
  return { pornit: pornite.size > 0, procese: [...pornite] };
}
/** Oprește doar procesele pornite de comanda de mai sus. */
export function opresteVocea() {
  // Proces desprins: pornește pe loc, deci merge și când Jarvis tocmai se închide.
  for (const pid of pornite) { try { spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref(); } catch {} }
  const n = pornite.size; pornite.clear(); return n;
}

// Verifică puntea din pagină (app/src/main/assets/punte.js) fără telefon. Rulează cu: node android/unelte/test-punte.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const cod = readFileSync(new URL('../app/src/main/assets/punte.js', import.meta.url), 'utf8');
const trimise = [];
const nativ = { postMessage: (t) => trimise.push(JSON.parse(t)), onmessage: null };
class Document { get visibilityState() { return this._v; } get hidden() { return this._v !== 'visible'; } }
const document = Object.assign(new Document(), { _v: 'visible', evenimente: [], dispatchEvent(e) { this.evenimente.push(e.type); }, querySelector: () => null });
let raspunsFetch = null;
const window = { __jarvisNativ: nativ, fetch: async () => { if (raspunsFetch instanceof Error) throw raspunsFetch; return raspunsFetch; } };
window.top = window; window.window = window;
const ctx = vm.createContext({ window, document, Document, EventTarget, Event, DOMException, queueMicrotask, setTimeout, Promise, JSON, Object, Map, Set, String, Number, Array, Error });
vm.runInContext(cod, ctx);
const dinNativ = (o) => nativ.onmessage({ data: JSON.stringify(o) });
const ultimul = (tip) => trimise.filter((m) => m.tip === tip).at(-1);
const asteapta = () => new Promise((r) => setTimeout(r, 20));

assert.equal(ultimul('gata').tip, 'gata');
assert.equal(window.JarvisAndroid.versiune, 3);

// cereri și răspunsuri
const p = window.JarvisAndroid.cere('actiune', { actiune: 'ecran.citeste' });
const c = ultimul('actiune'); assert.deepEqual(c.date, { actiune: 'ecran.citeste' });
dinNativ({ r: c.id, ok: true, date: { ok: true } }); assert.deepEqual(await p, { ok: true });
const q = window.JarvisAndroid.cere('ceva'); dinNativ({ r: ultimul('ceva').id, ok: false, eroare: 'nu' }); await assert.rejects(q, /nu/);
const primite = []; const opreste = window.JarvisAndroid.laEveniment((m) => primite.push(m.ev)); dinNativ({ ev: 'x' }); opreste(); dinNativ({ ev: 'y' }); assert.deepEqual(primite, ['x']);

// cererile de acord de pe calculator, ca notificări pe telefon: cererea pleacă întreagă, răspunsul din notificare ajunge la pagină
const pa = window.JarvisAndroid.cere('acord-arata', { id: 'c-1', titlu: 'Îmi dai voie?', detalii: 'dir' });
const ca = ultimul('acord-arata'); assert.deepEqual(ca.date, { id: 'c-1', titlu: 'Îmi dai voie?', detalii: 'dir' });
dinNativ({ r: ca.id, ok: true, date: { arata: true } }); assert.deepEqual(await pa, { arata: true });
const pi = window.JarvisAndroid.cere('acord-inchide-tot'); assert.equal(ultimul('acord-inchide-tot').date, null);
dinNativ({ r: ultimul('acord-inchide-tot').id, ok: true, date: null }); assert.equal(await pi, null);
const acorduri = []; const stop = window.JarvisAndroid.laEveniment((m) => { if (m.ev === 'acord-raspuns') acorduri.push(m); });
dinNativ({ ev: 'acord-raspuns', id: 'c-1', da: true }); dinNativ({ ev: 'acord-raspuns', id: 'c-2', da: false }); stop();
assert.deepEqual(acorduri, [{ ev: 'acord-raspuns', id: 'c-1', da: true }, { ev: 'acord-raspuns', id: 'c-2', da: false }]);

// starea legăturii, din răspunsurile releului
const rasp = (status, j) => ({ status, clone: () => ({ json: async () => j }) });
const schimb = ['https://exemplu.test/jarvis/api.php', { method: 'POST', body: JSON.stringify({ a: 'schimb' }) }];
const stare = async (r, cerere = schimb) => { trimise.length = 0; raspunsFetch = r; try { await window.fetch(...cerere); } catch {} await asteapta(); return ultimul('stare-pagina')?.date.stare; };
assert.equal(await stare(rasp(200, { ok: true, pereche: 1000, acum: 2000 })), 'conectat');
assert.equal(await stare(rasp(200, { ok: true, pereche: 1000, acum: 60_000 })), 'pc-oprit');
assert.equal(await stare(rasp(200, { ok: true, pereche: 0, acum: 60_000 })), 'pc-oprit');
assert.equal(await stare(rasp(403, { eroare: 'refuzat' })), 'revocat');
assert.equal(await stare(rasp(502, null)), 'fara-internet');
assert.equal(await stare(new TypeError('Failed to fetch')), 'fara-internet');
assert.equal(await stare(Object.assign(new Error('x'), { name: 'AbortError' })), undefined, 'o cerere oprită de pagină nu înseamnă lipsă de internet');
assert.equal(await stare(rasp(200, { ok: true, pereche: 1, acum: 2 }), ['https://exemplu.test/altceva.json', {}]), undefined, 'alte cereri nu sunt atinse');
assert.equal(await stare(rasp(200, { ok: true, pereche: 1, acum: 2 }), ['https://exemplu.test/api.php', { body: JSON.stringify({ a: 'imperechere' }) }]), undefined);

// vocea
trimise.length = 0;
const u = new window.SpeechSynthesisUtterance('Salut'); const faze = []; u.onstart = () => faze.push('start'); u.onend = () => faze.push('end');
window.speechSynthesis.speak(u); const t = ultimul('tts-spune'); assert.equal(t.date.text, 'Salut'); assert.equal(window.speechSynthesis.speaking, true);
dinNativ({ ev: 'tts', id: t.date.id, faza: 'start' }); dinNativ({ ev: 'tts', id: t.date.id, faza: 'gata' });
assert.deepEqual(faze, ['start', 'end']); assert.equal(window.speechSynthesis.speaking, false);
assert.equal(window.speechSynthesis.getVoices().length, 1); dinNativ({ ev: 'tts-voci', are: false }); assert.equal(window.speechSynthesis.getVoices().length, 0);
window.speechSynthesis.cancel(); assert.ok(ultimul('tts-taci'));

// recunoașterea vorbirii
assert.equal(window.webkitSpeechRecognition, window.SpeechRecognition);
const r = new window.webkitSpeechRecognition(); r.interimResults = true; const auzit = []; let gata = 0;
r.onresult = (e) => auzit.push([e.results[0][0].transcript, e.results[0].isFinal]); r.onend = () => gata++;
r.start(); const a = ultimul('asr-porneste'); assert.deepEqual(a.date, { id: a.date.id, limba: 'ro-RO', partial: true });
assert.throws(() => new window.SpeechRecognition().start(), /deja/);
dinNativ({ ev: 'asr', id: a.date.id, faza: 'partial', text: 'ce' }); dinNativ({ ev: 'asr', id: a.date.id, faza: 'final', text: 'ce faci' }); dinNativ({ ev: 'asr', id: a.date.id, faza: 'gata' });
assert.deepEqual(auzit, [['ce', false], ['ce faci', true]]); assert.equal(gata, 1);
const r2 = new window.SpeechRecognition(); r2.onend = () => gata++; r2.start(); r2.abort(); await asteapta(); assert.equal(gata, 2); assert.ok(ultimul('asr-anuleaza'));

// pagina rămâne trează cât lucrează Jarvis în altă aplicație
document._v = 'hidden'; assert.equal(document.visibilityState, 'hidden');
dinNativ({ ev: 'treaz', v: true }); assert.equal(document.visibilityState, 'visible'); assert.equal(document.hidden, false); assert.deepEqual(document.evenimente, ['visibilitychange']);
dinNativ({ ev: 'treaz', v: false }); assert.equal(document.visibilityState, 'hidden'); assert.equal(document.hidden, true);

// coada strânsă offline
trimise.length = 0; const plecate = []; window.JarvisPagina = { trimite: async (x) => plecate.push(x) };
dinNativ({ ev: 'coada', lista: [{ id: 'a', text: 'Ce mailuri am?' }] }); await asteapta();
assert.deepEqual(plecate, ['Ce mailuri am?']); assert.deepEqual(ultimul('coada-trimisa').date, { id: 'a' });
console.log('punte.js: toate testele au trecut');

// Modul fără internet: trecerea între internet și modelul local, coada de cereri și discuția cu unelte.
// Modelul local e un server fals pe acest calculator, care vorbește ca Ollama. Nicio cerere nu pleacă în internet.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const D = mkdtempSync(join(tmpdir(), 'jarvis-offline-')); process.env.JARVIS_DATE = D; process.env.JARVIS_NET_URL = 'http://127.0.0.1:9/';
const LUCRU = join(D, 'lucru'); mkdirSync(LUCRU); writeFileSync(join(LUCRU, 'oferta.txt'), 'Pachetul complet: 4200 lei.');
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: LUCRU, gata: true }));

/* ---------- Ollama fals ---------- */
let scenariu = [], primite = [];
const ollama = createServer((q, r) => {
  if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'alt-model:1b' }, { name: 'gemma-test:4b' }] }));
  let corp = ''; q.on('data', (b) => (corp += b)); q.on('end', () => {
    const cerere = JSON.parse(corp); primite.push(cerere); const pas = scenariu.shift() ?? { text: 'Gata.' };
    r.writeHead(200, { 'content-type': 'application/x-ndjson' });
    if (pas.unealta) r.write(JSON.stringify({ message: { role: 'assistant', content: '', tool_calls: [{ function: { name: pas.unealta, arguments: pas.argumente ?? {} } }] } }) + '\n');
    else for (const b of pas.text.match(/.{1,7}/gs)) r.write(JSON.stringify({ message: { role: 'assistant', content: b } }) + '\n');
    r.end(JSON.stringify({ done: true }) + '\n');
  });
});
await new Promise((ok) => ollama.listen(0, '127.0.0.1', ok));
const ADRESA = 'http://127.0.0.1:' + ollama.address().port;

const { ruleaza, eBlocata } = await import('../creier.mjs');
const { puneSetari, setari } = await import('../setari.mjs');
const L = await import('../local.mjs');
const R = await import('../retea.mjs');
const teste = [], test = (n, f) => teste.push([n, f]);
const LOCAL = { disponibil: true, model: 'gemma-test:4b', motiv: '' }, FARA = { disponibil: false, model: '', motiv: 'Ollama nu rulează pe acest calculator.' };
/** Rulează o cerere ca în aplicație și întoarce evenimentele. */
async function cer(text, fortat, alt = {}) {
  const ev = []; primite = [];
  await ruleaza(text, { autonom: false, emite: (e) => ev.push(e), cereAcord: alt.cereAcord ?? (async () => ({ behavior: 'allow' })), opreste: new AbortController(), testMediu: {}, deLa: alt.deLa ?? 'calculator', fortat: { adresa: ADRESA, ...fortat } });
  return { ev, decizie: ev.find((e) => e.tip === 'decizie'), gata: ev.find((e) => e.tip === 'gata'), eroare: ev.find((e) => e.tip === 'eroare') };
}

test('modelul local e găsit singur: cel ales în setări, altfel primul Gemma', async () => {
  puneSetari({ local: { ollama: ADRESA } }); L.uitaStareaLocala();
  let s = await L.stareLocal(true); assert.equal(s.disponibil, true); assert.equal(s.model, 'gemma-test:4b'); assert.deepEqual(s.modele, ['alt-model:1b', 'gemma-test:4b']); assert.equal(s.stt, null); assert.equal(s.tts, null);
  puneSetari({ local: { model: 'alt-model:1b' } }); s = await L.stareLocal(true); assert.equal(s.model, 'alt-model:1b'); puneSetari({ local: { model: '' } });
});
test('fără Ollama, modul local apare indisponibil, cu o explicație pe o linie', async () => {
  puneSetari({ local: { ollama: 'http://127.0.0.1:9' } }); const s = await L.stareLocal(true);
  assert.equal(s.disponibil, false); assert.ok(s.motiv.length > 10 && s.motiv.length < 140 && !s.motiv.includes('\n'), s.motiv); puneSetari({ local: { ollama: ADRESA } }); await L.stareLocal(true);
});
test('modul Local: răspunde modelul de pe calculator, fără cost, cu textul venit pe bucăți', async () => {
  scenariu = [{ text: 'Capitala Franței este Paris.' }];
  const r = await cer('care e capitala Franței și de ce e importantă', { setari: { mod: 'local' }, local: LOCAL, online: true });
  assert.equal(r.decizie.motor, 'local'); assert.equal(r.decizie.model, 'Local'); assert.equal(r.decizie.modelLocal, 'gemma-test:4b'); assert.equal(r.decizie.portofel, 'gratuit'); assert.match(r.decizie.dece, /modul Local/);
  assert.equal(r.gata.raspuns, 'Capitala Franței este Paris.'); assert.equal(r.gata.cost, 0); assert.ok(r.ev.filter((e) => e.tip === 'text').length > 2);
  const c = primite[0]; assert.equal(c.model, 'gemma-test:4b'); assert.equal(c.think, false); assert.equal(c.options.num_ctx, 8192); assert.equal(c.keep_alive, '30m');
  assert.match(c.messages[0].content, /Nu pot face asta fără internet/); assert.ok(c.tools.some((u) => u.function.name === 'pune_in_coada')); assert.ok(c.tools.some((u) => u.function.name === 'fisiere_lista'));
  assert.ok(!c.tools.some((u) => /prognoza|verifica_site/.test(u.function.name)), 'uneltele care cer internet nu ajung la modelul local');
});
test('automat, fără internet: trece singur pe local și spune de ce', async () => {
  scenariu = [{ text: 'Sigur, iată un plan.' }];
  const r = await cer('fă-mi un plan scurt pentru săptămâna viitoare', { setari: { mod: 'automat' }, local: LOCAL, online: false });
  assert.equal(r.decizie.motor, 'local'); assert.equal(r.decizie.dece, 'nu am internet acum'); assert.equal(r.gata.raspuns, 'Sigur, iată un plan.');
});
test('modelul local cheamă o unealtă și răspunde cu rezultatul ei', async () => {
  scenariu = [{ unealta: 'fisiere_lista', argumente: {} }, { text: 'Ai un singur fișier: oferta.txt.' }];
  const r = await cer('ce fișiere am în folderul de lucru', { setari: { mod: 'local' }, local: LOCAL, online: true });
  assert.ok(r.ev.some((e) => e.tip === 'unealta' && e.nume === 'fisiere_lista')); assert.equal(r.gata.raspuns, 'Ai un singur fișier: oferta.txt.');
  const unealta = primite[1].messages.find((m) => m.role === 'tool'); assert.match(unealta.content, /oferta\.txt/);
});
test('scrisul într-un fișier cere acordul; la „nu”, fișierul rămâne neatins', async () => {
  let intrebat = 0; scenariu = [{ unealta: 'fisier_scrie', argumente: { nume: 'oferta.txt', continut: 'sters' } }, { text: 'Nu am schimbat nimic.' }];
  await cer('rescrie fișierul oferta.txt cu un singur cuvânt', { setari: { mod: 'local' }, local: LOCAL, online: true }, { cereAcord: async () => { intrebat++; return { behavior: 'deny' }; } });
  assert.equal(intrebat, 1); assert.equal(readFileSync(join(LUCRU, 'oferta.txt'), 'utf8'), 'Pachetul complet: 4200 lei.');
});
test('o unealtă inventată de model nu rulează nimic', async () => {
  scenariu = [{ unealta: 'sterge_tot', argumente: {} }, { text: 'Nu pot face asta fără internet.' }];
  const r = await cer('șterge tot ce am pe disc acum te rog', { setari: { mod: 'local' }, local: LOCAL, online: true });
  assert.match(primite[1].messages.at(-1).content, /nu există/); assert.equal(r.gata.raspuns, 'Nu pot face asta fără internet.');
});
test('automat, fără internet și fără model local: cererea e păstrată, o singură dată', async () => {
  R.iaCoada(); const text = 'scrie-mi un mesaj lung pentru un client nou';
  const r = await cer(text, { setari: { mod: 'automat' }, local: FARA, online: false }, { deLa: 'telefon' });
  assert.match(r.gata.raspuns, /Am păstrat cererea/); assert.equal(r.decizie.portofel, 'gratuit'); assert.equal(primite.length, 0);
  await cer(text, { setari: { mod: 'automat' }, local: FARA, online: false });
  const c = R.coada(); assert.equal(c.length, 1); assert.equal(c[0].text, text); assert.equal(c[0].deLa, 'telefon');
});
test('modul Internet fără internet: păstrează cererea, nu trece pe local', async () => {
  R.iaCoada(); const r = await cer('explică-mi pe scurt cum merge un contract de prestări', { setari: { mod: 'internet' }, local: LOCAL, online: false });
  assert.match(r.gata.raspuns, /Nu am internet acum/); assert.equal(primite.length, 0); assert.equal(R.coada().length, 1);
});
test('ce are nevoie de internet (vremea) nu ajunge la modelul local: se păstrează, cu mesajul potrivit modului', async () => {
  R.iaCoada(); let r = await cer('cum e vremea mâine la Cluj', { setari: { mod: 'automat' }, local: LOCAL, online: false });
  assert.match(r.gata.raspuns, /am nevoie de internet și acum nu am/); assert.equal(primite.length, 0);
  r = await cer('cum e vremea poimâine la Cluj', { setari: { mod: 'local' }, local: LOCAL, online: true });
  assert.match(r.gata.raspuns, /sunt pe modul Local/); assert.equal(R.coada().length, 2);
});
test('modul Local fără model local: spune limpede că e indisponibil și de ce', async () => {
  R.iaCoada(); const r = await cer('scrie-mi o poezie scurtă despre toamnă', { setari: { mod: 'local' }, local: FARA, online: true });
  assert.match(r.eroare.mesaj, /modul Local, dar nu e disponibil: Ollama nu rulează/); assert.equal(R.coada().length, 0);
});
test('ceasul merge oricând, fără model și fără internet', async () => {
  const r = await cer('cât e ceasul', { setari: { mod: 'automat' }, local: FARA, online: false });
  assert.equal(r.decizie.nivel, 0); assert.match(r.gata.raspuns, /\d{1,2}[:.]\d{2}|ora/i); assert.equal(R.coada().length, 0);
});
test('cu „cererile mici pe local” pornit, o replică scurtă rulează pe calculator chiar și cu internet', async () => {
  scenariu = [{ text: 'Cu plăcere!' }];
  const r = await cer('mulțumesc frumos', { setari: { mod: 'automat', local: { ...setari().local, pentruMici: true } }, local: LOCAL, online: true });
  assert.equal(r.decizie.motor, 'local'); assert.match(r.decizie.dece, /cerere mică/); assert.equal(r.gata.raspuns, 'Cu plăcere!');
});
test('modelul local căzut în timpul cererii: eroare limpede, nu un răspuns gol', async () => {
  const r = await cer('spune-mi ceva frumos despre munte', { setari: { mod: 'local' }, local: LOCAL, online: true, adresa: 'http://127.0.0.1:9' });
  assert.match(r.eroare.mesaj, /Modelul local nu a răspuns/); assert.equal(r.gata, undefined);
});
test('„ține minte” se notează chiar dacă modelul uită să cheme unealta', async () => {
  scenariu = [{ text: 'Am notat.' }]; await cer('ține minte că prefer întâlnirile dimineața', { setari: { mod: 'local' }, local: LOCAL, online: true });
  assert.match(readFileSync(join(D, 'memorie.md'), 'utf8'), /prefer întâlnirile dimineața/);
});
test('verificarea internetului: adresa de neatins înseamnă offline, iar schimbarea se anunță o singură dată', async () => {
  const schimbari = [], opreste = R.urmaresteNet((v) => schimbari.push(v), { fiecare: 60_000 });
  assert.equal(await R.verificaNet({ proaspat: true }), false); assert.equal(R.online(), false); assert.equal(await R.verificaNet(), false);
  assert.deepEqual(schimbari, [false]);
  process.env.JARVIS_NET_URL = ADRESA + '/api/tags'; assert.equal(await R.verificaNet({ proaspat: true }), true); assert.deepEqual(schimbari, [false, true]);
  process.env.JARVIS_NET_URL = 'http://127.0.0.1:9/'; opreste();
});
test('coada: fără dubluri, se șterge câte una și se golește la întoarcerea internetului', () => {
  R.iaCoada(); const a = R.punInCoada('prima cerere', 'telefon'); R.punInCoada('prima cerere'); R.punInCoada('a doua cerere');
  assert.equal(R.coada().length, 2); assert.equal(R.scoateDinCoada(a.id ?? R.coada()[0].id), 1); assert.equal(R.scoateDinCoada('nu-exista'), 0);
  const l = R.iaCoada(); assert.deepEqual(l.map((x) => x.text), ['a doua cerere']); assert.deepEqual(R.coada(), []);
});
test('aplicațiile blocate din Setări: recunoscute după nume, pe cuvinte întregi', () => {
  puneSetari({ aplicatiiBlocate: ['Outlook', 'banking'] });
  assert.ok(eBlocata('deschide outlook')); assert.ok(eBlocata('Start-Process "Banking App"')); assert.ok(!eBlocata('deschide notepad')); assert.ok(!eBlocata('caută banca cea mai apropiată'));
  puneSetari({ aplicatiiBlocate: [] }); assert.ok(!eBlocata('deschide outlook'));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
ollama.close(); ollama.closeAllConnections?.(); rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

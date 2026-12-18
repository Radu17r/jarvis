// Confidențialitatea și licențele (v1.8): setările, harta a ce pleacă, păstrarea, exportul, „Șterge tot”, acordurile,
// datele de clienți pe API, eticheta „asistent AI”, vocile offline, sursa de vreme MET Norway. Fără rețea, fără model, fără Coșul de reciclare adevărat.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const D = mkdtempSync(join(tmpdir(), 'jarvis-legal-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), RADACINA = join(AICI, '..'), sursa = (f) => readFileSync(join(AICI, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);

/* ---------- Licențele ---------- */
const Lic = await import('../licente.mjs');
test('licențele: o singură listă, completă, cu cele necomerciale marcate; LICENTE-TERTI.md e generat din ea', () => {
  const L = Lic.licente(); assert.ok(L.componente.length >= 20);
  for (const c of L.componente) { assert.ok(c.id && c.nume && c.licenta && c.nota.ro && c.nota.en, c.id); assert.ok(Lic.UNDE.includes(c.unde), c.id); assert.ok(Lic.COMERCIAL.includes(c.comercial), c.id); if (c.link) assert.match(c.link, /^https:\/\//, c.id); }
  const fara = Lic.faraComercial().map((c) => c.id);
  for (const id of ['openwakeword-modele', 'piper-alan', 'edge-tts', 'open-meteo']) assert.ok(fara.includes(id), id + ' trebuie marcat necomercial');
  assert.ok(!fara.includes('kokoro') && !fara.includes('met-norway'));
  assert.equal(readFileSync(join(RADACINA, 'LICENTE-TERTI.md'), 'utf8'), '# Licențe terțe / Third-party licences\n\n' + Lic.markdownLicente(), 'rulează: node aplicatie/licente.mjs');
  assert.match(Lic.markdownLicente(), /CC BY-NC-SA 4\.0/); assert.match(Lic.markdownLicente(), /Information, not legal advice/);
  const txt = Lic.textLicente({ versiune: '1.8.0', node: 'v26.0.0' }); assert.match(txt, /Node\.js v26\.0\.0: MIT/); assert.match(txt, /openWakeWord/); assert.match(txt, /\r\n/);
  const p = Lic.pentruPagina('en'); assert.equal(p.componente.length, L.componente.length); assert.match(p.nota, /not legal advice/); assert.equal(p.componente[0].nota, L.componente[0].nota.en);
});
test('lângă modelele de trezire stă LICENTA.md, iar installerul și repo-ul iau licențele din aceeași listă', () => {
  const l = readFileSync(join(AICI, 'web', 'trezire', 'LICENTA.md'), 'utf8');
  for (const x of ['David Scripka', 'CC BY-NC-SA 4.0', 'creativecommons.org/licenses/by-nc-sa/4.0', 'hey_jarvis_v0.1.onnx', 'melspectrogram.onnx', 'embedding_model.onnx', 'livekit-wakeword', 'MIT', 'not legal advice']) assert.ok(l.includes(x), x);
  const c = readFileSync(join(RADACINA, 'construire', 'construieste.mjs'), 'utf8');
  assert.match(c, /textLicente\(\{ versiune: VERSIUNE, node: process\.version \}\)/); assert.match(c, /LICENTE-TERTI\.md/);
  for (const f of ['licente.json', 'licente.mjs', 'legal-server.mjs', 'confidentialitate.mjs', 'acorduri-legale.mjs', 'eticheta-ai.mjs', 'vreme-met.mjs', 'date-clienti.mjs', 'legal-setari.mjs']) { assert.ok(c.includes(`'${f}'`), f + ' lipsește din installer'); assert.ok(existsSync(join(AICI, f)), f); }
  for (const f of ['setari-legal.mjs', 'texte-legal.mjs', 'acorduri-legal.mjs']) { assert.ok(sursa('server.mjs').includes(`'${f}'`), f + ' nu e servit'); assert.ok(sursa('web/sw.js').includes(`'${f}'`), f + ' lipsește din sw.js'); }
  const gi = readFileSync(join(RADACINA, '.gitignore'), 'utf8'); for (const f of ['LICENTE-TERTI.md', 'CONFIDENTIALITATE.md', 'SECURITY.md']) { assert.ok(gi.includes('!/' + f), f + ' nu se publică'); assert.ok(existsSync(join(RADACINA, f)), f); }
});

/* ---------- Setările ---------- */
const { setari, puneSetari, verificaSetari, IMPLICITE } = await import('../setari.mjs');
test('setările de confidențialitate: implicit nu schimbă nimic, se verifică și nu se schimbă de pe telefon', () => {
  assert.deepEqual(IMPLICITE.legal, { pastrare: 0, capturi: 'pastreaza', doarVociOffline: false, faraAlan: false, vreme: 'open-meteo', clientiDoarApi: false });
  const s = puneSetari({ legal: { pastrare: 30, doarVociOffline: true, vreme: 'met-norway' } }); assert.equal(s.legal.pastrare, 30); assert.equal(s.legal.doarVociOffline, true); assert.equal(s.legal.faraAlan, false);
  for (const rau of [{ legal: { pastrare: 7 } }, { legal: { vreme: 'yr' } }, { legal: { capturi: 'nu' } }, { legal: { clientiDoarApi: 'da' } }, { legal: { altceva: 1 } }, { legal: [] }]) assert.throws(() => verificaSetari(rau), JSON.stringify(rau));
  assert.throws(() => verificaSetari({ legal: { pastrare: 0 } }, { dePe: 'telefon' }), /doar de pe calculator/);
  puneSetari({ legal: { pastrare: 0, doarVociOffline: false, vreme: 'open-meteo' } });
});

/* ---------- Harta ---------- */
const C = await import('../confidentialitate.mjs');
test('harta spune, rând cu rând, unde pleacă datele după setările de acum', () => {
  const baza = { motor: 'claude', mod: 'automat', plata: 'automat', abonament: true, api: true, contChatGPT: false, voci: [{ online: true }, { online: false }], doarVociOffline: false, stt: false, vreme: 'open-meteo', releu: true, pc: true, capturi: 'pastreaza', clientiDoarApi: false, pastrare: 0 };
  const fel = (o) => Object.fromEntries(C.harta({ ...baza, ...o }).map((r) => [r.id, r.fel]));
  assert.deepEqual(fel({}), { model: 'anthropic-ambele', clienti: 'obisnuit', voce: 'microsoft', dictare: 'browser', trezire: 'local', vreme: 'open-meteo', telefon: 'releu', ecran: 'pastreaza', local: 'mereu' });
  assert.equal(fel({ plata: 'api' }).model, 'anthropic-api'); assert.equal(fel({ plata: 'abonament' }).model, 'anthropic-abonament'); assert.equal(fel({ abonament: false }).model, 'anthropic-api');
  assert.equal(fel({ mod: 'local' }).model, 'local'); assert.equal(fel({ mod: 'local' }).clienti, undefined);
  assert.equal(fel({ motor: 'chatgpt', contChatGPT: true }).model, 'openai-cont'); assert.equal(fel({ motor: 'chatgpt' }).model, 'openai-api');
  assert.equal(fel({ doarVociOffline: true }).voce, 'offline'); assert.equal(fel({ voci: [] }).voce, 'browser'); assert.equal(fel({ stt: true }).dictare, 'ambele');
  assert.equal(fel({ clientiDoarApi: true }).clienti, 'api'); assert.equal(fel({ clientiDoarApi: true, api: false }).clienti, 'faracheie');
  assert.equal(fel({ vreme: 'met-norway' }).vreme, 'met-norway'); assert.equal(fel({ releu: false }).telefon, 'fara'); assert.equal(fel({ pc: false }).ecran, 'oprit'); assert.equal(fel({ capturi: 'sterge' }).ecran, 'sterge');
  const loc = C.harta({ ...baza, pastrare: 90 }).find((r) => r.id === 'local'); assert.deepEqual([loc.fel, loc.zile], ['zile', 90]);
  // Fiecare rând are textul lui, în ambele limbi.
  return import('../web/texte-legal.mjs').then(({ TEXTE_LEGAL }) => { for (const o of [{}, { plata: 'api' }, { plata: 'abonament' }, { mod: 'local' }, { motor: 'chatgpt', contChatGPT: true }, { motor: 'chatgpt' }, { doarVociOffline: true }, { voci: [] }, { stt: true }, { clientiDoarApi: true }, { clientiDoarApi: true, api: false }, { vreme: 'met-norway' }, { releu: false }, { pc: false }, { capturi: 'sterge' }, { pastrare: 30 }, { motor: null, mod: 'automat' }]) for (const r of C.harta({ ...baza, ...o })) for (const l of ['ro', 'en']) assert.ok(TEXTE_LEGAL[l][`l.h.${r.id}.${r.fel}`] && TEXTE_LEGAL[l]['l.h.' + r.id], `${l} l.h.${r.id}.${r.fel}`); });
});

/* ---------- Păstrarea ---------- */
test('păstrarea șterge doar conversațiile mai vechi decât pragul și, la cerere, capturile', () => {
  const d = join(D, 'p'), acum = Date.parse('2026-12-18T12:00:00Z'); mkdirSync(join(d, 'ecran'), { recursive: true });
  const linii = [{ la: '2026-10-01T10:00:00Z', cerere: 'veche' }, { la: '2026-12-10T10:00:00Z', cerere: 'nouă' }, { cerere: 'fără dată' }];
  writeFileSync(join(d, 'istoric.jsonl'), linii.map((x) => JSON.stringify(x)).join('\n') + '\nstricat\n');
  assert.deepEqual(C.aplicaPastrarea({ zile: 0, dosar: d, acum }), { conversatii: 0, capturi: 0 }, 'oprită: nu se atinge nimic');
  assert.deepEqual(C.aplicaPastrarea({ zile: 30, dosar: d, acum }), { conversatii: 1, capturi: 0 });
  const ramase = readFileSync(join(d, 'istoric.jsonl'), 'utf8'); assert.ok(!ramase.includes('veche') && ramase.includes('nouă') && ramase.includes('fără dată') && ramase.includes('stricat'));
  writeFileSync(join(d, 'ecran', 'ecran-1.jpg'), 'x'); writeFileSync(join(d, 'ecran', 'ecran-2.jpg'), 'x'); writeFileSync(join(d, 'ecran', 'altceva.txt'), 'x');
  const vechi = new Date(acum - 10 * 60_000); utimesSync(join(d, 'ecran', 'ecran-1.jpg'), vechi, vechi); utimesSync(join(d, 'ecran', 'ecran-2.jpg'), new Date(acum), new Date(acum));
  assert.equal(C.aplicaPastrarea({ zile: 30, capturi: 'sterge', dosar: d, acum }).capturi, 1, 'captura de acum rămâne până termină răspunsul');
  assert.deepEqual(readdirSync(join(d, 'ecran')).sort(), ['altceva.txt', 'ecran-2.jpg']);
});

/* ---------- Exportul ---------- */
function citesteZip(b) {
  const r = {}; let s = b.length - 22; while (b.readUInt32LE(s) !== 0x06054b50) s--;
  let p = b.readUInt32LE(s + 16);
  for (let i = 0; i < b.readUInt16LE(s + 10); i++) {
    const n = b.readUInt16LE(p + 28), e = b.readUInt16LE(p + 30), k = b.readUInt16LE(p + 32), nume = b.subarray(p + 46, p + 46 + n).toString('utf8'), loc = b.readUInt32LE(p + 42), metoda = b.readUInt16LE(p + 10), m = b.readUInt32LE(p + 20);
    const start = loc + 30 + b.readUInt16LE(loc + 26) + b.readUInt16LE(loc + 28), corp = b.subarray(start, start + m); r[nume] = metoda === 8 ? inflateRawSync(corp) : corp; p += 46 + n + e + k;
  }
  return r;
}
test('exportul e un zip obișnuit, fără chei și fără legătura cu telefonul, cu conversația în Markdown și clienții în CSV', () => {
  const d = join(D, 'e'); mkdirSync(join(d, 'motoare', 'claude'), { recursive: true }); mkdirSync(join(d, 'rezumate'), { recursive: true }); mkdirSync(join(d, 'voce-cache'), { recursive: true });
  writeFileSync(join(d, 'config.json'), '{"nume":"Ana"}'); writeFileSync(join(d, 'memorie.md'), '- îi place cafeaua\n'); writeFileSync(join(d, 'cheie-api.txt'), 'secret'); writeFileSync(join(d, 'releu.json'), '{"url":"x"}');
  writeFileSync(join(d, 'motoare', 'claude', 'mare.js'), 'x'); writeFileSync(join(d, 'voce-cache', 'a.wav'), 'x'); writeFileSync(join(d, 'rezumate', 'r.json'), '{}');
  writeFileSync(join(d, 'istoric.jsonl'), JSON.stringify({ la: '2026-12-18T10:00:00Z', deLa: 'calculator', cerere: 'Salut', raspuns: 'Bună, Ana.', model: 'Haiku 5.5' }) + '\n');
  writeFileSync(join(d, 'clienti.json'), JSON.stringify({ v: 1, clienti: [{ nume: 'Studio Exemplu, SRL', email: 'a@exemplu.ro', proiecte: [{ titlu: 'Clip "vară"', facturi: [{ suma: 100 }] }] }, { nume: 'Fără proiecte' }] }));
  const r = C.exporta({ dosar: d, spre: join(D, 'lucru'), acum: new Date('2026-12-18T10:05:00Z') });
  assert.match(r.cale, /Jarvis-export-2026-12-18-\d{4}\.zip$/); const z = citesteZip(readFileSync(r.cale));
  const nume = Object.keys(z).sort();
  for (const n of ['CITESTE.txt', 'clienti.csv', 'conversatii.json', 'conversatii.md', 'date/clienti.json', 'date/config.json', 'date/istoric.jsonl', 'date/memorie.md', 'date/rezumate/r.json']) assert.ok(nume.includes(n), n);
  assert.ok(!nume.some((n) => /cheie|releu|motoare|voce-cache/.test(n)), nume.join(', '));
  const md = z['conversatii.md'].toString('utf8'); assert.match(md, /jarvis-ai-generated/); assert.match(md, /\*\*Tu:\*\* Salut/); assert.match(md, /asistent AI, Haiku 5\.5\):\*\* Bună, Ana\./);
  const csv = z['clienti.csv'].toString('utf8'); assert.ok(csv.startsWith('\ufeffclient.nume,client.email,proiect.titlu')); assert.match(csv, /"Studio Exemplu, SRL",a@exemplu\.ro,"Clip ""vară""",/); assert.match(csv, /Fără proiecte/);
  // Windows îl deschide: tar din sistem îl citește.
  if (process.platform === 'win32') assert.match(execFileSync(join(process.env.WINDIR, 'System32', 'tar.exe'), ['-tf', r.cale], { encoding: 'utf8' }), /conversatii\.md/);
  assert.throws(() => C.exporta({ dosar: d, spre: '' }), /folder de lucru/);
});

/* ---------- Șterge tot ---------- */
test('„Șterge tot” mută doar folderul de date al lui Jarvis, după ce dezleagă telefoanele; altceva nu se atinge', async () => {
  const p = join(D, 'parinte'), d = join(p, '.jarvis'), lucru = join(p, 'Documente'); mkdirSync(d, { recursive: true }); mkdirSync(lucru, { recursive: true });
  writeFileSync(join(d, 'config.json'), '{}'); writeFileSync(join(d, 'memorie.md'), 'x'); writeFileSync(join(lucru, 'contract.docx'), 'al omului');
  const pasi = []; const r = await C.stergeTot({ dosar: d, inainte: async () => pasi.push('telefoane'), cos: async (f) => { pasi.push('cos'); assert.ok(existsSync(join(f, 'memorie.md'))); rmSync(f, { recursive: true }); }, acum: new Date('2026-12-18T10:00:00Z') });
  assert.deepEqual(pasi, ['telefoane', 'cos']); assert.match(r.mutat, /^\.jarvis-sters-20261218100000$/); assert.ok(!existsSync(d)); assert.equal(readFileSync(join(lucru, 'contract.docx'), 'utf8'), 'al omului');
  // Fără config.json, un disc întreg sau profilul: refuză și nu mută nimic.
  await assert.rejects(C.stergeTot({ dosar: lucru, cos: async () => assert.fail('nu') }), /Nu găsesc/);
  assert.match(C.poateSterge('C:\\'), /prea larg/); assert.match(C.poateSterge((await import('node:os')).homedir()), /prea larg/);
  // Coșul refuză: datele se pun la loc.
  mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'config.json'), '{}');
  await assert.rejects(C.stergeTot({ dosar: d, cos: async () => { throw new Error('ocupat'); } }), /Coșul de reciclare: ocupat/); assert.ok(existsSync(join(d, 'config.json')));
  assert.match(C.laCos.toString(), /SendToRecycleBin/);
});
test('serverul cere confirmarea scrisă, dezleagă telefoanele de pe releu și apoi se oprește', async () => {
  const { creeazaLegal } = await import('../legal-server.mjs'), sterse = [], iesit = [], semne = [];
  const releu = { dispozitive: () => [{ id: 't1' }, { id: 't2' }], sterge: async (id) => { sterse.push(id); } };
  const L = creeazaLegal({ releu: () => releu, semnaleaza: (e) => semne.push(e), iesi: () => iesit.push(1), ceasuri: false, sterge: async ({ inainte }) => { await inainte(); return { mutat: '.jarvis-sters-x' }; } });
  const raspuns = () => { const o = {}; return [o, (res, cod, x) => Object.assign(o, { cod, x })]; };
  await assert.rejects(L.COMENZI_LEGAL['/api/legal/sterge-tot']({}, {}, () => {}), /confirmare/);
  const [o, json] = raspuns(); await L.COMENZI_LEGAL['/api/legal/sterge-tot']({ confirmare: 'STERGE' }, {}, json);
  assert.deepEqual(sterse, ['t1', 't2']); assert.deepEqual(o.x, { mutat: '.jarvis-sters-x', oprit: true }); assert.equal(iesit.length, 1);
  const [a, j2] = raspuns(); await L.COMENZI_LEGAL['/api/legal/acord']({ fel: 'microfon' }, {}, j2); assert.ok(a.x.acorduri.microfon.valabil); assert.equal(semne.at(-1).tip, 'acorduri-legale');
  await assert.rejects(L.COMENZI_LEGAL['/api/legal/acord']({ fel: 'altceva' }, {}, j2), /necunoscut/);
  const pg = await L.pentruSetari({ st: { api: true, abonament: false } }); assert.equal(pg.dosar, D); assert.ok(pg.harta.length >= 7); assert.ok(pg.licente.componente.length >= 20); assert.equal((await L.pentruSetari({ dePe: 'telefon' })).dosar, null);
  const [e, j3] = raspuns(); await L.COMENZI_LEGAL['/api/legal/export']({}, {}, j3); assert.ok(existsSync(e.x.cale) && e.x.cale.startsWith(join(D, 'lucru')));
});

/* ---------- Acordurile ---------- */
test('acordurile se țin minte cu data și versiunea, se retrag, iar unul vechi nu mai ține', async () => {
  const { creeazaAcorduri, VERSIUNE_TEXTE, FELURI } = await import('../acorduri-legale.mjs'), f = join(D, 'ac', 'acorduri.json');
  assert.deepEqual(FELURI, ['date', 'microfon', 'ecran', 'notificari']);
  const a = creeazaAcorduri({ fisier: f, acum: () => Date.parse('2026-12-18T09:00:00Z') });
  assert.equal(a.are('ecran'), false); a.da('ecran'); assert.equal(a.are('ecran'), true); assert.deepEqual(a.lista().ecran, { la: '2026-12-18T09:00:00.000Z', versiune: VERSIUNE_TEXTE, valabil: true }); assert.equal(a.lista().microfon, null);
  a.retrage('ecran'); assert.equal(a.are('ecran'), false); assert.throws(() => a.da('totul'));
  writeFileSync(f, JSON.stringify({ microfon: { la: '2026-01-01T00:00:00Z', versiune: 0 } })); assert.equal(a.are('microfon'), false); assert.equal(a.lista().microfon.valabil, false);
  writeFileSync(f, 'stricat'); assert.equal(a.are('microfon'), false);
});
test('lucrul pe ecran cere întâi acordul: pasul e refuzat, iar pagina primește semnul să-l arate', async () => {
  const ses = await import('../sesiune.mjs'), { acorduri } = await import('../acorduri-legale.mjs');
  assert.match(sursa('sesiune.mjs'), /if \(!acorduriLegale\.are\('ecran'\)\) \{ semnaleaza\(\{ tip: 'acord-legal', fel: 'ecran' \}\); return \{ ok: false, cod: 'fara-acord'/);
  let gata; const terminat = new Promise((r) => { gata = r; }); let fara, cu;
  ses.lucrareProprie({ id: 'proba-acord-ecran', text: 'Ce e pe ecran?', doarPrivit: true, lucru: async ({ emite, lucrare }) => {
    fara = await ses.pasPC(lucrare.id, { actiune: 'ecran.citeste' });
    acorduri.da('ecran'); cu = await ses.pasPC(lucrare.id, { actiune: 'mouse.click' }); acorduri.retrage('ecran');
    emite({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv: 'probă', portofel: 'gratuit', dece: '' }); emite({ tip: 'gata', raspuns: 'ok' }); gata();
  } });
  await terminat; assert.deepEqual([fara.ok, fara.cod], [false, 'fara-acord']); assert.match(fara.mesaj, /Sunt de acord/); assert.equal(cu.cod, 'doar-privit', 'cu acord, regulile obișnuite rămân');
});
test('pagina cere acordul o dată, la microfon, la prima cerere și la notificări; pe telefon îl ține în browser', async () => {
  const { creeazaAcorduriLegale } = await import('../web/acorduri-legal.mjs'), stoc = new Map(), s = { getItem: (k) => stoc.get(k) ?? null, setItem: (k, v) => stoc.set(k, v) };
  let aratat = 0; const foaie = { open: false, listeners: {}, addEventListener(n, f) { this.listeners[n] = f; }, removeEventListener() {}, replaceChildren() {}, showModal() { this.open = true; aratat++; }, close() { this.open = false; } };
  globalThis.document = { createElement: () => ({ setAttribute() {}, append() {}, focus() {} }) };
  const tel = creeazaAcorduriLegale({ pePC: false, stoc: s, foaie: () => foaie });
  const p = tel.asigura('microfon'); await new Promise((r) => setTimeout(r, 0)); foaie.listeners.close(); assert.equal(await p, false); assert.equal(tel.are('microfon'), false);
  await tel.pune('microfon', true); assert.equal(tel.are('microfon'), true); assert.equal(await tel.asigura('microfon'), true); assert.equal(aratat, 1, 'a doua oară nu mai întreabă');
  const app = readFileSync(join(AICI, 'web', 'app.mjs'), 'utf8'), set = readFileSync(join(AICI, 'web', 'setari.mjs'), 'utf8');
  assert.match(app, /function asculta\(\) \{\n  if \(!acL\.are\('microfon'\)\)/); assert.match(app, /acL\.are\('date'\)/); assert.match(app, /acL\.eveniment\(e\)/); assert.match(set, /acorduriLegale\.asigura\('notificari'\)/);
  delete globalThis.document;
});

/* ---------- Datele de clienți pe API ---------- */
const DC = await import('../date-clienti.mjs');
test('cererile cu date de clienți sunt recunoscute după agent, cuvinte, adrese, căi și numele din evidență', () => {
  const clienti = [{ nume: 'Studio Exemplu', email: 'office@exemplu.ro' }, { nume: 'Al' }];
  assert.equal(DC.atingeDateClienti('ce mai fac?', { agent: 'gmail', clienti }), 'agent');
  for (const t of ['fă oferta pentru nunta de sâmbătă', 'cât am din bugetul lunii?', 'trimite factura', 'citește contractul', 'răspunde la mailul de ieri']) assert.equal(DC.atingeDateClienti(t, { clienti }), 'cuvant', t);
  assert.equal(DC.atingeDateClienti('scrie lui ion@firma.ro', { clienti }), 'adresa');
  assert.equal(DC.atingeDateClienti('deschide D:\\Studio\\Facturi\\2026\\nr12.pdf', { clienti }) !== '', true);
  assert.equal(DC.atingeDateClienti('unde am rămas cu studio exemplu?', { clienti }), 'nume');
  for (const t of ['ce vreme e mâine?', 'deschide Premiere', 'alarmă la 7', 'cât e ceasul']) assert.equal(DC.atingeDateClienti(t, { clienti }), '', t);
});
test('cu setarea pornită, abonamentul devine cheie API; agenții doar-abonament nu mai primesc date de clienți (QA R22); fără cheie, eroare limpede', () => {
  const s = { api: true, abonament: true, creditApi: 40 }, d = { portofel: 'abonament', dece: 'lucrare mare' };
  assert.deepEqual(DC.aplicaDateClienti(d, s, { pornit: false, motiv: 'cuvant' }).d, d);
  assert.deepEqual(DC.aplicaDateClienti(d, s, { pornit: true, motiv: '' }).d, d);
  assert.deepEqual(DC.aplicaDateClienti(d, s, { pornit: true, motiv: 'cuvant' }).d, { portofel: 'api', dece: 'date de clienți' });
  assert.deepEqual(DC.aplicaDateClienti({ portofel: 'api' }, s, { pornit: true, motiv: 'cuvant' }).d, { portofel: 'api' });
  // QA R22: „ce facturi am neîncasate?” ajungea la Mail › Facturi, doar pe abonament. Acum o face Jarvis pe API, fără agentul acela; fără cheie, refuză limpede.
  { const r = DC.aplicaDateClienti({ ...d, agent: 'gmail-facturi', doarAbonament: true }, s, { pornit: true, motiv: 'cuvant', numeAgent: 'Facturi' }).d;
    assert.equal(r.portofel, 'api'); assert.equal(r.agent, null); assert.equal(r.doarAbonament, false); assert.match(r.dece, /^date de clienți: Facturi merge doar cu abonamentul/); }
  assert.match(DC.aplicaDateClienti({ ...d, doarAbonament: true }, { ...s, api: false }, { pornit: true, motiv: 'cuvant', numeAgent: 'Facturi', text: 'ce facturi am neîncasate?' }).eroare, /Facturi merge doar cu abonamentul.*nicio cheie API/);
  // Lucrul cu mailul însuși rămâne la contul de mail (merge doar prin claude.ai), cu motivul scris.
  assert.match(DC.aplicaDateClienti({ ...d, doarAbonament: true }, s, { pornit: true, motiv: 'agent', numeAgent: 'Gmail', text: 'am mailuri noi?' }).d.dece, /^Gmail merge doar cu abonamentul/);
  assert.match(DC.aplicaDateClienti({ ...d, doarAbonament: true }, s, { pornit: true, motiv: 'cuvant', numeAgent: 'Facturi', text: 'caută mailul cu factura de la hosting' }).d.dece, /^Facturi merge doar cu abonamentul/);
  assert.match(DC.aplicaDateClienti(d, { ...s, api: false }, { pornit: true, motiv: 'cuvant' }).eroare, /nicio cheie Claude/);
  assert.match(DC.aplicaDateClienti(d, { ...s, creditApi: 0 }, { pornit: true, motiv: 'cuvant' }).eroare, /plafon/);
  const cr = sursa('creier.mjs'); assert.match(cr, /S\.legal\?\.clientiDoarApi \? aplicaDateClienti\(d, s/); assert.match(cr, /s\.abonament && !setari\(\)\.legal\?\.clientiDoarApi \? 'abonament'/);
});
test('proprietarul are setarea pornită din config-personal.mjs (fișier privat, nepublicat)', () => {
  const f = join(RADACINA, 'construire', 'config-personal.mjs'); if (!existsSync(f)) return;
  assert.match(readFileSync(f, 'utf8'), /legal: \{ clientiDoarApi: true, \.\.\.\(vechi\.setari\?\.legal \?\? \{\}\) \}/);
});

/* ---------- Eticheta „asistent AI” ---------- */
const E = await import('../eticheta-ai.mjs');
test('textul și sunetul generate poartă semnul „asistent AI”, o singură dată, citibil și de un program', () => {
  const md = E.marcheazaText('# Rezultat', { acum: new Date('2026-12-18') }); assert.match(md, /^<!-- jarvis-ai-generated: Generat de Jarvis, asistent AI, pe 2026-12-18\./); assert.equal(E.marcheazaText(md), md);
  assert.match(E.marcheazaText('x', { format: 'txt', limba: 'en' }), /^\[jarvis-ai-generated\] Generated by Jarvis, an AI assistant/);
  const wav = Buffer.alloc(45); wav.write('RIFF', 0, 'latin1'); wav.writeUInt32LE(37, 4); wav.write('WAVE', 8, 'latin1'); wav.write('data', 36, 'latin1'); wav.writeUInt32LE(1, 40);
  const m = E.marcheazaWav(wav); assert.equal(m.readUInt32LE(4), m.length - 8); assert.ok(m.includes(Buffer.from('LIST')) && m.includes(Buffer.from('jarvis-ai-generated'))); assert.equal((m.indexOf(Buffer.from('LIST'))) % 2, 0);
  assert.equal(E.marcheazaWav(m), m); assert.equal(E.marcheazaWav(Buffer.from('ID3 mp3')).toString(), 'ID3 mp3');
  const app = readFileSync(join(AICI, 'web', 'app.mjs'), 'utf8'); assert.match(app, /m\.model === 'Fără model' \? '' : T\('l\.ai'\)/);
  for (const f of ['noapte.mjs', 'brief.mjs']) assert.match(sursa(f), /marcheazaText\(/, f + ': fișierele scrise de Jarvis poartă nota');
});

/* ---------- Vocile și vremea ---------- */
test('„doar voci offline” și „Kokoro în loc de Alan” aleg alte voci; implicit nimic nu se schimbă', async () => {
  const { alegeVocea, VOCI_NECOMERCIALE } = await import('../voce.mjs'), voci = [{ id: 'en-GB-RyanNeural', limba: 'en', online: true }, { id: 'en_GB-alan', limba: 'en', online: false }, { id: 'bm_george', limba: 'en', online: false }];
  assert.deepEqual(VOCI_NECOMERCIALE, ['en_GB-alan']);
  assert.deepEqual(alegeVocea({ limba: 'en', voci, online: true }), ['en-GB-RyanNeural', 'en_GB-alan', 'bm_george']);
  assert.deepEqual(alegeVocea({ limba: 'en', voci, online: false, ocolite: VOCI_NECOMERCIALE }), ['bm_george']);
  assert.deepEqual(alegeVocea({ limba: 'en', voci, online: false, ocolite: VOCI_NECOMERCIALE, alese: { en: 'en_GB-alan' } }), ['bm_george'], 'nici aleasă în Setări');
  assert.deepEqual(alegeVocea({ limba: 'en', voci, online: false, ocolite: VOCI_NECOMERCIALE, ceruta: 'en_GB-alan' })[0], 'en_GB-alan', 'la probă, cerută anume, vorbește');
  assert.match(sursa('voce.mjs'), /areNet: \(\) => areNet\(\) && !setari\(\)\.legal\?\.doarVociOffline/);
  assert.match(readFileSync(join(AICI, 'web', 'app.mjs'), 'utf8'), /S\.legal\?\.doarVociOffline \? voci\.filter\(\(x\) => x\.localService\)/);
});
test('MET Norway: localitatea o dată prin Nominatim, prognoza cu aplicația identificată, atribuirea scrisă', async () => {
  const { creeazaMet, sursaVreme, AGENT } = await import('../vreme-met.mjs'), d = join(D, 'met'), cereri = [];
  const t0 = new Date(2026, 11, 18, 9).getTime(); // ora locală: rândurile din 3 în 3 ore
  const serie = [0, 3, 6, 9].map((h) => ({ time: new Date(t0 + h * 3600e3).toISOString(), data: { instant: { details: { air_temperature: 2 + h, wind_speed: 5, wind_speed_of_gust: 9, wind_from_direction: 90, cloud_area_fraction: 50 } }, next_1_hours: { details: { precipitation_amount: 0.2, probability_of_precipitation: 30 } } } }));
  const cere = async (u, o) => { cereri.push([u, o.headers['user-agent']]); return { ok: true, json: async () => (u.includes('nominatim') ? [{ name: 'Beliș', display_name: 'Beliș, Cluj, România', lat: '46.65432', lon: '23.03219' }] : { properties: { timeseries: serie } }) }; };
  const m = creeazaMet({ cere, dosar: d });
  const p = await m.prognoza('Beliș', 1, t0); assert.match(p, /^Beliș, Cluj, România/); assert.match(p, /MET Norway \(CC BY 4\.0\)/); assert.match(p, /\| 10 \| 17 \| E$/m);
  await m.prognoza('beliș', 1, t0); assert.equal(cereri.filter(([u]) => u.includes('nominatim')).length, 1, 'localitatea se caută o singură dată');
  assert.ok(cereri.every(([, ua]) => ua === AGENT && /^Jarvis\/\d/.test(ua))); assert.match(cereri.find(([u]) => u.includes('api.met.no'))[0], /lat=46\.6543&lon=23\.0322/);
  const v = await m.acum('Beliș', t0); assert.equal(v.sursa, 'met-norway'); assert.equal(v.vant, 10); assert.equal(v.din, 'E');
  assert.equal(sursaVreme(d), 'open-meteo'); writeFileSync(join(d, 'config.json'), JSON.stringify({ setari: { legal: { vreme: 'met-norway' } } })); assert.equal(sursaVreme(d), 'met-norway');
  assert.match(sursa('unelte.mjs'), /if \(sursaVreme\(\) === 'met-norway'\) return met\.prognoza/); assert.match(sursa('unelte.mjs'), /Sursa: \$\{ATRIBUIRE\['open-meteo'\]\}/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

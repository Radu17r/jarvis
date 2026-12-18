// Studio: urmărirea randărilor, previzualizarea pe telefon cu „Aprob” și observații pe timecod, spațiul pe discuri și modul filmare.
// Fără rețea și fără model. Totul se întâmplă într-un dosar de probă; clipul adevărat se face cu ffmpeg doar dacă e pe calculator.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-media-')); process.env.JARVIS_DATE = join(D, 'date'); process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; mkdirSync(process.env.JARVIS_DATE);
writeFileSync(join(process.env.JARVIS_DATE, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (...f) => readFileSync(join(AICI, ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const MS = await import('../media-setari.mjs'), R = await import('../randari.mjs'), P = await import('../previzualizare.mjs'), DI = await import('../disc.mjs'), F = await import('../filmare.mjs'), L = await import('../liniste.mjs'), M = await import('../media-server.mjs');
const { dinInterfata, PRIVAT } = await import('../config.mjs');
const GB = 1073741824, MB = 1048576, exporturi = join(D, 'exporturi'); mkdirSync(exporturi);
const arunca = async (f, re) => { await assert.rejects(async () => f(), re); };

/* ---------- Setările ---------- */
test('setările Studioului: valori implicite, verificare și scriere doar în folderul de date', async () => {
  const s = MS.setariMedia();
  assert.deepEqual(s.randari, { pornit: true, foldere: [], stabilSec: 20, blocatMin: 10, intreaba: true }); assert.equal(s.previz.lan, false, 'legătura din rețea e oprită până o pornește omul'); assert.equal(s.previz.lanNeprivat, false, 'iar pe o rețea fără adrese private cere încă un acord'); assert.equal(s.disc.principal, '', 'niciun disc bătut în cuie');
  assert.deepEqual(s.filmare.lista, MS.LISTA_IMPLICITA); assert.ok(s.filmare.lista.filter((x) => !x.startsWith('#')).length >= 15);
  await arunca(() => MS.verificaMedia({ randari: { foldere: ['C:\\'] } }), /nu tot discul/); await arunca(() => MS.verificaMedia({ randari: { foldere: [join(D, 'nu-exista')] } }), /Nu găsesc/); await arunca(() => MS.verificaMedia({ randari: { foldere: ['exporturi'] } }), /calea completă/);
  await arunca(() => MS.verificaMedia({ disc: { pragProcent: 0 } }), /între 1 și 50/); await arunca(() => MS.verificaMedia({ disc: { praguri: { 'disc': 5 } } }), /literă/); await arunca(() => MS.verificaMedia({ filmare: { seara: '25:00' } }), /ora/);
  await arunca(() => MS.verificaMedia({ altceva: {} }), /necunoscută/); await arunca(() => MS.verificaMedia({ randari: { parola: 1 } }), /necunoscută/);
  const n = MS.puneSetariMedia({ randari: { foldere: [{ cale: exporturi, nume: 'Premiere' }, exporturi], stabilSec: 5 }, disc: { praguri: { g: 200 }, principal: 'g', bitrate: 150 }, filmare: { lista: '# Camera\nCamera\n\nObiective' } });
  assert.deepEqual(n.randari.foldere, [{ cale: exporturi, nume: 'Premiere' }], 'același dosar o singură dată'); assert.deepEqual(n.disc.praguri, { 'G:': 200 }); assert.equal(n.disc.principal, 'G:'); assert.deepEqual(n.filmare.lista, ['# Camera', 'Camera', 'Obiective']);
  assert.ok(existsSync(join(PRIVAT, 'media.json'))); assert.deepEqual(readdirSync(exporturi), [], 'în dosarul urmărit nu se scrie nimic');
  // Lista neschimbată urmează limba; una scrisă de om rămâne a lui.
  MS.puneSetariMedia({ filmare: { lista: [] }, disc: { praguri: {}, principal: '', bitrate: 100 } }); dinInterfata({}); const { scrieSetari } = await import('../config.mjs'), { setari } = await import('../setari.mjs');
  scrieSetari({ ...setari(), limba: 'en' }); assert.deepEqual(MS.setariMedia().filmare.lista, MS.LISTA_IMPLICITA_EN); assert.equal(MS.LISTA_IMPLICITA_EN.length, MS.LISTA_IMPLICITA.length);
  scrieSetari({ ...setari(), limba: 'ro' }); assert.deepEqual(MS.setariMedia().filmare.lista, MS.LISTA_IMPLICITA);
});

/* ---------- Randările ---------- */
test('randări: prima privire doar ține minte; un fișier nou e export în lucru, apoi candidat când nu se mai schimbă; unul dispărut e anulat', () => {
  const st = R.stareNoua(), d = 'X:\\exp', f = (nume, marime, mtime) => ({ cale: d + '\\' + nume, marime, mtime }); let t = 1_000_000_000;
  let o = R.observa(st, d, [f('vechi.mp4', 500, t - 3600e3), f('acum.mov', 100, t - 3000)], { acum: t, stabilSec: 20 });
  assert.deepEqual(o.incepute.map((a) => a.cale), [d + '\\acum.mov'], 'la pornire, doar fișierul atins în ultimele secunde e socotit în lucru'); assert.equal(o.candidati.length, 0);
  t += 5000; o = R.observa(st, d, [f('vechi.mp4', 500, t - 3600e3 - 5000), f('acum.mov', 5_000_100, t), f('nou.mp4', 10, t)], { acum: t, stabilSec: 20 });
  assert.deepEqual(o.incepute.map((a) => a.cale), [d + '\\nou.mp4']); assert.equal(st.active.get(d + '\\acum.mov').viteza, 1_000_000, 'viteza de creștere, în octeți pe secundă');
  t += 10_000; o = R.observa(st, d, [f('vechi.mp4', 500, 1), f('acum.mov', 5_000_100, t - 10_000), f('nou.mp4', 10, t - 10_000)], { acum: t, stabilSec: 20 }); assert.equal(o.candidati.length, 0, 'zece secunde de liniște nu ajung');
  t += 10_000; o = R.observa(st, d, [f('vechi.mp4', 500, 1), f('acum.mov', 5_000_100, t - 20_000), f('nou.mp4', 10, t - 20_000)], { acum: t, stabilSec: 20 }); assert.deepEqual(o.candidati.map((a) => a.cale).sort(), [d + '\\acum.mov', d + '\\nou.mp4']);
  o = R.observa(st, d, [f('vechi.mp4', 500, 1), f('acum.mov', 5_000_100, t - 20_000)], { acum: t + 1000, stabilSec: 20 }); assert.deepEqual(o.disparute.map((a) => a.cale), [d + '\\nou.mp4']); assert.ok(!st.active.has(d + '\\nou.mp4'));
});
test('randări: gata, de așteptat, blocat sau eșuat, după ce spune ffprobe și după programele care rulează', () => {
  const t = 2_000_000_000, a = (marime, linisteSec) => ({ cale: 'x.mp4', marime, schimbat: t - linisteSec * 1000 }), o = { acum: t, stabilSec: 20, blocatMin: 10 };
  assert.deepEqual(R.hotaraste(a(900, 25), { ok: true, durata: 12 }, o), { fel: 'gata' }); assert.deepEqual(R.hotaraste(a(900, 25), null, o), { fel: 'gata' }, 'fără ffprobe, liniștea ajunge');
  assert.deepEqual(R.hotaraste(a(0, 25), null, o), { fel: 'asteapta' }, 'un fișier gol abia creat mai așteaptă'); assert.deepEqual(R.hotaraste(a(0, 601), null, o), { fel: 'esuat', motiv: 'gol' });
  assert.deepEqual(R.hotaraste(a(900, 25), { ok: false }, { ...o, exportActiv: true }), { fel: 'asteapta' }, 'programul încă rulează: poate scrie sfârșitul la urmă');
  assert.deepEqual(R.hotaraste(a(900, 601), { ok: false }, { ...o, exportActiv: true }), { fel: 'blocat' }); assert.deepEqual(R.hotaraste(a(900, 30), { ok: false }, o), { fel: 'asteapta' }); assert.deepEqual(R.hotaraste(a(900, 61), { ok: false }, o), { fel: 'esuat', motiv: 'neterminat' });
  assert.deepEqual(R.dinTasklist('"Adobe Premiere Pro.exe","4321","Console","1","2,345,678 K"\r\n"chrome.exe","1","Console","1","5 K"\r\n"Adobe Media Encoder.exe","77","Console","1","9 K"\r\n"ffmpeg.exe","9","Console","1","1 K"'), ['Premiere Pro', 'Media Encoder', 'ffmpeg']);
  assert.deepEqual(R.dinTasklist(''), []);
});
test('randări, pe un dosar adevărat: început, gata cu durata, blocat și reluat, eșuat, anulat; lista se ține minte, iar dosarul nu e atins', async () => {
  R._test.reseteaza(); const s = { foldere: [{ cale: exporturi, nume: '' }], stabilSec: 20, blocatMin: 10 }, stare = R.stareNoua(); let t = Date.now(), rulate = [], proba = async () => ({ ok: true, durata: 204.5, w: 3840, h: 2160, fps: 25 });
  const pas = () => R.pas({ s, stare, acum: () => t, proba: (c) => proba(c), procese: async () => rulate });
  writeFileSync(join(exporturi, 'de-ieri.mp4'), 'x'); utimesSync(join(exporturi, 'de-ieri.mp4'), new Date(t - 864e5), new Date(t - 864e5)); writeFileSync(join(exporturi, 'note.txt'), 'nu e export');
  assert.deepEqual(await pas(), [], 'ce era deja acolo nu se anunță');
  const clip = join(exporturi, 'reel_v3.mp4'); writeFileSync(clip, Buffer.alloc(1000)); t += 5000;
  let ev = await pas(); assert.deepEqual(ev.map((e) => [e.fel, e.rand.nume, e.rand.stare]), [['inceput', 'reel_v3.mp4', 'lucru']]);
  writeFileSync(clip, Buffer.alloc(3 * MB)); t += 5000; assert.deepEqual(await pas(), []); assert.equal(R.randari()[0].marime, 3 * MB);
  t += 21_000; ev = await pas(); assert.equal(ev.length, 1); assert.equal(ev[0].fel, 'gata'); assert.deepEqual([ev[0].rand.stare, ev[0].rand.durata, ev[0].rand.w, ev[0].rand.fps], ['gata', 204.5, 3840, 25]);
  assert.equal(R.textEveniment(ev[0]), 'Exportul „reel_v3.mp4” e gata: 3 MB, durează 3:25.'); assert.equal(R.ultimulExport().cale, clip);
  t += 60_000; assert.deepEqual(await pas(), [], 'un export terminat nu se mai anunță a doua oară');
  // Un export care rămâne pe loc cât programul încă rulează, apoi își revine.
  const greu = join(exporturi, 'film.mov'); writeFileSync(greu, Buffer.alloc(5000)); t += 5000; await pas(); proba = async () => ({ ok: false }); rulate = ['Media Encoder'];
  t += 30_000; assert.deepEqual(await pas(), [], 'neterminat, dar programul rulează: mai așteaptă'); t += 600_000; ev = await pas();
  assert.deepEqual(ev.map((e) => [e.fel, e.rand.stare, e.rand.minute]), [['blocat', 'blocat', 11]]); assert.match(R.textEveniment(ev[0]), /stă pe loc de 11 minute/); t += 30_000; assert.deepEqual(await pas(), [], 'blocat se spune o singură dată');
  assert.deepEqual(R.programeActive(), ['Media Encoder']);
  writeFileSync(greu, Buffer.alloc(9000)); t += 5000; ev = await pas(); assert.deepEqual(ev.map((e) => [e.fel, e.rand.stare]), [['reluat', 'lucru']]);
  // Programul s-a închis și fișierul a rămas neterminat: eșuat.
  rulate = []; t += 70_000; ev = await pas(); assert.deepEqual(ev.map((e) => [e.fel, e.rand.motiv]), [['esuat', 'neterminat']]); assert.match(R.textEveniment(ev[0]), /pare eșuat/);
  // Un export oprit de om: fișierul dispare.
  const oprit = join(exporturi, 'oprit.mp4'); writeFileSync(oprit, 'abc'); t += 5000; await pas(); rmSync(oprit); t += 5000; ev = await pas(); assert.deepEqual(ev.map((e) => [e.fel, e.rand.stare]), [['anulat', 'anulat']]); assert.equal(R.textEveniment(ev[0]), null);
  // Lista: cele mai noi întâi, ținută pe disc; telefonul nu află căile.
  assert.deepEqual(R.randari().map((r) => [r.nume, r.stare]), [['oprit.mp4', 'anulat'], ['film.mov', 'esuat'], ['reel_v3.mp4', 'gata']]); assert.equal(R.randari({ cuCai: false })[0].cale, undefined);
  assert.equal(JSON.parse(readFileSync(join(PRIVAT, 'randari.json'), 'utf8')).lista.length, 3);
  assert.deepEqual(readdirSync(exporturi).sort(), ['de-ieri.mp4', 'film.mov', 'note.txt', 'reel_v3.mp4'], 'urmărirea nu a creat, mutat sau șters nimic'); assert.equal(statSync(clip).size, 3 * MB);
  // Jarvis repornit în timpul unui export: rândul rămas „în lucru” se termină ca de obicei; unul al cărui fișier a dispărut e trecut ca oprit.
  proba = async () => ({ ok: true, durata: 10 }); const lung = join(exporturi, 'lung.mp4'), pierdut = join(exporturi, 'pierdut.mp4'); writeFileSync(lung, 'abcdef'); writeFileSync(pierdut, 'abc'); t = Date.now() + 2000; await pas();
  assert.deepEqual(R.randari().slice(0, 2).map((r) => r.stare), ['lucru', 'lucru']); rmSync(pierdut); const dupaRepornire = R.stareNoua(); t += 60_000;
  ev = await R.pas({ s, stare: dupaRepornire, acum: () => t, proba, procese: async () => [] }); assert.deepEqual(ev.map((e) => [e.fel, e.rand.nume]), [['anulat', 'pierdut.mp4']]);
  ev = await R.pas({ s, stare: dupaRepornire, acum: () => t + 1000, proba, procese: async () => [] }); assert.deepEqual(ev.map((e) => [e.fel, e.rand.nume, e.rand.durata]), [['gata', 'lung.mp4', 10]]); rmSync(lung);
  // Un disc scos: niciun eveniment, nicio concluzie.
  assert.deepEqual(await R.pas({ s: { ...s, foldere: [{ cale: join(D, 'disc-scos') }] }, stare: R.stareNoua(), acum: () => t }), []);
  assert.doesNotMatch(sursa('randari.mjs'), /\b(rmSync|unlink|rename\(|copyFile|writeFile\((?!FISIER)|appendFile|mkdir)/, 'modulul nu are cu ce să scrie în dosarele urmărite');
});

/* ---------- Previzualizarea ---------- */
test('previzualizare: planul ține bucățile sub 8 MB și nu mărește clipul; timecodul e același pe calculator și în pagină', async () => {
  const p = P.plan({ h: 2160, audio: true }); assert.equal(p.inaltime, 720); assert.ok(p.maxim < P.LIMITE.segment, 'cel mai rău caz: ' + p.maxim); assert.equal(P.LIMITE.segment, 8 * MB);
  assert.equal(P.plan({ h: 480 }).inaltime, 480, 'un clip mic nu se mărește'); assert.equal(P.plan({ h: 1081 }).inaltime, 720); assert.equal(P.plan({ h: 361 }).inaltime, 360, 'înălțime pară');
  const a = P.argumente('S:\\sursa.mov', 'complet.mp4', p); assert.equal(a[a.indexOf('-i') + 1], 'S:\\sursa.mov'); assert.equal(a.at(-1), 'complet.mp4', 'ieșirea e un nume fără cale: se scrie doar în dosarul de lucru al lui Jarvis');
  assert.ok(a.includes('libx264') && a.includes('scale=-2:720:flags=bicubic,format=yuv420p') && a.includes('900k')); assert.equal(a.filter((x) => /sursa/.test(x)).length, 1);
  const { timecod } = await import('../web/media.mjs');
  for (const [sec, fps, tc] of [[0, 25, '00:00:00:00'], [83.5, 25, '00:01:23:12'], [3723.04, 25, '01:02:03:01'], [59.999, 30, '00:00:59:29'], [10.5, 29.97, '00:00:10:15'], [61.2, 0, '00:01:01'], [1, 23.976, '00:00:01:00']]) { assert.equal(P.timecod(sec, fps), tc); assert.equal(timecod(sec, fps), tc, 'pagina'); }
  assert.deepEqual(P.dinFfprobe(JSON.stringify({ format: { duration: '204.480000' }, streams: [{ codec_type: 'video', codec_name: 'hevc', width: 3840, height: 2160, avg_frame_rate: '25/1' }, { codec_type: 'audio', codec_name: 'aac' }] })), { ok: true, durata: 204.48, w: 3840, h: 2160, fps: 25, video: 'hevc', audio: 'aac' });
  assert.deepEqual(P.dinFfprobe('moov atom not found'), { ok: false }); assert.deepEqual(P.dinFfprobe(JSON.stringify({ format: {}, streams: [] })), { ok: false });
});
// O previzualizare pusă de mână în listă, ca observațiile și bucățile să poată fi probate și fără ffmpeg.
function previzDeProba({ nume = 'reclama_v2.mp4', proiect = '' } = {}) {
  const dosar = join(D, 'client'); mkdirSync(dosar, { recursive: true }); const clip = join(dosar, nume); writeFileSync(clip, 'CLIPUL ORIGINAL');
  const id = 'proba' + Math.random().toString(16).slice(2, 9), d = join(P._test.DOSAR, id); mkdirSync(d, { recursive: true });
  const bucati = [Buffer.alloc(250_000, 1), Buffer.alloc(100_001, 2)]; bucati.forEach((b, i) => writeFileSync(join(d, `s00${i}.mp4`), b)); writeFileSync(join(d, 'complet.mp4'), Buffer.concat(bucati));
  const lista = (() => { try { return JSON.parse(readFileSync(join(P._test.DOSAR, 'lista.json'), 'utf8')).lista; } catch { return []; } })();
  lista.unshift({ id, cheie: 'ab'.repeat(18), sursa: clip, nume, proiect, facut: new Date().toISOString(), stare: 'gata', progres: 100, durata: 90, fps: 25, w: 1920, h: 1080, segmente: [{ octeti: 250_000, de: 0, dur: 45 }, { octeti: 100_001, de: 45, dur: 45 }], aprobat: null, note: [], fisierNote: '' });
  writeFileSync(join(P._test.DOSAR, 'lista.json'), JSON.stringify({ v: 1, lista })); P._test.reseteaza(); return { id, clip, dosar };
}
test('observațiile primesc timecodul clipului și se scriu într-un fișier .md lângă clip; „Aprob” se notează; clipul rămâne neatins', async () => {
  const { id, clip, dosar } = previzDeProba(), note = join(dosar, 'reclama_v2 - observatii.md');
  let p = P.adaugaNota(id, { tc: 83.5, text: '  Logo-ul intră\nprea târziu ' }, 'telefon'); assert.deepEqual([p.note[0].timecod, p.note[0].text, p.note[0].dePe, p.note[0].tc], ['00:01:23:12', 'Logo-ul intră prea târziu', 'telefon', 83.5]); assert.equal(p.fisierNote, note);
  P.adaugaNota(id, { tc: 999, text: 'Finalul e bun' }); assert.equal(P.previzualizare(id).note[1].timecod, '00:01:30:00', 'un timp de după sfârșit se oprește la durata clipului');
  await arunca(() => P.adaugaNota(id, { tc: 1, text: '   ' }), /goală/); await arunca(() => P.adaugaNota('nu-exista', { tc: 1, text: 'x' }), /nu mai e/);
  p = P.aproba(id, 'telefon'); assert.ok(p.aprobat); P.aproba(id, 'telefon');
  const text = readFileSync(note, 'utf8');
  assert.match(text, /^# Observații: reclama_v2\.mp4\n/); assert.match(text, /- \*\*00:01:23:12\*\* Logo-ul intră prea târziu _\(de pe telefon, /); assert.match(text, /- \*\*00:01:30:00\*\* Finalul e bun _\(de pe calculator, /);
  assert.equal(text.match(/\*\*Aprobat\*\*/g).length, 1, 'aprobarea se scrie o singură dată'); assert.match(text, /de pe telefon, după 2 observații\./);
  assert.equal(readFileSync(clip, 'utf8'), 'CLIPUL ORIGINAL'); assert.deepEqual(readdirSync(dosar).sort(), ['reclama_v2 - observatii.md', 'reclama_v2.mp4'], 'lângă clip apare doar fișierul de observații');
  P.adaugaNota(id, { tc: 2, text: 'Încă una, după aprobare' }); assert.equal(P.previzualizare(id).aprobat, null, 'o observație nouă cere o aprobare nouă');
  // Pagina de pe calculator află unde e fișierul; telefonul doar că există.
  assert.equal(P.pentruEcran(P.previzualizare(id)).fisierNote, note); const tel = P.pentruEcran(P.previzualizare(id), { cuCai: false }); assert.deepEqual([tel.sursa, tel.fisierNote, tel.cheie, tel.areNote, tel.tcDurata], [undefined, undefined, undefined, true, '00:01:30:00']);
});
test('cu un proiect dat, observațiile stau lângă proiect, iar proiectul nu e atins; cu setarea „jarvis”, în folderul de lucru; fără drept de scriere, tot nu se pierd', () => {
  const dp = join(D, 'proiect'); mkdirSync(dp, { recursive: true }); const prproj = join(dp, 'Reclama.prproj'); writeFileSync(prproj, 'PROIECT PREMIERE');
  const a = previzDeProba({ nume: 'export_final.mp4', proiect: prproj }); P.adaugaNota(a.id, { tc: 12, text: 'Muzica mai încet' });
  assert.equal(P.previzualizare(a.id).fisierNote, join(dp, 'Reclama - observatii.md')); assert.equal(readFileSync(prproj, 'utf8'), 'PROIECT PREMIERE'); assert.deepEqual(readdirSync(dp).sort(), ['Reclama - observatii.md', 'Reclama.prproj']);
  const b = previzDeProba({ nume: 'altul.mp4', proiect: dp }); assert.equal(P.caleNote(P.previzualizare(b.id)), join(dp, 'altul - observatii.md'), 'proiectul dat ca dosar');
  assert.equal(P.caleNote(P.previzualizare(b.id), { note: 'jarvis' }), join(D, 'lucru', 'Observatii', 'altul - observatii.md'));
  // Un loc în care nu se poate scrie (aici: calea trece printr-un fișier): observația ajunge în folderul lui Jarvis.
  const c = previzDeProba({ nume: 'blocat.mp4', proiect: '' }), p = P.previzualizare(c.id); p.sursa = join(c.clip, 'imposibil', 'x.mp4'); P.adaugaNota(c.id, { tc: 1, text: 'Tot se ține minte' });
  assert.equal(P.previzualizare(c.id).fisierNote, join(P._test.DOSAR, c.id, 'observatii.md')); assert.match(readFileSync(P.previzualizare(c.id).fisierNote, 'utf8'), /Tot se ține minte/);
  assert.doesNotMatch(sursa('previzualizare.mjs'), /prproj/i, 'modulul nu știe nimic despre fișierele de proiect');
});
test('bucățile ajung pe telefon în părți care încap într-un plic al releului și se lipesc la loc; de pe telefon nu se dau căi', async () => {
  const { id } = previzDeProba({ nume: 'pentru-telefon.mp4' }), primite = [];
  assert.equal(await M.dePeTelefonMedia({ tip: 'costuri' }, () => {}), false, 'alte cereri nu sunt ale Studioului');
  assert.equal(await M.dePeTelefonMedia({ tip: 'media', ce: 'segment', date: { id, seg: 0 } }, (e) => primite.push(e)), true);
  assert.equal(primite.length, 3); assert.ok(primite.every((e) => e.tip === 'media-bucata' && e.din === 3 && e.seg === 0 && JSON.stringify({ c: 'abcdefgh', e }).length < 180_000), 'fiecare parte încape într-un plic (180 000 de octeți)');
  assert.ok(Buffer.concat(primite.map((e) => Buffer.from(e.date, 'base64'))).equals(Buffer.alloc(250_000, 1)));
  const rele = []; await M.dePeTelefonMedia({ tip: 'media', ce: 'segment', date: { id, seg: 7 } }, (e) => rele.push(e)); assert.deepEqual(rele.map((e) => e.tip), ['eroare']);
  for (const [ce, date] of [['setari', { pune: { previz: { lan: true } } }], ['folder-alege', {}], ['clip-alege', {}], ['previz-fa', { sursa: 'C:\\Windows\\win.ini' }], ['rezumat', {}]]) { const r = []; await M.dePeTelefonMedia({ tip: 'media', ce, date }, (e) => r.push(e)); assert.match(r[0].mesaj, /doar de pe calculator/, ce); }
  assert.equal(MS.setariMedia().previz.lan, false);
  // Observația și aprobarea merg de pe telefon și sunt notate ca venind de acolo.
  const r = []; await M.dePeTelefonMedia({ tip: 'media', ce: 'previz-nota', date: { id, tc: 46, text: 'Taie aici' } }, (e) => r.push(e)); assert.equal(r[0].tip, 'media'); const p = r[0].previz.find((x) => x.id === id);
  assert.deepEqual([p.note[0].timecod, p.note[0].dePe, p.sursa, p.cheie], ['00:00:46:00', 'telefon', undefined, undefined]);
  const st = []; await M.dePeTelefonMedia({ tip: 'media', ce: 'stare', date: null }, (e) => st.push(e));
  assert.equal(st[0].tip, 'media'); assert.ok(!JSON.stringify(st[0]).includes(D.replace(/\\/g, '\\\\')), 'starea trimisă pe telefon nu are căi de pe calculator'); assert.deepEqual(st[0].setari.randari.foldere, []);
  // Releul lasă să treacă cererea `media`, cu exact două câmpuri.
  assert.match(sursa('releu-pc.mjs'), /SCURTE\.media = \{ ce: 'string', date: 'object' \};/); assert.match(sursa('server.mjs'), /if \(await dePeTelefonMedia\(c, emite\)\) return;/);
});
test('legătura din rețeaua de acasă: oprită din start; pornită, dă doar previzualizarea cui are cheia ei, cu salturi în clip', async () => {
  const { id } = previzDeProba({ nume: 'in-retea.mp4' });
  assert.equal(await P.legaturaLan(), null, 'cu setarea oprită nu ascultă nimic'); assert.equal(await P.linkLan(id), null);
  assert.equal(P.adresaLocala({ a: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }], b: [{ family: 'IPv4', internal: false, address: '8.8.8.8' }, { family: 'IPv6', internal: false, address: 'fe80::1' }, { family: 'IPv4', internal: false, address: '192.168.1.20' }] }), '192.168.1.20', 'doar o adresă din rețeaua locală');
  assert.equal(P.adresaLocala({ b: [{ family: 'IPv4', internal: false, address: '8.8.8.8' }] }), null);
  // O rețea cu adrese care nu sunt private (un router de acasă pus neobișnuit, dar la fel arată și una publică): nimic fără al doilea acord.
  const neobisnuita = { b: [{ family: 'IPv4', internal: false, address: '198.51.100.7', netmask: '255.255.255.0' }] };
  assert.equal(P.adresaLocala(neobisnuita), null, 'fără acordul anume, pe o rețea fără adrese private nu ascultă'); assert.equal(P.adresaLocala(neobisnuita, { siNeprivata: true }), '198.51.100.7');
  assert.deepEqual(P.reteaLocala(neobisnuita), { are: true, privata: false }); assert.deepEqual(P.reteaLocala({ b: [{ family: 'IPv4', internal: false, address: '10.0.0.5', netmask: '255.0.0.0' }] }), { are: true, privata: true }); assert.deepEqual(P.reteaLocala({}), { are: false, privata: false });
  for (const a of ['172.15.0.1', '172.32.0.1', '192.169.1.1', '11.0.0.1', '100.64.0.1']) assert.equal(P.adresaLocala({ b: [{ family: 'IPv4', internal: false, address: a, netmask: '255.255.255.0' }] }), null, a + ' nu e adresă privată');
  for (const a of ['10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.0.9']) assert.equal(P.adresaLocala({ b: [{ family: 'IPv4', internal: false, address: a, netmask: '255.255.255.0' }] }), a);
  assert.equal(P.adresaLocala({ b: [{ family: 'IPv4', internal: false, address: '86.1.2.3', netmask: '255.255.255.255' }, { family: 'IPv4', internal: false, address: '86.1.2.4', netmask: '255.0.0.0' }] }, { siNeprivata: true }), null, 'o adresă dată direct de furnizor nu e rețea de acasă, nici cu acord');
  // Al doilea acord se poate da doar de pe calculator, se ține doar cât e pornită legătura și se șterge odată cu ea.
  MS.puneSetariMedia({ previz: { lan: true, lanNeprivat: true } }); assert.equal(MS.setariMedia().previz.lanNeprivat, true); MS.puneSetariMedia({ previz: { lan: false } }); assert.deepEqual([MS.setariMedia().previz.lan, MS.setariMedia().previz.lanNeprivat], [false, false]);
  MS.puneSetariMedia({ previz: { lanNeprivat: true } }); assert.equal(MS.setariMedia().previz.lanNeprivat, false, 'fără legătura pornită, acordul nu rămâne');
  assert.match(sursa('web/media.mjs'), /md\.p\.lan\.neprivat/); assert.match(sursa('web/media.mjs'), /S\.retea\?\.are && !S\.retea\.privata/); assert.equal(typeof (await M.stareMedia('telefon')).retea.privata, 'boolean');
  const baza = await P.legaturaLan({ pornit: true, gazda: '127.0.0.1', port: 4794 }), cheie = 'ab'.repeat(18); assert.equal(baza, 'http://127.0.0.1:4794');
  try {
    for (const cale of ['/', '/v/', `/v/${'cd'.repeat(18)}/`, `/v/${cheie}/../lista.json`, `/v/${cheie}/s000.mp4`, '/api/stare']) assert.equal((await fetch(baza + cale)).status, 404, cale);
    assert.equal((await fetch(`${baza}/v/${cheie}/`, { method: 'POST' })).status, 404);
    const pagina = await fetch(`${baza}/v/${cheie}/`); assert.equal(pagina.status, 200); assert.match(await pagina.text(), /<video src="complet\.mp4" controls/); assert.match(pagina.headers.get('content-security-policy'), /default-src 'none'/);
    const tot = await fetch(`${baza}/v/${cheie}/complet.mp4`); assert.equal(tot.status, 200); assert.equal((await tot.arrayBuffer()).byteLength, 350_001); assert.equal(tot.headers.get('content-type'), 'video/mp4');
    const parte = await fetch(`${baza}/v/${cheie}/complet.mp4`, { headers: { range: 'bytes=249999-250001' } }); assert.equal(parte.status, 206); assert.equal(parte.headers.get('content-range'), 'bytes 249999-250001/350001'); assert.deepEqual([...new Uint8Array(await parte.arrayBuffer())], [1, 2, 2]);
    assert.equal((await fetch(`${baza}/v/${cheie}/complet.mp4`, { headers: { range: 'bytes=999999-' } })).status, 416);
  } finally { await P.legaturaLan({ pornit: false }); }
  await assert.rejects(fetch(baza + '/v/' + cheie + '/'), 'după oprire nu mai ascultă');
});
test('cu ffmpeg pe calculator: un clip adevărat devine o previzualizare H.264 în bucăți mici, iar sursa rămâne neatinsă', async () => {
  P._test.reseteaza(); if (!(await P.areFfmpeg())) { console.log('         (ffmpeg lipsește: proba cu un clip adevărat e sărită)'); await arunca(() => P.faPrevizualizare({ sursa: join(exporturi, 'reel_v3.mp4') }), /ffmpeg/); return; }
  const clip = join(D, 'client', 'proba_1080.mp4'); mkdirSync(dirname(clip), { recursive: true });
  execFileSync(await P.program('ffmpeg'), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=25:duration=5', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', clip]);
  const inainte = statSync(clip), info = await P.proba(clip); assert.deepEqual([info.ok, info.w, info.h, info.fps, Math.round(info.durata)], [true, 1920, 1080, 25, 5]);
  const vazute = [], p = await P.faPrevizualizare({ sursa: clip }, { laSchimbare: (x) => vazute.push(x.stare), optiuni: { segSec: 2 } }); assert.equal(p.stare, 'lucru'); await p.gata;
  assert.equal(p.stare, 'gata', p.eroare); assert.equal(vazute.at(-1), 'gata'); assert.equal(p.inaltime, 720); assert.equal(p.segmente.length, 3, 'cinci secunde în bucăți de câte două');
  assert.ok(p.segmente.every((s) => s.octeti > 0 && s.octeti <= P.LIMITE.segment)); assert.deepEqual(p.segmente.map((s) => Math.round(s.de)), [0, 2, 4]);
  const b0 = P.segment(p.id, 0), f0 = join(D, 'b0.mp4'); writeFileSync(f0, b0); const i0 = await P.proba(f0); assert.deepEqual([i0.ok, i0.video, i0.audio, i0.h, i0.w], [true, 'h264', 'aac', 720, 1280], 'fiecare bucată se poate reda singură');
  const dupa = statSync(clip); assert.deepEqual([dupa.size, dupa.mtimeMs], [inainte.size, inainte.mtimeMs], 'sursa nu a fost atinsă'); assert.deepEqual(readdirSync(dirname(clip)).filter((f) => f.startsWith('proba_1080')), ['proba_1080.mp4']);
  await arunca(() => P.faPrevizualizare({ sursa: join(D, 'client', 'nu-exista.mp4') }), /Nu găsesc/); writeFileSync(join(D, 'client', 'text.mp4'), 'nu e clip'); await arunca(() => P.faPrevizualizare({ sursa: join(D, 'client', 'text.mp4') }), /nu e un clip/);
  assert.equal(P.stergePrevizualizare(p.id), true); assert.ok(!existsSync(join(P._test.DOSAR, p.id))); assert.ok(existsSync(clip), 'ștergerea previzualizării nu atinge clipul');
});

/* ---------- Spațiul pe discuri ---------- */
test('spațiu: liber pe fiecare disc, prag în procente sau în GB, niveluri și orele de filmare 4K', () => {
  const statfs = (c) => { if (c === 'C:\\') return { bsize: 4096, blocks: 500 * GB / 4096, bavail: 120 * GB / 4096 }; if (c === 'G:\\') return { bsize: 131072, blocks: 4000 * GB / 131072, bavail: 300 * GB / 131072 }; if (c === 'E:\\') return { bsize: 512, blocks: 0, bavail: 0 }; throw new Error('ENOENT'); };
  const lista = DI.discuri({ statfs }); assert.deepEqual(lista, [{ disc: 'C:', total: 500 * GB, liber: 120 * GB }, { disc: 'G:', total: 4000 * GB, liber: 300 * GB }], 'cititorul gol și literele fără disc lipsesc');
  const s = { pragProcent: 10, praguri: {}, principal: '', bitrate: 100, luni: 6 };
  assert.equal(DI.principal(lista, s, 'C:').disc, 'G:', 'cel mai mare disc în afara celui cu Windows'); assert.equal(DI.principal(lista, { ...s, principal: 'C:' }, 'C:').disc, 'C:'); assert.equal(DI.principal([lista[0]], s, 'C:').disc, 'C:'); assert.equal(DI.principal([], s), null);
  assert.equal(DI.nivel(lista[0], s), 'ok'); assert.equal(DI.nivel(lista[1], s), 'atentie', '300 din 4000 GB e sub 10%'); assert.equal(DI.nivel({ ...lista[1], liber: 199 * GB }, s), 'critic'); assert.equal(DI.nivel(lista[1], { ...s, praguri: { 'G:': 200 } }), 'ok', 'pragul în GB are întâietate');
  assert.equal(DI.oreFilmare(100 * GB, 100), 2.3); assert.equal(DI.oreFilmare(300 * GB, 150), 4.7); assert.equal(DI.oreFilmare(GB, 0), 0);
  const st = DI.stareDisc({ s, lista }); assert.equal(st.principal, 'G:'); assert.deepEqual(st.discuri.map((d) => [d.disc, d.nivel, d.ore]), [['C:', 'ok', 2.8], ['G:', 'atentie', 7.1]]);
  assert.equal(DI.textAvertizare(st.discuri[1], 100), 'Pe G: au rămas 300 GB (8%): ajunge pentru ~7,1 ore de filmare 4K la 100 Mbps. Nu șterg și nu mut nimic singur; în Studio › Spațiu îți arăt ce s-ar putea muta.');
  // Se anunță doar înrăutățirea, o singură dată; revenirea și statul pe loc nu.
  assert.deepEqual(DI.schimbari({}, st).deAnuntat.map((d) => d.disc), ['G:']); assert.deepEqual(DI.schimbari({ 'C:': 'ok', 'G:': 'atentie' }, st).deAnuntat, []); assert.deepEqual(DI.schimbari({ 'G:': 'critic' }, st).deAnuntat, []);
  const critic = DI.stareDisc({ s, lista: [{ ...lista[1], liber: 100 * GB }] }); assert.deepEqual(DI.schimbari({ 'G:': 'atentie' }, critic).deAnuntat.map((d) => d.nivel), ['critic']); assert.match(DI.textAvertizare(critic.discuri[0], 100), /foarte puțin/);
  assert.ok(DI.discuri().some((d) => d.total > 0 && d.liber >= 0), 'pe calculatorul acesta se vede cel puțin un disc');
});
test('ce s-ar putea muta: dosarele mari și vechi, doar citind; nimic nu e mutat sau șters', async () => {
  const r = join(D, 'disc'), acum = Date.now(), vechi = new Date(acum - 400 * 864e5), fisier = (cale, kb, data) => { mkdirSync(dirname(cale), { recursive: true }); writeFileSync(cale, Buffer.alloc(kb * 1024)); if (data) utimesSync(cale, data, data); };
  fisier(join(r, 'Proiecte 2024', 'Nunta', 'A001.mov'), 300, vechi); fisier(join(r, 'Proiecte 2024', 'Nunta', 'audio', 'a.wav'), 50, vechi); fisier(join(r, 'Proiecte 2024', 'Reclama', 'B001.mov'), 200, vechi);
  fisier(join(r, 'Proiecte 2026', 'Vechi', 'C001.mov'), 150, vechi); fisier(join(r, 'Proiecte 2026', 'In lucru', 'D001.mov'), 500, null); fisier(join(r, 'Mic', 'x.txt'), 1, vechi); fisier(join(r, '$RECYCLE.BIN', 'y.mov'), 900, vechi); fisier(join(r, 'System Volume Information', 'z'), 900, vechi);
  const toate = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? toate(join(d, x.name)) : [`${join(d, x.name)}:${statSync(join(d, x.name)).size}:${statSync(join(d, x.name)).mtimeMs}`])), inainte = toate(r);
  const p = await DI.propuneri(r, { luni: 6, minim: 100 * 1024, acum });
  assert.deepEqual(p.propuneri.map((x) => [x.cale, x.octeti, x.fisiere]), [[join(r, 'Proiecte 2024'), 550 * 1024, 3], [join(r, 'Proiecte 2026', 'Vechi'), 150 * 1024, 1]], 'un dosar vechi cu totul apare el; dintr-unul amestecat, doar subdosarul vechi; cele mici și cele de sistem, deloc');
  assert.equal(p.partial, false); assert.ok(Math.abs(p.propuneri[0].recent - vechi.getTime()) < 5000);
  assert.deepEqual((await DI.propuneri(r, { luni: 24, minim: 1, acum })).propuneri, [], 'nimic nu e mai vechi de doi ani');
  assert.equal((await DI.propuneri(r, { luni: 6, minim: 1, acum, buget: -1 })).partial, true, 'când timpul se termină, o spune');
  assert.deepEqual(toate(r), inainte, 'căutarea nu a schimbat nimic');
  assert.doesNotMatch(sursa('disc.mjs'), /\b(rmSync|rm\(|unlink|rmdir|rename\(|copyFile|cpSync|mkdir)/, 'modulul nu are cu ce să mute sau să șteargă'); assert.match(sursa('disc.mjs'), /import \{ readFileSync, renameSync, statfsSync, writeFileSync \} from 'node:fs';/, 'scrie doar fișierele lui de stare');
});

/* ---------- Modul filmare ---------- */
const ICS = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Filmare reclamă', 'DTSTART:20261218T100000', 'DTEND:20261218T160000', 'LOCATION:Strada Republicii 12\\, Brașov\\, România', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Întâlnire', 'DTSTART:20261218T180000', 'DTEND:20261218T190000', 'END:VEVENT', 'BEGIN:VEVENT', 'SUMMARY:Nuntă', 'CATEGORIES:Shoot', 'DTSTART;VALUE=DATE:20261220', 'END:VEVENT',
  'BEGIN:VEVENT', 'SUMMARY:Filmare răsărit', 'DTSTART:20261222T060000', 'DTEND:20261222T080000', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const CUVINTE = 'filmare, shoot', la = (zi, h, m = 0) => new Date(2026, 11, zi, h, m).getTime();
const TABEL = ['Brașov, Brașov, România. Ora locală | temp °C | ploaie % | nori % | vânt kn | rafale kn | vântul vine din', '2026-12-17, răsărit 07:55, apus 16:38', '09:00 | 1 | 80 | 100 | 10 | 20 | V', '12:00 | 2 | 90 | 100 | 12 | 22 | V',
  '2026-12-18, răsărit 07:56, apus 16:39', '06:00 | -3 | 5 | 20 | 4 | 8 | NV', '09:00 | -1 | 5 | 30 | 5 | 9 | NV', '12:00 | 3 | 10 | 40 | 6 | 12 | N', '15:00 | 2 | 10 | 60 | 6 | 11 | N', '18:00 | -1 | 20 | 90 | 4 | 8 | N'].join('\n');
test('filmările din calendar: locul evenimentului, cele care urmează și momentele celor două mesaje', () => {
  const ev = L.citesteIcs(ICS); assert.equal(ev[0].loc, 'Strada Republicii 12, Brașov, România'); assert.equal(ev[1].loc, undefined); assert.equal(ev[2].ziIntreaga, true);
  const f = F.filmariViitoare(ev, CUVINTE, la(17, 12)); assert.deepEqual(f.map((e) => e.titlu), ['Filmare reclamă', 'Nuntă', 'Filmare răsărit']); assert.match(f[0].cheie, /^\d+-[0-9a-f]{8}$/);
  assert.deepEqual(F.filmariViitoare(ev, CUVINTE, la(18, 12)).map((e) => e.titlu), ['Filmare reclamă', 'Nuntă', 'Filmare răsărit'], 'cea în curs rămâne prima'); assert.deepEqual(F.filmariViitoare(ev, CUVINTE, la(18, 16, 1)).map((e) => e.titlu), ['Nuntă', 'Filmare răsărit']);
  assert.deepEqual(F.filmariViitoare(ev, 'nunta', la(17, 12)).map((e) => e.titlu), ['Nuntă'], 'fără diacritice merge la fel'); assert.deepEqual(F.filmariViitoare(ev, CUVINTE, la(17, 12), 2).map((e) => e.titlu), ['Filmare reclamă']);
  const s = { seara: '19:00', dimineata: '07:00' };
  assert.deepEqual(F.momente(f[0], s), { seara: la(17, 19), dimineata: la(18, 7) }); assert.deepEqual(F.momente(f[1], s), { seara: la(19, 19), dimineata: la(20, 7) }, 'toată ziua');
  assert.deepEqual(F.momente(f[2], s), { seara: la(21, 19), dimineata: la(22, 4) }, 'o filmare la șase dimineața: mesajul vine cu două ore înainte');
  const e = f[0];
  assert.equal(F.deTrimis(e, s, {}, la(17, 18, 59)), null); assert.equal(F.deTrimis(e, s, {}, la(17, 19)), 'seara'); assert.equal(F.deTrimis(e, s, {}, la(17, 23, 30)), 'seara'); assert.equal(F.deTrimis(e, s, {}, la(18, 0, 30)), null, 'după miezul nopții nu mai e „mâine”');
  assert.equal(F.deTrimis(e, s, { [e.cheie]: { seara: 'x' } }, la(17, 20)), null, 'o singură dată'); assert.equal(F.deTrimis(e, s, { [e.cheie]: { seara: 'x' } }, la(18, 7)), 'dimineata');
  assert.equal(F.deTrimis(e, s, {}, la(18, 11)), 'dimineata', 'calculator pornit târziu: încă o spune'); assert.equal(F.deTrimis(e, s, {}, la(18, 16)), null, 'după filmare, nu'); assert.equal(F.deTrimis(e, s, { [e.cheie]: { dimineata: 'x' } }, la(18, 8)), null);
});
test('vremea de la locul filmării: se încearcă numele din adresă, apoi locul implicit; se ia doar ziua filmării', async () => {
  assert.deepEqual(F.locuriDeIncercat('Strada Republicii 12, Brașov, România', 'Cluj-Napoca'), ['Brașov', 'Cluj-Napoca']); assert.deepEqual(F.locuriDeIncercat('', 'Sibiu'), ['Sibiu']); assert.deepEqual(F.locuriDeIncercat('Lacul Beliș', ''), ['Lacul Beliș']); assert.deepEqual(F.locuriDeIncercat(undefined, ''), []);
  const v = F.vremeInZiua(TABEL, '2026-12-18'); assert.equal(v.loc, 'Brașov'); assert.equal(v.text, 'Brașov: -3–3 °C, ploaie cel mult 20%, nori în medie 48%, vânt până la 6 kn din N (rafale 12).'); assert.equal(v.filmare, 'Pentru filmat afară, cele mai bune ore: 09:00–15:00.'); assert.deepEqual(v.soare, { rasarit: '07:56', apus: '16:39' });
  assert.match(F.vremeInZiua(TABEL, '2026-12-17').filmare, /ploaie/); assert.equal(F.vremeInZiua(TABEL, '2026-12-19'), null); assert.equal(F.vremeInZiua('Nu am găsit locul „X”.', '2026-12-18'), null);
  const e = F.filmariViitoare(L.citesteIcs(ICS), CUVINTE, la(17, 12))[0], cerute = [];
  const vreme = async (loc, zile) => { cerute.push([loc, zile]); return loc === 'Brașov' ? TABEL : 'Nu am găsit locul „' + loc + '”.'; };
  assert.equal((await F.vremeFilmare(e, { vreme, implicit: 'Sibiu', acum: la(17, 20) })).loc, 'Brașov'); assert.deepEqual(cerute, [['Brașov', 2]], 'mâine înseamnă două zile de prognoză');
  assert.equal(await F.vremeFilmare(e, { vreme, acum: la(5, 12) }), null, 'peste mai mult de o săptămână nu există prognoză'); assert.equal(await F.vremeFilmare({ ...e, loc: 'Undeva' }, { vreme: async () => { throw new Error('fără internet'); }, acum: la(18, 7) }), null);
});
test('modul filmare: seara dinainte bateriile, cardurile și locul pe disc; dimineața vremea și lista; fiecare o singură dată', async () => {
  MS.puneSetariMedia({ filmare: { pornit: true, loc: 'Sibiu', lista: [] } }); const ev = L.citesteIcs(ICS), spuse = [], calendar = () => ({ are: true, cuvinte: CUVINTE, ev });
  const deps = { calendar, vreme: async () => TABEL, disc: () => ({ disc: 'G:', liber: 300 * GB, ore: 7.1, nivel: 'atentie' }), anunta: (t, x) => spuse.push([t, x]) };
  assert.deepEqual(await F.pas({ ...deps, acum: la(17, 12) }), [], 'la prânz, cu o zi înainte: încă nimic');
  let r = await F.pas({ ...deps, acum: la(17, 19, 2) }); assert.deepEqual(r.map((x) => x.fel), ['seara']);
  assert.equal(spuse[0][0], 'Mâine ai filmare: „Filmare reclamă”, de la 10:00, Strada Republicii 12, Brașov, România. Pune bateriile la încărcat și golește cardurile. Pe G: ai loc pentru ~7,1 ore de filmare 4K la 100 Mbps, puțin: eliberează spațiu înainte. Lista de echipament e în Studio › Filmare.');
  assert.deepEqual(spuse[0][1], { panou: 'media-filmare' }); assert.deepEqual(await F.pas({ ...deps, acum: la(17, 19, 7) }), [], 'a doua oară tace');
  r = await F.pas({ ...deps, acum: la(18, 7, 1) }); assert.deepEqual(r.map((x) => x.fel), ['dimineata']);
  assert.equal(spuse[1][0], `Azi ai filmare: „Filmare reclamă”, de la 10:00, Strada Republicii 12, Brașov, România. Brașov: -3–3 °C, ploaie cel mult 20%, nori în medie 48%, vânt până la 6 kn din N (rafale 12). Pentru filmat afară, cele mai bune ore: 09:00–15:00. Răsărit 07:56, apus 16:39. Lista de echipament are ${MS.LISTA_IMPLICITA.filter((x) => !x.startsWith('#')).length} lucruri de bifat, în Studio › Filmare. Cât ține filmarea, „Nu deranja” pornește singur.`);
  assert.deepEqual(await F.pas({ ...deps, acum: la(18, 9) }), []); assert.equal(spuse.length, 2);
  // Fără vreme (fără internet) mesajul de dimineață tot vine, și o spune.
  r = await F.pas({ ...deps, vreme: async () => { throw new Error('x'); }, disc: () => null, acum: la(20, 7, 30) }); assert.match(r[0].text, /^Azi ai filmare: „Nuntă”, toată ziua\. Nu am putut afla vremea/);
  MS.puneSetariMedia({ filmare: { pornit: false } }); assert.deepEqual(await F.pas({ ...deps, acum: la(21, 19, 5) }), [], 'oprit din setări'); MS.puneSetariMedia({ filmare: { pornit: true } });
  assert.deepEqual(await F.pas({ ...deps, calendar: () => ({ are: false, ev: [], cuvinte: '' }), acum: la(21, 19, 5) }), [], 'fără calendar nu are ce pregăti');
  // Ecranul: filmarea următoare, vremea ținută minte, bifele ei.
  let st = F.stareFilmare({ calendar, acum: la(18, 8) }); assert.deepEqual([st.urmatoarea.titlu, st.urmatoarea.inCurs, st.urmatoarea.vreme.loc, st.altele.length], ['Filmare reclamă', false, 'Brașov', 2]); assert.equal(F.stareFilmare({ calendar, acum: la(18, 11) }).urmatoarea.inCurs, true);
  const cheie = st.urmatoarea.cheie; assert.deepEqual(F.bifeaza(cheie, 2, true), [2]); assert.deepEqual(F.bifeaza(cheie, 1, true), [1, 2]); assert.deepEqual(F.bifeaza(cheie, 2, false), [1]); assert.deepEqual(F.stareFilmare({ calendar, acum: la(18, 8) }).urmatoarea.bife, [1]);
  await arunca(() => F.bifeaza(cheie, 999, true), /nu mai e în listă/); await arunca(() => F.bifeaza('../x', 1, true), /nu mai e în listă/);
  F.uitaBifele(); assert.deepEqual(F.stareFilmare({ calendar, acum: la(18, 8) }).urmatoarea.bife, []);
  assert.equal(F.stareFilmare({ calendar: () => ({ are: false, ev: [], cuvinte: '' }) }).urmatoarea, null);
});

/* ---------- Legăturile cu serverul și cu pagina ---------- */
test('un export terminat: anunț pe toate ecranele și întrebarea despre previzualizare ca un card de acord; cât e „Nu deranja”, doar anunțul', async () => {
  const anunturi = [], semne = [], intrebari = [], rand = { id: 'r1', cale: join(exporturi, 'reel_v3.mp4'), nume: 'reel_v3.mp4', marime: 3 * MB, durata: 204.5, stare: 'gata' };
  const { setari } = await import('../setari.mjs'), { scrieSetari } = await import('../config.mjs');
  M._test.pune({ semnaleaza: (e) => semne.push(e), anunta: (t, x) => anunturi.push([t, x]), intreaba: (o) => intrebari.push(o) });
  M._test.laRandare({ fel: 'inceput', rand }); assert.deepEqual(semne, [{ tip: 'media', ce: 'randari', fel: 'inceput', id: 'r1' }]); assert.equal(anunturi.length, 0, 'începutul se vede doar în listă');
  const { lucrari: tabla } = await import('../lucrari.mjs'), peTabla = () => tabla.lista().find((l) => l.id === 'randare:r1'); assert.deepEqual([peTabla().fel, peTabla().titlu, peTabla().stare, peTabla().detalii], ['randare', 'reel_v3.mp4', 'ruleaza', '3 MB'], 'exportul urmărit apare pe tabla de lucrări');
  M._test.laRandare({ fel: 'blocat', rand }); assert.deepEqual([peTabla().stare, peTabla().detalii], ['ruleaza', 'stă pe loc']); anunturi.length = 0;
  M._test.laRandare({ fel: 'gata', rand }); await new Promise((g) => setTimeout(g, 400));
  assert.deepEqual(anunturi, [['Exportul „reel_v3.mp4” e gata: 3 MB, durează 3:25.', { panou: 'media-randari' }]]); assert.deepEqual([peTabla().stare, peTabla().progres], ['gata', 1]);
  if (await P.areFfmpeg()) { assert.equal(intrebari.length, 1); assert.equal(intrebari[0].titlu, 'Fac o previzualizare pentru telefon?'); assert.equal(intrebari[0].motiv, 'export terminat'); assert.match(intrebari[0].detalii, /reel_v3\.mp4\n3 MB, 3:25/); assert.match(intrebari[0].detalii, /rămân neatinse/); }
  scrieSetari({ ...setari(), nuDeranja: { ...setari().nuDeranja, manual: true } }); intrebari.length = 0;
  M._test.laRandare({ fel: 'gata', rand }); M._test.laRandare({ fel: 'gata', rand: { ...rand, cale: 'x.wav', nume: 'x.wav' } }); await new Promise((g) => setTimeout(g, 300)); assert.equal(intrebari.length, 0); assert.equal(anunturi.length, 3);
  scrieSetari({ ...setari(), nuDeranja: { ...setari().nuDeranja, manual: false } });
  M._test.laRandare({ fel: 'esuat', rand: { ...rand, stare: 'esuat', motiv: 'gol' } }); assert.match(anunturi.at(-1)[0], /pare eșuat: fișierul a rămas gol/); await new Promise((g) => setTimeout(g, 200)); assert.equal(intrebari.length, 0, 'un export eșuat nu primește întrebarea'); assert.deepEqual([peTabla().stare, peTabla().detalii], ['eroare', 'export eșuat']);
  M._test.laRandare({ fel: 'anulat', rand: { ...rand, id: 'nestiut' } }); assert.equal(tabla.lista().some((l) => l.id === 'randare:nestiut'), false, 'un fișier dispărut despre care tabla nu știa nu apare pe ea');
  MS.puneSetariMedia({ randari: { intreaba: false } }); M._test.laRandare({ fel: 'gata', rand }); await new Promise((g) => setTimeout(g, 300)); assert.equal(intrebari.length, 0, 'întrebarea se poate opri din setări'); MS.puneSetariMedia({ randari: { intreaba: true } });
  M._test.pune({ semnaleaza: () => {}, anunta: () => {} });
});
test('întrebarea pusă de Jarvis: cu Da face lucrul, cu Nu îl lasă; apare ca un card de acord obișnuit', async () => {
  const Se = await import('../sesiune.mjs'); let facut = 0;
  const asteapta = async (id, tip) => { for (let i = 0; i < 100; i++) { const s = Se.sesiune(); const l = s.lucrari.find((x) => x.id === id); if (tip === 'acord' && l?.acorduri?.length) return l.acorduri[0]; if (tip === 'gata' && !l) return s.istoric.find((x) => x.id === id); await new Promise((g) => setTimeout(g, 20)); } throw new Error('nu a venit ' + tip); };
  const cere = () => Se.intreabaSiFa({ text: 'Previzualizare pe telefon: reel.mp4', titlu: 'Fac o previzualizare pentru telefon?', detalii: 'reel.mp4', motiv: 'export terminat', altfel: 'Bine, fără previzualizare.', fa: async () => { facut++; return 'Previzualizarea e gata.'; } });
  let id = cere(), q = await asteapta(id, 'acord'); assert.equal(q.titlu, 'Fac o previzualizare pentru telefon?'); assert.equal(q.detalii, 'reel.mp4'); assert.equal(facut, 0, 'nimic înainte de Da');
  assert.equal(Se.acord(q.id, true), true); let x = await asteapta(id, 'gata'); assert.equal(x.raspuns, 'Previzualizarea e gata.'); assert.equal(facut, 1);
  id = cere(); q = await asteapta(id, 'acord'); Se.acord(q.id, false); x = await asteapta(id, 'gata'); assert.equal(x.raspuns, 'Bine, fără previzualizare.'); assert.equal(facut, 1);
});
test('starea pe scurt pentru Jarvis și uneltele lui: previzualizare și studio_stare, amândouă fără acord și fără scriere', async () => {
  const st = await M.stareMedia('calculator'), text = M.rezumat(st);
  assert.match(text, /^Randări: nimic în lucru\. Ultimele terminate: lung\.mp4 \(1 KB, 0:10\); reel_v3\.mp4 \(3 MB, 3:25\)\./); assert.match(text, /\nDiscuri: [A-Z]: \d+ GB liberi din \d+/); assert.match(text, /ore de filmare 4K la 100 Mbps/); assert.match(text, /\nFilmare: niciun calendar pus/);
  assert.match(text, /\nPrevizualizări: .*așteaptă aprobarea/);
  assert.equal(st.setari.randari.foldere[0].cale, exporturi); assert.equal(typeof st.ffmpeg, 'boolean'); assert.equal(st.lan, false);
  const { unelteMedia } = await import('../media-unelte.mjs'), u = unelteMedia(); assert.deepEqual(u.map((x) => [x.nume, x.citeste]), [['previzualizare', true], ['studio_stare', true]]);
  for (const x of u) { assert.equal(x.schema.type, 'object'); assert.ok(x.descriere.length > 80); }
  assert.match(u[0].descriere, /nu atinge proiectul Premiere/); assert.match(sursa('unelte-mcp.mjs'), /unelteMedia\(\)/);
  await arunca(() => u[1].ruleaza({}), /nu e pornit/); // în folderul de probă nu rulează niciun server
  assert.doesNotMatch(sursa('media-unelte.mjs'), /from '\.\/(config|media-server|previzualizare)\.mjs'/, 'procesul de unelte nu încarcă serverul');
  await arunca(() => M.cere('ceva-necunoscut'), /necunoscută/);
});
test('pagina: butonul Studio, filele, playerul și textele în ambele limbi; fișierele noi ajung în pachet, pe hosting și pe telefon', async () => {
  const { TEXTE_MEDIA } = await import('../web/texte-media.mjs'), { TEXTE, puneLimba, t, dinServer } = await import('../web/i18n.mjs'), pagina = sursa('web', 'media.mjs');
  const folosite = new Set([...pagina.matchAll(/'(md\.[a-z0-9.]*[a-z0-9])'/g)].map((m) => m[1])); for (const f of ['randari', 'previz', 'disc', 'filmare']) folosite.add('md.fila.' + f);
  for (const k of [...folosite]) if (/^md\.(r\.minute|p\.bucati|p\.note|d\.fisiere)$/.test(k)) { folosite.delete(k); folosite.add(k + '.1'); folosite.add(k + '.n'); }
  const chei = Object.keys(TEXTE_MEDIA.ro).filter((k) => k.startsWith('md.'));
  assert.deepEqual([...folosite].filter((k) => !chei.includes(k)), [], 'chei folosite în pagină, dar lipsă din tabel'); assert.deepEqual(chei.filter((k) => !folosite.has(k)), [], 'chei din tabel pe care pagina nu le folosește'); assert.ok(chei.length > 130);
  assert.equal(TEXTE.en['md.pl.aprob'], 'Approve'); assert.equal(TEXTE.ro['md.pl.aprob'], 'Aprob'); assert.equal(TEXTE.ro['md.fila.randari'], 'Randări');
  puneLimba('en'); assert.equal(dinServer('Fac o previzualizare pentru telefon?'), 'Shall I make a preview for the phone?'); assert.equal(dinServer('export terminat'), 'export finished'); assert.equal(t('md.d.ore', '7.1', 100), 'Enough for ~7.1 hours of 4K footage at 100 Mbps.'); puneLimba('ro');
  assert.equal(t('md.d.ore', '7,1', 100), 'Ajunge pentru ~7,1 ore de filmare 4K la 100 Mbps.');
  const { marime, durata } = await import('../web/media.mjs'); assert.equal(marime(1.2 * GB), '1,2 GB'); assert.equal(marime(3600 * GB), '3,5 TB'); assert.equal(marime(340 * MB), '340 MB'); assert.equal(durata(204.5), '3:25'); assert.equal(durata(3725), '1:02:05');
  // Legăturile: câte un rând în fiecare loc comun.
  const app = sursa('web', 'app.mjs'); for (const r of ["import * as media from './media.mjs';", 'media.porneste({ pePC: PC, leg: () => leg, local });', 'media.eveniment(e);', 'media.laLimba();', 'media.laAnunt(e, t.el);']) assert.ok(app.includes(r), r);
  assert.match(sursa('web', 'legatura-telefon.mjs'), /flux\(cerere\) \{ return asculta\(cerere\); \}/); assert.match(sursa('web', 'index.html'), /<link rel="stylesheet" href="media\.css">/);
  assert.match(sursa('releu', '.htaccess'), /media-src 'self' blob:;/, 'pagina de pe hosting poate reda bucățile aduse prin releu'); assert.match(sursa('server.mjs'), /media-src 'self' blob:/);
  const server = sursa('server.mjs'); assert.match(server, /pornesteMedia\(\{ semnaleaza, anunta, intreabaSiFa \}\)/); assert.match(server, /Object\.hasOwn\(COMENZI_MEDIA, cale\)/);
  // Pagina nu scrie culori și nu pune texte direct: doar chei și clase.
  assert.doesNotMatch(sursa('web', 'media.css'), /#[0-9a-f]{3,8}\b|rgba?\(/i); assert.match(pagina, /role: 'tablist'/); assert.match(pagina, /role: 'timer'/);
  assert.match(pagina, /tc: tcNota \?\? acum\(\)/, 'observația pleacă cu timecodul de la care omul a început să scrie sau să dicteze');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
P._test.reseteaza(); try { rmSync(D, { recursive: true, force: true }); } catch {} console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

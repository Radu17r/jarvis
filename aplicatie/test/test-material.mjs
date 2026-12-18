// Analiza materialului filmat (tura de noapte): timecode, judecata pe cadre, un clip adevărat făcut cu ffmpeg (stabil, tremurat, tăietură, neclar, panoramare),
// raportul în alt dosar decât clipurile și clipurile lăsate neatinse.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-material-')); process.env.JARVIS_DATE = join(D, 'date'); mkdirSync(process.env.JARVIS_DATE);
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..');
const teste = [], test = (n, f) => teste.push([n, f]);
const AM = await import('../analiza-material.mjs'), P = await import('../previzualizare.mjs');

test('timecode: de la începutul clipului sau de la timecode-ul lui', () => {
  assert.equal(AM.timecod(0, 25), '00:00:00:00'); assert.equal(AM.timecod(61.52, 25), '00:01:01:13'); assert.equal(AM.timecod(2, 25, '10:00:00:00'), '10:00:02:00');
  assert.equal(AM.timecod(1, 29.97, '01:00:59:29'), '01:01:00:29'); assert.equal(AM.timecod(0.5, 50, 'nu'), '00:00:00:25');
  const d = AM.dinProba(JSON.stringify({ format: { duration: '12.5', tags: { creation_time: '2026-05-01T10:00:00Z' } }, streams: [{ codec_type: 'video', width: 3840, height: 2160, avg_frame_rate: '25/1', codec_name: 'h264', tags: { timecode: '10:00:00:00' } }, { codec_type: 'audio' }] }));
  assert.deepEqual([d.durata, d.w, d.fps, d.sunet, d.timecode], [12.5, 3840, 25, true, '10:00:00:00']); assert.equal(AM.dinProba('{"streams":[{"codec_type":"audio"}],"format":{"duration":"3"}}'), null);
});

test('judecata pe cadre: tăieturi, tremurat față de mișcarea netedă, neclar față de restul clipului', () => {
  const fps = 4, c = [];
  for (let i = 0; i < 40; i++) {
    const s = i / fps, trem = s >= 3 && s < 6, pan = s >= 6;
    c.push({ clar: s >= 8 ? 5 : 400, dif: i === 24 ? 0.6 : 0.02, dx: trem ? (i % 2 ? 5 : -4) : pan ? 2 : 0, dy: trem ? (i % 3) * 3 - 3 : 0 });
  }
  const j = AM.judeca(c, { fps, durata: 10 });
  assert.deepEqual(j.cadre.map((x) => [x.de, x.pana]), [[0, 6], [6, 10]], 'tăietura la 6 s');
  assert.deepEqual(j.bucati.map((b) => [b.fel, b.de, b.pana]), [['bun', 0, 3], ['tremurat', 3, 6], ['bun', 6, 8], ['neclar', 8, 10]], 'panoramarea lină nu e tremurat');
  assert.equal(j.cadre[0].tremurat, 50); assert.equal(j.cadre[1].neclar, 50);
});

const ff = await P.program('ffmpeg');
test('un clip adevărat (ffmpeg): cadre, bucăți, raport în dosarul turei, clipul neatins, transcrierea cerută', async () => {
  const MAT = join(D, 'material'), SUB = join(MAT, 'ziua 2'); mkdirSync(SUB, { recursive: true });
  writeFileSync(join(MAT, 'note.txt'), 'nu e clip'); writeFileSync(join(MAT, '._clip.mov'), 'gunoi de sistem');
  if (!ff) { console.log('         (ffmpeg lipsește: proba e sărită)'); return; }
  const g = ['[0:v]crop=640:360:40:30,trim=0:4,setpts=PTS-STARTPTS[a]', "[0:v]crop=640:360:'40+30*sin(n*2.3)':'30+22*cos(n*3.1)',trim=0:4,setpts=PTS-STARTPTS[b]",
    '[1:v]gblur=sigma=10,trim=0:3,setpts=PTS-STARTPTS[c]', "[0:v]crop=640:360:'t*12':30,trim=0:4,setpts=PTS-STARTPTS[d]", '[a][b][c][d]concat=n=4:v=1:a=0,format=yuv420p[v]'].join(';');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=720x420:r=25:d=5', '-f', 'lavfi', '-i', 'mandelbrot=s=640x360:r=25', '-f', 'lavfi', '-i', 'sine=f=440:d=15',
    '-filter_complex', g, '-map', '[v]', '-map', '2:a', '-t', '15', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-timecode', '10:00:00:00', join(MAT, 'clip_a.mov')]);
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=25:d=3', '-c:v', 'libx264', '-preset', 'ultrafast', join(SUB, 'clip_b.mp4')]);
  writeFileSync(join(MAT, 'stricat.mp4'), 'nu e video');
  const amprenta = () => readdirSync(MAT, { recursive: true }).filter((f) => statSync(join(MAT, f)).isFile()).map((f) => f + createHash('sha256').update(readFileSync(join(MAT, f))).digest('hex') + statSync(join(MAT, f)).mtimeMs).sort();
  const inainte = amprenta();
  assert.deepEqual(AM.clipuri(MAT).map((f) => f.slice(MAT.length + 1)), ['clip_a.mov', 'stricat.mp4', join('ziua 2', 'clip_b.mp4')]);
  await assert.rejects(() => AM.analizeaza(MAT, { iesire: join(MAT, 'raport') }), /lângă clipuri/); await assert.rejects(() => AM.analizeaza(MAT, { iesire: MAT }), /lângă clipuri/);
  const IES = join(D, 'Noaptea', '2026-12-18', '01-material'), puse = [], pasi = [];
  const r = await AM.analizeaza(MAT, { iesire: IES, transcrie: (c) => (puse.push(c), 1), laProgres: (i, n) => pasi.push(`${i}/${n}`) });
  const a = r.clipuri.find((c) => c.nume === 'clip_a.mov'), b = r.clipuri.find((c) => c.nume === 'clip_b.mp4');
  assert.equal(a.timecode, '10:00:00:00'); assert.equal(a.durata, 15); assert.equal(a.sunet, true); assert.equal(b.sunet, false);
  assert.deepEqual(a.cadre.map((x) => Math.round(x.de)), [0, 8, 11], 'tăieturile: tremurat→neclar și neclar→panoramare');
  assert.deepEqual(a.bucati.map((x) => [x.fel, x.de, x.pana]), [['bun', 0, 4], ['tremurat', 4, 8], ['neclar', 8, 11], ['bun', 11, 15]]);
  assert.ok(r.clipuri.find((c) => c.nume === 'stricat.mp4').eroare); assert.deepEqual(puse, [join(MAT, 'clip_a.mov')], 'doar clipurile cu sunet merg la transcriere'); assert.deepEqual(pasi, ['0/3', '1/3', '2/3']);
  const md = readFileSync(r.fisier, 'utf8'); assert.ok(r.fisier.startsWith(IES)); assert.match(md, /10:00:04:00–10:00:08:00 \(tremurat\)/); assert.match(md, /Bune de folosit: 10:00:00:00–10:00:04:00, 10:00:11:00–10:00:15:00/); assert.match(md, /\| 2 \| 10:00:08:00 \| 10:00:11:00 \|/);
  assert.equal(JSON.parse(readFileSync(r.json, 'utf8')).clipuri.length, 3);
  assert.match(AM.rezumat(r), /3 clipuri analizate: 4 cadre, 3 bucăți bune.*1 clipuri cu părți tremurate, 1 cu părți neclare, 1 necitite; 1 puse la transcriere/);
  assert.deepEqual(amprenta(), inainte, 'clipurile și dosarul lor au rămas neatinse'); assert.ok(!readdirSync(MAT).some((f) => /raport|\.md$|\.json$/.test(f)));
  // oprit din afară: se oprește curat
  const c = new AbortController(); c.abort(); const r2 = await AM.analizeaza(MAT, { iesire: join(D, 'oprit'), semnal: c.signal }); assert.equal(r2.oprit, true); assert.equal(r2.clipuri.length, 0);
});

test('în pachet și fără scrieri lângă clipuri în cod', () => {
  const cod = readFileSync(join(AICI, 'analiza-material.mjs'), 'utf8'); assert.equal((cod.match(/writeFileSync\(/g) ?? []).length, 2, 'doar raport.md și material.json, în dosarul de ieșire'); assert.doesNotMatch(cod, /unlinkSync|rmSync|renameSync/);
  assert.ok(readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8').includes("'analiza-material.mjs'"));
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
try { rmSync(D, { recursive: true, force: true }); } catch {} console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

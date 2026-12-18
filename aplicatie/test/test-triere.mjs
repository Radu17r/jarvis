// Trierea foto și măsurătorile pe imagini: claritate, expunere, amprente, serii, EXIF, JPEG-ul din RAW, notele .xmp pentru Lightroom.
// Pozele de probă le face ffmpeg într-un dosar temporar; originalele se verifică la final: nicio poză schimbată, mutată sau ștearsă.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-triere-')); process.env.JARVIS_DATE = join(D, 'date'); process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; process.env.JARVIS_PYTHON = join(D, 'fara-python.exe'); mkdirSync(process.env.JARVIS_DATE);
writeFileSync(join(process.env.JARVIS_DATE, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (...f) => readFileSync(join(AICI, ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const IM = await import('../imagine-masuri.mjs'), TF = await import('../triere-foto.mjs'), P = await import('../previzualizare.mjs'), A = await import('../atelier-server.mjs'), S = await import('../atelier-setari.mjs');
const { puneLimba, t } = await import('../web/i18n.mjs'); await import('../web/texte-atelier.mjs');

// O imagine gri de probă: tablă de șah (clară) sau degrade (fără detalii).
const sah = (w, h, l = 8, a = 30, b = 220) => { const g = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = ((x / l | 0) + (y / l | 0)) % 2 ? a : b; return g; };
const degrade = (w, h) => { const g = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.round((x / w) * 255); return g; };

test('măsurătorile: claritatea, expunerea, amprenta, mișcarea, histograma', () => {
  const w = 160, h = 120, clar = IM.claritate(sah(w, h), w, h), moale = IM.claritate(degrade(w, h), w, h);
  assert.ok(clar.varf > 1000 && moale.varf < 1, `tabla de șah e clară (${clar.varf}), degradeul nu (${moale.varf})`);
  const alb = new Uint8Array(w * h).fill(253), negru = new Uint8Array(w * h).fill(2);
  assert.equal(IM.verdictExpunere(IM.expunere(alb)), 'supra'); assert.equal(IM.verdictExpunere(IM.expunere(negru)), 'sub'); assert.equal(IM.verdictExpunere(IM.expunere(sah(w, h))), null);
  const a = IM.amprenta(degrade(w, h), w, h), b = IM.amprenta(degrade(w * 2, h * 2), w * 2, h * 2);
  assert.match(a, /^[0-9a-f]{16}$/); assert.equal(IM.distanta(a, b), 0, 'aceeași imagine la altă mărime dă aceeași amprentă'); assert.equal(IM.distanta('0000000000000000', 'ffffffffffffffff'), 64);
  const s0 = sah(w, h, 10), s1 = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s1[y * w + x] = s0[y * w + Math.max(0, x - 3)];
  const m = IM.miscare(s0, s1, w, h); assert.equal(m.dx, 3, 'deplasarea de 3 pixeli se vede'); assert.equal(m.dy, 0);
  assert.equal(IM.diferentaHistograma(s0, s0), 0); assert.ok(IM.diferentaHistograma(alb, negru) > 0.9);
});

test('PGM, EXIF (JPEG și TIFF/RAW), JPEG-ul ascuns în RAW, orientarea', () => {
  const p = IM.pgm(Buffer.concat([Buffer.from('P5\n# c\n4 2\n255\n'), Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])]));
  assert.equal(p.w, 4); assert.equal(p.h, 2); assert.equal(p.gri[7], 8); assert.equal(IM.pgm(Buffer.from('P6 1 1 255 abc')), null);
  // TIFF mic: IFD0 cu orientarea 6 și data, ca la un RAW.
  const t0 = Buffer.alloc(200); t0.write('II*\0', 0, 'latin1'); t0.writeUInt32LE(8, 4); t0.writeUInt16LE(2, 8);
  t0.writeUInt16LE(0x0112, 10); t0.writeUInt16LE(3, 12); t0.writeUInt32LE(1, 14); t0.writeUInt16LE(6, 18);
  t0.writeUInt16LE(0x0132, 22); t0.writeUInt16LE(2, 24); t0.writeUInt32LE(20, 26); t0.writeUInt32LE(100, 30); t0.write('2026:05:01 10:20:30\0', 100, 'latin1');
  const e = IM.exif(t0); assert.equal(e.orientare, 6); assert.equal(e.data, Date.UTC(2026, 4, 1, 10, 20, 30)); assert.equal(IM.filtruOrientare(6), 'transpose=1'); assert.equal(IM.filtruOrientare(1), '');
  assert.deepEqual(IM.exif(Buffer.from('nimic')), {});
  // JPEG fals cu segment și date: îl găsește întreg, cu tot cu FF00 din date, și îl alege pe cel mai mare.
  const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda, 0, 2]), Buffer.alloc(n, 7), Buffer.from([0xff, 0x00, 1, 0xff, 0xd9])]);
  const raw = Buffer.concat([t0, jpeg(100), Buffer.alloc(30), jpeg(5000), Buffer.alloc(50)]), j = IM.jpegIncorporat(raw, { minim: 50 });
  assert.equal(j.length, jpeg(5000).length); assert.equal(IM.jpegIncorporat(Buffer.alloc(1000), { minim: 10 }), null);
});

test('propunerea: neclare, expunere, dubluri, serii după ora din EXIF, cea mai bună rămâne', () => {
  const p = (id, varf, amprenta, o = {}) => ({ id, nume: id + '.jpg', claritate: { varf }, expunere: { medie: 120, arse: 0, negre: 0 }, amprenta, ...o });
  const poze = [p('a', 900, '00000000000000ff', { data: 1000 }), p('b', 1100, '00000000000000fe', { data: 2000 }), p('c', 20, 'ff00ff00ff00ff00'),
    p('d', 800, '0f0f0f0f0f0f0f0f', { expunere: { medie: 240, arse: 0.5, negre: 0 } }), p('e', 950, 'f0f0f0f0f0f0f000', { data: 50_000 }), p('f', 940, 'f0f0f0f0f0f0ffff', { data: 51_000 }),
    p('g', 960, 'f0f0f0f0f0f0ffff', { data: 900_000 }), { id: 'h', nume: 'h.jpg', eroare: 'stricată' }];
  const { rez } = TF.propune(poze);
  assert.equal(rez.get('a').sugestie, 'respinge'); assert.ok(rez.get('a').motive.includes('dublura')); assert.equal(rez.get('a').maiBuna, 'b');
  assert.equal(rez.get('b').sugestie, 'pastreaza'); assert.ok(rez.get('b').motive.includes('cea-mai-buna'));
  assert.equal(rez.get('c').sugestie, 'respinge'); assert.ok(rez.get('c').motive.includes('neclara'));
  assert.equal(rez.get('d').sugestie, 'verifica', 'expunerea slabă cere o privire, nu o respingere'); assert.ok(rez.get('d').motive.includes('supraexpusa'));
  // e și f: 12 biți diferență, la o secundă: serie. g: aceeași amprentă cu f, dar nu e dublură exactă cu e și e făcută mult mai târziu.
  assert.equal(rez.get('e').grup, rez.get('f').grup); assert.ok(rez.get('f').motive.includes('serie') || rez.get('e').motive.includes('serie'));
  assert.equal(rez.get('g').grup, rez.get('f').grup, 'amprentă identică: dublură, oricând ar fi făcută');
  assert.equal(rez.get('h').sugestie, 'verifica'); assert.deepEqual(rez.get('h').motive, ['necitita']);
  // fără EXIF, ora fișierului nu face serii
  const { rez: r2 } = TF.propune([p('x', 900, '00000000000000ff', { ora: 1 }), p('y', 900, '0000000000000f00', { ora: 2 })]);
  assert.equal(r2.get('x').grup, null);
});

test('xmp: notă și etichetă, caractere scăpate', () => {
  const x = TF.xmp({ nota: 3, eticheta: 'Gr<een' });
  assert.match(x, /xmp:Rating="3"/); assert.match(x, /xmp:Label="Gr&lt;een"/); assert.match(x, /^<\?xpacket begin/); assert.match(TF.xmp({ nota: -1 }), /xmp:Rating="-1"/);
});

const ff = await P.program('ffmpeg');
test('trierea unui dosar adevărat (ffmpeg): propuneri, pagină, hotărâri, plan, .xmp doar noi, originalele neatinse', async () => {
  if (!ff) { console.log('         (ffmpeg lipsește: proba e sărită)'); await assert.rejects(() => TF.triaza(D), /ffmpeg|poz/); return; }
  const dos = join(D, 'poze'); mkdirSync(join(dos, 'sub'), { recursive: true });
  const fa = (vf, out, q = 3) => execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1200x800', '-frames:v', '1', '-vf', vf, '-q:v', String(q), join(dos, out)]);
  fa('null', 'img_001.jpg'); fa('null', 'img_002.jpg', 12); fa('gblur=sigma=12', 'img_003.jpg'); fa('eq=brightness=0.6', 'img_004.jpg'); fa('hflip,eq=brightness=-0.65', 'img_005.jpg');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'mandelbrot=s=1200x800:end_pts=1', '-frames:v', '1', '-q:v', '3', join(dos, 'sub', 'img_101.jpg')]);
  // un „RAW”: antet TIFF cu data, apoi previzualizarea JPEG, plus un .xmp deja existent pentru alt RAW
  const jpg = readFileSync(join(dos, 'sub', 'img_101.jpg')), t0 = Buffer.alloc(200); t0.write('II*\0', 0, 'latin1'); t0.writeUInt32LE(8, 4); t0.writeUInt16LE(1, 8); t0.writeUInt16LE(0x0132, 10); t0.writeUInt16LE(2, 12); t0.writeUInt32LE(20, 14); t0.writeUInt32LE(100, 18); t0.write('2026:05:01 10:20:30\0', 100, 'latin1');
  writeFileSync(join(dos, 'img_200.CR2'), Buffer.concat([t0, jpg, Buffer.alloc(3000)])); writeFileSync(join(dos, 'img_201.NEF'), Buffer.concat([t0, jpg, Buffer.alloc(10)]));
  writeFileSync(join(dos, 'img_201.xmp'), 'reglajele mele'); writeFileSync(join(dos, 'note.txt'), 'nu e poză');
  const amprente = () => Object.fromEntries(readdirSync(dos, { recursive: true }).filter((f) => !String(f).endsWith('.xmp') && statSync(join(dos, f)).isFile()).map((f) => [f, createHash('sha256').update(readFileSync(join(dos, f))).digest('hex') + statSync(join(dos, f)).mtimeMs]));
  const inainte = amprente();
  assert.equal(TF.listeaza(dos).length, 7); assert.equal(TF.listeaza(dos, { recursiv: true }).length, 8);
  const pasi = []; const s = await TF.triaza(dos, { recursiv: true, laProgres: (x) => pasi.push(x.facute) });
  assert.equal(s.stare, 'gata'); assert.equal(s.total, 8); assert.equal(s.ochi, 'indisponibil', 'fără Python cu OpenCV, ochii nu se verifică'); assert.ok(pasi.length >= 2);
  const dupa = (n) => s.poze.find((x) => x.nume === n);
  assert.equal(dupa('img_003.jpg').sugestie, 'respinge'); assert.ok(dupa('img_003.jpg').motive.includes('neclara'));
  assert.ok(dupa('img_004.jpg').motive.includes('supraexpusa')); assert.ok(dupa('img_005.jpg').motive.includes('subexpusa'));
  assert.ok(dupa('img_002.jpg').grup && dupa('img_002.jpg').grup === dupa('img_001.jpg').grup, 'aceeași poză la altă compresie e dublură');
  assert.equal([dupa('img_001.jpg'), dupa('img_002.jpg')].filter((x) => x.sugestie === 'pastreaza').length, 1, 'din dublură rămâne una');
  assert.ok(dupa('img_200.CR2').raw && dupa('img_200.CR2').data, 'RAW-ul citit prin JPEG-ul lui, cu data din antet');
  // pagina: miniaturi ca date, filtre, fără căi pe telefon
  const pg = TF.pagina(s.id, { filtru: 'toate', cate: 3 });
  assert.equal(pg.poze.length, 3); assert.equal(pg.total, 8); assert.match(pg.poze[0].miniatura, /^data:image\/jpeg;base64,/);
  assert.ok(TF.pagina(s.id, { filtru: 'neclare' }).poze.every((x) => x.motive.includes('neclara')));
  assert.equal(TF.pagina(s.id, { cuCai: false }).dosar, 'poze');
  // hotărârile
  assert.throws(() => TF.decide(s.id, ['p1'], 'sterge'), /necunoscută/);
  const cr2 = dupa('img_200.CR2'), nef = dupa('img_201.NEF');
  TF.decide(s.id, [cr2.id, nef.id], 'pastreaza'); assert.equal(TF.sesiune(s.id).poze.find((x) => x.id === cr2.id).decizie, 'pastreaza');
  // planul: doar RAW-urile primesc .xmp; cel existent e sărit; cheia apără de schimbări între plan și scriere
  const pl = TF.planXmp(s.id, { praguri: { stele: 4 } });
  assert.equal(pl.scrie.length, 1); assert.equal(pl.existente.length, 1); assert.ok(pl.faraXmp.length >= 4); assert.match(pl.scrie[0].continut, /xmp:Rating="4"/); assert.match(pl.scrie[0].continut, /Green/);
  assert.throws(() => TF.scrieXmp(s.id, { cheie: 'veche', praguri: { stele: 4 } }), /schimbat/);
  TF.decide(s.id, [cr2.id], 'respinge'); assert.throws(() => TF.scrieXmp(s.id, { cheie: pl.cheie, praguri: { stele: 4 } }), /schimbat/, 'altă hotărâre, altă cheie');
  const pl2 = TF.planXmp(s.id), r = TF.scrieXmp(s.id, { cheie: pl2.cheie });
  assert.equal(r.scrise, 1); assert.match(readFileSync(join(dos, 'img_200.xmp'), 'utf8'), /xmp:Rating="-1"[\s\S]*Red/); assert.equal(readFileSync(join(dos, 'img_201.xmp'), 'utf8'), 'reglajele mele', '.xmp-ul existent rămâne neatins');
  // a doua oară: nimic de scris lângă poze (există deja); în dosarul Jarvis, da
  assert.equal(TF.planXmp(s.id).scrie.length, 0);
  const pj = TF.planXmp(s.id, { mod: 'jarvis' }), rj = TF.scrieXmp(s.id, { mod: 'jarvis', cheie: pj.cheie });
  assert.equal(rj.scrise, 2); assert.ok(rj.dosar.startsWith(TF.DOSAR)); assert.ok(TF._test.inDosarulMeu(join(rj.dosar, 'img_201.xmp')));
  const l = TF.exportaListe(s.id); assert.match(readFileSync(l.csv, 'utf8'), /img_003\.jpg/); assert.ok(l.csv.startsWith(TF.DOSAR));
  assert.deepEqual(amprente(), inainte, 'nicio poză schimbată, mutată sau ștearsă');
  assert.deepEqual(readdirSync(dos).filter((f) => f.endsWith('.xmp')).sort(), ['img_200.xmp', 'img_201.xmp'], 'lângă poze: doar .xmp-ul nou și cel vechi');
  // Atelierul: comenzile doar de pe calculator; starea arată sesiunea
  await assert.rejects(() => A.cere('fo-pagina', { id: s.id }, 'telefon'), /calculator/);
  const st = await A.cere('stare'); assert.equal(st.triere.sesiuni[0].id, s.id); assert.equal(st.triere.sesiuni[0].totaluri.total, 8);
  assert.equal((await A.cere('stare', {}, 'telefon')).triere, undefined, 'pe telefon nu ajung căile pozelor');
  const pa = await A.cere('fo-plan', { id: s.id, unde: 'jarvis' }); assert.equal(pa.plan.unde, 'jarvis'); assert.equal(pa.plan.deScris, 0, 'în dosarul Jarvis există deja');
  await assert.rejects(() => TF.triaza(join(D, 'nu-exista')), /nu există/);
});

test('setările trierii și textele în ambele limbi', () => {
  assert.equal(S.setariAtelier().triere.stele, 3); assert.throws(() => S.puneSetariAtelier({ triere: { stele: 9 } }), /stele/); assert.throws(() => S.puneSetariAtelier({ triere: { unde: 'pe-disc' } }), /lângă/);
  assert.equal(S.puneSetariAtelier({ triere: { unde: 'jarvis' } }).triere.unde, 'jarvis'); S.puneSetariAtelier({ triere: { unde: 'langa' } });
  const chei = (sursa('web', 'atelier.mjs').match(/'at\.f\.[a-z.-]+'/g) ?? []).map((x) => x.slice(1, -1)).filter((k) => !k.endsWith('.'));
  for (const l of ['ro', 'en']) { puneLimba(l); for (const k of chei) assert.notEqual(t(k), k, `${l}: lipsește ${k}`); for (const m of ['neclara', 'cea-mai-buna', 'ochi']) assert.notEqual(t('at.f.motiv.' + m), 'at.f.motiv.' + m); }
  puneLimba('ro');
  const c = sursa('..', 'construire', 'construieste.mjs'); for (const f of ['triere-foto.mjs', 'triere-ochi.py', 'imagine-masuri.mjs']) assert.ok(c.includes(`'${f}'`), f + ' în pachet');
  // pozele nu se deschid pentru scris: singurele scrieri din modul sunt în dosarul trierii sau .xmp noi ('wx')
  const cod = sursa('triere-foto.mjs'); assert.doesNotMatch(cod, /\b(unlinkSync|renameSync\(x\.cale|copyFileSync|rmSync\(x\.cale)/); assert.match(cod, /flag: 'wx'/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
try { rmSync(D, { recursive: true, force: true }); } catch {} console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

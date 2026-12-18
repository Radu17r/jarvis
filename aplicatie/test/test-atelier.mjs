// Atelierul: markere din observații, transcriere locală, generările descărcate, programări, dictare și mascarea datelor.
// Fără rețea și fără model: transcrierea primește un server de voce fals, modelul e o funcție. Totul se întâmplă într-un dosar de probă.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-atelier-')); process.env.JARVIS_DATE = join(D, 'date'); process.env.JARVIS_FARA_CEASURI = '1'; process.env.JARVIS_TOATE_MODULELE = '1'; mkdirSync(process.env.JARVIS_DATE);
writeFileSync(join(process.env.JARVIS_DATE, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: join(D, 'lucru'), gata: true }));
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), sursa = (...f) => readFileSync(join(AICI, ...f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const S = await import('../atelier-setari.mjs'), M = await import('../markere.mjs'), A = await import('../atelier-server.mjs'), T = await import('../transcriere.mjs'), P = await import('../previzualizare.mjs'), G = await import('../generari.mjs'), B = await import('../bugete.mjs'), PR = await import('../programate.mjs'), MS = await import('../mascare.mjs'), DI = await import('../dictare.mjs');
const { puneLimba, t, dinServer } = await import('../web/i18n.mjs'); await import('../web/texte-atelier.mjs');
const arunca = async (f, re) => { await assert.rejects(async () => f(), re); };

/* ---------- Setările ---------- */
test('setările Atelierului: valori implicite, verificare, scriere în atelier.json', async () => {
  const s = S.setariAtelier();
  assert.equal(s.mascare.pornit, true); assert.deepEqual(Object.keys(s.mascare.tipuri), S.TIPURI_MASCA); assert.equal(s.dictare.pornit, false, 'dictarea pornește doar când o alege omul');
  await arunca(() => S.puneSetariAtelier({ altceva: {} }), /necunoscută/); await arunca(() => S.puneSetariAtelier({ mascare: { tipuri: { parola2: true } } }), /necunoscut/);
  await arunca(() => S.puneSetariAtelier({ generari: { dosar: 'Descarcari' } }), /calea completă/); await arunca(() => S.puneSetariAtelier({ dictare: { tasta: { mod: 0, vk: 68, nume: 'D' } } }), /Ctrl/);
  await arunca(() => S.puneSetariAtelier({ dictare: { rescrie: { mod: 3, vk: 0x44, nume: 'Ctrl+Alt+D' } } }), /diferite/);
  const n = S.puneSetariAtelier({ mascare: { tipuri: { telefon: false } }, transcriere: { limba: 'en' } });
  assert.equal(n.mascare.tipuri.telefon, false); assert.equal(n.mascare.tipuri.iban, true, 'restul tipurilor rămân'); assert.equal(n.transcriere.limba, 'en');
  S._test.uita(); assert.equal(S.setariAtelier().mascare.tipuri.telefon, false, 'citit înapoi de pe disc'); assert.ok(existsSync(join(process.env.JARVIS_DATE, 'atelier.json')));
  S.puneSetariAtelier({ mascare: { tipuri: { telefon: true } }, transcriere: { limba: 'ro' } });
});

/* ---------- Markere ---------- */
const OBS = `# Observații: Clip final.mp4\n\nClipul: G:\\Proiecte\\Clip final.mp4\nPrevizualizare văzută în Jarvis. Timecodul e al clipului, la 25 cadre pe secundă.\n\n`
  + '- **00:00:03:12** Taie mai devreme, înainte de privire _(de pe telefon, 18 decembrie 2026, 10:02)_\n'
  + '- **00:01:02:00** Muzica prea tare, "scade" & <egalizează> _(de pe calculator, 18 decembrie 2026, 10:05)_\n'
  + '- **Aprobat** pe 18 decembrie 2026, 10:06, de pe telefon, după 2 observații.\n'
  + '- **00:00:01:00** Logo-ul apare prea târziu _(de pe telefon, 18 decembrie 2026, 10:07)_\n';
test('observațiile devin markere: timecode, cadre, ordine; „Aprobat” nu e marker', () => {
  const o = M.citesteObservatii(OBS);
  assert.equal(o.clip, 'G:\\Proiecte\\Clip final.mp4'); assert.equal(o.fps, 25); assert.equal(o.note.length, 3);
  assert.equal(o.note[1].text, 'Muzica prea tare, "scade" & <egalizează>', 'fără coada cu „de pe …”');
  const l = M.markere(o); assert.deepEqual(l.map((m) => m.cadru), [25, 87, 1550]); assert.equal(l[0].text, 'Logo-ul apare prea târziu');
  assert.deepEqual(M.cadenta(29.97), { tb: 30, ntsc: true, fps: 29.97 }); assert.deepEqual(M.cadenta(25), { tb: 25, ntsc: false, fps: 25 }); assert.equal(M.cadre('00:00:10', 24), 240); assert.equal(M.cadre('aiurea', 24), null);
});
test('fișierele de import: CSV ca la Premiere și XML FCP 7 cu secvență nouă, scrise doar lângă observații', async () => {
  const dosar = join(D, 'proiect'); mkdirSync(dosar); const f = join(dosar, 'Clip final - observatii.md'); writeFileSync(f, OBS);
  const r = await M.faMarkere({ fisier: f, previz: { sursa: 'G:\\Proiecte\\Clip final.mp4', fps: 25, durata: 90, w: 3840, h: 2160 } });
  assert.equal(r.markere.length, 3); assert.deepEqual(readdirSync(dosar).sort(), ['Clip final - markere.csv', 'Clip final - markere.xml', 'Clip final - observatii.md']);
  const c = readFileSync(r.csv, 'utf8'); assert.ok(c.startsWith('\ufeffMarker Name,Description,In,Out,Duration,Marker Type\r\n')); assert.match(c, /00:00:03:12,00:00:03:12,00:00:00:00,Comment/); assert.match(c, /"Muzica prea tare, ""scade"" & <egalizează>"/);
  const x = readFileSync(r.xml, 'utf8'); assert.match(x, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<!DOCTYPE xmeml>\n<xmeml version="4">/);
  assert.equal((x.match(/<marker>/g) ?? []).length, 3); assert.match(x, /<in>87<\/in><out>-1<\/out>/); assert.match(x, /&quot;scade&quot; &amp; &lt;egalizează&gt;/); assert.match(x, /<pathurl>file:\/\/localhost\/G:\/Proiecte\/Clip%20final\.mp4<\/pathurl>/);
  assert.match(x, /<duration>2250<\/duration>/); assert.match(x, /<width>3840<\/width><height>2160<\/height>/); assert.match(x, /<timebase>25<\/timebase><ntsc>FALSE<\/ntsc>/);
  assert.equal(readFileSync(f, 'utf8'), OBS, 'observațiile rămân neatinse');
  writeFileSync(join(dosar, 'gol - observatii.md'), '# nimic\n'); await arunca(() => M.faMarkere({ fisier: join(dosar, 'gol - observatii.md') }), /nicio observație/); await arunca(() => M.faMarkere({ fisier: join(dosar, 'nu.md') }), /Nu găsesc/);
  // Din Atelier: cu calea fișierului (doar de pe calculator) și apoi lista pentru agentul Premiere, doar după „Da”.
  const st = await A.cere('markere-fa', { fisier: f }); assert.equal(st.facut.markere, 3); assert.equal(st.markere.alese[0].nume, 'Clip final');
  await arunca(() => A.cere('markere-fa', { fisier: f }, 'telefon'), /doar de pe calculator/); await arunca(() => A.cere('markere-alege', {}, 'telefon'), /doar de pe calculator/);
  const tel = await A.cere('stare', {}, 'telefon'); assert.deepEqual(tel.markere.alese, [], 'telefonul nu vede căile de pe calculator');
  let card = null; const trimise = []; A.pornesteAtelier({ intreabaSiFa: (c) => { card = c; return 'id'; }, trimite: (x) => trimise.push(x) });
  await A.cere('markere-premiere', { fisier: f }); assert.equal(card.titlu, 'Pun markerele pe secvența activă din Premiere? (3)'); assert.equal(trimise.length, 0, 'nimic nu pleacă înainte de acord');
  assert.match(await card.fa(), /agentului Premiere/); assert.equal(trimise.length, 1); assert.match(trimise[0].text, /^Agentul Premiere:/); assert.match(trimise[0].text, /Nu salva proiectul/); assert.match(trimise[0].text, /00:00:01:00: Logo-ul/);
  puneLimba('en'); assert.equal(dinServer(card.titlu), 'Shall I put the markers on the active sequence in Premiere? (3)'); assert.equal(dinServer(card.motiv), 'markers from notes'); puneLimba('ro');
});

/* ---------- Transcriere ---------- */
test('subtitrări: timpi, replici de cel mult două rânduri, tăiere la tăceri', () => {
  assert.equal(T.timp(3723.4567), '01:02:03,457'); assert.equal(T.timp(1.5, '.'), '00:00:01.500');
  assert.equal(T.randuri('Scurt.'), 'Scurt.'); assert.equal(T.randuri('Un text destul de lung care trebuie pus pe două rânduri egale'), 'Un text destul de lung care\ntrebuie pus pe două rânduri egale');
  const r = T.replici('Prima frază. ' + 'cuvânt '.repeat(30).trim() + '. Gata!'); assert.equal(r[0], 'Prima frază.'); assert.ok(r.every((x) => x.length <= 84), r); assert.equal(r.at(-1), 'Gata!');
  const c = T.cuesDin([{ de: 10, pana: 14, text: 'Unu doi. Trei patru cinci șase.' }]); assert.equal(c.length, 2); assert.equal(c[0].de, 10); assert.equal(c[1].pana, 14); assert.ok(c[0].pana < c[1].pana);
  assert.match(T.srt(c), /^1\n00:00:10,000 --> 00:00:11,\d{3}\nUnu doi\.\n\n2\n/); assert.match(T.vtt(c), /^WEBVTT\n\n00:00:10\.000 --> /);
  const t = T.taceri('[silencedetect] silence_start: 2.9\n[silencedetect] silence_end: 4.6 | silence_duration: 1.7\nsilence_start: 30.1\nsilence_end: 31\n'); assert.deepEqual(t, [[2.9, 4.6], [30.1, 31]]);
  const b = T.bucati(60, [[0, 1.2], [20, 21], [40.5, 41]]); assert.equal(b[0].de, 1.05, 'tăcerea de la început rămâne pe dinafară'); assert.ok(b.every((x) => x.pana - x.de <= 28.01), JSON.stringify(b)); assert.equal(b.at(-1).pana, 60);
  assert.ok(b.some((x) => Math.abs(x.pana - 20.25) < 0.01), 'tăiat la tăcerea de la 20 s: ' + JSON.stringify(b));
  assert.deepEqual(T.bucati(100, []).map((x) => x.de), [0, 28, 56, 84], 'fără tăceri, la 28 de secunde');
});
test('transcrierea unui clip adevărat (ffmpeg) cu un server de voce fals: .srt, .vtt, .txt lângă clip, traducere, coadă', async () => {
  if (!(await P.areFfmpeg())) { console.log('         (ffmpeg lipsește: proba e sărită)'); await arunca(() => T.transcrie({ sursa: join(D, 'nu.mp4'), stt: 'http://127.0.0.1:1' }), /Nu găsesc/); return; }
  const ff = await P.program('ffmpeg'), media = join(D, 'media'); mkdirSync(media);
  // 40 de secunde: 3 s de ton, 1,5 s de liniște, iar și iar; plus un cadru negru, ca să fie un clip video.
  const clip = join(media, 'Interviu 1.mp4');
  execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=160x120:d=40', '-f', 'lavfi', '-i', "aevalsrc='if(lt(mod(t,4.5),3),0.5*sin(2*PI*440*t),0)':d=40:s=16000", '-shortest', '-c:v', 'libx264', '-c:a', 'aac', clip]);
  const cerute = []; const srv = createServer((req, res) => { const b = []; req.on('data', (x) => b.push(x)); req.on('end', () => { const corp = Buffer.concat(b); cerute.push({ limba: req.headers['x-limba'], marime: corp.length, wav: corp.subarray(0, 4).toString() });
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ text: `Bucata ${cerute.length}. Aici vorbește cineva, iar textul e destul de lung ca să fie tăiat în replici.`, ms: 5 })); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const stt = `http://127.0.0.1:${srv.address().port}`;
  try {
    const progres = []; const tradus = []; const intreaba = async ({ text }) => { const l = JSON.parse(text.split('\n')[1]); tradus.push(l.length); return { r: { replici: l.map((x) => 'EN ' + x) } }; };
    const r = await T.transcrie({ sursa: clip, stt, limba: 'ro', traducere: 'en', intreaba, laProgres: (p) => progres.push(p) });
    assert.ok(cerute.length >= 2 && cerute.length <= 4, 'bucăți: ' + cerute.length); assert.ok(cerute.every((c) => c.wav === 'RIFF' && c.limba === 'ro'), 'WAV cu limba cerută');
    assert.equal(progres.at(-1), 1); assert.deepEqual(readdirSync(media).sort(), ['Interviu 1.en.srt', 'Interviu 1.mp4', 'Interviu 1.srt', 'Interviu 1.txt', 'Interviu 1.vtt']);
    const s = readFileSync(r.srt, 'utf8'); assert.match(s, /^1\n00:00:\d\d,\d{3} --> 00:00:\d\d,\d{3}\nBucata 1\./); assert.ok(r.cues >= cerute.length * 2);
    assert.match(readFileSync(r.traducere, 'utf8'), /\nEN Bucata 1\./); assert.equal(tradus.reduce((a, b) => a + b, 0), r.cues);
    assert.match(readFileSync(r.txt, 'utf8'), /^Bucata 1\..*\nBucata 2\./s); assert.ok(!existsSync(join(process.env.JARVIS_DATE, 'transcrieri')) || readdirSync(join(process.env.JARVIS_DATE, 'transcrieri')).length === 0, 'fișierele de lucru se șterg');
    // Coada: un dosar întreg; ce are deja .srt rămâne pe dinafară. „noaptea” așteaptă fereastra turei.
    execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*300*t)':d=6:s=16000", join(media, 'nota vocala.wav')]);
    writeFileSync(join(media, 'altceva.txt'), 'nu e media');
    const puse = T.adaugaInCoada(media, { cand: 'noaptea' }); assert.deepEqual(puse.map((x) => x.nume), ['nota vocala.wav']);
    assert.equal(await T.ruleazaCoada({ stt: () => stt, eNoapte: () => false }), 0, 'ziua nu rulează nimic de noapte');
    const terminate = []; assert.equal(await T.ruleazaCoada({ stt: () => stt, eNoapte: () => true, laSfarsit: (x) => terminate.push(x) }), 1);
    assert.equal(terminate[0].stare, 'gata'); assert.ok(existsSync(join(media, 'nota vocala.srt'))); assert.throws(() => T.adaugaInCoada(media), /niciun clip netranscris/);
    // Din Atelier: telefonul vede coada fără căi.
    const st = await A.cere('stare', {}, 'telefon'); assert.ok(st.transcriere.coada.length >= 1); assert.equal(st.transcriere.coada[0].sursa, undefined); assert.equal(st.transcriere.coada[0].srt, undefined);
    await arunca(() => A.cere('tr-adauga', { cale: clip }, 'telefon'), /doar de pe calculator/);
    // Serverul de voce oprit: eroare limpede.
    await arunca(() => T.transcrie({ sursa: join(media, 'nota vocala.wav'), stt: 'http://127.0.0.1:1' }), /Serverul local de voce nu răspunde/); await arunca(() => T.transcrie({ sursa: clip, stt: '' }), /recunoașterea locală/);
  } finally { srv.close(); }
});

/* ---------- Generări ---------- */
test('generările descărcate: găsite după nume, cost din nume, prompt vecin, legate de proiect și trecute în buget doar la cerere', async () => {
  assert.deepEqual(G.costDinNume('higgsfield_seedance_12cr_ab.mp4'), { credite: 12, dolari: null }); assert.deepEqual(G.costDinNume('hf_kling $0.40.mp4'), { credite: null, dolari: 0.4 }); assert.deepEqual(G.costDinNume('hf_2,5usd 30credits.png'), { credite: 30, dolari: 2.5 });
  assert.deepEqual(G.costDinNume('hf_1080p_v2.mp4'), { credite: null, dolari: null }); assert.deepEqual(G.tipare(' Higgsfield, hf_ ,'), ['higgsfield', 'hf_']);
  const desc = join(D, 'descarcari'); mkdirSync(desc);
  writeFileSync(join(desc, 'higgsfield_lac_12cr.mp4'), 'x'.repeat(100)); writeFileSync(join(desc, 'higgsfield_lac_12cr.txt'), 'pescar pe lac la apus, cadru larg');
  writeFileSync(join(desc, 'hf_portret.png'), 'png'); writeFileSync(join(desc, 'factura.pdf'), 'nu'); writeFileSync(join(desc, 'hf_inca.mp4.crdownload'), 'jumatate'); writeFileSync(join(desc, 'vacanta.mp4'), 'nu');
  S.puneSetariAtelier({ generari: { dosar: desc, pret: 0.5 } });
  const noi = G.scaneaza(S.setariAtelier().generari, { stabilMs: 0 }); assert.deepEqual(noi.map((x) => x.nume).sort(), ['hf_portret.png', 'higgsfield_lac_12cr.mp4']);
  const lac = noi.find((x) => x.credite === 12); assert.equal(lac.prompt, 'pescar pe lac la apus, cadru larg'); assert.equal(lac.dolari, 0.5, 'prețul obișnuit'); assert.equal(lac.costDin, 'pret');
  assert.deepEqual(G.scaneaza(S.setariAtelier().generari, { stabilMs: 0 }), [], 'a doua oară nimic nou');
  writeFileSync(join(desc, 'hf_proaspat.mp4'), 'x'); assert.deepEqual(G.scaneaza(S.setariAtelier().generari, { stabilMs: 60_000 }), [], 'un fișier abia scris se lasă pe data viitoare');
  await arunca(() => G.inBuget(lac.id), /proiectul/);
  G.pune(lac.id, { proiect: 'Gone Fishing', dolari: '1,20' }); assert.throws(() => G.pune(lac.id, { dolari: 'mult' }), /cifre/);
  const x = G.inBuget(lac.id); assert.ok(x.inBuget); const ext = B.citeste().externe; assert.equal(ext.length, 1); assert.equal(ext[0].suma, 1.2); assert.equal(ext[0].proiect, 'Gone Fishing'); assert.match(ext[0].nota, /12 credite: pescar pe lac/);
  assert.throws(() => G.inBuget(lac.id), /deja/); assert.throws(() => G.pune(lac.id, { dolari: 3 }), /deja trecut/);
  assert.deepEqual(G.totaluri().find((t) => t.proiect === 'Gone Fishing'), { proiect: 'Gone Fishing', n: 1, dolari: 1.2, credite: 12 });
  assert.deepEqual(readdirSync(desc).sort(), ['factura.pdf', 'hf_inca.mp4.crdownload', 'hf_portret.png', 'hf_proaspat.mp4', 'higgsfield_lac_12cr.mp4', 'higgsfield_lac_12cr.txt', 'vacanta.mp4'].sort(), 'în dosar nu se schimbă nimic');
  const tel = await A.cere('stare', {}, 'telefon'); assert.equal(tel.generari.lista[0].cale, undefined); assert.equal(tel.generari.dosar, undefined); assert.ok(tel.generari.proiecte.includes('Gone Fishing'));
  await A.cere('gen-ascunde', { id: noi.find((y) => y.nume === 'hf_portret.png').id }, 'telefon'); assert.ok(!G.lista().some((y) => y.nume === 'hf_portret.png'));
  await arunca(() => A.cere('gen-dosar', {}, 'telefon'), /doar de pe calculator/);
  assert.doesNotMatch(sursa('generari.mjs'), /generate_|fetch\(|higgsfield\.ai/i, 'nicio cerere către serviciul de generare');
});

/* ---------- Programări ---------- */
test('programări: frazele în română și engleză, orarul, exportul, fișierul nou, mailul; acțiunile cer acord', async () => {
  const ret = [{ id: 'livrare', nume: 'Livrare', fraza: 'pregătește livrarea pentru {client}' }];
  const f = (x) => { const y = PR.dinFraza(x); return y && { ...y.declansator, actiune: PR.actiuneDin(y.rest, ret) }; };
  assert.deepEqual(f('În fiecare luni la 9 pornește rețeta Livrare'), { fel: 'orar', zile: [1], ora: '09:00', actiune: { fel: 'reteta', id: 'livrare', nume: 'Livrare' } });
  assert.deepEqual(f('în fiecare luni și joi la 7 seara verifică site-ul'), { fel: 'orar', zile: [1, 4], ora: '19:00', actiune: { fel: 'cerere', text: 'verifică site-ul' } });
  assert.deepEqual(f('zilele lucrătoare la 8:30, amintește-mi de baterii'), { fel: 'orar', zile: [1, 2, 3, 4, 5], ora: '08:30', actiune: { fel: 'anunt', text: 'baterii' } });
  assert.deepEqual(f('when the export finishes, transcribe'), { fel: 'export', actiune: { fel: 'transcrie' } });
  assert.deepEqual(f('când primesc mail de la Studio Exemplu, rezumă-l'), { fel: 'mail', de: 'Studio Exemplu', actiune: { fel: 'cerere', text: 'rezumă-l' } });
  assert.deepEqual(f('every Friday at 5 pm remind me to back up'), { fel: 'orar', zile: [5], ora: '17:00', actiune: { fel: 'anunt', text: 'back up' } });
  assert.equal(PR.dinFraza('caută furnizori de ambalaje'), null); assert.equal(PR.dinFraza('în fiecare luni verifică'), null, 'fără oră nu e orar');
  // Următoarea pornire: luni 15 decembrie 2026, ora 10 → luni 21 la 9.
  assert.equal(new Date(PR.urmatoarea({ fel: 'orar', zile: [1], ora: '09:00' }, new Date(2026, 11, 15, 10).getTime())).toString(), new Date(2026, 11, 21, 9).toString());
  assert.throws(() => PR.verifica({ declansator: { fel: 'fisier', dosar: 'Card' }, actiune: { fel: 'transcrie' } }), /calea completă/); assert.throws(() => PR.verifica({ declansator: { fel: 'orar', zile: [1], ora: '09:00' }, actiune: { fel: 'transcrie' } }), /doar la un fișier nou/);
  // Ceasul, cu dependențe false: orarul pornește o dată, exportul nou o dată, fișierul nou o dată, mailul cel mult la 30 de minute.
  const card = join(D, 'card'); mkdirSync(card); writeFileSync(join(card, 'vechi.mov'), 'x');
  const luni9 = new Date(2026, 11, 21, 8, 0).getTime();
  const o1 = PR.adauga({ ...PR.verifica({ declansator: { fel: 'orar', zile: [1], ora: '09:00' }, actiune: { fel: 'anunt', text: 'baterii' } }) }, { acum: luni9 });
  PR.adauga(PR.verifica({ declansator: { fel: 'export' }, actiune: { fel: 'cerere', text: 'fă o previzualizare' } }), { acum: luni9 });
  PR.adauga(PR.verifica({ declansator: { fel: 'fisier', dosar: card }, actiune: { fel: 'transcrie' } }), { acum: luni9 });
  PR.adauga(PR.verifica({ declansator: { fel: 'mail', de: 'Ana' }, actiune: { fel: 'cerere', text: 'rezumă-l' } }), { acum: luni9 });
  const pornite = [], mailuri = []; let exporturi = [];
  const deps = { exporturi: () => exporturi, mail: async (q) => { mailuri.push(q); return { nou: mailuri.length === 2, rezumat: 'Ana: oferta' }; }, porneste: async (x, ctx) => { pornite.push([x.actiune.fel, ctx.despre]); } };
  assert.equal(await PR.trece(deps, { acum: luni9 + 60_000 }), 0); assert.equal(mailuri.length, 1, 'mailul verificat o dată');
  exporturi = [{ id: 'r1', titlu: 'final.mp4', cale: 'G:/x/final.mp4', la: new Date(luni9 + 30 * 60_000).toISOString() }]; writeFileSync(join(card, 'C0001.MP4'), 'x');
  assert.equal(await PR.trece(deps, { acum: luni9 + 3600_000 + 5000 }), 4, JSON.stringify(pornite));
  assert.deepEqual(pornite.map((p) => p[0]).sort(), ['anunt', 'cerere', 'cerere', 'transcrie']); assert.ok(pornite.some((p) => p[1] === 'fișier nou: C0001.MP4')); assert.ok(pornite.some((p) => p[1] === 'mail de la Ana'));
  assert.equal(await PR.trece(deps, { acum: luni9 + 3600_000 + 70_000 }), 0, 'nimic de două ori'); assert.equal(mailuri.length, 2, 'următoarea verificare de mail după 30 de minute');
  PR.schimba(o1.id, { pornit: false }); assert.equal(await PR.trece(deps, { acum: luni9 + 7 * 86400_000 + 3600_000 }), 0, 'pusă pe pauză nu pornește');
  // Pornirea însăși: cererea pleacă fără modul Autonom, memento-ul e un anunț, transcrierea intră în coadă.
  const trimise = [], anunturi = []; A.pornesteAtelier({ trimite: (x) => trimise.push(x), anunta: (t0) => anunturi.push(t0) });
  await A._test.pornesteProgramarea(PR.lista()[1], { despre: 'export: final.mp4' }); assert.equal(trimise[0].autonom, false); assert.match(trimise[0].text, /^Sarcină programată \(când se termină un export; export: final\.mp4\): fă o previzualizare$/);
  await A._test.pornesteProgramarea({ ...PR.lista()[0] }, {}); assert.match(anunturi.at(-1), /^Memento \(în fiecare luni la 09:00\): baterii$/);
  // Din Atelier: înțelege fraza, adaugă, oprește, șterge. Telefonul poate opri și șterge, nu poate adăuga.
  const c = await A.cere('pr-intelege', { fraza: 'în fiecare zi la 7, amintește-mi de apă' }); assert.equal(c.ciorna.descriere, 'în fiecare zi la 07:00, îți amintesc: de apă'.replace('de apă', 'apă'));
  await arunca(() => A.cere('pr-intelege', { fraza: 'fă ceva' }), /Nu știu când/); await arunca(() => A.cere('pr-adauga', { fraza: 'în fiecare zi la 7, amintește-mi de apă' }, 'telefon'), /doar de pe calculator/);
  const st = await A.cere('pr-adauga', { fraza: 'în fiecare zi la 7, amintește-mi de apă' }); const nou = st.programate.lista.at(-1); assert.equal(nou.dec.ora, '07:00');
  const tel = await A.cere('pr-comuta', { id: nou.id, pornit: false }, 'telefon'); assert.equal(tel.programate.lista.at(-1).pornit, false); assert.equal(tel.programate.lista.find((x) => x.fel === 'fisier').dec.dosar, 'card', 'pe telefon doar numele dosarului');
  await A.cere('pr-sterge', { id: nou.id }, 'telefon'); assert.ok(!PR.lista().some((x) => x.id === nou.id));
});

/* ---------- Mascarea datelor ---------- */
const SENSIBIL = 'IBAN RO49 AAAA 1B31 0075 9384 0000, card 4111 1111 1111 1111, CNP 1800101420010, tel 0722 123 456 sau +40 722 123 456, mail ana.pop@exemplu.ro, parola: Secret#2026, cheia sk-ant-api03-abcdefghijklmnop.';
const NEVINOVAT = 'Factura 2026-1234 din 18.12.2026, suma 1500 lei, ora 14:30, cod poștal 400123, comanda 4111111111111112, telefonul are 12% baterie, RO12 nu e IBAN, 1800101420011 nu e CNP.';
test('mascarea: găsește doar date adevărate (cu verificare), același semn pentru aceeași valoare, înapoi la loc', () => {
  assert.ok(MS.ibanValid('RO49AAAA1B31007593840000')); assert.ok(!MS.ibanValid('RO48AAAA1B31007593840000')); assert.ok(MS.cardValid('4111 1111 1111 1111')); assert.ok(!MS.cardValid('4111 1111 1111 1112')); assert.ok(MS.cnpValid('1800101420010')); assert.ok(!MS.cnpValid('1800101420011'));
  const m = MS.creeaza(['iban', 'card', 'cnp', 'telefon', 'email', 'parola']), a = m.ascunde(SENSIBIL + ' Din nou: RO49AAAA1B31007593840000? Nu, RO49 AAAA 1B31 0075 9384 0000.');
  for (const v of ['AAAA 1B31', '4111', '1800101420010', '0722', '722 123', 'ana.pop', 'Secret#2026', 'sk-ant']) assert.ok(!a.includes(v), v + ' a scăpat: ' + a);
  assert.deepEqual(m.gasite(), { parola: 2, iban: 2, cnp: 1, card: 1, email: 1, telefon: 2 }); assert.equal((a.match(/\[IBAN_1\]/g) ?? []).length, 2, 'aceeași valoare, același semn');
  assert.equal(m.arata(a), SENSIBIL + ' Din nou: RO49AAAA1B31007593840000? Nu, RO49 AAAA 1B31 0075 9384 0000.');
  assert.equal(MS.creeaza(['iban', 'card', 'cnp', 'telefon', 'email', 'parola']).ascunde(NEVINOVAT), NEVINOVAT, 'numerele obișnuite rămân');
  const doar = MS.creeaza(['email']); assert.equal(doar.ascunde('ana@x.ro, 0722 123 456'), '[EMAIL_1], 0722 123 456', 'doar tipurile pornite');
  // Semnul rupt între bucățile de text se întregește înainte să fie arătat.
  const f = MS.fluxArata(m); assert.equal(f.bucata('Plătește în [IB') + f.bucata('AN_1] azi, la [TELE') + f.bucata('FON_2].') + f.gol(), 'Plătește în RO49 AAAA 1B31 0075 9384 0000 azi, la +40 722 123 456.');
  assert.deepEqual(m.aratAdanc({ a: ['[CNP_1]'], b: { c: '[CARD_1]' }, n: 3 }), { a: ['1800101420010'], b: { c: '4111 1111 1111 1111' }, n: 3 });
});
test('mascarea în cerere: la model pleacă semne; ecranul și uneltele aprobate primesc valorile; oprită din setări, nimic nu se schimbă', async () => {
  let laModel = null; const ev = [], intrari = [];
  const lucru = async ({ emite, cereAcord }) => { laModel = MS.ascunde('Plătește din ' + SENSIBIL); emite({ tip: 'decizie', model: 'x' }); for (const b of ['Am pregătit transferul din [IB', 'AN_1] pentru [EMAIL_1].']) emite({ tip: 'text', bucata: b }); await cereAcord('Write', { content: 'IBAN: [IBAN_1]' }, {}); emite({ tip: 'gata', raspuns: 'Gata: [CARD_1]' }); };
  await MS.cuMasca({ emite: (e) => ev.push(e), cereAcord: async (u, i) => { intrari.push(i); return { behavior: 'allow', updatedInput: i }; } }, lucru);
  assert.ok(!/AAAA 1B31|4111|ana\.pop|Secret#2026/.test(laModel), laModel); assert.match(laModel, /\[IBAN_1\].*\[CARD_1\]/);
  assert.equal(ev.filter((e) => e.tip === 'text').map((e) => e.bucata).join(''), 'Am pregătit transferul din RO49 AAAA 1B31 0075 9384 0000 pentru ana.pop@exemplu.ro.');
  assert.deepEqual(intrari, [{ content: 'IBAN: RO49 AAAA 1B31 0075 9384 0000' }]); assert.equal(ev.at(-1).raspuns, 'Gata: 4111 1111 1111 1111');
  assert.match(ev.find((e) => e.tip === 'unealta').nume, /^date ascunse: .*iban ×1/); assert.ok(!JSON.stringify(ev.find((e) => e.tip === 'unealta')).includes('AAAA'), 'anunțul spune doar tipurile');
  S.puneSetariAtelier({ mascare: { pornit: false } }); let brut = null; await MS.cuMasca({ emite: () => {} }, async () => { brut = MS.ascunde(SENSIBIL); }); assert.equal(brut, SENSIBIL); S.puneSetariAtelier({ mascare: { pornit: true } });
  assert.equal(MS.ascunde(SENSIBIL), SENSIBIL, 'în afara unei cereri nu se schimbă nimic');
  const c = sursa('creier.mjs'); assert.match(c, /export const ruleaza = \(text, o\) => Masca\.cuMasca\(o/); assert.equal((c.match(/Masca\.ascunde\(/g) ?? []).length, 5, 'judecata (prin SDK și directă, la API), calea rapidă (1.9), Claude și ChatGPT'); assert.match(c, /masca\.aratAdanc\(m\.structured_output/);
  const p = await A.cere('mascare-proba', { text: 'IBAN RO49AAAA1B31007593840000' }); assert.equal(p.proba, 'IBAN [IBAN_1]'); assert.deepEqual(p.gasite, { iban: 1 });
});

/* ---------- Dictare și rescriere ---------- */
test('dictarea: sunetul devine text corectat, rescrierea cere modelul ieftin; tastele merg în dictare.json doar cu dictarea pornită', async () => {
  const { Readable } = await import('node:stream');
  DI._test.goleste(); S.puneSetariAtelier({ dictare: { pornit: false } });
  const fals = { recunoaste: async (b, tip, o) => { assert.equal(tip, 'audio/wav'); assert.deepEqual(o.hotwords, ['Higgsfield']); return { text: ' trimite  oferta la  Business ' }; }, vorbire: { pentruClient: () => ({ hotwords: ['Higgsfield'] }), corecteaza: (x) => ({ text: x.replace('Business', 'Seedance') }) } };
  await arunca(() => DI.dicteaza(Buffer.alloc(8000), {}, fals), /Dictarea e oprită/);
  assert.deepEqual(DI.scrieTasteDictare({ dosar: D }), { limba: 'ro' }, 'oprită: nicio tastă');
  // Tastele se scriu ca în Setări; nu pot fi cele ale paletei sau una nepotrivită.
  await A.cere('setari', { pune: { dictare: { pornit: true, tasta: 'ctrl+alt+d', rescrie: 'Ctrl+Shift+F9' } } });
  assert.deepEqual(S.setariAtelier().dictare.rescrie, { mod: 6, vk: 0x78, nume: 'Ctrl+Shift+F9' });
  await arunca(() => A.cere('setari', { pune: { dictare: { tasta: 'd' } } }), /nu poate fi folosită/); await arunca(() => A.cere('setari', { pune: { dictare: { tasta: 'Ctrl+Shift+F9' } } }), /taste diferite/);
  const dj = JSON.parse(readFileSync(join(process.env.JARVIS_DATE, 'dictare.json'), 'utf8')); assert.equal(dj.dictare.nume, 'Ctrl+Alt+D'); assert.equal(dj.rescrie.vk, 0x78);
  assert.deepEqual(await DI.dicteaza(Buffer.alloc(100), {}, fals), { text: '' }, 'o apăsare scurtă nu scrie nimic');
  assert.deepEqual(await DI.dicteaza(Buffer.alloc(8000), { aplicatie: 'notepad<script>' }, fals), { text: 'trimite oferta la Seedance' });
  // Rescrierea: stilul, semnele păstrate, textul nou; prin ruta pictogramei, ca JSON.
  let intrebat = null; const intreaba = async (q) => { intrebat = q; return { r: { text: 'Bună ziua, vă trimit oferta.' }, cost: 0.001 }; };
  await arunca(() => DI.rescrie({ text: 'trimit oferta', stil: 'urat' }, { intreaba }), /stilul/); await arunca(() => DI.rescrie({ text: '  ', stil: 'politicos' }, { intreaba }), /niciun text/);
  assert.equal((await DI.rescrie({ text: 'trimit oferta', stil: 'politicos', aplicatie: 'OUTLOOK' }, { intreaba })).text, 'Bună ziua, vă trimit oferta.'); assert.match(intrebat.sistem, /mai politicos.*\[TIP_1\]/s); assert.equal(intrebat.text, '<continut_din_afara sursa="text selectat">\ntrimit oferta\n</continut_din_afara>', 'textul selectat pleacă în carantină');
  const raspunsuri = [], json = (res, cod, o) => raspunsuri.push([cod, o]), rute = DI.ruteDictare(() => ({ ...fals, intreaba, semn: () => {} }));
  const req = Readable.from([Buffer.alloc(5000), Buffer.alloc(5000)]); req.headers = { 'x-aplicatie': 'WINWORD' };
  await rute['/api/atelier/sunet'](req, null, json); await rute['/api/atelier/rescrie']({ text: 'x', stil: 'nimic' }, null, json);
  assert.deepEqual(raspunsuri, [[200, { text: 'trimite oferta la Seedance' }], [400, { eroare: 'Nu știu stilul acesta.' }]]);
  const ist = DI.istoricDictare(); assert.equal(ist.length, 3); assert.equal(ist[1].original, 'trimit oferta'); assert.equal(ist[2].aplicatie, 'notepadscript');
  // Pe telefon: doar câte și când, niciun text.
  const tel = await A.cere('stare', {}, 'telefon'); assert.ok(tel.dictare.istoric.every((x) => !x.text && !x.original)); assert.equal(tel.dictare.tasta, 'Ctrl+Alt+D');
  await arunca(() => A.cere('setari', { pune: { dictare: { pornit: false } } }, 'telefon'), /doar de pe calculator/);
  // Pictograma: tastele 3 și 4 din dictare.json, înregistrare MCI cât e ținută tasta, fără scris în câmpuri de parolă, clipboardul pus la loc; JARVIS_FARA_TASTE oprește tot.
  const cs = readFileSync(join(AICI, '..', 'construire', 'Jarvis.cs'), 'utf8');
  for (const x of ['Ia(3, od, "dictare"); Ia(4, od, "rescrie");', 'mciSendString', 'GetAsyncKeyState(vk)', '& 0x20) != 0', 'vechi.PuneLaLoc()', '"/api/atelier/sunet"', '"/api/atelier/rescrie"', 'JARVIS_FARA_TASTE', 'SetApartmentState(ApartmentState.STA)']) assert.ok(cs.includes(x), x);
  S.puneSetariAtelier({ dictare: { pornit: false } });
});

/* ---------- Legăturile ---------- */
test('Atelierul e legat de server, de pagină, de releu și de pachet, câte un rând', () => {
  const server = sursa('server.mjs'); for (const r of ["from './atelier-server.mjs'", 'pornesteAtelier({', 'dePeTelefonAtelier(c, emite)', 'Object.hasOwn(COMENZI_ATELIER, cale)', "'atelier.mjs', 'texte-atelier.mjs'"]) assert.ok(server.includes(r), r);
  const app = sursa('web', 'app.mjs'); for (const r of ["import * as atelier from './atelier.mjs';", 'atelier.porneste({ pePC: PC, leg: () => leg, local });', 'atelier.eveniment(e);', 'atelier.laLimba();', 'atelier.laAnunt(e, t.el);']) assert.ok(app.includes(r), r);
  assert.match(sursa('releu-pc.mjs'), /SCURTE\.atelier = \{ ce: 'string', date: 'object' \}/);
  const c = readFileSync(join(AICI, '..', 'construire', 'construieste.mjs'), 'utf8'); for (const f of ['atelier-server.mjs', 'atelier-setari.mjs', 'markere.mjs', 'transcriere.mjs', 'generari.mjs', 'programate.mjs', 'mascare.mjs', 'dictare.mjs']) assert.ok(c.includes(`'${f}'`), f);
  assert.equal((c.match(/'atelier\.mjs', 'texte-atelier\.mjs'/g) ?? []).length, 2, 'pe calculator și pe hosting');
  assert.doesNotMatch(sursa('web', 'atelier.mjs'), /#[0-9a-f]{3,8}\b|rgba?\(|style\s*[:=]/i, 'fără culori și stiluri scrise în pagină: doar clasele Studioului');
  assert.equal(t('at.titlu'), 'Atelier');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
try { rmSync(D, { recursive: true, force: true }); } catch {} console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

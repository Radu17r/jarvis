// Teste cap la cap pentru legătura telefon–releu–PC, cu modulele reale.
// Dacă pe PC există PHP, releul testat e api.php (serverul încorporat, doar pe 127.0.0.1). Altfel, un dublu în Node cu același contract HTTP.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creeazaReleu } from '../releu-pc.mjs';
import { creeazaTelefon } from '../telefon-pc.mjs';
import { leagaAndroid } from '../web/android.mjs';
import * as C from '../web/cripto.mjs';
import { configureaza, creeazaLegatura, esteImperecheat, imperecheaza, pregatesteSeif, uita } from '../web/legatura-telefon.mjs';

const AICI = dirname(fileURLToPath(import.meta.url)), TEMP = mkdtempSync(join(tmpdir(), 'jarvis-releu-test-'));
const INVITATIE = randomBytes(18).toString('base64url'), sha = (t) => createHash('sha256').update(t).digest('hex');
const pauza = (ms) => new Promise((g) => setTimeout(g, ms));
const pana = async (f, ms = 5000, ce = 'condiția') => { const t = Date.now(); while (!(await f())) { if (Date.now() - t > ms) throw new Error('Nu s-a întâmplat la timp: ' + ce); await pauza(25); } };
const php = ['php'].find((p) => spawnSync(p, ['-v'], { stdio: 'ignore' }).status === 0) ?? null;
const memorieNoua = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

/* ---------- Dublul releului: aceleași acțiuni, coduri și limite ca api.php ---------- */
function dublu(limite) {
  const L = { mesaj: 349528, corp: 1_500_000, coada: 200, canale: 40, ttl: 600, imperechere: 600, incercari: 20, fereastra: 600, asteptare: 20, ...limite };
  const canale = new Map(), ip = { t: 0, n: 0 }, B64 = /^[A-Za-z0-9_-]+$/, TOKEN = /^[A-Za-z0-9_-]{43}$/;
  const egal = (h, tok) => !!h && !!tok && timingSafeEqual(Buffer.from(h), Buffer.from(sha(tok)));
  const ridica = (k, rol, confirm) => { const acum = Date.now(); k.cutii[rol] = k.cutii[rol].filter((m) => m.i > confirm && acum - m.t <= L.ttl * 1000); return k.cutii[rol].map(({ i, d }) => ({ i, d })); };
  const pune = (k, catre, plicuri) => { const acum = Date.now(); k.cutii[catre] = k.cutii[catre].filter((m) => acum - m.t <= L.ttl * 1000); if (k.cutii[catre].length + plicuri.length > L.coada) return false; for (const d of plicuri) k.cutii[catre].push({ i: ++k.n[catre], d, t: acum }); return true; };
  const server = createServer(async (req, res) => {
    const da = (cod, o) => { res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    const refuza = () => { if (Date.now() - ip.t >= L.fereastra * 1000) { ip.t = Date.now(); ip.n = 0; } ip.n++; da(403, { ok: false, eroare: 'refuzat' }); };
    if (new URL(req.url, 'http://x').pathname !== '/api.php') return da(404, {});
    let brut = ''; for await (const b of req) brut += b;
    if (req.method !== 'POST') return da(405, { ok: false, eroare: 'metoda' });
    if (Buffer.byteLength(brut) > L.corp) return da(413, { ok: false, eroare: 'prea-mare' });
    let c; try { c = JSON.parse(brut); } catch {} if (!c || typeof c !== 'object') return da(400, { ok: false, eroare: 'cerere' });
    if (Date.now() - ip.t < L.fereastra * 1000 && ip.n >= L.incercari) return da(429, { ok: false, eroare: 'asteapta' });
    const { a, canal } = c, tok = TOKEN.test(req.headers['x-jarvis-token'] ?? '') ? req.headers['x-jarvis-token'] : '', k = canale.get(canal);
    if (typeof a !== 'string' || typeof canal !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(canal)) return da(400, { ok: false, eroare: 'cerere' });
    const plic = (p) => typeof p === 'string' && p.length <= 2000 && B64.test(p);
    for (const [id, x] of canale) if (x.stare === 'nou' && Date.now() > x.expira + 60_000) canale.delete(id);
    if (a === 'creeaza') {
      const inv = Buffer.from(req.headers['x-jarvis-invitatie'] ?? '', 'base64url').toString();
      if (!inv || sha(inv) !== sha(INVITATIE)) return refuza();
      if (!TOKEN.test(c.tokPc ?? '') || !TOKEN.test(c.tokImp ?? '') || !plic(c.cheie)) return da(400, { ok: false, eroare: 'cerere' });
      if (canale.size >= L.canale) return da(507, { ok: false, eroare: 'plin' });
      if (k) return da(409, { ok: false, eroare: 'exista' });
      const expira = Date.now() + L.imperechere * 1000;
      canale.set(canal, { stare: 'nou', expira, hPc: sha(c.tokPc), hImp: sha(c.tokImp), hTel: '', cheiePc: c.cheie, n: { pc: 0, tel: 0 }, cutii: { pc: [], tel: [] }, vazut: { pc: Date.now(), tel: 0 } });
      return da(200, { ok: true, acum: Date.now(), expira });
    }
    if (a === 'imperecheaza') {
      if (!(k && k.stare === 'nou' && Date.now() < k.expira && egal(k.hImp, tok))) return refuza();
      if (!TOKEN.test(c.tokTel ?? '') || !plic(c.cheie)) return da(400, { ok: false, eroare: 'cerere' });
      pune(k, 'pc', ['imp.' + c.cheie]); const cheie = k.cheiePc;
      Object.assign(k, { stare: 'legat', hTel: sha(c.tokTel), hImp: '', cheiePc: '' }); k.vazut.tel = Date.now();
      return da(200, { ok: true, cheie, acum: Date.now() });
    }
    if (a === 'sterge') {
      if (!(k && (egal(k.hPc, tok) || (k.stare === 'legat' && egal(k.hTel, tok))))) return refuza();
      canale.delete(canal); return da(200, { ok: true });
    }
    if (a === 'schimb') {
      const rol = c.rol, alt = rol === 'pc' ? 'tel' : 'pc';
      if (rol !== 'pc' && rol !== 'tel') return da(400, { ok: false, eroare: 'cerere' });
      if (!(k && egal(rol === 'pc' ? k.hPc : k.stare === 'legat' ? k.hTel : '', tok))) return refuza();
      k.vazut[rol] = Date.now();
      const trimite = c.trimite ?? [];
      if (!Array.isArray(trimite) || trimite.length > 16 || trimite.some((p) => typeof p !== 'string' || !B64.test(p))) return da(400, { ok: false, eroare: 'cerere' });
      if (trimite.some((p) => p.length > L.mesaj)) return da(413, { ok: false, eroare: 'prea-mare' });
      let pus = true;
      if (trimite.length) {
        if (k.stare !== 'legat') return da(409, { ok: false, eroare: 'nelegat' });
        if (typeof c.viu === 'number' && Date.now() - k.vazut[alt] > c.viu) pus = false;
        else if (!pune(k, alt, trimite)) return da(507, { ok: false, eroare: 'coada-plina' });
      }
      const confirm = Number(c.confirm) || 0, limita = Date.now() + Math.min(Math.max(Number(c.asteapta) || 0, 0), L.asteptare) * 1000;
      let mesaje;
      for (;;) {
        mesaje = ridica(k, rol, confirm);
        if (mesaje.length || Date.now() >= limita) break;
        await pauza(40);
        if (canale.get(canal) !== k) return da(403, { ok: false, eroare: 'refuzat' });
      }
      return da(200, { ok: true, mesaje, acum: Date.now(), pereche: k.vazut[alt], pus });
    }
    da(400, { ok: false, eroare: 'cerere' });
  });
  return new Promise((gata) => server.listen(0, '127.0.0.1', () => gata({ url: `http://127.0.0.1:${server.address().port}`, inchide: () => { server.closeAllConnections(); server.close(); } })));
}

/* ---------- Releul adevărat, dacă există PHP ---------- */
async function releuPhp(limite, dosar) {
  cpSync(join(AICI, '..', 'releu'), dosar, { recursive: true });
  const lim = Object.entries({ asteptare: 1, ...limite }).map(([k, v]) => `'${k}' => ${Number(v)}`).join(', ');
  writeFileSync(join(dosar, 'config.php'), `<?php\nif (!defined('JARVIS')) exit;\nreturn ['invitatii' => ['${sha(INVITATIE)}'], 'sare' => '${randomBytes(24).toString('hex')}', 'date' => __DIR__ . '/date-test', 'limite' => [${lim}]];\n`);
  const liber = createServer(); await new Promise((g) => liber.listen(0, '127.0.0.1', g)); const port = liber.address().port; await new Promise((g) => liber.close(g));
  const proces = spawn(php, ['-S', `127.0.0.1:${port}`, '-t', dosar], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '8' } });
  const url = `http://127.0.0.1:${port}`;
  await pana(() => fetch(url + '/api.php').then((r) => r.status === 405, () => false), 8000, 'pornirea PHP');
  return { url, inchide: () => proces.kill() };
}

/* ---------- O lume de test: releu + PC + telefon ---------- */
const lumi = [];
async function lume({ limite, invitatie = INVITATIE } = {}) {
  const dosar = mkdtempSync(join(TEMP, 'lume-')), releu = php ? await releuPhp(limite, join(dosar, 'releu')) : await dublu(limite);
  const w = { url: releu.url, api: releu.url + '/api.php', dosar: join(dosar, 'pc'), jurnal: [], apeluri: [], stari: [], pcTaiat: false, telTaiat: false, maxPc: 0, ceasPc: () => Date.now(), gest: async () => {} };
  let inZborPc = 0; const zborTel = new Set();
  // Ambele părți trec prin funcții de rețea pe care testul le poate tăia și asculta: așa vedem exact ce vede releul.
  const noteaza = (cine, u, o) => w.jurnal.push({ cine, url: String(u), antete: { ...o.headers }, corp: o.body });
  w.fetchPc = async (u, o) => { noteaza('pc', u, o); if (w.pcTaiat) throw new TypeError('fetch failed'); w.maxPc = Math.max(w.maxPc, ++inZborPc); try { return await fetch(u, o); } finally { inZborPc--; } };
  w.fetchTel = (u, o) => new Promise((gata, rateu) => { noteaza('tel', u, o); if (w.telTaiat) return rateu(new TypeError('fetch failed')); zborTel.add(rateu); fetch(u, o).then(gata, rateu).finally(() => zborTel.delete(rateu)); });
  w.taieTel = () => { w.telTaiat = true; for (const r of zborTel) r(new TypeError('fetch failed')); };
  w.memorie = memorieNoua();
  w.pornestePc = () => (w.pc = creeazaReleu({ dosar: w.dosar, url: w.url, invitatie, fetch: w.fetchPc, acum: () => w.ceasPc(), laSchimbare: () => {}, gestioneaza: (c, emite, semnal) => { w.apeluri.push(c); return w.gest(c, emite, semnal); } }));
  w.telefon = (o = {}) => configureaza({ url: w.api, memorie: w.memorie, fetch: w.fetchTel, acum: () => Date.now(), pcViu: 45_000, rabdare: 15_000, verificare: 20_000, ...o });
  w.fisier = () => JSON.parse(readFileSync(join(w.dosar, 'telefoane.json'), 'utf8'));
  w.telStare = () => JSON.parse(w.memorie.getItem('jarvis-legatura'));
  w.brut = (corp, token, antete = {}) => fetch(w.api, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-jarvis-token': token } : {}), ...antete }, body: JSON.stringify(corp) }).then(async (r) => ({ cod: r.status, r: await r.json().catch(() => null) }));
  w.inchide = () => { w.leg?.inchide(); w.pc?.opreste(); releu.inchide(); };
  w.pornestePc(); w.telefon(); lumi.push(w);
  return w;
}
async function pereche(o) {
  const w = await lume(o); w.imp = await w.pc.imperechere('Telefon de test'); w.cod = await imperecheaza(w.imp.link); await pana(() => w.pc.deConfirmat().length, 5000, 'codul pe calculator'); await w.pc.confirma(w.imp.id, true);
  w.leg = creeazaLegatura({ laStare: (s) => w.stari.push(s) });
  return w;
}
const aduna = async (it, laEveniment) => { const r = []; for await (const e of it) { r.push(e); await laEveniment?.(e, r); } return r; };
const lipit = (ev) => ev.reduce((r, e) => { const u = r.at(-1); if (e.tip === 'text' && u?.tip === 'text') u.bucata += e.bucata; else r.push({ ...e }); return r; }, []);
const plicuriTel = (w) => w.jurnal.filter((j) => j.cine === 'tel').flatMap((j) => JSON.parse(j.corp).trimite ?? []);

/* ---------- Testele ---------- */
const teste = [];
const test = (nume, f) => teste.push([nume, f]);

test('criptare: plicul e legat de canal, direcție și contor', async () => {
  const k = await C.cheie(C.aleator(32)), k2 = await C.cheie(C.aleator(32)), p = await C.sigileaza(k, 'canalAAAAAA', 'tp', 1234, { a: 1 });
  assert.deepEqual(await C.desigileaza(k, 'canalAAAAAA', 'tp', p), { n: 1234, date: { a: 1 } });
  await assert.rejects(C.desigileaza(k, 'canalBBBBBB', 'tp', p)); await assert.rejects(C.desigileaza(k, 'canalAAAAAA', 'pt', p)); await assert.rejects(C.desigileaza(k2, 'canalAAAAAA', 'tp', p));
  const o = C.dinB64(p); new DataView(o.buffer).setBigUint64(0, 9999n); await assert.rejects(C.desigileaza(k, 'canalAAAAAA', 'tp', C.b64(o)));
  assert.notEqual(p, await C.sigileaza(k, 'canalAAAAAA', 'tp', 1234, { a: 1 }));
  assert.throws(() => C.citesteCod('prea-scurt'), /întreg/);
  assert.equal(C.urmator(5000, 10), 5001);
});

test('fără niciun telefon, PC-ul nu face nicio cerere', async () => {
  const w = await lume(); await pauza(500);
  assert.equal(w.jurnal.length, 0); assert.equal(w.pc.stare(), 'oprit'); assert.deepEqual(w.pc.dispozitive(), []);
});

test('invitație greșită: releul nu creează canalul', async () => {
  const w = await lume({ invitatie: 'alt-cod-de-invitatie' });
  await assert.rejects(w.pc.imperechere(), /invitație/); assert.deepEqual(w.pc.dispozitive(), []);
  assert.equal((await w.brut({ a: 'creeaza', canal: 'AAAAAAAAAAA', tokPc: 'x'.repeat(43), tokImp: 'y'.repeat(43), cheie: 'abcd' })).cod, 403);
});

test('împerechere: codul stă doar în fragment, apoi cheia se schimbă', async () => {
  const w = await lume(), { id, link, expira } = await w.pc.imperechere('Telefonul meu'), cod = link.split('#')[1];
  assert.ok(link.startsWith(w.url + '/#')); assert.equal(cod.length, 32); assert.ok(expira - Date.now() > 9 * 60_000 && expira - Date.now() <= 10 * 60_000);
  assert.deepEqual(w.pc.dispozitive(), [], 'înainte de telefon nu apare niciun dispozitiv');
  assert.equal(esteImperecheat(), false); const scurt = await imperecheaza(link); assert.equal(esteImperecheat(), true); await pana(() => w.pc.deConfirmat().length, 5000, 'codul pe calculator');
  // M6: până la confirmarea pe calculator telefonul nu poate cere nimic; calculatorul arată același cod scurt ca telefonul.
  assert.match(scurt, /^\d{3} \d{3}$/); assert.deepEqual(w.pc.dispozitive(), []); assert.deepEqual(w.pc.deConfirmat().map((x) => [x.id, x.cod]), [[id, scurt]]);
  { const leg = creeazaLegatura({ laStare: () => {} }); w.gest = async (c, emite) => emite({ tip: 'stare', versiune: 'nu trebuia' }); await assert.rejects(leg.stare(), (e) => e.message.includes('Confirmă legătura pe calculator') && e.message.includes(scurt)); leg.inchide(); }
  await assert.rejects(w.pc.confirma('alt-id', true), /Nu e nicio legătură/);
  await w.pc.confirma(id, true); assert.deepEqual(w.pc.deConfirmat(), []);
  const [d] = w.pc.dispozitive(); assert.equal(d.id, id); assert.equal(d.nume, 'Telefonul meu'); assert.ok(d.vazut > 0);
  const t = w.fisier().telefoane[0]; assert.equal(t.stare, 'legat'); assert.ok(!('secret' in t) && !('privat' in t), 'secretul din cod se șterge după împerechere');
  const tot = JSON.stringify(w.jurnal), secret = C.b64(C.dinB64(cod).subarray(8));
  assert.ok(!tot.includes(cod) && !tot.includes(secret), 'codul nu ajunge la releu');
  assert.ok(w.jurnal.every((j) => j.url === w.api), 'nimic în adresă');
  assert.notEqual(w.telStare().kTP, w.telStare().kPT);
  w.leg = creeazaLegatura({ laStare: (s) => w.stari.push(s) }); w.gest = async (c, emite) => emite({ tip: 'stare', versiune: 't' });
  assert.deepEqual(await w.leg.stare(), { versiune: 't' });
});

test('M7: cheile legăturii stau pe disc criptate; fișierul vechi, în clar, se rescrie criptat', async () => {
  const { criptatDisc, decriptatDisc, creeazaReleu } = await import('../releu-pc.mjs'), k = C.aleator(32), d = mkdtempSync(join(tmpdir(), 'jarvis-m7-'));
  const plic = criptatDisc(Buffer.from(k), JSON.stringify({ v: 1, telefoane: [{ kTP: 'SECRET-TP' }] })); assert.ok(!plic.includes('SECRET-TP')); assert.match(decriptatDisc(Buffer.from(k), plic), /SECRET-TP/);
  assert.throws(() => decriptatDisc(Buffer.from(C.aleator(32)), plic), 'altă cheie nu deschide');
  writeFileSync(join(d, 'telefoane.json'), JSON.stringify({ v: 1, telefoane: [{ id: 'x', canal: 'x', stare: 'legat', kTP: 'SECRET-TP', kPT: 'SECRET-PT', tok: 't', nT: 0, nP: 0, respinse: [], idPrimit: 0, nume: 'Vechi' }], deSters: [] }));
  const r = creeazaReleu({ dosar: d, url: 'https://releu.invalid', invitatie: 'i', gestioneaza: async () => {}, cheieDisc: Buffer.from(k), fetch: async () => { throw new Error('fără rețea'); } });
  r.opreste(); const pe = readFileSync(join(d, 'telefoane.json'), 'utf8'); assert.ok(!pe.includes('SECRET-TP') && !pe.includes('SECRET-PT'), 'rescris criptat'); assert.equal(JSON.parse(pe).v, 2);
  assert.deepEqual(r.dispozitive().map((x) => x.nume), ['Vechi'], 'telefonul legat rămâne');
  rmSync(d, { recursive: true, force: true });
});

test('a doua folosire a aceluiași cod este refuzată', async () => {
  const w = await pereche(), prima = w.memorie;
  w.memorie = memorieNoua(); w.telefon();
  await assert.rejects(imperecheaza(w.imp.link), /deja folosit sau a expirat/); assert.equal(esteImperecheat(), false);
  w.memorie = prima; w.telefon(); w.gest = async (c, emite) => emite({ tip: 'stare', bine: 1 });
  assert.deepEqual(await w.leg.stare(), { bine: 1 }); assert.equal(w.pc.dispozitive().length, 1);
});

test('cod expirat: telefonul e refuzat, PC-ul renunță la împerechere', async () => {
  const w = await lume({ limite: { imperechere: 1 } }), { link } = await w.pc.imperechere();
  await pauza(php ? 2300 : 1300);
  await assert.rejects(imperecheaza(link), /deja folosit sau a expirat/);
  await pana(() => w.fisier().telefoane.length === 0, 6000, 'PC-ul șterge împerecherea expirată'); assert.equal(w.pc.stare(), 'oprit');
});

test('mesaj: fluxul de evenimente ajunge întreg și în ordine, textul adunat', async () => {
  const w = await pereche(), bucati = Array.from({ length: 40 }, (_, i) => `b${i} `), SECRET = 'parola-mea-foarte-secreta';
  w.gest = async (c, emite) => {
    emite({ tip: 'decizie', model: 'opus', agent: 'x' }); emite({ tip: 'pas', agent: 'x' });
    for (const b of bucati) { emite({ tip: 'text', bucata: b }); await pauza(12); }
    emite({ tip: 'unealta', nume: 'Read', agent: 'x' }); emite({ tip: 'text', bucata: 'după' }); emite({ tip: 'gata', raspuns: 'Am primit: ' + c.text });
  };
  const inainte = w.jurnal.filter((j) => j.cine === 'pc').length, ev = await aduna(w.leg.mesaj({ text: SECRET, autonom: true }));
  assert.deepEqual(lipit(ev), [{ tip: 'decizie', model: 'opus', agent: 'x' }, { tip: 'pas', agent: 'x' }, { tip: 'text', bucata: bucati.join('') }, { tip: 'unealta', nume: 'Read', agent: 'x' }, { tip: 'text', bucata: 'după' }, { tip: 'gata', raspuns: 'Am primit: ' + SECRET }]);
  assert.deepEqual(w.apeluri.at(-1), { tip: 'mesaj', text: SECRET, autonom: true });
  const texte = ev.filter((e) => e.tip === 'text').length, cereri = w.jurnal.filter((j) => j.cine === 'pc').length - inainte;
  assert.ok(texte < 15, `40 de bucăți de text au plecat adunate (${texte})`); assert.ok(cereri < 15, `puține cereri de la PC (${cereri})`);
  assert.equal(w.maxPc, 1, 'o singură cerere în curs pe PC');
  const tot = JSON.stringify(w.jurnal); assert.ok(!tot.includes(SECRET) && !tot.includes('Am primit') && !tot.includes('decizie'), 'releul vede doar octeți criptați');
  w.nota = `${texte} evenimente de text pe telefon, ${cereri} cereri de la PC`;
});

test('acord: cererea vine pe telefon, răspunsul se întoarce la PC', async () => {
  const w = await pereche(); let raspunde;
  w.gest = async (c, emite) => {
    if (c.tip === 'acord') return void raspunde?.(c);
    emite({ tip: 'acord', id: 'acord-1', unealta: 'Bash', titlu: 'Șterge un fișier', motiv: '', detalii: 'del x' });
    const r = await new Promise((g) => { raspunde = g; }); emite({ tip: 'acord-inchis', id: r.id }); emite({ tip: 'gata', raspuns: r.da ? 'permis' : 'refuzat' });
  };
  for (const da of [true, false]) {
    const ev = await aduna(w.leg.mesaj({ text: 'șterge', autonom: false }), (e) => { if (e.tip === 'acord') return w.leg.acord(e.id, da); });
    assert.deepEqual(ev.map((e) => e.tip), ['acord', 'acord-inchis', 'gata']); assert.equal(ev.at(-1).raspuns, da ? 'permis' : 'refuzat');
    assert.ok(w.apeluri.some((c) => c.tip === 'acord' && c.id === 'acord-1' && c.da === da));
  }
});

test('conversația comună: comenzile trec curățate, cele necunoscute nu ajung la creier', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite(c.tip === 'trimite' ? { tip: 'primit', id: c.id } : { tip: c.tip, n: 7 });
  assert.equal((await w.leg.sesiune()).n, 7); assert.deepEqual(await w.leg.trimite({ id: 'id-000001', text: 'salut', autonom: 'da', conversatie: 'c1', rau: 1 }), { tip: 'primit', id: 'id-000001' });
  assert.deepEqual(w.apeluri.at(-1), { tip: 'trimite', id: 'id-000001', text: 'salut', conversatie: 'c1' });
  // Comenzi pe care aplicația nu le are, trimise de un telefon împerecheat: se termină fără să ajungă mai departe.
  const inainte = w.apeluri.length, s = w.telStare();
  for (const [i, tip] of ['constructor', '__proto__', 'adu', 'config'].entries()) await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 100 + i, { c: 'x' + i, cerere: { tip } })] }, s.tok);
  await pauza(1500); assert.equal(w.apeluri.length, inainte);
});

test('pagina Agenți: graful, detaliile și pornit/oprit trec prin releu doar cu câmpurile lor', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite(c.tip === 'agenti' ? { tip: 'agenti', main: {}, agenti: [{ id: 'vreme', nume: 'Vreme', val: 1, oprit: false }] } : c.tip === 'agent' ? { tip: 'agent', id: c.id, lucrari: [], memorie: 'notițe' } : { tip: 'agent-comutat', agent: c.id, oprit: !c.pornit });
  assert.equal((await w.leg.agenti()).agenti[0].id, 'vreme'); assert.deepEqual(w.apeluri.at(-1), { tip: 'agenti' });
  assert.equal((await w.leg.agent('vreme')).memorie, 'notițe'); assert.deepEqual(w.apeluri.at(-1), { tip: 'agent', id: 'vreme' });
  assert.deepEqual(await w.leg.comutaAgent('vreme', false), { tip: 'agent-comutat', agent: 'vreme', oprit: true }); assert.deepEqual(w.apeluri.at(-1), { tip: 'comutaAgent', id: 'vreme', pornit: false });
  // Câmpuri în plus sau de alt fel, puse de un telefon împerecheat: nu ajung la calculator.
  const s = w.telStare(), trimite = async (n, cerere) => w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 200 + n, { c: 'y' + n, cerere })] }, s.tok);
  await trimite(1, { tip: 'comutaAgent', id: 'vreme', pornit: 'da', personal: { x: 1 }, cale: 'C:\\x' }); await trimite(2, { tip: 'agent', id: { $ne: 1 }, memorie: true });
  await pana(() => w.apeluri.length >= 5, 5000, 'cererile brute'); assert.deepEqual(w.apeluri.slice(-2), [{ tip: 'comutaAgent', id: 'vreme' }, { tip: 'agent' }]);
});
test('pagina Raport: comenzile trec doar cu câmpurile lor; rezumatul telefonului vine în bucăți', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite(c.tip === 'raport' ? { tip: 'raport', raport: { id: c.id ?? 'ultimul' }, lista: [], nou: false } : { tip: 'primit' });
  assert.equal((await w.leg.raport('2026-12-13', true)).raport.id, '2026-12-13'); assert.deepEqual(w.apeluri.at(-1), { tip: 'raport', id: '2026-12-13', vazut: true });
  await w.leg.raportActiune('2026-12-13', 'npm'); assert.deepEqual(w.apeluri.at(-1), { tip: 'raportActiune', raport: '2026-12-13', id: 'npm' });
  await w.leg.telefonRaport({ id: 'g1', parte: 1, din: 2, date: 'xyz' }); assert.deepEqual(w.apeluri.at(-1), { tip: 'telefon-raport', id: 'g1', parte: 1, din: 2, date: 'xyz' });
  // Un telefon împerecheat nu poate strecura o cale, o comandă sau alt fel de câmp.
  const s = w.telStare(), trimite = async (n, cerere) => w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 200 + n, { c: 'z' + n, cerere })] }, s.tok);
  await trimite(1, { tip: 'raportActiune', raport: '2026-12-13', id: 'temp', cale: 'G:\\', fisiere: ['C:\\x'], laCos: false }); await trimite(2, { tip: 'telefon-raport', id: 7, parte: '0', din: 1, date: { a: 1 }, dosar: 'C:\\' }); await trimite(3, { tip: 'raportTelefon', date: '{}' });
  await pana(() => w.apeluri.length >= 5, 5000, 'cererile brute'); await pauza(600);
  assert.deepEqual(w.apeluri.slice(3), [{ tip: 'raportActiune', raport: '2026-12-13', id: 'temp' }, { tip: 'telefon-raport', din: 1 }]);
});
test('vocea și setările de pe telefon: trec doar cu câmpurile lor, sunetul vine în bucăți și se lipește la loc', async () => {
  const sunet = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251)), w = await pereche();
  w.gest = async (c, emite) => {
    if (c.tip === 'voce') { for (let i = 0; i < 3; i++) emite({ tip: 'voce', parte: i, din: 3, sunet: 'audio/mpeg', voce: 'en-GB-RyanNeural', motor: 'edge', limba: 'en', ms: 420, cache: false, date: sunet.subarray(i * 2000, (i + 1) * 2000).toString('base64') }); return; }
    emite(c.tip === 'setari' ? { tip: 'setari-pagina', setari: {} } : c.tip === 'vorbire' ? { tip: 'vorbire', corectii: [] } : c.tip === 'memorie' ? { tip: 'memorie', linii: [] } : { tip: 'primit', id: c.id });
  };
  const r = await w.leg.voce({ text: 'Good evening, sir.', limba: 'en', nume: 'en-GB-RyanNeural', cale: 'C:\\x' }); assert.deepEqual(Buffer.from(r.audio), sunet); assert.equal(r.tip, 'audio/mpeg'); assert.equal(r.voce, 'en-GB-RyanNeural'); assert.equal(r.ms, 420); assert.equal(r.cache, false);
  assert.deepEqual(w.apeluri.at(-1), { tip: 'voce', text: 'Good evening, sir.', limba: 'en', nume: 'en-GB-RyanNeural' });
  await w.leg.trimite({ id: 'id-rostit-1', text: 'salut', voce: '{"ms":900,"pauze":[]}' }); assert.deepEqual(w.apeluri.at(-1), { tip: 'trimite', id: 'id-rostit-1', text: 'salut', voce: '{"ms":900,"pauze":[]}' });
  await w.leg.setari({ voce: { en: 'bm_george' } }); assert.deepEqual(w.apeluri.at(-1), { tip: 'setari', pune: '{"voce":{"en":"bm_george"}}' }); await w.leg.setari(); assert.deepEqual(w.apeluri.at(-1), { tip: 'setari' });
  await w.leg.vorbire({ sterge: { corectie: 'figmar' } }); assert.deepEqual(w.apeluri.at(-1), { tip: 'vorbire', sterge: '{"corectie":"figmar"}' }); await w.leg.vorbire(); assert.deepEqual(w.apeluri.at(-1), { tip: 'vorbire' });
  // Un telefon împerecheat nu poate strecura obiecte sau alte câmpuri: setările vin doar ca text, verificat apoi pe calculator.
  const s = w.telStare(), inainte = w.apeluri.length; await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 300, { c: 'zv1', cerere: { tip: 'setari', pune: { local: { tts: 'http://rau' } }, cale: 'C:\\' } })] }, s.tok);
  await pana(() => w.apeluri.length > inainte, 5000, 'cererea brută'); assert.deepEqual(w.apeluri.at(-1), { tip: 'setari' });
});
test('urmărire: liniștea nu ține releul ocupat, iar un eveniment nou ajunge repede', async () => {
  const w = await pereche({ limite: { asteptare: 20 } }); let emit, gata;
  w.gest = (c, emite) => (c.tip === 'urmareste' ? new Promise((g) => { emit = emite; gata = g; }) : emite({ tip: 'stare', bun: 1 }));
  const primite = [], lucru = (async () => { for await (const l of w.leg.urmareste({ epoca: 'e', n: 3 })) primite.push([Date.now(), l]); })();
  await pana(() => emit, 5000, 'pornirea urmăririi'); assert.deepEqual(w.apeluri.at(-1), { tip: 'urmareste', epoca: 'e', de: 3 }); await pauza(6000);
  const cereri = () => w.jurnal.filter((j) => j.cine === 'pc').length, inainte = cereri(); await pauza(4000); assert.ok(cereri() - inainte <= 2, `cereri în liniște: ${cereri() - inainte}`);
  const t = Date.now(); emit({ tip: 'lot', lista: [{ n: 4 }] }); await pana(() => primite.length === 1, 5000, 'evenimentul'); const ms = primite[0][0] - t; assert.ok(ms < 1200, `întârziere ${ms} ms`);
  assert.deepEqual(await w.leg.stare(), { bun: 1 }); assert.equal(w.maxPc, 1); // o altă comandă merge în timpul urmăririi
  gata(); await lucru; w.nota = `${cereri() - inainte} cereri, eveniment în ${ms} ms`;
});

test('stop: oprește cererea în lucru', async () => {
  const w = await pereche(); let stop;
  w.gest = async (c, emite) => { if (c.tip === 'stop') return void stop?.(); emite({ tip: 'pas', agent: 'x' }); await new Promise((g) => { stop = g; }); emite({ tip: 'eroare', mesaj: 'M-am oprit.' }); };
  const ev = await aduna(w.leg.mesaj({ text: 'lucrează mult' }), (e) => { if (e.tip === 'pas') return w.leg.opreste(); });
  assert.deepEqual(ev, [{ tip: 'pas', agent: 'x' }, { tip: 'eroare', mesaj: 'M-am oprit.' }]);
});

test('mesaj modificat pe drum și mesaj reluat: PC-ul le respinge', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite({ tip: 'stare', ok: 1 });
  await w.leg.stare(); const plic = plicuriTel(w).at(-1), s = w.telStare(), n0 = w.apeluri.length;
  const o = C.dinB64(plic), stricat = Uint8Array.from(o); stricat[30] ^= 1;
  const mutat = Uint8Array.from(o); new DataView(mutat.buffer).setBigUint64(0, BigInt(Date.now() + 1000)); // același conținut, contor proaspăt
  for (const p of [C.b64(stricat), C.b64(mutat), plic, plic]) assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [p] }, s.tok)).cod, 200);
  await pauza(900); assert.equal(w.apeluri.length, n0, 'niciunul nu a ajuns la execuție');
  await w.leg.stare(); assert.equal(w.apeluri.length, n0 + 1, 'legătura merge mai departe');
  // și după repornirea PC-ului, plicul vechi rămâne respins: contorul e pe disc
  w.pc.opreste(); w.pornestePc(); await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [plicuriTel(w).at(-1)] }, s.tok);
  await pauza(900); assert.equal(w.apeluri.length, n0 + 1);
});

test('comandă veche respinsă; ora greșită a telefonului e spusă limpede', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite({ tip: c.tip === 'stare' ? 'stare' : 'gata', raspuns: 'x' });
  w.telefon({ acum: () => Date.now() - 6 * 60_000 });
  let ev = await aduna(w.leg.mesaj({ text: 'vechi' })); assert.equal(ev.length, 1); assert.match(ev[0].mesaj, /Ora telefonului diferă de ora calculatorului cu 6 min.*în urmă/);
  w.telefon({ acum: () => Date.now() + 6 * 60_000 });
  ev = await aduna(w.leg.mesaj({ text: 'din viitor' })); assert.equal(ev.length, 1); assert.match(ev[0].mesaj, /Ora telefonului diferă de ora calculatorului cu 6 min.*înainte/);
  const viitor = plicuriTel(w).at(-1); assert.equal(w.apeluri.length, 0, 'nimic executat');
  w.telefon(); ev = await aduna(w.leg.mesaj({ text: 'acum' })); assert.deepEqual(ev, [{ tip: 'gata', raspuns: 'x' }], 'cu ora potrivită merge din nou');
  // plicul „din viitor" nu poate fi păstrat și reluat când îi vine ora
  const s = w.telStare(); w.ceasPc = () => Date.now() + 6 * 60_000; await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [viitor] }, s.tok);
  await pauza(900); assert.equal(w.apeluri.length, 1);
});

test('comandă rămasă în coadă cât PC-ul era oprit nu se mai execută', async () => {
  const w = await pereche(), s = w.telStare(); w.pc.opreste();
  const plic = await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now(), { c: 'cerere-veche', cerere: { tip: 'mesaj', text: 'șterge tot', autonom: true } });
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [plic] }, s.tok)).cod, 200);
  w.ceasPc = () => Date.now() + 5 * 60_000 + 2000; w.pornestePc(); // PC-ul revine după mai mult de 5 minute
  await pana(() => w.fisier().telefoane[0].nP > 0, 5000, 'PC-ul a văzut plicul'); await pauza(300); assert.equal(w.apeluri.length, 0);
});

test('token greșit și cereri stricate', async () => {
  const w = await pereche(), s = w.telStare(), pc = w.fisier().telefoane[0];
  assert.deepEqual(await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, C.b64(C.aleator(32))), { cod: 403, r: { ok: false, eroare: 'refuzat' } });
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' })).cod, 403, 'fără token');
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'pc' }, s.tok)).cod, 403, 'tokenul telefonului nu ține loc de PC');
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, pc.tok)).cod, 403, 'nici invers');
  assert.equal((await w.brut({ a: 'schimb', canal: 'BBBBBBBBBBB', rol: 'tel' }, s.tok)).cod, 403, 'canal inexistent, același răspuns');
  assert.equal((await w.brut({ a: 'sterge', canal: s.canal }, C.b64(C.aleator(32)))).cod, 403);
  assert.equal((await w.brut({ a: 'lista', canal: s.canal }, s.tok)).cod, 400, 'nu există listare');
  assert.equal((await fetch(w.api)).status, 405);
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, s.tok)).cod, 200);
});

test('mesaj prea mare: refuzat de releu, spus de telefon, scurtat de PC', async () => {
  const w = await pereche(), s = w.telStare();
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: ['A'.repeat(349_529)] }, s.tok)).cod, 413);
  let ev = await aduna(w.leg.mesaj({ text: 'x'.repeat(300_000) })); assert.equal(ev.length, 1); assert.match(ev[0].mesaj, /prea lung/); assert.equal(w.apeluri.length, 0);
  w.gest = async (c, emite) => { emite({ tip: 'text', bucata: 'z'.repeat(150_000) }); emite({ tip: 'text', bucata: 'z'.repeat(150_000) }); emite({ tip: 'gata', raspuns: 'y'.repeat(400_000) }); };
  ev = await aduna(w.leg.mesaj({ text: 'mult' })); assert.equal(ev.at(-1).tip, 'gata'); assert.ok(ev.at(-1).raspuns.length < 60_000 && ev.at(-1).raspuns.startsWith('yyy'));
  assert.ok(w.jurnal.every((j) => !JSON.parse(j.corp).trimite?.some((p) => p.length > 349_528)));
});

test('PC oprit: telefonul află imediat, nimic nu rămâne în coadă; la repornire merge din nou', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite({ tip: 'stare', ok: 1 }); await w.leg.stare();
  w.pc.opreste(); w.telefon({ pcViu: php ? 2500 : 1200 }); await pauza(php ? 3800 : 1600);
  const t = Date.now(), n = w.apeluri.length, ev = await aduna(w.leg.mesaj({ text: 'ești acolo?' }));
  assert.equal(ev.length, 1); assert.match(ev[0].mesaj, /oprit/); assert.ok(Date.now() - t < 1500, 'fără așteptare'); await pauza(50); assert.equal(w.stari.at(-1), 'pc-oprit');
  await assert.rejects(w.leg.stare(), /oprit/);
  w.pornestePc(); await pana(() => w.pc.stare() === 'conectat', 5000, 'PC-ul revine'); await pauza(400);
  assert.equal(w.apeluri.length, n, 'cererea refuzată nu s-a executat la repornire');
  assert.deepEqual(await w.leg.stare(), { ok: 1 }); await pauza(50); assert.equal(w.stari.at(-1), 'conectat');
});

test('telefon șters de pe PC: oprit pe loc, telefonul primește „revocat"', async () => {
  const w = await pereche(), s = w.telStare(); let oprit = false;
  w.gest = async (c, emite, semnal) => { emite({ tip: 'pas', agent: 'x' }); await new Promise((g) => semnal.addEventListener('abort', g)); oprit = true; };
  const ev = await aduna(w.leg.mesaj({ text: 'lucrează' }), (e) => { if (e.tip === 'pas') return w.pc.sterge(w.imp.id); });
  assert.equal(ev.at(-1).tip, 'eroare'); assert.match(ev.at(-1).mesaj, /scos/); await pauza(50);
  assert.equal(w.stari.at(-1), 'revocat'); assert.ok(oprit, 'cererea în lucru a primit semnalul de oprire');
  assert.deepEqual(w.pc.dispozitive(), []); assert.deepEqual(w.fisier().telefoane, []); assert.deepEqual(w.fisier().deSters, []); assert.equal(w.pc.stare(), 'oprit');
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, s.tok)).cod, 403, 'canalul a dispărut de pe releu');
  const e2 = await aduna(w.leg.mesaj({ text: 'încă o dată' })); assert.equal(e2[0].tip, 'eroare'); assert.equal(w.apeluri.length, 1);
});

test('telefonul renunță (uita): PC-ul îl scoate din listă', async () => {
  const w = await pereche(); w.leg.inchide(); uita(); assert.equal(esteImperecheat(), false);
  await pana(() => w.pc.dispozitive().length === 0, 5000, 'PC-ul scoate telefonul');
});

test('rețeaua telefonului cade în timpul răspunsului: restul vine când revine', async () => {
  const w = await pereche(); let mergi;
  w.gest = async (c, emite) => { emite({ tip: 'text', bucata: 'unu' }); await new Promise((g) => { mergi = g; }); emite({ tip: 'text', bucata: ' doi' }); emite({ tip: 'unealta', nume: 'Read' }); emite({ tip: 'gata', raspuns: 'unu doi' }); };
  const ev = [], gata = aduna(w.leg.mesaj({ text: 'numără' }), (e) => { ev.push(e); });
  await pana(() => ev.length === 1, 5000, 'primul eveniment'); w.taieTel(); mergi();
  await pauza(2500); assert.equal(ev.length, 1, 'cât nu e rețea nu vine nimic'); assert.ok(w.stari.includes('fara-internet'));
  w.telTaiat = false; const tot = await gata;
  assert.deepEqual(lipit(tot), [{ tip: 'text', bucata: 'unu doi' }, { tip: 'unealta', nume: 'Read' }, { tip: 'gata', raspuns: 'unu doi' }]); await pauza(50); assert.equal(w.stari.at(-1), 'conectat');
});

test('rețeaua PC-ului cade și revine: reîncearcă singur, cu pauze', async () => {
  const w = await pereche(); w.gest = async (c, emite) => emite({ tip: 'stare', ok: 2 }); await w.leg.stare();
  w.pcTaiat = true; await pana(() => w.pc.stare() === 'fara-internet', 25_000, 'PC-ul observă pana');
  const n = w.jurnal.filter((j) => j.cine === 'pc').length; await pauza(2600);
  const incercari = w.jurnal.filter((j) => j.cine === 'pc').length - n; assert.ok(incercari >= 1 && incercari <= 3, `pauze crescătoare (${incercari} încercări în 2,6 s)`);
  const cerere = w.leg.stare(); w.pcTaiat = false;
  assert.deepEqual(await cerere, { ok: 2 }); assert.equal(w.pc.stare(), 'conectat'); assert.equal(w.maxPc, 1);
});

test('limita de încercări greșite pe IP', async () => {
  const w = await pereche({ limite: { incercari: 3 } }), s = w.telStare();
  for (let i = 0; i < 3; i++) assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, C.b64(C.aleator(32)))).cod, 403);
  assert.deepEqual(await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel' }, s.tok), { cod: 429, r: { ok: false, eroare: 'asteapta' } });
});

test('coadă maximă, număr maxim de canale și TTL-ul mesajelor', async () => {
  const w = await pereche({ limite: { coada: 3, canale: 1, ttl: 1 } }), s = w.telStare(), pc = w.fisier().telefoane[0]; w.pc.opreste();
  const p = () => C.b64(C.aleator(60));
  assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [p(), p(), p()] }, s.tok)).cod, 200);
  assert.deepEqual(await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [p()] }, s.tok), { cod: 507, r: { ok: false, eroare: 'coada-plina' } });
  await pauza(php ? 2400 : 1300);
  const r = await w.brut({ a: 'schimb', canal: s.canal, rol: 'pc', confirm: pc.idPrimit }, pc.tok); assert.equal(r.cod, 200); assert.deepEqual(r.r.mesaje, [], 'mesajele expirate nu se mai livrează');
  w.pornestePc(); await assert.rejects(w.pc.imperechere(), /plin/);
});

/* ---------- Aplicația Jarvis pentru Android: pașii ceruți de calculator, starea și rezumatul (android/INTEGRARE_PC.md §4.4) ---------- */
// Calculatorul e cel adevărat (telefon-pc.mjs), pagina e cea adevărată (android.mjs peste legatura-telefon.mjs); doar aplicația de pe telefon e un dublu.
async function cuAndroid({ asteptare = 8000, A } = {}) {
  const w = await pereche(), publicate = []; let emiteUrm = null, gataUrm = null;
  w.rezolvate = [];
  w.tel = creeazaTelefon({ publica: (l, e) => { publicate.push(e); emiteUrm?.({ tip: 'lot', lista: [{ n: publicate.length, ...e }] }); }, asteptare });
  w.gest = (c, emite) => {
    if (c.tip === 'urmareste') return new Promise((g) => { emiteUrm = emite; gataUrm = g; });
    if (c.tip === 'telefon-rezultat') { w.rezolvate.push(w.tel.primesteRezultat(c.id, c.date)); return emite({ tip: 'primit' }); }
    if (c.tip === 'telefon-stare') { w.tel.primesteStare(c.info); return emite({ tip: 'primit' }); }
    return emite({ tip: 'primit' });
  };
  w.facute = [];
  w.A = A ?? { cere: async (tip, date) => { if (tip === 'actiune') { w.facute.push(date); return { ok: true, ecran: { pachet: 'com.android.settings', aplicatie: 'Setări', elemente: [{ i: 0, t: 'Setări' }, { i: 1, t: 'Rețea și internet', apasa: true }] } }; } return tip === 'info' ? { versiune: '1.0.0', telefon: { model: 'Telefon de probă', baterie: 64 }, acces: { ecran: true, notificari: true, utilizare: false }, offline: false } : { raport: null, trimis: false }; } };
  w.android = leagaAndroid({ leg: w.leg, trimite() {}, A: w.A });
  w.urmarire = (async () => { for await (const l of w.leg.urmareste({ epoca: 'e', n: 0 })) for (const e of l.lista) w.android.aplica(e); })().catch(() => {});
  await pana(() => emiteUrm, 5000, 'pornirea urmăririi');
  w.lucrare = { id: 'L1', autonom: true, telefon: { permis: false }, semnal: new AbortController().signal, cereAcord: async () => ({ behavior: 'allow' }) };
  w.publicate = publicate; w.gataUrmarire = () => gataUrm?.();
  w.brutTel = async (n, cerere) => { const s = w.telStare(); return w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 500 + n, { c: 'a' + n, cerere })] }, s.tok); };
  return w;
}
test('R10: în aplicația Android cheile legăturii se mută din localStorage în seiful cu Keystore și nu mai stau în pagină', async () => {
  const w = await pereche(); const vechi = w.memorie.getItem('jarvis-legatura'); assert.ok(vechi);
  const seif = new Map(), cereri = [];
  const nativ = { versiune: 5, cere: async (tip, d) => { cereri.push([tip, d?.nume]); if (tip === 'seif-citeste') return { text: seif.get(d.nume) ?? null }; if (tip === 'seif-scrie') { seif.set(d.nume, d.text); return null; } if (tip === 'seif-sterge') { seif.delete(d.nume); return null; } throw new Error('?'); } };
  // Puntea veche (versiunea 4) sau browserul: nimic nu se schimbă.
  assert.equal(await pregatesteSeif({ versiune: 4, cere: nativ.cere }, w.memorie), 'local'); assert.equal(await pregatesteSeif(null, w.memorie), 'local'); assert.equal(cereri.length, 0);
  assert.equal(await pregatesteSeif(nativ, w.memorie), 'seif');
  assert.equal(w.memorie.getItem('jarvis-legatura'), null, 'localStorage nu mai ține cheile'); assert.equal(seif.get('legatura'), vechi, 'mutate întocmai în seif');
  assert.ok(esteImperecheat(), 'legătura merge mai departe din seif');
  // Legătura lucrează din seif: un schimb cu PC-ul scrie contoarele înapoi în seif, nu în pagină.
  w.gest = async (c, emite) => emite({ tip: 'stare', versiune: 't' });
  assert.deepEqual(await w.leg.stare(), { versiune: 't' });
  assert.equal(w.memorie.getItem('jarvis-legatura'), null);
  assert.ok(cereri.some(([t]) => t === 'seif-scrie'));
  // A doua pornire: seiful are deja legătura, localStorage e gol → se citește doar din seif.
  cereri.length = 0; assert.equal(await pregatesteSeif(nativ, w.memorie), 'seif'); assert.deepEqual(cereri, [['seif-citeste', 'legatura']]); assert.ok(esteImperecheat());
  uita(); await pauza(20); assert.ok(!seif.has('legatura'), '„Deconectează” golește și seiful'); assert.ok(!esteImperecheat());
  w.telefon();
});

test('aplicația Android: pasul cerut de Jarvis se execută pe telefon o singură dată și rezultatul se întoarce prin releu', async () => {
  const w = await cuAndroid();
  assert.equal((await w.tel.pas(w.lucrare, { actiune: 'ecran.citeste' })).cod, 'fara-telefon', 'până nu dă semn aplicația, niciun pas nu pleacă'); assert.equal(w.publicate.length, 0);
  await w.android.laConectare(); assert.equal(w.tel.eViu(), true); assert.deepEqual({ ...w.tel.stare(), la: 0 }, { versiune: '1.0.0', cod: null, model: 'Telefon de probă', android: '', baterie: 64, laIncarcat: false, offline: false, acces: { ecran: true, notificari: true, utilizare: false }, la: 0, viu: true });
  assert.equal(w.apeluri.at(-1).tip, 'telefon-stare'); assert.deepEqual(Object.keys(w.apeluri.at(-1)), ['tip', 'info']);
  const t0 = Date.now(), r = await w.tel.pas(w.lucrare, { actiune: 'setare.deschide', care: 'setari', strecurat: 'x' });
  assert.equal(r.ok, true); assert.equal(r.ecran.elemente[0].t, 'Setări'); assert.deepEqual(w.facute, [{ actiune: 'setare.deschide', care: 'setari' }], 'pe telefon ajung doar parametrii cunoscuți');
  const cerere = w.publicate.find((e) => e.tip === 'telefon'), rez = w.apeluri.find((c) => c.tip === 'telefon-rezultat');
  assert.deepEqual(Object.keys(rez), ['tip', 'id', 'date']); assert.equal(rez.id, cerere.id); assert.deepEqual(w.rezolvate, [true]); assert.deepEqual(w.publicate.at(-1), { tip: 'telefon-gata', id: cerere.id, lucrare: 'L1', ok: true });
  // Același rezultat a doua oară, un id necunoscut și câmpuri de alt fel: fără efect.
  await w.leg.telefonRezultat(cerere.id, '{"ok":false}'); await w.leg.telefonRezultat('necunoscut', '{"ok":true}'); assert.deepEqual(w.rezolvate, [true, false, false]);
  const inainte = w.apeluri.length; await w.brutTel(1, { tip: 'telefon-rezultat', id: 7, date: { ok: true }, lucrare: 'L1', cale: 'C:\\\\' }); await w.brutTel(2, { tip: 'telefon-stare', info: { versiune: '9' }, viu: true }); await w.brutTel(3, { tip: 'telefon-cere', cerere: { actiune: 'apel' } });
  await pana(() => w.apeluri.length >= inainte + 2, 5000, 'cererile brute'); await pauza(600);
  assert.deepEqual(w.apeluri.slice(inainte), [{ tip: 'telefon-rezultat' }, { tip: 'telefon-stare' }], 'lista albă aruncă id-ul număr, datele obiect și orice câmp în plus; comanda necunoscută nu trece'); assert.equal(w.rezolvate.at(-1), false, 'fără id valid nu se rezolvă nimic');
  assert.equal(w.tel.stare().versiune, '1.0.0', 'o stare fără text nu schimbă nimic'); w.nota = `pas dus-întors în ${Date.now() - t0} ms`; w.gataUrmarire();
});
test('aplicația Android: cererea expirată spune că telefonul nu a răspuns, iar rezultatul venit după aceea e ignorat', async () => {
  let porneste; const blocat = new Promise((g) => (porneste = g));
  const w = await cuAndroid({ asteptare: 1500, A: { cere: async (tip) => { if (tip === 'actiune') { await blocat; return { ok: true, tarziu: true }; } return tip === 'info' ? { versiune: '1.0.0' } : { raport: null }; } } });
  await w.android.laConectare();
  const r = await w.tel.pas(w.lucrare, { actiune: 'ecran.acasa' });
  assert.deepEqual(r, { ok: false, cod: 'fara-raspuns', mesaj: 'Telefonul nu a răspuns. Aplicația Jarvis trebuie să fie deschisă pe telefon.' }); assert.equal(w.publicate.at(-1).tip, 'telefon-gata'); assert.equal(w.publicate.at(-1).ok, false);
  porneste(); await pana(() => w.rezolvate.length === 1, 8000, 'rezultatul întârziat'); assert.deepEqual(w.rezolvate, [false]);
  // O cerere deja expirată la sosire nu se mai execută deloc pe telefon.
  let executate = 0; const a2 = leagaAndroid({ leg: w.leg, trimite() {}, A: { cere: async () => { executate++; return { ok: true }; } } });
  assert.equal(a2.aplica({ tip: 'telefon', id: 'veche', cerere: { actiune: 'apel', numar: '0700 000 000' }, expira: Date.now() - 1 }), true); await pauza(100); assert.equal(executate, 0); w.gataUrmarire();
});
test('aplicația Android: un telefon scos de pe calculator nu mai poate trimite rezultat, stare sau rezumat', async () => {
  const w = await cuAndroid(); await w.android.laConectare(); const inainte = w.apeluri.length, s = w.telStare();
  await w.pc.sterge(w.imp.id); await pana(() => w.stari.at(-1) === 'revocat', 8000, 'revocarea');
  await assert.rejects(w.leg.telefonRezultat('x', '{"ok":true}')); await assert.rejects(w.leg.telefonStare('{"versiune":"1"}')); await assert.rejects(w.leg.telefonRaport({ id: 'g', parte: 0, din: 1, date: '{}' }));
  // Nici cu cheile vechi, direct la releu.
  for (const [i, cerere] of [{ tip: 'telefon-rezultat', id: 'x', date: '{}' }, { tip: 'telefon-stare', info: '{}' }, { tip: 'telefon-raport', id: 'g', parte: 0, din: 1, date: '{}' }].entries())
    assert.equal((await w.brut({ a: 'schimb', canal: s.canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(s.kTP), s.canal, 'tp', Date.now() + 900 + i, { c: 'r' + i, cerere })] }, s.tok)).cod, 403);
  await pauza(500); assert.equal(w.apeluri.filter((c, i) => i >= inainte && c.tip.startsWith('telefon-')).length, 0);
});

/* ---------- S-E1 (QA): codul scurt cu angajament ---------- */
test('S-E1: codul scurt depinde de numerele aleatoare ale ambelor părți, nu doar de chei', async () => {
  const a = C.b64(C.aleator(32)), b = C.b64(C.aleator(32)), n1 = C.b64(C.aleator(32)), n2 = C.b64(C.aleator(32)), n3 = C.b64(C.aleator(32));
  const c = await C.codScurt(a, b, n1, n2); assert.match(c, /^\d{3} \d{3}$/);
  // Pe 50 de numere ale telefonului, codul nu rămâne același (deci nu se poate potrivi doar din chei).
  const coduri = new Set(); for (let i = 0; i < 50; i++) coduri.add(await C.codScurt(a, b, n1, C.b64(C.aleator(32)))); assert.ok(coduri.size > 40);
  assert.notEqual(await C.codScurt(a, b, n1, n3), c); assert.notEqual(await C.codScurt(a, b, n3, n2), c);
  assert.equal(await C.angajament(C.dinB64(n1)), await C.angajament(C.dinB64(n1))); assert.notEqual(await C.angajament(C.dinB64(n1)), await C.angajament(C.dinB64(n2)));
});
test('S-E1: un telefon fără angajament (sau un om-la-mijloc care îl scoate) nu ajunge la confirmare pe calculator', async () => {
  const w = await lume(), imp = await w.pc.imperechere('T'), { canal, secret } = C.citesteCod(imp.link), ki = await C.cheiImperechere(canal, secret);
  const ec = await C.perecheEcdh(), x = await w.brut({ a: 'imperecheaza', canal, tokTel: await C.token(C.aleator(32), 'token-tel'), cheie: await C.sigileaza(ki.sprePc, canal, 'ip', 0, { pub: ec.public, t: C.b64(C.aleator(32)), nume: 'Vechi' }) }, ki.token);
  assert.equal(x.cod, 200); await pauza(1500); assert.deepEqual(w.pc.deConfirmat(), [], 'fără angajament nu apare niciun cod de confirmat');
});
test('S-E1: dacă numărul arătat de calculator nu e cel promis în angajament, telefonul refuză legătura', async () => {
  const w = await lume(), imp = await w.pc.imperechere('T'), { canal, secret } = C.citesteCod(imp.link), ki = await C.cheiImperechere(canal, secret);
  // Releul (atacatorul) înlocuiește angajamentul calculatorului din răspunsul spre telefon cu unul al lui.
  w.telefon({ fetch: async (u, o) => {
    const r = await w.fetchTel(u, o), c = JSON.parse(o.body); if (c.a !== 'imperecheaza') return r;
    const j = await r.json(), d = (await C.desigileaza(ki.spreTel, canal, 'it', j.cheie)).date; j.cheie = await C.sigileaza(ki.spreTel, canal, 'it', 0, { ...d, c: await C.angajament(C.aleator(32)) });
    return new Response(JSON.stringify(j), { status: 200 });
  } });
  await assert.rejects(imperecheaza(imp.link), /nu se potrivește/); assert.equal(esteImperecheat(), false); await pauza(500); assert.deepEqual(w.pc.deConfirmat(), []);
});
test('S-E1: un număr al telefonului care nu se potrivește cu angajamentul lui strică legătura pe calculator', async () => {
  const w = await lume(), imp = await w.pc.imperechere('T'), { canal, secret } = C.citesteCod(imp.link), ki = await C.cheiImperechere(canal, secret);
  const ec = await C.perecheEcdh(), st = C.aleator(32), tok = await C.token(C.aleator(32), 'token-tel');
  const x = await w.brut({ a: 'imperecheaza', canal, tokTel: tok, cheie: await C.sigileaza(ki.sprePc, canal, 'ip', 0, { pub: ec.public, t: C.b64(st), nume: 'T', c: await C.angajament(C.aleator(32)) }) }, ki.token);
  const pc = (await C.desigileaza(ki.spreTel, canal, 'it', x.r.cheie)).date, k = await C.cheiSesiune(canal, secret, await C.secretComun(ec.privat, pc.pub), st);
  await pauza(800); await w.brut({ a: 'schimb', canal, rol: 'tel', trimite: [await C.sigileaza(await C.cheie(k.tp), canal, 'tp', 1, { c: 'dezvaluire', nt: C.b64(C.aleator(32)) })] }, tok);
  await pana(() => w.fisier().telefoane.length === 0, 5000, 'legătura să fie scoasă'); assert.deepEqual(w.pc.deConfirmat(), []);
});

/* ---------- Rularea ---------- */
console.log(php ? 'Releu testat: api.php, cu serverul PHP încorporat.' : 'PHP nu există pe acest PC: releul testat este DUBLUL din Node. api.php NU a fost executat.');
let picate = 0;
try {
  for (const [nume, f] of teste) {
    const t = Date.now();
    try { await Promise.race([f(), pauza(90_000).then(() => { throw new Error('a durat peste 90 s'); })]); console.log(`  ok    ${nume} (${Date.now() - t} ms)${lumi.at(-1)?.nota ? ' – ' + lumi.at(-1).nota : ''}`); }
    catch (e) { picate++; console.log(`  PICAT ${nume}\n        ${String(e?.stack ?? e).split('\n').slice(0, 6).join('\n        ')}`); }
    for (const w of lumi.splice(0)) { try { w.inchide(); } catch {} }
  }
} finally { await pauza(300); rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
console.log(`${teste.length - picate} din ${teste.length} teste trecute.`);
process.exit(picate ? 1 : 0);

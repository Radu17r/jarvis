// Rulează cu: node android/pentru-pc/test/test-telefon-pc.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACTIUNI, creeazaTelefon, curata, SCHEMA } from '../telefon-pc.mjs';

const dosar = mkdtempSync(join(tmpdir(), 'jarvis-telefon-'));
const publicate = []; let ora = 1_000_000;
const t = creeazaTelefon({ publica: (l, e) => publicate.push([l, e]), dosar, acum: () => ora, asteptare: 60 });

// doar acțiuni și parametri cunoscuți, cu tipul bun
assert.equal(curata({ actiune: 'sterge.tot' }), null); assert.equal(curata(null), null);
assert.deepEqual(curata({ actiune: 'ecran.apasa', i: 3, text: 5, altceva: 'x', __proto__: { y: 1 } }), { actiune: 'ecran.apasa', i: 3 });
assert.ok(SCHEMA.properties.actiune.enum.includes('ecran.tasta')); assert.equal(new Set(ACTIUNI).size, ACTIUNI.length);
assert.deepEqual(await t.cere('L1', { actiune: 'inventata' }), { ok: false, cod: 'necunoscut', mesaj: 'Acțiune necunoscută.' });
assert.equal(publicate.length, 0);

// cerere → eveniment → rezultat, o singură dată
const p = t.cere('L1', { actiune: 'ecran.citeste' });
const [lucrare, ev] = publicate.at(-1);
assert.equal(lucrare, 'L1'); assert.equal(ev.tip, 'telefon'); assert.deepEqual(ev.cerere, { actiune: 'ecran.citeste' }); assert.equal(ev.expira, ora + 60); assert.match(ev.id, /^[0-9a-f]{24}$/);
assert.equal(t.primesteRezultat('alt-id', '{"ok":true}'), false);
assert.equal(t.primesteRezultat(ev.id, '{"ok":true,"ecran":{"elemente":[]}}'), true);
assert.deepEqual(await p, { ok: true, ecran: { elemente: [] } });
assert.equal(t.primesteRezultat(ev.id, '{"ok":false}'), false, 'a doua oară nu mai are efect');
assert.deepEqual(publicate.at(-1), ['L1', { tip: 'telefon-gata', id: ev.id, ok: true }]);

// rezultat stricat și telefon care nu răspunde
const p2 = t.cere('L2', { actiune: 'lanterna', pornit: true }); t.primesteRezultat(publicate.at(-1)[1].id, 'nu e json');
assert.equal((await p2).cod, 'eroare');
const p3 = t.cere('L3', { actiune: 'ecran.acasa' }); const id3 = publicate.at(-1)[1].id;
assert.equal((await p3).cod, 'fara-raspuns'); assert.equal(t.primesteRezultat(id3, '{"ok":true}'), false, 'un rezultat întârziat se ignoră');

// starea telefonului
assert.equal(t.eViu(), false); assert.equal(t.primesteStare('x'), false);
assert.equal(t.primesteStare('{"versiune":"1.0.0","acces":{"ecran":true}}'), true); assert.equal(t.eViu(), true); assert.equal(t.stare().acces.ecran, true);
ora += 11 * 60_000; assert.equal(t.eViu(), false);

// raportul săptămânal, în bucăți
const raport = { v: 1, tip: 'verificare-telefon', generat: '2026-12-16T10:00:00.123Z', aplicatii: [{ nume: 'Șah', pachet: 'a.b' }], umplutura: 'x'.repeat(120_000) };
const text = JSON.stringify(raport), parti = [text.slice(0, 50_000), text.slice(50_000, 100_000), text.slice(100_000)];
assert.equal(t.primesteBucata({ id: 'r1', parte: 2, din: 3, date: parti[2] }), null);
assert.equal(t.primesteBucata({ id: 'r1', parte: 0, din: 3, date: parti[0] }), null);
const fisier = t.primesteBucata({ id: 'r1', parte: 1, din: 3, date: parti[1] });
assert.ok(fisier.endsWith('2026-12-16T100000.json')); assert.deepEqual(JSON.parse(readFileSync(fisier, 'utf8')), raport);
for (const rau of [{ id: 'r2', parte: 0, din: 41, date: 'x' }, { id: 'r2', parte: 3, din: 3, date: 'x' }, { id: '../x', parte: 0, din: 1, date: '{}' }, { id: 'r2', parte: 0, din: 1, date: 5 }, { id: 'r2', parte: 0.5, din: 1, date: '{}' }])
  assert.equal(t.primesteBucata(rau), null);
assert.equal(t.primesteBucata({ id: 'r3', parte: 0, din: 1, date: '{stricat' }), null);
assert.equal(t.primesteBucata({ id: 'r4', parte: 0, din: 1, date: '{"v":2,"tip":"verificare-telefon","generat":"x"}' }), null);
assert.equal(t.primesteBucata({ id: 'r5', parte: 0, din: 2, date: 'x'.repeat(1_500_000) }), null);
assert.equal(t.primesteBucata({ id: 'r5', parte: 1, din: 2, date: 'x'.repeat(600_000) }), null, 'peste 2 MB se aruncă');
for (let i = 0; i < 14; i++) t.primesteBucata({ id: 'z' + i, parte: 0, din: 1, date: JSON.stringify({ v: 1, tip: 'verificare-telefon', generat: `2027-01-${String(i + 1).padStart(2, '0')}T08:00:00Z` }) });
assert.equal(readdirSync(dosar).length, 12, 'se păstrează ultimele 12');

// unealta
const u = t.unealta(async (a) => ({ ok: true, primit: a.actiune }));
assert.equal(u.nume, 'telefon'); assert.equal(u.citeste, false); assert.equal(await u.ruleaza({ actiune: 'ecran.citeste' }), '{"ok":true,"primit":"ecran.citeste"}');
console.log('telefon-pc.mjs: toate testele au trecut');

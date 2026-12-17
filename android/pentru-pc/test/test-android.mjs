// Rulează cu: node android/pentru-pc/test/test-android.mjs
import assert from 'node:assert/strict';
import { leagaAndroid } from '../web/android.mjs';

assert.equal(leagaAndroid({ leg: {}, trimite() {}, A: null }), null, 'fără aplicație nu se leagă nimic');

const cereri = [], rezultate = [], parti = [], stari = [];
let raport = { raport: { generat: '2026-12-16T10:00:00Z', v: 1, tip: 'verificare-telefon', text: 'x'.repeat(250_000) }, trimis: false }, marcat = 0;
const A = { async cere(tip, date) {
  cereri.push([tip, date]);
  if (tip === 'actiune') { if (date.actiune === 'crapa') throw new Error('bum'); return { ok: true, ecou: date.actiune }; }
  if (tip === 'info') return { versiune: '1.0.0' };
  if (tip === 'raport') return raport;
  if (tip === 'raport-trimis') { marcat++; return null; }
} };
let cade = 1;
const leg = {
  async telefonRezultat(id, text) { if (id === 'b' && cade-- > 0) throw new Error('fără net'); rezultate.push([id, JSON.parse(text)]); },
  async telefonRaport(p) { parti.push(p); },
  async telefonStare(info) { stari.push(JSON.parse(info)); },
};
const trimise = [];
const a = leagaAndroid({ leg, trimite: (t) => trimise.push(t), A, acum: () => 1000 });
const gata = () => new Promise((r) => setTimeout(r, 1300));

assert.equal(a.aplica({ tip: 'text', bucata: 'x' }), false, 'alte evenimente trec mai departe');
assert.equal(a.aplica({ tip: 'telefon', id: 'a', cerere: { actiune: 'ecran.citeste' } }), true);
assert.equal(a.aplica({ tip: 'telefon', id: 'a', cerere: { actiune: 'ecran.citeste' } }), true, 'reluat');
assert.equal(a.aplica({ tip: 'telefon', id: 'vechi', cerere: { actiune: 'apel' }, expira: 999 }), true, 'expirat');
assert.equal(a.aplica({ tip: 'telefon', id: 'stricat' }), true);
a.aplica({ tip: 'telefon', id: 'b', cerere: { actiune: 'crapa' } });
await gata();
assert.deepEqual(cereri.filter((c) => c[0] === 'actiune').map((c) => c[1].actiune), ['ecran.citeste', 'crapa'], 'o singură execuție pe id; cele expirate nu se execută');
assert.deepEqual(rezultate[0], ['a', { ok: true, ecou: 'ecran.citeste' }]);
assert.equal(rezultate[1][0], 'b'); assert.equal(rezultate[1][1].ok, false); assert.equal(rezultate[1][1].cod, 'eroare', 'rezultatul pleacă și după o reîncercare');

await a.laConectare();
assert.deepEqual(stari, [{ versiune: '1.0.0' }]);
assert.equal(parti.length, 6); assert.deepEqual(parti.map((p) => p.parte), [0, 1, 2, 3, 4, 5]); assert.ok(parti.every((p) => p.din === 6 && p.date.length <= 50_000));
assert.deepEqual(JSON.parse(parti.map((p) => p.date).join('')), raport.raport, 'bucățile lipite dau raportul întreg');
assert.equal(marcat, 1);
raport = { raport: raport.raport, trimis: true }; await a.laConectare(); assert.equal(parti.length, 6, 'un raport trimis nu mai pleacă o dată');

globalThis.JarvisPagina.trimite('din coadă'); assert.deepEqual(trimise, ['din coadă']);
console.log('android.mjs: toate testele au trecut');

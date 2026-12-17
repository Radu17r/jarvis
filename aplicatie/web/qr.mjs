// Cod QR desenat local, ca linkul de împerechere să nu treacă pe la niciun serviciu străin. Doar octeți, corecție M, versiunile 1-10.
import { t as T } from './i18n.mjs';

const BLOCURI = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALINIERE = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const inmulteste = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11d); r ^= ((b >>> i) & 1) * a; } return r; };
function corectie(date, n) {
  const g = new Uint8Array(n); g[n - 1] = 1;
  for (let i = 0, rad = 1; i < n; i++, rad = inmulteste(rad, 2)) for (let j = 0; j < n; j++) { g[j] = inmulteste(g[j], rad); if (j + 1 < n) g[j] ^= g[j + 1]; }
  const r = new Array(n).fill(0);
  for (const b of date) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => (r[i] ^= inmulteste(c, f))); }
  return r;
}
const MASTI = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2, (x, y) => (x * y) % 2 + (x * y) % 3, (x, y) => ((x * y) % 2 + (x * y) % 3) % 2, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2];

/** Întoarce matricea de module (true = negru). */
export function qr(text) {
  const oct = new TextEncoder().encode(text); let v = 1;
  const incape = (k) => BLOCURI[k].slice(1).reduce((s, [n, d]) => s + n * d, 0);
  while (v <= 10 && oct.length + (v < 10 ? 2 : 3) > incape(v)) v++;
  if (v > 10) throw new Error(T('qr.lung'));
  const biti = [], pune = (val, n) => { for (let i = n - 1; i >= 0; i--) biti.push((val >>> i) & 1); };
  pune(4, 4); pune(oct.length, v < 10 ? 8 : 16); oct.forEach((b) => pune(b, 8));
  const cap = incape(v) * 8; pune(0, Math.min(4, cap - biti.length)); while (biti.length % 8) biti.push(0);
  for (let u = 0xec; biti.length < cap; u ^= 0xec ^ 0x11) pune(u, 8);
  const date = Array.from({ length: cap / 8 }, (_, i) => parseInt(biti.slice(i * 8, i * 8 + 8).join(''), 2));

  const [ecc, ...grupe] = BLOCURI[v], blocuri = []; let k = 0;
  for (const [n, d] of grupe) for (let i = 0; i < n; i++) { const b = date.slice(k, k += d); blocuri.push([b, corectie(b, ecc)]); }
  const final = [], lung = Math.max(...blocuri.map(([b]) => b.length));
  for (let i = 0; i < lung; i++) for (const [b] of blocuri) if (i < b.length) final.push(b[i]);
  for (let i = 0; i < ecc; i++) for (const [, e] of blocuri) final.push(e[i]);

  const N = 17 + 4 * v, m = Array.from({ length: N }, () => new Array(N).fill(false)), fix = m.map((r) => r.slice());
  const f = (x, y, n) => { if (x >= 0 && y >= 0 && x < N && y < N) { m[y][x] = !!n; fix[y][x] = true; } };
  for (let i = 0; i < N; i++) { f(6, i, i % 2 === 0); f(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); f(cx + dx, cy + dy, d !== 2 && d !== 4); }
  const al = ALINIERE[v], ult = al.length - 1;
  al.forEach((x, i) => al.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === ult) || (i === ult && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) f(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (masca) => {
    let r = masca; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((masca << 10) | r) ^ 0x5412, bit = (i) => (b >>> i) & 1;
    for (let i = 0; i <= 5; i++) f(8, i, bit(i)); f(8, 7, bit(6)); f(8, 8, bit(7)); f(7, 8, bit(8)); for (let i = 9; i < 15; i++) f(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) f(N - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) f(8, N - 15 + i, bit(i)); f(8, N - 8, 1);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = N - 11 + i % 3, c = i / 3 | 0; f(a, c, (b >>> i) & 1); f(c, a, (b >>> i) & 1); } }

  let i = 0;
  for (let dr = N - 1; dr >= 1; dr -= 2) { if (dr === 6) dr = 5; for (let q = 0; q < N; q++) for (let j = 0; j < 2; j++) { const x = dr - j, y = ((dr + 1) & 2) === 0 ? N - 1 - q : q; if (!fix[y][x] && i < final.length * 8) { m[y][x] = !!((final[i >>> 3] >>> (7 - (i & 7))) & 1); i++; } } }

  const aplica = (k2) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!fix[y][x] && MASTI[k2](x, y) === 0) m[y][x] = !m[y][x]; };
  const pedeapsa = () => {
    let s = 0, negre = 0;
    for (const rand of [...m, ...m.map((_, x) => m.map((r) => r[x]))]) { let c = 1; for (let x = 1; x <= N; x++) { if (x < N && rand[x] === rand[x - 1]) c++; else { if (c >= 5) s += c - 2; c = 1; } } const t = rand.map((b) => (b ? 1 : 0)).join(''); s += 40 * (t.split(/(?=10111010000)/).length - 1 + t.split(/(?=00001011101)/).length - 1); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (m[y][x]) negre++; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) s += 3; }
    return s + 10 * Math.floor(Math.abs(negre * 20 - N * N * 10) / (N * N));
  };
  let bun = 0, min = Infinity; for (let k2 = 0; k2 < 8; k2++) { aplica(k2); format(k2); const s = pedeapsa(); if (s < min) { min = s; bun = k2; } aplica(k2); }
  aplica(bun); format(bun); return m;
}
export function deseneaza(canvas, text) {
  const m = qr(text), n = m.length + 8, p = Math.max(4, Math.floor(660 / n)); canvas.width = canvas.height = n * p; const c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, n * p, n * p); c.fillStyle = '#000'; m.forEach((r, y) => r.forEach((b, x) => b && c.fillRect((x + 4) * p, (y + 4) * p, p, p)));
}

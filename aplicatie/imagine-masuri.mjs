// Măsurători pe imagini în tonuri de gri, fără nicio bibliotecă: claritatea (varianța laplacianului), expunerea, amprenta (dHash),
// mișcarea dintre două cadre (pentru tremurat) și citirea datelor din fișier (EXIF: data, orientarea; JPEG-ul ascuns într-un RAW).
// Folosite de trierea foto (triere-foto.mjs) și de analiza de material din tura de noapte (analiza-material.mjs). Doar citesc.

/** Un PGM binar (P5, 8 biți), cum îl dă ffmpeg: { w, h, gri } sau null. Acceptă și mai multe imagini lipite: o ia pe prima și spune unde se termină. */
export function pgm(buf, start = 0) {
  if (!buf || buf.length < start + 8 || buf[start] !== 0x50 || buf[start + 1] !== 0x35) return null;
  let i = start + 2; const campuri = [];
  while (campuri.length < 3 && i < buf.length) {
    while (i < buf.length && /\s/.test(String.fromCharCode(buf[i]))) i++;
    if (buf[i] === 0x23) { while (i < buf.length && buf[i] !== 0x0a) i++; continue; } // comentariu
    let s = ''; while (i < buf.length && /\d/.test(String.fromCharCode(buf[i]))) s += String.fromCharCode(buf[i++]);
    if (!s) return null; campuri.push(Number(s));
  }
  i++; // un singur spațiu după maxval
  const [w, h, max] = campuri; if (!w || !h || max !== 255 || buf.length < i + w * h) return null;
  return { w, h, gri: buf.subarray(i, i + w * h), sfarsit: i + w * h };
}

/**
 * Claritatea: varianța laplacianului (4 vecini), pe toată imaginea și pe bucăți. Fotografiile cu fundal neclar intenționat au varianța mică pe ansamblu,
 * dar mare pe subiect: de aceea contează `varf`, media celor mai clare 10% din bucăți.
 */
export function claritate(gri, w, h, { bucati = 8 } = {}) {
  const bw = Math.max(8, Math.floor(w / bucati)), bh = Math.max(8, Math.floor(h / bucati)), nx = Math.max(1, Math.floor((w - 2) / bw)), ny = Math.max(1, Math.floor((h - 2) / bh));
  const s = new Float64Array(nx * ny), s2 = new Float64Array(nx * ny), n = new Uint32Array(nx * ny);
  let S = 0, S2 = 0, N = 0;
  for (let y = 1; y < h - 1; y++) {
    const r = y * w, by = Math.min(ny - 1, Math.floor((y - 1) / bh));
    for (let x = 1; x < w - 1; x++) {
      const i = r + x, l = gri[i - 1] + gri[i + 1] + gri[i - w] + gri[i + w] - 4 * gri[i];
      S += l; S2 += l * l; N++;
      const b = by * nx + Math.min(nx - 1, Math.floor((x - 1) / bw)); s[b] += l; s2[b] += l * l; n[b]++;
    }
  }
  const v = (a, a2, k) => (k ? a2 / k - (a / k) ** 2 : 0);
  const pe = Array.from(n, (k, b) => v(s[b], s2[b], k)).sort((a, b) => b - a), top = pe.slice(0, Math.max(1, Math.round(pe.length / 10)));
  return { global: Math.round(v(S, S2, N) * 10) / 10, varf: Math.round((top.reduce((a, b) => a + b, 0) / top.length) * 10) / 10 };
}

/** Expunerea: media luminozității (0–255) și ce parte din pixeli e arsă (≥ 250) sau înecată în negru (≤ 5). */
export function expunere(gri) {
  let s = 0, arse = 0, negre = 0; const n = gri.length || 1;
  for (let i = 0; i < gri.length; i++) { const v = gri[i]; s += v; if (v >= 250) arse++; else if (v <= 5) negre++; }
  return { medie: Math.round(s / n), arse: Math.round((arse / n) * 1000) / 1000, negre: Math.round((negre / n) * 1000) / 1000 };
}
/** Ce spune expunerea, în cuvinte: 'supra', 'sub' sau null. */
export function verdictExpunere(e) {
  if (!e) return null;
  if (e.arse > 0.12 || e.medie > 215) return 'supra';
  if (e.medie < 40 || e.negre > 0.45) return 'sub';
  return null;
}

/** Media pe zone: imaginea micșorată la l × i (fiecare punct = media zonei lui). */
export function micsoreaza(gri, w, h, l, i) {
  const r = new Float64Array(l * i);
  for (let y = 0; y < i; y++) for (let x = 0; x < l; x++) {
    const x0 = Math.floor((x * w) / l), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / l)), y0 = Math.floor((y * h) / i), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / i));
    let s = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) s += gri[yy * w + xx];
    r[y * l + x] = s / ((x1 - x0) * (y1 - y0));
  }
  return r;
}
/** Amprenta dHash pe 64 de biți, ca text hex de 16 caractere: aceeași scenă dă amprente apropiate, chiar la altă mărime sau compresie. */
export function amprenta(gri, w, h) {
  const m = micsoreaza(gri, w, h, 9, 8); let b = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) b = (b << 1n) | (m[y * 9 + x] > m[y * 9 + x + 1] ? 1n : 0n);
  return b.toString(16).padStart(16, '0');
}
/** Câți biți diferă între două amprente (0 = identice, 64 = opuse). */
export function distanta(a, b) {
  let x = BigInt('0x' + a) ^ BigInt('0x' + b), n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n;
}

/**
 * Mișcarea întregului cadru între două imagini mici (aceeași mărime): deplasarea (dx, dy) care le potrivește cel mai bine, căutată în ±`raza` pixeli,
 * plus cât de diferite rămân după potrivire (0–255). Pentru tremurat și pentru schimbarea de cadru.
 */
export function miscare(a, b, w, h, { raza = 6, pas = 1 } = {}) {
  const m = raza + 1, err = (dx, dy) => {
    let s = 0, n = 0;
    for (let y = m; y < h - m; y += pas) { const ra = y * w, rb = (y + dy) * w; for (let x = m; x < w - m; x += pas) { s += Math.abs(a[ra + x] - b[rb + x + dx]); n++; } }
    return n ? s / n : Infinity;
  };
  // O deplasare se ia în seamă doar dacă potrivește vizibil mai bine decât una mai mică: modelele care se repetă și obiectele care se mișcă singure
  // nu trebuie să pară mișcare de cameră.
  let best = { dx: 0, dy: 0, eroare: err(0, 0) };
  const ordine = []; for (let dy = -raza; dy <= raza; dy++) for (let dx = -raza; dx <= raza; dx++) if (dx || dy) ordine.push([dx, dy]);
  ordine.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  for (const [dx, dy] of ordine) { const e = err(dx, dy); if (e < best.eroare * 0.85 - 0.2) best = { dx, dy, eroare: e }; }
  return { dx: best.dx, dy: best.dy, eroare: Math.round(best.eroare * 10) / 10 };
}
/** Diferența de histogramă între două cadre (0–1): mare la o tăietură, mică într-un cadru continuu. */
export function diferentaHistograma(a, b) {
  const ha = new Float64Array(32), hb = new Float64Array(32);
  for (let i = 0; i < a.length; i++) ha[a[i] >> 3]++; for (let i = 0; i < b.length; i++) hb[b[i] >> 3]++;
  let d = 0; for (let k = 0; k < 32; k++) d += Math.abs(ha[k] / (a.length || 1) - hb[k] / (b.length || 1));
  return Math.round((d / 2) * 1000) / 1000;
}

/* ---------- Din fișier: JPEG-ul ascuns într-un RAW și datele EXIF ---------- */

/** Cel mai mare JPEG întreg din interiorul unui fișier (previzualizarea pe care orice RAW o poartă). Null dacă nu are. */
export function jpegIncorporat(buf, { minim = 20_000 } = {}) {
  let best = null;
  for (let i = 0; i < buf.length - 3; i++) {
    if (buf[i] !== 0xff || buf[i + 1] !== 0xd8 || buf[i + 2] !== 0xff) continue;
    const sf = sfarsitJpeg(buf, i); if (sf > 0 && sf - i >= minim && (!best || sf - i > best[1] - best[0])) best = [i, sf];
    if (sf > 0) i = sf - 1;
  }
  return best ? buf.subarray(best[0], best[1]) : null;
}
// Sfârșitul unui JPEG pornit la `i`: segmentele până la SOS, apoi datele comprimate până la EOI (FFD9 nefiind precedat de umplutura FF00).
function sfarsitJpeg(buf, i) {
  let p = i + 2;
  while (p + 4 <= buf.length) {
    if (buf[p] !== 0xff) return -1;
    const m = buf[p + 1]; if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { p += 2; continue; }
    if (m === 0xff) { p++; continue; }
    const L = buf.readUInt16BE(p + 2); if (L < 2) return -1;
    if (m === 0xda) { // începutul datelor
      p += 2 + L;
      for (; p + 1 < buf.length; p++) if (buf[p] === 0xff && buf[p + 1] === 0xd9) return p + 2;
      return -1;
    }
    p += 2 + L;
  }
  return -1;
}

/**
 * Datele EXIF de care e nevoie: ora fotografiei (ms, ora locală a camerei luată ca UTC: contează doar diferențele), orientarea (1–8) și aparatul.
 * Merge pe JPEG (segmentul APP1) și pe RAW-urile făcute pe TIFF (CR2, NEF, ARW, DNG, ORF, RW2, PEF). Fără EXIF: {}.
 */
export function exif(buf) {
  try {
    let t = null;
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let p = 2;
      while (p + 4 < buf.length && buf[p] === 0xff) { const m = buf[p + 1], L = buf.readUInt16BE(p + 2); if (m === 0xe1 && buf.toString('latin1', p + 4, p + 10) === 'Exif\0\0') { t = p + 10; break; } if (m === 0xda) break; p += 2 + L; }
    } else if ((buf[0] === 0x49 && buf[1] === 0x49) || (buf[0] === 0x4d && buf[1] === 0x4d)) t = 0;
    if (t === null) return {};
    const le = buf[t] === 0x49, u16 = (o) => (le ? buf.readUInt16LE(t + o) : buf.readUInt16BE(t + o)), u32 = (o) => (le ? buf.readUInt32LE(t + o) : buf.readUInt32BE(t + o));
    const r = {}, sir = (o, n) => buf.toString('latin1', t + o, t + o + n).replace(/\0.*$/s, '').trim();
    const citesteIfd = (o, f) => { if (!o || t + o + 2 > buf.length) return; const n = u16(o); for (let k = 0; k < Math.min(n, 400); k++) { const e = o + 2 + k * 12; if (t + e + 12 > buf.length) break; f(u16(e), u16(e + 2), u32(e + 4), e + 8); } };
    let exifIfd = 0;
    citesteIfd(u32(4), (tag, tip, n, v) => {
      if (tag === 0x0112) r.orientare = u16(v);
      else if (tag === 0x8769) exifIfd = u32(v);
      else if (tag === 0x0110 && tip === 2) r.aparat = sir(n > 4 ? u32(v) : v, Math.min(n, 64));
      else if (tag === 0x0132 && tip === 2 && !r._data) r._data = sir(u32(v), 19);
    });
    citesteIfd(exifIfd, (tag, tip, n, v) => { if (tag === 0x9003 && tip === 2) r._data = sir(u32(v), 19); });
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(r._data ?? ''); delete r._data;
    if (m) r.data = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return r;
  } catch { return {}; }
}
/** Filtrul ffmpeg care întoarce imaginea după orientarea EXIF (ffmpeg nu o aplică singur la poze). */
export const filtruOrientare = (o) => ({ 2: 'hflip', 3: 'hflip,vflip', 4: 'vflip', 5: 'transpose=0', 6: 'transpose=1', 7: 'transpose=3', 8: 'transpose=2' })[o] ?? '';

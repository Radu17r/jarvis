// Sfera lui Jarvis și firul către agentul care lucrează. Doar desen: nu știe nimic despre conversație.
const $ = (s) => document.querySelector(s), cv = $('#scena'), loc = $('#loc'), c = cv.getContext('2d'), linistit = matchMedia('(prefers-reduced-motion: reduce)').matches;
let W, H, N, R = 0, CX = 0, CY = 0, tinta = [0, 0, 0];
/** Ce urmează sfera: starea, puterea microfonului și pulsul vocii. */
// `inel`: o stare care trece peste cea de bază, pusă de inel.mjs: 'acord' (așteaptă acordul), 'eroare' (câteva secunde), 'offline' sau ''.
export const scena = { st: 'repaus', mic: 0, puls: 0, loc: null, luminos: false, inel: '' }; // `loc`: alt element după care se așază sfera (mijlocul paginii Agenți)
const P = [];
// Locul sferei îl dă pagina (#loc): raza se ia după el, cu tot cu inele, deci nu mai ajunge peste panouri sau peste text.
function asaza() {
  const b = (scena.loc ?? loc).getBoundingClientRect(); tinta = [b.left + b.width / 2, b.top + b.height / 2, Math.max(20, Math.min(b.width, b.height) / 2 / 1.78)];
  if (!R) [CX, CY, R] = tinta;
}
function masoara() {
  const d = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; // mărimea pânzei, nu a ferestrei: pe unele ecrane cele două diferă
  cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
  asaza(); [CX, CY, R] = tinta; N = R < 95 ? 800 : 1500; P.length = 0;
  for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), f = i * 2.399963; P.push([Math.cos(f) * r, y, Math.sin(f) * r]); }
}
addEventListener('resize', masoara); masoara(); setInterval(() => (cv.clientWidth && (cv.clientWidth !== W || cv.clientHeight !== H) ? masoara() : asaza()), 250); // și când pânza își schimbă mărimea fără ca fereastra să anunțe

// Fiecare stare: culoarea (o variabilă a temei din stil.css), viteza de rotire, cât se deformează sfera, cât de aprinsă e. Toate rămân în familia portocalie, în afară de „te ascult” (albastrul tău).
const TINTE = { repaus: ['--sf-repaus', .16, .05, .72], ascult: ['--sf-ascult', .25, .12, .75], gandesc: ['--sf-gandesc', 1.5, .1, .85], vorbesc: ['--sf-vorbesc', .4, .16, 1], acord: ['--sf-acord', .1, .06, .95], eroare: ['--sf-eroare', 0, .03, .8], offline: ['--sf-offline', .05, .02, .42] };
// Culorile nu stau aici: se citesc din temă la pornire și la fiecare schimbare de temă. Pe fond deschis lumina adunată nu se vede, deci tema luminoasă le dă mai închise, desenate ca cerneala.
const PALETA = {}, FIR = { linie: '', punct: '' }; let temaCitita = null;
function citesteCulorile() {
  const stil = getComputedStyle(document.documentElement), v = (n) => stil.getPropertyValue(n).trim();
  const dinHex = (n) => { const m = v(n).match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); return m ? m.slice(1).map((x) => parseInt(x, 16)) : null; };
  for (const [st, [nume]] of Object.entries(TINTE)) PALETA[st] = dinHex(nume) ?? dinHex('--jarvis') ?? PALETA[st] ?? Array(3).fill(128);
  FIR.linie = v('--sf-fir') || v('--jarvis'); FIR.punct = v('--sf-punct') || v('--jarvis'); temaCitita = scena.luminos;
}
citesteCulorile();
let cul = [...PALETA.repaus], viteza = .16, amp = .05, lum = .5, unghi = 0, ultim = performance.now(), undaVal = 0;
const raza = new Float32Array(96);

function inel(r, a0, a1, gros, al) { c.beginPath(); c.arc(CX, CY, r, a0, a1); c.lineWidth = gros; c.strokeStyle = `rgba(${cul.map(Math.round)},${al})`; c.stroke(); }

// Inelele din jurul sferei spun starea dintr-o privire: cum se mișcă, nu doar ce culoare au. Cu „mișcare redusă” din sistem rămân nemișcate.
function inele(st, t) {
  const a = unghi * 1.3, b = -unghi * .9, tare = .25 + lum * .45;
  if (st === 'acord') { // un cerc întreg care respiră încet și patru semne: așteaptă un răspuns de la tine
    inel(R * 1.62, 0, Math.PI * 2, 2.5, linistit ? .75 : .3 + .45 * (.5 + .5 * Math.sin(t * 4.4)));
    for (let i = 0; i < 4; i++) { const u = i * Math.PI / 2 - Math.PI / 4; inel(R * 1.78, u - .07, u + .07, 3, .85); }
    return inel(R * 1.72, b, b + 2.7, 1, .3);
  }
  if (st === 'eroare') { for (let i = 0; i < 4; i++) inel(R * 1.62, i * Math.PI / 2 + .35, i * Math.PI / 2 + 1.05, 2.5, .8); return; } // bucăți oprite pe loc
  if (st === 'offline') { c.setLineDash([3, 8]); inel(R * 1.62, a, a + Math.PI * 2, 1.5, .45); c.setLineDash([]); return inel(R * 1.72, b, b + 2.7, 1, .18); } // linie întreruptă, aproape stinsă
  inel(R * 1.62, a, a + 1.9, 2.5, tare); inel(R * 1.62, a + 3.2, a + 4.1, 2.5, tare);
  inel(R * 1.72, b, b + 2.7, 1, .4); inel(R * 1.72, b + 3.5, b + 5.6, 1, .25);
  if (st === 'gandesc' && !linistit) for (let i = 0; i < 8; i++) { const u = t * 3.1 - i * .07; inel(R * 1.62, u - .07, u, 3, .9 * (1 - i / 8)); } // o cometă care aleargă pe inel
}

function cadru(acum) {
  if (scena.loc) asaza(); // pe pagina Agenți mijlocul se mută odată cu graful
  const rar = acum - ultim > 400, dt = Math.min((acum - ultim) / 1000, .05); ultim = acum; // `rar`: fereastra e în fundal și primește cadre rar
  const st = TINTE[scena.inel] ? scena.inel : scena.st, [, tv, ta, tl] = TINTE[st] ?? TINTE.repaus, zi = scena.luminos, tc = (temaCitita !== zi && citesteCulorile(), PALETA[st] ?? PALETA.repaus), k = 1 - Math.exp(-dt * 5), t = acum / 1000;
  if (rar) [CX, CY, R] = tinta; else { CX += (tinta[0] - CX) * k; CY += (tinta[1] - CY) * k; R += (tinta[2] - R) * k; }
  for (let i = 0; i < 3; i++) cul[i] += (tc[i] - cul[i]) * k;
  scena.puls *= Math.exp(-dt * 6);
  const energie = st === 'ascult' ? scena.mic : st === 'vorbesc' ? .25 + scena.puls * .75 : 0;
  undaVal += (energie - undaVal) * (1 - Math.exp(-dt * 14));
  viteza += (tv - viteza) * k; amp += (ta + undaVal * .22 - amp) * k * 2; lum += (tl - lum) * k;
  unghi += dt * viteza * (linistit ? .15 : 1);
  c.clearRect(0, 0, W, H); c.globalCompositeOperation = zi ? 'source-over' : 'lighter';

  const g = c.createRadialGradient(CX, CY, 0, CX, CY, R * 2.3);
  g.addColorStop(0, `rgba(${cul.map(Math.round)},${(.2 * lum + undaVal * .16) * (zi ? .6 : 1)})`); g.addColorStop(1, `rgba(${cul.map(Math.round)},0)`);
  c.fillStyle = g; c.fillRect(CX - R * 2.4, CY - R * 2.4, R * 4.8, R * 4.8);

  // Sfera: puncte deformate de voce, legate în spirală.
  const ca = Math.cos(unghi), sa = Math.sin(unghi), cb = Math.cos(.42), sb = Math.sin(.42), E = [];
  for (let i = 0; i < N; i++) {
    const [x, y, z] = P[i];
    const d = 1 + amp * (Math.sin(x * 4.1 + t * 1.7) + Math.sin(y * 5.3 - t * 2.1) + Math.sin(z * 4.7 + t * 1.3)) * .6;
    const x1 = (x * ca + z * sa) * d, z1 = (z * ca - x * sa) * d, y1 = y * d * cb - z1 * sb, z2 = y * d * sb + z1 * cb, p = 1 + z2 * .18;
    E.push([CX + x1 * R * p, CY + y1 * R * p, z2]);
  }
  const rgb = cul.map(Math.round).join(), tare = zi ? 1.8 : 1; // cerneala are nevoie de mai multă acoperire decât lumina
  c.lineWidth = .7; c.strokeStyle = `rgba(${rgb},${(.13 * lum + undaVal * .12) * tare})`; c.beginPath();
  for (let i = 0; i + 34 < N; i += 2) { const a = E[i], b = E[i + 34]; if (a[2] + b[2] < -.5) continue; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
  c.stroke();
  for (const [x, y, z] of E) { const s = 1 + (z + 1) * .62; c.fillStyle = `rgba(${rgb},${Math.min(1, (.16 + (z + 1) * .36) * (.45 + lum * .55) * tare)})`; c.fillRect(x - s / 2, y - s / 2, s, s); }

  // Miezul: aceeași sferă, mai mică și mai aprinsă, rotită invers.
  const pulsMiez = .34 + undaVal * .16 + Math.sin(t * 1.4) * .012;
  for (let i = 0; i < N; i += 3) {
    const [x, y, z] = P[i], x1 = x * ca - z * sa, z1 = z * ca + x * sa; c.fillStyle = `rgba(${rgb},${Math.min(1, (.12 + (z1 + 1) * .3) * (.5 + lum * .6) * tare)})`;
    c.fillRect(CX + x1 * R * pulsMiez, CY + y * R * pulsMiez, 1.5, 1.5);
  }

  // Inelul de liniuțe: arată vocea în timp real.
  const n = raza.length;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 - Math.PI / 2, o = Math.abs(Math.sin(i * 1.7 + t * 7) * Math.sin(i * .53 - t * 4.3));
    raza[i] += ((undaVal * o * R * .42) - raza[i]) * .35;
    const r0 = R * 1.36, r1 = r0 + 5 + raza[i];
    c.beginPath(); c.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); c.lineTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1);
    c.lineWidth = 1.6; c.strokeStyle = `rgba(${rgb},${Math.min(1, (.25 + lum * .4) * tare)})`; c.stroke();
  }
  inele(st, t);

  // Firul către agentul care lucrează.
  const li = $('#agenti li.activ span');
  if (li && W > 1020) {
    const b = li.getBoundingClientRect(), x0 = b.right + 12, ascuns = !b.width, y0 = b.top + b.height / 2, x3 = CX - R * 1.8, mx = (x0 + x3) / 2;
    if (!ascuns) { c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(mx, y0, mx, CY, x3, CY); c.lineWidth = 1.2; c.strokeStyle = FIR.linie; c.stroke(); }
    for (let j = 0; j < 4 && !ascuns; j++) {
      const u = 1 - ((t * .7 + j / 4) % 1), v = 1 - u;
      const x = v ** 3 * x0 + 3 * v * v * u * mx + 3 * v * u * u * mx + u ** 3 * x3, y = v ** 3 * y0 + 3 * v * v * u * y0 + 3 * v * u * u * CY + u ** 3 * CY;
      c.fillStyle = FIR.punct; c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill();
    }
  }
  c.globalCompositeOperation = 'source-over';
  requestAnimationFrame(cadru);
}
requestAnimationFrame(cadru);

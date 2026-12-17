// Contrastul celor două teme, măsurat pe foile de stil adevărate (stil.css, mici.css, interfata.css), după WCAG 2.x AA:
// textul 4,5:1 (3:1 de la 24 px în sus), contururile componentelor și semnele grafice 3:1. Culorile cu transparență se așază întâi peste fondul lor adevărat.
// Fiecare regulă care pune o culoare e măsurată; ce nu se măsoară (umbre, piste goale, stări inactive) e scris mai jos pe nume, cu motivul.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web'), sursa = (f) => readFileSync(join(WEB, f), 'utf8');
const teste = [], test = (n, f) => teste.push([n, f]);
const TEME = ['intunecat', 'luminos'], LUMINOS = ':root[data-tema="luminos"]';

/* ---------- Citirea foilor de stil ---------- */
const peVirgule = (t) => { const l = []; let ad = 0, de = 0; for (let i = 0; i <= t.length; i++) { const c = t[i]; if (c === '(' || c === '[') ad++; else if (c === ')' || c === ']') ad--; else if ((c === ',' && !ad) || i === t.length) { l.push(t.slice(de, i).trim()); de = i + 1; } } return l.filter(Boolean); };
function parseaza(css, foaie) {
  const reguli = []; css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  (function bloc(text, media) {
    for (let i = 0; i < text.length;) {
      const a = text.indexOf('{', i); if (a < 0) break;
      let ad = 1, j = a + 1; for (; j < text.length && ad; j++) { if (text[j] === '{') ad++; else if (text[j] === '}') ad--; }
      const cap = text.slice(i, a).trim(), corp = text.slice(a + 1, j - 1); i = j;
      if (cap.startsWith('@media')) { bloc(corp, cap); continue; } if (cap.startsWith('@')) continue; // @keyframes: doar mișcare
      const decl = {}; for (const d of corp.split(';')) { const k = d.indexOf(':'); if (k > 0) decl[d.slice(0, k).trim()] = d.slice(k + 1).trim().replace(/\s*!important$/, ''); }
      for (let sel of peVirgule(cap)) { const tema = sel.startsWith(LUMINOS) ? 'luminos' : ''; if (tema) sel = sel.slice(LUMINOS.length).trim() || ':root'; reguli.push({ sel, tema, decl, media, foaie }); }
    }
  })(css, '');
  return reguli;
}
const REGULI = [...parseaza(sursa('stil.css'), 'stil.css'), ...parseaza(sursa('mici.css'), 'mici.css'), ...parseaza(sursa('media.css'), 'media.css'), ...parseaza(sursa('evidenta.css'), 'evidenta.css'), ...parseaza(sursa('interfata.css'), 'interfata.css')]; // și HUD-ul cu paleta
const variabile = (tema) => Object.assign({}, ...REGULI.filter((r) => r.sel === ':root' && !r.media && (!r.tema || r.tema === tema)).map((r) => Object.fromEntries(Object.entries(r.decl).filter(([k]) => k.startsWith('--')))));
const VAR = { intunecat: variabile('intunecat'), luminos: variabile('luminos') };

/* ---------- Culori ---------- */
const JETON = /#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|color-mix\((?:[^()]|\([^()]*\))*\)|\bcurrentColor\b|\btransparent\b/gi;
/** Pune valorile variabilelor în text. `local` dă variabilele puse pe un element (--accent, --c). */
function desfa(val, tema, local = {}, bland = false) { let t = String(val); for (let i = 0; i < 12 && t.includes('var('); i++) t = t.replace(/var\((--[\w-]+)\)/g, (_, n) => local[n] ?? VAR[tema][n] ?? (bland ? '0' : null) ?? (() => { throw new Error('variabilă nedefinită în tema ' + tema + ': ' + n); })()); return t; }
function culoare(t, curenta = null) {
  t = t.trim(); let m;
  if (/^transparent$/i.test(t)) return [0, 0, 0, 0]; if (/^currentColor$/i.test(t)) return curenta;
  if ((m = t.match(/^#([0-9a-f]{3,8})$/i))) { let h = m[1]; if (h.length <= 4) h = [...h].map((x) => x + x).join(''); const n = [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16)); return [n[0], n[1], n[2], h.length === 8 ? n[3] / 255 : 1]; }
  if ((m = t.match(/^rgba?\(([^()]*)\)$/i))) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : Number(x))); assert.ok(p.length >= 3 && p.every(Number.isFinite), 'culoare de neînțeles: ' + t); return [p[0], p[1], p[2], p[3] ?? 1]; }
  if ((m = t.match(/^color-mix\(in srgb,(.*)\)$/i))) {
    const parti = peVirgule(m[1]).map((x) => { const pr = x.match(/\s([\d.]+)%$/); return { c: culoare(pr ? x.slice(0, pr.index) : x, curenta), p: pr ? Number(pr[1]) / 100 : null }; });
    assert.equal(parti.length, 2, t); let [a, b] = parti; if (a.p == null && b.p == null) a.p = b.p = .5; else if (a.p == null) a.p = 1 - b.p; else if (b.p == null) b.p = 1 - a.p;
    const s = a.p + b.p, pa = a.p / s, pb = b.p / s, alfa = a.c[3] * pa + b.c[3] * pb; if (!alfa) return [0, 0, 0, 0];
    return [0, 1, 2].map((i) => (a.c[i] * a.c[3] * pa + b.c[i] * b.c[3] * pb) / alfa).concat(alfa * Math.min(1, s));
  }
  throw new Error('culoare de neînțeles: ' + t);
}
const peste = (sus, jos) => { const a = sus[3]; return [0, 1, 2].map((i) => sus[i] * a + jos[i] * (1 - a)).concat(1); };
const lumina = (c) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lumina(a), lumina(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') + (c[3] < 1 ? `/${c[3].toFixed(2)}` : '');
/** Toate culorile dintr-o valoare (o margine are una, un degrade mai multe), în toate variantele variabilelor locale. */
const LOCALE = { '--accent': ['--jarvis', '--tu'], '--c': ['--f0', '--f1', '--f2', '--f3', '--f4', '--f5'] };
function culorile(val, tema, curenta = null) {
  const loc = Object.keys(LOCALE).find((n) => val.includes(`var(${n})`)), variante = loc ? LOCALE[loc].map((v) => ({ [loc]: VAR[tema][v] })) : [{}];
  return variante.flatMap((local) => (desfa(val, tema, local).match(JETON) ?? []).map((j) => culoare(j, curenta))).filter(Boolean);
}

/* ---------- Fondurile adevărate ---------- */
const regula = (sel, tema) => REGULI.filter((r) => r.sel === sel && !r.media && (!r.tema || r.tema === tema));
const declarat = (sel, prop, tema) => { const v = regula(sel, tema).map((r) => r.decl[prop]).filter(Boolean).pop(); assert.ok(v, `lipsește ${prop} la ${sel}`); return v; };
function suprafete(tema) {
  const pagina = culorile(declarat('body', 'background', tema), tema); assert.ok(pagina.length >= 2 && pagina.every((c) => c[3] === 1), 'fondul paginii');
  const pe = (sel, jos) => jos.flatMap((j) => culorile(declarat(sel, 'background', tema), tema).map((c) => peste(c, j)));
  const foaie = pe('#sertar', pagina), cutie = pe('.acord', pagina);
  return { pagina, foaie, cutie, card: pe('.card', pagina), camp: pe('#intrare', pagina), voal: pe('body[data-trag]::after', pagina), 'cutie-foaie': pe('.c-cifra-mare', foaie), camp2: pe('#sertar input', foaie) };
}
const textulPaginii = (tema) => culorile(declarat('body', 'color', tema), tema)[0];

/* ---------- Unde stă fiecare regulă: ecranul și fondul de sub ea (prima potrivire) ---------- */
const TOATE = ['pagina', 'foaie', 'card', 'cutie'];
const HARTA = [
  ['clienți, bugete, gust', /^#sertar .*\.st-/, ['foaie']],
  ['fișierele din chat', /^body\[data-trag\]/, ['pagina']],
  ['fișierele din chat', /^\.fisier\S* /, ['cutie']], ['fișierele din chat', /^\.fisier|^#fisiere/, ['pagina']], ['fișierele din chat', /^#b-fisier/, ['camp']],
  ['cardurile de acord', /^\.acord /, ['cutie']], ['cardurile de acord', /^\.acord$/, ['pagina']],
  ['costuri', /^\.c-cifra-mare /, ['cutie-foaie']], ['costuri', /^(#sertar )?\.c-|^\.costuri|^#b-costuri/, ['foaie']],
  ['noaptea', /^#sertar \.(butoane|noaptea|brief-text|rand-comutator|lucrare|nota\.alarma|rezultat|linkuri|marunte|rand-setare)|^#sertar input\.comutator/, ['foaie']],
  ['sertarele (proiecte, conversații)', /^#sertar/, ['foaie']],
  ['agenți', /^#graf-detalii/, ['foaie']], ['agenți', /^\.nod|^\.(fir|curge)(?![\w-])|^#graf(?!-raport)|^#b-agenti|^#agenti li\.oprit/, ['pagina']],
  ['raport', /^\.(card|cifre|cifra|delta|grafic|bara|medie|rece|cald|scara|cu-cerc|cerc|legenda|randuri|discuri|pista|aplicatii|amanunte|firicel|propuneri|sistem|insiruire|setari)(?![\w-])/, ['card']],
  ['raport', /^\.raport-|^#raport|^#b-raport|^\.punct|^#graf-raport|^\.f\d/, ['pagina']],
  ['setări', /^\.set-bloc /, ['cutie']], ['setări', /^\.set-(lista|jetoane)/, ['pagina', 'cutie']], ['setări', /^\.comutator/, ['pagina', 'foaie']], ['setări', /^#setari|^\.set-|^\.setari-stare/, ['pagina']],
  ['nu deranja', /^#liniste|^#b-liniste|^\.nd-ora|^#retea/, ['pagina']],
  ['copia de siguranță', /^\.copie-/, ['pagina']],
  ['configurarea', /^\.alegeri /, ['foaie', 'cutie']], ['configurarea', /^#panou|^\.foaie|^\.pas|^\.alegeri|^\.(cod|telefoane|rand|subsol)(?![\w-])/, ['foaie']],
  ['HUD și paletă', /^\.pal-raspuns \.acord|^\.hud-acorduri \.acord/, ['cutie']], ['HUD și paletă', /^\.hud-|^\.pal-|^\.i-ochi|^#loc\.hud|^body\[data-inel/, ['pagina']],
  ['componente comune', /^\.buton|^\.grup|^\.legatura|^\.insigna|^progress|^:focus-visible|^::placeholder|^button|^\*|^\[hidden\]/, TOATE],
  ['panourile laterale', /^aside|^#agenti|^#decizie|^#model|^#efort|^#scara|^\.capete|^#motiv|^#lucru|^#conturi/, ['pagina', 'foaie']],
  ['conversația', /^\.tura|^\.zi(?![\w-])|^#mai-vechi|^\.cod-text|^#discutie|^#ture/, ['pagina']],
  ['câmpul de scris', /^#camp|^#mic|^#trimite/, ['camp']], ['câmpul de scris', /^#intrare|^#continua|^footer/, ['pagina']],
  ['ecranul principal', /./, ['pagina']],
];
const ECRANE = [...new Set(HARTA.map((x) => x[0]))];
const loc = (sel) => { const x = HARTA.find(([, re]) => re.test(sel)); return { ecran: x[0], pe: x[2] }; };

/* ---------- Ce nu se măsoară, pe nume ---------- */
// Stări inactive (WCAG scutește componentele inactive) și trepte de intensitate ale hărții de căldură: opacitatea lor e voită.
const OPACITATE = { '.tura .viu': 'text', '.medie': 'grafic', '.firicel .plin': 'grafic',
  '#agenti li.oprit': 'inactiv', '.fir[data-st="oprit"]': 'inactiv', '.nod:is([data-st="oprit"], [data-st="urmeaza"])': 'inactiv', '.nod:is([data-st="oprit"], [data-st="urmeaza"]):is(:hover, [aria-pressed="true"])': 'inactiv', '.insiruire .oprit': 'inactiv',
  '.scara .t1': 'treapta', '.scara .t2': 'treapta', '.scara .t3': 'treapta' };
const INACTIV = /:disabled/;
// Fonduri care nu poartă text și nu sunt semne: piste goale, văluri, celule goale. Conturul sau umplerea lor se măsoară separat acolo unde spune ceva.
const PISTE = new Set(['#scara i', '.pista', '.c-pista', 'progress', 'progress::-webkit-progress-bar', '.legenda i.liber', '.comutator', '.comutator:checked', '#sertar input.comutator', '#sertar input.comutator:checked', '#sertar::backdrop', '#panou', '.rece', '.cerc .inel', '.firicel .gol', '.cod canvas']);
// Semne grafice pline: trebuie să se vadă (3:1) pe fondul lor. A doua valoare: fondul e al altei reguli (butonul comutatorului stă pe pista lui).
const SEMNE = { '#scara i.da': null, '.pista i': null, '.pista.tel i': null, '.pista i.tel': null, '.aplicatii .pista i': null, '.c-pista i': null, '.set-semn i': null, '.set-semn.bine i': null, '.punct': null, 'progress::-webkit-progress-value': null,
  '.legenda i': null, '.scara i': null, '#agenti li::before': null, '#agenti li.activ::before': null, '.tura.lucreaza::after': null, '.set-puncte li::before': null, '.comutator::before': '.comutator', '.comutator:checked::before': '.comutator:checked',
  '.bara': null, '.bara.varf': null, '.cald': null, '.cerc .felie': null, '.firicel .plin': null, '.c-bara': null, '.c-bara.varf': null, '.medie': null, '.curge[data-st="lucreaza"]': null, '.curge[data-st="asteapta"]': null, '.fir[data-st="urmeaza"]': null };
const TEXT_SVG = new Set(['.grafic text', '.grafic .valoare', '.grafic .cerc-mare', '.c-eticheta']);
// Podoabe: nu spun nimic care să nu fie spus și altfel. Firele grafului sunt doar un strat sub liniuțele care curg (.curge) și sub inelul și textul nodului; cercul din jurul sferei e o aură.
const PODOABE = new Set(['#graf-miez', '.fir[data-st="lucreaza"]', '.fir[data-st="asteapta"]', '.fir[data-st="eroare"]']);
// Proprietăți cu culori care nu intră în contrast: umbre, bare de derulare, măști.
const NEMASURATE = new Set(['box-shadow', 'text-shadow', 'filter', 'scrollbar-color', 'mask-image', 'color-scheme']);
const MARGINI = /^(border(-(top|right|bottom|left))?(-color)?|outline)$/;
const DESPARTITOR = /var\(--linie\)/; // liniile care doar despart rânduri sau conturează carduri: nu sunt margini de componentă

/* ---------- Măsurarea: fiecare regulă cu o culoare dă una sau mai multe perechi ---------- */
function perechi(tema) {
  const S = suprafete(tema), text = textulPaginii(tema), lista = [], pune = (o) => lista.push(o);
  const alLuminii = (r, prop) => tema === 'luminos' && !r.tema && REGULI.some((x) => x.tema === 'luminos' && x.sel === r.sel && x.media === r.media && prop in x.decl); // regula de bază e înlocuită în tema luminoasă
  for (const r of REGULI) {
    if (r.sel === ':root' || (r.tema && r.tema !== tema)) continue;
    const { ecran, pe } = loc(r.sel), d = r.decl, fonduriJos = pe.flatMap((n) => S[n].map((c) => ({ nume: n, c })));
    const opac = d.opacity !== undefined && Number(d.opacity) < 1 ? OPACITATE[r.sel] : null;
    if (d.opacity !== undefined && Number(d.opacity) < 1 && !INACTIV.test(r.sel)) assert.ok(opac, `opacitate neîncadrată la „${r.sel}”: spune în OPACITATE dacă e text, grafic, stare inactivă sau treaptă`);
    if (INACTIV.test(r.sel) || opac === 'inactiv' || opac === 'treapta') continue;
    const alfa = opac ? Number(d.opacity) : 1, cuAlfa = (c) => [c[0], c[1], c[2], c[3] * alfa];
    const fondPropriu = d.background ?? d['background-color'], areFond = fondPropriu && !/^(none|transparent)$/.test(fondPropriu) && !alLuminii(r, 'background');
    // Fondul pe care stă textul regulii: al ei, așezat peste ce e dedesubt, sau direct ce e dedesubt.
    const fonduri = areFond ? fonduriJos.flatMap((j) => culorile(fondPropriu, tema).map((c) => ({ nume: `${hex(c)} pe ${j.nume}`, c: peste(c, j.c) }))) : fonduriJos;
    const culoareaEi = d.color && !/^(inherit|currentColor)$/.test(d.color) ? culorile(d.color, tema) : null, marime = parseFloat(d['font-size'] ?? d.font?.match(/([\d.]+)px/)?.[1] ?? '0');
    const masoara = (fel, prag, fata, fonduriDe, ce) => { for (const f of fata) for (const j of fonduriDe) { const fc = f[3] < 1 ? peste(f, j.c) : f; pune({ ecran, sel: r.sel, ce, fel, prag, raport: contrast(fc, j.c), detaliu: `${hex(f)} pe ${j.nume} ${hex(j.c)}`, foaie: r.foaie }); } };
    for (const [prop, val] of Object.entries(d)) {
      if (prop.startsWith('--') || NEMASURATE.has(prop) || alLuminii(r, prop)) continue;
      if (prop === 'color') { if (culoareaEi) masoara('text', marime >= 24 ? 3 : 4.5, culoareaEi.map(cuAlfa), fonduri, 'color'); continue; }
      if (prop === 'background' || prop === 'background-color') {
        if (!areFond || PISTE.has(r.sel)) continue;
        if (r.sel in SEMNE) { const jos = SEMNE[r.sel] ? fonduriJos.flatMap((j) => culorile(declarat(SEMNE[r.sel], 'background', tema), tema).map((c) => ({ nume: SEMNE[r.sel], c: peste(c, j.c) }))) : fonduriJos; masoara('semn', 3, culorile(val, tema).map(cuAlfa), jos, prop); continue; }
        if (!culoareaEi && r.sel !== 'body') masoara('text', 4.5, [text], fonduri, 'textul moștenit, pe fondul regulii'); // o cutie cu fond propriu poartă textul paginii
        continue;
      }
      if (MARGINI.test(prop)) {
        if (/^(0|none)$/.test(val) || PODOABE.has(r.sel)) continue; const c = culorile(val, tema, culoareaEi?.[0] ?? text).filter((x) => x[3] > 0); if (!c.length) continue;
        if (DESPARTITOR.test(val)) masoara('despărțitor', 1.1, c, fonduriJos, prop); else masoara('margine', 3, c, fonduriJos, prop);
        continue;
      }
      if (prop === 'fill' || prop === 'stroke') {
        if (/^(none|currentColor)$/.test(val) || PISTE.has(r.sel) || PODOABE.has(r.sel)) continue; const c = culorile(val, tema).map(cuAlfa);
        if (TEXT_SVG.has(r.sel)) masoara('text', 4.5, c, fonduriJos, prop); else if (r.sel in SEMNE) masoara('semn', 3, c, fonduriJos, prop); else if (DESPARTITOR.test(val)) masoara('despărțitor', 1.1, c, fonduriJos, prop);
        else assert.fail(`„${r.sel}” desenează cu ${prop}: ${val}, dar nu e nici text (TEXT_SVG), nici semn (SEMNE), nici pistă sau podoabă`);
        continue;
      }
      if (prop === 'accent-color') { masoara('semn', 3, culorile(val, tema), fonduriJos, prop); continue; }
      if (prop === 'opacity' && opac === 'text') { masoara('text', 4.5, [cuAlfa(text)], fonduri, 'textul moștenit, cu opacitate'); continue; }
      assert.ok(!(desfa(val, tema, { '--accent': '#000', '--c': '#000' }, true).match(JETON) ?? []).length, `„${r.sel}” pune o culoare prin ${prop}, pe care testul nu știe să o măsoare`);
    }
  }
  return lista;
}

const PERECHI = Object.fromEntries(TEME.map((t) => [t, perechi(t)]));
const scrie = (p) => `${p.raport.toFixed(2)} < ${p.prag}  ${p.sel} { ${p.ce} }  ${p.detaliu}`;
for (const tema of TEME) for (const ecran of ECRANE) {
  const ale = PERECHI[tema].filter((p) => p.ecran === ecran);
  test(`${tema} · ${ecran}: ${ale.length} perechi au contrastul cerut`, () => {
    assert.ok(ale.length > 0, 'nicio pereche măsurată pentru ecranul acesta');
    const rele = [...new Set(ale.filter((p) => p.raport < p.prag).sort((a, b) => a.raport - b.raport).map(scrie))];
    assert.deepEqual(rele, [], `${rele.length} perechi sub prag`);
  });
}

/* ---------- Perechile de bază, pe nume (textul, notele, linkurile, butoanele, câmpurile, stările) ---------- */
for (const tema of TEME) test(`${tema}: text, note, linkuri, butoane, câmpuri, jetoane și stări pe fiecare fond`, () => {
  const S = suprafete(tema), c = (n) => culorile(`var(--${n})`, tema)[0], cere = (nume, fata, fond, prag) => { const r = contrast(fata[3] < 1 ? peste(fata, fond) : fata, fond); assert.ok(r >= prag, `${tema}: ${nume} are ${r.toFixed(2)}, sub ${prag}`); };
  for (const [n, fonduri] of Object.entries({ pagina: S.pagina, foaie: S.foaie, card: S.card, cutie: S.cutie, 'cutia din foaie': S['cutie-foaie'] })) for (const f of fonduri) {
    for (const t of ['text', 'text2', 'stins', 'stins2', 'jarvis', 'tu', 'alarma', 'cod']) cere(`--${t} pe ${n}`, c(t), f, 4.5); // corp, note, stări (bine = auriu, atenție și eroare = roșu, al tău = albastru), linkuri
    cere(`conturul butoanelor și al câmpurilor pe ${n}`, c('contur'), f, 3);
    for (const g of ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']) cere(`culoarea de grafic --${g} pe ${n}`, c(g), f, 3);
  }
  cere('textul de pe butonul plin', c('pe-plin'), c('plin'), 4.5); cere('textul de pe microfonul pornit', c('pe-tu'), c('tu'), 4.5);
  for (const f of [...S.camp, ...S.camp2]) { cere('textul scris în câmp', c('text'), f, 4.5); cere('textul de umplutură din câmp', c('stins'), f, 4.5); }
  for (const f of S.voal) cere('textul de peste vălul de la tragerea unui fișier', c('text'), f, 4.5);
  // Fără o regulă a paginii, textul de umplutură ia griul browserului, care nu ține de temă.
  assert.match(declarat('::placeholder', 'color', tema), /^var\(--[\w-]+\)$/); assert.equal(declarat('::placeholder', 'opacity', tema), '1');
});

/* ---------- Sfera (pânză): culorile vin din temă și se văd pe fondul ei ---------- */
test('sfera: fiecare stare are culoarea ei în ambele teme, citită din stil.css, și se vede pe fondul paginii', () => {
  const s = sursa('scena.mjs'), tinte = s.match(/const TINTE = \{([^}]*)\}/)[1], nume = [...tinte.matchAll(/'(--sf-[\w-]+)'/g)].map((m) => m[1]);
  assert.equal(nume.length, 7, 'șapte stări'); assert.match(s, /getComputedStyle\(document\.documentElement\)/); assert.match(s, /temaCitita !== zi && citesteCulorile\(\)/);
  for (const tema of TEME) {
    const S = suprafete(tema);
    for (const n of [...new Set(nume)]) { assert.match(VAR[tema][n] ?? '', /^#[0-9a-f]{6}$/i, `${n} în tema ${tema}`); for (const f of S.pagina) { const r = contrast(culoare(VAR[tema][n]), f); assert.ok(r >= 3, `${tema}: ${n} pe fondul paginii are ${r.toFixed(2)}`); } }
    for (const n of ['--sf-fir', '--sf-punct']) for (const f of S.pagina) { const c = culoare(VAR[tema][n] ?? ''), r = contrast(peste(c, f), f); assert.ok(r >= 3, `${tema}: ${n} are ${r.toFixed(2)}`); }
  }
  assert.notEqual(VAR.luminos['--sf-repaus'], VAR.intunecat['--sf-repaus'], 'tema luminoasă are cerneala ei');
});

/* ---------- Nicio culoare scrisă direct ---------- */
test('tema luminoasă redefinește fiecare culoare a temei întunecate', () => {
  const eCuloare = (v) => /^(#[0-9a-f]{3,8}|rgba?\(.*\))$/i.test(v), baza = Object.keys(VAR.intunecat).filter((n) => eCuloare(VAR.intunecat[n]));
  const lum = Object.assign({}, ...REGULI.filter((r) => r.sel === ':root' && r.tema === 'luminos').map((r) => r.decl));
  assert.ok(baza.length >= 30); assert.deepEqual(baza.filter((n) => !eCuloare(lum[n] ?? '')), []);
  assert.equal(VAR.intunecat['color-scheme'] ?? regula(':root', 'intunecat')[0].decl['color-scheme'], 'dark'); assert.equal(lum['color-scheme'], 'light');
});
test('foile de stil: culorile stau doar în variabilele temei', () => {
  // Două excepții voite: fondul alb al codului QR (camera are nevoie de alb curat) și negrul din mască (acolo e doar opacitate).
  const PERMISE = new Set(['.cod canvas|background|#fff', '#discutie|mask-image|#000']), gasite = [];
  for (const r of REGULI) { if (r.sel === ':root') continue; for (const [p, v] of Object.entries(r.decl)) for (const j of v.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\b(white|black|red|orange|gr[ae]y)\b/gi) ?? []) if (!PERMISE.has(`${r.sel}|${p}|${j}`)) gasite.push(`${r.foaie}: ${r.sel} { ${p}: ${v} }`); }
  assert.deepEqual(gasite, []);
});
test('paginile (web/*.mjs) nu au culori scrise direct, în afara listei permise', () => {
  // Permise: codul QR e negru pe alb oricare ar fi tema; sfera își compune culoarea din tema citită (rgba(${…})).
  // Tabelele din qr.mjs cu trei numere sunt pozițiile semnelor de aliniere, iar [0, 0, 0] din scena.mjs e locul sferei: nu sunt culori.
  const PERMISE = [['qr.mjs', /^#fff$|^#000$|^\[/], ['scena.mjs', /^rgba\(\$\{$|^\[0, 0, 0\]$/]], gasite = [];
  const TIPARE = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|color-mix)\((?:\$\{)?|\[\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\]|(?:fillStyle|strokeStyle|shadowColor|\.color|\.background(?:Color)?|\.borderColor|\.fill|\.stroke)\s*=\s*(['"`])(?!none|transparent|currentColor|inherit)[a-z]+\2/gi;
  const fisiere = readdirSync(WEB).filter((f) => f.endsWith('.mjs') || f === 'sw.js'); assert.ok(fisiere.length > 30);
  for (const f of fisiere) for (const m of sursa(f).matchAll(TIPARE)) if (!PERMISE.some(([fis, re]) => fis === f && re.test(m[0]))) gasite.push(`${f}: ${m[0]}`);
  assert.deepEqual(gasite, []);
  // Culorile puse în atribute SVG din cod (fill="…", stroke="…") pot fi doar none sau currentColor.
  for (const f of [...fisiere, 'index.html']) for (const m of sursa(f).matchAll(/\b(?:fill|stroke|color|stop-color)=\\?["']([^"'\\]+)/g)) assert.match(m[1], /^(none|currentColor)$/, `${f}: ${m[0]}`);
  for (const f of [...fisiere, 'index.html']) assert.doesNotMatch(sursa(f), /style=\\?["'][^"']*(?:color|background|border|fill|stroke)\s*:/i, f + ': culoare în atributul style');
});
test('culoarea barei browserului pornește din fondul temei întunecate și apoi urmează tema', () => {
  const fond = VAR.intunecat['--fond']; assert.match(sursa('index.html'), new RegExp(`<meta name="theme-color" content="${fond}">`));
  const m = JSON.parse(sursa('manifest.webmanifest')); assert.equal(m.background_color, fond); assert.equal(m.theme_color, fond);
  assert.match(sursa('app.mjs'), /getPropertyValue\('--fond'\)/);
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n   ' + (Array.isArray(e.actual) && e.actual.length ? e.actual.join('\n   ') : e.message)); } }
// Cele mai mici rapoarte rămase, pe temă și pe fel: de aici se vede cât de aproape de prag e fiecare.
for (const tema of TEME) for (const [fel, prag] of [['text', 4.5], ['text', 3], ['margine', 3], ['semn', 3]]) { const p = PERECHI[tema].filter((x) => x.fel === fel && x.prag === prag).sort((a, b) => a.raport - b.raport)[0]; if (p) console.log(`  cel mai mic · ${tema} · ${fel}${fel === 'text' && prag === 3 ? ' mare' : ''}: ${p.raport.toFixed(2)} (prag ${p.prag})  ${p.sel}  ${p.detaliu}`); }
console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

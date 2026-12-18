// Engleza e completă: tabelele de texte, cheile folosite în pagină, literalii românești rămași în cod și textele fixe venite de la calculator. Fără rețea și fără model.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = mkdtempSync(join(tmpdir(), 'jarvis-i18n-')); process.env.JARVIS_DATE = D; process.env.JARVIS_FARA_CEASURI = '1';
writeFileSync(join(D, 'config.json'), JSON.stringify({ nume: 'Ana', motor: 'claude', folder: D, gata: true, siteuri: ['example.com'] })); // cu un site, ca să apară și agentul Site-uri
const AICI = join(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(AICI, 'web'), sursa = (f) => readFileSync(join(WEB, f), 'utf8');
const { TEXTE, t, tn, loc, puneLimba, dinServer, numeAgent, descriereAgent } = await import('../web/i18n.mjs');
const { TEXTE_MICI } = await import('../web/texte-mici.mjs'); // se adaugă singure în TEXTE
const { TEXTE_FLUX } = await import('../web/texte-flux.mjs'); // la fel: Rețete, Claude Code, Cronologie
const { TEXTE_MEDIA } = await import('../web/texte-media.mjs'); // la fel, textele Studioului
const { TEXTE_EVIDENTA } = await import('../web/texte-evidenta.mjs'); // la fel: clienții, bugetele, gustul
const { TEXTE_INTERFATA } = await import('../web/texte-interfata.mjs'); // la fel textele HUD-ului și ale paletei
const { TEXTE_LEGAL } = await import('../web/texte-legal.mjs'); // la fel: confidențialitatea, licențele, acordurile, „Asistent AI”
const { TEXTE_IDEI } = await import('../web/texte-idei.mjs'); // la fel textele însoțitorului
const { TEXTE_TEREN } = await import('../web/texte-teren.mjs'); // la fel, textele foii Teren
const { TEXTE_ATELIER } = await import('../web/texte-atelier.mjs'); // la fel textele Atelierului
const { TEXTE_LOCURI } = await import('../web/texte-locuri.mjs'); // la fel: navigarea, Echipa, Activitate, căutarea, turul, agenții care se angajează
const teste = [], test = (n, f) => teste.push([n, f]);
const TABELE = ['i18n.mjs', 'texte-mici.mjs', 'texte-flux.mjs', 'texte-media.mjs', 'texte-evidenta.mjs', 'texte-interfata.mjs', 'texte-legal.mjs', 'texte-idei.mjs', 'texte-teren.mjs', 'texte-atelier.mjs', 'texte-locuri.mjs'], DIACRITICE = /[ăâîșțĂÂÎȘȚşţŞŢ]/, locuri = (s) => (s.match(/\{\d\}/g) ?? []).sort();
const MODULE = readdirSync(WEB).filter((f) => f.endsWith('.mjs') && !TABELE.includes(f));

/* ---------- (e) Ecranele acoperite ---------- */
// Fiecare fișier al paginii ține de un ecran. Un modul nou trebuie trecut aici, altfel testul cade: așa nu rămâne un ecran neverificat.
const ECRANE = {
  'ecranul principal (conversația, starea, vocea, cuvântul de trezire)': ['index.html', 'app.mjs', 'text.mjs', 'scena.mjs', 'inel.mjs', 'mici.mjs', 'sunete.mjs', 'intrerupere.mjs', 'router.mjs', 'voce-jarvis.mjs', 'voce-locala.mjs', 'trezire.mjs', 'trezire-nucleu.mjs', 'trezire-sunet.mjs', 'trezire-lucrator.mjs'],
  'Setări, toate grupurile (General, Voce, Model și plată, Acces cu lucrul pe ecranul calculatorului, Memorie, Dispozitive, Raport, Notificări, Confidențialitate, Despre)': ['setari.mjs', 'setari-voce.mjs', 'setari-mici.mjs', 'setari-legal.mjs', 'acorduri-legal.mjs'],
  'Echipa (agenții, pagina fiecăruia, catalogul) și Activitate': ['graf.mjs', 'module.mjs', 'activitate.mjs'],
  'căutarea, turul de început și „Ce urmează” de pe Acasă': ['cauta.mjs'],
  'alegerea unui fișier sau dosar': ['alege-cale.mjs'],
  'Raportul săptămânal': ['raport.mjs'],
  'configurarea de la început': ['configurare.mjs', 'qr.mjs'],
  'foile Proiecte și Conversații': ['panouri.mjs'],
  'Noaptea (tura și briefingul)': ['noaptea.mjs'],
  'Rețete, Claude Code și Cronologia pe proiect': ['flux.mjs'],
  'costurile': ['panou-costuri.mjs'],
  'Nu deranja': ['nu-deranja.mjs'],
  'copia de siguranță': ['copie-ui.mjs'],
  'fișierele din chat': ['fisiere-chat.mjs'],
  'Studio (randări, previzualizări, spațiu, filmare)': ['media.mjs'],
  'Clienți': ['clienti.mjs', 'evidenta.mjs'],
  'Teren (carduri și discuri, note de filmare, ore, vreme și jurnal, modul cască, telecomanda)': ['teren.mjs', 'casca.mjs'],
  'bugetele din Costuri': ['bugete.mjs'],
  'Gust': ['gust.mjs'],
  'Atelier (markere, transcriere, generări, programări, dictare, mascare)': ['atelier.mjs'],
  'modul HUD, paleta de comenzi și „Ce e pe ecran”': ['hud.mjs', 'hud-nucleu.mjs', 'paleta.mjs', 'paleta-nucleu.mjs', 'legatura-mica.mjs', 'interfata-butoane.mjs', 'setari-interfata.mjs', 'widget-telefon.mjs'],
  'însoțitorul (caracterul, analiza, ciornele, promisiunile)': ['idei.mjs', 'setari-idei.mjs'],
  'pagina de pe telefon (împerecherea, legătura, acordurile, aplicația Android)': ['telefon.mjs', 'legatura-telefon.mjs', 'acorduri-telefon.mjs', 'android.mjs', 'cripto.mjs'],
};
const DIN_ECRANE = Object.values(ECRANE).flat();
test('lista ecranelor acoperă fiecare fișier al paginii, o singură dată', () => {
  assert.deepEqual([...DIN_ECRANE].sort(), ['index.html', ...MODULE].sort(), 'un modul nou se trece la ecranul lui, în ECRANE');
  assert.equal(new Set(DIN_ECRANE).size, DIN_ECRANE.length);
  // Fiecare ecran își ia textele din tabel: are cel puțin un fișier care folosește i18n.mjs (pagina însăși, prin data-i18n).
  for (const [ecran, f] of Object.entries(ECRANE)) assert.ok(f.some((x) => (x === 'index.html' ? /data-i18n=/.test(sursa(x)) : /from '\.\/i18n\.mjs'/.test(sursa(x)))), ecran);
  for (const g of ['general', 'voce', 'model', 'acces', 'memorie', 'dispozitive', 'raport', 'notificari', 'confidentialitate', 'despre']) { assert.ok(TEXTE.en['s.g.' + g], g); assert.match(sursa('setari.mjs'), new RegExp(`\\b${g}\\b`), g); }
  // Familiile de chei ale fiecărui ecran există în engleză; „s.pc.” e lucrul pe ecranul calculatorului, „s.voce.” și „s.vorb.” sunt Vocea.
  for (const p of ['s.pc.', 's.acces', 's.voce.', 's.vorb.', 'c.', 'g.', 'r.', 'n.', 'p.', 'tel.', 'm.cost.', 'm.nd.', 'm.copie.', 'm.fis.', 'f.r.', 'f.e.', 'f.cc.', 'f.cr.', 'srv.f.', 'k.', 'tr.', 'srv.tr.', 'srv.', 'l.h.', 'l.ac.', 'l.lic.']) assert.ok(Object.keys(TEXTE.en).filter((k) => k.startsWith(p)).length >= 2, p);
});

/* ---------- (a) Aceleași chei în ambele limbi ---------- */
test('româna și engleza au exact aceleași chei și aceleași locuri de completat, în ambele tabele', () => {
  for (const [nume, tabel] of [['i18n.mjs', TEXTE], ['texte-mici.mjs', TEXTE_MICI], ['texte-flux.mjs', TEXTE_FLUX], ['texte-interfata.mjs', TEXTE_INTERFATA], ['texte-evidenta.mjs', TEXTE_EVIDENTA], ['texte-media.mjs', TEXTE_MEDIA], ['texte-legal.mjs', TEXTE_LEGAL], ['texte-idei.mjs', TEXTE_IDEI], ['texte-teren.mjs', TEXTE_TEREN], ['texte-atelier.mjs', TEXTE_ATELIER]]) {
    assert.deepEqual(Object.keys(tabel).sort(), ['en', 'ro'], nume);
    assert.deepEqual(Object.keys(tabel.en).sort(), Object.keys(tabel.ro).sort(), nume);
    for (const k of Object.keys(tabel.ro)) { assert.ok(tabel.ro[k].trim() && tabel.en[k].trim(), k); assert.deepEqual(locuri(tabel.en[k]), locuri(tabel.ro[k]), k); }
  }
  for (const k of Object.keys(TEXTE_MICI.ro)) assert.ok(k.startsWith('m.'), k);
  for (const k of Object.keys(TEXTE_FLUX.ro)) assert.ok(k.startsWith('f.') || k.startsWith('srv.f.'), k);
  for (const k of Object.keys(TEXTE_MEDIA.ro)) assert.ok(/^(md|srv\.md)\./.test(k), k);
  for (const k of Object.keys(TEXTE_EVIDENTA.ro)) assert.ok(k.startsWith('k.'), k);
  for (const k of Object.keys(TEXTE_TEREN.ro)) assert.ok(/^(tr|srv\.tr)\./.test(k), k);
  for (const k of Object.keys(TEXTE_INTERFATA.ro)) assert.ok(/^(i|srv\.i)\./.test(k), k);
  for (const k of Object.keys(TEXTE_LEGAL.ro)) assert.ok(/^(l|srv\.l)\./.test(k), k);
  for (const k of Object.keys(TEXTE_IDEI.ro)) assert.ok(/^(ia|srv\.ia)\./.test(k), k);
  for (const k of Object.keys(TEXTE_ATELIER.ro)) assert.ok(/^(at|srv\.at)\./.test(k), k);
  for (const k of Object.keys(TEXTE.ro)) if (/\.1$/.test(k)) assert.ok(k.slice(0, -1) + 'n' in TEXTE.ro, k + ' are nevoie și de forma „.n”');
  assert.ok(Object.keys(TEXTE.ro).length > 900, 'doar ' + Object.keys(TEXTE.ro).length + ' chei');
});

/* ---------- (b) Engleza chiar e engleză ---------- */
// Rămân românești în engleză doar frazele pe care le rostește sau le ascultă Jarvis în română și numele proprii.
const ROSTITE = { 'acord.voce': 'spusă cu voce tare', 'voce.proba': 'proba vocii', 'c.voce.salut': 'proba vocii din configurare', 's.pc.pauza': 'cuvântul „continuă”, pe care îl ascultă', 'n.nota': 'exemplul de comandă vocală „la noapte caută…”' };
const LA_FEL = /^(s\.lic\.|srv\.ag\.windows$)/; // licențele și numele proprii sunt aceleași în orice limbă
test('niciun text englezesc nu are diacritice românești și nu e copia celui românesc', () => {
  const cuDiacritice = Object.keys(TEXTE.en).filter((k) => DIACRITICE.test(TEXTE.en[k]) && !ROSTITE[k]); assert.deepEqual(cuDiacritice, []);
  for (const k of Object.keys(ROSTITE)) assert.ok(DIACRITICE.test(TEXTE.en[k]), k + ' nu mai are nevoie de excepție');
  const copiate = Object.keys(TEXTE.en).filter((k) => TEXTE.en[k] === TEXTE.ro[k] && /\S\s+\S/.test(TEXTE.en[k]) && !LA_FEL.test(k) && !ROSTITE[k]); assert.deepEqual(copiate, []);
  // Cuvinte românești dese, fără diacritice, care nu au ce căuta într-un text englezesc.
  const romanesti = /(^|[^a-z])(si|sau|este|pentru|sunt|acum|doar|fara|calculatorul|telefonul|cererea|cereri|setari|raportul|incearca|deschide|inchide|sterge|adauga|lucreaza|asteapta)([^a-z]|$)/i;
  assert.deepEqual(Object.keys(TEXTE.en).filter((k) => romanesti.test(TEXTE.en[k]) && !ROSTITE[k]), []);
});

/* ---------- (c) Cheile folosite există ---------- */
test('fiecare cheie folosită în pagină și în module există în ambele limbi', () => {
  const folosite = new Map(), pune = (k, unde) => { if (!folosite.has(k)) folosite.set(k, unde); };
  for (const m of sursa('index.html').matchAll(/data-i18n(?:-aria|-ph)?="([^"]+)"/g)) pune(m[1], 'index.html');
  for (const f of MODULE) {
    const s = sursa(f);
    for (const m of s.matchAll(/\b[tT]\(\s*(?:[\w.]+ \? )?'([a-z0-9][\w.]*[\w])'(?: : '([\w.]+)')?/g)) { pune(m[1], f); if (m[2]) pune(m[2], f); }
    for (const m of s.matchAll(/\btn\(\s*[^,()]+,\s*'([a-z0-9][\w.]*[\w])'/g)) { pune(m[1] + '.1', f); pune(m[1] + '.n', f); }
  }
  assert.ok(folosite.size > 600, 'am găsit doar ' + folosite.size);
  assert.deepEqual([...folosite].filter(([k]) => !(k in TEXTE.ro) || !(k in TEXTE.en)).map(([k, f]) => `${f}: ${k}`), []);
  // Modulele care își țin `t` pentru altceva îl aduc pe cel din i18n sub numele T; niciun alt nume nu scapă de verificarea de mai sus.
  for (const f of MODULE) for (const m of sursa(f).matchAll(/import \{([^}]*)\} from '\.\/i18n\.mjs'/g)) for (const nume of m[1].split(',').map((x) => x.trim())) assert.match(nume, /^(t|t as T|tn|loc|limba|limbaAscultare|puneLimba|inLei|puneCurs|aplicaLimba|dinServer|numeAgent|descriereAgent|TEXTE)$/, f + ': ' + nume);
});
test('tn() alege forma după număr, iar datele și cifrele se scriu în limba aleasă', () => {
  puneLimba('ro'); assert.equal(tn(1, 'ec.sub'), '1 sub-agent'); assert.equal(tn(4, 'ec.sub'), '4 sub-agenți'); assert.equal(loc(), 'ro-RO');
  puneLimba('en'); assert.equal(tn(1, 'ec.sub'), '1 sub-agent below'); assert.equal(tn(4, 'ec.sub'), '4 sub-agents below'); assert.equal(tn(0, 'p.mesaje'), '0 messages'); assert.equal(loc(), 'en-GB'); assert.equal(t('r.liberdin', '10 GB', '50 GB'), '10 GB free of 50 GB');
  puneLimba('ro');
  // Nicio dată nu mai e scrisă cu limba bătută în cuie (recunoașterea vocii rămâne pe română: `r.lang`).
  for (const f of MODULE) assert.doesNotMatch(sursa(f), /toLocale\w*\('ro-RO'/, f);
});

/* ---------- (d) Niciun text românesc scris direct în cod ---------- */
/** Literalii de text dintr-o sursă JavaScript (ghilimele și șabloane), fără comentarii și fără expresii regulate. Părțile `${…}` devin \u0001. */
function literali(src) {
  const out = [], n = src.length; let i = 0, linie = 1, prev = '';
  const sare = (c) => { if (c === '\n') linie++; };
  function sir(q) { let s = ''; const l0 = linie; i++; while (i < n && src[i] !== q) { if (src[i] === '\\') { s += src[i] + src[i + 1]; i += 2; continue; } sare(src[i]); s += src[i++]; } i++; out.push({ text: s, linie: l0 }); prev = 'x'; }
  function sablon() { let s = ''; const l0 = linie; i++; while (i < n && src[i] !== '`') { if (src[i] === '\\') { s += src[i] + src[i + 1]; i += 2; continue; } if (src[i] === '$' && src[i + 1] === '{') { i += 2; s += '\u0001'; cod(true); continue; } sare(src[i]); s += src[i++]; } i++; out.push({ text: s, linie: l0 }); prev = 'x'; }
  function cod(inSablon) {
    let adanc = 0;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { linie++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { sare(src[i]); i++; } i += 2; continue; }
      if (c === "'" || c === '"') { sir(c); continue; }
      if (c === '`') { sablon(); continue; }
      if (c === '/' && !/[\w$)\]x]/.test(prev)) { i++; let cls = false; while (i < n && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; while (/[a-z]/.test(src[i])) i++; prev = 'x'; continue; }
      if (c === '{') adanc++;
      if (c === '}') { if (inSablon && adanc === 0) { i++; return; } adanc--; }
      if (/[\w$]/.test(c)) { let w = ''; while (i < n && /[\w$]/.test(src[i])) w += src[i++]; prev = /^(return|typeof|case|in|of|void|throw|new|delete|else|do)$/.test(w) ? '=' : 'x'; continue; }
      prev = c; i++;
    }
  }
  cod(false); return out;
}
const CUVINTE = /(^|[^a-z])(si|sau|nu|este|pentru|din|cu|pe|la|de|in|se|un|o|ce|care|mai|doar|fara|acum|aici|tot|toate|nimic|niciun|nicio|am|ai|are|e|esti|sunt|iti|imi|te|il|sa|ca|cat|cand|unde|cum|apoi|dupa|inainte|pana|incarca|inchide|deschide|gata|pornit|oprit|telefon|telefonul|calculator|calculatorul|cerere|cereri|raport|raspuns|setari|alege|adauga|sterge|scoate|copiaza|copiat|conecteaza|verifica|salvat|eroare|azi|ieri|zile|zi|ora|luni|saptamana|liber|lucreaza|asteapta|incearca|din nou|fisier|fisiere|mesaj|mesaje|baterie|aplicatii|aplicatia|memorie|procesor|program|disc|poze|filme|muzica|spatiu|actualizari|optimizare|facut|tura|noapte|noaptea)([^a-z]|$)/i;
/** Text care arată a română: are diacritice sau e o frază (cel puțin două cuvinte) cu cuvinte românești dese. Selectorii, clasele și cheile nu se pun. */
const eRomana = (brut) => { const x = brut.replace(/\u0001/g, ' ').replace(/\s+/g, ' '); return DIACRITICE.test(x) || (/[a-zA-Z]{2,} [a-zA-Z]{2,}/.test(x) && CUVINTE.test(x) && !/^[a-z0-9 ._#>\-\[\]=:,()*"']+$/.test(x)); };
// Literalii românești care au voie să rămână în cod, fiecare cu motivul lui. Nu sunt texte de pe ecran.
const PERMISE = [
  ['app.mjs', /^Fără model$/, 'numele din protocol al treptei fără model; pe ecran apare model.faramodel'],
  ['app.mjs', /^Bună seara\. Așa sună vocea mea\.$/, 'proba unei voci românești, rostită, nu scrisă; vocile englezești au fraza lor'],
  ['app.mjs', /^(Cuvântul de trezire nu a pornit:|Acordurile prin notificare nu au pornit:|Legătura cu aplicația Android nu a pornit:)$/, 'mesaje pentru consolă (console.warn)'],
  ['setari.mjs', /^Română$/, 'numele limbii, scris în limba ei'],
  ['panouri.mjs', /^Unde am rămas cu \u0001\?$/, 'întrebarea trimisă lui Jarvis, nu un text de pe ecran'],
  ['android.mjs', /^(Telefonul nu a răspuns\.|Rezultatul e prea mare pentru legătura cu calculatorul\.)$/, 'rezultatul unui pas, trimis modelului'],
  ['cripto.mjs', /^Codul nu este întreg\./, 'modul comun cu calculatorul; pagina arată în locul lui tel.e.intreg (legatura-telefon.mjs)'],
  ['trezire.mjs', /^browserul nu poate asculta la 16 kHz$/, 'eroare care ajunge doar în consolă'],
  ['trezire-lucrator.mjs', /^lipsește $/, 'eroare care ajunge doar în consolă'],
  ['router.mjs', /^\\\\b\(\?:cu\|pe\|prin\|folosind/, 'tipar pentru comenzile vocale în română'],
  ['router.mjs', /^(pornește \u0001, dacă e închis|execută comanda)$/, 'pașii planului, pentru model; nu apar pe ecran'],
];
// Routerul e comun cu calculatorul: motivele lui sunt texte fixe „srv.”, traduse de dinServer(); întregi sau bucata fixă a unui tipar.
const bucati = (v) => v.split(/\{\d\}/).filter((x) => x.trim());
const FIXE_SRV = new Set(Object.entries(TEXTE.ro).filter(([k]) => k.startsWith('srv.')).flatMap(([, v]) => [v, ...bucati(v)]));
test('niciun modul al paginii nu mai are texte românești scrise direct în cod', () => {
  const ramase = [], folosite = new Set();
  for (const f of MODULE) for (const l of literali(sursa(f))) {
    if (!eRomana(l.text)) continue;
    if (f === 'router.mjs' && FIXE_SRV.has(l.text)) continue;
    const i = PERMISE.findIndex(([fisier, re]) => fisier === f && re.test(l.text));
    if (i < 0) ramase.push(`${f}:${l.linie}: ${l.text.replace(/\u0001/g, '…').slice(0, 90)}`); else folosite.add(i);
  }
  assert.deepEqual(ramase, [], 'textele de pe ecran se pun în i18n.mjs și se iau cu t()');
  assert.deepEqual(PERMISE.filter((_, i) => !folosite.has(i)).map(([f, re]) => `${f}: ${re}`), [], 'excepții care nu mai sunt de folos');
  for (const [, , motiv] of PERMISE) assert.ok(motiv.length > 10);
  // Scanerul chiar vede: un text românesc pus de probă e prins, iar unul trecut prin t() nu.
  assert.equal(literali("x.textContent = 'Se încarcă…'; // 'comentariu cu ă'\nconst r = /ă'b/; y.title = `Deschide ${a} acum`;").filter((l) => eRomana(l.text)).length, 2);
  assert.equal(literali("x.textContent = T('s.incarca'); y.className = 'buton mic';").filter((l) => eRomana(l.text)).length, 0);
});
test('în index.html fiecare text și fiecare etichetă are cheie de traducere', () => {
  const html = sursa('index.html').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '');
  // Textele dintre etichete: elementul care le ține are data-i18n. Rămân doar numele proprii și semnele puse de cod la pornire.
  const fara = [...html.matchAll(/<(\w+)\b([^>]*)>([^<>]*[A-Za-zăâîșțĂÂÎȘȚ]{2}[^<>]*)(?=<)/g)].filter((m) => !/\bdata-i18n=/.test(m[2])).map((m) => m[3].trim()).filter((x) => !/^(Jarvis|în așteptare|Offline|Emil|Alina|—)$/.test(x));
  assert.deepEqual(fara, []);
  // Etichetele pentru cititorul de ecran, textele din câmpuri și indiciile: fiecare are perechea ei data-i18n-aria sau data-i18n-ph.
  const rele = [];
  for (const m of html.matchAll(/<(\w+)\b([^>]*)>/g)) {
    if (/\saria-label="/.test(m[2]) && !/\sdata-i18n-aria="/.test(m[2])) rele.push(m[0].slice(0, 90));
    if (/\splaceholder="/.test(m[2]) && !/\sdata-i18n-ph="/.test(m[2]) && !/\sid="camp"/.test(m[2])) rele.push(m[0].slice(0, 90));
    if (/\s(title|alt)="[^"]*[a-zăâîșț]{3}/.test(m[2])) rele.push(m[0].slice(0, 90));
  }
  assert.deepEqual(rele, []);
  assert.match(sursa('app.mjs'), /camp\.placeholder = MODURI\(\)\[mod\]/, 'textul din câmpul de mesaj îl pune codul, după mod');
  // Fiecare text românesc din pagină e chiar cel din tabel: pagina și tabelul nu pot spune lucruri diferite.
  for (const m of html.matchAll(/<(\w+)\b([^>]*\bdata-i18n="([^"]+)"[^>]*)>([^<>]+)</g)) assert.equal(m[4].trim().replace(/&amp;/g, '&'), TEXTE.ro[m[3]], m[3]);
});

/* ---------- (f) Textele fixe venite de la calculator ---------- */
// Calculatorul le trimite în română, iar pagina le recunoaște după text (dinServer). Dacă textul se schimbă pe calculator, cheia de aici trebuie schimbată odată cu el.
const SERVER = [...readdirSync(AICI).filter((f) => f.endsWith('.mjs')).map((f) => readFileSync(join(AICI, f), 'utf8')), sursa('router.mjs')].join('\n');
const SRV = Object.keys(TEXTE.ro).filter((k) => k.startsWith('srv.'));
test('fiecare text fix tradus pe pagină mai există, la literă, în sursele calculatorului', () => {
  assert.ok(SRV.length > 100, 'doar ' + SRV.length);
  const disparute = SRV.filter((k) => !bucati(TEXTE.ro[k]).every((b) => SERVER.includes(b))); assert.deepEqual(disparute, [], 'textul s-a schimbat pe calculator: schimbă și cheia din i18n.mjs');
  const valori = SRV.map((k) => TEXTE.ro[k]); assert.deepEqual(valori.filter((v, i) => valori.indexOf(v) !== i), [], 'același text românesc sub două chei');
});
test('agenții care vin cu aplicația au nume și descriere în engleză, după id; ai omului rămân cum i-a scris', async () => {
  const { agenti } = await import('../agenti.mjs'), lista = agenti(); assert.ok(lista.length >= 5, 'doar ' + lista.length + ' agenți');
  // Agenții din catalog (funcțiile angajate) au numele în „ag.<id>”; ceilalți în „srv.ag.<id>”.
  for (const a of lista) { const k = a.modul ? 'ag.' + a.modul : 'srv.ag.' + a.id; assert.equal(TEXTE.ro[k], a.nume, a.id); assert.equal(TEXTE.ro[k + '.d'], a.descriere, a.id); }
  puneLimba('ro'); for (const a of lista) { assert.equal(numeAgent(a), a.nume); assert.equal(descriereAgent(a), a.descriere); }
  puneLimba('en');
  assert.equal(numeAgent(lista.find((a) => a.id === 'documente')), 'Documents'); assert.equal(descriereAgent(lista.find((a) => a.id === 'vreme')), 'Weather and wind.'); assert.equal(numeAgent(lista.find((a) => a.id === 'siteuri')), 'Websites');
  for (const a of lista) { assert.ok(!DIACRITICE.test(numeAgent(a) + descriereAgent(a)), a.id); }
  assert.equal(numeAgent({ id: 'documente', nume: 'Hârtii' }), 'Hârtii', 'un agent redenumit de om nu se traduce'); assert.equal(numeAgent({ id: 'clienti', nume: 'Clienți' }), 'Clienți'); assert.equal(descriereAgent({ id: 'clienti' }), '');
  puneLimba('ro');
});
test('motivele routerului, plata și cardurile de acord apar în engleză; textele libere rămân neatinse', async () => {
  const { ruteaza } = await import('../web/router.mjs'), { agentiActivi } = await import('../agenti.mjs'), { intrebarePlata, NUME_PLATA } = await import('../plata.mjs'), N = await import('../noapte.mjs');
  // Deciziile adevărate ale routerului, pe cereri de tot felul: motivul și „de ce din portofelul ăsta” se traduc toate.
  const cereri = ['salut', 'cât e ceasul', 'ce vreme e mâine', 'deschide notepad', 'apasă pe butonul OK', 'apasă pe Trimite pe telefon', 'scrie un email pentru Andrei', 'fă un rezumat al documentului', 'cât spațiu am pe calculator', 'analizează în detaliu contractul și verifică fiecare clauză', 'răspunde cu opus: ce părere ai', 'folosește capacitatea maximă pentru planul ăsta', 'refactorizează tot proiectul, pas cu pas, cu teste', 'unde am rămas cu site-ul'];
  const stari = [{}, { api: true, creditApi: 99 }, { api: true, creditApi: 0 }, { api: true, creditApi: 50, ore5: 90 }, { api: true, creditApi: 50, zileRamase: 3 }];
  puneLimba('en'); const vazute = new Set();
  for (const c of cereri) for (const s of stari) { const d = ruteaza(c, { agenti: agentiActivi(), ...s }); for (const x of [d.motiv, d.dece]) if (x) { vazute.add(x); assert.ok(!DIACRITICE.test(dinServer(x)) && dinServer(x) !== x, `„${x}” nu are traducere`); } }
  assert.ok(vazute.size >= 8, 'doar ' + vazute.size + ' motive diferite');
  assert.equal(dinServer('lucru în aplicație, câțiva pași, mai mulți pași'), 'work in an app, a few steps, several steps'); assert.equal(dinServer('Documente merge doar cu abonamentul'), 'Documents only works with the subscription');
  assert.equal(dinServer('ai cerut tu creditul plătit, pentru puțin timp'), 'you asked for the paid credit, for a short while'); assert.equal(dinServer('abonamentul e plin, Opus 5.5 în loc de Fable 5'), 'the subscription is full, Opus 5.5 instead of Fable 5');
  for (const p of Object.keys(NUME_PLATA)) assert.ok(!DIACRITICE.test(dinServer(intrebarePlata(p).intrebare)) && dinServer(intrebarePlata(p).intrebare).startsWith('Switch payment to '), p);
  assert.equal(dinServer('Îmi dai voie să rulez comanda aceasta?'), 'May I run this command?'); assert.equal(dinServer('Îmi dai voie să apăs asta pe telefonul tău?'), 'May I tap this on your phone?');
  assert.equal(dinServer('Am pus pauză, fiindcă ai scris în fereastra în care lucrez. Continui?'), 'I paused because you typed in the window I am working in. Shall I continue?');
  assert.equal(dinServer('Îmi dai voie să trimit în Coșul de reciclare: Fișiere temporare?'), 'May I send to the Recycle Bin: Temporary files?'); assert.equal(dinServer('Îmi dai voie? jarvis · prognoza'), 'May I? jarvis · prognoza');
  assert.equal(dinServer('Colectorul are date pentru 3 din 7 zile.'), 'The collector has data for 3 of 7 days.'); assert.equal(dinServer('Modelul qwen3 nu e descărcat în Ollama.'), 'The model qwen3 is not downloaded in Ollama.');
  // Noaptea: riscul și rezultatul scrise de calculator, pe lucrări adevărate.
  const doc = N.adaugaTask({ ce: 'Caută prețuri pentru un trepied video' }), oprit = N.adaugaTask({ ce: 'Trimite oferta pe mail clientului' });
  for (const x of [doc.risc, doc.rezultat, oprit.risc]) assert.ok(!DIACRITICE.test(dinServer(x)) && dinServer(x) !== x, x);
  for (const i of N.INTERZISE) assert.equal(dinServer(`cere ${i.nume}: nu se face noaptea, rămâne propunere pentru dimineață`), `needs ${t('srv.n.i.' + i.cod)}: not done at night, stays a suggestion for the morning`, i.cod);
  // Ce scrie Jarvis sau modelul rămâne cum a venit, la fel un acord cu o întrebare liberă sau cu o parte necunoscută.
  for (const liber of ['Am găsit trei oferte bune pentru trepied.', 'Îmi dai voie să fac altceva?', 'Șterg dosarul vechi?', 'Schimb plata pe altceva?', 'Am pus pauză, fiindcă s-a întâmplat ceva în fereastra în care lucrez. Continui?', '', 'Cache npm']) assert.equal(dinServer(liber), liber);
  assert.equal(dinServer(undefined), undefined); assert.equal(dinServer(null), null);
  puneLimba('ro'); for (const x of [...vazute, 'Îmi dai voie să rulez comanda aceasta?', doc.risc]) assert.equal(dinServer(x), x, 'în română textul rămâne exact cel trimis de calculator');
});

let rele = 0; for (const [n, f] of teste) { try { await f(); console.log('  ok   ', n); } catch (e) { rele++; console.log('  RĂU  ', n, '\n', e); } }
rmSync(D, { recursive: true, force: true }); console.log(`\n${teste.length - rele} din ${teste.length} teste trecute.`); process.exit(rele ? 1 : 0);

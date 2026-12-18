// Setările din meniul Setări: valori implicite, verificare și ce are voie să schimbe telefonul.
// Stau în config.json, la `setari`. Tot ce vine din interfață trece pe aici înainte să fie scris.
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { PRIVAT, config, scrieSetari } from './config.mjs';
import { DE_PE_TELEFON_MICI, IMPLICITE_MICI, verificaMici } from './setari-mici.mjs';
import { IMPLICITE_INTERFATA, verificaInterfata } from './interfata.mjs';
import { IMPLICITE_LEGAL, verificaLegal } from './legal-setari.mjs';
import { DE_PE_TELEFON_IDEI, IMPLICITE_IDEI, verificaIdei } from './caracter.mjs';
import { IMPLICITE_MODULE, MODUL } from './web/module.mjs';

export const IMPLICITE = {
  limba: 'ro', tema: 'intunecat', text: 'normal',
  // `ro` și `en`: vocea aleasă pe limbă (gol = o alege Jarvis); `efect`: tratamentul ușor „Jarvis”; `invata`: învață din mers cum vorbești.
  voce: { nume: 'Emil', viteza: 1.05, sensibilitate: 0.5, tasta: '', intrerupere: false, ro: '', en: '', efect: false, invata: true, rapid: false, cuvinte: '', corectura: true },
  mod: 'automat', plata: 'automat', avertizare80: true, cursLei: 4.6, // cât face un dolar în lei, pentru costul arătat și în lei (aproximativ)
  // Piesele pentru lucrul fără internet. Adresele goale înseamnă „nu am așa ceva”; Ollama se caută singur la adresa lui obișnuită.
  local: { ollama: 'http://127.0.0.1:11434', model: '', stt: '', tts: '', pornesteVoce: '', pentruMici: false },
  aplicatiiBlocate: [],
  // Lucrul pe ecranul calculatorului (pc-control.mjs): pornit sau nu, cât de liber, tasta care îl oprește pe loc și semnele de pe ecran.
  pc: { pornit: true, nivel: 'intreaba', tasta: 'Ctrl+Alt+Esc', overlay: true },
  memorie: { rezumate: true, importAuto: true },
  // Localitatea pentru vreme, când nu spune alta (doar orașul, fără coordonate). Se învață o dată din prima cerere de vreme cu un oraș.
  locatie: { oras: '' },
  // Copiile din „Primite” (fișierele trase în chat) mai vechi de atâtea zile pleacă în Coșul de reciclare. 0 = niciodată.
  primite: { zile: 0 },
  notificari: { retea: true, raport: true, plafon: true, sistem: false, acorduri: true },
  // Funcțiile opționale (web/module.mjs), pornite sau oprite din Setări › Funcții.
  module: { ...IMPLICITE_MODULE },
  ...IMPLICITE_MICI, // sunetele și „nu deranja”
  ...IMPLICITE_INTERFATA, // HUD-ul, paleta de comenzi și „Ce e pe ecran” (interfata.mjs)
  ...IMPLICITE_LEGAL, // confidențialitatea și înlocuirile pentru uz comercial (legal-setari.mjs)
  ...IMPLICITE_IDEI, // butoanele TARS, modul mut și însoțitorul: pauze, predare, promisiuni, ciorne, pragul de cost (caracter.mjs)
};
export const TASTE_PC = ['Ctrl+Alt+Esc', 'Ctrl+Alt+Pause', 'Ctrl+Alt+F12', 'Ctrl+Shift+F12', 'Ctrl+Alt+Q', ''];
const ALEGERI = { limba: ['ro', 'en'], tema: ['intunecat', 'luminos', 'sistem'], text: ['mic', 'normal', 'mare'], mod: ['automat', 'internet', 'local'], plata: ['automat', 'api', 'abonament'] };
// De pe telefon nu se pot schimba adresele și comenzile de pe calculator și nici ce ține de memoria de pe el.
const DE_PE_TELEFON = new Set(['limba', 'tema', 'text', 'voce', 'mod', 'plata', 'avertizare80', 'cursLei', 'aplicatiiBlocate', 'notificari', 'local.pentruMici', 'locatie', 'module', ...DE_PE_TELEFON_MICI, ...DE_PE_TELEFON_IDEI]);

export const ZILE_PRIMITE = [0, 7, 30, 90, 365];
const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const uneste = (a, b) => { const r = { ...a }; for (const [k, v] of Object.entries(b ?? {})) if (k in a) r[k] = eObiect(a[k]) ? uneste(a[k], eObiect(v) ? v : {}) : v; return r; };
/** Setările de acum, completate cu valorile implicite. */
// Valorile stocate sunt verificate la încărcare cu aceleași reguli ca la schimbare (QA D11): o temă „roz”, o viteză 9, o adresă Ollama din internet
// sau o comandă a vocii din Descărcări, scrise direct în config.json sau rămase din versiuni vechi, se întorc la valoarea din fabrică.
// Doar valorile care pică verificarea; restul rămân cum le-a ales omul. Rezultatul se ține până se schimbă configurarea.
let cache = { sursa: undefined, setari: null };
function curata(stocat) {
  const brut = uneste(IMPLICITE, stocat ?? {}), bun = structuredClone(brut);
  const trece = (o) => { try { verificaSetari(o, { acum: brut }); return true; } catch { return false; } };
  for (const [k, v] of Object.entries(stocat ?? {})) {
    if (!Object.hasOwn(IMPLICITE, k) || trece({ [k]: brut[k] })) continue;
    if (eObiect(IMPLICITE[k]) && eObiect(brut[k])) { for (const c of Object.keys(brut[k])) if (!trece({ [k]: { [c]: brut[k][c] } })) bun[k][c] = structuredClone(IMPLICITE[k][c]); }
    else bun[k] = structuredClone(IMPLICITE[k]);
  }
  return bun;
}
export const setari = () => { const s = config().setari; if (cache.sursa !== s || !cache.setari) cache = { sursa: s, setari: curata(s) }; return structuredClone(cache.setari); };

const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };
// Doar numere sau cifre scrise: null, gol, true/false și listele nu devin 0, 1 sau 50 în tăcere (QA U14).
export const cifra = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN);
const numar = (v, min, max, nume) => { const n = cifra(v); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nume} trebuie să fie între ${min} și ${max}.`); return Math.round(n * 100) / 100; };
// Serverele locale pot fi doar pe acest calculator sau în rețeaua de acasă: vocea și cererile nu au ce căuta la o adresă din internet.
const LOCALA = /^(127\.\d+\.\d+\.\d+|localhost|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)$/i;
function adresa(v, nume) {
  const t = String(v ?? '').trim().replace(/\/+$/, ''); if (!t) return '';
  let u; try { u = new URL(t); } catch { throw new Error(`${nume}: scrie adresa întreagă, de exemplu http://127.0.0.1:11434.`); }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error(`${nume}: adresa trebuie să înceapă cu http:// sau https://.`);
  if (!LOCALA.test(u.hostname)) throw new Error(`${nume}: merge doar o adresă de pe acest calculator sau din rețeaua ta locală.`);
  return u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, ''));
}

/** Verifică o schimbare parțială și întoarce setările noi, întregi. Aruncă o eroare cu mesaj pentru utilizator. */
/** Locuri în care pot ajunge fișiere scrise de altcineva decât omul: acolo nu se ia o comandă de rulat. */
export function locNesigur(cale) {
  const c = resolve(String(cale ?? '')).toLowerCase(), sub = (d) => !!d && (c + '\\').startsWith(resolve(d).toLowerCase().replace(/\\?$/, '\\'));
  if (/^\\\\/.test(c)) return true; // \\server\share
  const acasa = process.env.USERPROFILE || process.env.HOME || '';
  return [PRIVAT, config().folder && join(config().folder, 'Primite'), process.env.TEMP, process.env.TMP, acasa && join(acasa, 'Downloads'), acasa && join(acasa, 'AppData', 'Local', 'Temp')].some(sub) || /\\(downloads|descarcari|descărcări|temp|primite)\\/.test(c);
}
export function verificaSetari(o, { dePe = 'calculator', acum = setari() } = {}) {
  if (!eObiect(o)) throw new Error('Nu am primit nicio setare.');
  const n = structuredClone(acum), permis = (cheie) => { if (dePe !== 'calculator' && !DE_PE_TELEFON.has(cheie)) throw new Error('Setarea aceasta se schimbă doar de pe calculator.'); };
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(IMPLICITE, k)) throw new Error(`Setare necunoscută: ${String(k).slice(0, 40)}.`);
    if (k !== 'local') permis(k);
    if (ALEGERI[k]) { if (!ALEGERI[k].includes(v)) throw new Error(`„${String(v).slice(0, 30)}” nu e o alegere pentru ${k}.`); n[k] = v; }
    else if (k === 'avertizare80') n[k] = bool(v, 'Avertizarea la 80%');
    else if (k === 'cursLei') { const x = Number(typeof v === 'string' ? v.replace(',', '.') : v); if (typeof v === 'boolean' || v === null || !Number.isFinite(x) || x < 1 || x > 20) throw new Error('Cursul dolarului se dă în lei, între 1 și 20.'); n[k] = Math.round(x * 100) / 100; }
    else if (k === 'aplicatiiBlocate') {
      if (!Array.isArray(v)) throw new Error('Aplicațiile blocate se dau ca listă.');
      n[k] = [...new Set(v.map((x) => String(x).replace(/[^\p{L}\p{N} .+_-]/gu, '').trim().toLowerCase().slice(0, 40)).filter((x) => x.length >= 2))].slice(0, 40);
      // De pe telefon lista doar crește: o aplicație se scoate din blocaj numai de pe calculator (M8).
      if (dePe !== 'calculator' && (acum.aplicatiiBlocate ?? []).some((x) => !n[k].includes(x))) throw new Error('De pe telefon poți doar adăuga aplicații blocate. Le scoți din listă de pe calculator.');
    } else if (k === 'voce') {
      if (!eObiect(v)) throw new Error('Setările de voce nu sunt bune.');
      if (v.nume !== undefined) n.voce.nume = String(v.nume).replace(/[\r\n<>]/g, ' ').trim().slice(0, 80);
      if (v.viteza !== undefined) n.voce.viteza = numar(v.viteza, 0.6, 1.6, 'Viteza vocii');
      if (v.sensibilitate !== undefined) n.voce.sensibilitate = numar(v.sensibilitate, 0.1, 0.9, 'Sensibilitatea');
      if (v.tasta !== undefined) { const t = String(v.tasta).trim(); if (t && !/^(F\d{1,2}|Key[A-Z]|Digit\d|Space|Backquote|ControlRight|AltRight|ShiftRight|Insert|Pause|ScrollLock)$/.test(t)) throw new Error('Tasta aleasă nu poate fi folosită pentru vorbit.'); n.voce.tasta = t; }
      if (v.intrerupere !== undefined) n.voce.intrerupere = bool(v.intrerupere, 'Întreruperea');
      for (const l of ['ro', 'en']) if (v[l] !== undefined) { const x = String(v[l]).trim(); if (!/^[A-Za-z0-9_:-]{0,60}$/.test(x)) throw new Error('Numele vocii nu arată bine.'); n.voce[l] = x; }
      if (v.efect !== undefined) n.voce.efect = bool(v.efect, 'Efectul Jarvis');
      if (v.invata !== undefined) n.voce.invata = bool(v.invata, 'Învățarea vorbirii');
      if (v.rapid !== undefined) n.voce.rapid = bool(v.rapid, 'Opus rapid pe voce'); // cost dublu: oprit din fabrică
      // `cuvinte`: vocabularul scris de om (nume, despărțite prin virgulă); `corectura`: Claude corectează numele auzite greșit (cost mic, doar când textul pare nesigur).
      if (v.cuvinte !== undefined) { const c = String(v.cuvinte).replace(/[<>\r]/g, ' '); if (c.length > 600) throw new Error('Lista de cuvinte e prea lungă (cel mult 600 de litere).'); n.voce.cuvinte = c.trim(); }
      if (v.corectura !== undefined) n.voce.corectura = bool(v.corectura, 'Corectura cu Claude');
    } else if (k === 'local') {
      if (!eObiect(v)) throw new Error('Setările pentru modul local nu sunt bune.');
      for (const c of Object.keys(v)) { if (!Object.hasOwn(IMPLICITE.local, c)) throw new Error('Setare necunoscută pentru modul local.'); permis('local.' + c); }
      if (v.ollama !== undefined) n.local.ollama = adresa(v.ollama, 'Adresa Ollama');
      if (v.stt !== undefined) n.local.stt = adresa(v.stt, 'Adresa pentru recunoașterea vocii');
      if (v.tts !== undefined) n.local.tts = adresa(v.tts, 'Adresa pentru vocea locală');
      if (v.model !== undefined) { const m = String(v.model).trim(); if (m && !/^[\w.:/-]{1,80}$/.test(m)) throw new Error('Numele modelului local nu arată bine.'); n.local.model = m; }
      if (v.pentruMici !== undefined) n.local.pentruMici = bool(v.pentruMici, 'Cererile mici pe local');
      if (v.pornesteVoce !== undefined) {
        const p = String(v.pornesteVoce).trim().replace(/^"|"$/g, '');
        if (p && (!isAbsolute(p) || !/\.(cmd|bat)$/i.test(p) || !existsSync(p))) throw new Error('Comanda de pornire a vocii trebuie să fie calea completă a unui fișier .cmd sau .bat care există.');
        // Nu dintr-un loc în care ajung fișiere de la alții: datele lui Jarvis (fișierele primite), Descărcări, Temp, rețea (R1).
        if (p && locNesigur(resolve(p))) throw new Error('Comanda de pornire a vocii nu poate sta în Descărcări, în Temp, pe rețea sau în fișierele primite de Jarvis. Mut-o într-un folder al tău.');
        n.local.pornesteVoce = p ? resolve(p) : '';
      }
    } else if (k === 'pc') {
      if (!eObiect(v)) throw new Error('Setările pentru controlul calculatorului nu sunt bune.');
      for (const c of Object.keys(v)) if (!Object.hasOwn(IMPLICITE.pc, c)) throw new Error('Setare necunoscută pentru controlul calculatorului.');
      if (v.pornit !== undefined) n.pc.pornit = bool(v.pornit, 'Controlul calculatorului');
      if (v.overlay !== undefined) n.pc.overlay = bool(v.overlay, 'Semnele de pe ecran');
      if (v.nivel !== undefined) { if (!['intreaba', 'autonom'].includes(v.nivel)) throw new Error('Nivelul poate fi „Mă întreabă” sau „Autonom”.'); n.pc.nivel = v.nivel; }
      if (v.tasta !== undefined) { if (!TASTE_PC.includes(v.tasta)) throw new Error('Tasta de oprire aleasă nu poate fi folosită.'); n.pc.tasta = v.tasta; }
    } else if (verificaMici(k, v, n)) { /* sunetele și „nu deranja” */
    } else if (verificaInterfata(k, v, n)) { /* HUD-ul, paleta și tastele lor */
    } else if (k === 'primite') {
      if (!eObiect(v) || !ZILE_PRIMITE.includes(v.zile)) throw new Error('Curățenia din „Primite” poate fi: niciodată, după 7, 30, 90 sau 365 de zile.');
      n.primite.zile = v.zile;
    } else if (verificaLegal(k, v, n)) { /* confidențialitatea */
    } else if (verificaIdei(k, v, n)) { /* reglajele TARS și însoțitorul */
    } else if (k === 'locatie') {
      if (!eObiect(v)) throw new Error('Localitatea nu e bună.');
      if (v.oras !== undefined) n.locatie.oras = String(v.oras).replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    } else if (k === 'module') {
      if (!eObiect(v)) throw new Error('Funcțiile se dau ca listă de pornit și oprit.');
      for (const [c, x] of Object.entries(v)) { if (!MODUL[c]) throw new Error('Funcție necunoscută.'); n.module[c] = bool(x, MODUL[c].nume); }
    } else if (k === 'memorie' || k === 'notificari') {
      if (!eObiect(v)) throw new Error('Setarea nu e bună.');
      for (const [c, x] of Object.entries(v)) { if (!Object.hasOwn(IMPLICITE[k], c)) throw new Error('Setare necunoscută.'); n[k][c] = bool(x, c); }
    }
  }
  return n;
}

/** Verifică, scrie și întoarce setările noi. */
export function puneSetari(o, dePe = 'calculator') { return scrieSetari(verificaSetari(o, { dePe })) && setari(); }

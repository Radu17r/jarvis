// Ce adaugă funcțiile mici în server, într-un singur loc: comenzile paginii, cererile venite de pe telefon prin releu și ceasurile lor.
// server.mjs le leagă cu câte o linie; logica stă în fișierele fiecărei funcții.
import { basename, dirname, resolve } from 'node:path';
import { cheia, dinInterfata, ps, reciteste, scrieCheia } from './config.mjs';
import { alegeFisier } from './alegeri-native.mjs';
import { exporta, pornesteCopie, puneCopie, restaureaza, stareCopie } from './copie.mjs';
import { LIMITE, pentruEcran, primesteBucata, primesteCale, primesteFlux } from './fisiere.mjs';
import { pornesteLiniste, puneCalendar, stareLiniste } from './liniste.mjs';
import { stareMotoare } from './motoare.mjs';
import { setari } from './setari.mjs';
import { COMENZI_EVIDENTA, costuriCuBugete, dePeTelefonEvidenta, pornesteEvidenta } from './evidenta-server.mjs';
import { lucrari } from './lucrari.mjs';

let anunta = () => {}; // semnul pentru toate ecranele, primit de la server în pornesteMici

// După restaurare: configurarea se recitește; pe un calculator fără motorul din copie, pașii de configurare se deschid din nou, ca să-l descarce.
async function dupaRestaurare() {
  const c = reciteste();
  if (c.gata && c.motor && !(await stareMotoare())[c.motor]?.instalat) dinInterfata({ gata: false });
  anunta({ tip: 'setari', setari: setari() });
}

/** Comenzile POST ale paginii de pe calculator: (corp, res, json, req) → răspuns. */
export const COMENZI_MICI = {
  ...COMENZI_EVIDENTA, // clienții, bugetele și gustul (evidenta-server.mjs)
  '/api/costuri': async (b, res, json) => json(res, 200, costuriCuBugete()),
  // Fără nimic: starea „nu deranja”. Cu `calendar` sau `cuvinte`: schimbă sursa filmărilor (doar de aici, de pe calculator).
  '/api/liniste': async (b, res, json) => json(res, 200, { tip: 'liniste', liniste: b.calendar !== undefined || b.cuvinte !== undefined ? await puneCalendar(b) : stareLiniste({ pc: true }) }),
  // Fișierele trase în chat. La „urca” corpul cererii e chiar fișierul (serverul nu îl citește ca JSON), iar numele vine în antet.
  '/api/fisier/urca': async (_, res, json, req) => {
    if (Number(req.headers['content-length']) > LIMITE.pc) { req.resume(); throw new Error('Fișierul e prea mare pentru tras în chat. Alege-l de pe disc cu agrafa: rămâne unde e.'); }
    let nume = 'fisier'; try { nume = decodeURIComponent(String(req.headers['x-nume'] ?? '')).slice(0, 300); } catch {}
    json(res, 200, { fisier: pentruEcran(await primesteFlux(req, { nume })) });
  },
  '/api/fisier/alege': async (_, res, json) => {
    const ales = (await alegeFisier('Alege fișierele pentru Jarvis', '', { multi: true })).join('\n');
    json(res, 200, { fisiere: ales.split(/\r?\n/).filter(Boolean).slice(0, LIMITE.cate).map((c) => pentruEcran(primesteCale(c))) });
  },
  // Copia de siguranță: doar de aici, de pe calculator. Parola vine de la pagina de pe același calculator și nu se scrie nicăieri.
  '/api/copie': async (b, res, json) => json(res, 200, Object.keys(b).length ? puneCopie(b) : stareCopie()),
  '/api/copie/export': async (b, res, json) => json(res, 200, exporta({ parola: b.parola, chei: b.chei === true ? { claude: await cheia('claude'), chatgpt: await cheia('chatgpt') } : null })),
  '/api/copie/alege': async (b, res, json) => { const f = await alegeFisier('Alege copia de siguranță Jarvis', 'Copie Jarvis (*.zip)|*.zip'); if (f) COPII_ALESE.add(cheieCale(f)); json(res, 200, { fisier: f }); },
  '/api/copie/restaureaza': async (b, res, json) => json(res, 200, await restaureaza({ fisier: copiePermisa(b.fisier), parola: b.parola, scrieCheia, dupa: dupaRestaurare })),
};

// Restaurarea ia doar o copie aleasă de om cu fereastra „Alege…” sau una din folderul copiilor lui Jarvis, nu orice cale primită în cerere (QA S-H2):
// un alt program cu cheia locală nu poate pune la loc o „copie” pregătită de el, de oriunde de pe disc.
const COPII_ALESE = new Set(), cheieCale = (f) => resolve(String(f ?? '').trim().replace(/^"|"$/g, '')).toLowerCase();
function copiePermisa(f) {
  const c = String(f ?? '').trim().replace(/^"|"$/g, ''); if (!c) return c;
  const k = cheieCale(c), folder = stareCopie().folder, din = folder && dirname(k) === resolve(folder).toLowerCase() && basename(k).endsWith('.zip');
  if (!COPII_ALESE.has(k) && !din) throw Object.assign(new Error('Alege copia cu butonul „Alege…”: din motive de siguranță pun la loc doar o copie aleasă așa sau una din folderul copiilor.'), { status: 400 });
  return c;
}

/** Cererile venite de pe telefon. Întoarce true dacă a răspuns. De aici se poate doar citi și atașa fișiere la o cerere. */
export async function dePeTelefon(c, emite) {
  if (c.tip === 'costuri') { emite(costuriCuBugete()); return true; }
  if (c.tip === 'lucrari') { emite({ tip: 'lucrari', lista: lucrari.lista() }); return true; } // tabla de lucrări, pentru widgetul de pe telefon
  if (c.tip === 'liniste') { emite({ tip: 'liniste', liniste: stareLiniste() }); return true; }
  if (c.tip === 'fisier') { emite({ tip: 'fisier', ...primesteBucata(c) }); return true; } // o bucată dintr-un fișier atașat de pe telefon
  return dePeTelefonEvidenta(c, emite); // clienții, bugetele și gustul
}

/** Ceasurile funcțiilor mici. Nu pornesc în teste (JARVIS_FARA_CEASURI). */
export function pornesteMici({ semnaleaza, anunta: spune }) {
  anunta = semnaleaza; pornesteEvidenta({ anunta: spune, semnaleaza });
  if (process.env.JARVIS_FARA_CEASURI) return;
  pornesteLiniste(semnaleaza); pornesteCopie();
}

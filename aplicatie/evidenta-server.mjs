// Lipiciul dintre server și cele trei lucruri de studio: clienții, bugetele pe proiect și gustul învățat.
// mici-server.mjs le leagă cu câte o linie: comenzile paginii, cererile de pe telefon, ceasul amintirilor. Logica stă în fișierele fiecăruia.
import { ps } from './config.mjs';
import * as B from './bugete.mjs';
import * as K from './clienti.mjs';
import * as G from './gust.mjs';
import { costuri } from './costuri.mjs';
import { setari } from './setari.mjs';
import { ultimaSocoteala } from './ore-proiect.mjs';

const doarPC = (pePC) => { if (!pePC) throw new Error('Asta se face doar de pe calculator.'); };
const obiect = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
let anuntaEvidenta = null, semn = () => {}; // semnul pentru toate ecranele: foaia deschisă pe alt ecran se reîncarcă

/* ---------- Clienții ---------- */
// Orele și tariful real pe oră ale fiecărui proiect (Teren, ore-proiect.mjs), din ultima socoteală.
const cuOre = (p) => ({ ...p, ore: ultimaSocoteala() ?? [] });
/** Toate cererile foii Clienți. Fiecare schimbare întoarce foaia întreagă. De pe telefon nu se aduc tabele și nu se văd căile contractelor. */
export function cereClienti(ce, date, dePe = 'calculator', acum = Date.now()) {
  const pePC = dePe === 'calculator'; date = obiect(date);
  if (ce === 'stare') return cuOre(K.pagina({ acum, pePC }));
  if (ce === 'ciorna') return { tip: 'clienti', ciorna: K.ciorna(date, acum) };
  if (ce === 'importa') { doarPC(pePC); const r = date.cale ? K.importaFisier(date.cale, { acum }) : K.importa(String(date.text ?? '').slice(0, 1048576), { acum }); semn({ tip: 'clienti' }); return { ...cuOre(K.pagina({ acum, pePC })), import: r }; }
  if (!K.eSchimbare(ce)) throw new Error('Cerere necunoscută.');
  K.schimba(ce, date, { acum, pePC }); semn({ tip: 'clienti' }); return cuOre(K.pagina({ acum, pePC }));
}

/* ---------- Bugetele pe proiect ---------- */
/** Datele panoului de costuri, cu bugetele pe proiect și pe client. */
export const costuriCuBugete = (acum = new Date()) => B.cuBugete(costuri({ acum: new Date(acum) }));
/** Cererile secțiunii de bugete din panoul Costuri. Fiecare schimbare întoarce panoul întreg și verifică pragul de 80%. */
export function cereBugete(ce, date, acum = Date.now()) {
  if (ce !== 'stare') { B.schimba(ce, obiect(date), { acum }); semn({ tip: 'bugete' }); try { verificaBugete({ acum }); } catch { /* anunțul nu oprește salvarea */ } }
  return { tip: 'bugete', costuri: costuriCuBugete(acum) };
}
/** Anunță o dată pe ciclu proiectele ajunse la 80% din buget și pe cele care l-au depășit. Ține cont de setarea „avertizare la 80%”. */
export function verificaBugete({ anunta = anuntaEvidenta, acum = Date.now() } = {}) {
  if (!setari().avertizare80) return null;
  const c = costuriCuBugete(acum), noi = B.deAnuntat(c); if (!noi.length) return null;
  const text = 'Buget: ' + noi.map(B.textBuget).join(' ');
  B.marcheazaAnuntate(noi, c.start); anunta?.(text, { panou: 'costuri' }); return text;
}
/* ---------- Gustul învățat ---------- */
/** Cererile foii Gust. De pe telefon se văd regulile și se pot confirma, șterge sau adăuga; fișierul de gust se alege și se schimbă doar de pe calculator. */
export function cereGust(ce, date, dePe = 'calculator', acum = Date.now()) {
  const pePC = dePe === 'calculator'; date = obiect(date);
  if (ce === 'aproba') { doarPC(pePC); const r = G.aplicaPropunere(date.chei, { aprobat: date.aprobat === true, pePC, acum }); semn({ tip: 'gust' }); return { ...G.pagina({ pePC, acum }), adaugate: r.adaugate }; }
  if (ce !== 'stare') { if (!G.eSchimbare(ce)) throw new Error('Cerere necunoscută.'); G.schimba(ce, ce === 'noteaza' ? { ...date, explicit: true, sursa: 'om' } : date, { acum, pePC }); semn({ tip: 'gust' }); }
  return G.pagina({ pePC, acum });
}
/** Regulile de gust pentru cererea unui agent (montaj, fotografie); gol pentru ceilalți. */
export const gustPentruAgent = (id) => { try { return G.textPentruAgent(id); } catch { return ''; } };
/** Regulile sigure, pentru propunerile turei de noapte. */
export const gustPentruPropuneri = () => G.pentruPropuneri();
/** Uneltele lui Jarvis pentru clienți, bugete și gust, la ambele motoare și la modelul local. */
export const unelteEvidenta = () => [...K.unelteClienti(), ...B.unelteBugete(() => costuri()), ...G.unelteGust()];

/* ---------- Ce se leagă în server ---------- */
const ALEGE = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d = New-Object Windows.Forms.OpenFileDialog; $d.Title = '{titlu}'; $d.Filter = '{filtru}'; if ($d.ShowDialog($f) -eq 'OK') { $d.FileName }";
const alege = (titlu, filtru) => ps(ALEGE.replace('{titlu}', titlu).replace('{filtru}', filtru), '', 300_000);
/** Comenzile POST ale paginii de pe calculator: (corp, res, json) → răspuns. */
export const COMENZI_EVIDENTA = {
  '/api/clienti': async (b, res, json) => json(res, 200, cereClienti(String(b.ce ?? 'stare'), b.date, 'calculator')),
  // Fereastra Windows de ales un fișier: tabelul de adus sau contractul unui proiect (se ține minte doar calea).
  '/api/bugete': async (b, res, json) => json(res, 200, cereBugete(String(b.ce ?? 'stare'), b.date)),
  '/api/gust': async (b, res, json) => json(res, 200, cereGust(String(b.ce ?? 'stare'), b.date, 'calculator')),
  '/api/gust/alege': async (b, res, json) => json(res, 200, { fisier: await alege('Alege fișierul de gust', 'Text (*.md;*.txt)|*.md;*.txt') }),
  '/api/clienti/alege': async (b, res, json) => json(res, 200, { fisier: b.fel === 'contract' ? await alege('Alege contractul', 'Documente (*.pdf;*.docx;*.doc;*.odt)|*.pdf;*.docx;*.doc;*.odt|Toate fișierele (*.*)|*.*') : await alege('Alege tabelul cu clienți', 'Tabele (*.csv;*.tsv;*.md;*.txt)|*.csv;*.tsv;*.md;*.txt') }),
};
/** Cererile venite de pe telefon. Întoarce true dacă a răspuns; o eroare ajunge pe telefon ca mesaj. */
export async function dePeTelefonEvidenta(c, emite) {
  const raspunde = (f) => { try { emite(f()); } catch (e) { emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } return true; };
  if (c.tip === 'clienti') return raspunde(() => cereClienti(String(c.ce ?? 'stare'), c.date, 'telefon'));
  if (c.tip === 'gust') return raspunde(() => cereGust(String(c.ce ?? 'stare'), c.date, 'telefon'));
  if (c.tip === 'bugete') return raspunde(() => cereBugete(String(c.ce ?? 'stare'), c.date));
  return false;
}

/* ---------- Briefingul de dimineață ---------- */
/** Secțiunile adăugate la briefing: [{ titlu, linii, scurt }]. Cele goale nu apar. */
export function sectiuniBrief(acum = Date.now()) {
  const s = [], amintiri = K.deAmintit(acum);
  if (amintiri.length) { const urgente = amintiri.filter((x) => x.urgent).length; s.push({ titlu: 'Clienți', linii: amintiri.slice(0, 12).map((x) => '- ' + K.textAmintire(x)), scurt: urgente ? `La clienți ai ${urgente === 1 ? 'un lucru' : urgente + ' lucruri'} pentru azi.` : '' }); }
  const strans = costuriCuBugete(acum).bugete.proiecte.filter((p) => p.stare === 'aproape' || p.stare === 'depasit');
  if (strans.length) s.push({ titlu: 'Bugete', linii: strans.slice(0, 8).map((p) => '- ' + B.textBuget(p)), scurt: strans.some((p) => p.stare === 'depasit') ? 'Un proiect a depășit bugetul lunii.' : '' });
  return s;
}

/* ---------- Ceasul amintirilor ---------- */
/** Ce e de anunțat acum: un singur mesaj cu amintirile noi. Între 8 și 21, ca o scadență să nu sune noaptea. Fără efect dacă nu e nimic nou. */
export function verificaAmintiri({ anunta, acum = Date.now() } = {}) {
  const ora = new Date(acum).getHours(); if (ora < 8 || ora >= 21) return null;
  const noi = K.deAnuntat(acum); if (!noi.length) return null;
  const text = `Clienți: ${noi.slice(0, 6).map(K.textAmintire).join(' ')}${noi.length > 6 ? ` Și încă ${noi.length - 6}, în foaia Clienți.` : ''}`;
  K.marcheazaAnuntate(noi.map((x) => x.cheie), acum); anunta?.(text, { panou: 'clienti' }); return text;
}
/** Pornește ceasurile. `anunta` pune un mesaj în conversație pe toate ecranele (și ca notificare pe telefon); `semnaleaza` doar împrospătează foile deschise. */
export function pornesteEvidenta({ anunta, semnaleaza, jurnal = console.error } = {}) {
  if (semnaleaza) semn = semnaleaza; if (anunta) anuntaEvidenta = anunta;
  if (process.env.JARVIS_FARA_CEASURI) return;
  const verifica = () => { try { verificaAmintiri({ anunta }); } catch (e) { jurnal(e); } try { verificaBugete({ anunta }); } catch (e) { jurnal(e); } };
  setTimeout(verifica, 90_000).unref(); setInterval(verifica, 15 * 60_000).unref();
}

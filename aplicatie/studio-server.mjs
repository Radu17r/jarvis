// Lipiciul dintre server și cele trei lucruri de studio: clienții, bugetele pe proiect și gustul învățat.
// mici-server.mjs le leagă cu câte o linie: comenzile paginii, cererile de pe telefon, ceasul amintirilor. Logica stă în fișierele fiecăruia.
import { ps } from './config.mjs';
import * as K from './clienti.mjs';

const doarPC = (pePC) => { if (!pePC) throw new Error('Asta se face doar de pe calculator.'); };
const obiect = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
let semn = () => {}; // semnul pentru toate ecranele: foaia deschisă pe alt ecran se reîncarcă

/* ---------- Clienții ---------- */
/** Toate cererile foii Clienți. Fiecare schimbare întoarce foaia întreagă. De pe telefon nu se aduc tabele și nu se văd căile contractelor. */
export function cereClienti(ce, date, dePe = 'calculator', acum = Date.now()) {
  const pePC = dePe === 'calculator'; date = obiect(date);
  if (ce === 'stare') return K.pagina({ acum, pePC });
  if (ce === 'ciorna') return { tip: 'clienti', ciorna: K.ciorna(date, acum) };
  if (ce === 'importa') { doarPC(pePC); const r = date.cale ? K.importaFisier(date.cale, { acum }) : K.importa(String(date.text ?? '').slice(0, 1048576), { acum }); semn({ tip: 'clienti' }); return { ...K.pagina({ acum, pePC }), import: r }; }
  if (!K.eSchimbare(ce)) throw new Error('Cerere necunoscută.');
  K.schimba(ce, date, { acum, pePC }); semn({ tip: 'clienti' }); return K.pagina({ acum, pePC });
}

/* ---------- Ce se leagă în server ---------- */
const ALEGE = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d = New-Object Windows.Forms.OpenFileDialog; $d.Title = '{titlu}'; $d.Filter = '{filtru}'; if ($d.ShowDialog($f) -eq 'OK') { $d.FileName }";
const alege = (titlu, filtru) => ps(ALEGE.replace('{titlu}', titlu).replace('{filtru}', filtru), '', 300_000);
/** Comenzile POST ale paginii de pe calculator: (corp, res, json) → răspuns. */
export const COMENZI_STUDIO = {
  '/api/clienti': async (b, res, json) => json(res, 200, cereClienti(String(b.ce ?? 'stare'), b.date, 'calculator')),
  // Fereastra Windows de ales un fișier: tabelul de adus sau contractul unui proiect (se ține minte doar calea).
  '/api/clienti/alege': async (b, res, json) => json(res, 200, { fisier: b.fel === 'contract' ? await alege('Alege contractul', 'Documente (*.pdf;*.docx;*.doc;*.odt)|*.pdf;*.docx;*.doc;*.odt|Toate fișierele (*.*)|*.*') : await alege('Alege tabelul cu clienți', 'Tabele (*.csv;*.tsv;*.md;*.txt)|*.csv;*.tsv;*.md;*.txt') }),
};
/** Cererile venite de pe telefon. Întoarce true dacă a răspuns; o eroare ajunge pe telefon ca mesaj. */
export async function dePeTelefonStudio(c, emite) {
  const raspunde = (f) => { try { emite(f()); } catch (e) { emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } return true; };
  if (c.tip === 'clienti') return raspunde(() => cereClienti(String(c.ce ?? 'stare'), c.date, 'telefon'));
  return false;
}

/* ---------- Briefingul de dimineață ---------- */
/** Secțiunile adăugate la briefing: [{ titlu, linii, scurt }]. Cele goale nu apar. */
export function sectiuniBrief(acum = Date.now()) {
  const s = [], amintiri = K.deAmintit(acum);
  if (amintiri.length) { const urgente = amintiri.filter((x) => x.urgent).length; s.push({ titlu: 'Clienți', linii: amintiri.slice(0, 12).map((x) => '- ' + K.textAmintire(x)), scurt: urgente ? `La clienți ai ${urgente === 1 ? 'un lucru' : urgente + ' lucruri'} pentru azi.` : '' }); }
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
export function pornesteStudio({ anunta, semnaleaza, jurnal = console.error } = {}) {
  if (semnaleaza) semn = semnaleaza;
  if (process.env.JARVIS_FARA_CEASURI) return;
  const verifica = () => { try { verificaAmintiri({ anunta }); } catch (e) { jurnal(e); } };
  setTimeout(verifica, 90_000).unref(); setInterval(verifica, 15 * 60_000).unref();
}

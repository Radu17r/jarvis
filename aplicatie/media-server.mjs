// Studio, legat de server într-un singur loc: randările, previzualizarea pe telefon, spațiul pe discuri și modul filmare.
// server.mjs îl leagă cu câteva rânduri; logica stă în randari.mjs, previzualizare.mjs, disc.mjs și filmare.mjs.
import { ps } from './config.mjs';
import * as D from './disc.mjs';
import * as F from './filmare.mjs';
import { lucrari } from './lucrari.mjs';
import { linisteActiva, reincarcaCalendar, stareLiniste } from './liniste.mjs';
import { puneSetariMedia, setariMedia } from './media-setari.mjs';
import * as P from './previzualizare.mjs';
import * as R from './randari.mjs';
import { setari } from './setari.mjs';
import { prognoza } from './unelte.mjs';

// Telefonul trimite prin releu cererea `media` cu `ce` și `date` (releu-pc.mjs lasă să treacă doar aceste câmpuri).
// De pe telefon se poate vedea tot și se pot face lucrurile care nu cer o cale de pe calculator.
const DE_PE_TELEFON = new Set(['stare', 'previz-fa', 'previz-nota', 'previz-aproba', 'previz-sterge', 'previz-link', 'disc-cauta', 'filmare-bifa', 'filmare-lista', 'filmare-vreme']);

let semnaleaza = () => {}, anunta = () => {}, intreaba = null, ceasuri = [], calendarCache = { ev: [], eroare: '' };
const calendar = () => { const l = stareLiniste({ pc: true }); return { are: l.areCalendar, cuvinte: l.cuvinte, ev: calendarCache.ev ?? [], eroare: l.eroare }; };
const reciteste = async () => { try { calendarCache = await reincarcaCalendar(); } catch {} };
const discPrincipal = () => { const st = D.stareDisc(); return st.discuri.find((d) => d.disc === st.principal) ?? null; };
const pc = (dePe) => dePe === 'calculator';
const doarPC = (dePe) => { if (!pc(dePe)) throw new Error('Asta se face doar de pe calculator.'); };
const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** Tot ce arată Studioul. Căile de pe calculator ajung doar la pagina de pe calculator. */
export async function stareMedia(dePe = 'calculator') {
  const s = setariMedia(), cuCai = pc(dePe);
  return { tip: 'media', ffmpeg: await P.areFfmpeg(), lan: s.previz.lan && !!P.adresaLocala(undefined, { siNeprivata: s.previz.lanNeprivat }), retea: P.reteaLocala(),
    randari: { lista: R.randari({ cuCai }), programe: R.programeActive(), foldere: cuCai ? s.randari.foldere : s.randari.foldere.map((f) => ({ nume: f.nume })), pornit: s.randari.pornit },
    previz: P.previzualizari({ cuCai }), disc: { ...D.stareDisc({ s: s.disc }), propuneri: D.ultimelePropuneri() },
    filmare: { ...F.stareFilmare({ calendar }), nuDeranja: setari().nuDeranja.calendar === true },
    setari: cuCai ? s : { ...s, randari: { ...s.randari, foldere: [] } } };
}
const laPreviz = (p) => semnaleaza({ tip: 'media', ce: 'previz', id: p.id, stare: p.stare, progres: p.progres });
/** Pornește o previzualizare și anunță când e gata. `sursa` lipsă = ultimul export terminat. */
async function faPreviz({ sursa, proiect, randare, anuntaLaSfarsit = true } = {}) {
  const cale = sursa || (randare ? R.randare(String(randare))?.cale : R.ultimulExport()?.cale);
  if (!cale) throw new Error(randare ? 'Randarea aceasta nu mai e pe listă.' : 'Nu am încă niciun export terminat în dosarele urmărite. Dă-mi calea unui clip.');
  const p = await P.faPrevizualizare({ sursa: cale, proiect }, { laSchimbare: laPreviz });
  laPreviz(p);
  if (anuntaLaSfarsit) p.gata.then(() => anunta(p.stare === 'gata' ? `Previzualizarea pentru „${p.nume}” e gata. O vezi în Studio › Previzualizări, unde poți aproba sau lăsa observații.` : `Nu am reușit previzualizarea pentru „${p.nume}”: ${p.eroare}`, { panou: 'media-previz' }));
  return p;
}

/** Toate cererile Studioului, de pe calculator și de pe telefon. Aruncă erori cu mesaj pentru utilizator. */
export async function cere(ce, date = {}, dePe = 'calculator') {
  if (!eObiect(date)) date = {};
  if (!pc(dePe) && !DE_PE_TELEFON.has(ce)) throw new Error('Asta se face doar de pe calculator.');
  if (ce === 'stare') { await reciteste(); return stareMedia(dePe); }
  if (ce === 'setari') { const inainte = setariMedia(); puneSetariMedia(date.pune); if (JSON.stringify(inainte.filmare.lista) !== JSON.stringify(setariMedia().filmare.lista)) F.uitaBifele(); await P.legaturaLan().catch(() => null); semnaleaza({ tip: 'media', ce: 'setari' }); return stareMedia(dePe); }
  if (ce === 'folder-alege') {
    const f = await ps("Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d = New-Object Windows.Forms.FolderBrowserDialog; $d.Description = 'Alege folderul în care apar exporturile'; if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath }", '', 300_000);
    if (f) puneSetariMedia({ randari: { foldere: [...setariMedia().randari.foldere, { cale: f, nume: String(date.nume ?? '') }] } });
    semnaleaza({ tip: 'media', ce: 'setari' }); return stareMedia(dePe);
  }
  if (ce === 'clip-alege') return { tip: 'media', fisier: await ps("Add-Type -AssemblyName System.Windows.Forms; $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; $d = New-Object Windows.Forms.OpenFileDialog; $d.Title = 'Alege clipul pentru previzualizare'; $d.Filter = 'Clipuri|*.mp4;*.mov;*.mxf;*.mkv;*.avi;*.webm|Toate|*.*'; if ($d.ShowDialog($f) -eq 'OK') { $d.FileName }", '', 300_000) };
  if (ce === 'previz-fa') { if (!pc(dePe) && (date.sursa || date.proiect)) doarPC(dePe); const p = await faPreviz({ sursa: date.sursa, proiect: date.proiect, randare: date.randare, anuntaLaSfarsit: date.anunta !== false }); return { ...(await stareMedia(dePe)), facut: p.id }; }
  if (ce === 'previz-nota') { const p = P.adaugaNota(date.id, { tc: date.tc, text: date.text }, dePe); semnaleaza({ tip: 'media', ce: 'previz', id: p.id, stare: p.stare }); return { tip: 'media', previz: P.previzualizari({ cuCai: pc(dePe) }) }; }
  if (ce === 'previz-aproba') { const p = P.aproba(date.id, dePe); semnaleaza({ tip: 'media', ce: 'previz', id: p.id, stare: p.stare }); anunta(`Ai aprobat „${p.nume}”${p.note.length ? `, cu ${p.note.length === 1 ? 'o observație' : p.note.length + ' observații'}` : ''}.${p.fisierNote ? ' Am notat în ' + p.fisierNote : ''}`, { panou: 'media-previz' }); return { tip: 'media', previz: P.previzualizari({ cuCai: pc(dePe) }) }; }
  if (ce === 'previz-sterge') { P.stergePrevizualizare(String(date.id ?? '')); semnaleaza({ tip: 'media', ce: 'previz' }); return { tip: 'media', previz: P.previzualizari({ cuCai: pc(dePe) }) }; }
  if (ce === 'previz-link') return { tip: 'media', link: await P.linkLan(date.id) };
  if (ce === 'disc-cauta') { D.cautaPropuneri(date.disc, { laSfarsit: () => semnaleaza({ tip: 'media', ce: 'disc-propuneri' }) }); return stareMedia(dePe); }
  if (ce === 'filmare-bifa') { const bife = F.bifeaza(String(date.cheie ?? ''), Number(date.i), date.v === true); semnaleaza({ tip: 'media', ce: 'filmare' }); return { tip: 'media', bife }; }
  if (ce === 'filmare-lista') { puneSetariMedia({ filmare: { lista: date.lista } }); F.uitaBifele(); semnaleaza({ tip: 'media', ce: 'filmare' }); return stareMedia(dePe); }
  if (ce === 'filmare-vreme') { await reciteste(); await F.improspateazaVremea({ calendar, vreme: prognoza }); return stareMedia(dePe); }
  // Pentru unealta lui Jarvis: starea pe scurt, ca text.
  if (ce === 'rezumat') { await reciteste(); return { tip: 'media', text: rezumat(await stareMedia('calculator')) }; }
  throw new Error('Cerere necunoscută pentru Studio.');
}

/** Starea Studioului pe scurt, pentru model: randările, discurile, filmarea următoare, previzualizările. */
export function rezumat(st) {
  const r = [], lucru = st.randari.lista.filter((x) => ['lucru', 'blocat'].includes(x.stare)), gata = st.randari.lista.filter((x) => x.stare === 'gata').slice(0, 5);
  r.push('Randări: ' + (st.randari.foldere.length ? (lucru.length ? lucru.map((x) => `${x.nume} (${x.stare === 'blocat' ? 'stă pe loc' : 'în lucru'}, ${R.marimeText(x.marime)})`).join('; ') : 'nimic în lucru') + (gata.length ? '. Ultimele terminate: ' + gata.map((x) => `${x.nume} (${R.marimeText(x.marime)}${x.durata ? ', ' + R.durataText(x.durata) : ''})`).join('; ') : '') : 'niciun dosar urmărit; se aleg din Studio › Randări') + '.');
  r.push('Discuri: ' + st.disc.discuri.map((d) => `${d.disc} ${Math.round(d.liber / 1073741824)} GB liberi din ${Math.round(d.total / 1073741824)}${d.nivel !== 'ok' ? ' (sub prag)' : ''}${d.disc === st.disc.principal ? `, ~${d.ore} ore de filmare 4K la ${st.disc.bitrate} Mbps` : ''}`).join('; ') + '.');
  const u = st.filmare.urmatoarea; r.push('Filmare: ' + (u ? `„${u.titlu}”, ${new Date(u.de).toLocaleString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}${u.loc ? ', ' + u.loc : ''}${u.vreme ? '. ' + u.vreme.text + ' ' + u.vreme.filmare : ''}` : st.filmare.areCalendar ? 'nicio filmare în calendar în următoarele 30 de zile' : 'niciun calendar pus (Setări › Notificări › Nu deranja)') + '.');
  if (st.previz.length) r.push('Previzualizări: ' + st.previz.slice(0, 5).map((p) => `${p.nume} (${p.stare === 'gata' ? (p.aprobat ? 'aprobat' : 'așteaptă aprobarea') + (p.note.length ? `, observații: ${p.note.length}` : '') : p.stare === 'lucru' ? 'se face' : 'nereușită'})`).join('; ') + '.');
  return r.join('\n');
}

/* ---------- Ce se întâmplă când un export se termină ---------- */
// Exporturile urmărite apar și pe tabla de lucrări (HUD, paletă, widgetul de pe telefon). Cât durează nu se știe dinainte, deci fără procent.
const PE_TABLA = { inceput: 'ruleaza', reluat: 'ruleaza', blocat: 'ruleaza', gata: 'gata', esuat: 'eroare', anulat: 'oprit' };
function peTabla(e) {
  const stare = PE_TABLA[e.fel], id = 'randare:' + e.rand?.id; if (!stare || !e.rand?.id) return;
  if (e.fel === 'anulat' && !lucrari.lista().some((l) => l.id === id)) return; // un fișier dispărut despre care tabla nu știa nimic
  lucrari.pune({ id, fel: 'randare', titlu: e.rand.nume, stare, detalii: e.fel === 'blocat' ? 'stă pe loc' : e.fel === 'esuat' ? 'export eșuat' : e.rand.marime ? R.marimeText(e.rand.marime) : '' });
}
function laRandare(e) {
  try { peTabla(e); } catch (x) { console.error(x); }
  semnaleaza({ tip: 'media', ce: 'randari', fel: e.fel, id: e.rand.id });
  const text = R.textEveniment(e); if (!text) return;
  anunta(text, { panou: 'media-randari' });
  // Un clip terminat: întrebarea despre previzualizare vine ca un card de acord, deci pe telefon ca notificare cu Da și Nu. Cât e „Nu deranja”, rămâne doar anunțul.
  if (e.fel !== 'gata' || !R.eVideo(e.rand.cale) || !intreaba || !setariMedia().randari.intreaba || linisteActiva()) return;
  P.areFfmpeg().then((are) => { if (!are) return;
    intreaba({ text: `Previzualizare pe telefon: ${e.rand.nume}`, titlu: 'Fac o previzualizare pentru telefon?', detalii: `${e.rand.nume}\n${R.marimeText(e.rand.marime)}${e.rand.durata ? ', ' + R.durataText(e.rand.durata) : ''}\n\nFac o copie mică (720p), în folderul lui Jarvis. Clipul și proiectul rămân neatinse.`, motiv: 'export terminat', unealta: 'previzualizare',
      altfel: 'Bine, fără previzualizare. O poți cere oricând din Studio › Randări.',
      fa: async () => { const p = await faPreviz({ randare: e.rand.id, anuntaLaSfarsit: false }); await p.gata; return p.stare === 'gata' ? `Previzualizarea pentru „${p.nume}” e gata. O vezi în Studio › Previzualizări, unde poți aproba sau lăsa observații.` : `Nu am reușit previzualizarea: ${p.eroare}`; } });
  }).catch((x) => console.error(x));
}

/* ---------- Legăturile cu serverul ---------- */
/** Comenzile POST ale paginii de pe calculator: (corp, res, json) → răspuns. */
export const COMENZI_MEDIA = {
  '/api/media': async (b, res, json) => json(res, 200, await cere(String(b.ce ?? ''), b.date, 'calculator')),
  // O bucată din previzualizare, ca octeți, pentru playerul paginii de pe calculator.
  '/api/media/segment': async (b, res) => { const o = P.segment(b.id, Number(b.seg)); res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': o.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(o); },
};
/** Cererile venite de pe telefon. Întoarce true dacă a răspuns. Bucățile previzualizării pleacă pe rând, cât încap într-un plic al releului. */
export async function dePeTelefonMedia(c, emite) {
  if (c.tip !== 'media') return false;
  try {
    if (c.ce === 'segment') {
      const o = P.segment(c.date?.id, Number(c.date?.seg)), din = Math.max(1, Math.ceil(o.length / P.LIMITE.bucata));
      for (let i = 0; i < din; i++) emite({ tip: 'media-bucata', id: c.date.id, seg: Number(c.date.seg), parte: i, din, date: o.subarray(i * P.LIMITE.bucata, (i + 1) * P.LIMITE.bucata).toString('base64') });
    } else emite(await cere(String(c.ce ?? ''), c.date, 'telefon'));
  } catch (e) { emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); }
  return true;
}
/** Ceasurile Studioului. `intreabaSiFa` vine din sesiune.mjs. Nu pornesc în teste (JARVIS_FARA_CEASURI). */
export function pornesteMedia({ semnaleaza: s, anunta: a, intreabaSiFa = null }) {
  semnaleaza = s; anunta = a; intreaba = intreabaSiFa;
  if (process.env.JARVIS_FARA_CEASURI) return;
  ceasuri = [R.pornesteRandari({ laEveniment: laRandare, proba: P.proba }), D.pornesteDisc({ semnaleaza, anunta }),
    F.pornesteFilmare({ calendar, vreme: prognoza, disc: discPrincipal, anunta: (t, x) => { anunta(t, x); semnaleaza({ tip: 'media', ce: 'filmare' }); } })];
  reciteste(); setInterval(reciteste, 10 * 60_000).unref();
  P.legaturaLan().catch((e) => console.error(e));
}
export const opresteMedia = () => { for (const c of ceasuri) c.opreste(); ceasuri = []; };
export const _test = { laRandare, pune: (o) => { semnaleaza = o.semnaleaza ?? semnaleaza; anunta = o.anunta ?? anunta; intreaba = o.intreaba ?? null; } };

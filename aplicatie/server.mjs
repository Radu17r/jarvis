// Serverul local al lui Jarvis. Ascultă doar pe acest calculator; telefonul ajunge aici prin releu, criptat.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adresaIntrare, areAcces, cheieLocala, intra } from './acces-local.mjs';
import { agenti } from './agenti.mjs';
import * as colector from './colector.mjs';
import { MESAJ_STRICATA, PRIVAT, cheieDisc, config, configStricata, dinInterfata, pregateste, ps, puneCheia, stergeCheia } from './config.mjs';
import { curataPrimite } from './fisiere.mjs';
import { alegeDosar, alegeFisier } from './alegeri-native.mjs';
import { potrivesteModule } from './module.mjs';
import { laCosWindows } from './verificari.mjs';
import { incalzeste, intreabaIeftin, leagaAnunturile, leagaSetarile, leagaTelefonul, noteazaCheltuiala, ruleaza, stare } from './creier.mjs';
import { creeazaFlux } from './flux-server.mjs';
import { opresteVocea, pornesteVocea, recunoaste, rosteste, stareLocal, uitaStareaLocala } from './local.mjs';
import { conecteazaChatGPT, instaleaza, stareMotoare } from './motoare.mjs';
import { proiecte } from './proiecte.mjs';
import { propuneriPlatite } from './propuneri-platite.mjs';
import { creeazaPunte } from './punte-server.mjs';
import { jurnal as jurnalNoapte } from './noapte.mjs';
import * as R from './raport.mjs';
import { creeazaReleu } from './releu-pc.mjs';
import { coada, iaCoada, online, scoateDinCoada, urmaresteNet, verificaNet } from './retea.mjs';
import { setari, verificaSetari } from './setari.mjs';
import { leagaPC, oprestePC } from './pc-legatura.mjs';
import { COMENZI_MICI, dePeTelefon, pornesteMici } from './mici-server.mjs';
import { COMENZI_MEDIA, dePeTelefonMedia, pornesteMedia } from './media-server.mjs';
import { COMENZI_TEREN, dePeTelefonTeren, pornesteTeren } from './teren-server.mjs';
import { COMENZI_ATELIER, dePeTelefonAtelier, pornesteAtelier } from './atelier-server.mjs';
import { lucrari } from './lucrari.mjs';
import { creeazaLegal } from './legal-server.mjs';
import { CITIRI_INTERFATA, COMENZI_INTERFATA, WEB_INTERFATA, laSetariNoi, pornesteInterfata } from './interfata-server.mjs';
import { MEMORIE, vremeaDinainte } from './unelte.mjs';
import { COMENZI_IDEI, dePeTelefonIdei, pornesteIdei } from './idei-server.mjs';
import { pregatesteUmpluturile, voce } from './voce.mjs';
import { vorbire } from './vorbire.mjs';
import { detaliiAgent, grafAgenti, schimbaEchipa } from './graf.mjs';
import { acord, actiuneRaport, anunta, confirma, retrage, istoric, leagaFluxul, lucrareProprie, mesajVechi, opresteLucrare, opresteTot, pasPC, pasTelefon, puneAgent, puneAutonom, schimbaSetari, semnaleaza, sesiune, stareTelefon, telefon, trimite, urmareste, intreabaSiFa } from './sesiune.mjs';

import { parseJson } from './json-sigur.mjs';
const AICI = dirname(fileURLToPath(import.meta.url)), PACHET = parseJson(readFileSync(join(AICI, 'package.json'), 'utf8')), VERSIUNE = PACHET.version;
const TIPURI = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' };
const WEB = new Set(['index.html', 'app.mjs', 'android.mjs', 'raport.mjs', 'scena.mjs', 'text.mjs', 'panouri.mjs', 'stil.css', 'router.mjs', 'configurare.mjs', 'qr.mjs', 'cripto.mjs', 'legatura-telefon.mjs', 'i18n.mjs', 'setari.mjs', 'voce-locala.mjs', 'voce-jarvis.mjs', 'intrerupere.mjs', 'acorduri-telefon.mjs', 'setari-voce.mjs', 'icoane/icon-192.png', 'icoane/icon-512.png', 'graf.mjs', 'noaptea.mjs', 'module.mjs', 'activitate.mjs', 'cauta.mjs', 'alege-cale.mjs', 'texte-locuri.mjs', 'flux.mjs', 'texte-flux.mjs',
  // Funcțiile mici (inelul, sunetele, costurile, „nu deranja”, copia de siguranță, fișierele trase în chat).
  ...WEB_INTERFATA, // modul HUD și paleta de comenzi
  'setari-legal.mjs', 'texte-legal.mjs', 'acorduri-legal.mjs', // Confidențialitate, Licențe și acordurile de la prima folosire
  'idei.mjs', 'texte-idei.mjs', 'setari-idei.mjs', // butoanele TARS, analiza, semnul „conținut din afară”, ciornele pregătite
  'media.mjs', 'texte-media.mjs', 'media.css', 'teren.mjs', 'texte-teren.mjs', 'casca.mjs', 'atelier.mjs', 'texte-atelier.mjs', 'mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'setari-mici.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs', 'evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'clienti.mjs', 'bugete.mjs', 'gust.mjs',
  // Cuvântul de trezire: detectorul, rularea lui și modelele, toate de pe acest calculator.
  'trezire.mjs', 'trezire-nucleu.mjs', 'trezire-lucrator.mjs', 'trezire-sunet.mjs', ...['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx'].map((f) => 'trezire/' + f)]);
// 'wasm-unsafe-eval' lasă doar rularea modelelor de trezire (WebAssembly din fișierele proprii), nu și eval.
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
await pregateste();
// Funcțiile opționale (module.mjs): la prima pornire după actualizare, ce folosea omul deja rămâne pornit.
await potrivesteModule().catch((e) => console.error(e));
// Cheia serverului (R1): fără ea nu trece nicio cerere la /api, nici citirile. Pagina o primește ca cookie la intrarea din pictogramă.
const CHEIE_LOCALA = cheieLocala(PRIVAT);

/* ---------- Conversațiile vechi cu Claude, doar la proprietar ---------- */
const conv = config().personal?.conversatii ? await import('./conversatii.mjs').catch((e) => { console.error(e); return null; }) : null;
if (conv) { const la = () => conv.actualizeaza().catch((e) => console.error(e)); setTimeout(la, 3000); setInterval(la, 180_000).unref(); }
// Exportul claude.ai adus singur din Descărcări și fișele de noapte: tot doar la proprietar, iar fișele doar cu Claude.
const aduse = conv ? await import('./import-auto.mjs').catch((e) => { console.error(e); return null; }) : null;
const fise = conv ? await import('./rezumate.mjs').catch((e) => { console.error(e); return null; }) : null;
if (aduse && !process.env.JARVIS_FARA_CEASURI) aduse.porneste({ importa: (f) => conv.importaClaude(f), pornit: () => setari().memorie.importAuto });
if (fise && !process.env.JARVIS_FARA_CEASURI) fise.porneste({ intreaba: intreabaIeftin, inainte: () => conv.actualizeaza(), pornit: () => setari().memorie.rezumate });
const listaConversatii = (cautare) => ({ tip: 'conversatii', lista: conv ? conv.recente({ limita: 40, cautare: String(cautare ?? '').slice(0, 100) }) : [], import: aduse?.ultimulImport() ?? null, fise: fise?.stareRezumate() ?? null });

/* ---------- Raportul săptămânal: colectorul de utilizare, ceasul și ce cere pagina ---------- */
const col = process.env.JARVIS_FARA_CEASURI ? null : colector.porneste();
const pentruRaport = {
  azi: () => col?.azi() ?? null, intreaba: intreabaIeftin, anunta: (t, extra) => (setari().notificari.raport ? anunta(t, extra) : null), fara: (process.env.JARVIS_RAPORT_FARA || '').split(',').filter(Boolean), // variabila e pentru teste
  // Titlurile proiectelor ajung doar la Claude (intreabaIeftin nu folosește alt furnizor) și doar la proprietar.
  proiecte: () => (proiecte()?.clienti ?? []).flatMap((c) => c.proiecte.filter((p) => !p.inchis).map((p) => `${p.titlu} (${c.client}): ${p.stadiu}`)),
  agenti: () => agenti().filter((a) => !a.oprit && a.val !== 2).map((a) => `${a.nume}${a.descriere ? ' (' + a.descriere + ')' : ''}`),
  // Opțiunile cu plată din raport: din cifrele săptămânii, fără model. Doar de citit.
  platite: async (rap) => propuneriPlatite({ rap, stare: await stare(), setari: setari(), limite: jurnalNoapte({ limita: 400 }).filter((j) => j.ce === 'limita' && Date.parse(j.la) > Date.now() - 7 * 864e5).length }),
};
if (!process.env.JARVIS_FARA_CEASURI) R.porneste({ setari: () => config().raport, ...pentruRaport });
const raportPagina = (c) => R.pentruPagina({ id: c.id, vazut: c.vazut === true }, config().raport);
const raportAcum = () => { col?.scrie(); R.fa(pentruRaport).catch((e) => { console.error(e); anunta('Nu am reușit să fac raportul: ' + String(e.message).slice(0, 200)); }); return raportPagina({}); };

/* ---------- Legătura cu Claude Code, tura de noapte și briefingul (punte-server.mjs) ---------- */
const punte = creeazaPunte({ conv, fise, intreaba: intreabaIeftin, stare, anunta, sesiune, proiecte, noteazaApi: noteazaCheltuiala, setari, setariJarvis }, { ceasuri: !process.env.JARVIS_FARA_CEASURI });

/* ---------- „Fă tu în Claude Code”, rețetele și cronologia pe proiect (flux-server.mjs) ---------- */
const fluxul = creeazaFlux({ lucrari, lucrareProprie, opresteLucrare, semnaleaza, anunta, intreaba: intreabaIeftin, ruleaza, motorPentru: punte.depsTura.motorPentru, cont: punte.depsTura.cont });
leagaFluxul({ prinde: fluxul.prinde, laAcord: fluxul.laAcord });

// `proprii`: ce panouri are rost să arate pagina.
const stareCompleta = async () => ({ versiune: VERSIUNE, ...(configStricata() ? { configStricata: MESAJ_STRICATA } : {}), proprii: { proiecte: !!config().personal?.proiecte, conversatii: !!conv }, raportNou: R.areNou(), ...(await stare()), setari: setari(), online: online(), local: await stareLocal(), areVoce: (await voce.voci()).length > 0, vorbire: vorbire.pentruClient() });

/* ---------- Setările, internetul și coada ---------- */
leagaAnunturile((t) => anunta(t));
if (configStricata()) anunta(MESAJ_STRICATA, { urgent: true });
pornesteMici({ semnaleaza, anunta }); // „nu deranja” după program și calendar
pornesteMedia({ semnaleaza, anunta, intreabaSiFa }); // Studio: randările, previzualizarea, discurile, modul filmare
pornesteTeren({ semnaleaza, anunta, intreabaSiFa }); // Teren: cardurile, notele de filmare, orele, vremea, modul cască, telecomanda
pornesteAtelier({ semnaleaza, anunta, intreabaSiFa, trimite, intreaba: intreabaIeftin, lucrareProprie, flux: (ce, date) => fluxul.cere(ce, date, 'calculator') }); // Atelier: markere, transcriere, generări, programări, dictare, mascare
pornesteInterfata({ stare, online, graf: () => grafCuTelefon(), versiune: VERSIUNE, port: () => port, intrare: (spre) => adresaIntrare(port, CHEIE_LOCALA, spre) }); // HUD, paletă, „Ce e pe ecran”, tabla de lucrări
pornesteIdei({ semnaleaza, anunta, intreabaSiFa, intreaba: intreabaIeftin, lucrariSesiune: () => sesiune().lucrari, acum: () => col?.acum?.() ?? null }); // pauzele, predarea, promisiunile, ciornele
// Ce arată ecranul Setări. Telefonul primește aceleași date, fără căile de pe calculator.
const paginaSetari = async (dePe = 'calculator') => {
  const c = config(), s = setari(), st = await stare(), t = telefon.stare();
  return { tip: 'setari-pagina', versiune: VERSIUNE, pagina: PACHET.homepage ?? '', setari: dePe === 'calculator' ? s : { ...s, local: { ...s.local, pornesteVoce: s.local.pornesteVoce ? 'da' : '' } }, local: await stareLocal(true), voce: await voce.pentruPagina(), vorbire: vorbire.pentruPagina(), online: online(), coada: coada().map(({ id, text, la }) => ({ id, text: text.slice(0, 200), la })),
    motor: c.motor, conectat: st.conectat, abonament: st.abonament, api: st.api, areCredit: st.areCredit, cheltuit: st.cheltuit, plafon: st.plafon, plafonLunar: c.plafonLunar, autonom: c.autonom === true, raport: c.raport, propriu: !!c.personal,
    memorie: { are: !!conv, linii: liniiMemorie().length, fise: fise?.stareRezumate() ?? null, import: aduse?.ultimulImport() ?? null }, punte: dePe === 'calculator' ? punte.legatura() : null, telefoane: releu?.dispozitive() ?? null, android: t ? { viu: t.viu === true, model: t.model ?? '' } : null, pc: { disponibil: process.platform === 'win32' }, legal: await legal.pentruSetari({ st, dePe }) };
};
const liniiMemorie = () => { try { return readFileSync(MEMORIE, 'utf8').split(/\r?\n/).filter((l) => l.trim()); } catch { return []; } };
// Șterge o linie anume (după textul ei) sau tot. Fișierul rămâne al utilizatorului: îl poate corecta și de mână.
function stergeMemorie({ linie, tot }) {
  const l = liniiMemorie(), r = tot === true ? [] : l.filter((x) => x !== String(linie ?? '')); if (r.length === l.length) return l;
  writeFileSync(MEMORIE + '.nou', r.length ? r.join('\n') + '\n' : ''); renameSync(MEMORIE + '.nou', MEMORIE); return r;
}
// Cererile păstrate pleacă atunci când se ajunge din nou la internet și modul ales îl folosește.
function ruleazaCoada() {
  if (!online() || setari().mod === 'local') return 0;
  const l = iaCoada(); for (const x of l) { try { trimite({ text: x.text }, x.deLa === 'telefon' ? 'telefon' : 'calculator'); } catch (e) { console.error(e); } }
  return l.length;
}
function laSchimbareaNetului(areNet) {
  semnaleaza({ tip: 'retea', online: areNet });
  const s = setari(), spune = s.notificari.retea && s.mod !== 'local';
  // La întoarcere: întâi anunțul, apoi cererile păstrate, ca în conversație să apară în ordinea firească.
  if (areNet) { const n = s.mod === 'local' ? 0 : coada().length; if (spune) anunta(`Internetul a revenit.${n ? ` Rulez acum ${n === 1 ? 'cererea păstrată' : `cele ${n} cereri păstrate`}.` : ''}`); ruleazaCoada(); return; }
  if (spune) stareLocal(true).then((loc) => anunta(s.mod === 'automat' && loc.disponibil ? 'Nu mai am internet. Până revine, lucrez cu modelul local.' : 'Nu mai am internet. Până revine pot doar ceasul, data și aplicațiile; cererile le păstrez.')).catch((e) => console.error(e));
}
if (!process.env.JARVIS_FARA_CEASURI) {
  // Curățenia din „Primite”: la un minut după pornire și apoi o dată pe zi, doar dacă omul a ales un număr de zile în Setări.
  const curataCopiile = () => { const zile = setari().primite.zile; if (zile > 0) curataPrimite({ zile, laCos: laCosWindows }).then((r) => { if (r.mutate) console.log(`Primite: ${r.mutate} copii vechi au plecat în Coșul de reciclare.`); }).catch((e) => console.error(e)); };
  setTimeout(curataCopiile, 60_000).unref(); setInterval(curataCopiile, 86_400_000).unref();
  urmaresteNet(laSchimbareaNetului); setTimeout(() => verificaNet().then(() => ruleazaCoada()), 8000).unref();
  // Vremea adusă dinainte (1.9): ultima localitate cerută, la pornire și apoi la 30 de minute, ca „ce vreme e?” să nu aștepte sursa.
  setTimeout(() => pregatesteUmpluturile().catch(() => {}), 20_000).unref();
  setTimeout(() => vremeaDinainte(), 15_000).unref(); setInterval(() => vremeaDinainte(), 30 * 60_000).unref();
  if (setari().local.pornesteVoce) pornesteVocea().then((r) => { if (r.pornit) console.log('Vocea locală pornită de Jarvis.'); }).catch((e) => console.error(e));
}
// O comandă care va rula la fiecare pornire se pune doar după un Da într-o fereastră Windows, pe calculator (R1): nici pagina, nici un program cu cheia nu o pot pune singure.
// La probe, JARVIS_CONFIRMARE=da|nu ține locul ferestrei (variabila o pune doar cine pornește serverul).
async function confirmaPeCalculator(text) {
  if (process.env.JARVIS_CONFIRMARE) return process.env.JARVIS_CONFIRMARE === 'da';
  if (process.platform !== 'win32') return false;
  const r = await ps("Add-Type -AssemblyName System.Windows.Forms; $t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())); $f = New-Object Windows.Forms.Form -Property @{TopMost=$true}; [Windows.Forms.MessageBox]::Show($f, $t, 'Jarvis', 'YesNo', 'Warning', 'Button2')", Buffer.from(text, 'utf8').toString('base64'), 300_000).catch(() => '');
  return r === 'Yes';
}
async function cuConfirmare(o) {
  const p = o?.local?.pornesteVoce;
  if (typeof p === 'string' && p.trim() && p.trim().replace(/^"|"$/g, '') !== setari().local.pornesteVoce) {
    verificaSetari(o); // întâi regulile (cale, extensie, loc), ca fereastra să nu apară pentru o cale greșită
    if (!(await confirmaPeCalculator(`Jarvis va rula acest fișier la fiecare pornire, cu drepturile tale:\n\n${p.trim()}\n\nEste un fișier pus de tine pentru vocea locală?`))) throw new Error('Comanda de pornire a vocii nu s-a schimbat: nu ai confirmat pe calculator.');
  }
}
function setariNoi(o, dePe) {
  const inainte = setari(), s = schimbaSetari(o, dePe); uitaStareaLocala(); voce.uita();
  if (s.local.pornesteVoce && s.local.pornesteVoce !== inainte.local.pornesteVoce && !process.env.JARVIS_FARA_CEASURI) pornesteVocea().catch((e) => console.error(e));
  if (s.mod !== inainte.mod) ruleazaCoada();
  if (!process.env.JARVIS_FARA_CEASURI && (JSON.stringify(s.voce) !== JSON.stringify(inainte.voce) || s.limba !== inainte.limba || s.local.tts !== inainte.local.tts)) pregatesteUmpluturile().catch(() => {});
  laSetariNoi();
  return s;
}

/* ---------- Telefonul ---------- */
// Pașii pe telefon îi cere unealta `telefon`, din procesul de unelte al motorului. Cheia se face la fiecare pornire și o primește doar procesul acela.
const cheieUnelte = randomBytes(24).toString('hex');
const eUnelte = (req) => { const a = Buffer.from(String(req.headers['x-jarvis-unelte'] ?? '')), b = Buffer.from(cheieUnelte); return a.length === b.length && timingSafeEqual(a, b); };
// Nodul „Telefon” din pagina Agenți: apare după ce aplicația Android s-a legat măcar o dată.
const grafCuTelefon = () => ({ ...grafAgenti(), telefon: telefon.stare(), vorbire: vorbire.pentruGraf(), claudeCode: fluxul.pentruGraf() });
// Vocea lui Jarvis pentru telefon: sunetul unei fraze pleacă prin releu în bucăți de text (base64), cât încap într-un plic.
const BUCATA_VOCE = 60_000;
async function voceInBucati(c, emite) {
  let r; try { r = await voce.rosteste({ text: c.text, limba: c.limba, voce: c.nume || undefined }); } catch (e) { return emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); }
  const din = Math.max(1, Math.ceil(r.audio.length / BUCATA_VOCE));
  for (let i = 0; i < din; i++) emite({ tip: 'voce', parte: i, din, sunet: r.tip, voce: r.voce, motor: r.motor, limba: r.limba, ms: r.ms, cache: r.cache, date: r.audio.subarray(i * BUCATA_VOCE, (i + 1) * BUCATA_VOCE).toString('base64') });
}
// Unealta setari_aplicatie a modelului (comenzi-setari.mjs): doar chei fără risc și doar spre „Mă întreabă”; schimbarea ajunge pe loc pe toate ecranele.
async function setariJarvis(date) {
  const { dinUnealta, rezumatSetari } = await import('./comenzi-setari.mjs');
  let x; try { x = dinUnealta(date); } catch (e) { return { text: String(e.message) }; }
  try { if (x.schimbare) setariNoi(x.schimbare, 'calculator'); if (x.autonom === false) puneAutonom(false); } catch (e) { return { text: 'Nu am schimbat nimic: ' + String(e.message).slice(0, 200) }; }
  return { text: (x.schimbare || x.autonom === false ? 'Gata. ' : '') + rezumatSetari(setari(), config().autonom === true) };
}
const dinText = (t) => { try { const o = JSON.parse(String(t).slice(0, 4000)); return o && typeof o === 'object' ? o : null; } catch { return null; } };
// Ce a învățat despre vorbire: citire, ștergere (o corectură, un cuvânt sau tot) și o corectură scrisă de mână.
function paginaVorbire({ sterge, adauga }) { if (sterge) vorbire.sterge(sterge); if (adauga) vorbire.adauga(adauga); semnaleaza({ tip: 'vorbire' }); return vorbire.pentruPagina(); }
// Rezumatul săptămânal al telefonului, în bucăți. Când e întreg, pagina Raport deschisă pe orice ecran se reîncarcă.
function bucataRaport(c) { const r = R.primesteBucata(c); if (r.complet) semnaleaza({ tip: 'raport-telefon', raport: r.raport ?? null }); }
// R5: invitația releului e a fiecărei instalări (releu.json în datele ei); pachetul dat altcuiva are doar adresa, iar fără invitație releul nu pornește.
// Invitația venită o dată cu pachetul personal se mută în datele instalării, ca actualizările fără invitație să nu rupă legătura.
try { const p = parseJson(readFileSync(join(AICI, 'releu.json'), 'utf8')); if (p.invitatie && !existsSync(join(PRIVAT, 'releu.json'))) writeFileSync(join(PRIVAT, 'releu.json'), JSON.stringify(p), { mode: 0o600 }); } catch {}
const fisiereReleu = [join(PRIVAT, 'releu.json'), join(AICI, 'releu.json')], areCamp = (f, k) => { try { return !!parseJson(readFileSync(f, 'utf8'))[k]; } catch { return false; } };
// Telefoanele deja legate merg și fără invitație (ea trebuie doar la o legare nouă), ca o actualizare cu pachetul obișnuit să nu le rupă.
const fisierReleu = fisiereReleu.find((f) => areCamp(f, 'invitatie')) ?? (existsSync(join(PRIVAT, 'telefoane.json')) ? fisiereReleu.find((f) => areCamp(f, 'url')) : undefined);
// Fără cheia Windows pentru telefoane.json criptat, releul nu pornește (nu se scrie nimic în clar, nu se pierde nimic); restul lui Jarvis merge (QA S-E6).
const releuSauNimic = (f) => { try { return f(); } catch (e) { console.error('Legătura cu telefonul nu a pornit:', e.message); return null; } };
const cheieTelefoane = fisierReleu ? await cheieDisc('telefoane') : null;
const releu = fisierReleu ? releuSauNimic(() => creeazaReleu({ dosar: PRIVAT, cheieDisc: cheieTelefoane, ...parseJson(readFileSync(fisierReleu, 'utf8')), laSchimbare: () => {}, gestioneaza: async (c, emite, semnal) => {
  // De pe telefon se poate doar vorbi cu Jarvis. Configurarea, cheile și telefoanele se schimbă numai de pe calculator.
  if (c.tip === 'stare') return emite({ tip: 'stare', ...(await stareCompleta()) });
  if (c.tip === 'sesiune') return emite(sesiune());
  if (c.tip === 'urmareste') return urmareste(c, emite, { semnal, durata: 55_000 }); // telefonul o reia cât e deschis; așa nu rămân urmăriri moarte
  if (c.tip === 'trimite') return emite(trimite(c, 'telefon'));
  if (c.tip === 'istoric') return emite({ tip: 'istoric', lista: istoric(c.inainte) });
  if (c.tip === 'autonom') { if (c.v === true) return emite({ tip: 'eroare', mesaj: 'Autonom se pornește doar de pe calculator.' }); return void puneAutonom(false); } // M8
  // Setările care țin de felul în care lucrează Jarvis se pot schimba și de aici; adresele și comenzile de pe calculator, nu.
  if (c.tip === 'voce') return voceInBucati(c, emite);
  if (c.tip === 'vorbire') { try { return emite(c.sterge || c.adauga ? paginaVorbire({ sterge: c.sterge ? dinText(c.sterge) : null, adauga: c.adauga ? dinText(c.adauga) : null }) : vorbire.pentruPagina()); } catch (e) { return emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } }
  if (c.tip === 'setari') { if (typeof c.pune === 'string') c.pune = dinText(c.pune); if (c.pune) { try { setariNoi(c.pune, 'telefon'); } catch (e) { return emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } } return emite(await paginaSetari('telefon')); }
  if (c.tip === 'memorie') return emite({ tip: 'memorie', linii: liniiMemorie().slice(-200) });
  if (c.tip === 'proiecte') return emite(proiecte() ?? { tip: 'proiecte', clienti: [], laTine: [] });
  if (c.tip === 'conversatii') return emite(listaConversatii(c.cautare));
  if (c.tip === 'agenti') return emite(grafCuTelefon());
  if (c.tip === 'agent') return emite(detaliiAgent(c.id));
  if (c.tip === 'comutaAgent') return emite(puneAgent(c.id, c.pornit));
  if (c.tip === 'echipa') { const r = schimbaEchipa(String(c.ce ?? ''), c.date ?? {}); if (c.ce !== 'catalog') semnaleaza({ tip: 'echipa' }); return emite(r); }
  if (c.tip === 'raport') return emite(raportPagina(c));
  if (c.tip === 'punte') { try { return emite(await punte.cere(String(c.ce ?? ''), c.date, 'telefon')); } catch (e) { return emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } }
  if (c.tip === 'flux') { try { return emite(await fluxul.cere(String(c.ce ?? ''), c.date, 'telefon')); } catch (e) { return emite({ tip: 'eroare', mesaj: String(e.message).slice(0, 300) }); } }
  if (c.tip === 'raportActiune') return emite(actiuneRaport(c, 'telefon')); // doar pornește cererea de acord; nimic nu se face fără Da
  // Aplicația Android (android/INTEGRARE_PC.md): rezumatul săptămânii în bucăți, rezultatul unui pas cerut de Jarvis, starea telefonului.
  if (c.tip === 'telefon-raport') { bucataRaport(c); return emite({ tip: 'primit' }); }
  if (c.tip === 'telefon-rezultat') { telefon.primesteRezultat(c.id, c.date); return emite({ tip: 'primit' }); } // id necunoscut sau a doua oară: fără efect
  if (c.tip === 'telefon-stare') { stareTelefon(c.info); return emite({ tip: 'primit' }); }
  if (c.tip === 'acord') return void acord(c.id, c.da);
  if (c.tip === 'stop') return void opresteTot();
  if (c.tip === 'mesaj') return mesajVechi(c, emite, semnal);
  if (await dePeTelefon(c, emite)) return; // funcțiile mici (mici-server.mjs)
  if (await dePeTelefonMedia(c, emite)) return; // Studio (media-server.mjs)
  if (await dePeTelefonIdei(c, emite)) return; // însoțitorul (idei-server.mjs)
  if (await dePeTelefonTeren(c, emite)) return; // Teren (teren-server.mjs)
  if (await dePeTelefonAtelier(c, emite)) return; // Atelier (atelier-server.mjs)
} })) : null;

/* ---------- Confidențialitatea: harta, acordurile, exportul, „Șterge tot”, păstrarea (legal-server.mjs) ---------- */
const legal = creeazaLegal({ releu: () => releu, semnaleaza, ceasuri: !process.env.JARVIS_FARA_CEASURI });

/* ---------- HTTP ---------- */
const corp = async (req) => { let t = ''; for await (const b of req) { t += b; if (t.length > 200_000) throw new Error('prea lung'); } return JSON.parse(t || '{}'); };
const json = (res, cod, o) => { res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(o)); };
const flux = (res) => { res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.flushHeaders(); return (o) => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n'); }; };
const configPublica = async () => { const { nume, motor, folder, siteuri, plafonLunar, gata, personal } = config(); return { versiune: VERSIUNE, nume, motor, folder, siteuri, plafonLunar, gata, propriu: !!personal, motoare: await stareMotoare(), telefoane: releu?.dispozitive() ?? null, telefoaneDeConfirmat: releu?.deConfirmat() ?? [], releu: releu?.stare() ?? null }; };

const COMENZI = {
  '/api/acord': async (b, res) => json(res, acord(b.id, b.da) ? 200 : 410, {}),
  '/api/stop': async (_, res) => json(res, 200, { oprite: opresteTot() }),
  // Pagina anunță că urmează o cerere (cuvântul de trezire, prima literă, pagina în față): procesul Claude Code pornește dinainte. Răspunde pe loc.
  '/api/incalzeste': async (b, res) => { incalzeste({ autonom: b.autonom === true }); json(res, 200, {}); },
  '/api/trimite': async (b, res) => json(res, 200, trimite(b, 'calculator')),
  // Cererea trimisă dinainte, la o tăcere scurtă: devine cea adevărată sau dispare (sesiune.mjs).
  '/api/confirma': async (b, res) => json(res, 200, { ok: confirma(b.id) }),
  '/api/retrage': async (b, res) => json(res, 200, { ok: retrage(b.id) }),
  '/api/urmareste': async (b, res) => { const plecat = new AbortController(); res.on('close', () => plecat.abort()); await urmareste(b, flux(res), { semnal: plecat.signal }); res.end(); },
  '/api/istoric': async (b, res) => json(res, 200, { lista: istoric(Number(b.inainte) || undefined) }),
  '/api/autonom': async (b, res) => { puneAutonom(b.v); json(res, 200, {}); },
  '/api/conversatii': async (b, res) => json(res, 200, listaConversatii(b.cautare)),
  '/api/conversatii/adu': async (_, res) => {
    if (!conv) throw new Error('Conversațiile nu sunt pornite pe acest calculator.');
    const f = await alegeFisier('Alege exportul din claude.ai', 'Export Claude (*.zip;*.json)|*.zip;*.json');
    if (!f) return json(res, 200, { renuntat: true });
    const r = await conv.importaClaude(f); if (r.conversatii) aduse?.noteazaImport(r, basename(f)); json(res, 200, r);
  },
  '/api/agent': async (b, res) => json(res, 200, detaliiAgent(b.id)),
  '/api/agent/comuta': async (b, res) => json(res, 200, puneAgent(b.id, b.pornit)),
  // Echipa: sub-agenți noi, scoși din echipă, angajați din catalog. Pe toate ecranele se vede schimbarea.
  '/api/echipa': async (b, res) => { const r = schimbaEchipa(String(b.ce ?? ''), b.date ?? {}); if (b.ce !== 'catalog') semnaleaza({ tip: 'echipa' }); json(res, 200, r); },
  '/api/punte': async (b, res) => json(res, 200, await punte.cere(String(b.ce ?? ''), b.date, 'calculator')),
  '/api/flux': async (b, res) => json(res, 200, await fluxul.cere(String(b.ce ?? ''), b.date, 'calculator')),
  '/api/raport': async (b, res) => json(res, 200, raportPagina(b)),
  '/api/raport/acum': async (_, res) => json(res, 200, raportAcum()),
  '/api/raport/actiune': async (b, res) => json(res, 200, actiuneRaport(b, 'calculator')),
  '/api/raport/setari': async (b, res) => { dinInterfata({ raport: b }); json(res, 200, raportPagina({})); },
  '/api/config': async (b, res) => { dinInterfata(b); json(res, 200, await configPublica()); },
  '/api/setari': async (b, res) => { if (b.pune) { await cuConfirmare(b.pune); setariNoi(b.pune, 'calculator'); } if (b.plafonLunar !== undefined) dinInterfata({ plafonLunar: b.plafonLunar }); json(res, 200, await paginaSetari()); },
  '/api/memorie': async (b, res) => json(res, 200, { linii: b.sterge ? stergeMemorie(b.sterge) : liniiMemorie() }),
  '/api/coada/sterge': async (b, res) => { scoateDinCoada(String(b.id ?? '')); json(res, 200, await paginaSetari()); },
  // Vocea fără internet: pagina trimite înregistrarea sau textul, iar serverele locale de voce fac restul. Nimic nu pleacă de pe calculator.
  '/api/voce/tts': async (b, res) => { const wav = await rosteste(String(b.text ?? '')); res.writeHead(200, { 'content-type': 'audio/wav', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(wav); },
  // Vocea lui Jarvis (voce.mjs): alege vocea după limba textului, cu rezervă; antetele spun ce voce a vorbit și cât a durat.
  '/api/voce/spune': async (b, res) => { const r = await voce.rosteste({ text: b.text, limba: b.limba, voce: b.nume || b.voce || undefined }); res.writeHead(200, { 'content-type': r.tip, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-voce': r.voce, 'x-motor': r.motor, 'x-limba': r.limba, 'x-ms': String(r.ms), 'x-cache': r.cache ? '1' : '0' }); res.end(r.audio); },
  '/api/vorbire': async (b, res) => json(res, 200, b.sterge || b.adauga ? paginaVorbire(b) : vorbire.pentruPagina()),
  '/api/folder': async (_, res) => json(res, 200, { folder: await alegeDosar('Alege folderul de lucru pentru Jarvis') }),
  '/api/motor/instaleaza': async (b, res) => { const emite = flux(res); try { await instaleaza(b.motor, emite); emite({ tip: 'gata' }); } catch (e) { console.error(e); emite({ tip: 'eroare', mesaj: e.message }); } res.end(); },
  '/api/motor/conecteaza': async (_, res) => { await conecteazaChatGPT(); json(res, 200, await configPublica()); },
  '/api/cheie': async (b, res) => { if (b.sterge) stergeCheia(b.motor); else await puneCheia(b.motor, b.cheie ?? ''); json(res, 200, await configPublica()); },
  // Doar procesul de unelte are cheia. Răspunsul poate întârzia cât așteaptă acordul omului: un spațiu din când în când ține legătura vie.
  '/api/telefon/cere': async (b, res, req) => {
    if (!eUnelte(req)) return json(res, 403, { mesaj: 'Doar unealta telefon poate cere asta.' });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.flushHeaders();
    const viu = setInterval(() => { if (!res.writableEnded && !res.destroyed) res.write(' '); }, 20_000);
    let r; try { r = await pasTelefon(b.lucrare, b.cerere); } catch (e) { console.error(e); r = { ok: false, cod: 'eroare', mesaj: 'A apărut o eroare pe calculator.' }; }
    clearInterval(viu); res.end(JSON.stringify(r));
  },
  // La fel pentru pașii de pe ecranul calculatorului (unealta pc). O captură vine în același răspuns, ca imagine.
  '/api/pc/cere': async (b, res, req) => {
    if (!eUnelte(req)) return json(res, 403, { mesaj: 'Doar unealta pc poate cere asta.' });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.flushHeaders();
    const viu = setInterval(() => { if (!res.writableEnded && !res.destroyed) res.write(' '); }, 20_000);
    let r; try { r = await pasPC(b.lucrare, b.cerere); } catch (e) { console.error(e); r = { ok: false, cod: 'eroare', mesaj: 'A apărut o eroare pe calculator.' }; }
    clearInterval(viu); res.end(JSON.stringify(r));
  },
  '/api/telefon/nou': async (b, res) => { if (!releu) throw new Error('Legătura cu telefonul nu e inclusă în această versiune.'); json(res, 200, await releu.imperechere(String(b.nume ?? '').slice(0, 40) || undefined)); },
  // M6: legătura nouă lucrează doar după ce omul confirmă pe calculator că vede același cod ca pe telefon. Ruta e doar pe calculator (cheia locală).
  '/api/telefon/confirma': async (b, res) => { await releu?.confirma(String(b.id ?? ''), b.da === true); json(res, 200, await configPublica()); },
  '/api/telefon/sterge': async (b, res) => { await releu?.sterge(b.id); json(res, 200, await configPublica()); },
};

const server = createServer(async (req, res) => {
  // Doar pagina proprie poate da comenzi: un site străin deschis în browser are alt Host sau alt Origin.
  const gazda = req.headers.host ?? '', origine = req.headers.origin;
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(gazda) || (origine && origine !== `http://${gazda}`)) return void res.writeHead(403).end();
  const cale = new URL(req.url, 'http://localhost').pathname;
  try {
    if (req.method === 'GET' && cale === '/intra') return intra(req, res, CHEIE_LOCALA, WEB);
    // Fără cheie (cookie de la pictogramă sau antetul proceselor lui Jarvis) nu răspunde nimic din /api. Unealta pc/telefon are cheia ei, doar pentru pașii ei.
    const unealta = cale === '/api/pc/cere' || cale === '/api/telefon/cere'; // acestea cer cheia uneltelor (403 fără ea)
    if (cale.startsWith('/api/') && !unealta && !areAcces(req, CHEIE_LOCALA)) return json(res, 401, { mesaj: 'Fără cheia lui Jarvis. Deschide Jarvis din pictograma lui.' });
    if (req.method === 'GET') {
      const f = cale === '/' ? 'index.html' : cale.slice(1);
      if (WEB.has(f) && f.endsWith('.html') && !areAcces(req, CHEIE_LOCALA)) { res.writeHead(401, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': CSP }); return res.end('<!doctype html><meta charset="utf-8"><title>Jarvis</title><p>Deschide Jarvis din pictograma lui (bara de jos sau meniul Start). / Open Jarvis from its icon.</p>'); }
      if (WEB.has(f)) {
        // Fișierele paginii se țin minte în browser, dar se verifică la fiecare cerere („no-cache” + ETag din versiune, mărime și data fișierului):
        // neschimbate, vin cu 304, fără conținut (motorul de 11 MB al cuvântului de trezire nu mai e trimis de fiecare dată); schimbate, vin pe loc cele noi.
        const s = await stat(join(AICI, 'web', f)), eticheta = `"${VERSIUNE}-${s.size}-${Math.round(s.mtimeMs)}"`;
        const cap = { 'content-type': TIPURI[extname(f)] + (['.png', '.wasm', '.onnx'].includes(extname(f)) ? '' : '; charset=utf-8'), 'cache-control': 'no-cache', etag: eticheta, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin' };
        if (req.headers['if-none-match'] === eticheta) { res.writeHead(304, cap); return res.end(); }
        res.writeHead(200, cap); return res.end(await readFile(join(AICI, 'web', f)));
      }
      if (cale === '/api/sesiune') return json(res, 200, sesiune());
      if (cale === '/api/proiecte') return json(res, 200, proiecte() ?? { clienti: [], laTine: [] });
      if (cale === '/api/stare') return json(res, 200, await stareCompleta());
      if (cale === '/api/agenti') return json(res, 200, grafCuTelefon());
      if (cale === '/api/config') return json(res, 200, await configPublica());
      if (cale === '/api/setari') return json(res, 200, await paginaSetari());
      if (Object.hasOwn(CITIRI_INTERFATA, cale)) return json(res, 200, await CITIRI_INTERFATA[cale]());
    }
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && cale === '/api/voce/stt') {
      const bucati = []; let marime = 0; for await (const b of req) { marime += b.length; if (marime > 12 * 1048576) throw new Error('Înregistrarea e prea lungă.'); bucati.push(b); }
      return json(res, 200, await recunoaste(Buffer.concat(bucati), String(req.headers['content-type'] ?? 'application/octet-stream').slice(0, 80), { hotwords: vorbire.hotwords() }));
    }
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI, cale)) return await COMENZI[cale](await corp(req), res, req);
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_MICI, cale)) return await COMENZI_MICI[cale](cale.startsWith('/api/fisier/') ? null : await corp(req), res, json, req); // funcțiile mici
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_MEDIA, cale)) return await COMENZI_MEDIA[cale](await corp(req), res, json); // Studio
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(legal.COMENZI_LEGAL, cale)) return await legal.COMENZI_LEGAL[cale](await corp(req), res, json);
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_TEREN, cale)) return await COMENZI_TEREN[cale](await corp(req), res, json); // Teren
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_ATELIER, cale)) return await COMENZI_ATELIER[cale](cale === '/api/atelier/sunet' ? req : await corp(req), res, json); // Atelier
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_INTERFATA, cale)) return await COMENZI_INTERFATA[cale](await corp(req), res, json);
    if (req.method === 'POST' && req.headers['x-jarvis'] === '1' && Object.hasOwn(COMENZI_IDEI, cale)) return await COMENZI_IDEI[cale](await corp(req), res, json);
    res.writeHead(404).end();
  } catch (e) { if (!res.headersSent) json(res, e.status === 409 ? 409 : 400, { mesaj: String(e.message).slice(0, 300) }); else res.end(); }
});

// Portul ales se scrie într-un fișier, ca pictograma Jarvis să știe ce pagină să deschidă.
let port = Number(process.env.PORT) || 4777; const ultimul = port + 10;
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < ultimul) server.listen(++port, '127.0.0.1'); else { console.error(e); process.exit(1); } });
server.on('listening', () => { leagaTelefonul({ stare: telefon.stare, cere: telefon.cere, port: () => port, cheie: cheieUnelte }); leagaSetarile({ aplica: (o, dePe) => setariNoi(o, dePe), autonom: (v) => puneAutonom(v === true), voci: () => voce.voci().then((v) => v ?? [], () => []) }); leagaPC({ port: () => port, cheie: cheieUnelte }); writeFileSync(join(PRIVAT, 'port.txt'), String(port)); console.log(`Jarvis ${VERSIUNE}: http://127.0.0.1:${port}`); });
server.listen(port, '127.0.0.1');

// Pictograma Jarvis închide intrarea când utilizatorul alege Oprește: cererile în curs se opresc, apoi ieșim.
if (process.env.JARVIS_PORNITOR) process.stdin.on('end', () => { opresteTot(); releu?.opreste(); col?.opreste(); opresteVocea(); setTimeout(() => process.exit(0), 500); }).resume();
// La orice altă ieșire, serverele de voce pornite de Jarvis se opresc și ele; cele pornite de altcineva rămân.
process.on('exit', () => { opresteVocea(); oprestePC(); });
for (const semn of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(semn, () => process.exit(0));

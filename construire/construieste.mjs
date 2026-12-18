// Construiește Jarvis-Setup.exe și jarvis-hosting.zip. Copiază doar fișierele din listă și se oprește dacă găsește ceva personal în ele.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AICI = dirname(fileURLToPath(import.meta.url)), SURSA = join(AICI, '..', 'aplicatie'), GATA = join(AICI, '..', 'gata'), LUCRU = join(process.env.TEMP, 'jarvis-construire'), PACHET = join(LUCRU, 'pachet');
const VERSIUNE = JSON.parse(readFileSync(join(SURSA, 'package.json'), 'utf8')).version;
const FISIERE = ['server.mjs', 'alegeri-native.mjs', 'module.mjs', 'vocabular.mjs', 'corectura.mjs', 'card.mjs', 'note-filmare.mjs', 'ore-proiect.mjs', 'vant.mjs', 'teren-server.mjs', 'teren-setari.mjs', 'teren-unelte.mjs', 'acces-local.mjs', 'clase-actiuni.mjs', 'config.mjs', 'json-sigur.mjs', 'motoare.mjs', 'agenti.mjs', 'creier.mjs', 'unelte.mjs', 'unelte-mcp.mjs', 'istoric.mjs', 'sesiune.mjs', 'proiecte.mjs', 'conversatii.mjs', 'releu-pc.mjs', 'telefon-pc.mjs', 'graf.mjs', 'rezumate.mjs', 'import-auto.mjs', 'colector.mjs', 'verificari.mjs', 'raport.mjs', 'setari.mjs', 'alegeri.mjs', 'plata.mjs', 'retea.mjs', 'local.mjs', 'punte.mjs', 'punte-hook.mjs', 'punte-inregistrare.mjs', 'punte-mcp.mjs', 'punte-server.mjs', 'noapte.mjs', 'brief.mjs', 'propuneri-platite.mjs', 'pc-control.mjs', 'pc-executor.mjs', 'pc-legatura.mjs', 'voce.mjs', 'vorbire.mjs', 'setari-mici.mjs', 'costuri.mjs', 'mici-server.mjs', 'evidenta-server.mjs', 'clienti.mjs', 'bugete.mjs', 'gust.mjs', 'liniste.mjs', 'copie.mjs', 'fisiere.mjs', 'cc-lucrare.mjs', 'retete.mjs', 'cronologie-proiect.mjs', 'flux-server.mjs', 'media-server.mjs', 'atelier-server.mjs', 'triere-foto.mjs', 'triere-ochi.py', 'imagine-masuri.mjs', 'analiza-material.mjs', 'atelier-setari.mjs', 'markere.mjs', 'transcriere.mjs', 'generari.mjs', 'programate.mjs', 'mascare.mjs', 'dictare.mjs', 'media-setari.mjs', 'media-unelte.mjs', 'randari.mjs', 'previzualizare.mjs', 'disc.mjs', 'filmare.mjs', 'lucrari.mjs', 'interfata.mjs', 'interfata-server.mjs', 'caracter.mjs', 'anunturi.mjs', 'predare.mjs', 'promisiuni.mjs', 'estimare.mjs', 'carantina.mjs', 'analiza.mjs', 'urme.mjs', 'pregatit.mjs', 'idei-server.mjs', 'package.json', 'licente.json', 'licente.mjs', 'legal-setari.mjs', 'legal-server.mjs', 'confidentialitate.mjs', 'acorduri-legale.mjs', 'eticheta-ai.mjs', 'vreme-met.mjs', 'date-clienti.mjs', 'raspunsuri-locale.mjs', 'comenzi-setari.mjs', 'rapid.mjs',
  ...['claude', 'chatgpt'].flatMap((m) => [`motoare/${m}/package.json`, `motoare/${m}/package-lock.json`]),
  ...['module.mjs', 'alege-cale.mjs', 'texte-locuri.mjs', 'activitate.mjs', 'cauta.mjs', 'setari-legal.mjs', 'texte-legal.mjs', 'acorduri-legal.mjs', 'index.html', 'stil.css', 'app.mjs', 'scena.mjs', 'text.mjs', 'panouri.mjs', 'noaptea.mjs', 'router.mjs', 'configurare.mjs', 'qr.mjs', 'cripto.mjs', 'legatura-telefon.mjs', 'telefon.mjs', 'android.mjs', 'graf.mjs', 'raport.mjs', 'i18n.mjs', 'setari.mjs', 'voce-locala.mjs', 'voce-jarvis.mjs', 'intrerupere.mjs', 'acorduri-telefon.mjs', 'setari-voce.mjs', 'media.mjs', 'texte-media.mjs', 'teren.mjs', 'texte-teren.mjs', 'casca.mjs', 'media.css', 'atelier.mjs', 'texte-atelier.mjs', 'mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'flux.mjs', 'texte-flux.mjs', 'setari-mici.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs', 'evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'clienti.mjs', 'bugete.mjs', 'gust.mjs', 'hud.html', 'hud.mjs', 'hud-nucleu.mjs', 'paleta.html', 'paleta.mjs', 'paleta-nucleu.mjs', 'legatura-mica.mjs', 'interfata.css', 'texte-interfata.mjs', 'interfata-butoane.mjs', 'setari-interfata.mjs', 'widget-telefon.mjs', 'idei.mjs', 'texte-idei.mjs', 'setari-idei.mjs', 'trezire.mjs', 'trezire-nucleu.mjs', 'trezire-lucrator.mjs', 'trezire-sunet.mjs', 'trezire', 'icoane/icon-192.png', 'icoane/icon-512.png'].map((f) => 'web/' + f)];

rmSync(LUCRU, { recursive: true, force: true }); mkdirSync(PACHET, { recursive: true }); mkdirSync(GATA, { recursive: true });
for (const f of FISIERE) cpSync(join(SURSA, f), join(PACHET, f), { recursive: true });

// Adresa releului și codul de invitație: se creează o singură dată și stau în profilul proprietarului, nu în surse.
// Setări proprii, nepublicate: adresa releului tău și cuvintele care nu au voie să ajungă în pachet. Model: construire/local.exemplu.json.
const LOCAL = (() => { try { return JSON.parse(readFileSync(join(AICI, 'local.json'), 'utf8')); } catch { return {}; } })();
const releu = join(homedir(), '.jarvis', 'releu.json');
if (!existsSync(releu)) { if (!LOCAL.releu) throw new Error('Scrie adresa releului tău în construire/local.json (vezi local.exemplu.json).'); writeFileSync(releu, JSON.stringify({ url: LOCAL.releu, invitatie: randomBytes(24).toString('base64url') })); }
// R5: codul de invitație deschide releul proprietarului. Intră în pachet doar la construirea pentru calculatorul tău (--al-meu sau "pachetPersonal": true în local.json);
// un pachet dat altcuiva are doar adresa: legătura prin internet pornește după ce primește o invitație proprie (releu.json în datele lui, vezi local.exemplu.json).
const AL_MEU = process.argv.includes('--al-meu') || LOCAL.pachetPersonal === true, DATE_RELEU = JSON.parse(readFileSync(releu, 'utf8'));
// QA I1/S-F1: pachetul pentru alții nu are deloc releu.json (nici adresa releului tău); legătura prin internet o pornește fiecare cu releul lui.
if (AL_MEU) writeFileSync(join(PACHET, 'releu.json'), JSON.stringify(DATE_RELEU)); else rmSync(join(PACHET, 'releu.json'), { force: true });
console.log(AL_MEU ? 'Pachet personal: include invitația releului tău. Nu-l da altcuiva.' : 'Pachet fără releu.json (pentru alții). Pentru calculatorul tău: --al-meu.');

const INTERZIS = new RegExp(['sk-ant-a', 'sk-proj-', ...(LOCAL.interzis ?? [])].join('|'), 'i');
const toate = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? toate(join(d, x.name)) : [join(d, x.name)]));
const verifica = (d) => { for (const f of toate(d)) if (!/\.(png|wasm|onnx)$/.test(f)) { const t = readFileSync(f, 'utf8'), g = (f.endsWith('releu.json') ? t.replace(JSON.parse(t).url, '') : t).match(INTERZIS); if (g) { console.error(`OPRIT: „${g[0]}” în ${relative(d, f)}`); process.exit(1); } } };
verifica(PACHET);
// M16: în pachet nu ajung fișiere cu chei sau date de legătură, oricum ar fi ajuns în surse.
for (const f of toate(PACHET)) if (/[\\/](acces|telefoane|chei)\.json$|[\\/]releu[\\/]config\.php$|[\\/]releu-sare\.txt$|\.(jks|keystore|pem|pfx|p12|kdbx)$|[\\/]\.env(\.|$)/i.test(f)) { console.error(`OPRIT: fișier cu chei în pachet: ${relative(PACHET, f)}`); process.exit(1); }
if (!AL_MEU && existsSync(join(PACHET, 'releu.json'))) { console.error('OPRIT: releu.json în pachetul pentru alții.'); process.exit(1); }
// Adresa releului tău nu ar trebui să apară în pachetul pentru alții: se semnalează fișierele unde apare.
if (!AL_MEU && DATE_RELEU.url) { const gazda = (() => { try { return new URL(DATE_RELEU.url).host; } catch { return ''; } })(); for (const f of toate(PACHET)) if (gazda && !/\.(png|wasm|onnx)$/.test(f) && readFileSync(f, 'utf8').includes(gazda)) console.warn(`Atenție: adresa releului tău apare în ${relative(PACHET, f)}.`); }

// Partea de hosting: pagina telefonului și releul. Codul de invitație rămâne la noi, pe server ajunge doar amprenta lui.
const HOSTING = join(LUCRU, 'hosting'), sarea = join(homedir(), '.jarvis', 'releu-sare.txt'); mkdirSync(HOSTING);
if (!existsSync(sarea)) writeFileSync(sarea, randomBytes(32).toString('hex'));
for (const f of ['api.php', '.htaccess']) cpSync(join(SURSA, 'releu', f), join(HOSTING, f));
const PAGINA = ['module.mjs', 'alege-cale.mjs', 'texte-locuri.mjs', 'activitate.mjs', 'cauta.mjs', 'setari-legal.mjs', 'texte-legal.mjs', 'acorduri-legal.mjs', 'index.html', 'stil.css', 'app.mjs', 'scena.mjs', 'text.mjs', 'panouri.mjs', 'noaptea.mjs', 'router.mjs', 'cripto.mjs', 'legatura-telefon.mjs', 'telefon.mjs', 'android.mjs', 'graf.mjs', 'raport.mjs', 'i18n.mjs', 'setari.mjs', 'voce-locala.mjs', 'voce-jarvis.mjs', 'intrerupere.mjs', 'acorduri-telefon.mjs', 'setari-voce.mjs', 'media.mjs', 'texte-media.mjs', 'teren.mjs', 'texte-teren.mjs', 'casca.mjs', 'media.css', 'atelier.mjs', 'texte-atelier.mjs', 'mici.mjs', 'inel.mjs', 'mici.css', 'panou-costuri.mjs', 'sunete.mjs', 'texte-mici.mjs', 'flux.mjs', 'texte-flux.mjs', 'setari-mici.mjs', 'nu-deranja.mjs', 'copie-ui.mjs', 'fisiere-chat.mjs', 'evidenta.mjs', 'evidenta.css', 'texte-evidenta.mjs', 'clienti.mjs', 'bugete.mjs', 'gust.mjs', 'setari-interfata.mjs', 'texte-interfata.mjs', 'widget-telefon.mjs', 'idei.mjs', 'texte-idei.mjs', 'setari-idei.mjs', 'manifest.webmanifest', 'sw.js', 'icoane/icon-192.png', 'icoane/icon-512.png', 'icoane/maskable-512.png'];
for (const f of PAGINA) cpSync(join(SURSA, 'web', f), join(HOSTING, f), { recursive: true });
const schimba = (f, a, b) => { const t = readFileSync(join(HOSTING, f), 'utf8'); if (t.split(a).length !== 2) throw new Error(`Nu găsesc locul în ${f}`); writeFileSync(join(HOSTING, f), t.replace(a, b)); };
schimba('index.html', '<link rel="stylesheet" href="stil.css">', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="stylesheet" href="stil.css">'); // pagina are două foi de stil (stil.css și mici.css): locul e prima
const amprenta = createHash('sha256'); for (const f of PAGINA) amprenta.update(readFileSync(join(HOSTING, f)));
schimba('sw.js', "'jarvis-v1'", `'jarvis-${amprenta.digest('hex').slice(0, 12)}'`); // altă amprentă = telefonul ia fișierele noi
verifica(HOSTING);
writeFileSync(join(HOSTING, 'config.php'), `<?php\nif (!defined('JARVIS')) { http_response_code(404); exit; }\nreturn ['invitatii' => ['${createHash('sha256').update(JSON.parse(readFileSync(releu, 'utf8')).invitatie).digest('hex')}'], 'sare' => '${readFileSync(sarea, 'utf8').trim()}', 'date' => ''];\n`);
const zip = join(GATA, 'jarvis-hosting.zip'); rmSync(zip, { force: true });
execFileSync(join(process.env.WINDIR, 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', HOSTING, ...readdirSync(HOSTING)]); // tar scrie căi cu „/”, cum cere Linux
console.log('Hosting:', zip);

const node = dirname(process.execPath); mkdirSync(join(PACHET, 'node', 'node_modules'), { recursive: true });
cpSync(process.execPath, join(PACHET, 'node', 'node.exe')); cpSync(join(node, 'node_modules', 'npm'), join(PACHET, 'node', 'node_modules', 'npm'), { recursive: true });
// Licențele: din aplicatie/licente.json (aceeași listă ca în Setări › Despre › Licențe și în LICENTE-TERTI.md).
const { textLicente, markdownLicente } = await import(pathToFileURL(join(SURSA, 'licente.mjs')).href);
writeFileSync(join(PACHET, 'LICENTE.txt'), textLicente({ versiune: VERSIUNE, node: process.version }));
writeFileSync(join(PACHET, 'LICENTE-TERTI.md'), '# Licențe terțe / Third-party licences\n\n' + markdownLicente());

execFileSync(join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/codepage:65001', '/target:winexe', '/optimize+', `/win32icon:${join(AICI, 'jarvis.ico')}`, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll', `/out:${join(PACHET, 'Jarvis.exe')}`, join(AICI, 'Jarvis.cs')], { stdio: 'inherit' });
// Programul care apasă și citește pe ecran (aplicatie/control/JarvisControl.cs): în pachet ajunge gata construit, lângă server.
const { argumenteCsc, csc } = await import(pathToFileURL(join(SURSA, 'pc-executor.mjs')).href);
execFileSync(csc(), argumenteCsc(join(PACHET, 'JarvisControl.exe')), { stdio: 'inherit' });
if (process.argv.includes('--fara-installer')) { console.log('Pachet:', PACHET); process.exit(0); }
// Inno citește diacriticele doar dacă fișierul are semnul UTF-8 la început.
const iss = join(LUCRU, 'jarvis.iss'); writeFileSync(iss, '﻿' + readFileSync(join(AICI, 'jarvis.iss'), 'utf8').replace('SetupIconFile=jarvis.ico', `SetupIconFile=${join(AICI, 'jarvis.ico')}`));
execFileSync(join(process.env.LOCALAPPDATA, 'Programs', 'Inno Setup 6', 'ISCC.exe'), ['/Q', `/DVersiune=${VERSIUNE}`, `/DPachet=${PACHET}`, `/DIesire=${GATA}`, iss], { stdio: 'inherit' });
console.log(`Gata: ${join(GATA, 'Jarvis-Setup.exe')}, ${Math.round(statSync(join(GATA, 'Jarvis-Setup.exe')).size / 1048576)} MB`);

// Setările pentru Studio: urmărirea randărilor, previzualizarea pe telefon, spațiul pe discuri și modul filmare.
// Stau în media.json, în folderul de date al lui Jarvis, nu în setările comune: au căi de pe calculator și se schimbă doar de aici.
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, parse, resolve } from 'node:path';
import { PRIVAT, config } from './config.mjs';

import { parseJson } from './json-sigur.mjs';
const FISIER = join(PRIVAT, 'media.json');
// Lista de echipament de la care pornește omul; rândurile cu „#” sunt titluri de grup. O schimbă din Studio › Filmare.
export const LISTA_IMPLICITA = ['# Cu o seară înainte', 'Bateriile camerei, încărcate', 'Bateriile de rezervă, încărcate', 'Cardurile, golite și formatate în cameră', 'Telefonul și bateria externă, încărcate',
  '# Cameră', 'Camera', 'Obiectivele', 'Filtrele ND', 'Carduri de rezervă', '# Sunet', 'Microfonul și lavalierele', 'Baterii pentru microfoane', 'Căștile',
  '# Lumină și suport', 'Trepiedul', 'Gimbalul, încărcat', 'Luminile și acumulatorii lor', '# Altele', 'Cabluri și încărcătoare', 'Lavete pentru obiective'];
// Aceeași listă pentru cine are Jarvis în engleză (până își scrie una).
export const LISTA_IMPLICITA_EN = ['# The evening before', 'Camera batteries, charged', 'Spare batteries, charged', 'Cards, emptied and formatted in camera', 'Phone and power bank, charged',
  '# Camera', 'Camera', 'Lenses', 'ND filters', 'Spare cards', '# Sound', 'Microphone and lavaliers', 'Batteries for the microphones', 'Headphones',
  '# Light and support', 'Tripod', 'Gimbal, charged', 'Lights and their batteries', '# Other', 'Cables and chargers', 'Lens cloths'];
const listaImplicita = () => [...(config().setari?.limba === 'en' ? LISTA_IMPLICITA_EN : LISTA_IMPLICITA)];
export const IMPLICITE_MEDIA = {
  // `foldere`: unde apar exporturile ({ cale, nume }); `stabilSec`: de câte secunde trebuie să nu se mai schimbe un fișier ca să fie socotit gata; `blocatMin`: după câte minute fără nicio schimbare un export neterminat e socotit blocat.
  randari: { pornit: true, foldere: [], stabilSec: 20, blocatMin: 10, intreaba: true },
  // `lan`: previzualizarea se poate deschide și direct de pe calculator, din rețeaua de acasă; `note`: unde se scriu observațiile („langa” fișier sau proiect, ori „jarvis” = în folderul de lucru).
  // `lanNeprivat`: al doilea acord, cerut doar când rețeaua calculatorului nu are adrese private (legătura rămâne oprită fără el).
  previz: { lan: false, lanNeprivat: false, note: 'langa' },
  // `pragProcent`: avertizare sub atâta la sută liber; `praguri`: prag în GB pe disc („G:” → 200); `principal`: discul pe care se filmează (gol = cel mai mare); `bitrate`: Mbps la filmare; `luni`: de când nu s-a mai atins un dosar ca să fie propus.
  disc: { pornit: true, pragProcent: 10, praguri: {}, principal: '', bitrate: 100, luni: 6 },
  filmare: { pornit: true, seara: '19:00', dimineata: '07:00', loc: '', lista: [] }, // lista goală = cea implicită, în limba aleasă
};

const eObiect = (x) => x && typeof x === 'object' && !Array.isArray(x);
const citeste = () => { try { const o = parseJson(readFileSync(FISIER, 'utf8')); return eObiect(o) ? o : {}; } catch { return {}; } };
/** Omul și-a scris lista lui de filmare? (lista implicită, pusă la citire, nu e un semn că a folosit funcția) */
export const listaFilmareProprie = () => { const l = citeste().filmare?.lista; return Array.isArray(l) && l.length > 0; };
/** Setările de acum, completate cu valorile implicite. */
export function setariMedia() {
  const f = citeste(), r = {};
  for (const [k, v] of Object.entries(IMPLICITE_MEDIA)) r[k] = { ...structuredClone(v), ...(eObiect(f[k]) ? Object.fromEntries(Object.entries(f[k]).filter(([c]) => c in v)) : {}) };
  if (!r.filmare.lista.length) r.filmare.lista = listaImplicita();
  return r;
}

const bool = (v, nume) => { if (typeof v !== 'boolean') throw new Error(`„${nume}” poate fi doar pornit sau oprit.`); return v; };
const numar = (v, min, max, nume) => { const n = Number(v); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nume} trebuie să fie între ${min} și ${max}.`); return Math.round(n * 100) / 100; };
const ora = (v, nume) => { const t = String(v ?? '').trim(); if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`${nume}: scrie ora ca 07:00.`); return t.padStart(5, '0'); };
const disc = (v) => { const m = String(v ?? '').trim().toUpperCase().match(/^([A-Z]):?\\?$/); if (!m) throw new Error('Discul se scrie ca o literă, de exemplu D:.'); return m[1] + ':'; };
/** Un dosar de urmărit: cale completă, care există și nu e chiar rădăcina unui disc (acolo ar fi prea multe fișiere de privit). */
export function dosarBun(cale) {
  const brut = String(cale ?? '').trim().replace(/^"|"$/g, ''), c = resolve(brut);
  if (!brut || !isAbsolute(brut)) throw new Error('Scrie calea completă a folderului, de exemplu D:\\Exporturi.');
  if (parse(c).root === c) throw new Error('Alege un folder, nu tot discul.');
  let e = false; try { e = statSync(c).isDirectory(); } catch {} if (!e) throw new Error('Nu găsesc folderul acesta.');
  return c;
}

/** Verifică o schimbare parțială și întoarce setările noi, întregi. Aruncă o eroare cu mesaj pentru utilizator. */
export function verificaMedia(o, acum = setariMedia()) {
  if (!eObiect(o)) throw new Error('Nu am primit nicio setare.');
  const n = structuredClone(acum);
  for (const [k, v] of Object.entries(o)) {
    if (!(k in IMPLICITE_MEDIA) || !eObiect(v)) throw new Error(`Setare necunoscută: ${String(k).slice(0, 40)}.`);
    for (const c of Object.keys(v)) if (!(c in IMPLICITE_MEDIA[k])) throw new Error(`Setare necunoscută: ${String(c).slice(0, 40)}.`);
    if (k === 'randari') {
      if (v.pornit !== undefined) n.randari.pornit = bool(v.pornit, 'Urmărirea randărilor');
      if (v.intreaba !== undefined) n.randari.intreaba = bool(v.intreaba, 'Întrebarea despre previzualizare');
      if (v.stabilSec !== undefined) n.randari.stabilSec = numar(v.stabilSec, 5, 600, 'Timpul de liniște');
      if (v.blocatMin !== undefined) n.randari.blocatMin = numar(v.blocatMin, 2, 240, 'Timpul până la „blocat”');
      if (v.foldere !== undefined) {
        if (!Array.isArray(v.foldere) || v.foldere.length > 12) throw new Error('Cel mult 12 foldere urmărite.');
        const vazute = new Set();
        n.randari.foldere = v.foldere.map((f) => ({ cale: dosarBun(eObiect(f) ? f.cale : f), nume: String((eObiect(f) && f.nume) || '').replace(/[\r\n<>]/g, ' ').trim().slice(0, 40) })).filter((f) => !vazute.has(f.cale.toLowerCase()) && vazute.add(f.cale.toLowerCase()));
      }
    } else if (k === 'previz') {
      if (v.lan !== undefined) n.previz.lan = bool(v.lan, 'Legătura din rețeaua de acasă');
      if (v.lanNeprivat !== undefined) n.previz.lanNeprivat = bool(v.lanNeprivat, 'Acordul pentru o rețea fără adrese private');
      if (!n.previz.lan) n.previz.lanNeprivat = false; // acordul ține doar cât e pornită legătura: la următoarea pornire se cere din nou
      if (v.note !== undefined) { if (!['langa', 'jarvis'].includes(v.note)) throw new Error('Observațiile se scriu lângă fișier sau în folderul lui Jarvis.'); n.previz.note = v.note; }
    } else if (k === 'disc') {
      if (v.pornit !== undefined) n.disc.pornit = bool(v.pornit, 'Urmărirea spațiului');
      if (v.pragProcent !== undefined) n.disc.pragProcent = numar(v.pragProcent, 1, 50, 'Pragul în procente');
      if (v.bitrate !== undefined) n.disc.bitrate = numar(v.bitrate, 1, 2000, 'Bitrate-ul');
      if (v.luni !== undefined) n.disc.luni = numar(v.luni, 1, 60, 'Numărul de luni');
      if (v.principal !== undefined) n.disc.principal = String(v.principal ?? '').trim() ? disc(v.principal) : '';
      if (v.praguri !== undefined) {
        if (!eObiect(v.praguri) || Object.keys(v.praguri).length > 26) throw new Error('Pragurile pe disc nu sunt bune.');
        n.disc.praguri = Object.fromEntries(Object.entries(v.praguri).filter(([, gb]) => gb !== null && gb !== '').map(([d, gb]) => [disc(d), numar(gb, 1, 100_000, 'Pragul în GB')]));
      }
    } else if (k === 'filmare') {
      if (v.pornit !== undefined) n.filmare.pornit = bool(v.pornit, 'Modul filmare');
      if (v.seara !== undefined) n.filmare.seara = ora(v.seara, 'Seara');
      if (v.dimineata !== undefined) n.filmare.dimineata = ora(v.dimineata, 'Dimineața');
      if (v.loc !== undefined) n.filmare.loc = String(v.loc ?? '').replace(/[\r\n<>]/g, ' ').trim().slice(0, 80);
      if (v.lista !== undefined) {
        const l = (Array.isArray(v.lista) ? v.lista : String(v.lista ?? '').split(/\r?\n/)).map((x) => String(x).replace(/[<>]/g, '').trim().slice(0, 120)).filter(Boolean);
        if (l.length > 120) throw new Error('Lista de echipament are cel mult 120 de rânduri.');
        n.filmare.lista = l;
      }
    }
  }
  return n;
}

/** Verifică, scrie și întoarce setările noi. */
export function puneSetariMedia(o) {
  const n = verificaMedia(o); if (JSON.stringify(n.filmare.lista) === JSON.stringify(listaImplicita())) n.filmare.lista = []; // lista neschimbată nu se bate în cuie: urmează limba
  writeFileSync(FISIER + '.nou', JSON.stringify(n, null, 1)); renameSync(FISIER + '.nou', FISIER); return setariMedia();
}
export const _test = { FISIER, existsSync };

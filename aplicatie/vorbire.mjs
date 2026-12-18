// „Cum vorbește”: Jarvis învață, din mers, cum vorbește omul lui. Fără sesiune de probă și fără să păstreze propoziții.
// Ține minte doar: cuvinte pe care recunoașterea le stâlcește (și cum trebuiau scrise), nume folosite des, pauzele dintre cuvinte.
// Din ele ies: (a) corecturi aplicate textului recunoscut, doar când sunt sigure, (b) lista de cuvinte dată recunoașterii, (c) cât așteaptă după tăcere.
// Totul stă în folderul de date (vorbire.json), se vede și se șterge din Setări › Voce. Nimic nu pleacă de pe calculator.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRIVAT, config } from './config.mjs';
import { setari } from './setari.mjs';
import { dinCamp, numeDinDate, surseReale, vocabular as faVocabular } from './vocabular.mjs';

import { parseJson } from './json-sigur.mjs';
const simplu = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const cuvinte = (t) => String(t).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
const COMUNE = new Set('si sau este sunt pentru care din cu la in pe nu da ca mai am ai are a fost fi sa se de un o cel cea ce cum cand unde acum aici the and is are for with from this that you your have not but what when where how can will be do yes no it of to on at by an eu tu el ea noi voi imi iti ma te il le va vor as ar fie tot foarte bine doar deja apoi dupa pana fara inca'.split(' '));
const FEREASTRA = 120_000, TACERE = { scurt: 1200, lung: 2000, local: 1100, scurtSens: 600 }; // 2.0.6: mai scurte (erau 1400/2200/1300/700); „m-a tăiat” le lungește tot singur
const intre = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- Contextul unei corecturi ----------
   „Business → Seedance” e bună când se vorbește despre clipuri generate, nu în „planul de business”. O corectură poate avea deci un context:
   se aplică doar dacă în restul propoziției apare un cuvânt din el. Contextul e un domeniu cu nume (mai jos) sau o listă de cuvinte. */
const DOMENII = {
  video: 'video videoclip clip cadru cadre shot shoturi genera generez generat generare prompt model modelul imagine imagini poza poze animatie animat render randare randez film filmare filmat montaj secunde referinta referinte upscale lipsync storyboard scena scene personaj 480p 720p 1080p 4k AI seedance higgsfield dreamina kling veo wan hailuo sora runway midjourney firefly flux',
};
/** Cuvintele unui context, din domeniu, listă sau text cu virgule. Cele scrise cu literă mare („AI”) se caută exact așa; restul fără diacritice, și ca început de cuvânt. */
export function termeniContext(context) {
  const lista = (Array.isArray(context) ? context : String(context ?? '').split(/[,;]+/)).map((x) => String(x).trim()).filter(Boolean);
  return [...new Set(lista.flatMap((x) => (Object.hasOwn(DOMENII, simplu(x)) ? DOMENII[simplu(x)].split(' ') : cuvinte(x))))].slice(0, 120);
}
const potrivit = (termen, brut) => (/\p{Lu}/u.test(termen) ? brut === termen : (() => { const t = simplu(termen), w = simplu(brut); return w === t || (t.length >= 4 && w.startsWith(t)) || (w.length >= 5 && t.startsWith(w)); })());
/** E propoziția (fără cuvintele corecturii înseși) în contextul dat? */
export function inContext(text, termeni, fara = []) {
  const afara = new Set(fara.flatMap((x) => cuvinte(x)).map(simplu)), c = cuvinte(text).filter((w) => !afara.has(simplu(w)));
  return termeni.some((t) => c.some((w) => potrivit(t, w)));
}
/** Cuvintele cu înțeles dintr-o propoziție, pentru contextul învățat din mers. */
const sac = (text, fara = []) => { const afara = new Set(fara.flatMap((x) => cuvinte(x)).map(simplu)); return [...new Set(cuvinte(text).map(simplu).filter((w) => w.length >= 4 && !COMUNE.has(w) && !afara.has(w) && !/^\d+$/.test(w)))]; };

/** Cuvintele schimbate între ce a înțeles recunoașterea și ce a scris omul imediat după: [{ gresit, corect }]. Gol dacă textele nu seamănă destul. */
export function perechi(auzit, scris) {
  const a = cuvinte(auzit), b = cuvinte(scris), A = a.map(simplu), B = b.map(simplu), n = a.length, m = b.length;
  if (n < 2 || m < 2 || n > 60 || m > 60) return [];
  // Cel mai lung șir comun de cuvinte; ce rămâne între bucățile comune sunt înlocuirile.
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const comune = L[0][0]; if (comune < 2 || comune / Math.max(n, m) < 0.5) return [];
  const r = []; let i = 0, j = 0, di = 0, dj = 0;
  const inchide = () => { const x = a.slice(di, i), y = b.slice(dj, j); if (x.length && y.length && x.length <= 2 && y.length <= 2) r.push({ gresit: x.join(' '), corect: y.join(' ') }); else if (x.length || y.length) r.push(null); };
  while (i < n && j < m) {
    if (A[i] === B[j]) { inchide(); i++; j++; di = i; dj = j; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  i = n; j = m; inchide();
  // Prea multe diferențe sau bucăți adăugate ori scoase: e altă propoziție, nu o corectură.
  if (r.length > 2 || r.includes(null)) return [];
  return r.filter((p) => { const g = simplu(p.gresit), c = simplu(p.corect); return g !== c && g.length >= 3 && c.length >= 3 && !COMUNE.has(g) && !COMUNE.has(c) && !/^\d+$/.test(g) && !/^\d+$/.test(c); });
}

/** Numele din ce scrie omul: cuvinte cu literă mare în mijlocul propoziției sau cu forme ca „4K”, „DaVinci”. */
export function nume(text) {
  const r = [];
  for (const prop of String(text).split(/[.!?\n]+/)) {
    const c = cuvinte(prop);
    c.forEach((x, i) => { if (x.length >= 3 && x.length <= 30 && !COMUNE.has(simplu(x)) && ((i > 0 && /^\p{Lu}/u.test(x)) || /\p{Ll}\p{Lu}/u.test(x))) r.push(x); });
  }
  return r;
}

const GOL = () => ({ v: 1, corectii: [], cuvinte: {}, pauze: [], taiate: [], mesaje: 0, reluari: 0, vorbit: { cuvinte: 0, ms: 0 }, sterse: [], la: null });

/**
 * @param {{fisier: string, personale?: () => {gresit: string, corect: string}[], pornit?: () => boolean, acum?: () => number}} o
 * `personale` sunt corecturile din configurarea proprietarului: sigure din prima, dar se pot șterge ca oricare alta.
 */
export function creeazaVorbire({ fisier, personale = () => [], pornit = () => true, acum = () => Date.now(), vocab = () => ({ manual: [], nume: [] }) }) {
  let d = null, ultima = null; // ultimul mesaj spus cu vocea: rămâne doar în memorie, două minute
  const citeste = () => { if (d) return d; try { d = existsSync(fisier) ? { ...GOL(), ...parseJson(readFileSync(fisier, 'utf8')) } : GOL(); } catch { d = GOL(); } return d; };
  const scrie = () => { d.la = new Date(acum()).toISOString(); try { writeFileSync(fisier + '.nou', JSON.stringify(d)); renameSync(fisier + '.nou', fisier); } catch (e) { console.error('Nu am putut scrie ce am învățat despre vorbire:', e.message); } };
  const cheie = (g) => simplu(g).replace(/\s+/g, ' ').trim();
  const sigura = (c) => c.sursa !== 'invatat' || (c.vazut >= 2 && c.vazut > 2 * (c.respins ?? 0));
  /** Toate corecturile: cele învățate sau scrise de mână, plus cele personale care nu au fost șterse. */
  function corectii() {
    const s = citeste(), are = new Set(s.corectii.map((c) => cheie(c.gresit))), sterse = new Set(s.sterse);
    const p = (personale() ?? []).filter((c) => c?.gresit && c?.corect && !are.has(cheie(c.gresit)) && !sterse.has(cheie(c.gresit))).map((c) => ({ gresit: String(c.gresit), corect: String(c.corect), vazut: 0, respins: 0, sursa: 'personal', ...(c.context ? { context: c.context } : {}) }));
    return [...s.corectii, ...p].map((c) => ({ ...c, sigura: sigura(c) }));
  }

  /** Aplică textului recunoscut corecturile sigure. `original` apare doar dacă s-a schimbat ceva. */
  function corecteaza(text) {
    text = String(text ?? ''); if (!pornit()) return { text, schimbari: [] };
    const schimbari = []; let r = text;
    // Cele mai lungi întâi, ca „b lendar” să prindă înaintea unei corecturi pentru „lendar”.
    for (const c of corectii().filter((x) => x.sigura).sort((x, y) => y.gresit.length - x.gresit.length)) {
      const model = cuvinte(c.gresit).map((w) => [...w].map((l) => { const b = simplu(l); return /[a-z]/.test(b) ? `[${b}${b.toUpperCase()}${VARIANTE[b] ?? ''}]` : l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('')).join('[\\s-]+');
      if (!model) continue;
      // Corectura cu context (dat de om sau învățat după ce a fost întoarsă o dată) se aplică doar când restul propoziției e despre același lucru.
      const termeni = c.context ? termeniContext(c.context) : c.legat && c.cu?.length ? c.cu : null;
      if (termeni && !inContext(text, termeni, [c.gresit, c.corect])) continue;
      // Și invers: propozițiile în care omul a scris cuvântul înapoi arată unde corectura nu are ce căuta.
      if (!termeni && c.nu?.length && inContext(text, c.nu, [c.gresit, c.corect])) continue;
      r = r.replace(new RegExp(`(?<![\\p{L}\\p{N}])${model}(?![\\p{L}\\p{N}])`, 'gu'), (gasit) => { if (gasit === c.corect) return gasit; schimbari.push({ din: gasit, in: c.corect }); return c.corect; });
    }
    return schimbari.length ? { text: r, original: text, schimbari } : { text, schimbari };
  }

  function invata(gresit, corect, sursa = 'invatat', propozitie = '') {
    const s = citeste(), k = cheie(gresit); let c = s.corectii.find((x) => cheie(x.gresit) === k);
    if (c && sursa === 'invatat' && simplu(c.corect) !== simplu(corect)) { if (c.sursa !== 'invatat') return c; c.respins = (c.respins ?? 0) + 1; if (c.respins > c.vazut) { c.corect = corect; c.vazut = 1; c.respins = 0; } return c; } // omul a scris altceva de data asta
    if (!c) { if (s.corectii.length >= 300) s.corectii.splice(s.corectii.findIndex((x) => x.sursa === 'invatat'), 1); s.corectii.push(c = { gresit, corect, vazut: 0, respins: 0, sursa }); }
    c.corect = corect; c.vazut++; c.la = new Date(acum()).toISOString(); if (sursa !== 'invatat') c.sursa = sursa;
    if (propozitie) c.cu = [...new Set([...(c.cu ?? []), ...sac(propozitie, [gresit, corect])])].slice(-40);
    s.sterse = s.sterse.filter((x) => x !== k); return c;
  }

  /**
   * O cerere tocmai sosită. `voce` (obiect sau lipsă) spune că a fost rostită și cum: { ms, pauze: [ms], taiat }.
   * Întoarce textul de folosit mai departe și, dacă a fost corectat, originalul.
   */
  function laCerere({ text, voce }) {
    text = String(text ?? ''); const s = citeste(), t = acum(), invat = pornit();
    if (voce) {
      const r = corecteaza(text);
      if (invat) {
        s.mesaje++;
        const p = (Array.isArray(voce.pauze) ? voce.pauze : []).map(Number).filter((x) => x >= 150 && x <= 6000).slice(0, 40); s.pauze.push(...p); if (s.pauze.length > 300) s.pauze.splice(0, s.pauze.length - 300);
        s.taiate.push(voce.taiat === true ? 1 : 0); if (s.taiate.length > 20) s.taiate.shift();
        const ms = Number(voce.ms); if (ms >= 300 && ms <= 120_000) { s.vorbit.cuvinte += cuvinte(text).length; s.vorbit.ms += ms; if (s.vorbit.ms > 3_600_000) { s.vorbit.cuvinte = Math.round(s.vorbit.cuvinte / 2); s.vorbit.ms = Math.round(s.vorbit.ms / 2); } }
        // Aceeași propoziție spusă a doua oară la scurt timp: prima nu a ieșit bine.
        if (ultima && t - ultima.la < FEREASTRA && perechi(ultima.original, text).length) s.reluari++;
        scrie();
      }
      ultima = { original: text, corectat: r.text, schimbari: r.schimbari, la: t };
      return r;
    }
    if (invat) {
      let schimbat = false;
      // Scris imediat după un mesaj rostit și aproape la fel: diferențele sunt cuvintele pe care recunoașterea le-a greșit.
      if (ultima && t - ultima.la < FEREASTRA) {
        for (const p of perechi(ultima.original, text)) { invata(p.gresit, p.corect, 'invatat', text); schimbat = true; }
        // Omul a scris înapoi cuvântul pe care i l-am „corectat”: corectura aceea era greșită.
        for (const x of ultima.schimbari) if (new RegExp(`(?<![\\p{L}\\p{N}])${x.din.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text) && !text.includes(x.in)) { const c = s.corectii.find((y) => cheie(y.gresit) === cheie(x.din)) ?? pastreazaPersonala(x.din);
          if (!c) continue; schimbat = true; c.nu = [...new Set([...(c.nu ?? []), ...sac(text, [c.gresit, c.corect])])].slice(-40);
          // Întoarsă într-o propoziție despre altceva decât cele în care a fost învățată: corectura rămâne bună, dar doar în contextul ei.
          if (!c.context && c.cu?.length && !inContext(text, c.cu, [c.gresit, c.corect])) c.legat = true;
          else if (c.context) c.respins = c.respins ?? 0; // are deja context: o întoarcere în afara lui nu ar fi trebuit să se întâmple, iar una în context e o excepție
          else c.respins = (c.respins ?? 0) + 1; }
        if (schimbat) ultima = null;
      }
      for (const n of nume(text.slice(0, 2000))) { const k = n; const e = s.cuvinte[k] ?? (s.cuvinte[k] = { n: 0 }); e.n++; e.la = t; schimbat = true; }
      const chei = Object.keys(s.cuvinte); if (chei.length > 400) for (const k of chei.sort((x, y) => s.cuvinte[x].n - s.cuvinte[y].n || s.cuvinte[x].la - s.cuvinte[y].la).slice(0, chei.length - 300)) delete s.cuvinte[k];
      if (schimbat) scrie();
    }
    return { text, schimbari: [] };
  }

  /** O corectură personală întoarsă de om trece în fișier, ca să-și poată ține socotelile; null dacă nu e una personală. */
  function pastreazaPersonala(gresit) { const p = corectii().find((c) => c.sursa === 'personal' && cheie(c.gresit) === cheie(gresit)); if (!p) return null; const { sigura: _, ...c } = p; citeste().corectii.push(c); return c; }

  /** Cuvintele date recunoașterii, ca să le scrie corect: formele bune din corecturi și numele folosite de cel puțin trei ori. */
  function hotwords(max = 30) {
    // Fără învățare rămân doar cuvintele scrise de om și numele din date.
    if (!pornit()) { const v = vocab() ?? {}; return faVocabular({ manual: v.manual ?? [], nume: v.nume ?? [] }, { max, litere: 320 }); }
    const s = citeste(), r = new Map();
    for (const c of corectii()) if (c.sigura) for (const w of [c.corect]) r.set(simplu(w), w);
    for (const [k, e] of Object.entries(s.cuvinte).filter(([, e]) => e.n >= 3).sort((a, b) => b[1].n - a[1].n)) if (!r.has(simplu(k))) r.set(simplu(k), k);
    // Vocabularul personal (vocabular.mjs): cuvintele scrise de om primele, apoi ce s-a învățat, apoi numele din date.
    const v = vocab() ?? {};
    return faVocabular({ manual: v.manual ?? [], nume: [...r.values(), ...(v.nume ?? [])] }, { max, litere: 320 });
  }

  /** Cât se așteaptă după tăcere, în ms: `scurt` după o bucată încheiată, `lung` cât încă se aude ceva, `local` pentru înregistrarea locală,
   * `scurtSens` după o frază care pare încheiată (router.mjs, frazaIncheiata): 600 ms, plus 150 ms pentru fiecare „m-a tăiat” din ultimele 20, între 500 și 1.400. */
  function tacere() {
    const s = citeste(), taiateAcum = (s.taiate ?? []).reduce((x, y) => x + y, 0), scurtSens = intre(Math.round((TACERE.scurtSens + taiateAcum * 150) / 50) * 50, 500, 1400);
    if (!pornit() || s.pauze.length < 15) return { ...TACERE, ...(pornit() ? { scurtSens } : {}), invatat: false };
    const p = [...s.pauze].sort((a, b) => a - b), p90 = p[Math.min(p.length - 1, Math.floor(p.length * 0.9))], taiate = s.taiate.reduce((x, y) => x + y, 0);
    // Pauzele mai lungi decât așteptarea nu se văd (cererea a plecat deja); de aceea fiecare „m-a tăiat” o lungește.
    const scurt = intre(Math.round((p90 * 1.25 + 250 + taiate * 150) / 50) * 50, 1000, 2800);
    return { scurt, lung: intre(scurt + 800, 1800, 3600), local: intre(scurt - 100, 900, 2700), scurtSens: Math.min(scurtSens, scurt), invatat: true };
  }

  function sterge({ corectie, cuvant, tot } = {}) {
    const s = citeste();
    if (tot === true) { const sterse = [...new Set([...s.sterse, ...(personale() ?? []).map((c) => cheie(c.gresit))])]; d = { ...GOL(), sterse }; ultima = null; }
    else if (corectie != null) { const k = cheie(corectie); s.corectii = s.corectii.filter((c) => cheie(c.gresit) !== k); if (!s.sterse.includes(k)) s.sterse.push(k); s.sterse = s.sterse.slice(-300); }
    else if (cuvant != null) delete s.cuvinte[String(cuvant)];
    scrie(); return pentruPagina();
  }
  /** O corectură scrisă de mână în Setări: sigură din prima. */
  function adauga({ gresit, corect, context }) {
    gresit = String(gresit ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); corect = String(corect ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (cuvinte(gresit).length < 1 || cuvinte(corect).length < 1 || simplu(gresit).length < 3) throw new Error('Scrie cuvântul cum îl aude Jarvis (cel puțin 3 litere) și cum trebuie scris.');
    if (simplu(gresit) === simplu(corect) && gresit === corect) throw new Error('Cele două forme sunt la fel.');
    if (COMUNE.has(simplu(gresit))) throw new Error('Cuvântul acesta e prea obișnuit ca să fie înlocuit mereu.');
    const c = invata(gresit, corect, 'manual'), ctx = termeniContext(String(context ?? '').slice(0, 200)).length ? String(context).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    if (ctx) c.context = ctx; else delete c.context; delete c.legat; delete c.nu; scrie(); return pentruPagina();
  }

  function pentruPagina() {
    const s = citeste();
    return { tip: 'vorbire', pornit: pornit(), mesaje: s.mesaje, reluari: s.reluari, la: s.la,
      corectii: corectii().map(({ gresit, corect, vazut, sursa, sigura: ok, context, legat, cu }) => ({ gresit, corect, vazut, sursa, sigura: ok, ...(context ? { context: Array.isArray(context) ? context.join(', ') : String(context) } : legat && cu?.length ? { context: cu.slice(-6).join(', '), invatat: true } : {}) })),
      cuvinte: Object.entries(s.cuvinte).sort((a, b) => b[1].n - a[1].n).slice(0, 40).map(([cuvant, e]) => ({ cuvant, n: e.n })),
      hotwords: hotwords(), tacere: tacere(), pauze: s.pauze.length, cuvintePeMinut: s.vorbit.ms >= 20_000 ? Math.round(s.vorbit.cuvinte / (s.vorbit.ms / 60_000)) : null };
  }
  /** Ce are nevoie pagina la fiecare pornire: cuvintele pentru recunoaștere și așteptarea după tăcere. */
  const pentruClient = () => ({ hotwords: hotwords(), tacere: tacere() });
  const pentruGraf = () => { const s = citeste(), c = corectii(); return { pornit: pornit(), mesaje: s.mesaje, corectii: c.filter((x) => x.sigura).length, inProba: c.filter((x) => !x.sigura).length, cuvinte: hotwords().length, la: s.la }; };

  return { laCerere, corecteaza, hotwords, tacere, sterge, adauga, pentruPagina, pentruClient, pentruGraf, corectii };
}
// Litere pe care recunoașterea le scrie cu sau fără semn: „ș” prinde și „s”, ca o corectură să nu depindă de diacritice.
const VARIANTE = { a: 'ăâĂÂ', i: 'îÎ', s: 'șşȘŞ', t: 'țţȚŢ' };

/** Vocea citită din câmpul `voce` al unei cereri (text JSON venit de pe orice ecran): obiect curat sau null. */
export function citesteVoce(v) {
  if (v == null || v === false) return null; if (v === true) return {};
  try { const o = typeof v === 'string' ? JSON.parse(v.slice(0, 2000)) : v; return o && typeof o === 'object' && !Array.isArray(o) ? { ms: Number(o.ms) || 0, pauze: Array.isArray(o.pauze) ? o.pauze.slice(0, 40).map(Number) : [], taiat: o.taiat === true } : null; } catch { return null; }
}

/** Cea a acestui Jarvis: fișierul stă în folderul de date; corecturile personale vin din configurarea proprietarului. */
// Numele din date se recitesc cel mult o dată pe minut, în fundal; cuvintele scrise de om se văd pe loc.
let numeDate = [], cititeLa = 0;
const numeProaspete = () => { if (Date.now() - cititeLa > 60_000) { cititeLa = Date.now(); numeDinDate(surseReale(PRIVAT)).then((l) => { numeDate = l; }, () => {}); } return numeDate; };
export const vocabularPersonal = () => ({ manual: dinCamp(setari().voce.cuvinte), nume: numeProaspete() });
export const vorbire = creeazaVorbire({ fisier: join(PRIVAT, 'vorbire.json'), personale: () => config().personal?.vorbire?.corectii ?? [], pornit: () => setari().voce.invata !== false, vocab: vocabularPersonal });

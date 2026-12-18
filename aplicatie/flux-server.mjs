// Lipiciul dintre server și cele trei lucruri de aici: „Fă tu în Claude Code” (cc-lucrare.mjs), rețetele (retete.mjs) și cronologia pe proiect (cronologie-proiect.mjs).
// Serverul primește un singur obiect: `cere(ce, date, dePe)` pentru pagină și telefon, `prinde(text)` pentru ce se spune în conversație, `laAcord` pentru jurnalul acordurilor și `pentruGraf()` pentru nodul din pagina Agenți.
// O lucrare pornită de aici e o lucrare obișnuită a conversației: se vede pe toate ecranele, cere acordul pe aceleași carduri și se oprește cu același buton.
import { config } from './config.mjs';
import { ultimele } from './istoric.mjs';
import * as C from './cc-lucrare.mjs';
import * as K from './cronologie-proiect.mjs';
import * as P from './punte.mjs';
import * as R from './retete.mjs';
import { acordCostCC } from './idei-server.mjs';

const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const minute = (sec) => (sec < 90 ? `${Math.max(1, Math.round(sec))} s` : `${Math.round(sec / 60)} min`);

/**
 * `d`: { lucrari (tabla de lucrări, lucrari.mjs; poate lipsi), lucrareProprie(o, lucru), opresteLucrare(id), semnaleaza(e), anunta(text, extra), intreaba (modelul ieftin sau null), ruleaza (creierul, pentru pașii „cere”), motorPentru(portofel), cont() }.
 * `d.portofel` e doar pentru probe: din ce se plătește sesiunea (altfel mereu abonamentul).
 */
export function creeazaFlux(d) {
  const rulari = new Map(); // lucrările din Claude Code de la pornirea aceasta: id-ul lucrării → starea ei
  const semn = (ce, id) => { try { d.semnaleaza({ tip: 'flux', ce, ...(id ? { lucrare: id } : {}) }); } catch {} };
  const intreaba = d.intreaba ? (o) => d.intreaba(o) : null;

  /* ---------- Fă tu în Claude Code ---------- */
  const folderulProiectului = (proiect) => {
    if (!proiect) return '';
    const dinPunte = P.cronologie({ proiect, limita: 40 }).map((r) => r.folder), dinJurnal = K.jurnal().filter((j) => j.fel === 'cc' && j.folder && P.norm(j.proiect ?? '') === P.norm(proiect)).reverse().map((j) => j.folder);
    for (const f of [...dinJurnal, ...dinPunte]) { if (!f) continue; try { return C.folderBun(f); } catch {} }
    return '';
  };
  /** Ce ar porni: proiectul, folderul, modelul și brieful. Fără niciun efect; aruncă dacă cererea sau folderul nu sunt bune. */
  async function pregateste({ cerere, proiect = '', folder = '', model = '' }, { rafinat = true } = {}) {
    cerere = String(cerere ?? '').trim().slice(0, 8000); if (cerere.length < 4) throw new Error('Spune ce să facă în Claude Code.');
    proiect = peRand(proiect, 80) || (() => { const p = P.proiectPentru({ titlu: cerere }); return p.cunoscut ? p.nume : ''; })();
    const unde = C.folderBun(folder || folderulProiectului(proiect) || config().folder), m = C.alegeModel({ cerere, model });
    const r = rafinat ? await C.rafineaza({ cerere, proiect, intreaba }) : { rafinat: null, cost: 0 };
    const pred = proiect ? P.predare({ proiect }) : ''; // doar titlul și data înseamnă că Jarvis nu știe nimic despre proiect: secțiunea ar fi goală
    const b = C.scrieBrief({ cerere, proiect, folder: unde, predare: pred.split('\n').filter((l) => l.trim()).length > 2 ? pred : '', rafinat: r.rafinat });
    return { cerere, proiect, folder: unde, model: m.model, motiv: m.motiv, titlu: b.titlu, brief: b.text };
  }
  const pentruEcran = (r, pc) => ({ id: r.id, titlu: r.titlu, proiect: r.proiect, model: r.model, stare: r.stare, inceput: r.inceput, ...(r.sfarsit ? { sfarsit: r.sfarsit } : {}), ...(r.sesiune ? { sesiune: r.sesiune } : {}), ...(pc ? { folder: r.folder, brief: r.fisierBrief ?? '' } : {}),
    pasi: r.pasi.slice(-12), nrPasi: r.nrPasi, ...(r.rezumat ? { rezumat: r.rezumat } : {}), ...(r.eroare ? { eroare: r.eroare } : {}), ...(r.durataSec ? { durataSec: r.durataSec } : {}), ...(r.echivalent ? { echivalent: r.echivalent } : {}) });
  /** Lucrările de arătat: cele în curs, apoi ultimele încheiate (și cele dinaintea repornirii, din jurnal). */
  function listaRulari(pc) {
    const vii = [...rulari.values()].sort((a, b) => b.inceput - a.inceput), stiute = new Set(vii.map((r) => r.id));
    const vechi = K.jurnal().filter((j) => j.fel === 'cc' && !stiute.has(j.lucrare)).slice(-12).reverse().map((j) => ({ id: j.lucrare, titlu: j.titlu ?? '', proiect: j.proiect ?? '', model: j.model ?? '', stare: j.stare ?? 'gata', inceput: Date.parse(j.la) - (j.durataSec ?? 0) * 1000, sfarsit: Date.parse(j.la), sesiune: j.sesiune, folder: j.folder ?? '', fisierBrief: j.brief ?? '', pasi: [], nrPasi: j.pasi ?? 0, rezumat: j.rezumat ?? '', durataSec: j.durataSec, echivalent: j.echivalent }));
    return [...vii, ...vechi].slice(0, 16).map((r) => pentruEcran(r, pc));
  }
  const inLucru = () => [...rulari.values()].filter((r) => r.stare === 'pregatesc' || r.stare === 'lucreaza');
  async function disponibil() { try { const c = await d.cont(); return !c.claude ? { ok: false, motiv: 'fara-claude' } : !c.abonament && !d.portofel ? { ok: false, motiv: 'fara-abonament' } : { ok: true, motiv: '' }; } catch { return { ok: false, motiv: 'fara-claude' }; } }

  /** Lucrarea, ca funcție pentru conversația comună. Totul se vede acolo: modelul ales, pașii, cardurile de acord, rezumatul. */
  // Rularea se vede și pe tabla de lucrări (HUD, paletă, widgetul de pe telefon), cu pasul de acum; cel mult o schimbare pe secundă.
  const peTabla = (r, stare, detalii = '') => { try { d.lucrari?.pune({ id: 'cc:' + r.id, fel: 'claude-code', titlu: r.titlu, stare, detalii, sursa: r.proiect }); } catch (e) { console.error(e); } };
  const lucruCC = (cerut) => async ({ emite, cereAcord, opreste, id, autonom }) => {
    const ales = C.alegeModel(cerut), r = { id, titlu: peRand(cerut.cerere, 80), proiect: cerut.proiect ?? '', model: ales.model, stare: 'pregatesc', inceput: Date.now(), folder: '', pasi: [], nrPasi: 0 };
    emite({ tip: 'decizie', model: ales.model, effort: 'high', nivel: 5, motiv: 'lucrare dată lui Claude Code', portofel: d.portofel ?? 'abonament', dece: ales.motiv, agent: C.AGENT_CC, ...(r.proiect ? { proiect: r.proiect } : {}) });
    emite({ tip: 'pas', agent: C.AGENT_CC });
    const lipsa = await disponibil();
    if (!lipsa.ok) return emite({ tip: 'eroare', mesaj: lipsa.motiv === 'fara-abonament' ? 'Lucrul în Claude Code merge pe abonamentul Claude, iar el nu e conectat pe acest calculator.' : 'Claude nu e instalat pe acest calculator. Îl pui din Setări, la pașii de configurare.' });
    if (inLucru().length >= 2) return emite({ tip: 'eroare', mesaj: 'Lucrează deja două sesiuni Claude Code. Așteaptă una sau oprește-o.' });
    if (!(await acordCostCC(ales.model, d.portofel ?? 'abonament', { emite, cereAcord, opreste, jurnal: K.jurnal }))) return emite({ tip: 'gata', raspuns: 'Bine, nu am pornit Claude Code.' }); // estimarea înainte; peste prag, pe credit plătit, întreabă
    rulari.set(id, r); semn('cc', id); peTabla(r, 'ruleaza', 'scriu brieful'); let ultimaTabla = 0;
    let p; try { emite({ tip: 'unealta', nume: 'brief', agent: C.AGENT_CC }); p = await pregateste(cerut); } catch (e) { rulari.delete(id); semn('cc', id); peTabla(r, 'eroare', peRand(e.message, 150)); return emite({ tip: 'eroare', mesaj: peRand(e.message, 300) }); }
    if (inLucru().some((x) => x !== r && x.folder && x.folder.toLowerCase() === p.folder.toLowerCase())) { rulari.delete(id); semn('cc', id); peTabla(r, 'eroare', 'folderul e ocupat de altă sesiune'); return emite({ tip: 'eroare', mesaj: 'În folderul acesta lucrează deja o sesiune Claude Code. Așteapt-o sau oprește-o.' }); }
    Object.assign(r, { titlu: p.titlu, proiect: p.proiect, folder: p.folder, fisierBrief: C.pastreazaBrief(p.brief), stare: 'lucreaza' });
    if (p.proiect && !cerut.proiect) emite({ tip: 'decizie', model: ales.model, effort: 'high', nivel: 5, motiv: 'lucrare dată lui Claude Code', portofel: d.portofel ?? 'abonament', dece: ales.motiv, agent: C.AGENT_CC, proiect: p.proiect });
    emite({ tip: 'text', bucata: `Am scris brieful și am pornit Claude Code (${ales.model}) în ${p.folder}.\n\n` }); semn('cc', id); peTabla(r, 'ruleaza', ales.model);
    let rez;
    try {
      const motor = await d.motorPentru(d.portofel ?? 'abonament'); if (!motor) throw new Error('Claude nu e instalat pe acest calculator.');
      rez = await C.ruleazaCC({ brief: p.brief, folder: p.folder, model: ales.model, titlu: p.titlu }, { motor, emite, cereAcord, opreste, autonom, buget: d.portofel === 'api' ? d.buget ?? 0.5 : 0,
        laSesiune: (s) => { r.sesiune = s; semn('cc', id); }, laPas: (pas) => { r.pasi.push(pas.detaliu ? `${pas.unealta}: ${pas.detaliu}` : pas.unealta); if (r.pasi.length > 30) r.pasi.shift(); r.nrPasi++; if (Date.now() - ultimaTabla > 1000) { ultimaTabla = Date.now(); peTabla(r, 'ruleaza', r.pasi.at(-1)); } } });
    } catch (e) { rez = { sesiune: r.sesiune, rezumat: '', cost: 0, durataSec: Math.round((Date.now() - r.inceput) / 1000), ture: 0, pasi: [], refuzate: [], eroare: peRand(e.message, 300), oprit: false }; }
    const stare = rez.oprit ? 'oprit' : rez.eroare ? 'eroare' : 'gata', pornita = rez.pasi.length > 0 || !!rez.rezumat;
    peTabla(r, stare, stare === 'eroare' ? peRand(rez.eroare, 150) : r.nrPasi === 1 ? 'un pas' : r.nrPasi + ' pași');
    Object.assign(r, { stare, sfarsit: Date.now(), sesiune: pornita ? rez.sesiune : r.sesiune, rezumat: rez.rezumat, eroare: rez.eroare ?? '', durataSec: rez.durataSec, echivalent: rez.cost });
    K.noteaza({ fel: 'cc', lucrare: id, proiect: p.proiect, titlu: p.titlu, model: ales.model, sesiune: pornita ? rez.sesiune : '', folder: p.folder, brief: r.fisierBrief, rezumat: rez.rezumat || rez.eroare, stare, durataSec: rez.durataSec, pasi: r.nrPasi, ture: rez.ture, refuzate: rez.refuzate, ...(d.portofel === 'api' ? { cost: rez.cost } : { echivalent: rez.cost }) });
    // Sesiunea intră și în cronologia punții, ca următoarea sesiune Claude Code și predările să știe de ea.
    if (pornita) { try { P.adaugaCronologie({ proiect: p.proiect, sursa: 'Claude Code', id: rez.sesiune, titlu: p.titlu, text: rez.rezumat || rez.eroare || '', folder: p.folder, cheie: `cc:${rez.sesiune}:jarvis` }); } catch (e) { console.error(e); } }
    semn('cc', id);
    const cap = stare === 'gata' ? `Claude Code a terminat: ${p.titlu}.` : stare === 'oprit' ? `Am oprit lucrul din Claude Code: ${p.titlu}.` : `Claude Code s-a oprit cu o eroare: ${p.titlu}.`;
    const coada = [pornita ? `Sesiunea e păstrată: o continui din „Continuă în Claude Code” sau, în ${p.folder}, cu: claude --resume ${rez.sesiune}` : 'Sesiunea nu a apucat să pornească.', `${ales.model} · ${minute(rez.durataSec)} · ${r.nrPasi === 1 ? 'un pas' : r.nrPasi + ' pași'}${rez.refuzate.length ? ` · ${rez.refuzate.length === 1 ? 'un acord refuzat' : rez.refuzate.length + ' acorduri refuzate'}` : ''}`].join('\n');
    const text = [cap, rez.rezumat || (rez.eroare ? `Motivul: ${rez.eroare}` : ''), coada].filter(Boolean).join('\n\n');
    try { d.anunta(`${cap}${pornita ? ' O poți continua de unde a rămas.' : ''}`, { panou: 'flux-cc' }); } catch (e) { console.error(e); }
    if (stare === 'eroare' && !pornita) return emite({ tip: 'eroare', mesaj: text });
    emite({ tip: 'gata', raspuns: text, cost: d.portofel === 'api' ? rez.cost : 0 });
  };
  /** „Fă asta în Claude Code”, fără să spună ce: lucrarea e ultima cerere din conversație. */
  function dinConversatie() { const x = ultimele(6).filter((y) => !y.anunt && !y.eroare && y.cerere && Date.now() - Date.parse(y.la) < 30 * 60_000 && !C.prindeCerere(y.cerere)).at(-1); return x ? `${x.cerere}${x.raspuns ? `\n\nCe i-a răspuns Jarvis până acum: ${peRand(x.raspuns, 800)}` : ''}` : ''; }

  /* ---------- Rețetele ---------- */
  const fara = (motiv, extra = {}) => ({ tip: 'decizie', model: 'Fără model', effort: null, nivel: 0, motiv, portofel: 'gratuit', dece: '', ...extra });
  const lucruReteta = (r, dati) => async ({ emite, cereAcord, opreste, id, autonom, deLa }) => {
    const { valori, lipsa } = R.completeaza(r, dati), proiect = peRand(valori.proiect || valori.client || '', 80), meta = { reteta: r.id, ...(proiect ? { proiect } : {}) };
    emite(fara('rețetă învățată', meta));
    if (lipsa.length) return emite({ tip: 'gata', raspuns: `Pentru rețeta „${r.nume}” îmi lipsește: ${lipsa.join(', ')}.\n\nSpune, de exemplu: „pornește rețeta ${r.nume}: ${lipsa.map((n) => n + ' = …').join('; ')}”, sau porneșt-o din Rețete.` });
    let ultima = null;
    // Un pas „cere” e o cerere obișnuită dată lui Jarvis, în aceeași lucrare: modelul, uneltele și cardurile de acord sunt ale lui.
    const cere = d.ruleaza ? async (text) => { let x = null; try { await d.ruleaza(text, { autonom, opreste, lucrare: id, deLa, cereAcord, emite: (e) => { if (e.tip === 'gata') x = { raspuns: e.raspuns, cost: e.cost || 0 }; else if (e.tip === 'eroare') x = { raspuns: e.mesaj, eroare: true }; else { if (e.tip === 'decizie') ultima = e; emite(e.tip === 'decizie' ? { ...e, ...meta } : e); } } }); } catch (e) { if (opreste.signal.aborted) throw e; x = { raspuns: peRand(e.message, 300), eroare: true }; } return x ?? { raspuns: '', eroare: true }; } : null;
    let rez; try { rez = await R.ruleazaReteta(r, dati, { baza: config().folder, cereAcord, semnal: opreste.signal, emite, intreaba, cere, pas: (p) => emite(fara(`Rețeta „${r.nume}”, pasul ${p}`, meta)) }); } catch (e) { if (opreste.signal.aborted) throw e; return emite({ tip: 'eroare', mesaj: peRand(e.message, 300) }); }
    if (opreste.signal.aborted) throw new Error('oprit');
    const rele = rez.pasi.filter((x) => x.stare === 'eroare' || x.stare === 'refuzat').length;
    K.noteaza({ fel: 'reteta', lucrare: id, reteta: r.id, proiect, titlu: `Rețeta „${r.nume}”${proiect ? ': ' + proiect : ''}`, rezumat: rez.text, stare: rele ? 'cu-lipsuri' : 'gata', pasi: rez.pasi.length, cost: rez.cost });
    emite(ultima ? { ...ultima, motiv: `Rețeta „${r.nume}”, gata`, ...meta } : fara(`Rețeta „${r.nume}”, gata`, meta)); // panoul Model: rețeta a rulat, nu a fost învățată acum
    emite({ tip: 'gata', raspuns: rez.text, cost: rez.cost });
  };
  const descrie = (r) => `„${r.nume}”, cu ${r.pasi.length === 1 ? 'un pas' : r.pasi.length + ' pași'}:\n${r.pasi.map((p, i) => `${i + 1}. ${p.titlu}`).join('\n')}\n\nO pornești cu: „${r.fraza}”. O poți schimba la Rețete.`;
  const lucruInvata = ({ nume, text }) => async ({ emite }) => {
    emite(fara('rețetă învățată'));
    let x; try { x = text == null ? await R.dinIstoric({ schimburi: ultimele(30).filter((y) => Date.now() - Date.parse(y.la) < 60 * 60_000), nume, intreaba }) : await R.dinDescriere({ nume, text, intreaba }); } catch (e) { return emite({ tip: 'gata', raspuns: peRand(e.message, 300) }); }
    let r; try { r = R.salveaza(x.reteta, { noua: true }); } catch (e) { return emite({ tip: 'eroare', mesaj: peRand(e.message, 300) }); }
    semn('retete');
    emite({ tip: 'gata', raspuns: `Am salvat rețeta ${descrie(r)}${x.cuModel ? '' : '\n\nAm păstrat pașii cum i-ai spus: fiecare e o cerere pe care mi-o dau mie.'}` });
  };
  const lucruLista = () => async ({ emite }) => { emite(fara('rețetă învățată')); const l = R.lista(); emite({ tip: 'gata', raspuns: l.length ? `Știu ${l.length === 1 ? 'o rețetă' : l.length + ' rețete'}.\n\n${l.map((r) => `${r.nume}: „${r.fraza}”`).join('\n')}` : 'Nu am nicio rețetă încă. Îmi poți spune: „învață rețeta …”.' }); };

  /* ---------- Ce se spune în conversație ---------- */
  /** Întoarce lucrarea de făcut pentru un text spus sau scris, ori null dacă textul e o cerere obișnuită. */
  function prinde(text) {
    const cc = C.prindeCerere(text);
    if (cc) { const cerere = cc.cerere.length >= 4 ? cc.cerere : dinConversatie(); return cerere ? lucruCC({ ...cc, cerere }) : async ({ emite }) => { emite(fara('lucrare dată lui Claude Code')); emite({ tip: 'gata', raspuns: 'Spune și ce să facă: „fă tu în Claude Code: …”.' }); }; }
    const r = R.prindeReteta(text); if (!r) return null;
    return r.ce === 'ruleaza' ? lucruReteta(r.reteta, r.parametri) : r.ce === 'lista' ? lucruLista() : lucruInvata(r.ce === 'salveaza' ? { nume: r.nume, text: null } : { nume: r.nume, text: r.text });
  }

  /* ---------- Ce cere pagina ---------- */
  const faraCai = (r) => { const { folder, fisier, ...rest } = r; return { ...rest, ...(fisier ? { fisier: '(pe calculator)' } : {}) }; };
  async function stare(dePe) {
    const pc = dePe === 'calculator', c = await disponibil(); let registru = []; try { registru = P.proiecteCunoscute().map((p) => p.nume); } catch {}
    return { tip: 'flux', pePC: pc, cc: { disponibil: c.ok, motiv: c.motiv, rulari: listaRulari(pc), ...(pc ? { folder: config().folder ?? '' } : {}) }, retete: R.lista(), feluri: Object.keys(R.FELURI), proiecte: registru.slice(0, 60) };
  }
  /** Toate cererile panourilor Rețete, Claude Code și Cronologie. Aruncă erori cu mesaj pentru om. De pe telefon nu se aleg foldere și nu se văd căile de pe calculator. */
  async function cere(ce, date = {}, dePe = 'calculator') {
    date = date && typeof date === 'object' ? date : {}; const pc = dePe === 'calculator', sir = (x, n) => String(x ?? '').slice(0, n);
    if (ce === 'stare') return stare(dePe);
    if (ce === 'cc-brief') { const p = await pregateste({ cerere: sir(date.cerere, 8000), proiect: sir(date.proiect, 80), folder: pc ? sir(date.folder, 300) : '', model: sir(date.model, 20) }, { rafinat: false }); return { tip: 'flux', brief: { titlu: p.titlu, text: p.brief, model: p.model, motiv: p.motiv, proiect: p.proiect, ...(pc ? { folder: p.folder } : {}) } }; }
    if (ce === 'cc-porneste') {
      const cerut = { cerere: sir(date.cerere, 8000).trim(), proiect: sir(date.proiect, 80).trim(), folder: pc ? sir(date.folder, 300).trim() : '', model: sir(date.model, 20) };
      if (cerut.cerere.length < 4) throw new Error('Spune ce să facă în Claude Code.');
      if (cerut.folder) C.folderBun(cerut.folder); // un folder greșit se află pe loc, nu după ce pornește lucrarea
      const c = await disponibil(); if (!c.ok) throw new Error(c.motiv === 'fara-abonament' ? 'Lucrul în Claude Code merge pe abonamentul Claude, iar el nu e conectat pe acest calculator.' : 'Claude nu e instalat pe acest calculator. Îl pui din Setări, la pașii de configurare.');
      const l = d.lucrareProprie({ text: `Fă tu în Claude Code${cerut.proiect ? `, pe proiectul ${cerut.proiect}` : ''}: ${cerut.cerere}`, deLa: dePe }, lucruCC(cerut)); return { ...(await stare(dePe)), pornit: l.id };
    }
    if (ce === 'cc-opreste') { if (!d.opresteLucrare(sir(date.id, 80))) throw new Error('Lucrarea aceasta s-a încheiat deja.'); return stare(dePe); }
    if (ce === 'reteta-salveaza') { const r = R.salveaza(date.reteta, { noua: date.noua === true }); semn('retete'); return { ...(await stare(dePe)), salvat: r.id }; }
    if (ce === 'reteta-sterge') { R.sterge(sir(date.id, 40)); semn('retete'); return stare(dePe); }
    if (ce === 'reteta-refa') { R.refa(sir(date.id, 40)); semn('retete'); return stare(dePe); }
    if (ce === 'reteta-invata') { const x = await R.dinDescriere({ nume: sir(date.nume, 60).trim(), text: sir(date.text, 6000), intreaba }); return { tip: 'flux', ciorna: x.reteta, cuModel: x.cuModel }; } // doar ciorna: se salvează după ce omul o vede
    if (ce === 'reteta-ruleaza') {
      const r = R.reteta(sir(date.id, 40)); if (!r) throw new Error('Nu mai găsesc rețeta aceasta.');
      const dati = Object.fromEntries(Object.entries(date.parametri && typeof date.parametri === 'object' ? date.parametri : {}).slice(0, 12).map(([k, v]) => [sir(k, 24), sir(v, 500)])), { lipsa } = R.completeaza(r, dati);
      if (lipsa.length) throw new Error(`Îmi lipsește: ${lipsa.join(', ')}.`);
      const spuse = r.parametri.filter((p) => dati[p.nume]).map((p) => `${p.nume} = ${dati[p.nume]}`).join('; ');
      const l = d.lucrareProprie({ text: `Pornește rețeta ${r.nume}${spuse ? ': ' + spuse : ''}`, deLa: dePe }, lucruReteta(r, dati)); return { ...(await stare(dePe)), pornit: l.id };
    }
    if (ce === 'cronologie-proiecte') return { tip: 'flux', proiecte: K.proiecteCuActivitate({ zile: zile(date.zile) }), zile: zile(date.zile) };
    if (ce === 'cronologie') { const c = K.cronologieProiect({ proiect: date.proiect == null ? null : sir(date.proiect, 80), fel: Array.isArray(date.fel) ? date.fel.slice(0, 5).map((f) => sir(f, 12)) : null, zile: zile(date.zile), limita: Math.min(200, Math.max(10, Math.round(Number(date.limita)) || 60)), cautare: sir(date.cautare, 80) }); return { tip: 'flux', cronologie: pc ? c : { ...c, randuri: c.randuri.map(faraCai) } }; }
    if (ce === 'cronologie-element') { const e = K.element(sir(date.id, 160)); if (!e) throw new Error('Rândul acesta nu mai există.'); return { tip: 'flux', element: pc ? e : faraCai(e) }; }
    throw new Error('Cerere necunoscută.');
  }
  const zile = (v) => Math.min(400, Math.max(1, Math.round(Number(v)) || 90));

  /** Nodul „Claude Code” din pagina Agenți: dacă poate lucra, câte lucrări sunt în curs și care a fost ultima. */
  function pentruGraf() { const l = listaRulari(false), vii = inLucru(); return { lucreaza: vii.length, ultima: l[0] ? { titlu: l[0].titlu, stare: l[0].stare, la: new Date(l[0].sfarsit ?? l[0].inceput).toISOString() } : null }; }
  /** Fiecare răspuns la un card de acord, din orice lucrare: intră în jurnal și, de acolo, în cronologia proiectului. */
  const laAcord = (e) => K.noteaza({ fel: 'acord', lucrare: e.lucrare, titlu: e.titlu, da: e.da === true });

  return { cere, prinde, laAcord, pentruGraf, pregateste, rulari: () => listaRulari(true) };
}

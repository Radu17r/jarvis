// „Am pregătit deja” (JARVIS din Iron Man): când Jarvis vede un pas următor probabil, îl pregătește ca ciornă și ți-l oferă la o pauză naturală. Nu trimite, nu publică și nu șterge nimic.
//   export terminat     → lista de livrare (fișier, mărime, durată, verificări) și ciorna mesajului către client, dacă exportul se potrivește cu un proiect din Clienți
//   Claude Code a terminat → ce e de verificat înainte să accepți lucrul
//   tura de noapte gata → unde sunt rezultatele și ce merită citit întâi
// Ciornele stau în folderul de date al lui Jarvis (pregatite/), ca fișiere .md pe care le deschizi, copiezi sau ștergi.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const peRand = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const numeFisier = (t) => peRand(t, 60).replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim() || 'ciorna';
const PASTREZ = 40;

/** Ce se pregătește pentru o lucrare care tocmai s-a terminat pe tabla de lucrări. Null dacă nu e nimic de pregătit. `potrivire(titlu)`: { client, proiect, ciorna, runde } din Clienți. */
export function dePregatit(l, { potrivire = () => null } = {}) {
  if (!l || l.stare !== 'gata') return null;
  if (l.fel === 'randare' || l.fel === 'export') {
    const p = potrivire(l.titlu) ?? null;
    const lista = [`Fișierul: ${l.titlu}${l.detalii ? ` (${l.detalii})` : ''}`, 'Uită-te o dată de la cap la coadă: cadre negre, salturi, sunetul la început și la sfârșit.', 'Volumul: fără vârfuri peste 0 dB; pentru online, în jur de −14 LUFS.', 'Formatul și rezoluția cerute de client (orizontal / vertical, 4K / 1080p).', 'Numele fișierului de livrare: client, proiect, versiune, data.',
      p?.runde ? `Rundele de revizie: ${p.runde}` : 'Rundele de revizie: verifică-le în Clienți înainte să trimiți.', 'Previzualizarea pentru telefon, din Studio › Previzualizări, dacă vrei s-o vezi pe drum.'];
    const text = `# Livrare: ${l.titlu}\n\nPregătit de Jarvis; nimic nu a fost trimis.\n\n## De verificat\n${lista.map((x) => '- [ ] ' + x).join('\n')}\n${p?.ciorna ? `\n## Ciorna mesajului către ${p.client}${p.catre ? ` (${p.catre})` : ''}\n\n${p.ciorna}\n` : ''}`;
    return { fel: 'livrare', titlu: `Livrare: ${peRand(l.titlu, 80)}`, text, anunt: `Exportul „${peRand(l.titlu, 60)}” e gata. Am pregătit lista de livrare${p?.ciorna ? ` și ciorna mesajului pentru ${p.client}` : ''}; nimic nu a plecat.` };
  }
  if (l.fel === 'claude-code') {
    const text = `# Verificare: ${l.titlu}\n\nPregătit de Jarvis; nimic nu a fost trimis sau publicat.\n\n## Înainte să accepți lucrul\n- [ ] Citește rezumatul din conversație și ce a rămas deschis.\n- [ ] Uită-te la fișierele schimbate (git diff sau folderul proiectului).\n- [ ] Rulează testele sau deschide rezultatul o dată.\n- [ ] Nimic trimis în afară fără acordul tău (verifică acordurile refuzate din cronologie).\n- [ ] Dacă e bine, notează în proiect ce urmează.\n`;
    return { fel: 'verificare', titlu: `Verificare: ${peRand(l.titlu, 80)}`, text, anunt: `Claude Code a terminat „${peRand(l.titlu, 60)}”. Am pregătit o listă scurtă de verificat înainte să accepți.` };
  }
  if (l.fel === 'noapte') {
    const text = `# Dimineața: ${l.titlu}\n\nPregătit de Jarvis.\n\n- [ ] Deschide Noaptea › Rezultate și citește întâi rezumatele.\n- [ ] Ce merită dus mai departe: pune-l ca task sau ca lucrare pentru Claude Code.\n- [ ] Ce nu ți-a folosit: scoate-l din propunerile de mâine seară.\n`;
    return { fel: 'noapte', titlu: `Dimineața: ${peRand(l.titlu, 80)}`, text, anunt: `Tura de noapte a terminat „${peRand(l.titlu, 60)}”. Ți-am pus pașii de dimineață într-o listă.` };
  }
  return null;
}

/** Dosarul ciornelor: scrie, listează, șterge. Păstrează ultimele PASTREZ. */
export function creeazaPregatite(dosar) {
  const lista = () => { try { return readdirSync(dosar).filter((f) => f.endsWith('.md')).map((f) => { const s = statSync(join(dosar, f)); return { id: f, titlu: f.replace(/^\d{8}-\d{4} /, '').replace(/\.md$/, ''), la: s.mtime.toISOString(), fisier: join(dosar, f) }; }).sort((a, b) => b.la.localeCompare(a.la)); } catch { return []; } };
  return {
    lista,
    scrie({ titlu, text }, acum = new Date()) {
      mkdirSync(dosar, { recursive: true });
      const p = (n) => String(n).padStart(2, '0'), f = `${acum.getFullYear()}${p(acum.getMonth() + 1)}${p(acum.getDate())}-${p(acum.getHours())}${p(acum.getMinutes())} ${numeFisier(titlu)}.md`, cale = join(dosar, f);
      writeFileSync(cale + '.nou', text); renameSync(cale + '.nou', cale);
      for (const x of lista().slice(PASTREZ)) try { rmSync(x.fisier); } catch {}
      return { id: f, titlu: numeFisier(titlu), fisier: cale };
    },
    citeste(id) { const f = String(id ?? ''); if (!/^[^\\/]+\.md$/.test(f)) throw new Error('Ciorna aceasta nu există.'); try { return readFileSync(join(dosar, f), 'utf8'); } catch { throw new Error('Ciorna aceasta nu mai există.'); } },
    sterge(id) { const f = String(id ?? ''); if (!/^[^\\/]+\.md$/.test(f)) return false; try { rmSync(join(dosar, f)); return true; } catch { return false; } },
  };
}

/** Urmărește tabla de lucrări: o lucrare care trece în „gata” pornește pregătirea, o singură dată. */
export function creeazaUrmarire({ laGata }) {
  const vazute = new Map();
  return (lista = []) => {
    for (const l of lista) {
      const era = vazute.get(l.id); vazute.set(l.id, l.stare);
      if (l.stare === 'gata' && era && era !== 'gata') { try { laGata(l); } catch (e) { console.error(e); } }
    }
    while (vazute.size > 300) vazute.delete(vazute.keys().next().value);
  };
}

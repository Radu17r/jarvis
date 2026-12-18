// Răspunsurile vin ca text simplu cu semne de formatare. Le desenăm ca elemente, fără innerHTML: nimic din răspuns nu poate rula în pagină.
// Semnele invizibile și de direcție (pot întoarce sau ascunde o adresă).
const ASCUNSE = /[\u202A-\u202E\u2066-\u2069\u200B-\u200F\u061C\uFEFF]/g;
// Adresele lui Jarvis însuși (calculatorul local): un răspuns nu face link spre ele (QA S-G2).
const PROPRIE = (g) => g === 'localhost' || g.endsWith('.localhost') || /^127\./.test(g) || g === '[::1]' || g === '0.0.0.0' || g === '[::]';
const gazda = (s) => { try { return new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s).hostname; } catch { return null; } };
/** Adresa, dacă e bună de apăsat: doar http(s), fără nume@gazdă, fără semne ascunse, nu spre calculatorul local. */
const adresaBuna = (href) => { let u; try { u = new URL(href); } catch { return null; } ASCUNSE.lastIndex = 0; return /^https?:$/.test(u.protocol) && !u.username && !u.password && !ASCUNSE.test(href) && !PROPRIE(u.hostname) ? u : null; };
function randuri(el, t) {
  // [^\[\]\n] (fără „[” în textul linkului): altfel „[” repetat reia rândul de la fiecare poziție (QA S-G4).
  const tipar = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^[\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>")\]]+)/g; let de = 0;
  const pune = (tag, text, p) => { const e = Object.assign(document.createElement(tag), p); e.textContent = text; el.append(e); };
  const link = (text, href) => {
    const u = adresaBuna(href); text = text.replace(ASCUNSE, '');
    if (!u) { el.append(text); return; } // rămâne text simplu
    // Textul care arată altă adresă decât cea adevărată („banca.ro” spre alt site) e înlocuit cu adresa adevărată (QA S-G3).
    const g = gazda(text.trim()); if (g && /\.[a-z]{2,}$/i.test(g) && g !== u.hostname) text = href.replace(/^https?:\/\//, '');
    pune('a', text, { href, target: '_blank', rel: 'noopener noreferrer' });
  };
  for (const m of t.matchAll(tipar)) {
    el.append(t.slice(de, m.index)); de = m.index + m[0].length;
    if (m[1]) pune('b', m[1]); else if (m[2]) pune('code', m[2]); else if (m[3]) link(m[3], m[4]);
    else { const u = m[5].replace(/[.,;:!?]+$/, ''); link(u.replace(/^https?:\/\//, ''), u); de -= m[5].length - u.length; }
  }
  el.append(t.slice(de));
}
const rand = (l) => {
  const titlu = l.match(/^#{1,6}\s+(.*)$/); if (titlu) return `**${titlu[1].replace(/\*\*/g, '')}**`;
  const tabel = l.match(/^\|(.*)\|\s*$/); if (tabel) return tabel[1].split('|').map((x) => x.trim()).join(' · ');
  return l.replace(/^(\s*)[-*]\s+/, '$1• ');
};
/** Întoarce paragrafele răspunsului. Primul e mai mare, restul sunt detaliile. */
export function paragrafe(text) {
  return text.trim().split(/(```[\s\S]*?(?:```|$))/).flatMap((b) => {
    if (b.startsWith('```')) { const p = document.createElement('pre'); p.textContent = b.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, ''); return [p]; }
    return b.split(/\n\s*\n/).filter((x) => x.trim()).map((x) => {
      // Liniile de despărțire din tabele și rigle: rândul se curăță întâi, ca tiparul să nu reia spațiile de la fiecare poziție (QA S-G4).
      const p = document.createElement('p'); randuri(p, x.trim().split('\n').filter((l) => !/^(\|[\s:|-]{2,}|-{3,}|\*{3,})$/.test(l.trim())).map(rand).join('\n')); return p;
    });
  }).map((p, i) => { p.className = p.tagName === 'PRE' ? 'cod-text' : i ? 'detalii' : 'jarvis'; return p; });
}

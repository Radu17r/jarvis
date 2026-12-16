// Răspunsurile vin ca text simplu cu semne de formatare. Le desenăm ca elemente, fără innerHTML: nimic din răspuns nu poate rula în pagină.
function randuri(el, t) {
  const tipar = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>")\]]+)/g; let de = 0;
  const pune = (tag, text, p) => { const e = Object.assign(document.createElement(tag), p); e.textContent = text; el.append(e); };
  const link = (text, href) => pune('a', text, { href, target: '_blank', rel: 'noopener noreferrer' });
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
      const p = document.createElement('p'); randuri(p, x.trim().split('\n').filter((l) => !/^\s*(\|[\s:|-]{3,}|-{3,}|\*{3,})\s*$/.test(l)).map(rand).join('\n')); return p;
    });
  }).map((p, i) => { p.className = p.tagName === 'PRE' ? 'cod-text' : i ? 'detalii' : 'jarvis'; return p; });
}

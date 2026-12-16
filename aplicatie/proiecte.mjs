// Proiectele proprietarului, citite din registrul lui de proiecte și din lista de taskuri. Doar citire: fișierele rămân sursa adevărului.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { config } from './config.mjs';

const citeste = (f) => (f && existsSync(f) ? readFileSync(f, 'utf8') : '');
const curat = (t) => t.replace(/[`*]/g, '').trim();
const scurt = (t, max) => (t.length > max ? t.slice(0, t.lastIndexOf(' ', max)).replace(/[,;:(\s]+$/, '') + '…' : t);
export function proiecte() {
  const p = config().personal; if (!p?.proiecte) return null;
  const clienti = []; let grup = null;
  for (const l of citeste(p.proiecte).split(/\r?\n/)) {
    if (l.startsWith('## ')) clienti.push(grup = { client: l.slice(3).trim(), proiecte: [] });
    const m = grup && l.match(/^- \*\*(.+?)\*\*\s*(?:·\s*)?(.*)$/); if (!m) continue;
    // Segmentele cu cale de fișier și codurile de task nu spun nimic pe ecran; rămân în registru.
    const bucati = m[2].split(' · ').filter((x) => x && !x.trim().startsWith('`') && !/^(taskuri?:? )?[A-Z]\d+[a-z]?([ ,(].*)?$/.test(x.trim())).map(curat);
    const stadiu = bucati[0] ?? '', inchis = /închis|livrat/i.test(stadiu) && !/în lucru/i.test(stadiu);
    grup.proiecte.push({ titlu: m[1], stadiu, rest: bucati.slice(1).join(' · '), inchis });
  }
  const laTine = [];
  for (const l of citeste(p.taskuri).split(/\r?\n/)) {
    const c = l.split('|').map((x) => x.trim()); if (c.length < 6 || !/^[A-Z]\d+[a-z]?$/.test(c[1]) || !c[4].includes('⏸')) continue;
    laTine.push({ cod: c[1], task: curat(c[2]), stadiu: scurt(curat(c[4].slice(c[4].indexOf('⏸') + 1)), 260) });
  }
  return { tip: 'proiecte', clienti, laTine, actualizat: existsSync(p.proiecte) ? statSync(p.proiecte).mtime.toISOString() : null };
}

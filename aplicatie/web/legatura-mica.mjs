// Legătura paginilor mici (HUD, paletă) cu Jarvis de pe același calculator: cereri, conversația comună ținută la zi și aspectul (tema, limba, mărimea textului).
import { aplicaLimba, puneLimba, t } from './i18n.mjs';

const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
export const cere = (cale, date) => fetch(cale, { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify(date ?? {}) });
/** O cerere către serverul local. Fără `date` e o citire. Aruncă o eroare cu mesaj pentru om. */
export async function local(cale, date) {
  let r; try { r = await (date ? cere(cale, date) : fetch(cale)); } catch { throw new Error(t('oprit')); }
  const o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(o.mesaj ?? t('gresit')); return o;
}
async function* urmareste({ epoca, n }) {
  const cititor = (await cere('/api/urmareste', { epoca, de: n })).body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
  for (;;) { const { done, value } = await cititor.read(); if (done) return; rest += value; const linii = rest.split('\n'); rest = linii.pop(); for (const l of linii) if (l) yield JSON.parse(l); }
}
/**
 * Ține pagina la zi cât e deschisă: `refa(sesiune)` la pornire și după orice pană, apoi `aplica(eveniment)` pentru fiecare lucru nou.
 * `laLegatura(vie)` spune când serverul nu mai răspunde și când a revenit.
 */
export async function traieste({ refa, aplica, laLegatura = () => {} }) {
  let loc = null, rateu = 0;
  for (;;) {
    const inceput = Date.now();
    try {
      if (!loc) { const s = await local('/api/sesiune'); await refa(s); loc = { epoca: s.epoca, n: s.n }; laLegatura(true); }
      for await (const l of urmareste(loc)) { rateu = 0; if (l.reincarca) { loc = null; break; } for (const e of l.lista) { loc.n = e.n; aplica(e); } }
      if (loc) throw new Error('oprit'); // fluxul se termină singur doar când se oprește serverul
    } catch { rateu++; loc = null; laLegatura(false); }
    await pauza(rateu ? Math.min(15_000, 1000 * 2 ** (rateu - 1)) : Math.max(0, 500 - (Date.now() - inceput)));
  }
}

/** Tema, mărimea textului și limba din Setări, puse pe pagină. `scena` (dacă e) află dacă tema e luminoasă. */
const sistemLuminos = globalThis.matchMedia?.('(prefers-color-scheme: light)');
export function aplicaAspect(s, scena = null) {
  const luminos = s?.tema === 'luminos' || (s?.tema === 'sistem' && sistemLuminos?.matches === true), r = document.documentElement;
  r.dataset.tema = luminos ? 'luminos' : 'intunecat'; r.dataset.text = s?.text ?? 'normal'; if (scena) scena.luminos = luminos;
  puneLimba(s?.limba ?? 'ro'); aplicaLimba();
  return luminos;
}

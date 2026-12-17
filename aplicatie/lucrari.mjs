// Lucrările de durată, într-un singur loc: tura de noapte, rulările Claude Code, randările și exporturile, orice altceva care ține minute sau ore.
// Cine pornește o lucrare cheamă lucrari.pune({ id, fel, titlu, stare, progres }); toate ecranele (HUD, paleta, telefonul) primesc evenimentul „lucrari” cu lista întreagă.
// Aici nu se rulează nimic: e doar tabla pe care se vede ce merge acum.

export const FELURI = ['noapte', 'claude-code', 'randare', 'export', 'generare', 'copie', 'altele'];
export const STARI = ['asteapta', 'ruleaza', 'gata', 'eroare', 'oprit'];
const TINE_GATA = 10 * 60_000, CATE = 40;
const scurt = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };

/**
 * @param semnaleaza (eveniment) => void: semnul pentru toate ecranele (sesiune.mjs)
 * @param acum ceasul, pentru teste
 */
export function creeazaLucrari({ semnaleaza = () => {}, acum = () => Date.now() } = {}) {
  const toate = new Map(); let anunta = semnaleaza;
  const curata = () => { const t = acum(); for (const [id, l] of toate) if (l.sfarsit != null && t - l.sfarsit > TINE_GATA) toate.delete(id); while (toate.size > CATE) toate.delete(toate.keys().next().value); };
  const lista = () => { curata(); return [...toate.values()].map(({ sfarsit, ...l }) => l).sort((a, b) => (a.stare === 'ruleaza' ? 0 : 1) - (b.stare === 'ruleaza' ? 0 : 1) || b.schimbat - a.schimbat); };
  const spune = () => { try { anunta({ tip: 'lucrari', lista: lista() }); } catch (e) { console.error(e); } };
  return {
    /** Serverul leagă aici semnul către ecrane, după ce sesiunea a pornit. */
    leaga(f) { anunta = f; },
    /**
     * Adaugă sau schimbă o lucrare. Întoarce lucrarea așa cum o văd ecranele, sau null dacă datele nu sunt bune.
     * `progres`: între 0 și 1, sau null când nu se știe. `detalii`: un rând scurt (pasul de acum, fișierul).
     */
    pune({ id, fel = 'altele', titlu, stare = 'ruleaza', progres = null, detalii = '', sursa = '' } = {}) {
      if (typeof id !== 'string' || !/^[\w.:-]{1,80}$/.test(id) || !STARI.includes(stare)) return null;
      const veche = toate.get(id), t = acum(), p = progres == null || !Number.isFinite(Number(progres)) ? null : Math.min(1, Math.max(0, Number(progres)));
      const l = { id, fel: FELURI.includes(fel) ? fel : 'altele', titlu: scurt(titlu ?? veche?.titlu ?? '', 120), stare, progres: stare === 'gata' ? 1 : p, detalii: scurt(detalii, 160), sursa: scurt(sursa || veche?.sursa || '', 40), inceput: veche?.inceput ?? t, schimbat: t,
        ...(['gata', 'eroare', 'oprit'].includes(stare) ? { sfarsit: t } : {}) };
      if (!l.titlu) return null;
      toate.delete(id); toate.set(id, l); spune(); const { sfarsit, ...pentruEcran } = l; return pentruEcran;
    },
    /** Scoate o lucrare de pe tablă (a fost văzută sau nu mai are rost). */
    scoate(id) { const era = toate.delete(String(id)); if (era) spune(); return era; },
    lista,
    /** Câte rulează chiar acum. */
    active: () => lista().filter((l) => l.stare === 'ruleaza').length,
  };
}

/** Tabla aplicației. server.mjs o leagă de conversația comună; celelalte părți doar pun lucrări pe ea. */
export const lucrari = creeazaLucrari();

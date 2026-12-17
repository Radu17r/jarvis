// Legătura paginii cu aplicația Jarvis pentru Android. În browser obișnuit sau pe iPhone nu face nimic.
// Aplicația pune în pagină window.JarvisAndroid (vezi android/app/src/main/assets/punte.js).
// Contractul e în android/INTEGRARE_PC.md; originalul fișierului, în android/pentru-pc/web/.
// Numărate în caractere; un caracter poate ocupa până la 3 octeți, iar plicul releului ține 180 000 de octeți.
const PARTE = 50_000, REZULTAT_MAX = 55_000;
const pauza = (ms) => new Promise((gata) => setTimeout(gata, ms));

/**
 * @param leg legătura cu PC-ul (creeazaLegatura), cu telefonRezultat, telefonRaport și telefonStare
 * @param trimite funcția paginii care trimite o cerere scrisă de om (pentru coada strânsă offline)
 * @param A window.JarvisAndroid (se dă altul doar la teste)
 */
export function leagaAndroid({ leg, trimite, A = globalThis.JarvisAndroid, acum = () => Date.now() }) {
  if (!A) return null;
  // Cererile strânse cât a lipsit calculatorul pleacă prin aceeași funcție ca cele scrise de mână.
  globalThis.JarvisPagina = { trimite: (text) => trimite(text) };
  const facute = new Set();
  let raportInLucru = false;

  async function executa(e) {
    let r;
    try { r = await A.cere('actiune', e.cerere); } catch (x) { r = { ok: false, cod: 'eroare', mesaj: String(x?.message ?? x).slice(0, 300) }; }
    let text = JSON.stringify(r ?? { ok: false, cod: 'eroare', mesaj: 'Telefonul nu a răspuns.' });
    if (text.length > REZULTAT_MAX) text = JSON.stringify({ ok: false, cod: 'prea-mare', mesaj: 'Rezultatul e prea mare pentru legătura cu calculatorul.' });
    for (let i = 0; i < 3; i++) { try { await leg.telefonRezultat(e.id, text); return; } catch { await pauza(1000 * (i + 1)); } }
  }

  return {
    /** De chemat din aplica(e). Întoarce true dacă evenimentul era pentru telefon. */
    aplica(e) {
      if (e?.tip !== 'telefon') return false;
      if (typeof e.id !== 'string' || !e.cerere || typeof e.cerere.actiune !== 'string') return true;
      if (facute.has(e.id) || (typeof e.expira === 'number' && acum() > e.expira)) return true; // reluat sau prea vechi
      facute.add(e.id); if (facute.size > 500) facute.delete(facute.values().next().value);
      executa(e);
      return true;
    },
    /** De chemat când legătura cu PC-ul e bună: spune ce poate telefonul și trimite raportul săptămânal, dacă e unul netrimis. */
    async laConectare() {
      try { await leg.telefonStare(JSON.stringify(await A.cere('info'))); } catch {}
      if (raportInLucru) return; raportInLucru = true;
      try {
        const r = await A.cere('raport');
        if (!r?.raport || r.trimis) return;
        const text = JSON.stringify(r.raport), id = String(r.raport.generat ?? acum()), din = Math.ceil(text.length / PARTE);
        for (let i = 0; i < din; i++) await leg.telefonRaport({ id, parte: i, din, date: text.slice(i * PARTE, (i + 1) * PARTE) });
        await A.cere('raport-trimis');
      } catch {} finally { raportInLucru = false; }
    },
  };
}

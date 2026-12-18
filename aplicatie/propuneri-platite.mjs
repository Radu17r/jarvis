// Opțiuni cu plată pentru raportul săptămânal: apar doar când cifrele săptămânii arată că ar folosi la ceva, cel mult trei, fiecare cu preț, estimare pe lună și ce aduce.
// Sunt doar de citit. Jarvis nu cumpără, nu se abonează și nu schimbă niciun plan: nicio opțiune de aici nu are acțiune sau buton.
// Prețurile sunt orientative (din decembrie 2026) și se verifică la furnizor înainte de orice decizie.
const cate = (n, unu, multe) => (n === 1 ? unu : `${n} ${multe}`); // „1 fișier”, nu „1 fișiere” (QA texte)
const VERIFICA = 'Preț orientativ; verifică-l la furnizor.';
const GRELE = /topaz|resolve|blender|after ?fx|after effects|media encoder|comfy|stable diffusion|ollama|ffmpeg|handbrake/i;
const ore = (min) => Math.round(min / 6) / 10;

/**
 * `rap` e raportul săptămânii (pc.aplicatii cu minute, pc.procese cu procesor mediu), `stare` vine din starea lui Jarvis (abonament, api, cheltuit, plafon, ore5),
 * `setari` sunt setările aplicației (voce, local), `limite` de câte ori s-a oprit tura de noapte în limita planului în ultimele 7 zile.
 * Întoarce cel mult 3 propuneri: { id, ce, dece, cum, pret, lunar, platit: true }.
 */
export function propuneriPlatite({ rap = {}, stare = {}, setari = {}, limite = 0 } = {}) {
  const p = [], aplicatii = rap.pc?.aplicatii ?? [], procese = rap.pc?.procese ?? [];
  // 1. Un plan mai mare: doar dacă limita de acum chiar a fost atinsă sau e aproape.
  const aproape = (stare.ore5 ?? 0) >= 80, apiPlin = stare.api && stare.plafon > 0 && (stare.cheltuit ?? 0) >= stare.plafon * 0.8;
  if (stare.abonament && (limite > 0 || aproape)) p.push({ ce: 'Un plan Claude mai mare', dece: limite > 0 ? `Tura de noapte s-a oprit de ${limite === 1 ? 'o dată' : limite + ' ori'} săptămâna aceasta în limita planului.` : `Fereastra de 5 ore a ajuns la ${Math.round(stare.ore5)}%.`,
    pret: 'Max 5x: 100 $ pe lună; Max 20x: 200 $ pe lună', lunar: '100–200 $', cum: 'Aduce de 5 sau de 20 de ori mai mult loc decât planul Pro: tura de noapte nu se mai oprește și lucrările lungi rulează pe modelele mari.' });
  else if (apiPlin) p.push({ ce: 'Un plafon lunar mai mare pentru creditul plătit', dece: `Ai folosit ${Math.round(stare.cheltuit / stare.plafon * 100)}% din plafonul de ${stare.plafon} $.`,
    pret: 'plătești doar ce folosești', lunar: `${Math.round(stare.plafon * 1.5)}–${stare.plafon * 2} $ la ritmul de acum`, cum: 'Cererile nu se mai opresc spre sfârșitul lunii. Plafonul îl schimbi tu din Setări, la Motor și cont.' });
  // 2. Placă video închiriată: când programele grele au tras de calculator multe ore.
  const grele = aplicatii.filter((a) => GRELE.test(a.nume) && a.min >= 120), trag = procese.filter((x) => GRELE.test(x.nume) && x.cpu >= 8), minute = grele.reduce((s, a) => s + a.min, 0);
  if (minute >= 300 || (grele.length && trag.length)) { const h = Math.max(4, Math.round(ore(minute) * 0.5)); p.push({ ce: 'Placă video închiriată pentru randări și modele locale', dece: `${grele.map((a) => a.nume).slice(0, 3).join(', ') || trag[0].nume}: ${ore(minute)} ore săptămâna aceasta, cu procesorul ocupat.`,
    pret: 'aproximativ 0,40–0,80 $ pe oră pentru o placă de tip RTX 4090', lunar: `${Math.round(h * 4 * 0.4)}–${Math.round(h * 4 * 0.8)} $ la ${cate(h, '1 oră', 'ore')} pe săptămână`, cum: 'Randările, upscale-ul și modelele mari rulează în altă parte, iar calculatorul rămâne liber pentru montaj. Plătești doar orele pornite.' }); }
  // 3. Voce cu plată: doar dacă vorbește cu Jarvis fără un server local de voce.
  const cuVoce = setari.voce && !setari.local?.tts && (rap.pc?.totalMin ?? 0) >= 600;
  if (cuVoce) p.push({ ce: 'O voce naturală, cu plată', dece: 'Jarvis vorbește acum cu vocea calculatorului. Nu ai un server local de voce pornit.',
    pret: 'de la 5 $ pe lună (aproximativ 30 de minute de vorbit), 22 $ pentru aproximativ 100 de minute', lunar: '5–22 $', cum: 'Sună mai aproape de un om și pronunță mai bine numele românești. Varianta fără bani rămâne vocea locală din Setări.' });
  return p.slice(0, 3).map((x, i) => ({ id: 'p' + (i + 1), ...x, cum: `${x.cum} Preț: ${x.pret}. Estimare pe lună: ${x.lunar}. ${VERIFICA}`, platit: true }));
}

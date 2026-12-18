// Paleta de comenzi: un câmp mic, deasupra celorlalte ferestre, deschis cu o tastă de oriunde din Windows (pictograma Jarvis ține tasta și fereastra).
// Scrii sau ții apăsat și vorbești; cererea pleacă în aceeași conversație ca din fereastra mare, iar răspunsul pe scurt și cardurile de acord apar aici. Esc închide.
import { dinServer, limbaAscultare, t } from './i18n.mjs';
import { aplicaAspect, cere, local, traieste } from './legatura-mica.mjs';
import { aplica, dinSesiune, incepe, stareNoua, vedere } from './paleta-nucleu.mjs';

const $ = (s) => document.querySelector(s), camp = $('#camp');
const h = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text != null) e.textContent = text; return e; };
const S = stareNoua(); let ascult = false, nota = '';

function deseneaza() {
  const v = vedere(S, { ascult }), piese = [];
  document.body.dataset.st = ascult ? 'ascult' : S.faza === 'lucreaza' ? 'gandesc' : 'repaus';
  if (nota) piese.push(h('p', 'pal-stare alarma', nota)); else if (v.stare) piese.push(h('p', 'pal-stare', v.stare));
  // Întâi ce ține de cererea de aici (acordul ei, apoi răspunsul); acordurile altor cereri vin dedesubt.
  for (const q of v.acorduri) if (q.cerere === S.id) piese.push(cardAcord(q));
  if (v.text) piese.push(h('p', 'pal-text' + (v.fel ? ' ' + v.fel : ''), v.text));
  if (v.lung) piese.push(h('p', 'pal-sursa', t('i.pal.intreg')));
  for (const q of v.acorduri) if (q.cerere !== S.id) piese.push(cardAcord(q));
  $('#pal-raspuns').replaceChildren(...piese);
}
function cardAcord(q) {
  const d = h('div', 'acord'), da = h('button', 'da', t('acord.da')), nu = h('button', '', t('acord.nu')); d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', t('acord.eticheta'));
  const raspund = (x) => { da.disabled = nu.disabled = true; cere('/api/acord', { id: q.id, da: x }).catch(() => { da.disabled = nu.disabled = false; }); };
  da.onclick = () => raspund(true); nu.onclick = () => raspund(false);
  d.append(h('div', '', dinServer(q.titlu)), h('pre', '', String(q.detalii ?? '').slice(0, 800) + (String(q.detalii ?? '').length > 800 ? `\n… (+${String(q.detalii).length - 800})` : '')), da, nu); return d;
}
const spune = (m) => { nota = m ?? ''; deseneaza(); };

/* ---------- Trimiterea ---------- */
function potriveste() { camp.style.height = '46px'; camp.style.height = Math.min(camp.scrollHeight, 110) + 'px'; $('#trimite').disabled = !camp.value.trim(); }
async function trimite(text, { ecran = false } = {}) {
  text = String(text ?? '').trim(); if (!text && !ecran) return;
  const id = crypto.randomUUID(); incepe(S, id); camp.value = ''; potriveste(); spune('');
  try { await local(ecran ? '/api/ecran' : '/api/trimite', ecran ? { id, intrebare: text } : { id, text }); }
  catch (e) { Object.assign(S, { faza: 'eroare', text: e.message }); deseneaza(); }
}
$('#intrare').onsubmit = (e) => { e.preventDefault(); trimite(camp.value); };
camp.addEventListener('input', () => { potriveste(); if (nota) spune(''); });
camp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#intrare').requestSubmit(); } });
$('#pal-ecran').onclick = () => trimite(camp.value, { ecran: true });
$('#pal-deschide').onclick = () => window.open('/', '_blank', 'noopener');

/* ---------- Ții apăsat și vorbești: Space, cu câmpul gol, sau butonul cu microfon ---------- */
const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let rec = null, strans = '', renuntat = false;
function porneste() {
  if (ascult) return; if (!Rec) return spune(t('i.pal.mic.lipsa'));
  const r = rec = new Rec(); r.lang = limbaAscultare(); r.continuous = true; r.interimResults = true; strans = ''; renuntat = false; ascult = true; nota = '';
  $('#mic').setAttribute('aria-pressed', 'true'); deseneaza();
  r.onresult = (e) => { let fix = '', curs = ''; for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fix += e.results[i][0].transcript) : (curs += e.results[i][0].transcript)); if (fix) strans += fix.trim() + ' '; camp.value = (strans + curs).trim(); potriveste(); };
  r.onerror = (e) => { renuntat = true; nota = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t('i.pal.mic.blocat') : e.error === 'network' ? t('i.pal.mic.retea') : e.error === 'no-speech' ? t('i.pal.nimic') : ''; };
  r.onend = () => { if (rec !== r) return; rec = null; ascult = false; $('#mic').setAttribute('aria-pressed', 'false'); const text = camp.value.trim(); if (renuntat) { camp.value = ''; potriveste(); return deseneaza(); } if (text) trimite(text); else spune(t('i.pal.nimic')); };
  try { r.start(); } catch { rec = null; ascult = false; $('#mic').setAttribute('aria-pressed', 'false'); deseneaza(); }
}
// După ce dai drumul, recunoașterea mai dă ultimele cuvinte; cererea pleacă la `onend`.
const opreste = () => { if (ascult) rec?.stop(); };
const renunta = () => { if (!ascult) return false; renuntat = true; rec?.abort(); return true; };
let cuSpace = false;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); if (!renunta()) window.close(); return; }
  if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey && (cuSpace || !camp.value.trim())) { e.preventDefault(); if (!cuSpace) { cuSpace = true; porneste(); } }
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && cuSpace) { e.preventDefault(); cuSpace = false; opreste(); } });
const mic = $('#mic');
mic.addEventListener('pointerdown', (e) => { e.preventDefault(); mic.setPointerCapture?.(e.pointerId); porneste(); });
for (const ev of ['pointerup', 'pointercancel']) mic.addEventListener(ev, () => { opreste(); camp.focus(); });
addEventListener('blur', () => { cuSpace = false; opreste(); });
addEventListener('focus', () => camp.focus());

/* ---------- Pornirea ---------- */
try { const p = await local('/api/paleta'); aplicaAspect(p.setari); $('#pal-ecran').hidden = !p.pc; } catch (e) { aplicaAspect({}); spune(e.message); }
camp.focus(); potriveste(); deseneaza();
// Deschisă cu tasta „Ce e pe ecran”: întreabă pe loc, fără să mai scrii nimic.
// Când tasta a pornit deja cererea (ca poza să fie făcută înainte să apară fereastra asta), adresa îi poartă numărul.
const deEcran = location.hash.match(/^#ecran(?:=([\w-]{8,64}))?$/);
// Doar „#ecran=<id>” (lucrarea pornită deja de pictogramă sau de server) se arată singură; „#ecran” gol doar pune butonul în față, fără să trimită nimic (QA S-G2).
if (deEcran) { history.replaceState(null, '', location.pathname); if (deEcran[1]) { incepe(S, deEcran[1]); deseneaza(); } else $('#pal-ecran').focus(); }
traieste({
  refa: (s) => { dinSesiune(S, s); deseneaza(); },
  aplica: (e) => { if (e.tip === 'setari') { aplicaAspect(e.setari); deseneaza(); } if (aplica(S, e)) deseneaza(); },
  laLegatura: (vie) => { if (!vie) spune(t('oprit')); else if (nota === t('oprit')) spune(''); },
});

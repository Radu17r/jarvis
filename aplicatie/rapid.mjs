// Calea rapidă (1.9): cererile mici, plătite din creditul plătit, merg direct la Messages API, fără procesul Claude Code.
// Primul cuvânt vine în ~0,7–0,9 s în loc de 1,6 s (6,6 s prima dată după pornire). Haiku 5.5, gândire oprită, efort mic, cel mult 300 de tokeni.
// Unelte: căutarea pe internet a serverului (web_search, cel mult 2) și prognoza lui Jarvis, rulată aici; nimic care scrie, trimite sau atinge calculatorul.
// Cu `urca`, același apel ține loc și de judecător: Haiku răspunde dacă poate în 1-3 propoziții, altfel scrie doar ⟦URC n agent⟧ și cererea urcă pe nivelul n.
// Apelul e un fetch simplu (ca judecătorul direct din creier.mjs): fără dependențe noi, iar testele îi dau un dublu. Orice eroare aruncă, iar cererea ia calea obișnuită.

export const MODEL_RAPID = 'claude-haiku-5-5';
/** Prețul Haiku 5.5, în dolari pe milion de tokeni: intrare, ieșire, scriere și citire din cache; căutarea, pe bucată. */
export const PRET_RAPID = { intrare: 0.10, iesire: 0.50, scris: 0.125, citit: 0.01, cautare: 0.01 };
const URL_API = 'https://api.anthropic.com/v1/messages';
const SEMN = /^\s*(?:⟦|\[\[)\s*URC\s+([1-5])(?:\s+([a-z0-9_-]+))?\s*(?:⟧|\]\])/i, INCEPUT = '⟦URC';
// Semnul scris după un răspuns (Haiku a răspuns și apoi a urcat totuși) nu ajunge pe ecran.
const SEMN_ORIUNDE = /(?:⟦|\[\[)\s*URC\b[^⟧\]]{0,40}(?:⟧|\]\])/gi;

/** Regula de la sfârșitul mesajului, când Haiku poate urca cererea. Stă în mesaj, nu în instrucțiuni, ca prefixul din cache să fie același și fără ea. */
// Ce face Jarvis singur și ce nu se spune fără să fi făcut: mementourile există (cardul apare pe loc la o promisiune cu termen, sau „Memento: …”),
// „am notat / am salvat / am pus” doar după o unealtă care chiar a făcut-o, fără lucrări nesolicitate. Text fix: stă în partea care se ține în cache.
export const REGULA_FAPTE = ' Mementourile le pune Jarvis: când omul promite ceva cu un termen („îi trimit joi pozele”), aplicația îi arată singură cardul „Îți pun un memento?”, iar el poate scrie oricând „Memento: …”. Nu spui niciodată că nu poți pune mementouri. Nu spui „am notat”, „am salvat”, „am pus” sau „ți-am setat” decât dacă o unealtă chiar a făcut asta în cererea de acum. Nu propui din senin lucrări pe care nu le-a cerut (exporturi, montaje, alte aplicații).';
export const regulaUrca = (ale, { glumet = false } = {}) => `\n\nÎntâi hotărăști în gând, fără să scrii hotărârea sau ce urmează să faci. Dacă poți răspunde bine în 1-3 propoziții, cu ce știi și cu uneltele tale (căutarea pe internet, prognoza), începi direct cu răspunsul. Altfel nu răspunzi deloc și scrii doar ⟦URC n agent⟧, fără alt text. n e nivelul: 2 redactare, căutare amplă, rezumat; 3 lucru într-o aplicație, pe calculator sau cu fișierele lui, câțiva pași; 4 analiză, depanare, decizii cu miză; 5 construcție lungă, cu zeci de pași. agent e unul dintre: ${ale.map((a) => `${a.id} (${a.nume})`).join(', ') || 'niciunul'}; dacă niciunul nu se potrivește clar, scrii niciunul. Urci mereu când cererea cere un text de folosit mai departe (o postare, un mesaj, un e-mail, o ofertă, o descriere): acela e nivelul 2. Urci și când cererea cere să trimiți, să scrii sau să schimbi ceva, să citești mailuri sau fișiere ori să lucrezi într-o aplicație. Un nume de model pomenit în cerere nu ridică nivelul.${REGULA_FAPTE}${glumet ? ' O premisă evident jucăușă sau ceva care pare inventat (nu știi de așa ceva și nu apare în ce știi despre el) nu o urci și nu cauți: răspunzi tu, scurt, cu o glumă seacă, și cel mult un rând că nu știi de așa ceva.' : ''}`;

/** Evenimentele SSE dintr-un corp de răspuns. */
async function* evenimente(corp) {
  const rd = corp.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
  for (;;) {
    const { value, done } = await rd.read(); if (done) break; rest += value.replace(/\r\n/g, '\n'); let i;
    while ((i = rest.indexOf('\n\n')) >= 0) {
      const bloc = rest.slice(0, i); rest = rest.slice(i + 2);
      const date = bloc.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (date) { let e = null; try { e = JSON.parse(date); } catch {} if (e) yield e; }
    }
  }
}
const costDin = (u = {}, cautari = 0) => ((u.input_tokens ?? 0) * PRET_RAPID.intrare + (u.cache_creation_input_tokens ?? 0) * PRET_RAPID.scris + (u.cache_read_input_tokens ?? 0) * PRET_RAPID.citit + (u.output_tokens ?? 0) * PRET_RAPID.iesire) / 1e6 + cautari * PRET_RAPID.cautare;
/** Blocurile răspunsului, cum se trimit înapoi în conversație (după o unealtă sau o pauză a serverului). */
const curat = (b) => (b.type === 'text' ? { type: 'text', text: b.text } : b.type === 'tool_use' || b.type === 'server_tool_use' ? { type: b.type, id: b.id, name: b.name, input: b.input ?? {} } : (({ _json, ...x }) => x)(b));

/**
 * Un răspuns pe calea rapidă. Textul curge prin `emite({tip:'text'})`; uneltele apar ca `emite({tip:'unealta'})`.
 * @param {{cheie: string, sistem: string, mesaj: string, unelte?: object[], urca?: object[]|null, cere?: Function, emite?: Function, semnal?: AbortSignal, maxTokens?: number, rabdare?: number, observa?: Function, viteza?: string, model?: string}} o
 *   `unelte`: uneltele lui Jarvis (unelte.mjs) care doar citesc; `urca`: agenții activi, când Haiku poate urca cererea; `observa`: ce a venit din afară (carantina).
 * @returns {Promise<{text: string, cost: number, cautari: number, urca: {nivel: number, agent: string}|null, aInceput: boolean}>}
 *   Aruncă la orice eroare; eroarea are `cost` (ce s-a plătit deja) și `aInceput` (a apucat să trimită text pe ecran).
 */
export async function raspundeRapid({ cheie, sistem, mesaj, unelte = [], urca = null, cere = fetch, emite = () => {}, semnal, maxTokens = 300, rabdare = 20_000, observa = () => {}, model = MODEL_RAPID }) {
  if (!cheie) throw new Error('fără cheie API');
  // Căutarea simplă, fără filtrarea dinamică (aceea rulează cod și durează secunde în plus): aici contează primul cuvânt.
  const tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 },
    ...unelte.map((u) => ({ name: u.nume, description: u.descriere, input_schema: { ...u.schema, additionalProperties: false } }))];
  const system = [{ type: 'text', text: sistem, cache_control: { type: 'ephemeral' } }];
  const mesaje = [{ role: 'user', content: mesaj }];
  let cost = 0, cautari = 0, aInceput = false, text = '';
  const esec = (e) => Object.assign(e instanceof Error ? e : new Error(String(e)), { cost, aInceput });
  for (let runda = 0; runda < 4; runda++) {
    const ctl = new AbortController(), semnale = [ctl.signal, AbortSignal.timeout(rabdare), ...(semnal ? [semnal] : [])];
    let r; try { r = await cere(URL_API, { method: 'POST', signal: AbortSignal.any(semnale), headers: { 'content-type': 'application/json', 'x-api-key': cheie, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, stream: true, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system, tools, messages: mesaje }) }); } catch (e) { throw esec(e); }
    if (!r.ok) { let m = ''; try { m = (await r.json())?.error?.type ?? ''; } catch {} throw esec(Object.assign(new Error(`calea rapidă: API-ul a răspuns ${r.status}${m ? ' ' + m : ''}`), { status: r.status })); }
    const blocuri = [], u = {}; let oprire = null, tampon = '', hotarat = !(urca && runda === 0), deRunda = '';
    const scrie = (bucata) => { if (!bucata) return; deRunda += bucata; aInceput = true; emite({ tip: 'text', bucata }); };
    // Ține pe loc textul de la un „⟦” sau „[[” până se vede dacă e semnul de urcare; semnul nu se scrie.
    let retinut = '';
    const scrieFiltrat = (bucata, final = false) => {
      retinut += bucata ?? '';
      for (;;) {
        const i = retinut.search(/⟦|\[\[/); if (i < 0) { scrie(retinut); retinut = ''; return; }
        if (i > 0) { scrie(retinut.slice(0, i)); retinut = retinut.slice(i); }
        const j = retinut.search(/⟧|\]\]/);
        if (j < 0) { if (!final && retinut.length < 48) return; if (!/^(?:⟦|\[\[)\s*URC\b/i.test(retinut)) scrie(retinut); retinut = ''; return; }
        const bloc = retinut.slice(0, j + (retinut[j] === '⟧' ? 1 : 2)); retinut = retinut.slice(bloc.length);
        if (!/^(?:⟦|\[\[)\s*URC\b/i.test(bloc)) scrie(bloc);
      }
    };
    try {
      for await (const e of evenimente(r.body)) {
        if (e.type === 'message_start') Object.assign(u, e.message?.usage ?? {});
        else if (e.type === 'content_block_start') {
          const b = { ...e.content_block }; blocuri[e.index] = b;
          if (b.type === 'text') b.text = '';
          else if (b.type === 'tool_use' || b.type === 'server_tool_use') { b._json = ''; emite({ tip: 'unealta', nume: b.type === 'server_tool_use' ? (b.name === 'web_search' ? 'WebSearch' : b.name) : 'mcp__jarvis__' + b.name }); }
          else if (b.type === 'web_search_tool_result') { try { observa({ unealta: 'WebSearch', sursa: 'cautare', ce: '', injectie: [] }); } catch {} }
        } else if (e.type === 'content_block_delta') {
          const b = blocuri[e.index]; if (!b) continue;
          if (e.delta.type === 'text_delta') {
            b.text += e.delta.text;
            if (hotarat) { scrieFiltrat(e.delta.text); continue; }
            // Primele caractere hotărăsc: semnul de urcare oprește fluxul; orice alt început curge spre ecran.
            tampon += e.delta.text; const s = tampon.trimStart(); if (!s) continue;
            const m = s.match(SEMN);
            if (m) { ctl.abort(); cost += costDin({ ...u, output_tokens: 12 }); const ag = String(m[2] ?? 'niciunul').toLowerCase(); return { text: '', cost, cautari, aInceput, urca: { nivel: Number(m[1]), agent: urca.some((a) => a.id === ag) ? ag : 'niciunul' } }; }
            if ((INCEPUT.startsWith(s.slice(0, INCEPUT.length)) || s.startsWith('⟦') || '[[URC'.startsWith(s.slice(0, 5).toUpperCase())) && s.length < 40 && !s.includes('⟧') && !s.includes(']]')) continue; // poate fi încă semnul: mai așteaptă
            hotarat = true; scrieFiltrat(tampon); tampon = '';
          } else if (e.delta.type === 'input_json_delta') b._json += e.delta.partial_json ?? '';
          else if (e.delta.type === 'citations_delta') (b.citations ??= []).push(e.delta.citation);
        } else if (e.type === 'content_block_stop') {
          const b = blocuri[e.index]; if (b && '_json' in b) { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; } delete b._json; }
        } else if (e.type === 'message_delta') { oprire = e.delta?.stop_reason ?? oprire; if (e.usage) Object.assign(u, Object.fromEntries(Object.entries(e.usage).filter(([, v]) => v != null))); }
        else if (e.type === 'error') throw new Error('calea rapidă: ' + (e.error?.type ?? 'eroare'));
      }
    } catch (e) { cost += costDin(u); throw esec(e); }
    const aici = u.server_tool_use?.web_search_requests ?? 0; cautari += aici; cost += costDin(u, aici);
    if (!hotarat && tampon) scrieFiltrat(tampon); // un răspuns atât de scurt încât n-a apucat să hotărască
    scrieFiltrat('', true);
    if (oprire === 'tool_use') {
      const cerute = blocuri.filter((b) => b?.type === 'tool_use'), rezultate = [];
      for (const b of cerute) {
        const un = unelte.find((x) => x.nume === b.name); let rez;
        try { rez = un ? String(await un.ruleaza(b.input ?? {})) : 'Unealta aceasta nu există.'; } catch (x) { rez = 'Unealta a dat o eroare: ' + String(x?.message ?? x).slice(0, 200); }
        rezultate.push({ type: 'tool_result', tool_use_id: b.id, content: rez.slice(0, 20_000) });
      }
      mesaje.push({ role: 'assistant', content: blocuri.filter(Boolean).map(curat) }, { role: 'user', content: rezultate }); continue;
    }
    if (oprire === 'pause_turn') { mesaje.push({ role: 'assistant', content: blocuri.filter(Boolean).map(curat) }); continue; }
    if (oprire === 'refusal' && !deRunda.trim()) throw esec(new Error('calea rapidă: refuz'));
    text = deRunda; break;
  }
  if (!text.trim()) throw esec(new Error('calea rapidă: niciun răspuns'));
  return { text: text.replace(SEMN_ORIUNDE, '').trim(), cost, cautari, urca: null, aInceput };
}

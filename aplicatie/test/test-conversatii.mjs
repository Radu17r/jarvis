// Teste pentru conversatii.mjs, pe conversații inventate, într-un folder temporar. Nu ating ~/.claude și nici ~/.jarvis.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEMP = mkdtempSync(join(tmpdir(), 'jarvis-conv-test-')), SURSA = join(TEMP, 'projects'), PROIECT = join(SURSA, 'C--proiect'), DATE = join(TEMP, 'date');
mkdirSync(PROIECT, { recursive: true });
// Modulul își alege folderele la încărcare, deci variabilele se pun înainte de import.
process.env.JARVIS_DATE = DATE; process.env.JARVIS_CLAUDE_PROIECTE = SURSA;
const { actualizeaza, ascunde, cauta, citeste, importaClaude, recente, unelteConversatii } = await import('../conversatii.mjs');

let ceas = Date.parse('2026-12-01T10:00:00Z');
const ts = () => new Date(ceas += 60000).toISOString();
const rand = (o) => JSON.stringify(o) + '\n';
const om = (text, alte = {}) => rand({ parentUuid: null, isSidechain: false, type: 'user', message: { role: 'user', content: text }, timestamp: ts(), origin: { kind: 'human' }, promptSource: 'sdk', cwd: 'G:\\Proiect', sessionId: 's', ...alte });
const claude = (blocuri, alte = {}) => rand({ parentUuid: 'x', isSidechain: false, message: { model: 'claude-opus-5-5', role: 'assistant', content: typeof blocuri === 'string' ? [{ type: 'text', text: blocuri }] : blocuri }, type: 'assistant', timestamp: ts(), cwd: 'G:\\Proiect', ...alte });
const titlu = (t) => rand({ type: 'custom-title', customTitle: t, sessionId: 's' });
const fisier = (nume) => join(PROIECT, nume + '.jsonl');
const texteDin = (id) => JSON.parse(readFileSync(join(DATE, 'conversatii', 'c', id + '.json'), 'utf8')).mesaje.map((m) => m[2]);

let trecute = 0;
const test = async (nume, f) => { try { await f(); trecute++; console.log('  ok  ' + nume); } catch (e) { console.error('  PICAT  ' + nume + '\n' + (e.stack ?? e)); process.exitCode = 1; } };

try {
  await test('filtrare: rămân doar cuvintele utilizatorului și textul lui Claude', async () => {
    const imagine = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(3_000_000) } }; // linie de peste 1 MB, peste o bucată de citire
    writeFileSync(fisier('filtru'), [
      rand({ type: 'api-request-blob', sessionId: 's', message: { role: 'user', content: [{ type: 'text', text: 'COPIE-DE-CERERE nu intră' }] } }),
      rand({ parentUuid: null, isSidechain: false, attachment: { type: 'environment', text: 'ATASAMENT nu intră' }, type: 'attachment' }),
      om([{ type: 'text', text: '<system-reminder>\nINJECTAT nu intră\n</system-reminder>' }, { type: 'text', text: 'Vreau un reel nou pentru trupă.' }]),
      claude([{ type: 'thinking', thinking: 'GAND nu intră', signature: 'x' }]),
      claude([{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'APEL nu intră' } }]),
      rand({ parentUuid: 'x', isSidechain: false, type: 'user', message: { role: 'user', content: [{ tool_use_id: 't1', type: 'tool_result', content: 'REZULTAT nu intră ' + 'x'.repeat(5000) }] }, timestamp: ts() }),
      claude('Am făcut reelul și l-am pus în folder.'),
      om('SUBAGENT nu intră', { isSidechain: true }), claude('SUBAGENT-RASPUNS nu intră', { isSidechain: true }),
      om('This session is being continued from a previous conversation. REZUMAT nu intră', { isCompactSummary: true, isVisibleInTranscriptOnly: true, origin: undefined }),
      om('<task-notification><summary>NOTIFICARE nu intră</summary></task-notification>', { origin: { kind: 'task-notification' }, promptSource: 'system' }),
      om('MESAJ-INTRE-SESIUNI nu intră', { isMeta: true, origin: { kind: 'peer' }, promptSource: 'system' }),
      om('<system-reminder>HOOK nu intră</system-reminder>', { origin: undefined, turnOrigin: 'host_synthetic' }),
      om('<command-name>/clear</command-name>\n<command-message>COMANDA nu intră</command-message>', { origin: undefined }),
      om('<local-command-stdout>IESIRE nu intră</local-command-stdout>', { origin: undefined }),
      om('[Request interrupted by user]', { origin: undefined }),
      om('[Image: original 100x100]', { isMeta: true, origin: undefined }),
      om([imagine, { type: 'text', text: 'Uite poza. <pasted_content id="ab12">' + 'LIPIT '.repeat(400) + 'SFARSIT-LIPIT</pasted_content> Asta e tot.' }]),
      claude('No response requested.', { message: { model: '<synthetic>', role: 'assistant', content: [{ type: 'text', text: 'No response requested.' }] } }),
      claude([{ type: 'text', text: 'Răspuns ' + 'lung '.repeat(2000) + 'COADA-TAIATA' }]),
      rand({ type: 'ai-title', aiTitle: 'Titlu automat', sessionId: 's' }), titlu('A1 · Reel trupă'), rand({ type: 'agent-name', agentName: 'Alt nume', sessionId: 's' }),
    ].join(''));
    mkdirSync(join(PROIECT, 'filtru', 'subagents'), { recursive: true });
    writeFileSync(join(PROIECT, 'filtru', 'subagents', 'agent-1.jsonl'), om('FISIER-SUBAGENT nu intră'));
    const r = await actualizeaza(); assert.equal(r.conversatii, 1); assert.equal(r.noi, 4); assert.equal(typeof r.ms, 'number');
    const t = texteDin('filtru'), tot = t.join('\n');
    assert.equal(t[0], 'Vreau un reel nou pentru trupă.'); assert.equal(t[1], 'Am făcut reelul și l-am pus în folder.');
    assert.doesNotMatch(tot, /nu intră|AAAA/);
    assert.match(t[2], /^Uite poza\. LIPIT/); assert.match(t[2], /text lipit, \d+ caractere\] Asta e tot\.$/); assert.doesNotMatch(t[2], /SFARSIT-LIPIT|pasted_content/);
    assert.ok(t[3].length <= 4010 && t[3].endsWith('[…]') && !t[3].includes('COADA-TAIATA'));
    const [k] = recente(); assert.deepEqual(Object.keys(k), ['id', 'titlu', 'sursa', 'folder', 'inceput', 'ultima', 'mesaje', 'ultimulMesaj']);
    assert.equal(k.titlu, 'A1 · Reel trupă'); assert.equal(k.sursa, 'Claude Code'); assert.equal(k.folder, 'G:\\Proiect'); assert.equal(k.mesaje, 4); assert.match(k.ultimulMesaj, /^Uite poza/);
    assert.ok(k.inceput < k.ultima && !Number.isNaN(Date.parse(k.inceput)));
  });

  await test('sesiunile pornite de Jarvis nu apar; titlul vine din prima cerere dacă lipsește', async () => {
    writeFileSync(fisier('jarvis1'), om('<conversatia_recenta>\nUtilizator: salut\n</conversatia_recenta>\n\nAcum este 12:00.\nCe vreme e?', { entrypoint: 'sdk-ts' }) + claude('Soare.'));
    writeFileSync(fisier('jarvis2'), titlu('Jarvis') + om('Cât e ceasul?') + claude('E 12.'));
    writeFileSync(fisier('fara-titlu'), om('Hai să vorbim despre oferta pentru nunta de la Cluj, cu toate detaliile ei foarte lungi și încă ceva pe deasupra') + claude('Sigur.'));
    writeFileSync(fisier('gol'), claude([{ type: 'tool_use', id: 't', name: 'X', input: {} }]));
    const r = await actualizeaza(); assert.equal(r.conversatii, 2);
    assert.ok(!recente().some((k) => /jarvis|gol/.test(k.id)));
    const k = recente().find((x) => x.id === 'fara-titlu'); assert.match(k.titlu, /^Hai să vorbim despre oferta/); assert.ok(k.titlu.length <= 80 && k.titlu.endsWith('…'));
    assert.equal(cauta({ text: 'ceasul vreme' }).length, 0);
  });

  await test('linie incompletă la coadă, apoi creștere: fără pierderi și fără dubluri', async () => {
    const f = fisier('creste'), intreg = om('Al doilea mesaj despre gimbal.');
    writeFileSync(f, titlu('Creștere') + om('Primul mesaj despre dronă.') + intreg.slice(0, 80));
    assert.equal((await actualizeaza()).noi, 1); assert.deepEqual(texteDin('creste'), ['Primul mesaj despre dronă.']);
    assert.equal((await actualizeaza()).noi, 0);
    appendFileSync(f, intreg.slice(80) + claude('Am notat gimbalul.') + '{"type":"user","message":{"role":"us'); // și o nouă coadă neterminată
    assert.equal((await actualizeaza()).noi, 2);
    assert.deepEqual(texteDin('creste'), ['Primul mesaj despre dronă.', 'Al doilea mesaj despre gimbal.', 'Am notat gimbalul.']);
    assert.equal((await actualizeaza()).noi, 0); assert.equal(recente({ cautare: 'creștere' })[0].mesaje, 3);
  });

  await test('fișier micșorat sau rescris: reluat de la zero', async () => {
    const f = fisier('creste');
    writeFileSync(f, titlu('Rescris') + om('Doar un mesaj nou.'));
    await actualizeaza(); assert.deepEqual(texteDin('creste'), ['Doar un mesaj nou.']); assert.equal(recente({ cautare: 'rescris' })[0].titlu, 'Rescris');
    // Aceeași mărime sau mai mare, dar alt început.
    writeFileSync(f, titlu('Rescris iar') + om('Cu totul alt conținut, mai lung decât cel dinainte, ca să nu pară micșorat.') + claude('Bine.'));
    await actualizeaza(); assert.deepEqual(texteDin('creste'), ['Cu totul alt conținut, mai lung decât cel dinainte, ca să nu pară micșorat.', 'Bine.']);
    assert.equal(recente({ cautare: 'rescris' })[0].titlu, 'Rescris iar');
  });

  await test('fișier stricat: linia rea se sare, restul merge și nimic nu aruncă', async () => {
    writeFileSync(fisier('stricat'), om('Înainte de stricăciune.') + '{"type":"user","message":{"role":"user","content":"rupt\n' + 'nici măcar JSON\n' + '\n' + '[1,2]\n' + 'null\n' + om('După stricăciune.'));
    mkdirSync(fisier('folder-cu-nume-de-fisier'));
    writeFileSync(fisier('binar'), Buffer.from([0, 255, 10, 13, 10, 200, 201]));
    const r = await actualizeaza(); assert.equal(r.noi, 2);
    assert.deepEqual(texteDin('stricat'), ['Înainte de stricăciune.', 'După stricăciune.']);
  });

  await test('secrete: ascunse înainte de scriere', async () => {
    const card = '4111 1111 1111 1111', cheie = 'sk-ant-api03-' + 'a1B2'.repeat(10);
    for (const [intrare, secret] of [[`cheia e ${cheie} gata`, cheie], ['openai sk-proj-' + 'x9'.repeat(15), 'sk-proj-x9x9'], ['git ghp_' + 'Ab12'.repeat(9), 'ghp_Ab12'], ['aws AKIAIOSFODNN7EXAMPLE acum', 'AKIAIOSFODNN7EXAMPLE'], ['vechi sk-' + 'Zz09'.repeat(12), 'sk-Zz09Zz09'],
      ['Authorization: Bearer abc.def-ghi_jkl123456', 'abc.def-ghi_jkl123456'], ['-----BEGIN RSA PRIVATE KEY-----\nMIIEow\nIBAAK\n-----END RSA PRIVATE KEY-----', 'MIIEow'], ['parola: Pisica!23', 'Pisica!23'], ['Parolă = alta-parola', 'alta-parola'],
      ['password=hunter2&x=1', 'hunter2'], ['{"password":"s3cret-json"}', 's3cret-json'], [`card ${card}, exp 12/27`, card], ['card 5500005555555559', '5500005555555559'], ['token: abcdef123456', 'abcdef123456']]) {
      const iesire = ascunde(intrare); assert.ok(!iesire.includes(secret), intrare); assert.match(iesire, /\[ascuns\]/);
    }
    // Ce nu e secret rămâne: date, telefoane, sume, numere lungi fără cifră de control bună, cuvântul „parola” fără valoare.
    for (const curat of ['Sună la +40 711 222 333 pe 14.12.2026', 'cadrul 1234 5678 9012 3456 nu e card', 'am 3000 de credite și 2.500 lei', 'id 1797238850136', 'am uitat parola de la site', 'tokens: 5000', 'https://exemplu.ro/app/sk-etching-pentru-ipad-si-telefon', 'https://exemplu.ro/ajutor/4111111111111111']) assert.equal(ascunde(curat), curat);
    writeFileSync(fisier('secrete'), titlu('Chei ' + cheie) + om(`Cheia mea e ${cheie} și parola: Pisica!23, cardul ${card}.`) + claude('Am primit Bearer abc.def-ghi_jkl123456 și am folosit-o.'));
    await actualizeaza();
    const pe = readdirSync(join(DATE, 'conversatii'), { recursive: true }).map((f) => join(DATE, 'conversatii', f)).filter((f) => f.endsWith('.json')).map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const s of [cheie, 'Pisica!23', card, 'abc.def-ghi_jkl123456']) assert.ok(!pe.includes(s), 'a rămas pe disc: ' + s);
    assert.match(texteDin('secrete')[0], /Cheia mea e \[ascuns\] și parola: \[ascuns\], cardul \[ascuns\]\./); assert.match(recente({ cautare: 'chei' })[0].titlu, /^Chei \[ascuns\]/);
  });

  await test('căutare: fără diacritice și majuscule, terminații, cuvinte de legătură, greșeli mici, ordine', async () => {
    ceas = Date.now() - 40 * 86400000;
    writeFileSync(fisier('vechi'), titlu('Șosete și țânțari') + om('Am vorbit despre Higgsfield și despre creditele rămase luna asta.') + claude('Mai ai 1200 de credite Higgsfield.'));
    ceas = Date.now() - 2 * 86400000;
    writeFileSync(fisier('nou'), titlu('B2 · Formația Ecou') + om('Unde am rămas cu reel-urile pentru trupă? Vreau ÎNCĂ un reel, pe piesa nouă.') + claude('Reelul trei e montat. Mai e culoarea.')
      + om('Bine. Și cât costă pachetul?') + claude('Prețul pachetului este 2500 de lei.') + claude('Mai ai 1200 de credite Higgsfield.'));
    await actualizeaza();
    const g = (text, alte) => cauta({ text, ...alte });
    let r = g('SOSETE tantari'); assert.equal(r.length, 1); assert.equal(r[0].id, 'vechi'); assert.equal(r[0].cine, 'utilizator'); assert.match(r[0].fragment, /^Am vorbit despre Higgsfield/); // cuvinte doar în titlu: ultimul mesaj al utilizatorului
    r = g('inca un reel'); assert.equal(r[0].id, 'nou'); assert.equal(r[0].cine, 'utilizator'); assert.equal(r[0].pozitie, 0); assert.match(r[0].fragment, /ÎNCĂ un reel/); assert.equal(r[0].titlu, 'B2 · Formația Ecou'); assert.ok(!Number.isNaN(Date.parse(r[0].data)));
    assert.deepEqual(g('reelul', { id: 'nou' }).map((x) => x.pozitie).sort(), [0, 1]); // „reelul” găsește și „reel-urile”, „reel”
    assert.deepEqual(g('creditelor').map((x) => x.id).sort(), ['nou', 'vechi', 'vechi']); // „credite”, „creditele” se găsesc după rădăcină
    assert.deepEqual(g('1200 credite higgsfield').slice(0, 2).map((x) => x.id), ['nou', 'vechi']); // același text în două conversații: la scor egal, cea mai nouă întâi
    assert.equal(g('de la și cu formație ecou preț')[0].pozitie, 3); // titlul ține loc de „formația ecou”, mesajul aduce prețul
    assert.deepEqual(g('higsfield').map((x) => x.id).sort(), ['nou', 'vechi', 'vechi']); assert.match(g('higsfield')[0].fragment, /Higgsfield/); assert.equal(g('efectif pretul')[0].pozitie, 3); // nume dictate greșit
    assert.equal(g('zzzqqq').length, 0); assert.equal(g('').length, 0); assert.equal(g('și de la').length, 0);
    assert.deepEqual(g('higgsfield', { dinZile: 7 }).map((x) => x.id), ['nou']); assert.deepEqual(g('higgsfield', { id: 'vechi' }).map((x) => x.pozitie).sort(), [0, 1]);
    assert.equal(g('higgsfield', { limita: 1 }).length, 1);
    const lung = 'cuvânt '.repeat(300) + 'ACUL din carul cu fân ' + 'altceva '.repeat(300);
    writeFileSync(fisier('lung'), om(lung)); await actualizeaza();
    r = g('acul fan'); assert.ok(r[0].fragment.length <= 310 && r[0].fragment.startsWith('…') && r[0].fragment.endsWith('…')); assert.match(r[0].fragment, /ACUL din carul cu fân/);
  });

  await test('recente: ordine, limită, filtru pe zile și pe cuvinte', async () => {
    const toate = recente({ limita: 100 }); assert.ok(toate.length >= 6);
    assert.deepEqual(toate.map((k) => k.ultima), toate.map((k) => k.ultima).sort().reverse());
    assert.equal(recente({ limita: 2 }).length, 2);
    assert.ok(recente({ dinZile: 7 }).some((k) => k.id === 'nou') && !recente({ dinZile: 7 }).some((k) => k.id === 'vechi'));
    assert.deepEqual(recente({ cautare: 'Higgsfield credite' }).map((k) => k.id), ['nou', 'vechi']);
    assert.deepEqual(recente({ cautare: 'formația ecou' }).map((k) => k.id), ['nou']); assert.deepEqual(recente({ cautare: 'higgsfield zzzqqq' }), []);
  });

  await test('citeste: început și coadă cu linia de sărit, apoi de la o poziție', async () => {
    ceas = Date.now() - 3600000;
    writeFileSync(fisier('lunga'), titlu('Conversație lungă') + Array.from({ length: 60 }, (_, i) => (i % 2 ? claude(`Răspunsul ${i} ` + 'bla '.repeat(40)) : om(`Întrebarea ${i} ` + 'bla '.repeat(40)))).join(''));
    await actualizeaza();
    const t = citeste({ id: 'lunga', limita: 3000 }), linii = t.split('\n');
    assert.equal(linii[0], 'Conversație lungă'); assert.match(linii[1], /Claude Code · G:\\Proiect · de la .* până la .* · 60 mesaje · id lunga/);
    assert.match(linii[2], /^\[0\] .* · Utilizatorul: Întrebarea 0/); assert.match(linii[3], /^… am sărit (\d+) mesaje \(pozițiile 1–\1\)/);
    assert.match(linii.at(-1), /^\[59\] .* · Claude: Răspunsul 59/); assert.ok(t.length <= 3100);
    const sarite = Number(linii[3].match(/\d+/)[0]); assert.match(linii[4], new RegExp(`^\\[${sarite + 1}\\]`));
    const d = citeste({ id: 'lunga', deLa: 10, limita: 1500 }).split('\n'); assert.match(d[2], /^\[10\]/); assert.match(d.at(-1), /^… mai sunt \d+ mesaje\. Continuă cu deLa: \d+\.$/);
    assert.match(citeste({ id: 'lunga', deLa: 58 }).split('\n').at(-1), /^\[59\]/);
    assert.ok(!citeste({ id: 'filtru' }).includes('am sărit')); assert.match(citeste({ id: 'nu-exista' }), /^Nu găsesc conversația/); assert.match(citeste({ id: 'jarvis2' }), /^Nu găsesc/);
  });

  await test('două apeluri simultane nu se calcă, iar bucla procesului rămâne liberă', async () => {
    writeFileSync(fisier('mare'), titlu('Mare') + Array.from({ length: 300 }, (_, i) => om('Mesajul ' + i) + rand({ parentUuid: 'x', isSidechain: false, type: 'user', message: { role: 'user', content: [{ tool_use_id: 't', type: 'tool_result', content: 'x'.repeat(200000) }] } })).join(''));
    let maxPauza = 0, ultim = performance.now(); const ticuri = setInterval(() => { const acum = performance.now(); maxPauza = Math.max(maxPauza, acum - ultim - 5); ultim = acum; }, 5);
    const [a, b, c] = await Promise.all([actualizeaza(), actualizeaza(), actualizeaza()]); clearInterval(ticuri);
    assert.equal(a, b); assert.equal(a.noi, 300); assert.equal(c.noi, 300); assert.equal(texteDin('mare').length, 300); assert.equal(new Set(texteDin('mare')).size, 300);
    assert.ok(maxPauza < 50, `bucla a stat ${Math.round(maxPauza)} ms`);
    assert.equal((await actualizeaza()).noi, 0);
    assert.ok(!readdirSync(join(DATE, 'conversatii'), { recursive: true }).some((f) => /\.nou$|lacat|import-/.test(f)), 'au rămas fișiere provizorii');
  });

  await test('semnal de oprire: se termină curat, iar data viitoare continuă', async () => {
    writeFileSync(fisier('oprit'), om('Mesaj care așteaptă.'));
    const r = await actualizeaza({ semnal: AbortSignal.abort() }); assert.equal(r.oprit, true); assert.equal(r.noi, 0);
    assert.equal((await actualizeaza()).noi, 1);
  });

  await test('import din claude.ai: .json, .zip, câmpuri lipsă, înlocuire la același id', async () => {
    const exp = join(TEMP, 'export'); mkdirSync(exp);
    const conv = [
      { uuid: 'aaaa1111-0000-4000-8000-000000000001', name: 'Rețetă de cozonac', created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-01T10:05:00Z', account: { uuid: 'u' }, chat_messages: [
        { uuid: 'm1', sender: 'human', text: 'Cum fac cozonac? parola: Cozonac123', content: [{ type: 'text', text: 'Cum fac cozonac? parola: Cozonac123' }], created_at: '2026-11-01T10:00:00Z', attachments: [{ file_name: 'reteta.txt', extracted_content: 'FAINA '.repeat(300) }], files: [] },
        { uuid: 'm2', sender: 'assistant', text: 'This block is not supported. Frămânți aluatul.', content: [{ type: 'tool_use', name: 'artifacts', input: {} }, { type: 'text', text: 'Frămânți aluatul' }, { type: 'tool_result', content: [] }, { type: 'text', text: 'și îl lași la crescut.' }], created_at: '2026-11-01T10:01:00Z' },
        { uuid: 'm3', sender: 'human', text: 'Doar câmpul vechi, fără content.', created_at: '2026-11-01T10:02:00Z' },
        { uuid: 'm4', sender: 'assistant', content: [], text: '' }, null, 'gunoi' ] },
      { uuid: 'aaaa1111-0000-4000-8000-000000000002', name: '', chat_messages: [{ sender: 'human', text: 'Conversație fără titlu și fără date despre stupi {cu acolade} și "ghilimele"' }] },
      { uuid: 'aaaa1111-0000-4000-8000-000000000003', name: 'Goală', chat_messages: [] }, { name: 'Fără mesaje deloc' }, 'gunoi', null,
    ];
    writeFileSync(join(exp, 'conversations.json'), '\uFEFF' + JSON.stringify(conv, null, 1)); writeFileSync(join(exp, 'users.json'), '[{"uuid":"u","full_name":"NUMECONTXYZ"}]'); writeFileSync(join(exp, 'projects.json'), '[]');
    let r = await importaClaude(join(exp, 'conversations.json')); assert.deepEqual(r, { conversatii: 2, mesaje: 4 });
    const k = recente({ cautare: 'cozonac' })[0]; assert.equal(k.sursa, 'Claude'); assert.equal(k.titlu, 'Rețetă de cozonac'); assert.equal(k.mesaje, 3); assert.equal(k.inceput, '2026-11-01T10:00:00.000Z');
    const t = texteDin(k.id); assert.match(t[0], /^Cum fac cozonac\? parola: \[ascuns\]\n\[atașat reteta\.txt\] FAINA/); assert.ok(t[0].length < 800);
    assert.equal(t[1], 'Frămânți aluatul\nși îl lași la crescut.'); assert.equal(t[2], 'Doar câmpul vechi, fără content.');
    assert.equal(cauta({ text: 'stupi acolade' })[0].titlu.startsWith('Conversație fără titlu'), true); assert.equal(cauta({ text: 'NUMECONTXYZ' }).length, 0);
    // Același id, alt conținut, de data asta din arhivă (și împărțit în două fișiere).
    conv[0].chat_messages = [{ sender: 'human', text: 'Am schimbat: vreau pască.', created_at: '2026-11-02T10:00:00Z' }]; conv[0].name = 'Rețetă de pască';
    rmSync(join(exp, 'conversations.json')); mkdirSync(join(exp, 'parte'));
    writeFileSync(join(exp, 'conversations-001.json'), JSON.stringify([conv[0]])); writeFileSync(join(exp, 'parte', 'conversations-002.json'), JSON.stringify({ conversations: [conv[1]] }));
    const zip = join(TEMP, 'export.zip'); execFileSync(join(process.env.WINDIR, 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', exp, '.']);
    r = await importaClaude(zip); assert.deepEqual(r, { conversatii: 2, mesaje: 2 });
    assert.deepEqual(texteDin(k.id), ['Am schimbat: vreau pască.']); assert.equal(recente({ cautare: 'cozonac' }).length, 0); assert.equal(recente({ cautare: 'pasca' })[0].titlu, 'Rețetă de pască');
    assert.ok(!readdirSync(join(DATE, 'conversatii')).some((f) => f.startsWith('import-')), 'folderul temporar a rămas');
    await assert.rejects(importaClaude(join(TEMP, 'nu-exista.zip'))); writeFileSync(join(TEMP, 'fals.zip'), 'nu e arhivă'); await assert.rejects(importaClaude(join(TEMP, 'fals.zip')), /arhiva/);
    assert.equal((await actualizeaza()).noi, 0); assert.equal(recente({ cautare: 'pasca' }).length, 1); // actualizarea nu atinge ce s-a importat
  });

  await test('uneltele pentru motoare întorc text', async () => {
    const u = Object.fromEntries(unelteConversatii().map((x) => [x.nume, x])); assert.ok(Object.values(u).every((x) => x.citeste === true && x.schema.type === 'object' && x.descriere));
    assert.match(u.conversatii_recente.ruleaza({ limita: 3 }), /id \S+/); assert.match(u.cauta_in_conversatii.ruleaza({ text: 'formația ecou reel' }), /B2 · Formația Ecou · .* · id nou · poziția \d+\n {2}/);
    assert.equal(u.cauta_in_conversatii.ruleaza({ text: 'zzzqqq' }), 'Nu am găsit nimic. Încearcă mai puține cuvinte sau altele.'); assert.match(u.citeste_conversatie.ruleaza({ id: 'nou' }), /^B2 · Formația Ecou\n/);
  });

  await test('un proces nou deschide indexul și caută repede', async () => {
    const cod = `const t = performance.now(); const m = await import(${JSON.stringify(new URL('../conversatii.mjs', import.meta.url).href)}); const r = m.cauta({ text: 'higgsfield credite' }); console.log(JSON.stringify({ n: r.length, ms: Math.round(performance.now() - t) }));`;
    const r = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', cod], { env: process.env, encoding: 'utf8' })); assert.ok(r.n >= 2); assert.ok(r.ms < 400, r.ms + ' ms');
  });
} finally { rmSync(TEMP, { recursive: true, force: true }); }
console.log(process.exitCode ? '\nAu picat teste.' : `\nToate cele ${trecute} teste au trecut.`);

// Pagină și releu de probă pentru emulator. Nu are legătură cu Jarvis cel adevărat și nu atinge nimic din el.
//   node unelte/proba/server.mjs            pornește pe 127.0.0.1:8765 (emulatorul îl vede ca http://10.0.2.2:8765)
//   POST /cmd  {tip, date}                  pune o cerere pentru pagină; răspunsul vine la GET /rez
//   POST /pc   {viu:true|false}             calculatorul „pornit” sau „oprit”
//   GET  /ev                                răspunsurile la cererile de acord primite de pagină ({ev:'acord-raspuns', id, da})
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
let viu = true, cmd = null, rez = [], trimise = [], ev = [];
const corp = (q) => new Promise((r) => { let t = ''; q.on('data', (b) => (t += b)); q.on('end', () => r(t)); });
createServer(async (q, r) => {
  const json = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  const u = q.url.split('?')[0];
  if (u === '/' || u === '/index.html') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return r.end(readFileSync(new URL('./index.html', import.meta.url))); }
  if (u === '/api.php') { await corp(q); const acum = Date.now(); return json({ ok: true, acum, pereche: viu ? acum - 1000 : acum - 600_000, mesaje: [] }); }
  if (u === '/cmd' && q.method === 'POST') { cmd = JSON.parse(await corp(q)); return json({}); }
  if (u === '/cmd') { const c = cmd; cmd = null; return json(c ?? {}); }
  if (u === '/rez' && q.method === 'POST') { rez.push(JSON.parse(await corp(q))); return json({}); }
  if (u === '/rez') { const x = rez; rez = []; return json(x); }
  if (u === '/trimis' && q.method === 'POST') { trimise.push(await corp(q)); return json({}); }
  if (u === '/trimis') return json(trimise);
  if (u === '/ev' && q.method === 'POST') { ev.push(JSON.parse(await corp(q))); return json({}); }
  if (u === '/ev') return json(ev);
  if (u === '/pc') { viu = JSON.parse(await corp(q)).viu === true; return json({ viu }); }
  json({}, 404);
}).listen(8765, '127.0.0.1', () => console.log('pornit'));

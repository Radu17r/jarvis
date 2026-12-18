// Aceleași unelte, oferite prin protocolul MCP pe intrare/ieșire standard. Așa le poate folosi orice motor, fără pachete în plus.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { dinGrupe, grupeDinMediu, unelte } from './unelte.mjs';
import { pazesteRezultat } from './carantina.mjs';

import { parseJson } from './json-sigur.mjs';
const proprii = !!process.env.JARVIS_CONVERSATII; let cai = {}; try { cai = JSON.parse(process.env.JARVIS_REGISTRE || '{}'); } catch {}
// JARVIS_UNELTE: grupele de unelte ale cererii (unelte.mjs). Ordinea rămâne cea a listei întregi.
// Uneltele funcțiilor oprite din Setări › Funcții nu ajung la Jarvis (module.mjs).
const scoase = await import('./module.mjs').then((m) => m.unelteScoase(), () => new Set());
const lista = dinGrupe(unelte(JSON.parse(process.env.JARVIS_SITEURI || '[]'), proprii ? await import('./conversatii.mjs') : null, proprii ? (await import('./rezumate.mjs')).unelteRezumate(cai) : [], (await import('./raport.mjs')).unelteRaport({ cuCuratare: !!process.env.JARVIS_CURATARE }), [...await telefon(), ...await pc()], [...(await import('./noapte.mjs')).unelteNoapte(), ...(await import('./brief.mjs')).unelteBrief(), ...(await import('./cronologie-proiect.mjs')).unelteCronologie(), ...(await import('./media-unelte.mjs')).unelteMedia(), ...(await import('./teren-unelte.mjs')).unelteTeren(), ...(await import('./evidenta-server.mjs')).unelteEvidenta(), ...(await import('./comenzi-setari.mjs')).unelteSetari()]), grupeDinMediu(process.env.JARVIS_UNELTE)).filter((u) => !scoase.has(u.nume));
// Unealta telefon există doar dacă serverul a spus unde să ducă pașii: portul lui, cheia acestei porniri și lucrarea din care vine cererea.
async function telefon() { let t; try { t = JSON.parse(process.env.JARVIS_TELEFON || 'null'); } catch { t = null; } return t?.port && t.cheie && t.lucrare ? [(await import('./telefon-pc.mjs')).unealtaTelefon(t)] : []; }
// La fel unealta pc, pentru lucrul pe ecranul calculatorului.
async function pc() { let t; try { t = JSON.parse(process.env.JARVIS_PC || 'null'); } catch { t = null; } return t?.port && t.cheie && t.lucrare ? [(await import('./pc-control.mjs')).unealtaPC(t)] : []; }
const VERSIUNE = (() => { try { return parseJson(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version; } catch { return '0'; } })();
const scrie = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');

createInterface({ input: process.stdin }).on('line', async (l) => {
  let m; try { m = JSON.parse(l.replace(/^\uFEFF/, '')); } catch { return; }
  if (m.id === undefined) return; // notificările nu cer răspuns
  const { id, method, params } = m;
  if (method === 'initialize') return scrie({ id, result: { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'jarvis', version: VERSIUNE } } });
  if (method === 'ping') return scrie({ id, result: {} });
  if (method === 'tools/list') return scrie({ id, result: { tools: lista.map((u) => ({ name: u.nume, description: u.descriere, inputSchema: u.schema, annotations: { readOnlyHint: u.citeste, destructiveHint: u.nume === 'aplica_curatare', openWorldHint: false } })) } });
  if (method === 'tools/call') {
    const u = lista.find((x) => x.nume === params?.name); if (!u) return scrie({ id, error: { code: -32602, message: 'Unealtă necunoscută' } });
    // O unealtă întoarce text; captura de ecran întoarce și o imagine (`continut`).
    try { const r = await u.ruleaza(params.arguments ?? {}); return scrie({ id, result: { content: Array.isArray(r?.continut) ? r.continut : [{ type: 'text', text: pazesteRezultat(u.nume, r) }] } }); }
    catch (e) { return scrie({ id, result: { isError: true, content: [{ type: 'text', text: String(e.cause?.message ?? e.message) }] } }); }
  }
  scrie({ id, error: { code: -32601, message: 'Metodă necunoscută' } });
});

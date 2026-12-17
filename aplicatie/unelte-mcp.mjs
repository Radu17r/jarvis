// Aceleași unelte, oferite prin protocolul MCP pe intrare/ieșire standard. Așa le poate folosi orice motor, fără pachete în plus.
import { createInterface } from 'node:readline';
import { unelte } from './unelte.mjs';

const proprii = !!process.env.JARVIS_CONVERSATII; let cai = {}; try { cai = JSON.parse(process.env.JARVIS_REGISTRE || '{}'); } catch {}
const lista = unelte(JSON.parse(process.env.JARVIS_SITEURI || '[]'), proprii ? await import('./conversatii.mjs') : null, proprii ? (await import('./rezumate.mjs')).unelteRezumate(cai) : [], (await import('./raport.mjs')).unelteRaport({ cuCuratare: !!process.env.JARVIS_CURATARE }));
const scrie = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');

createInterface({ input: process.stdin }).on('line', async (l) => {
  let m; try { m = JSON.parse(l.replace(/^\uFEFF/, '')); } catch { return; }
  if (m.id === undefined) return; // notificările nu cer răspuns
  const { id, method, params } = m;
  if (method === 'initialize') return scrie({ id, result: { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'jarvis', version: '1.3.0' } } });
  if (method === 'ping') return scrie({ id, result: {} });
  if (method === 'tools/list') return scrie({ id, result: { tools: lista.map((u) => ({ name: u.nume, description: u.descriere, inputSchema: u.schema, annotations: { readOnlyHint: u.citeste, destructiveHint: u.nume === 'aplica_curatare', openWorldHint: false } })) } });
  if (method === 'tools/call') {
    const u = lista.find((x) => x.nume === params?.name); if (!u) return scrie({ id, error: { code: -32602, message: 'Unealtă necunoscută' } });
    try { return scrie({ id, result: { content: [{ type: 'text', text: await u.ruleaza(params.arguments ?? {}) }] } }); }
    catch (e) { return scrie({ id, result: { isError: true, content: [{ type: 'text', text: String(e.cause?.message ?? e.message) }] } }); }
  }
  scrie({ id, error: { code: -32601, message: 'Metodă necunoscută' } });
});

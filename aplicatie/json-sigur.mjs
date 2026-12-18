// Citirea JSON comună pentru toate fișierele de date (QA D-BOM): un fișier salvat din Notepad sau PowerShell 5 începe cu BOM („\uFEFF”),
// iar JSON.parse îl socotește stricat, deci configurarea sau datele păreau pierdute. Aici BOM-ul se scoate o singură dată, pentru toți.
import { readFileSync } from 'node:fs';

/** Textul fără BOM la început. */
export const faraBom = (t) => String(t ?? '').replace(/^\uFEFF/, '');
/** JSON.parse care acceptă și BOM (text sau Buffer). */
export const parseJson = (t, ...rest) => JSON.parse(faraBom(Buffer.isBuffer(t) ? t.toString('utf8') : t), ...rest);
/** Citește și interpretează un fișier JSON; aruncă la fel ca JSON.parse dacă e stricat. */
export const citesteJson = (f) => parseJson(readFileSync(f, 'utf8'));

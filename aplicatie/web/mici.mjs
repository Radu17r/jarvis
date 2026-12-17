// Funcțiile mici, legate de pagină într-un singur loc: inelul care arată starea.
// app.mjs cheamă doar porneste(); restul stă în fișierele fiecărei funcții.
import { pornesteInel } from './inel.mjs';

/** Pornește funcțiile mici. `o` vine din app.mjs: legătura cu calculatorul și ce mai e nevoie. */
export function porneste({ scena }) {
  pornesteInel(scena);
}

// Textele funcțiilor mici, în română și în engleză. Se adaugă la tabelul din i18n.mjs când se încarcă pagina; cheile încep cu „m.”.
import { TEXTE } from './i18n.mjs';

export const TEXTE_MICI = {
  ro: {
    'm.sunete': 'Sunete scurte', 'm.sunete.nota': 'La trezire, la final, când îți cere acordul și la eroare. Încet și scurt.', 'm.sunete.volum': 'Volumul sunetelor', 'm.sunete.asculta': 'Ascultă',
  },
  en: {
    'm.sunete': 'Short sounds', 'm.sunete.nota': 'On wake-up, when done, when it needs your approval and on errors. Quiet and short.', 'm.sunete.volum': 'Sound volume', 'm.sunete.asculta': 'Listen',
  },
};
for (const l of Object.keys(TEXTE_MICI)) Object.assign(TEXTE[l], TEXTE_MICI[l]);

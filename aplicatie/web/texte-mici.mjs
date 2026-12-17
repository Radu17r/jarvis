// Textele funcțiilor mici, în română și în engleză. Se adaugă la tabelul din i18n.mjs când se încarcă pagina; cheile încep cu „m.”.
import { TEXTE } from './i18n.mjs';

export const TEXTE_MICI = {
  ro: {
    'm.sunete': 'Sunete scurte', 'm.sunete.nota': 'La trezire, la final, când îți cere acordul și la eroare. Încet și scurt.', 'm.sunete.volum': 'Volumul sunetelor', 'm.sunete.asculta': 'Ascultă',
    'm.cost.titlu': 'Costuri', 'm.cost.buton': 'Costuri', 'm.cost.ciclu': 'Luna de facturare a început pe {0}: ziua {1} din {2}.',
    'm.cost.luna': 'Credit API, luna asta', 'm.cost.plafon': 'din plafonul de {0}', 'm.cost.estimare': 'Estimare pe lună', 'm.cost.peste': 'peste plafon, în ritmul de acum', 'm.cost.sub': 'în ritmul de acum', 'm.cost.cereri.luna': 'Cereri luna asta',
    'm.cost.alte': 'Din care {0} în afara cererilor: alegerea modelului, căutări, rezumate de noapte.', 'm.cost.pezi': 'Pe zi, ultimele {0} de zile', 'm.cost.grafic': 'Credit API pe ultimele {0} de zile: {1} în total. Cea mai scumpă zi: {2}.', 'm.cost.maxim': 'maxim {0}',
    'm.cost.cereri': '{0} cereri', 'm.cost.peportofel': 'Pe portofel', 'm.cost.peagent': 'Pe agent', 'm.cost.pemodel': 'Pe model', 'm.cost.peproiect': 'Pe proiect sau client', 'm.cost.gol': 'Nicio cerere luna asta.',
    'm.cost.proiect.nota': 'O cerere intră la un proiect când scrii în ea #numele-proiectului sau pomenești un proiect din registrul tău.',
    'm.cost.subsol': 'Abonamentul nu are preț pe cerere: îl vezi după numărul de cereri. Cifrele sunt din contorul aplicației; soldul adevărat al cheii API e în Claude Console.',
    'm.cost.p.api': 'Credit API', 'm.cost.p.abonament': 'Abonament', 'm.cost.p.gratuit': 'Fără cost', 'm.cost.p.chatgpt': 'Cont ChatGPT', 'm.cost.p.openai': 'Cheie OpenAI',
    'm.nd.titlu': 'Nu deranja', 'm.nd.semn': 'Nu deranja', 'm.nd.oprit': 'Oprit acum.', 'm.nd.filmare': 'filmare', 'm.nd.motiv.manual': 'Pornit de tine.', 'm.nd.motiv.program': 'Pornit după program.', 'm.nd.motiv.calendar': 'Pornit pentru filmare: {0}.',
    'm.nd.manual': 'Pornit acum', 'm.nd.manual.nota': 'Tace până îl oprești.', 'm.nd.program': 'În fiecare zi', 'm.nd.program.nota': 'Între orele alese; merge și peste miezul nopții.', 'm.nd.de': 'De la', 'm.nd.pana': 'Până la',
    'm.nd.calendar': 'În timpul filmărilor', 'm.nd.calendar.nota': 'Evenimentele din calendar care au în titlu sau categorie unul din cuvintele de mai jos.', 'm.nd.calendar.lipsa': 'Pune întâi un calendar, mai jos.', 'm.nd.calendar.pc': 'Calendarul se pune de pe calculator.',
    'm.nd.sursa': 'Calendarul', 'm.nd.sursa.nota': 'Adresa iCal secretă (în Google Calendar: Setări, calendarul tău, „Adresa secretă în format iCal”) sau un fișier .ics. Rămâne pe calculator.',
    'm.nd.cuvinte': 'Cuvinte pentru filmare', 'm.nd.cuvinte.nota': 'Despărțite prin virgulă.', 'm.nd.nota': 'Cât e pornit: fără sunete, fără notificări Windows și fără voce; răspunsurile rămân scrise. Acordurile urgente trec.',
  },
  en: {
    'm.sunete': 'Short sounds', 'm.sunete.nota': 'On wake-up, when done, when it needs your approval and on errors. Quiet and short.', 'm.sunete.volum': 'Sound volume', 'm.sunete.asculta': 'Listen',
    'm.cost.titlu': 'Costs', 'm.cost.buton': 'Costs', 'm.cost.ciclu': 'The billing month started on {0}: day {1} of {2}.',
    'm.cost.luna': 'API credit, this month', 'm.cost.plafon': 'of the {0} cap', 'm.cost.estimare': 'Monthly estimate', 'm.cost.peste': 'over the cap at this pace', 'm.cost.sub': 'at this pace', 'm.cost.cereri.luna': 'Requests this month',
    'm.cost.alte': 'Of which {0} outside requests: model choice, searches, night summaries.', 'm.cost.pezi': 'Per day, last {0} days', 'm.cost.grafic': 'API credit over the last {0} days: {1} in total. Most expensive day: {2}.', 'm.cost.maxim': 'max {0}',
    'm.cost.cereri': '{0} requests', 'm.cost.peportofel': 'By wallet', 'm.cost.peagent': 'By agent', 'm.cost.pemodel': 'By model', 'm.cost.peproiect': 'By project or client', 'm.cost.gol': 'No requests this month.',
    'm.cost.proiect.nota': 'A request counts for a project when you write #project-name in it or mention a project from your register.',
    'm.cost.subsol': 'The subscription has no per-request price: you see it by the number of requests. Figures come from the app counter; the real API key balance is in Claude Console.',
    'm.cost.p.api': 'API credit', 'm.cost.p.abonament': 'Subscription', 'm.cost.p.gratuit': 'Free', 'm.cost.p.chatgpt': 'ChatGPT account', 'm.cost.p.openai': 'OpenAI key',
    'm.nd.titlu': 'Do not disturb', 'm.nd.semn': 'Do not disturb', 'm.nd.oprit': 'Off now.', 'm.nd.filmare': 'shoot', 'm.nd.motiv.manual': 'Turned on by you.', 'm.nd.motiv.program': 'On by schedule.', 'm.nd.motiv.calendar': 'On for a shoot: {0}.',
    'm.nd.manual': 'On now', 'm.nd.manual.nota': 'Stays quiet until you turn it off.', 'm.nd.program': 'Every day', 'm.nd.program.nota': 'Between the chosen hours; can go past midnight.', 'm.nd.de': 'From', 'm.nd.pana': 'Until',
    'm.nd.calendar': 'During shoots', 'm.nd.calendar.nota': 'Calendar events whose title or category has one of the words below.', 'm.nd.calendar.lipsa': 'Add a calendar first, below.', 'm.nd.calendar.pc': 'The calendar is set from the computer.',
    'm.nd.sursa': 'Calendar', 'm.nd.sursa.nota': 'The secret iCal address (in Google Calendar: Settings, your calendar, "Secret address in iCal format") or an .ics file. It stays on the computer.',
    'm.nd.cuvinte': 'Words for a shoot', 'm.nd.cuvinte.nota': 'Separated by commas.', 'm.nd.nota': 'While on: no sounds, no Windows notifications and no voice; replies stay written. Urgent approvals get through.',
  },
};
for (const l of Object.keys(TEXTE_MICI)) Object.assign(TEXTE[l], TEXTE_MICI[l]);

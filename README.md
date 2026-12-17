# Jarvis

Asistent personal pentru Windows, cu voce, scris și telefon. Vorbești cu un singur Jarvis, iar el dă lucrul unor agenți pe domenii: Windows, documente, Gmail, site-uri, vreme, cumpărături și altele. Alege singur cel mai ieftin model care răspunde la fel de bine.

*Personal assistant for Windows with voice, text and a phone app. UI in Romanian and English. Works with ChatGPT (your own account) or a Claude API key.*

## Ce face

- Un singur chat pe PC, pe telefon și în browser. Conversația și memoria stau pe calculatorul tău și sunt aceleași peste tot.
- Voce în română: spui „Hey Jarvis” și cererea ta. Poți și să dictezi sau să scrii.
- Vocile lui Jarvis: voci naturale gratuite, online și offline, alese pe limbă (română, engleză) din Setări › Voce. Îl poți întrerupe când vorbește: începi să vorbești sau îi spui pe nume, iar el tace și te ascultă.
- Învață cum vorbești: ține minte cuvintele pe care recunoașterea le stâlcește (de exemplu „blendar” → „Blender”), numele pe care le folosești des și cât de lungi îți sunt pauzele. O corectură poate avea un context, ca un cuvânt obișnuit să fie înlocuit doar unde are sens. Totul se vede și se șterge din Setări › Voce și nu pleacă de pe calculator.
- Agenți afișați ca noduri: vezi ce face fiecare, cât a costat azi, și îi poți opri.
- Îți cere acordul înainte de orice modificare, dacă nu alegi modul „Autonom”. Trimiterea de mesaje, ștergerile și plățile cer acord mereu.
- Lucrează pe ecranul calculatorului, la cerere: vede ferestrele, apasă și scrie în ele, iar tu vezi pe ecran ce face. Pune pauză doar când pui mâna pe mouse sau scrii chiar în fereastra în care lucrează el (în altă fereastră îți vezi de treabă); ce scrie verifică literă cu literă; Esc sau Ctrl+Alt+Esc îl oprește pe loc. Băncile, parolele și Securitatea Windows sunt blocate.
- Modul HUD: un ecran întreg pentru al doilea monitor (din meniul de lângă ceas sau butonul din antet), cu sfera și starea, ceasul, agenții, lucrările în curs (tura de noapte, rulările Claude Code, exporturile urmărite), notificările, starea planului și vremea. Ține minte monitorul pe care l-ai pus.
- Paleta de comenzi: Ctrl+Space, de oriunde din Windows, deschide un câmp mic deasupra tuturor ferestrelor; scrii sau ții apăsat Space ca să vorbești, răspunsul scurt și cererile de acord apar pe loc, Esc o închide. Tasta se schimbă din Setări › General.
- „Ce e pe ecran” (Ctrl+Shift+Space sau butonul cu ochi): Jarvis se uită la ecran și îți răspunde, fără să apese sau să scrie nimic; fiind o singură privire, merge pe un model mediu, nu pe cel pentru lucrul pas cu pas. Nu se uită deloc cât e la vedere o fereastră din lista de aplicații blocate.
- Aplicația de telefon (Android, versiunea 1.2.0, în `android\`): același chat, plus cererile de acord ca notificări cu „Da” și „Nu”, chiar și cu ecranul blocat (ajung și pe ceasul legat de telefon). Widgetul de pe ecranul principal are butonul „Vorbește”, ultimul răspuns, lucrările în curs și cererile de acord. La cerere, Jarvis de pe PC poate face pași pe telefon, fiecare cu acordul tău.
- Telefonul vorbește cu PC-ul printr-un releu pe hostingul tău, criptat de la un capăt la altul: releul nu vede nimic.
- Merge și fără internet, dacă ai [Ollama](https://ollama.com) cu un model pe calculator: pe „Automat” trece singur pe modelul local când internetul pică și înapoi când revine; ce are nevoie de internet rămâne păstrat și rulează la întoarcere. Opțional, voce locală (recunoaștere și vorbire) prin două servere de pe calculator, cu adresele trecute în Setări.
- Când abonamentul Claude e plin, trece singur pe creditul API și spune până când; îi poți spune și cu vorba din ce să plătească („folosește creditul”, „treci pe abonament”). Sub fiecare răspuns vezi modelul, portofelul și costul.
- Caută pe internet când are nevoie, și în conversația obișnuită.
- Legătura cu Claude Code (Setări › Memorie): Jarvis apare ca unealtă în Claude Code, o conversație nouă pornește cu contextul proiectului (ce ai lucrat, ce a rămas deschis), iar la sfârșit rezumatul ajunge înapoi în memoria lui Jarvis. Comutatorul scrie și scoate doar intrările lui din setările Claude Code, cu o copie a fișierului dinainte.
- „Fă tu în Claude Code”: îi spui lui Jarvis ce are de făcut (de exemplu „fă tu în Claude Code, pe proiectul Site de prezentare: repară titlul din pagina principală”), iar el scrie brieful (scop, folder, când e gata, limite), pornește Claude Code în folderul proiectului, pe abonament, și îți dă la final rezumatul. Înainte să șteargă, să trimită ceva în afară sau să cheltuiască, îți cere acordul pe un card, pe calculator și pe telefon. Sesiunea rămâne păstrată și o poți continua.
- Rețete: rutine în mai mulți pași, învățate o dată și pornite cu o frază (de exemplu „pregătește livrarea pentru {client}”). Le scrii, i le dictezi sau îi spui „salvează ce ai făcut acum ca rețetă”. Pașii care scriu pe disc cer acordul; nicio rețetă nu trimite, nu postează și nu șterge.
- Cronologia pe proiect: tot ce s-a întâmplat la un proiect, pe o singură linie (ce ai vorbit cu Jarvis, sesiunile Claude Code, tura de noapte, execuțiile, acordurile și costurile), cu filtru și căutare.
- Tura de noapte (ecranul „Noaptea”): seara îți propune ce poate face singur peste noapte (de exemplu „caută trei furnizori de ambalaje și compară prețurile”); alegi ce rămâne, iar dimineața găsești rezultatele într-un folder și în jurnal. Noaptea doar citește, caută și scrie în folderul ei; nu trimite, nu șterge și nu plătește nimic.
- Briefing de dimineață: vremea, ce ai azi în proiecte, ce a făcut noaptea, ce așteaptă acordul tău și, dacă ai Gmail conectat, mailurile care cer răspuns.
- Raportul săptămânal (PC și telefon) spune și ce variante plătite ar merita, cu prețul și motivul, doar ca propunere.
- „Meniu”, în antet: Rețete, Cronologie, Studio, Clienți, Gust, Noaptea și Costuri stau sub un singur buton, ca antetul să rămână aerisit și pe telefon.
- Setări pe toate ecranele: limba (română, engleză), tema (întunecat, luminos), vocea, unde rulează (Automat, Internet, Local), din ce se plătește (Automat, Credit API, Abonament), aplicații blocate, memorie, notificări.
- Inelul sferei arată starea (ascultă, gândește, vorbește, așteaptă acordul, eroare, fără internet), cu sunete scurte la trezire, la final, la acord și la eroare.
- Panou de costuri: pe zi, pe agent, pe model, pe portofel și pe proiect, cu estimarea lunii. Bugete lunare pe proiect și pe client: creditul API numărat de Jarvis plus costurile din afară pe care le treci tu (credite de generare, o placă video închiriată), cu avertizare când te apropii de buget.
- Clienți: evidența clienților, cu proiecte, oferte, rundele de revizie folosite și rămase, facturi cu scadența lor, mementouri și ciorne de mesaj gata de copiat (de exemplu o reamintire de plată pentru „Studio Exemplu”). Îi poți aduce dintr-un tabel .csv sau markdown. Jarvis nu trimite nimic și nu deschide contractele: ține minte doar unde e fișierul.
- Gust: regulile învățate despre cum îți place să arate lucrul tău (video, foto, general), fiecare cu cât de sigură e: spusă de tine, repetată sau văzută o singură dată. Ajung la agenții de montaj și de fotografie. Poți lega un fișier al tău de reguli; Jarvis doar îl citește și scrie în el numai ce aprobi.
- „Nu deranja”: pornit de mână, după un program zilnic sau cât ține o filmare din calendar (adresa iCal sau un fișier .ics); fără sunete, notificări și voce, în afară de acordurile urgente.
- Copie de siguranță: memoria, setările, istoricul și proiectele într-un zip criptat cu parola ta (AES-256, se deschide și cu 7-Zip); copie automată săptămânală într-un folder ales; restaurare pe alt calculator din primul pas al configurării. Cheile API intră doar dacă bifezi.
- Fișiere în chat: tragi un clip, o poză, un PDF sau orice fișier peste pagină (ori îl lipești, ori îl alegi cu agrafa). Jarvis primește calea și datele lui; pozele și PDF-urile mici le vede direct. De pe telefon ajung criptat pe calculator, cel mult 8 MB fiecare.
- Studio (din „Meniu”, pe calculator și pe telefon), patru file:
  - Randări: urmărește dosarele de export alese și spune când un export e gata (mărime, durată), a rămas pe loc sau a eșuat. Doar citește: nu deschide proiecte, nu mută și nu șterge nimic.
  - Previzualizări: o copie mică H.264 (720p, cu ffmpeg) a unui clip sau a ultimului export, văzută pe telefon; „Aprob” sau observații scrise ori dictate, fiecare cu timecodul clipului, ținute într-un fișier `<nume> - observatii.md` lângă clip sau lângă proiect. Opțional și oprit din start: un link direct în rețeaua de acasă, pe care îl știe doar telefonul tău; pe o rețea fără adrese private (10.x, 172.16–31.x, 192.168.x) rămâne oprit până îți dai un al doilea acord, cu avertizarea în față.
  - Spațiu: liberul de pe fiecare disc, praguri de avertizare, „ajunge pentru ~N ore de filmare 4K” și o listă cu dosarele mari și vechi care s-ar putea muta. Jarvis nu șterge și nu mută nimic.
  - Filmare: pentru filmările din calendar, seara dinainte amintește de baterii și carduri, iar dimineața dă vremea de la locul filmării și lista de echipament (o schimbi cum vrei).

## Instalare rapidă (din sursă)

Ai nevoie de Windows 10 sau 11, [Node.js](https://nodejs.org) 20 sau mai nou și [Inno Setup 6](https://jrsoftware.org/isdl.php) (pentru installer).

```powershell
git clone https://github.com/Radu17r/jarvis.git
cd jarvis
copy construire\local.exemplu.json construire\local.json
```

1. În `construire\local.json` scrie adresa la care vei pune releul pentru telefon (de exemplu `https://jarvis.domeniul-tau.ro`) și, la `interzis`, cuvinte care nu au voie să ajungă în pachet (numele tău, telefonul): construirea se oprește dacă le găsește.
2. Construiește: `node construire\construieste.mjs`. Rezultă `gata\Jarvis-Setup.exe` și `gata\jarvis-hosting.zip`.
3. Instalează `Jarvis-Setup.exe`. Windows poate spune că aplicația e necunoscută: „More info”, apoi „Run anyway”.
4. La prima pornire, pașii de configurare te întreabă cu ce lucrează Jarvis:
   - **ChatGPT**: intri în contul tău ChatGPT din fereastra care se deschide;
   - **Claude**: lipești o cheie API de la [console.anthropic.com](https://console.anthropic.com).
5. Pentru telefon (opțional): dezarhivează `jarvis-hosting.zip` pe hostingul tău, la adresa din pasul 1 (are nevoie de PHP). În Jarvis, la Setări › Dispozitive › „Adaugă un telefon”, scanezi codul QR cu telefonul și apeși „Instalează”.

Fără `local.json`, totul merge pe calculator; lipsește doar legătura cu telefonul.

## Teste

```powershell
cd aplicatie
node test\test-sesiune.mjs
node test\test-releu.mjs
node test\test-plata.mjs
node test\test-pc.mjs
node test\test-i18n.mjs
node test\test-contrast.mjs
node test\test-unire.mjs
```

Celelalte teste sunt tot în `aplicatie\test\`. Nu costă nimic: folosesc un model fals.

## Structura

| Folder | Ce e |
|---|---|
| `aplicatie\` | serverul local (Node), creierul și routerul de modele, uneltele, pagina web (`web\`), releul PHP (`releu\`), testele |
| `construire\` | scriptul care face installerul și arhiva pentru hosting |
| `android\` | aplicația de telefon (Kotlin); se construiește cu `android\unelte\gradle.sh assembleRelease`, pașii sunt în `android\INSTALARE.md` |

## Licențe

Codul: MIT (vezi `LICENSE`). Modelele pentru „Hey Jarvis” din `aplicatie\web\trezire\` sunt de la [openWakeWord](https://github.com/dscripka/openWakeWord) și au licența CC BY-NC-SA 4.0: doar uz necomercial. onnxruntime-web: MIT.

# Jarvis

Asistent personal pentru Windows, cu voce, scris și telefon. Vorbești cu un singur Jarvis, iar el dă lucrul unor agenți pe domenii: Windows, documente, Gmail, site-uri, vreme, cumpărături și altele. Alege singur cel mai ieftin model care răspunde la fel de bine.

*Personal assistant for Windows with voice, text and a phone app. UI in Romanian and English. Works with ChatGPT (your own account) or a Claude API key.*

## Funcționalități

Lista completă a ce face Jarvis e în [FUNCTII.md](FUNCTII.md), cu starea de test a fiecărei funcții:
- **La vedere**: conversația, vocea, calendarul și mementourile, vremea, mailul, controlul calculatorului, clienții și costurile, echipa de agenți.
- **În fundal**: tura de noapte, mementourile, copiile de siguranță, alegerea modelului, gărzile de siguranță, legătura criptată cu telefonul, ce învață Jarvis.
- **Pe telefon**: pagina web și aplicația Android.

## Ce face

- Un singur chat pe PC, pe telefon și în browser. Conversația și memoria stau pe calculatorul tău și sunt aceleași peste tot.
- Voce în română: spui „Hey Jarvis” și cererea ta. Poți și să dictezi sau să scrii.
- Vocile lui Jarvis: voci naturale gratuite, online și offline, alese pe limbă (română, engleză) din Setări › Voce. Îl poți întrerupe când vorbește: începi să vorbești sau îi spui pe nume, iar el tace și te ascultă.
- Învață cum vorbești: ține minte cuvintele pe care recunoașterea le stâlcește (de exemplu „blendar” → „Blender”), numele pe care le folosești des și cât de lungi îți sunt pauzele. O corectură poate avea un context, ca un cuvânt obișnuit să fie înlocuit doar unde are sens. Totul se vede și se șterge din Setări › Voce și nu pleacă de pe calculator.
- Agenți organizați în Echipa: vezi ce face fiecare, cât a costat azi, îi poți opri sau angaja alții din catalog.
- Îți cere acordul înainte de orice modificare, dacă nu alegi modul „Autonom”. Pe „Autonom” trec fără card doar citirile, scrisul în folderul de lucru și comenzile care doar citesc; trimiterile (și cele din Chrome, din calendar sau din terminal), ștergerile, generările plătite, comenzile care rulează programe și uneltele necunoscute cer acord mereu. Pe calculator, terminalele, fereastra Run și tasta Windows cer acord la fiecare pas. Fișierele cu chei și parole nu se citesc deloc. Hotărârea se ia după felul acțiunii, nu după nume, dar rămâne o listă de reguli: verifică ce aprobi.
- Lucrează pe ecranul calculatorului, la cerere: vede ferestrele, apasă și scrie în ele, iar tu vezi pe ecran ce face. Pune pauză doar când pui mâna pe mouse sau scrii chiar în fereastra în care lucrează el (în altă fereastră îți vezi de treabă); ce scrie verifică literă cu literă; Esc sau Ctrl+Alt+Esc îl oprește pe loc. Băncile, parolele și Securitatea Windows sunt blocate, recunoscute și după fișierul programului (un manager de parole redenumit) și după pagina deschisă în browser (adresa unei bănci, câmpuri de card sau coduri unice).
- Modul HUD: un ecran întreg pentru al doilea monitor (din meniul de lângă ceas sau butonul din antet), cu sfera și starea, ceasul, agenții, lucrările în curs (tura de noapte, rulările Claude Code, exporturile urmărite), notificările, starea planului și vremea. Ține minte monitorul pe care l-ai pus.
- Paleta de comenzi: Ctrl+Space, de oriunde din Windows, deschide un câmp mic deasupra tuturor ferestrelor; scrii sau ții apăsat Space ca să vorbești, răspunsul scurt și cererile de acord apar pe loc, Esc o închide. Tasta se schimbă din Setări › General.
- „Ce e pe ecran” (Ctrl+Shift+Space sau butonul cu ochi): Jarvis se uită la ecran și îți răspunde, fără să apese sau să scrie nimic; fiind o singură privire, merge pe un model mediu, nu pe cel pentru lucrul pas cu pas. Nu se uită deloc cât e la vedere o fereastră din lista de aplicații blocate.
- Aplicația de telefon (Android, versiunea 1.7.0, în `android\`): același chat, plus cererile de acord ca notificări cu „Da” și „Nu”, chiar și cu ecranul blocat (ajung și pe ceasul legat de telefon). Widgetul de pe ecranul principal are butonul „Vorbește”, ultimul răspuns, lucrările în curs și cererile de acord. La cerere, Jarvis de pe PC poate face pași pe telefon, fiecare cu acordul tău.
- Telefonul vorbește cu PC-ul printr-un releu pe hostingul tău, criptat de la un capăt la altul: releul nu vede nimic.
- Merge și fără internet, dacă ai [Ollama](https://ollama.com) cu un model pe calculator: pe „Automat” trece singur pe modelul local când internetul pică și înapoi când revine; ce are nevoie de internet rămâne păstrat și rulează la întoarcere. Opțional, voce locală (recunoaștere și vorbire) prin două servere de pe calculator, cu adresele trecute în Setări.
- (Configurația autorului) Când abonamentul Claude e plin, trece singur pe creditul API și spune până când; îi poți spune și cu vorba din ce să plătească („folosește creditul”, „treci pe abonament”). Sub fiecare răspuns vezi modelul, portofelul și costul.
- Caută pe internet când are nevoie, și în conversația obișnuită.
- Legătura cu Claude Code (Setări › Memorie): Jarvis apare ca unealtă în Claude Code, o conversație nouă pornește cu contextul proiectului (ce ai lucrat, ce a rămas deschis), iar la sfârșit rezumatul ajunge înapoi în memoria lui Jarvis. Comutatorul scrie și scoate doar intrările lui din setările Claude Code, cu o copie a fișierului dinainte.
- „Fă tu în Claude Code”: îi spui lui Jarvis ce are de făcut (de exemplu „fă tu în Claude Code, pe proiectul Site de prezentare: repară titlul din pagina principală”), iar el scrie brieful (scop, folder, când e gata, limite), pornește Claude Code în folderul proiectului, pe abonament, și îți dă la final rezumatul. Înainte să șteargă, să trimită ceva în afară sau să cheltuiască, îți cere acordul pe un card, pe calculator și pe telefon. Sesiunea rămâne păstrată și o poți continua.
- Rețete: rutine în mai mulți pași, învățate o dată și pornite cu o frază (de exemplu „pregătește livrarea pentru {client}”). Le scrii, i le dictezi sau îi spui „salvează ce ai făcut acum ca rețetă”. Pașii care scriu pe disc cer acordul; nicio rețetă nu trimite, nu postează și nu șterge.
- Cronologia pe proiect: tot ce s-a întâmplat la un proiect, pe o singură linie (ce ai vorbit cu Jarvis, sesiunile Claude Code, tura de noapte, execuțiile, acordurile și costurile), cu filtru și căutare.
- Tura de noapte (ecranul „Noaptea”): seara îți propune ce poate face singur peste noapte (de exemplu „caută trei furnizori de ambalaje și compară prețurile”); alegi ce rămâne, iar dimineața găsești rezultatele într-un folder și în jurnal. Noaptea doar citește, caută și scrie în folderul ei; nu trimite, nu șterge și nu plătește nimic.
- Briefing de dimineață: vremea, ce ai azi în proiecte, ce a făcut noaptea, ce așteaptă acordul tău și, dacă ai Gmail conectat, mailurile care cer răspuns.
- Raportul săptămânal (PC și telefon) spune și ce variante plătite ar merita, cu prețul și motivul, doar ca propunere.
- „Meniu”, în antet: Rețete, Cronologie, Studio, Teren, Atelier, Clienți, Gust, Noaptea și Costuri stau sub un singur buton, ca antetul să rămână aerisit și pe telefon.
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
- Teren (din „Meniu”, pe calculator și pe telefon), șase file:
  - Card: când bagi un card, Jarvis întreabă dacă îl copiază în destinația aleasă; copiază fiecare fișier într-un dosar nou, îl verifică după suma SHA-256 și spune „copiat sigur” sau ce probleme a găsit (raportul rămâne în copie). De pe card doar citește: nu formatează și nu șterge nimic. Tot aici: sănătatea discurilor (SMART, prin Windows) și planul pentru a doua copie a discurilor care nu au una (doar propunere)
  - Note: notele spuse sau scrise în timpul filmării, puse apoi lângă clipul filmat atunci (după ora camerei, cu diferența de ceas), într-o listă Markdown și CSV în folderul Jarvis
  - Ore: cronometru pe proiect, ore trecute de mână și o estimare din aplicațiile de lucru; împărțite la ofertă dau cât câștigi de fapt pe oră (apare și în Clienți și în briefing)
  - Vreme: ferestrele de vânt pentru locurile tale și condițiile pentru cadrele dorite (ceață, lac oglindă, apus cu nori…), anunțate seara, peste calendar; jurnalul de ieșiri (pescuit, vânt) cu vremea atașată singură și tiparele tale după destule ieșiri. Prognoza: Open-Meteo, gratuită doar pentru uz necomercial
  - Cască: modul pentru mașină sau căști, pe telefon: răspunsuri scurte, anunțurile importante citite singure, „da” sau „nu” cu vocea (trimiterile, ștergerile și plățile rămân pe ecran); în aplicația Android poate porni singur la conectarea căștilor
  - Telecomandă: telefonul pornește, oprește, mută și marchează previzualizarea deschisă în Studio pe calculator (nu Premiere); observațiile intră cu timecodul

## Ce e nou în 2.1

- **Patru locuri:** Acasă (conversația), Echipa (agenții, pe nivele, și catalogul „Angajează un agent”), Activitate (ce așteaptă răspunsul tău, ce e programat, costul lunii, „Oprește”) și Setări. Setările fiecărui agent stau în pagina lui.
- **Căutare** cu Ctrl+K („schimb vocea”, „pun un memento”) și un tur scurt la prima pornire.
- **Aplicație generală:** funcțiile pentru un anumit hobby sau o anumită meserie sunt agenți pe care îi angajezi doar dacă vrei; Jarvis îți propune agenți din ce îi ceri.
- **Vorbire:** lista ta de cuvinte (Setări › Voce › „Cuvintele tale”) ajunge la recunoașterea vorbirii pe PC și pe telefon; numele auzite greșit se corectează cu Claude (se poate opri).
- **Siguranță:** modul Autonom pornește doar la o comandă clară, garda pentru chei și parole e mai strictă, fișierele stricate se păstrează deoparte, copia de siguranță cuprinde toate datele, codul de legare a telefonului e mai greu de ghicit.
- **Telefon (Android 1.7.0):** SMS-urile și apelurile cerute de pe PC pleacă, aplicațiile se deschid și după numele în română pe un telefon în engleză, iar dacă Android oprește accesul la ecran după o actualizare primești o notificare.
- **Costul** apare și în lei (aproximativ, cu un curs pe care îl poți schimba).

## Adăugat în 2.0

- **Triere foto** (Atelier › Triere foto, pe calculator): alegi un dosar cu poze (JPEG, PNG, TIFF, HEIC și RAW-uri, citite prin previzualizarea lor). Jarvis măsoară local claritatea, expunerea, dublurile și seriile (după amprenta imaginii și ora din EXIF) și, dacă e pe calculator Python cu OpenCV, ochii închiși. Propune ce rămâne; tu hotărăști cu „Păstrez” și „Resping”. Notele pentru Lightroom (stele și eticheta verde, sau „respinsă” și eticheta roșie) se scriu în fișiere .xmp noi lângă RAW-uri, sau în dosarul Jarvis, după ce vezi lista. Pozele doar se citesc: nu se mută, nu se șterg și nu se schimbă; un .xmp existent nu se suprascrie.
- **Analiza materialului peste noapte** (Noaptea › „Analizează un dosar de material”, sau „la noapte analizează clipurile din …”): o lucrare de noapte care rulează pe calculator, fără model și fără tokeni. Pentru fiecare clip: cadrele cu timecode (de la timecode-ul clipului, dacă îl are), bucățile bune de folosit și cele tremurate sau neclare; clipurile cu sunet intră în coada de transcriere din Atelier. Raportul (Markdown și JSON) se scrie în dosarul turei, niciodată lângă clipuri; clipurile doar se citesc. Rulează și fără abonament, dar tot doar la priză și cât nu ești la calculator.
- **„Gata pe azi”.** Seara spui „gata pe azi” (sau „gata pe azi cu <proiect>; mâine: …”): Jarvis notează ce s-a făcut azi și întreabă un singur lucru, ce rămâne pentru mâine. Nota intră în cronologia proiectului, iar dimineața „Unde am rămas” o pune pe primul loc. Fără model.
- **„Nu mă interesează” sub anunțuri.** Anunțurile nechemate (nu cele urgente) au un buton de respins; după trei respingeri ale aceluiași fel, Jarvis întreabă o singură dată dacă să renunțe la el. Le pornești înapoi din foaia Promisiuni și ciorne.

## Ce e nou în 2.0.0

- Securitate: controlul PC-ului refuză și după numele programului și adresa din browser (bănci, plăți, parole); rezumatele și titlurile din calendar intră ca text din afară; pe telefon, cheile legăturii stau în Android Keystore (Android 1.5.0 și mai nou).
- Atelier › Triere foto: claritate, expunere, dubluri și serii, Păstrez/Resping, note .xmp noi lângă poze; pozele doar citite.
- Noaptea: analiza materialului (cadre cu timecode, bucăți bune/tremurate/neclare, transcriere), raport în dosarul turei, nimic lângă clipuri.
- „Gata pe azi”, „Nu mă interesează” sub anunțurile nechemate.

## Ce e nou în 1.9.0: viteză

- Sfârșitul frazei e recunoscut după sens; o frază încheiată pleacă mai devreme și se retrage dacă mai vorbești.
- Mai multe răspunsuri fără model: calcule, versiunea, cât ai cheltuit, ce model a răspuns, „repetă”.
- Calea rapidă din creditul API: Haiku răspunde direct sau trimite mai sus, fără judecător separat (întrebările neclare: de la ~3 s la ~1 s).
- Gândirea oprită pe Haiku la nivelul 1; vremea adusă dinainte; fraze de așteptare rostite cu vocea aleasă.
- Releul trimite mai repede (urcă din nou `releu/api.php` pe hosting).
- Mod rapid Opus pentru voce, din credit, oprit implicit (de 2 ori mai scump).

## Ce e nou în 1.8.0

Șapte ramuri unite: securitate, legal, viteză, reparații, Însoțitorul, Teren și Atelier. Aplicația Android e 1.4.0.

- **Securitate.** Serverul de pe calculator răspunde doar cui are cheia lui (ținută în datele lui Jarvis): pagina se deschide din pictogramă sau prin adresa `/intra`, care pune cheia într-un cookie; altă pagină din browser sau alt program nu mai poate da comenzi. Acordul merge pe clase de acțiuni: și pe „Autonom”, trimiterile, ștergerile, plățile, comenzile care rulează programe și uneltele necunoscute cer card. Terminalele, fereastra Run și tasta Windows cer card de fiecare dată.
- **Telefonul se leagă cu un cod de 6 cifre.** După ce scanezi codul QR, telefonul și calculatorul arată același cod (de forma `123 456`); legătura pornește abia după ce îl confirmi pe calculator, în Setări › Dispozitive.
- **Pachetul tău și pachetul pentru alții.** `node construire\construieste.mjs --al-meu` face installerul pentru calculatorul tău: are invitația releului tău, deci nu îl da nimănui. Fără `--al-meu` iese pachetul pentru alții, fără invitație. Pe calculatorul tău construiești și instalezi mereu cu `--al-meu`.
- **Confidențialitate și licențe.** Acorduri la prima folosire (ce pleacă de pe calculator, microfon, lucrul pe ecran, notificări), cu data și „Retrage”. Setări › Confidențialitate arată ce pleacă și unde, are „Exportă tot” și „Șterge tot” (în Coșul de reciclare), „Date de clienți doar pe API”, doar voci offline și vremea de la MET Norway. Sub fiecare răspuns scrie „Asistent AI”. Setări › Despre are lista de licențe.
- **Mai rapid.** Promptul stabil se ține în cache, judecata rutei merge direct la API când plătești din credit, vocea pornește de la prima frază, cererile mici primesc doar uneltele de care au nevoie, iar procesul modelului e pornit dinainte.
- **Însoțitorul.** Butoanele de caracter (vorbăreț, umor, sinceritate, inițiativă) în Setări › General; anunțurile nechemate așteaptă o pauză; „Unde am rămas?”; promisiunile din conversație devin mementouri, cu acord; costul și durata spuse înaintea lucrărilor mari; „Jarvis, analiză”; „Am pregătit deja” după un export. Textul venit din afară (pagini web, mailuri, fișiere primite, ecranul) e tratat ca informație, nu ca instrucțiuni.
- **Teren** (în „Meniu”): Card, Note, Ore, Vreme, Cască, Telecomandă; vezi lista de mai sus. În modul cască, cu vocea aprobi doar ce e fără risc; restul rămâne pe ecran.
- **Atelier** (în „Meniu”), șase file:
  - Markere: observațiile cu timecode din Studio › Previzualizări devin un XML și un CSV de importat în Premiere; proiectul tău nu e deschis și nu e salvat.
  - Transcriere: subtitrări .srt și .vtt și text, făcute pe calculator de recunoașterea locală; coadă, și peste noapte.
  - Generări: fișierele descărcate din unelte de generare, cu promptul, proiectul și costul, trecute în bugetul proiectului.
  - Programări: „în fiecare luni la 9 …”, „când termină exportul …”, „când apare un fișier nou în … ”, „când primesc mail de la …”. Rulează fără „Autonom”: tot ce schimbă ceva cere acordul tău.
  - Dictare: ții apăsată o tastă (Ctrl+Alt+D) și textul spus apare în fereastra din față; Ctrl+Alt+R rescrie textul selectat (mai scurt, mai politicos, în engleză…). Cere acordurile pentru microfon și pentru lucrul pe ecran și nu merge în ferestrele blocate (bănci, parole).
  - Date ascunse: IBAN-uri, carduri, CNP-uri, telefoane și mailuri pleacă la model ca semne (`[IBAN_1]`), iar în răspuns vezi valorile adevărate.

## Instalare rapidă (din sursă)

Ai nevoie de Windows 10 sau 11, [Node.js](https://nodejs.org) 20 sau mai nou și [Inno Setup 6](https://jrsoftware.org/isdl.php) (pentru installer).

```powershell
git clone https://github.com/Radu17r/jarvis.git
cd jarvis
copy construire\local.exemplu.json construire\local.json
```

1. În `construire\local.json` scrie adresa la care vei pune releul pentru telefon (de exemplu `https://jarvis.domeniul-tau.ro`) și, la `interzis`, cuvinte care nu au voie să ajungă în pachet (numele tău, telefonul): construirea se oprește dacă le găsește.
2. Construiește: `node construire\construieste.mjs --al-meu` (pentru calculatorul tău; fără `--al-meu` iese pachetul pentru alții, fără invitația releului tău). Rezultă `gata\Jarvis-Setup.exe` și `gata\jarvis-hosting.zip`.
3. Instalează `Jarvis-Setup.exe`. Windows poate spune că aplicația e necunoscută: „More info”, apoi „Run anyway”.
4. La prima pornire, pașii de configurare te întreabă cu ce lucrează Jarvis:
   - **ChatGPT**: intri în contul tău ChatGPT din fereastra care se deschide;
   - **Claude**: lipești o cheie API de la [console.anthropic.com](https://console.anthropic.com). Pentru cine instalează Jarvis, Claude merge doar cu cheie API: legarea unui abonament Claude (Pro, Max) nu se oferă, fiindcă regulile Anthropic nu permit ca o aplicație a altcuiva să folosească abonamentul de consumator. Comutarea abonament ↔ credit API de mai sus e doar pentru configurația proprie a autorului.
5. Pentru telefon (opțional): dezarhivează `jarvis-hosting.zip` pe hostingul tău, la adresa din pasul 1 (are nevoie de PHP). În Jarvis, la Setări › Cont și dispozitive › „Adaugă un telefon”, scanezi codul QR cu telefonul, apeși „Instalează” și confirmi pe calculator codul de 6 cifre pe care îl arată telefonul.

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
node test\test-integrare.mjs
```

Celelalte teste sunt tot în `aplicatie\test\`. Nu costă nimic: folosesc un model fals.

## Structura

| Folder | Ce e |
|---|---|
| `aplicatie\` | serverul local (Node), creierul și routerul de modele, uneltele, pagina web (`web\`), releul PHP (`releu\`), testele |
| `construire\` | scriptul care face installerul și arhiva pentru hosting |
| `android\` | aplicația de telefon (Kotlin); se construiește cu `android\unelte\gradle.sh assembleRelease`, pașii sunt în `android\INSTALARE.md` |

## Confidențialitate

Ce date pleacă de pe calculator, unde și cât se păstrează: [CONFIDENTIALITATE.md](CONFIDENTIALITATE.md) și, în aplicație, Setări › Confidențialitate (cu „Exportă tot” și „Șterge tot”). Răspunsurile lui Jarvis sunt scrise de un asistent AI și pot greși; fișierele pe care le scrie el o spun în primul rând. Problemele de securitate se raportează ca în [SECURITY.md](SECURITY.md).

## Licențe

- Codul lui Jarvis: MIT (vezi `LICENSE`). **MIT acoperă doar codul**, nu și modelele din `aplicatie\web\trezire\`.
- Modelele pentru „Hey Jarvis” din `aplicatie\web\trezire\` sunt de la [openWakeWord](https://github.com/dscripka/openWakeWord) și au licența CC BY-NC-SA 4.0: doar uz necomercial (detalii în `aplicatie\web\trezire\LICENTA.md`). Înlocuitorul plănuit pentru uz comercial: un model antrenat cu [livekit-wakeword](https://github.com/livekit/livekit-wakeword) (Apache 2.0).
- Vremea vine implicit de la [Open-Meteo](https://open-meteo.com) (date CC BY 4.0); planul gratuit e doar pentru uz necomercial. Alternativa din Setări › Confidențialitate: [MET Norway](https://api.met.no) (CC BY 4.0, folosire comercială permisă).
- Vocile Microsoft online (prin edge-tts) folosesc un serviciu neoficial, fără acordul Microsoft pentru alte aplicații; „Doar voci offline” le oprește.
- Vocea offline engleză „Alan” (Piper, en_GB-alan) are date de antrenare doar pentru uz necomercial; „Kokoro în loc de Alan” o înlocuiește.
- onnxruntime-web: MIT. Lista completă, cu ce permite fiecare: [LICENTE-TERTI.md](LICENTE-TERTI.md) (aceeași listă e în installer și în Setări › Despre).

Textele de mai sus sunt informare, nu consultanță juridică.

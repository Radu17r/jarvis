# Ce face Jarvis: lista completă

Versiunea 2.1.0 pe calculator, 1.7.0 pe Android. Lista se actualizează la fiecare versiune nouă.

Jarvis e un asistent pe care îl folosești cu vocea sau scriind. Stă pe calculatorul tău cu Windows, iar de pe telefon ajungi la el printr-o pagină web sau prin aplicația Android. Vorbești cu un singur Jarvis. El împarte lucrul unor agenți, fiecare bun la un singur lucru, și alege singur cel mai ieftin model de inteligență artificială care răspunde la fel de bine.

Aplicația are patru locuri, aceleași pe calculator și pe telefon:

- **Acasă**: globul care arată ce face Jarvis, conversația și „Ce urmează”.
- **Echipa**: agenții tăi, pe grupuri, cu ce face fiecare. De aici angajezi alții din catalog.
- **Activitate**: ce așteaptă răspunsul tău, ce e programat, ce s-a lucrat, cât a costat și butonul „Oprește tot ce lucrează”.
- **Setări**: limba, aspectul, vocea, telefonul, conturile, confidențialitatea, notificările.

Fiecare funcție are o stare de test. Ce înseamnă stările găsești în [legenda de la sfârșit](#legenda). Numele de fișiere scurte (de exemplu `test-teren`) sunt testele din `aplicatie\test\`. Cele care încep cu `qa/` sunt în `aplicatie\test\qa\`.

---

## La vedere: ce vezi și ce folosești

### Conversația

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| O singură conversație peste tot | Același chat pe calculator, pe telefon și în browser. Începi o întrebare pe calculator și o continui pe telefon. Conversația și memoria stau pe calculatorul tău. | testat automat · `test-sesiune` |
| Scris | Scrii în câmpul de jos, ca în orice chat. | testat automat · `fum-ui`, `qa/ui/test-ux` |
| Fișiere în chat | Tragi peste pagină o poză, un PDF sau orice alt fișier, îl lipești sau îl alegi cu agrafa. Jarvis îl primește și vede direct pozele și PDF-urile mici. De pe telefon fiecare fișier ajunge criptat, cel mult 8 MB. | testat automat · `test-mici` |
| Răspunsuri pe loc, fără cost | Calculele („cât face 17 ori 23?”), versiunea, „cât am cheltuit?”, „ce model a răspuns?” și „repetă” primesc răspuns imediat, fără să plătești nimic. | testat automat · `test-viteza`, `qa/rutare` |
| Căutare pe internet | Când are nevoie, caută pe internet, chiar și în conversația obișnuită. Sub răspuns apare semnul „conținut din afară”. | testat automat · `test-plata`, `test-idei` |
| Ce a stat în spatele unui răspuns | Spui „Jarvis, analiză” și afli ce model a răspuns, de ce a fost ales, ce a costat și ce surse a folosit. | testat automat · `test-idei` |
| Estimare înainte de lucrări mari | La o cerere grea, de exemplu un raport lung, îți spune înainte cât ar costa și cât ar dura. Peste un prag te întreabă dacă merge mai departe. | testat automat · `test-idei`, `qa/unit/test-estimare-promisiuni` |
| Eticheta de sub răspuns | Sub fiecare răspuns scrie ce model a răspuns, din ce s-a plătit, cât a costat, plus „Asistent AI”. | testat automat · `test-plata`, `test-legal` |
| Conversațiile vechi și proiectele | Găsești conversațiile vechi, le cauți și le reiei. Le poți grupa pe proiecte. | testat automat · `test-conversatii` |
| Căutarea din aplicație | Ctrl+K sau butonul „Caută” te duce direct la ce cauți, de exemplu „vocea”, „cât am cheltuit” sau „legarea telefonului”. | testat automat · `test-echipa` |
| Turul de început | La prima pornire, un tur scurt îți arată cele patru locuri. | testat automat · `qa/ui/test-ux` |
| „Ce urmează” pe Acasă | Cel mult trei lucruri pentru azi. Când lista e goală, primești câteva exemple de ce poți cere. | testat automat · `qa/ui/test-ux` |

### Vocea

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| „Hey Jarvis” | Spui „Hey Jarvis” și apoi ce vrei, fără să atingi nimic. | testat automat · `test-trezire` (pe înregistrări de probă) |
| Vorbești cu el | Spui cererea, iar Jarvis își dă seama singur când ai terminat fraza. Dacă mai continui după o pauză scurtă, nu te taie. | testat automat · `test-viteza` (doar logica; recunoașterea vorbirii reale nu e testată) |
| Vocile lui Jarvis | Voci naturale gratuite, cu internet sau fără, alese separat pentru română și engleză. | testat automat · `test-voce`, `test-optim` |
| Îl întrerupi | Începi să vorbești sau îi spui pe nume, iar el tace și te ascultă. | testat automat · `test-voce` (doar logica; cum se simte la vorbire reală nu e testat) |
| Învață cum vorbești | Ține minte cuvintele pe care recunoașterea le aude greșit și numele pe care le spui des, ca să le scrie corect data viitoare. Tot ce a învățat vezi și ștergi în Setări › Voce. | testat automat · `test-vorbire`, `test-corectura` |
| Fraze de așteptare | La o cerere mai grea spune „Mă uit…” până vine răspunsul. | testat automat · `test-viteza` |
| Mod mut | „Mod mut” îl face să lucreze fără să vorbească, doar cu un sunet. „Vorbește din nou” îl readuce. | testat automat · `test-idei`, `qa/unit/test-setari-vorba` |
| Setări schimbate cu vorba | „Treci pe engleză”, „vorbește mai repede”, „tema luminoasă”, „stau în Cluj” (orașul pentru vreme). | testat automat · `qa/unit/test-setari-vorba`, `test-reparatii-qa` |
| Caracterul lui | Reglezi cât de vorbăreț e, umorul, sinceritatea și inițiativa, din glisoare sau cu vorba: „umor la 30%”. | testat automat · `test-idei` |
| Globul și sunetele | Inelul globului arată dacă Jarvis ascultă, gândește, vorbește, așteaptă un „da”, a dat de o eroare sau a rămas fără internet. Sunete scurte la pornire, la final, la cerere de acord și la eroare. | testat automat · `test-mici` |

### Zi cu zi

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Calendar | Programezi orice: o întâlnire cu un client, un drum, o ieșire la pescuit sâmbătă dimineață. Dacă evenimentul are un loc, la timp îți spune și vremea de acolo. | testat automat · `test-echipa`, `test-atelier` |
| Mementouri | „Amintește-mi vineri la 10 să plătesc factura.” Îți amintește la ora potrivită, pe calculator și pe telefon. | testat automat · `test-idei`, `test-reparatii-qa` |
| Promisiuni prinse din conversație | Scrii „îi trimit mâine oferta”, iar Jarvis îți propune un memento. Se ține minte doar după ce spui „Da”. | testat automat · `test-idei`, `qa/unit/test-estimare-promisiuni` |
| Vreme | „Cum e vremea în weekend?” Primești un răspuns scurt pentru orașul tău sau pentru locul pe care îl spui. | testat automat · `test-teren`, `test-viteza` |
| Locuri | O singură listă cu locurile tale, folosită de vreme, de calendar și de ieșiri. | testat automat · `test-teren` |
| „Unde am rămas?” | Îți spune pe scurt ce ai lucrat ultima oară, în general sau la un anumit proiect. | testat automat · `test-idei` |
| „Gata pe azi” | Seara spui „gata pe azi; mâine: …”. Jarvis notează ce s-a făcut, iar a doua zi „Unde am rămas” începe cu asta. | testat automat · `test-idei`, `test-reparatii-qa` |
| Rezumatul de dimineață | Dimineața primești vremea, ce ai azi, ce a lucrat noaptea, ce așteaptă un „da” de la tine și, dacă ai mailul legat, mailurile care cer răspuns. | testat automat · `test-noapte` |
| „Nu deranja” | Fără sunete, notificări și voce. Îl pornești de mână, după un program zilnic sau cât ține un eveniment din calendarul tău. Cererile de acord urgente trec totuși. | testat automat · `test-mici` |
| Mail | Citește, caută și rezumă mailurile, ține socoteala facturilor primite și scrie ciorne de răspuns. Nimic nu pleacă fără acordul tău. Fiecare cont de mail are agentul lui, cu sarcini separate: ce e important, răspunsuri, facturi, abonări. | netestat (pe un cont real o poate verifica doar omul; e testată doar alegerea agentului potrivit, în `test-echipa`) |
| Cercetare | „Caută trei furnizori și compară prețurile.” Poate lucra și peste noapte, ca să găsești rezultatul dimineața. | netestat (calitatea cercetării cere un model real) |
| Cumpărături | Caută un produs și îți dă cel mult trei variante, cu preț, magazin și link. Nu cumpără nimic. | netestat (e testată doar alegerea agentului, în `qa/rutare`) |
| Documente | Scrie și modifică documente Word, PDF sau tabele: o ofertă, o scrisoare, o cerere. Originalul rămâne neatins. | netestat (e testată doar alegerea agentului, în `qa/rutare`) |

### Calculatorul

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Control pe ecran | „Deschide Notepad și scrie o listă.” Jarvis vede ferestrele, apasă și scrie, iar tu vezi pe ecran fiecare pas. Se oprește când pui mâna pe mouse în fereastra lui. Esc îl oprește de tot. | testat automat · `test-pc` |
| Aplicații și setări Windows | Pornește și închide aplicații, se uită la spațiul de pe disc, la rețea și la monitoare. Aplicațiile le închide doar normal, ca să nu pierzi lucru nesalvat. | testat automat · `test-pc` (lucrul pe ecran); netestat pe un calculator real |
| Paleta de comenzi | Ctrl+Space, de oriunde din Windows, deschide un câmp mic deasupra ferestrelor. Scrii sau ții Space apăsat ca să vorbești. | testat automat · `test-interfata` (fără fereastra adevărată) |
| „Ce e pe ecran” | Ctrl+Shift+Space: Jarvis se uită la ecran și îți răspunde, fără să apese nimic. | testat automat · `test-interfata` (fără captura adevărată) |
| Jarvis pe tot ecranul | Un ecran întreg pentru al doilea monitor, cu globul, ceasul, agenții, lucrările în curs, notificările și vremea. | testat automat · `test-interfata` |
| Dictare în orice fereastră | Ții apăsat Ctrl+Alt+D și ce spui apare în fereastra din față. Ctrl+Alt+R rescrie textul selectat: mai scurt, mai politicos, în engleză. | testat automat · `test-atelier` (tastele și microfonul real nu sunt testate) |
| Raportul săptămânii | Cât ai folosit fiecare aplicație, ce aplicații nu mai folosești, ce dosare mari ai și ce instalatoare vechi se pot arunca. Sunt doar propuneri: nu face nimic fără „da”. | testat automat · `test-raport` |

### Lucru și bani

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Clienți | Clienții tăi, cu proiecte, oferte, facturi și scadențe. Jarvis scrie ciorne de mesaj gata de copiat, de exemplu o reamintire de plată. Îi poți aduce dintr-un tabel. | testat automat · `test-clienti` |
| Ore lucrate | Cronometru pe proiect sau ore trecute de mână. Împărțite la ofertă, îți arată cât câștigi de fapt pe oră. | testat automat · `test-teren`, `test-clienti` |
| Costuri | Cât a costat Jarvis pe zi, pe agent, pe proiect și pe lună, în dolari și în lei. | testat automat · `test-mici`, `test-reparatii-qa` |
| Bugete | Un buget lunar pe proiect sau pe client, în care intră și costurile din afară pe care le treci tu. Te avertizează când te apropii de limită. | testat automat · `test-bugete` |
| Din ce plătești | Abonament, credit sau „Automat”. Îi poți spune și cu vorba: „folosește creditul”. | testat automat · `test-plata`, `test-setari` |

### Echipa și agenții

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Echipa pe grupuri | Agenții stau pe grupuri, de exemplu „Zi cu zi”, „Lucru” sau „Cum lucrează Jarvis”. Pentru fiecare vezi ce face, cât a costat azi și dacă lucrează. | testat automat · `test-echipa`, `test-graf`, `qa/ui/test-ux` |
| Angajezi un agent | Catalogul arată ce face fiecare agent, un exemplu, ce folosește și cât costă. Îl angajezi dintr-o apăsare și îl scoți la fel, iar datele lui rămân. | testat automat · `test-echipa` |
| Agenți noi și sub-agenți | Îți faci un agent al tău: un nume, ce face și cuvintele după care îl recunoaște. Poți pune un sub-agent sub altul, de exemplu „Facturi furnizori” sub Mail. | testat automat · `test-echipa` |
| Jarvis îți propune agenți | Dacă vorbești des despre ceva, Jarvis întreabă o dată dacă angajezi agentul potrivit. | testat automat · `test-echipa` |
| Oprești un agent | Oprești un agent sau tot ce lucrează, dintr-un clic. | testat automat · `test-graf`, `qa/ui/test-ux` |
| Rutine | Pași învățați o dată și porniți cu o frază sau din calendar, de exemplu „salvează pozele de azi în dosarul lunii”. Le scrii, i le dictezi sau spui „salvează ce ai făcut acum ca rutină”. | testat automat · `test-flux` |
| Istoria unui proiect | Tot ce s-a întâmplat la un proiect, pe o singură linie: conversații, lucrări, acorduri și costuri. | testat automat · `test-flux` |
| Programări | „În fiecare luni la 9, spune-mi ce facturi am neîncasate”, „când apare un fișier nou în dosarul …”. Tot ce schimbă ceva cere acordul tău. | testat automat · `test-atelier` |
| Lucru de programator (Claude Code) | Pentru cine folosește Claude Code, programul care scrie cod. Spui „fă tu în Claude Code: …”, iar Jarvis pornește lucrul în dosarul proiectului și îți dă rezumatul. Înainte să șteargă sau să trimită ceva te întreabă. | testat automat · `test-flux`, `test-punte` |
| Site-uri | Verifică site-urile tale: erori, linkuri rupte, viteză, certificat. Doar verifică, nu schimbă nimic. Apare doar dacă ai trecut un site. | netestat |

### Agenți pe care îi poți angaja (catalogul din Echipa)

Toți refolosesc aceleași capacități de mai sus (Calendar, Vreme, Locuri), nu fac copii ale lor. Tot din catalog se angajează și Dictarea, descrisă la „Calculatorul”.

| Agent | Ce face, cu exemplu | Testat |
|---|---|---|
| Ieșiri în aer liber | Pentru drumeții, pescuit, bicicletă sau sporturi cu vânt. Pune ieșirile în calendar, ține lista locurilor tale, îți spune când e vremea bună (de exemplu vânt bun sau un lac liniștit) și ține jurnalul ieșirilor. | testat automat · `test-teren`, `test-echipa` |
| Jurnal de ieșiri | „Am fost azi la lac, a mers bine.” Jarvis adaugă singur vremea de atunci, iar după destule ieșiri îți spune în ce condiții merge cel mai bine. | testat automat · `test-teren` |
| Preferințele tale | „Ține minte că prefer răspunsuri scurte.” Ce îți place și cum decizi ajunge la toți agenții, fiecare preferință cu cât de sigur e Jarvis de ea. | testat automat · `test-gust` |
| Tura de noapte | Lucrări lăsate pe noapte, de exemplu „la noapte fă-mi rezumatul mailurilor”. Seara îți propune ce poate face, tu alegi, iar dimineața găsești rezultatele. | testat automat · `test-noapte` |
| Lucru cu fișiere | Subtitrări din înregistrări, făcute pe calculator. Alegerea celor mai bune poze dintr-un dosar (claritate, expunere, dubluri, ochi închiși), cu „Păstrez” și „Resping”. Lista imaginilor făcute cu AI, cu cât a costat fiecare. | testat automat · `test-atelier`, `test-triere` |
| Videoclipuri gata | Îți spune când un video s-a terminat de exportat și ți-l arată pe telefon. Îl aprobi sau lași observații, fiecare la secunda ei din clip. | testat automat · `test-media` |
| Observații pe video | Observațiile lăsate pe un clip devin un fișier pe care îl poți importa în programul de montaj. | testat automat · `test-atelier` |
| Copierea de pe card | Copiază cardul aparatului foto, verifică fiecare fișier și îți spune „copiat sigur” sau ce probleme a găsit. De pe card doar citește. Tot aici vezi sănătatea discurilor. | testat automat · `test-teren` |
| Notițe rapide | „Notează: varianta a treia e cea bună.” Notițe spuse cât lucrezi, cu ora la care le-ai spus, puse apoi lângă fișierul potrivit. | testat automat · `test-teren` |
| Bagaj și spațiu pe disc | „Ce iau mâine cu mine?” Lista de bagaj pentru un drum din calendar și cât loc mai ai pe discuri. Nu șterge și nu mută nimic. | testat automat · `test-media` |
| Telefonul | Notificări, acorduri pe telefon și telefonul ca telecomandă pentru un video deschis pe calculator. | testat automat · `test-telefon`, `test-teren` |
| Modul cu căști | Pe telefon, cu căștile puse: răspunsuri scurte, anunțurile importante citite singure și „da” sau „nu” spus cu vocea, dar doar pentru lucruri fără risc. | testat automat · `test-teren` |

### Siguranță și confidențialitate

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Îți cere acordul | Pe „Mă întreabă”, orice modificare cere un „Da”. Pe „Autonom”, trimiterile, ștergerile, plățile și programele pornite cer „Da” oricum. | testat automat · `test-securitate`, `test-integrare`, `test-reparatii-qa` |
| Aplicații interzise | Băncile, plățile, parolele și securitatea Windows nu se ating, nici pe calculator, nici pe telefon. Jarvis le recunoaște și după programul care rulează, și după pagina deschisă în browser. | testat automat · `test-pc`, `test-telefon`, `qa/unit/test-clase-telefon` |
| Datele sensibile ascunse | IBAN-urile, cardurile, CNP-urile, telefoanele și mailurile pleacă la model ca semne (`[IBAN_1]`), iar tu vezi în răspuns valorile adevărate. | testat automat · `test-atelier`, `test-integrare` |
| Ce pleacă de pe calculator | Setări › Confidențialitate îți arată ce pleacă și unde. Acolo găsești și acordurile date, cu data lor și „Retrage”, plus „Exportă tot” și „Șterge tot”. | testat automat · `test-legal` |
| Datele clienților doar pe credit | La cereri despre clienți, Jarvis poate folosi doar plata pe credit, care are reguli mai stricte pentru date. | testat automat · `test-legal`, `test-reparatii-qa` |
| Copie de siguranță | Memoria, setările, istoricul și proiectele într-o arhivă criptată cu parola ta. O restaurezi pe alt calculator chiar din primul pas al configurării. | testat automat · `test-mici`, `qa/date/test-copie` |
| Limbă și aspect | Română sau engleză, temă întunecată sau luminoasă, mărimea textului. | testat automat · `test-i18n`, `test-setari`, `test-contrast` |
| Fără internet | Cu un model instalat pe calculator, Jarvis trece singur pe el când pică internetul și revine când merge din nou. Ce are nevoie de internet așteaptă la coadă. | testat automat · `test-offline`, `test-setari` |

---

## În fundal: ce rulează singur

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Alegerea modelului | Pentru fiecare cerere alege cel mai ieftin model care răspunde bine. Întrebările simple merg pe un model rapid, iar lucrările grele pe unul mai puternic. | testat automat · `test-optim`, `test-viteza`, `qa/rutare` |
| Alegerea agentului | Fiecare cerere ajunge la agentul cel mai potrivit, până la sub-agentul exact. La egalitate, te întreabă într-o frază. | testat automat · `test-echipa`, `qa/rutare` |
| Trecerea între plăți | Când abonamentul ajunge la limită, trece singur pe credit și îți spune până când. | testat automat · `test-plata` |
| Pregătire pentru viteză | Ține pornit ce trebuie, aduce vremea dinainte și începe să vorbească de la prima frază gata. | testat automat · `test-optim`, `test-viteza` |
| Tura de noapte | Între 1 și 7 dimineața, la priză și doar cât nu ești la calculator: face lucrările alese și scrie rezultatele în dosarul nopții. Noaptea doar citește, caută și scrie acolo: nu trimite, nu șterge, nu plătește. | testat automat · `test-noapte` |
| Propunerile de seară | Seara îți propune cel mult șase lucruri pe care le poate face peste noapte. | testat automat · `test-noapte` |
| Analiza clipurilor peste noapte | Pentru fiecare clip dintr-un dosar: bucățile bune, cele tremurate sau neclare și transcrierea vorbelor. Raportul merge în dosarul nopții, iar clipurile rămân neatinse. Nu folosește modelul și nu costă nimic. | testat automat · `test-material` |
| Memoria din conversațiile vechi | Peste noapte, din conversațiile vechi scoate fișe cu ce s-a hotărât, ca să le poată folosi mai târziu. Doar dacă îi dai voie. | testat automat · `test-memorie` |
| Mementouri și termene | Anunță la timp mementourile, scadențele facturilor și termenele promise. | testat automat · `test-idei`, `test-clienti` |
| Anunțurile așteaptă o pauză | Cât scrii sau vorbești, anunțurile care nu sunt urgente așteaptă și vin strânse când faci o pauză. Sub ele ai „Nu mă interesează”. După trei respingeri de același fel, te întreabă o singură dată dacă le oprește. | testat automat · `test-idei` |
| Programările rulează singure | Ce ai programat („în fiecare luni la 9…”, „când apare un fișier nou…”) pornește la timp. | testat automat · `test-atelier` |
| Urmărirea exporturilor | Urmărește dosarele alese și îți spune când un video e gata, când s-a blocat sau când a eșuat. Apoi îți pregătește lista de livrare și o ciornă de mesaj. | testat automat · `test-media`, `test-idei` |
| Cardul nou | Când bagi un card de memorie, te întreabă dacă îl copiază. | testat automat · `test-teren` (cu un card real, nu) |
| Sănătatea și spațiul discurilor | Te avertizează când un disc se umple sau dă semne că se strică. | testat automat · `test-teren`, `test-media` |
| Vremea pe care o aștepți | Seara îți spune dacă mâine vine vremea pe care o aștepți la locurile tale, de exemplu vânt bun sau ceață. | testat automat · `test-teren` |
| Pregătirea unui drum | Cu o seară înainte de un drum din calendar îți amintește de bagaj. Dimineața îți dă vremea de acolo și lista. | testat automat · `test-media` |
| Orele estimate | Estimează orele lucrate după aplicațiile pe care le-ai folosit. | testat automat · `test-teren` |
| Transcrierile la coadă | Înregistrările lăsate la transcris se fac pe rând, și peste noapte. | testat automat · `test-atelier` |
| Raportul săptămânal | Duminică la 20:00. Dacă e ratat, se face la următoarea pornire. | testat automat · `test-raport` |
| Copia automată | O copie criptată pe săptămână, într-un dosar ales de tine. O copie neterminată nu e luată drept copia săptămânii. | testat automat · `test-mici`, `qa/date/test-copie` |
| Istoricul nu se umflă | Când istoricul conversației devine prea mare, rândurile vechi se mută într-o arhivă. Rămân pe disc și în copii. | testat automat · `test-reparatii-qa`, `qa/performanta/perf-istoric` |
| Fișiere stricate | Un fișier de date stricat sau salvat ciudat nu șterge nimic: Jarvis păstrează o copie și, la setări stricate, revine pe „Mă întreabă”. | testat automat · `test-reparatii-qa`, `qa/date/test-date-module` |
| Învățarea din vorbire | Din ce spui învață cuvintele, numele și cât de lungi îți sunt pauzele. Nimic nu pleacă de pe calculator. | testat automat · `test-vorbire`, `test-corectura` |
| Învață ce îți place | Când spui sau repeți o preferință, o ține minte pentru toți agenții. | testat automat · `test-gust` |
| Garda pentru acțiuni | Fiecare pas e judecat după ce face, nu după nume: citire, scriere, trimitere, ștergere, plată. Ce e riscant cere „Da”. | testat automat · `test-securitate`, `qa/unit/test-clase-telefon` |
| Garda pentru parole și chei | Fișierele cu chei și parole nu se citesc, oricum ar fi cerute. | testat automat · `test-securitate`, `test-reparatii-qa` |
| Textul din afară e doar informație | Ce vine din pagini web, mailuri, fișiere primite sau de pe ecran e tratat ca informație, niciodată ca ordin pentru Jarvis. | testat automat · `test-idei`, `test-integrare` |
| Pagina răspunde doar ție | Serverul de pe calculator ascultă doar pagina deschisă din pictograma lui Jarvis. Alte pagini și alte programe nu-i pot da comenzi. | testat automat · `test-integrare`, `test-reparatii-qa`, `qa/securitate/http` |
| Legătura criptată cu telefonul | Telefonul vorbește cu calculatorul printr-un releu, adică un mic program de pe găzduirea ta care doar transmite mesajele. Totul e criptat de la un capăt la altul, așa că releul nu vede nimic. | testat automat · `test-releu`, `qa/securitate/releu-cripto` |
| Setările ajung peste tot | O schimbare făcută pe un ecran apare pe loc și pe celelalte. | testat automat · `test-setari`, `test-sesiune` |
| Legătura cu Claude Code | Pentru cine folosește Claude Code: o conversație nouă acolo pornește cu ce ai lucrat, iar rezumatul ei ajunge înapoi în memoria lui Jarvis. | testat automat · `test-punte` |
| Pachetul pentru alții e curat | Installerul public nu conține nimic personal al celui care l-a construit. | testat automat · `test-echipa`, `test-reparatii-qa`, `qa/securitate/secrete` |

---

## Pe telefon

### Pagina web (orice telefon)

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Același chat | Aceeași conversație ca pe calculator, cu microfon, scris și meniul jos. | testat automat · `test-releu`, `qa/ui/test-telefon-pagina` |
| Legarea cu un cod | Scanezi codul QR de pe calculator, apoi confirmi pe calculator codul de 6 cifre pe care îl arată telefonul. | testat automat · `test-releu` și pe emulatorul Android (scanarea QR-ului nu e testată) |
| Previzualizări și telecomandă | Vezi și aprobi un video pe telefon. Pornești, oprești și marchezi un video deschis pe calculator. | testat automat · `test-media`, `test-teren` |

### Aplicația Android

| Funcție | Ce face, cu exemplu | Testat |
|---|---|---|
| Instalare, actualizare, ștergere | Se instalează peste versiunea veche și păstrează legătura cu calculatorul. Rezistă la ștergerea datelor, la dezinstalare și la reinstalare. | testat automat · emulator Android |
| Permisiunile explicate | Înainte de fiecare acces cerut, un ecran spune ce citește aplicația și de ce. | testat automat · emulator Android |
| Chat și legare | Același chat, legat de calculator cu codul de 6 cifre. | testat automat · emulator Android |
| Acorduri ca notificări | Cererile de acord apar ca notificare cu „Da” și „Nu”, chiar și când ești în altă aplicație. „Da” merge doar cu telefonul deblocat. | testat automat · emulator Android, `test-raport`, `test-vorbire` |
| Widgetul | Pe ecranul principal: butonul „Vorbește”, ultimul răspuns, lucrările în curs și cererile de acord. | testat automat · emulator Android |
| Controlul telefonului | „Pe telefon deschide aplicația de note.” Jarvis citește ecranul, apasă și scrie în aplicații. Ce trimite, șterge sau plătește cere „Aprob”. Băncile și parolele sunt blocate. | testat automat · emulator Android (aplicații fără risc), `test-telefon`, `qa/unit/test-clase-telefon` |
| Comenzi rapide | Alarmă, cronometru, lanternă, volum, deschiderea unei aplicații spuse pe nume, inclusiv pe nume românești. | testat automat · emulator Android (cronometrul), `test-telefon`, `test-reparatii-qa` |
| Apeluri și SMS | „Sună-l pe …”, „trimite-i un SMS lui …”, de pe telefon sau cerute de pe calculator, de fiecare dată cu acordul tău. | testat automat · `test-telefon`, `test-reparatii-qa` (doar acordul; apelurile și SMS-urile reale nu sunt testate) |
| Orașul pentru vreme | Cu acordul tău, telefonul spune orașul în care ești, ca vremea să fie pentru locul potrivit. | testat automat · `test-telefon` |
| Vorbitul pe telefon | Dictezi pe telefon, cu pauze de ascultare potrivite și cu cuvintele tale învățate. | netestat (recunoașterea vorbirii reale nu merge în emulator) |
| Modul cu căști, pornit singur | Pornește singur când conectezi căștile. | netestat |
| Ceasul | Cererile de acord ajung și pe ceasul legat de telefon, cu aceleași butoane. | netestat |
| Notificările altor aplicații | Citește notificările și răspunde la ele, cu acordul tău. | netestat |
| Mod offline pe telefon | Fără calculator sau fără internet: comenzile de telefon merg pe loc, întrebările simple le răspunde un model din telefon (descărcat doar pe Wi-Fi), iar restul așteaptă la coadă. | netestat |
| Verificarea săptămânală | Ce aplicații folosești și ce se poate curăța, doar ca propuneri, trecute în raportul săptămânii. | testat automat · `test-raport` (partea de pe calculator; partea din telefon nu e testată) |
| Cheile legăturii păstrate în siguranță | Cheile legăturii stau în seiful Android al telefonului. | netestat |
| Aviz când se pierde accesul | Dacă Android oprește accesul la ecran, aplicația îți spune. | netestat |
| Lucru fără să fie oprit | Rămâne pornită în fundal, dacă îi scoți restricțiile de baterie. | netestat |

---

## Legenda

- **testat automat**: există un test care verifică felul în care se comportă funcția. Numele lui e scris lângă. Testele rulează fără model adevărat și fără să coste ceva. Unde scrie „doar logica”, testul verifică deciziile lui Jarvis, nu vocea, ecranul sau telefonul adevărat.
- **testat de utilizator**: e bifată ca încercată de om în `documente\TESTE_2.0.md`, secțiunile 0–4. Acum nu e bifată nicio funcție.
- **netestat**: nu o verifică niciun test, sau o poate judeca doar un om, de exemplu cum sună vocea, un cont de mail adevărat sau un telefon real.

Teste care cer omul: vezi `documente\QA\RAPORT_QA.md`, secțiunea 6.

**Pe scurt:** 130 de funcții: 117 testate automat, 0 testate de utilizator, 13 netestate.

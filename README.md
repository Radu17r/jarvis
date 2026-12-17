# Jarvis

Asistent personal pentru Windows, cu voce, scris și telefon. Vorbești cu un singur Jarvis, iar el dă lucrul unor agenți pe domenii: Windows, documente, Gmail, site-uri, vreme, cumpărături și altele. Alege singur cel mai ieftin model care răspunde la fel de bine.

*Personal assistant for Windows with voice, text and a phone app. UI in Romanian. Works with ChatGPT (your own account) or a Claude API key.*

## Ce face

- Un singur chat pe PC, pe telefon și în browser. Conversația și memoria stau pe calculatorul tău și sunt aceleași peste tot.
- Voce în română: spui „Hey Jarvis” și cererea ta. Poți și să dictezi sau să scrii.
- Agenți afișați ca noduri: vezi ce face fiecare, cât a costat azi, și îi poți opri.
- Îți cere acordul înainte de orice modificare, dacă nu alegi modul „Autonom”. Trimiterea de mesaje, ștergerile și plățile cer acord mereu.
- Lucrează pe ecranul calculatorului, la cerere: vede ferestrele, apasă și scrie în ele, iar tu vezi pe ecran ce face. Dacă miști mouse-ul, pune pauză; Ctrl+Alt+Esc îl oprește pe loc. Băncile, parolele și Securitatea Windows sunt blocate.
- Telefonul vorbește cu PC-ul printr-un releu pe hostingul tău, criptat de la un capăt la altul: releul nu vede nimic.
- Merge și fără internet, dacă ai [Ollama](https://ollama.com) cu un model pe calculator: pe „Automat” trece singur pe modelul local când internetul pică și înapoi când revine; ce are nevoie de internet rămâne păstrat și rulează la întoarcere. Opțional, voce locală (recunoaștere și vorbire) prin două servere de pe calculator, cu adresele trecute în Setări.
- Când abonamentul Claude e plin, trece singur pe creditul API și spune până când; îi poți spune și cu vorba din ce să plătească („folosește creditul”, „treci pe abonament”). Sub fiecare răspuns vezi modelul, portofelul și costul.
- Caută pe internet când are nevoie, și în conversația obișnuită.
- Setări pe toate ecranele: limba (română, engleză), tema (întunecat, luminos), vocea, unde rulează (Automat, Internet, Local), din ce se plătește (Automat, Credit API, Abonament), aplicații blocate, memorie, notificări.
- Inelul sferei arată starea (ascultă, gândește, vorbește, așteaptă acordul, eroare, fără internet), cu sunete scurte la trezire, la final, la acord și la eroare.
- Panou de costuri: pe zi, pe agent, pe model, pe portofel și pe proiect, cu estimarea lunii.
- „Nu deranja”: pornit de mână, după un program zilnic sau cât ține o filmare din calendar (adresa iCal sau un fișier .ics); fără sunete, notificări și voce, în afară de acordurile urgente.
- Copie de siguranță: memoria, setările, istoricul și proiectele într-un zip criptat cu parola ta (AES-256, se deschide și cu 7-Zip); copie automată săptămânală într-un folder ales; restaurare pe alt calculator din primul pas al configurării. Cheile API intră doar dacă bifezi.
- Fișiere în chat: tragi un clip, o poză, un PDF sau orice fișier peste pagină (ori îl lipești, ori îl alegi cu agrafa). Jarvis primește calea și datele lui; pozele și PDF-urile mici le vede direct. De pe telefon ajung criptat pe calculator, cel mult 8 MB fiecare.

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
```

Celelalte teste sunt tot în `aplicatie\test\`. Nu costă nimic: folosesc un model fals.

## Structura

| Folder | Ce e |
|---|---|
| `aplicatie\` | serverul local (Node), creierul și routerul de modele, uneltele, pagina web (`web\`), releul PHP (`releu\`), testele |
| `construire\` | scriptul care face installerul și arhiva pentru hosting |

## Licențe

Codul: MIT (vezi `LICENSE`). Modelele pentru „Hey Jarvis” din `aplicatie\web\trezire\` sunt de la [openWakeWord](https://github.com/dscripka/openWakeWord) și au licența CC BY-NC-SA 4.0: doar uz necomercial. onnxruntime-web: MIT.

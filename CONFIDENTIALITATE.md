# Confidențialitate / Privacy

Informare, nu consultanță juridică. / Information, not legal advice.

## Română

### Cine răspunde de date

Jarvis rulează pe calculatorul tău. Autorul lui Jarvis **nu primește nicio dată**: nu există cont Jarvis, statistici de folosire sau raportare de erori trimisă autorului. Tu decizi ce conectezi și ce trimiți; pentru datele altor oameni pe care le pui în Jarvis (clienți, mailuri) răspunzi tu, ca operator, față de ei.

### Ce rămâne pe calculator

În folderul de date (`%USERPROFILE%\.jarvis`, sau cel din variabila `JARVIS_DATE`): setările, conversațiile (`istoric.jsonl`), memoria, evidența clienților, bugetele, rețetele, cronologia, acordurile date (cu data), capturile de ecran ale lucrului pe ecran, cheile API (nu intră în export). Recunoașterea „Hey Jarvis” și, dacă le ai, modelul local (Ollama) și vocile offline merg tot aici, fără internet.

### Ce pleacă și unde

| Ce | Unde | Când |
|---|---|---|
| Textul cererii, contextul conversației, fișierele trase în chat, capturile de ecran când lucrează pe ecran | Anthropic (Claude) — prin cheia ta API sau, în configurația autorului, prin abonamentul Claude; ori OpenAI (ChatGPT), după motorul ales | la fiecare cerere care nu merge pe modelul local |
| Textul de rostit | Microsoft (vocile online, prin edge-tts, serviciu neoficial) | doar dacă vocea aleasă e online; „Doar voci offline” oprește asta |
| Sunetul dictării | serviciul de recunoaștere al browserului (în Chrome/Edge: Google sau Microsoft) | doar la dictarea din browser; cu recunoașterea locală, nu pleacă |
| Numele localității | Open-Meteo sau MET Norway, plus OpenStreetMap Nominatim (o singură dată pe localitate) | la vreme |
| Mesajele dintre telefon și calculator | releul de pe hostingul tău | criptate de la un capăt la altul: releul vede doar date de nedescifrat |

Anthropic, OpenAI și Microsoft prelucrează datele în afara UE (în principal în SUA), după condițiile lor. Cu „Date de clienți doar pe API” pornit, cererile care ating clienții, bugetele, contractele sau mailurile de clienți merg doar pe cheia API (condiții comerciale: datele nu sunt folosite la antrenare), nu prin abonamentul de consumator; agenții care merg doar prin abonament (de exemplu Gmail prin claude.ai) spun asta sub răspuns.

### Cât se păstrează

Implicit, conversațiile rămân până le ștergi. Din Setări › Confidențialitate alegi păstrarea (30, 90 sau 365 de zile) și ștergerea capturilor de ecran după fiecare lucrare. Datele trimise furnizorilor se păstrează după regulile lor (de exemplu, la API-ul Anthropic, de regulă până la 30 de zile).

### Acordurile

La prima folosire Jarvis îți explică și îți cere acordul pentru: trimiterea cererilor la un model online, microfon, lucrul pe ecranul calculatorului și notificări. Pe telefon, înainte de Accesibilitate, de accesul la notificări și de statisticile de utilizare, apare un ecran care spune ce face și de ce. Acordurile se văd, cu data, și se retrag din Setări › Confidențialitate (pe telefon, din aplicație).

### Drepturile tale

Ai acces la toate datele (sunt fișiere pe calculatorul tău), le poți exporta („Exportă tot”: un zip cu tot, conversațiile în Markdown și clienții în CSV, fără chei) și le poți șterge („Șterge tot”: folderul de date merge în Coșul de reciclare, telefoanele sunt dezlegate; fișierele tale din alte foldere nu se ating). Pentru datele trimise furnizorilor, te adresezi lor. Poți face plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (dataprotection.ro).

### Asistent AI

Răspunsurile sunt generate de un asistent AI și pot greși; fiecare răspuns are eticheta „Asistent AI”, iar fișierele scrise de Jarvis (rezultatele turei de noapte, briefingul, exportul conversațiilor) o spun în primul rând.

## English

### Who is responsible

Jarvis runs on your computer. Its author **receives no data**: there is no Jarvis account, no usage statistics and no error reporting to the author. You decide what to connect and send; for other people's data you put into Jarvis (clients, emails) you are the controller towards them.

### What stays on the computer

In the data folder (`%USERPROFILE%\.jarvis`, or the one in `JARVIS_DATE`): settings, conversations, memory, clients, budgets, recipes, timeline, consents (with dates), screenshots taken while working on the screen, API keys (left out of the export). "Hey Jarvis" detection and, if installed, the local model (Ollama) and offline voices also run here, offline.

### What leaves and where

| What | Where | When |
|---|---|---|
| Request text, conversation context, files dropped in chat, screenshots while working on the screen | Anthropic (Claude) — through your API key or, in the author's own setup, the Claude subscription; or OpenAI (ChatGPT), depending on the chosen engine | every request not handled by the local model |
| Text to speak | Microsoft (online voices via edge-tts, an unofficial service) | only with an online voice; "Offline voices only" stops it |
| Dictation audio | the browser's speech service (Chrome/Edge: Google or Microsoft) | only for browser dictation; local recognition sends nothing |
| Place name | Open-Meteo or MET Norway, plus OpenStreetMap Nominatim (once per place) | weather |
| Phone ↔ computer messages | the relay on your hosting | end-to-end encrypted: the relay sees only unreadable data |

Anthropic, OpenAI and Microsoft process data outside the EU (mainly in the US) under their own terms. With "Client data on the API only" on, requests touching clients, budgets, contracts or client emails use only the API key (commercial terms: no training on the data), not the consumer subscription; agents that only work through the subscription (e.g. Gmail via claude.ai) say so under the answer.

### Retention

By default conversations stay until you delete them. In Settings › Privacy you choose retention (30, 90 or 365 days) and deleting screenshots after each task. Data sent to providers is kept under their rules (e.g. the Anthropic API, usually up to 30 days).

### Consents

On first use Jarvis explains and asks for consent for: sending requests to an online model, the microphone, working on the computer screen, and notifications. On the phone, a disclosure screen comes before Accessibility, notification access and usage access. Consents are listed with their date and can be withdrawn in Settings › Privacy (on the phone, in the app).

### Your rights

You can access all data (they are files on your computer), export it ("Export all": one zip, conversations in Markdown and clients in CSV, without keys) and delete it ("Delete all": the data folder goes to the Recycle Bin and phones are unpaired; your own files elsewhere are not touched). For data sent to providers, contact them. You can complain to your data protection authority (in Romania: ANSPDCP, dataprotection.ro).

### AI assistant

Answers are generated by an AI assistant and can be wrong; each answer is labelled "AI assistant", and files written by Jarvis (night-shift results, the briefing, the conversation export) say so in their first line.

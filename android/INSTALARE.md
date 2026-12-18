# Jarvis pe telefonul Samsung: instalare

Fișierul: `gata\Jarvis-Android.apk` (după construire) (34 MB).

Durează cam 5 minute. Ai nevoie de telefon și de calculatorul cu Jarvis pornit.

## 1. Pune fișierul pe telefon

Oricare variantă e bună:

- cablu USB: copiază `Jarvis-Android.apk` în dosarul Download al telefonului;
- Quick Share, Google Drive sau un mesaj către tine.

## 2. Instalează

1. Pe telefon deschide **Fișierele mele**, apoi **Descărcări**, și apasă pe `Jarvis-Android.apk`.
2. Apare „Din motive de securitate, telefonul nu are voie să instaleze aplicații necunoscute din această sursă”. Apasă **Setări**, pornește **Se permite din această sursă**, apoi Înapoi.
3. Apasă **Instalare**.
4. Dacă apare Play Protect cu „Aplicație necunoscută” sau „Scanați aplicația?”: apasă **Mai multe detalii**, apoi **Instalați oricum** (sau lasă scanarea și apoi Instalare). Apare pentru orice aplicație care nu vine din Magazin Play.
5. Dacă pe telefon e pornit **Blocare automată** (Auto Blocker), instalarea e oprită de tot. Oprește-l din Setări, Securitate și confidențialitate, Blocare automată, instalează, apoi îl poți porni la loc.

## 3. Conectează-l cu calculatorul

Aplicația are memoria ei, separată de Chrome, deci telefonul se conectează o dată din nou.

1. Pe calculator, în Jarvis: **Setări**, **Cont și dispozitive**, **Adaugă un telefon**, **Arată codul pentru telefon**. Apare un cod QR și un link.
2. Pe telefon, în Jarvis: **Scanează codul** (sau copiază linkul și apasă Conectează).
3. La prima folosire a microfonului, apasă **Permite**.

De la versiunea 1.5.0, cheile legăturii cu calculatorul stau criptate în seiful aplicației, cu o cheie din Android Keystore care nu iese de pe telefon; o legătură făcută cu o versiune mai veche se mută singură acolo la prima pornire. Dacă restaurezi telefonul dintr-o copie, telefonul se leagă din nou (cheia nu se copiază).

## 4. Dă-i accesul la telefon

În Jarvis apasă **Telefonul**, sus în dreapta. Lista de acolo are câte un buton pentru fiecare acces. Le dai pe cele pe care le vrei; fără ele, partea respectivă pur și simplu lipsește.

De la versiunea 1.3.2, fiecare buton arată întâi un ecran care spune ce face Jarvis cu accesul respectiv (ce date, de ce, unde ajung, cum îl oprești). Abia după **Sunt de acord** se deschide setarea sistemului. Acordul rămâne în listă cu data lui și se retrage cu **Retrage acordul**; tot acolo, jos, **Șterge datele de pe telefon** șterge tot ce ține Jarvis pe telefon.

De reținut: Google a anunțat că, din 2026–2027, pe telefoanele certificate, aplicațiile instalate din fișier vor trebui să vină de la un dezvoltator verificat. Dacă Android refuză instalarea, aplicația trebuie semnată de un cont de dezvoltator înregistrat la Google; Setările restricționate de mai jos rămân valabile.

### Setări restricționate (Android 13 și mai nou), o singură dată

Pentru aplicațiile instalate din fișier, Android ține blocate Accesibilitatea și accesul la notificări. Dacă la pasul următor comutatorul e gri sau scrie „Setare restricționată”:

1. Setări, **Aplicații**, **Jarvis**.
2. Cele trei puncte din dreapta sus, **Se permit setările restricționate**. Confirmi cu amprenta sau PIN-ul.
3. Dacă nu vezi cele trei puncte: încearcă mai întâi să pornești Accesibilitatea (pasul de mai jos), închide mesajul de refuz și revino aici. Opțiunea apare doar după o primă încercare.

### Accesibilitate (ca Jarvis să vadă ecranul și să apese)

Setări, **Accesibilitate**, **Aplicații instalate**, **Jarvis**, pornește comutatorul, apoi **Permite**.

### Acces la notificări (citit și răspuns la notificări)

Setări, **Notificări**, **Setări avansate**, **Acces la notificări**, pornește **Jarvis**, apoi **Permite**.

### Acces la utilizare (verificarea săptămânală)

Setări, **Aplicații**, cele trei puncte, **Acces special**, **Acces la datele de utilizare**, **Jarvis**, pornește comutatorul.

### Restul

Notificări, telefon, SMS, fotografii și video se cer cu un dialog obișnuit, la butonul lor din listă.

Cu notificările permise, cererile de acord din conversație (când Jarvis vrea să facă ceva pe calculator și are nevoie de un da) apar și ca notificare cu butoanele **Da** și **Nu**, și când ești în altă aplicație. **Da** merge doar cu telefonul deblocat. Cât o astfel de cerere așteaptă, Jarvis nu atinge ecranul telefonului.

Ca Jarvis să nu fie oprit când lucrează în alte aplicații: Setări, Aplicații, Jarvis, **Baterie**, alege **Nerestricționat**.

### Widgetul de pe ecranul principal

În aplicație, la **Telefonul**, apasă **Pune widgetul pe ecranul principal** și confirmă. Sau ține apăsat pe ecranul principal, alege **Widgeturi**, apoi **Jarvis**. Widgetul are butonul **Vorbește** (deschide Jarvis și începe să asculte), ultimul răspuns, lucrările în curs și cererile de acord, cu **Da** și **Nu**. „Da” merge doar cu telefonul deblocat.

Dacă ai un Galaxy Watch legat de telefon, cererile de acord ajung și pe ceas, cu aceleași două butoane. Nu e nimic de instalat pe ceas.

## 5. Spune-i ce să facă în locul tău

Cu Accesibilitatea pornită, Jarvis poate lucra în orice aplicație: citește ecranul, apasă, scrie, derulează și verifică după fiecare pas ce s-a întâmplat. Tu îi scrii sau îi spui ce vrei, iar el face pașii.

Când un pas trimite, șterge, plătește sau schimbă ceva de securitate, sus pe ecran apare un card cu ce urmează să facă și butoanele **Refuz** și **Aprob**. Fără Aprob în două minute, nu face nimic.

Cât calculatorul e pornit, pașii îi alege Jarvis de pe calculator (partea asta se pornește odată cu versiunea de calculator care știe de aplicație). Fără calculator, îi alege modelul din telefon, mai încet și mai puțin sigur pe el; comenzile simple (alarmă, cronometru, lanternă, volum, deschide o aplicație, notificări) merg oricum pe loc.

## 6. Modul offline

După prima conectare, Jarvis întreabă o singură dată dacă vrei modelul pentru modul offline. Se descarcă doar pe Wi-Fi, 3,5 GB (2,5 GB pe telefoanele cu mai puțină memorie), și îl poți șterge oricând din meniul Telefonul.

Când calculatorul e oprit sau nu ai internet, sus apare **Mod offline**. Comenzile de telefon merg pe loc, întrebările simple le răspunde modelul din telefon, iar restul rămân în coadă și pleacă singure când revine calculatorul.

## Ce nu face niciodată

- Nu citește și nu apasă nimic cât e în față o aplicație de bancă, plăți, crypto, portofel, parole sau coduri.
- Nu scrie parole, PIN-uri, numere de card sau coduri primite prin SMS.
- Nu sună, nu trimite mesaje și nu apasă pe butoane care trimit, șterg sau plătesc fără ca tu să apeși **Aprob** pe telefon.
- Nu dezinstalează și nu șterge nimic singur: verificarea săptămânală face doar propuneri.

## Versiune nouă

Instalezi noul fișier peste cel vechi; conectarea și setările rămân. Merge doar dacă e semnat cu aceeași cheie, deci păstrează dosarul `android\semnare\`.

## Dezinstalare

Setări, Aplicații, Jarvis, **Dezinstalare**. Modelul descărcat se șterge odată cu aplicația.

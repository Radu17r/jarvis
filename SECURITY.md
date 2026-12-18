# Securitate / Security

## Română

**Cum raportezi o problemă de securitate.** Nu deschide un issue public. Folosește raportarea privată a GitHub: în pagina repo-ului, fila **Security** › **Report a vulnerability**. Scrie:

- versiunea (Setări › Despre, de exemplu 1.8.0, sau versiunea aplicației Android);
- ce ai observat și cum se reproduce, pas cu pas;
- ce poate face cineva cu problema (de exemplu: citește conversațiile, controlează calculatorul, trece de acordul tău).

Primești un răspuns în cel mult 7 zile. Repararea și anunțul se fac împreună cu tine; dacă vrei, ești trecut la mulțumiri.

**Ce intră:** serverul local (`aplicatie\`, ascultă doar pe 127.0.0.1), releul pentru telefon (`releu.php` și criptarea de la un capăt la altul), aplicația Android (`android\`), lucrul pe ecranul calculatorului și pe telefon, acordurile, copiile de siguranță criptate, installerul.

**Ce nu intră:** serviciile altora pe care Jarvis le folosește (Anthropic, OpenAI, Microsoft, Open-Meteo, MET Norway, hostingul tău) — raportează-le direct lor; atacuri care cer deja acces de administrator pe calculatorul tău.

Nu testa pe calculatorul sau pe releul altcuiva fără acordul lui.

## English

**How to report a security issue.** Do not open a public issue. Use GitHub private vulnerability reporting: on the repository page, **Security** tab › **Report a vulnerability**. Include:

- the version (Settings › About, e.g. 1.8.0, or the Android app version);
- what you saw and how to reproduce it, step by step;
- what someone could do with it (e.g. read conversations, control the computer, bypass your consent).

You get an answer within 7 days. The fix and the announcement are coordinated with you; you can be credited if you wish.

**In scope:** the local server (`aplicatie\`, listens on 127.0.0.1 only), the phone relay (`releu.php` and the end-to-end encryption), the Android app (`android\`), screen control on the PC and the phone, consents, encrypted backups, the installer.

**Out of scope:** third-party services Jarvis uses (Anthropic, OpenAI, Microsoft, Open-Meteo, MET Norway, your hosting) — report to them directly; attacks that already require administrator access to your computer.

Do not test against someone else's computer or relay without their permission.

#!/usr/bin/env bash
# Creează o singură dată cheia cu care se semnează aplicația. Parola e aleasă la întâmplare și nu se afișează nicăieri.
# Păstrează dosarul semnare/ : fără aceeași cheie, o versiune nouă nu se poate instala peste cea veche.
set -euo pipefail
AICI="$(cd "$(dirname "$0")/.." && pwd)"
BAZA="$(cygpath -u "${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}")"
S="$AICI/semnare"; mkdir -p "$S"
if [ -f "$S/jarvis.jks" ]; then echo "Cheia există deja."; exit 0; fi
PAROLA="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)"
printf '%s' "$PAROLA" > "$S/parola.txt"
"$BAZA/jdk-17/bin/keytool.exe" -genkeypair -keystore "$(cygpath -w "$S/jarvis.jks")" -storetype PKCS12 -alias jarvis \
  -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Jarvis Android" -storepass:file "$(cygpath -w "$S/parola.txt")" > /dev/null 2>&1
printf 'fisier=jarvis.jks\nalias=jarvis\nparola=%s\n' "$PAROLA" > "$S/semnare.properties"
echo "Cheia a fost creată în semnare/."

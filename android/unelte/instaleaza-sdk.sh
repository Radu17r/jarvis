#!/usr/bin/env bash
# Pachetele SDK de care are nevoie construirea (și, opțional, emulatorul pentru teste).
# Folosire: instaleaza-sdk.sh            -> doar ce trebuie la construire
#           instaleaza-sdk.sh emulator   -> și emulatorul cu o imagine Android 16
set -euo pipefail
BAZA="$(cygpath -u "${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}")"
export JAVA_HOME="$(cygpath -w "$BAZA/jdk-17")"
SDKW="$(cygpath -w "$BAZA/Sdk")"
SM="$BAZA/Sdk/cmdline-tools/latest/bin/sdkmanager.bat"
# Licențele SDK-ului Android (instalarea a fost aprobată de utilizator).
yes | "$SM" --sdk_root="$SDKW" --licenses > /dev/null 2>&1 || true
"$SM" --sdk_root="$SDKW" "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" 2>&1 | tr -d '\r' | grep -v "^\[" | tail -3
if [ "${1:-}" = "emulator" ]; then
  "$SM" --sdk_root="$SDKW" "emulator" "system-images;android-36;google_apis;x86_64" 2>&1 | tr -d '\r' | grep -v "^\[" | tail -3
fi
ls "$BAZA/Sdk"
echo GATA

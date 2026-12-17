#!/usr/bin/env bash
# Pornește un telefon de probă (emulator, fără fereastră) și instalează în el varianta de probă a aplicației.
#   bash unelte/emulator.sh porneste | instaleaza | opreste
set -euo pipefail
AICI="$(cd "$(dirname "$0")/.." && pwd)"
BAZA="$(cygpath -u "${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}")"
export JAVA_HOME="$BAZA/jdk-17" ANDROID_HOME="$BAZA/Sdk" ANDROID_SDK_ROOT="$BAZA/Sdk" ANDROID_AVD_HOME="$BAZA/avd"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
mkdir -p "$ANDROID_AVD_HOME"
ADB="$ANDROID_HOME/platform-tools/adb.exe"
case "${1:-porneste}" in
  porneste)
    if ! "$ANDROID_HOME/emulator/emulator.exe" -list-avds | grep -qx jarvis; then
      echo no | "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager.bat" create avd -n jarvis -k "system-images;android-36;google_apis;x86_64" -d pixel_7 > /dev/null
    fi
    "$ANDROID_HOME/emulator/emulator.exe" -avd jarvis -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 > "$BAZA/emulator.log" 2>&1 &
    echo "pid $!"
    "$ADB" wait-for-device
    for i in $(seq 1 90); do [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && { echo "PORNIT"; exit 0; }; sleep 4; done
    echo "NU A PORNIT"; tail -20 "$BAZA/emulator.log"; exit 1 ;;
  instaleaza) "$ADB" install -r "$(cygpath -w "$AICI/app/build/outputs/apk/debug/app-debug.apk")" ;;
  opreste) "$ADB" emu kill ;;
esac

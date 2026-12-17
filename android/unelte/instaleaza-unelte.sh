#!/usr/bin/env bash
# Instalează uneltele gratuite de construit aplicația Android: JDK 17 (Eclipse Temurin) și Android command-line tools.
# Doar surse oficiale: api.adoptium.net și dl.google.com. Nimic nu se pune în PATH-ul sistemului.
set -euo pipefail
BAZA="${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}"
BAZA="$(cygpath -u "$BAZA")"
SDK="$BAZA/Sdk"; JDK="$BAZA/jdk-17"; TMP="$BAZA/descarcari"
mkdir -p "$SDK" "$TMP"

if [ ! -x "$JDK/bin/java.exe" ]; then
  if [ ! -s "$TMP/jdk17.zip" ]; then
  echo "JDK 17..."
  curl -fsSL --retry 3 -o "$TMP/jdk17.zip" "https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse"
  fi
  rm -rf "$TMP/jdk" && mkdir -p "$TMP/jdk"
  /c/Windows/System32/tar.exe -xf "$(cygpath -w "$TMP/jdk17.zip")" -C "$(cygpath -w "$TMP/jdk")"
  rm -rf "$JDK" && mv "$TMP/jdk"/jdk-17* "$JDK"
fi
"$JDK/bin/java.exe" -version

if [ ! -f "$SDK/cmdline-tools/latest/bin/sdkmanager.bat" ]; then
  echo "Android command-line tools..."
  curl -fsSL --retry 3 -o "$TMP/cmdline.zip" "https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip"
  rm -rf "$TMP/cmd" && mkdir -p "$TMP/cmd"
  /c/Windows/System32/tar.exe -xf "$(cygpath -w "$TMP/cmdline.zip")" -C "$(cygpath -w "$TMP/cmd")"
  mkdir -p "$SDK/cmdline-tools"
  rm -rf "$SDK/cmdline-tools/latest" && mv "$TMP/cmd/cmdline-tools" "$SDK/cmdline-tools/latest"
fi
ls "$SDK/cmdline-tools/latest/bin"
echo "GATA: $BAZA"

if [ ! -x "$BAZA/gradle-9.9.4/bin/gradle" ]; then
  echo "Gradle 9.9.4..."
  curl -fsSL --retry 3 -o "$TMP/gradle.zip" "https://services.gradle.org/distributions/gradle-9.9.4-bin.zip"
  echo "$(curl -fsSL https://services.gradle.org/distributions/gradle-9.9.4-bin.zip.sha256)  $TMP/gradle.zip" | sha256sum -c -
  /c/Windows/System32/tar.exe -xf "$(cygpath -w "$TMP/gradle.zip")" -C "$(cygpath -w "$BAZA")"
fi
echo "GATA: $BAZA"

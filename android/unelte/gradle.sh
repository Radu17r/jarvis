#!/usr/bin/env bash
# Rulează Gradle cu uneltele instalate de instaleaza-unelte.sh. Exemplu: unelte/gradle.sh testDebugUnitTest
set -euo pipefail
AICI="$(cd "$(dirname "$0")/.." && pwd)"
BAZA="$(cygpath -u "${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}")"
export JAVA_HOME="$(cygpath -w "$BAZA/jdk-17")"
export ANDROID_HOME="$(cygpath -w "$BAZA/Sdk")"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
cd "$AICI"
[ -f local.properties ] || echo "sdk.dir=$(cygpath -m "$BAZA/Sdk")" > local.properties
# Gradle instalat de instaleaza-unelte.sh; fără el, wrapperul din proiect îl descarcă singur.
if [ -x "$BAZA/gradle-9.9.4/bin/gradle" ]; then "$BAZA/gradle-9.9.4/bin/gradle" --console=plain "$@"; else ./gradlew --console=plain "$@"; fi

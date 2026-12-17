#!/usr/bin/env bash
export PYTHONUTF8=1
# Ajutoare pentru probele din emulator.  bash unelte/proba/adb.sh <comanda> [argumente]
#   apasa "Text"    apasă pe elementul cu acel text      ecran fisier.png    captură
#   texte           textele de pe ecran                   cmd '{json}'        cerere către pagina de probă, afișează rezultatul
BAZA="$(cygpath -u "${JARVIS_ANDROID_UNELTE:-$LOCALAPPDATA/Android}")"; ADB="$BAZA/Sdk/platform-tools/adb.exe"
dump() { MSYS_NO_PATHCONV=1 "$ADB" shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; MSYS_NO_PATHCONV=1 "$ADB" exec-out cat /sdcard/u.xml; }
case "$1" in
  apasa) c=$(dump | python -c "
import sys,re
x=sys.stdin.buffer.read().decode('utf-8','replace').lower(); t=sys.argv[1].lower()
for m in re.finditer(r'<node[^>]*>', x):
    n=m.group(0)
    if ('text=\"'+t+'\"') in n or ('content-desc=\"'+t+'\"') in n:
        a,b,c,d=map(int,re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"',n).groups()); print((a+c)//2,(b+d)//2); break
" "$2"); [ -n "$c" ] && "$ADB" shell input tap $c && echo "apasat $2 la $c" || echo "nu gasesc: $2" ;;
  texte) dump | python -c "
import sys,re
x=sys.stdin.buffer.read().decode('utf-8','replace')
print(' | '.join(t for t in re.findall(r'text=\"([^\"]+)\"', x))[:1500].encode('ascii','backslashreplace').decode())" ;;
  ecran) "$ADB" exec-out screencap -p > "$2" ;;
  cmd) curl -s -X POST --data "$2" http://127.0.0.1:8765/cmd > /dev/null; for i in $(seq 1 ${3:-20}); do sleep 1; r=$(curl -s http://127.0.0.1:8765/rez); [ "$r" != "[]" ] && { echo "$r" | cut -c1-${4:-900}; exit 0; }; done; echo "fara raspuns" ;;
  *) MSYS_NO_PATHCONV=1 "$ADB" "$@" ;;
esac

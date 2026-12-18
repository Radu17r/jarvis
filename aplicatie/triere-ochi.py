# Detectorul de ochi închiși pentru trierea foto (triere-foto.mjs). Rulează doar dacă pe calculator există OpenCV (cv2): fețele și ochii
# se caută cu detectorii Haar care vin cu OpenCV, local, fără internet. Citește de pe intrare o listă JSON [{"id", "cale"}] cu imaginile
# mijlocii din dosarul trierii (nu originalele) și scrie câte un rând JSON pe imagine: {"id", "fete", "ochi", "inchisi"}.
# „inchisi” = o față destul de mare în care nu se vede niciun ochi deschis; e o propunere, omul hotărăște.
import json
import sys

import cv2


def main():
    lista = json.loads(sys.stdin.read() or "[]")
    baza = cv2.data.haarcascades
    fete = cv2.CascadeClassifier(baza + "haarcascade_frontalface_default.xml")
    ochi = cv2.CascadeClassifier(baza + "haarcascade_eye_tree_eyeglasses.xml")
    for x in lista[:5000]:
        r = {"id": str(x.get("id", "")), "fete": 0, "ochi": 0, "inchisi": False}
        try:
            img = cv2.imread(str(x.get("cale", "")), cv2.IMREAD_GRAYSCALE)
            if img is not None:
                img = cv2.equalizeHist(img)
                minim = max(60, min(img.shape[:2]) // 10)
                for (fx, fy, fw, fh) in fete.detectMultiScale(img, scaleFactor=1.1, minNeighbors=6, minSize=(minim, minim)):
                    r["fete"] += 1
                    sus = img[fy:fy + fh * 6 // 10, fx:fx + fw]  # ochii stau în partea de sus a feței
                    gasiti = ochi.detectMultiScale(sus, scaleFactor=1.1, minNeighbors=5, minSize=(max(12, fw // 10), max(12, fw // 10)))
                    r["ochi"] += len(gasiti)
                    if len(gasiti) == 0 and fw >= 120:
                        r["inchisi"] = True
        except Exception:
            pass
        print(json.dumps(r), flush=True)


if __name__ == "__main__":
    main()

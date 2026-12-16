# Pictograma Jarvis: sfera din interfață, pe fondul ei. Se rulează doar la construirea aplicației.
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

FOND, AUR = (5, 8, 12), (255, 184, 103)

def desen(marime, scara, rotund):
    s = marime * 4; img = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    if rotund: d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * .22, fill=FOND)
    else: d.rectangle([0, 0, s, s], fill=FOND)
    c, r = s / 2, s * .5 * scara
    lumina = Image.new('RGBA', (s, s), (0, 0, 0, 0)); ImageDraw.Draw(lumina).ellipse([c - r * .8, c - r * .8, c + r * .8, c + r * .8], fill=AUR + (70,))
    lumina = lumina.filter(ImageFilter.GaussianBlur(r * .35)); masca = img.getchannel('A'); img.alpha_composite(lumina); img.putalpha(masca); d = ImageDraw.Draw(img)
    n = 46 if marime <= 48 else 260
    for i in range(n):
        y = 1 - 2 * (i + .5) / n; q = math.sqrt(1 - y * y); f = i * 2.399963; x, z = math.cos(f) * q, math.sin(f) * q
        if z < -.2: continue
        p = s * (.030 if marime <= 48 else .0105) * (.6 + .6 * (z + .2)); a = int(120 + 135 * max(0, z)); px, py = c + x * r * .62, c + y * r * .62
        strat = Image.new('RGBA', (int(p * 2) + 3,) * 2, (0, 0, 0, 0)); ImageDraw.Draw(strat).ellipse([1, 1, p * 2 + 1, p * 2 + 1], fill=AUR + (a,)); img.alpha_composite(strat, (int(px - p), int(py - p)))
    g = max(2, int(s * (.035 if marime <= 48 else .018)))
    for a0, a1 in ((-70, 100), (140, 250)): d.arc([c - r * .88, c - r * .88, c + r * .88, c + r * .88], a0, a1, fill=AUR + (255,), width=g)
    return img.resize((marime, marime), Image.LANCZOS)

web, ico = Path(sys.argv[1]), Path(sys.argv[2]); web.mkdir(parents=True, exist_ok=True)
for m in (192, 512): desen(m, .92, True).save(web / f'icon-{m}.png', optimize=True)
desen(512, .70, False).convert('RGB').save(web / 'maskable-512.png', optimize=True)
marimi = [16, 24, 32, 48, 64, 128, 256]; toate = [desen(m, .96, True) for m in marimi]
toate[-1].save(ico, format='ICO', sizes=[(m, m) for m in marimi], append_images=toate[:-1])
print('pictograme gata')

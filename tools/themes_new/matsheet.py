"""Check sheets of the 071-090 materials and the 041-070 topper kits with the ids spec.py uses ('79_04'; kit='065').
usage: python3 tools/themes_new/matsheet.py OUTDIR [numbers...]     strips are 71-80 (kind in the label), body materials 81-90"""
import sys, os
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
out = sys.argv[1]; only = sys.argv[2:]; os.makedirs(out, exist_ok=True)
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except Exception: F = ImageFont.load_default()
by = {}
for mid, m in MATERIALS.items(): by.setdefault(m['src'], []).append((mid, m))
for src, ms in sorted(by.items()):
    num = ms[0][0].split('_')[0]
    if only and num not in only: continue
    im = Image.open(os.path.join(ASSETS, src)).convert('RGBA'); bg = Image.new('RGBA', im.size, (40, 36, 60, 255)); bg.alpha_composite(im); d = ImageDraw.Draw(bg)
    for mid, m in ms:
        x, y, w, h = m['frame']; d.rectangle([x, y, x + w - 1, y + h - 1], outline=(255, 80, 80)); d.rectangle([x, y, x + 52, y + 18], fill=(0, 0, 0)); d.text((x + 2, y), mid, fill=(255, 255, 0), font=F)
    bg.convert('RGB').save(os.path.join(out, f'mat_{num}_{ms[0][1]["kind"]}.png'))
for num, K in sorted(TOPPER_KITS.items()):
    if only and num not in only: continue
    src = next(iter(K.values()))['src']; im = Image.open(os.path.join(ASSETS, src)).convert('RGBA'); bg = Image.new('RGBA', im.size, (40, 36, 60, 255)); bg.alpha_composite(im); d = ImageDraw.Draw(bg)
    d.rectangle([0, 0, 80, 20], fill=(0, 0, 0)); d.text((2, 1), 'kit ' + num, fill=(255, 255, 0), font=F)
    bg.convert('RGB').save(os.path.join(out, f'kit_{num}.png'))

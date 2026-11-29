# Contact sheets from a folder of effect shots (tools/shots/fxshow.mjs, fxab.mjs).
#   py -3.12 tools/shots/fxsheet.py SHOT_DIR OUT_PREFIX [cols=3] [scale=0.5] [crop=x0,y0,x1,y1] [rows=4]
# Shots are grouped by the text before their first "_" (the class, or the cast's index); each sheet holds `rows`
# rows of `cols` shots with the file name under each. Writes OUT_PREFIX_<group>.png (or _NN when a group overflows).
import sys, os
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
crop = tuple(int(v) for v in sys.argv[5].split(',')) if len(sys.argv) > 5 and sys.argv[5] != '-' else None
rows = int(sys.argv[6]) if len(sys.argv) > 6 else 4
files = sorted(f for f in os.listdir(src) if f.endswith('.png'))
groups = {}
for f in files:
    groups.setdefault(f.split('_')[0], []).append(f)
for g, fs in groups.items():
    per = cols * rows
    for n in range(0, len(fs), per):
        part = fs[n:n + per]
        ims = []
        for f in part:
            im = Image.open(os.path.join(src, f)).convert('RGB')
            if crop: im = im.crop(crop)
            ims.append(im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS))
        w, h = ims[0].size
        sheet = Image.new('RGB', (cols * w, ((len(ims) + cols - 1) // cols) * (h + 14)), (10, 10, 14))
        d = ImageDraw.Draw(sheet)
        for i, im in enumerate(ims):
            x, y = (i % cols) * w, (i // cols) * (h + 14)
            sheet.paste(im, (x, y + 14))
            d.text((x + 4, y + 1), part[i][:-4], fill=(255, 216, 120))
        name = f"{out}_{g}{'' if len(fs) <= per else '_%02d' % (n // per + 1)}.png"
        sheet.save(name)
        print(name)

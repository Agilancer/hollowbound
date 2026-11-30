"""Is any walk line on a handrail?  Draws every baked piece that has a second solid band under its walk line (a rail's cap
over a deck looks like that; so does a deck over arches), with the line in red and a tick every 20 units: look at each.
A piece whose line is on the rail gets "@y" in spec.py.   usage: py -3.12 tools/kits/rails.py OUT"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(HERE, '..', '..', 'assets'); C = os.path.join(HERE, '.cache'); out = sys.argv[1]; os.makedirs(out, exist_ok=True); found = []
for f in sorted(os.listdir(C)):
    K = json.load(open(os.path.join(C, f))); seen = set()
    for t, r in [(t, r) for t in ('spans', 'plats', 'stones') for r in K.get(t, [])] + [('mod', r) for m in K.get('mods', []) for r in [m['L'], *m['M'], m['R']]]:
        if r['id'] in seen: continue
        seen.add(r['id']); X, Y, w, h = r['rect']; s = Image.open(os.path.join(A, r['src'])).convert('RGBA').crop((X, Y, X + w, Y + h)); cov = (np.asarray(s)[..., 3] > 0).mean(1); m = cov[r['top']:]
        band = next((i for i, v in enumerate(m) if v < 0.62), len(m)); rest = m[band:band + 75]
        if any((rest[i:i + 5] >= 0.66).all() and rest[i] >= 0.7 for i in range(len(rest) - 5)) or '@' in r['id']: found.append((f[:-5], t, r, s))
x = y = 8; rh = 0; W = 1900; im = Image.new('RGB', (W, 12000), (58, 52, 76)); d = ImageDraw.Draw(im)
for b, t, r, s in found:
    if x + s.width > W - 8: x = 8; y += rh + 24; rh = 0
    im.paste(s, (x, y), s); d.line((x, y + r['top'], x + s.width, y + r['top']), fill=(255, 40, 40))
    for q in range(0, s.height, 20): d.line((x - 5, y + q, x - 2, y + q), fill=(255, 255, 255))
    d.text((x, y + s.height + 4), f"{b} {t} {r['id']} t{r['top']}", fill=(255, 255, 160)); x += max(s.width, 150) + 16; rh = max(rh, s.height)
H = y + rh + 24; print(len(found), 'to look at')
for i in range(0, H, 1300): im.crop((0, i, W, min(H, i + 1340))).save(os.path.join(out, f'rails{i // 1300}.png'))

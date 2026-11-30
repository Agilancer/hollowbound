# Average colour (linear rgb) of every texture Velscour's held-weapon models reference: the bake folds a texture into
# its material's colour (the textures are a few texels wide at 1 texel per world unit).
#   python3 tools/weapons3d/texavg.py /path/to/velscour > tools/weapons3d/texavg.json
import sys, json, glob, os
from PIL import Image
V = sys.argv[1]; out = {}
for f in glob.glob(os.path.join(V, 'assets/models/held/*/[0-9]*.json')):
    for im in json.load(open(f)).get('images', []):
        u = im.get('url')
        if not isinstance(u, str) or u in out: continue
        img = Image.open(os.path.join(V, u)).convert('RGBA'); px = list(img.getdata()); s = [0.0, 0.0, 0.0]; n = 0
        for r, g, b, a in px:
            if a < 8: continue
            for c, v in enumerate((r, g, b)): s[c] += (v / 255) ** 2.2
            n += 1
        out[u] = [round(v / max(1, n), 4) for v in s]
print(json.dumps(out, indent=0))

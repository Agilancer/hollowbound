# Average colour (display rgb, 0..1) of every airship-pack texture Velscour's gunner models wear: the bake folds a texture
# into a flat colour (a turret stands ~85 world units tall at 1 texel a unit: the 160 px tiles would be mush).
#   python3 tools/models3d/texavg.py /path/to/velscour > tools/models3d/texavg.json
import sys, json, glob, os
from PIL import Image
V = sys.argv[1]; out = {}
for f in sorted(glob.glob(os.path.join(V, 'assets/source/airship/textures/*/*.png'))):
    img = Image.open(f).convert('RGB').resize((32, 32), Image.BOX); s = [0.0, 0.0, 0.0]; px = list(img.getdata())
    for p in px:
        for c in range(3): s[c] += (p[c] / 255) ** 2.2
    out[os.path.relpath(f, os.path.join(V, 'assets/source/airship/textures'))[:-4]] = [round((v / len(px)) ** (1 / 2.2), 4) for v in s]
print(json.dumps(out, indent=0))

"""The painted war banners -> the game. Needs numpy, Pillow, scipy.
    py -3.12 tools/banners/import.py FOLDER      (an unzipped HollowBound_Banners_Return: banners.json, skins/, hires/)
Writes  assets/fx/lancer/banners.png   51 skins (slot 0 the Order's V), 48x96 each, 17 a row: what a Lancer flies
        assets/env/px/banners.webp     each one as world art, one pixel per world unit, 48 colours: hung on a wall, on a pole
        src/data/banners.js            ids, names, groups (what follows "where they fly" in that file is kept as it is)
"""
import json, os, re, sys
import numpy as np
from PIL import Image
from scipy import ndimage

src = sys.argv[1]
B = json.load(open(os.path.join(src, 'banners.json'), encoding='utf8'))['banners']
COLS, W, H = 17, 48, 96
pole = Image.open('assets/fx/lancer/banner_pole.png').convert('RGBA')


def clean(im):
    """The largest piece only (paint specks in the margins go)."""
    a = np.array(im.convert('RGBA'))
    lab, n = ndimage.label(a[..., 3] > 127, np.ones((3, 3)))
    if n > 1:
        a[lab != 1 + np.argmax(ndimage.sum(a[..., 3] > 127, lab, range(1, n + 1)))] = 0
    ys, xs = np.where(a[..., 3] > 127)
    return a, (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def skin(b):
    a, bb = clean(Image.open(os.path.join(src, 'skins', b['id'] + '.png')))
    if bb != (0, 0, W, H):      # the specks made it narrower: shrink the big one again, without them
        ha, hb = clean(Image.open(os.path.join(src, 'hires', b['id'] + '.png')))
        print('recut', b['id'], bb, hb)
        f = np.array(Image.fromarray(ha).crop(hb)).astype(np.float32)
        al = f[..., 3] / 255
        ch = [np.array(Image.fromarray(f[..., i] * al).resize((W, H), Image.BOX)) for i in range(3)]
        aa = np.array(Image.fromarray(al).resize((W, H), Image.BOX))
        a = np.zeros((H, W, 4), np.uint8)
        a[..., :3] = np.clip(np.dstack(ch) / np.maximum(aa, 1e-3)[..., None], 0, 255)
        a[..., 3] = np.where(aa >= .5, 255, 0)
    a[a[..., 3] < 128] = 0
    a[a[..., 3] > 0, 3] = 255
    return Image.fromarray(a)


def q48(im):
    al = im.getchannel('A')
    rgb = Image.new('RGB', im.size, (30, 26, 24))
    rgb.paste(im, (0, 0), al)
    out = rgb.quantize(48, Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
    out.putalpha(al.point(lambda v: 255 if v > 127 else 0))
    return out


skins = [Image.open('assets/fx/lancer/banner_skin.png').convert('RGBA')] + [skin(b) for b in B]
rows = -(-len(skins) // COLS)
sheet = Image.new('RGBA', (COLS * W, rows * H))
env = Image.new('RGBA', (COLS * 66, rows * 126 + rows * 202))
for i, s in enumerate(skins):
    x, y = i % COLS, i // COLS
    sheet.paste(s, (x * W, y * H))
    hang = Image.new('RGBA', (64, 124))
    hang.paste(pole.crop((0, 0, 64, 34)), (0, 0))
    hang.alpha_composite(s, (8, 24))
    env.paste(q48(hang), (x * 66 + 1, y * 126 + 1))
    st = pole.copy()
    st.alpha_composite(s, (8, 24))
    env.paste(q48(st), (x * 66 + 1, rows * 126 + y * 202 + 1))
sheet.save('assets/fx/lancer/banners.png', optimize=True)
env.save('assets/env/px/banners.webp', lossless=True, method=6)

p, keep = 'src/data/banners.js', ''
if os.path.exists(p):
    m = re.search(r'// ---- where they fly.*', open(p, encoding='utf8').read(), re.S)
    keep = m.group(0) if m else ''
L = ["// The painted war banners (tools/banners/import.py writes this list). Any Lancer flies one (`char.banner = { skin: id }`),",
     "// and each is also world art, hung on a wall or on a pole (bannerProp; scene.js places them).",
     "export const BANNER_SHEET = 'fx/lancer/banners.png', BANNER_COLS = %d;" % COLS,
     "/** id, name, group: in sheet order. */", "export const BANNERS = [",
     "  { id: 'order', name: \"The Order's V\", group: 'The Order' },"]
L += ["  { id: '%s', name: %s, group: %s }," % (b['id'], json.dumps(b['name']), json.dumps(b['group'])) for b in B]
L += ["];", "export const BANNER_IX = Object.fromEntries(BANNERS.map((b, i) => [b.id, i]));",
      "/** A banner as a prop (themes.js shape). on = 'wall' (hung from a bar, anchored at the bar) or 'pole' (a standard). */",
      "export function bannerProp(id, on) {",
      "  const i = BANNER_IX[id] ?? 0, x = (i %% %d) * 66 + 1, y = Math.floor(i / %d), c = { src: 'env/px/banners.webp', weight: 1, light: null, up: 2 };" % (COLS, COLS),
      "  return on === 'wall' ? { ...c, rect: [x, y * 126 + 1, 64, 124], tag: 'hanging', anchor: [32, 24], h: 124, layer: 'back', on: 'wall', box: [6, 0, 58, 121] }",
      "    : { ...c, rect: [x, %d + y * 202, 64, 200], tag: 'banner', anchor: [32, 198], h: 200, layer: 'mid', on: 'ground', box: [6, 0, 58, 200] };" % (rows * 126 + 1),
      "}", ""]
open(p, 'w', encoding='utf8', newline='\n').write('\n'.join(L) + keep)
print(len(skins), sheet.size, env.size, os.path.getsize('assets/fx/lancer/banners.png'), os.path.getsize('assets/env/px/banners.webp'))

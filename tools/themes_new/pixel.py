"""Filter A: a theme's props and ladders redrawn on the heroes' pixel grid.

The hero art is one art pixel per world unit; the prop art is 1.3 to 3 times finer, so beside a hero it reads as a
different style. Each prop and ladder is therefore area-averaged down to ONE PIXEL PER WORLD UNIT (never coarser),
given a crisp alpha edge, lightly sharpened, and reduced to a 48-colour palette picked from its own pixels. Its colours
are kept as they are: no grading, no tint, no outline, no rim. The results are packed per theme under assets/env/px/
and drawn doubled with hard pixels (`up`), the way the heroes are. Tiles, topper kits and materials already sit on
this grid and are drawn straight from their source sheets (refs.py).
Used by gen.py; `python3 tools/themes_new/gen.py` rewrites the sheets and src/data/themes.js.
"""
import os
import numpy as np
from PIL import Image, ImageFilter
from lib import ASSETS, crop as crop_sprite, flame_of, shrink_lantern

COLORS = 48                 # palette size per sprite
UP = 2                      # the game draws these doubled, pixels kept hard
PAGE = 2048
OUT = os.path.join(ASSETS, 'env', 'px')


def to_grid(im, tw, th, cut=0.5):
    """area-average an RGBA image (premultiplied, so edges do not go grey) to tw x th with a hard alpha edge."""
    a = np.asarray(im).astype(np.float32) / 255.0
    pm = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1)
    out = np.stack([np.asarray(Image.fromarray(pm[..., c]).resize((tw, th), Image.BOX)) for c in range(4)], -1)
    al = out[..., 3:]; rgb = np.where(al > 1e-4, out[..., :3] / np.maximum(al, 1e-4), 0)
    return np.concatenate([np.clip(rgb, 0, 1), (al >= cut).astype(np.float32)], -1)


def sharpen(arr, pct=70):
    im = Image.fromarray((arr[..., :3] * 255 + 0.5).astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=1, percent=pct, threshold=2))
    return np.concatenate([np.asarray(im).astype(np.float32) / 255.0, arr[..., 3:]], -1)


def palette(arr, n=COLORS):
    """reduce the opaque pixels to n colours chosen from the sprite itself (median cut, refined)."""
    op = arr[..., 3] > 0.5; px = arr[..., :3][op]
    if len(px) == 0: return arr
    strip = Image.fromarray((px[None] * 255 + 0.5).astype(np.uint8), 'RGB')
    q = strip.quantize(colors=n, method=Image.Quantize.MEDIANCUT, kmeans=4, dither=Image.Dither.NONE)
    pal = np.asarray(q.getpalette()[:n * 3], np.float32).reshape(-1, 3) / 255.0
    idx = ((px[:, None, :] - pal[None]) ** 2).sum(2).argmin(1)
    out = arr.copy(); out[..., :3][op] = pal[idx]; return out


def filter_a(im, tw, th, cut=0.5):
    a8 = (np.clip(palette(sharpen(to_grid(im, tw, th, cut))), 0, 1) * 255 + 0.5).astype(np.uint8)
    a8[a8[..., 3] == 0] = 0
    return a8


def opaque_box(a8):
    m = a8[..., 3] > 0
    ys, xs = np.nonzero(m.any(1))[0], np.nonzero(m.any(0))[0]
    if not len(ys): return [0, 0, int(a8.shape[1]), int(a8.shape[0])]
    return [int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1]


class Baker:
    def __init__(self, theme):
        self.theme = theme; self.items = []; self.cache = {}

    def prop(self, sid, h, anchor, head=None, lit=False):
        """a prop drawn h world units tall = h pixels tall; anchor in source px -> grid px. head = a lamp post's
        lantern resized (lib.shrink_lantern) before the redraw; lit = also note where its flame is ([x, y, r])."""
        key = (sid, h, head)
        if key in self.cache: return self.cache[key]
        src = crop_sprite(sid); tw, th = max(1, round(src.width * h / src.height)), max(1, round(h))
        if head:
            cut = shrink_lantern(src, head)
            if cut is None: print('  (no lantern found on', sid, '- left as it is)')
            else: src = cut
        a8 = filter_a(src, tw, th)
        ref = {'anchor': [round(anchor[0] * tw / src.width), round(anchor[1] * th / src.height)], 'box': opaque_box(a8), 'up': UP}
        if lit:
            f = flame_of(a8)
            if f: ref['flame'] = [round(f[0]), round(f[1]), round(f[2])]
        self.items.append((a8, ref)); self.cache[key] = ref; return ref

    def ladder(self, sid, width=44):
        """a ladder as one seamless repeating piece (one rung period, cut from rung to rung in the source), `width`
        pixels = world units wide, so climbs never show a seam, a gap or a doubled rung."""
        src = crop_sprite(sid); a = np.asarray(src)[..., 3] > 40
        cols = np.nonzero(a.any(0))[0]; W = cols[-1] - cols[0] + 1
        rung = a[:, cols[0]:cols[-1] + 1].sum(1) / W > 0.55
        starts = [y for y in range(1, len(rung)) if rung[y] and not rung[y - 1]]
        d = np.diff(starts) if len(starts) > 2 else np.array([])
        if len(d) >= 2:
            P = int(np.median(d)); good = [j for j in range(len(d)) if abs(d[j] - P) <= 2]
            j = good[len(good) // 2]; y0 = starts[j] - P // 2
        else:
            P = max(8, src.height // 4); y0 = (src.height - P) // 2
        y0 = int(max(0, min(src.height - P, y0)))
        seg = src.crop((0, y0, src.width, y0 + P))
        tw, th = max(6, round(width)), max(4, round(P * width / src.width))
        a8 = filter_a(seg, tw, th, cut=0.4)
        box = opaque_box(a8)
        ref = {'ap': 1, 'up': UP, 'w': tw, 'period': th, 'box': [box[0], 0, box[2], th]}
        self.items.append((a8, ref)); return ref

    def pack(self):
        """shelf-pack every image into sheets of at most PAGE x PAGE; fill src/rect into the refs; write webp files."""
        os.makedirs(OUT, exist_ok=True)
        order = sorted(range(len(self.items)), key=lambda i: -self.items[i][0].shape[0])
        pages = [[]]; x = y = rowh = 0; pad = 2
        for i in order:
            h, w = self.items[i][0].shape[:2]
            if x + w + pad > PAGE: x = 0; y += rowh + pad; rowh = 0
            if y + h + pad > PAGE: pages.append([]); x = y = rowh = 0
            pages[-1].append((i, x + 1, y + 1)); x += w + pad; rowh = max(rowh, h)
        for pn, pl in enumerate(pages):
            H = max(y + self.items[i][0].shape[0] + 2 for i, x, y in pl)
            W = max(x + self.items[i][0].shape[1] + 2 for i, x, y in pl)
            sheet = np.zeros((H, W, 4), np.uint8)
            name = f'{self.theme}_{pn}.webp'
            for i, x, y in pl:
                a8, ref = self.items[i]; h, w = a8.shape[:2]; sheet[y:y + h, x:x + w] = a8
                ref['src'] = 'env/px/' + name; ref['rect'] = [x, y, w, h]
            Image.fromarray(sheet, 'RGBA').save(os.path.join(OUT, name), lossless=True, quality=100, method=6)
        return len(pages)

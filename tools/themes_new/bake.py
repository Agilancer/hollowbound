"""Bake a theme's environment art onto one pixel grid in Velscour's palette.

Every prop, ledge, bridge, ladder and tile a theme uses is cut from its source sheet, scaled to its in-game size at
AP world units per art pixel (the art bible's 'bigger clusters for the world than for the characters'), hard-edged
(no soft alpha fringe), colour-graded (muted, cool shadows / warm lights), quantised to a small per-sprite palette
pulled toward the master ramps, cleaned of orphan pixels, and given the moonlit rim on its back-right edge. The
results are packed into a few sheets per theme under assets/env/baked/ and referenced from src/data/themes.js.
Used by gen.py; `python3 tools/themes_new/gen.py` re-bakes everything.
"""
import os, math
import numpy as np
from PIL import Image
from lib import ASSETS, crop as crop_sprite, image, TOPPER_KITS, MATERIALS, frame_crop

AP = 2                      # world units per art pixel
PAGE = 2048
OUT = os.path.join(ASSETS, 'env', 'baked')

# Velscour master palette (docs/art_style/01_VELSCOUR_ART_BIBLE.md section 6), the ramps world art may draw from.
RAMPS = '''07060a 100c14 1a1220|0e1016 1c2230 2e3747 46526a 6a7891 98a6bc d0d9e6|08080c 13131c 20202e 323246 4c4c66 76769a
1a1006 3a240c 63401a 8e6427 b98e3c dcbf6a f4e3a6|0e1412 1c2a26 2e4640 46665c 6a8c7e 9ab8a6|12060a 2a0c14 4a1420 6e1e2a 962c34 c04848
0a0a18 161a34 242c52 34406e 4c5c92 7084b8|0c1208 1a2612 2c3e1c 44582a 62763a 8e9c56|120c08 261a10 3e2a1a 5a3e26 7a5636 9e7650
16130f 2c2720 4a4236 6c6252 948870 bcb096|1c1812 3a3226 5e5442 8a7e66 b4a88c ddd2b6 f2ecda|121212 262422 3e3a36 5c5650 827a70 aaa094
101410 20281e 3a4436 58624e 7a846a a6ac8c|2a0800 5c1200 9a2a00 d45208 f68a1c ffc458 fff2b8|0c0a24 20185a 3a2c96 5c4cd0 8a7cf0 c4bcff
0a1620 16303e 285468 3e7c94 66a8c0 a6d8e6 e6f6fa|0e1206 1e2a0a 36480e 56701a 80a02a b8d050|2a2008 5a4814 9a8428 d4bc48 f2e08a fffae0'''
MASTER = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in RAMPS.replace('|', ' ').split()], dtype=np.float32) / 255.0
RIM = np.array([0x9f, 0xb4, 0xd4], dtype=np.float32) / 255.0
SHADOW_TINT = np.array([0x24, 0x2c, 0x52], dtype=np.float32) / 255.0      # night indigo
LIGHT_TINT = np.array([0xdc, 0xbf, 0x6a], dtype=np.float32) / 255.0       # reliquary gold

DEFAULT_GRADE = dict(sat=0.8, contrast=1.06, value=0.94, split=0.14, snap=0.3, colors=22, rim=0.32)


def _lin_luma(rgb):
    return rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


def grade(rgb, g):
    """rgb: (n,3) 0..1. Muted, a touch of contrast, cool indigo shadows and warm gilt lights (art bible section 4.3)."""
    y = _lin_luma(rgb)[:, None]
    rgb = y + (rgb - y) * g['sat']
    rgb = (rgb - 0.42) * g['contrast'] + 0.42
    rgb = rgb * g['value']
    y = np.clip(_lin_luma(rgb)[:, None], 0, 1)
    sh = (1 - y) ** 2 * g['split']; hi = y ** 2 * g['split'] * 0.7
    rgb = rgb * (1 - sh) + SHADOW_TINT * sh * (0.6 + y)
    rgb = rgb * (1 - hi) + LIGHT_TINT * hi
    if 'tint' in g: rgb = rgb * np.array(g['tint'], dtype=np.float32)
    return np.clip(rgb, 0, 1)


def kmeans(x, k, iters=12, seed=7):
    n = len(x)
    if n <= k: return x.copy(), np.arange(n)
    rs = np.random.RandomState(seed)
    if n > 5000:                       # fit on a sample, then label everything
        c, _ = kmeans(x[rs.choice(n, 5000, replace=False)], k, iters, seed)
        return c, ((x[:, None, :] - c[None]) ** 2).sum(2).argmin(1)
    # k-means++ seeding
    c = [x[rs.randint(n)]]
    d2 = ((x - c[0]) ** 2).sum(1)
    for _ in range(1, k):
        tot = d2.sum()
        c.append(x[rs.choice(n, p=d2 / tot)] if tot > 1e-9 else x[rs.randint(n)])
        d2 = np.minimum(d2, ((x - c[-1]) ** 2).sum(1))
    c = np.array(c)
    for _ in range(iters):
        lab = ((x[:, None, :] - c[None]) ** 2).sum(2).argmin(1)
        for j in range(k):
            m = lab == j
            if m.any(): c[j] = x[m].mean(0)
    lab = ((x[:, None, :] - c[None]) ** 2).sum(2).argmin(1)
    return c, lab


def snap(pal, s):
    """pull each palette colour part of the way to its nearest master-ramp colour (weighted toward hue/value match)."""
    d = ((pal[:, None, :] - MASTER[None]) ** 2).sum(2)
    near = MASTER[d.argmin(1)]
    return pal * (1 - s) + near * s


def downscale(im, tw, th):
    """area-average an RGBA image (premultiplied, so edges do not go grey) to tw x th; nearest when enlarging."""
    if tw >= im.width and th >= im.height: return np.asarray(im.resize((tw, th), Image.NEAREST)).astype(np.float32) / 255.0
    a = np.asarray(im).astype(np.float32) / 255.0
    pm = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1)
    out = np.zeros((th, tw, 4), np.float32)
    for c in range(4):
        out[..., c] = np.asarray(Image.fromarray(pm[..., c]).resize((tw, th), Image.BOX))
    al = out[..., 3:]
    rgb = np.where(al > 1e-4, out[..., :3] / np.maximum(al, 1e-4), 0)
    return np.concatenate([np.clip(rgb, 0, 1), al], -1)


def pixelize(arr, g, wrap=False, rim=True, cut=0.42, mode=False):
    """arr (h,w,4) float 0..1 -> uint8 RGBA: hard alpha, graded, quantised, orphans removed, moonlit rim."""
    h, w = arr.shape[:2]
    op = arr[..., 3] >= cut
    rgb = arr[..., :3].copy()
    px = rgb[op]
    if len(px) == 0: return np.zeros((h, w, 4), np.uint8)
    px = grade(px, g)
    k = g['colors'] + (8 if op.sum() > 14000 else 0)
    # cluster in a space where value matters a little more than hue
    wts = np.array([1.0, 1.25, 0.8], np.float32)
    pal, lab = kmeans(px * wts, k)
    pal = snap(np.clip(pal / wts, 0, 1), g['snap'])
    idx = np.full((h, w), -1, np.int32); idx[op] = lab
    # orphans: a pixel with no same-colour 4-neighbour takes the commonest colour of its 8 neighbours
    def nb(a, dy, dx):
        if wrap: return np.roll(np.roll(a, dy, 0), dx, 1)
        b = np.full_like(a, -1); ys = slice(max(dy, 0), h + min(dy, 0)); yd = slice(max(-dy, 0), h + min(-dy, 0))
        xs = slice(max(dx, 0), w + min(dx, 0)); xd = slice(max(-dx, 0), w + min(-dx, 0)); b[ys, xs] = a[yd, xd]; return b
    four = [nb(idx, 1, 0), nb(idx, -1, 0), nb(idx, 0, 1), nb(idx, 0, -1)]
    lonely = op & np.all([f != idx for f in four], axis=0)
    if lonely.any():
        eight = np.stack(four + [nb(idx, 1, 1), nb(idx, -1, -1), nb(idx, 1, -1), nb(idx, -1, 1)], -1)
        for (y, x) in zip(*np.nonzero(lonely)):
            v = eight[y, x]; v = v[v >= 0]
            if len(v): idx[y, x] = np.bincount(v).argmax()
    if mode:
        # 3x3 majority: quiet surfaces read as a few calm shapes, not camouflage noise
        st = np.stack([nb(idx, dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)])
        cnt = np.stack([(st == j).sum(0) for j in range(len(pal))])
        m2 = cnt.argmax(0); idx = np.where(op, m2, idx)
    out = np.zeros((h, w, 4), np.float32)
    out[op, :3] = pal[idx[op]]; out[op, 3] = 1
    if rim and g['rim'] > 0 and not wrap:
        # 1 AP cold rim on the edges that face right / up-right, broken into short segments, upper 80% of the shape
        right = op & ~nb(op.astype(np.int32), 0, -1).astype(bool)
        ys = np.nonzero(op.any(1))[0]
        if len(ys):
            top, bot = ys[0], ys[-1]
            rows = np.arange(h)[:, None]
            m = right & (rows < top + (bot - top) * 0.8) & ((rows // 3) % 4 != 3)
            out[m, :3] = out[m, :3] * (1 - g['rim']) + RIM * g['rim']
    return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)


def opaque_box(a8):
    m = a8[..., 3] > 0
    ys, xs = np.nonzero(m.any(1))[0], np.nonzero(m.any(0))[0]
    if not len(ys): return [0, 0, a8.shape[1], a8.shape[0]]
    return [int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1]


def period(profile, lo, hi):
    """best repeat length of a 1-D profile in [lo, hi] (normalised autocorrelation), and its score."""
    p = profile - profile.mean(); best, sc = None, -1
    for L in range(lo, min(hi, len(p) - 4) + 1):
        a, b = p[:-L], p[L:]
        den = math.sqrt((a * a).sum() * (b * b).sum()) or 1
        s = (a * b).sum() / den
        if s > sc + 0.02 or (best and s > sc - 0.01 and L % best == 0 and False): best, sc = L, s
    return best, sc


class Baker:
    def __init__(self, theme, grade_over=None):
        self.theme = theme; self.g = {**DEFAULT_GRADE, **(grade_over or {})}; self.items = []; self.cache = {}

    def _add(self, arr, ref):
        self.items.append((arr, ref)); return ref

    def prop(self, sid, h, anchor):
        """a ground/hang/wall prop drawn h world units tall; anchor in source px -> baked px."""
        key = ('p', sid, h)
        if key in self.cache: return self.cache[key]
        src = crop_sprite(sid); s = h / src.height / AP
        tw, th = max(1, round(src.width * s)), max(1, round(h / AP))
        a8 = pixelize(downscale(src, tw, th), self.g)
        ref = {'anchor': [round(anchor[0] * tw / src.width), round(anchor[1] * th / src.height)], 'box': opaque_box(a8)}
        self._add(a8, ref); self.cache[key] = ref; return ref

    def ledge(self, sid, top_y, thick=40, frac=0.16):
        """a ledge/bridge sprite as a 3-slice: left cap, a repeating middle, right cap. thick = world units from the
        walk line to the bottom of the main band."""
        src = crop_sprite(sid); a = np.asarray(src)[..., 3] > 40
        rows = np.nonzero(a.any(1))[0]; cov = a.sum(1) / max(1, a.any(0).sum())
        band = [y for y in range(top_y, rows[-1] + 1) if cov[y] > 0.5]
        body = (band[-1] if band else rows[-1]) - top_y + 1
        s = thick / max(8, body) / AP
        tw, th = max(8, round(src.width * s)), max(4, round(src.height * s))
        a8 = pixelize(downscale(src, tw, th), self.g)
        box = opaque_box(a8); x0, x1 = box[0], box[2]; W = x1 - x0
        cap = max(3, round(W * frac))
        mid0, mid1 = x0 + cap, x1 - cap
        lum = (a8[..., :3].astype(np.float32).mean(2) * (a8[..., 3] > 0))
        prof = lum[:, mid0:mid1].mean(0)
        lo = max(10, (mid1 - mid0) // 5)
        P, sc = period(prof, lo, max(lo + 1, (mid1 - mid0) // 2)) if mid1 - mid0 > lo * 2 else (None, 0)
        if P and P >= lo and sc > 0.6:
            c = (mid0 + mid1) // 2; seg = [c - P // 2, c - P // 2 + P]
        else:
            seg = [mid0, mid1]
        ref = {'top': round(top_y * th / src.height), 'capL': [x0, mid0], 'seg': seg, 'capR': [mid1, x1], 'box': box}
        return self._add(a8, ref)

    def ladder(self, sid, width=44):
        """a ladder as one seamless repeating piece (one rung period, cut from rung to rung in the source), so climbs
        never show a seam, a gap or a doubled rung."""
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
        y0 = max(0, min(src.height - P, y0))
        seg = src.crop((0, y0, src.width, y0 + P))
        s = width / src.width / AP
        tw, th = max(6, round(src.width * s)), max(4, round(P * s))
        a8 = pixelize(downscale(seg, tw, th), self.g, rim=False, cut=0.38)
        box = opaque_box(a8)
        ref = {'w': tw * AP, 'period': th * AP, 'box': [box[0], 0, box[2], th]}
        return self._add(a8, ref)

    def tile(self, tex, wrap=True, colors=None, kind='ground'):
        """a 128px seamless texture tile at half resolution (one art pixel = 2 world units), graded. Grounds sit a step
        below the characters in value; back walls are muted, low-contrast and majority-filtered so they recede."""
        im = image(tex['src']); x, y, w, h = tex['rect']; im = im.crop((x, y, x + w, y + h))
        g = dict(self.g); g['colors'] = colors or 24
        if kind == 'ground': g['value'] *= 0.84
        if kind == 'wall': g.update(sat=g['sat'] * 0.55, contrast=0.72, value=g['value'] * 0.8, colors=colors or 14)
        a8 = pixelize(downscale(im, w // AP, h // AP), g, wrap=True, rim=False, cut=0.0, mode=kind == 'wall')
        a8[..., 3] = 255
        return self._add(a8, {'scale': AP})


    # ---- the platform-topper kits (041-070) and pixel materials (071-090)
    KIT_PARTS = ['left_end_cap', 'right_end_cap', 'flat_turf_or_paving', 'weathered_flat', 'single_tile_flat', 'suspended_ledge', 'freestanding_landing']

    def kit(self, num):
        """a biome's topper kit on the art-pixel grid at its own world size (1 world unit per source pixel): caps, flats,
        the single flat, the suspended ledge and the landing, quantised TOGETHER (one palette, so the joins never show a
        colour step), plus its seamless material (wrapping) for blocks, bodies and columns. walk = walk line in art px."""
        K = TOPPER_KITS[num]; crops = []
        for n in self.KIT_PARTS:              # (native size: these are hand-pixelled at one world unit per pixel)
            a = K[n]; im = frame_crop(a['src'], a['frame'])
            crops.append((n, np.asarray(im).astype(np.float32) / 255.0))
        H = max(c[1].shape[0] for c in crops); W = sum(c[1].shape[1] + 3 for c in crops)
        big = np.zeros((H, W, 4), np.float32); x = 0; spans = []
        for n, arr in crops:
            h, w = arr.shape[:2]; big[:h, x:x + w] = arr; spans.append((n, x, w, h)); x += w + 3
        g = dict(self.g); g['colors'] = 28
        a8 = pixelize(big, g, rim=False)
        ref = {'walk': 4, 'ap': 1}
        for n, x, w, h in spans: ref[n] = self._add(a8[:h, x:x + w].copy(), {})
        sm = K['seamless_material']; im = frame_crop(sm['src'], sm['frame'])
        t = pixelize(downscale(im, im.width // AP, im.height // AP), {**self.g, 'colors': 18, 'value': self.g['value'] * 0.86}, wrap=True, rim=False, cut=0.0, mode=True); t[..., 3] = 255
        ref['seam'] = self._add(t, {'scale': AP})
        return ref

    def strip(self, mid):
        """one of the 071-080 toppers as a ground walk surface that repeats along x, at its own size (one world unit per
        pixel, like the kits). walk = the first row that is solid across most of its width."""
        m = MATERIALS[mid]; im = frame_crop(m['src'], m['frame']); a = np.asarray(im)[..., 3] > 40
        cov = a.sum(1) / max(1, a.shape[1]); rows = np.nonzero(cov >= 0.6)[0]
        top = int(rows[0]) if len(rows) else 0
        a8 = pixelize(np.asarray(im).astype(np.float32) / 255.0, dict(self.g, colors=24, value=self.g['value'] * 0.8, contrast=0.9, sat=self.g['sat'] * 0.85), rim=False)
        return self._add(a8, {'walk': top, 'w': im.width, 'ap': 1})

    def mat(self, mid, world=80, kind='ground'):
        """an 071-090 material tile (wraps both ways) at `world` units across, graded like the ground tiles."""
        m = MATERIALS[mid]; im = frame_crop(m['src'], m['frame']); n = max(8, round(world / AP))
        g = dict(self.g, colors=16); g['value'] *= 0.7 if kind == 'ground' else 0.72
        g.update(sat=g['sat'] * (0.55 if kind == 'wall' else 0.75), contrast=0.72 if kind == 'wall' else 0.82)
        t = pixelize(downscale(im, n, n), g, wrap=True, rim=False, cut=0.0, mode=True); t[..., 3] = 255
        return self._add(t, {'scale': AP})

    def pack(self):
        """shelf-pack every baked image into PAGE x PAGE sheets; fill src/rect into the refs; write webp files."""
        os.makedirs(OUT, exist_ok=True)
        order = sorted(range(len(self.items)), key=lambda i: -self.items[i][0].shape[0])
        pages = [[]]; x = y = rowh = 0; pad = 2
        for i in order:
            a8, ref = self.items[i]; h, w = a8.shape[:2]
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
                ref['src'] = 'env/baked/' + name; ref['rect'] = [x, y, w, h]
            Image.fromarray(sheet, 'RGBA').save(os.path.join(OUT, name), lossless=True, quality=100, method=4)
        return len(pages)

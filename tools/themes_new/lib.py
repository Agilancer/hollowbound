"""Shared helpers for the theme generator: sprite index, alpha analysis, anchors."""
import json, os, functools
import numpy as np
from PIL import Image
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
ASSETS = os.path.join(ROOT, 'assets')
SPR = json.load(open(os.path.join(ASSETS, 'env/new/sprites.json')))['sprites']
TILES_DOC = json.load(open(os.path.join(ASSETS, 'env/new/tiles.json')))
TILES = {t['id']: t for t in TILES_DOC['tiles']}
BY_ID = {s['id']: s for s in SPR}
BY_SHEET = {}
for s in SPR: BY_SHEET.setdefault((s['pack'], s['sheet']), []).append(s)

@functools.lru_cache(maxsize=64)
def image(src):
    return Image.open(os.path.join(ASSETS, src)).convert('RGBA')

@functools.lru_cache(maxsize=None)
def alpha(sid):
    s = BY_ID[sid]; x, y, w, h = s['rect']
    return np.asarray(image(s['src']).crop((x, y, x + w, y + h)))[:, :, 3] > 40

def crop(sid):
    s = BY_ID[sid]; x, y, w, h = s['rect']
    return image(s['src']).crop((x, y, x + w, y + h))

def ground_anchor(sid, sink=4):
    """bottom-centre of the lowest opaque band (the object's base), sunk a few px."""
    a = alpha(sid); h, w = a.shape
    rows = np.where(a.any(axis=1))[0]
    bot = int(rows[-1])
    band = a[max(0, bot - max(6, h // 14)):bot + 1]
    cols = np.where(band.any(axis=0))[0]
    cx = int(round((cols[0] + cols[-1]) / 2))
    return [cx, max(0, bot + 1 - sink)]

def top_anchor(sid, frac=0.6):
    """walkable top: first row from the top whose opaque coverage exceeds frac of the sprite's opaque width."""
    a = alpha(sid); h, w = a.shape
    cols = np.where(a.any(axis=0))[0]
    span = cols[-1] - cols[0] + 1
    cov = a.sum(axis=1) / float(span)
    idx = np.where(cov >= frac)[0]
    if len(idx) == 0: idx = np.where(cov >= cov.max() * 0.9)[0]
    return [int(round((cols[0] + cols[-1]) / 2)), int(idx[0]) + 2]

def hang_anchor(sid):
    a = alpha(sid); rows = np.where(a.any(axis=1))[0]; top = int(rows[0])
    cols = np.where(a[top:top + 6].any(axis=0))[0]
    return [int(round((cols[0] + cols[-1]) / 2)), top + 1]

def wall_anchor(sid):
    s = BY_ID[sid]; return [s['rect'][2] // 2, s['rect'][3] // 2]

# ---- lights: where a lit prop's flame is, and its lantern as a part that can be resized
def flame_of(px):
    """[x, y, r] of the lit part of an RGBA image (its brightest pixels: glass, flame, embers, crystal), or None."""
    px = np.asarray(px); op = px[..., 3] > 128
    if not op.any(): return None
    c = px[..., :3].astype(np.float32); hi = c.max(2); sat = (hi - c.min(2)) / np.maximum(hi, 1)
    v = hi * (0.3 + 0.7 * sat) * op          # bright AND coloured: a flame or lit glass, not a highlight on stone or iron
    ys, xs = np.nonzero(v >= max(0.88 * v.max(), np.percentile(v[op], 98)))
    if not len(xs): return None
    cx, cy = float(np.median(xs)), float(np.median(ys))          # (the median: stray highlights elsewhere do not pull it off the flame)
    near = (np.abs(xs - cx) < 0.2 * px.shape[1]) & (np.abs(ys - cy) < 0.2 * px.shape[0])
    if not near.any(): near[:] = True
    return [float(xs[near].mean()), float(ys[near].mean()), float(max(2.0, (near.sum() / np.pi) ** 0.5))]


def lantern_mask(px):
    """the hanging lantern of a lamp post: everything joined to the flame below the hook it hangs from (the first
    narrow neck above the flame). Returns (mask, hook_x, hook_y) or None when it cannot be told from the post."""
    a = px[..., 3] > 60; H, W = a.shape; f = flame_of(px)
    if f is None: return None
    fx, fy = int(round(f[0])), int(round(f[1]))
    def run(y, x):
        if not a[y, x]:
            c = [i for i in range(max(0, x - 8), min(W, x + 9)) if a[y, i]]
            if not c: return None
            x = min(c, key=lambda i: abs(i - x))
        l = x
        while l > 0 and a[y, l - 1]: l -= 1
        r = x
        while r < W - 1 and a[y, r + 1]: r += 1
        return l, r
    maxw, neck, x = 0, None, fx
    for y in range(fy, -1, -1):
        rr = run(y, x)
        if rr is None: neck = (x, y + 1); break
        w = rr[1] - rr[0] + 1; x = (rr[0] + rr[1]) // 2; maxw = max(maxw, w)
        if maxw >= 14 and w <= max(4, 0.3 * maxw): neck = (x, y); break
    if neck is None: return None
    ok = a.copy(); ok[:neck[1]] = False
    rr = run(fy, fx)
    if rr is None: return None
    m = np.zeros_like(a); m[fy, (rr[0] + rr[1]) // 2] = True
    while True:
        g = m.copy(); g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]; g &= ok
        if (g == m).all(): break
        m = g
    ys, xs = np.nonzero(m)
    if xs.max() - xs.min() > 0.62 * W or ys.max() >= np.nonzero(a.any(1))[0][-1] - 2: return None      # it ran into the post
    return m, neck[0], neck[1]


def shrink_lantern(im, s):
    """the same lamp post with its lantern s times the size, still hanging from its hook."""
    px = np.asarray(im).copy(); r = lantern_mask(px)
    if r is None: return None
    m, hx, hy = r
    head = px.copy(); head[~m] = 0; rest = px.copy(); rest[m] = 0
    ys, xs = np.nonzero(m); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    part = head[y0:y1, x0:x1].astype(np.float32) / 255.0
    pm = np.concatenate([part[..., :3] * part[..., 3:], part[..., 3:]], -1)
    tw, th = max(1, round((x1 - x0) * s)), max(1, round((y1 - y0) * s))
    sm = np.stack([np.asarray(Image.fromarray(pm[..., c]).resize((tw, th), Image.LANCZOS)) for c in range(4)], -1)
    al = np.clip(sm[..., 3:], 0, 1); rgb = np.where(al > 1e-3, np.clip(sm[..., :3], 0, 1) / np.maximum(al, 1e-3), 0)
    small = Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), al], -1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    out = Image.fromarray(rest, 'RGBA')
    out.alpha_composite(small, (int(round(hx - (hx - x0) * s)), int(hy)))
    return out


# ---- the platform-topper kits (sheets 041-070) and the pixel materials (071-090): assets/newgfx/Hollowbound_*
_TK = os.path.join(ASSETS, 'newgfx', 'Hollowbound_Platform_Toppers_041-070')
_MT = os.path.join(ASSETS, 'newgfx', 'Hollowbound_400_Unique_Pixel_Materials_071-090')
TOPPER_KITS, MATERIALS = {}, {}
if os.path.isdir(_TK):
    for s in json.load(open(os.path.join(_TK, 'atlas.json')))['sheets']:
        num = os.path.basename(s['texture'])[:3]
        TOPPER_KITS[num] = {a['name']: {**a, 'src': os.path.relpath(os.path.join(_TK, s['texture']), ASSETS)} for a in s['assets']}
if os.path.isdir(_MT):
    for s in json.load(open(os.path.join(_MT, 'atlas.json')))['sheets']:
        for p in s['pieces']:
            MATERIALS[p['id'].split('_')[0] + '_' + p['id'][-2:]] = {**p, 'kind': s['kind'], 'src': os.path.relpath(os.path.join(_MT, s['file']), ASSETS)}

def frame_crop(src, frame):
    x, y, w, h = frame
    return image(src).crop((x, y, x + w, y + h))

"""Where a theme's tiles, ledge art, topper kits and materials sit in the ORIGINAL art, for src/data/themes.js.

These pieces are drawn exactly as they were made: each is referenced in its own source sheet (assets/env/new,
assets/newgfx) at full resolution, with its own colours. Nothing here resamples, regrades or quantises a pixel: this
module only MEASURES the art (opaque bounds, walk lines, 3-slice cuts) and hands back {src, rect, ...} references.
Props and ladders are the exception: pixel.py redraws them on the heroes' pixel grid (filter A).
Used by gen.py; `python3 tools/themes_new/gen.py` rewrites src/data/themes.js.
"""
import math
import numpy as np
from lib import BY_ID, crop as crop_sprite, TOPPER_KITS, MATERIALS, frame_crop


def opaque_box(a):
    """[x0, y0, x1, y1] of a boolean mask's opaque pixels."""
    ys, xs = np.nonzero(a.any(1))[0], np.nonzero(a.any(0))[0]
    if not len(ys): return [0, 0, int(a.shape[1]), int(a.shape[0])]
    return [int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1]


def sprite_ref(sid, x=0, y=0, w=None, h=None):
    """a sprite of sprites.json (or a part of it, in the sprite's own pixels) in its source sheet."""
    s = BY_ID[sid]; sx, sy, sw, sh = s['rect']
    return {'src': s['src'], 'rect': [sx + x, sy + y, sw if w is None else w, sh if h is None else h]}


def sheet_ref(a):
    """a frame of a newgfx atlas (a topper-kit part or a material) in its source sheet."""
    return {'src': a['src'].replace('\\', '/'), 'rect': [int(v) for v in a['frame']]}


def period(profile, lo, hi):
    """best repeat length of a 1-D profile in [lo, hi] (normalised autocorrelation), and its score."""
    p = profile - profile.mean(); best, sc = None, -1
    for L in range(lo, min(hi, len(p) - 4) + 1):
        a, b = p[:-L], p[L:]
        den = math.sqrt((a * a).sum() * (b * b).sum()) or 1
        s = (a * b).sum() / den
        if s > sc + 0.02: best, sc = L, s
    return best, sc


def ledge(sid, top_y, thick=40, frac=0.16):
    """a ledge/bridge sprite as a 3-slice in its own pixels: left cap, a repeating middle, right cap. thick = world
    units from the walk line to the bottom of the main band; ap = world units per source pixel that gives."""
    px = np.asarray(crop_sprite(sid)); a = px[..., 3] > 40
    rows = np.nonzero(a.any(1))[0]; cov = a.sum(1) / max(1, a.any(0).sum())
    band = [y for y in range(top_y, rows[-1] + 1) if cov[y] > 0.5]
    body = (band[-1] if band else rows[-1]) - top_y + 1
    box = opaque_box(a); x0, x1 = box[0], box[2]; W = x1 - x0
    cap = max(3, round(W * frac))
    mid0, mid1 = x0 + cap, x1 - cap
    lum = px[..., :3].astype(np.float32).mean(2) * a
    prof = lum[:, mid0:mid1].mean(0)
    lo = max(10, (mid1 - mid0) // 5)
    P, sc = period(prof, lo, max(lo + 1, (mid1 - mid0) // 2)) if mid1 - mid0 > lo * 2 else (None, 0)
    if P and P >= lo and sc > 0.6:
        c = (mid0 + mid1) // 2; seg = [c - P // 2, c - P // 2 + P]
    else:
        seg = [mid0, mid1]
    return {**sprite_ref(sid), 'ap': round(thick / max(8, body), 4), 'top': int(top_y), 'capL': [x0, mid0], 'seg': seg, 'capR': [mid1, x1], 'box': box}


# ---- the platform-topper kits (041-070) and pixel materials (071-090): hand-pixelled at one world unit per pixel
KIT_PARTS = ['left_end_cap', 'right_end_cap', 'flat_turf_or_paving', 'weathered_flat', 'single_tile_flat', 'suspended_ledge', 'freestanding_landing']


def kit(num):
    """a biome's topper kit: caps, flats, the single flat, the suspended ledge and the landing, plus its seamless
    material (wrapping). walk = the walk line in px from the top of each part."""
    K = TOPPER_KITS[num]; ref = {'walk': 3, 'ap': 1}          # (a kit's top face is 6 to 8 rows deep: the line runs through its middle)
    for n in KIT_PARTS: ref[n] = sheet_ref(K[n])
    ref['seam'] = {'scale': 1, **sheet_ref(K['seamless_material'])}
    return ref


# Feet on the ground: the figures were drawn for an isometric game, so the walk line is not the top edge of the art but
# runs through the top FACE of a floor: FACE_UP rows of it lie behind the line and FACE_DOWN in front, and the game
# stands every figure with the line between its far and its near foot (src/gfx/sprites.js footAnchor).
FACE_UP, FACE_DOWN = 6, 8


def strip(mid):
    """one of the 071-080 toppers as a ground walk surface that repeats along x. walk = the walk line, FACE_UP rows
    below the first row that is solid across most of its width; lip = the row where its walked-on top face ends
    (FACE_DOWN below the line). A strip whose art has a deeper top face says so in spec.py: '73_17@13/27' = the line
    13 rows into a face 27 rows deep."""
    mid, _, ov = mid.partition('@'); up, face = (int(v) for v in ov.split('/')) if ov else (FACE_UP, FACE_UP + FACE_DOWN)
    m = MATERIALS[mid]; a = np.asarray(frame_crop(m['src'], m['frame']))[..., 3] > 40
    cov = a.sum(1) / max(1, a.shape[1]); rows = np.nonzero(cov >= 0.6)[0]; top = int(rows[0]) if len(rows) else 0
    return {'walk': top + up, 'lip': top + face, 'w': int(m['frame'][2]), 'ap': 1, **sheet_ref(m)}


def mat(mid):
    """an 071-090 material tile (wraps both ways); scale = world units per texel."""
    return {'scale': 1, **sheet_ref(MATERIALS[mid])}

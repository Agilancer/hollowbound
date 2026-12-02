#!/usr/bin/env python3
"""The Hollow's vermin, cut from Velscour's gilded critters (assets/sprites/critters) and turned: the gold goes out of
them, the body is charred black, and only what caught the light still burns red (the shell's glints, the moth's eyes).

    python3 tools/critters/bake.py /path/to/velscour [SHEET_OUT]      (needs numpy, Pillow)

Writes assets/fx/critters/critters.webp (64 px cells, 8 a row) + critters.json. Rows: the mite seen from the side
(walking a ledge), the mite seen from behind (climbing a ladder or a rope), the moth."""
import sys, os, json
import numpy as np
from PIL import Image
V = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = Image.open(os.path.join(V, 'assets/sprites/critters/critters.webp')).convert('RGBA')
meta = json.load(open(os.path.join(V, 'assets/sprites/critters/critters.json')))
C, COLS = meta['cell'], meta['cols']
def cell(i): return src.crop(((i % COLS) * C, (i // COLS) * C, (i % COLS) * C + C, (i // COLS) * C + C))
def turn(im, hot=0.62):
    a = np.asarray(im).astype(np.float32) / 255; lum = a[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    lo, hi = np.percentile(lum[a[..., 3] > 0.5], [8, 99]) if (a[..., 3] > 0.5).any() else (0, 1)
    t = np.clip((lum - lo) / max(hi - lo, 1e-3), 0, 1)
    body = np.stack([0.025 + 0.2 * t * t, 0.02 + 0.03 * t * t, 0.025 + 0.04 * t * t], -1)             # char
    k = np.clip((t - hot) / (1 - hot), 0, 1) ** 1.6                                        # what still burns
    ember = np.stack([np.ones_like(k), 0.03 + 0.34 * k * k, 0.02 + 0.12 * k * k], -1)
    rgb = body * (1 - k[..., None]) + ember * k[..., None]
    out = np.concatenate([rgb, a[..., 3:4]], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA')
S = meta['sets']
rows = [('walk', [S['scarab']['at'] + 3 * 6 + f for f in range(6)], 0.8),
        ('climb', [S['scarab']['at'] + 5 * 6 + f for f in range(6)], 0.78),
        ('moth', [S['moth']['at'] + 2 * 8 + f for f in range(8)], 0.66)]
N = 64
sheet = Image.new('RGBA', (8 * N, len(rows) * N)); out = {'cell': N, 'sets': {}}
for r, (name, ids, hot) in enumerate(rows):
    # one crop for the whole row (the tightest square that holds every frame), so nothing jitters
    frames = [cell(i) for i in ids]; box = None
    for f in frames:
        b = f.getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2; h = max(box[2] - box[0], box[3] - box[1]) / 2 + 3
    for i, f in enumerate(frames):
        g = turn(f.crop((round(cx - h), round(cy - h), round(cx + h), round(cy + h))), hot).resize((N, N), Image.LANCZOS)
        sheet.alpha_composite(g, (i * N, r * N))
    out['sets'][name] = {'row': r, 'frames': len(ids)}
os.makedirs(os.path.join(ROOT, 'assets/fx/critters'), exist_ok=True)
sheet.save(os.path.join(ROOT, 'assets/fx/critters/critters.webp'), lossless=True, method=6)
json.dump(out, open(os.path.join(ROOT, 'assets/fx/critters/critters.json'), 'w'))
if len(sys.argv) > 2:
    os.makedirs(sys.argv[2], exist_ok=True); b = Image.new('RGBA', sheet.size, (52, 48, 60, 255)); b.alpha_composite(sheet)
    b.resize((sheet.width * 3, sheet.height * 3), Image.NEAREST).convert('RGB').save(os.path.join(sys.argv[2], 'critters.png'))
print('critters', sheet.size, os.path.getsize(os.path.join(ROOT, 'assets/fx/critters/critters.webp')) // 1024, 'KB')

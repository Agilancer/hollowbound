"""What every kit piece stands on, and the kit's own post: so supports, blocks and stairs are cut from the same art as the walk.
usage: python3 tools/kits/piers.py [OUT]     (needs numpy, Pillow, node; writes src/data/kitpiers.js, check sheets into OUT)

piers: every part of a piece that reaches down below its deck (an arcade's piers, a trestle's legs, a bracket's toe, the root of a
rock): [x, w, yb] = a strip w wide that is solid for some rows above row yb. The game carries each one down to whatever lies under
it, so no arch or leg ever stops in the air. post: the kit's cleanest pier shaft [piece id, x, w, y0, yb] (rows y0..yb all solid):
columns under plain slabs, stepping blocks and stair masses are built from it."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); A = os.path.join(ROOT, 'assets')
K = json.loads(subprocess.check_output(['node', '-e', "import('" + os.path.join(ROOT, 'src/data/kits.js') + "').then(m=>console.log(JSON.stringify(m.KITS)))"]))
pages = {}
def px(r):
    if r['src'] not in pages: pages[r['src']] = np.asarray(Image.open(os.path.join(A, r['src'])).convert('RGBA'))
    X, Y, w, h = r['rect']; return pages[r['src']][Y:Y + h, X:X + w]
def piers_of(a, top, rgb=None, stone=False):
    h, w = a.shape; bot = np.full(w, -1)
    for x in range(w):
        ys = np.nonzero(a[:, x])[0]
        if len(ys): bot[x] = ys[-1]
    cov = a.sum(1) / max(1, w); rows = [y for y in range(top, h) if cov[y] >= 0.55]
    slab = rows[-1] if rows else min(h - 1, top + 12)
    slab = min(slab, top + 60)
    deck = None
    if rgb is not None:
        dk = rgb[top + 2:slab + 1][a[top + 2:slab + 1]]; deck = dk.mean(0) if len(dk) else None
    thr = slab + 7; out = []; mounts = []; prof = bot.astype(float).copy(); live = prof >= thr
    while live.any():
        x0 = int(np.argmax(np.where(live, prof, -1))); pk = prof[x0]
        l = x0
        while l > 0 and live[l - 1] and prof[l - 1] >= pk - 5: l -= 1
        r = x0
        while r < w - 1 and live[r + 1] and prof[r + 1] >= pk - 5: r += 1
        # its whole flank goes with it: down each side while the underside keeps rising away from the pier
        L = l
        while L > 0 and live[L - 1] and prof[L - 1] <= prof[L] + 1: L -= 1
        R = r
        while R < w - 1 and live[R + 1] and prof[R + 1] <= prof[R] + 1: R += 1
        valley = max(prof[L - 1] if L > 0 and live[L - 1] else thr, prof[R + 1] if R < w - 1 and live[R + 1] else thr)
        live[L:R + 1] = False
        if pk - valley < 10 and out: continue          # a ripple on something already found
        if pk - slab < (14 if stone else 22):
            # a corbel, a bracket or a beam end: not a leg, but the seat of one. A pillar of the kit's own stands under it.
            if not stone and pk - slab >= 8 and r - l + 1 >= 8:
                tip = rgb[max(top, int(pk) - 8):int(pk) + 1, l:r + 1][a[max(top, int(pk) - 8):int(pk) + 1, l:r + 1]] if rgb is not None else []
                red = len(tip) and deck is not None and tip.mean(0)[0] / max(1, tip.mean(0)[1]) > 1.3 and tip.mean(0)[0] / max(1, tip.mean(0)[1]) > 1.25 * deck[0] / max(1, deck[1])
                if not red: mounts.append([int((l + r) // 2), int(pk) + 1, int(r - l + 1), 0])
            continue
        cx = (l + r) // 2; yb = int(pk) + 1
        if rgb is not None:          # what hangs is not what holds: banners, rags and pale cloth are told from the deck by their colour
            tip = rgb[max(top, yb - 14):yb, l:r + 1][a[max(top, yb - 14):yb, l:r + 1]]
            if len(tip) and deck is not None:
                t = tip.mean(0); lum = t @ [0.3, 0.59, 0.11]; dl = deck @ [0.3, 0.59, 0.11]
                dsat = (deck.max() - deck.min()) / max(1, deck.max())
                if t[0] / max(1, t[1]) > 1.3 and t[0] / max(1, t[1]) > 1.25 * deck[0] / max(1, deck[1]): continue
        # a strip at least 16 wide that is solid above yb: climb until the piece is that wide there
        y = yb - 1; x1, x2 = l, r
        while y > top + 2:
            row = a[y]; s = cx
            if not row[s]:
                near = np.nonzero(row[max(0, cx - 12):cx + 13])[0]
                if not len(near): y -= 1; continue
                s = max(0, cx - 12) + int(near[np.argmin(np.abs(near - 12))])
            x1 = s
            while x1 > 0 and row[x1 - 1]: x1 -= 1
            x2 = s
            while x2 < w - 1 and row[x2 + 1]: x2 += 1
            if x2 - x1 + 1 >= 16: break
            y -= 1
        if x2 - x1 + 1 < 16: continue
        if not stone and r - l + 1 < 9 and (yb - 1 - y) > 22: continue          # a strand (a vine, a chain, a lantern), not a leg
        if not stone and (r - l + 1) < 0.5 * min(x2 - x1 + 1, 44):          # it ends in a point (a pendant, a finial): a pillar stands under the body above the point, over it
            mounts.append([int((x1 + x2) // 2), int(y) + 1, int(x2 - x1 + 1), 1]); continue
        if x2 - x1 + 1 > 56: c = min(max(cx, x1 + 22), x2 - 22); x1, x2 = c - 22, c + 22          # (a mass, not a leg: a 45-wide root of it)
        # down again: the lowest row at which that whole strip is still solid
        yy = y
        while yy + 1 < h and a[yy + 1, x1:x2 + 1].all(): yy += 1
        up = yy
        while up > top and a[up - 1, x1:x2 + 1].all(): up -= 1
        if yy - up < 6: continue
        out.append([int(x1), int(x2 - x1 + 1), int(yy + 1), int(yy - up)])
    # one pillar a terminal: of the pendant seats that crowd one another, the widest body wins
    fr = sorted([m for m in mounts if m[3]], key=lambda m: -m[2]); keep = []
    for m in fr:
        if all(abs(m[0] - k[0]) > 46 for k in keep): keep.append(m)
    mounts = [m for m in mounts if not m[3]] + keep
    out.sort(); mounts.sort(); return out, int(slab), mounts
P = {}; M = {}; MAT = {}; POST = {}; sheet = []
for b, k in K.items():
    cands = []
    def one(r, ty):
        im0 = px(r); a = im0[..., 3] > 110
        R_, G_, B_ = (im0[..., k].astype(float) for k in range(3))
        t0 = r.get('top', 0) + 8; dkm = im0[t0:][a[t0:]][:, :3].astype(float)          # the body under the walk: what it is built of
        dk = dkm.mean(0) if len(dkm) else np.array([90., 90., 90.]); sat = (dk.max() - dk.min()) / max(1, dk.max())
        MAT[r['id']] = 'w' if sat >= 0.3 and dk[0] > dk[2] * 1.45 else 's'
        cloth = (R_ > 1.4 * G_) & (R_ > 70) & (R_ / np.maximum(1, G_) > 1.25 * dk[0] / max(1, dk[1]))          # banners and pennants
        water = (B_ > R_ * 1.25) & (B_ >= G_ * 0.98) & (R_ * 0.3 + G_ * 0.59 + B_ * 0.11 > 95)                    # a spout's falling water
        lum_ = R_ * 0.3 + G_ * 0.59 + B_ * 0.11; mx_ = np.maximum(np.maximum(R_, G_), B_); mn_ = np.minimum(np.minimum(R_, G_), B_)
        rag = (lum_ > 150) & ((mx_ - mn_) / np.maximum(1, mx_) < 0.3) if MAT[r['id']] == 'w' else np.zeros_like(a)          # pale rags on timber
        a = a & ~cloth & ~water & ~rag; ps, slab, ms = piers_of(a, r.get('top', 0), im0[..., :3].astype(float), ty == 'stones'); P[r['id']] = ps; M[r['id']] = ms; sheet.append((b, ty, r, ps, slab, ms))
        if ty in ('spans', 'plats'):
            for x, w, yb, sh in ps:
                if 16 <= w <= 60 and sh >= 14: cands.append(((40 if ty == 'spans' else 0) + min(sh, 40) - abs(w - 28) * 0.5, r['id'], x, w, yb - min(sh, 64), yb))
    for ty in ('spans', 'plats', 'stones'):
        for r in k.get(ty, []): one(r, ty)
    for m in k.get('mods', []):
        for r in [m['L'], m['R'], *m['M']]: one(r, 'mods')
    if cands: c = max(cands); POST[b] = {'id': c[1], 'x': c[2], 'w': c[3], 'y0': c[4], 'yb': c[5]}
with open(os.path.join(ROOT, 'src/data/kitpiers.js'), 'w') as f:
    f.write('// GENERATED by tools/kits/piers.py from the kit pages - re-run it after a re-bake, do not edit.\n')
    f.write('// PIERS: what each walked piece stands on, [x, w, yb, sh] (a strip solid for sh rows above row yb), carried down to the floor by gfx/kits.js.\n')
    f.write('// POST: each kit\'s own pier shaft (rows y0..yb of piece id): its columns, stepping blocks and stair masses are cut from it.\n')
    f.write('export const PIERS = {\n')
    for i, p in P.items():
        if p: f.write('  %s: %s,\n' % (json.dumps(i), json.dumps(p, separators=(', ', ': '))))
    f.write('};\n// MOUNTS: where a pillar belongs under a piece, [x, yb, w, kind]: 0 = a corbel or bracket (the pillar stands under it, behind), 1 = an end that\n// finishes in a pendant (the pillar stands under the body above the point and covers it).\nexport const MOUNTS = {\n')
    for i, p in M.items():
        if p: f.write('  %s: %s,\n' % (json.dumps(i), json.dumps(p, separators=(', ', ': '))))
    f.write('};\n// MAT: what a piece is built of, by its deck: w = timber, s = stone. A map keeps to one (gfx/kits.js), so stone never stands on timber.\nexport const MAT = ' + json.dumps(MAT, separators=(', ', ': ')) + ';\nexport const POST = {\n')
    for b, p in POST.items(): f.write('  %s: %s,\n' % (b, json.dumps(p, separators=(', ', ': '))))
    f.write('};\n')
print(len(P), 'pieces,', sum(1 for p in P.values() if p), 'with piers;', len(POST), 'kits with a post; none:', [b for b in K if b not in POST])
if len(sys.argv) > 1:
    od = sys.argv[1]; os.makedirs(od, exist_ok=True); cur = None; im = None
    def flush():
        if im is not None: im.crop((0, 0, 2000, min(4000, y + rh + 24))).save(os.path.join(od, cur + '.png'))
    for b, ty, r, ps, slab, ms in sheet:
        if b != cur:
            flush(); cur = b; im = Image.new('RGB', (2000, 4000), (58, 52, 76)); d = ImageDraw.Draw(im); x = y = 6; rh = 0
        w, h = r['w'], r['h']
        if x + w + 16 > 2000: x = 6; y += rh + 26; rh = 0
        if y + h + 30 > 4000: continue
        s = Image.fromarray(px(r)); im.paste(s, (x, y), s); d.line((x, y + r.get('top', 0), x + w, y + r.get('top', 0)), fill=(255, 60, 60))
        for X, W, yb, sh in ps: d.rectangle((x + X, y + yb, x + X + W - 1, y + yb + 5), fill=(80, 255, 80)); d.line((x + X, y + yb - sh, x + X, y + yb), fill=(80, 255, 80))
        for cx, yb, mw, fr in ms: d.rectangle((x + cx - 6, y + yb, x + cx + 6, y + yb + 4), fill=(90, 160, 255))
        pp = POST.get(b)
        if pp and pp['id'] == r['id']: d.rectangle((x + pp['x'], y + pp['y0'], x + pp['x'] + pp['w'] - 1, y + pp['yb']), outline=(255, 255, 0))
        d.text((x, y + h + 8), f"{ty[:2]} {r['id']}", fill=(255, 255, 160)); x += w + 16; rh = max(rh, h + 12)
    flush()

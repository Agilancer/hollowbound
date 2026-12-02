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
            if y > slab + 6: mounts.append([int((x1 + x2) // 2), int(y) + 1, int(x2 - x1 + 1), 1])          # (a strand hanging from the slab itself is no seat)
            continue
        def run(yq, c):
            row = a[yq]
            if not row[c]:
                near = np.nonzero(row[max(0, c - 10):c + 11])[0]
                if not len(near): return None
                c = max(0, c - 10) + int(near[np.argmin(np.abs(near - 10))])
            u = c
            while u > 0 and row[u - 1]: u -= 1
            v = c
            while v < w - 1 and row[v + 1]: v += 1
            return u, v
        if x2 - x1 + 1 > 56:          # a mass, not a leg: a 45-wide root of it, as it is
            c = min(max(cx, x1 + 22), x2 - 22); x1, x2 = c - 22, c + 22; yy = y
            while yy + 1 < h and a[yy + 1, x1:x2 + 1].mean() > 0.9: yy += 1
            up = yy
            while up > top and a[up - 1, x1:x2 + 1].mean() > 0.9: up -= 1
            if yy - up >= 6: out.append([int(x1), int(x2 - x1 + 1), int(yy + 1), int(yy - up), 0, int(x1), int(x2 - x1 + 1)])
            continue
        # a leg: its foot (a flared base, if it has one) and the shaft above it
        tip = y
        while tip + 1 < h and a[tip + 1, x1 + 2:x2 - 1].mean() > 0.9: tip += 1          # (the foot ends where it is still its full width: a rounded or pointed tip below that is trimmed)
        yb = tip + 1; b1, b2 = x1, x2; bw = b2 - b1 + 1; bh = 0; s1, s2 = b1 + 2, b2 - 2
        for k in range(2, 34):
            rr = run(tip - k, cx) if tip - k > top + 4 else None
            if rr is None: break
            if rr[1] - rr[0] + 1 <= bw - 6 and rr[1] - rr[0] + 1 >= 12:          # it has narrowed: the base ends here (take the narrowest of the next rows as the shaft)
                best = rr
                for k2 in range(k, min(k + 14, tip - top - 4)):
                    r2 = run(tip - k2, cx)
                    if r2 and 12 <= r2[1] - r2[0] + 1 < best[1] - best[0] + 1: best = r2
                bh = k; s1, s2 = best; break
            if rr[1] - rr[0] + 1 > bw + 10: break
        sy = tip - bh; up = sy
        while up > top + 2 and a[up - 1, s1:s2 + 1].mean() > 0.9: up -= 1
        sh = sy - up
        if sh < 6 or s2 - s1 + 1 < 12: continue
        out.append([int(s1), int(s2 - s1 + 1), int(yb), int(sh), int(bh), int(b1), int(bw)])
    # one pillar a terminal: of the pendant seats that crowd one another, the widest body wins
    fr = sorted([m for m in mounts if m[3]], key=lambda m: -m[2]); keep = []
    for m in fr:
        if all(abs(m[0] - k[0]) > 46 for k in keep): keep.append(m)
    mounts = [m for m in mounts if not m[3]] + keep
    out.sort(); mounts.sort(); return out, int(slab), mounts
P = {}; M = {}; MAT = {}; WF = {}; DKW = {}; WOODM = {}; PM = {}; POUR = {}; POST = {}; POSTS = {}; COL = {}; BODY = {}; THICK = {}; LOW = {}; sheet = []
for b, k in K.items():
    cands = []; posts = []
    def one(r, ty):
        im0 = px(r); a = im0[..., 3] > 110
        R_, G_, B_ = (im0[..., k].astype(float) for k in range(3))
        t0 = r.get('top', 0) + 8; dkm = im0[t0:][a[t0:]][:, :3].astype(float)          # the body under the walk: what it is built of
        dk = dkm.mean(0) if len(dkm) else np.array([90., 90., 90.]); sat = (dk.max() - dk.min()) / max(1, dk.max())
        a0 = im0[..., 3] > 110; mx0 = np.maximum(np.maximum(R_, G_), B_); mn0 = np.minimum(np.minimum(R_, G_), B_)
        sat0 = (mx0 - mn0) / np.maximum(1, mx0)
        wood = a0 & (((R_ > B_ * 1.4) & (sat0 > 0.28) & (R_ > 45)) | ((R_ > B_ * 1.22) & (sat0 > 0.18) & (mx0 < 115) & (R_ > 30))) & ~((R_ > 2.0 * G_) & (R_ > 70))          # brown (dark timber is barely so), not red cloth
        tp = r.get('top', 0); body = a0.copy(); body[:tp + 6] = False
        WF[r['id']] = round(float(wood[body].mean()) if body.any() else 0, 2)
        dkk = a0.copy(); dkk[:tp] = False; dkk[tp + 14:] = False; DKW[r['id']] = round(float(wood[dkk].mean()) if dkk.any() else 0, 2); WOODM[r['id']] = wood
        MAT[r['id']] = 'w' if WF[r['id']] >= 0.34 else 's'
        # what is UNDER its deck (the lower half of its body): a timber-topped stone arch is stone where a pillar meets it
        low = body.copy(); ys_ = np.nonzero(body.any(1))[0]
        if len(ys_): low[:int(ys_[0] + (ys_[-1] - ys_[0]) * 0.45)] = False
        LOW[r['id']] = ['w' if (low.any() and float(wood[low].mean()) >= 0.34) else 's', [int(v) for v in im0[..., :3][low].mean(0)] if low.any() else [90, 90, 90]]
        COL[r['id']] = [int(v) for v in im0[..., :3][body].mean(0)] if body.any() else [90, 90, 90]
        # a solid block of its own body under the deck (a pillar of the very same stone or timber can be cut from it)
        bb = None
        # (never through a banner or a pennant: a pillar cut from it would carry the cloth down its middle)
        red0 = (R_ > 1.9 * G_) & (R_ > 1.9 * B_) & (R_ > 95)          # vivid cloth red only (ember-lit stone and red timber are not cloth)
        for y0b in range(tp + 5, min(a0.shape[0] - 12, tp + 46), 3):
            for x0b in range(6, a0.shape[1] - 30, 6):
                hb = 0
                while y0b + hb < a0.shape[0] and hb < 40 and a0[y0b + hb, x0b:x0b + 24].all() and not red0[y0b + hb, x0b:x0b + 24].any(): hb += 1
                if hb >= 12 and (bb is None or hb > bb[3] - bb[2]): bb = [x0b, 24, y0b, y0b + hb]
        if bb:
            # (what the block itself is: all timber, all stone, or a mix such as a stone coping on a timber beam, which is no pillar)
            blk = np.zeros_like(a0); blk[bb[2]:bb[3], bb[0]:bb[0] + 24] = True; wf = float(wood[blk].mean())
            bm_ = 'w' if wf >= 0.6 else 's' if wf <= 0.2 else 'x'
            BODY[r['id']] = [int(v) for v in bb] + [bm_] + [int(v) for v in im0[..., :3][blk].mean(0)]
        cloth = (R_ > 1.4 * G_) & (R_ > 70) & (R_ / np.maximum(1, G_) > 1.25 * dk[0] / max(1, dk[1]))          # banners and pennants
        water = (B_ > R_ * 1.45) & (B_ >= G_ * 0.98) & (B_ > 130) & (R_ * 0.3 + G_ * 0.59 + B_ * 0.11 > 105)        # a spout's falling water (bright and blue: not blue-grey stone)
        lum_ = R_ * 0.3 + G_ * 0.59 + B_ * 0.11; mx_ = np.maximum(np.maximum(R_, G_), B_); mn_ = np.minimum(np.minimum(R_, G_), B_)
        rag = (lum_ > 150) & ((mx_ - mn_) / np.maximum(1, mx_) < 0.3) if MAT[r['id']] == 'w' else np.zeros_like(a)          # pale rags on timber
        a = a & ~cloth & ~water & ~rag; ps, slab, ms = piers_of(a, r.get('top', 0), im0[..., :3].astype(float), ty == 'stones'); P[r['id']] = ps; M[r['id']] = ms; THICK[r['id']] = int(slab - r.get('top', 0)); sheet.append((b, ty, r, ps, slab, ms))
        # what its piers are made of (a stone pier may not stand on a timber deck), and where a spout's water ends in the air
        if ps:
            wm = WOODM[r['id']]; a1 = im0[..., 3] > 110; fr = []
            for X, W_, yb, sh, *_ in ps: reg = a1[max(0, yb - sh):yb, X:X + W_]; fr.append(float(wm[max(0, yb - sh):yb, X:X + W_][reg].mean()) if reg.any() else 0)
            PM[r['id']] = 'w' if np.mean(fr) >= 0.34 else 's'
        wb = np.full(water.shape[1], -1)
        for X in range(water.shape[1]):
            ys = np.nonzero(water[:, X] & (im0[:, X, 3] > 110))[0]
            if len(ys) >= 10: wb[X] = ys[-1]
        X = 0; pr = []
        while X < len(wb):
            if wb[X] < 0: X += 1; continue
            Z = X
            while Z + 1 < len(wb) and wb[Z + 1] >= 0 and abs(wb[Z + 1] - wb[X]) < 14: Z += 1
            if Z - X + 1 >= 5 and wb[X:Z + 1].min() > r.get('top', 0) + 30: pr.append([int(X), int(Z - X + 1), int(wb[X:Z + 1].min()) + 1, 24])
            X = Z + 1
        if pr: POUR[r['id']] = pr
        if ty in ('spans', 'plats'):
            for x, w, yb, sh, bh, *_ in ps:
                if 12 <= w <= 60 and sh >= 12:
                    cands.append(((40 if ty == 'spans' else 0) + min(sh, 40) - abs(w - 28) * 0.5, r['id'], x, w, yb - bh - min(sh, 64), yb - bh))
                    reg = im0[yb - bh - min(sh, 64):yb - bh, x:x + w]; m_ = reg[..., 3] > 110; wm_ = WOODM[r['id']][yb - bh - min(sh, 64):yb - bh, x:x + w]
                    if m_.any(): posts.append({'id': r['id'], 'x': x, 'w': w, 'y0': yb - bh - min(sh, 64), 'yb': yb - bh, 'm': 'w' if float(wm_[m_].mean()) >= 0.34 else 's', 'c': [int(v) for v in reg[..., :3][m_].mean(0)], 'q': round(min(sh, 40) - abs(w - 28) * 0.5, 1)})
    for ty in ('spans', 'plats', 'stones'):
        for r in k.get(ty, []): one(r, ty)
    for m in k.get('mods', []):
        for r in [m['L'], m['R'], *m['M']]: one(r, 'mods')
    if cands: c = max(cands); POST[b] = {'id': c[1], 'x': c[2], 'w': c[3], 'y0': c[4], 'yb': c[5]}
    best = {}
    for pp in posts:
        if pp['id'] not in best or pp['q'] > best[pp['id']]['q']: best[pp['id']] = pp
    POSTS[b] = sorted(best.values(), key=lambda v: -v['q'])[:14]
with open(os.path.join(ROOT, 'src/data/kitpiers.js'), 'w') as f:
    f.write('// GENERATED by tools/kits/piers.py from the kit pages - re-run it after a re-bake, do not edit.\n')
    f.write('// PIERS: what each walked piece stands on, [x, w, yb, sh, bh, bx, bw]: a shaft x..x+w solid for sh rows, over a foot bh rows high (bx..bx+bw) that ends at row yb, carried down to the floor by gfx/kits.js.\n')
    f.write('// POST: each kit\'s own pier shaft (rows y0..yb of piece id): its columns, stepping blocks and stair masses are cut from it.\n')
    f.write('export const PIERS = {\n')
    for i, p in P.items():
        if p: f.write('  %s: %s,\n' % (json.dumps(i), json.dumps(p, separators=(', ', ': '))))
    f.write('};\n// MOUNTS: where a pillar belongs under a piece, [x, yb, w, kind]: 0 = a corbel or bracket (the pillar stands under it, behind), 1 = an end that\n// finishes in a pendant (the pillar stands under the body above the point and covers it).\nexport const MOUNTS = {\n')
    for i, p in M.items():
        if p: f.write('  %s: %s,\n' % (json.dumps(i), json.dumps(p, separators=(', ', ': '))))
    f.write('};\n// MAT: what a piece is mostly built of: w = timber, s = stone (a map keeps to one: gfx/kits.js). DECK: timber-decked pieces (a stone pier does not\n// stand on one). PMAT: what its piers are. POUR: where a spout\'s water ends in the air [x, w, yb, sh]: it is carried down to the surface under it.\nexport const MAT = ' + json.dumps(MAT, separators=(', ', ': ')) + ';\nexport const DECK = ' + json.dumps({k: 'w' for k, v in DKW.items() if v >= 0.34}, separators=(', ', ': ')) + ';\nexport const PMAT = ' + json.dumps(PM, separators=(', ', ': ')) + ';\nexport const POUR = ' + json.dumps(POUR, separators=(', ', ': ')) + ';\nexport const POST = {\n')
    for b, p in POST.items(): f.write('  %s: %s,\n' % (b, json.dumps(p, separators=(', ', ': '))))
    f.write('};\n')
    f.write('// COL: a piece\'s mean body colour. BODY: a solid block of its own body [x, w, y0, y1]. POSTS: each kit\'s pier shafts with their material and colour:\n// a pillar is cut from the ledge\'s own pier, else from a shaft of the same material and nearest colour, else from the ledge\'s own body.\n')
    f.write('// LOW: what a piece is under its deck, [material, colour]: a pillar matches THAT (a plank-topped stone arch gets stone piers).\nexport const LOW = ' + json.dumps(LOW, separators=(',', ':')) + ';\n')
    f.write('// THICK: how deep a piece is solid under its walk line (a thin shelf does not carry masonry).\nexport const THICK = ' + json.dumps(THICK, separators=(',', ':')) + ';\nexport const COL = ' + json.dumps(COL, separators=(',', ':')) + ';\nexport const BODY = ' + json.dumps(BODY, separators=(',', ':')) + ';\nexport const POSTS = ' + json.dumps(POSTS, separators=(',', ':')) + ';\n')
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
        for X, W, yb, sh, bh, bx, bw in ps: d.rectangle((x + bx, y + yb, x + bx + bw - 1, y + yb + 5), fill=(80, 255, 80)); d.rectangle((x + X, y + yb - bh - sh, x + X + W - 1, y + yb - bh), outline=(80, 255, 80))
        for cx, yb, mw, fr in ms: d.rectangle((x + cx - 6, y + yb, x + cx + 6, y + yb + 4), fill=(90, 160, 255))
        pp = POST.get(b)
        if pp and pp['id'] == r['id']: d.rectangle((x + pp['x'], y + pp['y0'], x + pp['x'] + pp['w'] - 1, y + pp['yb']), outline=(255, 255, 0))
        d.text((x, y + h + 8), f"{ty[:2]} {r['id']}", fill=(255, 255, 160)); x += w + 16; rh = max(rh, h + 12)
    flush()

# a sheet of the walked pieces that have nothing under them (no pier, no pillar seat): slabs, and the clods to keep on the ground
if len(sys.argv) > 1:
    im = Image.new('RGB', (2000, 3000), (58, 52, 76)); d = ImageDraw.Draw(im); x = y = 6; rh = 0
    for b, ty, r, ps, slab, ms in sheet:
        if ty not in ('spans', 'plats') or ps or ms: continue
        w, h = r['w'] // 2, r['h'] // 2
        if x + w + 12 > 2000: x = 6; y += rh + 22; rh = 0
        s2 = Image.fromarray(px(r)).resize((max(1, w), max(1, h))); im.paste(s2, (x, y), s2); d.text((x, y + h + 2), f"{r['id']} {WF[r['id']]}", fill=(255, 255, 160)); x += max(w, 110) + 12; rh = max(rh, h + 12)
    im.crop((0, 0, 2000, y + rh + 20)).save(os.path.join(od, '_bare.png'))

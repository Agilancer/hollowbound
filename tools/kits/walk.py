"""Walk lines of the kit pieces the cutter left in the library: sagging bridges, stairs, ramps, lifts and nets.
usage: python3 tools/kits/walk.py [OUT]     (needs numpy, Pillow, node; writes src/data/kitwalk.js, check sheets into OUT)

A sag, a stair or a ramp is walked along its DECK, which is not level: `prof` is the deck's height under the piece's top,
sampled every STEP units (the first band of the column deep enough to be a deck: rope rails and their posts are not).
A lift is a deck hanging in its own frame: `deck` = [x, w, y]. A net is climbed: `mesh` = [y0, y1) of rows that repeat."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); A = os.path.join(ROOT, 'assets')
STEP = 8
K = json.loads(subprocess.check_output(['node', '-e', "import('" + os.path.join(ROOT, 'src/data/kits.js') + "').then(m=>console.log(JSON.stringify(m.KITS)))"]))
pages = {}
def alpha(r):
    if r['src'] not in pages: pages[r['src']] = np.asarray(Image.open(os.path.join(A, r['src'])).convert('RGBA'))
    X, Y, w, h = r['rect']; return pages[r['src']][Y:Y + h, X:X + w, 3] > 110
def deck_profile(a, deep=11):
    h, w = a.shape; ys = np.full(w, -1.0)
    for x in range(w):
        col = a[:, x]; run = 0
        for y in range(h):
            run = run + 1 if col[y] else 0
            if run >= deep: ys[x] = y - deep + 1; break
    ok = ys >= 0
    if not ok.any(): return None
    xs = np.arange(w); ys = np.interp(xs, xs[ok], ys[ok])
    # posts and finials stand on the deck: the deck is what most of a 45-unit stretch agrees on (a high percentile = low on screen)
    out = np.array([np.percentile(ys[max(0, x - 22):x + 23], 70) for x in range(w)])
    k = np.ones(9) / 9; sm = np.convolve(np.pad(out, 4, mode='edge'), k, mode='valid')
    return sm
def lift_deck(a):
    h, w = a.shape; rows = a.sum(axis=1); wide = rows >= max(40, w * 0.42)
    y = h - 1
    while y >= 0 and not wide[y]: y -= 1
    if y < 0: return None
    y1 = y
    while y > 0 and wide[y - 1]: y -= 1
    xs = np.where(a[y:y1 + 1].sum(axis=0) >= (y1 - y + 1) * 0.6)[0]
    return [int(xs.min()), int(xs.max() - xs.min() + 1), int(y)]
def net_mesh(a):
    h, w = a.shape; rows = a.sum(axis=1).astype(float); best = None
    for p in range(18, 60):          # the knot rows repeat: the period whose rows agree best
        seg = rows[int(h * 0.3):int(h * 0.85)]
        if len(seg) < 2 * p: continue
        d = np.abs(seg[p:] - seg[:-p]).mean()
        if best is None or d < best[0] - 0.01: best = (d, p)
    p = best[1] if best else 30; y0 = int(h * 0.35); return [y0, y0 + p]
out = {}; sheet = []
for b, k in K.items():
    for ty in ('sags', 'stairs', 'ramps', 'lifts', 'nets'):
        for r in k.get(ty, []):
            a = alpha(r); e = {'kit': b, 'type': ty[:-1], 'w': r['w'], 'h': r['h']}
            if ty == 'lifts':
                d = lift_deck(a)
                if not d or d[1] < 60: continue
                e['deck'] = d
                # what it hangs by: the chains or ropes that leave the top of the piece (a beam there = it brings its own frame)
                top = a[:3].any(axis=0); runs = []; x0 = None
                for x in range(len(top) + 1):
                    on = x < len(top) and top[x]
                    if on and x0 is None: x0 = x
                    if not on and x0 is not None: runs.append((x0, x)); x0 = None
                if runs and all(z - s <= 26 for s, z in runs) and len(runs) <= 3: e['hang'] = [int((s + z) // 2) for s, z in runs]
                else: e['frame'] = 1
            elif ty == 'nets': e['mesh'] = net_mesh(a)
            else:
                p = deck_profile(a)
                if p is None: continue
                w = len(p); xs = np.arange(w)
                if ty == 'sags':
                    # the boards hang in one curve between the end posts: a parabola through the middle three fifths, level ends
                    m = slice(int(w * 0.22), int(w * 0.78)); c = np.polyfit(xs[m], p[m], 2); q = np.polyval(c, xs)
                    post = int(w * 0.1); lip = float(np.median(np.concatenate([q[post:post + 6], q[-post - 6:-post]])))
                    q = np.maximum(q, lip); e['top'] = int(round(lip)); e['post'] = post
                    if c[0] > 0 or q.max() - lip > 60 or q.max() - lip < 4: continue
                    p = q
                else:
                    up = p[:12].mean() > p[-12:].mean()          # it climbs to the right
                    q = p if up else p[::-1]
                    lo = float(np.percentile(q[:30], 60)); q = np.minimum(q, lo)
                    mono = np.minimum.accumulate(q)          # climbing, the deck never comes back down
                    bad = float(np.abs(mono - q).max()); steep = float(np.abs(np.diff(mono[::STEP])).max())
                    p = mono if up else mono[::-1]
                    e['fit'] = round(bad, 1)
                    if bad > 14 or steep > 22 or lo - mono[-1] < 56: e['skip'] = 1
                e['prof'] = [int(round(v)) for v in p[::STEP]] + [int(round(p[-1]))]
                e['rise'] = e['prof'][0] - e['prof'][-1]          # > 0: it climbs to the right
            out[r['id']] = e; sheet.append((b, ty, r, e))
with open(os.path.join(ROOT, 'src/data/kitwalk.js'), 'w') as f:
    f.write('// GENERATED by tools/kits/walk.py from the kit pages - re-run it after a re-bake, do not edit.\n')
    f.write('// The walk lines of the uneven kit pieces. prof: deck height under the piece\'s top every ' + str(STEP) + ' units (the last sample is the far edge);\n')
    f.write('// rise: how far it climbs left to right; deck: [x, w, y] of a lift\'s boards; mesh: [y0, y1) rows of a net that repeat.\n')
    f.write('export const WALK_STEP = %d;\nexport const KITWALK = {\n' % STEP)
    for i, e in out.items(): f.write('  %s: %s,\n' % (json.dumps(i), json.dumps(e, separators=(', ', ': '))))
    f.write('};\n')
print(len(out), 'pieces')
if len(sys.argv) > 1:
    od = sys.argv[1]; os.makedirs(od, exist_ok=True); W = 2000; im = Image.new('RGB', (W, 9000), (58, 52, 76)); d = ImageDraw.Draw(im); x = y = 6; rh = 0; n = 0
    for b, ty, r, e in sheet:
        w, h = r['w'], r['h']
        if x + w + 20 > W: x = 6; y += rh + 30; rh = 0
        if y + h + 40 > 9000: break
        X, Y = r['rect'][:2]; s = Image.fromarray(pages[r['src']][Y:Y + h, X:X + w]); im.paste(s, (x, y), s)
        if 'prof' in e:
            pts = [(x + min(w - 1, i * STEP), y + v) for i, v in enumerate(e['prof'])]; d.line(pts, fill=(255, 60, 60), width=1)
        if 'deck' in e: dx, dw, dy = e['deck']; d.line((x + dx, y + dy, x + dx + dw, y + dy), fill=(255, 60, 60))
        if 'mesh' in e: d.line((x - 3, y + e['mesh'][0], x - 3, y + e['mesh'][1]), fill=(90, 150, 255), width=2)
        d.text((x, y + h + 2), f"{b} {ty[:3]} {r['id']}", fill=(255, 255, 160)); x += w + 20; rh = max(rh, h + 14)
    im.crop((0, 0, W, y + rh + 20)).save(os.path.join(od, 'walk.png'))

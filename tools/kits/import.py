"""Cut the "style lock" sheets into biome kits: assets/env/kits/<biome>_<n>.webp + src/data/kits.js.
usage: py -3.12 tools/kits/import.py SRC [--only=biome,..] [--sheets OUT]
SRC = a folder with the sheets anywhere under it (new_*.png, platform_*.png, traversal_*, objects_*, setpieces_*, tiles_*, foreground_*).
Everything goes through filter A (tools/themes_new/pixel.py): one pixel per world unit, crisp alpha, the piece's own colours."""
import glob, importlib.util, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); TN = os.path.join(HERE, '..', 'themes_new')
def _load(name, path):
    s = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(s); sys.modules[name] = m; s.loader.exec_module(m); return m
lib = _load('lib', os.path.join(TN, 'lib.py')); pixel = _load('pixel', os.path.join(TN, 'pixel.py')); themespec = _load('themespec', os.path.join(TN, 'spec.py'))
spec = _load('kitspec', os.path.join(HERE, 'spec.py')); cutm = _load('kitcut', os.path.join(HERE, 'cut.py'))
cut, piece, swatches = cutm.cut, cutm.piece, cutm.swatches
to_grid, sharpen, palette, opaque_box = pixel.to_grid, pixel.sharpen, pixel.palette, pixel.opaque_box
flame_of, ASSETS, ROOT, LIGHTS = lib.flame_of, lib.ASSETS, lib.ROOT, themespec.LIGHTS

SRC = sys.argv[1]; ONLY = next((a.split('=')[1].split(',') for a in sys.argv if a.startswith('--only=')), None)
PATH = {os.path.basename(p)[:-4]: p for p in glob.glob(os.path.join(SRC, '**', '*.png'), recursive=True)}
OUT = os.path.join(ASSETS, 'env', 'kits'); PAGE = 2048; UP = 2


def bake(im, k=None, h=None, cut_=0.5):
    tw, th = (max(2, round(im.width * k)), max(2, round(im.height * k))) if k else (max(2, round(im.width * h / im.height)), round(h))
    g = to_grid(im, tw, th, cut_)
    if (k or h / im.height) < 0.97: g = sharpen(g, 60)
    a8 = (np.clip(palette(g, 64 if tw * th > 60000 else 48), 0, 1) * 255 + 0.5).astype(np.uint8); a8[a8[..., 3] == 0] = 0
    lab, m = nd.label(a8[..., 3] > 0, np.ones((3, 3)))          # crumbs left by the hard alpha edge
    if m > 1:
        sz = nd.sum(a8[..., 3] > 0, lab, range(1, m + 1))
        for i in range(m):
            if sz[i] < 6: a8[lab == i + 1] = 0
    b = opaque_box(a8); return a8[b[1]:b[3], b[0]:b[2]].copy()


def walk(a8, kind, k=0.62):
    """the walk line: the first row of the first (arcade: the last) band of rows that is solid right across."""
    a = a8[..., 3] > 0; cov = a.mean(1); deep = 4 if kind == 'stone' else round(15 * k + 1)          # (a rail's cap is a thin band; a deck is a deep one)
    th = min(0.6 if kind in ('stone', 'plat') else 0.74, cov.max() * 0.92); runs, s = [], None
    for y, o in enumerate(list(cov >= th) + [False]):
        if o and s is None: s = y
        if not o and s is not None: runs.append((s, y - s)); s = None
    good = next(([r for r in runs if r[1] >= n] for n in range(deep, 3, -1) if any(r[1] >= n for r in runs)), None) or [max(runs, key=lambda r: r[1])]
    return int((good[-1] if kind == 'arcade' else good[0])[0] + 2)


def feet(a8):
    """flat feet a pier or post stands on: [[x, w]...], runs of columns that end at the piece's bottom with a wide base."""
    a = a8[..., 3] > 0; H = len(a); low = H - 1 - a[::-1].argmax(0); low[~a.any(0)] = -99; out, s = [], None
    if H < 36: return []
    for x, o in enumerate(list(low >= H - 4) + [False]):
        if o and s is None: s = x
        if not o and s is not None:
            if x - s >= 9 and x - s <= 70 and a[H - 18:H - 3, s + 1:x - 1].mean() >= 0.85: out.append([int(s), int(x - s)])
            s = None
    return out if sum(w for _, w in out) < 0.6 * a.shape[1] else []


def seam(a8, lo, hi, need, axis=1):
    """[s, e): a stretch along the axis that repeats with the least visible join: what is round s looks like what is round e."""
    p = a8.astype(np.float32); p[..., :3] *= p[..., 3:] / 255; p = p if axis == 1 else p.transpose(1, 0, 2)
    n = p.shape[1]; w = 5; best, bc = None, 1e9; st = 2 if n > 260 else 1; f = p[::3]
    for s in range(max(w, int(lo * n)), int(hi * n) - need, st):
        for e in range(s + need, min(n - w, int(hi * n)), st):
            c = float(np.abs(f[:, s - w:s + w] - f[:, e - w:e + w]).mean()) - 1.2 * (e - s) / n
            if c < bc: bc, best = c, [s, e]
    return best, bc


class Kit:
    def __init__(self, name): self.name, self.items = name, []
    def add(self, a8, ref): self.items.append((a8, ref)); return ref
    def pack(self):
        order = sorted(range(len(self.items)), key=lambda i: -self.items[i][0].shape[0]); pages = [[]]; x = y = rowh = 0
        for i in order:
            h, w = self.items[i][0].shape[:2]; assert w <= PAGE - 2 and h <= PAGE - 2, (self.name, w, h)
            if x + w + 2 > PAGE: x = 0; y += rowh + 2; rowh = 0
            if y + h + 2 > PAGE: pages.append([]); x = y = rowh = 0
            pages[-1].append((i, x + 1, y + 1)); x += w + 2; rowh = max(rowh, h)
        for pn, pl in enumerate(pages):
            H = max(y + self.items[i][0].shape[0] + 1 for i, x, y in pl); W = max(x + self.items[i][0].shape[1] + 1 for i, x, y in pl)
            sh = np.zeros((H, W, 4), np.uint8); fn = f'{self.name}_{pn}.webp'
            for i, x, y in pl:
                a8, ref = self.items[i]; h, w = a8.shape[:2]; sh[y:y + h, x:x + w] = a8
                ref['src'] = 'env/kits/' + fn; ref['rect'] = [x, y, w, h]
            Image.fromarray(sh, 'RGBA').save(os.path.join(OUT, fn), lossless=True, quality=100, method=6)
        return len(pages)


def ladder(im):
    """one rung period, rails and all, 46 wide (the width the climbs were laid out for)."""
    a = np.asarray(im)[..., 3] > 100; cols = np.nonzero(a.any(0))[0]
    rung = a[:, cols[0]:cols[-1] + 1].mean(1) > 0.55
    st = [y for y in range(1, len(rung)) if rung[y] and not rung[y - 1]]; d = np.diff(st)
    P = int(np.median(d)) if len(d) >= 2 else max(8, im.height // 5)
    good = [j for j in range(len(d)) if abs(d[j] - P) <= 3]; j = good[len(good) // 2] if good else 0
    y0 = int(max(0, min(im.height - P, (st[j] if st else 0) - P // 2)))
    seg = im.crop((0, y0, im.width, y0 + P))
    g = palette(sharpen(to_grid(seg, 46, max(6, round(P * 46 / im.width)), 0.4), 60), 48)
    a8 = (np.clip(g, 0, 1) * 255 + 0.5).astype(np.uint8); a8[a8[..., 3] == 0] = 0
    return a8, {'ap': 1, 'up': UP, 'w': 46, 'period': a8.shape[0]}


def strand(im, k):
    """a rope, chain or vine: a stretch of it that repeats."""
    a8 = bake(im, k, cut_=0.4); H = a8.shape[0]; s, c = seam(a8, 0.3, 0.9, max(14, min(40, H // 4)), 0)
    if not s: s = [H // 3, H * 2 // 3]
    w = a8[s[0]:s[1]]; cols = np.nonzero((w[..., 3] > 0).any(0))[0]; w = w[:, cols[0]:cols[-1] + 1]
    return w.copy(), {'w': int(w.shape[1]), 'period': int(w.shape[0])}


def wrapped(px, k, axes):
    """a texture square cropped to the stretch that meets itself best, the last few pixels blended across the join."""
    im = Image.fromarray(px, 'RGBA'); t = np.asarray(im.resize((round(im.width * k), round(im.height * k)), Image.BOX)).astype(np.float32); t[..., 3] = 255
    for ax in axes:
        f = t if ax == 1 else t.transpose(1, 0, 2); n = f.shape[1]; best = (1e9, 0, n)
        for s in range(0, n // 6):
            for e in range(n - n // 6, n + 1):
                c = np.abs(f[:, s:s + 3, :3] - f[:, e - 3:e, :3]).mean()
                if c < best[0]: best = (c, s, e)
        f = f[:, best[1]:best[2]].copy(); b = 4
        for i in range(b):
            m = 0.5 * (1 - i / b); L, R = f[:, i].copy(), f[:, -1 - i].copy(); f[:, i] = L * (1 - m) + R * m; f[:, -1 - i] = R * (1 - m) + L * m
        t = f if ax == 1 else f.transpose(1, 0, 2)
    return (np.clip(palette(sharpen(t / 255.0, 50), 48), 0, 1) * 255 + 0.5).astype(np.uint8)


def prop(K, line):
    p = line.split(); sh, n = p[0].split('#'); light = next((LIGHTS[o] for o in p[5:] if o in LIGHTS and (o != 'fire' or p[-1] == 'fire')), None)
    tag = p[3] if p[3] in ('wall', 'hang') else p[5]
    if tag == 'fire' and len(p) == 6: light = None
    elif p[3] not in ('wall', 'hang'): light = LIGHTS.get(p[6]) if len(p) > 6 else None
    a8 = bake(piece(PATH[sh], int(n)), h=int(p[1])); H, W = a8.shape[:2]; a = a8[..., 3] > 0
    if p[3] == 'wall': an = [W // 2, H // 2]
    elif p[3] == 'hang': c = np.nonzero(a[:4].any(0))[0]; an = [int(c.mean()), 0]
    else: c = np.nonzero(a[-max(5, H // 14):].any(0))[0]; an = [int((c[0] + c[-1]) // 2), H - 2]
    ref = {'tag': tag, 'anchor': an, 'h': H, 'layer': p[2], 'on': p[3], 'weight': int(p[4]), 'light': light, 'box': opaque_box(a8), 'up': UP}
    if light:
        warm = a8.copy(); warm[(a8[..., 1].astype(int) * 10 < a8[..., 0].astype(int) * 4)] = 0          # (a red V is bright, but it is no flame)
        f = flame_of(warm)
        if f: ref['flame'] = [round(v) for v in f]
    return K.add(a8, ref)


def biome(bid, B):
    K = Kit(bid); k = B.get('scale', spec.S); out = {'name': B['name']}; cache = {}
    def one(sh, n, kind):
        m = re.fullmatch(r'(-?\d+)(?:@(\d+))?', n); i = int(m.group(1)); key = (sh, n, kind)
        if key in cache: return cache[key]
        im = piece(PATH[sh], abs(i))
        if n.startswith('-'): im = im.transpose(Image.FLIP_LEFT_RIGHT)
        a8 = bake(im, k); ref = {'id': f'{sh}#{n}', 'w': a8.shape[1], 'h': a8.shape[0]}
        if kind in ('span', 'plat', 'stone', 'arcade', 'mod'):
            ref['top'] = int(m.group(2)) if m.group(2) else walk(a8, kind, k)
            f = feet(a8)
            if f: ref['feet'] = f
            low = a8.shape[0] - 1 - (a8[::-1, :, 3] > 0).argmax(0)          # (drawn standing on a floor: flat-bottomed and deep)
            if a8.shape[0] - ref['top'] > 55 and ((low >= a8.shape[0] - 7) & (a8[..., 3] > 0).any(0)).mean() > 0.13: ref['stands'] = 1
        if kind in ('span', 'mod') or kind == 'plat' and a8.shape[1] > 150:
            s, c = seam(a8, 0.04 if kind == 'mod' else 0.14, 0.96 if kind == 'mod' else 0.86, max(24, a8.shape[1] // 3))
            if s: ref['seg'] = s; ref['cost'] = round(c, 1)
        if kind == 'pillar':
            s, c = seam(a8, 0.2, 0.8, 14, 0)
            if s: ref['seg'] = s; ref['cost'] = round(c, 1)
        K.add(a8, ref); cache[key] = ref; return ref
    for sh, txt in B['sheets'].items():
        for part in txt.split(';'):
            ty, *ns = part.split()
            if ty == 'mod':
                for m in ns:
                    L, M, R = m.split(','); out.setdefault('mods', []).append({'L': one(sh, L, 'mod'), 'M': [one(sh, x, 'mod') for x in M.split('+')], 'R': one(sh, R, 'mod')})
            elif ty == 'ladder':
                for n in ns: out.setdefault('ladders', []).append(K.add(*ladder(piece(PATH[sh], int(n)))))
            elif ty in ('rope', 'chain', 'vine'):
                for n in ns: out.setdefault(ty + 's', []).append(K.add(*strand(piece(PATH[sh], int(n)), k)))
            else:
                for n in ns: out.setdefault(ty + 's', []).append(one(sh, n, ty))
    if bid == 'velscour':
        for sh, ty in spec.SWATCHES.items():
            for i, px in enumerate(swatches(PATH[sh])):
                strip = ty in ('floor', 'course', 'frieze'); a8 = wrapped(px, 0.6 if strip else 0.5, [1] if strip else [1, 0])
                ref = {'id': f'{ty}{i}', 'scale': 1, 'w': a8.shape[1], 'h': a8.shape[0]}
                if strip and ty != 'frieze': ref.update(walk=8, lip=16, ap=1)
                K.add(a8, ref); out.setdefault('tex', {})[f'{ty}{i}'] = ref
    sets = {s: v for s, v in spec.PROPS.items() if s.startswith(bid + '_')}
    if bid in spec.BIOME_PROPS: sets['biome'] = spec.BIOME_PROPS[bid]
    for s, txt in sets.items(): out.setdefault('props', {})[s.split('_')[-1]] = [prop(K, l) for l in re.split(r'[|\n]', txt) if l.strip()]
    n = K.pack(); out['pages'] = [f'env/kits/{bid}_{i}.webp' for i in range(n)]
    print(bid, len(K.items), 'pieces on', n, 'sheets', flush=True); return out


def js(v):
    if isinstance(v, dict): return '{' + ', '.join(f'{k if re.fullmatch(r"[A-Za-z_]+[0-9A-Za-z_]*", k) else json.dumps(k)}: {js(x)}' for k, x in v.items()) + '}'
    if isinstance(v, list): return '[' + ', '.join(js(x) for x in v) + ']'
    return 'null' if v is None else json.dumps(v)


def label_sheets(dst):
    os.makedirs(dst, exist_ok=True); col = {'span': (90, 200, 255), 'plat': (120, 255, 120), 'stone': (255, 255, 90), 'mod': (255, 140, 255), 'arcade': (255, 180, 80)}
    for bid, B in spec.BIOMES.items():
        for sh, txt in B['sheets'].items():
            px, own, boxes = cut(PATH[sh]); bg = Image.new('RGBA', (px.shape[1], px.shape[0]), (70, 60, 90, 255)); bg.alpha_composite(Image.fromarray(px)); d = ImageDraw.Draw(bg); ty = {}
            for part in txt.split(';'):
                t, *ns = part.split()
                for n in ns:
                    for q in re.split(r'[,+]', n): ty[abs(int(q.split('@')[0]))] = t
            for i, b in enumerate(boxes):
                if b: d.rectangle(b, outline=col.get(ty.get(i), (200, 200, 200)) if i in ty else (255, 0, 0), width=3); d.text((b[0] + 4, b[1] + 3), f'{i} {ty.get(i, "-")}', fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0), font_size=20)
            bg.convert('RGB').save(os.path.join(dst, sh + '.jpg'), quality=80)


def main():
    os.makedirs(OUT, exist_ok=True)
    if '--sheets' in sys.argv: return label_sheets(sys.argv[sys.argv.index('--sheets') + 1])
    from concurrent.futures import ThreadPoolExecutor
    import subprocess
    ids = [b for b in spec.BIOMES if not ONLY or b in ONLY]; cache = os.path.join(HERE, '.cache'); os.makedirs(cache, exist_ok=True)
    if '--one' in sys.argv: json.dump(biome(ids[0], spec.BIOMES[ids[0]]), open(os.path.join(cache, ids[0] + '.json'), 'w')); return
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda b: subprocess.run([sys.executable, os.path.abspath(__file__), SRC, '--only=' + b, '--one'], check=True), ids))
    with open(os.path.join(ROOT, 'src/data/kits.js'), 'w', newline='\n') as f:
        f.write('// GENERATED by tools/kits/import.py from tools/kits/spec.py - edit the spec and re-run, not this file.\n'
                '// The "style lock" art by biome and type. One pixel per world unit; top = the walk line; feet = [x, w] of flat feet that may be\n'
                '// lengthened down to the floor; seg = [from, to) of a stretch that repeats; mods = modular ledges (end, repeating middles, end).\n'
                '// ladders / ropes / chains / vines = one seamless period; pillars repeat their seg of shaft; tex = the castle textures; props = set dressing.\n\nexport const KITS = {\n')
        for b in spec.BIOMES:
            f.write(f'  {b}: {{\n')
            for k, x in json.load(open(os.path.join(cache, b + '.json'))).items():
                if isinstance(x, list) and x and isinstance(x[0], dict): f.write(f'    {k}: [\n' + ''.join(f'      {js(q)},\n' for q in x) + '    ],\n')
                elif isinstance(x, dict): f.write(f'    {k}: {{\n' + ''.join(f'      {a}: {js(q)},\n' for a, q in x.items()) + '    },\n')
                else: f.write(f'    {k}: {js(x)},\n')
            f.write('  },\n')
        f.write('};\n')


if __name__ == '__main__': main()

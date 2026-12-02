#!/usr/bin/env python3
"""The interface's metalwork, cut from bm's painted UI sheets and re-forged for Hollowbound.

    python3 tools/ui/forge.py /path/to/bm [SHEET_OUT_DIR]      (needs numpy, scipy, Pillow)

bm's kit (art/ui/sheets) is warm brass with garnets, drawn broad for a 3D game's big HUD. Here the same paint is
  - THINNED: every frame is rebuilt from a strip of its own straight edge with rows cut out of the band (`cut`),
    mitred back into a frame, so a border is a lip and a bead line instead of a moulding;
  - REGRADED to the title logo's metal: tarnished bronze-iron, and the garnets turned to embers (`regrade`);
  - KIT-BASHED: the divider's star stud becomes the corner stud of windows and the end cap of big buttons, the
    panel's fleuron is lifted off its band for the grand frame, the gems become the switches.
Writes assets/ui/hb/*.webp (twice display size) and hb.json (slice numbers the stylesheet uses). The source art is
never edited; change the numbers here and run again."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

BM = sys.argv[1] if len(sys.argv) > 1 else '../agilancer/bm'
SHEETS = os.path.join(BM, 'art/ui/sheets')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets/ui/hb')
os.makedirs(OUT, exist_ok=True)
META = {}

def load(n): return np.asarray(Image.open(os.path.join(SHEETS, n + '.png')).convert('RGBA')).astype(np.float32) / 255.0
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
def save(name, a, scale=0.5, q=92):
    im = img(a)
    if scale != 1: im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6, exact=False)
    META[name] = {'w': im.width, 'h': im.height}
    return im

# ------------------------------------------------------------------ colour
def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = a[..., :3].max(-1); mn = a[..., :3].min(-1); d = mx - mn
    h = np.zeros_like(mx); m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0); gc = np.where(m, (mx - g) / np.where(m, d, 1), 0); bc = np.where(m, (mx - b) / np.where(m, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2 + rc - bc, 4 + gc - rc)); h = (h / 6) % 1
    return h, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx
def rgb(h, s, v):
    i = np.floor(h * 6); f = h * 6 - i; p = v * (1 - s); q = v * (1 - f * s); t = v * (1 - (1 - f) * s); i = i.astype(int) % 6
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); b = np.choose(i, [p, p, t, v, v, q])
    return np.stack([r, g, b], -1)
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def regrade(a, lit=0.0):
    """Brass -> tarnished bronze-iron; garnet -> ember. `lit` (0..1) keeps more of the gold for pressed / chosen states."""
    h, s, v = hsv(a)
    deg = h * 360
    gem = smooth(s, 0.55, 0.75) * (1 - smooth(np.minimum(deg, 360 - deg), 8, 20))            # the red stones
    metal = smooth(s, 0.12, 0.3) * smooth(deg, 14, 24) * (1 - smooth(deg, 58, 75)) * (1 - gem)  # brass and its shadows
    # metal: cooler, greyer in the shadows, the lights keep a little warmth (worn edges); a firmer curve
    keep = 0.42 + 0.3 * lit
    s2 = s * (keep + (0.78 - keep) * smooth(v, 0.45, 0.95))
    h2 = (deg + (30 - deg) * 0.45 - 4 * (1 - lit)) / 360
    v2 = np.clip(v ** (1.22 - 0.12 * lit) * (0.97 + 0.05 * lit), 0, 1)
    # gems: garnet -> ember (a hot orange core, a dark red rim)
    hg = (8 + 26 * smooth(v, 0.3, 0.9)) / 360; sg = np.clip(s * (1.02 - 0.25 * smooth(v, 0.8, 1.0)), 0, 1); vg = np.clip(v * 1.18 + 0.1 * smooth(v, 0.45, 0.8), 0, 1)
    H = np.where(metal > 0, h * (1 - metal) + h2 * metal, h); S = s * (1 - metal) + s2 * metal; V = v * (1 - metal) + v2 * metal
    H = H * (1 - gem) + hg * gem; S = S * (1 - gem) + sg * gem; V = V * (1 - gem) + vg * gem
    # the dark fields (near-black leather) lean a breath toward cold iron so the bronze reads against them
    dark = (1 - smooth(v, 0.08, 0.22)) * (1 - gem)
    out = rgb(H % 1, np.clip(S, 0, 1), np.clip(V, 0, 1))
    cold = np.stack([out[..., 0] * 0.94, out[..., 1] * 0.97, out[..., 2] * 1.1], -1)
    out = out * (1 - dark[..., None] * 0.6) + cold * dark[..., None] * 0.6
    return np.concatenate([out, a[..., 3:4]], -1)

# ------------------------------------------------------------------ geometry
def cut(strip, keeps):
    """Rows of a top-edge strip to keep ([(y0, y1), ...]): the band loses its middle, the lights at its edges stay."""
    parts = [strip[y0:y1] for y0, y1 in keeps]
    out = [parts[0]]
    for p in parts[1:]:                                    # a one-row blend at every join so no hard seam shows
        j = (out[-1][-1:] + p[:1]) / 2; out[-1] = out[-1][:-1]; out += [j, p[1:]]
    return np.concatenate(out, 0)
def wrap(strip, n=24):
    """Make a strip tile along x: cross-fade its ends."""
    w = strip.shape[1]; t = np.linspace(0, 1, n)[None, :, None]
    body = strip[:, n:w].copy(); body[:, :n] = strip[:, n:2 * n] * 0  # placeholder
    head = strip[:, :n] * t + strip[:, w - n:] * (1 - t)
    return np.concatenate([head, strip[:, n:w - n]], 1)
def mitre(strip, size):
    """A square frame `size` px a side from a top-edge strip (T rows): four sides, mitred on the diagonals."""
    T, w = strip.shape[:2]; reps = int(np.ceil(size / w)) + 1
    top = np.concatenate([strip] * reps, 1)[:, :size]
    out = np.zeros((size, size, 4), np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    d = np.minimum(np.minimum(yy, xx), np.minimum(size - 1 - yy, size - 1 - xx))   # depth into the frame
    side = np.where((yy <= xx) & (yy <= size - 1 - xx), 0, np.where((xx < yy) & (xx <= size - 1 - yy), 1, np.where(size - 1 - yy < size - 1 - xx, 2, 3)))
    along = np.where((side == 0) | (side == 2), xx, yy)
    m = d < T
    lit = top[np.clip(d, 0, T - 1), along]
    # light comes from the upper left: the bottom and right sides sit a little in shade
    shade = np.where(side == 0, 1.0, np.where(side == 1, 0.94, 0.8))[..., None]
    out[m] = (lit * np.concatenate([shade, np.ones_like(shade)], -1).repeat([3, 1], -1) if False else lit)[m]
    out[..., :3] *= np.where(m[..., None], shade, 1)
    return out
def chamfer(a, c, line=2.2):
    """Cut the four corners off at 45 degrees with a dark edge, as the kit's plates are."""
    n = a.shape[0]; m = a.shape[1]; yy, xx = np.mgrid[0:n, 0:m]
    d = np.minimum.reduce([xx + yy, (m - 1 - xx) + yy, xx + (n - 1 - yy), (m - 1 - xx) + (n - 1 - yy)]) - c
    al = np.clip(d / 1.5, 0, 1); edge = np.clip(1 - (d - 1.5) / (line * 1.5), 0, 1) * (d > 0)
    out = a.copy(); out[..., :3] *= (1 - 0.8 * edge[..., None]); out[..., 3] *= al
    return out
def over(dst, src, x, y):
    """Alpha-composite src onto dst at (x, y) (clipped)."""
    h, w = src.shape[:2]; H, W = dst.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0: return dst
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]; d = dst[y0:y1, x0:x1]; sa = s[..., 3:4]; da = d[..., 3:4]
    oa = sa + da * (1 - sa)
    d[..., :3] = np.where(oa > 0, (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0); d[..., 3:4] = oa
    return dst
def shadow(a, r=5, k=0.75, dy=2):
    """A soft dark contact shadow under a cut-out piece (baked in so pieces sit ON the frame)."""
    al = ndi.gaussian_filter(a[..., 3], r); al = np.roll(al, dy, 0) * k
    out = np.zeros_like(a); out[..., 3] = al
    return over(out, a, 0, 0)
def fliph(a): return a[:, ::-1].copy()
def flipv(a): return a[::-1].copy()
def fit(a, s): return np.asarray(img(a).resize((max(1, round(a.shape[1] * s)), max(1, round(a.shape[0] * s))), Image.LANCZOS)).astype(np.float32) / 255
def nine(corner_tl, top, left, fill, C, E):
    """Assemble a 9-slice sheet (C corner, E edge) from one corner, a top and a left strip."""
    n = 2 * C + E; out = np.zeros((n, n, 4), np.float32)
    if fill is not None: out[C:C + E, C:C + E] = fill
    out[:C, :C] = corner_tl; out[:C, C + E:] = fliph(corner_tl); out[C + E:, :C] = flipv(corner_tl); out[C + E:, C + E:] = flipv(fliph(corner_tl))
    out[:C, C:C + E] = top; out[C + E:, C:C + E] = flipv(top); out[C:C + E, :C] = left; out[C:C + E, C + E:] = fliph(left)
    return out

# ------------------------------------------------------------------ the pieces
plates, rings, sockets, buttons, bars, panel, gems, paper = (load(n) for n in ['plates', 'rings', 'sockets', 'buttons', 'bars', 'panel', 'fine_gems', 'paper'])

# the divider and its star stud (the one ornament the whole interface repeats)
rule_src = plates[673:744, 102:1442]
gx = int(np.argmax(rule_src[..., 3].sum(0)))   # the stud is the tallest column
gx = int(np.round(np.average(np.arange(rule_src.shape[1]), weights=(rule_src[..., 3].sum(0) > 30))))
stud_src = rule_src[:, gx - 40:gx + 40].copy()
fade = smooth(np.abs(np.arange(80) - 39.5), 39.5, 30)[None, :]        # lose the stubs of the line
stud_src[..., 3] *= fade
STUD = regrade(stud_src)

def window_frame(grand=False):
    """The window frame: bm's iron band with its bead line, the band cut from 24 rows to 11, a star stud on each corner."""
    src = rings[25:609, 21:607]
    strip = src[13:72, 150:438]                              # top edge, clear of the corner pieces (rows: band 15-40, gap, beads 55-64)
    thin = cut(strip, [(0, 8), (19, 27), (36, 41), (41, 57)])  # outline + outer light | inner light | a sliver of the gap | the beads
    thin = regrade(wrap(thin))
    T = thin.shape[0]; S = 3 * 128
    fr = mitre(thin, S)
    # the field: panel leather, cooled; laid under so the bead line sits on it
    return fr, T

fr, T = window_frame()
C = 64; n = fr.shape[0]
s = fit(shadow(np.pad(STUD, ((8, 8), (8, 8), (0, 0))), 4, 0.8, 1), 0.62)
cx = T * 0.42
for (px, py) in [(cx, cx), (n - cx, cx), (cx, n - cx), (n - cx, n - cx)]:
    over(fr, s, int(round(px - s.shape[1] / 2)), int(round(py - s.shape[0] / 2)))
save('frame', fr); META['frame'].update(slice=C // 2, band=round(T / 2, 1))

# plain frame (no studs): tooltips, the minimap, chat, small cards
fr2, _ = window_frame(); save('frame_plain', fr2); META['frame_plain'].update(slice=C // 2, band=round(T / 2, 1))

# grand frame: the panel's fleuron lifted off its band and set on the thin frame's corners
pc = panel[0:230, 0:230]
h_, s_, v_ = hsv(pc)
yy, xx = np.mgrid[0:230, 0:230]
bright = (v_ > 0.30) & (s_ > 0.3) & ~((xx > 148) & (yy > 50)) & ~((yy > 148) & (xx > 50)) & ~((xx > 200) | (yy > 200))   # (not the bead lines running away from it)
core = ndi.binary_opening(bright, iterations=2)                 # band glints go, the leaves stay
lab, k = ndi.label(core)
if k:
    big = 1 + int(np.argmax(ndi.sum(core, lab, range(1, k + 1))))
    m = ndi.binary_dilation(lab == big, iterations=3) & ndi.binary_dilation(bright, iterations=1)
    m = ndi.binary_fill_holes(ndi.binary_closing(m, iterations=4))
    leaf = pc.copy(); leaf[..., 3] = np.clip(ndi.gaussian_filter(m.astype(np.float32), 1.0) * 1.5 - 0.25, 0, 1)
    ys, xs = np.where(leaf[..., 3] > 0.05); leaf = leaf[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    LEAF = regrade(leaf)
    g, _ = window_frame(); gl = fit(shadow(np.pad(LEAF, ((8, 8), (8, 8), (0, 0))), 4, 0.7, 2), 0.5)
    o = -8
    over(g, gl, o, o); over(g, fliph(gl), n - gl.shape[1] - o, o); over(g, flipv(gl), o, n - gl.shape[0] - o); over(g, flipv(fliph(gl)), n - gl.shape[1] - o, n - gl.shape[0] - o)
    save('frame_grand', g); META['frame_grand'].update(slice=round(gl.shape[0] / 2) + 2, band=round(T / 2, 1))

# the field behind everything: the panel's leather, cooled and made to tile
f = panel[400:912, 400:912].copy()
t = np.linspace(0, 1, 64)[None, :, None]; f[:, :64] = f[:, :64] * t + f[:, -64:] * (1 - t); f = f[:, :-64]
t = t.transpose(1, 0, 2); f[:64] = f[:64] * t + f[-64:] * (1 - t); f = f[:-64]
f = regrade(f); f[..., 3] = 1
save('field', f, 0.5, 80)

def plate(src_box, lit, name, keeps, cham=26, slice_=40):
    """A button plate: the kit's plate edge with the lip cut down, mitred, corners chamfered; no end gems (see cap)."""
    x0, y0, x1, y1 = src_box; src = plates[y0:y1, x0:x1]
    strip = src[0:60, 250:500]
    thin = regrade(wrap(cut(strip, keeps)), lit); T = thin.shape[0]
    S = 3 * 96; fr = mitre(thin, S)
    # the plate's own field, stretched under it
    fld = regrade(src[60:190, 420:550], lit); fl = np.asarray(img(fld).resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    m = fr[..., 3:4]; out = fl.copy(); out[..., :3] = fr[..., :3] * m + fl[..., :3] * (1 - m); out[..., 3] = 1
    # a soft inner shade so the field sits below the lip
    yy, xx = np.mgrid[0:S, 0:S]; d = np.minimum(np.minimum(yy, xx), np.minimum(S - 1 - yy, S - 1 - xx)) - T
    out[..., :3] *= (1 - 0.35 * np.clip(1 - d / 10, 0, 1) * (d >= 0))[..., None]
    out = chamfer(out, cham)
    save(name, out); META[name].update(slice=slice_ // 2, band=round(T / 2, 1))
    return out
KP = [(0, 10), (12, 22), (23, 33)]            # outline + light | lip's inner edge | shadow + beads
plate((23, 72, 749, 317), 0.35, 'plate', KP)
plate((788, 72, 1514, 317), 0.9, 'plate_on', KP)
# the blood plate (danger): the lit plate swung to red
def redden(a):
    h, s, v = hsv(a); return np.concatenate([rgb(np.full_like(h, 0.01), np.clip(s * 1.25 + 0.1, 0, 1), v * 0.92), a[..., 3:4]], -1)
p = np.asarray(Image.open(os.path.join(OUT, 'plate_on.webp')).convert('RGBA')).astype(np.float32) / 255
save('plate_red', redden(p), 1)
META['plate_red'].update(slice=META['plate_on']['slice'], band=META['plate_on']['band'])

# end cap for big buttons and headers: the star stud
save('stud', shadow(np.pad(STUD, ((6, 6), (6, 6), (0, 0))), 3, 0.7, 1), 0.6)
# the divider itself
save('rule', regrade(rule_src), 0.5)

# item / skill slot: the socket's inner brass frame alone (its broad stone rim left behind), rivets kept
sq = sockets[650:1197, 41:603]
inner = sq[40:-40, 40:-40]                                   # just outside the brass frame
slot = regrade(inner)
a = slot[..., 3]; slot[..., 3] = 1
save('slot', slot, 96 / slot.shape[0]); META['slot'].update(slice=14)
lit = regrade(inner, 0.9); lit[..., 3] = 1
glow = np.zeros_like(lit); yy, xx = np.mgrid[0:lit.shape[0], 0:lit.shape[1]]; d = np.minimum(np.minimum(yy, xx), np.minimum(lit.shape[0] - 1 - yy, lit.shape[1] - 1 - xx)) / lit.shape[0]
lit[..., :3] += np.stack([0.5, 0.3, 0.08])[None, None] * (np.clip(1 - (d - 0.07) / 0.12, 0, 1) * (d > 0.07))[..., None] * 0.5
save('slot_on', lit, 96 / lit.shape[0]); META['slot_on'].update(slice=14)

# round pieces: the thin spiked ring (attack, touch buttons), the gemmed boss (level medallion, knobs)
save('ring', regrade(rings[33:607, 655:1223]), 192 / 574)
save('boss', regrade(buttons[76:498, 102:522]), 160 / 422)
save('boss_on', regrade(buttons[76:498, 730:1149], 0.7), 160 / 422)

# switches: an empty socket, and the same with a lit ember in it
sock = fit(regrade(sockets[33:583, 50:583], 0.8), 72 / 550)
save('switch_off', sock, 1)
gem = gems[675:855, 294:471]                                   # the lit amber
gm = fit(gem, 50 / 180); on = sock.copy(); over(on, gm, (on.shape[1] - gm.shape[1]) // 2, (on.shape[0] - gm.shape[0]) // 2 + 1)
save('switch_on', on, 1)

# the vitals frame: bm's bar frame with the lip cut down; ends keep their gems
bf = bars[71:266, 43:1493]
save('barframe', regrade(bf), 0.5); META['barframe'].update(slice=[0, 60])

# parchment for speech and letters
pp = paper[13:1240, 10:1243]
h, s, v = hsv(pp); pp2 = np.concatenate([rgb(h, s * 0.8, v * 0.93), pp[..., 3:4]], -1)
save('paper', pp2, 0.33, 86); META['paper'].update(slice=40)

json.dump(META, open(os.path.join(OUT, 'hb.json'), 'w'), indent=1)

# ------------------------------------------------------------------ a check sheet
if len(sys.argv) > 2:
    os.makedirs(sys.argv[2], exist_ok=True)
    names = sorted(META); W = 1500; x = y = 10; rowh = 0
    sheet = Image.new('RGBA', (W, 1400), (38, 34, 46, 255))
    for nme in names:
        im = Image.open(os.path.join(OUT, nme + '.webp')).convert('RGBA')
        if im.width > 700: im = im.resize((700, round(im.height * 700 / im.width)))
        if x + im.width > W - 10: x = 10; y += rowh + 14; rowh = 0
        sheet.alpha_composite(im, (x, y)); x += im.width + 14; rowh = max(rowh, im.height)
    sheet.crop((0, 0, W, y + rowh + 10)).convert('RGB').save(os.path.join(sys.argv[2], 'forge.png'))
print('forged', len(META), 'pieces ->', OUT, sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, 'KB')

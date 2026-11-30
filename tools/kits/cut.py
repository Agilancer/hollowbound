"""Cutting a generated sheet into pieces with nothing bled in from the neighbours.

The sheets are RGBA with a faint haze of nearly transparent colour between the pieces. A piece's CORE is a connected
run of nearly opaque pixels (the heat map: alpha >= HOT); every fainter pixel then belongs to the core it lies nearest
to, and only if it is warm and touches it. A crop of one piece is masked by that map, so a neighbour whose box
overlaps it, and the haze, never come along."""
import functools
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HOT, WARM, MIN = 150, 60, 500


@functools.lru_cache(maxsize=6)
def cut(path, hot=HOT):
    """-> (rgba array, owner map, boxes[[x0,y0,x1,y1]...]): owner[y,x] = piece number + 1, 0 = nobody's."""
    px = np.asarray(Image.open(path).convert('RGBA')).copy(); a = px[..., 3]
    lab, n = nd.label(a >= hot, np.ones((3, 3)))
    area = nd.sum(a >= hot, lab, range(1, n + 1)); sl = nd.find_objects(lab)
    big = [i + 1 for i in range(n) if area[i] >= MIN]
    renum = np.zeros(n + 1, np.int32)
    for k, i in enumerate(big): renum[i] = k + 1
    # crumbs (sparks, detached tassels) join the piece they all but touch
    own = renum[lab]; dist, ix = nd.distance_transform_edt(own == 0, return_indices=True)
    for i in range(1, n + 1):
        if renum[i] or area[i - 1] < 4: continue
        s = sl[i - 1]; m = lab[s] == i; d = np.where(m, dist[s], 1e9); j = np.unravel_index(d.argmin(), d.shape)
        if d[j] <= 14: renum[i] = own[ix[0][s][j], ix[1][s][j]]
    own = renum[lab]
    dist, ix = nd.distance_transform_edt(own == 0, return_indices=True)
    near = own[ix[0], ix[1]]; warm = (a >= WARM) & (dist <= 5)
    own = np.where(own > 0, own, np.where(warm, near, 0))
    boxes = [[s[1].start, s[0].start, s[1].stop, s[0].stop] if s else None for s in nd.find_objects(own)]
    return px, own, boxes


def piece(path, k):
    """piece k alone on nothing, alpha scaled so the sheets' 254 ceiling is opaque."""
    px, own, boxes = cut(path); x0, y0, x1, y1 = boxes[k]
    c = px[y0:y1, x0:x1].copy(); c[own[y0:y1, x0:x1] != k + 1] = 0
    return Image.fromarray(c, 'RGBA')


def swatches(path):
    """the 20 texture squares of a swatch sheet, in reading order, trimmed of the sheet's soft border."""
    px, own, boxes = cut(path, 200)
    bs = [b for b in boxes if b and (b[2] - b[0]) * (b[3] - b[1]) > 20000]
    ys = sorted({round((b[1] + b[3]) / 2 / 60) for b in bs}); bs.sort(key=lambda b: (b[1] + b[3]) / 2)
    out = []
    for r in range(0, len(bs), 5): out += sorted(bs[r:r + 5], key=lambda b: b[0])
    del ys
    return [px[y0 + 4:y1 - 4, x0 + 4:x1 - 4].copy() for x0, y0, x1, y1 in out]

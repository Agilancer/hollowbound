"""Check sheets of the baked kits: every walked piece with its walk line (red), feet (green) and repeat (blue), by biome.
usage: py -3.12 tools/kits/contact.py OUT [biome ...]"""
import json, os, sys
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(HERE, '..', '..', 'assets')
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(os.path.join(HERE, '.cache'))):
    b = f[:-5]
    if len(sys.argv) > 2 and b not in sys.argv[2:]: continue
    K = json.load(open(os.path.join(HERE, '.cache', f))); W = 1900; im = Image.new('RGB', (W, 3000), (58, 52, 76)); d = ImageDraw.Draw(im); x = y = 6; rh = 0; pages = {}
    def get(r):
        if r['src'] not in pages: pages[r['src']] = Image.open(os.path.join(A, r['src'])).convert('RGBA')
        X, Y, w, h = r['rect']; return pages[r['src']].crop((X, Y, X + w, Y + h))
    def place(w, h):
        global x, y, rh
        if x + w > W - 6: x = 6; y += rh + 22; rh = 0
        p = (x, y); x += w + 14; rh = max(rh, h); return p
    for ty in ('spans', 'plats', 'arcades', 'stones'):
        for r in K.get(ty, []):
            px, py = place(r['w'], r['h']); s = get(r); im.paste(s, (px, py), s); d.line((px, py + r['top'], px + r['w'], py + r['top']), fill=(255, 60, 60))
            for fx, fw in r.get('feet', []): d.rectangle((px + fx, py + r['h'], px + fx + fw, py + r['h'] + 4), fill=(80, 255, 80))
            if 'seg' in r: d.line((px + r['seg'][0], py + r['h'] + 7, px + r['seg'][1], py + r['h'] + 7), fill=(90, 150, 255), width=2)
            d.text((px, py + r['h'] + 8), f"{ty[:2]} {r['id']} {r['w']} c{r.get('cost', '')}", fill=(255, 255, 160))
    x = 6; y += rh + 30; rh = 0
    for m in K.get('mods', []):            # each modular ledge put together: end, middles, end, on one walk line
        ps = [m['L'], *m['M'], *m['M'], m['R']]; tops = max(p['top'] for p in ps); w = sum(p['w'] for p in ps); h = tops + max(p['h'] - p['top'] for p in ps); px, py = place(min(w, W - 20), h)
        for p in ps: s = get(p); im.paste(s, (px, py + tops - p['top']), s); px += p['w']
    x = 6; y += rh + 30; rh = 0
    for ty in ('ladders', 'ropes', 'chains', 'vines'):
        for r in K.get(ty, []):
            px, py = place(r['w'], 200); s = get(r)
            for q in range(0, 200, r['period']): im.paste(s, (px, py + q), s)
    for r in K.get('pillars', []): px, py = place(r['w'], r['h']); s = get(r); im.paste(s, (px, py), s); d.line((px - 3, py + r['seg'][0], px - 3, py + r['seg'][1]), fill=(90, 150, 255), width=3); d.text((px, py + r['h']), f"{r['cost']}", fill=(255, 255, 160))
    x = 6; y += rh + 30; rh = 0; im.crop((0, 0, W, min(3000, y))).save(os.path.join(out, b + '.png'))
    if 'tex' in K:
        T = Image.new('RGB', (1900, 1900), (0, 0, 0)); x = y = 0
        for n, r in K['tex'].items():
            s = get(r).convert('RGB')
            for i in range(2):
                for j in range(1 if n[:2] in ('fl', 'co', 'fr') else 2): T.paste(s.resize((r['w'] * 1, r['h'])), (x + i * r['w'], y + j * r['h']))
            ImageDraw.Draw(T).text((x + 3, y + 3), n, fill=(255, 255, 0)); x += 2 * r['w'] + 6
            if x > 1500: x = 0; y += 2 * 140 if n[:2] not in ('fl', 'co', 'fr') else 130
        T.save(os.path.join(out, b + '_tex.png'))
    if 'props' in K:
        x = y = 6; rh = 0; P = Image.new('RGB', (W, 2400), (58, 52, 76)); dd = ImageDraw.Draw(P)
        for n, ps in K['props'].items():
            for r in ps:
                px, py = place(r['rect'][2], r['rect'][3]); s = get(r); P.paste(s, (px, py), s); dd.text((px, py + r['rect'][3]), r['tag'], fill=(255, 255, 160))
                if 'flame' in r: fx, fy, fr = r['flame']; dd.ellipse((px + fx - fr, py + fy - fr, px + fx + fr, py + fy + fr), outline=(0, 255, 0))
        P.crop((0, 0, W, y + rh + 20)).save(os.path.join(out, b + '_props.png'))

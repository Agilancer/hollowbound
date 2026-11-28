"""Line-up sheets: every prop/ledge/ladder/door of a theme drawn at its in-game height (1px = 1 world unit / SCALE)
next to a 100-unit hero bar, labelled code / h / layer / on.  usage: python3 tools/themes_new/lineup.py OUTDIR [theme,...]"""
import sys, os, re
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import spec, gen
out = sys.argv[1]; only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(spec.THEMES)
os.makedirs(out, exist_ok=True)
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
except Exception: F = ImageFont.load_default()
SC = 0.75
for tid in only:
    s = spec.THEMES[tid]; items = []
    for line in re.split(r'[|\n]', s['props']):
        p = line.split()
        if p: items.append((p[0], int(p[1]), p[2] + ' ' + p[3]))
    for c in s['ladders'].split(): items.append((c, 100, 'LADDER'))
    for c in s['doors'].split(): items.append((c, 300, 'DOOR'))
    for c in re.findall(r'\S+#\d+', s['ledges']): items.append((c, 0, 'LEDGE'))
    for c in re.findall(r'\S+#\d+', s['bridges']): items.append((c, 0, 'BRIDGE'))
    W = 2400; x = 10; y = 40; rowH = 0; tiles = []
    for code, h, kind in items:
        im = crop(gen.sid(code)); k = (h / im.height if h else 1) * SC
        im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
        if x + im.width + 40 > W: x = 10; y += rowH + 40; rowH = 0
        tiles.append((im, x, y, code, h, kind)); x += im.width + 40; rowH = max(rowH, im.height, int(100 * SC))
    H = y + rowH + 40
    M = Image.new('RGB', (W, H), (40, 42, 50)); d = ImageDraw.Draw(M)
    for im, x, y, code, h, kind in tiles:
        base = y + max(int(100 * SC), 0)
        M.paste(im, (x, y + (rowH if False else 0)), im)
        d.rectangle([x - 8, y + im.height - int(100 * SC), x - 4, y + im.height], fill=(255, 60, 60))
        d.text((x, y + im.height + 2), f'{code} {h} {kind}', fill=(255, 255, 0), font=F)
    M.save(os.path.join(out, f'{tid}.png')); print(tid, M.size)

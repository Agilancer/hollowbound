#!/usr/bin/env python3
"""Grave Hand's few pictures of its own, cut from a Velscour checkout into assets/poker (the rest it shares with Hollowbound).
   python3 tools/poker/import.py /path/to/velscour
   pedlar.webp  the Traveling Merchant: idle, point, happy (256 x 192 each, feet on row 186)
   chests.webp  Velscour's four chests as they are (chests.json: rareOpen, open, rareClosed, closed)"""
import sys, shutil, json
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1]) / 'assets'
out = Path(__file__).resolve().parents[2] / 'assets' / 'poker'
out.mkdir(parents=True, exist_ok=True)
man = json.loads((src / 'sprites/townsfolk/manifest.json').read_text())
who = next(c for c in man['characters'] if c['name'] == 'Traveling Merchant')
fw, fh = man['frameSize']
sheet = Image.open(src / f"sprites/townsfolk/{who['id']}.webp").convert('RGBA')
want = ['idle_1', 'point', 'happy']
strip = Image.new('RGBA', (fw * len(want), fh))
for i, name in enumerate(want):
    k = who['frames'].index(name)
    strip.paste(sheet.crop((k * fw, 0, (k + 1) * fw, fh)), (i * fw, 0))
strip.save(out / 'pedlar.webp', lossless=True, method=6)
shutil.copy(src / 'props/chests.webp', out / 'chests.webp')
shutil.copy(src / 'props/chests.json', out / 'chests.json')
print('wrote', *(p.name for p in sorted(out.iterdir())))

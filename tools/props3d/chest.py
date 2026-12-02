"""The storage chest: bm's animated treasure chest (assets/game/items/chest.glb: chest_body + chest_lid hinged at the back,
clip chest_lidAction) made lean for this game's cells: only the colour map is kept (mesh3d.js lights it itself), at 512 px.

    python3 tools/props3d/chest.py /path/to/bm        -> assets/models/props/chest.glb
"""
import io, json, os, struct, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = os.path.join(sys.argv[1], 'assets', 'game', 'items', 'chest.glb')
b = open(src, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
view = lambda i: bin_[j['bufferViews'][i].get('byteOffset', 0):][:j['bufferViews'][i]['byteLength']]

mat = j['materials'][0]
tex = j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]
img = j['images'][tex['extensions']['EXT_texture_webp']['source']]
im = Image.open(io.BytesIO(view(img['bufferView']))).convert('RGB').resize((512, 512), Image.LANCZOS)
out = io.BytesIO(); im.save(out, 'WEBP', quality=90, method=6)

keep = [v for i, v in enumerate(j['bufferViews']) if not any(m.get('bufferView') == i for m in j['images'])]
remap, blob = {}, bytearray()
def put(data, v=None):
    while len(blob) % 4: blob.append(0)
    nv = {k: x for k, x in (v or {}).items() if k not in ('byteOffset', 'byteLength', 'buffer')}
    nv.update(buffer=0, byteOffset=len(blob), byteLength=len(data)); blob.extend(data); return nv
views = []
for i, v in enumerate(j['bufferViews']):
    if v in keep: remap[i] = len(views); views.append(put(view(i), v))
for a in j['accessors']: a['bufferView'] = remap[a['bufferView']]
views.append(put(out.getvalue()))
j['bufferViews'] = views
j['images'] = [{'mimeType': 'image/webp', 'bufferView': len(views) - 1, 'name': 'chest'}]
j['textures'] = [{'extensions': {'EXT_texture_webp': {'source': 0}}, 'sampler': 0}]
j['materials'] = [{'name': 'chest', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}]
while len(blob) % 4: blob.append(0)
j['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
dst = os.path.join(ROOT, 'assets', 'models', 'props', 'chest.glb')
with open(dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
print(dst, os.path.getsize(dst), 'bytes')

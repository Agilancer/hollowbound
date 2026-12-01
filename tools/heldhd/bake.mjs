// Velscour's held gear (tools/weapons3d*.js: 35 sets of 50 three.js designs) rendered again at 4x for the high-res heroes.
// Same models, pose, light and frame as the pixel bake (assets/sprites/held/<set>.json: each design's box, the fist), so
// offsets, sockets and effect points are shared. Per set and rarity: assets/sprites/held/hd/<set>_<r>.webp (art, smooth
// edges, a thin dark line) and <set>_<r>.png (the palette mask: grey = region code * 40), with [x, y, w, h, off x, off y] (the offset in art px from the design's pixel box) in hd/index.json.
//   node tools/heldhd/bake.mjs /path/to/velscour [sets,..|all]      (needs the network: three.js from jsDelivr; py -3.12 or PYTHON with Pillow)
// /path/to/velscour needs tools/, src/, assets/source/materials, assets/models/held/textures (a fresh checkout, never edited here).
import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const { launch } = await import('../pw.mjs');
const [V, which = 'all'] = process.argv.slice(2);
if (!V) { console.log('usage: node tools/heldhd/bake.mjs /path/to/velscour [sets]'); process.exit(1); }
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), HELD = path.join(ROOT, 'assets/sprites/held'), OUT = path.join(HELD, 'hd');
const HD = 4, SUB = 4, PAD = 12;       // art px of room round the pixel box (tips too fine for the pixel art), cropped after

// appended to Velscour's handheld3d.js as it is served: one piece, its own box, HD * SUB render px per art px
const EXTRA = `
export function bakeHD(it, A, box, HD, SUB) {
  const { renderer, scene, card, fist, bfist, plane } = rig(), K = HD * SUB, [bx, by, bw, bh] = box, W2 = bw * HD, H2 = bh * HD;
  light(A); card.visible = false; fist.visible = false; bfist.visible = !!it.dome;
  if (it.dome) { const g = new THREE.SphereGeometry(1, 64, 48); g.scale(it.hand[2], it.hand[3], it.dome); g.translate(it.hand[0], -it.hand[1], 0); bfist.geometry = g; }
  it.obj.traverse((m) => { if (m.isMesh) for (const mt of [].concat(m.material)) if (mt.map) mt.map.anisotropy = 8; });
  scene.add(it.obj); it.obj.updateMatrixWorld(true);
  const cam = new THREE.OrthographicCamera(bx, bx + bw, -by, -(by + bh), 1, 2000); cam.position.set(0, 0, 1000);
  renderer.setSize(bw * K, bh * K, false);
  const read = () => { const c = document.createElement('canvas'); c.width = bw * K; c.height = bh * K; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(renderer.domElement, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  renderer.render(scene, cam); const d = read();
  const rd = regionPass(it.obj, () => { renderer.render(scene, cam); return read(); });
  scene.remove(it.obj); dispose(it.obj);
  if (bfist.geometry !== plane) { bfist.geometry.dispose(); bfist.geometry = plane; } bfist.visible = false;
  const art = document.createElement('canvas'), mask = document.createElement('canvas'); art.width = mask.width = W2; art.height = mask.height = H2;
  const ax = art.getContext('2d'), mx = mask.getContext('2d'), ai = ax.createImageData(W2, H2), mi = mx.createImageData(W2, H2), cov = new Float32Array(W2 * H2), col = new Float32Array(W2 * H2 * 3), n = new Uint8Array(8);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    let r = 0, g = 0, b = 0, a = 0; n.fill(0);
    for (let v = 0; v < SUB; v++) for (let u = 0; u < SUB; u++) { const i = ((y * SUB + v) * W2 * SUB + x * SUB + u) * 4, al = d[i + 3] / 255; r += d[i] * al; g += d[i + 1] * al; b += d[i + 2] * al; a += al; if (rd[i + 3] > 128) n[Math.min(7, Math.round(rd[i] / 40))]++; }
    const o = y * W2 + x; if (a < 0.01) continue; cov[o] = a / (SUB * SUB); col[o * 3] = r / a; col[o * 3 + 1] = g / a; col[o * 3 + 2] = b / a;
    let best = 6, bn = 0; for (let k = 1; k < 8; k++) if (n[k] > bn) { bn = n[k]; best = k; }
    if (cov[o] > 0.3) { mi.data[o * 4] = mi.data[o * 4 + 1] = mi.data[o * 4 + 2] = best * 40; mi.data[o * 4 + 3] = 255; }
  }
  // the dark line: coverage spread LINE px, soft at its rim, under the piece
  const LINE = 2.6, R = 4, LC = [26, 16, 12];
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const o = y * W2 + x, c = cov[o]; let ln = 0;
    if (c < 0.999) for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W2 || Y >= H2) continue; const q = cov[Y * W2 + X]; if (q > 0.02) ln = Math.max(ln, q * Math.min(1, Math.max(0, LINE + 0.5 - Math.hypot(u, v)))); }
    ln *= 0.92; const al = c + ln * (1 - c); if (al < 0.01) continue;
    for (let k = 0; k < 3; k++) ai.data[o * 4 + k] = (col[o * 3 + k] * c + LC[k] * ln * (1 - c)) / al; ai.data[o * 4 + 3] = al * 255;
  }
  // cropped to what is drawn, on whole art px; where that lies from the box's corner
  let x0 = W2, y0 = H2, x1 = 0, y1 = 0;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (ai.data[(y * W2 + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x0 === 0 || y0 === 0 || x1 === W2 - 1 || y1 === H2 - 1) console.error('reaches the edge of its room: ' + it.label);
  x0 = Math.floor(x0 / HD) * HD; y0 = Math.floor(y0 / HD) * HD; x1 = Math.ceil((x1 + 1) / HD) * HD; y1 = Math.ceil((y1 + 1) / HD) * HD;
  ax.putImageData(ai, 0, 0); mx.putImageData(mi, 0, 0);
  const crop = (c) => { const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(c, -x0, -y0); return o; };
  return { art: crop(art), mask: crop(mask), ox: x0 / HD, oy: y0 / HD };
}
`;
// a shield's quarters are rectangles wider than its face (the pixel art hides it): cut to the shield's outline
const QUARTER = [["relief([[-12, cy], [0, cy], [0, cy + 16], [-12, cy + 16]], ", 'relief(quarterOf(inset(out, 0.9), -1, 1, cy), '], ["relief([[0, cy], [12, cy], [12, cy - 22], [0, cy - 22]], ", 'relief(quarterOf(inset(out, 0.9), 1, -1, cy), ']];
const QUARTER_OF = `
function quarterOf(pts, sx, sy, cy) {
  const cut = (P, f) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], u = f(a), v = f(b), t = u / (u - v), x = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return u >= 0 ? (v >= 0 ? [a] : [a, x]) : v >= 0 ? [x] : []; });
  return cut(cut(pts, (p) => p[0] * sx), (p) => (p[1] - cy) * sy);
}
`;
// a boomerang's inlay lies level with its face and flickers through it: raised a hair
const INLAY = 'R >= 3 ? M.glow : paint, 0, 0.75)';
const fixes = (t) => { if (!t.includes(INLAY)) throw new Error('the boomerang inlay has changed in weapons3d_families.js: look at INLAY'); t = t.replace(INLAY, INLAY.replace('0.75)', '0.85)')); for (const [a, b] of QUARTER) { if (!t.includes(a)) throw new Error('the shield quarters have changed in weapons3d_families.js: look at QUARTER'); t = t.replace(a, b); } return t + QUARTER_OF; };
const PAGE = `<!doctype html><meta charset="utf-8"><base href="/"><script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/" } }</script>
<script type="module">
import { init, bakeHD, FIST_R, ATTEMPTS } from './tools/handheld3d.js';
import { SETS, designs, heldItem } from './tools/weapons3d.js';
await init();
window.SETS = Object.keys(SETS);
window.bakeSet = (set, meta, HD, SUB, PAD) => {
  const S = SETS[set], r = FIST_R[S.cls || 'paladin'] || 4.5, f = [...meta.fist, r, r], groups = [[], [], [], [], [], []], at = [];
  for (const d of designs(set)) {
    const m = meta.designs[d.i], box = [Math.round(m.off[0] + meta.fist[0]) - PAD, Math.round(m.off[1] + meta.fist[1]) - PAD, m.size[0] + PAD * 2, m.size[1] + PAD * 2];
    const it = heldItem(d, f); if (it.label !== m.name || d.rarity !== m.rarity) throw new Error(set + ' ' + d.i + ': ' + it.label + ' is not ' + m.name);
    groups[d.rarity].push({ i: d.i, ...bakeHD(it, ATTEMPTS[13], box, HD, SUB) });
  }
  const sheets = groups.map((g) => {
    const order = [...g].sort((a, b) => b.art.height - a.art.height), WD = Math.max(1024, ...g.map((p) => p.art.width)); let x = 0, y = 0, row = 0, w = 0;
    for (const p of order) { if (x + p.art.width > WD) { x = 0; y += row + 2; row = 0; } at[p.i] = [x, y, p.art.width, p.art.height, p.ox - PAD, p.oy - PAD]; x += p.art.width + 2; row = Math.max(row, p.art.height); w = Math.max(w, x - 2); }
    const c = document.createElement('canvas'), k = document.createElement('canvas'); c.width = k.width = w; c.height = k.height = y + row;
    for (const p of g) { c.getContext('2d').drawImage(p.art, at[p.i][0], at[p.i][1]); k.getContext('2d').drawImage(p.mask, at[p.i][0], at[p.i][1]); }
    return [c.toDataURL('image/png'), k.toDataURL('image/png')];
  });
  return { sheets, at };
};
window.ready = true;
</script>`;
const TYPE = { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html' };
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/heldhd.html') { s.setHeader('content-type', 'text/html'); return s.end(PAGE); }
  const f = path.join(V, p); if (!path.resolve(f).startsWith(path.resolve(V)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream');
  s.end(p === '/tools/handheld3d.js' ? fs.readFileSync(f, 'utf8') + EXTRA : p === '/tools/weapons3d_families.js' ? fixes(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f));
}).listen(0);
await new Promise((r) => server.on('listening', r));
const browser = await launch(), page = await browser.newPage();
page.on('pageerror', (e) => console.log('[page]', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('[page]', m.text()));
await page.goto(`http://localhost:${server.address().port}/heldhd.html`);
await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
fs.mkdirSync(OUT, { recursive: true });
const all = await page.evaluate(() => window.SETS), list = which === 'all' ? all : which.split(','), idxFile = path.join(OUT, 'index.json');
const idx = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : { hd: HD, sets: {} }, art = [], masks = [];
for (const set of list) {
  const t0 = Date.now(), meta = JSON.parse(fs.readFileSync(path.join(HELD, set + '.json'), 'utf8'));
  const { sheets, at } = await page.evaluate(([s, m, h, u, p]) => window.bakeSet(s, m, h, u, p), [set, meta, HD, SUB, PAD]);
  sheets.forEach(([a, m], r) => { const n = path.join(OUT, `${set}_${r}`); fs.writeFileSync(n + '.art.png', Buffer.from(a.split(',')[1], 'base64')); fs.writeFileSync(n + '.png', Buffer.from(m.split(',')[1], 'base64')); art.push(n + '.art.png'); masks.push(n + '.png'); });
  idx.sets[set] = at; console.log('baked', set, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
fs.writeFileSync(idxFile, JSON.stringify(idx));
await browser.close(); server.close();
const py = 'import sys, os\nfrom PIL import Image\nfor p in sys.stdin.read().split("\\n"):\n  if not p: continue\n  if p.endswith(".art.png"):\n    Image.open(p).save(p[:-8] + ".webp", "WEBP", quality=88, alpha_quality=95, method=6); os.remove(p)\n  else:\n    im = Image.open(p).convert("RGBA"); r = im.getchannel("R"); a = im.getchannel("A")\n    g = Image.new("L", im.size, 0); g.paste(r, (0, 0), a); g.save(p, optimize=True)\n';
const [cmd, ...pre] = (process.env.PYTHON || 'py -3.12').split(' ');
const r = spawnSync(cmd, [...pre, '-c', py], { input: [...art, ...masks].join('\n'), stdio: ['pipe', 'inherit', 'inherit'] });
console.log(r.status === 0 ? `wrote ${art.length} sheets to ${OUT}` : 'WebP conversion failed');

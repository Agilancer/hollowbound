// The Lancer's spinning shields (and the Paladin's thrown one) as real 3D models, after Velscour's lancershields.js:
// each is built at load time from its golden turntable sheet (assets/fx/lancer/spinning_<variant>.png, 4 x 2 cells of
// 44 x 56; frame 0 the front, 4 the back, 2 and 6 edge-on). The model is an extruded slab: the silhouette and front cap
// texture from frame 0 (stray pixels dropped), the back cap from frame 4 mirrored and fitted onto the silhouette, the
// slab's thickness and the rim's colour by height from the edge-on frames. It goes through the beast path
// (gfx/beasts3d.js, gpu/mesh3d.js) as 'shield_<variant>': y up, the front faces +z, origin at its centre, 1 unit = 1 px
// of the sheet (~40 tall).
//   drawShield3D(rd, variant, x, y, o) -> false until built (keep the flat shape); o is drawBeast's (k, yaw, rot, tilt ...)
//   shieldVariant(skillName)  which of the four a Lancer ability wears (Velscour's LANCER_SHIELD_ABILITY)
import { asset } from '../core/paths.js';
import { drawBeast, defineModel, beastReady } from './beasts3d.js';

const SHEET = { round: 'round', diamond: 'diamond', kite: 'kite', tower: 'tower' };
const FW = 44, FH = 56, COLS = 4, FRONT = 0, BACK = 4, EDGES = [2, 6];
export const LANCER_SHIELD = { 'Tower Shield': 'round', 'Storm Bulwark': 'diamond', 'Burning Aegis': 'kite', 'Frost Rampart': 'tower',
  'Holy Citadel': 'round', 'Shield Storm': 'diamond', 'Bastion of Ten': 'tower' };
export const shieldVariant = (name) => LANCER_SHIELD[name] || 'round';
const state = new Map();      // variant -> 'loading' | 'ready' | 'failed'

function blob(px) {          // the largest connected opaque blob of a cell (strays dropped), its mask and bounds
  const lab = new Int32Array(FW * FH), d = px.data; let best = 0, bestN = 0, id = 0;
  for (let s = 0; s < FW * FH; s++) {
    if (lab[s] || d[s * 4 + 3] < 24) continue;
    const st = [s]; lab[s] = ++id; let n = 0;
    while (st.length) { const p = st.pop(), x = p % FW, y = (p / FW) | 0; n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, q = Y * FW + X; if (X < 0 || Y < 0 || X >= FW || Y >= FH || lab[q] || d[q * 4 + 3] < 24) continue; lab[q] = id; st.push(q); } }
    if (n > bestN) { bestN = n; best = id; }
  }
  const mask = new Uint8Array(FW * FH); let x0 = FW, x1 = -1, y0 = FH, y1 = -1;
  for (let p = 0; p < FW * FH; p++) {
    if (lab[p] !== best) { d[p * 4 + 3] = 0; continue; }
    if (d[p * 4 + 3] < 90) continue;
    mask[p] = 1; const x = p % FW, y = (p / FW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { px, mask, x0, x1, y0, y1, cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, bw: x1 - x0 + 1, bh: y1 - y0 + 1 };
}
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1; let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const dd = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (dd > far) { far = dd; at = i; } }
  if (far <= tol) return [pts[0], pts[pts.length - 1]];
  return simplify(pts.slice(0, at + 1), tol).slice(0, -1).concat(simplify(pts.slice(at), tol));
}
function outline(b) {        // the silhouette, row by row down the left side and back up the right, simplified
  const left = [], right = [];
  for (let y = b.y0; y <= b.y1; y++) { let l = -1, r = -1; for (let x = 0; x < FW; x++) if (b.mask[y * FW + x]) { if (l < 0) l = x; r = x; } if (l < 0) continue; left.push([l, y], [l, y + 1]); right.push([r + 1, y], [r + 1, y + 1]); }
  right.reverse();
  return simplify(left, 0.8).concat(simplify(right, 0.8));
}
const cellOf = (g, f) => g.getImageData((f % COLS) * FW, Math.floor(f / COLS) * FH, FW, FH);

async function build(variant, img) {
  const c = document.createElement('canvas'); c.width = FW * COLS; c.height = FH * 2;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const front = blob(cellOf(g, FRONT)), back = blob(cellOf(g, BACK)), edges = EDGES.map((f) => blob(cellOf(g, f)));
  // slab thickness: the median width of the edge-on frames; the rim's colour by height from them too
  const widths = []; for (const e of edges) for (let y = e.y0; y <= e.y1; y++) { let n = 0; for (let x = e.x0; x <= e.x1; x++) n += e.mask[y * FW + x]; if (n) widths.push(n); }
  widths.sort((a, b) => a - b); const T = Math.max(2, Math.min(5, (widths[widths.length >> 1] || 3) * 0.75));
  const rows = edges.map((e) => { const out = [], d = e.px.data; for (let y = e.y0; y <= e.y1; y++) { let r = 0, gg = 0, bl = 0, n = 0; for (let x = e.x0; x <= e.x1; x++) { if (!e.mask[y * FW + x]) continue; const p = (y * FW + x) * 4; r += d[p]; gg += d[p + 1]; bl += d[p + 2]; n++; } if (n) out.push([r / n, gg / n, bl / n]); } return out; });
  const rim = (t) => { const s = [0, 0, 0]; for (const o of rows) { const q = o[Math.min(o.length - 1, Math.max(0, Math.round(t * (o.length - 1))))]; s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; } return s.map((v) => v / rows.length / 255); };
  // the caps' textures: each its own small image (no bleeding from the neighbouring cells)
  const tex = async (b) => { const cc = document.createElement('canvas'); cc.width = FW; cc.height = FH; cc.getContext('2d').putImageData(b.px, 0, 0); return createImageBitmap(cc, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
  const images = [await tex(front), await tex(back)];
  const pts = outline(front).map(([x, y]) => ({ U: x - front.cx, V: front.cy - y, t: (y - front.y0) / front.bh, x, y }));
  const sx = back.bw / front.bw, sy = back.bh / front.bh;
  // vertices: 12 floats (pos 3, normal 3, uv 2, weights 4) + 12 bytes (joints 4 x u16, colour 4 x u8)
  const prims = [], T2 = T / 2;
  const prim = (verts, idx, material) => {
    const n = verts.length, vtx = new Float32Array(n * 12), jc = new ArrayBuffer(n * 12), c8 = new Uint8Array(jc);
    verts.forEach((v, i) => { const o = i * 12; vtx.set(v.p, o); vtx.set(v.n, o + 3); vtx[o + 6] = v.uv[0]; vtx[o + 7] = v.uv[1]; vtx[o + 8] = 1; for (let k = 0; k < 4; k++) c8[o + 8 + k] = Math.round(Math.min(1, v.c[k]) * 255); });
    prims.push({ name: 'shield', mesh: 'shield', part: prims.length, vtx, jc, idx: new Uint16Array(idx), count: n, material });
  };
  const W = [1, 1, 1, 1];
  // front cap (+z) and back cap (-z, frame 4 mirrored and fitted): a fan from the centre (the shields are star-shaped about it)
  for (const side of [1, -1]) {
    const verts = [{ p: [0, 0, side * T2], n: [0, 0, side], uv: side > 0 ? [front.cx / FW, front.cy / FH] : [back.cx / FW, back.cy / FH], c: W }], idx = [];
    for (const q of pts) verts.push({ p: [q.U, q.V, side * T2], n: [0, 0, side], c: W, uv: side > 0 ? [q.x / FW, q.y / FH] : [(back.cx - q.U * sx) / FW, (back.cy - q.V * sy) / FH] });
    for (let i = 0; i < pts.length; i++) { const a = 1 + i, b = 1 + ((i + 1) % pts.length); if (side > 0) idx.push(0, b, a); else idx.push(0, a, b); }
    prim(verts, idx, side > 0 ? 0 : 1);
  }
  // the rim: a quad per outline edge, coloured from the edge-on frames
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], q = pts[(i + 1) % pts.length]; area += a.U * q.V - q.U * a.V; }
  const rv = [], ri = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], q = pts[(i + 1) % pts.length]; let nU = q.V - a.V, nV = a.U - q.U; if (area < 0) { nU = -nU; nV = -nV; }
    const L = Math.hypot(nU, nV); if (!L) continue; nU /= L; nV /= L;
    const ca = rim(a.t), cb = rim(q.t), col = [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2, 1], b0 = rv.length, n = [nU, nV, 0];
    rv.push({ p: [a.U, a.V, T2], n, uv: [0, 0], c: col }, { p: [q.U, q.V, T2], n, uv: [0, 0], c: col }, { p: [q.U, q.V, -T2], n, uv: [0, 0], c: col }, { p: [a.U, a.V, -T2], n, uv: [0, 0], c: col });
    if (area < 0) ri.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); else ri.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
  }
  prim(rv, ri, 2);
  const mat = (tex) => ({ name: 'shield', color: [1, 1, 1, 1], tex, emissive: [0, 0, 0], etex: -1, mask: tex >= 0, blend: false, cutoff: tex >= 0 ? 0.35 : 0, doubleSided: true });
  defineModel('shield_' + variant, { nodes: [{ name: 'root', mesh: 0, skin: -1 }], byName: { root: 0 }, parent: new Int16Array([-1]), order: new Int16Array([0]),
    rest: new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1]), pal: new Uint16Array([0]), ibm: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    prims, materials: [mat(0), mat(1), mat(-1)], images, clips: {}, extras: { T } });
}

/** Start building a variant's model (once). */
export function preloadShield3D(variant) {
  if (!SHEET[variant] || state.has(variant) || typeof Image === 'undefined') return;
  state.set(variant, 'loading');
  const img = new Image();
  img.onload = () => { if (img.naturalWidth !== FW * COLS || img.naturalHeight !== FH * 2) { state.set(variant, 'failed'); return; }
    build(variant, img).then(() => state.set(variant, 'ready')).catch((e) => { state.set(variant, 'failed'); console.warn('shield model', variant, e); }); };
  img.onerror = () => state.set(variant, 'failed');
  img.src = asset('fx/lancer/spinning_' + SHEET[variant] + '.png');
}

/** Draw a shield model with its centre at world (x, y); o as drawBeast's (k = world units per sheet pixel). */
export function drawShield3D(rd, variant, x, y, o) {
  if (!rd.mesh3d || !rd.mesh3d.ok) return false;
  preloadShield3D(variant);
  if (state.get(variant) !== 'ready' || !beastReady('shield_' + variant)) return false;
  return drawBeast(rd, 'shield_' + variant, x, y, o);
}

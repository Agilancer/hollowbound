// A small glTF 2.0 binary (.glb) loader and the rig runtime that goes with it. No dependencies.
//   loadGLB(url)      -> a Model: node hierarchy (rest TRS), meshes as GPU-ready vertex arrays, skins folded into one
//                        joint palette, materials (base colour factor + texture, emissive, alpha mode, double sided),
//                        textures as ImageBitmaps (EXT_texture_webp too), animation clips (LINEAR, STEP, CUBICSPLINE).
//   new Poser(model)  -> poses the rig on the CPU: set(clip, t) / mix(clip, t, w) / bones({...}) / solve(root) /
//                        write(out, off) writes the joint matrices (root * world * inverseBind) for GPU skinning.
// Conventions (assets/models/beasts): y up, the creature faces +z, feet or hover point at the origin.
// Vertex layout handed to src/gpu/mesh3d.js: `vtx` Float32Array of 12 floats a vertex (pos 3, normal 3, uv 2, weights 4)
// and `jc` (12 bytes a vertex: joints as 4 x uint16 into the model's palette, colour as 4 x unorm8).
// A mesh without a skin rides its node: it gets one palette entry of its own, so everything draws through one path.

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const STEP = 1, CUBIC = 2;
export const TRS = 10;                         // floats per node in a pose: t(3) r(4) s(3)
const srgb = (v) => Math.pow(Math.max(0, v), 1 / 2.2);

/** Accessor i as a tight typed array (a copy). float: convert to Float32 (normalised ints become 0..1 / -1..1). */
function accessor(j, bin, i, float) {
  const a = j.accessors[i], n = NCOMP[a.type], C = COMP[a.componentType], sz = C.BYTES_PER_ELEMENT, len = a.count * n;
  let out;
  if (a.bufferView == null) out = new C(len);
  else {
    const v = j.bufferViews[a.bufferView], off = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || n * sz;
    if (stride === n * sz) out = new C(bin.buffer.slice(off, off + len * sz));
    else {
      out = new C(len);
      const dv = new DataView(bin.buffer, off), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
      for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) out[e * n + c] = dv[get](e * stride + c * sz, true);
    }
  }
  if (a.sparse) {
    const s = a.sparse, iv = j.bufferViews[s.indices.bufferView], IC = COMP[s.indices.componentType];
    const io = bin.byteOffset + (iv.byteOffset || 0) + (s.indices.byteOffset || 0), idx = new IC(bin.buffer.slice(io, io + s.count * IC.BYTES_PER_ELEMENT));
    const vv = j.bufferViews[s.values.bufferView], vo = bin.byteOffset + (vv.byteOffset || 0) + (s.values.byteOffset || 0), val = new C(bin.buffer.slice(vo, vo + s.count * n * sz));
    for (let e = 0; e < s.count; e++) for (let c = 0; c < n; c++) out[idx[e] * n + c] = val[e * n + c];
  }
  if (float && C !== Float32Array) {
    const f = new Float32Array(len), k = a.normalized ? NORM[a.componentType] : 0;
    if (k) for (let e = 0; e < len; e++) f[e] = Math.max(-1, out[e] / k); else f.set(out);
    return f;
  }
  return out;
}

/** A node's `matrix` as t, r, s (no shear). */
function decompose(m, o, at) {
  let sx = Math.hypot(m[0], m[1], m[2]); const sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10]);
  const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  if (det < 0) sx = -sx;
  const a = m[0] / sx, b = m[4] / sy, c = m[8] / sz, d = m[1] / sx, e = m[5] / sy, f = m[9] / sz, g = m[2] / sx, h = m[6] / sy, i = m[10] / sz, tr = a + e + i;
  let x, y, z, w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (h - f) / s; y = (c - g) / s; z = (d - b) / s; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; w = (h - f) / s; x = s / 4; y = (b + d) / s; z = (c + g) / s; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; w = (c - g) / s; x = (b + d) / s; y = s / 4; z = (f + h) / s; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; w = (d - b) / s; x = (c + g) / s; y = (f + h) / s; z = s / 4; }
  o[at] = m[12]; o[at + 1] = m[13]; o[at + 2] = m[14]; o[at + 3] = x; o[at + 4] = y; o[at + 5] = z; o[at + 6] = w; o[at + 7] = sx; o[at + 8] = sy; o[at + 9] = sz;
}

/** Parse a .glb ArrayBuffer. opts.images === false skips decoding the textures (tools, tests). */
export async function parseGLB(buf, opts = {}) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) throw new Error('not a glTF 2 binary');
  let j = null, bin = null;
  for (let p = 12; p < dv.byteLength;) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true);
    if (type === 0x4e4f534a) j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p + 8, len)));
    else if (type === 0x004e4942 && !bin) bin = new Uint8Array(buf, p + 8, len);
    p += 8 + len;
  }
  if (!j) throw new Error('glb without a JSON chunk');
  for (const e of j.extensionsRequired || []) if (e !== 'EXT_texture_webp' && e !== 'KHR_materials_emissive_strength') throw new Error('glb needs ' + e);

  // ---- nodes: rest pose, parents, an order with parents first
  const N = j.nodes.length, nodes = [], parent = new Int16Array(N).fill(-1), rest = new Float32Array(N * TRS), byName = {};
  j.nodes.forEach((n, i) => {
    const at = i * TRS;
    if (n.matrix) decompose(n.matrix, rest, at);
    else { const t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1]; rest.set(t, at); rest.set(r, at + 3); rest.set(s, at + 7); }
    for (const c of n.children || []) parent[c] = i;
    nodes.push({ name: n.name || 'node' + i, mesh: n.mesh ?? -1, skin: n.skin ?? -1, extras: n.extras || null });
    if (!(nodes[i].name in byName)) byName[nodes[i].name] = i;
  });
  const order = new Int16Array(N); { let k = 0; const walk = (i) => { order[k++] = i; for (const c of j.nodes[i].children || []) walk(c); }; for (let i = 0; i < N; i++) if (parent[i] < 0) walk(i); }

  // ---- the joint palette: every skin's joints, then one entry for each unskinned mesh node
  const palNode = [], ibm = [], skinBase = [];
  for (const s of j.skins || []) {
    skinBase.push(palNode.length);
    const m = s.inverseBindMatrices != null ? accessor(j, bin, s.inverseBindMatrices, true) : null;
    s.joints.forEach((n, k) => { palNode.push(n); for (let e = 0; e < 16; e++) ibm.push(m ? m[k * 16 + e] : (e % 5 === 0 ? 1 : 0)); });
  }

  // ---- materials
  const texImage = (t) => { if (!t) return -1; const x = j.textures[t.index]; return x ? (x.extensions?.EXT_texture_webp?.source ?? x.source ?? -1) : -1; };
  const materials = (j.materials || []).map((m) => {
    const p = m.pbrMetallicRoughness || {}, c = p.baseColorFactor || [1, 1, 1, 1], e = m.emissiveFactor || [0, 0, 0], es = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    return { name: m.name || '', color: [srgb(c[0]), srgb(c[1]), srgb(c[2]), c[3]], tex: texImage(p.baseColorTexture), emissive: [srgb(e[0]) * es, srgb(e[1]) * es, srgb(e[2]) * es], etex: texImage(m.emissiveTexture),
      mask: m.alphaMode === 'MASK', blend: m.alphaMode === 'BLEND', cutoff: m.alphaMode === 'MASK' ? m.alphaCutoff ?? 0.5 : m.alphaMode === 'BLEND' ? 0.35 : 0, doubleSided: !!m.doubleSided };
  });
  if (!materials.length) materials.push({ name: 'default', color: [1, 1, 1, 1], tex: -1, emissive: [0, 0, 0], etex: -1, mask: false, blend: false, cutoff: 0, doubleSided: true });

  // ---- meshes -> primitives (triangles only), one list for the model
  const prims = [];
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  j.nodes.forEach((n, ni) => {
    if (n.mesh == null) return;
    const mesh = j.meshes[n.mesh], skinned = n.skin != null && j.skins && j.skins[n.skin];
    let rigid = -1;
    mesh.primitives.forEach((p, pi) => {
      if (p.mode != null && p.mode !== 4) return;
      const A = p.attributes, pos = accessor(j, bin, A.POSITION, true), cnt = pos.length / 3;
      const idx = p.indices != null ? accessor(j, bin, p.indices) : null;
      let nrm = A.NORMAL != null ? accessor(j, bin, A.NORMAL, true) : null;
      if (!nrm) nrm = smoothNormals(pos, idx);
      const uv = A.TEXCOORD_0 != null ? accessor(j, bin, A.TEXCOORD_0, true) : null, col = A.COLOR_0 != null ? accessor(j, bin, A.COLOR_0, true) : null, cn = col ? col.length / cnt : 0;
      const jt = skinned && A.JOINTS_0 != null ? accessor(j, bin, A.JOINTS_0) : null, wt = jt && A.WEIGHTS_0 != null ? accessor(j, bin, A.WEIGHTS_0, true) : null;
      let base = 0;
      if (jt && wt) base = skinBase[n.skin];
      else { if (rigid < 0) { rigid = palNode.length; palNode.push(ni); for (let e = 0; e < 16; e++) ibm.push(e % 5 === 0 ? 1 : 0); } base = rigid; }
      const vtx = new Float32Array(cnt * 12), jc = new ArrayBuffer(cnt * 12), j16 = new Uint16Array(jc), c8 = new Uint8Array(jc);
      for (let v = 0; v < cnt; v++) {
        const o = v * 12;
        vtx[o] = pos[v * 3]; vtx[o + 1] = pos[v * 3 + 1]; vtx[o + 2] = pos[v * 3 + 2];
        vtx[o + 3] = nrm[v * 3]; vtx[o + 4] = nrm[v * 3 + 1]; vtx[o + 5] = nrm[v * 3 + 2];
        if (uv) { vtx[o + 6] = uv[v * 2]; vtx[o + 7] = uv[v * 2 + 1]; }
        if (jt && wt) {
          let s = wt[v * 4] + wt[v * 4 + 1] + wt[v * 4 + 2] + wt[v * 4 + 3]; if (!(s > 1e-6)) s = 1;
          for (let k = 0; k < 4; k++) { vtx[o + 8 + k] = wt[v * 4 + k] / s; j16[v * 6 + k] = base + jt[v * 4 + k]; }
          if (!(wt[v * 4] + wt[v * 4 + 1] + wt[v * 4 + 2] + wt[v * 4 + 3] > 1e-6)) vtx[o + 8] = 1;
        } else { vtx[o + 8] = 1; j16[v * 6] = base; }
        c8[o + 8] = col ? Math.round(col[v * cn] * 255) : 255; c8[o + 9] = col ? Math.round(col[v * cn + 1] * 255) : 255; c8[o + 10] = col ? Math.round(col[v * cn + 2] * 255) : 255; c8[o + 11] = col && cn > 3 ? Math.round(col[v * cn + 3] * 255) : 255;
      }
      const acc = j.accessors[A.POSITION];
      if (acc.min && acc.max) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], acc.min[k]); hi[k] = Math.max(hi[k], acc.max[k]); }
      const ix = idx ? (cnt > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)) : (cnt > 65535 ? Uint32Array : Uint16Array).from({ length: cnt }, (_, k) => k);
      prims.push({ name: nodes[ni].name, mesh: mesh.name || '', part: pi, vtx, jc, idx: ix, count: cnt, material: p.material ?? 0 });
    });
  });

  // ---- animation clips
  const clips = {};
  for (const a of j.animations || []) {
    const tracks = []; let dur = 0;
    for (const ch of a.channels) {
      const path = ch.target.path, s = a.samplers[ch.sampler];
      if (ch.target.node == null || (path !== 'translation' && path !== 'rotation' && path !== 'scale')) continue;
      const times = accessor(j, bin, s.input, true), values = accessor(j, bin, s.output, true);
      if (!times.length) continue;
      dur = Math.max(dur, times[times.length - 1]);
      tracks.push({ node: ch.target.node, at: path === 'translation' ? 0 : path === 'rotation' ? 3 : 7, size: path === 'rotation' ? 4 : 3,
        interp: s.interpolation === 'STEP' ? STEP : s.interpolation === 'CUBICSPLINE' ? CUBIC : 0, times, values });
    }
    clips[a.name || 'clip' + Object.keys(clips).length] = { name: a.name, dur, tracks };
  }

  // ---- textures
  let images = [];
  if (opts.images !== false && typeof createImageBitmap === 'function') {
    images = await Promise.all((j.images || []).map((im) => {
      if (im.bufferView == null) return null;
      const v = j.bufferViews[im.bufferView], bytes = new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength);
      return createImageBitmap(new Blob([bytes], { type: im.mimeType || 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null);
    }));
  }
  const scene = j.scenes && j.scenes[j.scene || 0], extras = { ...(scene && scene.extras) };
  for (const n of nodes) if (n.extras && n.extras.rad && !extras.rad) extras.rad = n.extras.rad;
  if (lo[0] > hi[0]) { lo = [-1, -1, -1]; hi = [1, 1, 1]; }
  return { nodes, byName, parent, order, rest, pal: Uint16Array.from(palNode), ibm: Float32Array.from(ibm), prims, materials, images, clips, extras,
    min: lo, max: hi, rad: extras.rad || Math.hypot(Math.max(-lo[0], hi[0]), Math.max(-lo[1], hi[1]), Math.max(-lo[2], hi[2])) };
}
export async function loadGLB(url, opts) {
  const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url);
  return parseGLB(await r.arrayBuffer(), opts);
}

function smoothNormals(pos, idx) {
  const n = new Float32Array(pos.length), cnt = idx ? idx.length : pos.length / 3;
  for (let i = 0; i < cnt; i += 3) {
    const a = (idx ? idx[i] : i) * 3, b = (idx ? idx[i + 1] : i + 1) * 3, c = (idx ? idx[i + 2] : i + 2) * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

// ------------------------------------------------------------------ matrices (column-major, affine: last row 0 0 0 1)
/** o[oo..] = a[ao..] * b[bo..] (o must not be a or b at the same offset). */
export function mulAffine(o, oo, a, ao, b, bo) {
  for (let c = 0; c < 4; c++) {
    const x = b[bo + c * 4], y = b[bo + c * 4 + 1], z = b[bo + c * 4 + 2], w = c === 3 ? 1 : 0;
    o[oo + c * 4] = a[ao] * x + a[ao + 4] * y + a[ao + 8] * z + a[ao + 12] * w;
    o[oo + c * 4 + 1] = a[ao + 1] * x + a[ao + 5] * y + a[ao + 9] * z + a[ao + 13] * w;
    o[oo + c * 4 + 2] = a[ao + 2] * x + a[ao + 6] * y + a[ao + 10] * z + a[ao + 14] * w;
    o[oo + c * 4 + 3] = w;
  }
}
function fromTRS(o, oo, p, at) {
  const x = p[at + 3], y = p[at + 4], z = p[at + 5], w = p[at + 6], sx = p[at + 7], sy = p[at + 8], sz = p[at + 9];
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  o[oo] = (1 - yy - zz) * sx; o[oo + 1] = (xy + wz) * sx; o[oo + 2] = (xz - wy) * sx; o[oo + 3] = 0;
  o[oo + 4] = (xy - wz) * sy; o[oo + 5] = (1 - xx - zz) * sy; o[oo + 6] = (yz + wx) * sy; o[oo + 7] = 0;
  o[oo + 8] = (xz + wy) * sz; o[oo + 9] = (yz - wx) * sz; o[oo + 10] = (1 - xx - yy) * sz; o[oo + 11] = 0;
  o[oo + 12] = p[at]; o[oo + 13] = p[at + 1]; o[oo + 14] = p[at + 2]; o[oo + 15] = 1;
}
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// ------------------------------------------------------------------ posing
function sample(clip, t, pose) {
  for (const tr of clip.tracks) {
    const T = tr.times, n = T.length, k = tr.size, V = tr.values, o = tr.node * TRS + tr.at, cub = tr.interp === CUBIC, st = cub ? k * 3 : k, vo = cub ? k : 0;
    let i = 0, u = 0;
    if (t >= T[n - 1]) i = n - 1;
    else if (t > T[0]) { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } i = lo; u = (t - T[i]) / (T[i + 1] - T[i]); }
    const a = i * st + vo;
    if (tr.interp === STEP || u <= 0) { for (let c = 0; c < k; c++) pose[o + c] = V[a + c]; continue; }
    const b = a + st;
    if (cub) {                                  // cubic Hermite spline: [in tangent, value, out tangent] per key
      const dt = T[i + 1] - T[i], u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      for (let c = 0; c < k; c++) pose[o + c] = h00 * V[a + c] + h10 * dt * V[a + k + c] + h01 * V[b + c] + h11 * dt * V[b - k + c];
    } else if (k === 4) {
      const s = V[a] * V[b] + V[a + 1] * V[b + 1] + V[a + 2] * V[b + 2] + V[a + 3] * V[b + 3] < 0 ? -u : u, v = 1 - u;
      for (let c = 0; c < 4; c++) pose[o + c] = V[a + c] * v + V[b + c] * s;
    } else for (let c = 0; c < k; c++) pose[o + c] = V[a + c] + (V[b + c] - V[a + c]) * u;
    if (k === 4) { const l = Math.hypot(pose[o], pose[o + 1], pose[o + 2], pose[o + 3]) || 1; pose[o] /= l; pose[o + 1] /= l; pose[o + 2] /= l; pose[o + 3] /= l; }
  }
}
const wrapT = (clip, t, loop) => (clip.dur <= 0 ? 0 : loop === false ? Math.min(Math.max(0, t), clip.dur - 1e-4) : ((t % clip.dur) + clip.dur) % clip.dur);

/** Poses one model. One Poser serves every instance of its model: pose, solve, write, then the next instance. */
export class Poser {
  constructor(model) {
    this.m = model; const n = model.nodes.length;
    this.pose = new Float32Array(n * TRS); this.tmp = new Float32Array(n * TRS); this.world = new Float32Array(n * 16); this.loc = new Float32Array(16);
    this.pose.set(model.rest);
  }
  /** The rest pose, or a clip at t seconds (loop: false clamps at its end). Unknown clips leave the rest pose. */
  set(clip, t = 0, loop = true) {
    this.pose.set(this.m.rest);
    const c = clip && this.m.clips[clip]; if (c) sample(c, wrapT(c, t, loop), this.pose);
    return this;
  }
  /** Blend a clip over the current pose by w (0..1). A bone the clip does not move blends toward its rest. */
  mix(clip, t = 0, w = 1, loop = true) {
    const c = clip && this.m.clips[clip]; if (!c || w <= 0.001) return this;
    const a = this.pose, b = this.tmp; b.set(this.m.rest); sample(c, wrapT(c, t, loop), b);
    if (w >= 0.999) { a.set(b); return this; }
    for (let o = 0; o < a.length; o += TRS) {
      a[o] += (b[o] - a[o]) * w; a[o + 1] += (b[o + 1] - a[o + 1]) * w; a[o + 2] += (b[o + 2] - a[o + 2]) * w;
      const s = a[o + 3] * b[o + 3] + a[o + 4] * b[o + 4] + a[o + 5] * b[o + 5] + a[o + 6] * b[o + 6] < 0 ? -w : w, v = 1 - w;
      const x = a[o + 3] * v + b[o + 3] * s, y = a[o + 4] * v + b[o + 4] * s, z = a[o + 5] * v + b[o + 5] * s, q = a[o + 6] * v + b[o + 6] * s, l = Math.hypot(x, y, z, q) || 1;
      a[o + 3] = x / l; a[o + 4] = y / l; a[o + 5] = z / l; a[o + 6] = q / l;
      a[o + 7] += (b[o + 7] - a[o + 7]) * w; a[o + 8] += (b[o + 8] - a[o + 8]) * w; a[o + 9] += (b[o + 9] - a[o + 9]) * w;
    }
    return this;
  }
  /** Per-bone tweaks after the clips: { name: { rx, ry, rz (radians, applied Y then X then Z), s, sx, sy, sz } }. */
  bones(map) {
    if (!map) return this;
    const p = this.pose;
    for (const name in map) {
      const i = this.m.byName[name]; if (i == null) continue;
      const w = map[name], o = i * TRS;
      if (w.rx || w.ry || w.rz) {
        const cx = Math.cos((w.rx || 0) / 2), sx = Math.sin((w.rx || 0) / 2), cy = Math.cos((w.ry || 0) / 2), sy = Math.sin((w.ry || 0) / 2), cz = Math.cos((w.rz || 0) / 2), sz = Math.sin((w.rz || 0) / 2);
        const bx = sx * cy * cz + cx * sy * sz, by = cx * sy * cz - sx * cy * sz, bz = cx * cy * sz - sx * sy * cz, bw = cx * cy * cz + sx * sy * sz;      // Euler order YXZ
        const ax = p[o + 3], ay = p[o + 4], az = p[o + 5], aw = p[o + 6];
        p[o + 3] = aw * bx + ax * bw + ay * bz - az * by; p[o + 4] = aw * by - ax * bz + ay * bw + az * bx; p[o + 5] = aw * bz + ax * by - ay * bx + az * bw; p[o + 6] = aw * bw - ax * bx - ay * by - az * bz;
      }
      if (w.s != null || w.sx != null || w.sy != null || w.sz != null) { p[o + 7] *= w.sx ?? w.s ?? 1; p[o + 8] *= w.sy ?? w.s ?? 1; p[o + 9] *= w.sz ?? w.s ?? 1; }
    }
    return this;
  }
  /** World matrices of every node under `root` (a 16-float affine matrix, or none). */
  solve(root) {
    const { order, parent } = this.m, W = this.world, L = this.loc, R = root || IDENT;
    for (let k = 0; k < order.length; k++) {
      const i = order[k], p = parent[i];
      fromTRS(L, 0, this.pose, i * TRS);
      if (p < 0) mulAffine(W, i * 16, R, 0, L, 0); else mulAffine(W, i * 16, W, p * 16, L, 0);
    }
    return this;
  }
  /** Joint matrices (world * inverse bind) into out[off..]; returns how many (the model's palette size). */
  write(out, off) {
    const { pal, ibm } = this.m, W = this.world;
    for (let k = 0; k < pal.length; k++) mulAffine(out, off + k * 16, W, pal[k] * 16, ibm, k * 16);
    return pal.length;
  }
  /** Where a node is after solve(): [x, y, z] in root space, or null. */
  point(name, out = [0, 0, 0]) {
    const i = this.m.byName[name]; if (i == null) return null;
    out[0] = this.world[i * 16 + 12]; out[1] = this.world[i * 16 + 13]; out[2] = this.world[i * 16 + 14]; return out;
  }
}

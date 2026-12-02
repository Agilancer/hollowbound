// Velscour's three.js class models baked into small GLBs the game's own loader reads (src/gfx/glb.js):
//   the Gunner's four turrets and his Bombing Run biplane (Velscour's tools/gunner3d.js, run as it is)
//       -> assets/models/gunner/{turret,flameturret,rocketturret,cryoturret,biplane}.glb
//   the Rogue's and the Ninja's steel (the models of Velscour's src/gfx/blades3d.js build(), the same shapes)
//       -> assets/models/blades/{dagger,kunai,shuriken,caltrop,hook}.glb
//   cd tools/models3d && npm i --no-save three@0.170.0 && node bake.mjs /path/to/velscour [gunner,blades]
// (three.js is used here only, at bake time; the game has no dependencies. texavg.json comes from texavg.py.)
// A GLB: one node per moving part (a turret: stand, head, barrels / lit / pods + exhaust / coils; the plane: body, prop),
// its origin at the part's pivot, so the game turns it with a bone tweak (gfx/machines3d.js). A part's plain materials
// are one mesh with the paint in its vertex colours (a texture is folded into its average colour); every glowing
// material is a mesh node of its own, named `<part>:<material>`, so the game can light or hide it. Marker nodes
// (muzzle, bomb racks) are empty. Positions are int16 in 1/1024 of Velscour's unit (a tile; the blades: their length),
// normals int8, colours unorm8. Gunner models are turned to the game's axes: y up, the barrel / the nose along +z.
import fs from 'fs';
import path from 'path';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

const [V, what = 'gunner,blades'] = process.argv.slice(2);
if (!V) { console.log('usage: node bake.mjs /path/to/velscour [gunner,blades]'); process.exit(1); }
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = path.join(HERE, '../../assets/models');
// Velscour's modules import 'three' by name: resolve it from this folder's node_modules
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return n(s, s === 'three' || s.startsWith('three/') ? { ...c, parentURL: ${JSON.stringify(import.meta.url)} } : c); }`));
const THREE = await import('three');
const AVG = JSON.parse(fs.readFileSync(path.join(HERE, 'texavg.json'), 'utf8'));
const U = 1024, TAU = Math.PI * 2;

function glb(json, bin) {
  const js = Buffer.from(JSON.stringify(json)), jp = Buffer.alloc((4 - (js.length % 4)) % 4, 0x20), bp = Buffer.alloc((4 - (bin.length % 4)) % 4, 0);
  const J = Buffer.concat([js, jp]), B = Buffer.concat([bin, bp]), h = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + J.length + 8 + B.length, 8);
  jh.writeUInt32LE(J.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(B.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, jh, J, bh, B]);
}
const disp = (c) => { const d = c.clone().convertLinearToSRGB(); return [d.r, d.g, d.b]; };

/**
 * root: an Object3D. parts: [{ name, obj }] (the first is the root part; a mesh belongs to its nearest ancestor part).
 * o: { turn: true = Velscour's gunner axes (forward +x, right +z) to the game's (forward +z, left +x), marks: [{ name, part, at: [x, y, z] in
 * the part's own frame, before the turn }], paint(mat, key) -> [r, g, b] display colour or null, vcol(p, n, rgb, key) -> rgb, lit: { part: emissive hex } }
 */
function exportGLB(root, parts, o = {}) {
  root.updateMatrixWorld(true);
  const turn = o.turn ? (x, y, z) => [-z, y, x] : (x, y, z) => [x, y, z];
  const byObj = new Map(parts.map((p, i) => [p.obj, i]));
  const partOf = (ob) => { for (let q = ob; q; q = q.parent) if (byObj.has(q)) return byObj.get(q); return 0; };
  const piv = parts.map((p) => { const v = new THREE.Vector3().setFromMatrixPosition(p.obj.matrixWorld); return turn(v.x, v.y, v.z); });
  const parent = parts.map((p) => (p.obj.parent ? partOf(p.obj.parent) : -1)); parent[0] = -1;
  const groups = new Map();        // 'part|emissive key' -> { part, key, mat, pos, nrm, col, idx, weld }
  root.traverse((ob) => {
    if (!ob.isMesh) return;
    const m = ob.material; if (m.transparent && m.opacity < 0.3) return;                  // (the propeller's blur disc: the game draws its own)
    const pi = partOf(ob), key = o.keyOf ? o.keyOf(m) : m.name, em = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.6;
    const gk = pi + '|' + (em ? key : '');
    let G = groups.get(gk); if (!G) groups.set(gk, (G = { part: pi, key: em ? key : '', mat: m, pos: [], nrm: [], col: [], idx: [], weld: new Map() }));
    const g = ob.geometry.clone().applyMatrix4(ob.matrixWorld); if (!g.attributes.normal) g.computeVertexNormals();
    const pa = g.attributes.position, na = g.attributes.normal, ix = g.index ? g.index.array : null, n = ix ? ix.length : pa.count, P0 = piv[pi];
    const base = em ? [1, 1, 1] : (o.paint && o.paint(m, key)) || disp(m.color);
    for (let k = 0; k < n; k++) {
      const v = ix ? ix[k] : k, raw = [pa.getX(v), pa.getY(v), pa.getZ(v)], p = turn(...raw), nr = turn(na.getX(v), na.getY(v), na.getZ(v));
      const rgb = o.vcol ? o.vcol(raw, nr, base, key) : base;
      const P = [Math.round((p[0] - P0[0]) * U), Math.round((p[1] - P0[1]) * U), Math.round((p[2] - P0[2]) * U)], N = nr.map((c) => Math.round(c * 127)), C = rgb.map((c) => Math.max(0, Math.min(255, Math.round(c * 255))));
      const wk = P.join(',') + '|' + N.join(',') + '|' + C.join(',');
      let w = G.weld.get(wk); if (w == null) { w = G.pos.length / 3; G.weld.set(wk, w); G.pos.push(...P); G.nrm.push(...N, 0); G.col.push(...C, 255); }
      G.idx.push(w);
    }
    for (let k = G.idx.length - 3; k >= 0; k -= 3) if (G.idx[k] === G.idx[k + 1] || G.idx[k + 1] === G.idx[k + 2] || G.idx[k] === G.idx[k + 2]) G.idx.splice(k, 3);
  });
  const bufs = [], views = [], accs = [], meshes = [], materials = []; let off = 0;
  const put = (arr, Type, type, target, extra) => {
    const b = Buffer.from(new Type(arr).buffer); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bufs.push(b); off += b.length;
    const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; }
    const n = { VEC3: 3, VEC4: 4, SCALAR: 1 }[type];
    accs.push({ bufferView: views.length - 1, componentType: { Uint32Array: 5125, Uint16Array: 5123, Int16Array: 5122, Int8Array: 5120, Uint8Array: 5121 }[Type.name], count: arr.length / n, type, ...extra });
    return accs.length - 1;
  };
  const nodes = parts.map((p, i) => ({ name: p.name, translation: (parent[i] < 0 ? piv[i] : piv[i].map((v, k) => v - piv[parent[i]][k])).map((v) => Math.round(v * U)), children: [] }));
  parts.forEach((p, i) => { if (parent[i] >= 0) nodes[parent[i]].children.push(i); });
  let tris = 0;
  const mesh = (G, name, emis) => {
    if (!G.idx.length) return -1;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < G.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], G.pos[i]); hi[i % 3] = Math.max(hi[i % 3], G.pos[i]); }
    const c = emis ? disp(G.mat.color).map((v) => Math.pow(v, 2.2)) : [1, 1, 1];
    const mat = { name, pbrMetallicRoughness: { baseColorFactor: [...c.map((v) => +v.toFixed(4)), 1], metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true };
    if (emis) { const e = emis; mat.emissiveFactor = [e.r, e.g, e.b].map((v) => +Math.min(1, v).toFixed(4)); }
    materials.push(mat);
    const P = put(G.pos, Int16Array, 'VEC3', 34962, { min: lo, max: hi }), N = put(G.nrm, Int8Array, 'VEC4', 34962, { normalized: true }), C = put(G.col, Uint8Array, 'VEC4', 34962, { normalized: true });
    const I = put(G.idx, G.pos.length / 3 > 65535 ? Uint32Array : Uint16Array, 'SCALAR', 34963);
    accs[N].type = 'VEC3'; views[accs[N].bufferView].byteStride = 4;      // (three bytes used of four: aligned)
    meshes.push({ name, primitives: [{ attributes: { POSITION: P, NORMAL: N, COLOR_0: C }, indices: I, material: materials.length - 1 }] });
    tris += G.idx.length / 3;
    return meshes.length - 1;
  };
  for (const G of groups.values()) {
    if (!G.key) { const m = mesh(G, parts[G.part].name); if (m >= 0) nodes[G.part].mesh = m; continue; }
    const name = parts[G.part].name + ':' + G.key, m = mesh(G, name, G.mat.emissive); if (m < 0) continue;
    nodes.push({ name, mesh: m }); nodes[G.part].children.push(nodes.length - 1);
    const lit = o.lit && o.lit[parts[G.part].name];
    if (lit) { /* (unused: a part's glowing copy is made below from its plain mesh) */ }
  }
  for (const [pn, hexc] of Object.entries(o.lit || {})) {                   // a part again as light (the Cryo Turret's coils when it fires)
    const pi = parts.findIndex((p) => p.name === pn), G = groups.get(pi + '|'); if (!G) continue;
    const e = new THREE.Color(hexc), m = mesh({ ...G, mat: { color: new THREE.Color(0xb87850) } }, pn + ':lit', e);
    nodes.push({ name: pn + ':lit', mesh: m }); nodes[pi].children.push(nodes.length - 1);
  }
  for (const k of o.marks || []) {
    const pi = Math.max(0, parts.findIndex((p) => p.name === k.part)), t = turn(...k.at);
    nodes.push({ name: k.name, translation: t.map((v) => Math.round(v * U)) }); nodes[pi].children.push(nodes.length - 1);
  }
  for (const n of nodes) if (n.children && !n.children.length) delete n.children;
  const json = { asset: { version: '2.0', generator: 'hollowbound tools/models3d/bake.mjs' }, scene: 0, scenes: [{ nodes: [0], extras: { unit: U, ...o.extras } }],
    nodes, meshes, materials, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }] };
  return { buf: glb(json, Buffer.concat(bufs)), tris };
}
function write(dir, name, r) { fs.mkdirSync(path.join(OUT, dir), { recursive: true }); fs.writeFileSync(path.join(OUT, dir, name + '.glb'), r.buf); console.log(`${dir}/${name}.glb  ${r.tris} triangles  ${(r.buf.length / 1024).toFixed(0)} KB`); }

// ------------------------------------------------------------------ the Gunner's turrets and biplane
if (what.includes('gunner')) {
  const { TEX } = await import(pathToFileURL(path.join(V, 'tools/airship3d.js')).href);
  const G3 = await import(pathToFileURL(path.join(V, 'tools/gunner3d.js')).href);
  const M = {};
  for (const [k, f] of Object.entries(TEX)) { M[k] = new THREE.MeshStandardMaterial(); M[k].userData.rgb = AVG[f]; if (!AVG[f]) throw new Error('no average colour for ' + f); }
  const keyOf = (m) => { for (const k in M) if (M[k] === m) return k; return m.name || 'mat'; };
  const paint = (m) => { const c = disp(m.color), t = m.userData.rgb || (m === M.redPaint ? AVG[TEX.canvas] : null); return t ? [c[0] * t[0], c[1] * t[1], c[2] * t[2]] : m === M.windscreen ? [0.62, 0.74, 0.84] : c; };
  // rivets and grain the flat colour lost: a little speckle on the big plain faces, by place
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vcol = (p, n, rgb) => { const k = 0.93 + 0.14 * hash(Math.round(p[0] * 9), Math.round(p[1] * 9), Math.round(p[2] * 9)); return [rgb[0] * k, rgb[1] * k, rgb[2] * k]; };
  for (const kind of G3.TURRET_KINDS) {
    const t = G3.buildTurret(M, kind), root = new THREE.Group(); root.add(t.stand, t.head); t.frame(0);
    const parts = [{ name: 'root', obj: root }, { name: 'stand', obj: t.stand }, { name: 'head', obj: t.head }];
    const find = (n) => { let r = null; t.head.traverse((q) => { if (q.name === n && q !== t.head) r = q; }); return r; };
    for (const n of ['barrels', 'lit', 'pods', 'exhaust', 'coils']) { const q = find(n); if (q) { if (n === 'pods') { if (q.parent !== t.head) parts.push({ name: 'pods', obj: q.parent }); else parts.push({ name: 'pods', obj: q }); } else parts.push({ name: n, obj: q }); q.visible = true; } }
    const k = t.info.scale, mz = t.info.muzzle;
    write('gunner', kind, exportGLB(root, parts, { turn: true, keyOf, paint, vcol, lit: kind === 'cryoturret' ? { coils: 0x40c8ff } : null,
      marks: [{ name: 'muzzle', part: 'head', at: [mz[0], mz[1], 0] }, { name: 'top', part: 'head', at: [0, 0.42 * k, 0] }], extras: { pivot: t.info.pivot, muzzle: mz, scale: k } }));
  }
  const b = G3.buildBiplane(M); b.frame(0);
  const prop = b.root.children.find((c) => c.name === 'prop');
  write('gunner', 'biplane', exportGLB(b.root, [{ name: 'body', obj: b.root }, { name: 'prop', obj: prop }], { turn: true, keyOf, paint, vcol,
    marks: [0.42, 0.66, -0.42, -0.66].map((z, i) => ({ name: 'bomb' + i, part: 'body', at: [0.12, -0.22, z] })), extras: b.info }));
}

// ------------------------------------------------------------------ the Rogue's and the Ninja's steel
if (what.includes('blades')) {
  const T = THREE, mats = {};
  const Mt = (name, color, emissive) => { const m = new T.MeshStandardMaterial({ color, emissive: emissive || 0 }); m.name = name; mats[name] = m; return m; };
  const steel = Mt('steel', 0xe4e9f2), clean = Mt('clean', 0xe8eef8), dark = Mt('dark', 0x8a92a4), brass = Mt('brass', 0xb08a44), pewter = Mt('pewter', 0x8a8e98);
  const grip = Mt('grip', 0x3a1216), cord = Mt('cord', 0x20263a), ruby = Mt('ruby', 0xd01828, 0xa00818); ruby.emissiveIntensity = 1.3;
  const add = (g, ...ms) => { for (const m of ms) g.add(m); return g; };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  /** A blade of rhombic section from y0 to the point at y1: prof(u) its half width along the way, th its half thickness. */
  function bladeGeo(y0, y1, prof, th, n = 9) {
    const pos = [], ring = (i) => { const u = i / n, y = y0 + (y1 - y0) * u, w = prof(u), t = th * (1 - u * 0.55); return [[-w, y, 0], [0, y, t], [w, y, 0], [0, y, -t]]; };
    for (let i = 0; i < n; i++) { const A = ring(i), B = ring(i + 1); for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4; pos.push(...A[k], ...A[k1], ...B[k1], ...A[k], ...B[k1], ...B[k]); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  const MODELS = {};
  // the Rogue's dagger: a leaf blade with a fuller, a swept guard, a laced grip, a ruby in the pommel
  const leaf = (u) => 0.012 + 0.075 * Math.sin(Math.min(1, u * 1.08 + 0.12) * Math.PI) ** 0.6 * (1 - u * 0.55) * (u > 0.97 ? (1 - u) / 0.03 : 1);
  const dg = new T.Group();
  add(dg, mesh(bladeGeo(-0.1, 0.5, leaf, 0.02, 12), steel));
  for (const s of [-1, 1]) { const q = mesh(new T.ConeGeometry(0.022, 0.07, 6), brass, s * 0.135, -0.085); q.rotation.z = s * -0.5; dg.add(q); }
  add(dg, mesh(new T.BoxGeometry(0.26, 0.032, 0.06), brass, 0, -0.11), mesh(new T.CylinderGeometry(0.026, 0.03, 0.24, 8), grip, 0, -0.245), mesh(new T.CylinderGeometry(0.036, 0.036, 0.02, 8), brass, 0, -0.37),
    mesh(new T.OctahedronGeometry(0.042, 0), ruby, 0, -0.415));
  MODELS.dagger = dg;
  // kunai: a short broad point, a thin wrapped tang, a ring
  const kp = (u) => 0.01 + 0.09 * (u < 0.3 ? u / 0.3 : (1 - u) / 0.7);
  MODELS.kunai = add(new T.Group(), mesh(bladeGeo(-0.08, 0.5, kp, 0.022, 8), dark), mesh(new T.CylinderGeometry(0.018, 0.018, 0.3, 6), cord, 0, -0.23), mesh(new T.TorusGeometry(0.055, 0.014, 6, 14), dark, 0, -0.43));
  // shuriken: a four-point star with swept edges and a pierced centre (spins about +z)
  const sh = new T.Shape(), P = 4;
  for (let i = 0; i < P; i++) {
    const a = (i / P) * TAU, b = a + TAU / P / 2, c = a + TAU / P;
    if (!i) sh.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5);
    sh.quadraticCurveTo(Math.cos(a + 0.5) * 0.2, Math.sin(a + 0.5) * 0.2, Math.cos(b) * 0.15, Math.sin(b) * 0.15); sh.lineTo(Math.cos(c) * 0.5, Math.sin(c) * 0.5);
  }
  const hole = new T.Path(); hole.absarc(0, 0, 0.055, 0, TAU, true); sh.holes.push(hole);
  const sg = new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.03, bevelSegments: 1, curveSegments: 5 }); sg.translate(0, 0, -0.015);
  MODELS.shuriken = add(new T.Group(), mesh(sg, clean));
  // caltrop: four spikes to the corners of a tetrahedron
  const ct = new T.Group();
  for (const v of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) { const c = mesh(new T.ConeGeometry(0.07, 0.5, 5), dark), d = new T.Vector3(...v).normalize(); c.position.copy(d).multiplyScalar(0.24); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); ct.add(c); }
  MODELS.caltrop = ct;
  // the grappling hook: a shank, an eye for the rope, three barbed claws curling back
  const hk = new T.Group();
  add(hk, mesh(new T.CylinderGeometry(0.03, 0.036, 0.62, 8), pewter, 0, 0.02), mesh(new T.TorusGeometry(0.06, 0.018, 6, 14), pewter, 0, -0.35));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5, pts = [];
    for (let k = 0; k <= 8; k++) { const u = k / 8, th = u * 2.5; pts.push(new T.Vector3(Math.cos(a) * 0.24 * (1 - Math.cos(th)) * 0.9, 0.33 + Math.sin(th) * 0.16 - u * 0.02, Math.sin(a) * 0.24 * (1 - Math.cos(th)) * 0.9)); }
    hk.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.028, 6), clean));
  }
  MODELS.hook = hk;
  // the steel's own markings as paint: a dark fuller down the middle of a blade, dried blood toward the dagger's point
  const vcol = (p, n, rgb, key) => {
    if (key === 'steel') { const blood = p[1] > 0.2 ? Math.min(1, (p[1] - 0.2) / 0.2) * (0.45 + 0.4 * Math.abs(Math.sin(p[1] * 61 + p[0] * 37))) : 0, f = Math.abs(p[0]) < 0.004 && p[1] < 0.42 ? 0.72 : 1; return [rgb[0] * f * (1 - 0.3 * blood), rgb[1] * f * (1 - 0.82 * blood), rgb[2] * f * (1 - 0.8 * blood)]; }
    if (key === 'dark' || key === 'clean') { const f = Math.abs(p[0]) < 0.004 && Math.abs(p[2]) > 0.001 ? 0.8 : 1; return [rgb[0] * f, rgb[1] * f, rgb[2] * f]; }
    if (key === 'grip' || key === 'cord') { const f = Math.floor(p[1] * 42) % 2 ? 1.5 : 0.85; return [rgb[0] * f, rgb[1] * f, rgb[2] * f]; }
    return rgb;
  };
  for (const [name, obj] of Object.entries(MODELS)) write('blades', name, exportGLB(obj, [{ name, obj }], { keyOf: (m) => m.name, vcol }));
}

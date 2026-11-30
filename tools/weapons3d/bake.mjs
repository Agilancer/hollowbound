// Velscour's held-weapon models (assets/models/held/<set>/NN.json: three.js Object JSON, parametric geometry) baked
// into small GLBs the game's own loader reads (src/gfx/glb.js), one per design: assets/models/held/<set>/NN.glb.
//   cd tools/weapons3d && npm i --no-save three@0.170.0 && node bake.mjs /path/to/velscour [sets=greatswords,katanas,stilettos]
// (three.js is used here only, at bake time; the game has no dependencies.)
// Each GLB: one mesh per material, named by Velscour's region (metal, trim, grip, glow, gem, other) so the game can put
// the item's palette finish and element on it; a texture is folded into its material's colour (texavg.json, from
// texavg.py); the markers (tip, guard, grip, head, slot, l0, l1, orbit) are empty nodes, translation only. Positions are int16
// (1/256 unit, the mesh node scales them back), normals int8. Units and axes are Velscour's: the blade runs up +y from the grip, its flat faces +z.
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';

const [V, setsArg = 'greatswords,katanas,stilettos'] = process.argv.slice(2);
if (!V) { console.log('usage: node bake.mjs /path/to/velscour [sets]'); process.exit(1); }
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = path.join(HERE, '../../assets/models/held');
const AVG = JSON.parse(fs.readFileSync(path.join(HERE, 'texavg.json'), 'utf8'));
THREE.ColorManagement.enabled = true;
const Q = 256;                                   // positions as int16 in 1/256 of a unit (a design is < 128 units across)

function glb(json, bin) {
  const js = Buffer.from(JSON.stringify(json)), jp = Buffer.alloc((4 - (js.length % 4)) % 4, 0x20), bp = Buffer.alloc((4 - (bin.length % 4)) % 4, 0);
  const J = Buffer.concat([js, jp]), B = Buffer.concat([bin, bp]), h = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + J.length + 8 + B.length, 8);
  jh.writeUInt32LE(J.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(B.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, jh, J, bh, B]);
}

function bake(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const imgUrl = new Map((j.images || []).map((im) => [im.uuid, im.url]));
  const texUrl = new Map((j.textures || []).map((t) => [t.uuid, imgUrl.get(t.image)]));
  const mapOf = new Map();
  for (const m of j.materials || []) { if (m.map) { mapOf.set(m.uuid, texUrl.get(m.map)); delete m.map; } }
  delete j.images; delete j.textures;
  // a weapon is drawn ~60 world units long at 1 texel a unit: Velscour's tessellation is far finer than that can show
  const CAP = { SphereGeometry: { widthSegments: 10, heightSegments: 7 }, CylinderGeometry: { radialSegments: 10, heightSegments: 1 }, ConeGeometry: { radialSegments: 10, heightSegments: 1 },
    TorusGeometry: { radialSegments: 6, tubularSegments: 18 }, TubeGeometry: { tubularSegments: 24, radialSegments: 6 }, OctahedronGeometry: { detail: 0 } };
  for (const g of j.geometries || []) { const c = CAP[g.type]; if (c) for (const k in c) if (g[k] != null) g[k] = Math.min(g[k], c[k]); if (g.options) { g.options.curveSegments = 1; g.options.bevelSegments = Math.min(g.options.bevelSegments || 1, 1); } }
  const thin = (c) => { if (c.type === 'SplineCurve' && c.points.length > 6) c.points = c.points.filter((_, i, a) => i % 3 === 0 || i === a.length - 1); };
  for (const sh of j.shapes || []) { for (const c of sh.curves || []) thin(c); for (const h of sh.holes || []) for (const c of h.curves || []) thin(c); }
  const obj = new THREE.ObjectLoader().parse(j);
  obj.updateMatrixWorld(true);
  const groups = new Map(), marks = [];         // material uuid -> { mat, pos[], nrm[], idx[] }
  obj.traverse((o) => {
    const kind = o.userData && o.userData.kind;
    if (kind) { const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); marks.push({ name: kind, translation: [p.x, p.y, p.z].map((v) => +v.toFixed(4)), extras: o.userData.r ? { r: o.userData.r } : undefined }); }
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pa = g.attributes.position, na = g.attributes.normal, ix = g.index ? g.index.array : Array.from({ length: pa.count }, (_, k) => k);
    const parts = g.groups.length && mats.length > 1 ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }];
    for (const part of parts) {
      const m = mats[part.materialIndex || 0] || mats[0];
      let G = groups.get(m.uuid); if (!G) groups.set(m.uuid, (G = { m, pos: [], nrm: [], idx: [], weld: new Map() }));
      for (let k = part.start; k < part.start + part.count; k++) {      // welded: the same quantised place and normal is one vertex
        const v = ix[k], P = [pa.getX(v), pa.getY(v), pa.getZ(v)].map((c) => Math.round(c * Q)), N = [na.getX(v), na.getY(v), na.getZ(v)].map((c) => Math.round(c * 127));
        const key = P.join(',') + '|' + N.join(',');
        let n = G.weld.get(key);
        if (n == null) { n = G.pos.length / 3; G.weld.set(key, n); G.pos.push(...P); G.nrm.push(...N); }
        G.idx.push(n);
      }
      for (let k = G.idx.length - (part.count - part.count % 3); k < G.idx.length; k += 3) if (G.idx[k] === G.idx[k + 1] || G.idx[k + 1] === G.idx[k + 2] || G.idx[k] === G.idx[k + 2]) { G.idx.splice(k, 3); k -= 3; }      // (collapsed)
    }
  });
  const bufs = [], views = [], accs = [], meshes = [], nodes = [], materials = [];
  let off = 0;
  const put = (arr, Type, type, target, minmax) => {
    const b = Buffer.from(new Type(arr).buffer); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bufs.push(b); off += b.length;
    const pad = (4 - (off % 4)) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; }
    const n = { VEC3: 3, VEC4: 4, SCALAR: 1 }[type], a = { bufferView: views.length - 1, componentType: { Float32Array: 5126, Uint32Array: 5125, Uint16Array: 5123, Int16Array: 5122, Int8Array: 5120 }[Type.name], count: arr.length / n, type };
    if (minmax) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < arr.length; i++) { lo[i % 3] = Math.min(lo[i % 3], arr[i]); hi[i % 3] = Math.max(hi[i % 3], arr[i]); } a.min = lo.map((v) => v / Q); a.max = hi.map((v) => v / Q); }
    accs.push(a); return accs.length - 1;
  };
  for (const G of groups.values()) {
    const m = G.m, avg = AVG[mapOf.get(m.uuid)] || [1, 1, 1], c = m.color || new THREE.Color(1, 1, 1), e = m.emissive || new THREE.Color(0, 0, 0), ei = m.emissiveIntensity ?? 1;
    const region = (m.userData && m.userData.region) || 'other';
    materials.push({ name: region, pbrMetallicRoughness: { baseColorFactor: [c.r * avg[0], c.g * avg[1], c.b * avg[2], m.opacity ?? 1].map((v) => +v.toFixed(4)), metallicFactor: m.metalness ?? 0, roughnessFactor: m.roughness ?? 1 },
      emissiveFactor: [e.r * ei, e.g * ei, e.b * ei].map((v) => +Math.min(1, v).toFixed(4)), doubleSided: true });
    const big = G.pos.length / 3 > 65535;
    const P = put(G.pos, Int16Array, 'VEC3', 34962, true), N = put(G.nrm.flatMap((v, i) => (i % 3 === 2 ? [v, 0] : [v])), Int8Array, 'VEC4', 34962), I = put(G.idx, big ? Uint32Array : Uint16Array, 'SCALAR', 34963);
    accs[N].normalized = true;
    meshes.push({ name: region, primitives: [{ attributes: { POSITION: P, NORMAL: N }, indices: I, material: materials.length - 1 }] });
    nodes.push({ name: region, mesh: meshes.length - 1, scale: [1 / Q, 1 / Q, 1 / Q] });
  }
  for (const k of marks) nodes.push(k);
  const meta = j.object.userData || {};
  const json = { asset: { version: '2.0', generator: 'hollowbound tools/weapons3d/bake.mjs' }, scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i), extras: { name: meta.name, form: meta.form, rarity: meta.rarity, element: meta.element } }],
    nodes, meshes, materials, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }] };
  return glb(json, Buffer.concat(bufs));
}

let total = 0;
for (const set of setsArg.split(',')) {
  const src = path.join(V, 'assets/models/held', set), dst = path.join(OUT, set);
  fs.mkdirSync(dst, { recursive: true });
  const files = fs.readdirSync(src).filter((f) => /^\d+\.json$/.test(f)).sort();
  for (const f of files) { const b = bake(path.join(src, f)); fs.writeFileSync(path.join(dst, f.replace('.json', '.glb')), b); total += b.length; }
  if (fs.existsSync(path.join(src, 'index.json'))) fs.copyFileSync(path.join(src, 'index.json'), path.join(dst, 'index.json'));
  console.log(set, files.length, 'designs');
}
console.log('bytes', total);

// VELSCOUR : HOLLOWBOUND - real 3D inside the 2D frame.
// Skinned meshes (gfx/glb.js models, gfx/meshes3d.js procedural ones) are drawn with a depth buffer into "cells" and
// every cell is then an ordinary sprite: the caller draws it through the instanced sprite pipeline (rd.quad /
// rd.affine with the region this module hands out), so draw order, the scene's light tint, alpha, additive blending,
// flashes, the light pass and the post pass all work as they do for painted art, and the main pass needs no depth.
//
// A frame:  renderer.begin() -> mesh3d.begin()                      forget last frame's cells
//           gfx/beasts3d.js drawBeast(...) -> reserve() + draw()    pose on the CPU, write the joint palette, get a cell
//           renderer.end()   -> mesh3d.encode(enc)                  two passes ahead of the main pass, same encoder:
//   pass A  every cell's meshes, GPU-skinned, lit in toon bands from the upper left, into an offscreen colour target
//           (4x multisampled) with a depth buffer; cell = viewport;
//   pass B  the "pixel art" resolve into one reserved layer of the sprite atlas: coverage becomes crisp alpha (no soft
//           fringe), a light posterise, ink where a nearer part overlaps a farther one, and a dark 1px outline.
// So a pose is drawn the same frame it was asked for. Cells are 1 texel per world unit (the heroes' pixel grid) unless
// the caller asks otherwise, and the sprite shader's sharp-bilinear upscale keeps the texels hard on screen.
// If the device cannot do any of this, `ok` is false and every caller keeps its painted sprite (`?no3d` forces that;
// G.rd.mesh3d.ok = false does it at run time). stats: last frame's cells, triangles, cell pixels and posing time.
import { PAGE } from './atlas.js';

const SLOT = 256, SLOTF = SLOT / 4;          // one cell's uniform block (dynamic-offset aligned)
const MAX_CELLS = 192, PAD = 2;
const TEX_MAX = 512;                         // model textures are drawn at ~1 texel per world unit: 512 is plenty

const CELL_WGSL = /* wgsl */`
struct Cell {
  sc: vec4f,     // px -> clip scale x, y, z ; palette base
  off: vec4f,    // clip offset x, y ; spare
  tint: vec4f,   // albedo multiply rgb ; light (brightness)
  glow: vec4f,   // light from within rgb ; ember (strength of the material's emissive)
  cut: vec4f,    // a plane in cell space (px, y up, origin = the model's): fragments behind it are dropped
  post: vec4f,   // outline 0/1 ; inner-ink depth step ; coverage threshold ; posterise levels (0 = off)
  ink: vec4f,    // outline colour ; unlit 0..1
  hsv: vec4f,    // hue turn (radians) ; saturation ; value ; spare
};`;

const MESH_WGSL = CELL_WGSL + /* wgsl */`
@group(0) @binding(0) var<uniform> cell: Cell;
@group(0) @binding(1) var<storage, read> pal: array<mat4x4f>;
struct Mat { color: vec4f, emis: vec4f, flags: vec4f };       // emis.a = alpha cutoff ; flags.x = 1: vertex alpha is a glow mask
@group(1) @binding(0) var<uniform> mat: Mat;
@group(1) @binding(1) var samp: sampler;
@group(1) @binding(2) var tBase: texture_2d<f32>;
@group(1) @binding(3) var tEmis: texture_2d<f32>;

struct VIn { @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) uv: vec2f, @location(3) w: vec4f, @location(4) j: vec4u, @location(5) col: vec4f };
struct VOut { @builtin(position) clip: vec4f, @location(0) n: vec3f, @location(1) uv: vec2f, @location(2) col: vec4f, @location(3) p: vec3f };

@vertex fn vs(v: VIn) -> VOut {
  let b = u32(cell.sc.w);
  let m = pal[b + v.j.x] * v.w.x + pal[b + v.j.y] * v.w.y + pal[b + v.j.z] * v.w.z + pal[b + v.j.w] * v.w.w;
  let p = (m * vec4f(v.pos, 1.0)).xyz;                         // cell space: px, x right, y up, z toward the viewer
  var o: VOut;
  o.clip = vec4f(p.xy * cell.sc.xy + cell.off.xy, 0.5 - p.z * cell.sc.z, 1.0);
  o.n = (m * vec4f(v.nrm, 0.0)).xyz; o.uv = v.uv; o.col = v.col; o.p = p;
  return o;
}
fn hueTurn(c: vec3f, a: f32) -> vec3f {
  let k = vec3f(0.57735); let ca = cos(a); let sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
}
fn grade(c: vec3f) -> vec3f {
  var r = c;
  if (cell.hsv.x != 0.0) { r = hueTurn(r, cell.hsv.x); }
  let l = dot(r, vec3f(0.299, 0.587, 0.114));
  return max(mix(vec3f(l), r, cell.hsv.y) * cell.hsv.z, vec3f(0.0));
}
@fragment fn fs(v: VOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let tb = textureSampleBias(tBase, samp, v.uv, -0.8);        // a little sharper than the mip the cell asks for: crisp scales, not mush
  let te = textureSampleBias(tEmis, samp, v.uv, -0.8);
  var base = tb * mat.color;
  var mask = 1.0;
  if (mat.flags.x > 0.5) { mask = v.col.a; base = vec4f(base.rgb * v.col.rgb, base.a); } else { base = base * v.col; }
  if (base.a < mat.emis.a) { discard; }
  if (dot(v.p, cell.cut.xyz) + cell.cut.w < 0.0) { discard; }
  var n = normalize(v.n);
  if (!ff) { n = -n; }
  let alb0 = grade(base.rgb) * cell.tint.rgb;
  // painted, not rendered: the hide's own colour a little richer and harder than the model's texture carries it
  let al = dot(alb0, vec3f(0.299, 0.587, 0.114));
  let alb = max(mix(vec3f(al), alb0, 1.28), vec3f(0.0)) * (0.78 + 0.5 * smoothstep(0.04, 0.55, al));
  // lit like the painted art: a warm key from the upper left front in four hard bands (deep cool shadow, half tone, light,
  // a small highlight), a cool rim from behind right and a hard glint where the key mirrors toward the viewer
  let L = normalize(vec3f(-0.55, 0.68, 0.48));
  let key = dot(n, L) * 0.5 + 0.5;
  var shade = 0.42; var band = 0.0;
  let b1 = smoothstep(0.345, 0.365, key); let b2 = smoothstep(0.565, 0.585, key); let b3 = smoothstep(0.80, 0.82, key);
  shade = mix(shade, 0.72, b1); shade = mix(shade, 1.10, b2); shade = mix(shade, 1.46, b3);
  band = (b1 + b2 + b3) / 3.0;
  var lit = alb * shade * mix(vec3f(0.70, 0.74, 1.04), vec3f(1.08, 1.02, 0.90), band);
  // the hue turns with the light, as a painter's ramp does: shadows sink toward a cold dark violet, the top band bleaches warm
  lit = mix(lit, vec3f(0.07, 0.035, 0.11) + lit * vec3f(0.55, 0.5, 0.8), (1.0 - b1) * 0.45);
  lit = mix(lit, (vec3f(dot(lit, vec3f(0.299, 0.587, 0.114))) * 0.6 + lit * 0.4) * vec3f(1.12, 1.04, 0.86) + vec3f(0.05, 0.04, 0.02), b3 * 0.42);
  lit += alb * vec3f(0.24, 0.32, 0.50) * smoothstep(0.70, 0.74, dot(n, normalize(vec3f(0.75, -0.25, -0.2))));    // rim, cool, from behind right
  lit += (alb * 0.45 + vec3f(0.20, 0.18, 0.14)) * smoothstep(0.955, 0.965, dot(n, normalize(L + vec3f(0.0, 0.0, 1.0))));
  var rgb = mix(lit * cell.tint.a, alb0, cell.ink.a);
  let em = grade(te.rgb * mat.emis.rgb);                      // the glow map: its hot cracks, not its haze (the haze greys the form)
  rgb += em * smoothstep(0.16, 0.5, max(em.r, max(em.g, em.b))) * cell.glow.a * 0.75 + cell.glow.rgb * mask;
  return vec4f(clamp(rgb, vec3f(0.0), vec3f(1.0)), 1.0);
}`;

const resolveWGSL = (ms) => CELL_WGSL + /* wgsl */`
@group(0) @binding(0) var<uniform> cell: Cell;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dep: ${ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  var c = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(c[vi], 0, 1);
}
fn A(p: vec2i) -> f32 { return textureLoad(src, p, 0).a; }
fn D(p: vec2i) -> f32 { return textureLoad(dep, p, 0); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy);
  let c = textureLoad(src, p, 0);
  let th = cell.post.z;
  if (c.a >= th) {
    var rgb = c.rgb / c.a;                       // (the multisample resolve left colour weighted by coverage)
    let lv = cell.post.w;
    if (lv > 0.5) {                              // a light posterise: the brightness steps, the hue is kept
      let m = max(max(rgb.r, rgb.g), max(rgb.b, 0.0001));
      rgb = rgb * (min(1.0, (floor(m * lv) + 0.6) / lv) / m);
    }
    if (cell.post.y > 0.0) {                     // ink where something nearer overlaps this pixel
      let d = D(p);
      let dn = min(min(D(p + vec2i(1, 0)), D(p - vec2i(1, 0))), min(D(p + vec2i(0, 1)), D(p - vec2i(0, 1))));
      rgb = mix(rgb, cell.ink.rgb, 0.82 * smoothstep(cell.post.y, cell.post.y * 1.3, d - dn));
    }
    return vec4f(rgb, 1.0);
  }
  if (cell.post.x > 0.5) {
    let a = max(max(A(p + vec2i(1, 0)), A(p - vec2i(1, 0))), max(A(p + vec2i(0, 1)), A(p - vec2i(0, 1))));
    if (a >= th) { return vec4f(cell.ink.rgb, 1.0); }
  }
  return vec4f(0.0);
}`;

export class Mesh3D {
  constructor(rd) {
    this.rd = rd; this.device = rd.device; this.ok = false; this.layer = -1;
    this.cells = []; this.n = 0;                     // this frame's cells (records are reused)
    this.cellData = new Float32Array(MAX_CELLS * SLOTF);
    this.pal = new Float32Array(4096 * 16); this.palN = 0;
    this.shelves = []; this.usedH = 0;
    this.stats = { cells: 0, tris: 0, px: 0, cpu: 0, cpuLast: 0, skipped: 0 };     // last frame's cells, triangles, cell px, ms of posing (cpuLast)
    this.texId = 1;
    try { this._init(); } catch (e) { console.warn('3D meshes unavailable:', e.message || e); }
  }

  _init() {
    const d = this.device, q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
    if (q.has('no3d')) throw new Error('switched off (?no3d)');          // test the painted-sprite fallback
    this.samples = q.get('b3aa') === '1' ? 1 : 4;                        // ?b3aa=1: no multisampling (compare, or a weak GPU)
    this.layer = this.rd.atlas.reserve('3d');
    if (this.layer < 0) throw new Error('no atlas layer to spare');
    d.pushErrorScope('validation');
    this.cellBuf = d.createBuffer({ size: MAX_CELLS * SLOT, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.sampler = d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
    this.g0 = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } } ] });
    this.g1 = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} } ] });
    const mod = d.createShaderModule({ code: MESH_WGSL });
    const buffers = [
      { arrayStride: 48, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }, { shaderLocation: 3, offset: 32, format: 'float32x4' }] },
      { arrayStride: 12, attributes: [{ shaderLocation: 4, offset: 0, format: 'uint16x4' }, { shaderLocation: 5, offset: 8, format: 'unorm8x4' }] } ];
    const pipe = (cullMode) => d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.g0, this.g1] }),
      vertex: { module: mod, entryPoint: 'vs', buffers },
      fragment: { module: mod, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      primitive: { topology: 'triangle-list', cullMode, frontFace: 'ccw' },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
      multisample: { count: this.samples } });
    this.pipes = { none: pipe('none'), back: pipe('back') };
    const rmod = d.createShaderModule({ code: resolveWGSL(this.samples > 1) });
    this.r0 = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth', multisampled: this.samples > 1 } } ] });
    this.resolvePipe = d.createRenderPipeline({
      layout: d.createPipelineLayout({ bindGroupLayouts: [this.r0] }),
      vertex: { module: rmod, entryPoint: 'vs' },
      fragment: { module: rmod, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
    this.white = this._solid(255); this.black = this._solid(0);
    this.ok = true;
    d.popErrorScope().then((e) => { if (e) { this.ok = false; console.warn('3D meshes unavailable:', e.message); } }, () => {});
  }
  _solid(v) {
    const t = this.device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.device.queue.writeTexture({ texture: t }, new Uint8Array([v, v, v, 255]), {}, [1, 1]);
    return { tex: t, view: t.createView(), id: this.texId++ };
  }

  /** A model texture from an ImageBitmap / canvas, with mip levels (the cells minify it a lot). */
  texture(src) {
    const d = this.device;
    let w = src.width, h = src.height; const k = Math.min(1, TEX_MAX / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
    const levels = 1 + Math.floor(Math.log2(Math.max(w, h)));
    const tex = d.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    let prev = src;
    for (let l = 0; l < levels; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l);
      const c = new OffscreenCanvas(lw, lh), g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(prev, 0, 0, lw, lh);
      d.queue.copyExternalImageToTexture({ source: c }, { texture: tex, mipLevel: l, premultipliedAlpha: false }, [lw, lh]);
      prev = c;
    }
    return { tex, view: tex.createView(), id: this.texId++ };
  }

  /** Put a model (gfx/glb.js shape: prims, materials, images, pal) on the GPU. flags.glowMask: vertex alpha masks o.glow. */
  upload(m, flags = {}) {
    const d = this.device, g = { prims: [], mats: [], npal: m.pal.length, tris: 0 };
    const tex = new Map(), texOf = (i) => { if (i < 0 || !m.images[i]) return null; if (!tex.has(i)) tex.set(i, this.texture(m.images[i])); return tex.get(i); };
    for (const mt of m.materials) {
      const u = new Float32Array(12); u.set(mt.color, 0); u.set(mt.emissive, 4); u[7] = mt.cutoff || 0; u[8] = flags.glowMask ? 1 : 0;
      const ubuf = d.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(ubuf, 0, u);
      g.mats.push({ ubuf, base: texOf(mt.tex), emis: texOf(mt.etex), binds: new Map(), cull: mt.doubleSided ? 'none' : 'back' });
    }
    const buf = (data, usage) => { const b = d.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST, mappedAtCreation: true }); new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength)); b.unmap(); return b; };
    for (const p of m.prims) {
      g.prims.push({ name: p.name, mat: Math.min(p.material, g.mats.length - 1), count: p.idx.length, format: p.idx instanceof Uint32Array ? 'uint32' : 'uint16',
        v: buf(p.vtx, GPUBufferUsage.VERTEX), j: buf(new Uint8Array(p.jc), GPUBufferUsage.VERTEX), i: buf(p.idx, GPUBufferUsage.INDEX) });
      g.tris += p.idx.length / 3;
    }
    return g;
  }
  _matBind(mt, skin, eskin) {
    const base = mt.base ? skin || mt.base : this.white, emis = mt.emis ? eskin || mt.emis : this.white, key = base.id * 65536 + emis.id;
    let b = mt.binds.get(key);
    if (!b) { b = this.device.createBindGroup({ layout: this.g1, entries: [{ binding: 0, resource: { buffer: mt.ubuf } }, { binding: 1, resource: this.sampler }, { binding: 2, resource: base.view }, { binding: 3, resource: emis.view }] }); mt.binds.set(key, b); }
    return b;
  }

  begin() { const st = this.stats; this.n = 0; this.palN = 0; this.shelves.length = 0; this.usedH = PAD; st.skipped = 0; st.cpuLast = st.cpu; st.cpu = 0; }

  /** Room for n joint matrices in this frame's palette: returns the base index (write 16 floats each into this.pal). */
  reserve(n) {
    const base = this.palN;
    if ((base + n) * 16 > this.pal.length) { const p = new Float32Array(Math.max(this.pal.length * 2, (base + n) * 16)); p.set(this.pal); this.pal = p; }
    this.palN += n; return base;
  }
  /** Give back the last reserve() (its cell could not be had). */
  unreserve(n) { this.palN -= n; }

  _place(w, h) {
    const W = w + PAD, H = Math.ceil((h + PAD) / 16) * 16;
    if (W > PAGE - PAD) return null;
    for (const s of this.shelves) if (H <= s.h && H > s.h - 48 && s.x + W <= PAGE) { const x = s.x; s.x += W; return [x, s.y]; }
    if (this.usedH + H > PAGE) return null;
    const s = { y: this.usedH, h: H, x: PAD + W }; this.shelves.push(s); this.usedH += H; return [PAD, s.y];
  }

  /**
   * A cell of w x h px for model g (from upload()) posed by the palette at palBase, drawn this frame.
   * P: { ox, oy: where the model's origin sits in the cell (px from its left / top), zr: depth range in px,
   *      tint [r,g,b], light, glow [r,g,b], ember, cut [nx,ny,nz,d], outline, inner (px of depth step that inks; 0 off),
   *      cover (coverage threshold 0..1), poster (levels; 0 off), ink [r,g,b], unlit, hue, sat, val,
   *      hide / show: mesh names, skin / eskin: textures from texture() }.
   * Returns the atlas region to draw as a sprite ({ layer, u0, v0, u1, v1, w, h }), or null when there is no room.
   */
  draw(g, palBase, w, h, P) {
    if (!this.ok || this.n >= MAX_CELLS) { this.stats.skipped++; return null; }
    const at = this._place(w, h); if (!at) { this.stats.skipped++; return null; }
    const i = this.n++; let c = this.cells[i];
    if (!c) c = this.cells[i] = { region: { layer: 0, u0: 0, v0: 0, u1: 0, v1: 0, w: 0, h: 0, x: 0, y: 0 } };
    c.x = at[0]; c.y = at[1]; c.w = w; c.h = h; c.g = g; c.hide = P.hide || null; c.show = P.show || null; c.skin = P.skin || null; c.eskin = P.eskin || null;
    const r = c.region; r.layer = this.layer; r.x = c.x; r.y = c.y; r.w = w; r.h = h; r.u0 = c.x / PAGE; r.v0 = c.y / PAGE; r.u1 = (c.x + w) / PAGE; r.v1 = (c.y + h) / PAGE;
    const f = this.cellData, o = i * SLOTF, zr = P.zr || Math.max(w, h), t = P.tint, gl = P.glow, cu = P.cut, ink = P.ink;
    f[o] = 2 / w; f[o + 1] = 2 / h; f[o + 2] = 0.5 / zr; f[o + 3] = palBase;
    f[o + 4] = 2 * P.ox / w - 1; f[o + 5] = 1 - 2 * P.oy / h; f[o + 6] = 0; f[o + 7] = 0;
    f[o + 8] = t ? t[0] : 1; f[o + 9] = t ? t[1] : 1; f[o + 10] = t ? t[2] : 1; f[o + 11] = P.light ?? 1;
    f[o + 12] = gl ? gl[0] : 0; f[o + 13] = gl ? gl[1] : 0; f[o + 14] = gl ? gl[2] : 0; f[o + 15] = P.ember ?? 1;
    f[o + 16] = cu ? cu[0] : 0; f[o + 17] = cu ? cu[1] : 0; f[o + 18] = cu ? cu[2] : 0; f[o + 19] = cu ? cu[3] : 0;
    f[o + 20] = P.outline === false ? 0 : 1; f[o + 21] = (P.inner ?? 0) * 0.5 / zr; f[o + 22] = P.cover ?? 0.5; f[o + 23] = P.poster ?? 0;
    f[o + 24] = ink ? ink[0] : 0.045; f[o + 25] = ink ? ink[1] : 0.03; f[o + 26] = ink ? ink[2] : 0.055; f[o + 27] = P.unlit || 0;
    f[o + 28] = P.hue || 0; f[o + 29] = P.sat ?? 1; f[o + 30] = P.val ?? 1; f[o + 31] = 0;
    return r;
  }

  _targets() {
    const d = this.device; let H = 256; while (H < this.usedH) H *= 2; H = Math.min(H, PAGE);
    if (!this.col || this.tH < H) {
      for (const t of [this.col, this.colMS, this.depth]) if (t) t.destroy();
      this.tH = H;
      this.col = d.createTexture({ size: [PAGE, H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      this.colMS = this.samples > 1 ? d.createTexture({ size: [PAGE, H], format: 'rgba8unorm', sampleCount: this.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT }) : null;
      this.depth = d.createTexture({ size: [PAGE, H], format: 'depth24plus', sampleCount: this.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      this.colView = this.col.createView(); this.colMSView = this.colMS && this.colMS.createView(); this.depthView = this.depth.createView();
      this.rBind = d.createBindGroup({ layout: this.r0, entries: [{ binding: 0, resource: { buffer: this.cellBuf, size: 128 } }, { binding: 1, resource: this.colView }, { binding: 2, resource: this.depthView }] });
    }
    if (!this.palBuf || this.palBuf.size < this.pal.byteLength) {
      if (this.palBuf) this.palBuf.destroy();
      this.palBuf = d.createBuffer({ size: this.pal.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      this.mBind = d.createBindGroup({ layout: this.g0, entries: [{ binding: 0, resource: { buffer: this.cellBuf, size: 128 } }, { binding: 1, resource: { buffer: this.palBuf } }] });
    }
    const at = this.rd.atlas;
    if (this._atlasTex !== at.tex) { this._atlasTex = at.tex; this.layerView = at.tex.createView({ dimension: '2d', baseArrayLayer: this.layer, arrayLayerCount: 1 }); }
  }

  /** Called by the renderer before its main pass: draw this frame's cells into the atlas layer. */
  encode(enc) {
    const st = this.stats; st.cells = this.n; st.tris = 0; st.px = 0;
    if (!this.ok || !this.n) { if (this._dirty && this.ok) this._clear(enc); return; }
    const d = this.device; this._targets();
    d.queue.writeBuffer(this.cellBuf, 0, this.cellData, 0, this.n * SLOTF);
    d.queue.writeBuffer(this.palBuf, 0, this.pal, 0, Math.max(16, this.palN * 16));
    const ms = this.samples > 1;
    const a = enc.beginRenderPass({
      colorAttachments: [{ view: ms ? this.colMSView : this.colView, resolveTarget: ms ? this.colView : undefined, loadOp: 'clear', storeOp: ms ? 'discard' : 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
      depthStencilAttachment: { view: this.depthView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    let pipe = null;
    for (let i = 0; i < this.n; i++) {
      const c = this.cells[i], g = c.g;
      a.setViewport(c.x, c.y, c.w, c.h, 0, 1); a.setScissorRect(c.x, c.y, c.w, c.h);
      a.setBindGroup(0, this.mBind, [i * SLOT]);
      for (const p of g.prims) {
        if (c.show ? !c.show.includes(p.name) : c.hide && c.hide.includes(p.name)) continue;
        const mt = g.mats[p.mat], want = this.pipes[mt.cull];
        if (pipe !== want) { pipe = want; a.setPipeline(pipe); }
        a.setBindGroup(1, this._matBind(mt, c.skin, c.eskin));
        a.setVertexBuffer(0, p.v); a.setVertexBuffer(1, p.j); a.setIndexBuffer(p.i, p.format);
        a.drawIndexed(p.count);
        st.tris += p.count / 3;
      }
      st.px += c.w * c.h;
    }
    a.end();
    const b = enc.beginRenderPass({ colorAttachments: [{ view: this.layerView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
    b.setPipeline(this.resolvePipe);
    for (let i = 0; i < this.n; i++) { const c = this.cells[i]; b.setScissorRect(c.x, c.y, c.w, c.h); b.setBindGroup(0, this.rBind, [i * SLOT]); b.draw(3); }
    b.end();
    this._dirty = true;
  }
  _clear(enc) {       // nothing asked this frame: leave the layer empty (a stale cell must never show)
    this._targets();
    enc.beginRenderPass({ colorAttachments: [{ view: this.layerView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] }).end();
    this._dirty = false;
  }
}

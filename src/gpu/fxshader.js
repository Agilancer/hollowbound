// The spell effects' half of the sprite shader (renderer.js): an instance whose `add` is FXS or more is not a plain
// sprite but a procedural effect worked out per pixel: living fire, rolling fireballs and smoke, engraved circles that
// turn, ice you can see into. Nothing here needs a texture of its own (ice reads the shape it replaces as its cut).
//   add   = FXS + kind * 8 + round(additive * 4)
//   uv    = 0, 0, w, h (the quad's own size in world units; ice keeps the shape's atlas rect)
//   tint  = colour, alpha        flash = second colour (or 0), seed        tl.z = a free parameter (progress 0..1)
// Old shapes are rerouted here by name (gfx/fx.js marks their regions with `shade`), so every look that drew a flame
// tongue, a puff, a rune circle or a crystal gets the new one without being rewritten.
export const FXS = 20000;
export const FK = { fire: 1, puff: 2, sigil: 3, ice: 4, blast: 5, frost: 6, wall: 7, orb: 8, ring: 9, pillar: 10 };
export const FXS_WGSL = /* wgsl */`
fn fh(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.11369)); let r = q + dot(q, q.yx + 19.19); return fract((r.x + r.y) * r.x * 37.13); }
fn fh2(p: vec2f) -> vec2f { return vec2f(fh(p), fh(p + vec2f(37.7, 11.3))); }
fn fnz(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2f(1, 0)), u.x), mix(fh(i + vec2f(0, 1)), fh(i + vec2f(1, 1)), u.x), u.y);
}
fn ffbm(p: vec2f) -> f32 { return fnz(p) * 0.5 + fnz(p * 2.03 + 7.3) * 0.27 + fnz(p * 4.1 + 1.7) * 0.15 + fnz(p * 8.3 + 4.1) * 0.08; }
fn ffbm2(p: vec2f) -> f32 { return fnz(p) * 0.62 + fnz(p * 2.1 + 3.7) * 0.38; }
// cells: x = distance to the nearest seed, y = distance to the nearest wall between two cells
fn fvor(p: vec2f) -> vec3f {
  let n = floor(p); let f = fract(p); var md = 8.0; var mr = vec2f(0); var mg = vec2f(0);
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) { let g = vec2f(f32(i), f32(j)); let r = g + fh2(n + g) - f; let d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } } }
  var ed = 8.0;
  for (var j = -2; j <= 2; j++) { for (var i = -2; i <= 2; i++) { let g = mg + vec2f(f32(i), f32(j)); let r = g + fh2(n + g) - f; let dd = dot(mr - r, mr - r); if (dd > 0.0001) { ed = min(ed, dot(0.5 * (mr + r), normalize(r - mr))); } } }
  return vec3f(sqrt(md), ed, fh(n + mg));
}
// what a flame is at a given heat: its own colour in the body, deeper and redder where it cools, near white at the heart
fn fheat(A: vec3f, B: vec3f, h: f32) -> vec3f {
  let deep = A * A * vec3f(0.8, 0.5, 0.4);
  let bright = mix(A, vec3f(1.0), 0.38) * vec3f(1.0, 1.0, 0.85);
  let hotc = mix(mix(A, vec3f(1.0), 0.8), B, step(0.01, B.r + B.g + B.b) * 0.6);
  var c = mix(deep * 0.45, deep, smoothstep(0.0, 0.2, h));
  c = mix(c, A, smoothstep(0.2, 0.45, h));
  c = mix(c, bright, smoothstep(0.5, 0.74, h));
  return mix(c, hotc, smoothstep(0.82, 1.0, h));
}
// the heat of a flame: d = how deep inside its outline (0 edge .. 1 middle), y = how high (0 root .. 1 tip)
fn fflame(d: f32, y: f32, nc: vec2f, flow: vec2f) -> f32 {
  let n = ffbm(nc * vec2f(1.8, 0.85) + flow);
  let rd = 1.0 - abs(ffbm2(nc * vec2f(2.9, 1.1) + flow * 1.35 + 3.1) - 0.5) * 2.0;      // streaks running up through it
  var h = d * (1.25 - 0.8 * y);
  h = h * 1.5 - n * (0.42 + 1.05 * y) + (rd - 0.62) * 0.3 * smoothstep(0.0, 0.5, d);
  return clamp(h, 0.0, 1.0);
}
fn fline(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(w * 0.45, w, d); }
fn fseg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
fn frot(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(p.x * c - p.y * s, p.x * s + p.y * c); }
// a star polygon {n/2} of radius R: the distance to its lines
fn fstar(p: vec2f, n: f32, R: f32) -> f32 {
  var d = 9.0; let st = 6.2831853 / n;
  for (var i = 0.0; i < n; i += 1.0) { let a0 = i * st - 1.5707963; let a1 = a0 + st * 2.0; d = min(d, fseg(p, vec2f(cos(a0), sin(a0)) * R, vec2f(cos(a1), sin(a1)) * R)); }
  return d;
}
fn fxs(v: VOut) -> vec4f {
  let code = u32(v.add + 0.5) - ${FXS}u; let kind = code >> 3u; let addv = f32(code & 7u) * 0.25;
  let T = cam.more.x; let A = v.tint.rgb; let B = v.flash.rgb; let al = v.tint.a; let seed = v.flash.a; let sz = v.ext.zw;
  let q = v.uv / max(sz, vec2f(0.001));              // 0..1 over the quad
  let c2 = q * 2.0 - 1.0;                             // -1..1
  var rgb = vec3f(0); var a = 0.0;
  switch kind {
    case 1u {      // ---- a tongue of flame: root at the bottom of the quad, tip at the top
      let y = 1.0 - q.y; let s = max(sz.x, 6.0);
      let nc = v.uv / (s * 0.5) + vec2f(seed * 13.7, seed * 5.1);
      let flow = vec2f(0.0, T * 2.4);
      let w1 = ffbm2(nc * vec2f(1.0, 0.55) + flow * 0.5) - 0.5;
      let x = c2.x + w1 * 1.25 * y * (0.3 + y) + sin(y * 5.0 + T * 7.0 + seed * 40.0) * 0.08 * y;
      let wd = pow(max(1.0 - y, 0.0), 0.7) * (0.45 + 0.55 * smoothstep(0.0, 0.2, y));
      let d = clamp(1.0 - abs(x) / max(wd, 0.001), 0.0, 1.0);
      let h = fflame(pow(d, 0.75), y, nc, flow);
      let body = smoothstep(0.04, 0.12, h) * smoothstep(0.0, 0.06, y);
      rgb = fheat(A, B, h * 0.98) * body * 1.1;
      a = body * (0.22 + 0.55 * (1.0 - addv));
    }
    case 2u {      // ---- a rolling lump: fire where it is drawn as light, smoke where it is drawn as matter
      let r = length(c2); let ang = atan2(c2.y, c2.x);
      let nc = c2 * 1.6 + vec2f(seed * 9.1, seed * 3.3);
      let n = ffbm(nc + vec2f(0.0, T * 0.35));
      let n2 = ffbm2(nc * 2.3 - vec2f(T * 0.2, 0.0) + n * 1.4);
      let rr = r + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.3;
      let body = 1.0 - smoothstep(0.52, 0.8, rr);
      if (addv > 0.3) {
        let h = clamp((1.0 - rr * 1.25) * 1.25 + (n2 - 0.5) * 0.7, 0.0, 1.0);
        let lum = max(A.r, max(A.g, A.b));
        rgb = fheat(A, B, h * 0.9) * body * (0.3 + 0.5 * h);
        // soot in the folds of a burning cloud: it reads as volume, not as a soft blob
        let fold = smoothstep(0.5, 0.72, n2) * smoothstep(0.25, 0.7, rr) * lum;
        rgb *= 1.0 - 0.6 * fold;
        a = body * 0.3 * (1.0 - addv) + fold * body * 0.25;
      } else {
        let lit = smoothstep(-0.7, 0.7, (-c2.x - c2.y) * 0.6 + (n - 0.5) * 1.6);
        let sh = mix(0.5, 1.12, lit) * (1.0 - 0.3 * smoothstep(0.45, 0.75, n2));
        let dens = (1.0 - smoothstep(0.18, 0.9, rr)) * (0.36 + 0.3 * smoothstep(0.3, 0.7, n));
        rgb = A * sh * dens; a = dens * (1.0 - addv);
      }
    }
    case 3u {      // ---- an engraved circle: double rim, a band of runes, a star that turns against a ring, studs on its points
      let r = length(c2); if (r > 1.0) { return vec4f(0); }
      let lw = 0.02 + 1.3 / max(sz.x, 8.0) + 0.55 / max(sz.y, 8.0);
      let n = select(5.0, 6.0, fract(seed * 7.31) > 0.62 && seed != 0.0);
      let ang = atan2(c2.y, c2.x);
      var m = fline(abs(r - 0.955), lw) + fline(abs(r - 0.8), lw * 0.8);
      // the rune band between the rims: one little sign a sector, each built of strokes
      let bn = 30.0; let ba = (ang / 6.2831853 + 0.5) * bn; let cell = floor(ba); let bu = fract(ba) - 0.5; let bv = (r - 0.8775) / 0.0775;
      let hr = fh(vec2f(cell, 3.0 + floor(seed * 9.0)));
      let gx = abs(bu); let gy = bv;
      var gl = fline(abs(gx - 0.12 - 0.14 * hr), 0.09) * step(abs(gy), 0.62);
      gl = max(gl, fline(abs(gy - (hr - 0.5) * 0.9), 0.2) * step(gx, 0.3) * step(0.35, hr));
      gl = max(gl, fline(abs(gy + bu * (hr * 4.0 - 2.0)), 0.22) * step(gx, 0.3) * step(hr, 0.5));
      m += gl * step(abs(bv), 0.8) * 0.85;
      // the star, turning; an inner ring and polygon turning the other way
      let ps = frot(c2, T * 0.3 + seed * 5.0);
      m += fline(fstar(ps, n, 0.8), lw * 0.9);
      let pi = frot(c2, -T * 0.5 - seed * 3.0);
      m += fline(abs(r - 0.42), lw * 0.75);
      var dp = 9.0; let st = 6.2831853 / n;
      for (var i = 0.0; i < n; i += 1.0) { let a0 = i * st + 1.5707963; let p0 = vec2f(cos(a0), sin(a0)); let p1 = vec2f(cos(a0 + st), sin(a0 + st)); dp = min(dp, fseg(pi, p0 * 0.42, p1 * 0.42));
        let sp = vec2f(cos(a0 + 3.1415927), sin(a0 + 3.1415927)) * 0.8; let dc = length(ps - sp); m += fline(abs(dc - 0.075), lw * 0.7) + (1.0 - smoothstep(0.02, 0.035, dc)); }
      m += fline(dp, lw * 0.7);
      m += fline(abs(r - 0.1), lw * 0.7) + (1.0 - smoothstep(0.02, 0.04, r));
      // twelve ticks inside the outer rim
      let tk = abs(fract(ang / 6.2831853 * 12.0 + T * 0.02) - 0.5); m += step(tk, 0.035) * step(abs(r - 0.76), 0.035);
      m = clamp(m, 0.0, 1.0);
      if (addv > 0.3) {
        let run = 0.72 + 0.28 * sin(ang * 3.0 - T * 3.2 + r * 5.0);       // light running round the engraving
        let halo = exp(-abs(r - 0.955) * 14.0) * 0.42 + exp(-abs(r - 0.42) * 20.0) * 0.18 + exp(-fstar(ps, n, 0.8) * 26.0) * 0.2 + (1.0 - smoothstep(0.0, 0.95, r)) * 0.1;
        let hotc = mix(A, vec3f(1.0), 0.6);
        rgb = (mix(A, hotc, m * m * run) * m * (0.8 + 0.5 * run) + A * halo) * al;
        return vec4f(rgb, m * al * 0.12 * (1.0 - addv));
      }
      // drawn as ink: the same engraving a touch wider, dark under the light
      let wide = clamp(m * 1.6, 0.0, 1.0);
      return vec4f(A * wide * al, wide * al);
    }
    case 5u {      // ---- an explosion: p = its age 0..1. A fireball that swells, tears open along its folds and goes to soot
      let u = clamp(v.prm, 0.0, 1.0); let r = length(c2); let ang = atan2(c2.y, c2.x);
      let grow = 1.0 - pow(1.0 - u, 3.0);
      let R = 0.3 + 0.62 * grow;
      let nc = c2 * (2.2 - 0.5 * grow) / (0.55 + 0.45 * grow) + vec2f(seed * 11.3, seed * 4.7);
      let w = ffbm2(nc * 0.8 + vec2f(0.0, -T * 0.25));
      let n = ffbm(nc + (w - 0.5) * 1.6 + vec2f(0.0, u * 1.3));
      let n2 = ffbm(nc * 2.1 + n * 1.2 + vec2f(seed, -u * 2.0));
      let rr = r / R + (n - 0.5) * (0.65 + 0.4 * u);
      let body = 1.0 - smoothstep(0.78, 1.0, rr);
      // heat: hottest at the heart early on, then the heart burns out and only the folds still glow
      var h = (1.0 - rr) * (1.12 - 0.55 * u) + (n2 - 0.5) * (1.0 + 0.8 * u) + 0.1;
      h -= u * u * 1.15;
      h = clamp(h, 0.0, 1.0);
      let fire = fheat(A, B, h) * smoothstep(0.02, 0.2, h) * (1.25 - 0.5 * u);
      // soot: what the fire leaves, lit a little from above, thinning as it lifts
      let soot = body * (1.0 - smoothstep(0.1, 0.45, h)) * smoothstep(0.12, 0.5, u) * (1.0 - smoothstep(0.72, 1.0, u));
      let lit = 0.5 + 0.5 * smoothstep(0.3, 0.7, n2 - c2.y * 0.25);
      let sc = vec3f(0.085, 0.06, 0.055) * (0.6 + 0.8 * lit) + A * 0.06;
      let fa = body * smoothstep(0.02, 0.2, h);
      rgb = fire * body + sc * soot * 0.8;
      a = max(fa * 0.35, soot * 0.8);
      // a thin bright skin on the front while it is still swelling
      let skin = exp(-pow((rr - 0.84) * 9.0, 2.0)) * (1.0 - smoothstep(0.0, 0.35, u)) * body;
      rgb += mix(A, vec3f(1.0), 0.5) * skin * 0.7;
    }
    case 6u {      // ---- frost: a six-armed crystal burst growing out of its middle (p = growth 0..1), ferns on every arm
      let u = clamp(v.prm, 0.0, 1.0); let r = length(c2); if (r > 1.0) { return vec4f(0); }
      let ang = atan2(c2.y, c2.x) + seed * 3.0;
      let k = 6.2831853 / 6.0; let sa = abs(fract(ang / k + 0.5) - 0.5) * k;          // folded into one arm
      let p = vec2f(cos(sa), sin(sa)) * r;                                            // along the arm, across it
      let L = u * 0.96;
      var m = (1.0 - smoothstep(0.0, 0.035 * (1.0 - p.x / max(L, 0.01)) + 0.006, p.y)) * step(p.x, L);
      // barbs: side branches at 60 degrees, shorter toward the tip
      let bs = 0.11; let bi = floor(p.x / bs); let bx = p.x - (bi + 0.5) * bs;
      let bl = (L - (bi + 0.5) * bs) * 0.55 * (0.6 + 0.4 * fh(vec2f(bi, seed)));
      let bq = vec2f(bx * 0.5 + p.y * 0.866, -bx * 0.866 + p.y * 0.5);
      m = max(m, (1.0 - smoothstep(0.0, 0.016, abs(bq.y))) * step(0.0, bq.x) * step(bq.x, bl) * step(0.5, bi + 1.0));
      // a second, finer order of barbs on the barbs
      let b2 = fract(bq.x / 0.045) - 0.5; m = max(m, (1.0 - smoothstep(0.0, 0.2, abs(abs(b2) - bq.y / 0.045 * 0.9))) * step(bq.x, bl * 0.8) * step(0.0, bq.x) * step(bq.y, 0.03) * 0.7 * step(0.5, bi + 1.0));
      let haze = exp(-r * 3.5) * 0.35 * (1.0 - u * 0.5) + (1.0 - smoothstep(L * 0.6, L, r)) * 0.08;
      let tw = pow(max(0.0, sin(T * 5.0 + r * 30.0 + ang * 3.0)), 12.0) * m;
      rgb = (mix(A, vec3f(1.0), 0.55 * m) * m + A * haze + vec3f(1.0) * tw * 0.6) * al;
      return vec4f(rgb, m * al * 0.25 * (1.0 - addv));
    }
    case 7u {      // ---- a body of fire standing on the bottom of the quad, as wide as the quad (walls, burning ground)
      let y = 1.0 - q.y; let s = max(sz.y, 12.0);
      let nc = v.uv / (s * 0.36) + vec2f(seed * 7.7, 0.0);
      let flow = vec2f(0.0, T * 2.1);
      let w = ffbm2(nc * 0.6 + flow * 0.4) - 0.5;
      // crests along its length that sway and change places, each its own height
      let tx = nc.x * 0.8 + w * 1.5 * y;
      let cr = 1.0 - abs(fnz(vec2f(tx, T * 0.7 + seed * 3.0)) - 0.5) * 2.0;                  // ridges: sharp tops, round valleys
      let th2 = 0.6 + 0.4 * ffbm2(vec2f(nc.x * 0.3 + T * 0.15, T * 0.5 + seed));
      let ex = smoothstep(0.0, 0.08, q.x) * smoothstep(1.0, 0.92, q.x);          // (its two ends die down)
      let top = max((0.42 + 0.58 * cr * cr) * th2 * ex, 0.02);
      let lick = ffbm(vec2f(tx * 2.2, nc.y * 0.7) + flow * 1.2);                               // tongues tearing off the crest
      let d = clamp(1.0 - y / top + (lick - 0.5) * 0.9 * smoothstep(0.05, 0.5, y), 0.0, 1.0);
      let h = fflame(pow(d, 0.55) * 0.8, y, vec2f(nc.x + w * y, nc.y), flow) * 0.84 * smoothstep(0.0, 0.05, y + 0.02);
      let body = smoothstep(0.04, 0.12, h);
      rgb = fheat(A, B, h * 1.05) * body * 1.1;
      a = body * (0.22 + 0.5 * (1.0 - addv));
    }
    case 8u {      // ---- an orb: a swirling heart inside a bright skin (frozen orbs, arcane spheres, souls)
      let r = length(c2); if (r > 1.0) { return vec4f(0); }
      let ang = atan2(c2.y, c2.x);
      let sw = ffbm(vec2f(ang * 1.2 + r * 4.0 - T * 1.8 + seed * 9.0, r * 3.0 - T * 0.6));
      let sw2 = ffbm2(frot(c2, T * 1.3 + r * 2.5) * 2.6 + seed * 5.0);
      let core = exp(-r * r * 9.0);
      let skin = exp(-pow((r - 0.62) * 7.0, 2.0));
      let veins = (1.0 - smoothstep(0.0, 0.07, abs(sw2 - 0.5))) * (1.0 - smoothstep(0.3, 0.68, r));
      let ball = 1.0 - smoothstep(0.6, 0.68, r);
      let Bc = select(mix(A, vec3f(1.0), 0.7), B, B.r + B.g + B.b > 0.01);
      rgb = A * ball * (0.25 + 0.5 * sw) + Bc * (veins * 0.8 + core * 1.1) + mix(A, vec3f(1.0), 0.45) * skin * (0.6 + 0.5 * sw);
      rgb += A * exp(-max(r - 0.62, 0.0) * 7.0) * 0.4 * (1.0 - ball);
      a = ball * 0.4 * (1.0 - addv);
    }
    case 9u {      // ---- a shock front: a thin torn ring, bright on its leading lip (p = how far it has run)
      let r = length(c2); if (r > 1.0) { return vec4f(0); }
      let ang = atan2(c2.y, c2.x);
      let n = ffbm(vec2f(ang * 3.0 + seed * 7.0, r * 3.0 - T * 0.8));
      let R = 0.9 + (n - 0.5) * 0.1;
      let lip = exp(-pow((r - R) * 26.0, 2.0));
      let tail = smoothstep(R - 0.42, R, r) * step(r, R) * (0.25 + 0.5 * smoothstep(0.35, 0.7, n));
      rgb = mix(A, vec3f(1.0), 0.55) * lip * 1.1 + A * tail * 0.5;
      a = 0.0;
    }
    case 10u {     // ---- a column of light: soft at its edges, streaks of it climbing, a hard bright thread up the middle
      let x = c2.x; let prof = exp(-x * x * 5.5);
      let asp = sz.y / max(sz.x, 1.0);
      let st = ffbm(vec2f(x * 2.6 + seed * 5.0, q.y * asp * 1.1 + T * 2.6));
      let st2 = fnz(vec2f(x * 9.0 + seed, q.y * asp * 2.5 + T * 4.5));
      let fadeY = smoothstep(0.0, 0.5, q.y);
      let thread = exp(-x * x * 90.0);
      rgb = (A * prof * (0.5 + 1.0 * st) + mix(A, vec3f(1.0), 0.7) * (thread * 0.8 + prof * smoothstep(0.62, 0.9, st2) * 0.5)) * fadeY * smoothstep(1.0, 0.75, abs(x));
      a = 0.0;
    }
    default {}
  }
  return vec4f(rgb * al, a * al);
}
// ice: the shape it replaces is its cut (alpha) and its facets (grey). Inside: depth, cracks, trapped air, a hard glint
fn fxIce(v: VOut, px: vec2f) -> vec4f {
  let code = u32(v.add + 0.5) - ${FXS}u; let addv = f32(code & 7u) * 0.25;
  let T = cam.more.x; let A = v.tint.rgb; let al = v.tint.a; let seed = v.flash.a;
  let uv = v.uv; let t1 = 1.0 / 2048.0;
  let c = textureSampleLevel(tex, samp, uv, v.layer, 0.0);
  if (c.a < 0.02) { return vec4f(0); }
  let L = max(c.r, max(c.g, c.b)) / max(c.a, 0.001);
  // how near the cut's edge, and which side of it faces the light (upper left)
  let o = 1.6 * t1;
  let aL = textureSampleLevel(tex, samp, uv + vec2f(-o, -o), v.layer, 0.0).a; let aR = textureSampleLevel(tex, samp, uv + vec2f(o, o), v.layer, 0.0).a;
  let aU = textureSampleLevel(tex, samp, uv + vec2f(o, -o), v.layer, 0.0).a; let aD = textureSampleLevel(tex, samp, uv + vec2f(-o, o), v.layer, 0.0).a;
  let edge = 1.0 - min(min(aL, aR), min(aU, aD));
  let rimL = clamp(aR - aL, 0.0, 1.0); let rimD = clamp(aL - aR, 0.0, 1.0);
  let p = px + vec2f(seed * 91.0, seed * 37.0);
  let vo = fvor(p / vec2f(15.0, 26.0) + vec2f(ffbm2(p / 21.0) * 0.8));       // a few long fractures, not a mosaic
  let crack = (1.0 - smoothstep(0.0, 0.035, vo.y)) * step(0.35, vo.z) * 0.6;
  let facet = (vo.z - 0.5) * 0.12;
  let air = smoothstep(0.58, 0.85, ffbm(p / vec2f(7.0, 16.0))) * 0.45;       // milky streaks of trapped air, drawn out along it
  let deep = A * vec3f(0.1, 0.34, 0.74); let mid = A * vec3f(0.42, 0.78, 1.0); let pale = mix(A, vec3f(1.0), 0.8);
  let sh = clamp(L + facet, 0.0, 1.0);
  var rgb = mix(deep, mid, smoothstep(0.25, 0.72, sh));
  rgb = mix(rgb, pale, smoothstep(0.78, 1.0, sh) * 0.9);
  rgb = mix(rgb, deep * 0.7, (1.0 - edge) * 0.25 * (1.0 - sh));               // darker where the ice is thickest
  rgb += pale * crack * (0.3 + 0.5 * sh) + vec3f(1.0) * air * (0.2 + 0.25 * sh);
  // a glint that crosses it now and then, and a few points that catch the light
  let band = exp(-pow(((px.x + px.y) / 60.0 - fract(T * 0.45 + seed * 3.0) * 3.2 + 1.0) * 6.0, 2.0));
  rgb += vec3f(1.0) * band * (0.25 + 0.6 * sh);
  let hp = fh(floor(p / 2.0)); if (hp > 0.975) { rgb += vec3f(1.0) * pow(max(0.0, sin(T * 3.0 + hp * 700.0)), 10.0) * 0.9; }
  rgb = mix(rgb, vec3f(1.0), rimL * 0.85); rgb = mix(rgb, deep * 0.55, rimD * 0.6);
  rgb = mix(rgb, deep * 0.35, (1.0 - smoothstep(0.0, 0.16, L)) * 0.8);            // the old ink line, as a dark seam of the ice itself
  let through = mix(0.8, 1.0, clamp(edge * 1.5 + crack + air + smoothstep(0.75, 1.0, sh), 0.0, 1.0));       // you can see into its middle
  let aa = c.a * through;
  return vec4f(rgb * aa * al * 1.0, aa * al * (1.0 - addv * 0.55));
}`;

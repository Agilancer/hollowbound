// The gear effects' half of the sprite shader (renderer.js): an instance whose `add` is 2 or more is not a sprite but one
// effect layer over one worn piece, drawn from the piece's distance field (gfx/blingmask.js). Everything is worked out
// per hero pixel (one world unit), so flames, lightning and plasma sit on the heroes' own pixel grid.
//   add = 2 + code; code = kind | part << 5 | channel << 7 | strength << 10     part: 0 outside (drawn behind), 1 surface, 2 outside, in front
//   tint = colour A, alpha; flash = colour B, phase
// The kinds are data/bling.js FX.
export const BLING_WGSL = /* wgsl */`
fn bh(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.11369)); let r = q + dot(q, q.yx + 19.19); return fract((r.x + r.y) * r.x * 37.13); }
fn bn(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(bh(i), bh(i + vec2f(1, 0)), u.x), mix(bh(i + vec2f(0, 1)), bh(i + vec2f(1, 1)), u.x), u.y);
}
fn bf(p: vec2f) -> f32 { return bn(p) * 0.58 + bn(p * 2.1 + 7.3) * 0.28 + bn(p * 4.3 + 1.7) * 0.14; }
// (jewel tones in steps, not an airbrushed rainbow)
fn bhue(h0: f32) -> vec3f { let h = floor(h0 * 9.0) / 9.0; let c = clamp(abs(fract(vec3f(h, h + 0.667, h + 0.333)) * 6.0 - 3.0) - 1.0, vec3f(0), vec3f(1)); return c * 0.72 + vec3f(0.12, 0.1, 0.2); }
fn bd(tx: vec2i, layer: u32, c: u32) -> f32 { return (textureLoad(tex, tx, layer, 0)[c] * 255.0 - 128.0) / 5.0; }
fn bling(px: vec2f, layer: u32, tint: vec4f, flash: vec4f, add: f32) -> vec4f {
  let code = u32(add + 0.5) - 2u;
  let kind = code & 31u; let part = (code >> 5u) & 3u; let ch = (code >> 7u) & 7u; let lv = f32((code >> 10u) & 15u);
  let tx = vec2i(floor(px)); let c = ch & 3u;
  let mt = tx + vec2i(select(0, 176, ch >= 4u), 0);
  let d = bd(mt, layer, c);
  if (d < -22.0) { return vec4f(0); }
  if (part == 1u && d < 0.0) { return vec4f(0); }
  if (part != 1u && d >= 0.0) { return vec4f(0); }
  let p = floor(px); let T = cam.more.x + flash.a * 17.0; let A = tint.rgb; let B = flash.rgb;
  var rgb = vec3f(0); var al = 0.0;
  let w = sin(p.x * 0.21 + T * 2.7) + sin(p.y * 0.16 - T * 2.1) + sin((p.x + p.y) * 0.13 + T * 1.5) + 2.0 * bf(p * 0.06 + vec2f(T * 0.2, 0.0));
  let beat = pow(max(0.0, sin(T * 3.4)), 8.0) + 0.6 * pow(max(0.0, sin(T * 3.4 - 0.65)), 8.0);
  let flick = step(0.3, bh(vec2f(floor(T * 13.0), 7.0)));
  if (part == 1u) {
    let s2 = textureLoad(tex, tx + vec2i(176, 0), layer, 0); let l = s2.z;
    let edge = exp(-max(d - 0.5, 0.0) * 0.75);
    switch kind {
      case 1u { let n = bf(vec2f(p.x * 0.17, p.y * 0.12 + T * 1.6)); let h = smoothstep(0.45, 0.8, n + edge * 0.2); rgb = mix(A, B, h * h) * h * (0.35 + l) + A * edge * 0.55; }
      case 2u { let n = bn(p * 0.31 + vec2f(5.0)); rgb = mix(A, B, n) * (edge * 0.75 + smoothstep(0.6, 0.85, n) * 0.5 * (0.3 + l)); let h = bh(p); rgb += B * step(0.975, h) * pow(max(0.0, sin(T * 2.5 + h * 900.0)), 6.0); }
      case 3u { let n = bf(p * 0.075 + vec2f(floor(T * 9.0) * 7.7, 0.0)); let f = 1.0 - smoothstep(0.01, 0.04, abs(n - 0.5)); rgb = (B + A * 0.5) * f * flick + A * edge * 0.5 * (0.6 + 0.4 * flick); }
      case 4u { let m = 0.5 + 0.5 * sin(w * 2.0); let fi = pow(1.0 - abs(sin(w * 1.5)), 5.0); rgb = mix(A, B, m) * (0.22 + 0.75 * l) + (mix(A, B, m) + 0.6) * fi * 0.5 + mix(A, B, m) * edge * 0.6; }
      case 5u { let n = bf(p * 0.1 + vec2f(T * 0.25, -T * 0.4)); al = 0.55 * smoothstep(0.25, 0.65, n) * (1.0 - edge * 0.6); rgb = B * (edge * 0.8 + (1.0 - smoothstep(0.0, 0.05, abs(n - 0.52))) * 0.55); }
      case 6u { rgb = bhue((p.x * 0.9 + p.y * 1.3) / 70.0 - T * 0.3) * (edge * 0.8 + 0.5 * l + 0.06); }
      case 7u { rgb = mix(A, B, l) * (l * l * 0.8 + edge * 0.65) * (0.78 + 0.22 * sin(T * 2.2)); }
      case 8u { let n = bf(vec2f(p.x * 0.14, p.y * 0.1 - T * 0.55)); rgb = A * smoothstep(0.52, 0.6, n) * (0.2 + 0.55 * l) + B * (1.0 - smoothstep(0.0, 0.03, abs(n - 0.55))) * 0.6 + A * edge * 0.5; }
      case 9u { let v = 1.0 - smoothstep(0.0, 0.05, abs(bf(p * 0.09) - 0.5)); rgb = A * (v * (0.3 + beat) + edge * (0.6 + 0.8 * beat)) + A * l * 0.2 + B * beat * l * 0.5; }
      case 10u { let n = bf(p * 0.05 + vec2f(T * 0.08, T * 0.03)); al = 0.3; rgb = mix(A, B, smoothstep(0.35, 0.7, n)) * (0.15 + 0.5 * n) * (0.35 + l) + A * edge * 0.6;
        let cell = floor(p / 4.0); let h = bh(cell + 3.0); let at = floor(vec2f(h * 13.7, h * 29.3) % vec2f(4.0)); if (h > 0.55 && all(p - cell * 4.0 == at)) { rgb += vec3f(1) * (0.25 + 0.75 * pow(max(0.0, sin(T * (1.0 + h * 2.0) + h * 300.0)), 4.0)); } }
      case 11u { let cell = floor(p / 5.0); let r = bh(cell + 11.0); let q = p - cell * 5.0; let on = select(0.0, 1.0, select(q.x == 2.0, q.y == 2.0, r < 0.5)) + select(0.0, 0.8, r > 0.8 && q.x == 2.0 && q.y == 2.0);
        let pu = smoothstep(0.35, 1.0, sin(p.y * 0.11 + p.x * 0.05 - T * 2.6 + r * 1.5)); rgb = mix(A, B, pu) * on * (0.25 + 0.95 * pu) + A * edge * 0.5; }
      case 12u { let ph = fract((p.x + p.y * 0.7) / 130.0 - T * 0.32); let band = exp(-pow((ph - 0.5) * 15.0, 2.0)); rgb = mix(A, vec3f(1), 0.45) * band * (0.12 + l * 1.25) + A * edge * 0.035 * lv; let h = bh(p); if (h > 0.95 && l > 0.45) { rgb += vec3f(1) * pow(max(0.0, sin(T * 1.7 + h * 2600.0)), 24.0); } }
      case 13u { let g = bf(p * 0.12 + vec2f(0.0, T * 0.45)); rgb = mix(A, B, g) * (0.1 + 0.9 * g * l) + B * edge * 0.7; }
      default { rgb = A * (edge * 0.65 + l * 0.22) * (0.8 + 0.2 * sin(T * 2.4)); }
    }
    rgb *= 0.55 + lv * 0.045;
  } else {
    let o = -d;
    switch kind {
      case 1u { let u = max(d, max(bd(mt + vec2i(0, 4), layer, c) - 1.2, max(bd(mt + vec2i(0, 9), layer, c) - 3.0, bd(mt + vec2i(0, 15), layer, c) - 6.0)));
        let n = bf(vec2f(p.x * 0.15, p.y * 0.1 + T * 2.6)); let hh = clamp(1.0 + u / (4.0 + lv * 0.6), 0.0, 1.0); let f = smoothstep(0.42, 0.72, hh * 0.72 + n * 0.5 - 0.1) * hh; rgb = mix(A, B, smoothstep(0.45, 0.95, f)) * f * 1.15; }
      case 2u { let k = bh(floor(vec2f(p.x + p.y, p.x - p.y) / 3.0)); let re = 0.6 + (2.2 + lv * 0.42) * k * k; rgb = mix(B, A, clamp(o / re, 0.0, 1.0)) * step(o, re) * 0.85 + A * exp(-o * 0.32) * 0.28; }
      case 3u { let n = bf(p * 0.075 + vec2f(floor(T * 11.0) * 5.3, floor(T * 11.0) * 1.7)); let f = (1.0 - smoothstep(0.012, 0.05, abs(n - 0.5))) * exp(-o / (2.6 + lv * 0.36)); rgb = (B * 1.3 + A * 0.4) * f * flick + A * (exp(-o * 0.36) * (0.5 + 0.2 * flick) + step(o, 1.5) * 0.3); }
      case 4u { let m = 0.5 + 0.5 * sin(w * 2.0); let f = pow(1.0 - abs(sin(w * 1.3 - o * 0.32)), 4.0) * exp(-o / (3.2 + lv * 0.4)); rgb = mix(A, B, m) * (f * 1.1 + exp(-o * 0.45) * 0.5); }
      case 5u { let n = bf(p * 0.1 + vec2f(T * 0.3, T * 0.7)); let f = smoothstep(0.32, 0.62, n + 0.42 - o / (7.0 + lv * 0.6)); al = 0.72 * f; rgb = B * (exp(-o * 0.7) * 0.75 + (1.0 - smoothstep(0.0, 0.1, abs(f - 0.35))) * 0.35); }
      case 6u { rgb = bhue((p.x * 0.9 + p.y * 1.3) / 70.0 - T * 0.3 + o * 0.03) * (exp(-o * o / (4.0 + lv * 1.5)) * 0.8 + step(o, 1.5) * 0.25); }
      case 7u { let u = max(d, max(bd(mt + vec2i(0, 5), layer, c) - 1.0, max(bd(mt + vec2i(0, 10), layer, c) - 2.5, bd(mt + vec2i(0, 16), layer, c) - 5.0))); let r = pow(bn(vec2f(p.x * 0.26, T * 0.45)), 2.0); let f = exp(u / (3.0 + lv * 0.4)); rgb = mix(A, B, f) * f * (0.2 + 0.95 * r) + A * exp(-o * 0.5) * 0.4; }
      case 8u { let u = max(d, max(bd(mt - vec2i(0, 4), layer, c) - 1.5, bd(mt - vec2i(0, 9), layer, c) - 4.0)); let n = bn(vec2f(p.x * 0.4, p.y * 0.05 - T * 0.9)); let f = exp(u * 0.5) * smoothstep(0.35, 0.75, n); rgb = mix(A, B, f) * f * 0.9 + A * exp(-o * 0.4) * 0.35; }
      case 9u { let u = max(d, max(bd(mt - vec2i(0, 4), layer, c) - 1.0, bd(mt - vec2i(0, 9), layer, c) - 2.5)); let n = step(0.72, bn(vec2f(p.x * 0.55, p.y * 0.08 - T * 1.3))); rgb = A * exp(u * 0.45) * n * 0.9 + A * exp(-o / (2.5 + beat * 4.5)) * (0.5 + 0.6 * beat); }
      case 10u { rgb = mix(A, B, bf(p * 0.08 + T * 0.1)) * exp(-o * 0.28) * 0.55; let cell = floor(p / 5.0); let h = bh(cell + 9.0); let at = floor(vec2f(h * 13.7, h * 29.3) % vec2f(5.0)); if (h > 0.6 && o < 6.0 + lv * 0.5 && all(p - cell * 5.0 == at)) { rgb += vec3f(1) * pow(max(0.0, sin(T * (1.0 + h * 2.0) + h * 300.0)), 4.0); } }
      case 11u { let u = fract(T * 0.5); let rr = u * (6.0 + lv * 0.55); rgb = A * exp(-o * 0.5) * 0.4 + mix(A, B, 0.5) * exp(-pow(o - rr, 2.0) * 0.7) * (1.0 - u) * 0.8; }
      case 12u { rgb = mix(A, vec3f(1), 0.35) * exp(-o * 0.95) * lv * 0.045; }
      case 13u { let n = bf(p * 0.1 + vec2f(T * 0.35, T * 0.5)); let re = 1.5 + (1.5 + lv * 0.42) * n; let f = exp(-o / re); rgb = mix(A, B, f * f) * f * (0.45 + 0.75 * n) + B * (1.0 - smoothstep(0.0, 0.07, abs(n - 0.55))) * exp(-o / (3.0 + lv * 0.3)) * 0.6; }
      default { rgb = A * exp(-o * o / (4.0 + lv * 2.4)) * 0.75 * (0.85 + 0.15 * sin(T * 2.4)); }
    }
    if (part == 2u) { rgb *= 0.4; al *= 0.3; }
    rgb *= 0.65 + lv * 0.05;
    // flat steps joined by a 2 x 2 dither, like the map's own lamps (gfx/light.js)
    let by = (f32((i32(p.x) & 1) ^ (i32(p.y) & 1)) * 0.5 + f32(i32(p.y) & 1) * 0.25) ;
    rgb = floor(rgb * 6.0 + by) / 6.0;
  }
  // light over light must not burn out: a layer covers a share of what lies under it, so stacked effects settle on their own
  // colours instead of adding up to white, and the gear's own drawing stays readable
  rgb = min(rgb, vec3f(0.95)); let cov = max(rgb.r, max(rgb.g, rgb.b));
  al = max(al, cov * select(0.7, 0.4, part == 1u));
  return vec4f(rgb * tint.a, al * tint.a);
}`;

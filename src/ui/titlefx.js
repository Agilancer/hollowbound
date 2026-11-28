// Title screen atmosphere: one WebGL2 fragment shader drawn behind the logo at a reduced resolution.
//   storm sky with drifting clouds and a pale moon, god rays falling through the clouds and a ruined keep,
//   three parallax silhouette layers (peaks, the keep with candle-lit windows, a graveyard) and a dead tree,
//   rolling ground fog between every layer, a will-o'-wisp that wanders the fog (and follows the pointer),
//   eyes that open in the dark, lightning (the logo catches it too), film grain and vignette.
// The CSS moon/fog under .title-bg stay as the fallback when WebGL2 is missing; the canvas only runs while the
// title is on screen. titleFx(bg, logoWrap) -> { run(on) }.
import { sfx } from './dom.js';

const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uPar; uniform vec2 uWisp; uniform float uWispI;
uniform float uFlash; uniform vec4 uBolt; uniform vec4 uEye[3]; uniform float uEyeO[3];
uniform vec4 uSeg[48]; uniform vec2 uSegR[48]; uniform vec4 uTreeBox;
out vec4 o;

float h1(float n){ return fract(sin(n) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x), u = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y); }
const mat2 RM = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * vn(p); p = RM * p; a *= .5; } return v; }
float fbm3(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 3; i++) { v += a * vn(p); p = RM * p; a *= .5; } return v; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float HW, PX; vec2 MOON;
const float MR = .075;

// ---------------------------------------------------------------- sky
float clouds(vec2 p, bool cheap){
  vec2 q = vec2(p.x * 1.3 + uT * .012, p.y * 3.4);
  float w = fbm3(q * 1.2 + vec2(0., uT * .015));
  float c = cheap ? fbm3(q + w * .9 + vec2(uT * .008, 0.)) : fbm(q + w * .9 + vec2(uT * .008, 0.));
  return smoothstep(.36, .70, c) * smoothstep(.36, .72, p.y);
}

// ---------------------------------------------------------------- silhouettes (heights, y up from the bottom)
float ridge(float x){ return 1. - abs(n1(x) * 2. - 1.); }
float hFar(float x){ return .23 + .10 * pow(ridge(x * 2.1 + 7.), 2.) + .05 * ridge(x * 5.3 + 2.) + .008 * n1(x * 40.); }
float hMid(float x){ return .165 + .035 * n1(x * 3. + 5.) + .008 * n1(x * 23.); }
float hNear(float x){ return .07 + .028 * n1(x * 2.3 + 1.) + .006 * n1(x * 21.); }

// the ruined keep: towers (dx, half width, top, spire); a spire of 0 is a broken top
const vec4 TW[8] = vec4[8](vec4(-.19, .010, .285, .035), vec4(-.13, .016, .335, .060), vec4(-.075, .009, .30, 0.),
  vec4(0., .024, .405, .115), vec4(.045, .010, .36, .07), vec4(.095, .015, .345, .05), vec4(.15, .009, .29, 0.), vec4(.19, .013, .27, .04));
// lit windows (dx, y, flicker seed)
const vec3 WN[7] = vec3[7](vec3(0., .37, 1.), vec3(-.006, .33, 2.), vec3(.007, .30, 3.), vec3(-.13, .30, 4.),
  vec3(.095, .31, 5.), vec3(.045, .325, 6.), vec3(-.19, .26, 7.));
float CX(){ return HW * .52; }
float hKeep(float x){
  float d = x - CX(), h = 0.;
  if (abs(d) < .205) h = .245 + .007 * step(.5, fract(d * 95.)) - .02 * step(.12, abs(d - .02)) * n1(d * 60.);   // curtain wall
  for (int i = 0; i < 8; i++) {
    vec4 t = TW[i]; float a = abs(d - t.x);
    if (a < t.y) h = max(h, t.w > 0. ? t.z + t.w * (1. - a / t.y) : t.z - .025 * h1(floor(d * 420.) + float(i)));
    if (t.w > 0. && a < t.y * 1.35 && a >= t.y) h = max(h, t.z - .006);                                        // eaves
  }
  return h;
}
float silTop(float x){ return max(max(hFar(x), hMid(x)), hKeep(x + uPar.x * .012)); }

// graveyard on the near ridge: tombstones and leaning crosses
float graves(vec2 p){
  float W = .075, k = floor(p.x / W), r = h1(k * 7.31 + 3.);
  if (r > .62) return 0.;
  float cx = (k + .3 + .4 * h1(k * 3.7)) * W, base = hNear(cx) - .004;
  vec2 q = rot((h1(k * 1.9) - .5) * .45) * (p - vec2(cx, base));
  float s = .8 + .5 * h1(k * 5.1), a = 0.;
  if (r < .3) { vec2 b = q / s; float rect = step(abs(b.x), .011) * step(0., b.y) * step(b.y, .026);
    float cap = step(length(b - vec2(0., .026)), .011); a = max(rect, cap); }
  else { vec2 b = q / s; a = max(step(abs(b.x), .0026) * step(0., b.y) * step(b.y, .058), step(abs(b.x), .014) * step(abs(b.y - .041), .0026)); }
  return a;
}

// the dead tree, from segments generated in JS (tree space: base at 0,0, ~1 tall)
float tree(vec2 tp){
  if (tp.x < uTreeBox.x || tp.y < uTreeBox.y || tp.x > uTreeBox.z || tp.y > uTreeBox.w) return 1e3;
  float d = 1e3;
  for (int i = 0; i < 48; i++) {
    vec4 s = uSeg[i]; if (s.x > 50.) break;
    vec2 pa = tp - s.xy, ba = s.zw - s.xy; float hh = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    d = min(d, length(pa - ba * hh) - mix(uSegR[i].x, uSegR[i].y, hh));
  }
  return d;
}

// ---------------------------------------------------------------- fog
float fogL(vec2 p, float sc, float sp, float base, float top, float seed){
  vec2 q = vec2(p.x * sc + uT * sp + seed, p.y * sc * 2.4);
  q.x += fbm3(q * .6 + vec2(seed, uT * .05)) * 1.6;
  float n = fbm(q);
  return clamp((n - .30) * 2.6, 0., 1.) * smoothstep(top, base, p.y);
}
vec3 WCOL = vec3(.36, 1., .78);
float wispLight(vec2 p, float k){ vec2 d = p - uWisp; return uWispI / (1. + dot(d, d) * k); }
vec3 fogLight(vec2 p, float rays){
  vec3 c = vec3(.13, .13, .17);
  c += vec3(.42, .45, .52) * rays * 2.4;
  c += vec3(.62, .17, .05) * exp(-p.y * 7.) * .55;
  c += WCOL * wispLight(p, 60.) * .8;
  c += vec3(.55, .58, .8) * uFlash * (.35 + .65 * smoothstep(.1, .5, p.y));
  return c;
}

void main(){
  vec2 fc = gl_FragCoord.xy; HW = uRes.x / uRes.y * .5; PX = 1. / uRes.y;
  vec2 p = vec2((fc.x - .5 * uRes.x) / uRes.y, fc.y / uRes.y);
  MOON = vec2(min(.48, HW * .55), .80) + uPar * .004;

  // ---- sky
  float y = p.y;
  vec3 col = mix(vec3(.13, .045, .04), vec3(.035, .028, .06), smoothstep(.12, .55, y));
  col = mix(col, vec3(.010, .008, .018), smoothstep(.55, 1., y));
  float dm = length(p - MOON);
  float cl = clouds(p, false);
  col += vec3(.55, .58, .62) * (exp(-dm * 5.5) * .16 + exp(-dm * 16.) * .22);                 // halo
  float disc = smoothstep(MR, MR - PX * 1.5, dm);
  float mt = fbm((p - MOON) * 26. + 4.);
  vec3 moon = mix(vec3(.50, .52, .48), vec3(.92, .93, .84), smoothstep(.3, .62, mt)) * (1. - .35 * smoothstep(MR * .4, MR, dm));
  col = mix(col, moon, disc * (1. - cl * .92));
  col += vec3(.75, .2, .12) * smoothstep(MR + .012, MR, dm) * smoothstep(MR - .01, MR + .002, dm) * .25; // faint red rim
  float cl2 = fbm3(vec2(p.x * 3. + uT * .02, p.y * 9.) + 3.);                                   // the deck's lumpy underside
  vec3 cloudC = mix(vec3(.02, .018, .03), vec3(.075, .065, .09), cl2) + vec3(.22, .10, .08) * smoothstep(.75, .4, y) * .3
    + vec3(.40, .42, .48) * exp(-dm * 6.) * (1. - cl * .7) * .8;
  col = mix(col, cloudC, cl * .94);
  col += vec3(.7, .72, .78) * cl * (1. - cl) * 3. * exp(-dm * 4.5) * .55;                       // silver lining
  col += vec3(.55, .55, .8) * uFlash * (.12 + cl * 1.3 * (.35 + exp(-abs(p.x - uBolt.x) * 2.5))) * smoothstep(.25, .8, y);

  // ---- lightning bolt (behind the peaks)
  if (uBolt.z > 0.) {
    float xo = (n1(y * 13. + uBolt.y) - .5) * .11 + (n1(y * 47. + uBolt.y * 2.) - .5) * .03 + (n1(y * 140. + uBolt.y) - .5) * .009;
    float dx = abs(p.x - uBolt.x - xo);
    float fork = abs(p.x - uBolt.x - xo - (.62 - y) * .35 * sign(h1(uBolt.y) - .5) - (n1(y * 60. + 9. + uBolt.y) - .5) * .02);
    float b = exp(-dx * 1100.) * 1.6 + exp(-dx * 70.) * .22 + (exp(-fork * 1300.) + exp(-fork * 90.) * .1) * step(y, .62) * step(.42, y);
    col += vec3(.78, .82, 1.) * b * uBolt.z * smoothstep(.93, .85, y);
  }

  // ---- god rays: moonlight let through the clouds and around the keep's spires
  float rays = 0.;
  { vec2 d = MOON - p; float j = h2(fc + fract(uT * 7.) * 61.);
    for (int i = 0; i < 16; i++) {
      vec2 q = p + d * ((float(i) + j) / 16.);
      float lit = (1. - clouds(q, true)) * smoothstep(-PX * 2., PX * 2., q.y - silTop(q.x));
      rays += lit * exp(-length(q - MOON) * 2.2);
    }
    rays = rays / 16. * smoothstep(1.3, .0, length(d)); }
  col += vec3(.45, .50, .58) * rays * .42;

  // ---- far peaks
  float aF = smoothstep(-PX, PX, hFar(p.x + uPar.x * .004) - y);
  col = mix(col, vec3(.05, .042, .062) + vec3(.3, .32, .4) * rays * .15, aF);
  float fA = fogL(p, 1.8, .010, .20, .46, 0.);
  col = mix(col, fogLight(p, rays), fA * .62);

  // ---- mid ridge + the ruined keep with its windows
  float kx = p.x + uPar.x * .012;
  float aM = max(smoothstep(-PX, PX, hMid(kx) - y), smoothstep(-PX, PX, hKeep(kx) - y));
  vec3 midC = vec3(.014, .012, .02) + vec3(.6, .65, .75) * rays * .06;
  for (int i = 0; i < 7; i++) {
    vec3 w = WN[i]; vec2 d = vec2(kx - CX() - w.x, y - w.y);
    float fl = smoothstep(.25, .6, n1(uT * (1.5 + w.z * .3) + w.z * 17.)) * (.6 + .4 * n1(uT * 11. + w.z * 5.));
    vec3 wc = i == 0 ? vec3(1., .16, .08) : vec3(1., .55, .18);
    float win = step(abs(d.x), .0032) * step(abs(d.y), .0065) * (1. - step(.004, d.y) * step(.0016, abs(d.x)));
    midC += wc * win * fl * 1.6; col += wc * exp(-length(d * vec2(1., .7)) * 140.) * fl * .25;
  }
  col = mix(col, midC, aM);
  // the small dead tree on the mid ridge
  { float s = .2; vec2 tp = (p - vec2(-HW * .42 - uPar.x * .012, .15)) / s; tp.x = -tp.x;
    float a = smoothstep(PX / s, -PX / s, tree(tp)); col = mix(col, midC, a); }
  float fB = fogL(p, 2.6, .022, .05, .33, 17.);
  col = mix(col, fogLight(p, rays), fB * .8);

  // ---- near ground, graveyard, the big tree
  vec2 np = p + vec2(uPar.x * .028, 0.);
  float aN = max(smoothstep(-PX, PX, hNear(np.x) - y), graves(np));
  { float s = min(.66, HW * 1.15); vec2 tp = (p - vec2(-HW * .80 + uPar.x * .04, .02)) / s;
    aN = max(aN, smoothstep(PX / s, -PX / s, tree(tp))); }
  vec3 nearC = vec3(.008, .007, .011) + vec3(.6, .18, .06) * exp(-y * 14.) * .25 + WCOL * wispLight(p, 300.) * .06;
  col = mix(col, nearC, aN);

  // ---- eyes in the dark
  for (int i = 0; i < 3; i++) {
    vec4 e = uEye[i]; if (e.w <= 0.) continue;
    for (int s = -1; s <= 1; s += 2) {
      vec2 q = rot(float(s) * .38) * (p - e.xy - vec2(float(s) * e.z * 1.5, 0.));
      q.y /= max(uEyeO[i], .04); q.y *= 2.3;
      float r = length(q) / e.z;
      float core = smoothstep(1., .55, r) * (1. - .75 * smoothstep(.25, .08, abs(q.x) / e.z));
      col += vec3(1., .14, .04) * (core * 1.8 + exp(-r * 1.3) * .35 * uEyeO[i]) * e.w;
    }
  }

  // ---- the wisp, then the front fog over everything
  { vec2 d = p - uWisp; float r2 = dot(d, d);
    col += WCOL * uWispI * (exp(-r2 * 9000.) * 1.6 + exp(-r2 * 600.) * .25 + .004 / (r2 * 200. + .004) * .25); }
  float fC = fogL(p, 3.4, .045, -.02, .27, 41.);
  col = mix(col, fogLight(p, rays) * 1.15, fC * .85);
  // a thin high mist across the peaks
  col += vec3(.12, .12, .16) * fogL(p, 1.2, .006, .30, .52, 77.) * .25;

  // ---- grade: soft tonemap, vignette, flicker, grain
  vec2 uv = fc / uRes;
  col *= 1. + .03 * (n1(uT * 9.) - .5);
  col = 1. - exp(-col * 1.45);
  float v = 16. * uv.x * uv.y * (1. - uv.x) * (1. - uv.y);
  col *= .3 + .7 * pow(v, .28);
  col += (h2(fc * 1.37 + fract(uT * 13.) * 97.) - .5) * .035;
  o = vec4(max(col, 0.), 1.);
}`;

// a gnarled dead tree, seeded so it looks the same every visit (tree space: base 0,0, about 1 tall)
function makeTree(seed) {
  let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const segs = [];
  const branch = (x, y, a, len, r, depth) => {
    const n = depth < 2 ? 3 : depth < 3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      a += (rnd() - 0.5) * 0.55 + (depth ? 0.05 : 0);
      const l = len / n, nx = x + Math.sin(a) * l, ny = y + Math.cos(a) * l;
      segs.push([x, y, nx, ny, r * (1 - (i / n) * 0.4), r * (1 - ((i + 1) / n) * 0.4)]);
      x = nx; y = ny;
    }
    if (depth >= 3) return;
    const kids = depth === 0 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const spread = (k / (kids - 1) - 0.5) * (depth === 0 ? 1.5 : 1.1) + (rnd() - 0.5) * 0.4 + 0.18;
      branch(x, y, a + spread, len * (0.62 + rnd() * 0.12), r * 0.6, depth + 1);
    }
  };
  branch(0, 0, 0.14, 0.46, 0.065, 0);
  return segs.slice(0, 48);
}

export function titleFx(bg, logoWrap) {
  const cv = document.createElement('canvas'); cv.className = 'title-fx';
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return { run() {} };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog;
  try {
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('title fx off:', e.message || e); return { run() {} }; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {}; for (const n of ['uRes', 'uT', 'uPar', 'uWisp', 'uWispI', 'uFlash', 'uBolt', 'uEye', 'uEyeO', 'uSeg', 'uSegR', 'uTreeBox']) u[n] = gl.getUniformLocation(prog, n);

  // the tree, once
  const segs = makeTree(0x7e11), S = new Float32Array(48 * 4).fill(99), R = new Float32Array(48 * 2), box = [1e9, 1e9, -1e9, -1e9];
  segs.forEach((g, i) => {
    S.set(g.slice(0, 4), i * 4); R.set(g.slice(4), i * 2);
    const m = g[4] + 0.01; box[0] = Math.min(box[0], g[0] - m, g[2] - m); box[1] = Math.min(box[1], g[1] - m, g[3] - m); box[2] = Math.max(box[2], g[0] + m, g[2] + m); box[3] = Math.max(box[3], g[1] + m, g[3] + m);
  });
  gl.uniform4fv(u.uSeg, S); gl.uniform2fv(u.uSegR, R); gl.uniform4f(u.uTreeBox, box[0], Math.max(-0.05, box[1]), box[2], box[3]);

  bg.prepend(cv); bg.classList.add('gl');
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; bg.classList.remove('gl'); cv.remove(); });

  // the logo catches the wisp's light and the lightning (an overlay masked by the logo itself)
  const logo = logoWrap.querySelector('img'), glow = document.createElement('div'); glow.className = 'logo-light';
  const setMask = () => { const m = `url("${logo.src}")`; glow.style.maskImage = m; glow.style.webkitMaskImage = m; };
  setMask(); logoWrap.append(glow);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  let running = false, raf = 0, t0 = performance.now(), last = t0, T = 0, scale = coarse ? 0.5 : 0.62, slow = 0, frames = 0;
  // pointer, wisp, parallax
  const ptr = { x: 0, y: 0.25, at: -1e9 }, wisp = { x: -0.3, y: 0.2, vx: 0, vy: 0 }, par = { x: 0, y: 0 };
  const onMove = (e) => { const r = cv.getBoundingClientRect(); if (!r.height) return; ptr.x = (e.clientX - r.left - r.width / 2) / r.height; ptr.y = 1 - (e.clientY - r.top) / r.height; ptr.at = T; };
  addEventListener('pointermove', onMove, { passive: true }); addEventListener('pointerdown', onMove, { passive: true });
  // lightning and eyes
  let nextBolt = 4 + Math.random() * 4, strike = null;
  const eyes = [0, 1, 2].map((i) => ({ next: 3 + i * 5 + Math.random() * 6, on: false }));
  const eyeU = new Float32Array(12), eyeO = new Float32Array(3);

  function resize() {
    const w = cv.clientWidth || innerWidth, hgt = cv.clientHeight || innerHeight, k = Math.min(scale, 1.4e6 / (w * hgt));
    const W = Math.max(160, Math.round(w * k)), H = Math.max(90, Math.round(hgt * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
    return [w, hgt];
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; T += dt * (reduced.matches ? 0.4 : 1);
    // adaptive resolution: drop it when frames are slow
    frames++; slow = slow * 0.95 + (dt > 0.024 ? 0.05 : 0);
    if (frames > 90 && slow > 0.6 && scale > 0.3) { scale *= 0.8; slow = 0; frames = 0; }
    const [w, hgt] = resize(), hw = w / hgt / 2;

    // wisp: wanders the fog; drifts after the pointer while it moves
    const follow = T - ptr.at < 4;
    const tx = follow ? ptr.x : Math.sin(T * 0.11) * hw * 0.72 + Math.sin(T * 0.37) * 0.08;
    const ty = follow ? Math.max(0.06, Math.min(0.9, ptr.y)) : 0.2 + 0.07 * Math.sin(T * 0.29) + 0.03 * Math.sin(T * 0.83);
    wisp.vx += ((tx - wisp.x) * 1.6 - wisp.vx * 1.8) * dt; wisp.vy += ((ty - wisp.y) * 1.6 - wisp.vy * 1.8) * dt;
    wisp.x += wisp.vx * dt; wisp.y += wisp.vy * dt;
    const wy = wisp.y + Math.sin(T * 2.3) * 0.006, wi = 0.75 + 0.25 * Math.sin(T * 5.1) * Math.sin(T * 3.7);
    const px = follow ? ptr.x / hw : 0; par.x += (px - par.x) * Math.min(1, dt * 2); par.y += ((follow ? ptr.y - 0.5 : 0) - par.y) * Math.min(1, dt * 2);

    // lightning: a strike is two or three pulses; thunder follows
    let flash = 0, boltI = 0;
    if (!reduced.matches) {
      if (!strike && T > nextBolt) {
        strike = { t: T, x: (Math.random() * 1.3 - 0.75) * hw, seed: Math.random() * 100, p: [0, 0.09 + Math.random() * 0.06, 0.28 + Math.random() * 0.2].map((o, i) => [o, i ? 0.4 + Math.random() * 0.6 : 1]) };
        nextBolt = T + 7 + Math.random() * 11;
        setTimeout(() => sfx('thunder', { vol: 0.35 + Math.random() * 0.3, rate: 0.55 + Math.random() * 0.2 }), 500 + Math.random() * 1200);
      }
      if (strike) {
        const a = T - strike.t;
        for (const [o, amp] of strike.p) if (a >= o) flash += amp * Math.exp(-(a - o) * 11);
        boltI = a < 0.42 ? Math.min(1, flash * 1.6) : 0;
        if (a > 1.6) strike = null;
      }
    }

    // eyes: open slowly in the fog, blink, close and are gone
    for (let i = 0; i < 3; i++) {
      const e = eyes[i];
      if (!e.on && T > e.next) {
        const side = Math.random() < 0.5 ? -1 : 1;
        Object.assign(e, { on: true, t: T, dur: 5 + Math.random() * 5, x: side * hw * (0.45 + Math.random() * 0.45), y: 0.06 + Math.random() * 0.14, z: 0.006 + Math.random() * 0.005, blink: 1.5 + Math.random() * 2 });
      }
      let a = 0, op = 1;
      if (e.on) {
        const k = T - e.t; a = Math.min(1, k / 1.2, (e.dur - k) / 0.6);
        if (k > e.dur) { e.on = false; e.next = T + 4 + Math.random() * 10; a = 0; }
        const bk = (k - e.blink) % 2.8; if (k > e.blink && bk < 0.16) op = Math.abs(bk - 0.08) / 0.08;
        op *= Math.min(1, k / 0.8);
      }
      eyeU.set([e.x || 0, e.y || 0, e.z || 0.004, Math.max(0, a) * (1 + flash * 0.5)], i * 4); eyeO[i] = op;
    }

    gl.uniform2f(u.uRes, cv.width, cv.height); gl.uniform1f(u.uT, T); gl.uniform2f(u.uPar, par.x, par.y);
    gl.uniform2f(u.uWisp, wisp.x, wy); gl.uniform1f(u.uWispI, wi); gl.uniform1f(u.uFlash, flash);
    gl.uniform4f(u.uBolt, strike ? strike.x : 0, strike ? strike.seed : 0, boltI, 0); gl.uniform4fv(u.uEye, eyeU); gl.uniform1fv(u.uEyeO, eyeO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // the logo: wisp light where the wisp is, a cold wash when lightning strikes
    const r = logo.getBoundingClientRect();
    if (r.width) {
      const lx = ((w / 2 + wisp.x * hgt) - r.left) / r.width * 100, ly = ((1 - wy) * hgt - r.top) / r.height * 100;
      glow.style.background = `radial-gradient(circle at ${lx.toFixed(1)}% ${ly.toFixed(1)}%, rgba(92,255,200,${(0.5 * wi).toFixed(3)}), rgba(92,255,200,0) ${Math.round(hgt * 0.32)}px)` +
        (flash > 0.01 ? `, rgba(200,210,255,${Math.min(0.75, flash * 0.6).toFixed(3)})` : '');
      logoWrap.style.filter = flash > 0.02 ? `brightness(${(1 + flash * 0.5).toFixed(3)})` : '';
    }
  }

  const api = {
    strike() { nextBolt = 0; },                                                  // dev: window.HB_TITLEFX.strike()
    eyes() { for (const e of eyes) if (!e.on) e.next = 0; },
    run(on) {
      if (on === running) return; running = on; cancelAnimationFrame(raf);
      if (!on) logoWrap.style.filter = '';
      if (on) { last = performance.now(); raf = requestAnimationFrame(frame); }
    },
  };
  window.HB_TITLEFX = api;
  return api;
}

// Procedural textures for the spell effects (baked once into the atlas's 'keep' pages, like gfx/fx.js's shapes).
// White / grey bodies that a tint colours; ink (black, opaque) stays dark under any tint, so a shaded shape keeps its
// outline and its shadowed side. Drawn additively only the light parts show.
// Other spellfx files add their own with defShape(name, w, h, draw): baked with the rest, or at once if the atlas is up.
const TAU = Math.PI * 2;
const PENDING = [];
let ATLAS = null, OUT = null;
const bake = (w, h, fn) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); fn(g, w, h); return ATLAS.addCanvas(c, 'keep'); };
/** Register a texture: SHAPES[name] once the atlas exists. draw(g, w, h) paints a 2D canvas. */
export function defShape(name, w, h, draw) { if (ATLAS) { if (!OUT[name]) OUT[name] = bake(w, h, draw); } else PENDING.push([name, w, h, draw]); }

// a small seeded generator, so every bake is the same picture
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const INK = 'rgba(10,8,14,0.95)';
const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

export function bakeFxShapes(atlas, S) {
  ATLAS = atlas; OUT = S;
  const mk = (name, w, h, fn) => { S[name] = bake(w, h, fn); };

  // ---- strokes: a crisp bar (bolt cores), a soft bar (halos), a tapered streak (sparks, branches, speed lines)
  mk('line', 32, 8, (g) => { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 1, 32, 6); g.fillStyle = '#fff'; g.fillRect(0, 2.5, 32, 3); });
  mk('soft', 32, 32, (g) => { const r = g.createLinearGradient(0, 0, 0, 32); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
  mk('taper', 96, 16, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 8); g.quadraticCurveTo(20, 1.5, 34, 2.5); g.lineTo(96, 8); g.lineTo(34, 13.5); g.quadraticCurveTo(20, 14.5, 0, 8); g.fill(); });
  mk('streak', 128, 16, (g) => { const r = g.createLinearGradient(0, 0, 128, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.ellipse(64, 8, 64, 2.6, 0, 0, TAU); g.fill(); g.globalAlpha = 0.35; g.beginPath(); g.ellipse(64, 8, 60, 7, 0, 0, TAU); g.fill(); });

  // ---- fire: three flame tongues (pointed tip, round belly, hot root), tip up
  const tongue = (name, bend) => mk(name, 48, 96, (g) => {
    const gr = g.createLinearGradient(0, 96, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0.35)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(24 + bend, 2); g.bezierCurveTo(30 + bend * 0.6, 26, 46, 48, 40, 72); g.bezierCurveTo(37, 90, 28, 95, 24, 95); g.bezierCurveTo(18, 95, 9, 90, 7, 72); g.bezierCurveTo(4, 50, 16 + bend * 0.5, 34, 24 + bend, 2); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.moveTo(22, 96); g.bezierCurveTo(14, 78, 20, 62, 24 + bend * 0.3, 50); g.bezierCurveTo(22, 66, 30, 80, 26, 96); g.fill();      // a darker lick inside: it reads as a flame, not a teardrop
  });
  tongue('tongue0', 0); tongue('tongue1', 9); tongue('tongue2', -8);

  // ---- smoke / cloud: four lumpy puffs, lit from the upper left and shadowed underneath (volume in a still frame)
  for (let v = 0; v < 4; v++) mk('puff' + v, 64, 64, (g) => {
    const R = rng(31 + v * 97), lumps = [];
    for (let i = 0; i < 9; i++) { const a = R() * TAU, d = R() * 15; lumps.push([32 + Math.cos(a) * d, 32 + Math.sin(a) * d * 0.9, 9 + R() * 9]); }
    for (const [x, y, r] of lumps) { const q = g.createRadialGradient(x, y, r * 0.25, x, y, r); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.75, 'rgba(255,255,255,0.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(14, 8, 46, 58); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(120,120,120,0.25)'); sh.addColorStop(1, 'rgba(40,40,40,0.6)'); g.fillStyle = sh; g.fillRect(0, 0, 64, 64);
    for (const [x, y, r] of lumps) { const q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,0.35)'); q.addColorStop(0.6, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  });

  // ---- rings: a crisp thin ring; a shock front (bright lip, thin dark-side falloff); a dome (upper half, bright rim)
  mk('ringT', 128, 128, (g) => { g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.beginPath(); g.arc(64, 64, 59.5, 0, TAU); g.stroke(); });
  mk('shock', 128, 128, (g) => { const r = g.createRadialGradient(64, 64, 34, 64, 64, 63); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.8, 'rgba(255,255,255,0.1)'); r.addColorStop(0.94, 'rgba(255,255,255,0.5)'); r.addColorStop(0.975, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  mk('dome', 128, 64, (g) => { g.beginPath(); g.rect(0, 0, 128, 64); g.clip(); const r = g.createRadialGradient(64, 64, 20, 64, 64, 63); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,0.08)'); r.addColorStop(0.93, 'rgba(255,255,255,0.4)'); r.addColorStop(0.975, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 64); });
  mk('domeF', 128, 64, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 63); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.6, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 64); });
  // a shield shell: a faint veil, a far brighter rim (fresnel), hex cells that show only toward the rim
  mk('shell', 128, 128, (g) => {
    g.save(); g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.4;
    for (let r = -1; r < 9; r++) for (let c = -1; c < 9; c++) { const x = c * 17 + (r % 2 ? 8.5 : 0), y = r * 14.7; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 9.8, y + Math.sin(a) * 9.8); } g.closePath(); g.stroke(); }
    g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(64, 64, 26, 64, 64, 62); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.6, 'rgba(0,0,0,0.12)'); m.addColorStop(1, 'rgba(0,0,0,0.9)'); g.fillStyle = m; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'source-over'; const v = g.createRadialGradient(64, 64, 20, 64, 64, 62); v.addColorStop(0, 'rgba(255,255,255,0.03)'); v.addColorStop(0.8, 'rgba(255,255,255,0.14)'); v.addColorStop(1, 'rgba(255,255,255,0.5)'); g.fillStyle = v; g.fillRect(0, 0, 128, 128); g.restore();
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 61, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(64, 64, 54, -2.5, -1.7); g.stroke();
  });

  // ---- hard matter: a glassy splinter, a faceted crystal, rock chunks, a spike, a bone
  mk('splinter', 24, 64, (g) => { g.beginPath(); g.moveTo(12, 1); g.lineTo(21, 40); g.lineTo(13, 63); g.lineTo(3, 36); g.closePath(); g.fillStyle = grey(215); g.fill(); g.fillStyle = grey(120); g.beginPath(); g.moveTo(12, 1); g.lineTo(13, 63); g.lineTo(3, 36); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(12, 2); g.lineTo(20, 39); g.stroke(); g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.moveTo(12, 1); g.lineTo(21, 40); g.lineTo(13, 63); g.lineTo(3, 36); g.closePath(); g.stroke(); });
  mk('crystal', 48, 80, (g) => {      // a hexagonal bipyramid, lit from the upper left
    const P = [[24, 2], [42, 26], [42, 54], [24, 78], [6, 54], [6, 26]], face = (pts, v) => { g.fillStyle = grey(v); g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
    face(P, 150); face([[24, 2], [6, 26], [16, 30]], 255); face([[24, 2], [16, 30], [32, 30]], 225); face([[24, 2], [32, 30], [42, 26]], 170);
    face([[6, 26], [16, 30], [16, 50], [6, 54]], 235); face([[16, 30], [32, 30], [32, 50], [16, 50]], 200); face([[32, 30], [42, 26], [42, 54], [32, 50]], 130);
    face([[6, 54], [16, 50], [24, 78]], 160); face([[16, 50], [32, 50], [24, 78]], 120); face([[32, 50], [42, 54], [24, 78]], 85);
    g.strokeStyle = INK; g.lineWidth = 1.5; g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(16, 30); g.lineTo(16, 50); g.moveTo(24, 3); g.lineTo(16, 30); g.stroke();
  });
  for (let v = 0; v < 2; v++) mk('chunk' + v, 32, 32, (g) => {
    const R = rng(11 + v * 53), n = 6 + v, pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.5, r = 9 + R() * 6; pts.push([16 + Math.cos(a) * r, 16 + Math.sin(a) * r]); }
    const path = () => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); };
    path(); g.fillStyle = grey(175); g.fill(); g.save(); path(); g.clip(); g.fillStyle = grey(70); g.beginPath(); g.moveTo(32, 6); g.lineTo(14, 20); g.lineTo(6, 32); g.lineTo(32, 32); g.fill(); g.fillStyle = grey(245); g.beginPath(); g.moveTo(0, 0); g.lineTo(20, 0); g.lineTo(9, 13); g.lineTo(0, 16); g.fill(); g.restore();
    path(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  });
  mk('spike', 40, 128, (g) => { g.beginPath(); g.moveTo(22, 1); g.lineTo(33, 60); g.lineTo(39, 127); g.lineTo(1, 127); g.lineTo(9, 70); g.closePath(); g.fillStyle = grey(190); g.fill(); g.fillStyle = grey(95); g.beginPath(); g.moveTo(22, 1); g.lineTo(33, 60); g.lineTo(39, 127); g.lineTo(24, 127); g.lineTo(21, 60); g.closePath(); g.fill(); g.fillStyle = grey(250); g.beginPath(); g.moveTo(22, 1); g.lineTo(9, 70); g.lineTo(14, 72); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); g.moveTo(1, 127); g.lineTo(9, 70); g.lineTo(22, 1); g.lineTo(33, 60); g.lineTo(39, 127); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(15, 88); g.lineTo(24, 96); g.lineTo(20, 112); g.stroke(); });
  mk('bone', 64, 20, (g) => { g.fillStyle = grey(235); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 7); g.lineTo(54, 7); g.arc(57, 5, 4, 2, 5.6); g.arc(57, 15, 4, 0.7, 4.3); g.lineTo(10, 13); g.arc(7, 15, 4, 5.1, 2.4); g.arc(7, 5, 4, 3.9, 1.1); g.closePath(); g.stroke(); g.fill(); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(10, 10.5, 44, 2.5); });

  // ---- ground marks: basalt plates and their seams; a flat lumpy splat; a frost fern; a six-spoked rime crystal
  mk('plates', 128, 40, (g) => { const R = rng(77); g.fillStyle = '#fff'; for (let i = 0; i < 11; i++) { const cx = 10 + i * 11 + R() * 6, cy = 20 + (R() - 0.5) * 12, n = 5 + (i % 2), s = 1 - Math.abs(i - 5) / 8; g.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * TAU + R() * 0.4, rx = (7 + R() * 5) * s + 3, ry = (4 + R() * 3) * s + 2; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); } g.closePath(); g.fill(); } });
  mk('seams', 128, 40, (g) => { const R = rng(77); g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { let x = 6 + i * 10.5 + R() * 4, y = 6 + R() * 6; const hot = 1 - Math.abs(i - 5.5) / 7; g.lineWidth = 0.8 + 2.6 * hot; g.globalAlpha = 0.35 + 0.65 * hot; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += (R() - 0.5) * 9; y += 6 + R() * 4; g.lineTo(x, y); } g.stroke(); if (i % 2) { g.lineWidth *= 0.6; g.beginPath(); g.moveTo(x - 4, 20); g.lineTo(x + 7 + R() * 6, 17 + R() * 8); g.stroke(); } } });
  mk('splat', 128, 32, (g) => { const R = rng(203); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(64, 18, 46, 9, 0, 0, TAU); g.fill(); for (let i = 0; i < 14; i++) { const a = R() * TAU, d = 0.7 + R() * 0.5; g.beginPath(); g.ellipse(64 + Math.cos(a) * 46 * d, 18 + Math.sin(a) * 9 * d, 4 + R() * 9, 2 + R() * 3.5, 0, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-atop'; const sh = g.createLinearGradient(0, 4, 0, 32); sh.addColorStop(0, 'rgba(255,255,255,0.0)'); sh.addColorStop(1, 'rgba(0,0,0,0.4)'); g.fillStyle = sh; g.fillRect(0, 0, 128, 32); });
  mk('fern', 128, 64, (g) => {      // a feathered dendrite growing right: a tapering spine with barbs that shorten toward the tip
    g.lineCap = 'round'; const spine = (t) => [4 + t * 118, 34 - Math.sin(t * 2.2) * 14 - t * 6];
    for (const [c, w] of [['rgba(10,16,30,0.5)', 2], ['#fff', 0]]) { for (let i = 0; i < 26; i++) { const t = i / 26, [x, y] = spine(t), [x2, y2] = spine(t + 1 / 26); g.strokeStyle = c; g.lineWidth = 3.2 * (1 - t) + 1 + w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (i > 1 && i % 2 === 0) { const L = 18 * (1 - t) + 3; for (const sgn of [-1, 1]) { g.lineWidth = 1.6 * (1 - t) + 0.7 + w * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L * 0.75, y + sgn * L); g.stroke(); if (L > 10) { g.lineWidth = 0.9 + w * 0.5; g.beginPath(); g.moveTo(x + L * 0.4, y + sgn * L * 0.55); g.lineTo(x + L * 0.95, y + sgn * L * 0.5); g.stroke(); } } } } }
  });
  mk('rime', 32, 32, (g) => { g.translate(16, 16); g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let k = 0; k < 6; k++) { g.rotate(TAU / 6); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -14); g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -7); g.lineTo(4, -11); g.moveTo(0, -7); g.lineTo(-4, -11); g.moveTo(0, -11); g.lineTo(2.5, -13.5); g.moveTo(0, -11); g.lineTo(-2.5, -13.5); g.stroke(); } });
  mk('bubble', 24, 24, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(12, 12, 9, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8.5, 8, 2.6, 1.6, -0.7, 0, TAU); g.fill(); });
  mk('drop', 24, 40, (g) => { g.beginPath(); g.moveTo(12, 1); g.bezierCurveTo(14, 14, 23, 20, 23, 28); g.arc(12, 28, 11, 0, Math.PI); g.bezierCurveTo(1, 20, 10, 14, 12, 1); g.fillStyle = grey(225); g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(17, 33, 12, 0, TAU); g.fill(); g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8, 25, 2.4, 4, 0.4, 0, TAU); g.fill(); });

  // ---- sweeps: a melee smear seen side-on (thick hot leading edge at the head end, a soft tail), opening right;
  //      the same as a flat ring smear for spins
  mk('sweep', 256, 256, (g) => {
    const cx = 96, cy = 128, R = 118, a0 = -1.5, a1 = 1.25;
    for (let i = 0; i < 70; i++) { const t = i / 69, a = a0 + (a1 - a0) * t, k = t * t; g.strokeStyle = `rgba(255,255,255,${0.02 + 0.42 * k})`; g.lineWidth = 6 + 48 * k * (1 - 0.5 * t * t * t); g.lineCap = 'butt'; g.beginPath(); g.arc(cx, cy, R - g.lineWidth / 2, a, a + (a1 - a0) / 60); g.stroke(); }
    for (let i = 0; i < 70; i++) { const t = i / 69, a = a0 + (a1 - a0) * t; g.strokeStyle = `rgba(255,255,255,${Math.min(1, 0.1 + 1.3 * t * t)})`; g.lineWidth = 1 + 6 * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.6); g.beginPath(); g.arc(cx, cy, R, a, a + (a1 - a0) / 60); g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; const m = g.createRadialGradient(cx - 30, cy, 30, cx - 30, cy, 104); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.75, 'rgba(0,0,0,0.9)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, 256, 256);
  });
  mk('jaw', 96, 48, (g) => { g.fillStyle = grey(240); g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(2, 2); for (let i = 0; i < 6; i++) { g.lineTo(9 + i * 15.5, 40 - Math.abs(i - 2.5) * 5); g.lineTo(17 + i * 15.5, 4); } g.lineTo(94, 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 96, 5); });

  // ---- arcane: eight stroke runes, a glyph circle (rings, a pentagram, ticks), five curse sigils
  const RUNES = [[[8, 28, 8, 4], [8, 4, 22, 14], [8, 16, 20, 26]], [[16, 4, 16, 28], [6, 10, 26, 10], [10, 22, 22, 22]], [[6, 26, 16, 4], [16, 4, 26, 26], [10, 18, 22, 18]], [[8, 4, 24, 4], [24, 4, 8, 28], [8, 28, 24, 28]], [[16, 4, 16, 28], [16, 12, 26, 4], [16, 20, 6, 28]], [[6, 6, 26, 16], [26, 16, 6, 26], [6, 6, 6, 26]], [[16, 4, 6, 14], [6, 14, 16, 24], [16, 24, 26, 14], [26, 14, 16, 4]], [[8, 4, 8, 28], [24, 4, 24, 28], [8, 16, 24, 10]]];
  RUNES.forEach((r, i) => mk('rune' + i, 32, 32, (g) => { g.lineCap = 'round'; for (const [c, w] of [['rgba(8,6,20,0.7)', 6], ['rgba(255,255,255,0.55)', 4], ['#fff', 1.8]]) { g.strokeStyle = c; g.lineWidth = w; for (const [x0, y0, x1, y1] of r) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } } }));
  mk('glyph', 256, 256, (g) => {
    g.translate(128, 128); g.lineCap = 'round';
    for (const [c, w] of [['rgba(8,6,20,0.55)', 3], ['#fff', 0]]) {
      g.strokeStyle = c; g.lineWidth = 3 + w; g.beginPath(); g.arc(0, 0, 120, 0, TAU); g.stroke(); g.lineWidth = 1.6 + w; g.beginPath(); g.arc(0, 0, 100, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.stroke();
      g.lineWidth = 2.4 + w; g.beginPath(); for (let i = 0; i <= 5; i++) { const a = i * (TAU * 2 / 5) - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 98, Math.sin(a) * 98); } g.stroke();
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; g.lineWidth = (i % 5 ? 1.4 : 3) + w; g.beginPath(); g.moveTo(Math.cos(a) * 103, Math.sin(a) * 103); g.lineTo(Math.cos(a) * (i % 5 ? 112 : 118), Math.sin(a) * (i % 5 ? 112 : 118)); g.stroke(); }
    }
  });
  const sig = (name, fn) => mk(name, 64, 64, (g) => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, w] of [['rgba(8,6,20,0.75)', 4], ['#fff', 0]]) { g.strokeStyle = c; g.fillStyle = c; fn(g, w); } });
  sig('sgAmp', (g, w) => { g.lineWidth = 3.5 + w; for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + TAU / 8, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(32 + c * 28, 32 + s * 28); g.lineTo(32 + c * 10, 32 + s * 10); g.moveTo(32 + c * 10 + s * 7 + c * 7, 32 + s * 10 - c * 7 + s * 7); g.lineTo(32 + c * 10, 32 + s * 10); g.lineTo(32 + c * 10 - s * 7 + c * 7, 32 + s * 10 + c * 7 + s * 7); g.stroke(); } });
  sig('sgWeak', (g, w) => { g.lineWidth = 4 + w; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(14, 12 + k * 15); g.lineTo(32, 26 + k * 15); g.lineTo(50, 12 + k * 15); g.stroke(); } });
  sig('sgEye', (g, w) => { g.lineWidth = 3.5 + w; g.beginPath(); g.moveTo(6, 32); g.quadraticCurveTo(32, 6, 58, 32); g.quadraticCurveTo(32, 58, 6, 32); g.stroke(); g.beginPath(); g.arc(32, 32, 9, 0, TAU); g.stroke(); g.beginPath(); g.arc(32, 32, 3, 0, TAU); g.fill(); });
  sig('sgDrop', (g, w) => { g.lineWidth = 3.5 + w; g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(34, 22, 52, 30, 50, 42); g.arc(32, 42, 18, 0, Math.PI); g.bezierCurveTo(12, 30, 30, 22, 32, 6); g.stroke(); g.beginPath(); g.moveTo(24, 44); g.quadraticCurveTo(26, 52, 34, 52); g.stroke(); });
  sig('sgDoom', (g, w) => { g.lineWidth = 3 + w; g.beginPath(); g.arc(32, 26, 18, 0.6, Math.PI - 0.6, true); g.lineTo(22, 52); g.lineTo(42, 52); g.closePath(); g.stroke(); g.beginPath(); g.arc(24, 26, 5, 0, TAU); g.fill(); g.beginPath(); g.arc(40, 26, 5, 0, TAU); g.fill(); g.beginPath(); g.moveTo(28, 44); g.lineTo(28, 52); g.moveTo(36, 44); g.lineTo(36, 52); g.moveTo(32, 34); g.lineTo(32, 39); g.stroke(); });
  mk('moon', 48, 48, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(24, 24, 21, 0, TAU); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(33, 19, 18, 0, TAU); g.fill(); });
  mk('wing', 128, 128, (g) => {      // a wing opening to the right: three rows of feathers fanned from the shoulder (lower left)
    g.translate(10, 104); g.strokeStyle = 'rgba(10,8,14,0.55)'; g.lineWidth = 1.2;
    for (const [n, len, v] of [[9, 104, 200], [8, 74, 232], [7, 46, 255]]) for (let i = 0; i < n; i++) { const a = -1.5 + i / (n - 1) * 1.35, L = len * (0.72 + 0.28 * Math.sin(i / (n - 1) * Math.PI)); g.save(); g.rotate(a); g.fillStyle = grey(v); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -11, L, 0); g.quadraticCurveTo(L * 0.5, 9, 0, 0); g.fill(); g.stroke(); g.restore(); }
  });

  // ---- missiles: a fletched arrow, a bone spear, an ice spear, a rocket (pointing right, painted in their own colours)
  mk('arrowF', 96, 16, (g) => { g.fillStyle = '#7a5a34'; g.fillRect(8, 7, 72, 2.4); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(8, 8.6, 72, 0.8); g.fillStyle = '#e9edf2'; g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.moveTo(96, 8); g.lineTo(78, 2.5); g.lineTo(82, 8); g.lineTo(78, 13.5); g.closePath(); g.fill(); g.stroke(); for (const [c, s] of [['#d8d2c4', -1], ['#b9b09c', 1]]) { g.fillStyle = c; g.beginPath(); g.moveTo(2, 8 + s * 0.5); g.lineTo(6, 8 + s * 7); g.lineTo(20, 8 + s * 6); g.lineTo(24, 8 + s * 0.5); g.closePath(); g.fill(); g.stroke(); } });
  mk('spearB', 128, 24, (g) => { g.fillStyle = '#e6dfca'; g.strokeStyle = INK; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(126, 12); g.lineTo(96, 4); g.lineTo(88, 9); g.lineTo(60, 8); g.lineTo(56, 5); g.lineTo(50, 9); g.lineTo(22, 9); g.lineTo(14, 4); g.lineTo(6, 6); g.lineTo(9, 12); g.lineTo(6, 18); g.lineTo(14, 20); g.lineTo(22, 15); g.lineTo(50, 15); g.lineTo(56, 19); g.lineTo(60, 16); g.lineTo(88, 15); g.lineTo(96, 20); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(60,40,20,0.3)'; g.beginPath(); g.moveTo(126, 12); g.lineTo(96, 20); g.lineTo(88, 15); g.lineTo(22, 15); g.lineTo(22, 12.5); g.closePath(); g.fill(); });
  mk('spearI', 128, 24, (g) => { const P = [[126, 12], [92, 3], [30, 6], [4, 12], [30, 18], [92, 21]]; g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = grey(190); g.fill(); g.fillStyle = grey(255); g.beginPath(); g.moveTo(126, 12); g.lineTo(92, 3); g.lineTo(30, 6); g.lineTo(60, 11); g.closePath(); g.fill(); g.fillStyle = grey(110); g.beginPath(); g.moveTo(126, 12); g.lineTo(92, 21); g.lineTo(30, 18); g.lineTo(60, 13); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke(); });
  mk('rocketM', 64, 24, (g) => { g.strokeStyle = INK; g.lineWidth = 1.6; g.fillStyle = '#8b939c'; g.beginPath(); g.moveTo(8, 6); g.lineTo(46, 6); g.quadraticCurveTo(60, 8, 63, 12); g.quadraticCurveTo(60, 16, 46, 18); g.lineTo(8, 18); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(46, 6); g.quadraticCurveTo(60, 8, 63, 12); g.quadraticCurveTo(60, 16, 46, 18); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#4a4f57'; g.beginPath(); g.moveTo(2, 1); g.lineTo(16, 6); g.lineTo(8, 6); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(2, 23); g.lineTo(16, 18); g.lineTo(8, 18); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(10, 8, 34, 2); });

  // ---- weather: a cumulus (flat belly, domed sky-lit top, shadowed underside); a horned wyrm's head in profile
  mk('cloud', 192, 96, (g) => {
    const R = rng(5), B = []; for (let i = 0; i < 13; i++) { const u = i / 12, x = 22 + u * 148, top = 56 - Math.sin(u * Math.PI) * 34 * (0.7 + R() * 0.5); B.push([x, top + 10, 16 + R() * 12 + Math.sin(u * Math.PI) * 6]); }
    g.fillStyle = '#fff'; for (const [x, y, r] of B) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } g.fillRect(14, 50, 164, 22); for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(26 + i * 23, 72, 17, 8, 0, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-atop'; const sh = g.createLinearGradient(0, 22, 0, 82); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, 'rgba(90,90,100,0.45)'); sh.addColorStop(1, 'rgba(20,20,28,0.82)'); g.fillStyle = sh; g.fillRect(0, 0, 192, 96);
    for (const [x, y, r] of B) { const q = g.createRadialGradient(x - r * 0.3, y - r * 0.45, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(0.7, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  });
  mk('wyrm', 128, 96, (g) => {      // facing right, jaws open
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 2.4; g.fillStyle = grey(225);
    g.beginPath(); g.moveTo(6, 40); g.quadraticCurveTo(30, 16, 62, 22); g.lineTo(96, 28); g.lineTo(124, 40); g.lineTo(100, 46); g.lineTo(70, 44); g.lineTo(58, 52); g.lineTo(80, 60); g.lineTo(112, 66); g.lineTo(92, 78); g.quadraticCurveTo(50, 86, 10, 70); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = grey(120); g.beginPath(); g.moveTo(10, 70); g.quadraticCurveTo(50, 86, 92, 78); g.lineTo(112, 66); g.lineTo(80, 68); g.quadraticCurveTo(44, 72, 8, 58); g.closePath(); g.fill();
    g.fillStyle = grey(250); g.beginPath(); g.moveTo(40, 22); g.quadraticCurveTo(22, 2, 2, 6); g.quadraticCurveTo(22, 12, 28, 30); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(54, 22); g.quadraticCurveTo(46, 4, 30, 2); g.quadraticCurveTo(42, 12, 42, 26); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; for (const [x, y, d] of [[104, 46, 9], [92, 46, 8], [80, 45, 7], [100, 64, -8], [88, 62, -7]]) { g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x, y + d); g.lineTo(x + 4, y); g.closePath(); g.fill(); g.stroke(); }
    g.fillStyle = INK; g.beginPath(); g.ellipse(74, 32, 6, 4, 0.2, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(75, 31, 1.8, 0, TAU); g.fill();
  });
  // a hostile chevron (telegraph ticks) and a hazard edge tooth
  mk('chev', 32, 32, (g) => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, w] of [[INK, 7], ['#fff', 3.4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(8, 8); g.lineTo(16, 20); g.lineTo(24, 8); g.stroke(); } });

  for (const [name, w, h, fn] of PENDING) if (!S[name]) S[name] = bake(w, h, fn);
  PENDING.length = 0;
}

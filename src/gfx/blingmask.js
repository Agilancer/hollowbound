// What the gear effects (gfx/bling.js, the bling branch of the sprite shader) know about a composed hero: for each worn
// piece a signed distance field in hero pixels (+ inside, - outside), the picture's own brightness, and the spots on the
// art where stones sit and sparkles play. Built once per look, from the same pieces composeHero draws.
export const PAD = 24, MW = 128 + PAD * 2, MH = 192 + PAD * 2;      // one panel; the mask is two panels side by side
export const CH = { weapon: 0, offhand: 1, head: 2, body: 3, hands: 4, feet: 5 };
export const DIST_K = 5;                                            // field steps per pixel (the shader's too)

const INF = 1e9, N = Math.max(MW, MH), f = new Float32Array(N), dd = new Float32Array(N), vv = new Int16Array(N), zz = new Float32Array(N + 1);
function edt1(g, o, st, n) {
  for (let i = 0; i < n; i++) f[i] = g[o + i * st];
  let k = 0; vv[0] = 0; zz[0] = -INF; zz[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[vv[k]] + vv[k] * vv[k])) / (2 * q - 2 * vv[k]);
    while (s <= zz[k]) { k--; s = ((f[q] + q * q) - (f[vv[k]] + vv[k] * vv[k])) / (2 * q - 2 * vv[k]); }
    k++; vv[k] = q; zz[k] = s; zz[k + 1] = INF;
  }
  k = 0; for (let q = 0; q < n; q++) { while (zz[k + 1] < q) k++; dd[q] = (q - vv[k]) * (q - vv[k]) + f[vv[k]]; }
  for (let i = 0; i < n; i++) g[o + i * st] = dd[i];
}
function edt(g) { for (let x = 0; x < MW; x++) edt1(g, x, MW, MH); for (let y = 0; y < MH; y++) edt1(g, y * MW, 1, MW); return g; }

/**
 * label: Uint8Array(128*192), 0 = nothing, 1 + CH of the piece on top at that pixel (body skin: 255).
 * skin pixels belong to nobody; fists = { R, L } in art pixels; rgba = the finished picture at one pixel per unit.
 */
export function buildMask(label, rgba, fists, feetY) {
  const W = 128, H = 192, sets = [[], [], [], [], [], []], data = new Uint8Array(MW * 2 * MH * 4), boxes = [];
  const lum = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = Math.min(255, rgba[i * 4] * 0.35 + rgba[i * 4 + 1] * 0.5 + rgba[i * 4 + 2] * 0.15);
  const near = (p, x, y, r) => p && (x - p[0]) ** 2 + (y - p[1]) ** 2 <= r * r;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const L = label[y * W + x]; if (!L) continue; const o = (y + PAD) * MW + x + PAD, body = L === 255 || L === CH.body + 1;
    if (body && (near(fists.R, x, y, 6.5) || near(fists.L, x, y, 6.5))) sets[CH.hands].push(o);
    if (body && y >= feetY - 13) sets[CH.feet].push(o);
    if (L !== 255) sets[L - 1].push(o);
  }
  const inG = new Float32Array(MW * MH), outG = new Float32Array(MW * MH);
  for (let c = 0; c < 6; c++) {
    const S = sets[c]; boxes.push(null); if (S.length < 4) continue;
    outG.fill(INF); inG.fill(0); let x0 = MW, y0 = MH, x1 = 0, y1 = 0;
    for (const o of S) { outG[o] = 0; inG[o] = INF; const x = o % MW, y = (o / MW) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    edt(outG); edt(inG); boxes[c] = [x0, y0, x1 + 1, y1 + 1];
    const px = c >= 4 ? MW : 0, k = c & 3;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const o = y * MW + x, v = inG[o] > 0 ? Math.sqrt(inG[o]) - 0.5 : 0.5 - Math.sqrt(outG[o]); data[(y * MW * 2 + x + px) * 4 + k] = Math.max(0, Math.min(255, Math.round(128 + v * DIST_K))); }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = ((y + PAD) * MW * 2 + x + PAD + MW) * 4; data[o + 2] = lum[y * W + x]; data[o + 3] = label[y * W + x] ? 255 : 0; }
  return { data, boxes, lum, sets };
}
/** n spots spread over a piece, on its brightest pixels (the trim, the studs, the polished edges). */
export function brightSpots(mask, ch, n, ok) {
  const W = 128, c = [];
  for (const o of mask.sets[ch]) { const x = o % MW - PAD, y = ((o / MW) | 0) - PAD; if (!ok || ok(x, y)) c.push([x, y, mask.lum[y * W + x]]); }
  if (!c.length) return [];
  c.sort((a, b) => b[2] - a[2] || a[0] - b[0]); const top = c.slice(0, Math.max(n, Math.ceil(c.length * 0.12))), out = [top[0]];
  while (out.length < n && out.length < top.length) { let best = null, bd = -1; for (const p of top) { let m = INF; for (const q of out) m = Math.min(m, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2); m *= 0.4 + p[2] / 255; if (m > bd) { bd = m; best = p; } } if (!best || bd <= 0) break; out.push(best); }
  return out.map(p => [p[0] + 0.5, p[1] + 0.5]);
}

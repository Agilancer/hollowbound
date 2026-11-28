// The title screen's living backdrop, drawn on a 2D canvas behind the logo: a moonlit sky with
// drifting cloud banks, three parallax ridges of the Hollow (spires, a broken keep, the graveyard,
// dead trees), banks of fog, rising embers, falling ash, a few pale wisps, and now and then a
// stroke of lightning that lights the sky and the logo (it sets .flash on the title root).
//
//   startTitleFx(canvas, root) -> { stop(), resume(), burst() }
// It only runs while the title is on screen; the game's own renderer is idle under it.

const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const lerp = (a, b, t) => a + (b - a) * t;

// --------------------------------------------------------------- silhouettes (built once per size)
function ridge(w, h, base, rough, s) {
  seed = s; const pts = []; let y = base;
  for (let x = -40; x <= w + 40; x += 24) { y = lerp(y, base + (rnd() - 0.5) * rough, 0.35); pts.push([x, y]); }
  return pts;
}
function spire(g, x, y, wd, ht) {        // a gothic tower: shaft, buttress steps, pointed roof, a slit window
  g.rect(x - wd / 2, y - ht, wd, ht);
  g.moveTo(x - wd / 2 - wd * 0.18, y - ht); g.lineTo(x, y - ht - wd * 2.3); g.lineTo(x + wd / 2 + wd * 0.18, y - ht); g.closePath();
  g.rect(x - wd * 0.75, y - ht * 0.42, wd * 1.5, ht * 0.42);
}
function deadTree(g, x, y, s, r) {
  const branch = (bx, by, ang, len, wdt, d) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    g.moveTo(bx - wdt, by); g.lineTo(ex - wdt * 0.3, ey); g.lineTo(ex + wdt * 0.3, ey); g.lineTo(bx + wdt, by); g.closePath();
    if (d > 0) { const n = 2 + (r() < 0.4 ? 1 : 0); for (let i = 0; i < n; i++) branch(ex, ey, ang + (r() - 0.5) * 1.5, len * (0.55 + r() * 0.2), wdt * 0.6, d - 1); }
  };
  branch(x, y, -Math.PI / 2 + (r() - 0.5) * 0.3, 46 * s, 5 * s, 4);
}
function buildLayers(w, h) {
  const layers = [];
  const mk = () => { const c = document.createElement('canvas'); c.width = w + 160; c.height = h; return c; };
  // far: a long ridge with the cathedral and the keep, cold and pale in the moon haze
  {
    const c = mk(), g = c.getContext('2d'), base = h * 0.7;
    const pts = ridge(c.width, h, base, h * 0.08, 11);
    g.fillStyle = '#1a1726'; g.beginPath(); g.moveTo(0, h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(c.width, h); g.fill();
    g.beginPath(); seed = 23;
    const kx = c.width * 0.18, ky = base - 10;        // the broken keep
    g.rect(kx - 60, ky - 120, 120, 130); g.rect(kx - 80, ky - 70, 30, 80); g.rect(kx + 50, ky - 90, 34, 100);
    for (let i = 0; i < 6; i++) g.rect(kx - 60 + i * 21, ky - 132, 12, 14);
    g.moveTo(kx + 60, ky - 120); g.lineTo(kx + 40, ky - 150); g.lineTo(kx + 20, ky - 128); g.lineTo(kx, ky - 140); g.lineTo(kx - 10, ky - 120);
    const cx = c.width * 0.74, cy = base - 4;          // the cathedral of the graveyard
    g.rect(cx - 120, cy - 70, 240, 80); spire(g, cx, cy - 60, 34, 150); spire(g, cx - 92, cy - 50, 22, 80); spire(g, cx + 92, cy - 50, 22, 80);
    g.moveTo(cx - 120, cy - 70); g.lineTo(cx, cy - 118); g.lineTo(cx + 120, cy - 70);
    g.fill();
    // a few lit windows, very faint
    g.fillStyle = 'rgba(255,170,80,.35)'; g.fillRect(cx - 3, cy - 150, 6, 14); g.fillRect(kx - 30, ky - 90, 5, 9); g.fillRect(kx + 14, ky - 60, 5, 9);
    layers.push({ c, depth: 0.012, drift: 2 });
  }
  // middle: the Hollow's roofs and chimneys, a bell tower, a gallows on the hill
  {
    const c = mk(), g = c.getContext('2d'), base = h * 0.8;
    const pts = ridge(c.width, h, base, h * 0.05, 31);
    g.fillStyle = '#100d16'; g.beginPath(); g.moveTo(0, h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(c.width, h); g.fill();
    seed = 41; g.beginPath();
    let x = 30;
    while (x < c.width - 30) {
      const wd = 46 + rnd() * 60, ht = 26 + rnd() * 34, y = base + 6;
      if (rnd() < 0.82) {
        g.rect(x, y - ht, wd, ht + 30); g.moveTo(x - 6, y - ht); g.lineTo(x + wd / 2, y - ht - wd * 0.55); g.lineTo(x + wd + 6, y - ht);
        if (rnd() < 0.6) g.rect(x + wd * (0.2 + rnd() * 0.5), y - ht - wd * 0.5, 8, wd * 0.4);
      }
      x += wd + 4 + rnd() * 70;
    }
    const bx = c.width * 0.42; spire(g, bx, base + 4, 30, 110);
    const gx = c.width * 0.9, gy = base - 8; g.rect(gx - 30, gy - 70, 5, 72); g.rect(gx - 30, gy - 72, 46, 5); g.rect(gx + 12, gy - 72, 2, 22);
    g.fill();
    g.fillStyle = 'rgba(255,160,70,.5)'; seed = 43;
    for (let i = 0; i < 14; i++) { const wx = 30 + rnd() * (c.width - 60); g.fillRect(wx, base - 8 - rnd() * 16, 4, 6); }
    layers.push({ c, depth: 0.03, drift: 5 });
  }
  // near: the graveyard edge, crosses, headstones, a dead tree, a lych-gate
  {
    const c = mk(), g = c.getContext('2d'), base = h * 0.9;
    const pts = ridge(c.width, h, base, h * 0.04, 53);
    g.fillStyle = '#07060a'; g.beginPath(); g.moveTo(0, h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(c.width, h); g.fill();
    g.beginPath(); seed = 61;
    const yAt = (x) => { const i = Math.max(0, Math.min(pts.length - 1, Math.round((x + 40) / 24))); return pts[i][1]; };
    for (let i = 0; i < 26; i++) {
      const x = rnd() * c.width, y = yAt(x) + 4, k = rnd();
      if (k < 0.35) { g.rect(x - 2, y - 34, 4, 36); g.rect(x - 11, y - 26, 22, 4); }                       // cross
      else if (k < 0.8) { const ww = 12 + rnd() * 10, hh = 16 + rnd() * 16; g.moveTo(x - ww / 2, y + 2); g.lineTo(x - ww / 2, y - hh); g.arc(x, y - hh, ww / 2, Math.PI, 0); g.lineTo(x + ww / 2, y + 2); g.closePath(); }
      else { g.rect(x - 8, y - 22, 16, 24); g.moveTo(x - 12, y - 22); g.lineTo(x, y - 36); g.lineTo(x + 12, y - 22); }  // a little mausoleum
    }
    const r = () => rnd();
    deadTree(g, c.width * 0.07, yAt(c.width * 0.07) + 4, 2.1, r); deadTree(g, c.width * 0.95, yAt(c.width * 0.95) + 4, 1.8, r); deadTree(g, c.width * 0.6, yAt(c.width * 0.6) + 4, 1.1, r);
    g.fill();
    layers.push({ c, depth: 0.06, drift: 9 });
  }
  return layers;
}

// --------------------------------------------------------------- lightning
function bolt(x0, y0, x1, y1, rough, out, depth) {
  if (depth <= 0) { out.push([x0, y0, x1, y1]); return; }
  const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * rough, my = (y0 + y1) / 2 + (Math.random() - 0.5) * rough * 0.4;
  bolt(x0, y0, mx, my, rough / 2, out, depth - 1); bolt(mx, my, x1, y1, rough / 2, out, depth - 1);
  if (depth > 2 && Math.random() < 0.28) { const ang = Math.atan2(y1 - y0, x1 - x0) + (Math.random() - 0.5) * 1.4, len = Math.hypot(x1 - x0, y1 - y0) * 0.5; bolt(mx, my, mx + Math.cos(ang) * len, my + Math.sin(ang) * len, rough / 2, out, depth - 2); }
}

export function startTitleFx(canvas, root) {
  const g = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, layers = [], raf = 0, last = 0, t = 0, running = false;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const embers = [], ash = [], wisps = [], clouds = [];
  let flash = 0, nextBolt = 3.5 + Math.random() * 3, boltSegs = null, boltT = 0, boltX = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    layers = buildLayers(W, H);
    clouds.length = 0; seed = 97;
    for (let i = 0; i < 9; i++) clouds.push({ x: rnd() * W * 1.4 - W * 0.2, y: H * (0.06 + rnd() * 0.42), w: W * (0.25 + rnd() * 0.35), h: H * (0.04 + rnd() * 0.06), v: 4 + rnd() * 8, a: 0.25 + rnd() * 0.35 });
  }
  const spawnEmber = (burst) => embers.push({ x: burst ? W * (0.3 + Math.random() * 0.4) : Math.random() * W, y: burst ? H * (0.42 + Math.random() * 0.12) : H + 10, vx: (Math.random() - 0.5) * (burst ? 160 : 24), vy: -(burst ? 60 + Math.random() * 160 : 26 + Math.random() * 50), s: 0.6 + Math.random() * 1.6, life: 0, max: burst ? 2 + Math.random() * 2.5 : 8 + Math.random() * 9, ph: Math.random() * TAU });
  size();
  for (let i = 0; i < 70; i++) { spawnEmber(false); embers[i].y = Math.random() * innerHeight; embers[i].life = Math.random() * 6; }
  for (let i = 0; i < 50; i++) ash.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, s: 0.6 + Math.random() * 1.6, v: 8 + Math.random() * 20, ph: Math.random() * TAU });
  for (let i = 0; i < 5; i++) wisps.push({ x: Math.random(), y: 0.55 + Math.random() * 0.3, ph: Math.random() * TAU, v: 0.005 + Math.random() * 0.008, trail: [] });

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    mouse.x = lerp(mouse.x, mouse.tx, Math.min(1, dt * 3)); mouse.y = lerp(mouse.y, mouse.ty, Math.min(1, dt * 3));
    root.style.setProperty('--px', mouse.x.toFixed(4)); root.style.setProperty('--py', mouse.y.toFixed(4));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#07060d'); sky.addColorStop(0.45, '#151222'); sky.addColorStop(0.72, '#2a1420'); sky.addColorStop(1, '#3c1408');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // stars
    seed = 5; g.fillStyle = '#d8d4f0';
    for (let i = 0; i < 90; i++) { const x = rnd() * W, y = rnd() * H * 0.55, tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.5 + rnd() * 1.5) + i)); g.globalAlpha = tw * 0.55 * (1 - y / (H * 0.6)); g.fillRect(x - mouse.x * 4, y, 1.3, 1.3); }
    g.globalAlpha = 1;
    // moon and its halo, up and to the right of the logo
    const wide = W / H > 1.9, mx = W * (wide ? 0.91 : 0.79) - mouse.x * 8, my = H * (wide ? 0.13 : 0.17) - mouse.y * 5, mr = Math.min(W, H) * (wide ? 0.075 : 0.085);      // clear of the logo on a wide, short phone
    let hg = g.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 5);
    hg.addColorStop(0, 'rgba(210,200,235,.26)'); hg.addColorStop(0.35, 'rgba(130,110,160,.10)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.clip();
    hg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr * 1.05);
    hg.addColorStop(0, '#f4efe2'); hg.addColorStop(0.65, '#d9d0bd'); hg.addColorStop(1, '#9d937f');
    g.fillStyle = hg; g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    seed = 71;                                              // soft grey maria
    for (let i = 0; i < 9; i++) { const a = rnd() * TAU, d = rnd() * mr * 0.75, cr = mr * (0.12 + rnd() * 0.28), cx = mx + Math.cos(a) * d, cy = my + Math.sin(a) * d; const mg = g.createRadialGradient(cx, cy, 0, cx, cy, cr); mg.addColorStop(0, 'rgba(120,112,118,.30)'); mg.addColorStop(1, 'rgba(120,112,118,0)'); g.fillStyle = mg; g.fillRect(cx - cr, cy - cr, cr * 2, cr * 2); }
    const sh = g.createRadialGradient(mx - mr * 0.35, my - mr * 0.35, mr * 0.5, mx, my, mr * 1.1); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(40,30,60,.35)'); g.fillStyle = sh; g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    g.restore();
    // cloud banks crossing the moon
    for (const c of clouds) {
      c.x += c.v * dt; if (c.x - c.w > W) c.x = -c.w * 1.2;
      const cx = c.x - mouse.x * 10, lit = Math.max(0, 1 - Math.hypot(cx - mx, c.y - my) / (mr * 5));
      const cg = g.createRadialGradient(cx, c.y, 0, cx, c.y, c.w / 2);
      const r = Math.round(lerp(26, 120, lit) + flash * 120), gg = Math.round(lerp(20, 108, lit) + flash * 120), b = Math.round(lerp(34, 140, lit) + flash * 140);
      cg.addColorStop(0, `rgba(${r},${gg},${b},${c.a})`); cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(cx, c.y); g.scale(1, c.h / (c.w / 2)); g.translate(-cx, -c.y); g.fillStyle = cg; g.beginPath(); g.arc(cx, c.y, c.w / 2, 0, TAU); g.fill(); g.restore();
    }
    // lightning: a bolt in the far sky, a white flash over everything
    if (!reduce) { nextBolt -= dt; if (nextBolt <= 0) { nextBolt = 7 + Math.random() * 9; boltX = W * (Math.random() < 0.5 ? 0.08 + Math.random() * 0.25 : 0.67 + Math.random() * 0.25); boltSegs = []; bolt(boltX, -10, boltX + (Math.random() - 0.5) * W * 0.15, H * (0.5 + Math.random() * 0.15), W * 0.12, boltSegs, 6); boltT = 0; flash = 1; root.classList.remove('flash'); void root.offsetWidth; root.classList.add('flash'); } }
    if (boltSegs) {
      boltT += dt; const a = boltT < 0.08 ? 1 : boltT < 0.16 ? 0.25 : boltT < 0.24 ? 0.9 : Math.max(0, 1 - (boltT - 0.24) * 4);
      if (a <= 0) boltSegs = null; else {
        g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (const [lw, col] of [[7, 'rgba(140,120,255,.18)'], [3, 'rgba(200,190,255,.55)'], [1.2, 'rgba(255,255,255,.95)']]) { g.lineWidth = lw; g.strokeStyle = col; g.globalAlpha = a; g.beginPath(); for (const s of boltSegs) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); } g.stroke(); }
        g.restore();
      }
    }
    flash = Math.max(0, flash - dt * 2.6);
    // ridges, with fog between them
    layers.forEach((L, i) => {
      const ox = -80 - mouse.x * W * L.depth + Math.sin(t * 0.05 + i) * L.drift, oy = -mouse.y * H * L.depth * 0.4;
      g.drawImage(L.c, ox, oy, L.c.width, L.c.height);
      if (flash > 0.02 && i < 2) { g.save(); g.globalAlpha = flash * (i ? 0.12 : 0.22); g.globalCompositeOperation = 'lighter'; g.drawImage(L.c, ox, oy - 1); g.restore(); }
      const fy = H * (0.72 + i * 0.09), fg = g.createLinearGradient(0, fy - H * 0.12, 0, fy + H * 0.08);
      fg.addColorStop(0, 'rgba(70,52,72,0)'); fg.addColorStop(0.6, `rgba(${80 - i * 18},${58 - i * 12},${70 - i * 16},${0.22 + i * 0.05})`); fg.addColorStop(1, 'rgba(40,20,24,0)');
      g.fillStyle = fg; g.fillRect(0, fy - H * 0.12, W, H * 0.2);
    });
    // the ember glow of the world below
    const eg = g.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 0.75);
    eg.addColorStop(0, 'rgba(255,110,30,.42)'); eg.addColorStop(0.5, 'rgba(160,40,10,.16)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = eg; g.fillRect(0, 0, W, H);
    // wisps: pale souls drifting over the graves
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const w of wisps) {
      w.ph += dt; w.x += w.v * dt; if (w.x > 1.1) { w.x = -0.1; w.trail.length = 0; }
      const x = w.x * W - mouse.x * W * 0.05, y = H * w.y + Math.sin(w.ph * 0.9) * 22 + Math.sin(w.ph * 2.3) * 6;
      w.trail.push([x, y]); if (w.trail.length > 10) w.trail.shift();
      w.trail.forEach(([tx, ty], k) => { const a = k / w.trail.length; g.globalAlpha = a * 0.1; g.fillStyle = '#9ff2d8'; g.beginPath(); g.arc(tx, ty, 3 + a * 6, 0, TAU); g.fill(); });
      const wg = g.createRadialGradient(x, y, 0, x, y, 22); wg.addColorStop(0, 'rgba(200,255,235,.7)'); wg.addColorStop(0.3, 'rgba(110,230,190,.25)'); wg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.6 + 0.4 * Math.sin(w.ph * 3); g.fillStyle = wg; g.fillRect(x - 22, y - 22, 44, 44);
    }
    // embers
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.life += dt; e.ph += dt * 2;
      e.vx += Math.sin(e.ph) * 14 * dt; e.vy -= 4 * dt; e.vx *= 1 - dt * 0.6; e.x += e.vx * dt; e.y += e.vy * dt;
      const a = Math.min(1, e.life * 2) * Math.max(0, 1 - e.life / e.max);
      if (a <= 0 || e.y < -20) { embers.splice(i, 1); continue; }
      const fl = 0.7 + 0.3 * Math.sin(e.ph * 5), r = e.s * 5;
      const eg2 = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, r); eg2.addColorStop(0, 'rgba(255,230,160,1)'); eg2.addColorStop(0.25, 'rgba(255,150,50,.8)'); eg2.addColorStop(1, 'rgba(255,60,0,0)');
      g.globalAlpha = a * fl; g.fillStyle = eg2; g.fillRect(e.x - r, e.y - r, r * 2, r * 2);
    }
    g.restore();
    if (embers.length < 90 && Math.random() < dt * 9) spawnEmber(false);
    // ash
    g.fillStyle = '#8c8494';
    for (const a of ash) {
      a.ph += dt; a.y += a.v * dt; a.x += Math.sin(a.ph * 0.8) * 10 * dt + 6 * dt; if (a.y > H + 6) { a.y = -6; a.x = Math.random() * W; } if (a.x > W + 6) a.x = -6;
      g.globalAlpha = 0.35; g.save(); g.translate(a.x, a.y); g.rotate(a.ph); g.fillRect(-a.s, -a.s * 0.4, a.s * 2, a.s * 0.8); g.restore();
    }
    g.globalAlpha = 1;
    // a white flash over everything for the strike
    if (flash > 0) { g.fillStyle = `rgba(190,185,255,${flash * 0.16})`; g.fillRect(0, 0, W, H); }
  }
  const onMove = (e) => { mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = (e.clientY / innerHeight - 0.5) * 2; };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('resize', () => { if (running) size(); });
  const api = {
    resume() { if (running) return; running = true; if (W !== innerWidth || H !== innerHeight) size(); last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    burst() { for (let i = 0; i < 46; i++) spawnEmber(true); },
  };
  api.resume();
  return api;
}

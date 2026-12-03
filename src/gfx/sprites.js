// Sprite sources: monsters as atlas cells, animated slimes, and composed hero looks kept
// in recycled atlas slots (a hero image is redrawn only when its gear changes).
import { G } from '../state.js';
import { SlotPool } from '../gpu/atlas.js';
import { loadLook, loadHiRes, composeHero, designsFor, FH, FHX, FEET, HEAD_TOP, HD4 } from './herolook.js';
import { lookOf, lookKey, shownEquip } from '../game/items.js';
import { liveKatana } from './ninjagear.js';
import { MW, MH } from './blingmask.js';
import { asset } from '../core/paths.js';

// ------------------------------------------------------------------ feet on the ground
// The art was drawn for an isometric game: a figure's near foot sits lower in its image than its far foot. Stood with
// its lowest pixel on the walk line it looks perched on a wire. So every sprite's anchor is measured from its own
// silhouette: the soles of its feet are found along the bottom of the image (wide, separate low points; a staff's
// or a sword's tip is too narrow to count), and the anchor is raised from the near sole until the walk line runs
// midway between the near and the far sole (never less than FOOT_MIN nor more than FOOT_MAX world units), so both feet
// stand in the terrain's top face (scene.js draws that face FACE_UP above and FACE_DOWN below the line).
export const FOOT_MIN = 3, FOOT_MAX = 8;
/** Soles of a figure in an alpha image drawn at ONE PIXEL PER WORLD UNIT (data = RGBA of a w x h region).
 *  Returns { bot, d, ay }: the near sole's row, how far the far sole sits above it, and the anchor row. */
export function footAnchor(data, w, h) {
  const A = (x, y) => data[(y * w + x) * 4 + 3] > 48;
  const BAND = 16, TOL = 1, MINW = 4, PROM = 2;          // world units: soles lie within BAND of each other; a sole is MINW wide and stands PROM clear
  let last = -1;
  for (let y = h - 1; y >= 0 && last < 0; y--) { let n = 0; for (let x = 0; x < w; x++) if (A(x, y)) n++; if (n >= 2) last = y; }
  if (last < 0) return null;
  const top = Math.max(0, last - BAND * 2), low = new Int16Array(w).fill(-1);
  for (let x = 0; x < w; x++) for (let y = last; y >= top; y--) if (A(x, y)) { low[x] = y; break; }
  const tips = [];
  for (let x = 0; x < w; x++) {
    const p = low[x]; if (p < 0) continue;
    let a = x, b = x;
    while (a > 0 && low[a - 1] >= p - TOL && low[a - 1] <= p) a--;
    while (b < w - 1 && low[b + 1] >= p - TOL && low[b + 1] <= p) b++;
    const slope = (a > 0 && low[a - 1] > p) || (b < w - 1 && low[b + 1] > p);          // a slope, not a low point
    if (!slope && b - a + 1 >= MINW) {
      let pl = a === 0, pr = b === w - 1;
      for (let i = a - 1; i >= 0 && !pl; i--) { if (low[i] < 0 || low[i] <= p - PROM) pl = true; else if (low[i] > p) break; }
      for (let i = b + 1; i < w && !pr; i++) { if (low[i] < 0 || low[i] <= p - PROM) pr = true; else if (low[i] > p) break; }
      if (pl && pr) tips.push({ a, b, y: p });
    }
    x = Math.max(x, b);
  }
  let bot = last, d = 0;
  if (tips.length) {
    bot = Math.max(...tips.map(t => t.y));
    for (const t of tips) if (bot - t.y <= BAND && bot - t.y > d) d = bot - t.y;
  }
  // (thin legs, claws and blade tips are no soles, but nothing may reach more than FOOT_MAX below the walk line)
  return { bot, d, ay: Math.max(bot + 1 - Math.max(FOOT_MIN, Math.min(FOOT_MAX, d / 2 + 1)), last + 1 - FOOT_MAX) };
}
const feetCanvas = new OffscreenCanvas(8, 8), feetCtx = feetCanvas.getContext('2d', { willReadFrequently: true });
/** Measure a cell of an image (its lower 45%, redrawn at one pixel per world unit: `unit` = world units per source
 *  pixel) and return its anchor row inside the cell, in source pixels. */
export function feetOfCell(src, x, y, w, h, unit) {
  const cut = Math.floor(h * 0.55), hh = h - cut, dw = Math.max(2, Math.round(w * unit)), dh = Math.max(2, Math.round(hh * unit));
  if (w < 2 || hh < 2) return null;
  if (feetCanvas.width < dw) feetCanvas.width = dw; if (feetCanvas.height < dh) feetCanvas.height = dh;
  feetCtx.clearRect(0, 0, feetCanvas.width, feetCanvas.height); feetCtx.imageSmoothingEnabled = true; feetCtx.imageSmoothingQuality = 'high';
  feetCtx.drawImage(src, x, y + cut, w, hh, 0, 0, dw, dh);
  const f = footAnchor(feetCtx.getImageData(0, 0, dw, dh).data, dw, dh), sy = hh / dh;
  return f ? { bot: f.bot * sy + cut, d: f.d * sy, ay: f.ay * sy + cut } : null;
}
/** Stand a sprite on its soles once its sheet has loaded (until then it keeps the anchor it was given). The measure is
 *  kept in a holder shared by every sprite of the same creature (sp.g): a copy of the sprite made before the sheet
 *  arrived (summons, creature NPCs) is brought in line by drawActor. */
function ground(sp, url, x, y, w, h, cache) {
  const g = (cache && cache._g) || { ay: sp.ay, k: sp.k, done: false, p: null };
  sp.g = g; if (cache) cache._g = g;
  if (g.done) { sp.ay = g.ay; return sp; }
  if (!g.p) g.p = G.rd.atlas.bitmap(url).then(bm => { const f = feetOfCell(bm, x, y, w, h, g.k); if (f) g.ay = f.ay; g.done = true; }).catch(() => { g.done = true; });
  g.p.then(() => { sp.ay = g.ay; });
  return sp;
}

// ------------------------------------------------------------------ monsters
export function mobSprite(def, scope = 'map') {
  const at = G.rd.atlas;
  if (def.slime) {
    const s = def.slime, base = at.get(def.url, scope), sp = { slime: true, base, def, k: def.k, frames: null, w: s.cw, h: s.ch, ax: s.ax, ay: s.ay - FOOT_MIN / def.k, faceL: s.face === 'L' };
    return sp;
  }
  const r = at.cell(def.url, def.x, def.y, def.w, def.h, scope);
  return ground({ r, w: def.w, h: def.h, ax: def.fx, ay: def.h, k: def.hw / def.h }, def.url, def.x, def.y, def.w, def.h, def);
}
const SLIME_FPS = { idle: 5, walk: 8, run: 10, jump: 8, attack: 10, hurt: 10, die: 8, squish: 8 };
/** Region of a slime's current frame. anim: idle|walk|attack|hurt|die */
export function slimeFrame(sp, anim, t) {
  const s = sp.def.slime, base = sp.base; if (base.layer < 0) return null;
  let row = s.rows.indexOf(anim); if (row < 0) row = s.rows.indexOf(anim === 'hurt' ? 'squish' : anim === 'die' ? 'squish' : 'idle'); if (row < 0) row = 0;
  const n = Array.isArray(s.n) ? s.n[row] : s.n || 3, f = Math.floor(t * (SLIME_FPS[anim] || 6)) % n;
  const key = row * 16 + f; sp.frames = sp.frames || {};
  let r = sp.frames[key];
  if (!r || r.layer !== base.layer) r = sp.frames[key] = G.rd.atlas.sub(base, f * s.cw, row * s.ch, s.cw, s.ch);
  return r;
}

// ------------------------------------------------------------------ heroes
const HD = 2;
let pool = null, bigPool = null, midPool = null, maskPool = null;
// Composing takes a few milliseconds (more in high resolution): one look at a time, a frame apart, yours first.
const jobs = []; let working = false;
function queueCompose(fn, first) {
  if (first) jobs.unshift(fn); else jobs.push(fn);
  if (working) return; working = true;
  const step = () => { const f = jobs.shift(); if (!f) { working = false; return; } try { f(); } catch (err) { console.warn('hero look', err.message); } setTimeout(step, 12); };
  step();
}
/** Settings > High-resolution heroes: smooth painted heroes, armor and helmets (off: the pixel art). */
export const hiResOn = () => G.settings.hiResHero !== false;
/** What a hero shows (locked appearances over worn gear). */
export const shownOf = (hero) => (hero.data ? shownEquip(hero.data) : hero.equip);
/** Upload a look's effect mask (raw values, so not through a canvas) and cut it into one region per piece. */
function uploadMask(e, m) {
  const at = G.rd.atlas; maskPool = maskPool || new SlotPool(at, MW * 2, MH, 20); const s = maskPool.take(); if (!s) return;
  at.device.queue.writeTexture({ texture: at.tex, origin: [s.x, s.y, s.layer] }, m.data, { bytesPerRow: MW * 2 * 4, rowsPerImage: MH }, [MW * 2, MH]);
  e.maskSlot = s; e.parts = m.boxes.map(b => { if (!b) return null; const x0 = Math.max(0, b[0] - 22), y0 = Math.max(0, b[1] - 22), x1 = Math.min(MW, b[2] + 22), y1 = Math.min(MH, b[3] + 22); return { r: at.sub(s, x0, y0, x1 - x0, y1 - y0), x: x0 - 24, y: y0 - 24, w: x1 - x0, h: y1 - y0 }; });
}
const looks = new Map();          // key -> { key, r, hd, tip, hand, refs, used, ready }
export function heroSprite(hero) {
  const cls = hero.cls, big = hero.isPlayer;
  const designs = designsFor(cls);
  const shown = shownOf(hero), live = liveKatana(hero, shown && shown.weapon), cut = (l) => (live ? { ...l, weapon: null } : l);      // (the Ninja's katana drawn live in 3D: gfx/ninjagear.js)
  const look = cut(lookOf(cls, shown, designs.helms.length || Object.keys(designs.armor).length ? designs : null));
  const hi = hiResOn(), fine = hi && G.settings.quality >= 1, pre = (big ? 'B' : '') + (fine ? 'H' : hi ? 'h' : '') + (live ? 'K' : ''), key = pre + lookKey(cls, look);
  if (hero.sprite && hero.sprite.ready && (hero.sprite.key === key || hero.sprite.final === key)) { hero.sprite.used = G.frame; return hero.sprite; }
  let e = looks.get(key);
  if (!e) {
    e = { key, r: null, hd: big ? HD4 : fine ? 3 : HD, ready: false, used: G.frame, w: 128, h: FHX, ax: 64, ay: FEET, k: 1, hero: true, live };
    looks.set(key, e);
    // always fetch the helmet set when a helm is worn: its designs are not known until it has loaded
    loadLook(cls, { ...look, helm: look.helm || (shown && shown.head ? [1, 0] : null) }).then(async () => {
      // the class art may only now be known: resolve designs again and compose
      const l2 = cut(lookOf(cls, shown, designsFor(cls))), art = hi ? await loadHiRes(cls, l2) : null;
      queueCompose(() => {
      const c = composeHero(cls, l2, e.hd, art); if (!c) return;
      pool = pool || new SlotPool(G.rd.atlas, 128 * HD, FHX * HD, 21); bigPool = bigPool || new SlotPool(G.rd.atlas, 512, FHX * HD4, 3); midPool = midPool || new SlotPool(G.rd.atlas, 384, FHX * 3, 15);
      const from = e.hd === HD4 ? bigPool : e.hd === 3 ? midPool : pool, slot = from.take(); if (!slot) return;
      slot.smooth = !!art;      // (renderer.js: smooth art is filtered, pixel art kept crisp)
      G.rd.atlas.update(slot, c.canvas);
      { const f = feetOfCell(c.canvas, 0, 0, c.canvas.width, FH * e.hd, 1 / e.hd); if (f) e.ay = f.ay / e.hd; }      // (soles measured on the composed image)
      e.r = slot; e.pool = from; e.tip = c.tip; e.hand = c.hand; e.spots = c.spots; if (c.mask) uploadMask(e, c.mask); e.ready = true; e.key2 = lookKey(cls, l2); e.final = pre + e.key2;
      }, big);
    }).catch((err) => console.warn('hero look', err.message));
  }
  e.used = G.frame;
  // keep showing the old image until the new one is ready
  if (e.ready || !hero.sprite) hero.sprite = e;
  return hero.sprite;
}
/** A hero's look as a picture for the DOM (the title's hero select): composed from `equip` (what it shows) like the
 *  sprite, trimmed to the figure. Resolves to an object URL (cached by look), or null when it cannot be drawn. */
const pictures = new Map();
let picChain = Promise.resolve();
export function heroPicture(cls, equip) {
  const hi = hiResOn(), key0 = (hi ? 'H' : '') + cls + JSON.stringify(equip || {});
  let p = pictures.get(key0);
  if (p) return p;
  p = (async () => {
    const shown = equip || {}, d0 = designsFor(cls), look = lookOf(cls, shown, d0.helms.length || Object.keys(d0.armor).length ? d0 : null);
    await loadLook(cls, { ...look, helm: look.helm || (shown.head ? [1, 0] : null) });
    const l2 = lookOf(cls, shown, designsFor(cls)), art = hi ? await loadHiRes(cls, l2) : null;
    // one at a time, a frame apart, so the screen stays responsive
    const job = picChain.then(() => new Promise((res) => setTimeout(() => { try { res(composeHero(cls, l2, art ? HD4 : 2, art)); } catch (e) { console.warn('hero picture', e.message); res(null); } }, 16)));
    picChain = job.catch(() => null);
    const c = await job; if (!c) return null;
    const cv = c.canvas, W = cv.width, H = cv.height, px = cv.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const pad = 2 * c.hd, w = x1 - x0 + 1 + pad * 2, h = y1 - y0 + 1 + pad * 2, out = new OffscreenCanvas(w, h), o = out.getContext('2d');
    o.drawImage(cv, x0 - pad, y0 - pad, w, h, 0, 0, w, h);
    return URL.createObjectURL(await out.convertToBlob({ type: 'image/png' }));
  })().catch((e) => { console.warn('hero picture', e.message); return null; });
  pictures.set(key0, p);
  return p;
}
export function sweepLooks() {
  if (looks.size < 70) return;
  for (const [k, e] of looks) if (e.ready && G.frame - e.used > 600) { e.pool.give(e.r); if (e.maskSlot) maskPool.give(e.maskSlot); e.ready = false; looks.delete(k); }
}
/** NPC art: { va } vendor portraits, { people } townsfolk strips, { sheet } a character's own painted poses
 *  (assets/sprites/npc/<sheet>.webp + .json, Velscour's cut), { mob } a creature, { hero } an adventurer. */
/** Townsfolk, vendors and painted characters stand exactly as tall as a hero: sole to crown of the hero's frame (108). */
export const NPC_H = FEET - HEAD_TOP;
let peopleMeta = null, vaMeta = null;
const sheetMeta = {};
export async function loadNpcMeta() {
  const { NPCS } = await import('../data/npcs.js');
  const sheets = [...new Set(Object.values(NPCS).map(n => n.sprite && n.sprite.sheet).filter(Boolean))];
  [peopleMeta, vaMeta] = await Promise.all([fetch(asset('sprites/people/manifest.json')).then(r => r.json()).catch(() => null), fetch(asset('sprites/replacements/atlas.json')).then(r => r.json()).catch(() => null),
    ...sheets.map(id => fetch(asset('sprites/npc/' + id + '.json')).then(r => r.json()).then(m => { sheetMeta[id] = m; }).catch(() => null))]);
}
export function npcSprite(spec, scope = 'map') {
  const at = G.rd.atlas;
  if (spec.sheet && sheetMeta[spec.sheet]) {   // stand = the figure's painted height; drawn as tall as a hero
    const m = sheetMeta[spec.sheet], [w, h] = m.cell, url = asset('sprites/npc/' + spec.sheet + '.webp');
    const idle = spec.idle || [Object.keys(m.poses)[0]];
    const sp = { sheet: true, url, poses: m.poses, idle, emo: spec.emo || {}, w, h, ax: w / 2, ay: h, k: (spec.ht || NPC_H) / m.stand, cells: {}, scope };
    sp.r = sheetPose(sp, idle[0]);
    return ground(sp, url, (m.poses[idle[0]] || 0) * w, 0, w, h);
  }
  if (spec.va && vaMeta && vaMeta[spec.va]) { const c = vaMeta[spec.va]; return ground({ r: at.cell(asset('sprites/replacements/atlas.webp'), c.x, c.y, c.w, c.h, scope), w: c.w, h: c.h, ax: c.w / 2, ay: c.h, k: NPC_H / (c.stand || c.h) }, asset('sprites/replacements/atlas.webp'), c.x, c.y, c.w, c.h, c); }
  if (spec.people && peopleMeta) {
    const sh = peopleMeta.sheets.find(s => s.id === spec.people) || peopleMeta.sheets[0];
    const url = asset('sprites/people/' + sh.id + '.webp'), frames = sh.frames || peopleMeta.standardFrames, idleH = sh.idleH || 170;
    const sp = { people: true, url, frames, w: 256, h: 200, ax: 128, ay: 194, k: (sh.kind === 'animal' ? 60 : NPC_H) / idleH, cells: {}, scope };
    sp.r = at.cell(url, 0, 0, 256, 200, scope); sp.cells.idle = sp.r;
    return ground(sp, url, 0, 0, 256, 200);
  }
  return null;
}
/** One pose of a { sheet } NPC; `name` is a pose or a town emotion (mapped by spec.emo). Falls back to the
 *  first idle pose while a new cell uploads. */
export function sheetPose(sp, name) {
  if (sp.emo[name]) name = sp.emo[name];
  if (!(name in sp.poses)) name = sp.idle[0];
  let r = sp.cells[name];
  if (!r) r = sp.cells[name] = G.rd.atlas.cell(sp.url, sp.poses[name] * sp.w, 0, sp.w, sp.h, sp.scope);
  if (r.layer >= 0) return r;
  const f = sp.cells[sp.idle[0]]; return f && f.layer >= 0 ? f : r;
}
export function peopleFrame(sp, name) {
  let r = sp.cells[name]; if (r) return r.layer >= 0 ? r : sp.cells.idle;
  const i = sp.frames.indexOf(name); if (i < 0) return sp.cells.idle;
  sp.cells[name] = G.rd.atlas.cell(sp.url, i * 256, 0, 256, 200, sp.scope);
  return sp.cells.idle;
}

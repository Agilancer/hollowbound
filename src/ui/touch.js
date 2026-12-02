// Touch controls: a floating stick on the left (it comes to wherever the thumb lands in the left-hand zone and
// goes home when let go), and on the right a big Attack, Jump, an arc of skill buttons (four at a time, with a
// page toggle), potions, interact and AUTO. Each control captures its own pointer, so moving, attacking and
// jumping at once just works. iOS Safari: no pinch or double-tap zoom, no rubber-band page, no callouts.
import { G } from '../state.js';
import { press, release } from '../core/input.js';
import { h, U, A, ICON, fmt, sfx, setText, setCls, setVar } from './dom.js';
import { POTION_CD } from '../game/game.js';
import { makeSlot, hold } from './hud.js';

let el = {}, page = 0, on = false;
const DIRS = ['left', 'right', 'up', 'down'];
// the HUD's top row and the rest that slides with it under the notice bar (--tkh in css/game.css); slide = its last move
const SLIDES = '#ttop, #bar, #specials, #mm, #tracker, #party, #buffs, #away', SLIDE_MS = 900;
const slide = { h: 0, d: 0, t: -1e9 };

export function initTouch(root) {
  // ---- stick
  el.nub = h('div.stick-nub'); el.base = h('div.stick-base', el.nub); el.stick = h('div#stick', el.base);
  let pid = null, held = {}, org = null;
  const set = (want) => { for (const d of DIRS) { if (want[d] && !held[d]) press(d); else if (!want[d] && held[d]) release(d); held[d] = !!want[d]; } };
  const move = (e) => {
    const r = el.base.getBoundingClientRect(), R = r.width / 2; let dx = e.clientX - (org ? org[0] : r.left + R), dy = e.clientY - (org ? org[1] : r.top + R); const d = Math.hypot(dx, dy), m = R * 0.62;
    if (d > m) { dx *= m / d; dy *= m / d; }
    el.nub.style.transform = `translate(${dx.toFixed(0)}px,${dy.toFixed(0)}px)`;
    const nx = dx / m, ny = dy / m; set({ left: nx < -0.34, right: nx > 0.34, up: ny < -0.6, down: ny > 0.6 });
  };
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; set({}); el.nub.style.transform = ''; el.stick.classList.remove('held'); el.base.style.left = el.base.style.bottom = ''; org = null; };
  // (the base jumps to the thumb, kept whole on screen; a touch near home just uses home)
  const land = (e) => {
    const z = el.stick.getBoundingClientRect(), R = el.base.offsetWidth / 2, home = el.base.getBoundingClientRect();
    org = null; if (Math.hypot(e.clientX - (home.left + R), e.clientY - (home.top + R)) < R * 0.9) return;
    org = [e.clientX, e.clientY];        // (where the thumb landed is the stick's centre, even when the base is kept inside the zone)
    const x = Math.max(R + 4, Math.min(innerWidth - R - 4, e.clientX)), y = Math.max(z.top + R, Math.min(innerHeight - R - 4, e.clientY));
    el.base.style.left = Math.round(x - z.left - R) + 'px'; el.base.style.bottom = Math.round(z.bottom - y - R) + 'px';
  };
  el.stick.addEventListener('pointerdown', (e) => { if (pid !== null) return; e.preventDefault(); pid = e.pointerId; try { el.stick.setPointerCapture(pid); } catch {} el.stick.classList.add('held'); land(e); move(e); buzz(); });
  el.stick.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
  el.stick.addEventListener('pointerup', end); el.stick.addEventListener('pointercancel', end); el.stick.addEventListener('lostpointercapture', end);
  el.stick.addEventListener('contextmenu', (e) => e.preventDefault());
  // (a fallback: iOS can lose the stick's pointerup, e.g. when the thumb slides off the screen edge or a system gesture
  // takes the touch, and the hero then walks on forever. When the last finger that began on the stick lifts, let go,
  // and let go whenever the page loses focus or is hidden.)
  const onStick = (t) => !!(t.target && t.target.closest && t.target.closest('#stick'));
  const drop = () => { if (pid !== null) end({ pointerId: pid }); };
  const check = (e) => { if (pid === null) return; for (const t of e.touches) if (onStick(t)) return; drop(); };
  document.addEventListener('touchend', check, { passive: true, capture: true }); document.addEventListener('touchcancel', check, { passive: true, capture: true });
  addEventListener('pointerup', (e) => { if (e.pointerId === pid) end(e); }, true); addEventListener('pointercancel', (e) => { if (e.pointerId === pid) end(e); }, true);
  addEventListener('blur', drop); addEventListener('pagehide', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });

  // ---- pinch to zoom: two fingers on the open screen (or the stick's zone) that land together and both move;
  // a thumb on the stick or a button while the other taps about is never a pinch
  const open = (t) => t.target.id === 'game' || t.target === document.body || !!(t.target.closest && t.target.closest('#stick'));
  const touches = new Map(); let pinch = null;
  document.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) if (open(t)) touches.set(t.identifier, { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, at: performance.now() }); pinch = null; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) { const q = touches.get(t.identifier); if (q) { q.x = t.clientX; q.y = t.clientY; } }
    if (touches.size !== 2 || G.mode !== 'play') return; const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), far = (q) => Math.hypot(q.x - q.x0, q.y - q.y0) > 8;
    if (!pinch) { if (Math.abs(a.at - b.at) > 350 || !far(a) || !far(b) || d < 20) return; pinch = d; if (pid !== null) end({ pointerId: pid }); return; }
    if (d > 20) { G.game.zoomBy(d / pinch); pinch = d; }
  }, { passive: true });
  const lift = (e) => { for (const t of e.changedTouches) touches.delete(t.identifier); if (!e.touches.length) touches.clear(); pinch = null; };
  document.addEventListener('touchend', lift, { passive: true }); document.addEventListener('touchcancel', lift, { passive: true });

  // ---- the top row slides down under the notice bar while it shows and back up when it goes (--tkh, ticker.js), often
  // just as a thumb is on its way to Menu or AUTO, which then lands on the bare world where the button was. For a moment
  // after each slide such a tap is also tried where the row has gone, and a button found there is pressed instead.
  let aim = null, eat = null;
  addEventListener('pointerdown', (e) => {
    aim = null;
    if (e.pointerType === 'mouse' || !on || G.mode !== 'play' || !slide.d || performance.now() - slide.t > SLIDE_MS) return;
    if (!(e.target.id === 'game' || e.target === document.body || e.target === document.documentElement)) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY + slide.d), b = hit && hit.closest && hit.closest('button, #mm, #tracker');
    if (!b || b.disabled || !b.closest(SLIDES)) return;
    e.stopPropagation(); aim = { b, id: e.pointerId, x: e.clientX, y: e.clientY };      // (not a smite or a catch on the world)
  }, true);
  addEventListener('pointerup', (e) => {
    if (!aim || e.pointerId !== aim.id) return; const a = aim; aim = null;
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 24) return;
    eat = { x: e.clientX, y: e.clientY, t: performance.now() }; a.b.click();
  }, true);
  addEventListener('pointercancel', (e) => { if (aim && e.pointerId === aim.id) aim = null; }, true);
  // (the browser's own click for that tap follows; it would land on whatever the press just opened, the menu's shade)
  addEventListener('click', (e) => {
    if (!eat || !e.isTrusted) return; const k = eat; eat = null;
    if (performance.now() - k.t < 700 && Math.hypot(e.clientX - k.x, e.clientY - k.y) < 30) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  // ---- mouse wheel (and a trackpad's pinch, which comes as ctrl + wheel) over the world; over a window it scrolls as ever
  addEventListener('wheel', (e) => {
    if (G.mode !== 'play' || !(e.target.id === 'game' || e.target === document.body)) return; e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); G.game.zoomBy(Math.exp(-Math.max(-200, Math.min(200, px)) * (e.ctrlKey ? 0.008 : 0.0011)));
  }, { passive: false });

  // ---- right cluster
  const b = (cls, action, kids, also) => { const x = h('button.tb.' + cls, { type: 'button' }, kids); hold(x, action, also); return x; };
  const atk = makeSlot(-1, '', 'tb.t-atk'); hold(atk.el, 'attack');
  const pad = h('div#pad', atk.el, b('t-jump', 'jump', [h('img', { src: ICON('jump'), draggable: false }), h('span', 'Jump')]), el.roll = b('t-roll', 'dodge', [h('img', { src: ICON('dodge'), draggable: false }), h('span', 'Roll')]));
  el.sk = [];
  for (let i = 0; i < 4; i++) {
    const s = makeSlot(() => page * 4 + i, '', 'tb.t-sk.k' + i), num = h('span.key', String(i + 1)); s.el.put(num); s.num = num; s.i = i;
    const up = () => { if (s.el._a) { release(s.el._a); s.el._a = null; s.el.classList.remove('held'); } };
    s.el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { s.el.setPointerCapture(e.pointerId); } catch {} s.el._a = 's' + (page * 4 + i + 1); press(s.el._a); s.el.classList.add('held'); });
    s.el.addEventListener('pointerup', up); s.el.addEventListener('pointercancel', up); s.el.addEventListener('lostpointercapture', up); s.el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.sk.push(s); pad.put(s.el);
  }
  el.hpN = h('span.cnt'); el.mpN = h('span.cnt'); el.pageN = h('b', '1–4'); el.hpCd = h('span.cd'); el.mpCd = h('span.cd');
  el.hpB = b('t-o.o1', 'potion', [h('img', { src: A('ui/potion_red.png'), draggable: false }), el.hpCd, el.hpN]);
  el.mpB = b('t-o.o2', 'mpotion', [h('img', { src: A('ui/potion_blue.png'), draggable: false }), el.mpCd, el.mpN]);
  // (the hand button is there only while there is somebody to talk to or something to take: hud.js sets body.can-act)
  pad.put(b('t-o.o0.t-act', 'interact', [h('img', { src: ICON('take'), draggable: false })], 'loot'), el.hpB, el.mpB,
    h('button.tb.t-o.o3.t-page', { type: 'button', 'aria-label': 'Next skills', onclick: () => { page = 1 - page; setText(el.pageN, page ? '5–8' : '1–4'); for (const s of el.sk) setText(s.num, String(page * 4 + s.i + 1)); sfx('ui_click'); } }, h('span', '⟳'), el.pageN));
  el.pad = pad;
  // ---- the top row: what is touched now and then, small and out of the thumbs' way. Gold, chat, AUTO, and one
  // menu button that opens every window as a sheet of labelled tiles (the desktop's row of ten would crowd a phone).
  const tap = (cls, label, fn, kids) => { const x = h('button.tq.' + cls, { type: 'button', 'aria-label': label }, kids); x.addEventListener('click', (e) => { e.stopPropagation(); buzz(); fn(); }); return x; };
  el.gold = h('b', '0'); el.menuDot = h('i.tq-dot');
  el.auto = tap('tq-auto', 'Auto-play', () => G.game.toggleAuto(), [h('span.auto-rune'), h('b', 'AUTO')]);
  el.chatB = tap('tq-chat', 'Chat', () => { const c = document.getElementById('chat'); if (!c) return; const on = !c.classList.contains('shown'); c.classList.toggle('shown', on); el.chatB.classList.toggle('on', on); sfx(on ? 'ui_open' : 'ui_close'); }, [h('img', { src: ICON('talk'), draggable: false })]);
  el.menuB = tap('tq-menu', 'Menu', () => drawer(!document.body.classList.contains('menu-open')), [h('img', { src: ICON('menu'), draggable: false }), el.menuDot]);
  el.top = h('div#ttop', h('span.tq-gold', h('img', { src: ICON('gold'), draggable: false }), el.gold), el.chatB, el.auto, el.menuB);
  el.shade = h('div#tshade', { onclick: () => drawer(false) });
  // ---- landscape only: held upright, the game stops and asks to be turned
  el.rotate = h('div#rotate', h('div.rot-phone', h('i')), h('b', 'Turn your device'), h('span', 'Hollowbound plays in landscape.'));
  root.put(el.stick, pad, el.top, el.shade, el.rotate);
  const mq = matchMedia('(orientation: portrait)'), turned = () => { G.rotated = on && mq.matches; if (G.rotated) { set({}); for (const a of ['attack', 'jump', 'dodge']) release(a); drawer(false); } };
  el.turned = turned; if (mq.addEventListener) mq.addEventListener('change', turned); else if (mq.addListener) mq.addListener(turned); addEventListener('resize', turned);
  // where the browser allows it (Android, an installed app), go full screen and hold the screen sideways from the first touch
  let asked = false; addEventListener('pointerup', (e) => { if (asked || e.pointerType !== 'touch') return; asked = true; try { const d = document.documentElement, lock = () => { try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (p && p.catch) p.catch(() => {}); } catch {} }; const p = d.requestFullscreen && !document.fullscreenElement ? d.requestFullscreen({ navigationUI: 'hide' }) : null; if (p && p.then) p.then(lock, lock); else lock(); } catch {} }, { passive: true });
  pad.addEventListener('pointerdown', (e) => { if (e.target.closest('.tb')) buzz(); }, { passive: true });

  // ---- when to show
  const show = (v) => { if (on === v) return; on = v; document.body.classList.toggle('touch', v); if (!v) { set({}); drawer(false); } el.turned(); dispatchEvent(new Event('resize')); };
  if (matchMedia('(pointer: coarse)').matches) show(true);
  addEventListener('touchstart', () => show(true), { passive: true, capture: true });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') show(true); }, { passive: true, capture: true });
  addEventListener('keydown', (e) => { if (!on || /INPUT|TEXTAREA/.test(e.target.tagName) || e.key === 'Unidentified' || e.isComposing) return; show(false); });
  if (new URLSearchParams(location.search).has('touch')) show(true);

  // ---- iOS Safari: it ignores user-scalable=no, so pinch gestures are refused here; the page never rubber-bands
  // (touchmove is only let through inside scrolling lists and sliders); no double-tap zoom (touch-action, css)
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !(e.target.closest && e.target.closest('.scroll, input[type=range], textarea'))) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
}
// a tiny tick under the thumb where the browser can (Android; iOS Safari has no vibration API, the buttons flash instead)
const buzz = () => { try { if (navigator.vibrate) navigator.vibrate(8); } catch {} };
/** The menu sheet (the HUD's menu row, shown as tiles): open or shut. */
function drawer(v) { const was = document.body.classList.contains('menu-open'); if (was === !!v) return; document.body.classList.toggle('menu-open', !!v); sfx(v ? 'ui_open' : 'ui_close'); }
export const closeDrawer = () => drawer(false);
export function touchFrame() {
  if (on) document.documentElement.style.setProperty('--ts', String(G.settings.touchScale || 1));
  if (!on || G.mode !== 'play' || !G.char) return; const c = G.char;
  const k = parseFloat(document.documentElement.style.getPropertyValue('--tkh')) || 0;
  if (k !== slide.h) { slide.d = k - slide.h; slide.h = k; slide.t = performance.now(); }
  setText(el.hpN, String(c.potions.hp || 0)); setText(el.mpN, String(c.potions.mp || 0)); setCls(el.auto, 'on', G.auto); setText(el.gold, fmt(c.gold));
  const P = G.player, sweep = (e, t, of) => setVar(e, '--p', t > 0 ? Math.min(100, Math.ceil(t / of * 25) * 4) + '%' : '0%'); sweep(el.hpCd, P.potT || 0, POTION_CD.hp); sweep(el.mpCd, P.mpotT || 0, POTION_CD.mp);
  setCls(el.roll, 'cool', P.dodgeCd > 0.05);
  setCls(el.menuDot, 'on', (c.sp > 0 && !c.autoSkills) || !!document.querySelector('.mbtn.fresh'));
  if (U.blocking && U.blocking() && document.body.classList.contains('menu-open')) drawer(false);
  setCls(el.mpB, 'none', c.cls === 'barbarian' || !(c.potions.mp > 0)); setCls(el.hpB, 'none', !(c.potions.hp > 0));
}

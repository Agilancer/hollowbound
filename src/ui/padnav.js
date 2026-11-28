// The gamepad in the menus. While the title, a window, a dialog or a modal is up, the pad moves a focus ring
// between the buttons on screen instead of moving the hero:
//   d-pad / left stick  move focus (spatially, to the nearest button that way; held = repeat)
//   A press · B back/close · Y more (right-click: item options) · LB / RB previous / next tab
//   right stick scrolls the list under the focus · ←/→ on a slider changes it · Start closes / opens the menu
// The ring only shows while the pad is the last thing touched (body.pad); a mouse or a finger hides it.
// Also: body.pad / body.pad-lb classes for the HUD's button-glyph hints, and connect / disconnect toasts.
import { G, emit } from '../state.js';
import { pad, setPadNav, padHit, PB, lastDevice, rumble } from '../core/input.js';
import { U, sfx } from './dom.js';

const FOCUSABLE = 'button:not([disabled]), [role=switch], input:not([type=hidden]):not([disabled]), select, a[href], .sk-cell';
// HUD pieces the ring never visits while a window is up (it would only fight the window for the pad)
const SKIP = '#bar, #stick, #pad, #chat, #hint, #party, #tracker, #mm, #away, #boss, #toasts, #ticker';
let cur = null, lastRect = null, rep = { dir: null, t: 0 }, lastT = 0, wasNav = false;

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth ? r : null; };
// reachable = visible, and on top at its own centre (nothing like a modal backdrop over it)
function candidates() {
  const out = [], root = document.getElementById('ui'); if (!root) return out;
  for (const el of root.querySelectorAll(FOCUSABLE)) {
    if (el.closest(SKIP) || el.closest('.hide')) continue;
    const r = visible(el); if (!r) continue;
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy); if (!top || !(top === el || el.contains(top) || top.contains(el))) continue;
    out.push({ el, r });
  }
  return out;
}
const layerZ = (el) => { const c = el.closest('.modal-back, section.win, #dialog, #death, #title, #menu, [id]'); return c ? (+getComputedStyle(c).zIndex || 0) : 0; };
function defaultPick(list) {
  if (!list.length) return null;
  let z = -1e9; for (const c of list) { c.z = layerZ(c.el); if (c.z > z) z = c.z; }
  let top = list.filter((c) => c.z === z); const body = top.filter((c) => !c.el.classList.contains('x')); if (body.length) top = body;     // (never start on a close button)
  return (top.find((c) => c.el.classList.contains('primary')) || top.find((c) => c.el.tagName === 'BUTTON' && c.el.classList.contains('on')) || top.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left)[0]).el;
}
function setFocus(el) {
  if (cur === el) return;
  if (cur) { cur.classList.remove('padfocus'); cur.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })); }
  cur = el; if (!el) return;
  el.classList.add('padfocus');
  try { el.focus({ preventScroll: true }); } catch {}
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = el.getBoundingClientRect(); lastRect = r;
  // (item and skill tooltips are mouse-hover tips: show them for the focused one)
  el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', clientX: r.right - 4, clientY: r.top + 4 }));
}
function nearestTo(list, r) {
  if (!r) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, bd = 1e9;
  for (const c of list) { const d = Math.hypot(c.r.left + c.r.width / 2 - x, c.r.top + c.r.height / 2 - y); if (d < bd) { bd = d; best = c.el; } }
  return best;
}
function move(dir) {
  const list = candidates(); if (!list.length) return;
  if (!cur || !cur.isConnected || !list.some((c) => c.el === cur)) { setFocus(nearestTo(list, lastRect) || defaultPick(list)); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = 1e9;
  for (const c of list) {
    if (c.el === cur) continue; const b = c.r, bx = b.left + b.width / 2, by = b.top + b.height / 2;
    let main, off;
    if (dir === 'left' || dir === 'right') {
      main = dir === 'right' ? b.left - a.right : a.left - b.right; if ((dir === 'right' ? bx - ax : ax - bx) < Math.max(4, a.width * 0.3)) continue;
      off = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) ? Math.abs(by - ay) : Math.abs(by - ay) * 0.15;
    } else {
      main = dir === 'down' ? b.top - a.bottom : a.top - b.bottom; if ((dir === 'down' ? by - ay : ay - by) < Math.max(4, a.height * 0.3)) continue;
      off = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)) ? Math.abs(bx - ax) : Math.abs(bx - ax) * 0.15;
    }
    const s = Math.max(-8, main) + off * 2.2; if (s < bs) { bs = s; best = c.el; }
  }
  if (best) { setFocus(best); sfx('ui_click', { vol: 0.35 }); return; }
  // (nothing further that way: scroll the list it lives in)
  const sc = cur.closest('.scroll'); if (sc && (dir === 'up' || dir === 'down')) sc.scrollBy({ top: dir === 'down' ? 140 : -140 });
}
function tab(step) {
  const host = (cur && cur.closest('section.win, .modal-back, #dialog, #title')) || document.querySelector('#ui section.win:last-of-type'); if (!host) return;
  const tabs = [...host.querySelectorAll('button.tab, button.chip, .wtabs button')].filter((t) => visible(t)); if (tabs.length < 2) return;
  let i = tabs.findIndex((t) => t.classList.contains('on')); i = ((i < 0 ? 0 : i) + step + tabs.length) % tabs.length;
  tabs[i].click(); requestAnimationFrame(() => { if (!navActive()) return; const l = candidates(); setFocus(nearestTo(l, tabs[i].getBoundingClientRect()) || defaultPick(l)); });
}
function activate() {
  if (!cur || !cur.isConnected) return;
  const r = cur.getBoundingClientRect();
  if (cur.tagName === 'INPUT' && cur.type !== 'checkbox' && cur.type !== 'range') { cur.focus(); return; }
  cur.click(); lastRect = r;
  // (a click often rebuilds the window: keep the ring where it was)
  requestAnimationFrame(() => { if (!navActive()) { setFocus(null); return; } if (cur && cur.isConnected && visible(cur) && candidates().some((c) => c.el === cur)) return; const l = candidates(); setFocus(nearestTo(l, lastRect) || defaultPick(l)); });
}
function slide(el, dir) {
  const st = +el.step || 1, v = Math.max(+el.min || 0, Math.min(+el.max || 100, +el.value + dir * st));
  if (v === +el.value) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}
const navActive = () => G.mode !== 'play' || (U.anyOpen && U.anyOpen());

function nav(p) {
  const now = performance.now(), dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
  if (!navActive()) { if (wasNav) { wasNav = false; setFocus(null); } return false; }
  if (G.loading) return true;
  // a window just came up from the pad: put the ring on it straight away
  if (!wasNav) { wasNav = true; if (lastDevice() === 'pad') requestAnimationFrame(() => { if (!navActive()) return; const l = candidates(); if (!cur || !l.some((c) => c.el === cur)) setFocus(defaultPick(l)); }); }
  const B = p.btn, [lx, ly, , ry] = p.ax;
  const dir = B[PB.LEFT] || lx < -0.5 ? 'left' : B[PB.RIGHT] || lx > 0.5 ? 'right' : B[PB.UP] || ly < -0.5 ? 'up' : B[PB.DOWN] || ly > 0.5 ? 'down' : null;
  if (dir !== rep.dir) { rep.dir = dir; rep.t = 0.36; if (dir) { if (cur && cur.type === 'range' && (dir === 'left' || dir === 'right')) slide(cur, dir === 'left' ? -1 : 1); else move(dir); } }
  else if (dir) { rep.t -= dt; if (rep.t <= 0) { rep.t = 0.11; if (cur && cur.type === 'range' && (dir === 'left' || dir === 'right')) slide(cur, dir === 'left' ? -1 : 1); else move(dir); } }
  if (ry && cur) { const sc = cur.closest('.scroll') || document.querySelector('#ui section.win .scroll'); if (sc) sc.scrollBy({ top: ry * 1100 * dt }); }
  if (padHit(PB.A)) { if (!cur || !cur.isConnected) move('down'); else activate(); }
  if (padHit(PB.Y) && cur) { const r = cur.getBoundingClientRect(); cur.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }
  if (padHit(PB.LB)) tab(-1); if (padHit(PB.RB)) tab(1);
  if (padHit(PB.B)) {
    if (G.mode !== 'play') { const back = [...document.querySelectorAll('#title button')].find((b) => /back/i.test(b.textContent) && visible(b)); if (back) back.click(); }
    else if (U.closeTop && U.closeTop()) sfx('ui_close');
  }
  if (padHit(PB.START) && G.mode === 'play') { if (!(U.closeTop && U.closeTop())) U.openWin('menu'); }
  return true;
}

export function initPadNav() {
  setPadNav(nav);
  const css = document.createElement('style');
  css.textContent = `body.pad #ui .padfocus{outline:2px solid var(--gold)!important;outline-offset:2px;box-shadow:0 0 0 4px rgba(0,0,0,.65),0 0 16px 2px rgba(246,207,106,.55)!important;z-index:3}`;
  document.head.appendChild(css);
  addEventListener('gamepadconnected', (e) => {
    const n = (e.gamepad.id || 'Controller').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Controller';
    emit('toast', { text: `Controller connected: ${n}. Start opens the menu; the controls are listed there.` });
    setTimeout(() => rumble(0.35, 0.5, 180), 60);
  });
  addEventListener('gamepaddisconnected', () => { emit('toast', { text: 'Controller disconnected.' }); setFocus(null); });
}
/** Once a frame from ui.js: the device classes the CSS keys its glyph hints on. */
export function padFrame() {
  const on = lastDevice() === 'pad' && pad.on, b = document.body;
  if (b._pad !== on) { b._pad = on; b.classList.toggle('pad', on); if (!on && cur) setFocus(null); }
  const lb = on && !!pad.btn[PB.LB] && !navActive();
  if (b._lb !== lb) { b._lb = lb; b.classList.toggle('pad-lb', lb); }
}

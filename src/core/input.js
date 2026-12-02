// Input: keyboard, gamepad and touch all feed one action state. `down[a]` is held,
// `hit(a)` is true once per press. Touch controls are DOM buttons (ui/touch.js) that
// call press()/release(). The gamepad is polled every simulation step (pollPad); while a
// window, dialog or the title is up, ui/padnav.js takes the pad over for menu navigation.
import { G } from '../state.js';

const DEFAULT_KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  Space: 'jump', AltLeft: 'jump', AltRight: 'jump', KeyK: 'jump',
  KeyX: 'attack', ControlLeft: 'attack', KeyJ: 'attack',
  ShiftLeft: 'dodge', ShiftRight: 'dodge',
  KeyZ: 'loot', KeyF: 'interact', Enter: 'chat',
  Digit1: 's1', Digit2: 's2', Digit3: 's3', Digit4: 's4', Digit5: 's5', Digit6: 's6', Digit7: 's7', Digit8: 's8',
  KeyQ: 'potion', KeyE: 'mpotion', KeyT: 'auto',
  KeyR: 'madness', KeyY: 'smite', KeyU: 'hearth',
  KeyI: 'inv', KeyC: 'char', KeyV: 'skills', KeyL: 'quests', KeyM: 'map', KeyG: 'guild', KeyP: 'party', KeyB: 'bestiary', KeyH: 'deeds', KeyO: 'outlines',
  Escape: 'menu', Tab: 'map',
};
/** code -> action. Live: the player's own bindings (Menu > Controls) are laid over the defaults, saved on this device. */
export const KEYMAP = { ...DEFAULT_KEYS };
const KEYS_STORE = 'velscour_hollowbound_keys';
let custom = {};                                   // action -> [codes] for every action the player has rebound
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', Backspace: 'Bksp', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn' };
/** What is printed on the key: 'KeyX' -> 'X', 'Digit3' -> '3', 'Numpad4' -> 'Num4'. */
export const keyName = (code) => NAMES[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num');
function applyKeys() {
  for (const k in KEYMAP) delete KEYMAP[k];
  for (const code in DEFAULT_KEYS) if (!(DEFAULT_KEYS[code] in custom)) KEYMAP[code] = DEFAULT_KEYS[code];
  for (const a in custom) for (const code of custom[a]) KEYMAP[code] = a;
}
/** The keys bound to an action, the first being the one the HUD prints. */
export function keysOf(action) { const out = []; for (const code in KEYMAP) if (KEYMAP[code] === action) out.push(code); return out; }
export const keyLabel = (action) => { const k = keysOf(action)[0]; return k ? keyName(k) : ''; };
export const keyLabels = (action) => { const seen = []; for (const c of keysOf(action)) { const n = keyName(c); if (!seen.includes(n)) seen.push(n); } return seen.join(' / '); };
export const isRebound = (action) => action in custom;
export const anyRebound = () => Object.keys(custom).length > 0;
/** Bind one key to an action (it replaces the action's keys; whatever the key did before lets go of it). Esc stays the menu. */
export function rebind(action, code) {
  if (!code || code === 'Escape' || action === 'menu') return false;
  const was = KEYMAP[code]; if (was && was !== action) { const rest = keysOf(was).filter((c) => c !== code); custom[was] = rest; }
  custom[action] = [code]; applyKeys(); saveKeys(); return true;
}
export function resetKeys(action) { if (action) delete custom[action]; else custom = {}; applyKeys(); saveKeys(); }
function saveKeys() { try { if (Object.keys(custom).length) localStorage.setItem(KEYS_STORE, JSON.stringify(custom)); else localStorage.removeItem(KEYS_STORE); } catch {} }
try { const c = JSON.parse(localStorage.getItem(KEYS_STORE) || '{}'); if (c && typeof c === 'object') { for (const a in c) if (Array.isArray(c[a])) custom[a] = c[a].filter((x) => typeof x === 'string'); applyKeys(); } } catch {}
export const down = Object.create(null);
const pressed = Object.create(null);
let anyInput = 0, device = 'kb';
export const lastInput = () => anyInput;
/** 'kb' | 'pointer' | 'pad': what the player touched last (the HUD shows that device's button glyphs). */
export const lastDevice = () => device;
export const setDevice = (d) => { device = d; };
export function press(a) { if (!down[a]) pressed[a] = true; down[a] = true; anyInput = performance.now(); }
export function release(a) { down[a] = false; }
export function hit(a) { if (pressed[a]) { pressed[a] = false; return true; } return false; }
export function endFrame() { for (const k in pressed) pressed[k] = false; }
export let typing = false;
export const setTyping = (v) => { typing = v; if (v) for (const k in down) down[k] = false; };

let capture = null;
/** The next key pressed goes to fn(code) instead of the game (the Controls list). null cancels. */
export const captureKey = (fn) => { capture = fn; };
export function initInput() {
  addEventListener('keydown', (e) => { if (!capture) return; e.preventDefault(); e.stopImmediatePropagation(); const f = capture; capture = null; f(e.code); }, true);
  addEventListener('keydown', (e) => {
    if (typing) return;
    const a = KEYMAP[e.code]; if (!a) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    device = 'kb'; e.preventDefault(); if (!e.repeat) press(a);
  });
  addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) release(a); });
  addEventListener('blur', () => { for (const k in down) down[k] = false; });
  addEventListener('pointerdown', (e) => { device = 'pointer'; }, { passive: true, capture: true });
}

// ------------------------------------------------------------------ gamepad
// Standard mapping (Xbox names; PlayStation: A=Cross B=Circle X=Square Y=Triangle):
//   left stick / d-pad  move, climb; up enters portals; down + A drops through
//   A jump · X attack · Y talk / use / loot
//   B · RB · RT · LT    skills 1-4; hold LB for skills 5-8 on the same buttons
//   right stick ↑ / ↓   life / mana potion · right stick ← / → or L3 dodge roll · R3 loot · Start menu · Back/Select auto-play
export const PB = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const SKILL_BTN = [PB.B, PB.RB, PB.RT, PB.LT];
/** The glyph for an action on the pad (for the HUD hints). */
export const PAD_GLYPH = { attack: 'X', jump: 'A', interact: 'Y', dodge: 'R←→', left: '←', right: '→', down: '↓', inv: 'Start', skills: 'Start', deeds: 'Start', s1: 'B', s2: 'RB', s3: 'RT', s4: 'LT', s5: 'LB+B', s6: 'LB+RB', s7: 'LB+RT', s8: 'LB+LT', potion: 'R↑', mpotion: 'R↓', auto: 'Back', menu: 'Start', up: '↑' };
const DEAD = 0.24;
/** Live pad state. nav(st) is set by ui/padnav.js: when it returns true the pad drives the menus, not the hero. */
export const pad = { on: false, id: '', index: -1, last: 0, lb: false, btn: [], prev: [], ax: [0, 0, 0, 0], nav: null, held: Object.create(null), standard: true, mask: [], maskL: false, maskR: false, dodgeDir: 0 };
export const setPadNav = (fn) => { pad.nav = fn; };
const releaseAll = () => { for (const a in pad.held) if (pad.held[a]) { release(a); pad.held[a] = false; } };
function stick(x, y) { const m = Math.hypot(x, y); if (m < DEAD) return [0, 0]; const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m; return [x * k, y * k]; }

export function pollPad() {
  const list = navigator.getGamepads ? navigator.getGamepads() : null; if (!list) return;
  let gp = list[pad.index] && list[pad.index].connected ? list[pad.index] : null;
  if (!gp) { gp = null; for (const g of list) if (g && g.connected) { gp = g; break; } }
  if (!gp) { if (pad.on) { pad.on = false; releaseAll(); } return; }
  pad.on = true; pad.index = gp.index; pad.id = gp.id; pad.standard = gp.mapping === 'standard';
  const B = pad.btn, P = pad.prev; for (let i = 0; i < 17; i++) { P[i] = B[i]; const b = gp.buttons[i]; B[i] = !!b && (b.pressed || b.value > 0.45); }
  let [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0);
  pad.ax[0] = lx; pad.ax[1] = ly; pad.ax[2] = rx; pad.ax[3] = ry;
  let active = false; for (let i = 0; i < 17; i++) if (B[i]) { active = true; break; }
  if (active || lx || ly || rx || ry) { pad.last = performance.now(); anyInput = pad.last; device = 'pad'; }
  feel();
  if (pad.nav && pad.nav(pad)) { releaseAll(); for (let i = 0; i < 17; i++) pad.mask[i] = B[i]; pad.maskL = !!(lx || ly); pad.maskR = !!(rx || ry); return; }
  // (whatever was held to close a menu is ignored until it is let go, so closing never jumps, casts or reopens)
  const b = B.slice(); for (let i = 0; i < 17; i++) if (pad.mask[i]) { if (b[i]) b[i] = false; else pad.mask[i] = false; }
  if (pad.maskL) { if (lx || ly) { lx = ly = 0; } else pad.maskL = false; }
  if (pad.maskR) { if (rx || ry) { rx = ry = 0; } else pad.maskR = false; }
  const want = {};
  if (lx < -0.3 || b[PB.LEFT]) want.left = true; if (lx > 0.3 || b[PB.RIGHT]) want.right = true;
  if (ly < -0.55 || b[PB.UP]) want.up = true; if (ly > 0.55 || b[PB.DOWN]) want.down = true;
  if (b[PB.A]) want.jump = true; if (b[PB.X]) want.attack = true;
  if (b[PB.Y]) { want.interact = true; want.loot = true; }
  if (b[PB.RS]) want.loot = true;
  pad.lb = !!b[PB.LB];
  SKILL_BTN.forEach((k, i) => { if (b[k]) want['s' + (i + 1 + (pad.lb ? 4 : 0))] = true; });
  if (ry < -0.6) want.potion = true; else if (ry > 0.6) want.mpotion = true;
  if (Math.abs(rx) > 0.6 && Math.abs(ry) < 0.5) { want.dodge = true; pad.dodgeDir = rx > 0 ? 1 : -1; } else if (b[PB.LS]) { want.dodge = true; pad.dodgeDir = 0; }
  if (b[PB.START]) want.menu = true; if (b[PB.BACK]) want.auto = true;
  for (const a in want) if (!pad.held[a]) { press(a); pad.held[a] = true; }
  for (const a in pad.held) if (pad.held[a] && !want[a]) { release(a); pad.held[a] = false; }
}
/** Pressed this poll (edge). */
export const padHit = (i) => !!pad.btn[i] && !pad.prev[i];

// ------------------------------------------------------------------ rumble
let rumbleUntil = 0, rumbleMag = 0, lastHp = -1, lastShake = 0;
/** A dual-motor rumble (strong 0..1, weak 0..1, ms). A weaker kick never cuts a stronger one short. */
export function rumble(strong, weak = strong * 0.6, ms = 160) {
  if (!pad.on || G.settings.rumble === false) return;
  const now = performance.now(); if (now < rumbleUntil && strong < rumbleMag) return;
  const gp = navigator.getGamepads()[pad.index], act = gp && gp.vibrationActuator; if (!act || !act.playEffect) return;
  rumbleUntil = now + ms; rumbleMag = strong;
  try { const p = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) }); if (p && p.catch) p.catch(() => {}); } catch {}
}
// the hero's pain and the world's big blows come through the hands (only while the pad is what you play with)
function feel() {
  const P = G.player, cam = G.cam;
  if (device !== 'pad' || G.mode !== 'play' || !P) { lastHp = -1; return; }
  if (lastHp >= 0 && P.hp < lastHp) { const f = (lastHp - P.hp) / P.maxHp; if (f > 0.06) rumble(Math.min(1, 0.25 + f * 2.2), Math.min(1, 0.4 + f * 2), 110 + Math.min(260, f * 900)); }
  lastHp = P.dead ? -1 : P.hp;
  if (cam && cam.shake > lastShake + 4 && cam.shake >= 6) rumble(Math.min(1, cam.shake / 20), Math.min(1, cam.shake / 14), 90 + Math.min(300, cam.shake * 12));
  lastShake = cam ? cam.shake : 0;
}

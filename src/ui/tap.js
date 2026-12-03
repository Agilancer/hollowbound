// Taps on a touch screen: a finger that goes down and comes up on the same spot of the interface is a click, made
// here at the moment it lifts, whatever the browser makes of it. Browsers are stingy with the click of a tap:
// iOS Safari makes none at all while another finger is on the glass (a thumb on the stick while the other presses
// AUTO, Menu or "Got it"), and none for a finger that rolled a few pixels. The fight buttons never had this trouble
// because they act on the touch itself (hud.js hold); every other button and card now gets its click from the touch
// too, and the browser's own click that may follow is swallowed so nothing is pressed twice.
const MOVE = 22, LONG = 1200, EAT_MS = 800, EAT_PX = 40;
// what keeps the browser's own handling: text and choice fields, the stick, the fight buttons (they act on the touch)
const SKIP = 'input, textarea, select, option, #stick, .tb:not(.t-page)';
const live = new Map();
let eat = null;

export function initTaps() {
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    if (eat && performance.now() - eat.at > 60) eat = null;          // (its own click never came: a tap the browser dropped)
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('#ui') || t.closest(SKIP)) return;
    live.set(e.pointerId, { t, x: e.clientX, y: e.clientY, at: performance.now() });
  }, true);
  addEventListener('pointermove', (e) => {
    const d = live.get(e.pointerId);
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > MOVE) live.delete(e.pointerId);     // (a drag or a scroll)
  }, true);
  const drop = (e) => live.delete(e.pointerId);
  addEventListener('pointercancel', drop, true);
  addEventListener('pointerup', (e) => {
    const d = live.get(e.pointerId); if (!d) return; live.delete(e.pointerId);
    const now = performance.now(), t = d.t;
    if (now - d.at > LONG || !t.isConnected || Math.hypot(e.clientX - d.x, e.clientY - d.y) > MOVE) return;
    const b = t.closest('button'); if (b && b.disabled) return;
    eat = { x: e.clientX, y: e.clientY, at: now };
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY }));
  }, true);
  // (the browser's own click for the same tap, if it makes one: it would press the button a second time, or land on
  // whatever the first press just opened under the finger)
  addEventListener('click', (e) => {
    if (!eat || !e.isTrusted) return; const k = eat; eat = null;
    if (performance.now() - k.at < EAT_MS && Math.hypot(e.clientX - k.x, e.clientY - k.y) < EAT_PX) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

// The frame loop, and keeping the world turning while the page is out of sight.
//
// requestAnimationFrame stops as soon as a tab is hidden, a window is minimised or a phone app is sent to the
// background, so it cannot be the only clock:
//  - a tiny Web Worker ticks every 50 ms and, whenever no animation frame has come for a while, steps the world
//    without drawing it. Worker timers are not subject to the 1 s / 1 min throttling of hidden-tab timers, and the
//    music that keeps playing keeps Chrome (desktop and Android) from freezing the tab.
//  - where the page is frozen outright (iOS, Android after a while with the sound off, a sleeping laptop) the gap is
//    measured on the wall clock when it wakes and replayed at the same fixed step, several times faster than real
//    time, with the sound effects hushed: "Catching up" in the HUD (G.clock.away), skippable, then a summary.
import { G, emit } from '../state.js';
import { audio } from './audio.js';

const STEP = 1 / 120;            // the fixed physics step (the foothold physics is tuned to it)
const AWAY_CAP = 30 * 60;        // the most absent time one return will replay
const SHOW_AFTER = 2;            // seconds of backlog before the HUD says so
const BUDGET = { shown: 22, hidden: 28 };   // ms of replay per drawn frame / per background tick

export const clock = { away: 0, total: 0, snap: null, skip() { clock.away = 0; } };

export function startLoop(game, ui) {
  G.clock = clock;
  let last = performance.now(), wall = Date.now(), acc = 0, rafAt = 0;

  const elapsed = () => {
    const now = performance.now(), w = Date.now();
    let dt = (now - last) / 1000; const dw = (w - wall) / 1000;
    last = now; wall = w;
    if (dw > dt + 1 && dw < 7 * 86400) dt = dw;      // the device slept: performance.now() stood still on some systems
    return Math.max(0, dt);
  };
  const live = () => G.mode === 'play' && !!G.map && !!G.player;

  const pump = (shown) => {
    const dt = elapsed(), speed = window.HB_SPEED || 1;
    if (!live()) { clock.away = 0; clock.snap = null; }
    else if (dt > 0.25) bank(dt - 0.05);
    // the live frame, as it always was: fixed 1/120 steps, a bounded number of them, the rest dropped
    acc += Math.min(0.05, dt) * speed; let n = 0; const cap = 8 * speed;
    while (acc >= STEP && n < cap) { game.update(STEP); acc -= STEP; n++; }
    if (n >= cap) acc = 0;
    ui.frame(Math.min(0.05, dt));
    // then as much of the time spent away as the budget allows (not while a map loads: that needs the event loop)
    if (clock.away >= STEP && live() && !G.loading) {
      const t0 = performance.now(), budget = BUDGET[shown ? 'shown' : 'hidden'];
      audio.hush(true);
      try {
        while (clock.away >= STEP && performance.now() - t0 < budget && live() && !G.loading) {
          let k = 0; while (k < 24 && clock.away >= STEP) { game.update(STEP); clock.away -= STEP; k++; }
          ui.frame(k * STEP);        // events, the death screen's auto-rise and the rest of the UI keep pace
        }
      } finally { audio.hush(false); }
    }
    if (clock.away < STEP && clock.snap) finish();
  };

  const bank = (s) => {
    if (!clock.snap) { const c = G.char; clock.snap = { lvl: c.lvl, gold: c.gold, map: G.map.def.id }; clock.total = 0; }
    const add = Math.min(s, AWAY_CAP - clock.away); clock.away += add; clock.total += add;
  };
  const finish = () => {
    const s = clock.snap, c = G.char; clock.snap = null; clock.away = 0;
    if (!s || !c || clock.total < SHOW_AFTER * 5) return;
    const bits = [], lv = c.lvl - s.lvl, gold = c.gold - s.gold;
    if (lv > 0) bits.push(`+${lv} level${lv > 1 ? 's' : ''}`);
    if (gold > 0) bits.push(`+${gold} gold`);
    const m = Math.round(clock.total / 60);
    emit('toast', { text: `While you were away (${m ? m + ' min' : Math.round(clock.total) + ' s'})` + (bits.length ? ': ' + bits.join(', ') : '') });
  };

  // The next frame is asked for FIRST and each half is fenced: one exception (a draw that fails while the window comes
  // back from being minimised, a GPU hiccup) must never end the chain, or the background ticker keeps the world
  // running unseen behind a frozen picture.
  let gen = 0, errAt = 0;
  const oops = (what, e) => { const t = performance.now(); if (t - errAt > 5000) { errAt = t; console.error(what, e); } };
  const frame = (g) => {
    if (g !== gen) return;                                   // a chain that was replaced by kick()
    requestAnimationFrame(() => frame(g));
    rafAt = performance.now();
    try { pump(true); } catch (e) { oops('frame update', e); }
    try { game.render(); } catch (e) { oops('frame render', e); }
  };
  // a fresh chain when the page comes back and no frame has come for a while (some browsers drop the pending one)
  const kick = () => { if (!document.hidden && performance.now() - rafAt > 500) { const g = ++gen; requestAnimationFrame(() => frame(g)); } };
  requestAnimationFrame(() => frame(gen));
  for (const ev of ['focus', 'pageshow']) addEventListener(ev, () => setTimeout(kick, 100));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(kick, 100); });
  const tick = () => {
    if (performance.now() - rafAt <= 200) return;
    try { pump(false); } catch (e) { oops('background tick', e); }
    if (!document.hidden && performance.now() - rafAt > 1500) kick();     // shown, yet no frames: restart the chain
  };
  backgroundTicker(tick, 50);
  // a page that is about to be frozen or put away keeps its progress
  const save = () => { try { if (live()) game.save(); } catch (e) { /* not fatal */ } };
  addEventListener('beforeunload', save); addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  document.addEventListener('freeze', save);
}

function backgroundTicker(fn, ms) {
  try {
    const src = 'let t=0;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data);};';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = fn; w.onerror = () => { w.terminate(); setInterval(fn, ms); };
    w.postMessage(ms); return;
  } catch (e) { /* no workers: plain timers, throttled in the background but better than nothing */ }
  setInterval(fn, ms);
}

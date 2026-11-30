// VELSCOUR : HOLLOWBOUND — entry point.
import { G } from './state.js';
import { Renderer } from './gpu/renderer.js';
import { initInput } from './core/input.js';
import { audio } from './core/audio.js';
import { game } from './game/game.js';
import { initUI } from './ui/ui.js';
import { startLoop } from './core/loop.js';

const canvas = document.getElementById('game');
async function boot() {
  const ui = initUI();
  try { G.rd = await Renderer.create(canvas); }
  catch (e) { ui.fatal('This game needs WebGPU', String(e.message || e) + ' Use a current Chrome, Edge or Safari (iOS/macOS 26+), or Firefox on Windows.'); return; }
  G.game = game; window.HOLLOWBOUND = { G, game };
  // The GPU device can be lost (a driver reset while the window was minimised, the GPU process restarting): the
  // picture would stay frozen for good while the world plays on. Save, reload, and step straight back in.
  G.rd.onLost = (info) => {
    if (info && info.reason === 'destroyed') return;
    try { if (G.mode === 'play' && G.char) { game.save(); if (G.char.slot && G.char.slot !== 'dev') sessionStorage.setItem('hb_resume', G.char.slot); } } catch (e) { /* reload anyway */ }
    setTimeout(() => location.reload(), 300);
  };
  initInput(); audio.init();
  const fit = () => game.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, G.settings.quality >= 1 ? 2 : 1.25));
  addEventListener('resize', fit); addEventListener('orientationchange', fit); fit();
  await game.boot();
  ui.ready();
  // dev: ?cls=paladin[&lvl=12][&map=wilds_1][&auto=1][&speed=4] starts straight into a test hero ('dev' save slot; see ui.js ready())
  const q = new URLSearchParams(location.search); if (q.get('speed')) window.HB_SPEED = +q.get('speed');
  startLoop(game, ui);
}
boot();

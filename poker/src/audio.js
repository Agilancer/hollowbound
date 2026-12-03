// VELSCOUR : GRAVE HAND — sound. The effects are Hollowbound's own foley (src/core/foley.js: struck oak, iron, a bell,
// breath), rendered on first use; the music is the shared pack, a track at a time.
import { render, FOLEY, SR } from '../../src/core/foley.js';

let ctx = null, out = null, muted = false, song = null, songKey = null, want = null;
const BUF = new Map();
const ALIAS = { place: ['ui_close', 1.5, 1.15], tick: ['coin', 0.8, 1], note2: ['note', 1, 1.26], burn: ['fire', 0.7, 1.2] };
const MUSIC = {
  title: ['title_frozen_hearts'], road: ['ambient_1', 'ambient_3', 'ambient_5', 'light_2'], deep: ['dark_1', 'dark_3', 'ambient_8'], camp: ['light_1', 'light_4'],
  fight: ['action_1', 'action_2', 'action_3'], boss: ['action_4', 'action_5'],
};

export function unlock() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.9; out.connect(ctx.destination); } catch (e) { return; } }
  if (ctx.state === 'suspended') ctx.resume();
  if (want && !song) music(want);
}
export function setMute(m) { muted = !!m; if (out) out.gain.value = muted ? 0 : 0.9; if (song) song.muted = muted; }

export function sfx(name, o = {}) {
  if (!ctx || muted) return;
  let vol = o.vol || 1, rate = o.rate || 1;
  if (ALIAS[name]) { const a = ALIAS[name]; name = a[0]; vol *= a[1]; rate *= a[2]; }
  const F = FOLEY[name]; if (!F) return;
  const v = Math.floor(Math.random() * F.n), key = name + v;
  let b = BUF.get(key);
  if (!b) { const x = render(name, v); if (!x) return; b = ctx.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); BUF.set(key, b); }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol; s.connect(g); g.connect(out); s.start();
}

/** Play a set of tracks (null: quiet). Keeps playing if the set is already on. */
export function music(key) {
  want = key;
  if (key === songKey && song) return;
  if (song) { const old = song; let v = old.volume; const t = setInterval(() => { v -= 0.05; if (v <= 0) { clearInterval(t); old.pause(); } else old.volume = v; }, 60); song = null; }
  songKey = key;
  if (!key || !ctx) { songKey = null; return; }
  const list = MUSIC[key], a = new Audio(`../assets/audio/music/${list[Math.floor(Math.random() * list.length)]}.mp3`);
  a.loop = true; a.volume = key === 'fight' || key === 'boss' ? 0.3 : 0.38; a.muted = muted;
  a.play().catch(() => { if (song === a) { song = null; songKey = null; } });
  song = a;
}

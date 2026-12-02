// The coach: first-time hints (game/tips.js) as one small card over the hotbar, one at a time. It names the controls
// the player is holding (keys as bound, pad buttons, or the touch controls), waits while a window or a talk is up,
// and goes on its own after a while or at a click.
import { G } from '../state.js';
import { keyLabels, PAD_GLYPH, lastDevice } from '../core/input.js';
import { h, U, esc, sfx, setCls } from './dom.js';

const TOUCH = { move: 'the stick', up: 'stick up', down: 'stick down', jump: 'Jump', attack: 'Attack', dodge: 'Roll', interact: 'the hand button', potion: 'the red flask', mpotion: 'the blue flask', auto: 'AUTO', madness: 'the skull button', smite: 'the lightning button', hearth: 'the hearthstone button',
  skillkeys: 'the skill ring', inv: 'the bag button', skills: 'the book button', deeds: 'the Deeds button' };
const PADX = { move: 'the left stick', up: '↑', down: '↓', skillkeys: 'B · RB · RT · LT (hold LB for four more)', inv: 'Start', skills: 'Start', deeds: 'Start', dodge: 'the right stick ← →' };
const cap = (x) => `<kbd class="ck">${esc(x)}</kbd>`;
const KB = { move: () => [keyLabels('left').split(' / ')[0], keyLabels('right').split(' / ')[0]].filter(Boolean).map(cap).join(' '), skillkeys: () => cap(keyLabels('s1').split(' / ')[0]) + ' to ' + cap(keyLabels('s8').split(' / ')[0]) };
let el = {}, queue = [], cur = null, life = 0, rest = 0;
// LIFE: how long a card stays. GAP: the pause before the next waiting card comes up. Without it a pressed "Got it" was
// followed at once by the next card in the same place, and the press looked as if it had missed.
const LIFE = 11, GAP = 1.6;

function words(text) {
  const touch = document.body.classList.contains('touch'), pad = !touch && lastDevice() === 'pad';
  return esc(text).replace(/\{(\w+)\}/g, (m, a) => {
    if (touch) return `<b>${TOUCH[a] || a}</b>`;
    if (pad) { const g = PADX[a] || PAD_GLYPH[a]; return g ? `<span class="ck pad">${esc(g)}</span>` : a; }
    if (KB[a]) return KB[a]();
    const k = keyLabels(a); return k ? cap(k.split(' / ')[0]) : a;
  });
}
function show(t) {
  cur = t; life = LIFE; el.head.textContent = t.head; el.text.innerHTML = words(t.text);
  el.root.classList.remove('hide', 'in'); void el.root.offsetWidth; el.root.classList.add('in'); sfx('ui_open', { vol: 0.5 });
}
function next() { if (cur) rest = GAP; cur = null; el.root.classList.add('hide'); }
export function initCoach(root) {
  el.head = h('b.coach-h'); el.text = h('p.coach-t'); el.bar = h('i');
  el.root = h('div#coach.hide', { role: 'status' }, h('span.coach-rune'), h('div.coach-b', el.head, el.text), h('button.coach-x', { type: 'button', 'aria-label': 'Got it' }, 'Got it'), h('span.coach-bar', el.bar));
  // (the whole card puts it away, not only its button: a thumb that lands on the words is not a miss)
  el.root.addEventListener('click', () => { if (!cur) return; sfx('ui_click'); next(); });
  root.put(el.root);
}
export function coachEvent(e) {
  if (e.type === 'tip') { if (e.id === 'riposte' || e.id === 'death') queue.unshift(e); else queue.push(e); if (queue.length > 4) queue.length = 4; }
  else if (e.type === 'started') { queue.length = 0; next(); rest = 0; }
}
export function coachFrame(dt) {
  if (G.mode !== 'play') return;
  const quiet = U.blocking() || G.loading || G.bossFight;
  setCls(el.root, 'wait', (quiet || U.anyOpen()) && !!cur);
  if (cur) { if (!quiet && !U.anyOpen()) life -= dt; el.bar.style.width = Math.max(0, life / LIFE * 100).toFixed(1) + '%'; if (life <= 0) next(); return; }
  if (rest > 0) { rest -= dt; return; }
  if (queue.length && !quiet && !U.anyOpen() && !G.player.dead) show(queue.shift());
}

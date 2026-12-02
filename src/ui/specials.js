// The three specials over the menu row (game/specials.js): MADNESS, SMITE, the HEARTHSTONE. Each is the kit's gemmed
// boss with a ring that fills round it; lit bronze and a slow ember pulse when it can be pressed. Also the one place
// the WORLD is clicked: an armed smite falls where you point, and vermin (game/critters.js) are caught under the finger.
import { G } from '../state.js';
import { h, U, ICON, setCls, setVar, setText, sfx } from './dom.js';
import { keyCap } from './hud.js';
import { state, use, aimAt, smiteArmed, MAD, HEARTH } from '../game/specials.js';
import { catchAt } from '../game/critters.js';
import { tip } from '../game/tips.js';

const DEF = [
  ['madness', 'slot_skull', 'Madness', `MADNESS: double damage and half again your speed for ${MAD.dur} seconds. Fills as you fight.`],
  ['smite', 'school_lightning', 'Smite', 'SMITE: arm it, then click or tap where the heavens should strike. Fills with your kills.'],
  ['hearth', 'home', 'Hearth', `HEARTHSTONE: stand still ${HEARTH.channel} seconds and it carries you to town, and from town back again.`],
];
const el = {};

export function initSpecials(root) {
  el.root = h('div#specials');
  for (const [id, icon, name, title] of DEF) {
    const st = h('small.spc-st'), b = h('button.spc.spc-' + id, { type: 'button', title, 'aria-label': name }, h('i.spc-ring'), h('img', { src: ICON(icon), draggable: false }), st, keyCap(id));
    b.addEventListener('click', (e) => { e.stopPropagation(); if (use(id)) sfx('ui_click'); b.blur(); });
    el[id] = { b, st }; el.root.put(b);
  }
  root.put(el.root);
  // the world under the pointer: an armed smite, or something small and red
  const cv = document.getElementById('game');
  cv.addEventListener('pointerdown', (e) => { if (e.button > 0 || G.mode !== 'play') return; if (aimAt(e.clientX, e.clientY)) return; catchAt(e.clientX, e.clientY); });
}

export function specialsFrame() {
  const s = state(); if (!s) return;
  const seen = G.char.lvl >= 3 || G.char.kills >= 12;                       // not in a new hero's first minute
  setCls(el.root, 'hide', !seen);
  if (!seen) return;
  for (const [id] of DEF) {
    const x = s[id], e = el[id];
    setVar(e.b, '--p', Math.round(x.v * 100) + '%'); setCls(e.b, 'ready', x.ready); setCls(e.b, 'on', x.on);
    let t = x.ready ? 'READY' : Math.floor(x.v * 100) + '%';
    if (id === 'madness' && x.on) t = x.left + 's';
    else if (id === 'smite' && x.on) t = 'AIM';
    else if (id === 'hearth') { if (x.on) { t = '...'; setVar(e.b, '--p', Math.round(x.k * 100) + '%'); } else if (x.back) t = 'RETURN'; else if (!x.ready && x.v < 1) t = x.left > 90 ? Math.ceil(x.left / 60) + 'm' : x.left + 's'; else if (!x.ready) t = 'HOME'; }
    setText(e.st, t);
  }
  setCls(document.body, 'aiming', smiteArmed());
  if (G.map && G.map.critters && G.map.critters.some((c) => c.t > 1.5 && !c.gone && Math.abs(c.x - G.player.x) < 700)) tip('critter');
}

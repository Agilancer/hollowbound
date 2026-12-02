// The heads-up display: status bar, quick slots, minimap, buffs, quest tracker, party
// frames, boss bar, toasts, banners, the loading fade and the talk / enter prompts.
import { G } from '../state.js';
import { press, release, PAD_GLYPH, keyLabel } from '../core/input.js';
import { DODGE, POTION_CD } from '../game/game.js';
import { HAND } from '../game/combat.js';
import { SKILLS, CLASSES, xpToNext, manaCost, cooldown } from '../data/game.js';
import { rageCost } from '../data/velscour/skills.js';
import { rarityColor } from '../game/items.js';
import { h, U, A, ICON, clear, esc, fmt, sfx, setText, setCls, setVar } from './dom.js';
import { paintSkill } from './icons.js';
import { initTicker, tickLine, tickHeadline, tickerOn, tickerClear } from './ticker.js';

let el = {}, slotViews = [], mm = null, tAcc = { mm: 0, slow: 0, mid: 0 };
// the menu row. A button joins it when its window first has something to say (a new hero is not handed nine at once);
// the keys open every window from the start. [id, name, icon, shown(char)]
const MENU = [['inv', 'Bag', 'pack'], ['char', 'Hero', 'view3'], ['skills', 'Skills', 'book'],
  ['quests', 'Quests', 'journal', (c) => Object.keys(c.quests.active).length + Object.keys(c.quests.done).length > 0],
  ['map', 'Map', 'map', (c) => (c.visited || []).length > 1],
  ['party', 'Party', 'talk', (c) => c.lvl >= 4 || G.party.length > 0 || G.actors.some((a) => a.inParty)],
  ['guild', 'Guild', 'home', (c) => c.lvl >= 8 || !!c.guild],
  ['bestiary', 'Bestiary', 'slot_skull', (c) => (c.kills || 0) > 0],
  ['deeds', 'Deeds', 'quest', (c) => Object.keys(c.deeds || {}).length > 0],
  ['menu', 'Menu', 'settings']];
/** A key cap that follows the player's bindings (Menu > Controls): the action's first key. */
export const keyCap = (action, cls = 'key') => h('span.' + cls, { data: { act: action } }, keyLabel(action));
/** Write every key cap again (after a rebind). */
export function paintKeys() { for (const k of document.querySelectorAll('#ui [data-act]')) { const t = keyLabel(k.dataset.act); if (k.textContent !== t) k.textContent = t; } for (const [id, name] of MENU) { const b = el.mbtn && el.mbtn[id]; if (b) b.title = `${name} (${keyLabel(id)})`; } }

// ------------------------------------------------------------------ quick slots (shared with the touch pad)
/** A skill button view. idx(): -1 = the attack skill, 0..7 = bar slot. */
export function makeSlot(idx, key, cls = '') {
  const ic = h('span.ic'), cd = h('span.cd'), cdn = h('span.cdn'), root = h('button.slot' + (cls ? '.' + cls : ''), { type: 'button' }, ic, cd, cdn, key ? keyCap(key) : null);
  const v = { el: root, ic, cd, cdn, idx: typeof idx === 'function' ? idx : () => idx, id: undefined };
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (!SKILLS[id]) return; const i = v.idx(); if (i < 0) G.game.setBasic(id); else G.game.setBar(i, id); sfx('equip'); });
  slotViews.push(v); return v;
}
/** A gamepad button glyph, shown instead of the key letter while the pad is in hand (body.pad). */
export function padTag(action) { const g = PAD_GLYPH[action]; if (!g) return null; const m = g.match(/^LB\+(.+)$/); return h('span.pk', { data: { g: m ? m[1] : g } }, m ? h('small', 'LB') : null, m ? m[1] : g); }
export function skillCost(sk) { const P = G.player; return P.cls === 'barbarian' ? rageCost(sk) : manaCost(sk, Math.max(1, G.char.ranks[sk.id] || 1)); }
function updateSlots() {
  const c = G.char, P = G.player;
  for (const v of slotViews) {
    const i = v.idx(), id = (i < 0 ? c.basic : c.bar[i]) || null, sk = id ? SKILLS[id] : null;
    if (id !== v.id) { v.id = id; paintSkill(v.ic, sk); setCls(v.el, 'empty', !sk); v.el.title = sk ? sk.name : ''; }
    if (!sk) { setVar(v.cd, '--p', '0%'); setText(v.cdn, ''); continue; }
    const cd = P.cd[id] || 0, tot = cooldown(sk) || 1;
    setVar(v.cd, '--p', cd > 0 ? Math.min(100, Math.ceil(cd / tot * 50) * 2) + '%' : '0%');
    setText(v.cdn, cd > 0.15 ? (cd >= 9.5 ? String(Math.ceil(cd)) : cd.toFixed(1)) : '');
    setCls(v.el, 'dim', P.mp < skillCost(sk) || P.dead);
  }
}
export function hold(elm, action, also) {
  const up = (e) => { if (elm._h) { elm._h = false; release(action); if (also) release(also); elm.classList.remove('held'); } };
  elm.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); try { elm.setPointerCapture(e.pointerId); } catch {} elm._h = true; press(action); if (also) press(also); elm.classList.add('held'); });
  elm.addEventListener('pointerup', up); elm.addEventListener('pointercancel', up); elm.addEventListener('lostpointercapture', up);
  elm.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ------------------------------------------------------------------ build
export function initHud(root) {
  const bar = (cls, lab) => { const fill = h('i'), txt = h('span.bt'), l = h('span.bl', lab); return { root: h('div.gbar.' + cls, fill, l, txt), fill, txt, l }; };
  el.hp = bar('hp', 'HP'); el.mp = bar('mp', 'MP');
  el.lv = h('div.lv', h('small', 'Lv'), h('b', '1')); el.name = h('div.who-name'); el.cls = h('div.who-cls');
  const atk = makeSlot(-1, 'attack', 'atk'); hold(atk.el, 'attack'); atk.el.put(padTag('attack'));
  const slots = h('div.slots', atk.el);
  for (let i = 0; i < 8; i++) { const s = makeSlot(i, 's' + (i + 1), i >= 4 ? 'pg2' : 'pg1'); hold(s.el, 's' + (i + 1)); s.el.put(padTag('s' + (i + 1))); slots.put(s.el); }
  const pot = (kind, key, img) => { const n = h('span.cnt', '0'), cd = el['potcd_' + kind] = h('span.cd'); const b = h('button.pot.' + kind, { type: 'button', title: kind === 'hp' ? 'Blood Draught' : 'Wit Tincture', onclick: () => G.game.usePotion(kind) }, h('img', { src: A('ui/' + img), draggable: false }), cd, n, keyCap(key), padTag(kind === 'hp' ? 'potion' : 'mpotion')); el['pot_' + kind] = n; el['potb_' + kind] = b; return b; };
  el.auto = h('button#auto', { type: 'button', title: `Auto-play: quests, hunts and loots for you. Playing by hand pays ${Math.round((HAND.xp - 1) * 100)}% more experience and gold.`, onclick: () => G.game.toggleAuto() }, h('span.auto-rune'), h('b', 'AUTO'), h('small.auto-hand', `by hand +${Math.round((HAND.xp - 1) * 100)}%`), keyCap('auto'), padTag('auto'));
  // the roll: its cooldown sweeps like a skill's
  el.dodgeCd = h('span.cd'); el.dodge = h('button.pot.dodge', { type: 'button', title: 'Dodge roll: nothing can hurt you mid-roll' }, h('img', { src: ICON('dodge'), draggable: false }), el.dodgeCd, keyCap('dodge'), padTag('dodge')); hold(el.dodge, 'dodge');
  el.gold = h('span.gold-n', '0');
  el.xpFill = h('i'); el.xpTxt = h('span');
  el.bar = h('div#bar',
    h('div.who', el.lv, h('div.who-t', el.name, el.cls)),
    h('div.bars', el.hp.root, el.mp.root),
    slots,
    h('div.pots', el.dodge, pot('hp', 'potion', 'potion_red.png'), pot('mp', 'mpotion', 'potion_blue.png')),
    el.auto);
  el.xp = h('div#xp', el.xpFill, el.xpTxt);
  el.menu = h('div#menu', h('div.gold', h('img', { src: ICON('gold'), draggable: false }), el.gold));
  el.badges = {}; el.mbtn = {};
  for (const [id, name, ic] of MENU) {
    const badge = h('span.badge'); el.badges[id] = badge;
    const b = el.mbtn[id] = h('button.mbtn.m-' + id, { type: 'button', title: `${name} (${keyLabel(id)})`, 'aria-label': name, onclick: () => { sfx('ui_click'); b.classList.remove('fresh'); document.body.classList.remove('menu-open'); U.toggleWin(id); } }, h('img', { src: ICON(ic), draggable: false }), keyCap(id, 'mk'), h('span.ml', name), badge);
    el.menu.put(b);
  }
  // minimap
  el.mmName = h('div.mm-name'); el.mmStreet = h('div.mm-street'); el.mmCanvas = h('canvas', { width: 380, height: 168 });
  el.mm = h('div#mm', { onclick: () => U.toggleWin('map'), title: 'World map (M)' }, h('div.mm-title', el.mmName, el.mmStreet), el.mmCanvas);
  el.buffs = h('div#buffs'); el.tracker = h('div#tracker', { onclick: () => U.openWin('quests') }); el.party = h('div#party');
  el.bossName = h('div.boss-name'); el.bossFill = h('i'); el.bossPct = h('span');
  // the cast bar under the boss bar (raid.js): the ability, its countdown, and for great casts the break meter
  el.castFill = h('i'); el.castBrk = h('em'); el.castName = h('b'); el.castTime = h('span');
  el.bossCast = h('div.boss-cast.hide', el.castFill, el.castBrk, el.castName, el.castTime);
  el.bossInfo = h('div.boss-info'); el.raidMark = h('div.raid-mark.hide');
  el.boss = h('div#boss.hide', el.bossName, h('div.boss-bar', el.bossFill, el.bossPct), el.bossCast, el.bossInfo, el.raidMark);
  el.callHead = h('b'); el.callRest = h('span'); el.callout = h('div#callout.hide', el.callHead, el.callRest);
  el.bossSub = h('div#bosssub.hide');
  el.comboN = h('b'); el.comboL = h('small', 'FLAWLESS'); el.comboT = h('i');
  el.combo = h('div#combo.hide', el.comboN, el.comboL, el.comboT);
  el.toasts = h('div#toasts'); el.flourish = h('div#flourish.hide'); el.taunt = h('div#taunt.hide');
  el.guide = h('div#guide.hide', h('i')); root.put(el.guide);
  el.hint = h('button#hint.hide', { type: 'button', onclick: () => { const po = G.game.portalNear(); if (el.hint._portal && po) G.game.usePortal(po); else G.game.interact(); } });
  // replaying time spent in the background (core/loop.js)
  el.awayTxt = h('span.away-t');
  el.away = h('div#away.hide', h('span.away-rune'), el.awayTxt, h('button.away-skip', { type: 'button', title: 'Stop catching up and carry on from here', onclick: () => G.clock && G.clock.skip() }, 'Skip'));
  el.fade = h('div#fade', h('div.fade-in', h('div.fade-rune'), el.fadeName = h('div.fade-name'), h('div.fade-sub', 'travelling')));
  el.root = h('div#hud.hide', el.mm, el.buffs, el.tracker, el.party, el.boss, el.callout, el.bossSub, el.combo, el.toasts, el.flourish, el.taunt, el.hint, el.away, el.menu, el.bar, el.xp);
  root.put(el.root, el.fade); initTicker(root);
  U.toast = toast; U.flourish = flourish; U.paintKeys = paintKeys; U.hudShow = (on) => el.root.classList.toggle('hide', !on);
  U.refreshHud = () => { last.sig = last.party = last.buffs = null; };
}

// ------------------------------------------------------------------ toasts and banners
function toast(text, kind, rarity) {
  const t = h('div.toast' + (kind ? '.' + kind : ''), { text });
  if (kind === 'item' && rarity != null) t.style.color = rarityColor(rarity);
  el.toasts.put(t); while (el.toasts.children.length > 4) el.toasts.firstChild.remove();
  setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
}
// toasts ride the notice bar when it is on (ui/ticker.js); the big centre banners keep level-ups, quest completions and bosses
const TOAST_KIND = { quest: 'quest', boss: 'warn', item: 'loot', loot: 'loot', warn: 'warn', auto: 'auto', info: 'info' };
function tickToast(e) {
  const text = String(e.text || '');
  if (/^Quest complete:/i.test(text)) return tickerOn();          // (the Quest Complete banner says it)
  return tickLine(text, TOAST_KIND[e.kind] || null, e.kind === 'item' && e.rarity != null ? rarityColor(e.rarity) : null);
}
const fq = []; let fBusy = false;
function flourish(title, sub, cls = '', ms = 2300) { fq.push({ title, sub, cls, ms }); if (fq.length > 4) fq.splice(0, fq.length - 4); if (!fBusy) nextFlourish(); }
function nextFlourish() {
  const f = fq.shift(); if (!f) { fBusy = false; el.flourish.classList.add('hide'); return; }
  fBusy = true; el.flourish.className = f.cls; clear(el.flourish).put(h('div.fl-rule'), h('div.fl-title', f.title), f.sub ? h('div.fl-sub', f.sub) : null, h('div.fl-rule'));
  void el.flourish.offsetWidth; el.flourish.classList.add('show'); setTimeout(nextFlourish, f.ms);
}
let tauntT = 0;
function taunt(lines, lvl) {
  clear(el.taunt).put(h('div.ta-who', 'Velscour, the Demon Lord'), lines.filter(Boolean).map((l) => h('div.ta-line', l.trim())));
  el.taunt.classList.remove('hide', 'show'); void el.taunt.offsetWidth; el.taunt.classList.add('show');
  clearTimeout(tauntT); tauntT = setTimeout(() => el.taunt.classList.add('hide'), 4600);
}

export function hudEvent(e) {
  switch (e.type) {
    case 'started': el.root.classList.remove('hide'); last.sig = last.party = last.buffs = null; mm = null; identity(); menuRow(true); break;
    case 'loading': if (e.on) { setText(el.fadeName, e.name || ''); el.fade.classList.add('on'); } else el.fade.classList.remove('on'); break;
    case 'mapChanged': mm = null; tickerClear(); break;
    case 'comboEnd': emit_notice(`${e.n} flawless hits`, `+${fmt(e.gold)} gold` + (e.hand ? ' (doubled: by your own hand)' : '')); break;
    case 'deed': { const d = e.d, bits = [d.title ? `Title: ${d.title}` : '', d.gold ? `+${fmt(d.gold)} gold` : '', d.metal ? `+${d.metal} starmetal` : ''].filter(Boolean).join('  ·  '); flourish(d.name, 'A deed is written' + (bits ? '  ·  ' + bits : ''), 'gold deed', 2800); tickHeadline('Deed', d.name, 'quest'); sfx('quest_done'); if (el.mbtn.deeds && !U.isOpen('deeds')) el.mbtn.deeds.classList.add('fresh'); break; }
    case 'toast': if (G.bossFight && e.kind !== 'boss' && e.kind !== 'item') { G.events.push({ type: 'chat', chan: 'sys', text: String(e.text).replace(/<[^>]*>/g, '') }); break; }      // (a boss fight's ticker carries the fight only)
      if (!tickToast(e)) toast(e.text, e.kind, e.rarity); break;
    case 'notice': if (e.kind === 'warn' && G.bossFight) callout(e.head || e.text, e.rest || '');
      if (!tickHeadline(e.head || e.text, e.rest || '', e.kind)) toast((e.head || e.text) + (e.rest ? ' — ' + e.rest : ''), e.kind === 'warn' ? 'boss' : e.kind === 'quest' ? 'quest' : null); break;
    case 'auto': if (!e.on && !G.bossFight) tickLine('Auto-play off: the hero is yours again.', 'auto'); break;
    case 'levelUp': flourish('Level ' + e.lvl, 'You grow stronger. A skill point is yours to spend.', 'gold'); identity(); break;
    case 'taunt': setTimeout(() => taunt(e.lines || [], e.lvl), 1500); break;
    case 'quest': last.sig = null; if (e.what === 'done') flourish('Quest Complete', e.q ? e.q.name : '', 'gold'); break;
    case 'roomCleared': if (!tickHeadline('Room Cleared', 'The way onward is open.', 'quest')) flourish('Room Cleared', 'The way onward is open.', 'pale', 1900); break;
    case 'bossSpawn': tickerClear(); flourish(e.name, 'A great foe stirs', 'blood', 2600); break;
    case 'bossDown': flourish(e.name, 'has fallen', 'gold', 2600); break;
    case 'rareDrop': if (e.item && !tickHeadline('Rare find', e.item.name, 'loot', rarityColor(e.item.rarity))) toast('Rare find: ' + e.item.name, 'item', e.item.rarity); break;
    case 'party': last.party = null; break;
    case 'skills': identity(); break;
  }
}
function identity() {
  const c = G.char; if (!c) return; const C = CLASSES[c.cls];
  setText(el.name, c.name); setText(el.cls, C.name + (c.guild ? '  ·  <' + c.guild.name + '>' : '')); el.cls.style.color = C.color;
  const rage = c.cls === 'barbarian'; el.mp.root.classList.toggle('rage', rage); setText(el.mp.l, rage ? 'RAGE' : 'MP');
}

// ------------------------------------------------------------------ frame
const last = {};
// a mechanic's warning, big and still, under the boss bar: the ticker keeps the history, this is the call to act now
let callT = 0;
function callout(head, rest) {
  setText(el.callHead, String(head).toUpperCase()); setText(el.callRest, rest || '');
  el.callout.classList.remove('hide', 'go'); void el.callout.offsetWidth; el.callout.classList.add('go');
  document.body.classList.add('calling'); clearTimeout(callT); callT = setTimeout(() => { el.callout.classList.add('hide'); document.body.classList.remove('calling'); }, 1700); sfx('warn');
}
const emit_notice = (head, rest) => { if (!tickHeadline(head, rest, 'loot')) toast(head + ' · ' + rest, 'item'); };
let measT = 0;
export function hudFrame(dt) {
  const P = G.player, c = G.char; if (!P || !c || G.mode !== 'play') return;
  document.body.classList.toggle('bossfight', !!G.bossFight);
  // the boss's lines as a subtitle: after the callout has had its say, never the same line twice in a minute
  { const b = G.bossFight && shownBoss, say = b && b.say, seen = el.bossSub._seen || (el.bossSub._seen = new Map());
    if (say && say !== el.bossSub._last) { el.bossSub._last = say; if (G.time - (seen.get(say) ?? -1e9) > 60) { seen.set(say, G.time); el.bossSub._q = say; } }
    if (el.bossSub._q && !document.body.classList.contains('calling') && !(el.bossSub._t > 0)) { setText(el.bossSub, '\u201C' + el.bossSub._q + '\u201D'); el.bossSub._q = null; el.bossSub.classList.remove('hide', 'out'); el.bossSub._t = 3; }
    if (el.bossSub._t > 0) { el.bossSub._t -= dt; if (el.bossSub._t < 0.5) el.bossSub.classList.add('out'); if (el.bossSub._t <= 0) el.bossSub.classList.add('hide'); } }
  // how much of the screen's foot the bar covers (the camera keeps the ground above it)
  if ((measT -= dt) <= 0) { measT = 1; const r = el.bar.getBoundingClientRect(); if (document.body.classList.contains('touch')) G.hudPx = 34; else if (r.height) G.hudPx = Math.max(40, innerHeight - r.top); }      // (on a phone the status plate sits at the top: only the thumbs are down there)
  { const C = G.combo, on = !!(C && C.n >= 5 && C.t > 0); setCls(el.combo, 'hide', !on);
    if (on) { if (el.combo._n !== C.n) { el.combo._n = C.n; setText(el.comboN, String(C.n)); el.combo.dataset.tier = C.n >= 100 ? 4 : C.n >= 50 ? 3 : C.n >= 25 ? 2 : 1; el.combo.classList.remove('pop'); void el.combo.offsetWidth; el.combo.classList.add('pop'); }
      setVar(el.comboT, '--w', Math.round(C.t / 2.6 * 100) + '%'); } }
  // status
  const hp = Math.max(0, Math.ceil(P.hp)), mp = Math.floor(P.mp);
  setVar(el.hp.fill, '--w', Math.round(P.hp / P.maxHp * 200) / 2 + '%'); setText(el.hp.txt, hp + ' / ' + P.maxHp);
  setVar(el.mp.fill, '--w', Math.round(P.mp / Math.max(1, P.maxMp) * 200) / 2 + '%'); setText(el.mp.txt, mp + ' / ' + P.maxMp);
  setCls(el.hp.root, 'low', P.hp < P.maxHp * 0.25);
  setText(el.lv.lastChild, String(c.lvl));
  const need = xpToNext(c.lvl), xp = Math.min(1, c.xp / need);
  setVar(el.xpFill, '--w', Math.round(xp * 1000) / 10 + '%'); setText(el.xpTxt, 'EXP ' + (xp * 100).toFixed(1) + '%');
  setText(el.pot_hp, String(c.potions.hp || 0)); setText(el.pot_mp, String(c.potions.mp || 0));
  setCls(el.potb_hp, 'none', !(c.potions.hp > 0)); setCls(el.potb_mp, 'none', !(c.potions.mp > 0) || c.cls === 'barbarian');
  setText(el.gold, fmt(c.gold)); setCls(el.auto, 'on', G.auto);
  const away = G.clock ? G.clock.away : 0; setCls(el.away, 'hide', !(away > 2));
  if (away > 2) { const s = Math.ceil(away); setText(el.awayTxt, `Catching up on time away · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
  setText(el.badges.skills, c.sp > 0 ? String(c.sp) : ''); setCls(el.badges.skills, 'on', c.sp > 0); setCls(el.badges.skills.parentNode, 'pulse', c.sp > 0 && !c.autoSkills); setCls(document.body, 'has-sp', c.sp > 0 && !c.autoSkills);
  updateSlots();
  { const cd = P.dodgeCd > 0 ? P.dodgeCd : 0; setVar(el.dodgeCd, '--p', cd > 0 ? Math.min(100, Math.ceil(cd / DODGE.cd * 25) * 4) + '%' : '0%'); setCls(el.dodge, 'rolling', P.dodgeT > 0);
    const sw = (e, t, of) => setVar(e, '--p', t > 0 ? Math.min(100, Math.ceil(t / of * 25) * 4) + '%' : '0%'); sw(el.potcd_hp, P.potT || 0, POTION_CD.hp); sw(el.potcd_mp, P.mpotT || 0, POTION_CD.mp); }
  pinHint(); pinGuide();
  tAcc.mm += dt; if (tAcc.mm >= 0.1) { tAcc.mm = 0; drawMinimap(); party(false); bossBar(); buffs(); }
  castBar();
  tAcc.slow += dt; if (tAcc.slow >= 0.5 || last.sig === null || last.party === null) { tAcc.slow = 0; tracker(); party(true); identityCheck(); menuRow(false); findHint(); guide = G.game.questGuide ? G.game.questGuide() : null; trackerUnder(); }
}
// which menu buttons the hero has grown into; one that arrives while you play glows until it is opened
let menuSig = null;
function menuRow(first) {
  const c = G.char; if (!c) return; let sig = '';
  for (const [id, , , shown] of MENU) sig += !shown || shown(c) ? '1' : '0';
  if (sig === menuSig && !first) return;
  MENU.forEach(([id], i) => { const b = el.mbtn[id], on = sig[i] === '1'; if (!first && on && menuSig && menuSig[i] === '0') b.classList.add('fresh'); if (first) b.classList.remove('fresh'); b.classList.toggle('gone', !on); });
  menuSig = sig;
}
let idSig = '';
function identityCheck() { const c = G.char, s = c.name + c.cls + (c.guild ? c.guild.name : ''); if (s !== idSig) { idSig = s; identity(); } }

// talk / enter prompt, pinned over the thing it is about
let hintTarget = null;
function findHint() {
  const P = G.player, M = G.map; hintTarget = null; if (!M || P.dead || G.loading || G.bossFight) return;      // (no greet prompts over a boss fight)
  let best = null, bd = 150;
  for (const a of G.actors) { if (a === P || a.dead) continue; if (a.kind !== 'npc' && !(a.kind === 'hero' && a.fake)) continue; const d = Math.abs(a.x - P.x) + Math.abs(a.y - P.y) * 1.5 + (a.kind === 'hero' ? 40 : 0) - (a.kind === 'npc' && (a.mark === 'bulb' || a.mark === 'done') ? 110 : 0); if (d < bd) { bd = d; best = a; } }      // someone with a quest for you wins over a passer-by
  const po = G.game.portalNear();
  const ch = G.game.chestNear();
  if (best && best.kind === 'npc') hintTarget = { a: best, text: 'Talk', key: keyLabel('interact'), sub: best.name };
  else if (ch) hintTarget = { a: { x: ch.x, y: ch.y, h: 62 }, text: 'Open', key: keyLabel('interact'), sub: 'Storage chest' };
  else if (po) hintTarget = { po, text: po.dungeon ? 'Enter' : 'Enter', key: keyLabel('up'), sub: po.label, portal: true };
  else if (best && bd < 90 && !G.actors.some(m => m.kind === 'mob' && !m.dead && m.aggro === P)) hintTarget = { a: best, text: 'Greet', key: keyLabel('interact'), sub: best.name };      // no small talk mid-fight
}
// the way to your quest: an arrow over the portal (or person) you need, or at the screen's edge pointing to it
let guide = null;
function pinGuide() {
  const g = guide, t = g && (g.portal || g.actor); let on = !!t && !U.blocking() && !G.loading && !G.player.dead;
  if (on && g.actor && g.actor.mark) { const [x, y] = G.game.toScreen(g.actor.x, g.actor.y); if (x > 0 && x < innerWidth && y > 0 && y < innerHeight) on = false; }      // its own ! or ? already says so
  setCls(el.guide, 'hide', !on); if (!on) return;
  const [x, y] = G.game.toScreen(t.x, t.y - (g.portal ? 190 : (t.h || 100) + 60));
  const top = 96, bot = innerHeight - (G.hudPx || 100) - 40, l = 46, r = innerWidth - 46;
  const inside = x > l && x < r && y > top && y < bot, X = Math.round(Math.max(l, Math.min(r, x))), Y = Math.round(Math.max(top, Math.min(bot, y)));
  const ang = inside ? 90 : Math.round(Math.atan2(y - Y, x - X) * 180 / Math.PI);
  const sig = X + ',' + Y + ',' + ang + inside; if (el.guide._s === sig) return; el.guide._s = sig;
  setCls(el.guide, 'edge', !inside);
  el.guide.style.transform = `translate(${X}px,${Y}px) rotate(${ang}deg)`;
}
function pinHint() {
  const t = hintTarget, on = !!t && !U.blocking(); setCls(el.hint, 'hide', !on); setCls(document.body, 'can-act', on); if (!on) return;
  const sig = t.key + t.text + t.sub; if (el.hint._s !== sig) { el.hint._s = sig; el.hint._portal = !!t.portal; const pk = t.portal ? '↑' : 'Y'; el.hint.innerHTML = `<kbd class="kb">${esc(t.key)}</kbd><span class="pk" data-g="${pk}">${pk}</span><span class="tapk">Tap</span> <b>${t.text}</b> <em>${esc(t.sub || '')}</em>`; }
  const [x, y] = t.a ? G.game.toScreen(t.a.x, t.a.y - (t.a.h || 100) - 26) : G.game.toScreen(t.po.x, t.po.y - 132);
  let X = Math.round(Math.max(70, Math.min(innerWidth - 70, x))), Y = Math.round(Math.max(60, Math.min(innerHeight - 120, y)));
  // on a phone, never under the button ring
  const pad = document.body.classList.contains('touch') && document.getElementById('pad'); if (pad) { const r = pad.getBoundingClientRect(); if (X + 90 > r.left && Y > r.top) { if (X + 90 > r.left) X = Math.round(Math.min(X, r.left - 100)); if (X < 80) { X = Math.round(x); Y = Math.round(r.top - 10); } } }
  if (el.hint._x !== X || el.hint._y !== Y) { el.hint._x = X; el.hint._y = Y; el.hint.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; }
}

// the tracker fades when a fighter or a player stands behind it
function trackerUnder() {
  const t = el.tracker; if (t.classList.contains('hide')) return; const r = t.getBoundingClientRect();
  const hidden = G.actors.some((a) => !a.dead && (a.kind === 'mob' || a.kind === 'hero') && (() => { const [x, y] = G.game.toScreen(a.x, a.y - (a.h || 100) / 2); return x > r.left - 20 && x < r.right + 20 && y > r.top - 30 && y < r.bottom + 30; })());
  setCls(t, 'under', hidden);
}
function tracker() {
  const qs = G.game.quests(), sig = qs.map((q) => q.q.id + q.text + q.done + q.where).join('|');
  if (sig === last.sig) return; last.sig = sig;
  clear(el.tracker); if (!qs.length) { el.tracker.classList.add('hide'); return; } el.tracker.classList.remove('hide');
  qs.sort((a, b) => (b.done - a.done) || ((b.q.main ? 1 : 0) - (a.q.main ? 1 : 0)));
  el.tracker.put(h('div.tr-head', 'Quests', h('small', qs.length > 4 ? ` +${qs.length - 4} more` : '')));
  for (const q of qs.slice(0, 4)) el.tracker.put(h('div.tr-q' + (q.done ? '.done' : '') + (q.q.main ? '.main' : ''), h('div.tr-name', q.q.name), h('div.tr-step', q.text, q.where ? h('em.tr-where', q.where === 'here' ? ' · here' : ' · ' + q.where) : null)));
}

let partyViews = [];
function party(rebuild) {
  if (rebuild || last.party === null) {
    const list = G.game.partyList(), sig = list.map((p) => p.uid).join(',');
    if (sig !== last.party) {
      last.party = sig; clear(el.party); partyViews = []; el.party.classList.toggle('raid', list.length > 5);
      for (const p of list) {
        const fill = h('i'), nm = h('span.pf-name', p.name), lv = h('span.pf-lv', String(p.lvl));
        const root = h('button.pf', { type: 'button', onclick: () => U.playerMenu(p) }, lv, h('span.pf-body', nm, h('span.pf-cls', { text: CLASSES[p.cls]?.name || '', style: { color: CLASSES[p.cls]?.color } }), h('span.pf-hp', fill)));
        el.party.put(root); partyViews.push({ p, fill, root, lv });
      }
    }
  }
  for (const v of partyViews) { setVar(v.fill, '--w', Math.max(0, Math.round(v.p.hp / v.p.maxHp * 50) * 2) + '%'); setCls(v.root, 'dead', v.p.dead); setText(v.lv, String(v.p.lvl)); }
}

let shownBoss = null;
function bossBar() {
  const P = G.player; let b = null, bd = 1400;
  for (const a of G.actors) if (a.kind === 'mob' && a.boss && !a.dead) { const d = Math.abs(a.x - P.x); if (d < bd) { bd = d; b = a; } }
  shownBoss = b; setCls(el.boss, 'hide', !b); if (!b) return;
  setCls(el.boss, 'warded', !!b.immune);
  setText(el.bossName, b.name + '  ·  Lv ' + b.lvl); const f = Math.max(0, b.hp / b.maxHp);
  setVar(el.bossFill, '--w', Math.round(f * 1000) / 10 + '%'); setText(el.bossPct, Math.ceil(f * 100) + '%');
  // phase, enrage clock, ward / exposed
  const E = b.raid, bits = [];
  if (E && E.engaged && E.phase >= 0) {
    const ph = E.S.phases.length > 1 ? `Phase ${E.phase + 1}/${E.S.phases.length}: ${E.S.phases[E.phase].name}` : ''; if (ph) bits.push(ph);
    if (E.enraged) bits.push('<b class="enr">ENRAGED</b>'); else if (E.enrageAt) { const s = Math.max(0, Math.ceil(E.enrageAt - E.t)); bits.push(`Enrage ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); }
    if (b.immune) bits.push('<b class="ward">WARDED · kill the Warder</b>'); else if (E.exposed > 0) bits.push(`<b class="exp">EXPOSED ${Math.ceil(E.exposed)}s</b>`);
  }
  const html = bits.join('<i>·</i>'); if (el.bossInfo._h !== html) { el.bossInfo._h = html; el.bossInfo.innerHTML = html; }
  setCls(el.boss, 'warded', !!b.immune);
}
function castBar() {
  const b = shownBoss, E = b && !b.dead && b.raid, c = E && E.cast; setCls(el.bossCast, 'hide', !c);
  if (c) {
    setCls(el.bossCast, 'kick', !!c.kick); setText(el.castName, c.name); setText(el.castTime, Math.max(0, c.dur - c.t).toFixed(1));
    setVar(el.castFill, '--w', Math.min(100, c.t / c.dur * 100).toFixed(1) + '%');
    setVar(el.castBrk, '--w', c.kick ? Math.min(100, c.brk / c.brkMax * 100).toFixed(1) + '%' : '0%');
  }
  // what the mechanics ask of you: marked, a wound at its cap
  let note = '';
  if (E && E.engaged) {
    const P = G.player, mk = E.marks.find((k) => k.h === P), st = E.stacks.get(P);
    if (mk) note = `${mk.kind === 'drop' ? 'Marked: take the pool to the edge of the room' : 'Marked: spread out from the others'} · ${Math.ceil(mk.dur - mk.t)}`;
    else if (st && E.S.stacks && st.n >= E.S.stacks.max - 1) note = `${E.S.stacks.name} x${st.n}: let another take the boss, or stand in the Font of Mercy`;
  }
  setCls(el.raidMark, 'hide', !note); setText(el.raidMark, note);
}

let buffViews = [];
function buffs() {
  const P = G.player, c = G.char, list = P.buffs.slice(0, 12).map((b) => ({ id: b.id, name: b.name || 'Blessing', t: b.t, dur: b.dur || b.t || 1, ref: b }));
  if (c.kindled > G.time) list.push({ id: '_kindled', name: 'Kindled: +10% experience', t: c.kindled - G.time, dur: 600 });
  const sig = list.map((b) => b.id).join(',');
  if (sig !== last.buffs) {
    last.buffs = sig; clear(el.buffs); buffViews = [];
    for (const b of list) { const ic = h('span.ic'), n = h('span.bn'); if (SKILLS[b.id]) paintSkill(ic, SKILLS[b.id]); else ic.classList.add('flame'); const root = h('div.buff', { title: b.name }, ic, h('span.ring'), n); el.buffs.put(root); buffViews.push({ root, n }); }
  }
  list.forEach((b, i) => { const v = buffViews[i]; if (!v) return; setVar(v.root, '--p', Math.round(Math.max(0, Math.min(1, b.t / b.dur)) * 50) * 2 + '%'); setText(v.n, b.t >= 60 ? Math.ceil(b.t / 60) + 'm' : Math.ceil(b.t) + ''); });
}

// ------------------------------------------------------------------ minimap
function drawMinimap() {
  const M = G.map; if (!M || !M.geo) return; const cv = el.mmCanvas, W = cv.width, H = cv.height, geo = M.geo, pad = 10;
  if (!mm || mm.M !== M) {
    let y0 = Infinity, y1 = -Infinity; for (const p of geo.plats) { if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } y0 -= 190; y1 += 50;
    const sx = (W - pad * 2) / geo.w, sy = Math.min((H - pad * 2) / (y1 - y0), sx * 5), oy = (H - (y1 - y0) * sy) / 2;
    const st = document.createElement('canvas'); st.width = W; st.height = H; const g = st.getContext('2d');
    mm = { M, st, X: (x) => pad + x * sx, Y: (y) => oy + (y - y0) * sy };
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(190,170,130,.5)'; g.lineWidth = 2; for (const r of geo.ropes || []) { g.beginPath(); g.moveTo(mm.X(r.x), mm.Y(r.y1)); g.lineTo(mm.X(r.x), mm.Y(r.y2)); g.stroke(); }
    for (const p of geo.plats) { g.strokeStyle = p.ground ? '#d8cba8' : '#a39678'; g.lineWidth = p.ground ? 4 : 3; g.beginPath(); g.moveTo(mm.X(p.x1), mm.Y(p.y)); g.lineTo(mm.X(p.x2), mm.Y(p.y)); g.stroke(); }
    setText(el.mmName, M.def.name + (M.def.level ? '  ·  Lv ' + (M.instance ? M.instance.level : M.def.level) : '')); setText(el.mmStreet, M.instance ? M.instance.name : (M.def.street || ''));
  }
  if (M.instance) { const n = M.cleared ? 0 : G.actors.filter(a => a.kind === 'mob' && !a.dead).length, room = M.instance.rooms.indexOf(M.def.id) + 1; setText(el.mmStreet, `Room ${room}/${M.instance.rooms.length}  ·  ${n ? n + ' foe' + (n > 1 ? 's' : '') + ' left' : 'cleared'}`); }
  const g = cv.getContext('2d'), X = mm.X, Y = mm.Y; g.clearRect(0, 0, W, H); g.drawImage(mm.st, 0, 0);
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 260);
  for (const po of M.portals) { const c = po.color || [0.45, 0.62, 1], col = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`; g.fillStyle = col; g.globalAlpha = 0.35; g.beginPath(); g.arc(X(po.x), Y(po.y) - 7, 9 + pulse * 2, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(X(po.x), Y(po.y) - 7, 5, 0, 7); g.fill(); }
  for (const ch of M.chests || []) { const x = X(ch.x), y = Y(ch.y); g.fillStyle = '#3a2412'; g.fillRect(x - 5, y - 9, 10, 8); g.fillStyle = '#e8b64a'; g.fillRect(x - 4, y - 8, 8, 6); g.fillStyle = '#3a2412'; g.fillRect(x - 4, y - 6, 8, 1.5); }      // the storage chest
  let me = null;
  for (const a of G.actors) {
    if (a.dead) continue; const x = X(a.x), y = Y(a.y) - 5;
    if (a.isPlayer) { me = a; continue; }
    if (a.kind === 'npc') { g.fillStyle = a.mark === 'done' ? '#ffe45a' : a.mark === 'bulb' ? '#ffb02a' : '#e9d8a0'; g.fillRect(x - 3.5, y - 5, 7, 9); if (a.mark === 'done' || a.mark === 'bulb') { g.fillRect(x - 1.5, y - 15, 3, 6); } }
    else if (a.kind === 'mob') { g.fillStyle = a.boss ? '#ff2a2a' : a.elite ? '#ff9a3a' : '#d24a3a'; const r = a.boss ? 6.5 : a.elite ? 4.5 : 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (a.boss) { g.strokeStyle = '#ffd0a0'; g.lineWidth = 1.5; g.stroke(); } }
    else if (a.kind === 'hero') { g.fillStyle = a.team === 2 ? '#ff5a8a' : a.inParty ? '#5ab4ff' : '#f2f2f2'; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); }
    else if (a.kind === 'summon') { g.fillStyle = '#8fd0a0'; g.fillRect(x - 2, y - 2, 4, 4); }
  }
  if (me) { const x = X(me.x), y = Y(me.y) - 6; g.strokeStyle = 'rgba(255,214,90,' + (0.35 + pulse * 0.4) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); g.fillStyle = '#ffd65a'; g.strokeStyle = '#2a1c00'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); }
}

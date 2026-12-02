// First-time hints: the game says tip(id) when something happens for the first time; the UI (ui/coach.js) shows the
// card once and it is remembered on the hero (char.tips). Text may name controls as {action}: the UI writes the
// key, pad button or touch control the player is holding.
import { G, emit } from '../state.js';

export const TIPS = {
  move: ['Finding your feet', 'Walk with {move} and jump with {jump}. Hold {down} and press {jump} to drop through a ledge.'],
  climb: ['Ropes and ladders', 'Stand at a rope or ladder and hold {up} to climb it. {jump} with a direction lets go.'],
  portal: ['Gates', 'Stand in a gate and press {up} to step through to the next place.'],
  attack: ['Something wants you dead', 'Strike with {attack}. Your skills sit on {skillkeys}: each has its cost and its cooldown.'],
  dodge: ['Do not stand there', 'Roll with {dodge}. Nothing can hurt you mid-roll, and monsters flash before they strike: roll through the blow.'],
  madness: ['Madness', 'The skull is full. Press {madness}: double damage and half again your speed for thirty seconds. It fills as you fight, and only your own hand can loose it.'],
  smite: ['Smite', 'The heavens are listening. Press {smite}, then click or tap where the bolt should fall (press it twice and it falls on what you are fighting). It takes most of a creature\'s life.'],
  hearth: ['The Hearthstone', 'Stand still and press {hearth}: the stone carries you to the last town you walked through, and from there back to where you left.'],
  critter: ['Something small and red', 'Vermin with coals for eyes come out of the stonework now and then. Click or tap one, or run it down by hand before it climbs away: it pays in gold or experience.'],
  riposte: ['Perfect dodge', 'A blow passed straight through you. Your roll is ready again and you hit 40% harder for a few seconds: answer it.'],
  potion: ['You are bleeding', 'Drink a Blood Draught with {potion} (and a Wit Tincture for mana with {mpotion}). Wren sells more in the Hollow.'],
  loot: ['Spoils', 'Gear you pick up goes into your bag ({inv}). Anything better than what you wear is put on for you.'],
  level: ['A skill point', 'Every level gives a point. Open Skills ({skills}) to raise what you like, or switch on Auto-spend there.'],
  gem: ['Gems', 'Gems sit in the sockets of your gear. Open your bag ({inv}), then Gems & upgrades.'],
  auto: ['Your own hand, or not', 'Auto-play ({auto}) will quest, hunt and loot for you. Playing by hand pays a quarter more experience and gold.'],
  bagfull: ['No room', 'Your bag is full. Any shopkeeper buys, and in your bag ({inv}) "Sell on sight" turns plain finds into gold where they fall.'],
  death: ['You died', 'It costs a little experience and you wake in town. A creature whose name is red is well above your level.'],
  party: ['Company', 'Walk up to another player and press {interact} to invite them. A party shares every kill in full.'],
  dungeon: ['Strongholds', 'A red gate is a stronghold: a party is gathered for you at the door. The last room holds its lord.'],
  deeds: ['A deed', 'Your long goals are kept under Deeds ({deeds}). Some come with a title to wear under your name.'],
  streak: ['Flawless', 'Every blow you land without being struck builds the streak. Let a long one run out unbroken and it pays in gold.'],
};
/** Show a hint once a hero. Returns true when it was new. */
export function tip(id) {
  const c = G.char; if (!c || !TIPS[id] || G.settings.hints === false) return false;
  const seen = c.tips || (c.tips = {}); if (seen[id]) return false;
  seen[id] = 1; lastT = G.time; emit('tip', { id, head: TIPS[id][0], text: TIPS[id][1] }); return true;
}
/** A hero made before hints existed (or far along) has nothing to be taught. */
export function tipsBegin() { const c = G.char; if (c && !c.tips && (c.lvl > 3 || (c.kills || 0) > 40)) { c.tips = {}; for (const k in TIPS) c.tips[k] = 1; } }
export function tipsReset() { if (G.char) G.char.tips = {}; }

// what the hero is near, looked at twice a second (game.js update). Things that can wait (a ladder, a gate) keep their
// distance from the last hint; what is happening to you now (a fight, a wound) does not.
let t = 0, lastT = -99;
const GAP = 22;
export function tickTips(dt) {
  t -= dt; if (t > 0) return; t = 0.5;
  const c = G.char, P = G.player, M = G.map; if (!c || !P || P.dead || !M || G.settings.hints === false) return;
  const seen = c.tips || (c.tips = {}), b = P.body;
  if (!seen.move && G.time - (c._t0 || 0) > 3) { tip('move'); return; }
  if (G.auto) return;                                    // (nothing to teach hands that are not on the hero)
  if (!seen.attack || !seen.dodge) for (const a of G.actors) { if (a.kind !== 'mob' || a.dead || Math.abs(a.x - P.x) > 520 || Math.abs(a.y - P.y) > 200) continue; if (!seen.attack) { tip('attack'); return; } if (a.windup > 0 && a.aggro === P && c.kills >= 3) { tip('dodge'); return; } }
  if (!seen.dodge && c.kills >= 6 && P.hp < P.maxHp * 0.85) { tip('dodge'); return; }
  if (!seen.potion && P.hp < P.maxHp * 0.5 && c.potions.hp > 0) { tip('potion'); return; }
  if (G.time - lastT < GAP) return;
  if (!seen.portal && seen.move && b.plat) { const po = G.game.portalNear(); if (po) { tip(po.dungeon ? 'dungeon' : 'portal'); return; } }
  if (!seen.dungeon && b.plat) { const po = G.game.portalNear(); if (po && po.dungeon) { tip('dungeon'); return; } }
  if (!seen.climb && seen.move && b.plat) for (const r of M.geo.ropes || []) if (Math.abs(r.x - P.x) < 40 && P.y > r.y1 + 20 && P.y < r.y2 + 70) { tip('climb'); return; }
  if (!seen.party && c.lvl >= 5 && M.def.kind === 'town') { tip('party'); return; }
  if (!seen.streak && G.combo && G.combo.n >= 25) tip('streak');
}

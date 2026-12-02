// The other players' habits. What makes a stranger read as a person and not a kill machine: they stop to type, they go AFK,
// they have a favourite skill, some of them bunny-hop everywhere, they miss a jump now and then ("oops"), they walk over to
// pick up what they killed, they sit down to get their life back instead of drinking for free, they call for help and come
// when called, the healers among them stand a fallen stranger back up, two of them team up for a while, a rude one runs a
// train of monsters through the map, and in town they show off, dance, wave at you, and spar while others watch.
// social.js (the roster, the talk) and brain.js (Bot) call in here. Every group event has a lock and a cooldown.
import { G, emit, rnd, pick, chance, clamp } from '../state.js';
import { SKILLS } from '../data/game.js';
import { cast, ready, reach } from './skillrun.js';
import { heal, sfxAt } from './combat.js';
import { dropTo } from './body.js';
import { leaveMap } from './social.js';

export const FOLK = { type: 1, afk: 1, hop: 1, fav: 1, oops: 1, loot: 1, rest: 1, help: 1, revive: 1, pair: 1, train: 1, show: 1, spar: 1 };
try { const q = new URLSearchParams(location.search).get('folk'); if (q != null) for (const w of q.split(',')) { if (w === '0') for (const k in FOLK) FOLK[k] = 0; else if (w[0] === '-') FOLK[w.slice(1)] = 0; else FOLK[w] = 1; } } catch { /* (node) */ }
const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const tally = (k) => { if (G.tally) G.tally['folk:' + k] = (G.tally['folk:' + k] || 0) + 1; };
const loner = (h) => h && h.fake && !h.inParty && !h.companion && h.team !== 2 && !h.dead && G.actors.includes(h);
const near = (x, pad = 0) => Math.abs(x - G.cam.cx) < G.cam.viewW * 0.75 + pad;
const town = () => G.map.def.kind === 'town' || G.map.def.kind === 'arena';
const onMe = (h, r = 320) => { for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o.aggro === h && Math.abs(o.x - h.x) < r) return true; return false; };
const REZ = new Set(['paladin', 'monk', 'totem_master', 'necromancer', 'carrion_witch', 'bard', 'lancer']);
const MT = new Map();      // a map's event clocks, by map id (they outlive a visit: one train a map in ten minutes means that)
const mt = (k, v) => { const key = G.map.def.id + ':' + k; if (v !== undefined) MT.set(key, v); return MT.get(key); };
const here = (h) => h && !h.dead && G.actors.includes(h);
/** The creatures on a stranger who is gone (through a door, or dead): they lose the scent, mend and walk home. */
export function release(h) {
  for (const o of G.actors) if (o.kind === 'mob' && !o.dead && (o.aggro === h || o.trainOf === h)) { o.aggro = null; o.trainOf = null; o.threat && o.threat.delete(h); o.evadeT = 12; o.hp = o.maxHp; }
}

/** A stranger's habits, from its seed: the same person behaves the same way every time you meet them. */
export function habits(h) {
  const f = h.fake; if (!f || f.hab) return f && f.hab;
  const s = hashS(f.name + ':' + f.seed), d = f.data || h.data, atk = (d.bar || []).filter(id => SKILLS[id] && !['buff', 'heal', 'summon', 'dash', 'leap', 'blink'].includes(SKILLS[id].kind));
  return (f.hab = { hop: s % 100 < 35, fav: atk.length ? atk[(s >>> 7) % atk.length] : null, pull: f.bad && (s >>> 3) % 3 === 0, typeK: 0.03 + ((s >>> 11) % 4) * 0.008 });
}

// ------------------------------------------------------------------ talking: stop, type, then the bubble
/** Speak at once: the bubble and the chat log line. */
export function utter(h, text, kind = 'say', chan = 'say') {
  h.speak(text, kind, clamp(2.4 + text.length * 0.055, 3, 7)); h.sayDur = h.sayT;
  if (Math.abs(h.x - G.player.x) < 1300) emit('chat', { chan, from: h.name, text, guild: h.guild });
}
/** Out of a fight a stranger stands still and types first (a '...' over the head): true = it will say it when done. */
export function typing(h, text, kind, chan) {
  if (!FOLK.type || !loner(h) || !h.brain || onMe(h, 400) || h.body.rope) return false;
  const hb = habits(h), b = h.brain; if (b.typing) { (b.typing.q || (b.typing.q = [])).push({ text, kind, chan }); return true; }
  const T = Math.min(3.2, 0.6 + text.length * (hb ? hb.typeK : 0.04)); b.typing = { t: T, text, kind, chan }; h.think('...', T + 0.1); return true;
}

// ------------------------------------------------------------------ every step of a stranger (brain.js Bot.tick)
/** The stranger's own business this step. Sets bot.move / bot.want; true = it owns the step (the goal waits). */
export function folkTick(h, bot, dt) {
  const hb = habits(h), F = bot.folk;
  if (bot.typing) { const T = bot.typing; if (onMe(h, 300)) { bot.typing = null; utter(h, T.text, T.kind, T.chan); for (const n of T.q || []) utter(h, n.text, n.kind, n.chan); if (h.glyph === '...') h.glyphT = 0; return false; }
    if ((T.t -= dt) <= 0) { const n = T.q && T.q.shift(); bot.typing = n ? { t: Math.min(2.5, 0.5 + n.text.length * 0.035), ...n, q: T.q } : null; if (bot.typing) h.think('...', bot.typing.t + 0.1); utter(h, T.text, T.kind, T.chan); }
    bot.move = 0; return true; }
  if (bot.pair) { const P = bot.pair; if (!here(P.leader) || G.time > P.end) { bot.goal = P.old; bot.pair = null; if (G.time > P.end && here(P.leader)) say(h, pick(['gtg, ty for the grp', 'thx for group o7', 'ok im out, ty', 'cya, gl'])); } }
  if (F) { const r = STATE[F.k](h, bot, F, dt); if (r === 'done' || (F.until && G.time > F.until)) { bot.folk = null; h.restK = 0; return false; } if (r) return true; }
  if (h.restK > 0 && !(F && F.k === 'rest')) h.restK = Math.max(0, h.restK - dt * 3);
  const g = bot.goal, fighting = h.target && !h.target.dead || onMe(h, 500);
  // a stranger hunts in bouts: a minute or two at it, then a break (a sit, a look in the bag, AFK) while nothing has a blow on them
  if (FOLK.rest && g.type === 'grind' && !town()) { bot.boutT = (bot.boutT ?? rnd(30, 150)) - dt;
    if (bot.boutT <= 0 && !onMe(h, 400)) { bot.boutT = rnd(60, 150); const r = Math.random(), T = rnd(20, 60); bot.folk = r < 0.45 ? { k: 'rest', until: G.time + T, idle: 1 } : r < 0.75 ? { k: 'bag', until: G.time + Math.min(T, 25) } : { k: 'afk', until: G.time + T }; h.target = null; tally('break'); return true; } }
  // AFK: now and then, for a while, nobody home (until something starts hitting)
  if (FOLK.afk && !fighting && (g.type === 'grind' || g.type === 'town') && chance(dt * (town() ? 0.15 : 0.04) / 60)) { bot.folk = { k: 'afk', until: G.time + rnd(20, 90) }; if (chance(0.5)) say(h, pick(['afk', 'brb', 'afk 5', 'brb food', 'phone brb', 'afk a sec'])); tally('afk'); return true; }
  // out of a fight and hurt: sit down and get it back (in place of the free draughts)
  if (FOLK.rest && !fighting && g.type === 'grind' && h.hp < h.maxHp * 0.6 && h.body.plat && !town()) { bot.folk = { k: 'rest', until: G.time + 20 }; tally('rest'); return true; }
  // what it killed: walk over and pick it up
  if (FOLK.loot && bot.loot && !fighting) { const L = bot.loot; bot.loot = null; if (G.time - L.t < 4 && L.plat) { bot.folk = { k: 'loot', x: L.x, plat: L.plat, long: chance(0.3), until: G.time + 7 }; tally('loot'); return true; } }
  // in town: show off, dance, wave at you
  if (g.type === 'town' && !F) { if (townTick(h, bot, dt)) return true; }
  // a missed jump: off the end of a ledge, and "oops" when it lands
  if (FOLK.oops && !fighting && g.type === 'grind' && h.body.plat && !h.body.plat.ground && near(h.x) && chance(dt / 200)) { const p = h.body.plat, dir = h.x - p.x1 < p.x2 - h.x ? -1 : 1, ex = dir < 0 ? p.x1 : p.x2;
    if (Math.abs(ex - h.x) < 140) { bot.folk = { k: 'oops', dir, until: G.time + 3 }; tally('oops'); return true; } }
  return false;
}
/** After the goal has steered: the habits that ride along (a bunny-hopper hops while it travels; a rude one pulls the pack;
 *  standing about, nobody stands inside somebody else). */
export function folkAfter(h, bot, dt) {
  const hb = habits(h); if (!hb) return;
  if (!bot.move && h.body.plat && !(h.target && !h.target.dead)) for (const o of G.actors) { if (o === h || (o.kind !== 'hero' && o.kind !== 'npc') || o.dead || Math.abs(o.y - h.y) > 30) continue; const d = h.x - o.x; if (Math.abs(d) < 42) { const p = h.body.plat, s2 = d === 0 ? (h.uid > o.uid ? 1 : -1) : Math.sign(d); if (h.x + s2 * 30 > p.x1 + 10 && h.x + s2 * 30 < p.x2 - 10) bot.move = s2 * 0.5; break; } }
  const tg = h.target; if (hb.pull && tg && tg !== bot.pulled && !tg.dead && tg.kind === 'mob') { bot.pulled = tg; let n = 0;      // (a rude stranger pulls three or four at once)
    for (const o of G.actors) { if (n >= 2) break; if (o.kind === 'mob' && !o.dead && !o.aggro && !o.boss && o !== tg && Math.abs(o.x - tg.x) < 300 && Math.abs(o.y - tg.y) < 100) { o.aggro = h; o.aggroT = 10; n++; } } }
  if (!FOLK.hop || !hb.hop || !bot.move || !h.body.plat || bot.link || tg && !tg.dead) return;
  if ((bot.hopT = (bot.hopT ?? rnd(0.7, 1.5)) - dt) > 0) return; bot.hopT = rnd(0.7, 1.5);
  const p = h.body.plat, nx = h.x + bot.move * 230; if (nx > p.x1 + 20 && nx < p.x2 - 20) bot.want.jump = true;
}
const say = (h, text, kind = 'say', chan = 'say') => { if (!typing(h, text, kind, chan)) utter(h, text, kind, chan); };
const STATE = {
  bag(h, bot, F, dt) { if (onMe(h, 400)) return 'done'; bot.move = 0; if ((F.lk = (F.lk ?? 1) - dt) <= 0) { F.lk = rnd(1.5, 4); if (chance(0.4)) h.body.face = -h.body.face; if (chance(0.3)) h.think('...', 1.2); } return true; },      // (sorting the bag, looking about)
  afk(h, bot, F) { if (h.hp < h.maxHp * 0.7) { say(h, pick(['oh no', 'wtf', 'oops was afk', 'ow', 'back'])); return 'done'; } bot.move = 0; return true; },
  rest(h, bot, F, dt) { if (onMe(h, 500) || h.hp >= h.maxHp * 0.95 && !F.idle) { h.restK = 0; return 'done'; } h.restK = Math.min(1, (h.restK || 0) + dt * 3); heal(h, h.maxHp * 0.05 * dt, true);
    if (G.frame % 24 === 0 && near(h.x)) G.parts.add({ shape: 'mote', x: h.x + rnd(-20, 20), y: h.cy + 10, vy: -rnd(40, 80), life: 0.9, size: 10, col: [0.6, 1, 0.65], add: 1 }); bot.move = 0; return true; },
  loot(h, bot, F, dt) { if (onMe(h, 400)) return 'done'; if (!F.at) { if (bot.go(F.x, F.plat, 16)) F.at = G.time; return true; } bot.move = 0; h.restK = Math.sin(Math.min(1, (G.time - F.at) / 1.1) * Math.PI) * 0.8; if (G.time - F.at > 1.1 && !F.bag) { F.bag = 1; if (chance(0.3)) h.think('...', 1.2); } return G.time - F.at > (F.bag && F.long ? 2.4 : 1.1) ? 'done' : true; },      // (and now and then a look in the bag)
  oops(h, bot, F) { if (!F.off) { bot.move = F.dir; if (!h.body.plat) F.off = true; return true; } if (h.body.plat) { say(h, pick(['oops', 'oops lol', 'misclick', 'ugh', 'nice jump me', 'whoops'])); return 'done'; } bot.move = F.dir * 0.3; return true; },
  help(h, bot, F) { const v = F.who; if (!v || v.dead || !G.actors.includes(v) || v.hp > v.maxHp * 0.8 && !onMe(v, 500)) return 'done'; return false; },      // (pickTarget does the helping)
  rez(h, bot, F, dt) { const v = F.who; if (!v || !v.dead || !G.actors.includes(v)) return 'done';
    if (onMe(h, 300)) { F.at = null; return false; }                                              // something on the reviver: fight it first
    if (!F.at) { const vp = dropTo(G.map.geo, v.x, v.y - 20) || h.body.plat, sx = F.sx ?? (F.sx = (h.x < v.x ? -1 : 1) * 60); if (bot.go(clamp(v.x + sx, vp.x1 + 10, vp.x2 - 10), vp, 18)) { F.at = G.time; h.think('+', 2.6); if (near(h.x)) say(h, pick(['rez', 'got u', 'res incoming', 'hold on', 'sec'])); } return true; }
    bot.move = 0; h.castT = Math.max(h.castT, 0.6); h.body.face = v.x > h.x ? 1 : -1;
    if (G.frame % 3 === 0 && near(v.x)) G.parts.add({ shape: 'mote', x: v.x + rnd(-30, 30), y: v.y - rnd(0, 20), vy: -rnd(160, 300), life: 0.9, size: rnd(10, 16), col: [1, 0.95, 0.7], add: 1 });
    if (G.time - F.at >= 2.5) { revive(v, h); F.done = true; return 'done'; } return true; },
  show(h, bot, F) { bot.move = 0; if (G.time > F.next) { F.next = G.time + rnd(0.8, 1.6); const sk = F.sk; if (sk && ready(h, sk)) { h.body.face = F.face; cast(h, sk, null); } else return 'done'; if (--F.n <= 0) return 'done'; } return true; },
  dance(h, bot, F, dt) { bot.move = 0; if ((F.s = (F.s || 0) - dt) <= 0) { F.s = 0.5; h.spin = 1; h.squash = -0.1; if (chance(0.5)) h.body.face = -h.body.face; h.think('♪', 0.6); } return true; },
  wave(h, bot, F) { bot.move = 0; const P = G.player; h.body.face = P.x > h.x ? 1 : -1; if (!F.hop) { F.hop = 1; h.think('o7', 1.4); if (h.body.plat) { h.body.vy = -380; h.body.plat = null; } if (chance(0.5)) say(h, pick(['o/', 'hi', 'hey', 'yo', 'sup', 'hello ' + P.name, 'nice gear'])); } return G.time > F.until - 0.1 ? 'done' : true; },
  watch(h, bot, F) { if (!F.at) { if (bot.go(F.x, F.plat, 20)) F.at = G.time; return true; } bot.move = 0; h.body.face = F.cx > h.x ? 1 : -1; if (chance(0.004)) { h.think(pick(['!', '♪', 'gg']), 1); } return true; },
  spar(h, bot, F) { const o = F.o; if (!o || o.dead || !G.actors.includes(o)) return 'done';
    if (!F.at) { if (bot.go(F.x, F.plat, 14)) F.at = G.time; return true; } bot.move = 0; h.body.face = o.x > h.x ? 1 : -1;
    if (G.time > F.next && G.time < F.end) { F.next = G.time + rnd(0.9, 1.6); const hb = habits(h), ids = [h.data.basic, hb && hb.fav].filter(id => id && SKILLS[id] && ['proj', 'melee', 'aoe', 'nova', 'beam', 'chain', 'strike'].includes(SKILLS[id].kind) && ready(h, SKILLS[id]));
      if (ids.length) { h.body.face = o.x > h.x ? 1 : -1; cast(h, SKILLS[pick(ids)], null); h.body.face = o.x > h.x ? 1 : -1;
        G.game.later(0.3, () => { if (!here(o) || !o.brain.folk || o.brain.folk.k !== 'spar') return; o.flash = 0.35; o.hurtT = 0.6; if (o.body.plat) o.body.vx = Math.sign(o.x - h.x) * 160; F.score = (F.score || 0) + 1; }); } }      // (a touch: harmless, but it shows)
    if (G.time > F.end) { if (!F.said) { F.said = 1; const lost = (F.score || 0) < (o.brain.folk && o.brain.folk.score || 0); if (lost) say(h, pick(['gg', 'ok you win', 'gg wp', 'rematch?'])); else { say(h, pick(['gg', 'gg wp', 'ez', 'good fight'])); h.think('gg', 1.2); } F.lost = lost; }
      if (F.lost && G.time < F.end + 2.5) { h.restK = 0.9; bot.move = 0; return true; } return 'done'; } return true; },
};
/** A fallen stranger stood back up by another (the reviver's channel). */
function revive(v, by) {
  v.dead = false; v.deadT = 0; v.hp = Math.round(v.maxHp * 0.5); v.alpha = 1; v.inv = 2; v.spawnT = 0.3; v.target = null; tally('revive');
  if (near(v.x)) { G.parts.burst(v.x, v.cy, 20, { shape: 'mote', speed: 120, life: 1, size: 14, col: [1, 0.95, 0.7], g: -200 }); G.parts.add({ shape: 'pillar', x: v.x, y: v.y - 160, life: 0.6, size: 70, size2: 30, asp: 4.5, col: [1, 0.95, 0.75], a: 0.8 }); sfxAt('heal', v, 0.6); }
  by.fake.rezT = G.time + 90; G.game.later(1.2, () => { if (here(v)) say(v, pick(['ty ' + by.name, 'ty <3', 'thanks!!', 'tyty', 'ty, saved me a run', 'ily ' + by.name])); v.think('<3', 1.5); });
  G.game.later(2.6, () => { if (here(by) && chance(0.6)) say(by, pick(['np', 'np o7', 'yw', 'np, careful there'])); });
}
/** A stranger fell: one healer near (nothing hunting the body, its own cooldown spent) claims the corpse and comes. */
export function folkDied(h) {
  if (!FOLK.revive || !loner(h) && !(h.fake && !h.inParty && G.actors.includes(h))) return false;
  if (G.map.instance) return false;
  for (const o of G.actors) if (o.kind === 'mob' && !o.dead && !(o.act && (o.act.k === 'doze' || o.act.k === 'perch')) && Math.abs(o.x - h.x) < 350 && Math.abs(o.y - h.y) < 150) return false;
  let best = null, bd = 900;
  for (const o of G.actors) { if (!loner(o) || o === h || !REZ.has(o.cls) || o.fake.bad && chance(0.7) || (o.fake.rezT || 0) > G.time || o.brain.folk && o.brain.folk.k !== 'help') continue; const d = Math.abs(o.x - h.x) + Math.abs(o.y - h.y); if (d < bd) { bd = d; best = o; } }
  if (!best) return false;
  best.brain.folk = { k: 'rez', who: h, until: G.time + 14 }; best.fake.rezT = G.time + 90; tally('rez');
  G.game.later(0.8, () => { if (h.dead && G.actors.includes(h)) utter(h, pick(['rez pls', 'dead lol', 'res?', 'ugh', 'pls rez'])); });
  return true;
}
/** A stranger killed something: maybe walk over and pick it up. */
export function folkKill(h, m) { if (!FOLK.loot || !loner(h) || !h.brain || !chance(0.5)) return; const p = m.body.plat || dropTo(G.map.geo, m.x, m.y - 30); h.brain.loot = { x: m.x, plat: p, t: G.time }; }

// ------------------------------------------------------------------ town: showing off, dancing, waving, sparring
function townTick(h, bot, dt) {
  const P = G.player; bot.townT = (bot.townT ?? rnd(5, 25)) - dt;
  if (FOLK.show && !P.dead && Math.abs(P.x - h.x) < 200 && Math.abs(P.y - h.y) < 100 && (bot.waveT || 0) < G.time && (mt('wave') || 0) < G.time) { bot.waveT = G.time + 90; if (chance(0.4)) { mt('wave', G.time + rnd(8, 16)); bot.folk = { k: 'wave', until: G.time + 1.6 }; tally('wave'); return true; } }
  if (bot.townT > 0 || !h.body.plat) return false; bot.townT = rnd(14, 40);
  if (!near(h.x, 400)) return false;
  const r = Math.random();
  if (FOLK.show && r < 0.35) { const hb = habits(h), sk = hb && hb.fav && SKILLS[hb.fav]; if (sk) { bot.folk = { k: 'show', sk, n: 2 + (Math.random() * 3 | 0), next: G.time + 0.3, face: chance(0.5) ? 1 : -1, until: G.time + 8 }; tally('show'); return true; } }
  if (FOLK.show && r < 0.45) { bot.folk = { k: 'dance', until: G.time + rnd(3, 6) }; tally('dance'); return true; }
  return false;
}

// ------------------------------------------------------------------ the map's own events (social.js tickSocial)
let worldT = 0;
export function folkWorld(dt) {
  const M = G.map; if (!M || M.instance) return; if ((worldT -= dt) > 0) return; worldT = 0.5;
  const fakes = G.actors.filter(loner);
  helpCalls(fakes); if (town()) { spars(fakes); return; }
  pairs(fakes); train(fakes);
}
/** A stranger in trouble shouts; the nearest who can, comes (one helper a call; 45 s between one person's calls). */
function helpCalls(fakes) {
  if (!FOLK.help) return;
  for (const h of fakes) {
    if ((h.fake.helpT || 0) > G.time || h.hp > h.maxHp * 0.35) continue; let n = 0, elite = false;
    for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o.aggro === h && Math.abs(o.x - h.x) < 400) { n++; if (o.elite) elite = true; }
    if (n < 2 && !elite) continue; h.fake.helpT = G.time + 45;
    let best = null, bd = 900; for (const o of fakes) { if (o === h || o.fake.bad || o.hp < o.maxHp * 0.5 || o.brain.folk) continue; const d = Math.abs(o.x - h.x) + Math.abs(o.y - h.y) * 1.5; if (d < bd) { bd = d; best = o; } }
    utter(h, pick(['help!!', 'heal pls', 'HELP', 'pls help', 'im dying', 'adds!!', 'a little help?']));
    if (best) { best.brain.folk = { k: 'help', who: h, until: G.time + 15 }; tally('help'); if (chance(0.6)) G.game.later(0.6, () => { if (here(best)) utter(best, pick(['omw', 'coming', 'got u', 'hang on', 'on it'])); }); }
  }
}
/** Two strangers of a level hunting near one another team up for a while ("inv?" "sure"). */
function pairs(fakes) {
  if (!FOLK.pair || (mt('pair') || 0) > G.time) return; mt('pair', G.time + rnd(30, 70));
  const P = G.player, ok = fakes.filter(h => h.brain.goal.type === 'grind' && !h.brain.folk && !h.brain.pair && !h.fake.bad && Math.abs(h.x - P.x) < 1400);
  for (const a of ok) for (const b of ok) { if (a === b || Math.abs(a.lvl - b.lvl) > 6 || Math.abs(a.x - b.x) > 700 || Math.abs(a.y - b.y) > 200) continue;
    say(a, pick(['inv?', 'wanna group?', 'grp?', 'duo?'])); G.game.later(2.4, () => { if (!here(a) || !here(b) || b.brain.folk || b.brain.pair || b.brain.goal.type !== 'grind') return; say(b, pick(['sure', 'k', 'ok', 'sure, inv', 'ya'])); b.brain.pair = { leader: a, old: b.brain.goal, end: G.time + rnd(90, 200) }; b.brain.goal = { type: 'follow', leader: a, slot: 1 }; a.fake.pairT = G.time; });
    tally('pair'); return; }
}
/** A rude stranger runs a train through the map: a pack of monsters at its heels, out by a door past you. One a map in ten minutes. */
function train(fakes) {
  if (!FOLK.train) return; const M = G.map, P = G.player; if (mt('train') === undefined) mt('train', G.time + rnd(60, 240)); if (mt('train') > G.time) return;
  if (P.dead || P.hp < P.maxHp * 0.7) return; let mine = 0; for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o.aggro === P) mine++; if (mine >= 2) return;
  const doors = M.portals.filter(p => p.to && !p.hidden); if (doors.length < 1) return;
  for (const h of fakes) { const hb = habits(h); if (!hb || !hb.pull || h.brain.folk || h.brain.goal.type !== 'grind' || h.hp < h.maxHp * 0.8 || Math.abs(h.x - P.x) > 1600) continue;
    const pack = G.actors.filter(o => o.kind === 'mob' && !o.dead && !o.boss && !o.elite && !o.hidden && Math.abs(o.x - h.x) < 600 && Math.abs(o.y - h.y) < 160 && (!o.aggro || o.aggro === h)).slice(0, 6); if (pack.length < 4) continue;
    // the door on the far side of you, so the train comes past
    const po = doors.slice().sort((a, b) => ((a.x - h.x) * (P.x - h.x) > 0 ? -1 : 1) * Math.abs(a.x - h.x) - ((b.x - h.x) * (P.x - h.x) > 0 ? -1 : 1) * Math.abs(b.x - h.x))[0];
    return startTrain(h, pack, po); }
}
/** (also tools/shots/mobs.mjs) The train leaves: the pack on its heels, the shout, the run for the door. */
export function startTrain(h, pack, po) {
  const M = G.map; if (!po) { const P = G.player, doors = M.portals.filter(p => p.to && !p.hidden); po = doors.slice().sort((a, b) => Math.abs(b.x - h.x) - Math.abs(a.x - h.x))[0]; }
  if (!pack) pack = G.actors.filter(o => o.kind === 'mob' && !o.dead && !o.boss && !o.elite && Math.abs(o.x - h.x) < 600 && Math.abs(o.y - h.y) < 160).slice(0, 6);
  if (!po || !pack.length) return false;
  { mt('train', G.time + 600); tally('train');
    for (const o of pack) { o.aggro = h; o.aggroT = 30; o.trainOf = h; if (o.act) o.act.max = 0; }
    utter(h, pick(['TRAIN!!!', 'train incoming lol', 'RUN', 'sry sry sry', 'TRAIN TO ZONE', 'oops pulled too many']), 'shout');
    h.brain.goal = { type: 'goto', x: po.x, plat: po.plat, tol: 30, flee: true, then: () => leaveMap(h, po) }; h.target = null;
    return true; }
}
/** Strangers in town square up to spar (harmless: their skills only hurt enemies) while a couple of others gather to watch. */
function spars(fakes) {
  if (!FOLK.spar || (mt('spar') || 0) > G.time) return; mt('spar', G.time + 5);
  const idle = fakes.filter(h => h.brain.goal.type === 'town' && !h.brain.folk && !h.brain.typing && h.body.plat && near(h.x, 600));
  for (const a of idle) for (const b of idle) { if (a === b || a.body.plat !== b.body.plat || Math.abs(a.x - b.x) > 500) continue;
    const p = a.body.plat, cx = clamp((a.x + b.x) / 2, p.x1 + 120, p.x2 - 120), end = G.time + rnd(9, 14);
    a.brain.folk = { k: 'spar', o: b, x: cx - 85, plat: p, next: G.time + 1.5, end, until: end + 8 }; b.brain.folk = { k: 'spar', o: a, x: cx + 85, plat: p, next: G.time + 1.9, end, until: end + 8 };
    say(a, pick(['duel?', 'spar me', '1v1 me', 'fight me lol'])); tally('spar'); mt('spar', G.time + rnd(60, 120));
    let n = 0; for (const w of idle) { if (w === a || w === b || n >= 2 || w.body.plat !== p) continue; const s = n % 2 ? -1 : 1; w.brain.folk = { k: 'watch', x: clamp(cx + s * rnd(220, 290), p.x1 + 20, p.x2 - 20), plat: p, cx, until: end + 2 }; n++; }
    return; }
}

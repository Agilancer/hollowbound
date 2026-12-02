// How each kind of creature moves and what part it plays in its pack (game/mobplay.js). Pure data, so the node tools can
// count it (tools/check_mobs.mjs census). The creature's archetype (`arch`, from the bestiary) decides first, then a short
// list of name overrides, then its temperament (`ai`). Stable per kind: every Gravehound moves like every other.
//
//   stalker  hounds, ghouls, jackals: circle at a distance, feint, then commit
//   skitter  spiders, scorpions, crabs, beetles: darting bursts and dead stops, a scuttle back after a bite
//   hopper   slimes, imps: everything in hops
//   shamble  zombies, skeletons, mummies: a lurching walk that stalls and surges
//   lumber   golems, abominations, demons: slow and heavy, hard to shove, stomps; the big ones throw their small allies
//   guard    the castle's men at arms: a steady march, and they stand between you and their shooters
//   kite     archers: keep their distance; a leap back with a shot at the top of it when you close in
//   blink    cultists, casters: step away in smoke once a fight when you corner them
//   hover    wraiths, eyes, djinn: hold the air above you and drift from side to side
//   swoop    bats, birds, locusts: swing down through you and back up, a pendulum
//   burrow   worms and the sand's diggers: under the floor as a moving mound, up out of it beneath you
//   perch    gargoyles and statues sit as stone (eyes glinting) till you come near; birds sit on a ledge
//   sway     fungi: rooted and slow, swaying
//   walk     anything else: the plain walk
export const ARCH_GAIT = {
  skeleton: 'shamble', zombie: 'shamble', mummy: 'shamble', ghoul: 'stalker', hound: 'stalker', hyena: 'stalker', sandjackal: 'stalker', raider: 'stalker', bandit: 'stalker',
  spider: 'skitter', scorpion: 'skitter', beetle: 'skitter', crab: 'skitter', viper: 'skitter', worm: 'burrow', golem: 'lumber', abomination: 'lumber', demon: 'lumber',
  cultist: 'blink', djinn: 'hover', wraith: 'hover', eye: 'hover', shade: 'hover', gargoyle: 'perch', statue: 'perch', bat: 'swoop', locust: 'swoop', moth: 'swoop',
  vulture: 'swoop', roclet: 'swoop', kitehawk: 'swoop', slime: 'hopper', imp: 'hopper', archer: 'kite', shroom: 'sway', knight: 'guard',
  man_at_arms: 'guard', halberdier: 'guard', bulwark: 'guard', lancer: 'guard', maulman: 'lumber', flailman: 'guard', duelist: 'stalker', arbalester: 'kite',
};
const BY_AI = { ranged: 'kite', caster: 'blink', beamer: 'hover', brute: 'lumber', charger: 'stalker', exploder: 'skitter', melee: 'walk' };
/** The gait of a creature kind: def is the bestiary entry (arch, A.ai, fly, name), ai its temperament ('fly' for fliers). */
export function gaitFor(def, ai = def.A?.ai || 'melee') {
  const arch = String(def.arch || '').replace(/_.*$/, ''), fly = !!def.fly, name = def.name || '';
  if (def.knight || ai === 'boss') return 'walk';                          // the Hulking Knights keep their own kits (brain.js)
  let g = ARCH_GAIT[def.arch] || ARCH_GAIT[arch] || null;
  if (arch === 'elemental') g = fly ? 'hover' : ai === 'caster' ? 'blink' : 'lumber';
  if (arch === 'worm' && (fly || ai === 'charger')) g = 'skitter';
  if (g === 'burrow' && fly) g = 'swoop';
  if (!g) g = ai === 'swarm' ? (fly ? 'swoop' : 'skitter') : ai === 'nova' ? (fly ? 'hover' : 'sway') : BY_AI[ai] || 'walk';
  if (fly && g !== 'perch') g = ['caster', 'beamer', 'ranged', 'nova'].includes(ai) ? 'hover' : 'swoop';      // (a flier that fights with its body swoops; one that casts or shoots hovers)
  if (!fly && g === 'swoop') g = 'hopper';                                 // (a bat or a bird on foot flutters along in hops)
  if (!fly && g === 'hover') g = ai === 'caster' ? 'blink' : ai === 'beamer' ? 'kite' : ai === 'nova' ? 'sway' : 'walk';
  if (g === 'kite' && arch === 'worm') g = 'burrow';
  return g;
}
/** Gargoyles and statues sit as stone; the gargoyle archetype's birds sit on a ledge as birds. */
export const stoneOf = (def) => /gargoyle|statue|sphinx|grotesque|lionward|bronzebeak/i.test(def.name || '') || /^statue/.test(def.arch || '');
/** What a creature does for its pack besides fighting (one of each a pack at most): casters by a hash of their kind. */
export function roleFor(def, gait, hash) {
  if (gait !== 'blink' && gait !== 'hover') return null;
  if (def.A?.ai !== 'caster') return null;
  const r = hash % 20; return r < 7 ? 'mender' : r < 11 ? 'warder' : r < 14 ? 'inciter' : null;
}
/** What a creature throws when it cannot come to grips (a melee creature whose quarry is out of its reach). */
export function tossOf(def, gait) {
  const arch = String(def.arch || '').replace(/_.*$/, ''), el = def.el || 'phys', n = def.name || '';
  if (gait === 'hover' || gait === 'swoop' || gait === 'kite' || gait === 'blink' || gait === 'burrow' || gait === 'perch') return null;
  if (arch === 'spider') return 'web';
  if (arch === 'skeleton' || def.undead && /bone|skel|ossu/i.test(n)) return 'bone';
  if (arch === 'zombie' || arch === 'mummy' || arch === 'slime' || arch === 'shroom') return 'glob';
  if (arch === 'golem' || arch === 'abomination' || gait === 'lumber') return 'rock';
  if (arch === 'demon' || el === 'fire') return 'ember';
  if (gait === 'guard') return 'javelin';
  if (arch === 'ghoul' || arch === 'raider' || arch === 'bandit') return 'knife';
  return gait === 'stalker' ? null : 'rock';        // (hounds do not throw: they leap)
}

// The Far Road's encounters (world_far.js): seven stronghold bosses and their captains, and the Empty Throne's three.
// Same shapes as raid.js SCRIPTS, which takes these in; W builds a warned ability in one line.
export const W = (name, kind, cd, first, cast, more, rest) => ({ name, kind, cd, first, cast, ...more, warn: [name.toUpperCase(), rest] });
export const front = (name, el, rest = 'out of the front', more = {}) => W(name, 'frontal', 12, 3, 1.7, { len: 460, pct: 0.57, kb: 1.6, el, ...more }, rest);
export const wave = (name, el, count = 2, rest = 'jump the wave') => W(name, 'wave', 15, 6, 1.5, { speed: 415, h: 58, pct: 0.35, el, count }, rest);
export const nova = (name, el, rest = 'get away from it') => W(name, 'nova', 18, 8, 2.2, { r: 310, pct: 0.5, kb: 1.6, el }, rest);
export const rain = (name, el, n = 5, rest = 'step out of the rings') => W(name, 'rain', 12, 5, 1.4, { n, r: 92, pct: 0.35, el }, rest);
export const soak = (name, el, need = 3, rest = 'stand in the gold together') => W(name, 'soak', 23, 9, 4.4, { need, r: need > 4 ? 160 : 130, pct: 0.5, miss: 0.45, el }, rest);
export const spread = (name, el, n = 2, rest = 'marked: spread out!') => W(name, 'spread', 20, 6, 5, { n, r: 190, pct: 0.18, splash: 0.4, el }, rest);
export const drop = (name, el, n, col, rest = 'take your pool to the edge') => W(name, 'drop', 25, 8, 5, { n, rx: 130, life: 30, dps: 0.08, el, ...(col ? { col } : {}) }, rest);
export const beam = (name, el, rest = 'behind it, up on a ledge, or out of reach') => W(name, 'beam', 19, 10, 2.8, { chan: 2.1, pct: 0.15, el }, rest);
export const pull = (name, el, rest = 'walk away from it') => W(name, 'pull', 27, 12, 3.6, { speed: 118, r: 210, pct: 0.7, el }, rest);
export const flood = (name, el, style, rest = 'climb to a ledge!') => W(name, 'flood', 34, 5, 5.5, { dur: 9, dps: 0.13, el, style }, rest);
export const fall = (name, style, rest = 'keep off the broken ground', more = {}) => W(name, 'collapse', 24, 5, 3.4, { n: 2, w: 340, life: 12, dps: 0.19, style, ...more }, rest);
export const adds = (name, n, rest = 'kill the adds') => W(name, 'adds', 38, 14, 2, { n }, rest);
export const ward = (name, n, rest) => W(name, 'adds', 60, 8, 2.6, { n, shield: true }, rest);
export const kick = (name, el, rest, more = {}) => W(name, 'kick', 42, 14, 6, { brk: 0.058, fail: 0.65, el, ...more }, rest);

/** A stronghold's boss: three phases. ph = [[hp, name, say, abilities, open, pace]...] */
export const boss = (title, el, stack, addIds, abilities, ph, more = {}) => ({ title, el, enrage: { dungeon: 340, raid: 340, field: 0 }, stacks: { name: stack, max: 4, per: 0.15, dur: 14 }, adds: addIds, abilities, phases: ph.map(([hp, name, say, ab, open, pace]) => ({ hp, name, ...(say ? { say } : {}), abilities: ab, ...(open ? { open } : {}), ...(pace ? { pace } : {}) })), ...more });
/** A captain: two phases and a shorter life. */
export const captain = (title, el, hp, abilities, [n1, a1], [n2, say, a2, open], addIds) => ({ title, el, enrage: { dungeon: 0, raid: 0, field: 0 }, hp, ...(addIds ? { adds: addIds } : {}), abilities, phases: [{ hp: 1, name: n1, abilities: a1 }, { hp: 0.5, name: n2, say, abilities: a2, pace: 0.88, open }] });
const D = { dungeon: 0.45, raid: 0.3 };

export const FAR_SCRIPTS = {
  // ---------------------------------------------------------------- The Rootthrone: the hedge that learned to sit
  skullgrove_druid: captain('The Druid', 'poison', { dungeon: 0.85 }, { sow: drop('Sow the Dead', 'poison', 2, null), thorns: rain('Thorns Rise', 'poison'), grove: adds('The Grove Wakes', 2) },
    ['The Grove', ['sow', 'thorns']], ['The Grove Wakes', 'Up. Up, my saplings.', ['grove', 'thorns', 'sow'], 'grove'], ['twitchroot', 'gnashing_thicket']),
  thorn_saint: captain('The Thorn Saint', 'holy', { dungeon: 0.95 }, { crown: spread('Crown of Thorns', 'holy'), lance: beam('Bramble Light', 'holy'), kneel: soak('Kneel in the Briar', 'holy', 2) },
    ['The Bower', ['crown', 'lance']], ['Stigmata', 'It only hurts until it roots.', ['kneel', 'crown', 'lance'], 'kneel']),
  rootthrone_colossus: boss('The Colossus', 'poison', 'Root-Bound', ['twitchroot', 'plum_thorn_ape', 'thorn_bulwark_lancer'], {
    limb: front('Throne Limb', 'phys'), stride: wave('Root Stride', 'poison', 1, 'jump the roots'), heave: fall('The Roots Heave', 'grave', 'the floor is lifting: keep off it'),
    sap: drop('Black Sap', 'poison', 2, null), hedge: adds('The Hedge Closes', 3), draw: pull('It Draws Itself Up', 'poison', 'walk against the roots'), song: kick('Song of the Seat', 'poison', 'break its song: all damage on it!'),
  }, [[1, 'A Seat of Roots', null, ['limb', 'stride', 'hedge']], [0.65, 'The Roots Heave', 'MINE. THE ROAD IS MINE. HE SAID PLEASE.', ['heave', 'limb', 'sap', 'draw'], 'heave'], [0.3, 'The Hedge Is King', 'I GREW A CROWN. I AM STILL GROWING IT.', ['song', 'heave', 'stride', 'sap', 'limb'], 'song', 0.8]], { hp: { dungeon: 2.0 } }),

  // ---------------------------------------------------------------- The Drowned Light: an admiral, and every crew he lost
  drowned_captain: captain('The Captain', 'cold', { dungeon: 0.9 }, { hook: pull('Boathook', 'cold'), cut: front("Captain's Cut", 'phys'), hands: adds('All Hands', 2) },
    ['The Wreck Decks', ['cut', 'hook']], ['All Hands', 'Still got your flowers, Marra.', ['hands', 'cut', 'hook'], 'hands'], ['teal_reef_reaper', 'silver_needle_wraith']),
  coral_throne_leviathan: captain('The Coral Throne', 'cold', { dungeon: 0.8 }, { claw: front('Coral Claw', 'phys'), surge: wave('Reef Surge', 'cold', 2, 'jump the surge'), spines: rain('Spine Fall', 'cold') },
    ["The Keeper's Stair", ['claw', 'surge']], ['Spring Tide', null, ['spines', 'surge', 'claw'], 'spines']),
  the_hollow_admiral: boss('The Admiral', 'cold', 'Pressed Into Service', ['teal_reef_reaper', 'silver_needle_wraith', 'black_sand_scyther'], {
    broadside: beam('Broadside', 'phys', 'behind him, up on a ledge, or out of range'), sabre: front('Dress Sabre', 'phys'), press: spread('The Press Gang', 'cold', 2),
    crew: adds('Every Crew He Lost', 3), tide: flood('The Tide Is Called', 'cold', 'water'), under: pull('Undertow', 'cold', 'walk away from him, and keep walking'), bell: soak("Ship's Bell", 'cold', 3), orders: kick('Sailing Orders', 'cold', 'break the order: all damage on the Admiral!'),
  }, [[1, 'The Lamp Under Water', null, ['sabre', 'broadside', 'crew']], [0.62, 'The Tide Is Called', 'We hold the strait. Those are the orders. Make water.', ['tide', 'sabre', 'press', 'under'], 'tide'], [0.28, 'He Goes Back for Them', 'No hand of mine stays ashore.', ['orders', 'tide', 'bell', 'broadside', 'sabre'], 'orders', 0.8]], { hp: { dungeon: 1.2 } }),

  // ---------------------------------------------------------------- The Frozen Bastion: a fort that turned its head
  glacier_crown_titan: captain('The Glacier Crown', 'cold', { dungeon: 0.6 }, { fist: wave('Glacier Fist', 'cold', 1, 'jump the shock'), calve: fall('It Calves', 'chasm'), shard: rain('Crown Shards', 'cold') },
    ["The Titan's Gallery", ['fist', 'shard']], ['It Calves', null, ['calve', 'fist', 'shard'], 'calve']),
  blizzard_woolback: captain('The Woolback', 'cold', { dungeon: 0.6 }, { gore: front('Stampede', 'phys', 'out of its path, all the way', { len: 640 }), bellow: nova('White Bellow', 'cold'), drift: pull('Drift', 'cold') },
    ['The Pens', ['gore', 'bellow']], ['Whiteout', null, ['drift', 'gore', 'bellow'], 'drift']),
  frozen_bastion: boss('The Bastion', 'cold', 'Garrisoned', ['rime_husk', 'hoarfrost_stalker', 'rime_brute'], {
    breath: front('The North Wall Breathes', 'cold', 'get behind it', { len: 540 }), sortie: adds('The Sortie', 3), murder: rain('Murder Holes', 'cold', 5), rampart: nova('Rampart', 'cold'),
    crack: fall('The Ice Gives', 'chasm', 'keep off the cracking ice', { ledge: true }), watch: soak('The Night Watch', 'cold', 3, 'keep the watch together: into the gold'), posts: ward('Man the Posts', 2, 'kill the Warder: the walls are up'), heart: kick('The Heart Locks', 'cold', 'break the lock: all damage on it!'),
  }, [[1, 'The Gate Is Shut', null, ['breath', 'rampart', 'murder']], [0.65, 'Man the Posts', 'NONE SHALL COME DOWN. NONE SHALL GO UP.', ['posts', 'breath', 'watch', 'sortie'], 'posts'], [0.3, 'The Ice Gives', 'HOLD. UNTIL. SPRING.', ['heart', 'crack', 'breath', 'murder', 'watch'], 'heart', 0.8]], { hp: { dungeon: 1.35 } }),

  // ---------------------------------------------------------------- The Furnace Below
  kilnheart_juggernaut: captain('The Kilnheart', 'fire', D, { door: front('Kiln Door', 'fire'), bricks: rain('Firebrick', 'fire'), stoke: adds('Stokers', 2) },
    ['Number Two Kiln', ['door', 'bricks']], ['Stoked', null, ['stoke', 'door', 'bricks'], 'stoke'], ['cinder_husk', 'ember_pot_hurler']),
  molten_behemoth: captain('The Behemoth', 'fire', D, { slosh: wave('Slosh', 'fire', 2, 'jump the metal'), slag: drop('Slag', 'fire', 2, 'ember'), burst: nova('Burst', 'fire') },
    ['The Tapping Hall', ['slosh', 'slag']], ['Tapped', null, ['burst', 'slosh', 'slag'], 'burst']),
  furnace_colossus: boss('The Colossus', 'fire', 'Fired', ['cinder_husk', 'ember_pot_hurler', 'bronzeback_miner'], {
    grate: front('Grate Slam', 'fire'), clinker: rain('Clinker', 'fire', 6), slag: drop('Slag Brand', 'fire', 2, 'ember', 'carry your slag to the wall'), tap: wave('Tapped Iron', 'fire', 2, 'jump the metal'),
    pour: flood('The Great Pour', 'fire', 'fire', 'the floor is running iron: climb!'), charge: adds('Charging the Furnace', 3), flue: pull('The Flue Opens', 'fire', 'walk against the draught'), blast: kick('The Blast', 'fire', 'hit her till she coughs!'),
  }, [[1, 'The Hearth', null, ['grate', 'clinker', 'charge']], [0.65, 'The Great Pour', 'MORE. THERE IS A FLOOR TO LAY.', ['pour', 'tap', 'slag', 'grate'], 'pour'], [0.3, 'Blast Heat', 'HE WILL WANT IT WARM UNDERFOOT.', ['blast', 'flue', 'pour', 'clinker', 'slag'], 'blast', 0.8]], { hp: { dungeon: 1.4 } }),

  // ---------------------------------------------------------------- The Eye Below
  eye_tyrant: captain('The Eye Tyrant', 'arcane', { dungeon: 0.75 }, { gaze: beam('Regard', 'arcane', 'be beneath its notice: behind it or up high'), stalks: spread('Stalk Marks', 'arcane'), blink: nova('Blink', 'arcane') },
    ['The Hall That Looks', ['gaze', 'stalks']], ['Unblinking', null, ['blink', 'gaze', 'stalks'], 'blink']),
  all_seeing: captain('The All-Seeing', 'poison', { dungeon: 0.95 }, { weep: drop('It Weeps', 'poison', 2, null), look: front('It Looks', 'poison'), lids: adds('Lidless Choir', 2) },
    ['The Lidless Choir', ['weep', 'look']], ['Every Eye', null, ['lids', 'look', 'weep'], 'lids'], ['drifting_eye', 'spined_eye']),
  eclipse_wyrm: boss('The Wyrm', 'shadow', 'Eclipsed', ['shard_jaw', 'drifting_eye', 'starmaw'], {
    maw: front('It Opens', 'shadow', 'out of the mouth'), stars: rain('Eaten Stars', 'shadow', 6, 'they are falling out of it: step out of the rings'), corona: nova('Corona', 'fire'), umbra: drop('Umbra', 'shadow', 2, null, 'carry your dark to the edge'),
    gulf: fall('The Gulf', 'chasm', 'there is no floor there', { n: 3, w: 300 }), swallow: pull('It Swallows', 'shadow', 'walk away from the mouth'), shine: beam('The Sun It Ate', 'light'), noon: kick('Noon, Extinguished', 'shadow', 'break it before the last light goes!'), kin: adds('What Lives In It', 3),
  }, [[1, 'First Contact', null, ['maw', 'stars', 'kin']], [0.65, 'Totality', null, ['gulf', 'swallow', 'umbra', 'maw', 'corona'], 'gulf'], [0.3, 'The Sun It Ate', null, ['noon', 'shine', 'gulf', 'stars', 'umbra'], 'noon', 0.8]], { hp: { dungeon: 1.2 } }),

  // ---------------------------------------------------------------- The Long Table
  ck_furnace_regent: captain('The Cook', 'fire', D, { ladle: front('Ladle', 'fire'), spit: wave('Spitting Fat', 'fire', 2, 'jump the fat'), boil: flood('It Boils Over', 'fire', 'fire', 'up on the furniture!') },
    ['The Great Kitchen', ['ladle', 'spit']], ['It Boils Over', 'Service!', ['boil', 'ladle', 'spit'], 'boil']),
  ck_banquet_below: captain('The First Course', 'poison', D, { belch: drop('Remove', 'poison', 2, null), gulp: pull('Gulp', 'poison'), gravy: wave('Gravy', 'poison', 1, 'jump it') },
    ['The Cellar', ['belch', 'gravy']], ['Never Sent Up', null, ['gulp', 'belch', 'gravy'], 'gulp']),
  the_candle_king: boss('The Candle King', 'fire', 'Served', ['lacquered_corpse', 'ck_silverware_imp', 'ck_pantry_ghoul'], {
    taper: front('Taper Stroke', 'fire'), wax: drop('Hot Wax', 'fire', 2, 'ember', 'carry your wax to the edge of the hall'), light: spread('He Lights You', 'fire', 2, 'lit: get away from the others!'), serve: adds('Dinner Is Served', 3),
    snuff: nova('Snuff', 'shadow'), run: flood('The Wax Runs', 'fire', 'fire', 'up on a ledge!'), toast: soak('The Toast', 'fire', 3, 'raise it together: into the gold'), places: ward('Places, Please', 2, 'kill the Warder: the King is seated'), grace: kick('Grace', 'fire', 'do not let him finish grace!'),
  }, [[1, 'First Course', null, ['taper', 'wax', 'serve']], [0.65, 'The Wax Runs', 'Sit. SIT. It is getting cold.', ['run', 'light', 'taper', 'toast'], 'run'], [0.3, 'The Last Candle', 'He said he would not be long.', ['places', 'grace', 'snuff', 'run', 'wax'], 'places', 0.8]], { hp: { dungeon: 2.8 } }),

  // ---------------------------------------------------------------- The Oubliette
  phx_dh_12_03_the_hand_at_the_end_of_the_corridor: captain('The Hand', 'shadow', { dungeon: 0.6 }, { grasp: pull('It Beckons', 'shadow', 'do not go'), slap: front('Open Palm', 'phys', 'out of the palm', { len: 520 }), snap: nova('It Closes', 'shadow') },
    ['The Corridor', ['grasp', 'slap']], ['It Closes', null, ['snap', 'grasp', 'slap'], 'snap']),
  phx_dh_12_01_the_rack_that_wore_a_crown: captain('The Crowned Rack', 'blood', { dungeon: 0.65 }, { stretch: spread('Stretched', 'blood'), wheel: wave('The Wheel Turns', 'phys', 2, 'jump the wheel'), hooks: rain('Hooks', 'blood') },
    ['The Second Forgetting', ['stretch', 'wheel']], ['A Quarter Turn', null, ['hooks', 'wheel', 'stretch'], 'hooks']),
  ck_the_rack_saint: boss('The Rack Saint', 'blood', 'Forgiven', ['phx_dh_03_02_hinged_mask_inmate', 'flayed_crawler', 'cage_walker'], {
    arms: pull('He Opens His Arms', 'blood', 'he is calling you in: do not go'), turn: front('Turn of the Rack', 'blood'), forgive: soak('Absolution', 'holy', 3, 'be forgiven together: into the gold'), forget: spread('You Are Forgotten', 'shadow', 2, 'say your name and stand apart!'),
    kept: adds('The Kept', 3), drop: fall('The Trapdoors', 'spikes', 'keep off the traps', { n: 3, w: 280, ledge: true }), weep: rain('He Weeps for You', 'blood', 6), chain: ward('His Gaolers', 2, 'kill the Warder: he will not be parted from them'), last: kick('The Last Question', 'shadow', 'he must not ask it: all damage on him!'),
  }, [[1, 'The First Prisoner', 'I forgive you.', ['turn', 'weep', 'kept']], [0.65, 'The Trapdoors', 'I forgave them, too. They cried so.', ['drop', 'arms', 'forget', 'turn'], 'drop'], [0.3, 'The Last Question', 'Nobody ever asked me one. I shall ask you.', ['chain', 'last', 'forgive', 'arms', 'weep'], 'chain', 0.8]], { hp: { dungeon: 1.7 } }),

  // ---------------------------------------------------------------- Raid: the Empty Throne
  ck_reliquary_seraph: captain('The Seraph', 'holy', { dungeon: 0.5, raid: 0.7 }, { wing: front('Wing of Bone', 'holy'), light: beam('The Seal Shines', 'light'), relics: rain('Relic Fall', 'holy', 8), choir: spread('Antiphon', 'holy', 4), hold: soak('Hold the Seal', 'holy', 5, 'five or more in the gold!') },
    ['The Eighth Seal', ['wing', 'light', 'relics']], ['The Seal Opens', 'It was never meant to keep you out.', ['hold', 'choir', 'light', 'wing', 'relics'], 'hold']),
  ck_crownless_colossus: captain('The Colossus', 'phys', { dungeon: 0.5, raid: 0.36 }, { tread: wave('Tread', 'phys', 3, 'jump each step'), stair: fall('The Stair Breaks', 'chasm', 'keep off the broken stair', { n: 3, w: 360, ledge: true }), bow: nova('It Kneels', 'phys'), guard: adds("The Lord's Guard", 4) },
    ["The Lord's Own Stair", ['tread', 'bow']], ['Crownless', 'WHERE IS HE. WHERE. IS. HE.', ['stair', 'guard', 'tread', 'bow'], 'stair'], ['blacktower_knight', 'black_bastion_lancer']),
  the_throne_that_screams: boss('The Throne', 'shadow', 'Attendance', ['lacquered_corpse', 'blacktower_knight', 'choir_of_one', 'the_unsainted'], {
    arm: front('The Arm of the Chair', 'shadow', 'out of the front', { len: 540, kb: 1.8 }), court: adds('The Court Assembles', 4), kneel: soak('All Kneel', 'shadow', 5, 'five or more, kneel together in the gold!'), scream: W('The Scream', 'wave', 16, 6, 1.6, { speed: 430, h: 60, pct: 0.35, el: 'shadow', count: 3 }, 'three of them: jump each'),
    favour: spread('His Favour', 'shadow', 4, 'you have been noticed: stand apart!'), tithe: drop('Fealty', 'blood', 4, null, 'carry it to the edge'), dais: fall('The Dais Splits', 'chasm', 'keep off the breaking floor', { n: 3, w: 400, life: 14, ledge: true }), seat: pull('Be Seated', 'shadow', 'it wants you in the chair: walk away'),
    crown: rain('A Rain of Crowns', 'phys', 9), guard: ward('The Household Returns', 4, 'kill the Warder: the Throne is warded'), red: flood('The Carpet Runs', 'blood', 'fire', 'the red is rising: climb!'), name: kick('It Calls His Name', 'shadow', 'do not let it finish the name!', { cd: 45, cast: 7, brk: 0.05, fail: 0.6, say: 'VEL' }),
  }, [
    [1, 'An Empty Chair', null, ['arm', 'court', 'crown', 'kneel']],
    [0.75, 'Be Seated', 'SIT. SOMEBODY. SIT.', ['seat', 'favour', 'scream', 'arm', 'kneel'], 'seat'],
    [0.5, 'The Household Returns', 'HE IS ON THE ROAD. SET THE ROOM.', ['guard', 'dais', 'tithe', 'scream', 'arm'], 'guard'],
    [0.25, 'It Calls His Name', 'VEL', ['name', 'red', 'seat', 'crown', 'kneel', 'scream'], 'name', 0.8],
  ], { hp: { raid: 1.25 }, enrage: { dungeon: 420, raid: 480, field: 0 }, stacks: { name: 'Attendance', max: 5, per: 0.14, dur: 16 } }),
};

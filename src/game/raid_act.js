// Acts II and III (world_act.js): the strongholds of the Sunscorch, Phobos and Castle Velscour. The signature fights are written
// out here (after Velscour's phobosraids.js: the Third Latch's portcullises, the Elector's vote, the Armourer's quench troughs, the
// Iron Table's bonded pair, the Regent's falling stacks, the Queen's veil wardens, the Chancellor's two aisles, the Windward Knight's
// gales, the Eclipse's one lit lamp, and Lord Velscour's three battles); every other captain and boss of those strongholds gets a
// full fight built from its element and name (actScript), so none of them falls back to a field lord's two tricks.
import { ACT_BOSSES } from '../data/world_act.js';
import { W, front, wave, nova, rain, soak, spread, drop, beam, pull, flood, fall, adds, ward, kick, boss, captain } from './raid_far.js';

const RAID = { hp: { raid: 1.15 }, enrage: { dungeon: 420, raid: 480, field: 0 } };
export const ACT_SCRIPTS = {
  // ───────────────────────── Castle Velscour, wing by wing ─────────────────────────
  phx_ph_22_04_keeper_of_the_third_latch: boss('The Keeper', 'phys', 'Latched', ['phx_vk_07_01_blind_rack_homunculus'], {
    gates: fall('The Portcullises Drop', 'spikes', 'three gates fall: stand in the fourth', { n: 3, w: 420, life: 9 }), key: front('The Great Key', 'phys', 'out of the front', { len: 520 }), turn: wave('The Latch Turns', 'phys', 2, 'jump the bar'),
    muster: adds('Turn Out the Guard', 3), bolt: spread('Barred', 'phys', 2, 'barred: stand apart'), lock: kick('The Third Latch', 'phys', 'he is locking the yard: break it!'),
  }, [[1, 'The Lower Ward Gate', null, ['key', 'turn', 'muster']], [0.65, 'The Portcullises', 'Three down. One left. Choose.', ['gates', 'key', 'bolt'], 'gates'], [0.3, 'The Third Latch', 'Nobody has ever asked me to open it.', ['lock', 'gates', 'turn', 'bolt', 'key'], 'lock', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_22_10_the_oubliette_elector: boss('The Elector', 'shadow', 'Voted Down', ['phx_vk_08_10_sepulcher_cormorant'], {
    vote: spread('The Vote', 'shadow', 2, 'you are chained to another: stand apart'), floor: fall('The Floor Is Forgotten', 'chasm', 'keep off the falling floor', { n: 3, w: 320, life: 12, ledge: true }), chain: pull('Tether', 'shadow', 'walk against the chain'),
    ballot: rain('Black Ballots', 'shadow', 6), gavel: front('The Casting Vote', 'phys'), quorum: soak('A Quorum', 'shadow', 3, 'three in the gold or everyone falls'), count: kick('He Counts the Votes', 'shadow', 'stop the count!'),
  }, [[1, 'Who Votes Who Falls', null, ['gavel', 'ballot', 'vote']], [0.65, 'The Floor Is Forgotten', 'The motion is carried. The floor is not.', ['floor', 'chain', 'vote', 'gavel'], 'floor'], [0.3, 'The Count', 'Unanimous. I counted you twice.', ['count', 'quorum', 'floor', 'ballot', 'chain'], 'count', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_22_03_armourer_of_the_hollow_crown: boss('The Armourer', 'fire', 'Tempered', ['phx_vk_10_10_tongs_jaw_brute'], {
    heat: flood('The Forge Runs Over', 'fire', 'fire', 'the floor is white hot: climb'), quench: drop('Quench Troughs', 'cold', 3, [0.35, 0.7, 1], 'lead him through the water'), hammer: front('The Planishing Blow', 'fire', 'out of the front', { len: 480 }),
    sparks: rain('Sparks', 'fire', 7), crown: soak('The Hollow Crown', 'fire', 3, 'hold the crown together'), bellows: wave('The Great Bellows', 'fire', 2, 'jump the blast'), temper: kick('He Tempers in Blood', 'fire', 'break the tempering!'),
  }, [[1, 'The Forge', null, ['hammer', 'sparks', 'quench']], [0.65, 'White Heat', 'It wants a head in it. Any head.', ['heat', 'bellows', 'hammer', 'quench'], 'heat'], [0.3, 'Tempered in Blood', 'Hold still. This is the part that sings.', ['temper', 'crown', 'heat', 'sparks', 'bellows'], 'temper', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_22_06_brazier_duke: captain('The Brazier Duke', 'fire', { dungeon: 0.9 }, { coal: drop('Live Coals', 'fire', 2, null), sweep: front('The Brazier Swings', 'fire'), toast: soak('A Toast', 'fire', 2) },
    ['The Great Hearth', ['sweep', 'coal']], ['The Second Course', 'To absent friends. All of them.', ['toast', 'coal', 'sweep'], 'toast']),
  phx_ph_22_01_the_iron_table_marshal: boss('The Marshal', 'phys', 'Seated', ['phx_vk_11_10_feast_scraps_mastiff'], {
    carve: front('He Carves', 'phys', 'out of the front', { len: 520 }), places: spread('Set Places', 'phys', 3, 'you have a place set: stand apart'), table: wave('The Table Turns', 'phys', 3, 'jump the table'),
    duke: ward('The Brazier Duke Returns', 2, 'kill the Duke: the Marshal will not fall beside him'), feast: adds('The Feast That Walks', 4), grace: soak('Say Grace', 'holy', 3, 'together, in the gold'), last: kick('The Last Course', 'phys', 'he is serving the last course: stop him!'),
  }, [[1, 'The Iron Table', null, ['carve', 'table', 'feast']], [0.65, 'The Bonded Pair', 'My lord Duke. You are late to table.', ['duke', 'places', 'carve', 'table'], 'duke'], [0.3, 'The Last Course', 'Sit. It is rude to die standing.', ['last', 'grace', 'places', 'table', 'carve'], 'last', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_22_08_the_long_stacks_regent: boss('The Regent', 'arcane', 'Indexed', ['phx_vk_09_06_book_louse_titan'], {
    stacks: fall('The Stacks Fall', 'spikes', 'keep out from under the shelves', { n: 3, w: 300, life: 10 }), glyph: soak('The Memory Glyph', 'arcane', 3, 'stand on the glyph you were shown'), quote: beam('Citation', 'arcane'),
    errata: spread('Errata', 'arcane', 2, 'you are a misprint: stand apart'), pages: rain('Loose Leaves', 'arcane', 7), shh: nova('Silence', 'arcane'), index: kick('The Forbidden Index', 'arcane', 'do not let her finish the entry!'),
  }, [[1, 'The Long Stacks', null, ['quote', 'pages', 'errata']], [0.65, 'The Stacks Fall', 'You are overdue.', ['stacks', 'glyph', 'quote', 'shh'], 'stacks'], [0.3, 'The Forbidden Index', 'Under V. There is only one entry under V.', ['index', 'glyph', 'stacks', 'pages', 'errata'], 'index', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_23_04_the_queen_of_iron_pennants: boss('The Queen', 'phys', 'Collared', ['phx_vk_13_10_broken_perch_harrier', 'phx_vk_12_01_glasshouse_pod_fiend'], {
    veil: ward('The Veil Wardens', 3, 'she is in the Veil: kill her Wardens'), lash: front('Pennant Lash', 'phys', 'out of the front', { len: 560 }), cages: fall('The Cages Drop', 'spikes', 'keep out from under the cages', { n: 3, w: 300, life: 10 }),
    loose: adds('Open the Cages', 4), leash: pull('The Leash', 'phys', 'walk against the leash'), pollen: drop('Black Pollen', 'poison', 3, null), heel: kick('To Heel', 'phys', 'she is calling the whole menagerie: stop her!'),
  }, [[1, 'Mistress of the Menagerie', null, ['lash', 'loose', 'pollen']], [0.65, 'The Veil', 'You may look. You may not touch.', ['veil', 'cages', 'leash', 'lash'], 'veil'], [0.3, 'To Heel', 'Everything in this house comes when I call.', ['heel', 'veil', 'cages', 'pollen', 'leash'], 'heel', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_22_09_ash_chancellor_of_the_sanctuaries: boss('The Chancellor', 'fire', 'Anathema', ['phx_vk_14_06_prayer_kneeler_walker'], {
    light: soak('The Light Aisle', 'holy', 3, 'the marked stand in the gold'), void: spread('The Void Aisle', 'shadow', 3, 'the unmarked stand apart'), censer: wave('The Censer Swings', 'fire', 2, 'jump the chain'),
    ash: rain('Ash of the Nave', 'fire', 7), psalm: beam('The Black Psalm', 'shadow'), choir: adds('The Choir of Ash', 3), creed: kick('The Creed Reversed', 'shadow', 'he is unsaying the creed: break it!'),
  }, [[1, 'Voice of the Black Nave', null, ['censer', 'ash', 'choir']], [0.65, 'Two Aisles', 'Light to my right. The rest of you know where to stand.', ['light', 'void', 'psalm', 'censer'], 'light'], [0.3, 'The Creed Reversed', 'I believed all of it. That was the difficulty.', ['creed', 'void', 'light', 'ash', 'psalm'], 'creed', 0.82]], { hp: { dungeon: 2.0 } }),
  phx_ph_23_05_the_spire_warden: captain('The Spire Warden', 'light', { raid: 0.5 }, { gust: wave('Updraught', 'light', 2, 'jump the gust'), rod: rain('The Rods Answer', 'light', 7), hold: soak('Hold the Stair', 'phys', 4), turn: front('He Turns the Stair', 'phys') },
    ['The Ossein Stair', ['gust', 'turn', 'rod']], ['The Stair Collapses', 'It only ever went up.', ['hold', 'rod', 'gust', 'turn'], 'hold']),
  phx_ph_23_08_duke_of_the_last_span: captain('The Duke', 'phys', { raid: 0.5 }, { span: fall('The Span Breaks', 'chasm', 'keep off the breaking span', { n: 3, w: 360, ledge: true }), charge: front('The Duke Rides', 'phys', 'out of his road', { len: 640, kb: 2 }), toll: spread('The Toll', 'phys', 4), men: adds('His Bridge Guard', 3) },
    ["The Storm Spire's Head", ['charge', 'toll', 'men']], ['The Last Span', 'Nobody crosses. I never did.', ['span', 'charge', 'toll', 'men'], 'span']),
  phx_ph_23_03_the_windward_black_knight: boss('The Black Knight', 'light', 'Windward', ['phx_vk_16_10_sky_rake_centipede'], {
    gale: pull('The Gale', 'light', 'it blows for the brink: get behind a buttress'), brink: fall('The Parapet Goes', 'chasm', 'keep off the edge', { n: 3, w: 400, life: 14, ledge: true }), lance: front('Windward Lance', 'light', 'out of the lance', { len: 620, kb: 2 }),
    bolt: rain('Forked Sky', 'light', 9), squall: wave('Squall Line', 'light', 3, 'jump each squall'), lee: soak('The Lee', 'phys', 5, 'five or more in the lee of the buttress'), marked: spread('Struck', 'light', 4, 'you are the tallest thing here: stand apart'),
    riders: ward('The Storm Riders', 4, 'kill the Rider: he holds the bridge through them'), horn: kick('He Sounds the Bridge', 'light', 'he is calling the storm down the bridge: stop him!', { cd: 45, cast: 7 }),
  }, [[1, 'Who Holds the Storm Bridge', null, ['lance', 'bolt', 'squall', 'lee']], [0.75, 'The Gale', 'Lean into it. I have, these four hundred years.', ['gale', 'marked', 'lance', 'squall', 'lee'], 'gale'], [0.5, 'The Storm Riders', 'TO ME. THE BRIDGE STANDS.', ['riders', 'brink', 'bolt', 'lance', 'gale'], 'riders'], [0.25, 'He Sounds the Bridge', 'THEN WE GO OVER TOGETHER.', ['horn', 'brink', 'gale', 'marked', 'squall', 'bolt'], 'horn', 0.8]], { ...RAID, stacks: { name: 'Windward', max: 5, per: 0.14, dur: 16 } }),
  phx_ph_23_07_the_stair_that_bears_a_crown: captain('The Crowned Stair', 'shadow', { raid: 0.5 }, { step: wave('It Takes a Step', 'phys', 3, 'jump each tread'), fold: fall('The Stair Folds', 'chasm', 'keep off the folding stair', { n: 3, w: 340, ledge: true }), crown: soak('Bear the Crown', 'shadow', 5), fall2: rain('Balusters', 'phys', 8) },
    ['The Red Span', ['step', 'fall2', 'crown']], ['The Stair Folds', null, ['fold', 'step', 'crown', 'fall2'], 'fold']),
  phx_hk_06_05_the_blood_rampart_regent: captain('The Regent', 'blood', { raid: 0.5 }, { tide: flood('The Blood Spire Runs', 'blood', 'fire', 'the red is rising: climb'), cut: front("The Regent's Cut", 'blood'), tithe: drop('Blood Tithe', 'blood', 4, null), oath: spread('Oathbound', 'blood', 4) },
    ['The Shadow Spire', ['cut', 'tithe', 'oath']], ['The Blood Spire Runs', 'It is all his. It only passes through us.', ['tide', 'cut', 'oath', 'tithe'], 'tide']),
  phx_ph_23_10_the_high_ward_s_eclipse: boss('The Eclipse', 'shadow', 'Occluded', ['phx_vk_19_05_door_shadow_hoarder'], {
    sweep: beam('The Sweeping Dark', 'shadow', 'one seam is lit: stand in it, or behind it'), total: flood('Total Eclipse', 'shadow', 'fire', 'only the lamp is safe: up to the lamp!'), lamp: soak('The Lamp', 'holy', 5, 'five or more keep the lamp lit'),
    corona: nova('Corona', 'shadow'), umbra: drop('Umbra', 'shadow', 4, [0.4, 0.2, 0.7], 'carry the dark to the edge'), limb: front('The Limb of the Moon', 'shadow', 'out of the front', { len: 560 }), shades: adds('The Antechamber Fills', 4),
    star: spread('Bailey Beads', 'light', 4, 'you are a bead of light: stand apart'), wane: kick('Totality', 'shadow', 'it is closing the last light: break it!', { cd: 45, cast: 7 }),
  }, [[1, 'Shadow on the Throne Antechambers', null, ['limb', 'umbra', 'shades', 'lamp']], [0.75, 'The Sweeping Dark', null, ['sweep', 'star', 'limb', 'lamp', 'corona'], 'sweep'], [0.5, 'Total Eclipse', 'THERE WAS A LAMP. THERE IS ALWAYS ONE LAMP.', ['total', 'umbra', 'sweep', 'shades', 'limb'], 'total'], [0.25, 'Totality', null, ['wane', 'total', 'star', 'corona', 'sweep', 'lamp'], 'wane', 0.8]], { ...RAID, stacks: { name: 'Occluded', max: 5, per: 0.14, dur: 16 } }),

  // ───────────────────────── The Throne Above: Lord Velscour's three battles. He changes as he is worn down. ─────────────────────────
  phx_vk_24_01_lord_velscour: velscour('24', 'holy', 'Cathedral of Ruin', 'Tolled', {
    toll: nova('The Bell Tolls', 'holy', 'only the lee of a pillar is safe: get behind one'), pillar: fall('A Pillar Comes Down', 'spikes', 'keep out from under it', { n: 3, w: 360, life: 12 }), nave: front('The Length of the Nave', 'holy', 'out of the aisle', { len: 680, kb: 2 }),
    glass: rain('The Rose Window', 'holy', 10), pew: wave('The Pews Rise', 'phys', 3, 'jump each rank'), kneel: soak('Kneel', 'holy', 5, 'five or more, kneel in the gold'), psalm: spread('Named in the Psalm', 'holy', 4, 'he has named you: stand apart'),
    choir: ward('The Choir Returns', 4, 'kill the Warder: he sings through them'), amen: kick('The Last Amen', 'holy', 'do not let him finish it!', { cd: 45, cast: 7 }),
  }, ['I built it to be knelt in. Kneel.', 'YOU HEAR A BELL. I AM THE BELL.', 'ALPHA. I WAS HERE BEFORE THE WORD FOR HERE.', 'OMEGA. I AM WHAT IS LEFT WHEN THE BELLS STOP.']),
  phx_vk_22_01_lord_velscour: velscour('22', 'blood', 'The Crimson Dynasty', 'Tithed', {
    tide: flood('The Crimson Tide', 'blood', 'fire', 'the red is rising: climb'), ring: fall('The Hall Narrows', 'chasm', 'the floor is closing in: keep to the middle', { n: 3, w: 420, life: 16, ledge: true }), reign: front('A Thousand-Year Reign', 'blood', 'out of the front', { len: 640, kb: 2 }),
    pools: drop('Tide Pools', 'blood', 4, null, 'carry the blood to the edge'), knights: ward('Blood Tithe Knights', 4, 'kill the Tithe Knights: they are healing him'), heirs: adds('The Dynasty', 4), tithe: soak('The Tithe', 'blood', 5, 'five or more pay it together'),
    line: spread('Of the Blood', 'blood', 4, 'you are of the line: stand apart'), crown: kick('He Crowns Himself', 'blood', 'stop the coronation!', { cd: 45, cast: 7 }),
  }, ['You have come a long way to be eaten in a nice room.', 'PHOBOS WAS A LARDER. YOU ARE WALKING IN THE PANTRY.', 'ALPHA. THE FIRST HUNGER.', 'OMEGA. THE LAST PLATE.']),
  phx_vk_23_01_lord_velscour: velscour('23', 'shadow', 'The Obsidian Eclipse', 'Eclipsed', {
    well: pull('The Gravity Well', 'shadow', 'walk away from him, now'), horizon: nova('Event Horizon', 'shadow', 'out past the ring'), dark: beam('A Line of Night', 'shadow', 'behind him, or up on a ledge'),
    shards: rain('Obsidian Rain', 'shadow', 10), orbit: wave('Orbit', 'shadow', 3, 'jump each pass'), lamp: soak('Keep One Light', 'holy', 5, 'five or more keep the light'), umbra: drop('Umbra', 'shadow', 4, [0.4, 0.2, 0.7], 'carry the dark to the edge'),
    moons: ward('The Dead Moons', 4, 'kill the Warder: the moons hold him up'), sing: kick('The Singularity', 'shadow', 'he is folding the room: break it!', { cd: 45, cast: 7 }),
  }, ['Look up. I had the sky taken away years ago.', 'IT IS NOT DARK. IT IS ME, CLOSER.', 'ALPHA. BEFORE THE FIRST LAMP.', 'OMEGA. AFTER THE LAST.']),

  // ───────────────────────── a few of the others by hand ─────────────────────────
  sk_the_mask_beneath_the_pyramid: boss('The Mask', 'shadow', 'Unwrapped', ['sk_bitumen_sickle_bearer', 'sk_coffin_latch_khopesh'], {
    gaze: beam('The Mask Looks', 'shadow', 'behind it, or up on a ledge'), sand: flood('The Chamber Fills', 'phys', 'fire', 'the sand is rising: climb'), wraps: pull('Wrappings', 'shadow', 'walk against the linen'),
    curse: spread("The Embalmer's Mark", 'poison', 4, 'marked for the jars: stand apart'), jars: drop('Canopic Spill', 'poison', 4, null), court: ward('The Buried Court', 4, 'kill the Warder: the Mask is worn by them'), weigh: soak('The Weighing', 'holy', 5, 'five or more on the scale'),
    lid: fall('The Lid Comes Down', 'spikes', 'keep out from under the stone', { n: 3, w: 380, life: 12 }), name: kick('It Says Your True Name', 'shadow', 'do not let it finish!', { cd: 45, cast: 7 }),
  }, [[1, 'The Mask Beneath the Pyramid', null, ['gaze', 'jars', 'curse', 'weigh']], [0.75, 'Wrappings', 'THERE IS NO FACE. THERE WAS NEVER A FACE.', ['wraps', 'lid', 'gaze', 'curse', 'weigh'], 'wraps'], [0.5, 'The Buried Court', 'RISE. HE IS WEARING ME AGAIN.', ['court', 'sand', 'jars', 'gaze', 'wraps'], 'court'], [0.25, 'Your True Name', null, ['name', 'sand', 'lid', 'curse', 'gaze', 'weigh'], 'name', 0.8]], { ...RAID, stacks: { name: 'Unwrapped', max: 5, per: 0.14, dur: 16 } }),
  sk_the_last_mirage_at_world_s_end: boss('The Mirage', 'arcane', 'Unreal', ['sk_sextant_hush_djinn', 'sk_bronze_sextant_lurker'], {
    false1: adds('It Is Not There', 4), twin: ward('The True One', 3, 'kill the true image: the rest are heat'), haze: flood('Heat Haze', 'fire', 'fire', 'the air is burning low: climb'), star: rain('The Wrong Stars', 'arcane', 10),
    lens: beam('The Lens', 'light', 'behind it, or up on a ledge'), well: pull('The Horizon Comes In', 'arcane', 'walk away from the edge of the world'), thirst: spread('Thirst', 'fire', 4, 'you are seeing water: stand apart'),
    oasis: soak('The One True Well', 'cold', 5, 'five or more at the real water'), end: kick("World's End", 'arcane', 'it is ending the world a little: stop it!', { cd: 45, cast: 7 }),
  }, [[1, 'The Last Mirage', null, ['lens', 'star', 'thirst', 'oasis']], [0.75, 'It Is Not There', 'YOU HAVE BEEN WALKING TOWARD ME ALL YOUR LIFE.', ['false1', 'well', 'lens', 'thirst', 'oasis'], 'false1'], [0.5, 'The True One', null, ['twin', 'haze', 'star', 'lens', 'well'], 'twin'], [0.25, "World's End", 'THERE IS NO FARTHER.', ['end', 'haze', 'well', 'thirst', 'star', 'oasis'], 'end', 0.8]], { ...RAID, stacks: { name: 'Unreal', max: 5, per: 0.14, dur: 16 } }),
  hv_throne_5: boss('The Sovereign', 'holy', 'Beheld', ['hv_seraph_1', 'hv_templar_1'], {
    dawn: flood('The First Light', 'holy', 'fire', 'it is too bright below: climb'), gaze: beam('Regard', 'holy', 'behind it, or up on a ledge'), wings: front('Six Wings', 'holy', 'out of the front', { len: 620, kb: 2 }),
    wheel: wave('The Wheel Within', 'holy', 3, 'jump each rim'), judged: spread('Weighed', 'holy', 4, 'you are being weighed: stand apart'), host: ward('The Host', 4, 'kill the Warder: it shines through them'), hymn: soak('The Hymn', 'holy', 5, 'five or more sing it'),
    stars: rain('Falling Thrones', 'holy', 10), word: kick('The First Word', 'holy', 'do not let it be said again!', { cd: 45, cast: 7 }),
  }, [[1, 'The Sovereign of the First Light', null, ['wings', 'stars', 'judged', 'hymn']], [0.75, 'Regard', 'WE STOPPED ANSWERING. WE DID NOT STOP LISTENING.', ['gaze', 'wheel', 'wings', 'judged', 'hymn'], 'gaze'], [0.5, 'The Host', null, ['host', 'dawn', 'stars', 'gaze', 'wheel'], 'host'], [0.25, 'The First Word', 'LET THERE BE', ['word', 'dawn', 'wheel', 'judged', 'stars', 'hymn'], 'word', 0.8]], { ...RAID, stacks: { name: 'Beheld', max: 5, per: 0.14, dur: 16 } }),
};
/** Lord Velscour: four forms (the roster's _01 to _04 of that battle), a new one at each quarter of his life. */
function velscour(n, el, title, stack, ab, says) {
  const ids = [1, 2, 3, 4].map(i => `phx_vk_${n}_0${i}_` + ['lord_velscour', 'demon_lord_velscour', 'demon_lord_velscour_alpha_being', 'demon_lord_velscour_omega_destroyer_of_worlds'][i - 1]), k = Object.keys(ab);
  return boss('Velscour', el, stack, ['phx_vk_19_06_crownless_signal_wisp', 'phx_vk_21_10_halo_thorn_corruptor'], ab, [
    [1, title, says[0], [k[2], k[3], k[4], k[5]]],
    [0.75, 'Demon Lord Velscour', says[1], [k[0], k[6], k[2], k[4], k[5]], k[0]],
    [0.5, 'Alpha Being', says[2], [k[7], k[1], k[3], k[2], k[0]], k[7]],
    [0.25, 'Omega: Destroyer of Worlds', says[3], [k[8], k[1], k[0], k[6], k[3], k[5]], k[8], 0.78],
  ], { hp: { raid: 1.4 }, enrage: { dungeon: 480, raid: 600, field: 0 }, stacks: { name: stack, max: 5, per: 0.14, dur: 16 }, morph: [null, ids[1], ids[2], ids[3]] });
}

// ───────────────────────── everyone else: a fight from the creature's element and name ─────────────────────────
const WORDS = {
  fire: ['Cinder Sweep', 'Kiln Breath', 'Ember Rain', 'Slag Tide', 'Live Coals', 'The Hearth Opens', 'Flashover'], cold: ['Rime Sweep', 'Black Ice', 'Hail', 'Meltwater', 'Frost Pools', 'The Thaw', 'Whiteout'],
  poison: ['Rot Sweep', 'Miasma', 'Spore Fall', 'The Sump Rises', 'Bile', 'The Bloom', 'Last Breath'], shadow: ['Night Sweep', 'A Line of Dark', 'Falling Shades', 'The Dark Rises', 'Umbra', 'The Unlit', 'Lights Out'],
  holy: ['Censer Sweep', 'The Litany', 'Relic Fall', 'The Font Runs Over', 'Anointing', 'The Blessing', 'Benediction'], arcane: ['Sigil Sweep', 'The Lens', 'Glyph Fall', 'The Tide of Ink', 'Runes', 'The Sealing', 'Unwritten'],
  light: ['Storm Sweep', 'Forked Light', 'Thunderstones', 'The Squall', 'Static', 'The Charge', 'Thunderhead'], blood: ['Red Sweep', 'The Vein', 'Red Rain', 'The Red Rises', 'Blood Tithe', 'The Letting', 'Exsanguine'],
  phys: ['Great Sweep', 'The Charge', 'Rubble', 'The Floor Gives', 'Caltrops', 'The Muster', 'No Quarter'], acid: ['Etching Sweep', 'The Spit', 'Acid Rain', 'The Vats Spill', 'Pools', 'The Slough', 'Dissolve'],
};
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const cache = new Map();
/** The script of a stronghold's captain or boss that has none written out (null for anyone else). */
export function actScript(m) {
  const id = m.def && m.def.id, B = id && ACT_BOSSES[id]; if (!B) return null;
  if (cache.has(id)) return cache.get(id);
  const el = WORDS[m.def.el] ? m.def.el : 'phys', w = WORDS[el], h = hash(id), short = m.def.name.replace(/^(The|Lord|Lady|Captain|Admiral|Queen|King|Empress|Pharaoh|Doctor|Madam|Marshal|Mother) /, '').split(/,| of | the /)[0], title = /^The /.test(m.def.name) ? m.def.name.split(/,| of /)[0] : short;
  const raid = B.tier === 'raid', n = raid ? 4 : 2, alt = (a, b) => ((h >> 3) & 1 ? a : b), alt2 = (a, b) => ((h >> 5) & 1 ? a : b);
  const ab = {
    a: front(w[0], el), b: alt(wave(w[1], el, raid ? 3 : 2), beam(w[1], el)), c: rain(w[2], el, raid ? 8 : 5), d: alt2(flood(w[3], el, 'fire'), fall(w[3], 'chasm', 'keep off the broken ground', { n: raid ? 3 : 2, ledge: true })),
    e: alt(drop(w[4], el, n, null), spread(w[4], el, n)), f: alt2(adds(w[5], raid ? 4 : 2), soak(w[5], el, raid ? 5 : 3)), g: kick(w[6], el, 'break it: all damage on ' + title + '!'),
  };
  let sc;
  if (B.role === 'captain') { const ks = [['a', 'b', 'e'], ['a', 'c', 'f'], ['a', 'b', 'c'], ['a', 'e', 'f']][h % 4], open = ks[2];
    sc = captain(title, el, raid ? { raid: 0.5 } : { dungeon: 0.85 }, Object.fromEntries(ks.map(k => [k, ab[k]])), [m.def.name, [ks[0], ks[1]]], [ab[open].name, null, [open, ks[0], ks[1]], open]); }
  else sc = boss(title, el, ['Marked', 'Branded', 'Sworn', 'Claimed', 'Numbered'][h % 5], [], ab, [[1, m.def.name, null, ['a', 'c', 'f']], [0.65, ab.d.name, null, ['d', 'b', 'e', 'a'], 'd'], [0.3, ab.g.name, null, ['g', 'd', 'c', 'e', 'b'], 'g', 0.82]], raid ? RAID : { hp: { dungeon: 2.0 } });
  cache.set(id, sc); return sc;
}

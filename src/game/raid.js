// Boss encounters with raid mechanics, after modern WoW raids (see Velscour's docs/RAID_MECHANICS.md), turned
// to a side view on footholds. A boss runs a script: phases at life thresholds, each with a timeline of named
// abilities on their own timers, one cast at a time with a cast bar and 2.5 s of quiet after anything lethal.
//
// Mechanics (MECH below) and how a hero answers them:
//   soak     a gold column: stand in it together, the hit is split between everyone inside; empty, it hits all
//   spread   marked heroes burst after a countdown: move apart (the marked to their own spot, the rest away)
//   drop     marked heroes leave a lasting pool where they stand when it ends: take it to the edge of the room
//   frontal  a red band in front of the boss: step behind it or out of reach
//   beam     a long channel at chest height across the room: get behind the boss or up on a ledge
//   nova     a ring around the boss: get out of it (a knock back follows)
//   wave     a shockwave rolls along the floor: jump it, or stand on a ledge
//   pull     the boss draws everyone in, then crushes what is close: walk against the pull
//   flood    the floor floods / burns for a while: climb onto a ledge
//   collapse stretches of floor give way and stay deadly for a while: keep off them
//   rain     columns fall where heroes stand: step out of the rings
//   adds     the boss calls help; a warder makes it immune until the warder dies (kill it first)
//   kick     a great cast with a break bar: hurt the boss enough before it ends (stuns count triple) or all suffer
//   stacks   (passive) the boss's swings stack a wound on its target: at the cap the boss turns to another hero
//            (a tank swap) and a font of mercy appears that clears the wound for whoever stands in it
// Every telegraph carries a machine-readable shape so the Bot (brain.js) answers it: planFor(h) / focusFor(h).
// Enrage: past the timer the boss hits far harder and casts faster. Breaking a ward or a big cast leaves the boss
// EXPOSED (+50% damage taken) for a burn window.
import { G, emit, rnd, ri, pick, chance, clamp } from '../state.js';
import { hit, heal, sfxAt, elemRgb, elemCore } from './combat.js';
import { rumble } from '../core/input.js';
import { spawnProj, blast, spr, flashFx, elemBurst } from './effects.js';
import { SHAPES } from '../gfx/fx.js';
import { dropTo } from './body.js';
import { Mob } from './actor.js';
import { mobDef, BEST } from './bestiary.js';
import { mobSprite } from '../gfx/sprites.js';
import { MAPS } from '../data/world.js';
import { FAR_SCRIPTS } from './raid_far.js';
import { ACT_SCRIPTS, actScript } from './raid_act.js';
import { fxFoe, fxRaid } from '../gfx/spellfx/spellfx.js';
// looks: gfx/spellfx/foe.js draws the mechanics when the spell effects are on; the plain pictures below when they are off
const foeFx = (kind, m, o) => { if (!fxFoe(kind, m, o)) flashFx(o); };

const TIER_K = { raid: 1, dungeon: 0.85, field: 0.5 };
const COL = { red: [1, 0.22, 0.14], gold: [1, 0.78, 0.25], violet: [0.72, 0.3, 1], green: [0.45, 0.95, 0.3], blue: [0.35, 0.7, 1], white: [1, 1, 1], ember: [1, 0.45, 0.12], holy: [1, 0.92, 0.6] };

// ------------------------------------------------------------------ the scripts
// ability: { name, kind, cd, first, cast, ...mechanic params, warn: [head, rest] }   (times in seconds)
// phase:   { hp: start below this life fraction, name, say, abilities: [ids], open: id cast at once, pace: cd multiplier }
const A = (name, kind, cd, first, cast, more = {}) => ({ name, kind, cd, first, cast, ...more });
export const SCRIPTS = {
  barrow_prior: {
    title: 'Prior Aldous the Unburied', el: 'shadow', enrage: { dungeon: 300, raid: 300, field: 0 }, hp: { dungeon: 2.6 },
    stacks: { name: 'Grave-Rot', max: 4, per: 0.15, dur: 14 },
    adds: ['barrow_bone_hound', 'barrow_delver', 'gaunt_pikeman', 'chain_penitent'],
    abilities: {
      bell: A('Grave Bell', 'soak', 22, 8, 4.2, { need: 2, r: 120, pct: 0.5, miss: 0.4, el: 'shadow', warn: ['GRAVE BELL', 'stand in the gold together'] }),
      rite: A('Burial Rite', 'frontal', 14, 4, 1.8, { len: 420, pct: 0.6, kb: 1.2, el: 'shadow', warn: ['BURIAL RITE', 'get out of the front'] }),
      mourners: A('Call the Mourners', 'adds', 40, 18, 2, { n: 3, warn: ['MOURNERS RISE', 'kill the adds'] }),
      graves: A('Open Graves', 'collapse', 26, 6, 3.4, { n: 2, w: 380, life: 14, dps: 0.16, style: 'grave', warn: ['THE GRAVES OPEN', 'keep off the broken ground'] }),
      dust: A('Requiem of Dust', 'kick', 45, 20, 6, { brk: 0.055, fail: 0.6, el: 'shadow', warn: ['REQUIEM OF DUST', 'break his cast: hit him hard!'] }),
      rites: A('Last Rites', 'wave', 13, 3, 1.4, { speed: 420, h: 56, pct: 0.35, el: 'shadow', count: 1, warn: ['LAST RITES', 'jump the wave'] }),
    },
    phases: [
      { hp: 1, name: 'The Prior Wakes', abilities: ['rite', 'bell', 'mourners'] },
      { hp: 0.65, name: 'The Barrow Opens', say: 'Lie down. All of you. There is room.', abilities: ['graves', 'rite', 'bell', 'dust'], open: 'graves' },
      { hp: 0.3, name: 'Unburied', say: 'I was buried once. It did not take.', abilities: ['rites', 'graves', 'rite', 'bell', 'dust'], pace: 0.8, open: 'rites' },
    ],
  },
  phx_dh_11_07_the_drowned_regent_in_his_chair: {
    title: 'Regent Halloway', el: 'cold', enrage: { dungeon: 330, raid: 330, field: 0 }, hp: { dungeon: 1.5 },
    stacks: { name: 'Weight of the Chair', max: 4, per: 0.15, dur: 14 },
    adds: ['phx_dh_02_01_sluice_mask_drowned', 'phx_dh_02_03_waterlogged_crypt_sinner', 'phx_dh_02_07_drowned_tallyman'],
    abilities: {
      decree: A('Brine Decree', 'drop', 24, 6, 5, { n: 2, rx: 130, life: 40, dps: 0.09, el: 'poison', warn: ['BRINE DECREE', 'take your pool to the edge of the room'] }),
      backhand: A('Courtly Backhand', 'frontal', 12, 3, 1.6, { len: 380, pct: 0.55, kb: 1.6, el: 'cold', warn: ['COURTLY BACKHAND', 'step out of the front'] }),
      petition: A('The Petitioners', 'adds', 38, 15, 2, { n: 3, warn: ['PETITIONERS APPROACH', 'cut them down'] }),
      rises: A('The Cistern Rises', 'flood', 34, 4, 5.5, { dur: 9, dps: 0.13, el: 'cold', style: 'water', warn: ['THE CISTERN RISES', 'climb to a ledge!'] }),
      undertow: A('Undertow', 'pull', 28, 14, 3.6, { speed: 115, r: 190, pct: 0.7, el: 'cold', warn: ['UNDERTOW', 'walk away from the chair'] }),
      requiem: A('Drowning Requiem', 'kick', 40, 10, 6, { brk: 0.055, fail: 0.65, el: 'cold', warn: ['DROWNING REQUIEM', 'interrupt him: all damage on the Regent!'] }),
      surge: A('Tidal Surge', 'wave', 15, 6, 1.5, { speed: 400, h: 58, pct: 0.35, el: 'cold', count: 2, warn: ['TIDAL SURGE', 'jump the waves'] }),
    },
    phases: [
      { hp: 1, name: 'The Audience', abilities: ['backhand', 'decree', 'petition'] },
      { hp: 0.6, name: 'High Water', say: 'The court is in session. The court is under water.', abilities: ['rises', 'backhand', 'undertow', 'decree'], open: 'rises' },
      { hp: 0.25, name: 'The Drowned Court', say: 'Kneel, and drink.', abilities: ['requiem', 'surge', 'rises', 'backhand', 'decree'], pace: 0.8, open: 'requiem' },
    ],
  },
  phx_dh_11_01_the_reliquary_that_kneels: {
    title: 'Saint Ivo', el: 'holy', enrage: { dungeon: 330, raid: 330, field: 0 },
    stacks: { name: 'Censure', max: 4, per: 0.15, dur: 14 },
    adds: ['phx_dh_01_03_mandible_chanter', 'phx_dh_04_01_censer_throat_cantor', 'phx_dh_04_04_wax_vestment_priest'],
    abilities: {
      kneel: A('Genuflection', 'soak', 20, 7, 4.2, { need: 3, r: 130, pct: 0.5, miss: 0.45, el: 'holy', warn: ['GENUFLECTION', 'kneel together in the gold'] }),
      beam: A('Reliquary Light', 'beam', 18, 12, 2.8, { chan: 2, pct: 0.14, el: 'light', warn: ['RELIQUARY LIGHT', 'get behind him, up on a ledge, or out of reach'] }),
      choir: A('The Choir Assembles', 'adds', 50, 16, 2.5, { n: 2, shield: true, warn: ['THE CHOIR WARDS HIM', 'kill the Warder: he cannot be harmed'] }),
      litany: A('Bone Litany', 'spread', 19, 5, 5, { n: 2, r: 190, pct: 0.18, splash: 0.4, el: 'holy', warn: ['BONE LITANY', 'marked: spread out!'] }),
      martyr: A('Martyrdom', 'kick', 42, 18, 6, { brk: 0.06, fail: 0.65, el: 'holy', warn: ['MARTYRDOM', 'break the cast before it ends!'] }),
      relics: A('Fall of Relics', 'rain', 11, 3, 1.4, { n: 5, r: 90, pct: 0.35, el: 'holy', warn: ['FALL OF RELICS', 'step out of the rings'] }),
    },
    phases: [
      { hp: 1, name: 'The Kneeling Place', abilities: ['kneel', 'beam', 'choir'] },
      { hp: 0.6, name: 'Litany of Bone', say: 'Every bone of you a relic. Every relic mine.', abilities: ['litany', 'kneel', 'beam', 'choir'], open: 'litany' },
      { hp: 0.3, name: 'Martyrdom', say: 'Rise, and be canonised.', abilities: ['martyr', 'relics', 'litany', 'beam'], pace: 0.8, open: 'martyr' },
    ],
  },
  phx_dh_12_06_the_split_plate_marshal: {
    title: 'Marshal Corvane', el: 'phys', enrage: { dungeon: 330, raid: 330, field: 0 },
    stacks: { name: 'Sundered Plate', max: 4, per: 0.16, dur: 14 },
    adds: ['phx_dh_05_04_pike_tendon_mutineer', 'phx_dh_05_06_broken_badge_musterling', 'phx_dh_05_07_pavise_skinned_recruit', 'phx_dh_05_01_shoulder_cage_standard_bearer'],
    abilities: {
      charge: A('Split Shield Charge', 'frontal', 12, 3, 1.7, { len: 520, pct: 0.6, kb: 2, el: 'phys', warn: ['SHIELD CHARGE', 'out of his path'] }),
      muster: A('Call the Muster', 'adds', 34, 12, 2, { n: 3, warn: ['THE MUSTER', 'adds incoming'] }),
      quake: A('Gate Quake', 'nova', 18, 9, 2.2, { r: 300, pct: 0.5, kb: 1.6, el: 'phys', warn: ['GATE QUAKE', 'get away from him'] }),
      portcullis: A('Portcullis Drop', 'collapse', 22, 4, 3.2, { n: 3, ledge: true, w: 300, life: 10, dps: 0.2, style: 'spikes', warn: ['PORTCULLIS DROP', 'keep clear of the gates'] }),
      volley: A('Marked for the Volley', 'spread', 20, 10, 5, { n: 2, r: 190, pct: 0.18, splash: 0.4, el: 'fire', warn: ['VOLLEY MARK', 'marked: spread out!'] }),
      standard: A('The Last Standard', 'adds', 60, 6, 2.5, { n: 2, shield: true, warn: ['THE LAST STANDARD', 'kill the Standard-Bearer: the Marshal is warded'] }),
      breaker: A('Siege Breaker', 'kick', 40, 16, 6, { brk: 0.06, fail: 0.7, el: 'fire', warn: ['SIEGE BREAKER', 'break his swing: all damage on him!'] }),
    },
    phases: [
      { hp: 1, name: 'The Portcullis Chamber', abilities: ['charge', 'quake', 'muster'] },
      { hp: 0.65, name: 'Gates Down', say: 'Close the gates. Nobody leaves my muster.', abilities: ['portcullis', 'charge', 'volley', 'quake'], open: 'portcullis' },
      { hp: 0.3, name: 'The Last Standard', say: 'To me! To the standard!', abilities: ['standard', 'breaker', 'charge', 'volley', 'portcullis'], pace: 0.8, open: 'standard' },
    ],
  },
  bone_colossus: {
    title: 'Ossuarch', el: 'phys', enrage: { dungeon: 420, raid: 420, field: 0 },
    stacks: { name: 'Marrow Grip', max: 5, per: 0.14, dur: 16 },
    adds: ['phx_dh_10_01_bellows_sleeved_penitent', 'phx_dh_10_02_unmasked_night_custodian', 'phx_dh_10_05_crowned_shadow_vassal', 'phx_dh_10_07_hushed_door_servitor'],
    abilities: {
      stomp: A('Colossal Stomp', 'wave', 14, 4, 1.5, { speed: 430, h: 60, pct: 0.35, el: 'phys', count: 2, warn: ['COLOSSAL STOMP', 'jump the shockwave'] }),
      weight: A('Weight of the Dead', 'soak', 22, 9, 4.5, { need: 5, r: 160, pct: 0.55, miss: 0.5, el: 'shadow', warn: ['WEIGHT OF THE DEAD', 'five or more in the gold!'] }),
      bonerain: A('Bone Rain', 'rain', 12, 6, 1.4, { n: 9, r: 95, pct: 0.35, el: 'phys', warn: ['BONE RAIN', 'step out of the rings'] }),
      crack: A('The Vault Cracks', 'collapse', 24, 4, 3.4, { n: 2, ledge: true, w: 420, life: 14, dps: 0.2, style: 'chasm', warn: ['THE VAULT CRACKS', 'keep off the breaking floor'] }),
      grave: A('Grave Pull', 'pull', 30, 14, 3.8, { speed: 120, r: 240, pct: 0.75, el: 'shadow', warn: ['GRAVE PULL', 'walk away from the Colossus'] }),
      brand: A('Marrow Brand', 'drop', 26, 10, 5, { n: 4, rx: 130, life: 30, dps: 0.07, el: 'poison', warn: ['MARROW BRAND', 'take your pool to the edge'] }),
      door: A('The Seventh Door', 'adds', 70, 6, 3, { n: 4, shield: true, warn: ['THE DOORWARDEN', 'kill the Doorwarden: Ossuarch is warded'] }),
      requiem: A('Requiem of Seven Doors', 'kick', 45, 22, 7, { brk: 0.05, fail: 0.6, el: 'shadow', warn: ['REQUIEM OF SEVEN DOORS', 'break it or wipe!'] }),
      lance: A('Marrow Lance', 'beam', 20, 12, 3, { chan: 2.2, pct: 0.15, el: 'shadow', warn: ['MARROW LANCE', 'behind him, up high, or out of reach'] }),
    },
    phases: [
      { hp: 1, name: 'The Seventh Door', abilities: ['stomp', 'weight', 'bonerain'] },
      { hp: 0.7, name: 'The Vault Cracks', say: 'THE VAULT IS FULL. MAKE ROOM.', abilities: ['crack', 'grave', 'brand', 'stomp', 'weight'], open: 'crack' },
      { hp: 0.35, name: 'Doorwarden', say: 'SEVEN DOORS. SEVEN DEATHS. YOU HAVE ONE.', abilities: ['door', 'requiem', 'lance', 'stomp', 'brand', 'weight'], pace: 0.8, open: 'door' },
    ],
  },

  // ---------------------------------------------------------------- the Hulking Castle Knights: the five houses' champions
  // (Inner Thornwall's strongholds; each fight is built round what the champion carries)
  // The Crimson Barbican: iron jaws on a polearm. He fetches the party to him and shuts the gate on it.
  phx_hk_06_01_margrave_of_the_crimson_gate: {
    title: 'The Margrave', el: 'phys', enrage: { dungeon: 330, raid: 330, field: 0 },
    stacks: { name: 'Gate-Bitten', max: 4, per: 0.16, dur: 14 },
    adds: ['ck_hookhand_jailor', 'ck_bone_gaoler', 'ck_cage_mimic', 'phx_hk_01_09_the_red_visor'],
    abilities: {
      snap: A('Gate Snap', 'frontal', 12, 3, 1.6, { len: 460, pct: 0.6, kb: 1.6, el: 'phys', warn: ['GATE SNAP', 'out of the jaws'] }),
      jaws: A('The Iron Jaws', 'pull', 26, 8, 3.4, { speed: 125, r: 210, pct: 0.7, el: 'phys', warn: ['THE IRON JAWS', 'he is fetching you: walk away from him'] }),
      levy: A('The Gate Levy', 'adds', 36, 14, 2, { n: 3, warn: ['THE GATE LEVY', 'kill the adds'] }),
      grate: A('The Grate Falls', 'collapse', 24, 5, 3.2, { n: 2, w: 340, life: 12, dps: 0.2, style: 'spikes', warn: ['THE GRATE FALLS', 'keep clear of the spikes'] }),
      toll: A('The Gate Toll', 'soak', 22, 9, 4.2, { need: 3, r: 130, pct: 0.5, miss: 0.45, el: 'phys', warn: ['THE GATE TOLL', 'pay it together: stand in the gold'] }),
      shut: A('Shut the Gate', 'kick', 42, 16, 6, { brk: 0.06, fail: 0.65, el: 'fire', say: 'Shut it. Shut it on all of them.', warn: ['SHUT THE GATE', 'break his cast: all damage on the Margrave!'] }),
    },
    phases: [
      { hp: 1, name: 'The Crimson Gate', abilities: ['snap', 'jaws', 'levy'] },
      { hp: 0.65, name: 'The Grate Falls', say: 'Nobody passes the red gate. Nobody has. You are nobody.', abilities: ['grate', 'snap', 'jaws', 'toll'], open: 'grate' },
      { hp: 0.3, name: 'The Gate Shuts', say: 'Then it shuts with you in it.', abilities: ['shut', 'grate', 'snap', 'jaws', 'toll'], pace: 0.8, open: 'shut' },
    ],
  },
  // The Hammer Hall: two warhammers. The floor runs with every stroke (jump it) and the forge pours (climb).
  phx_hk_07_04_veygor_of_the_hammer_hall: {
    title: 'Veygor', el: 'fire', enrage: { dungeon: 330, raid: 330, field: 0 },
    stacks: { name: 'Hammer-Drawn', max: 4, per: 0.16, dur: 14 },
    adds: ['phx_dh_09_02_grout_lipped_mason', 'phx_dh_07_03_crucible_lung_apothecary', 'phx_dh_09_04_beam_back_vagrant'],
    abilities: {
      left: A('The Left Hammer', 'wave', 13, 3, 1.4, { speed: 430, h: 58, pct: 0.35, el: 'fire', count: 1, warn: ['THE LEFT HAMMER', 'jump the shock'] }),
      both: A('Both Hammers', 'wave', 20, 6, 1.9, { speed: 400, h: 60, pct: 0.36, el: 'fire', count: 3, warn: ['BOTH HAMMERS', 'three shocks: jump each'] }),
      anvil: A('Anvil Ring', 'nova', 17, 8, 2.2, { r: 320, pct: 0.5, kb: 1.6, el: 'fire', warn: ['ANVIL RING', 'get away from him'] }),
      sparks: A('Forge Sparks', 'rain', 12, 5, 1.4, { n: 5, r: 90, pct: 0.35, el: 'fire', warn: ['FORGE SPARKS', 'step out of the rings'] }),
      pour: A('The Pour', 'flood', 34, 5, 5.5, { dur: 9, dps: 0.13, el: 'fire', style: 'fire', warn: ['THE POUR', 'the floor is running metal: climb to a ledge!'] }),
      slag: A('Slag Brand', 'drop', 25, 9, 5, { n: 2, rx: 130, life: 30, dps: 0.09, el: 'fire', col: 'ember', warn: ['SLAG BRAND', 'take your slag to the edge of the hall'] }),
      temper: A('The Tempering', 'kick', 42, 12, 6, { brk: 0.06, fail: 0.65, el: 'fire', say: 'Heat. Hammer. Quench. Again.', warn: ['THE TEMPERING', 'break his stroke: all damage on Veygor!'] }),
    },
    phases: [
      { hp: 1, name: 'The Hall of Two Hammers', abilities: ['left', 'anvil', 'sparks'] },
      { hp: 0.65, name: 'The Pour', say: 'Poor metal. I will make you better.', abilities: ['pour', 'both', 'anvil', 'slag'], open: 'pour' },
      { hp: 0.3, name: 'White Heat', say: 'One hammer was never enough for you.', abilities: ['temper', 'both', 'pour', 'anvil', 'slag'], pace: 0.8, open: 'temper' },
    ],
  },
  // The Book Vault: the gate-key polearm. He is locked away behind wardens, and what he turns in the air must be broken.
  phx_hk_08_09_the_seal_of_the_last_key: {
    title: 'The Seal', el: 'arcane', enrage: { dungeon: 340, raid: 340, field: 0 },
    stacks: { name: 'Under Seal', max: 4, per: 0.15, dur: 14 },
    adds: ['phx_dh_08_01_reflected_neck_page', 'phx_dh_08_05_dull_foil_footman', 'phx_dh_10_06_ink_faced_hermit'],
    abilities: {
      bar: A('Bar the Door', 'frontal', 13, 3, 1.7, { len: 480, pct: 0.55, kb: 1.8, el: 'arcane', warn: ['BAR THE DOOR', 'out of the front'] }),
      index: A('Indexed', 'spread', 19, 5, 5, { n: 3, r: 190, pct: 0.18, splash: 0.4, el: 'arcane', warn: ['INDEXED', 'marked: spread out!'] }),
      lock: A('The Lock Turns', 'adds', 55, 12, 2.5, { n: 2, shield: true, warn: ['THE LOCK TURNS', 'kill the Warder: the Seal cannot be harmed'] }),
      light: A('Keyhole Light', 'beam', 18, 10, 2.8, { chan: 2.2, pct: 0.16, el: 'arcane', warn: ['KEYHOLE LIGHT', 'get behind him, up on a ledge, or out of reach'] }),
      turn: A('The Turning of the Key', 'kick', 38, 14, 6, { brk: 0.06, fail: 0.7, el: 'arcane', say: 'One turn. Then it is open, and you may all stop.', warn: ['THE KEY TURNS', 'break the cast: all damage on the Seal!'] }),
      shelve: A('Shelved', 'rain', 12, 4, 1.4, { n: 5, r: 90, pct: 0.35, el: 'arcane', warn: ['SHELVED', 'step out of the rings'] }),
      seal: A('The Seventh Seal', 'soak', 24, 10, 4.5, { need: 3, r: 130, pct: 0.5, miss: 0.45, el: 'arcane', warn: ['THE SEVENTH SEAL', 'hold it shut together: into the gold'] }),
    },
    phases: [
      { hp: 1, name: 'The Last Lock', abilities: ['bar', 'index', 'lock'] },
      { hp: 0.6, name: 'The Key Turns', say: 'Six were opened quietly. Nobody thanked us for the quiet.', abilities: ['turn', 'light', 'index', 'bar', 'shelve'], open: 'turn' },
      { hp: 0.3, name: 'The Seventh Seal', say: 'It was always going to be opened. I only keep the hour.', abilities: ['lock', 'seal', 'turn', 'light', 'shelve'], pace: 0.8, open: 'lock' },
    ],
  },
  // The Drowned Menagerie: a twelve-foot beast hook. He lets the pens go, the ponds rise, and he drags in whatever strays.
  phx_hk_09_01_the_verdigris_menagerie_duke: {
    title: 'The Duke', el: 'poison', enrage: { dungeon: 340, raid: 340, field: 0 },
    stacks: { name: 'Hook-Torn', max: 4, per: 0.15, dur: 14 },
    adds: ['ck_lockjaw_toad', 'ck_canopy_creeper', 'phx_dh_06_02_cap_veil_spinner', 'ck_crown_hound'],
    abilities: {
      rake: A('Raking Hook', 'frontal', 12, 3, 1.6, { len: 440, pct: 0.55, kb: 1.5, el: 'phys', warn: ['RAKING HOOK', 'out of the front'] }),
      bile: A('Verdigris Bile', 'drop', 23, 6, 5, { n: 3, rx: 130, life: 40, dps: 0.09, el: 'poison', warn: ['VERDIGRIS BILE', 'take your pool to the edge of the cage'] }),
      pens: A('Open the Pens', 'adds', 30, 10, 2, { n: 4, warn: ['THE PENS ARE OPEN', 'kill what comes out'] }),
      ponds: A('The Ponds Rise', 'flood', 36, 5, 5.5, { dur: 9, dps: 0.13, el: 'poison', style: 'water', warn: ['THE PONDS RISE', 'climb to a ledge!'] }),
      hook: A('The Beast Hook', 'pull', 27, 9, 3.4, { speed: 125, r: 220, pct: 0.7, el: 'poison', warn: ['THE BEAST HOOK', 'he is hauling you in: walk away from him'] }),
      mark: A('Marked for the Pens', 'spread', 20, 8, 5, { n: 2, r: 190, pct: 0.18, splash: 0.4, el: 'poison', warn: ['MARKED FOR THE PENS', 'marked: spread out!'] }),
      feed: A('Feeding Time', 'kick', 44, 16, 6, { brk: 0.055, fail: 0.65, el: 'poison', say: 'Hush now. Hush. They are hungry.', warn: ['FEEDING TIME', 'break his call: all damage on the Duke!'] }),
    },
    phases: [
      { hp: 1, name: 'The Great Cage', abilities: ['rake', 'bile', 'pens'] },
      { hp: 0.65, name: 'The Ponds Rise', say: 'You have upset them. They were settled. Look at them.', abilities: ['ponds', 'hook', 'mark', 'rake', 'pens'], open: 'ponds' },
      { hp: 0.3, name: 'Feeding Time', say: 'Fourth pen. In you go.', abilities: ['feed', 'hook', 'bile', 'mark', 'pens', 'rake'], pace: 0.75, open: 'feed' },
    ],
  },
  // The White Aisle (raid): the funeral axe and the brass coffin. Four phases; every mechanic the house has.
  phx_hk_10_10_the_coffin_brass_tyrant: {
    title: 'The Tyrant', el: 'shadow', enrage: { dungeon: 420, raid: 480, field: 0 },
    stacks: { name: 'Coffin-Weight', max: 5, per: 0.14, dur: 16 },
    adds: ['phx_dh_04_03_hymn_husk', 'ck_sacristy_shade', 'phx_dh_04_08_reliquary_cage_sexton', 'phx_hk_05_07_crypt_lace_guard'],
    abilities: {
      axe: A('Funeral Stroke', 'frontal', 13, 4, 1.7, { len: 520, pct: 0.6, kb: 1.8, el: 'shadow', warn: ['FUNERAL STROKE', 'out of the front'] }),
      pall: A('Pallbearers', 'soak', 22, 9, 4.5, { need: 5, r: 160, pct: 0.55, miss: 0.5, el: 'shadow', warn: ['PALLBEARERS', 'five or more under the coffin: into the gold!'] }),
      bones: A('Ossuary Rain', 'rain', 12, 6, 1.4, { n: 9, r: 95, pct: 0.35, el: 'shadow', warn: ['OSSUARY RAIN', 'step out of the rings'] }),
      roll: A('The Roll of the House', 'spread', 19, 7, 5, { n: 4, r: 190, pct: 0.18, splash: 0.4, el: 'shadow', warn: ['YOUR NAME IS READ', 'marked: spread out!'] }),
      toll: A('The Brass Tolls', 'nova', 18, 10, 2.2, { r: 330, pct: 0.5, kb: 1.6, el: 'shadow', warn: ['THE BRASS TOLLS', 'get away from him'] }),
      lid: A('The Lid Lifts', 'collapse', 24, 5, 3.4, { n: 3, ledge: true, w: 400, life: 14, dps: 0.2, style: 'grave', warn: ['THE LID LIFTS', 'keep off the opening floor'] }),
      guard: A('The Honour Guard', 'adds', 70, 6, 3, { n: 4, shield: true, warn: ['THE HONOUR GUARD', 'kill the Warder: the Tyrant is warded'] }),
      dirge: A('Dirge', 'wave', 15, 5, 1.5, { speed: 430, h: 60, pct: 0.35, el: 'shadow', count: 2, warn: ['DIRGE', 'jump the waves'] }),
      rites: A('The Last Rites', 'kick', 45, 20, 7, { brk: 0.05, fail: 0.6, el: 'shadow', say: 'Ashes. Ashes. Brass.', warn: ['THE LAST RITES', 'break it or they are yours!'] }),
    },
    phases: [
      { hp: 1, name: 'The Brass Coffin', abilities: ['axe', 'pall', 'bones'] },
      { hp: 0.75, name: 'The Roll of the House', say: 'I HAVE YOUR NAMES. I HAVE HAD THEM A LONG TIME.', abilities: ['roll', 'toll', 'axe', 'pall'], open: 'roll' },
      { hp: 0.5, name: 'The Lid Lifts', say: 'MAKE ROOM. IT IS A LARGE HOUSE.', abilities: ['guard', 'lid', 'dirge', 'axe', 'roll'], open: 'guard' },
      { hp: 0.25, name: 'The Last Rites', say: 'WE DID NOT FALL. WE WERE NEVER ASKED TO.', abilities: ['rites', 'lid', 'toll', 'bones', 'pall', 'dirge'], pace: 0.8, open: 'rites' },
    ],
  },

  // ---------------------------------------------------------------- the captains: mid-bosses of the strongholds
  // (two phases and a shorter life: `hp` cuts a dungeon or raid boss's life to a captain's)
  phx_hk_06_03_verrask_the_red_drawbridge: {
    title: 'Verrask', el: 'phys', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    adds: ['ck_blind_cell_crawler', 'ck_hookhand_jailor', 'ck_cage_mimic'],
    abilities: {
      charge: A('Pavise Charge', 'frontal', 12, 3, 1.7, { len: 520, pct: 0.55, kb: 2, el: 'phys', warn: ['PAVISE CHARGE', 'out of his path'] }),
      bridge: A('The Bridge Drops', 'collapse', 20, 7, 3.2, { n: 2, w: 320, life: 10, dps: 0.2, style: 'spikes', warn: ['THE BRIDGE DROPS', 'do not be under it'] }),
      mace: A('Floorward Mace', 'wave', 15, 10, 1.4, { speed: 400, h: 56, pct: 0.33, el: 'phys', count: 1, warn: ['FLOORWARD MACE', 'jump the shock'] }),
      hold: A('Hold the Bridge', 'adds', 40, 2, 2, { n: 2, warn: ['HOLD THE BRIDGE', 'kill the adds'] }),
    },
    phases: [{ hp: 1, name: 'The Drawbridge Hall', abilities: ['charge', 'bridge'] }, { hp: 0.5, name: 'Bridge Up', say: 'Raise it. Raise it and let them swim.', abilities: ['hold', 'mace', 'charge', 'bridge'], pace: 0.9, open: 'hold' }],
  },
  phx_hk_06_08_the_red_helmed_ram: {
    title: 'The Ram', el: 'phys', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    abilities: {
      run: A('Battering Run', 'frontal', 12, 3, 1.9, { len: 640, pct: 0.6, kb: 2.2, el: 'phys', warn: ['BATTERING RUN', 'out of his path, all the way'] }),
      head: A("The Ram's Head", 'wave', 14, 7, 1.4, { speed: 420, h: 56, pct: 0.33, el: 'phys', count: 2, warn: ["THE RAM'S HEAD", 'jump the shocks'] }),
      breach: A('Breach', 'nova', 18, 4, 2.2, { r: 300, pct: 0.5, kb: 1.8, el: 'phys', warn: ['BREACH', 'get away from him'] }),
    },
    phases: [{ hp: 1, name: 'The Ram Gallery', abilities: ['run', 'head'] }, { hp: 0.5, name: 'Breach', say: null, abilities: ['breach', 'run', 'head'], pace: 0.85, open: 'breach' }],
  },
  phx_hk_06_06_sir_auvrant_of_the_first_breach: {
    title: 'Sir Auvrant', el: 'phys', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.5, raid: 0.3 },
    abilities: {
      lance: A('The Boar Lance', 'frontal', 12, 3, 1.8, { len: 580, pct: 0.55, kb: 1.8, el: 'phys', warn: ['THE BOAR LANCE', 'out of the lane'] }),
      fist: A('The Gauntlet', 'nova', 16, 8, 2.1, { r: 260, pct: 0.45, kb: 1.6, el: 'phys', warn: ['THE GAUNTLET', 'get away from him'] }),
      first: A('First Through the Breach', 'spread', 20, 3, 4.5, { n: 2, r: 180, pct: 0.18, splash: 0.35, el: 'phys', warn: ['MARKED', 'spread out'] }),
    },
    phases: [{ hp: 1, name: 'The Muster Yard', abilities: ['lance', 'fist'] }, { hp: 0.5, name: 'The First Breach', say: 'I was first through. I have been first through ever since.', abilities: ['first', 'lance', 'fist'], pace: 0.9, open: 'first' }],
  },
  phx_hk_07_08_ser_thennar_the_coal_wall: {
    title: 'Ser Thennar', el: 'fire', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    abilities: {
      wall: A('The Coal Wall', 'frontal', 12, 3, 1.7, { len: 440, pct: 0.55, kb: 2.2, el: 'fire', warn: ['THE COAL WALL', 'go round him: out of the front'] }),
      coals: A('Banked Coals', 'drop', 22, 7, 5, { n: 2, rx: 120, life: 26, dps: 0.09, el: 'fire', col: 'ember', warn: ['BANKED COALS', 'take your coals to the edge'] }),
      coke: A('The Floor Cokes', 'collapse', 22, 4, 3.2, { n: 2, w: 320, life: 12, dps: 0.2, style: 'chasm', warn: ['THE FLOOR COKES', 'keep off the burning floor'] }),
    },
    phases: [{ hp: 1, name: 'The Coal Wall', abilities: ['wall', 'coals'] }, { hp: 0.5, name: 'Banked High', say: 'Round. Always round. Nobody comes at a wall honestly.', abilities: ['coke', 'wall', 'coals'], pace: 0.9, open: 'coke' }],
  },
  phx_hk_07_03_the_bellfoundry_baron: {
    title: 'The Baron', el: 'fire', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.5, raid: 0.3 },
    abilities: {
      stroke: A('Bell Stroke', 'nova', 16, 4, 2.2, { r: 300, pct: 0.5, kb: 1.6, el: 'fire', warn: ['BELL STROKE', 'get away from him'] }),
      mould: A('The Casting Pit', 'soak', 22, 9, 4.2, { need: 2, r: 120, pct: 0.45, miss: 0.4, el: 'fire', warn: ['THE CASTING PIT', 'stand in the mould together'] }),
      peal: A('The Peal', 'wave', 14, 6, 1.4, { speed: 410, h: 56, pct: 0.33, el: 'fire', count: 2, warn: ['THE PEAL', 'jump the shocks'] }),
      bell: A('The Great Bell', 'kick', 40, 3, 6, { brk: 0.06, fail: 0.6, el: 'fire', say: 'She is nearly cast. Listen. LISTEN.', warn: ['THE GREAT BELL', 'break his toll: all damage on the Baron!'] }),
    },
    phases: [{ hp: 1, name: 'The Bellfoundry', abilities: ['stroke', 'mould'] }, { hp: 0.5, name: 'The Great Bell', say: null, abilities: ['bell', 'peal', 'stroke', 'mould'], pace: 0.9, open: 'bell' }],
  },
  phx_hk_08_03_the_iron_folio_warden: {
    title: 'The Folio Warden', el: 'arcane', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    abilities: {
      close: A('Close the Book', 'frontal', 12, 3, 1.7, { len: 460, pct: 0.55, kb: 2, el: 'arcane', warn: ['CLOSE THE BOOK', 'out of the front'] }),
      notes: A('Marginalia', 'spread', 19, 7, 4.5, { n: 2, r: 180, pct: 0.18, splash: 0.35, el: 'arcane', warn: ['MARGINALIA', 'marked: spread out!'] }),
      verse: A('Chapter and Verse', 'rain', 12, 3, 1.4, { n: 5, r: 90, pct: 0.33, el: 'arcane', warn: ['CHAPTER AND VERSE', 'step out of the rings'] }),
    },
    phases: [{ hp: 1, name: 'The Chained Folios', abilities: ['close', 'notes'] }, { hp: 0.5, name: 'Chapter and Verse', say: 'You were not on the list of readers.', abilities: ['verse', 'close', 'notes'], pace: 0.9, open: 'verse' }],
  },
  phx_hk_08_07_the_royal_atlas_bearer: {
    title: 'The Atlas Bearer', el: 'arcane', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.5, raid: 0.3 },
    abilities: {
      record: A('Hammer of Record', 'wave', 14, 3, 1.4, { speed: 410, h: 56, pct: 0.33, el: 'arcane', count: 1, warn: ['HAMMER OF RECORD', 'jump the shock'] }),
      dragons: A('Here Be Dragons', 'rain', 13, 7, 1.4, { n: 6, r: 90, pct: 0.33, el: 'fire', warn: ['HERE BE DRAGONS', 'step out of the rings'] }),
      borders: A('Redrawn Borders', 'collapse', 22, 4, 3.2, { n: 2, w: 340, life: 12, dps: 0.2, style: 'chasm', warn: ['REDRAWN BORDERS', 'keep off the missing floor'] }),
      legend: A('The Legend', 'soak', 24, 12, 4.2, { need: 2, r: 120, pct: 0.45, miss: 0.4, el: 'arcane', warn: ['THE LEGEND', 'stand in the gold together'] }),
    },
    phases: [{ hp: 1, name: 'The Map Room', abilities: ['record', 'dragons'] }, { hp: 0.5, name: 'Redrawn Borders', say: 'This room is not where you think it is. I have the map.', abilities: ['borders', 'legend', 'record', 'dragons'], pace: 0.9, open: 'borders' }],
  },
  phx_hk_09_05_the_laureled_kennel_marshal: {
    title: 'The Kennel Marshal', el: 'poison', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.6, raid: 0.3 },
    adds: ['ck_crown_hound', 'ck_chain_hound', 'ck_canopy_creeper'],
    abilities: {
      prod: A('The Prod', 'frontal', 12, 3, 1.6, { len: 480, pct: 0.55, kb: 1.6, el: 'light', warn: ['THE PROD', 'out of the front'] }),
      loose: A('Loose the Kennels', 'adds', 26, 8, 2, { n: 3, warn: ['THE KENNELS ARE LOOSED', 'kill the hounds'] }),
      heel: A('Heel', 'pull', 26, 3, 3.2, { speed: 115, r: 200, pct: 0.6, el: 'poison', warn: ['HEEL', 'walk away from him'] }),
    },
    phases: [{ hp: 1, name: 'The Kennels', abilities: ['prod', 'loose'] }, { hp: 0.5, name: 'To Heel', say: 'Heel. HEEL. All of you.', abilities: ['heel', 'prod', 'loose'], pace: 0.9, open: 'heel' }],
  },
  phx_hk_09_02_the_fourth_hothouse_custodian: {
    title: 'The Custodian', el: 'poison', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.5, raid: 0.3 },
    abilities: {
      burst: A('Pollen Burst', 'nova', 16, 4, 2.2, { r: 300, pct: 0.45, kb: 1.5, el: 'poison', warn: ['POLLEN BURST', 'get away from him'] }),
      beds: A('Spore Beds', 'drop', 22, 8, 5, { n: 2, rx: 120, life: 30, dps: 0.09, el: 'poison', warn: ['SPORE BEDS', 'take your spores to the edge'] }),
      water: A('The Sprinklers', 'flood', 32, 3, 5, { dur: 7, dps: 0.12, el: 'poison', style: 'water', warn: ['THE SPRINKLERS', 'climb to a ledge!'] }),
      seed: A('Seedfall', 'rain', 12, 9, 1.4, { n: 5, r: 90, pct: 0.33, el: 'poison', warn: ['SEEDFALL', 'step out of the rings'] }),
    },
    phases: [{ hp: 1, name: 'The Fourth Hothouse', abilities: ['burst', 'beds'] }, { hp: 0.5, name: 'Watering', say: 'Everything in here grows. You will see.', abilities: ['water', 'seed', 'burst', 'beds'], pace: 0.9, open: 'water' }],
  },
  phx_hk_10_03_the_reliquary_door_marshal: {
    title: 'The Door Marshal', el: 'shadow', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    abilities: {
      shove: A('Slab Shove', 'frontal', 12, 3, 1.7, { len: 480, pct: 0.55, kb: 2, el: 'phys', warn: ['SLAB SHOVE', 'out of the front'] }),
      slab: A('The Tomb Slab', 'collapse', 22, 7, 3.2, { n: 3, ledge: true, w: 340, life: 12, dps: 0.2, style: 'grave', warn: ['THE TOMB SLAB', 'the floor goes with it: keep off'] }),
      bearers: A('Bearers', 'soak', 22, 10, 4.5, { need: 4, r: 150, pct: 0.5, miss: 0.45, el: 'shadow', warn: ['BEARERS', 'four or more in the gold'] }),
      pick: A('Pick the Lock', 'spread', 20, 3, 5, { n: 3, r: 190, pct: 0.18, splash: 0.4, el: 'shadow', warn: ['PICKED OUT', 'marked: spread out!'] }),
    },
    phases: [{ hp: 1, name: 'The Reliquary Doors', abilities: ['shove', 'slab', 'bearers'] }, { hp: 0.5, name: 'The Doors Stand', say: 'These doors have been shut since before your grandfathers. Knock again.', abilities: ['pick', 'shove', 'slab', 'bearers'], pace: 0.9, open: 'pick' }],
  },
  phx_hk_10_07_the_chapel_underlord: {
    title: 'The Underlord', el: 'shadow', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.5, raid: 0.35 },
    abilities: {
      sweep: A('Censer Sweep', 'nova', 16, 4, 2.2, { r: 320, pct: 0.5, kb: 1.6, el: 'shadow', warn: ['CENSER SWEEP', 'get away from him'] }),
      thurible: A('Thurible Rain', 'rain', 12, 7, 1.4, { n: 8, r: 95, pct: 0.33, el: 'fire', warn: ['THURIBLE RAIN', 'step out of the rings'] }),
      incense: A('The Incense Comes Down', 'flood', 34, 3, 5.5, { dur: 8, dps: 0.12, el: 'shadow', style: 'fire', warn: ['THE INCENSE COMES DOWN', 'climb above the smoke!'] }),
      vespers: A('Vespers', 'kick', 42, 16, 6, { brk: 0.05, fail: 0.55, el: 'shadow', say: 'Now, and at the hour.', warn: ['VESPERS', 'break the office: all damage on the Underlord!'] }),
    },
    phases: [{ hp: 1, name: 'The Chapel Under the Chapel', abilities: ['sweep', 'thurible'] }, { hp: 0.5, name: 'Vespers', say: 'Kneel. The smoke will find you kneeling or not.', abilities: ['incense', 'vespers', 'sweep', 'thurible'], pace: 0.9, open: 'incense' }],
  },
  phx_hk_10_06_duke_noreth_the_chalk_mantle: {
    title: 'Duke Noreth', el: 'shadow', enrage: { dungeon: 0, raid: 0, field: 0 }, hp: { dungeon: 0.45, raid: 0.3 },
    abilities: {
      mace: A('The Bronze Greatmace', 'wave', 14, 3, 1.5, { speed: 420, h: 58, pct: 0.33, el: 'phys', count: 2, warn: ['THE GREATMACE', 'jump the shocks'] }),
      circle: A('The Chalk Circle', 'soak', 22, 9, 4.5, { need: 4, r: 150, pct: 0.5, miss: 0.45, el: 'shadow', warn: ['THE CHALK CIRCLE', 'four or more inside the circle'] }),
      mantle: A('Mantle of Chalk', 'nova', 17, 3, 2.2, { r: 320, pct: 0.5, kb: 1.6, el: 'shadow', warn: ['MANTLE OF CHALK', 'get away from him'] }),
      dust: A('Chalk Fall', 'rain', 12, 8, 1.4, { n: 8, r: 95, pct: 0.33, el: 'shadow', warn: ['CHALK FALL', 'step out of the rings'] }),
    },
    phases: [{ hp: 1, name: 'The Hall of Six Broken Seals', abilities: ['mace', 'circle'] }, { hp: 0.5, name: 'The Chalk Mantle', say: 'Six of seven. I counted them out myself.', abilities: ['mantle', 'dust', 'mace', 'circle'], pace: 0.9, open: 'mantle' }],
  },
};
// A boss knight with no script of its own (a field boss on a wing's map, a lord stepping out of the Eternal Breach): a
// light fight built from the two mechanics its weapon suggests (def.kit.mech, from tools/gen_bestiary.mjs), named for
// the weapon, with its wing's servants at its side in the second half.
const KNIGHT_NOUN = [[/jaws/, 'Iron Jaws'], [/censer/, 'Censer'], [/flail/, 'Flail'], [/pavise/, 'Pavise'], [/shield/, 'Shield'], [/cleavers/, 'Cleavers'], [/arbalest/, 'Arbalest'], [/crossbow/, 'Crossbow'], [/lance/, 'Lance'], [/trident/, 'Trident'],
  [/ram/, 'Ram'], [/torch|warclub/, 'Warclub'], [/guillotine/, 'Guillotine'], [/poleaxe/, 'Poleaxe'], [/hammer/, 'Hammer'], [/glaive/, 'Glaive'], [/maul/, 'Maul'], [/chain/, 'Chain'], [/scythe/, 'Scythe'], [/halberd/, 'Halberd'], [/fauchard/, 'Fauchard'],
  [/spear/, 'Spear'], [/key/, 'Key'], [/prod/, 'Prod'], [/hook/, 'Hook'], [/greatsword|sword/, 'Greatsword'], [/axe/, 'Axe'], [/mace/, 'Mace'], [/club/, 'Club']];
const WING_SERVANTS = { ward: ['ck_hookhand_jailor', 'ck_bone_gaoler', 'ck_cage_mimic'], armoury: ['phx_dh_09_02_grout_lipped_mason', 'phx_dh_07_03_crucible_lung_apothecary', 'phx_dh_09_04_beam_back_vagrant'],
  library: ['phx_dh_08_01_reflected_neck_page', 'phx_dh_10_06_ink_faced_hermit', 'phx_dh_08_05_dull_foil_footman'], conservatory: ['phx_dh_06_02_cap_veil_spinner', 'ck_lockjaw_toad', 'ck_canopy_creeper'],
  sanctuary: ['phx_dh_04_03_hymn_husk', 'ck_sacristy_shade', 'phx_dh_04_08_reliquary_cage_sexton'] };
function knightScript(m) {
  const kit = m.def.kit, el = m.el || 'phys', brief = kit.weapon.toLowerCase(), N = (KNIGHT_NOUN.find(([re]) => re.test(brief)) || [0, 'Blade'])[1], bow = /Arbalest|Crossbow/.test(N);
  const make = {
    frontal: () => A(`Sweep of the ${N}`, 'frontal', 12, 3, 1.8, { len: /Lance|Trident|Spear|Key|Ram/.test(N) ? 560 : 420, pct: 0.55, kb: 1.6, el, warn: [`THE ${N.toUpperCase()}`, 'out of the front'] }),
    wave: () => A(`Shock of the ${N}`, 'wave', 14, 7, 1.4, { speed: 400, h: 56, pct: 0.35, el, count: 1, warn: [`SHOCK OF THE ${N.toUpperCase()}`, 'jump it'] }),
    nova: () => A(`Circle of the ${N}`, 'nova', 17, 7, 2.2, { r: 290, pct: 0.45, kb: 1.6, el, warn: [`CIRCLE OF THE ${N.toUpperCase()}`, 'get away from him'] }),
    pull: () => A(`Reach of the ${N}`, 'pull', 26, 8, 3.2, { speed: 115, r: 200, pct: 0.6, el, warn: [`THE ${N.toUpperCase()} REACHES`, 'walk away from him'] }),
    rain: () => A(bow ? 'Plunging Volley' : 'Ruin from Above', 'rain', 13, 7, 1.4, { n: 4, r: 90, pct: 0.35, el, warn: [bow ? 'PLUNGING VOLLEY' : 'RUIN FROM ABOVE', 'step out of the rings'] }),
    spread: () => A(bow ? 'Marked Quarrels' : `Marked by the ${N}`, 'spread', 22, 6, 4.5, { n: 2, r: 170, pct: 0.18, splash: 0.35, el, warn: ['MARKED', 'spread out'] }),
    collapse: () => A(`The ${N} Comes Down`, 'collapse', 22, 7, 3.2, { n: 2, w: 320, life: 10, dps: 0.18, style: 'spikes', warn: [`THE ${N.toUpperCase()} COMES DOWN`, 'keep clear of it'] }),
    drop: () => A(`Embers of the ${N}`, 'drop', 24, 7, 5, { n: 2, rx: 120, life: 24, dps: 0.09, el: 'fire', col: 'ember', warn: ['EMBERS', 'take them to the edge'] }),
  };
  const [ka, kb] = kit.mech, a = (make[ka] || make.frontal)(), b = (make[kb] || make.rain)();
  return {
    title: m.name, el, enrage: { dungeon: 0, raid: 0, field: 0 }, field: true, hp: { field: 1.8, dungeon: 0.45, raid: 0.3 }, adds: WING_SERVANTS[kit.wing],
    abilities: { a, b, adds: A('Rally the House', 'adds', 40, 12, 2, { n: 2, warn: ['THE HOUSE RALLIES', 'mind the adds'] }), soak: A('The Household Oath', 'soak', 24, 14, 4, { need: 1, r: 110, pct: 0.4, miss: 0.3, el, warn: ['THE HOUSEHOLD OATH', 'stand in the gold'] }) },
    phases: [{ hp: 1, name: m.name, abilities: ['a', 'b'] }, { hp: 0.5, name: 'The House Stands', say: null, abilities: ['a', 'b', 'adds', 'soak'], pace: 0.85 }],
  };
}
Object.assign(SCRIPTS, FAR_SCRIPTS);
// field bosses and anything without a script of its own: a lighter fight built from its temperament
function fieldScript(m) {
  if (m.def && m.def.kit && m.def.kit.mech) return knightScript(m);
  const el = m.el || 'phys', h = (m.def && m.def.id || 'x').length;
  const big = [A('Crushing Blow', 'frontal', 12, 3, 1.8, { len: 380, pct: 0.55, kb: 1.4, el, warn: [m.name.split(',')[0].toUpperCase() + ' WINDS UP', 'out of the front'] }),
    A('Shockwave', 'wave', 14, 7, 1.4, { speed: 380, h: 54, pct: 0.35, el, count: 1, warn: ['SHOCKWAVE', 'jump it'] }),
    A('Ruin from Above', 'rain', 13, 7, 1.4, { n: 4, r: 90, pct: 0.35, el, warn: ['RUIN FROM ABOVE', 'step out of the rings'] }),
    A('Mark of the Hunt', 'spread', 22, 12, 4.5, { n: 2, r: 170, pct: 0.18, splash: 0.35, el, warn: ['MARKED', 'spread out'] })];
  const a = big[h % big.length], b = big[(h + 1) % big.length];
  return {
    title: m.name, el, enrage: { dungeon: 0, raid: 0, field: 0 }, field: true,
    abilities: { a, b, adds: A('Rally', 'adds', 40, 20, 2, { n: 2, warn: ['IT CALLS FOR HELP', 'mind the adds'] }), soak: A('Burden', 'soak', 24, 14, 4, { need: 1, r: 110, pct: 0.4, miss: 0.3, el, warn: ['BURDEN', 'stand in the gold'] }) },
    phases: [{ hp: 1, name: m.name, abilities: ['a', 'b'] }, { hp: 0.5, name: 'Wrath', say: null, abilities: ['a', 'b', 'adds', 'soak'], pace: 0.85 }],
  };
}

// ------------------------------------------------------------------ the encounter
const live = new Set();
const tierOf = () => (G.map && G.map.instance ? (G.map.instance.raid ? 'raid' : 'dungeon') : 'field');
export function encounterFor(m) {
  if (m.raid) return m.raid;
  const sc = SCRIPTS[m.def && m.def.id] || ACT_SCRIPTS[m.def && m.def.id] || actScript(m) || fieldScript(m);
  return (m.raid = new Encounter(m, sc, tierOf()));
}
let liveF = -1;
export function activeEncounters() { if (liveF === G.frame) return live; liveF = G.frame; for (const E of live) if (E.boss.remove || E.boss.dead && E.boss.deadT > 2 || !G.actors.includes(E.boss)) { E.cleanup(); live.delete(E); } return live; }

class Encounter {
  constructor(boss, S, tier) {
    this.boss = boss; this.S = S; this.tier = tier; this.k = TIER_K[tier];
    this.engaged = false; this.t = 0; this.idleT = 0; this.phase = -1; this.timers = {}; this.cast = null; this.quiet = 0;
    this.zones = []; this.marks = []; this.stacks = new Map(); this.adds = []; this.warder = null; this.enraged = false; this.exposed = 0;
    this.swingT = 1.5; this.boltT = 3; this.fontT = 0; this.drawer = null; this.dmg0 = boss.dmg;
    this.enrageAt = (S.enrage && S.enrage[tier]) || 0;
    this.dealt = 0; this.dps = []; this.dpsT = 0; this.stats = { kicks: 0, kickFails: 0, soakMiss: 0, swaps: 0 };
    const hm = S.hp && S.hp[tier]; if (hm && boss.hp >= boss.maxHp) { boss.maxHp = Math.round(boss.maxHp * hm); boss.hp = boss.maxHp; }
  }
  /** The party's damage per second on the boss over the last half minute (a great cast's break bar is cut to it). */
  partyDps() { if (!this.dps.length) return this.boss.maxHp * 0.01; let s = 0; for (const d of this.dps) s += d; return s / this.dps.length; }
  get k2() { return this.k * (this.enraged ? 1.6 : 1); }
  party() { if (this._pF === G.frame && this._p) return this._p; const b = this.boss, out = []; for (const h of G.heroes) if (!h.dead && h.team !== b.team && Math.abs(h.x - b.x) < 2400 && Math.abs(h.y - b.y) < 900) out.push(h); this._pF = G.frame; return (this._p = out); }
  ground() { const g = G.map.geo; let best = null; for (const p of g.plats) if (p.ground && (!best || p.x2 - p.x1 > best.x2 - best.x1)) best = p; return best; }
  say(head, rest, kind = 'warn') { if (Math.abs(this.boss.x - G.player.x) > 2600) return; emit('notice', { head, rest, kind }); }

  // ---- the frame
  tick(dt, tg) {
    const m = this.boss;
    if (!this.engaged) { if (!tg) return; this.start(); }
    if (!tg && !this.party().length) { this.idleT += dt; if (this.idleT > 6) return this.reset(); } else this.idleT = 0;
    this.t += dt; if (this.quiet > 0) this.quiet -= dt;
    this.dpsT += dt; if (this.dpsT >= 1) { this.dpsT -= 1; this.dps.push(this.dealt); this.dealt = 0; if (this.dps.length > 30) this.dps.shift(); }
    if (this.exposed > 0) { this.exposed -= dt; m.takeMul = 1.5; if (this.exposed <= 0) { m.takeMul = 1; if (!this.enraged) m.aura = [0.8, 0.12, 0.1]; } }
    // enrage: the hard timer
    if (this.enrageAt && !this.enraged && this.t >= this.enrageAt) { this.enraged = true; m.dmg = this.dmg0 * 2.2; m.aura = [1, 0.05, 0.02]; m.speak('Enough!', 'say', 3); this.say('ENRAGED', `${this.S.title} hits far harder now: burn him!`); sfxAt('boss_roar', m, 1); G.cam.shake = Math.max(G.cam.shake, 10); }
    // phases by life
    let ph = 0; for (let i = 0; i < this.S.phases.length; i++) if (m.hp / m.maxHp <= this.S.phases[i].hp + 1e-6) ph = i;
    if (ph > this.phase) this.enterPhase(ph);
    // the warder
    if (this.warder) { if (this.warder.dead || this.warder.remove) { this.warder = null; m.immune = false; this.expose(10, 'WARD BROKEN'); } else m.immune = true; }
    for (let i = this.adds.length - 1; i >= 0; i--) if (this.adds[i].dead || this.adds[i].remove) this.adds.splice(i, 1);
    // stacks wear off
    for (const [h, s] of this.stacks) { s.t -= dt; if (s.t <= 0 || h.dead) this.stacks.delete(h); }
    this.tickZones(dt); this.tickMarks(dt);
    // the cast in progress
    if (this.cast) {
      const c = this.cast; c.t += dt; m.castT = 1; m.body.vx = 0; if (c.face) m.body.face = c.face;
      if (c.tick) c.tick(dt, c);
      if (m.status.stun > 0 || m.status.freeze > 0) { if (c.kick) { this.endCast(); return; } }
      if (c.t >= c.dur) this.endCast(true);
      return true;
    }
    if (m.status.stun > 0) return true;
    // the next ability on the timeline
    const P = this.S.phases[this.phase], pace = (P.pace || 1) * (this.enraged ? 0.6 : 1);
    for (const id in this.timers) this.timers[id] -= dt;
    if (this.quiet <= 0) for (const id of P.abilities) if (this.timers[id] <= 0) { const ab = this.S.abilities[id]; if (this.begin(ab, id)) { this.timers[id] = ab.cd * pace; return true; } this.timers[id] = 2; }      // (not possible now: try again shortly)
    this.autoAttack(dt, tg);
    return false;
  }
  start() {
    this.engaged = true; this.t = 0; this.idleT = 0; live.add(this);
    if (!this.drawer) { const E = this; this.drawer = { over: true, upd() { return live.has(E) && G.actors.includes(E.boss); }, draw(rd) { E.drawGround(rd); } }; G.effects.push(this.drawer); G.effects.push({ over: true, upd() { return live.has(E) && G.actors.includes(E.boss); }, draw(rd) { E.drawOver(rd); } }); }
    if (!this.S.field || this.tier !== 'field') this.say(this.S.phases[0].name.toUpperCase(), `${this.boss.name} engages`, 'warn');
  }
  reset() {
    const m = this.boss; this.cleanup(); this.engaged = false; this.phase = -1; this.t = 0; this.enraged = false; m.dmg = this.dmg0; m.immune = false; m.takeMul = 1; this.exposed = 0;
    if (this.tier === 'field') m.hp = m.maxHp; live.delete(this); this.drawer = null;
  }
  cleanup() { this.zones.length = 0; this.marks.length = 0; this.stacks.clear(); this.cast = null; this.warder = null; if (this.boss) { this.boss.immune = false; } }
  enterPhase(i) {
    const first = this.phase < 0; this.phase = i; const P = this.S.phases[i], m = this.boss, pace = P.pace || 1;
    for (const id of P.abilities) { const ab = this.S.abilities[id]; if (this.timers[id] == null || first || this.timers[id] > ab.first * pace + 6) this.timers[id] = ab.first * pace; }
    if (P.open) this.timers[P.open] = 0.6;
    if (!first) {
      this.say(P.name.toUpperCase(), `${this.S.title}: phase ${i + 1}`, 'warn'); if (P.say) m.speak(P.say, 'say', 4.5);
      sfxAt('boss_roar', m, 0.9); G.cam.shake = Math.max(G.cam.shake, 9); m.inv = 1.2;
      flashFx({ shape: 'ring', follow: m, ox: 0, oy: 0, w: m.w + 80, h: m.h, col: elemRgb(this.S.el), dur: 0.8, grow: 3 });
      if (this.cast && !this.cast.kick) this.cast = null;
      // a boss of several forms (Lord Velscour) becomes the next: its art and its name, at the size it stood
      const nx = this.S.morph && this.S.morph[i], d = nx && mobDef(nx); if (d) { const k = m.h / (m.def.hw || m.h); m.def = d; m.name = d.name; m.sprite = mobSprite(d, 'map'); m.h = d.hw * k; m.w = Math.max(34, Math.min(d.ww * k * 0.62, m.h * 1.5)); emit('bossSpawn', { name: d.name }); }
    }
  }
  expose(t, why) { this.exposed = Math.max(this.exposed, t); this.boss.takeMul = 1.5; this.boss.aura = [1, 0.85, 0.3]; this.say(why || 'EXPOSED', `${this.S.title} takes +50% damage for ${t} s: burn now!`, 'quest'); sfxAt('gate', this.boss, 0.8); }

  // ---- casting
  begin(ab, id) {
    const f = MECH[ab.kind]; if (!f) return false;
    const c = { ab, id, t: 0, dur: ab.cast, name: ab.name, kick: ab.kind === 'kick' }, nz = this.zones.length, nm = this.marks.length;
    this._why = ab.name; if (f(this, ab, c) === false) return false;
    for (let i = nz; i < this.zones.length; i++) this.zones[i].name = ab.name; for (let i = nm; i < this.marks.length; i++) this.marks[i].name = ab.name;
    this.cast = c; const m = this.boss; m.flash = 0.7; m.flashCol = elemRgb(ab.el || this.S.el);
    if (ab.warn) this.say(ab.warn[0], ab.warn[1], 'warn');
    sfxAt(ab.kind === 'kick' ? 'bell' : 'cast_' + (['fire', 'cold', 'light', 'holy', 'shadow', 'poison', 'arcane'].includes(ab.el) ? ab.el : 'shadow'), m, 0.8);
    return true;
  }
  endCast(done) {
    const c = this.cast; if (!c) return; this.cast = null;
    const nz = this.zones.length; this._why = c.name; if (c.end) c.end(!!done, c); for (let i = nz; i < this.zones.length; i++) this.zones[i].name = c.name;
    this.quiet = c.ab.kind === 'kick' || c.ab.kind === 'soak' || c.ab.kind === 'pull' ? 2.5 : 1.2;
  }
  onHit(src, amt, opts) {
    this.dealt += amt;
    const c = this.cast; if (!c || !c.kick || !src) return;
    const root = src.owner || src; if (root.team === this.boss.team) return;
    c.brk += amt * (opts.stun || opts.freeze ? 3 : 1);
    if (c.brk >= c.brkMax) { this.stats.kicks++; this.boss.status.stun = 3; this.say('INTERRUPTED', `${c.name} is broken!`, 'quest'); this.cast = null; this.quiet = 2; this.expose(8, 'STAGGERED'); G.cam.shake = Math.max(G.cam.shake, 12); flashFx({ shape: 'ring', follow: this.boss, ox: 0, oy: 0, w: 140, h: 140, col: [1, 0.9, 0.6], dur: 0.5, grow: 4 }); sfxAt('explode', this.boss, 0.9); }
  }

  // ---- the tank: plain swings at whoever the boss is angry with, a slow bolt at the far ones
  autoAttack(dt, tg) {
    const m = this.boss; if (!tg || m.windup > 0) return;
    this.swingT -= dt; this.boltT -= dt;
    const adx = Math.abs(tg.x - m.x), dy = Math.abs(tg.cy - m.cy), reach = m.w * 0.5 + 95;
    if (adx < reach && dy < 120 && this.swingT <= 0) {
      this.swingT = (this.tier === 'raid' ? 1.9 : 2.3) * (this.enraged ? 0.7 : 1); m.windup = 0.35; m.lunge = 0.5; fxFoe('windup', m, { t: 0.35, name: 'melee', r: reach });
      m.pending = () => { m.lunge = 1; if (tg.dead || Math.abs(tg.x - m.x) > reach + 40) return; const st = this.stacks.get(tg), n = st ? st.n : 0, S = this.S.stacks; tg._why = 'melee' + (n ? ' x' + n : ''); tg._whyT = G.time;
        hit(m, tg, m.dmg * rnd(0.85, 1.1) * (1 + (S ? S.per * n : 0)), { el: 'phys', kb: 0.6, noHop: true });
        foeFx('swing', m, { shape: 'slash', follow: m, ox: m.face * m.w * 0.5, oy: 0, w: m.w + 90, h: m.h, flip: m.face < 0, col: [1, 0.8, 0.6], dur: 0.18, a: 0.8 });
        if (S && !tg.dead) { const s = st || { n: 0, t: 0 }; s.n = Math.min(S.max, s.n + 1); s.t = S.dur; this.stacks.set(tg, s); if (s.n >= S.max) this.tankSwap(tg); } };
    } else if (adx > reach + 60 && adx < 900 && this.boltT <= 0) {
      this.boltT = this.tier === 'field' ? 3.5 : 2.6; const el = this.S.el === 'phys' ? 'shadow' : this.S.el;
      m.windup = 0.3; m.pending = () => { const a = Math.atan2(tg.cy - m.cy, tg.x - m.x); spawnProj({ owner: m, x: m.x + m.face * 30, y: m.cy, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, dmg: () => ({ amount: m.dmg * 0.55, crit: false }), el, fx: 'orb', hopts: { kb: 0.3 }, range: 1000, size: 1.5 }); };
    }
  }
  tankSwap(h) {
    const m = this.boss, S = this.S.stacks, others = this.party().filter(o => o !== h && !(this.stacks.get(o)?.n >= S.max - 1));
    if (others.length) {
      const wall = ['paladin', 'lancer', 'death_knight', 'barbarian', 'dragon_knight', 'monk'];
      others.sort((a, b) => (wall.includes(b.cls) ? 1 : 0) - (wall.includes(a.cls) ? 1 : 0) || (b.ranged ? 0 : 1) - (a.ranged ? 0 : 1) || Math.abs(a.x - m.x) - Math.abs(b.x - m.x));
      const n = others[0]; m.aggro = n; m.aggroT = 20; m.threat.set(n, (m.threat.get(h) || 0) * 1.5 + 1000);
      this.stats.swaps++; if (h === G.player || n === G.player) this.say('TANK SWAP', `${S.name} x${S.max} on ${h.name}: ${n.name} takes the boss`, 'warn'); else emit('chat', { chan: 'party', text: `Tank swap: ${n.name} takes the boss from ${h.name}.` });
      if (n === G.player) { this.say('TAUNT NOW', 'you take the boss', 'warn'); try { rumble(0.6, 0.4, 240); } catch {} }
      if (n.kind === 'hero' && n !== G.player) n.speak(pick(['Taunting!', 'On me!', 'I have him, back off!', 'Swap! Mine!']), 'say', 2.5);
    } else this.say(S.name.toUpperCase() + ' x' + S.max, 'back away from the boss or stand in the font', 'warn');
    // the font of mercy: standing in it washes the wound away
    if (!this.zones.some(z => z.kind === 'font')) { const g = this.ground(), side = h.x < (g.x1 + g.x2) / 2 ? -1 : 1; let x = side < 0 ? g.x1 + 160 : g.x2 - 160;
      for (let k = 0; k < 10 && G.map.portals.some(po => Math.abs(po.x - x) < 400); k++) x -= side * 120; this.zones.push({ kind: 'font', shape: 'circle', x, y: g.y, r: 80, plat: g, at: this.t, until: this.t + 18, col: COL.holy, stand: new Map() }); }
  }

  // ---- zones: telegraphs that fire, hazards that last
  tickZones(dt) {
    const party = this.party();
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      this._why = z.name || z.kind; if (z.move) z.move(dt, z);
      if (!z.fired && this.t >= z.at) { z.fired = true; if (z.fire) z.fire(z, party); }
      if (z.fired && z.dps) { z.tk = (z.tk || 0) - dt; if (z.tk <= 0) { z.tk = 0.5; for (const h of party) if (inZone(z, h)) this.dmg(h, z.dps * 0.5, z.el || 'shadow', { slow: z.slow ? 0.6 : 0 }); } }
      if (z.kind === 'font') for (const h of party) { if (inZone(z, h)) { const s = (z.stand.get(h) || 0) + dt; z.stand.set(h, s); if (s > 0.8 && this.stacks.has(h)) { this.stacks.delete(h); heal(h, h.maxHp * 0.15); flashFx({ shape: 'ring', follow: h, ox: 0, oy: 20, w: 90, h: 40, col: COL.holy, dur: 0.5, grow: 2 }); } } else z.stand.delete(h); }
      if (this.t >= z.until) this.zones.splice(i, 1);
    }
  }
  tickMarks(dt) {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const k = this.marks[i]; k.t += dt;
      if (k.h.dead) { this.marks.splice(i, 1); continue; }
      if (k.t >= k.dur) { this.marks.splice(i, 1); this._why = k.name || k.kind; if (k.fire) k.fire(k, this.party()); }
    }
  }
  /** Hurt a hero by a share of their life (the tier and the enrage scale it). */
  dmg(h, pct, el, extra = {}) {
    if (h.dead) return 0; const amt = h.maxHp * pct * this.k2; h._why = this._why || 'mechanic'; h._whyT = G.time;      // (what hurt them last: tools/check_raid.mjs)
    const d = hit(this.boss, h, amt, { el, raw: true, noHop: true, kb: 0, silent: !!extra.silent, slow: extra.slow || 0 });
    if (extra.knock && h.body && !h.body.rope) { h.body.knock(extra.dir || Math.sign(h.x - this.boss.x) || 1, extra.knock); }
    return d;
  }

  // ---- drawing
  drawGround(rd) {
    const t = this.t;
    for (const z of this.zones) {
      const col = (z.fired && z.hazCol) || z.col || COL.red, wind = z.fired ? 1 : clamp(1 - (z.at - t) / Math.max(0.1, z.at - z.t0), 0, 1), pulse = 0.85 + 0.15 * Math.sin(G.time * 10); if (fxRaid('zone', rd, z, this, { wind, col, inZone })) continue;
      if (z.shape === 'band' || z.shape === 'circle') {
        const x1 = z.shape === 'circle' ? z.x - z.r : z.x1, x2 = z.shape === 'circle' ? z.x + z.r : z.x2, w = x2 - x1, y2 = z.shape === 'band' ? z.y2 : z.y, H = Math.min(160, z.shape === 'band' ? z.y2 - z.y1 : (z.H || 150));
        if (!z.fired || z.dps || z.kind === 'font') {
          const hazard = z.fired && z.dps;
          // a column of light in the warning colour, a bright floor strip, the fill closing from both edges inward
          // one even fill (strong enough to read over spells), the warning closing in from both edges as the cast runs out,
          // a bright floor strip and hard rims, and the seconds left above it
          if (hazard) { spr(rd, SHAPES.glow, (x1 + x2) / 2, y2 - 30, w * 1.1, 90, 0, [col[0], col[1], col[2], 0.32 * pulse], 1); rd.rect(x1, y2 - 5, w, 7, [col[0], col[1], col[2], 0.7], 1); }      // a lingering hazard: a soft pool on the floor, not a box
          else {
          const thin = z.kind === 'rainmark';            // (many overlap: a light fill, the rims and the strip carry it)
          rd.rect(x1, y2 - H, w, H, [col[0], col[1], col[2], (thin ? 0.05 + 0.04 * wind : 0.12 + 0.1 * wind) * pulse], 1);
          if (!hazard && !thin && z.kind !== 'font') { const fw = w * 0.5 * wind; rd.rect(x1, y2 - H, fw, H, [col[0], col[1], col[2], 0.16 + 0.14 * wind], 1); rd.rect(x2 - fw, y2 - H, fw, H, [col[0], col[1], col[2], 0.16 + 0.14 * wind], 1); }
          rd.rect(x1, y2 - 5, w, 7, [col[0], col[1], col[2], 0.7 + 0.3 * wind], 1);
          rd.rect(x1, y2 - H, w, 3, [col[0], col[1], col[2], 0.6], 1);
          rd.rect(x1, y2 - H, 4, H, [col[0], col[1], col[2], 0.95], 1); rd.rect(x2 - 4, y2 - H, 4, H, [col[0], col[1], col[2], 0.95], 1);
          if (!z.fired && z.at > t && z.kind !== 'font') { const n = Math.max(1, Math.ceil(z.at - t)), fr = (z.at - t) % 1, pop = 1 + Math.max(0, fr - 0.8) * 2; G.text.draw(rd, G.text.word(String(n), '#ffffff', 30), (x1 + x2) / 2, y2 - Math.min(H, 120) * 0.5 - 20, 1, pop); }
          }
          if (!hazard) spr(rd, SHAPES.pillar, x1 + 2, y2 - H * 0.5, 34, H, 0, [col[0], col[1], col[2], 0.45 * pulse], 1); if (!hazard) spr(rd, SHAPES.pillar, x2 - 2, y2 - H * 0.5, 34, H, 0, [col[0], col[1], col[2], 0.45 * pulse], 1);
          if (!hazard) spr(rd, SHAPES.ring, (x1 + x2) / 2, y2 - 3, w * 1.02, 24, 0, [col[0], col[1], col[2], 0.5 + 0.4 * wind], 1);
          if (z.kind === 'soak') { const n = this.party().filter(h => inZone(z, h)).length, need = z.need; G.text.draw(rd, G.text.word(n >= need ? `SOAKED · ${n} IN` : `${need} NEEDED · ${n} IN`, n >= need ? '#8cff7a' : '#ffb35a', 18), (x1 + x2) / 2, y2 - H - 40); }
          if (z.kind === 'font') { spr(rd, SHAPES.pillar, z.x, y2 - 160, 60, 320, 0, [1, 0.95, 0.7, 0.35 * pulse], 1); G.text.draw(rd, G.text.word('Font of Mercy', '#fff2b0', 14), z.x, y2 - 120); }
        }
        if (z.style && z.fired) drawHazard(rd, z, x1, x2, y2);
      } else if (z.shape === 'floor') {
        const lvl = z.fired ? 1 : wind;
        for (const p of z.plats) { if (p.x2 < G.cam.x - 50 || p.x1 > G.cam.x + G.cam.viewW + 50) continue; const H = z.fired ? 64 + Math.sin(G.time * 2) * 6 : 10 + 50 * lvl, x1 = Math.max(p.x1, G.cam.x - 40), x2 = Math.min(p.x2, G.cam.x + G.cam.viewW + 40);
          rd.rect(x1, p.y - H, x2 - x1, H + 40, [col[0] * 0.5, col[1] * 0.6, col[2] * 0.8, z.fired ? 0.42 : 0.12 + 0.2 * lvl], 0);
          rd.rect(x1, p.y - H - 3, x2 - x1, 5, [col[0], col[1], col[2], 0.7 * pulse], 1);
          if (z.fired) for (let x = Math.floor(x1 / 90) * 90; x < x2; x += 90) spr(rd, SHAPES.arc, x + Math.sin(G.time * 3 + x) * 20, p.y - H, 70, 26, 0, [0.85, 0.95, 1, 0.35], 1); }
      } else if (z.shape === 'wave') {
        const c = col, x = z.x, y = z.y;
        rd.rect(x - 34, y - z.h, 68, z.h, [c[0], c[1], c[2], 0.35], 1);
        spr(rd, SHAPES.pillar, x, y - z.h * 0.6, 60, z.h * 1.6, 0, [c[0], c[1], c[2], 0.8], 1);
        spr(rd, SHAPES.glow, x, y - 10, 160, 50, 0, [c[0], c[1], c[2], 0.6], 1);
        if (G.frame % 2 === 0) G.parts.add({ shape: 'shard', x: x + rnd(-20, 20), y: y - rnd(0, z.h), vx: z.vx * 0.3 + rnd(-60, 60), vy: -rnd(120, 340), g: 1400, life: 0.5, size: rnd(10, 18), col: elemCore(z.el || 'phys'), add: 0.4, floor: y });
      } else if (z.shape === 'ring') {           // pull / nova around the boss
        const m = this.boss, c = col; spr(rd, SHAPES.ring, m.x, m.y - 4, z.r * 2 * (0.6 + 0.4 * wind), 40, 0, [c[0], c[1], c[2], 0.55 + 0.4 * wind], 1);
        rd.rect(m.x - z.r, m.y - 4, z.r * 2, 6, [c[0], c[1], c[2], 0.35 + 0.4 * wind], 1);
        spr(rd, SHAPES.glow, m.x, m.y - 30, z.r * 2.2, 120, 0, [c[0], c[1], c[2], 0.12 + 0.2 * wind], 1);
      }
    }
  }
  drawOver(rd) {
    const c = this.cast, m = this.boss, T = G.text;
    if (c) { const u = c.t / c.dur, col = c.kick ? COL.violet : elemRgb(c.ab.el || this.S.el); if (!fxRaid('cast', rd, null, this, { c })) { spr(rd, SHAPES.glow, m.x, m.cy, m.w * 1.6, m.h * 1.3, 0, [col[0], col[1], col[2], 0.18 + 0.2 * u], 1); if (c.kick) { spr(rd, SHAPES.rune, m.x, m.cy, m.h * 1.3, m.h * 1.3, G.time * 1.5, [col[0], col[1], col[2], 0.5], 1); } } if (c.draw) c.draw(rd, c); }
    for (const k of this.marks) {
      const h = k.h, left = Math.max(0, k.dur - k.t), col = k.col || COL.violet, pulse = 0.7 + 0.3 * Math.sin(G.time * (left < 2 ? 18 : 8));
      if (!fxRaid('mark', rd, k, this, { col, pulse })) {
      spr(rd, SHAPES.ring, h.x, h.y - 4, (k.r || 120) * 2, 34, 0, [col[0], col[1], col[2], 0.75 * pulse], 1);
      spr(rd, SHAPES.ring, h.x, h.cy, 120, 120, G.time * 2, [col[0], col[1], col[2], 0.5 * pulse], 1); }
      T.glyphs(rd, String(Math.ceil(left)), 'c', h.x, h.y - h.h - 58, 1.1, 1);
      if (h.isPlayer) T.draw(rd, T.word(k.tip || 'MOVE!', '#ffd0ff', 15), h.x, h.y - h.h - 104);
    }
    for (const [h, s] of this.stacks) if (!h.dead && s.n >= 2) T.glyphs(rd, 'X' + s.n, s.n >= (this.S.stacks?.max || 4) ? 'p' : 's', h.x + 34, h.y - h.h - 10, 0.6, 0.9);
    if (this.warder && !this.warder.dead && !fxRaid('tether', rd, null, this, { w: this.warder })) { const w = this.warder, n = 10; for (let i = 0; i < n; i++) { const u = i / n, x = w.x + (m.x - w.x) * u, y = w.cy + (m.cy - w.cy) * u - Math.sin(u * Math.PI) * 60; spr(rd, SHAPES.glow, x, y, 26, 26, 0, [1, 0.85, 0.3, 0.7], 1); } spr(rd, SHAPES.ring, m.x, m.cy, m.w * 1.5, m.h * 1.1, G.time, [1, 0.85, 0.35, 0.6], 1); }
  }
}

export function inZone(z, h) {
  const x = h.x, y = h.y, hh = h.h || 100, hw = (h.w || 44) * 0.4;
  if (z.shape === 'circle') return Math.abs(x - z.x) <= z.r + hw && y > z.y - 70 && y < z.y + 40;
  if (z.shape === 'band') return x + hw >= z.x1 && x - hw <= z.x2 && y > z.y1 && y - hh < z.y2;
  if (z.shape === 'floor') { const p = h.body.plat || (h.body.rope ? null : dropTo(G.map.geo, x, y - 4)); if (h.body.rope) return y > G.map.geo.groundY - 70; return !!p && z.plats.has(p) && y > p.y - 60; }
  if (z.shape === 'ring') return false;
  return false;
}
/** Would a body standing on plat at x be inside z? (the Bot's look-ahead) */
function zoneAt(z, x, plat) { const fake = { x, y: plat.y, h: 100, w: 44, body: { plat, rope: null } }; return inZone(z, fake); }

function drawHazard(rd, z, x1, x2, y) {
  const st = z.style, t = G.time, w = x2 - x1;
  if (st === 'grave' || st === 'chasm') {
    rd.rect(x1, y - 6, w, 60, [0.02, 0.01, 0.02, 0.82], 0);
    for (let x = x1 + 10; x < x2 - 10; x += 34) spr(rd, SHAPES.shard, x + Math.sin(x) * 6, y - 8 - Math.abs(Math.sin(x * 0.3)) * 10, 14, 26, Math.PI + Math.sin(x) * 0.4, st === 'grave' ? [0.25, 0.9, 0.5, 0.5] : [1, 0.4, 0.1, 0.55], 1);
    if (G.frame % 3 === 0) G.parts.add({ shape: 'glow', x: x1 + Math.random() * w, y: y - 4, vy: -rnd(40, 120), life: 1.2, size: rnd(8, 16), col: st === 'grave' ? [0.3, 1, 0.5] : [1, 0.45, 0.12], a: 0.7 });
  } else if (st === 'spikes') {
    for (let x = x1 + 12; x < x2; x += 26) spr(rd, SHAPES.shard, x, y - 26, 14, 52, 0, [0.62, 0.62, 0.68, 1], 0);
    rd.rect(x1, y - 4, w, 6, [0.3, 0.3, 0.34, 1], 0);
  } else if (st === 'pool') {
    const c = z.col; spr(rd, SHAPES.glow, (x1 + x2) / 2, y - 6, w * 1.15, 34, 0, [c[0], c[1], c[2], 0.55], 1); rd.rect(x1, y - 6, w, 8, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.7], 0);
    if (G.frame % 4 === 0) G.parts.add({ shape: 'dot', x: x1 + Math.random() * w, y: y - 6, vy: -rnd(20, 60), life: 0.9, size: rnd(4, 8), col: c, a: 0.8 });
  }
}

// ------------------------------------------------------------------ mechanics
const groundPlats = () => G.map.geo.plats.filter(p => p.ground);
/** An explosion to look at (no damage: the mechanic deals its own). */
const ringPulse = (x, y, w, col, delay = 0) => { const e = { t: -delay }; e.upd = (dt) => { e.t += dt; return e.t < 0.5; }; e.draw = (rd) => { if (e.t < 0) return; const u = e.t / 0.5; if (fxRaid('pulse', rd, { x, y, w, u }, null, { col })) return; spr(rd, SHAPES.ring, x, y, w * (0.6 + u * 0.8), 40 * (0.6 + u), 0, [col[0], col[1], col[2], 1 - u], 1); }; return e; };
function boom(x, y, el, r = 120, big = true) {
  if (fxRaid('boom', null, { x, y, r }, null, { el, big })) return;
  const col = elemRgb(el), core = elemCore(el);
  G.parts.burst(x, y, big ? 26 : 12, { shape: 'glow', speed: r * 2.6, life: 0.45, size: big ? 30 : 20, col, drag: 2.5 });
  G.parts.burst(x, y, big ? 14 : 6, { shape: 'spark', speed: r * 3.4, life: 0.35, size: 30, col: core, orient: true, drag: 2 });
  elemBurst(el, x, y, r, big);
  if (big) G.parts.burst(x, y, 8, { shape: 'smoke', speed: 90, life: 0.9, size: 50, size2: 110, col: [0.12, 0.1, 0.1], add: 0, a: 0.5, front: false });
}
function pickHeroes(E, n, not) { const ps = E.party().filter(h => !(not && not.has(h)) && !E.marks.some(k => k.h === h)); ps.sort(() => Math.random() - 0.5); const tank = E.boss.aggro; ps.sort((a, b) => (a === tank ? 1 : 0) - (b === tank ? 1 : 0)); return ps.slice(0, n); }
const MECH = {
  soak(E, ab, c) {
    const g = E.ground(), m = E.boss, ps = E.party(); if (!ps.length) return false;
    const need = Math.max(1, Math.min(ab.need, ps.length));
    // in front of the boss, toward the heroes, clear of hazards
    const side = (m.aggro ? Math.sign(m.aggro.x - m.x) : m.face) || 1; let x = clamp(m.x + side * (m.w * 0.5 + 220), g.x1 + ab.r + 40, g.x2 - ab.r - 40);
    if (E.zones.some(z => z.style && Math.abs(((z.x1 + z.x2) / 2 || z.x) - x) < 300)) x = clamp(m.x - side * (m.w * 0.5 + 220), g.x1 + ab.r + 40, g.x2 - ab.r - 40);
    const z = { kind: 'soak', shape: 'circle', x, y: g.y, r: ab.r, plat: g, need, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + 0.1, col: COL.gold, H: 180,
      fire(z, party) { const inn = party.filter(h => inZone(z, h)), n = inn.length;
        // the hit is shared: a full circle spreads it thin, a short one lands hard on the few inside (never past 90%)
        for (const h of inn) E.dmg(h, Math.min(0.9 / E.k2, ab.pct * need / Math.max(1, n)), ab.el);
        if (n < need) { E.stats.soakMiss++; E.say('SOAK MISSED', `${need - n} short: everyone pays`, 'warn'); for (const h of party) if (!inn.includes(h)) E.dmg(h, ab.miss * (need - n) / need, ab.el, { knock: 0.5 }); }
        G.cam.shake = Math.max(G.cam.shake, 8); boom(z.x, z.y - 50, ab.el, z.r); for (let i = 0; i < 3; i++) G.effects.push(ringPulse(z.x, z.y - 4, z.r * 2, COL.gold, i * 0.08)); sfxAt('bell', E.boss, 1); } };
    E.zones.push(z); c.zone = z;
  },
  spread(E, ab, c) {
    const hs = pickHeroes(E, Math.min(ab.n, Math.max(1, E.party().length - 1))); if (!hs.length) return false;
    for (const h of hs) E.marks.push({ kind: 'spread', h, t: 0, dur: ab.cast, r: ab.r, col: COL.violet, tip: 'SPREAD OUT', fire(k, party) {
      E.dmg(k.h, ab.pct, ab.el); for (const o of party) if (o !== k.h && Math.abs(o.x - k.h.x) < ab.r && Math.abs(o.y - k.h.y) < 120) E.dmg(o, ab.splash, ab.el, { knock: 0.6, dir: Math.sign(o.x - k.h.x) || 1 });
      boom(k.h.x, k.h.cy, ab.el, ab.r * 0.6); if (!fxRaid('burst', null, { x: k.h.x, y: k.h.y, r: ab.r }, E, {})) flashFx({ shape: 'ring', x: k.h.x, y: k.h.y - 10, w: ab.r * 2, h: 60, col: COL.violet, dur: 0.4, grow: 0.3 }); sfxAt('explode', k.h, 0.6); } });
  },
  drop(E, ab, c) {
    const hs = pickHeroes(E, Math.min(ab.n, E.party().length)); if (!hs.length) return false;
    for (const h of hs) E.marks.push({ kind: 'drop', h, t: 0, dur: ab.cast, r: ab.rx, col: COL[ab.col] || COL.green, tip: 'TO THE EDGE', fire(k) {
      const p = k.h.body.plat || dropTo(G.map.geo, k.h.x, k.h.y - 4); if (!p) return; const x1 = clamp(k.h.x - ab.rx, p.x1, p.x2), x2 = clamp(k.h.x + ab.rx, p.x1, p.x2);
      // the oldest pool fades when the floor fills up
      const pools = E.zones.filter(z => z.style === 'pool'); if (pools.length >= 6) pools[0].until = E.t;
      E.zones.push({ kind: 'pool', shape: 'band', x1, x2, y1: p.y - 40, y2: p.y + 4, plat: p, t0: E.t, at: E.t, until: E.t + ab.life, dps: ab.dps, el: ab.el, col: COL[ab.col] || COL.green, style: 'pool', slow: true });
      sfxAt('poison', k.h, 0.6); } });
  },
  frontal(E, ab, c) {
    const m = E.boss, tg = m.aggro; if (tg) m.body.face = Math.sign(tg.x - m.x) || m.face; const f = m.face, p = m.body.plat || E.ground();
    const x1 = f > 0 ? m.x + m.w * 0.42 : m.x - m.w * 0.42 - ab.len, x2 = f > 0 ? m.x + m.w * 0.42 + ab.len : m.x - m.w * 0.42;      // (from his front edge: the warning never paints over him)
    c.face = f; const z = { kind: 'frontal', shape: 'band', x1: Math.max(0, x1), x2, y1: p.y - 40, y2: p.y + 4, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + 0.1, col: COL.red, fire(z, party) {
      for (const h of party) if (inZone(z, h)) E.dmg(h, ab.pct, ab.el, { knock: ab.kb, dir: f });
      m.lunge = 1; G.cam.shake = Math.max(G.cam.shake, 10); foeFx('swing', m, { kind: 'frontal', shape: 'slash', follow: m, ox: f * (m.w * 0.5 + ab.len * 0.4), oy: 0, w: ab.len + m.w, h: m.h * 1.4, flip: f < 0, col: elemRgb(ab.el), dur: 0.3, grow: 0.25 });
      G.parts.burst((z.x1 + z.x2) / 2, p.y - 20, 22, { shape: 'smoke', speed: 260, life: 0.7, size: 40, size2: 100, col: [0.18, 0.14, 0.12], add: 0, a: 0.5, dir: 0, arc: Math.PI * 2, front: false }); sfxAt('hit_heavy', m, 1); } };
    z.H = m.h + 40; z.y1 = p.y - (m.h + 40); E.zones.push(z);
  },
  beam(E, ab, c) {
    const m = E.boss, tg = m.aggro; if (tg) m.body.face = Math.sign(tg.x - m.x) || m.face; const f = m.face, g = E.ground(), y0 = m.cy - m.h * 0.1;
    const reach = m.w * 0.5 + (ab.len || 900), x1 = f > 0 ? m.x : Math.max(g.x1, m.x - reach), x2 = f > 0 ? Math.min(g.x2, m.x + reach) : m.x;
    c.face = f; const z = { kind: 'beam', shape: 'band', x1, x2, y1: y0 - 46, y2: y0 + 46, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + ab.chan, col: COL.violet, dps: ab.pct * 2.5, el: ab.el };
    z.fire = () => { sfxAt('cast_light', m, 1); G.cam.shake = Math.max(G.cam.shake, 6); };
    E.zones.push(z); c.dur = ab.cast + ab.chan;
    c.draw = (rd, c) => { if (c.t < ab.cast) return; if (fxRaid('beam', rd, null, E, { c, ab, x1, x2, y0, f })) return; const col = elemRgb(ab.el), core = elemCore(ab.el), len = x2 - x1, mx = (x1 + x2) / 2, fl = 0.85 + 0.15 * Math.sin(G.time * 40);
      spr(rd, SHAPES.thrust, mx, y0, len, 130 * fl, f > 0 ? 0 : Math.PI, [col[0], col[1], col[2], 0.3], 1); spr(rd, SHAPES.thrust, mx, y0, len, 56 * fl, f > 0 ? 0 : Math.PI, [col[0], col[1], col[2], 0.7], 1); spr(rd, SHAPES.thrust, mx, y0, len, 14, f > 0 ? 0 : Math.PI, [core[0] * 0.6 + col[0] * 0.4, core[1] * 0.6 + col[1] * 0.4, core[2] * 0.6 + col[2] * 0.4, 0.85], 1); spr(rd, SHAPES.glow, m.x + f * m.w * 0.4, y0, 110, 110, 0, [core[0], core[1], core[2], 0.9], 1); };
  },
  nova(E, ab, c) {
    const m = E.boss, p = m.body.plat || E.ground();
    const z = { kind: 'nova', shape: 'band', x1: m.x - ab.r, x2: m.x + ab.r, y1: p.y - 200, y2: p.y + 4, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + 0.1, col: COL.red, H: 200, fire(z, party) {
      for (const h of party) if (inZone(z, h)) E.dmg(h, ab.pct, ab.el, { knock: ab.kb });
      m.squash = -0.3; G.cam.shake = Math.max(G.cam.shake, 14); if (!fxRaid('nova', null, { x: m.x, y: p.y, r: ab.r }, E, { el: ab.el })) flashFx({ shape: 'ring', x: m.x, y: p.y - 30, w: ab.r * 2, h: 110, col: elemRgb(ab.el === 'phys' ? 'fire' : ab.el), dur: 0.5, grow: 0.4 });
      for (const s of [-1, 1]) G.parts.burst(m.x + s * ab.r * 0.5, p.y - 10, 14, { shape: 'smoke', speed: 300, life: 0.7, size: 40, size2: 110, col: [0.2, 0.16, 0.13], add: 0, a: 0.55, dir: s > 0 ? 0 : Math.PI, arc: 0.8, front: false }); sfxAt('explode', m, 1); } };
    E.zones.push(z);
  },
  wave(E, ab, c) {
    const m = E.boss, g = E.ground(), n = ab.count || 1;
    c.end = (done) => { if (!done) return; for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const z = { kind: 'wave', shape: 'wave', x: m.x + s * m.w * 0.4, y: g.y, h: ab.h, vx: s * ab.speed, t0: E.t, at: E.t, until: E.t + 9, el: ab.el, col: elemRgb(ab.el === 'phys' ? 'fire' : ab.el), hit: new Set(), delay: i * 1.1, fired: true,
        move(dt, z) { if (z.delay > 0) { z.delay -= dt; return; } z.x += z.vx * dt; if (z.x < g.x1 + 10 || z.x > g.x2 - 10) z.until = E.t;
          for (const h of E.party()) { if (z.hit.has(h)) continue; const p = h.body.plat; if (Math.abs(h.x - z.x) < 34 + 18 && h.y > z.y - z.h && h.y <= z.y + 4 && (!p || p.ground || h.y > z.y - 10)) { z.hit.add(h); E.dmg(h, ab.pct, ab.el, { knock: 0.7, dir: Math.sign(z.vx) }); } } } };
      E.zones.push(z); }
      m.squash = -0.35; G.cam.shake = Math.max(G.cam.shake, 12); sfxAt('explode', m, 0.9); };
  },
  pull(E, ab, c) {
    const m = E.boss; const z = { kind: 'pull', shape: 'ring', r: ab.r, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + 0.1, col: COL.violet, fire(z, party) {
      for (const h of party) if (Math.abs(h.x - m.x) < ab.r + m.w * 0.3 && Math.abs(h.y - m.y) < 140) E.dmg(h, ab.pct, ab.el, { knock: 1.4 });
      if (!fxRaid('crush', null, { r: ab.r }, E, { el: ab.el })) flashFx({ shape: 'ring', x: m.x, y: m.y - 30, w: ab.r * 2.4, h: 120, col: COL.violet, dur: 0.5, grow: 0.5 }); G.cam.shake = Math.max(G.cam.shake, 12); sfxAt('explode', m, 1); } };
    E.zones.push(z); z.pull = true;
    c.tick = (dt) => { for (const h of E.party()) { const b = h.body; if (b.rope || Math.abs(h.y - m.y) > 160 || Math.abs(h.x - m.x) < 40) continue; const nx = b.x - Math.sign(h.x - m.x) * ab.speed * dt; if (b.plat && (nx < b.plat.x1 || nx > b.plat.x2)) continue; b.x = nx; }
      if (G.frame % 2 === 0) for (const s of [-1, 1]) G.parts.add({ shape: 'spark', x: m.x + s * rnd(200, 600), y: m.y - rnd(10, 160), vx: -s * 520, life: 0.6, size: 30, col: [0.85, 0.8, 1], orient: true, a: 0.6, front: false }); };
  },
  flood(E, ab, c) {
    const plats = new Set(groundPlats()), el = ab.el, col = ab.style === 'fire' ? COL.ember : COL.blue;
    E.zones.push({ kind: 'flood', shape: 'floor', plats, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + ab.dur, dps: ab.dps, el, col, slow: true, fire() { sfxAt('cast_cold', E.boss, 1); G.cam.shake = Math.max(G.cam.shake, 6); } });
  },
  collapse(E, ab, c) {
    const g = E.ground(), m = E.boss, n = ab.n, used = [];
    const hs = E.party(); for (let i = 0; i < n; i++) {
      // under a hero where possible (it has to be answered), never under the boss, never overlapping
      let x = null; for (let k = 0; k < 12 && x == null; k++) { const h = hs.length && k < 6 ? pick(hs) : null, cx = clamp(h ? h.x + rnd(-80, 80) : rnd(g.x1 + 200, g.x2 - 200), g.x1 + ab.w / 2 + 30, g.x2 - ab.w / 2 - 30);
        if (Math.abs(cx - m.x) < m.w * 0.5 + ab.w * 0.5 + 40) continue; if (used.some(u => Math.abs(u - cx) < ab.w + 120)) continue; x = cx; }
      if (x == null) continue; used.push(x);
      const col = ab.style === 'spikes' ? [0.8, 0.8, 0.9] : ab.style === 'grave' ? [0.35, 1, 0.5] : COL.ember;
      E.zones.push({ kind: 'collapse', shape: 'band', x1: x - ab.w / 2, x2: x + ab.w / 2, y1: g.y - 60, y2: g.y + 4, plat: g, H: 120, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + ab.life, dps: ab.dps, el: ab.style === 'spikes' ? 'phys' : 'fire', col: COL.red, hazCol: col, style: ab.style,
        fire(z, party) { for (const h of party) if (inZone(z, h)) E.dmg(h, 0.25, z.el, { knock: 0.9 }); G.cam.shake = Math.max(G.cam.shake, 9); G.parts.burst((z.x1 + z.x2) / 2, z.y2 - 10, 18, { shape: 'smoke', speed: 200, life: 0.8, size: 40, size2: 100, col: [0.16, 0.13, 0.11], add: 0, a: 0.6, front: true }); sfxAt(ab.style === 'spikes' ? 'gate' : 'explode', { x: (z.x1 + z.x2) / 2 }, 0.8); } });
    }
    // a ledge gives way as well: the one with the most heroes on it
    if (ab.ledge) { const ls = G.map.geo.plats.filter(p => !p.ground && !p.small); let best = null, bn = -1; for (const p of ls) { const n = hs.filter(h => h.body.plat === p).length + Math.random() * 0.5; if (n > bn) { bn = n; best = p; } }
      if (best) { used.push(best.x1); E.zones.push({ kind: 'collapse', shape: 'band', x1: best.x1, x2: best.x2, y1: best.y - 60, y2: best.y + 4, plat: best, H: 110, t0: E.t, at: E.t + ab.cast, until: E.t + ab.cast + ab.life, dps: ab.dps, el: 'fire', col: COL.red, hazCol: COL.ember, style: 'chasm', ledge: true,
        fire(z, party) { for (const h of party) if (inZone(z, h)) E.dmg(h, 0.25, 'fire', { knock: 0.6 }); for (let i = 0; i < 16; i++) G.parts.add({ shape: 'shard', x: best.x1 + Math.random() * (best.x2 - best.x1), y: best.y, vx: rnd(-60, 60), vy: rnd(-80, 40), g: 1500, life: 1.4, size: rnd(14, 26), col: [0.45, 0.38, 0.32], add: 0, spin: 4, front: true }); sfxAt('explode', { x: (best.x1 + best.x2) / 2 }, 0.8); } }); } }
    if (!used.length) return false;
  },
  rain(E, ab, c) {
    const hs = E.party(); if (!hs.length) return false;
    // the impact spots are chosen as the cast begins and shown on the floor for the whole cast (rims + countdown),
    // so "step out of the rings" always has rings to step out of
    const spots = [];
    for (let i = 0; i < ab.n; i++) { const h = hs[i % hs.length], x = h.x + (i >= hs.length ? rnd(-260, 260) : rnd(-30, 30)), p = dropTo(G.map.geo, x, h.y - 60) || h.body.plat; if (!p) continue;
      const at = E.t + ab.cast + 1.1 + i * 0.09; spots.push({ x, p, h, i, at });
      E.zones.push({ kind: 'rainmark', shape: 'circle', x, y: p.y + 4, r: ab.r, H: 90, t0: E.t, at, until: at + 0.05, col: COL.ember }); }
    c.end = (done) => { if (!done) return; for (const sp of spots) {
      blast({ owner: E.boss, x: sp.x, y: sp.p.y - 40, r: ab.r, dmg: () => ({ amount: sp.h.maxHp * ab.pct * E.k2, crit: false }), el: ab.el, hopts: { raw: true, noHop: true, kb: 0 }, delay: 1.1 + sp.i * 0.09, pillar: sp.i === 0, big: false, quiet: sp.i > 0 }); } };      // (one full impact; the rest land quietly so a clumped party is not a white sheet) } };
  },
  adds(E, ab, c) {
    const M = G.map, m = E.boss, g = E.ground(); const alive = G.actors.filter(a => a.kind === 'mob' && !a.dead && a.add).length; if (alive >= 8 && !ab.shield) return false;
    c.end = (done) => { if (!done) return;
      let kinds = (E.S.adds || []).filter(id => mobDef(id)); if (!kinds.length) kinds = (M.def.mobs || []).map(x => x[0]).filter(id => mobDef(id)); if (!kinds.length && M.def.dungeon) kinds = MAPS.filter(d => d.dungeon === M.def.dungeon).flatMap(d => (d.mobs || []).map(x => x[0])).filter(id => mobDef(id));
      const lvl = m.lvl - 2, hpMul = M.instance ? (M.instance.raid ? 3 : 1.6) : 1, n = ab.n + (E.tier === 'raid' ? 2 : 0);
      for (let i = 0; i < n && alive + i < 10; i++) {
        const def = kinds.length ? mobDef(pick(kinds)) : pick(BEST.groups.set1 || BEST.list); if (!def) continue;
        const side = i % 2 ? -1 : 1, x = clamp(side < 0 ? g.x1 + 120 + i * 40 : g.x2 - 120 - i * 40, g.x1 + 60, g.x2 - 60);
        const warder = ab.shield && i === 0;
        const a = new Mob(def, x, g.y, { lvl: lvl + (warder ? 1 : 0), hpMul: hpMul * (warder ? 3 : 1), name: warder ? 'Warder: ' + def.name : def.name });
        a.sprite = mobSprite(def, 'map'); a.body.plat = g; a.add = true; a.spawnT = 0.5; const t = pick(E.party()) || m.aggro; a.aggro = t; a.aggroT = 30;
        if (warder) { a.priority = 3; a.aura = [1, 0.85, 0.3]; a.scale *= 1.15; E.warder = a; m.immune = true; }
        else a.priority = 1;
        G.actors.push(a); E.adds.push(a);
        if (!fxFoe('summon', a, { x, y: g.y })) G.parts.burst(x, g.y - 40, 14, { shape: 'smoke', speed: 120, life: 0.7, size: 40, size2: 90, col: [0.15, 0.12, 0.15], add: 0, a: 0.6 });
      }
      sfxAt('boss_roar', m, 0.7); };
  },
  kick(E, ab, c) {
    // the bar: about what the party deals in 80% of the cast at its usual pace (stuns and freezes count triple),
    // so a party that keeps hitting through it breaks it, and one that is dead, scattered or fleeing does not
    const m = E.boss; if (m.immune) return false;          // never a break bar the party cannot touch
    c.brk = 0; c.brkMax = Math.max(m.maxHp * 0.01, E.partyDps() * ab.cast * 0.6);
    m.speak(ab.say || pick(['Hear me...', 'Be still...', 'It is written...', 'The bell tolls...']), 'say', ab.cast);
    c.end = (done) => { if (!done) return; E.stats.kickFails++; E.say(ab.name.toUpperCase(), 'was not interrupted', 'warn'); for (const h of E.party()) E.dmg(h, ab.fail, ab.el, { knock: 0.8 });
      G.cam.shake = 18; G.rd.post.flash = 0.6; G.rd.post.flashCol = elemRgb(ab.el); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; G.parts.add({ shape: 'glow', x: m.x, y: m.cy, vx: Math.cos(a) * 600, vy: Math.sin(a) * 300, life: 0.7, size: 60, size2: 140, col: elemRgb(ab.el), a: 0.7 }); } sfxAt('explode', m, 1); };
  },
};

// ------------------------------------------------------------------ for the Bot (brain.js)
const encNear = (h) => { for (const E of activeEncounters()) if (E.engaged && !E.boss.dead && Math.abs(h.x - E.boss.x) < 2400 && Math.abs(h.y - E.boss.y) < 900) return E; return null; };
/** What a hero should hit first in a boss fight (the warder, then the other adds the boss called), or null. */
export function focusFor(h) {
  const E = encNear(h); if (!E) return null;
  if (E.warder && !E.warder.dead) return E.warder;
  if (E.boss.immune) { let b = null, bd = 1e9; for (const a of E.adds) if (!a.dead && Math.abs(a.x - h.x) < bd) { bd = Math.abs(a.x - h.x); b = a; } return b; }
  return null;
}
/** The generic telegraphs (effects.js blasts with a .danger), gathered once a frame. */
function dangers(E) { if (E._dzF !== G.frame) { E._dzF = G.frame; E._dz = []; for (const e of G.effects) if (e.danger) E._dz.push(e.danger); } return E._dz; }
/** Is a spot dangerous right now (or about to be) for hero h? */
function unsafe(E, h, x, plat) {
  for (const z of E.zones) {
    if (z.kind === 'font' || z.kind === 'soak' || z.shape === 'wave') continue;
    if (z.shape === 'ring') { if (Math.abs(x - E.boss.x) < z.r + E.boss.w * 0.3 + 70 && Math.abs(plat.y - E.boss.y) < 140) return true; continue; }
    if (zoneAt(z, x, plat)) return true;
  }
  for (const k of E.marks) {          // keep clear of a marked hero (and, if marked, of everyone)
    if (k.kind !== 'spread') continue;
    if (k.h === h) { for (const o of E.party()) if (o !== h && Math.abs(o.x - x) < k.r + 40 && Math.abs(o.y - plat.y) < 120) return true; }
    else if (Math.abs(k.h.x - x) < k.r + 50 && Math.abs(k.h.y - plat.y) < 120) return true;
  }
  for (const d of dangers(E)) if (Math.abs(d.y - (plat.y - 50)) < 160 && Math.abs(x - d.x) < d.r) return true;
  const st = E.stacks.get(h); if (st && st.n >= (E.S.stacks?.max || 99) - 0 && E.boss.aggro !== h && Math.abs(x - E.boss.x) < E.boss.w * 0.5 + 200 && Math.abs(plat.y - E.boss.y) < 140) return true;
  return false;
}
function safeSpot(E, h, prefer) {
  const geo = G.map.geo, cur = h.body.plat || dropTo(geo, h.x, h.y - 4); if (!cur) return null;
  const scan = (p, x0) => { for (let d = 0; d < 2600; d += 40) for (const s of d ? [1, -1] : [1]) { const x = x0 + s * d; if (x < p.x1 + 26 || x > p.x2 - 26) continue; if (!unsafe(E, h, x, p)) return x; } return null; };
  const x0 = prefer != null ? prefer : h.x, here = scan(cur, clamp(x0, cur.x1 + 26, cur.x2 - 26));
  if (here != null && Math.abs(here - h.x) < 900) return { x: here, plat: cur };
  let best = null, bs = 1e9;
  for (const p of geo.plats) { if (p === cur) continue; const x = scan(p, clamp(h.x, p.x1 + 26, p.x2 - 26)); if (x == null) continue; const s = Math.abs(x - h.x) + Math.abs(p.y - h.y) * 1.5 + (p.small ? 200 : 0); if (s < bs) { bs = s; best = { x, plat: p }; } }
  if (here != null && (!best || Math.abs(here - h.x) < bs)) return { x: here, plat: cur };
  return best;
}
/** Where a hero must be for the mechanics in play, or null to fight as usual. { x, plat, tol, jump } */
export function planFor(h) {
  const E = encNear(h); if (!E || h.dead) return null;
  const c = h._rp; if (c && G.time - c.t < 0.12) return c.plan;
  const plan = computePlan(E, h); h._rp = { t: G.time, plan }; return plan;
}
function computePlan(E, h) {
  const g = E.ground(), geo = G.map.geo; let jump = false;
  // a wave coming along the floor: jump it
  for (const z of E.zones) if (z.shape === 'wave' && !(z.delay > 0) && !z.hit.has(h)) { const d = (h.x - z.x) * Math.sign(z.vx); if (d > 0 && d < 96 && d > 34 && h.body.plat && Math.abs(h.y - z.y) < 20) jump = true; }
  // marked: spread to your own spot, or take the pool to the edge
  const mk = E.marks.find(k => k.h === h);
  if (mk && mk.kind === 'spread') { const ms = E.marks.filter(k => k.kind === 'spread').sort((a, b) => a.h.uid - b.h.uid), i = ms.indexOf(mk), n = ms.length, x = g.x1 + 200 + (g.x2 - g.x1 - 400) * (n > 1 ? i / (n - 1) : (h.x < E.boss.x ? 0 : 1)); const s = safeSpot(E, h, x); if (s) return { ...s, tol: 30, jump }; }
  if (mk && mk.kind === 'drop') { const ds = E.marks.filter(k => k.kind === 'drop').sort((a, b) => a.h.uid - b.h.uid), i = ds.indexOf(mk), left = i % 2 === 0, slot = Math.floor(i / 2); let x = left ? g.x1 + 90 + slot * 280 : g.x2 - 90 - slot * 280;
    for (let k = 0; k < 6 && E.zones.some(z => z.style === 'pool' && x > z.x1 - 60 && x < z.x2 + 60); k++) x += left ? 270 : -270; return { x: clamp(x, g.x1 + 40, g.x2 - 40), plat: g, tol: 40, jump }; }
  // a soak wants bodies: the nearest who are free go in
  const soak = E.zones.find(z => z.kind === 'soak' && !z.fired);
  if (soak) { const free = E.party().filter(o => !E.marks.some(k => k.h === o)).sort((a, b) => Math.abs(a.x - soak.x) - Math.abs(b.x - soak.x)); const n = soak.need + (E.tier === 'field' ? 0 : 1); if (free.indexOf(h) >= 0 && free.indexOf(h) < n) return { x: soak.x + ((h.uid % 5) - 2) * 14, plat: soak.plat, tol: Math.max(20, soak.r - 40), jump }; }
  // a wound at the cap: the font, or away from the boss
  const st = E.stacks.get(h), font = E.zones.find(z => z.kind === 'font');
  if (st && E.S.stacks && st.n >= E.S.stacks.max && font) return { x: font.x, plat: font.plat, tol: 40, jump };
  // the pull: walk against it
  const pull = E.zones.find(z => z.kind === 'pull' && !z.fired); if (pull) { const m = E.boss, s = Math.sign(h.x - m.x) || 1, p = h.body.plat || g; return { x: clamp(m.x + s * (pull.r + m.w * 0.3 + 260), p.x1 + 30, p.x2 - 30), plat: p, tol: 30, jump }; }
  // anything else: if where we stand is (about to be) dangerous, go to the nearest safe spot
  const cur = h.body.plat || (h.body.rope ? null : dropTo(geo, h.x, h.y - 4));
  if (cur && unsafe(E, h, h.x, cur)) { const s = safeSpot(E, h); if (s) return { ...s, tol: 20, jump, urgent: true }; }
  if (jump) return { jump: true };
  return null;
}
/** May the hero step from x to nx without walking into a telegraph? */
export function stepOk(h, nx) { const E = encNear(h); if (!E) return true; const p = h.body.plat; if (!p) return true; return unsafe(E, h, h.x, p) || !unsafe(E, h, nx, p); }

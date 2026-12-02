// Sound. Velscour's recordings (assets/audio/sfx, decoded lazily and cached) where it has them; everything else is this
// game's own: sounds made from little physical models (src/core/foley.js: oak, iron, a cast bell, parchment, throats),
// the harpsichord (src/core/sampler.js) for the Bard and for the game's answers to quests and levels, and one room
// reverb that changes with the place. Music and ambience beds are streamed and crossfade between two <audio> decks
// routed into the Web Audio graph (so songs are never fully decoded).
//   audio.init()            build the graph (idempotent); the context resumes on the first pointerdown/keydown
//   audio.setVolume(k, v)   'master' | 'music' | 'sfx' | 'amb', 0..1
//   audio.music(id)         crossfade to a set of tracks (a MUSIC_FOR kind, a SETS key, or one track id, looped); null stops
//   audio.combat(o)         each frame: { threat, hp, paused } of the hero (null off the field): brings fight music in and out
//   audio.sting(kind)       'found' | 'fell' | 'triumph' | 'bells' over the music, which ducks under it
//   audio.ambience(id)      crossfade to a looping bed (an id from audio.json, or an AMB_FOR key); null stops
//   audio.sfx(name, opts)   one-shot, opts { vol = 1, rate = 1, pan = 0, touch }; unknown names are silent
//   audio.scene(kind)       the place (an area kind): its room, and what the hero's boots land on
//   audio.list()            { music, amb, sfx }
//   audio.hush(on)          silence sfx() (the background catch-up in core/loop.js)
// Nothing here throws: a missing file, a blocked autoplay or a suspended context just means silence.
import { asset } from './paths.js';
import { render, impulse, FOLEY, SR } from './foley.js';
import { sampler } from './sampler.js';

const AUDIO = 'audio/';
const MAX_VOICES = 24;          // simultaneous one-shots; the oldest is faded out past this
const MIN_GAP = 0.04;           // seconds between two plays of the same name
const NAME_VOICES = 4;          // default cap of one name's overlapping voices

// what assets/audio/audio.json lists (replaced by the real manifest once it loads; ids it lacks are skipped)
const KNOWN_MUSIC = ['action_1', 'action_2', 'action_3', 'action_4', 'action_5', 'ambient_1', 'ambient_10', 'ambient_2', 'ambient_3',
  'ambient_4', 'ambient_5', 'ambient_6', 'ambient_7', 'ambient_8', 'ambient_9', 'dark_1', 'dark_2', 'dark_3', 'dark_4', 'dark_5',
  'empty_school', 'fx_1', 'fx_2', 'fx_3', 'hymn_of_the_abyss', 'intro_cursed_citadel', 'light_1', 'light_2', 'light_3', 'light_4',
  'light_5', 'stone_room_reverberation', 'stone_room_reverberation_2', 'title_bells', 'title_frozen_hearts'];
const KNOWN_AMB = ['beach', 'beach_rain', 'beach_storm', 'cave', 'cave_rain', 'cave_storm', 'forest_day', 'forest_day_rain',
  'forest_day_storm', 'forest_night', 'forest_night_rain', 'forest_night_storm', 'inside_day', 'inside_day_rain',
  'inside_day_storm', 'inside_night', 'inside_night_rain', 'inside_night_storm', 'river_loop', 'river_stream_loop', 'sea',
  'sea_rain', 'sea_storm', 'torch_loop', 'waterfall_loop'];

// The music is bm's (Bellmourn's pack: assets/audio/music, after bm's src/music.js) with Velscour's four songs among it.
// A place plays a SET: its tracks one at a time in a shuffled order, a quiet between them, crossfading when the set changes.
// A fight brings in the action tracks over it (the place's track waits, parked, and picks up where it left off), and
// stingers mark somewhere new found, the hero's fall and a triumph. The title has its own song, looped.
const T = (k, n) => Array.from({ length: n }, (_, i) => `${k}_${i + 1}`);
export const SETS = {
  title: ['title_frozen_hearts'],                                                   // looped (one track)
  town: [...T('light', 5), 'empty_school'],                                         // towns, the Charterhouse, halls
  open: ['ambient_1', 'ambient_2', 'ambient_3', 'ambient_4', 'ambient_8', 'ambient_9', 'stone_room_reverberation'],   // fields and roads, the shore
  wood: ['ambient_6', 'ambient_7', 'ambient_10'],                                   // the woods
  fells: ['ambient_5', 'ambient_8', 'ambient_9'],                                   // the march and the high passes
  grim: ['dark_2', 'dark_3', 'ambient_7', 'stone_room_reverberation_2'],             // graveyards
  castle: ['intro_cursed_citadel', 'dark_1', 'ambient_5', 'stone_room_reverberation'],   // Velscour's walls and halls
  under: [...T('dark', 5), 'stone_room_reverberation_2'],                           // crypts, sewers, caves, forges, dungeons
  abyss: ['hymn_of_the_abyss', 'intro_cursed_citadel', 'dark_4'],                   // raids, boss arenas, the Eternal Breach
};
export const COMBAT = T('action', 5);
export const STINGERS = { found: 'fx_1', fell: 'fx_2', triumph: 'fx_3', bells: 'title_bells' };
const STINGER_S = { found: 11, fell: 3.5, triumph: 7, bells: 12 };
/** Area kind -> music set (a key of SETS). */
export const MUSIC_FOR = {
  title: 'title',
  town: 'town', hall: 'town',
  wilds: 'open', coast: 'open', forest: 'wood', march: 'fells', heights: 'fells',
  castle: 'castle', graveyard: 'grim',
  catacombs: 'under', sewers: 'under', works: 'under', caves: 'under', dungeon: 'under',
  breach: 'abyss', raid: 'abyss', boss: 'abyss', arena: 'abyss',
};
/** Area kind -> ambience bed id (after Velscour's biome table). The title has none, as in Velscour. */
export const AMB_FOR = {
  title: null,
  town: 'forest_night',            // Velscour's town bed
  wilds: 'forest_day',
  forest: 'forest_night_rain',     // dark_forest
  graveyard: 'forest_night_storm', // necropolis
  catacombs: 'inside_night',       // catacombs
  sewers: 'river_stream_loop',     // sewers
  march: 'forest_day_storm',       // mountainside
  castle: 'inside_night_rain',     // library / blood keep
  caves: 'cave',
  coast: 'beach_storm', heights: 'forest_day_storm', works: 'torch_loop',          // the Far Road's shore, high passes and forges
  breach: 'inside_night_storm',    // eternal_breach
  dungeon: 'cave_rain',
  raid: 'sea_storm',               // abyss
  boss: 'cave_storm',              // throne
  hall: 'inside_day',              // gilded / keep hall
  arena: 'torch_loop',             // forge: fires around the pit
};
const TRACK_VOL = { hymn_of_the_abyss: 0.9, empty_school: 0.75, stone_room_reverberation: 0.6, stone_room_reverberation_2: 0.6, title_frozen_hearts: 0.75 };
const LEVEL = { track: 0.8, combat: 0.75, stinger: 0.8 };
const GAP = [7, 20];                 // the quiet between one track of a set and the next (s)
const AMB_LEVEL = 0.7, AMB_DUCK = 0.6;   // beds sit lower while a song plays

let ac = null, master, comp, sfxBus, musicBus, ambBus, rev = null, revOut;
let hooked = false, unlocked = false;
let manifest = null, manifestAsked = false;
const vols = { master: 0.9, music: 0.6, sfx: 0.8, amb: 0.5 };
const buffers = {};      // sample slug -> AudioBuffer | null (failed)
const loading = {};      // sample slug -> Promise
const last = {};         // name -> ac time of its last play
const live = [];         // one-shot voices: { name, g, end, nodes }
const decks = { music: [], amb: [] };
const cur = { music: null, amb: null };       // { id, deck }
const pending = {};      // music / amb asked for before init()

const clamp01 = (v) => Math.min(1, Math.max(0, +v || 0));
const R = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ context
function wake() {
  if (!ac) return;
  try {
    if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    if (!unlocked) {   // iOS: media elements must first play inside a gesture
      unlocked = true;
      for (const k in decks) for (const d of decks[k]) d.unlock();
    }
    for (const k in decks) for (const d of decks[k]) d.retry();   // a play() the autoplay policy refused earlier
  } catch (e) { /* never fatal */ }
}

function init() {
  try {
    if (typeof window === 'undefined') return;
    if (!hooked) {
      hooked = true;
      const gesture = () => { build(); wake(); };
      for (const k of ['pointerdown', 'keydown', 'touchend', 'pointerup', 'click']) window.addEventListener(k, gesture, true);
      // a Home Screen app comes back from the background with its context suspended/'interrupted'
      document.addEventListener('visibilitychange', () => { if (!document.hidden && ac && ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } });
    }
    build();
    if (ac && ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { /* no audio */ }
}

function build() {
  if (ac) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  // iOS: play like a media app, not through the ringer (the silent switch would otherwise mute everything)
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
  const c = new AC();
  master = c.createGain(); master.connect(c.destination);
  comp = c.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 6;
  comp.connect(master);
  sfxBus = c.createGain(); sfxBus.connect(comp);
  musicBus = c.createGain(); musicBus.connect(master);
  ambBus = c.createGain(); ambBus.connect(master);
  try {   // the room (see scene())
    rev = c.createConvolver(); revOut = c.createGain(); revOut.gain.value = 0;
    rev.connect(revOut); revOut.connect(sfxBus);
  } catch (e) { rev = null; }
  ac = c;
  applyVolumes();
  musicBus.song = c.createGain(); musicBus.song.connect(musicBus);   // the place's and the fight's tracks (ducked by stingers, dropped while paused)
  decks.music = [0, 1, 2, 3].map(() => new Deck(musicBus.song));
  decks.sting = [new Deck(musicBus)];
  setInterval(tick, 250);
  decks.amb = [new Deck(ambBus), new Deck(ambBus)];
  loadManifest();
  sampler.init(c); wantSeqs(); warm(); scene(pendingScene);
  if ('music' in pending) { const m = pending.music; delete pending.music; music(m); }
  if ('amb' in pending) { const a = pending.amb; delete pending.amb; ambience(a); }
}

function applyVolumes() {
  if (!ac) return;
  const t = ac.currentTime;
  for (const [node, v] of [[master, vols.master], [sfxBus, vols.sfx], [musicBus, vols.music], [ambBus, vols.amb]]) {
    try { node.gain.cancelScheduledValues(t); node.gain.setTargetAtTime(v, t, 0.03); } catch (e) { node.gain.value = v; }
  }
}

function setVolume(kind, v) {
  if (!(kind in vols)) return;
  vols[kind] = clamp01(v);
  try { applyVolumes(); } catch (e) { /* ignore */ }
}

function loadManifest() {
  if (manifestAsked) return;
  manifestAsked = true;
  fetch(asset(AUDIO + 'audio.json')).then((r) => (r.ok ? r.json() : null)).then((m) => {
    if (m && m.sfx && m.music && m.amb) manifest = m;
  }).catch(() => {});   // no manifest: every file is simply tried
}

// ------------------------------------------------------------------ made sounds (src/core/foley.js), played as recordings
let out = null, vEnd = 0;   // the voice being built: where its nodes connect, and when its last node falls silent
const made = {};            // 'name:take' -> AudioBuffer
function take(name, v) {
  const key = name + ':' + v;
  if (made[key] !== undefined) return made[key];
  let b = null;
  try { const x = render(name, v); if (x) { b = ac.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); } } catch (e) { b = null; }
  return (made[key] = b);
}
/** One take of a made sound into the voice being built, at pitch p. */
function syn(name, t, p) {
  const f = FOLEY[name]; if (!f) return false;
  const b = take(name, Math.floor(Math.random() * f.n)); if (!b) return false;
  const src = ac.createBufferSource(); src.buffer = b; src.playbackRate.value = p;
  src.connect(out); src.start(t);
  vEnd = Math.max(vEnd, t + b.duration / p + 0.02);
  return true;
}
// make them a few at a time while nothing else is happening, so the first blow of a fight never waits on one
let warmQ = null;
function warm() {
  if (warmQ) return;
  warmQ = []; for (const name in FOLEY) for (let v = 0; v < FOLEY[name].n; v++) warmQ.push([name, v]);
  warmQ.sort((a, b) => a[1] - b[1]);                      // every sound's first take before anyone's second
  const step = () => { const t0 = performance.now(); while (warmQ.length && performance.now() - t0 < 6) { const [n, v] = warmQ.shift(); take(n, v); } if (warmQ.length) setTimeout(step, 40); };
  setTimeout(step, 300);
}

// ------------------------------------------------------------------ the harpsichord
/** A note at `midi` into the voice being built; the plucked-string stand-in while its sample is on the way. */
function harp(midi, t, touch, vol) {
  const len = sampler.play(midi, t, { touch, vol }, out);
  if (len) { vEnd = Math.max(vEnd, t + len + 0.02); return; }
  sampler.want(touch || 'normal', 43, 91);                 // somebody is playing: bring the instrument in
  const b = take('note', 0); if (!b) return;
  const src = ac.createBufferSource(), g = ac.createGain(), rate = Math.pow(2, (midi - 67) / 12);
  src.buffer = b; src.playbackRate.value = rate; g.gain.value = vol * 0.8; src.connect(g); g.connect(out); src.start(t);
  vEnd = Math.max(vEnd, t + b.duration / rate + 0.02);
}
// the game's own answers, all in D: [seconds, midi, touch, level]. D minor while there is work to do, D major when it is done.
const roll = (notes, at, gap, touch, lv) => notes.map((m, i) => [at + i * gap, m, touch, lv]);
const SEQ = {
  quest_accept: [[0, 50, 'normal', 0.8], [0, 62, 'normal', 0.9], [0.13, 69, 'held', 1]],                                        // an open fifth: a question
  quest_done: [...roll([69, 74, 77, 81], 0, 0.055, 'staccato', 0.8), ...roll([50, 62, 66, 69, 74], 0.3, 0.028, 'held', 0.9)],   // up the minor chord, home on the major
  levelup: [...roll([62, 64, 66, 69, 74, 76, 78, 81, 86], 0, 0.05, 'marcato', 0.85), ...roll([38, 50, 57, 62, 66, 74], 0.5, 0.022, 'held', 1)],
  loot_rare: [...roll([81, 82, 81, 79, 81], 0, 0.045, 'staccato', 0.7), [0.25, 86, 'held', 0.9], [0.25, 74, 'normal', 0.6]],    // a turn and a leap
  chord: roll([55, 62, 67, 71, 74, 79], 0, 0.03, 'held', 0.9),
};
function wantSeqs() { for (const k in SEQ) for (const [, m, touch] of SEQ[k]) sampler.want(touch, m, m); }

// ------------------------------------------------------------------ the room
// Every sound of the world also goes, by its own share (`rv`), to one reverb: a stone hall, a cave or the open air,
// chosen by where the hero stands. The interface stays dry and close; the world answers from the walls.
const ROOMS = { open: 0.45, hall: 1, cave: 1.15 };
const ROOM_OF = { town: 'open', wilds: 'open', forest: 'open', march: 'open', graveyard: 'open', coast: 'open', heights: 'open',
  castle: 'hall', catacombs: 'hall', hall: 'hall', dungeon: 'hall', raid: 'hall', boss: 'hall', breach: 'hall', arena: 'hall', works: 'hall', title: 'hall',
  caves: 'cave', sewers: 'cave' };
const GROUND_OF = { town: 'stone', castle: 'stone', catacombs: 'stone', hall: 'stone', dungeon: 'stone', raid: 'stone', boss: 'stone', breach: 'stone',
  arena: 'stone', works: 'stone', sewers: 'water', caves: 'stone' };
const irs = {};
let room = null, ground = 'dirt', pendingScene = 'title';
/** Where the hero is (an area kind, as for MUSIC_FOR): sets the room every sound rings in and what is underfoot. */
function scene(kind) {
  try {
    pendingScene = kind;
    ground = GROUND_OF[kind] || 'dirt';
    if (!ac || !rev) return;
    const r = ROOM_OF[kind] || 'open';
    if (r === room) return;
    room = r;
    if (!irs[r]) { const ch = impulse(r), b = ac.createBuffer(2, ch[0].length, SR); b.getChannelData(0).set(ch[0]); b.getChannelData(1).set(ch[1]); irs[r] = b; }
    rev.buffer = irs[r];
    revOut.gain.setTargetAtTime(ROOMS[r], ac.currentTime, 0.2);
  } catch (e) { /* a dry world */ }
}

// ------------------------------------------------------------------ the sound table
const n3 = (base, n) => Array.from({ length: n }, (_, i) => `${base}_${i + 1}`);
const STEP = (kind) => ({ s: [...n3(`${kind}_walk`, 5), ...n3(`${kind}_run`, 5)], v: 0.2, max: 2, syn: 'step' });
// name -> { s: sample slugs (one at random), v: sample gain, r: sample base rate, smax: voices of the sample itself,
//           layer: made sound played on top of the sample, lv: its gain, syn: made sound while there is no sample
//           (default: the layer, or the made sound of the same name), max: voices of this name, fixed: no pitch jitter,
//           seq: a figure on the harpsichord (SEQ; `tune`: the caller's rate transposes it), harp: one note of it,
//           rv: its share of the room (default 0.22; the interface is dry) }
const DEFS = {
  hit: { s: [...n3('sword_impact_hit', 3), ...n3('bow_impact_hit', 3), ...n3('torch_impact', 2)], v: 0.55 },
  hit_heavy: { s: n3('sword_impact_hit', 3), v: 0.7, r: 0.72, layer: 'thud', lv: 0.7 },
  crit: { s: n3('sword_impact_hit', 3), v: 0.75, layer: 'critping', syn: 'crit' },
  swing: { s: n3('sword_attack', 3), v: 0.5 },
  swing_heavy: { s: n3('torch_attack_strike', 2), v: 0.6, r: 0.8, layer: 'whoosh', lv: 0.7 },
  shoot: { s: n3('bow_attack', 2), v: 0.55 },
  block: { s: [...n3('sword_blocked', 3), ...n3('sword_parry', 3), ...n3('bow_blocked', 3)], v: 0.55 },
  explode: { s: [...n3('rock_meteor_throw', 2), ...n3('rock_meteor_swarm', 2)], v: 0.55, layer: 'explode', max: 3 },
  dash: {},
  cast: {},
  cast_fire: { s: [...n3('fireball', 3), ...n3('firespray', 2)], v: 0.45, syn: 'fire' },
  cast_cold: { s: [...n3('ice_throw', 2), ...n3('ice_freeze', 2), ...n3('ice_barrage', 2)], v: 0.45, syn: 'cold' },
  cast_light: { s: ['thunder_crack'], v: 0.3, r: 1.5, smax: 1, layer: 'light', lv: 1, syn: 'thunder' },
  cast_holy: { syn: 'holy' },
  cast_shadow: { syn: 'shadow' },
  cast_poison: { s: n3('waterspray', 2), v: 0.3, r: 1.25, smax: 2, layer: 'poison', lv: 1, syn: 'acid' },
  cast_arcane: { s: n3('spell_impact', 3), v: 0.5, layer: 'arcane', lv: 0.6, syn: 'arcane_full' },
  note: { max: 8, fixed: true, harp: true }, chord: { max: 2, fixed: true, seq: 'chord', tune: true },
  heal: { max: 3 },
  buff: { s: n3('firebuff', 2), v: 0.35, smax: 1, layer: 'buff', lv: 0.8, max: 3 },
  summon: { s: n3('rock_wall', 2), v: 0.25, smax: 1, layer: 'summon', lv: 1, max: 3 },
  portal: { max: 2 },
  jump: { max: 3 },
  land: { s: n3('dirt_run', 5), v: 0.4, r: 0.75, layer: 'land', lv: 0.6, max: 3 },
  step: { s: [...n3('dirt_walk', 5), ...n3('stone_walk', 5)], v: 0.2, max: 3 },
  step_stone: STEP('stone'), step_dirt: STEP('dirt'), step_water: STEP('water'), step_wood: STEP('wood'),
  hurt: {},
  die: { max: 2 },
  mob_die: {},
  boss_roar: { max: 1 },
  warn: { max: 1, fixed: true },
  coin: {},
  loot: {},
  loot_rare: { max: 2, fixed: true, seq: 'loot_rare', sv: 0.55 },
  potion: { max: 2 },
  levelup: { max: 1, fixed: true, seq: 'levelup', sv: 0.6 },
  quest_accept: { max: 1, fixed: true, seq: 'quest_accept', sv: 0.6 },
  quest_done: { max: 1, fixed: true, seq: 'quest_done', sv: 0.6 },
  ui_click: { fixed: true },
  ui_open: { max: 2, fixed: true },
  ui_close: { max: 2, fixed: true },
  ui_error: { max: 2, fixed: true },
  equip: { s: ['lock_unlock'], v: 0.5, r: 1.15, max: 2 },
  chat: { max: 2, fixed: true },
  shout: { max: 2, fixed: true },
  rope: { s: n3('wood_walk', 5), v: 0.3, r: 1.25, layer: 'rope', lv: 0.5, max: 2 },
  chest: { s: [...n3('chest_open', 2), 'lock_unlock'], v: 0.7, max: 1 },
  bell: { max: 2, fixed: true },
  // extras Velscour has samples for
  door: { s: [...n3('door_open', 2), ...n3('door_close', 2)], v: 0.45, max: 2 },
  gate: { s: ['gate_open', 'gate_close'], v: 0.7, max: 1 },
  thunder: { s: ['thunder_crack'], v: 0.6, max: 1 },
};
for (const k of ['bone', 'flesh', 'stone', 'spirit', 'metal', 'chitin', 'beast', 'slime']) DEFS['mob_die_' + k] = { rv: 0.3 };
for (const k in DEFS) { const d = DEFS[k]; if (!d.syn && !d.harp && !(d.seq && !FOLEY[k])) d.syn = d.layer && !d.s ? d.layer : (FOLEY[k] ? k : d.layer); }
const DRY = 0.03, WET = 0.22;
for (const k of ['ui_click', 'ui_open', 'ui_close', 'ui_error', 'equip', 'chat', 'coin', 'loot', 'potion', 'quest_accept', 'quest_done', 'loot_rare', 'step', 'step_stone', 'step_dirt', 'step_water', 'step_wood', 'jump', 'rope']) DEFS[k].rv = DEFS[k].rv ?? (k.startsWith('ui') || k === 'chat' || k === 'equip' ? DRY : 0.1);
for (const k of ['bell', 'levelup', 'die', 'boss_roar', 'thunder', 'cast_holy', 'cast_shadow', 'summon', 'portal', 'explode', 'warn', 'shout', 'heal', 'note', 'chord', 'gate']) DEFS[k].rv = DEFS[k].rv ?? 0.45;

// ------------------------------------------------------------------ samples: fetched and decoded on first use
function loadSample(slug) {
  if (slug in buffers) return null;
  if (loading[slug]) return loading[slug];
  if (manifest && !manifest.sfx.includes(slug)) { buffers[slug] = null; return null; }
  return (loading[slug] = fetch(asset(`${AUDIO}sfx/${slug}.mp3`))
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((data) => new Promise((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); }))
    .then((buf) => { buffers[slug] = buf; })
    .catch(() => { buffers[slug] = null; })   // that sound stays procedural
    .then(() => { delete loading[slug]; }));
}

// ------------------------------------------------------------------ one-shots
function endVoice(v) {
  const i = live.indexOf(v);
  if (i >= 0) live.splice(i, 1);
  try { v.g.disconnect(); if (v.pan) v.pan.disconnect(); if (v.send) v.send.disconnect(); } catch (e) { /* gone */ }
}
function steal(v) {   // fade the voice out in 30 ms and unplug it
  const i = live.indexOf(v);
  if (i >= 0) live.splice(i, 1);
  try {
    const t = ac.currentTime;
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + 0.03);
  } catch (e) { /* ignore */ }
  setTimeout(() => { try { v.g.disconnect(); if (v.pan) v.pan.disconnect(); if (v.send) v.send.disconnect(); } catch (e) { /* gone */ } }, 80);
}

function sfx(name, opts) {
  try {
    if (name === 'step') name = 'step_' + ground;
    if (hushed || !ac || !Object.prototype.hasOwnProperty.call(DEFS, name)) return;
    const d = DEFS[name];
    if (d.s) for (const k of d.s) loadSample(k);           // first call: start decoding (the synth voice covers it)
    if (ac.state !== 'running' || vols.sfx <= 0 || vols.master <= 0) return;
    const now = ac.currentTime;
    if (now - (last[name] ?? -1) < MIN_GAP) return;
    const o = opts || {};
    const vol = Math.min(2, Math.max(0, o.vol ?? 1)), rate = Math.min(4, Math.max(0.25, o.rate ?? 1)), pan = Math.min(1, Math.max(-1, o.pan ?? 0));
    if (!(vol > 0)) return;
    // voice caps: this name's own, then the global one (oldest voice gives way)
    let mine = 0, oldest = null;
    for (let i = live.length - 1; i >= 0; i--) {
      const v = live[i];
      if (v.end <= now) { endVoice(v); continue; }
      if (v.name === name) { mine++; oldest = v; }
    }
    if (mine >= (d.max || NAME_VOICES)) { if (!oldest) return; steal(oldest); }
    while (live.length >= MAX_VOICES) steal(live[0]);
    last[name] = now;

    const p = rate * (d.fixed ? 1 : 0.92 + Math.random() * 0.16);
    const g = ac.createGain(); g.gain.value = vol;
    let pn = null;
    if (pan && ac.createStereoPanner) { pn = ac.createStereoPanner(); pn.pan.value = pan; g.connect(pn); pn.connect(sfxBus); } else g.connect(sfxBus);
    let send = null;
    const share = (d.rv ?? WET) * (room ? 1 : 0);
    if (rev && share > 0) { send = ac.createGain(); send.gain.value = share; g.connect(send); send.connect(rev); }
    const v = { name, g, pan: pn, send, end: now + 0.1, sampleEnd: 0 };
    const prevOut = out, prevEnd = vEnd;
    out = g; vEnd = now;
    try {
      let played = false;
      const ready = d.s ? d.s.filter((k) => buffers[k]) : null;
      if (ready && ready.length) {
        let busy = 0;
        if (d.smax) for (const w of live) if (w.name === name && w.sampleEnd > now) busy++;
        if (!d.smax || busy < d.smax) {
          const buf = buffers[ready[Math.floor(Math.random() * ready.length)]];
          const sp = p * (d.r || 1);
          const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = sp;
          const sg = ac.createGain(); sg.gain.value = d.v ?? 0.5;
          src.connect(sg); sg.connect(g); src.start(now);
          v.sampleEnd = now + buf.duration / sp;
          vEnd = Math.max(vEnd, v.sampleEnd + 0.05);
          played = true;
        }
        if (d.layer && FOLEY[d.layer]) {
          const lg = ac.createGain(); lg.gain.value = d.lv ?? 0.6; lg.connect(g); out = lg;
          syn(d.layer, now, p);
          out = g; played = true;
        }
      }
      if (d.harp) { harp(67 + 12 * Math.log2(rate), now, o.touch, 0.5); played = true; }
      if (d.seq) {
        const up = d.tune ? Math.round(12 * Math.log2(rate)) : 0;
        for (const [at, m, touch, lv] of SEQ[d.seq]) harp(m + up, now + at, touch, lv * (d.sv ?? 0.5));
        if (FOLEY[name] && !d.tune) syn(name, now, 1);      // the bell or the glitter under the figure
        played = true;
      }
      if (!played && d.syn) syn(d.syn, now, p);
      v.end = vEnd + 0.05;
    } finally { out = prevOut; vEnd = prevEnd; }
    live.push(v);
    // unplug the voice once it is over: left wired in, a long session piles up finished nodes
    setTimeout(() => endVoice(v), Math.max(50, (v.end - now) * 1000 + 150));
  } catch (e) { /* audio errors are never fatal */ }
}

// ------------------------------------------------------------------ streamed tracks
let silentUrl = null;
function silence() {   // a 0.05 s silent WAV, used to unlock the media elements inside the first gesture
  if (silentUrl) return silentUrl;
  const n = 2205, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return (silentUrl = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
}

/** One <audio> element -> gain -> bus. fade() ramps the gain; the element itself always plays at full volume.
 *  A music deck plays a track once (`ended` when it is done or could not load) or loops; park() pauses it where it is. */
class Deck {
  constructor(bus) {
    this.el = new Audio(); this.el.preload = 'auto'; this.el.setAttribute('playsinline', '');
    this.g = ac.createGain(); this.g.gain.value = 0; this.g.connect(bus);
    try { ac.createMediaElementSource(this.el).connect(this.g); } catch (e) { this.direct = true; }
    this.name = null; this.gen = 0; this.url = null; this.ended = false; this.parked = false; this.vol = 0; this.stopAt = 0;
    this.el.addEventListener('ended', () => { if (this.name) this.ended = true; });
    this.el.addEventListener('error', () => { if (this.name && this.url) this.ended = true; });   // a missing file: done at once
  }
  unlock() {
    if (this.name) return;
    try { this.el.src = silence(); this.url = null; const p = this.el.play(); if (p) p.then(() => { if (!this.name) this.el.pause(); }).catch(() => {}); } catch (e) { /* ignore */ }
  }
  retry() {
    if (!this.name || this.parked || this.ended || !this.el.paused) return;
    try { const p = this.el.play(); if (p) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
  load(name, url, at = 0, loop = true) {
    this.gen++; this.name = name; this.ended = false; this.parked = false;
    try {
      this.el.loop = loop;
      if (this.url !== url) { this.el.src = url; this.url = url; }
      try { this.el.currentTime = at; } catch (e) { /* not seekable yet */ }
      const p = this.el.play(); if (p) p.catch(() => {});
    } catch (e) { /* ignore */ }
    const t = ac.currentTime;
    this.g.gain.cancelScheduledValues(t); this.g.gain.setValueAtTime(0, t);
  }
  fade(v, sec) {
    const g = this.g.gain, t = ac.currentTime;
    try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + Math.max(0.02, sec)); } catch (e) { g.value = v; }
    if (this.direct) this.el.volume = Math.min(1, v);
  }
  stop(sec) {
    const gen = ++this.gen; this.fade(0, sec); this.parked = false; this.stopAt = ac.currentTime;
    setTimeout(() => { if (this.gen === gen) { try { this.el.pause(); } catch (e) { /* ignore */ } this.name = null; this.ended = false; } }, sec * 1000 + 60);
  }
  /** Fade out and pause, keeping the place in the track (under a fight). */
  park(sec) {
    const gen = ++this.gen; this.fade(0, sec); this.parked = true;
    setTimeout(() => { if (this.gen === gen) try { this.el.pause(); } catch (e) { /* ignore */ } }, sec * 1000 + 60);
  }
  resume(sec) {
    this.gen++; this.parked = false;
    try { const p = this.el.play(); if (p) p.catch(() => {}); } catch (e) { /* ignore */ }
    this.fade(this.vol, sec);
  }
}

function crossfade(kind, id, url, vol, sec, at) {
  const c = cur[kind];
  if (c && c.id === id) return;
  if (c) c.deck.stop(sec);
  cur[kind] = null;
  if (id == null) return;
  const deck = decks[kind].find((d) => !c || d !== c.deck) || decks[kind][0];
  deck.load(id, url, at);
  deck.fade(vol, sec);
  cur[kind] = { id, deck };
}

// ------------------------------------------------------------------ music: sets, fights, stingers (after bm's src/music.js)
const ms = {
  set: null,              // the SETS key playing (or a single track id, looped)
  area: null,             // the deck with the place's track
  fight: null,            // the deck with a fight's
  inFight: false, hotT: 0, coolT: 0, gapUntil: 0, lastT: 0,
  queue: {}, last: {},    // each set's tracks still to come (shuffled), and its last one
  duckK: 1, pausedK: 1, duckT: 0, stingAt: -99,
  threat: 0, hp: null, hurtAt: -99, paused: false,
};
const ambLevel = () => AMB_LEVEL * (ms.set ? AMB_DUCK : 1);
const has = (id) => (manifest ? id in manifest.music : KNOWN_MUSIC.includes(id));
const listOf = (set) => (SETS[set] || COMBAT_SETS[set] || [set]).filter(has);
const COMBAT_SETS = { combat: COMBAT };
const loud = () => vols.music * vols.master > 0.01;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The next of a set's tracks: all of them in turn, shuffled, never the same twice running. */
function pick(set) {
  const list = listOf(set); if (!list.length) return null;
  let q = ms.queue[set] = (ms.queue[set] || []).filter((t) => list.includes(t));
  if (!q.length) { q = ms.queue[set] = shuffle([...list]); if (q.length > 1 && q[0] === ms.last[set]) q.push(q.shift()); }
  return (ms.last[set] = q.shift());
}
/** A deck that is free (the one stopped longest ago if all are fading). */
function freeDeck() {
  const ds = decks.music;
  return ds.find((d) => !d.name) || ds.filter((d) => d !== ms.area && d !== ms.fight).sort((a, b) => a.stopAt - b.stopAt)[0] || ds[0];
}
function begin(name, vol, sec, loop) {
  if (!name) return null;
  const d = freeDeck(); d.load(name, asset(`${AUDIO}music/${name}.mp3`), 0, loop); d.vol = vol; d.fade(vol, sec);
  return d;
}
function songGain(sec) {
  try { const g = musicBus.song.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(ms.duckK * ms.pausedK, t, sec / 3); } catch (e) { /* ignore */ }
}

function music(id) {
  try {
    if (id != null && Object.prototype.hasOwnProperty.call(MUSIC_FOR, id)) id = MUSIC_FOR[id];
    if (id === undefined) id = null;
    if (!ac) { pending.music = id; return; }
    if (id != null && !listOf(id).length) return;   // unknown: keep what plays
    if (id === ms.set) return;                       // the same set goes on across maps
    const had = !!ms.set;
    ms.set = id;
    if (ms.area) { ms.area.stop(ms.inFight ? 0.5 : 2.5); ms.area = null; }
    if (ms.inFight && (id == null || id === 'title' || id === 'town')) endFight();
    ms.gapUntil = ac.currentTime + (had ? 2 : 0);
    if (cur.amb && had !== !!ms.set) cur.amb.deck.fade(ambLevel(), 3);   // duck under songs, swell without
    tick();
  } catch (e) { /* never fatal */ }
}

/** Each frame from the game: { threat: foes at the hero, hp: the hero's life, paused }; null off the field (title, loading). */
function combat(o) {
  ms.threat = (o && o.threat) || 0; ms.paused = !!(o && o.paused);
  if (o && o.hp != null) { if (ms.hp != null && o.hp < ms.hp - 0.01) ms.hurtAt = ac ? ac.currentTime : 0; ms.hp = o.hp; } else ms.hp = null;
}

function startFight() {
  ms.inFight = true; ms.coolT = 0;
  if (ms.area) ms.area.park(1.2);   // it picks up where it was
  ms.fight = begin(pick('combat'), LEVEL.combat, 0.7, false);
}
function endFight() {
  ms.inFight = false; ms.hotT = 0;
  if (ms.fight) ms.fight.stop(3.5);
  ms.fight = null;
  const a = ms.area;
  if (a && a.parked && !a.ended) setTimeout(() => { if (ms.area === a && !ms.inFight && a.parked) a.resume(3.5); }, 1800);
  else { if (a) a.stop(0.2); ms.area = null; ms.gapUntil = (ac ? ac.currentTime : 0) + 4; }
}

/** Four times a second: the fight comes and goes, a finished track is followed (after a quiet) by the next. */
function tick() {
  if (!ac) return;
  try {
    const n = ac.currentTime, dt = Math.min(1, Math.max(0, n - ms.lastT)); ms.lastT = n;
    const pk = ms.paused ? 0.45 : 1;
    if (pk !== ms.pausedK) { ms.pausedK = pk; songGain(0.75); }
    const fightable = ms.set && ms.set !== 'title' && ms.set !== 'town';
    // a fight: two or more at the hero, near, for a moment (or one, and the hero was struck); over once none has been for a while
    const hot = ms.threat >= 2 || (ms.threat >= 1 && n - ms.hurtAt < 4);
    ms.hotT = hot ? ms.hotT + dt : 0;
    ms.coolT = ms.threat > 0 ? 0 : ms.coolT + dt;
    if (!ms.inFight && fightable && ms.hotT > 0.8 && !ms.paused && loud()) startFight();
    else if (ms.inFight && (ms.coolT > 7 || !fightable)) endFight();
    if (ms.inFight) {
      if (!ms.fight || ms.fight.ended) { if (ms.fight) ms.fight.stop(0.1); ms.fight = begin(pick('combat'), LEVEL.combat, 0.3, false); }
      return;
    }
    if (ms.area && ms.area.ended) { ms.area.stop(0.1); ms.area = null; ms.gapUntil = n + R(GAP[0], GAP[1]); }
    if (!ms.area && ms.set && n >= ms.gapUntil && loud()) {
      const one = listOf(ms.set).length === 1, name = pick(ms.set);
      ms.area = begin(name, (TRACK_VOL[name] ?? 1) * LEVEL.track, one ? 2 : 3, one);
    }
  } catch (e) { /* never fatal */ }
}

/** A stinger over the music, which drops under it: found, fell, triumph or bells. */
function sting(kind) {
  try {
    const f = STINGERS[kind];
    if (!f || !ac || !loud() || !has(f) || hushed) return;
    const n = ac.currentTime;
    if (n - ms.stingAt < 8 && kind !== 'fell') return;
    ms.stingAt = n;
    const d = decks.sting[0]; d.load(f, asset(`${AUDIO}music/${f}.mp3`), 0, false); d.fade(LEVEL.stinger, 0.05);
    ms.duckK = 0.35; songGain(0.6);
    clearTimeout(ms.duckT);
    ms.duckT = setTimeout(() => { ms.duckK = 1; songGain(3.6); d.stop(0.5); }, (STINGER_S[kind] || 8) * 1000);
  } catch (e) { /* never fatal */ }
}

function ambience(id) {
  try {
    if (id != null && Object.prototype.hasOwnProperty.call(AMB_FOR, id)) id = AMB_FOR[id];
    if (id === undefined) id = null;
    if (!ac) { pending.amb = id; return; }
    if (id != null && !(manifest ? id in manifest.amb : KNOWN_AMB.includes(id))) return;
    const dur = (manifest && manifest.amb[id]) || (id === 'torch_loop' ? 10 : 60);
    crossfade('amb', id, id == null ? null : asset(`${AUDIO}amb/${id}.mp3`), ambLevel(), 3, Math.random() * Math.max(0, dur - 10));
  } catch (e) { /* never fatal */ }
}

function list() {
  return {
    music: manifest ? Object.keys(manifest.music) : [...KNOWN_MUSIC],
    amb: manifest ? Object.keys(manifest.amb) : [...KNOWN_AMB],
    sfx: Object.keys(DEFS),
  };
}

// a replay of time spent in the background runs many times faster than real time: its blows stay silent
let hushed = false;
function hush(on) { hushed = !!on; }

export const audio = { init, setVolume, music, combat, sting, ambience, sfx, scene, list, hush };

/** For tests and tooling: what is loaded and playing, and which files the tables above reference. */
export function audioDebug() {
  const sfxFiles = [...new Set(Object.values(DEFS).flatMap((d) => d.s || []))].sort();
  return {
    state: ac ? ac.state : 'none',
    decoded: Object.keys(buffers).filter((k) => buffers[k]).sort(),
    failed: Object.keys(buffers).filter((k) => buffers[k] === null),
    loading: Object.keys(loading).length,
    voices: live.length, room, ground, made: Object.keys(made).length,
    music: { set: ms.set, fight: ms.inFight, threat: ms.threat,
      track: ms.area && { id: ms.area.name, paused: ms.area.el.paused, parked: ms.area.parked, t: ms.area.el.currentTime, gain: ms.area.g.gain.value },
      combat: ms.fight && { id: ms.fight.name, paused: ms.fight.el.paused, t: ms.fight.el.currentTime, gain: ms.fight.g.gain.value } },
    amb: cur.amb && { id: cur.amb.id, paused: cur.amb.deck.el.paused, t: cur.amb.deck.el.currentTime, gain: cur.amb.deck.g.gain.value },
    manifest: !!manifest,
    defs: Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, { samples: d.s || [], layer: d.s ? d.layer || null : null, synth: d.syn || null, seq: d.seq || null }])),
    files: {
      sfx: sfxFiles.map((k) => `sfx/${k}.mp3`),
      music: [...new Set([...Object.values(SETS).flat(), ...COMBAT, ...Object.values(STINGERS)])].sort().map((k) => `music/${k}.mp3`),
      amb: [...new Set(Object.values(AMB_FOR).filter(Boolean))].map((k) => `amb/${k}.mp3`),
    },
  };
}

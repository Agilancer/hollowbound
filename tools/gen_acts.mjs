// Acts II and III (levels 61-100): the Sunscorch, Bellmourn and the Frozen Peaks, the Firmament, City State Phobos and
// Castle Velscour. Writes src/data/world_act.js from the plan below and assets/bestiary.json, so that every creature the
// bestiary holds has a home: each map takes the ten of one bestiary sheet (nine walk it, one is its elite) and a rota of
// lords who hold its court in turn.
//   node tools/gen_acts.mjs          (then: check_content.mjs, check_nav.mjs)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const B = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/bestiary.json'), 'utf8')), ci = Object.fromEntries(B.cols.map((c, i) => [c, i]));
const ROWS = B.rows.map(r => ({ id: r[ci.id], name: r[ci.name], boss: !!(r[ci.flags] & 1), grp: r[ci.grp], sheet: r[ci.sheet], el: r[ci.el] || 'phys' })), BY = new Map(ROWS.map(r => [r.id, r]));
// what the older lands already use (their files are hand-written): the "left" pools are what they left over
const OLD = fs.readFileSync(path.join(ROOT, 'src/data/world.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'src/data/world_far.js'), 'utf8'), usedOld = (id) => OLD.includes('"' + id + '"');
const NOT_FOES = new Set(['familiars', 'minions', 'va', 'breach']);
const taken = new Set();
/** The creatures of a pool key: 'sand/01_dune_hollows' (group/sheet), 'ph_09' / 'vk_07' (Phobos roster ids), 'ss:0' (the nth ten of the
 *  sea of sand), 'hv:seraph,cherub' (heavenly kinds), 'left:set2/warriors' (what the older lands left of a sheet). */
function pool(key, boss) {
  let rs;
  if (/^(ph|vk)_\d\d$/.test(key)) rs = ROWS.filter(r => r.id.startsWith('phx_' + key + '_'));
  else if (key.startsWith('ss:')) { const all = ROWS.filter(r => r.grp === 'sea_of_sand' && !r.boss), n = +key.slice(3); rs = boss ? [] : all.slice(n * 10, n * 10 + 10); }
  else if (key === 'ss:boss') rs = ROWS.filter(r => r.grp === 'sea_of_sand' && r.boss);
  else if (key.startsWith('hv:')) { const ks = key.slice(3).split(','); rs = ROWS.filter(r => r.grp === 'heavenly' && ks.some(k => r.id.startsWith('hv_' + k + '_'))); }
  else if (key.startsWith('left:')) { const [g, s] = key.slice(5).split('/'); rs = ROWS.filter(r => r.grp === g && (!s || r.sheet === s) && !usedOld(r.id) && !/slime/i.test(r.name) && r.sheet !== 'slimes'); }
  else { const [g, s] = key.split('/'); rs = ROWS.filter(r => r.grp === g && r.sheet === s); }
  rs = rs.filter(r => r.boss === !!boss && !NOT_FOES.has(r.grp));
  if (!rs.length && !boss && !key.startsWith('left:')) throw new Error('empty pool ' + key);
  return rs.map(r => r.id);
}
const nm = (id) => { const r = BY.get(id); if (!r) throw new Error('no such creature ' + id); return r.name; };
const bossRef = (id) => { taken.add(id); return { id, name: nm(id) }; };

// ───────────────────────────────────────────── the plan ─────────────────────────────────────────────
// area: [id, name, theme, lo, hi, music, under?]; maps: [id, street name, [pools], shape, w, tiers, { theme, kits, plan, npcs, links, hidden }]
// links: extra portals [at, to, label, style]; the chain along an area (left / right) is made for you.
const PLANS = {          // layout recipes by the kind of place (layout.js PIECES); every map keeps one clean court for its lord
  open: [['lanes', 'ravine', 'court', 'knoll', 'lanes'], ['knoll', 'overpass', 'court', 'lanes', 'ravine'], ['lanes', 'knoll', 'court', 'overpass', 'lanes'], ['ravine', 'lanes', 'court', 'ruin', 'knoll'], ['overpass', 'lanes', 'court', 'lanes', 'ruin']],
  built: [['battlement', 'overpass', 'court', 'ruin', 'lanes'], ['lanes', 'ruin', 'court', 'overpass', 'battlement'], ['gallery', 'overpass', 'court', 'colonnade', 'lanes'], ['mausoleum', 'lanes', 'court', 'overpass', 'ruin'], ['battlement', 'lanes', 'court', 'ravine', 'ruin']],
  inside: [['gallery', 'dais', 'court', 'colonnade', 'shaft'], ['colonnade', 'shaft', 'court', 'gallery', 'dais'], ['hallStack', 'channel', 'court', 'gallery'], ['stairDown', 'gallery', 'court', 'colonnade', 'stairUp'], ['gallery', 'colonnade', 'court', 'hallStack']],
  cave: [['shelf', 'ravine', 'court', 'shelf', 'cliffUp'], ['shelf', 'chasm', 'court', 'shelf', 'ravine'], ['cliffDown', 'shelf', 'court', 'ravine', 'shelf']],
  water: [['channel', 'gallery', 'court', 'overpass', 'channel'], ['lanes', 'overpass', 'court', 'channel', 'lanes'], ['causeway', 'lanes', 'court', 'overpass', 'causeway']],
};
const KIND = { oasis: 'water', caravan: 'open', dunes: 'open', saltglass: 'open', rederg: 'open', necropolis: 'built', pyramid: 'inside', starvault: 'inside', peaks: 'open', glacier: 'cave', sill: 'built',
  skydock: 'built', firmament: 'built', ph_barbican: 'built', ph_cinder: 'built', ph_rookeries: 'built', ph_market: 'built', ph_wharf: 'water', ph_bones: 'built', ph_rise: 'built', ph_foundry: 'inside', ph_undercroft: 'inside',
  velgate: 'built', velhall: 'inside', velchapel: 'inside', veldungeon: 'inside', tempest: 'built', aqueduct: 'inside', crystal: 'cave', hoard: 'inside' };

const ACTS = [
  // ═══════════════════════════════════ ACT II: THE SUNSCORCH (61-76) ═══════════════════════════════════
  { area: ['sunscorch', 'Sunscorch Oasis', 'sunscorch', 61, 61, 'town'], town: true, maps: [
    ['ss_square', 'The Spring Court', null, 'town', 5600, 1, { npcs: [['hakim', 0.16], ['zeyra', 0.26], ['old_sabah', 0.36], ['tarik', 0.5], ['nuri', 0.62], ['madam_qessa', 0.74], ['ostler_bek', 0.86]],
      links: [[0.44, 'saltwind_2', 'The Sunscorch Packet', 'door'], [0.92, 'bm_square', 'The North Caravan', 'gate']] }],
    ['ss_bazaar', 'The Night Bazaar', null, 'town', 4800, 1, { npcs: [['dalia', 0.2], ['brother_anum', 0.34], ['kesh_the_dry', 0.5], ['little_ife', 0.66], ['sefu', 0.8]] }],
  ] },
  { area: ['oasis', 'The Oasis Fringe', 'oasis', 61, 62, 'march'], wander: ['sand/18_oasis_and_cisterns'], maps: [
    ['oasis_1', 'The Oasis Fringe', ['sand/03_oasis_fringe'], 'field', 6400, 2],
    ['oasis_2', 'The Oasis Outskirts', ['sand2/15_oasis_outskirts'], 'field', 6600, 2, { npcs: [['well_warden', 0.5]] }],
    ['oasis_3', 'The Dry River', ['sand/09_dry_river_and_oasis'], 'tiers', 6400, 3],
    ['oasis_4', 'The Mirror Oases', ['sand2/22_mirror_oases'], 'tiers', 6400, 3, { npcs: [['mesheri_keeper', 0.57]] }],
  ], dungeon: ['bitterspring', 'The Bitter Spring', 'dungeon', 'oasis_4', 'mesheri_keeper', 'bsp', ['The Reed Stair', 'The Drowned Garden', 'The Cistern of Nine Steps', 'The Bitter Spring'],
    ['sk_queen_mesheri_of_the_bitter_spring', ['sand/18_oasis_and_cisterns', 1], ['sand/18_oasis_and_cisterns', 2]]] },
  { area: ['caravan', 'The Caravan Roads', 'caravan', 62, 64, 'wilds'], wander: ['sand/19_cliff_and_caravan_roads', 'sand2/29_nomad_and_knight_strongholds'], maps: [
    ['caravan_1', 'The Caravan Tracks', ['sand/04_caravan_tracks'], 'field', 6600, 2, { npcs: [['caravan_master', 0.14]] }],
    ['caravan_2', 'The Open Caravan Roads', ['sand2/14_open_caravan_roads'], 'field', 6800, 2],
    ['caravan_3', 'The Jackal Wells', ['ss:0'], 'field', 6600, 2, { links: [[0.5, 'saltglass_1', 'The Salt Road', 'gate']] }],
    ['caravan_4', 'The Caravan Grave Roads', ['sand/10_caravan_grave_roads'], 'tiers', 6400, 3],
    ['caravan_5', 'The Dune Grave Roads', ['sand2/06_dune_grave_roads'], 'tiers', 6400, 3],
    ['caravan_6', 'The Cinder Caravans', ['sand2/21_cinder_caravans'], 'field', 6600, 2, { npcs: [['toll_widow', 0.57]] }],
  ], dungeon: ['brasstoll', 'The Brass Toll', 'dungeon', 'caravan_6', 'toll_widow', 'btl', ['The Weighing Yard', 'The Chain Road', 'The Counting House', 'The Brass Toll'],
    ['sk_orvek_the_brass_toll_king', ['sand/19_cliff_and_caravan_roads', 1], ['sand2/29_nomad_and_knight_strongholds', 0]]] },
  { area: ['saltglass', 'The Salt and Glass', 'saltglass', 64, 66, 'heights'], wander: ['sand2/28_undead_and_corpse_courts', 'left:set2/colossi'], maps: [
    ['saltglass_1', 'The Salt Flats', ['sand/02_salt_flats'], 'field', 6600, 2, { linkBack: ['caravan_3', 'The Caravan Roads'] }],
    ['saltglass_2', 'The White Gypsum Sea', ['sand2/08_white_gypsum_sea'], 'field', 6800, 2],
    ['saltglass_3', 'The Salt and Glass Expanse', ['sand/08_salt_and_glass_expanse'], 'tiers', 6400, 3],
    ['saltglass_4', 'The Glasspilgrims\' Way', ['ss:5'], 'field', 6600, 2],
    ['saltglass_5', 'Salt and Ruin', ['sand2/25_salt_and_ruin'], 'tiers', 6400, 3],
    ['saltglass_6', 'The Mirage and the Salt Storm', ['sand/15_mirage_and_salt_storms'], 'field', 6800, 2, { npcs: [['glass_reader', 0.57]] }],
  ], dungeon: ['brinecourt', 'The Brine Court', 'dungeon', 'saltglass_6', 'glass_reader', 'brc', ['The Salt Stair', 'The Hall of Standing Dead', 'The Gypsum Choir', 'The Brine Court'],
    ['sk_vasek_the_brine_fed_giant', ['sand2/28_undead_and_corpse_courts', 1], ['sand2/28_undead_and_corpse_courts', 2]]] },
  { area: ['dunes', 'The Shifting Dunes', 'dunes', 64, 67, 'wilds'], wander: ['sand/17_deep_deserts', 'ss:boss', 'left:set2/titans'], after: 'caravan', maps: [
    ['dunes_1', 'The Dune Hollows', ['sand/01_dune_hollows'], 'field', 6600, 2],
    ['dunes_2', 'The Viper Slipfaces', ['ss:1'], 'field', 6600, 2],
    ['dunes_3', 'The Shifting Dunes', ['sand/07_shifting_dunes'], 'tiers', 6400, 3, { links: [[0.5, 'necropolis_1', 'The Road of Kings', 'gate']] }],
    ['dunes_4', 'The Golden Expanse', ['sand2/10_golden_expanse'], 'field', 6800, 2],
    ['dunes_5', 'The Copper Dunes', ['sand2/11_copper_dunes'], 'tiers', 6400, 3],
    ['dunes_6', 'The Wormsign', ['ss:3'], 'field', 6800, 2, { npcs: [['wyrm_caller', 0.57]] }],
  ], dungeon: ['wyrmcrown', 'The Crown of the Dune Wyrm', 'dungeon', 'dunes_6', 'wyrm_caller', 'wyc', ['The Slipface', 'The Hollow Under the Dune', 'The Shed Skin', 'The Crown of the Dune Wyrm'],
    ['ss_boss_crown_of_the_dune_wyrm', 'sk_rhazek_the_driftbreaker', ['sand/17_deep_deserts', 1]]] },
  { area: ['rederg', 'The Red Erg', 'rederg', 67, 70, 'march'], wander: ['sand2/30_furnace_and_thunder', 'left:set2/dragons'], maps: [
    ['rederg_1', 'The Basalt Ravines', ['sand/06_basalt_ravines'], 'tiers', 6400, 3],
    ['rederg_2', 'The Red Erg Trenches', ['sand2/09_red_erg_trenches'], 'field', 6600, 2],
    ['rederg_3', 'The Red Erg', ['sand2/16_red_erg'], 'field', 6800, 2],
    ['rederg_4', 'The Scorpion Flats', ['ss:2'], 'field', 6600, 2],
    ['rederg_5', 'The Storm Sands', ['sand2/17_storm_sands'], 'tiers', 6400, 3, { npcs: [['kiln_hermit', 0.57]] }],
    ['rederg_6', 'The Eye of the Storm', ['sand2/23_storm_sands'], 'tiers', 6400, 4],
    ['rederg_7', 'The Cliff Citadels', ['sand2/18_cliff_citadels'], 'tiers', 6400, 4, { end: true }],
  ], dungeon: ['stormkiln', 'The Storm Kiln', 'dungeon', 'rederg_5', 'kiln_hermit', 'skn', ['The Fulgurite Stair', 'The Thunder Flues', 'The Glass Hearth', 'The Storm Kiln'],
    ['sk_azhrum_the_storm_kiln', ['sand2/30_furnace_and_thunder', 1], ['sand2/30_furnace_and_thunder', 2]]] },
  { area: ['necropolis', 'The Necropolis of Kings', 'necropolis', 70, 73, 'graveyard'], wander: ['sand2/26_living_pharaoh_courts', 'left:set1', 'left:set2/undead'], after: 'dunes', maps: [
    ['necropolis_1', 'The Macellum Ruin', ['sand2/07_macellum_ruin'], 'field', 6600, 2, { linkBack: ['dunes_3', 'The Shifting Dunes'] }],
    ['necropolis_2', 'The Temple Roads', ['sand2/19_temple_roads'], 'field', 6800, 2],
    ['necropolis_3', 'The Tomb-Robbers\' Camp', ['ss:4'], 'field', 6600, 2, { npcs: [['tomb_clerk', 0.3]] }],
    ['necropolis_4', 'The Moonlit Barrens', ['sand2/12_moonlit_barrens'], 'tiers', 6400, 3],
    ['necropolis_5', 'The Sunken Monuments', ['sand/14_sunken_monuments'], 'tiers', 6600, 3],
    ['necropolis_6', 'The Pyramid Burial Courts', ['sand2/13_pyramid_burial_courts'], 'field', 6800, 2, { npcs: [['court_scribe', 0.57]], links: [[0.4, 'pyramid_1', 'The Great Pyramid', 'down']] }],
    ['necropolis_7', 'The Obsidian Guard', ['sand2/20_obsidian_guard'], 'tiers', 6400, 4],
  ], dungeon: ['livingkings', 'The Court of Living Kings', 'dungeon', 'necropolis_6', 'court_scribe', 'lkc', ['The Avenue of Rams', 'The Hall of Twin Glaives', 'The Horned Gate', 'The Court of Living Kings'],
    ['sk_empress_zhahet_of_the_twin_glaives', ['sand2/26_living_pharaoh_courts', 1], ['sand2/26_living_pharaoh_courts', 9]]] },
  { area: ['pyramid', 'The Great Pyramid', 'pyramid', 73, 75, 'catacombs', 'necropolis'], wander: ['sand/16_pyramid_keepers', 'sand2/27_mummified_pharaoh_vaults'], maps: [
    ['pyramid_1', 'The Pyramid Antechamber', ['sand/05_pyramid_antechamber'], 'cavern', 6200, 2, { linkBack: ['necropolis_6', 'The Burial Courts', 'up'] }],
    ['pyramid_2', 'The Linen Court', ['sand2/01_linen_court'], 'cavern', 6400, 3],
    ['pyramid_3', 'The Funerary Workshops', ['sand2/02_funerary_workshops'], 'tiers', 6200, 3],
    ['pyramid_4', 'The Canopic Galleries', ['sand2/03_canopic_galleries'], 'cavern', 6400, 3, { npcs: [['embalmer_apprentice', 0.5]] }],
    ['pyramid_5', 'The Moon Pyramid', ['sand2/04_moon_pyramid'], 'tiers', 6200, 4],
    ['pyramid_6', 'The Ossuary Pyramid', ['sand2/05_ossuary_pyramid'], 'cavern', 6400, 3, { links: [[0.42, 'starvault_1', 'The Buried Stair', 'down']] }],
    ['pyramid_7', 'The Pyramid Vaults', ['sand/11_pyramid_vaults'], 'tiers', 6200, 4, { npcs: [['last_embalmer', 0.57]] }],
  ], dungeon: ['maskbeneath', 'The Mask Beneath the Pyramid', 'raid', 'pyramid_7', 'last_embalmer', 'msk', ['The Hall of Weighing', 'The Sealed Queen\'s Stair', 'The Mask Beneath the Pyramid'],
    ['sk_the_mask_beneath_the_pyramid', 'sk_scales_of_the_last_embalmer', 'sk_the_sealed_queen_of_veils']] },
  { area: ['starvault', 'The Star Vaults', 'starvault', 75, 76, 'breach', 'pyramid'], wander: ['sand/20_astral_desert_and_glass', 'sand2/31_mirage_and_astral_courts'], maps: [
    ['starvault_1', 'The Buried Astronomy Halls', ['sand/12_buried_astronomy_halls'], 'cavern', 6400, 3, { linkBack: ['pyramid_6', 'The Ossuary Pyramid', 'up'] }],
    ['starvault_2', 'The Star Vaults', ['sand2/24_star_vaults'], 'tiers', 6200, 4],
    ['starvault_3', 'The Dune Below', ['sand/13_dune_below'], 'cavern', 6600, 3, { npcs: [['star_reader', 0.57]] }],
  ], dungeon: ['lastmirage', 'The Last Mirage', 'raid', 'starvault_3', 'star_reader', 'lmg', ['The Orrery, Inverted', 'The Dry Eclipse', 'World\'s End'],
    ['sk_the_last_mirage_at_world_s_end', 'sk_the_shattered_orrery_prince', 'sk_born_under_a_dry_eclipse']] },

  // ═══════════════════════════════════ ACT III: BELLMOURN, PHOBOS, CASTLE VELSCOUR (77-100) ═══════════════════════════════════
  { area: ['bellmourn', 'Bellmourn', 'bellmourn', 77, 77, 'town'], town: true, maps: [
    ['bm_gate', 'The South Gate', null, 'town', 4600, 1, { npcs: [['gate_serjeant', 0.2], ['carter_holm', 0.4], ['sister_brae', 0.6], ['pedlar_wick', 0.8]],
      links: [['left', 'hoarfrost_2', 'The Hoarfrost Road', 'gate']], chain: ['bm_square'] }],
    ['bm_square', 'Founders\' Row', null, 'town', 5800, 1, { npcs: [['bell_warden', 0.14], ['ironfounder_hale', 0.24], ['armourer_tove', 0.34], ['apothecary_mag', 0.46], ['jeweller_corin', 0.58], ['innkeeper_ysolde', 0.68], ['benn_thorn', 0.78], ['storeman_gry', 0.88]],
      links: [[0.52, 'ss_square', 'The South Caravan', 'door']], chain: ['bm_gate', 'bm_yard'] }],
    ['bm_yard', 'The Bell Yard', null, 'town', 5000, 1, { npcs: [['aveline_holt', 0.2], ['isel_dunn', 0.36], ['old_ringer', 0.52], ['fenella_crust', 0.68], ['wynn_hallard', 0.82]],
      links: [['right', 'peaks_1', 'The East Gate', 'gate']], chain: ['bm_square'] }],
  ] },
  { area: ['peaks', 'The Frozen Peaks', 'peaks', 77, 80, 'heights'], wander: ['left:set2/warriors', 'left:set2/kobolds', 'left:set2/birdfolk', 'left:set2/fiends', 'left:set2/goblins'], maps: [
    ['peaks_1', 'Widow\'s Notch', ['left:set2/warriors'], 'field', 6800, 2, { linkBack: ['bm_yard', 'Bellmourn', 'gate'], links: [['top', 'skydock_1', 'The Sky Stair']], npcs: [['notch_guide', 0.14]] }],
    ['peaks_2', 'The Chasm', ['left:set2/dragons', 'left:set2/kobolds', 'left:set2/goblins', 'left:set2/undead'], 'cavern', 6600, 3, { theme: 'glacier', plan: ['shelf', 'ravine', 'court', 'ravine', 'shelf'], npcs: [['hoard_teller', 0.57]] }],
    ['peaks_3', 'The Broken Span', ['left:set2/mages'], 'tiers', 6600, 3, { theme: 'glacier', plan: ['ravine', 'shelf', 'court', 'ravine', 'cliffUp'], npcs: [['crystal_delver', 0.4]], links: [['right', 'sill_1', 'The Sill', 'gate']] }],
  ], dungeons: [
    ['dragonhoard', 'The Dragon Hoard', 'dungeon', 'peaks_2', 'hoard_teller', 'dgh', ['The Coin Slope', 'The Gilded Nave', 'The Counting Dragon\'s Hall', 'The Dragon Hoard'],
      ['golden_sunscale', 'obsidian_horn_dragon', 'amethyst_crown_dragon'], { theme: 'hoard' }],
    ['crystaldeep', 'The Crystal Deep', 'dungeon', 'peaks_3', 'crystal_delver', 'cry', ['The Blue Stair', 'The Pressure Galleries', 'The Singing Lode', 'The Crystal Deep'],
      ['de_the_pressure_confessor', 'de_mother_of_closed_doors', 'de_the_unswallowed'], { theme: 'crystal' }],
  ] },
  { area: ['skydock', 'The Sky Docks', 'skydock', 79, 80, 'heights'], wander: [], maps: [
    ['skydock_1', 'The Mooring Masts', ['air/crew:0'], 'tiers', 6400, 4, { linkBack: ['peaks_1', 'Widow\'s Notch', 'down'] }],
    ['skydock_2', 'The Cargo Gantries', ['air/crew:1'], 'tiers', 6400, 4, { npcs: [['deserter_mate', 0.57]] }],
    ['skydock_3', 'The Black-Sail Moorings', ['air/crew:2'], 'tiers', 6600, 4, { links: [['right', 'firmament_1', 'The Firmament', 'gate']] }],
  ], dungeon: ['flagship', 'The Black-Sail Flagship', 'dungeon', 'skydock_2', 'deserter_mate', 'flg', ['The Boarding Nets', 'The Gun Deck', 'The Rookery', 'The Admiral\'s Deck'],
    ['ap_admiral_veyl', 'ap_captain_sable_vane', 'ap_the_gallows_king'], { extra: ['air/captains'] }] },
  { area: ['firmament', 'The Firmament', 'firmament', 80, 82, 'breach'], wander: [], maps: [
    ['firmament_1', 'The Pearly Stair', ['hv:warden,templar,herald'], 'tiers', 6400, 4, { linkBack: ['skydock_3', 'The Sky Docks', 'gate'] }],
    ['firmament_2', 'The Choir Terraces', ['hv:cherub,seraph,luminary'], 'tiers', 6400, 4],
    ['firmament_3', 'The Lion Court', ['hv:beast,griffin,oracle'], 'field', 6800, 2],
    ['firmament_4', 'The Wheel Within', ['hv:ophanim,judgement,throne'], 'tiers', 6400, 4, { npcs: [['fallen_cantor', 0.57]] }],
  ], dungeon: ['firstlight', 'The First Light', 'raid', 'firmament_4', 'fallen_cantor', 'fsl', ['The Gate of Pearl', 'The Seat of Judgement', 'The First Light'],
    ['hv_throne_5', 'hv_warden_5', 'hv_judgement_5'], { extra: ['hv:seraph,cherub,ophanim,herald,templar,beast,griffin,luminary,oracle'] }] },
  { area: ['sill', 'The Sill', 'sill', 81, 82, 'march'], wander: ['left:set3/lords', 'left:set3/monsters_1', 'left:set3/monsters_2'], after: 'peaks', maps: [
    ['sill_1', 'The Sill', ['left:set3', 'left:castle'], 'field', 6800, 2, { linkBack: ['peaks_3', 'The Broken Span', 'gate'], npcs: [['wenna_starke', 0.14]] }],
    ['sill_2', 'The Dead Moat', ['left:dungeon_horrors'], 'field', 7000, 2, { links: [['right', 'barbican_1', 'The Drawbridge of Phobos', 'gate']] }],
  ] },
  { area: ['barbican', 'Phobos: The Barbican', 'ph_barbican', 83, 83, 'castle'], wander: ['left:set3/bosses'], maps: [
    ['barbican_1', 'The Killing Ground', ['ph_15'], 'field', 6800, 2, { linkBack: ['sill_2', 'The Dead Moat', 'gate'], npcs: [['hobb_lantry', 0.12]] }],
    ['barbican_2', 'The Winch-House Yard', ['vk_01'], 'tiers', 6400, 3, { npcs: [['last_winchman', 0.57]] }],
  ], dungeon: ['winchhouse', 'The Winch-House', 'dungeon', 'barbican_2', 'last_winchman', 'wch', ['The Murder Holes', 'The Chain Loft', 'The Counterweight Pit', 'The Winch-House'],
    ['phx_ph_13_01_chainmaster_of_the_drawbridge', 'phx_ph_13_02_blackwater_bell', 'phx_ph_13_09_the_barnacled_castellan']] },
  { area: ['cinderq', 'Phobos: The Cinder Quarter', 'ph_cinder', 84, 84, 'wilds'], wander: ['left:set3/arena_1'], maps: [
    ['cinderq_1', 'Ash Lane', ['vk_02'], 'field', 6600, 2],
    ['cinderq_2', 'The Burnt Chandlery', ['left:dungeon_horrors', 'left:set1'], 'tiers', 6400, 3, { links: [[0.5, 'ph_haven', 'The Pennyless', 'door'], ['right', 'rook_1', 'The Rookeries', 'gate']] }],
  ] },
  { area: ['haven', 'Phobos: The Pennyless', 'ph_rookeries', 84, 84, 'town'], town: true, maps: [
    ['ph_haven', 'The Hidden Houses', null, 'town', 4400, 1, { npcs: [['nella_hush', 0.16], ['kel_dace', 0.3], ['odo_varne', 0.44], ['martleboro', 0.58], ['osric_dell', 0.72], ['orrin_vale', 0.86]], links: [['left', 'cinderq_2', 'The Burnt Chandlery', 'door']], chain: [] }],
  ] },
  { area: ['rookeries', 'Phobos: The Rookeries', 'ph_rookeries', 85, 85, 'sewers'], wander: ['left:set3/arena_2'], maps: [
    ['rook_1', 'Crooked Mile', ['ph_11'], 'tiers', 6600, 4, { linkBack: ['cinderq_2', 'The Cinder Quarter', 'gate'] }],
    ['rook_2', 'The Red Tenement Stair', ['left:set2/fiends'], 'tiers', 6400, 4, { npcs: [['ragpicker_jo', 0.57]], links: [['right', 'chain_1', 'Chainmarket', 'gate'], [0.3, 'undercroft_1', 'A Sewer Grate', 'down']] }],
  ], dungeon: ['redtenement', 'The Red Tenement', 'dungeon', 'rook_2', 'ragpicker_jo', 'rdt', ['The Stair With No Landing', 'The Lit Windows', 'The Roofline', 'The Red Tenement'],
    ['phx_ph_14_05_the_red_tenement', 'phx_ph_14_03_the_roofline_crooked_man', 'phx_ph_14_10_the_ragpicker_ascendant']] },
  { area: ['undercroft', 'Phobos: The Undercroft', 'ph_undercroft', 85, 86, 'sewers', 'rookeries'], wander: ['left:depths_edge/bosses', 'left:dungeon_horrors/bosses_fungal_and_occult'], maps: [
    ['undercroft_1', 'The Filter Works', ['left:depths_edge/monsters_1'], 'cavern', 6400, 3, { linkBack: ['rook_2', 'The Rookeries', 'up'], npcs: [['martle_louis', 0.16]] }],
    ['undercroft_2', 'The Hidden Lake', ['left:depths_edge/monsters_2'], 'tiers', 6200, 3, { end: true }],
  ] },
  { area: ['chainmarket', 'Phobos: Chainmarket', 'ph_market', 86, 86, 'castle'], wander: ['left:dungeon_horrors/bosses_gaol_and_barracks'], after: 'rookeries', maps: [
    ['chain_1', 'The Pillory Rows', ['ph_16'], 'field', 6800, 2, { linkBack: ['rook_2', 'The Rookeries', 'gate'], npcs: [['relic_seller', 0.3]], links: [['right', 'wharf_1', 'The Drowned Wharf', 'gate'], [0.62, 'barracks_1', 'The Barracks Ward', 'gate']] }],
  ] },
  { area: ['wharf', 'Phobos: The Drowned Wharf', 'ph_wharf', 86, 87, 'coast'], wander: [], maps: [
    ['wharf_1', 'The Slough', ['ph_10'], 'field', 6800, 2, { linkBack: ['chain_1', 'Chainmarket', 'gate'] }],
    ['wharf_2', 'The Tanners\' Steps', ['vk_04'], 'tiers', 6400, 4, { npcs: [['aldric_ware', 0.57]], links: [['right', 'bones_1', 'The Bone Yards', 'gate']] }],
  ], dungeon: ['corpsequay', 'The Corpse Quay', 'dungeon', 'wharf_2', 'aldric_ware', 'cqy', ['The Sluice Stair', 'The Great Sluice Wheel', 'The Sunk Hulks', 'The Corpse Quay'],
    ['phx_ph_13_06_keelback_leviathan', 'phx_ph_13_03_mother_of_moat_eels', 'phx_ph_13_08_the_silt_admiral'], { extra: ['ph_13'] }] },
  { area: ['boneyards', 'Phobos: The Bone Yards', 'ph_bones', 87, 88, 'graveyard'], wander: ['left:dungeon_horrors/bosses_charnel_and_drowned'], maps: [
    ['bones_1', 'The Grave Rows', ['ph_09'], 'field', 6800, 2, { linkBack: ['wharf_2', 'The Tanners\' Steps', 'gate'] }],
    ['bones_2', 'The North Charnel Yard', ['vk_05'], 'tiers', 6400, 3, { npcs: [['ashwarden_osk', 0.57]], links: [['right', 'mages_1', 'The Mages\' Rise', 'gate']] }],
  ], dungeon: ['charnelyard', 'The Charnel Yard', 'dungeon', 'bones_2', 'ashwarden_osk', 'chy', ['The Lych Stair', 'The Nine Biers', 'The Vacant Niche', 'The Marrow King\'s Yard'],
    ['phx_ph_12_04_mournbraid_marrow_king', 'phx_ph_12_01_vicar_of_the_vacant_niche', 'phx_ph_12_02_casket_bearer_of_nine'], { extra: ['ph_12'] }] },
  { area: ['barracks', 'Phobos: The Barracks Ward', 'ph_barbican', 88, 88, 'castle'], wander: ['left:hulking_knights/bosses_crimson_castle'], after: 'chainmarket', maps: [
    ['barracks_1', 'General Varkoth\'s Parade', ['ph_17'], 'field', 7000, 2, { linkBack: ['chain_1', 'Chainmarket', 'gate'], end: true, npcs: [['old_tull', 0.14]] }],
  ] },
  { area: ['mages', 'Phobos: The Mages\' Rise', 'ph_rise', 89, 89, 'castle'], wander: ['left:set2/mages'], after: 'boneyards', maps: [
    ['mages_1', 'The Ward Anchors', ['vk_03'], 'tiers', 6600, 4, { linkBack: ['bones_2', 'The Bone Yards', 'gate'], npcs: [['aurel_quill', 0.14]], links: [['right', 'dukes_1', 'Dukes\' Row', 'gate']] }],
  ] },
  { area: ['dukes', 'Phobos: Dukes\' Row', 'ph_rise', 89, 90, 'castle'], wander: [], maps: [
    ['dukes_1', 'The Walled Gardens', ['vk_06'], 'field', 6800, 2, { linkBack: ['mages_1', 'The Mages\' Rise', 'gate'], npcs: [['sapper_ket', 0.57]], links: [['right', 'approach_1', 'The Castle Approach', 'gate']] }],
  ], dungeon: ['gildedvault', 'The Gilded Vault', 'dungeon', 'dukes_1', 'sapper_ket', 'gvl', ['The Sapper\'s Tunnel', 'The Hall of Borrowed Faces', 'The Counting Room', 'The Gilded Vault'],
    ['phx_ph_14_04_doctor_clasp', 'phx_ph_14_02_mantle_of_ten_eyes', 'phx_ph_14_07_mistress_of_borrowed_faces'], { theme: 'hoard', extra: ['ph_14'] }] },
  { area: ['approach', 'Phobos: The Castle Approach', 'ph_barbican', 90, 90, 'castle'], wander: [], maps: [
    ['approach_1', 'The Switchback', ['ph_21'], 'tiers', 6600, 4, { linkBack: ['dukes_1', 'Dukes\' Row', 'gate'], kits: ['keep'], npcs: [['pip_harrow', 0.57]], links: [['right', 'cv_ward_1', 'The Castle Gate', 'gate']] }],
  ], dungeon: ['castlegate', 'The Castle Gate', 'raid', 'approach_1', 'pip_harrow', 'cgt', ['The Shield Wall', 'The Last Muster', 'The Castle Gate'],
    ['phx_ph_12_10_the_last_pall', 'phx_ph_12_06_the_unburied_ox', 'phx_ph_12_07_the_rattle_procession']] },

  // ── Castle Velscour: ten wings, a floor of ten each in Velscour; a map or two each here ──
  { area: ['cv_ward', 'Castle Velscour: The Lower Ward Gatehouse', 'velgate', 91, 91, 'castle'], wander: [], maps: [
    ['cv_ward_1', 'The Captain\'s Yard', ['vk_07'], 'field', 6800, 2, { linkBack: ['approach_1', 'The Castle Approach', 'gate'], npcs: [['garrick_pell', 0.57]], links: [['right', 'cv_crypt_1', 'The Pit Stair', 'down']] }],
  ], dungeon: ['thirdlatch', 'The Third Latch', 'dungeon', 'cv_ward_1', 'garrick_pell', 'tlt', ['The Drill Floor', 'The Servants\' Warren', 'The Gate Captain\'s Walk', 'The Third Latch'],
    ['phx_ph_22_04_keeper_of_the_third_latch', 'phx_ph_23_01_the_sixfold_sentinel', 'phx_ph_23_09_the_living_siege_mantle']] },
  { area: ['cv_crypt', 'Castle Velscour: The Oubliettes and Generals\' Crypt', 'veldungeon', 92, 92, 'dungeon'], wander: ['left:hulking_knights/bosses_ossuary_castle'], maps: [
    ['cv_crypt_1', 'The Oubliette Pits', ['vk_08'], 'cavern', 6400, 3, { linkBack: ['cv_ward_1', 'The Captain\'s Yard', 'up'] }],
    ['cv_crypt_2', 'The Generals\' Crypt', ['ph_20'], 'tiers', 6200, 3, { npcs: [['osk_gravedigger', 0.57]], links: [['right', 'cv_forge_1', 'The Armoury Stair', 'gate']] }],
  ], dungeon: ['electorspit', 'The Elector\'s Pit', 'dungeon', 'cv_crypt_2', 'osk_gravedigger', 'elp', ['The Pit Stair', 'The Crypt Door', 'The Aqueduct Under', 'The Elector\'s Pit'],
    ['phx_ph_22_10_the_oubliette_elector', 'phx_ph_22_07_the_crypt_procession_general', 'phx_ph_23_06_the_hand_behind_the_visor']] },
  { area: ['cv_forge', 'Castle Velscour: The Armoury and the Forge', 'ph_foundry', 93, 93, 'works'], wander: ['left:hulking_knights/bosses_forge_castle'], maps: [
    ['cv_forge_1', 'The Great Bellows', ['vk_10'], 'cavern', 6600, 3, { linkBack: ['cv_crypt_2', 'The Generals\' Crypt', 'gate'], npcs: [['quartermaster_tull', 0.57]], links: [['right', 'cv_hall_1', 'The Great Hall', 'gate']] }],
  ], dungeon: ['hollowcrown', 'The Hollow Crown Forge', 'dungeon', 'cv_forge_1', 'quartermaster_tull', 'hcf', ['The Quartermaster\'s Stores', 'The Quench Troughs', 'The Idol\'s Mould', 'The Hollow Crown Forge'],
    ['phx_ph_22_03_armourer_of_the_hollow_crown', 'phx_hk_07_05_countess_orren_at_the_diepress', 'phx_hk_07_09_the_seven_rivet_marshal']] },
  { area: ['cv_hall', 'Castle Velscour: The Great Hall and Kitchens', 'velhall', 94, 94, 'castle'], wander: [], maps: [
    ['cv_hall_1', 'The Long Table', ['vk_11'], 'tiers', 6400, 3, { linkBack: ['cv_forge_1', 'The Great Bellows', 'gate'] }],
    ['cv_hall_2', 'The Horn Galleries', ['ph_18'], 'cavern', 6600, 3, { npcs: [['marrow_gell', 0.57]], links: [['right', 'cv_library_1', 'The Ancient Library', 'gate']] }],
  ], dungeon: ['irontable', 'The Iron Table', 'dungeon', 'cv_hall_2', 'marrow_gell', 'itb', ['The Kitchens', 'The Great Hearth', 'The Portrait Gallery', 'The Iron Table'],
    ['phx_ph_22_01_the_iron_table_marshal', 'phx_ph_22_06_brazier_duke', 'phx_ph_22_05_the_bell_without_a_clapper']] },
  { area: ['cv_library', 'Castle Velscour: The Ancient Library', 'velhall', 95, 95, 'castle'], wander: ['left:hulking_knights/bosses_library_castle'], kits: ['manor'], maps: [
    ['cv_library_1', 'The Long Stacks', ['vk_09'], 'tiers', 6600, 4, { linkBack: ['cv_hall_2', 'The Horn Galleries', 'gate'], npcs: [['ysenne_marl', 0.57]], links: [['right', 'cv_garden_1', 'The Menagerie', 'gate']] }],
  ], dungeon: ['forbiddenindex', 'The Forbidden Index', 'dungeon', 'cv_library_1', 'ysenne_marl', 'fbi', ['The Drowned Archive', 'The Map Room', 'The Clock Tower', 'The Forbidden Index'],
    ['phx_ph_22_08_the_long_stacks_regent', 'phx_ph_22_02_the_book_of_broken_oaths', 'phx_ph_23_02_sorcerer_of_the_gilt_balcony']] },
  { area: ['cv_garden', 'Castle Velscour: The Menagerie and the Drowned Conservatory', 'aqueduct', 96, 96, 'sewers'], wander: ['left:hulking_knights/bosses_conservatory_castle'], maps: [
    ['cv_garden_1', 'The Cage Rows', ['vk_13'], 'cavern', 6400, 3, { linkBack: ['cv_library_1', 'The Long Stacks', 'gate'] }],
    ['cv_garden_2', 'The Sunk Garden', ['vk_12'], 'tiers', 6200, 3, { npcs: [['princess_apricot', 0.57]], links: [['right', 'cv_nave_1', 'The Sanctuaries', 'gate']] }],
  ], dungeon: ['chains', 'The Menagerie of Chains', 'dungeon', 'cv_garden_2', 'princess_apricot', 'mch', ['The Aqueduct Fall', 'The Conservatory', 'The Veil', 'The Menagerie of Chains'],
    ['phx_ph_23_04_the_queen_of_iron_pennants', 'phx_hk_09_03_zerrek_the_ivy_bulwark', 'phx_hk_09_07_the_black_fern_castellan']] },
  { area: ['cv_nave', 'Castle Velscour: The Sanctuaries and the Ossuary Chapel', 'velchapel', 97, 97, 'castle'], wander: [], maps: [
    ['cv_nave_1', 'The Hall of Mirrors', ['vk_14'], 'tiers', 6400, 3, { linkBack: ['cv_garden_2', 'The Sunk Garden', 'gate'] }],
    ['cv_nave_2', 'The Ossuary Chapel', ['vk_15'], 'cavern', 6400, 3],
    ['cv_nave_3', 'The Observatory', ['ph_19'], 'tiers', 6200, 4, { npcs: [['hollis_wren', 0.57]], links: [['right', 'cv_storm_1', 'The Outside Ledges', 'gate']] }],
  ], dungeon: ['blacknave', 'The Black Nave', 'dungeon', 'cv_nave_3', 'hollis_wren', 'bnv', ['The Treasury', 'The Light Aisle', 'The Void Aisle', 'The Black Nave'],
    ['phx_ph_22_09_ash_chancellor_of_the_sanctuaries', 'phx_hk_10_02_baroness_lesthin_of_the_white_aisle', 'phx_hk_10_08_the_bleached_aegis_regent']] },
  { area: ['cv_storm', 'Castle Velscour: The Ember and Storm Spires', 'tempest', 98, 98, 'heights'], wander: [], kits: ['tempest'], maps: [
    ['cv_storm_1', 'The Outside Ledges', ['vk_16'], 'tiers', 6600, 4, { linkBack: ['cv_nave_3', 'The Observatory', 'gate'], npcs: [['kael_dorran', 0.57]], links: [['right', 'cv_blood_1', 'The Red Span', 'gate']] }],
  ], dungeon: ['stormbridge', 'The Storm Bridge', 'raid', 'cv_storm_1', 'kael_dorran', 'stb', ['The Ossein Stair', 'The Storm Spire\'s Head', 'The Storm Bridge'],
    ['phx_ph_23_03_the_windward_black_knight', 'phx_ph_23_05_the_spire_warden', 'phx_ph_23_08_duke_of_the_last_span']] },
  { area: ['cv_blood', 'Castle Velscour: The Bone, Blood and Shadow Spires', 'velgate', 99, 99, 'breach'], wander: [], kits: ['necro', 'velscour'], maps: [
    ['cv_blood_1', 'The Marrow Shaft', ['vk_17'], 'tiers', 6400, 4, { linkBack: ['cv_storm_1', 'The Outside Ledges', 'gate'] }],
    ['cv_blood_2', 'The Gloam Balconies', ['vk_18'], 'tiers', 6600, 4, { npcs: [['nessa_thorne', 0.57]], links: [['right', 'cv_keep_1', 'The Throne Antechambers', 'gate']] }],
  ], dungeon: ['eclipse', 'The High Ward\'s Eclipse', 'raid', 'cv_blood_2', 'nessa_thorne', 'ecl', ['The Red Span', 'The Shadow Spire', 'The Lamp'],
    ['phx_ph_23_10_the_high_ward_s_eclipse', 'phx_ph_23_07_the_stair_that_bears_a_crown', 'phx_hk_06_05_the_blood_rampart_regent']] },
  { area: ['cv_keep', 'Castle Velscour: The Keep', 'velhall', 100, 100, 'castle'], wander: [], maps: [
    ['cv_keep_1', 'The Throne Antechambers', ['vk_19'], 'tiers', 6400, 3, { linkBack: ['cv_blood_2', 'The Gloam Balconies', 'gate'] }],
    ['cv_keep_2', 'The Crown Court', ['vk_20'], 'cavern', 6600, 3, { theme: 'velchapel' }],
    ['cv_keep_3', 'The Last Stair', ['vk_21'], 'tiers', 6200, 4, { theme: 'velchapel', npcs: [['orrin_herald', 0.57]], end: true }],
  ], dungeon: ['throneabove', 'The Throne Above', 'raid', 'cv_keep_3', 'orrin_herald', 'tha', ['The Crimson Dynasty', 'The Obsidian Eclipse', 'The Cathedral of Ruin'],
    ['phx_vk_24_01_lord_velscour', 'phx_vk_22_01_lord_velscour', 'phx_vk_23_01_lord_velscour'], { theme: 'velchapel', finale: true }] },
];

// ───────────────────────────────────────────── the builder ─────────────────────────────────────────────
// (pool keys may carry ':n' to take the nth ten of a long pool, ':x' to take what no map has taken yet)
const poolUse = new Map();
function regs(keys) {
  const out = [];
  for (const k0 of keys) {
    const m = /^(.*):(\d+|x)$/.exec(k0), k = m && !/^(ss|hv|left):/.test(k0) || (m && k0.startsWith('left:')) ? m[1] : k0, sel = k !== k0 ? m[2] : null;
    let ids = pool(k, false);
    if (k.startsWith('left:')) ids = ids.filter(id => !poolUse.has(id));          // (what is left of the leftovers)
    else if (sel != null) ids = ids.slice(+sel * 10, +sel * 10 + 10);
    if (k0.startsWith('left:') && /:\d+$/.test(k0)) throw new Error('left pools take no :n');
    out.push(...ids.map(id => [id, k0]));
  }
  return out;
}
const AREAS = {}, MAPS = [], DUNGEONS = [], BOSSES = {}, warnings = [];
const to = (at, to, label, style) => ({ at, to, ...(label ? { label } : {}), ...(style ? { style } : {}) });
const COUNTS = [4, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2];
const fields = [];
// pass 1: maps and their creatures
for (const A of ACTS) {
  const [aid, aname, theme, lo, hi, music, under] = A.area; AREAS[aid] = { name: aname, theme, level: [lo, hi], music, ...(under ? { under } : {}), ...(A.kits ? { kits: A.kits } : {}), act: lo >= 77 ? 3 : 2 };
  A.out = [];
  A.maps.forEach((m, i) => {
    const [id0, street, pools, shape, w, tiers, o = {}] = m, id = o.id || id0, level = Math.round(lo + (hi - lo) * (A.maps.length > 1 ? i / (A.maps.length - 1) : 0));
    const d = { id, area: aid, name: A.town ? aname : street, street: A.town ? street : aname, kind: A.town ? 'town' : 'field', shape, w, tiers, ...(A.town ? {} : { level }), ...(o.theme ? { theme: o.theme } : {}), ...(o.kits ? { kits: o.kits } : {}), ...(o.hidden ? { hidden: true } : {}) };
    if (!A.town) {
      let ids = regs(pools).slice(0, 13);
      if (ids.length < 6) throw new Error(id + ': only ' + ids.length + ' creatures from ' + pools);
      for (const [x, k] of ids) poolUse.set(x, k); ids = ids.map(x => x[0]);
      const ei = Math.min(ids.length - 1, 4), elite = ids.splice(ei, 1)[0];
      { const n = Math.min(12, ids.length), cnt = Array(n).fill(2); for (let k = 0, sum = 2 * n; sum < 25; k = (k + 1) % Math.min(n, 5), sum++) cnt[k]++; d.mobs = ids.slice(0, 12).map((x, k) => [x, cnt[k]]); } d.elite = elite;
      const th = o.theme || theme, kind = KIND[th] || 'open', pl = PLANS[kind]; d.plan = o.plan || pl[fields.length % pl.length];
      if (shape === 'tiers' && !o.plan) d.plan = d.plan.map(p => (p === 'lanes' ? 'zig' : p));
      fields.push([d, A]);
    }
    d.portals = []; d.npcs = (o.npcs || []).map(([nid, at]) => ({ id: nid, at })); d._o = o; A.out.push(d); MAPS.push(d);
  });
}
// pass 2: the chain along each area, the roads between areas, the side doors
const byId = new Map(MAPS.map(m => [m.id, m]));
ACTS.forEach((A, ai) => {
  A.out.forEach((d, i) => {
    const o = d._o, prev = A.out[i - 1], next = A.out[i + 1];
    if (o.chain) { o.chain.forEach((t, k) => d.portals.push(to(o.chain.length === 1 ? (A.out.findIndex(q => q.id === t) < i ? 'left' : 'right') : k ? 'right' : 'left', t))); }
    else {
      if (prev) d.portals.push(to('left', prev.id)); else if (o.linkBack) d.portals.push(to('left', ...o.linkBack));
      if (next) d.portals.push(to('right', next.id));
    }
    for (const l of o.links || []) d.portals.push(to(...l));
  });
});
// the road on from a land's last map to the next land's first (unless the plan says otherwise)
ACTS.forEach((A, ai) => {
  const first = A.out[0], fo = first._o;
  if (A.town || fo.linkBack || fo.chain) return;
  const from = A.after ? ACTS.find(q => q.area[0] === A.after) : ACTS[ai - 1], last = from.out[from.out.length - 1];
  first.portals.unshift(to('left', last.id, from.area[1].replace(/^Phobos: |^Castle Velscour: /, '')));
  if (!last.portals.some(p => p.at === 'right')) last.portals.push(to('right', first.id, A.area[1].replace(/^Phobos: |^Castle Velscour: /, '')));
  else last.portals.push(to(0.5, first.id, A.area[1].replace(/^Phobos: |^Castle Velscour: /, ''), 'gate'));
});
// every link has its way back
for (const d of MAPS) for (const p of d.portals) { const t = byId.get(p.to); if (!t) continue; if (!t.portals.some(q => q.to === d.id)) { const used = new Set(t.portals.map(q => q.at)); t.portals.push(to(!used.has('left') ? 'left' : !used.has('right') ? 'right' : [0.5, 0.38, 0.66, 0.28].find(f => !used.has(f)), d.id, d.kind === 'town' ? d.name : (d.street === t.street ? null : d.street.replace(/^Phobos: |^Castle Velscour: /, '')), p.style === 'down' ? 'up' : p.style === 'up' ? 'down' : p.style)); } }

// pass 3: strongholds and raids
function stronghold(A, spec) {
  const [id, name, kind, entrance, keeper, pre, rooms, bosses, o = {}] = spec, ent = byId.get(entrance), level = ent.level + (kind === 'raid' ? 1 : 0), raid = kind === 'raid';
  const res = (b, i) => (Array.isArray(b) ? pool(b[0], true)[b[1]] : b), [bossId, c1, c2] = bosses.map(res);
  const theme = o.theme || ent.theme || AREAS[A.area[0]].theme;
  const srcIds = (o.pools ? regs(o.pools.map(k => k + ':x')).map(x => x[0]) : A.out.flatMap(m => [...(m.mobs || []).map(x => x[0]), m.elite].filter(Boolean)));
  if (o.pools) for (const x of srcIds) poolUse.set(x, 'dungeon:' + id);
  if (srcIds.length < 4) throw new Error(id + ': no creatures');
  const pick = (k, n) => Array.from({ length: n }, (_, j) => srcIds[(k * 4 + j * 3 + k) % srcIds.length]).filter((v, j, a) => a.indexOf(v) === j);
  AREAS[id] = { name, theme, level: [level, level], music: raid ? 'raid' : 'dungeon', act: level >= 77 ? 3 : 2 };
  const n = rooms.length, ids = rooms.map((_, i) => (i === n - 1 ? pre + '_boss' : pre + '_' + (i + 1))), shapes = KIND[theme] === 'inside' || KIND[theme] === 'cave' ? ['cavern', 'tiers', 'cavern'] : ['field', 'tiers', 'tiers'];
  const caps = raid ? [c1, c2] : [null, c1, c2];
  rooms.forEach((rn, i) => {
    const last = i === n - 1, cap = last ? bossId : caps[i];
    const d = { id: ids[i], area: id, dungeon: id, name: rn, street: name, kind: raid ? 'raid' : 'dungeon', shape: last ? 'arena' : shapes[i % 3], theme, w: last ? (raid ? 4400 : 3600) : (raid ? 6600 : 5200) + (i % 2) * 200, tiers: last ? 1 : [3, 4, 3][i % 3], level,
      ...(last ? (raid ? { open: true } : {}) : { mobs: pick(i, raid ? 5 : 4).map((x, k) => [x, k < 2 ? (raid ? 5 : 4) : (raid ? 4 : 3)]) }), ...(cap ? { boss: bossRef(cap) } : {}),
      portals: [i ? to('left', ids[i - 1]) : to('left', entrance, 'Leave ' + name.replace(/^The /, 'the ')), ...(last ? [] : [to('right', ids[i + 1])])] };
    if (!last && KIND[theme]) { const pl = PLANS[KIND[theme]]; d.plan = pl[(i + id.length) % pl.length].map(p => (p === 'court' ? (KIND[theme] === 'inside' ? 'dais' : 'knoll') : p)); if (cap) d.plan[2] = 'court'; }
    MAPS.push(d); byId.set(d.id, d);
    if (cap) BOSSES[cap] = { role: last ? 'boss' : 'captain', tier: raid ? 'raid' : 'dungeon', dungeon: id, ...(o.finale ? { finale: true } : {}) };
  });
  DUNGEONS.push({ id, name, kind, area: id, level, party: raid ? 20 : 5, entrance, keeper, rooms: ids, boss: bossRef(bossId) });
  const used = new Set(ent.portals.map(p => p.at)); ent.portals.push({ at: [0.62, 0.36, 0.76].find(f => !used.has(f)), dungeon: id, label: name, style: raid ? 'raid' : 'dungeon' });
  A.extra = [...(A.extra || []), ...(o.extra || [])];
}
for (const A of ACTS) for (const s of (A.dungeons || (A.dungeon ? [A.dungeon] : []))) stronghold(A, s);
// pass 4: the lords. A land's own (wander pools and what its strongholds did not seat) hold its courts in turn; the lords no land
// claimed are shared out so that every court has four or five.
const FINALE = /^phx_vk_2[234]_/;
const claimed = new Set();
const lordsOf = (A) => [...(A.wander || []), ...(A.extra || [])].flatMap(k => pool(k.replace(/:x$/, ''), true)).filter(id => !taken.has(id) && !FINALE.test(id));
const perMap = new Map(fields.map(([d]) => [d.id, []]));
for (const A of ACTS) { if (A.town) continue; const L = lordsOf(A).filter(id => !claimed.has(id)), fs2 = A.out; L.forEach((id, i) => { claimed.add(id); perMap.get(fs2[i % fs2.length].id).push(id); }); }
for (const [d] of fields) { const L = perMap.get(d.id); while (L.length > 5) claimed.delete(L.pop()); }          // (no court has more than five of its own: the rest ride out)
const stray = ROWS.filter(r => r.boss && !NOT_FOES.has(r.grp) && !usedOld(r.id) && !taken.has(r.id) && !claimed.has(r.id) && !FINALE.test(r.id)).map(r => r.id);
{ // the fewest-first: strays go where the rota is shortest; Phobos's own stay in Act III, the sands' in Act II
  const act3 = (id) => /^phx_|^hv_|^ap_/.test(id), order = () => fields.map(([d, A]) => d).sort((a, b) => perMap.get(a.id).length - perMap.get(b.id).length);
  for (const id of stray) { const g = BY.get(id).grp, want = act3(id) ? 3 : g === 'sand' || g === 'sand2' || g === 'sea_of_sand' ? 2 : 0; const d = order().find(m => !want || AREAS[m.area].act === want) || order()[0]; perMap.get(d.id).push(id); claimed.add(id); }
}
for (const [d] of fields) { const L = perMap.get(d.id); if (!L.length) { warnings.push(d.id + ': no lord'); continue; } d.boss = { ...bossRef(L[0]), respawn: 300, ...(L.length > 1 ? { rota: L.map(id => bossRef(id)) } : {}) }; }

// any creature still without a home joins the map of its act with the fewest kinds
{ const here = new Set(MAPS.flatMap(d => [...(d.mobs || []).map(x => x[0]), d.elite]));
  for (const r of ROWS) { if (r.boss || NOT_FOES.has(r.grp) || /^phx_ph_0[1-8]_/.test(r.id) || r.sheet === 'slimes' || /slime/i.test(r.name) || usedOld(r.id) || here.has(r.id)) continue;
    const d = fields.map(f => f[0]).sort((a, b) => a.mobs.length - b.mobs.length)[0]; d.mobs.push([r.id, 2]); const big = d.mobs.find(x => x[1] > 2); if (big) big[1]--; here.add(r.id); } }
// ───────────────────────────────────────────── the census ─────────────────────────────────────────────
const placed = new Set(); for (const d of MAPS) { for (const [x] of d.mobs || []) placed.add(x); if (d.elite) placed.add(d.elite); if (d.boss) { placed.add(d.boss.id); for (const b of d.boss.rota || []) placed.add(b.id); } }
const foes = ROWS.filter(r => !NOT_FOES.has(r.grp) && !/^phx_ph_0[1-8]_/.test(r.id) && r.sheet !== 'slimes' && !/slime/i.test(r.name));
const homeless = foes.filter(r => !usedOld(r.id) && !placed.has(r.id) && !FINALE.test(r.id));
console.log(`areas ${Object.keys(AREAS).length} · maps ${MAPS.length} (field ${fields.length}) · dungeons ${DUNGEONS.filter(d => d.kind !== 'raid').length} · raids ${DUNGEONS.filter(d => d.kind === 'raid').length} · creatures placed ${placed.size} · scripted bosses ${Object.keys(BOSSES).length}`);
console.log(`homeless: ${homeless.length}`, homeless.slice(0, 40).map(r => r.id + (r.boss ? '*' : '')).join(' '));
for (const w of warnings) console.log('WARN', w);
const rl = fields.map(([d]) => (d.boss?.rota || [1]).length); console.log('rota sizes', Math.min(...rl), '-', Math.max(...rl), 'mob kinds', Math.min(...fields.map(([d]) => d.mobs.length)), '-', Math.max(...fields.map(([d]) => d.mobs.length)));

// ───────────────────────────────────────────── write ─────────────────────────────────────────────
const J = (v) => JSON.stringify(v).replace(/"([a-zA-Z_][a-zA-Z0-9_]*)":/g, '$1: ').replace(/,(?=\S)/g, ', ');
let out = `// GENERATED by tools/gen_acts.mjs - edit the plan there and re-run, not this file.
// Acts II and III (levels 61-100), joined onto AREAS / MAPS / DUNGEONS in world.js: the Sunscorch (Sunscorch Oasis and the buried
// kingdoms of the sand), Bellmourn and the Frozen Peaks, the Sky Docks and the Firmament, City State Phobos, and Castle Velscour
// wing by wing to the Throne Above. Every map keeps the ten creatures of one bestiary sheet and a rota of lords for its court
// (boss.rota: a different one holds it each time); ACT_BOSSES are the strongholds' captains and bosses (game/raid_act.js scripts them).
export const ACT_AREAS = {\n`;
for (const [k, a] of Object.entries(AREAS)) out += `  ${k}: ${J(a)},\n`;
out += '};\nexport const ACT_MAPS = [\n';
let lastArea = '';
for (const d of MAPS) { const { _o, ...m } = d; if (m.area !== lastArea) { lastArea = m.area; out += `  // ───── ${AREAS[m.area].name} (${AREAS[m.area].level.join('-')}) ─────\n`; } out += `  ${J(m)},\n`; }
out += '];\nexport const ACT_DUNGEONS = [\n'; for (const d of DUNGEONS) out += `  ${J(d)},\n`;
out += '];\nexport const ACT_BOSSES = {\n'; for (const [k, b] of Object.entries(BOSSES)) out += `  ${k}: ${J(b)},\n`; out += '};\n';
fs.writeFileSync(path.join(ROOT, 'src/data/world_act.js'), out);
// the ids the writers need (npcs_act.js, quests_act.js)
const npcIds = MAPS.flatMap(m => (m.npcs || []).map(n => n.id + '@' + m.id));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ npcs: npcIds, dungeons: DUNGEONS.map(d => [d.id, d.name, d.kind, d.level, d.entrance, d.keeper, d.boss.name]), areas: Object.entries(AREAS).map(([k, a]) => [k, a.name, a.level]), fields: fields.map(([d]) => [d.id, d.name, d.street, d.level, d.boss && d.boss.id, d.boss && d.boss.name]) }, null, 1));

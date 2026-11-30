// VELSCOUR : HOLLOWBOUND — the Far Road (levels 41-60): out by Thornwall's postern, across ten lands, to Velscour's Castle.
// Joined onto AREAS / MAPS / DUNGEONS in world.js. Each land is a biome kit of its own (src/data/kits.js, tools/kits/README.md).
// A land keeps one pool of creatures: the first five walk its first map, the last five its second, and its dungeon's rooms take both.
const far = (name, theme, lo, hi, music, under) => ({ name, theme, level: [lo, hi], music, ...(under ? { under } : {}) });
export const FAR_AREAS = {
  drowned:    far("The Drowned Hundred", "marsh", 41, 42, "march"),
  thornreach: far("The Thornreach", "thornwood", 43, 44, "forest"),
  underbloom: far("The Underbloom", "mycelium", 44, 45, "caves", "thornreach"),
  aqueduct:   far("The Broken Aqueduct", "aqueduct", 45, 46, "sewers"),
  saltwind:   far("The Saltwind Coast", "saltwind", 47, 48, "coast"),
  stormcrown: far("The Stormcrown Heights", "tempest", 48, 49, "heights"),
  hoarfrost:  far("The Hoarfrost Pass", "glacial", 50, 51, "heights"),
  ashwaste:   far("The Ashen Waste", "ashen", 52, 53, "wilds"),
  cinderworks: far("The Cinderworks", "cinder", 53, 54, "works", "ashwaste"),
  starless:   far("The Starless Deep", "starless", 55, 56, "breach"),
  velgate:    far("Velscour's Gates", "velgate", 57, 57, "castle"),
  velhall:    far("The Hall of the Absent Lord", "velhall", 58, 58, "castle"),
  velchapel:  far("The Chapel of the Eighth Seal", "velchapel", 59, 59, "castle"),
  veldungeon: far("The Castle Cells", "veldungeon", 58, 59, "dungeon", "velhall"),
  // strongholds
  rootthrone: far("The Rootthrone", "thornwood", 44, 44, "dungeon"),
  drownlight: far("The Drowned Light", "saltwind", 48, 48, "dungeon"),
  bastion:    far("The Frozen Bastion", "glacial", 51, 51, "dungeon"),
  furnace:    far("The Furnace Below", "cinder", 54, 54, "dungeon"),
  eyebelow:   far("The Eye Below", "starless", 56, 56, "dungeon"),
  longtable:  far("The Long Table", "velhall", 58, 58, "dungeon"),
  oubliette:  far("The Oubliette", "veldungeon", 59, 59, "dungeon"),
  throne:     far("The Empty Throne", "velchapel", 60, 60, "raid"),
};

// the ten creatures of each land (five a map), its two elites
const POOL = {
  drowned: [["honey_leech", "moss_antler", "copper_trapjaw", "jade_netter", "mossrot_swordsman", "crown_leech", "verdigris_bellower", "ck_tallow_leech", "emerald_droplet", "brimstone_toad"], ["tentacled_brute", "plague_warden"]],
  thornreach: [["twitchroot", "gnashing_thicket", "thorn_crown_knight", "belladonna_imp", "plum_thorn_ape", "grave_bloom", "oakbound_wizard", "thorn_bulwark_lancer", "gallows_carrier", "rootbound_lich"], ["briar_ossuary_seer", "scarlet_thorn_wyrm"]],
  underbloom: [["phx_dh_06_01_gill_collared_gatherer", "phx_dh_06_03_mycelium_sleeve_hunter", "phx_dh_06_04_hollow_truffle_man", "viridian_spore_caller", "violet_tendril", "phx_dh_06_06_cordyceps_box_keeper", "phx_dh_06_08_puffball_elbow_fencer", "phx_dh_06_09_spore_mask_midwife", "amaranth_spinestrider", "plum_hood"], ["phx_dh_06_07_lantern_gill_wrestler", "phx_dh_06_10_rootweft_monk"]],
  aqueduct: [["shackled_convict", "teal_shell_warden", "ochre_bell_ringer", "rust_sac_horror", "phx_dh_03_10_shaft_ladder_prisoner", "azure_shell_ravager", "silver_scale_duelist", "phx_dh_09_01_lintel_shoulder_marauder", "phx_dh_09_07_plaster_ear_warden", "chain_dervish"], ["umber_chain_ogre", "tide_bell_necromancer"]],
  saltwind: [["gore_crab", "scarlet_ibis", "teal_reef_reaper", "silver_needle", "black_sand_scyther", "ash_needlecrab", "teal_kingfisher", "silver_needle_wraith", "carapace_spider", "beaked_mendicant"], ["pearl_shell_dragon", "teal_reef_dragon"]],
  stormcrown: [["greywing_glider", "azure_wing_lancer", "bronze_eagle_guard", "golden_falcon", "raven_beak_knight", "stormwing_dragoon", "copper_condor", "violet_coil_dragoon", "azure_bell", "knife_wing"], ["jade_cloud_dragon", "stormwheel_oracle"]],
  hoarfrost: [["rime_husk", "hoarfrost_stalker", "rimefang_wolf", "frost_star", "frost_mantle_sorceress", "glacier_knuckle", "rime_brute", "rime_scholar", "snow_owl_seer", "frost_fiend"], ["ivory_frost_wyrm", "rime_antler_lich"]],
  ashwaste: [["ashen_shade", "pitch_hound", "charcoal_sawback", "ashen_mask_sorcerer", "shardback_ghoul", "ash_basilisk", "ashen_latcher", "de_ash_licker", "charcoal_boulder", "coal_eye_taker"], ["crimson_crag_drake", "copper_furnace_drake"]],
  cinderworks: [["cinder_husk", "bronzeback_miner", "ember_pot_hurler", "copper_drillmaw", "rust_drill_tinker", "magma_maw", "furnace_rib_revenant", "basalt_maw", "ember_staff_wizard", "blueflame_horn_priest"], ["coal_reliquary_lich", "copper_drake_dragoon"]],
  starless: [["drifting_eye", "shard_jaw", "astral_surveyor", "eyestalk_crawler", "spined_eye", "starmaw", "hundred_eyes", "violet_eye_shepherd", "veil_eater", "gazing_horror"], ["hydra_spawn", "eye_stalker"]],
};
const n5 = (ids, n = [4, 4, 4, 3, 3]) => ids.map((id, i) => [id, n[i]]);
/** A field map. */
const F = (id, area, street, name, level, shape, w, tiers, ids, elite, boss, portals, npcs) => ({ id, area, name, street, kind: "field", shape, w, tiers, level, mobs: n5(ids), elite, boss: { id: boss[0], name: boss[1], respawn: 300 }, portals, ...(npcs ? { npcs } : {}) });
const a = (area) => POOL[area][0].slice(0, 5), b = (area) => POOL[area][0].slice(5), el = (area, i) => POOL[area][1][i];
const DS = [];
/** A stronghold of four rooms: three with their captains (two of them), the last the boss's. */
function stronghold(id, name, area, level, entrance, keeper, pre, pool, rooms, caps, boss, w = [5200, 5000, 5400, 3400]) {
  const [P, E] = pool, mk = (i, r, ids, cap) => ({ id: pre + "_" + (i + 1), area, dungeon: id, name: r[0], street: name, kind: "dungeon", shape: r[1], w: w[i], tiers: r[2], level, mobs: ids.map((m, k) => [m, k < 2 ? 4 : 3]), ...(cap ? { boss: { id: cap[0], name: cap[1] } } : {}),
    portals: [i ? { at: "left", to: pre + "_" + i } : { at: "left", to: entrance, label: "Leave " + name.replace(/^The /, "the ") }, { at: "right", to: i < 2 ? pre + "_" + (i + 2) : pre + "_boss" }] });
  DS.push({ id, name, kind: "dungeon", area, level, party: 5, entrance, keeper, rooms: [pre + "_1", pre + "_2", pre + "_3", pre + "_boss"], boss: { id: boss[0], name: boss[1] } });
  return [mk(0, rooms[0], [P[0], P[1], P[2], P[5]]), mk(1, rooms[1], [P[6], P[7], P[3], E[0]], caps[0]), mk(2, rooms[2], [P[8], P[9], P[4], E[1]], caps[1]),
    { id: pre + "_boss", area, dungeon: id, name: rooms[3][0], street: name, kind: "dungeon", shape: "arena", w: w[3], tiers: 1, level, boss: { id: boss[0], name: boss[1] }, portals: [{ at: "left", to: pre + "_3" }] }];
}
const to = (at, to, label, style) => ({ at, to, ...(label ? { label } : {}), ...(style ? { style } : {}) });
const into = (at, dungeon, label, style = "dungeon") => ({ at, dungeon, label, style });

const GATE = ["blacktower_knight", "black_bastion_lancer", "blackplate_guard", "shade_archer", "crimson_spire_lancer", "bonecrest_knight", "ravenwall_lancer", "horned_stalker", "rust_chain_knight", "obsidian_fang_dragoon"];
const HALL = [["lacquered_corpse", "ck_silverware_imp", "wineglass_soul_drinker", "phx_dh_08_02_broken_prism_courtier", "cold_hearth", "ck_pantry_ghoul", "phx_dh_08_08_splinter_spindle_usher", "gold_chalice", "phx_dh_08_10_refraction_mask_duelist", "chalk_mirror_hag"], ["ck_chalice_parasite", "phx_dh_08_09_crazed_glaze_knight"]];
const CHAP = ["bell_pilgrim", "hollow_bell", "phx_dh_04_05_black_tongue_chorister", "penitent_knight", "phx_dh_04_09_tallow_vicar", "the_unsainted", "choir_of_one", "phx_dh_04_02_empty_mitre_clerk", "ck_reliquary_crab", "phx_dh_04_06_bell_rib_acolyte"];
const CELL = [["lattice_crone", "phx_dh_03_02_hinged_mask_inmate", "cage_walker", "flayed_crawler", "chained_brute", "phx_dh_03_04_keyhole_face", "phx_dh_03_07_split_pillory_keeper", "skulking_gaunt", "cleaver_headsman", "phx_dh_03_08_pitch_blind_interrogator"], ["cage_brute", "phx_dh_03_03_oubliette_knuckle_man"]];

export const FAR_MAPS = [
  // ═════════════ The Drowned Hundred (41-42): a hundred of farmland under black water ═════════════
  F("drowned_1", "drowned", "The Drowned Hundred", "The Postern Causeway", 41, "field", 6200, 2, a("drowned"), el("drowned", 0), ["leech_crown_abomination", "The Leech Crown"],
    [to("left", "sanctuary_2", "Thornwall's Postern", "gate"), to("right", "drowned_2")], [{ id: "odlin", at: 0.12 }]),
  F("drowned_2", "drowned", "The Drowned Hundred", "The Sunken Tithe", 42, "tiers", 6000, 3, b("drowned"), el("drowned", 1), ["red_king_of_the_mire", "The Red King of the Mire"],
    [to("left", "drowned_1"), to("right", "thornreach_1", "The Thornreach")]),
  // ═════════════ The Thornreach (43-44) ═════════════
  F("thornreach_1", "thornreach", "The Thornreach", "The Briar Walks", 43, "tiers", 6000, 3, a("thornreach"), el("thornreach", 0), ["black_sun_stag", "The Black Sun Stag"],
    [to("left", "drowned_2", "The Drowned Hundred"), to("right", "thornreach_2"), to(0.42, "underbloom_1", "The Underbloom", "cave")]),
  F("thornreach_2", "thornreach", "The Thornreach", "The Gallows Canopy", 44, "tiers", 6200, 4, b("thornreach"), el("thornreach", 1), ["gallows_tree", "The Gallows Tree"],
    [to("left", "thornreach_1"), to("right", "aqueduct_1", "The Broken Aqueduct"), into(0.6, "rootthrone", "The Rootthrone")], [{ id: "thistle", at: 0.55 }]),
  // ═════════════ The Underbloom (44-45) ═════════════
  F("underbloom_1", "underbloom", "The Underbloom", "The Gillwalk", 44, "cavern", 5800, 2, a("underbloom"), el("underbloom", 0), ["fungal_mire_mother", "The Mire Mother"],
    [to("left", "thornreach_1", "The Thornreach", "up"), to("right", "underbloom_2")]),
  F("underbloom_2", "underbloom", "The Underbloom", "The Spore Bell", 45, "tiers", 5400, 3, b("underbloom"), el("underbloom", 1), ["phx_dh_13_02_bride_of_the_spore_bell", "The Bride of the Spore Bell"],
    [to("left", "underbloom_1")], [{ id: "morel", at: 0.5 }]),
  // ═════════════ The Broken Aqueduct (45-46) ═════════════
  F("aqueduct_1", "aqueduct", "The Broken Aqueduct", "The Dry Channel", 45, "cavern", 6200, 3, a("aqueduct"), el("aqueduct", 0), ["phx_dh_11_09_the_deluge_undertaker", "The Deluge Undertaker"],
    [to("left", "thornreach_2", "The Thornreach"), to("right", "aqueduct_2")], [{ id: "corbel", at: 0.14 }]),
  F("aqueduct_2", "aqueduct", "The Broken Aqueduct", "The Ten Floodgates", 46, "tiers", 6000, 4, b("aqueduct"), el("aqueduct", 1), ["phx_dh_11_10_the_cradle_of_ten_floodgates", "The Cradle of Ten Floodgates"],
    [to("left", "aqueduct_1"), to("right", "saltwind_1", "The Saltwind Coast")]),
  // ═════════════ The Saltwind Coast (47-48) ═════════════
  F("saltwind_1", "saltwind", "The Saltwind Coast", "The Wreckers' Strand", 47, "field", 6600, 2, a("saltwind"), el("saltwind", 0), ["tidal_basilisk", "The Tidal Basilisk"],
    [to("left", "aqueduct_2", "The Broken Aqueduct"), to("right", "saltwind_2")]),
  F("saltwind_2", "saltwind", "The Saltwind Coast", "Lanternless Quay", 48, "tiers", 6200, 3, b("saltwind"), el("saltwind", 1), ["blood_siren", "The Blood Siren"],
    [to("left", "saltwind_1"), to("right", "stormcrown_1", "The Stormcrown Heights"), into(0.64, "drownlight", "The Drowned Light")], [{ id: "marra", at: 0.6 }]),
  // ═════════════ The Stormcrown Heights (48-49) ═════════════
  F("stormcrown_1", "stormcrown", "The Stormcrown Heights", "The Rod-Fields", 48, "tiers", 6000, 3, a("stormcrown"), el("stormcrown", 0), ["thundercoil_idol", "The Thundercoil Idol"],
    [to("left", "saltwind_2", "The Saltwind Coast"), to("right", "stormcrown_2")], [{ id: "ashby", at: 0.12 }]),
  F("stormcrown_2", "stormcrown", "The Stormcrown Heights", "The Crown Stair", 49, "tiers", 5600, 4, b("stormcrown"), el("stormcrown", 1), ["tempest_manta", "The Tempest Manta"],
    [to("left", "stormcrown_1"), to("right", "hoarfrost_1", "The Hoarfrost Pass")]),
  // ═════════════ The Hoarfrost Pass (50-51) ═════════════
  F("hoarfrost_1", "hoarfrost", "The Hoarfrost Pass", "The Blue Road", 50, "field", 6400, 2, a("hoarfrost"), el("hoarfrost", 0), ["rimeback_bear", "The Rimeback"],
    [to("left", "stormcrown_2", "The Stormcrown Heights"), to("right", "hoarfrost_2")]),
  F("hoarfrost_2", "hoarfrost", "The Hoarfrost Pass", "The Cloister Under Ice", 51, "tiers", 6000, 3, b("hoarfrost"), el("hoarfrost", 1), ["rime_fork_hydra", "The Rime-Fork Hydra"],
    [to("left", "hoarfrost_1"), to("right", "ashwaste_1", "The Ashen Waste"), into(0.62, "bastion", "The Frozen Bastion")], [{ id: "isolde", at: 0.57 }]),
  // ═════════════ The Ashen Waste (52-53) ═════════════
  F("ashwaste_1", "ashwaste", "The Ashen Waste", "The Grey Harvest", 52, "field", 6600, 2, a("ashwaste"), el("ashwaste", 0), ["ashen_wyvern", "The Ashen Wyvern"],
    [to("left", "hoarfrost_2", "The Hoarfrost Pass"), to("right", "ashwaste_2"), to(0.46, "cinder_1", "The Cinderworks", "cave")], [{ id: "ember_wick", at: 0.12 }]),
  F("ashwaste_2", "ashwaste", "The Ashen Waste", "The Pyre Fields", 53, "tiers", 6200, 3, b("ashwaste"), el("ashwaste", 1), ["mother_of_ash", "The Mother of Ash"],
    [to("left", "ashwaste_1"), to("right", "starless_1", "The Starless Deep")]),
  // ═════════════ The Cinderworks (53-54) ═════════════
  F("cinder_1", "cinderworks", "The Cinderworks", "The Slag Galleries", 53, "cavern", 6000, 3, a("cinderworks"), el("cinderworks", 0), ["ember_ogre", "The Ember Ogre"],
    [to("left", "ashwaste_1", "The Ashen Waste", "up"), to("right", "cinder_2")]),
  F("cinder_2", "cinderworks", "The Cinderworks", "The Great Crucible", 54, "tiers", 5800, 4, b("cinderworks"), el("cinderworks", 1), ["forge_warden", "The Forge Warden"],
    [to("left", "cinder_1"), into(0.62, "furnace", "The Furnace Below")], [{ id: "grist", at: 0.57 }]),
  // ═════════════ The Starless Deep (55-56) ═════════════
  F("starless_1", "starless", "The Starless Deep", "Where the Road Forgets", 55, "cavern", 6200, 3, a("starless"), el("starless", 0), ["void_shell_emperor", "The Void Shell Emperor"],
    [to("left", "ashwaste_2", "The Ashen Waste"), to("right", "starless_2")]),
  F("starless_2", "starless", "The Starless Deep", "The Observatory, Inverted", 56, "tiers", 6000, 4, b("starless"), el("starless", 1), ["eclipse_eye", "The Eclipse Eye"],
    [to("left", "starless_1"), to("right", "velgate_1", "Velscour's Gates", "gate"), into(0.6, "eyebelow", "The Eye Below")], [{ id: "vesper", at: 0.55 }]),

  // ═════════════════════════ VELSCOUR'S CASTLE (57-60) ═════════════════════════
  F("velgate_1", "velgate", "Velscour's Castle", "The Long Approach", 57, "field", 6800, 2, GATE.slice(0, 5), "ivory_rampart_lancer", ["gatecrasher", "The Gatecrasher"],
    [to("left", "starless_2", "The Starless Deep"), to("right", "velgate_2")], [{ id: "king_osric", at: 0.1 }]),
  F("velgate_2", "velgate", "Velscour's Castle", "The Gate of Nine Locks", 57, "tiers", 6200, 4, GATE.slice(5), "bronze_gate_lancer", ["black_oathknight", "The Black Oathknight"],
    [to("left", "velgate_1"), to("right", "velhall_1", "The Great Doors", "gate")]),
  F("velhall_1", "velhall", "Velscour's Castle", "The Receiving Hall", 58, "tiers", 6200, 3, HALL[0].slice(0, 5), HALL[1][0], ["ck_matron_of_keys", "The Matron of Keys"],
    [to("left", "velgate_2", "The Gate of Nine Locks", "gate"), to("right", "velhall_2"), to(0.44, "veldungeon_1", "The Cells", "down")], [{ id: "dowager", at: 0.14 }]),
  F("velhall_2", "velhall", "Velscour's Castle", "The Gallery of Set Places", 58, "cavern", 6400, 3, HALL[0].slice(5), HALL[1][1], ["candlemother", "The Candlemother"],
    [to("left", "velhall_1"), to("right", "velchapel_1", "The Chapel Stair"), into(0.62, "longtable", "The Long Table")], [{ id: "tib", at: 0.57 }]),
  F("velchapel_1", "velchapel", "Velscour's Castle", "The Eighth Nave", 59, "tiers", 6200, 3, CHAP.slice(0, 5), "bone_standard", ["bull_of_the_chapel", "The Bull of the Chapel"],
    [to("left", "velhall_2", "The Gallery of Set Places"), to("right", "velchapel_2")]),
  F("velchapel_2", "velchapel", "Velscour's Castle", "The Choir Loft", 59, "tiers", 6000, 4, CHAP.slice(5), "iron_teeth_choir", ["ck_the_last_bell", "The Last Bell"],
    [to("left", "velchapel_1"), into(0.64, "throne", "The Empty Throne", "raid")], [{ id: "halden", at: 0.59 }]),
  F("veldungeon_1", "veldungeon", "Velscour's Castle", "The Kept", 58, "cavern", 5800, 3, CELL[0].slice(0, 5), CELL[1][0], ["the_caged_headsman", "The Caged Headsman"],
    [to("left", "velhall_1", "The Receiving Hall", "up"), to("right", "veldungeon_2")]),
  F("veldungeon_2", "veldungeon", "Velscour's Castle", "The Lower Kept", 59, "tiers", 5600, 4, CELL[0].slice(5), CELL[1][1], ["phx_dh_12_02_governor_of_bent_keys", "The Governor of Bent Keys"],
    [to("left", "veldungeon_1"), into(0.62, "oubliette", "The Oubliette")], [{ id: "tally", at: 0.57 }]),

  // ───────────────────────────── the strongholds ─────────────────────────────
  ...stronghold("rootthrone", "The Rootthrone", "rootthrone", 44, "thornreach_2", "thistle", "rtt", POOL.thornreach,
    [["The Knotted Stair", "tiers", 3], ["The Druid's Grove", "field", 2], ["The Saint's Bower", "tiers", 4], ["The Rootthrone", "arena", 1]],
    [["skullgrove_druid", "The Skullgrove Druid"], ["thorn_saint", "The Thorn Saint"]], ["rootthrone_colossus", "The Rootthrone Colossus"]),
  ...stronghold("drownlight", "The Drowned Light", "drownlight", 48, "saltwind_2", "marra", "dlt", POOL.saltwind,
    [["The Tide Steps", "field", 2], ["The Wreck Decks", "tiers", 4], ["The Keeper's Stair", "tiers", 3], ["The Lamp Under Water", "arena", 1]],
    [["drowned_captain", "The Drowned Captain"], ["coral_throne_leviathan", "The Coral Throne"]], ["the_hollow_admiral", "The Hollow Admiral"]),
  ...stronghold("bastion", "The Frozen Bastion", "bastion", 51, "hoarfrost_2", "isolde", "bst", POOL.hoarfrost,
    [["The Ice Gate", "field", 2], ["The Titan's Gallery", "tiers", 4], ["The Woolback Pens", "tiers", 3], ["The Bastion's Heart", "arena", 1]],
    [["glacier_crown_titan", "The Glacier Crown"], ["blizzard_woolback", "The Blizzard Woolback"]], ["frozen_bastion", "The Frozen Bastion"]),
  ...stronghold("furnace", "The Furnace Below", "furnace", 54, "cinder_2", "grist", "fur", POOL.cinderworks,
    [["The Charging Floor", "cavern", 3], ["The Kiln Rows", "tiers", 3], ["The Tapping Hall", "cavern", 3], ["The Hearth", "arena", 1]],
    [["kilnheart_juggernaut", "The Kilnheart"], ["molten_behemoth", "The Molten Behemoth"]], ["furnace_colossus", "The Furnace Colossus"]),
  ...stronghold("eyebelow", "The Eye Below", "eyebelow", 56, "starless_2", "vesper", "eyb", POOL.starless,
    [["The Unlit Steps", "cavern", 3], ["The Hall That Looks", "tiers", 4], ["The Lidless Choir", "tiers", 3], ["The Eclipse", "arena", 1]],
    [["eye_tyrant", "The Eye Tyrant"], ["all_seeing", "The All-Seeing"]], ["eclipse_wyrm", "The Eclipse Wyrm"]),
  ...stronghold("longtable", "The Long Table", "longtable", 58, "velhall_2", "tib", "ltb", HALL,
    [["The Servants' Passage", "cavern", 2], ["The Great Kitchen", "tiers", 3], ["The Cellar of the First Course", "cavern", 3], ["The Head of the Table", "arena", 1]],
    [["ck_furnace_regent", "The Furnace Regent"], ["ck_banquet_below", "The Banquet Below"]], ["the_candle_king", "The Candle King"]),
  ...stronghold("oubliette", "The Oubliette", "oubliette", 59, "veldungeon_2", "tally", "obl", CELL,
    [["The First Forgetting", "cavern", 3], ["The Question Room", "tiers", 3], ["The Second Forgetting", "tiers", 4], ["The Rack", "arena", 1]],
    [["phx_dh_12_03_the_hand_at_the_end_of_the_corridor", "The Hand at the End of the Corridor"], ["phx_dh_12_01_the_rack_that_wore_a_crown", "The Rack That Wore a Crown"]], ["ck_the_rack_saint", "The Rack Saint"]),

  // ───────────────────────────── Raid: The Empty Throne (60) ─────────────────────────────
  { id: "thr_1", area: "throne", dungeon: "throne", name: "The Eighth Seal", street: "The Empty Throne", kind: "raid", shape: "tiers", w: 6600, tiers: 4, level: 60,
    mobs: [["choir_of_one", 5], ["the_unsainted", 5], ["penitent_knight", 4], ["phx_dh_04_09_tallow_vicar", 4], ["bone_standard", 4]], boss: { id: "ck_reliquary_seraph", name: "The Reliquary Seraph" },
    portals: [to("left", "velchapel_2", "Leave the Empty Throne"), to("right", "thr_2")] },
  { id: "thr_2", area: "throne", dungeon: "throne", name: "The Lord's Own Stair", street: "The Empty Throne", kind: "raid", shape: "tiers", theme: "velhall", w: 6800, tiers: 4, level: 60,
    mobs: [["blacktower_knight", 5], ["black_bastion_lancer", 5], ["obsidian_fang_dragoon", 4], ["lacquered_corpse", 4], ["iron_teeth_choir", 4]], boss: { id: "ck_crownless_colossus", name: "The Crownless Colossus" },
    portals: [to("left", "thr_1"), to("right", "thr_boss")] },
  { id: "thr_boss", area: "throne", dungeon: "throne", name: "The Empty Throne", street: "The Empty Throne", kind: "raid", shape: "arena", theme: "velhall", w: 4400, tiers: 1, level: 60, open: true,
    stage: [{ p: "velscour.pillars", i: 6, at: 0.2477 }, { p: "velscour.chapel", i: 0, at: 0.2909, glow: [0.9, 0.12, 0.1] }, { p: "velscour.pillars", i: 8, at: 0.3341 }, { p: "velscour.chapel", i: 1, at: 0.3773, glow: [0.9, 0.12, 0.1] }, { p: "velscour.pillars", i: 6, at: 0.4170 }, { p: "velscour.pillars", i: 6, at: 0.5841 }, { p: "velscour.chapel", i: 1, at: 0.6250, glow: [0.9, 0.12, 0.1] }, { p: "velscour.pillars", i: 8, at: 0.6682 }, { p: "velscour.chapel", i: 0, at: 0.7114, glow: [0.9, 0.12, 0.1] }, { p: "velscour.pillars", i: 6, at: 0.7534 }, { p: "velscour.chapel", i: 1, at: 0.5000, up: 190, glow: [0.9, 0.12, 0.1] }, { p: "velscour.pillars", i: 4, at: 0.4455, up: 190 }, { p: "velscour.pillars", i: 4, at: 0.5545, up: 190 }],
    boss: { id: "the_throne_that_screams", name: "The Throne That Screams" }, portals: [to("left", "thr_2")] },
];
export const FAR_DUNGEONS = [...DS,
  { id: "throne", name: "The Empty Throne", kind: "raid", area: "throne", level: 60, party: 20, entrance: "velchapel_2", keeper: "halden", rooms: ["thr_1", "thr_2", "thr_boss"], boss: { id: "the_throne_that_screams", name: "The Throne That Screams" } },
];

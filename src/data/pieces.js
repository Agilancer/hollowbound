// How the environment pieces in assets/env/new fit together, so every one of them makes physical sense.
//
// LEGS: a platform piece standing on posts, pillars or trestle legs. It is only used where its feet can
// reach solid ground directly beneath it: the legs are lengthened down to the ground by stretching one
// clean row of the legs (row, in the piece's own pixels). `kit` lists column ranges of a sprite drawn as
// separate parts (the forest rope bridge: its two ends and the middle span, which the sheet draws apart)
// that are put back together edge to edge.
// LADDERS: [a, b] the rows of a ladder or rope that repeat; the rows above a (a header beam, cut tips) are
// drawn once at the top and the rows below b (feet, a frayed end, an end cap) once at the bottom.
// Keys are 'src|x,y' of the piece's rect in src/data/themes.js.
export const LEGS = {
  'env/new/sheets/env_04_Dark_Forest.webp|28,324': {row: 230, kit: [[0, 258], [290, 580], [598, 855]]},
  'env/new/sheets/env_03_Forsaken_Wilds.webp|312,895': {row: 87},
  'env/new/sheets/acres_02_Timber_Traversal.webp|343,222': {row: 102},
  'env/new/sheets/env_08_Depths_Edge_Caverns.webp|18,397': {row: 101},
  'env/new/sheets/env_08_Depths_Edge_Caverns.webp|340,355': {row: 143},
  'env/new/sheets/env_09_Veilscar_March.webp|319,882': {row: 90},
  'env/new/sheets/env_09_Veilscar_March.webp|325,388': {row: 128},
  'env/new/sheets/env_17_Shattered_Citadel.webp|327,883': {row: 97},
  'env/new/sheets/dng40_06_Keep_Armory.webp|43,103': {row: 85},
  'env/new/sheets/dng40_06_Keep_Armory.webp|285,118': {row: 73},
  'env/new/sheets/dng40_38_Bell_Tower.webp|53,100': {row: 59},
  'env/new/sheets/env_06_Fetid_Sewers.webp|16,373': {row: 155},
  'env/new/sheets/env_04_Dark_Forest.webp|322,905': {row: 83},
  'env/new/sheets/env_01_Thornwall_Road_and_Ruined_Gatehouse_Recreated.webp|330,914': {row: 67},
  'env/new/sheets/env_12_City_State_Phobos.webp|1245,908': {row: 79},
  'env/new/sheets/env_12_City_State_Phobos.webp|329,357': {row: 181},
  'env/new/sheets/env_17_Shattered_Citadel.webp|309,367': {row: 147},
  'env/new/sheets/env_11_Tessariels_Keep.webp|26,868': {row: 125},
  'env/new/sheets/env_07_Skull_Lined_Catacombs.webp|330,892': {row: 84},
  'env/new/sheets/dng40_08_Castle_Underkeep.webp|291,97': {row: 76},
};
export const LADDERS = {
  'env/new/sheets/env_03_Forsaken_Wilds.webp|986,308': [8, 204],
  'env/new/sheets/acres_02_Timber_Traversal.webp|451,555': [0, 368],
  'env/new/sheets/acres_02_Timber_Traversal.webp|1002,565': [20, 355],
  'env/new/sheets/env_04_Dark_Forest.webp|979,311': [40, 240],
  'env/new/sheets/acres_05_Roots_and_Undercuts.webp|380,538': [0, 288],
  'env/new/sheets/dng40_02_Ossuary_Bridges.webp|103,273': [0, 190],
  'env/new/sheets/env_06_Fetid_Sewers.webp|702,324': [22, 178],
  'env/new/sheets/dng40_09_Sewer_Grating.webp|98,272': [10, 142],
  'env/new/sheets/acres_02_Timber_Traversal.webp|745,579': [0, 312],
  'env/new/sheets/dng40_13_Mine_Shaft.webp|328,280': [0, 184],
  'env/new/sheets/env_16_Ashen_Wastes.webp|1322,323': [20, 164],
};
export const pieceKey = (d) => d && d.rect ? d.src + '|' + d.rect[0] + ',' + d.rect[1] : '';

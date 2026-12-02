// Deeds: the long goals. Each is { id, cat, name, desc, n, of(v) -> how far along, gold, title?, metal? }.
// `of` reads a snapshot `v` built in game/deeds.js (level, kills, quests, the hero's tallies `st`, the bestiary).
// A deed with a `title` lets the hero wear it under their name. Ids are saved: never rename one.
export const DEED_CATS = [['journey', 'The Road'], ['battle', 'Battle'], ['bestiary', 'Bestiary'], ['fortune', 'Fortune'], ['company', 'Company'], ['grave', 'Misfortune']];

const out = [];
const nice = (v) => { const k = v < 100 ? 5 : v < 1000 ? 50 : v < 10000 ? 500 : 5000; return Math.round(v / k) * k; };      // purses in round numbers
/** A ladder of the same deed: rungs [[n, name, title?], ...]. */
function ladder(id, cat, desc, of, rungs, gold = 40) {
  rungs.forEach(([n, name, title, extra], i) => out.push({ id: id + (i + 1), cat, name, desc: n === 1 ? desc.replace(/# ((?:\w+ )?\w+?)s\b/, 'one $1').replace('#', '1') : desc.replace('#', n.toLocaleString('en-US')), n, of, gold: nice(gold * Math.pow(2.6, i)), title: title || null, tier: i, ...(extra || {}) }));
}
const one = (id, cat, name, desc, of, gold, title, extra) => out.push({ id, cat, name, desc, n: 1, of, gold, title: title || null, ...(extra || {}) });

// ------------------------------------------------------------------ the road
ladder('lvl', 'journey', 'Reach level #.', (v) => v.lvl, [
  [5, 'Clean Boots No Longer'], [10, 'A Regular at the Hollow', 'of the Hollow'], [20, 'Twenty Winters Wiser'], [30, 'The Gate Knows Your Name', 'Gatewalker'],
  [40, 'Past the Inner Wall'], [60, 'Nowhere Left to Sit', 'Throne-Emptier'], [80, 'A Long Way from Tobin'], [100, 'The Throne Above', 'Throne-Breaker', { metal: 5 }],
  [150, 'The Breach Stares Back'], [250, 'Half a Legend', 'the Unfinished'], [500, 'Hollowbound', 'the Hollowbound', { metal: 25 }]], 60);
ladder('quest', 'journey', 'Finish # quests.', (v) => v.quests, [[1, 'Glory Starts in Muck'], [10, 'Odd-Jobber'], [25, 'Reliable, They Say', 'the Reliable'], [50, 'Fifty Favours Owed'], [100, 'Everybody\'s Errand', 'Errand-Knight'], [180, 'Nothing Left to Ask', 'the Asked-For', { metal: 6 }]], 50);
ladder('maps', 'journey', 'Set foot in # places.', (v) => v.maps, [[5, 'Past the Signpost'], [15, 'Mud on Every Road'], [40, 'Well Travelled', 'Wayfarer'], [80, 'Mapmaker\'s Nuisance'], [150, 'No Road Unwalked', 'the Far-Walked', { metal: 4 }]], 50);
one('st_nails', 'journey', 'A Nation Back to a Nuisance', 'Bring down Grubnash and open the west road.', (v) => v.done('q_crown_of_nails'), 150);
one('st_ossuarch', 'journey', 'Six Broke', 'See the old castle\'s story through to the Ossuarch.', (v) => v.done('q_ossuarch'), 2500, 'Bonebreaker');
one('st_aisle', 'journey', 'The House Was Never Asked', 'Walk the White Aisle to its end.', (v) => v.done('q_white_aisle'), 6000, 'of the White Aisle');
one('st_throne', 'journey', 'Nowhere for Him to Sit', 'Empty the throne at the end of the Far Road.', (v) => v.done('q_empty_throne'), 15000, 'Kingless');
one('st_mirage', 'journey', 'The Last Mirage', 'Cross the Sunscorch.', (v) => v.done('q_a_mirage'), 30000, 'Sunscorched');
one('st_gate', 'journey', 'The Castle Gate', 'Come through Phobos to Velscour\'s door.', (v) => v.done('q_b_gate'), 60000, 'of Phobos');
one('st_end', 'journey', 'He Cannot Truly Die', 'Finish what Old Tobin started.', (v) => v.done('q_c_cannot_die'), 150000, 'Velscour\'s Bane', { metal: 12 });

// ------------------------------------------------------------------ battle
ladder('kill', 'battle', 'Slay # creatures.', (v) => v.kills, [[100, 'Fence Post No More'], [1000, 'A Thousand Graves', 'Gravefiller'], [5000, 'The Wilds Go Quiet'], [25000, 'Butcher\'s Arithmetic', 'the Butcher'], [100000, 'Extinction, Pending', 'World-Ender', { metal: 10 }]], 60);
ladder('hand', 'battle', 'Slay # creatures by your own hand, auto-play off.', (v) => v.st.hand || 0, [[150, 'Hands On'], [1500, 'No Strings', 'Own-Handed'], [15000, 'Nobody Plays Me', 'the Unpuppeted', { metal: 4 }]], 120);
ladder('boss', 'battle', 'Bring down # great foes.', (v) => v.st.boss || 0, [[1, 'It Had a Name'], [10, 'Lord-Killer'], [50, 'Court Emptier', 'Lordsbane'], [200, 'They Send Regrets', 'the Dreaded', { metal: 6 }]], 150);
ladder('elite', 'battle', 'Slay # elite creatures.', (v) => v.st.elite || 0, [[10, 'The Gold Ones Bleed Too'], [100, 'Pick of the Litter'], [1000, 'Gilded Graveyard', 'Gildsbane']], 100);
ladder('streak', 'battle', 'Land a flawless streak of # blows without being struck.', (v) => v.st.streak || 0, [[150, 'Untouched'], [400, 'Not a Scratch', 'the Untouched'], [1000, 'Spotless'], [2500, 'They Never Laid a Claw', 'Flawless', { metal: 3 }]], 120);
ladder('perfect', 'battle', 'Dodge through # blows at the last instant.', (v) => v.st.perfect || 0, [[1, 'Where You Were'], [25, 'Light on Your Feet', 'Lightfoot'], [100, 'A Rumour of Wind'], [500, 'Never There', 'the Unstruck', { metal: 4 }]], 100);
ladder('dng', 'battle', 'Clear # strongholds with a party.', (v) => v.st.dng || 0, [[1, 'Five Went In'], [10, 'Door-Kicker'], [50, 'Stronghold Breaker', 'Keepsbane', { metal: 3 }]], 300);
ladder('raid', 'battle', 'Win # raids.', (v) => v.st.raid || 0, [[1, 'Twenty Went In', 'Raider'], [10, 'Standing Order', 'Warleader', { metal: 6 }]], 2500);
ladder('pit', 'battle', 'Win # bouts in the Pit of Small Mercies.', (v) => v.pit, [[1, 'Small Mercy'], [10, 'Crowd Favourite', 'Pit-Fighter'], [50, 'No Mercy At All', 'Champion of the Pit']], 200);

// ------------------------------------------------------------------ bestiary
ladder('know', 'bestiary', 'Write # different creatures into your bestiary.', (v) => v.known, [[10, 'A Thin Book'], [50, 'Field Notes'], [150, 'Naturalist', 'the Naturalist'], [400, 'Four Hundred Ways to Die'], [1000, 'A Thousand Pages', 'Loremaster'], [2000, 'The Heavy Book'], [3000, 'Nothing Unwritten', 'Keeper of the Bestiary', { metal: 20 }]], 80);
ladder('knight', 'bestiary', 'Fell # different Hulking Castle Knights.', (v) => v.group('hulking_knights'), [[10, 'Livery Collector'], [50, 'Every Wing'], [100, 'The Castle Stands Empty', 'Knightfall', { metal: 8 }]], 800);
/** One deed a bestiary family, made in game/deeds.js once the bestiary is loaded: know `n` of the family. */
export const FAMILY = { set1: ['Old Foes', 'Old Acquaintances'], set2: ['The Restless', 'Sleep Lightly'], set3: ['Horrors Abroad', 'Seen It Abroad'], castle: ['Thornwall', 'Thornwall\'s Census'], depths_edge: ["Depth's Edge", 'What the Dark Keeps'], dungeon_horrors: ['Dungeon Horrors', 'Under Every Stair'],
  breach: ['The Breach', 'Through the Tear'], phobos: ['Phobos', 'Citizens of Phobos'], sand: ['The Sands', 'Sand in Everything'], sand2: ['Deep Sands', 'Deeper Sand'], sea_of_sand: ['Sea of Sand', 'The Dry Sea'], heavenly: ['The Heavens', 'Looked Up Once'], air: ['Things of the Air', 'Things with Wings'] };

// ------------------------------------------------------------------ fortune
ladder('gold', 'fortune', 'Gather # gold, all told.', (v) => v.st.gold || 0, [[10000, 'Jingling'], [150000, 'Comfortable'], [1500000, 'Wren Knows Your Order', 'the Moneyed'], [15000000, 'Buy the Hollow', 'Goldhand', { metal: 5 }]], 0);
ladder('plus', 'fortune', 'Temper a piece of gear to +#.', (v) => v.st.plus || 0, [[5, 'Warm from the Forge'], [10, 'Starmetal Hungry', 'Temperer'], [15, 'It Hums', 'Starforged', { metal: 5 }]], 400);
ladder('sock', 'fortune', 'Socket # gems with your own hands at the bench.', (v) => v.st.sock || 0, [[1, 'Zafir Approves'], [15, 'Glitter Habit'], [60, 'A Walking Chandelier', 'the Glittering']], 120);
ladder('comb', 'fortune', 'Combine gems # times.', (v) => v.st.comb || 0, [[1, 'Three into One'], [20, 'Lapidary', 'Lapidary']], 200);
ladder('ench', 'fortune', 'Read # scrolls onto your gear.', (v) => v.st.ench || 0, [[1, 'Small Print'], [10, 'Well Read', 'the Lettered']], 300);
one('full', 'fortune', 'Fully Dressed', 'Wear something in all fifteen slots.', (v) => (v.worn >= 15 ? 1 : 0), 600);
one('legend', 'fortune', 'It Has a History', 'Wear a Legendary piece (or better).', (v) => (v.bestRarity >= 4 ? 1 : 0), 1500, 'the Storied');
one('mythic', 'fortune', 'It Has a Grudge', 'Wear a Mythic piece (or better).', (v) => (v.bestRarity >= 5 ? 1 : 0), 8000, 'Mythbearer');

// ------------------------------------------------------------------ company
one('party', 'company', 'Finally, a Party', 'Fight beside another player.', (v) => (v.st.party ? 1 : 0), 80);
one('guild', 'company', 'A Banner on Chapel Row', 'Charter a guild.', (v) => (v.guild ? 1 : 0), 1000, 'Guildmaster');
ladder('hall', 'company', 'Raise your guild hall # ranks, all told.', (v) => v.hall, [[5, 'Furnished'], [15, 'Well Appointed'], [25, 'Nothing Left to Hang', 'Hall-Lord']], 1500);
one('comp', 'company', 'Four at Your Back', 'Travel with four companions.', (v) => (v.companions >= 4 ? 1 : 0), 2000, 'Captain');

// ------------------------------------------------------------------ misfortune
ladder('die', 'grave', 'Die # times.', (v) => v.deaths, [[1, 'Should Have Stayed Down'], [10, 'Frequent Guest of the Chapel'], [50, 'The Gravedigger Waves', 'the Oft-Buried']], 25);
one('fullbag', 'grave', 'Could Not Carry It', 'Leave loot on the ground because your bag was full.', (v) => (v.st.left ? 1 : 0), 30);

export const DEEDS = out;

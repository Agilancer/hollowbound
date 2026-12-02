# Velscour : Hollowbound

A grimdark 2D side-scrolling action RPG with a simulated MMO around you: the world, classes, monsters
and art of **Velscour**, played as a platforming, portal-hopping, party-running side-scroller.

**Play:** https://agilancer.github.io/hollowbound/  (needs WebGPU: current Chrome/Edge, Safari on iOS/macOS 26+, Firefox on Windows)

You start in **Herrington Hollow**. Take work from the townsfolk, hunt the Forsaken Wilds, the Dark
Forest, the Cathedral Graveyard, the Fetid Sewers and Skull-Lined Catacombs beneath them, Depth's
Edge Caverns, the Veilscar March and the road to Thornwall. Other "players" are everywhere: grinding
your spot, selling junk in the square, forming parties, arguing between guilds. Team up with four of
them for a dungeon or nineteen for the raid, recruit up to four as companions, charter your own guild
and furnish its hall, and settle things in the Pit.

- 19 classes with all 684 of Velscour's skills, run in side view
- Velscour's armor / helmet / weapon overlays and fit data, composed live on every hero
- 3,100+ creatures from Velscour's bestiary (the Eternal Breach throws all of them at you)
- 69 maps, 4 party dungeons, 1 raid, 93 quests, ~8,000 lines of chatter
- Auto-play (T): quests, hunts, loots, shops and runs dungeons on its own
- Saves in the browser

## Controls

| | Keyboard | Controller | Touch |
|---|---|---|---|
| Move / climb | Arrows or WASD | left stick / d-pad | floating stick (thumb down anywhere on the left) |
| Jump (Down+Jump drops through) | Space / Alt | A | Jump |
| Attack | X / Ctrl | X | Attack |
| Skills | 1-8 | B · RB · RT · LT (hold LB for 5-8) | skill arc (page toggle for 5-8) |
| Potions | Q / E | right stick up / down | potion buttons |
| Enter portal | Up | up | stick up |
| Talk / interact | F | Y | Talk |
| Loot | Z (or walk over it) | Y or R3 (or walk over it) | walk over it |
| Auto-play | T | Back / Select | AUTO |
| Menu (and every window from it) | Esc | Start | ⚙ |
| Bag / Hero / Skills / Quests / Map / Party / Guild / Bestiary | I C V L M P G B | Start → Windows | menu row |

With a controller, menus are driven by the pad too: the d-pad moves a focus ring between buttons, A presses,
B goes back, Y opens an item's options, LB / RB switch tabs and the right stick scrolls. The HUD shows the pad's
button glyphs while it is in hand, and it rumbles on heavy hits.

Messages, quest news and boss WARNINGs crawl along the notice bar across the top of the screen (Settings: on/off, size).

## Run it locally

No build step: plain ES modules.

```
python3 -m http.server 8200
```

Then open http://localhost:8200. See `CLAUDE.md` for the layout of the code and the tests.

## Level editor

```
node tools/editor_server.mjs
```

Then open http://localhost:8200/editor.html. The game still generates every map; the editor keeps your hand changes to a map
(footholds, ropes and ladders, exits, townsfolk, spawn points, the boss's spot, set dressing) in `src/data/edits.js`, which the
game lays over the generated map when it loads. Every change rebuilds the map exactly as the game does; P plays it in place, C runs
the layout checks, Ctrl+S saves the file (commit it to keep the edits). Press ? in the editor for all the keys. Served any other way,
the editor works the same but Save downloads `edits.js` for you to put in `src/data/`.

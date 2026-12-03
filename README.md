# Velscour : Hollowbound

A grimdark 2D side-scrolling action RPG with a simulated MMO around you: the world, classes, monsters
and art of **Velscour**, played as a platforming, portal-hopping, party-running side-scroller.

**Play:** https://agilancer.github.io/hollowbound/  (needs WebGPU: current Chrome/Edge, Safari on iOS/macOS 26+, Firefox on Windows)

**Also here: Grave Hand**, a portrait card duel in the same world (lay poker hands on a slab of 25 stones and strike with them;
five chapters, six callings): https://agilancer.github.io/hollowbound/poker/  (any modern browser, made for a phone held upright)

You start in **Herrington Hollow**. Take work from the townsfolk, hunt the Forsaken Wilds, the Dark
Forest, the Cathedral Graveyard, the Fetid Sewers and Skull-Lined Catacombs beneath them, Depth's
Edge Caverns, the Veilscar March and the road to Thornwall; then on through the Far Road, the
Sunscorch, Bellmourn, City State Phobos and Castle Velscour to the Throne Above (level 100), and
after that the Eternal Breach to level 500. Other "players" are everywhere: grinding
your spot, selling junk in the square, forming parties, arguing between guilds. Team up with four of
them for a dungeon or nineteen for the raid, recruit up to four as companions, charter your own guild
and furnish its hall, and settle things in the Pit.

- 19 classes with all 684 of Velscour's skills, run in side view
- Velscour's armor / helmet / weapon overlays and fit data, composed live on every hero
- 3,100+ creatures from Velscour's bestiary (the Eternal Breach throws all of them at you)
- 185 town and field maps, 36 party strongholds, 10 raids, 193 quests, ~8,000 lines of chatter
- A dodge roll (Shift): nothing can hurt you mid-roll, and rolling through a blow at the last instant
  gives a Riposte (+40% damage, the roll ready again)
- Auto-play (T): quests, hunts, loots, shops and runs dungeons on its own. Playing by your own hand
  pays 25% more experience and gold, and doubles a flawless streak's purse
- Deeds (H): 110 long goals across the road, battle, the bestiary, fortune and company, with titles to
  wear under your name
- Hints the first time something new comes up; the menu row grows as you do
- Saves in the browser; any hero can be exported to a file and imported on another browser

## Controls

| | Keyboard | Controller | Touch |
|---|---|---|---|
| Move / climb | Arrows or WASD | left stick / d-pad | floating stick (thumb down anywhere on the left) |
| Jump (Down+Jump drops through) | Space / Alt | A | Jump |
| Dodge roll | Shift | right stick ← / → (or L3) | Roll |
| Attack | X / Ctrl | X | Attack |
| Skills | 1-8 | B · RB · RT · LT (hold LB for 5-8) | skill arc (page toggle for 5-8) |
| Potions | Q / E | right stick up / down | potion buttons |
| Enter portal | Up | up | stick up |
| Talk / interact | F | Y | Talk |
| Loot | Z (or walk over it) | Y or R3 (or walk over it) | walk over it |
| Auto-play | T | Back / Select | AUTO |
| Menu (and every window from it) | Esc | Start | ⚙ |
| Bag / Hero / Skills / Quests / Map / Party / Guild / Bestiary / Deeds | I C V L M P G B H | Start → Windows | menu row |

With a controller, menus are driven by the pad too: the d-pad moves a focus ring between buttons, A presses,
B goes back, Y opens an item's options, LB / RB switch tabs and the right stick scrolls. The HUD shows the pad's
button glyphs while it is in hand, and it rumbles on heavy hits.

On a phone the game plays in landscape only (held upright it pauses and asks to be turned). Status is top-left, the map and a
single menu button top-right, the stick under the left thumb and attack, skills, jump, roll and flasks under the right.
A life draught has a six-second cooldown.

Every keyboard key can be changed: Menu → Controls, click a key, press the one you want (Backspace gives the
default back; the choice is kept on this device). Menu → Export this hero saves a hero as a file; Import a hero on
the title screen reads it back. In the bag, **Sell on sight** turns plain finds that are no upgrade into gold as
you pick them up; in Skills, **Unlearn all** gives every spent point back (free once, then gold).

Messages, quest news and boss WARNINGs crawl along the notice bar across the top of the screen (Settings: on/off, size).

## Run it locally

No build step: plain ES modules.

```
python3 -m http.server 8200
```

Then open http://localhost:8200. See `CLAUDE.md` for the layout of the code and the tests.

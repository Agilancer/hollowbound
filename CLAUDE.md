# VELSCOUR : HOLLOWBOUND — notes for Claude sessions

A side-scrolling action RPG (classic 2D-MMO feel: footholds, ropes, portals, parties) built on Velscour's
art and data. Plain JavaScript ES modules, **WebGPU** renderer, DOM UI, no build step, no dependencies.
GitHub Pages serves `main` at https://agilancer.github.io/hollowbound/.

## Run / test
```bash
python3 -m http.server 8200              # from the repo root
# http://localhost:8200/?cls=wizard&lvl=12&map=forest_2&auto=1&speed=4   (dev: start straight into a hero)
node tools/check_content.mjs -v          # world / npc / quest data cross-checks
node tools/check_nav.mjs                 # every foothold of every map reachable
node tools/check_bot.mjs [mapId]         # the hero Bot walks/jumps/climbs to every foothold and back with the real physics
node tools/check_raid.mjs [ids] [shots] [field]  # every scripted boss with a party on auto-play (needs the server): kill time, deaths and their causes, phases, abilities
python3 tools/extract_newgfx.py          # cut assets/newgfx sheets into assets/env/new (sprites.json, tiles.json); needs numpy, scipy, Pillow
python3 tools/themes_new/gen.py          # spec.py + base.json -> src/data/themes.js (references into the original sheets; needs numpy, Pillow)
python3 tools/themes_new/lineup.py OUT [themes]   # every prop/ledge/ladder of a theme at its in-game height beside a 100-unit hero bar
node tools/shots/shoot.mjs OUT map1,map2 [0.2,0.7] [w] [h] ['&ui']   # headless map screenshots (hero placed at those fractions of the width)
node tools/gen_bestiary.mjs /path/to/velscour   # rebuild assets/bestiary.json from Velscour's data modules
```
Headless Chromium in the cloud container cannot present a WebGPU canvas. Add `?offscreen` and the renderer
draws to a texture and reads it back onto a 2D canvas (`src/gpu/renderer.js`); launch Chromium with
`--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=swiftshader --use-vulkan=swiftshader`.
`window.HOLLOWBOUND = { G, game }` is the debug hook (`await game.travel('cata_3')`, `game.enterDungeon('barrow')`,
`game.toggleAuto(true)`, `window.HB_SPEED = 4`).

## Layout
- `src/gpu/` renderer (one instanced sprite pipeline + procedural sky + post pass) and the atlas (one rgba8
  texture array; `keep` pages for heroes/UI/FX, `map` pages wiped on map change; monsters upload as cells).
- `src/gfx/herolook.js` the hero compositor ported from Velscour (armor recolour by palette, helmet fit,
  held weapons in the fists) — uses Velscour's `assets/sprites/gear` + `held` data unchanged.
  `sprites.js` sprite sources, `draw.js` the transform "animation" (bob, squash, lunge, cast, topple),
  `scene.js` terrain/far layers/props/facades baked per map from `src/data/themes.js`, `fx.js`, `text.js`.
- `src/data/velscour/` Velscour's own modules, copied as they are: classes, skilldata (684 skills as
  `"Name|kind|element|fx|mods"`), skills formulas, summons, taunts, town scripts. `src/data/game.js` re-exports
  them with this game's numbers (levels, monster scaling). `world.js` maps/areas/dungeons, `npcs.js`,
  `quests.js`, `themes.js`, `chatter_solo.js`, `chatter_convo.js`.
- `src/world/layout.js` seeded foothold generator (town/field/tiers/tower/cavern/arena/hall), `map.js` map runtime.
- `src/game/` `body.js` foothold physics, `actor.js` Hero/Mob, `combat.js`, `effects.js` + `skillrun.js`
  (the 23 skill kinds in side view), `brain.js` (monster AI, platform graph, hero Bot), `director.js`
  (auto-play), `social.js` (the 170 simulated players, guilds, chatter), `quests.js`, `items.js`,
  `actions.js` (everything the UI can ask for), `game.js` (loop, travel, dungeons, save: one localStorage
  entry per hero, `velscour_hollowbound_v1:<slot>`; `game.heroes()` lists them for the title's hero select).
- `src/game/raid.js` boss encounters (after Velscour's docs/RAID_MECHANICS.md): per-boss scripts (`SCRIPTS`, keyed by bestiary id;
  field/breach bosses get a lighter `fieldScript`) with life-threshold phases and a timeline of abilities, one cast at a time with a
  cast bar (HUD under the boss bar). Mechanics: soak, spread, drop (pools to the edge), frontal, beam, nova, wave (jump it), pull,
  flood (climb a ledge), collapse (floor and ledges), rain, adds (a warder makes the boss immune), kick (a break bar sized to the
  party's DPS), stacks on the boss's swings (tank swap + Font of Mercy), enrage timer, EXPOSED burn windows. Warnings go out as
  `emit('notice', { head, rest, kind })`. The Bot reads `planFor(h)` / `focusFor(h)` / `stepOk(h, x)`; floor telegraphs draw in the
  `mid` effect layer (after the terrain, before the actors). Damage is a share of the hero's life (`hit(..., { raw: true })`).
- `src/core/loop.js` the frame loop: fixed 1/120 steps on requestAnimationFrame; a Web Worker ticker keeps stepping
  (without drawing) when the tab is hidden or minimised, and time the page spent frozen (mobile background, sleep)
  is replayed fast with sfx hushed (`G.clock.away`, HUD "Catching up" with Skip, capped at 30 min).
- `src/ui/` DOM HUD, windows and touch controls. The UI reads `G` and `G.events` and calls `G.game.*`.
  `ticker.js` the notice bar across the top (ported from Velscour): toasts ride it, and any module can
  `emit('notice', { head, rest, kind })` with kind `warn|quest|loot|auto|info` (warn = red bar + flash, max once per 5 s).
  `padnav.js` the gamepad in menus (spatial focus ring, A/B/Y/LB/RB) and the `body.pad` glyph hints; the pad's
  gameplay mapping, deadzone and `rumble()` live in `src/core/input.js` (`pollPad`, `PAD_GLYPH`).
  `touch.js` floating stick, the right-hand button arc, iOS gesture guards (no pinch / double-tap zoom / rubber-band).
  `titlefx.js` is the title's atmosphere: one WebGL2 shader (storm sky, moon rays, ruined keep, graveyard, rolling fog,
  a wisp that follows the pointer, eyes, lightning that also lights the logo); `HB_TITLEFX.strike()` / `.eyes()` to test.

## Rules of thumb
- World units: the hero is ~100 tall; Velscour tiles are 62 units (`TILE`); Velscour creature heights ×1.8.
- Art has no animation frames (slimes excepted): all motion is transform-based in `gfx/draw.js`.
- Never recolour or refit hero gear by hand: change data in Velscour and re-copy.
- Environment art is the side-view set in `assets/env/new` (cut from `assets/newgfx`); do not put isometric props back.
- **The environment art is drawn exactly as it was made.** `src/data/themes.js` points every prop, tile, ladder, topper kit
  and material at its own source sheet (`assets/env/new`, `assets/newgfx`) at full resolution, in its own colours, with its
  own soft edges; `tools/themes_new/refs.py` only measures the art (bounds, walk lines, rung periods). Never downscale,
  quantise, regrade, re-outline or "bake" the art onto a pixel grid: an earlier bake pipeline did that and the owner had it
  removed as a visual downgrade. Change heights/placement in `spec.py` and re-run gen.py.
- Prop placement (`scene.js` placeProps): `floor` set pieces stand on ground only, `ground` pieces on any foothold they fit;
  nothing overlaps another piece, a ledge, a ladder, a portal or a townsperson; back-wall architecture may tuck its top
  behind a ledge; `wall` fixtures hang at one height on interior walls; `hang` lanterns drop on a chain from long ledges.
  Open-air themes repeat their tall pieces in a hazy parallax band behind the play space. Ledges are 3-slices of the theme's
  ledge art; ladders are one rung period of the source art stacked from the floor up (no seams). Stone ledges stand on columns of the
  theme's stone down to what lies beneath (interiors hang them on chains where nothing does; earthy themes float); the
  little stepping ledges are solid blocks rising from the floor. Props treat columns and blocks as solid.
- Spells leave from the weapon tip (`muzzle()` in `skillrun.js`, from the held-gear data); dragon breath from the mouth.
- Assets under `assets/` come from the velscour, bellmourn and bm repos (see `tools/`); keep additions lean.

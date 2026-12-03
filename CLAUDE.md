# VELSCOUR : HOLLOWBOUND — notes for Claude sessions

A side-scrolling action RPG (classic 2D-MMO feel: footholds, ropes, portals, parties) built on Velscour's
art and data. Plain JavaScript ES modules, **WebGPU** renderer, DOM UI, no build step, no dependencies.
GitHub Pages serves `main` at https://agilancer.github.io/hollowbound/.

## Run / test
```bash
python3 -m http.server 8200              # from the repo root
# http://localhost:8200/?cls=wizard&lvl=12&map=forest_2&auto=1&speed=4   (dev: start straight into a hero)
node tools/check_content.mjs -v          # world / npc / quest data cross-checks
node tools/check_poker.mjs [runs=40] [-v] # Grave Hand (poker/): the hand reader, then whole runs on auto-play per class (how far, life lost a fight)
node tools/check_sounds.mjs [OUT]        # every made sound rendered and measured (silence, clipping, clicks, cost); OUT: a WAV of each take
node tools/check_nav.mjs                 # every foothold of every map reachable
node tools/check_bot.mjs [mapId]         # the hero Bot walks/jumps/climbs to every foothold and back with the real physics
node tools/check_raid.mjs [ids] [shots] [field]  # every scripted boss with a party on auto-play (needs the server): kill time, deaths and their causes, phases, abilities
                                                 #   ids: dungeon ids (end boss), `id:N` = the captain (mid-boss) in room N, `knights` = all 17 scripted knight bosses; field: any value, or `map,map`
node tools/check_mobs.mjs [maps] [minutes=3] [classes=paladin,wizard]  # creatures and strangers at work (needs the server): an own-level hero on auto, the world stepped headless;
                                                 #   kills, deaths, life lost and to what (the telegraphed share), the moves used (G.tally); `census` (no browser): every kind's
                                                 #   gait, pack part and throw; FLAGS='&mobplay=-toss,-burrow' or '&folk=0' for an A/B; PORT for another checkout's server
node tools/shots/mobs.mjs OUT [scenes]           # staged scenes, a few frames each (needs the server): idle pack brute burrow kite wave mend bones dominoes toss swoop town rescue train
node tools/check_knights.mjs OUT [sheet]         # the 100 Hulking Castle Knights lined up beside the hero, a sheet a shot: cell loads, size, feet on the floor, kit
node tools/check_banner.mjs OUT [map]             # the Lancer's cloth banner: art, hang, trail, fall, blink, cost; shots (needs the server)
PORT=8240 node tools/check_bling.mjs OUT [sheets]  # gear rules (15 slots, sockets, scrolls, +15, locked looks, cap) and sheets: scrolls,gems,plus,rank,classes,street,ui; BLING=0 for a 'before'
PORT=8240 node tools/check_levels.mjs [levels] [s] # heroes past the last road on auto-play: kills, deaths, pace (the Breach)
PORT=8200 node tools/check_roam.mjs [cls:lvl:map,..] [s] [keep|done]  # auto-play's use of a map: time off the ground, climbs a minute, footholds stood on, quests held
PORT=8200 node tools/check_hires.mjs OUT [classes|all] [noshots|shots]  # high-res heroes: every armor and helmet lines up with the pixel art; line-ups in both arts
node tools/heldhd/bake.mjs /path/to/velscour [sets]   # held gear at 4x for the high-res heroes (about 2 min for all; a fresh checkout of Velscour's tools/, src/, materials)
PORT=8200 node tools/check_storage.mjs OUT        # storage chests: one in every town, the rules and prices, auto-play stores and buys room; shots of the lid (needs the server)
python3 tools/props3d/chest.py /path/to/bm        # the storage chest's model from bm (assets/game/items/chest.glb), colour map only, 512 px
python3 tools/ui/forge.py /path/to/bm [OUT]   # the interface's metalwork (assets/ui/hb) re-cut from bm's UI sheets: thinned, regraded, kit-bashed; OUT: a check sheet
node tools/shots/ui.mjs OUT [names] [w] [h]    # the interface for style review: title, hud, every window, talk, shop, confirm, phone (needs the server)
python3 tools/critters/bake.py /path/to/velscour [OUT]   # the vermin's sheet (assets/fx/critters) from Velscour's gilded critters, charred
node tools/check_taps.mjs [OUT]                 # the phone HUD's taps: AUTO (plain, rolling finger, thumb on the stick), Got it, menu sheet, a window (needs the server)
node tools/check_specials.mjs [OUT]             # Madness, Smite, the Hearthstone and the vermin driven for real (needs the server); OUT: shots
python3 tools/icon/make_icon.py         # app icon, favicons and the link-preview card (assets/ui/icon*.png, favicon.ico, og.jpg) from the title logo
python3 tools/extract_newgfx.py          # cut assets/newgfx sheets into assets/env/new (sprites.json, tiles.json); needs numpy, scipy, Pillow
python3 tools/themes_new/gen.py          # spec.py + base.json -> assets/env/px/*.webp + src/data/themes.js (~2 min; needs numpy, Pillow)
python3 tools/themes_new/lineup.py OUT [themes]   # every prop/ledge/ladder of a theme at its in-game height beside a 100-unit hero bar
py -3.12 tools/kits/import.py SRC; contact.py OUT; rails.py OUT   # cut the platform packs into kits, check sheets, walk lines (tools/kits/README.md)
node tools/shots/shoot.mjs OUT map1,map2 [0.2,0.7] [w] [h] ['&ui']   # headless map screenshots (hero placed at those fractions of the width)
node tools/check_supports.mjs [mapIds]    # every ledge of every map held up (piers, posts, chains, a wall brace, a span) and one kind of climb a map (needs the server; ~8 min for all)
node tools/gen_acts.mjs [ids.json]        # Acts II and III (61-100) from the plan in the tool + assets/bestiary.json -> src/data/world_act.js; prints the census (homeless must be 0)
python3 tools/kits/piers.py OUT          # what every kit piece stands on, its pillar seats and each kit's own post -> src/data/kitpiers.js + check sheets
python3 tools/kits/walk.py OUT           # walk lines of the kits' uneven pieces (sags, stairs, ramps, lifts, nets) -> src/data/kitwalk.js + a check sheet; after a kit re-bake
python3 tools/themes_new/matsheet.py OUT [nums]   # check sheets of the 071-090 materials and 041-070 topper kits with the ids spec.py uses
node tools/gen_bestiary.mjs /path/to/velscour   # rebuild assets/bestiary.json from Velscour's data modules (and the knights' sizes, temperaments and kits: KNIGHT_* in the tool)
node tools/shots/beasts.mjs OUT [looks=all] [zoom=2]   # contact sheets of the 3D beasts: every clip, both facings, beside a hero; lineup, wings, meshes
cd tools/weapons3d && npm i --no-save three@0.170.0 && node bake.mjs /path/to/velscour   # re-bake the 3D weapons (texavg.py first if textures changed)
cd tools/models3d && npm i --no-save three@0.170.0 && node bake.mjs /path/to/velscour [gunner,blades]   # re-bake the Gunner's turrets + biplane and the Rogue/Ninja steel (texavg.py first if the airship textures changed)
node tools/shots/machines.mjs OUT [zoom] [w] [h]   # sheet: turrets (idle / aimed / firing), biplane, great totem, thrown steel, chakram, Runeblades (needs the server)
node tools/shots/lances.mjs OUT [wings,rain]    # the Dragoon's Sky Lances: the wings behind his back and HEAVEN'S RAIN frame by frame (needs the server; EXTRA='&no3d')
```
3D: `HOLLOWBOUND.game.demo3d()` plays the spell-mesh showcase round the player (`demo3d(true)` repeats, `demo3d(false)` stops);
`?no3d` forces the painted-sprite fallback, `?b3aa=1` turns the cells' multisampling off; `G.rd.mesh3d.stats` has last frame's cells / triangles / posing ms.
Headless Chromium in the cloud container cannot present a WebGPU canvas. Add `?offscreen` and the renderer
draws to a texture and reads it back onto a 2D canvas (`src/gpu/renderer.js`); launch Chromium with
`--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=swiftshader --use-vulkan=swiftshader`.
`window.HOLLOWBOUND = { G, game }` is the debug hook (`await game.travel('cata_3')`, `game.enterDungeon('barrow')`,
`game.toggleAuto(true)`, `window.HB_SPEED = 4`).

## Layout
- `src/data/kits.js` + `src/gfx/kits.js` the biome kits ("style lock" platforms, tools/kits/README.md): a theme's `kits: [...]` draws its ledges,
  ladders, ropes and columns from those biomes' pieces, `dress: [...]` adds their set dressing; a map's own `theme` overrides its area's.
  Feet stand on a piece's `top`, its DECK, never a handrail (the owner checks): after a re-bake look at `tools/kits/rails.py OUT`.
- `src/gpu/` renderer (one instanced sprite pipeline + procedural sky + post pass) and the atlas (one rgba8
  texture array; `keep` pages for heroes/UI/FX, `map` pages wiped on map change; monsters upload as cells).
- Real 3D (`src/gpu/mesh3d.js`, `src/gfx/glb.js`, `beasts3d.js`, `meshes3d.js`, `fx3d.js`; no dependencies): Velscour's GLBs in
  `assets/models/beasts/` are loaded by `glb.js` (meshes, skins, clips, materials, WebP textures), posed on the CPU (`Poser`),
  GPU-skinned with a depth buffer into a "cell" of one reserved atlas layer, and the cell is drawn as a sprite (`rd.quad`), so order,
  light tint, alpha, flash and the post pass work as for painted art. Cells are 1 texel per world unit with crisp alpha, toon-banded
  light from the upper left, a light posterise and a dark 1px outline (the resolve pass in `mesh3d.js`): keep that look.
  `drawBeast(rd, id, x, y, o)` returns false while loading / unsupported / out of cells, so callers keep their sprite.
  `LOOKS` + `SUMMON_LOOK` in `beasts3d.js` map summon keys to model, hide, size (`k` = world units per model unit) and the clip
  state machine (idle, move, attack, hit, death); `petLook` does familiars; `drawHeroBack` the Dragon Knight's wings;
  `drawDkWings` / `drawDoll` / `drawFirebird` are Velscour's signature models by name. Hooks: `gfx/draw.js` drawActor, `game/pet.js`.
  Spell meshes: `spawnMesh({ mesh, x, y, vx, vy, spin, scale, life, tint, glow, layer, ... })` and `drawMesh(rd, mesh, x, y, o)` in
  `fx3d.js` (meteor, boulder, shard, crystal, blade, boomerang, ring, bone, or any model id).
  Signature spells in 3D: the Carrion Witch's Crow Swarm leads with the live raven (`crowFlock` in `spellfx/missile.js`), the Dragon
  Knight's Dragon Leap carries a fire spectre of the red dragon (`onLeap` in `spellfx/melee.js`), her breath raises the dragon's head
  (`dragonHead` in `spellfx/fire.js`); each falls back to the painted look when 3D is unavailable.
  The class signatures (sigs.js) use them too: the Carrion Witch's Hex Poppet is `voodoodoll` at her shoulder (`drawDoll`: a needle per
  pinned foe, clip jab<N> as it goes in, squeeze when the rot is burst, threads from each pin's bone point to its victim) and Voodoo Doll
  raises a spectral one over the target (`effigy`); the Ranger's firebird is `phoenix` (`drawFirebird`: circling in `fly()`, the stoop in
  `dive()`); the Dragon Knight's Dragonheart, Draconic Roar / Dragon Fear and True Dragon Form raise the red dragon as fire
  (`drawSpectre` in beasts3d.js: a dim body pass and an additive pass), her breath leaves from its `mouth` point, Wyrm Coil circles
  `whelp`s (`drawCoilWyrm`, `ORB_LOOK.dragon`). The Rogue's and the Ninja's steel (`drawSteel`): Rain of Daggers,
  Fangs of the Earth and Death from Above (`groundBlades` in classfx.js: 3D daggers up out of the floor, cut at it with `floor`), the
  Executioner's Blade (her own weapon grown huge, falling and standing in the ground: `drop({ model, hold })`), caltrops thrown to lie
  on the ground (`caltrops`), shuriken orbits. The player Ninja's katana is live in his fist (`src/gfx/ninjagear.js`, after Velscour's:
  ready stance, run and air poses, a cut through an arc per attack; `liveKatana` leaves it out of the composed image, sprites.js).
  (`src/gfx/spellfx/ground.js` is an empty stub: `ground_area.js`, `ground_kit.js` and `ground_nova.js` are not loaded by anything.)
  Held weapons in 3D (`src/gfx/weapons3d.js`): Velscour's three.js weapon designs (greatswords, katanas, stilettos: 150) baked by
  `tools/weapons3d/bake.mjs` (three.js at bake time only; `texavg.py` folds textures into colours) into `assets/models/held/<set>/NN.glb`
  (int16 positions, a mesh per region: metal / trim / grip / glow / gem / other; marker nodes tip, guard, grip, head, slot, l0, l1).
  `drawWeapon3D(rd, item, cls, x, y, { ang, len | unit, at, spin, tilt, floor, ... })` dresses the item's design in its palette finish and element
  (a model per look via `defineModel` in beasts3d.js) and returns false until it can draw. Used by the Death Knight's floating sword and
  Runic Obliteration, the Rogue's Deathmark blade and the one over her head, the Ninja's Zanshin cuts (sigs.js); `settings.weapons3d = false` turns it off.
  The Paladin's hammer (`hammer`, and Judgement's `hammer_light`: procedural meshes in meshes3d.js, Velscour's hammer3d.js prisms) tumbles in
  Blessed Hammer (`ORB_LOOK.hammer` in classfx.js) and any thrown hammer (`spin3d` in spellfx/missile.js); Judgement drops the hammer of light
  head down (`drop({ model })`). The Lancer's shields (`src/gfx/shields3d.js`, after Velscour's lancershields.js): four slabs built at load time
  from `assets/fx/lancer/spinning_<round|diamond|kite|tower>.png` (front/back caps textured, rim from the edge-on frames), `shield_<variant>`;
  his orbiting shields face out from the ring (`ORB_LOOK.tshield`, variant by skill: `LANCER_SHIELD`), Shield Throw turns upright as it flies,
  the Paladin's Blessed Shield is the round one thrown flat like a discus.
  Velscour's other class models (every one falls back to its painted piece; `settings.machines3d = false` turns the first three off):
  `src/gfx/machines3d.js` the Gunner's four turrets (summon keys `turret`, `flameturret`, `rocketturret`, `cryoturret`: `drawTurretActor` from draw.js; a stand and a
  head node turned by bone tweaks toward its target, barrels that spin, glowing parts as nodes named `<part>:<material>`; `turretMuzzle` is where its shots leave,
  skillrun.js), his Bombing Run biplane (`drawBiplane`, sigs.js) and the Rogue's / Ninja's steel (`drawSteel`: dagger, kunai, shuriken, caltrop, hook; hooked into
  spellfx/missile.js). Their GLBs (`assets/models/gunner`, `assets/models/blades`; `modelPath` in beasts3d.js) are baked from Velscour's three.js sources by
  `tools/models3d/bake.mjs`: paint in vertex colours (textures folded to their average), int16 positions in 1/1024 tile, a node per moving part.
  `src/game/skylance.js` the Dragoon's Sky Lances (sigs.js `dragoon`; mesh `skylance` in meshes3d.js, `drawLance`): the forged lances hang BEHIND him as two
  wings joined by a web of light (a calling's `back(rd, a, s)` is drawn in the `back` effect layer, under the actors), flare and leave for the sky
  (`launchWings`), and HEAVEN'S RAIN brings them down in the leaps' colours (`skyLance`: a thread of light down its path, the fall, standing in the
  ground cut at `floor`, breaking up together; `splinter`: the smaller spears that stick and burst). Spearfall's spears are the same mesh.
  `src/gfx/totem3d.js` the Totem Master's great totem (Velscour's mesh built in code per face order, top face first; wings are two hinged nodes, it rises by being
  drawn sunk with `floor`), drawn by his signature in sigs.js. `src/gfx/runeblade3d.js` the Death Knight's five Runeblade skins built at load time from Velscour's
  painted views (`assets/fx/runeblade/`), worn by his Rune Weapon summons (`runeweapon`; skin by his level / 10, palette every 50). `chakram` is a mesh in meshes3d.js.
- Spell shaders (`src/gpu/fxshader.js`, inside the one sprite pipeline; see them all at `/fxlab.html`, the effects board): an instance whose `add`
  is `FXS` or more is a procedural effect worked out per pixel, kind `FK.*`: `fire` (a tongue), `wall` (a body of fire on the quad's bottom edge),
  `blast` (a fireball by age: swelling, torn open, soot), `puff` (a rolling lump: fire drawn additive, smoke drawn as matter), `sigil` (an engraved
  circle with a turning star; add 0 = its ink), `frost` (a six-armed burst that grows), `orb`, `ring` (a torn shock front), `pillar`, `ice` (reads
  the baked shape as its cut and facets: depth, fractures, trapped air, a glint; only for cold tints, the same cuts are stone and bone).
  Old shapes are rerouted by name (`SHADE` in gfx/fx.js sets `region.shade`; `rd._shade`), so every look that draws a tongue, puff, rune circle,
  crystal or pillar gets the shader; new looks call kit.js `shade(rd, FK.x, x, y, w, h, rot, col, a, add, prm, seed, col2)`, `fireball()`,
  `frostBurst()`. Settings > Spell effects off (or `rd.fxShade = false`) draws the baked shapes; Low quality keeps puffs baked (`rd.fxLow`).
  Draw order (game.js render): sky, far, `sky` effects, terrain, `back` effects and back particles (so circles, scorches and frost lie ON the
  platforms), `mid`, actors, front props, then the `top` effects and front particles (never hidden by foreground dressing), light pass, `over`.
- `src/gfx/doll.js` Settings > Paper dolls (`G.settings.paperDoll`, ON by default; `dollOn()`): painted figures (heroes, monsters, NPCs, sprite pets)
  are cards that swing about their upright axis when they turn (`dollTurn`: a spring on the angle, kept in `a._an`; the x scale is its cosine, the
  skew `PITCH` of a card seen from above its sine), all inside the one affine of `drawActor`, so outlines, afterimages and gear effects follow.
  `draw.js` poses: `lean` is a shear (feet planted, head goes), `rot` turns about the feet; `f` = facing, `art` = the way the picture was painted (`faceL`).
  Stairs: `Body.stepTo` puts the feet on the next tread at once and keeps the difference in `body.sy`, eased out at the flight's slope (`tickStep`);
  everything DRAWN uses `y + sy` (actors, shadows, tags, 3D summons, the pet's trail). Of a step up and a step down equally near, `nl` / `nr` take the one up.
- `src/gfx/geolines.js` Settings > Platform and wall lines (`G.settings.geoLines`, off by default): the collision geometry over the art
  (orange footholds / walls / map ends, blue ropes and ladders, purple portals).
- `src/gfx/lancerbanner.js` the Lancer's war banner (Velscour's cloth: verlet grid in Velscour px, K = 100/60 units each), rasterised on
  the CPU into an atlas slot per Lancer (`SlotPool`) and drawn as a sprite behind the hero from `draw.js`; it unrolls with `sig.n` (Valor).
  Art `assets/fx/lancer/banner_*.png` and `src/gfx/bannergen.js` (custom skins) are Velscour's unchanged. Fortunato sells Lancers a Banner Kit
  (bag item `type: 'banner_kit'`, not gear: `canEquip` is false) that opens `src/ui/win_banner.js`; the design is `char.banner`. Strangers' designs come from their names.
- The 50 painted war banners (and the Order's V): `src/data/banners.js`, written by `tools/banners/import.py` from a ChatGPT return zip. A Lancer
  picks one free on the Hero sheet (`U.openBannerPicker`, `actions.pickBanner`; `char.banner = { skin: id }`, a Studio design is kept in `char.bannerOwn`);
  most strangers fly them (`designOf`). They are world art too (`assets/env/px/banners.webp`, `bannerProp(id, 'wall' | 'pole')`): `AREA_BANNERS` gives each
  area its houses, a map overrides with `banners: [ids]` or places single ones with `flags: [{ banner, on, at: 0..1, up }]` (last pass of `placeProps`).
- `src/gfx/herolook.js` the hero compositor ported from Velscour (armor recolour by palette, helmet fit,
  held weapons in the fists) — uses Velscour's `assets/sprites/gear` + `held` data unchanged.
  Settings > High-resolution heroes (`G.settings.hiResHero`, ON by default; `hiResOn()`): `composeHero(..., art)` with Velscour's smooth 4x frames
  (`gear/<class>/hd/NN.webp`, `helmets*/atlas_hd.webp`, portraits `select/hd/`), on the pixel art's own grid, so fists, helmet fits, masks, feet,
  finishes and the grade are shared; a missing file falls back to pixel art. You at 4x, others 3x (2x on Low). Held gear (`held/hd/<set>_<rarity>.webp` + mask, `bigHeld`) is Velscour's
  own three.js designs rendered at 4x by `tools/heldhd/bake.mjs` (39 sets x 50, same pose, light and frame as the pixel bake); `smoothHeld` only when a sheet is missing.
  Their atlas slots are `smooth` (renderer.js filters them, minified with four taps; everything else stays sharp-bilinear). Looks compose one a frame (`queueCompose`).
  Armors 27-34 are Magitek (`look[3] >= 3`: gear rolled before keeps its old design). After re-copying gear from Velscour bump `V` in `herolook.js`.
  `sprites.js` sprite sources, `draw.js` the transform "animation" (bob, squash, lunge, cast, topple),
  `scene.js` terrain/far layers/props/facades baked per map from `src/data/themes.js`, `fx.js`, `text.js`.
- `src/data/velscour/` Velscour's own modules, copied as they are: classes, skilldata (684 skills as
  `"Name|kind|element|fx|mods"`), skills formulas, summons, taunts, town scripts. `src/data/game.js` re-exports
  them with this game's numbers (levels, monster scaling). `world.js` maps/areas/dungeons, `npcs.js`,
  `quests.js`, `themes.js`, `chatter_solo.js`, `chatter_convo.js`.
- `src/world/layout.js` seeded foothold generator (town/field/tiers/tower/cavern/arena/hall), `map.js` map runtime.
- `src/game/` `body.js` foothold physics, `actor.js` Hero/Mob, `combat.js`, `effects.js` + `skillrun.js`
  (the 23 skill kinds in side view), `brain.js` (monster AI, platform graph, hero Bot), `director.js`
  (auto-play), `social.js` (the 250 simulated players, guilds, chatter), `quests.js`, `items.js`,
  `actions.js` (everything the UI can ask for), `game.js` (loop, travel, dungeons, save: one localStorage
  entry per hero, `velscour_hollowbound_v1:<slot>`; `game.heroes()` lists them for the title's hero select).
- `src/game/raid.js` boss encounters (after Velscour's docs/RAID_MECHANICS.md): per-boss scripts (`SCRIPTS`, keyed by bestiary id;
  field/breach bosses get a lighter `fieldScript`) with life-threshold phases and a timeline of abilities, one cast at a time with a
  cast bar (HUD under the boss bar). Mechanics: soak, spread, drop (pools to the edge), frontal, beam, nova, wave (jump it), pull,
  flood (climb a ledge), collapse (floor and ledges), rain, adds (a warder makes the boss immune), kick (a break bar sized to the
  party's DPS), stacks on the boss's swings (tank swap + Font of Mercy), enrage timer, EXPOSED burn windows. Warnings go out as
  `emit('notice', { head, rest, kind })`. The Bot reads `planFor(h)` / `focusFor(h)` / `stepOk(h, x)`; floor telegraphs draw in the
  `mid` effect layer (after the terrain, before the actors). Damage is a share of the hero's life (`hit(..., { raw: true })`).
- Gear: 15 slots (`SLOTS` in `game/items.js`; a *kind* such as `ring` fits several slots: `slotsFor`, `bestSlot`, `rivalOf`, `wornIn`; never
  read `equip[it.slot]`). Items have `sock` (gems `{ g, t }` or null), `ench` (`{ id, lv }`), `plus` (to 15, starmetal from +10); `itemStats(it)`
  is the total. `data/bling.js` has the 12 gems x 5 grades, 12 scrolls, the tempering steps and the radiance thresholds; pouch `c.gems`, `c.scrolls`,
  `c.metal`; looks `c.skins[slot]` (a kept item, or `hide`; `live` = the worn piece's effects). Draw a hero from `shownEquip(data)`, never from `equip`.
  The bench is `ui/win_forge.js` (`U.openForge(id, tab)`).
- Storage: `c.stash` is ONE chest, opened at the storage chest that stands in every town and the Charterhouse (`M.chests`, placed by
  `anchorsFor` in layout.js; a map's `chest: { at }` asks for one or moves it) and by the three keepers (NPC role `storage`). The chest is bm's
  animated model (`src/gfx/chest3d.js`, `assets/models/props/chest.glb`, clip `chest_lidAction` driven by `ch.k`; a plain box without 3D).
  F at it: `actions.openChest` -> the dialog's storage view. Both grow for gold (`STORE` in actions.js: bag +8 a purchase, ten times, from 400;
  chest +20, twelve times, from 500; `c.bagUp`, `c.stashUp`, `stashMax()`; the bag's `+` button works anywhere). `spare()` is what Sell junk
  keeps that is no better than what is worn; `stashSpare` stores it. Auto-play (director.js): buys bag room when the bag is tight and gold
  allows, goes to town when it is full, sells junk, walks to the chest and stores its spares (`useChest`), enlarging the chest when it fills.
- Gear effects (`gfx/bling.js`): shader layers (`gpu/blingshader.js`, one instance a layer, code = kind, part, channel, strength) over each piece's
  distance field (`gfx/blingmask.js`, made with the hero's sprite), then stateless sparkle patterns on the piece's spots (`PATTERNS`, one per
  gem), then radiance (rings, orbs, crown) from the whole outfit. They are overlays: the recoloured gear art itself is untouched. A layer covers
  as well as adds, and a figure has a light budget (`specOf`), so a veteran in full finery never burns out to white: keep it so, check the
  `classes` sheet. Settings > Gear effects: Full / Subtle / Off (`settings.bling`).
- Levels go to 500 for everyone. The maps end at 100 (the Throne Above): past 102 the Director hunts the Eternal Breach (mobs at the hero's level; `mobLife` grows
  with the gear past 60). The roster is 170 locals and 80 veterans (41-500); veterans level-sync to the player + 5 in a party.
- The Hulking Castle Knights (Velscour's `knightsroster.js`; bestiary group `hulking_knights`, ids `phx_hk_WW_NN_*`): 50 knights in
  five liveried wings (WW 01-05) and 50 boss knights in five castles (06-10). `tools/gen_bestiary.mjs` gives each one its size (a knight
  stands as tall as its art, 1 px = 1 unit, 122-144; a boss 0.87 of its art, 219-251), a temperament of its own (`man_at_arms`,
  `halberdier`, `lancer`, `maulman`, `bulwark`, `arbalester`, `duelist`, `flailman`, `knight_lord` in the bestiary's `archs`) and a kit
  read off its weapon brief (the row's 16th column, `def.kit`): `moves` (two `special` cases in brain.js; the knights' own are `hook`
  pulls, `sweep` both sides, `bolt` one heavy shot down a marked line, `guard` 70% less harm until somebody stands behind it, `ram` a
  charge down the foothold, `thrust` a lane), `reach`, and for bosses `mech` (the two raid mechanics of its light fight, `knightScript`
  in raid.js, used on field maps and in the Eternal Breach where every third boss is a boss knight). `def.guard` makes them attack on sight.
  Where they live (world.js): Inner Thornwall, through the Great Keep's Inner Gate: the Lower Ward (`ward_1` the hub yard, `ward_2`; 30-31),
  the Armoury and Forge (`armoury_*`, 32-33), the Ancient Library (`library_*`, 34-35), the Conservatory and Menagerie (`conservatory_*`,
  36-37), the Sanctuaries and Ossuary (`sanctuary_*`, 38-39): each map four of the wing's knights, one as elite, one servant creature and a
  field boss. Strongholds: the Crimson Barbican (32), the Hammer Hall (34), the Book Vault (36), the Drowned Menagerie (38) and the raid
  the White Aisle (40): rooms two and three (raid: one and two) hold a captain (a mid-boss: a script with `hp: { dungeon, raid }` below 1),
  the last the house's champion (five full scripts in raid.js). A few stand in the old castle too (Siege Camp elite, Outer Bailey and
  Forge Cellars field bosses, Gatehouse / Vault / Ossuary rooms, captains in `gate_2` and `vault_2`). The main quest runs on from
  `q_ossuarch` through `q_inner_gate` ... `q_white_aisle` (30-40). After changing any of it: `check_content.mjs`, `check_knights.mjs`
  (look at the sheets), `check_raid.mjs knights`.
- The Far Road (`src/data/world_far.js`, `npcs_far.js`, `quests_far.js`, `src/game/raid_far.js`; spread into world / npcs / quests / raid): through
  the Postern, ten lands built from the biome kits (Drowned Bell Marsh 41, Thornreach, Underbloom, aqueducts, Saltwind, Stormcrown, Hoarfrost,
  Ashwaste, Cinder, Starless; to 56), then Velscour's Castle (`velgate`, `velhall`, `velchapel`, `veldungeon`; 57-60). Seven strongholds and the raid
  `throne` (The Empty Throne, 60), each with two captains (a mid-boss script) and a scripted end boss. The main quest runs `q_postern` ... `q_empty_throne`.
  Theme fields they brought: `kits` / `dress` (`velscour.hall`, `velscour.pillars`), `tex` (castle textures by name, `kitTex`), `grand` (windows and hangings
  in tiers on a hall's high walls), `bays` (spacing of the tall back-wall pieces), `water` (standing water, `drawWater`), particles `storm`. Map fields:
  `theme` (overrides the area's), `stage` (props set by hand, see `thr_boss`), `open` (an arena without its centre block). In `kits.js`, GROWN / SHELVED /
  FEET hold what the cutter cannot know; `known` facts about a piece go there. No prop that looks walkable (arcades with a railed top, wall walks) goes into PROPS.
- Art-built set pieces (`src/data/kitwalk.js`, written by `tools/kits/walk.py`; `layout.js` ART pieces): a kit's sagging bridges, stairs, ramps and
  lifts are not level, so a layout that uses one is built to the art's own measure and lays short level treads along its measured deck
  (`Builder.walkArt`, `lift`): `ravine` (a pit cut to a rope bridge's length, two with a rock stack where there is room), `overpass` (the kit's
  stairs up each lip to a deck over a sunken lane; the deck is as high as the art climbs), lifts as the hanging landings of a `well` tower
  (chains to what is above), nets as every other rope (`netCanvas`). They fall back to `chasm` / `gully` / plain landings where a map's kits have
  no such piece. `geo.arts` is what the scene draws (`p.art` footholds are not drawn or propped). One kit a map: `kits` on a map or an area
  overrides the theme's (`kitsFor`), so a place is one carpenter's timber or one mason's stone (`KIT_OF` in world.js for the old lands).
- Acts II and III (`src/data/world_act.js`, GENERATED by `tools/gen_acts.mjs`: edit the plan there; `npcs_act.js`, `quests_act.js`, `game/raid_act.js`):
  the Sunscorch (61-76: Sunscorch Oasis by packet boat from Lanternless Quay, the oasis, caravan roads, salt and glass, dunes, the Red Erg, the
  Necropolis of Kings, the Great Pyramid, the Star Vaults), then Bellmourn (77, a town in snow, by caravan and by the Hoarfrost road), the Frozen
  Peaks, the Sky Docks and the Firmament, the Sill, City State Phobos district by district west to east (83-90; the Pennyless `ph_haven` is its
  hidden town) and Castle Velscour's ten wings to the Throne Above (91-100). Every field map keeps the ten creatures of one bestiary sheet (nine
  walk it, one is the elite) and `boss.rota`: the lords who hold its court in turn (map.js `spawnAt`), so the whole bestiary has a home (the tool
  prints the census). 21 strongholds and 7 raids; `ACT_BOSSES` are their captains and bosses: the signature fights are written in `raid_act.js`
  (`ACT_SCRIPTS`), the rest are built from the creature's element and name (`actScript`). A script's `morph: [null, id, id, id]` turns the boss into
  another creature at each phase (Lord Velscour's four forms in each of his three battles). Their themes are `tools/themes_new/acts/*.py`
  (26 of them, on the topper kits, strips, materials and prop sheets the older lands left unused) and base.json; towns have `facade.style`
  (`timber` Herrington, `adobe` Sunscorch, `alpine` Bellmourn, `tenement` Phobos: scene.js `facades`). Far layers gained `dunes`, `pyramids`, `city`,
  `peaks`, `clouds`, `palms`, `masts`, lit windows in the distance (`glow`) and a cloud bank behind every open-air skyline.
- What holds a platform is cut from the platform's own art (`src/data/kitpiers.js`, written by `tools/kits/piers.py OUT`; `gfx/kits.js`). The owner's rule,
  from their mark-ups: a pillar stands under every corbel, bracket, pendant end and statue pier, and it MATCHES the platform in style and colour.
  `PIERS[id]` = what a piece stands on ([x, w, yb, sh]); `MOUNTS[id]` = where a pillar belongs ([x, yb, w, kind]: 0 a corbel or bracket, the pillar
  behind it; 1 an end that finishes in a pendant, the pillar over it); `POST[kit]` = the kit's cleanest pier shaft. `sliced` / `modular` carry every
  plain pier down to what lies under it and stand a pillar of the piece's own pier shaft (`refOf`) under every other terminal; nothing of a piece
  shows below the surface under it (`clip`). Separate posts, stepping blocks and stair masses are built from the pier of the piece the map is
  mostly made of (`postRef`, `post`, `mass`), in the ledge's own light, so timber stands on timber and gothic stone on gothic stone. `GROUNDED`
  pieces (the mill's waterwheel deck) are used standing on the ground only. A block stops short of a structure whose art reaches into it.
  After a kit re-bake: `piers.py OUT` and look at the sheets (green = piers, blue = pillar seats, yellow = the kit's post).
  Matching, as the owner marked it (style AND colour): `piers.py` also measures each piece's material (`MAT` deck and body, `LOW` what it is under
  its deck with its colour, `PMAT` its piers), body colour `COL`, a solid block of its body (`BODY`), its thickness and every usable shaft of a kit
  (`POSTS`). `KitSet` keeps a map to ONE family (timber or stone; hybrids such as a stone arch under a plank deck leave when pure pieces remain) and
  to one colour of it, and `refFor(q)` gives a piece its pillar: its own pier, else its own body, else the kit's nearest shaft of the same material.
  Stone pillars are at least 36 wide and stand on a plinth. Masonry bears only on the ground, on an arcade of three piers or on a ledge with a pier
  of its own under the spot (`carries` in scene.js): through a plank deck or a thin shelf a stone pillar passes down to what can take it.
  `BANKED` pieces (built into a bank at both ends) are bridges only; `GROWN` clods and `GROUNDED` pieces stand on ground only.
  A tier that carries another (something stands on it within a storey: `room < 260` in `KitSet.ledge`) is an arcaded piece, never the thin
  modular run; a ledge no piece of the kit fits is a plain `slab` cut from the map's own courses with its deck on top (never the theme's
  topper beside kit art). A timber piece takes a pillar only from timber (`BODY[id][4]` is the block's own material: w, s or x mixed).
  In the last pass a pier of the tier above that lands in mid span gets a post right under it, and no run between supports is over ~380.
  A pillar block is cut clear of cloth (no banner or pennant in a shaft); pendants in a close row take a pillar a stride apart, as corbels do.
  Sunken lanes and pits (`p.sunk`, `p.pit`) get an earth backing so nothing of the far band shows floating in them; stepping blocks draw before the ground band.
- Nothing hangs in the air (`scene.js supports`, last pass): a ledge the layout's own support left unheld (earth and rock clods included) gets,
  in order, a brace where its end is built into a wall or cliff, posts to what lies beneath wherever one stands clear, chains from the ledge
  above or an interior's ceiling, and failing those a post under its middle; a deck between two banks at its own level is a span.
  One kind of climb a map (`layout.js th.climb`, `geo.climb`): all ladders, all ropes or all nets, never mixed. `check_supports.mjs` proves both.
- Playing by hand (`src/game/game.js` `dodge`, `DODGE`; `combat.js` `HAND`, `perfectDodge`): the roll is a short dash with `inv` for its length
  (`P.dodgeT`, `dodgeCd`; action `dodge`: Shift, right stick left / right or L3, the touch Roll button); a blow that hit() turns away mid-roll is a
  perfect dodge (the roll comes back, a `_riposte` buff of +40% damage for 4 s). Kills with auto-play off pay `HAND.xp` / `HAND.gold`, a flawless
  streak `HAND.streak`. The Bot never rolls: the edge belongs to the hands. Experience falls off steeply once you are two levels over a creature (`lvlPenalty`).
- Deeds (`src/data/deeds.js`, `src/game/deeds.js`, `src/ui/win_deeds.js`; key H): long goals read from a snapshot of the hero (level, quests, places,
  the tallies in `char.st` kept with `bump()` / `top()`, the bestiary by family). Earned ones are `char.deeds` (id -> when), the title worn is
  `char.title` (a deed id; `P.title` is drawn under the name). Ids are saved: never rename one. A hero from before deeds is paid for the past in one line.
- Hints (`src/game/tips.js` `tip(id)`, `tickTips`; `src/ui/coach.js`): a card the first time something comes up, once a hero (`char.tips`), naming the
  controls in hand (`{action}` in the text: keys as bound, pad glyphs or the touch controls). A tap anywhere on the card puts it away, and the
  next waiting card comes `GAP` seconds later (at once, it looked like the tap had missed). The HUD's menu row grows with the hero (`MENU` in hud.js:
  a button appears when its window first has something to say and glows NEW until opened; the keys always work).
- Loot: quest spoils fly to the hero from anywhere, and on auto-play so does everything in sight (`tickDrops`: a ranged hero never walks over what
  falls on the next ledge, and unpicked spoils used to stall collect quests). `char.lootRule` (bag window, Sell on sight; 1 for new heroes) sells finds
  below that rarity that are no upgrade as they are picked up (`sellsOnSight`). On auto a full bag walks to town and sells (director.js).
  Collect quests ask for what their text asks for (six tokens, not thirty); a miss makes the next drop likelier (`a.miss`), and what a quest sends
  you after respawns sooner (`Q.wants`).
- Keys (`src/core/input.js`): `KEYMAP` is live, the player's own bindings (`rebind`, `resetKeys`, stored under `velscour_hollowbound_keys`) laid over the
  defaults; print a key with `keyLabel(action)` / the HUD's `keyCap(action)` (never a literal letter), and call `U.paintKeys()` after a change.
  Heroes travel as files: `game.exportHero(slot)` / `game.importHero(text)` (Menu, the title's hero list and its Import a hero link). `actions.respec()`
  gives back every spent skill point (free once, then gold).
- Auto-play roams (brain.js, director.js; measure with `check_roam.mjs`: about 2-4 climbs a minute, a third of the time off the ground). The Bot remembers
  when it last stood on each foothold (`seen`, `stale(p)`): out in the open `pickTarget` is drawn to quarry on ledges not visited lately, and every
  10-20 s a hunting hero climbs to one (`vantage`, `exTo`; fake players too, less often; never in dungeons, the arena or a boss fight). Crossing a
  field map the Director sometimes goes up for a look first (`look`). Quests: what can be done on the map in hand comes first (hand in, take
  EVERY quest on offer there, work the steps that are here), then the same further afield; there is no limit to the quests held.
- Creature life (`src/game/mobplay.js`, `src/data/gaits.js`; called from brain.js `tickMob`; open-world creatures only: not bosses or their adds,
  not the Hulking Knights, not dungeons or raids; every system has a switch in `MOBPLAY`, `?mobplay=0` / `?mobplay=-toss,-burrow`). The governor first:
  a hero hands out attack tokens (`token`: two blows, two shots, one heavy move at a time, two heavies once three hunt one hero; an elite has a lane of its own;
  claimed when a creature commits to closing in, held through its blow and recovery, then it waits its turn), so a creature without one circles at a
  distance facing you (`postureDist`; below 40% with three on you the pack smells blood: `capOf`, `blood`); every blow is followed by a
  recovery (`recover`: 0.4 s, heavy 0.7-1.0 s; it slumps, cannot act and takes +25%); no more than six creatures hunt one hero (`crowded`: sight, alerts, roar).
  The tell is drawn from `windup` / `windup0` (draw.js: rear back to a peak at 70%, hold, release). Gaits (`gaitFor`: arch first, then temperament; `GAITS`
  holds the numbers): stalker (circles, feints), skitter (bursts and dead stops), hopper, shamble (stall and surge), lumber (heavy, hard to shove, big ones
  throw small friends), guard (stands between you and its shooters), kite (leaps back with a shot), blink (once a fight), hover (above you, down to strike),
  swoop (a pendulum through you), burrow (a mound along the floor, a ring, an eruption: `hidden` makes it untargetable through `enemyOf`), perch (stone
  gargoyles, birds), sway. One action state at a time (`m.act`, `ACT`: doze, perch, wake, feed, meet, cower, flip, burrow, down, lift, carried, thrown,
  dizzy, channel; each with a hard limit). `extra()`: a throw at a quarry out of reach (`tossOf`, after 2 s, its landing marked), a shove, a ground wave (danger
  `jump`: the Bot hops it), the mender's channel (any blow breaks it; the Bot goes for menders: `priority`). Interplay: alerts (depth one, two kin, one '!'),
  cower at low life, fear when an elite falls, exploder dominoes (friendly fire, credit through `tagged`), skeleton heaps that get up (`G.mobHooks.cheat`),
  slimes that split (children carry nothing: `a.child`), scavengers feeding on what died (`remains`), creatures that lost their quarry walk home (brain.js
  `evade`). Touch damage is full only when a creature throws its body at you (`bodyBlow`), so the danger comes from blows you can see coming; the Bot answers
  a telegraph a human beat late (`Bot.react`, `Bot.tele`: 0.25-0.45 s, 0.15-0.3 s when low; one in five not at all when healthy). Overhead thoughts: `actor.think(ch, t)`, drawn by draw.js `drawGlyph`.
- The other players' habits (`src/game/folk.js`; `FOLK` switches, `?folk=0`): out of a fight a stranger stops and types before it speaks (social.js `say`
  -> `typing`), goes AFK now and then, has a favourite skill (`habits`, from its seed), bunny-hops if that is its way, misses a jump ("oops"), walks over to
  pick up what it killed, sits to rest instead of drinking for free; calls for help and one stranger comes; a healer stands a fallen stranger back up (claims
  the body, 90 s); two of a level team up for a while; a rude one pulls three at once and, once a map in ten minutes, runs a train past you to a door
  (`startTrain`; its creatures stay on it, then walk home); in town they show off, dance, wave at you, spar while others watch.
- Danger (tuned so a hero left on auto-play at its own level dies now and then; measure before changing): a plain creature's blow is a tenth of a
  typical hero's life (`mobDamage` in data/game.js); a creature that has been staggered keeps its feet for `POISE` seconds (combat.js), so a hail of
  hits cannot hold it helpless and it gets its own blows in; a draught cannot be drunk again for `POTION_CD` seconds (game.js; the HUD sweeps it).
  After changing any of the three: `check_raid.mjs`, `check_levels.mjs`, and an auto-play run at a few levels counting deaths (`check_mobs.mjs`; before the
  creature-life pass 97% of what an own-level hero lost was touch damage; now most of it is telegraphed blows).
- The skin (`css/skin.css`, loaded after `game.css`: game.css is where things are, skin.css what they are made of). The metal is bm's painted UI
  kit re-forged by `tools/ui/forge.py` into `assets/ui/hb` (never hand-edit those): every frame rebuilt from a strip of its own edge with rows
  cut out of the band (`cut`, `mitre`), brass regraded to the logo's tarnished bronze and garnets to embers (`regrade`), the divider's star stud
  reused as THE ornament. The look's rules head skin.css; keep them: a frame is a 7px lip and bead line (`--hb`, `--hb-plain`, `--hb-grand` with the
  fleuron for modals and talk), a button is a chamfered plate (`plate` / `plate_on` lit / `plate_red`), whatever holds a picture is a riveted
  socket (`slot`), round things are the spiked `ring` or the gemmed `boss`, a switch is a socket with or without an ember, parchment (`paper`) is
  only for words handed to you (the hint card). No pills, no rounded corners, no glow that is only a CSS shadow. After a change: `tools/shots/ui.mjs`.
- The specials (`src/game/specials.js`, `src/ui/specials.js`; after Velscour's MADNESS, SMITE and Hearthstone): three round buttons over the menu
  row (actions `madness` R, `smite` Y, `hearth` U; shown from level 3). Madness fills with kills and time in the wilds (`char.madness`), then 30 s of
  double damage and half again the speed (buff `_madness`). Smite fills with kills (`char.smite`); arm it and click or tap where it falls (pressed
  twice: on your target), a share of a creature's life (`SMITE.pct`). The Hearthstone (`char.hearth`, a new hero's is ready): stand still 1.8 s and
  you are in the last town you walked through (`char.hearthHome`), and from there once back to where you left (`char.hearthBack`, ten minutes).
  Auto-play never presses them, as it never rolls. The canvas `pointerdown` in ui/specials.js is the one place the world is clicked.
- Vermin (`src/game/critters.js`; Velscour's gilded critters turned: `tools/critters/bake.py`): at most two a map, one every 50-95 s, never in
  town. Charred black with coals that beat red, they scuttle the ledges in fits and starts, make for the nearest ladder or rope and climb it
  (`ropesOn`, `walkNext`), bolt from the hero and are gone in half a minute. A click or tap catches one from anywhere; so does running it down by
  hand (never on auto-play). The Cinder Mite pays gold, the Gravetick and the Widow Moth a share of a level. `loose(key)` puts one beside the hero.
- The phone HUD (`src/ui/touch.js`, the last block of css/game.css; landscape only): edges only, the middle is the game. Top-left the status plate
  (the desktop `#bar` moved there), top-right the minimap with gold, chat, AUTO and one menu button (`#ttop`, class `tq`; `.tt` is the tooltip) that
  opens the HUD's menu row as a sheet of labelled tiles (`body.menu-open`); chat is hidden until asked for; bottom-left the floating stick; bottom-right
  attack with four skills on an arc, jump, roll, the two flasks, the page toggle, and a hand button only while there is something to talk to or
  take (`body.can-act`). Fight controls are 44px or more with 8px between them; Menu > Touch button size scales them (`settings.touchScale`).
  Held upright the game stops under a turn-your-device screen (`G.rotated`, `#rotate`); the manifest asks for landscape and the first touch tries
  full screen and an orientation lock where the browser allows.
  On touch the top row never moves: the notice bar's lane is kept free all the time (`--tkh` stays at the bar's height, ticker.js `lay`;
  on desktop it still slides down under the bar and back). Taps (`src/ui/tap.js`): every button and card of `#ui` is clicked when a touch
  lifts on the spot it went down (`MOVE` px), not by the browser's own click, which iOS never makes while another finger is down (a thumb
  on the stick) and drops when a finger rolls; that click, if it comes, is swallowed. Text fields, the stick and the fight buttons (`.tb`,
  which act on the touch itself) keep the browser's handling. Check: `node tools/check_taps.mjs` (needs the server).
- Sound (`src/core/audio.js`; hear it all at `/sounds.html`, the sound board): Velscour's recordings where it has them, the rest is this game's
  own and none of it is an oscillator beep. `src/core/foley.js` makes each sound from a small physical model (struck oak, iron, bone, a cast
  bell, parchment, throats with formants) as plain arithmetic on sample arrays, rendered once into a buffer (`FOLEY[name]` = takes and peak
  level) and played like a recording; the same code runs in node for `check_sounds.mjs`. The palette is the game's voice, keep to it: the
  interface is dry oak and parchment, coin and steel are small iron, omens are one bell in D, magic is breath, glass and throats.
  `src/core/sampler.js` is the harpsichord (`assets/audio/inst`): the Bard's notes (`sfx('note', { rate, touch })`) and the game's answers to
  quests, levels and rare finds (`SEQ` in audio.js, in D: minor while there is work, major when it is done). `audio.scene(kind)` (map.js) picks
  the room every world sound rings in (one convolver: open / hall / cave; a sound's share is `rv`, the interface stays dry) and what `step`
  lands on. A creature falls with the sound of what it is made of (`bodyOf` in combat.js: `mob_die_bone|flesh|stone|spirit|metal|chitin|beast|slime`).
- Music (`src/core/audio.js`, after bm's `src/music.js`; files `assets/audio/music`, bm's whole pack plus Velscour's four songs, listed in
  `assets/audio/audio.json`): `MUSIC_FOR` maps an area kind to a set in `SETS` (town, open, wood, fells, grim, castle, under, abyss; `title` loops
  "Frozen Hearts"), played a track at a time, shuffled, with a 7-20 s quiet between and kept across maps of the same set. `game.danger()` feeds
  `audio.combat()` every frame: two foes on the hero (or one and it was struck; a boss counts two) bring in the action tracks over the place's
  track, which parks and resumes where it was 7 s after the fight. Stingers `audio.sting()`: `found` a new map, `bells` a new town (the bells are
  "Orthodox Church Bells Ringing", Free Sounds Library, CC BY 4.0), `fell` the hero's death, `triumph` a boss felled or a quest done.
- `src/core/loop.js` the frame loop: fixed 1/120 steps on requestAnimationFrame; a Web Worker ticker keeps stepping
  (without drawing) when the tab is hidden or minimised, and time the page spent frozen (mobile background, sleep)
  is replayed fast with sfx hushed (`G.clock.away`, HUD "Catching up" with Skip, capped at 30 min).
- `src/ui/` DOM HUD, windows and touch controls. The UI reads `G` and `G.events` and calls `G.game.*`.
  `ticker.js` the notice bar across the top (ported from Velscour): toasts ride it, and any module can
  `emit('notice', { head, rest, kind })` with kind `warn|quest|loot|auto|info` (warn = red bar + flash, max once per 5 s).
  `padnav.js` the gamepad in menus (spatial focus ring, A/B/Y/LB/RB) and the `body.pad` glyph hints; the pad's
  gameplay mapping, deadzone and `rumble()` live in `src/core/input.js` (`pollPad`, `PAD_GLYPH`).
  `touch.js` floating stick, the right-hand button arc, iOS gesture guards (no pinch / double-tap zoom / rubber-band).
  `title.js` the title, hero select and class select (css: "hero select and class select"): a grid of cards beside a sheet whose foot (Back, the
  name, Begin / Play) never scrolls. `fitGrid` sizes the cards so all of them show where they can (`--cw`); a name too long for its place is a
  `mq()` that `fitNames` runs to its end and back; a window narrower than 760 gets the cards as one sideways strip. The name box starts
  empty and Begin refuses an empty name with a line saying so (`warn`). Check with shots at 1600x900, 1024x600, 844x390 and 640x360.
  `titlefx.js` is the title's atmosphere: one WebGL2 shader (storm sky, moon rays, ruined keep, graveyard, rolling fog,
  a wisp that follows the pointer, eyes, lightning that also lights the logo); `HB_TITLEFX.strike()` / `.eyes()` to test.

## Grave Hand (`poker/`)
A second, separate game on the same art: a portrait card duel, served at `/poker/` (dev: `/poker/?cls=wizard&ch=2&row=6&gold=300&fast`).
Its own design, not a port of anything: you and a foe share one deck and a 5 x 5 Slab, lay up to two cards a turn on any empty stone, and whoever
lays the fifth card of a row, column or long diagonal strikes with that poker hand (Attack x the hand); the line then burns away. Three or more
of a suit in a struck line wake its rune (Blades rend, Embers burn, Tides chill, Graves leech). A run is five chapters of eight stops
(fights, a champion, camp, pedlar, shrine, the land's lord) with six callings, a weapon, an armour and three charms.
- `poker/src/cards.js` deck and `evalLine` (Hollow cards are wild), `battle.js` the rules as pure functions returning events (`place`, `endTurn`,
  `redraw`, `useSkill`, `peek`; `think` / `autoTurn` are the foe's wits and the headless player), `data.js` callings, items, traits, chapters
  (creatures come from `assets/bestiary.json` by group / sheet), `run.js` the road, foes' numbers (`mkFoe`), spoils, shops, `main.js` every screen
  (DOM only; the Slab is moved by the battle's events as they play), `audio.js` (the main game's foley + music pack).
- `poker/css/poker.css`: 1rem is a 39th of the play column (`fit` in main.js), so sizes are tenths of a 390-wide phone; cards are sized in em.
  The metal is `assets/ui/hb`, as in skin.css; the same rules of the look apply.
- Pictures: creatures from the bestiary sheets, heroes `sprites/select/hd`, weapons the held-gear icons (`HELD` in data.js), charms the goods and gems
  (`GOODS`), skills a cell of `ui/skills/<class>_skills.png` (`icon: [col, row]`); the pedlar and the chests are cut from a Velscour checkout into
  `assets/poker` by `python3 tools/poker/import.py /path/to/velscour`.
- Save: one localStorage entry, `velscour_gravehand_v1`. `window.GRAVEHAND = { G, BT, RUN }` is the debug hook.
- After changing numbers: `node tools/check_poker.mjs` (the auto-player is a perfect reader of the Slab; it should win most runs, not all).

## Rules of thumb
- World units: the hero is ~100 tall; Velscour tiles are 62 units (`TILE`); Velscour creature heights ×1.8.
- Art has no animation frames (slimes excepted): all motion is transform-based in `gfx/draw.js`.
- Never recolour or refit hero gear by hand: change data in Velscour and re-copy.
- Environment art is the side-view set in `assets/env/new` (cut from `assets/newgfx`); do not put isometric props back.
- **Environment art style is the owner's call; do not change it unasked.** Tiles, topper kits and materials are drawn
  exactly as made, straight from their source sheets (`assets/env/new`, `assets/newgfx`; `tools/themes_new/refs.py` only
  measures them). Props and ladders go through "filter A" (`tools/themes_new/pixel.py`), which the owner picked from
  side-by-side previews: redrawn at ONE pixel per world unit (the heroes' pixel grid), crisp alpha, a 48-colour palette of the
  sprite's own colours, packed in `assets/env/px` and drawn doubled with hard pixels (`up`). An earlier bake that went
  coarser (2 units per pixel, 22 colours) and regraded/darkened the art was removed by the owner as a visual downgrade:
  never go coarser, cut the palette further, regrade, tint, outline or rim-light the art without showing the owner a
  before/after first. Change heights/placement in `spec.py` and re-run gen.py.
- Heroes get a finishing grade when composed (`HERO_GRADE` in `src/gfx/herolook.js`: deeper blacks, a gentle S-curve, +20%
  colour), also picked by the owner from previews because the class art read washed out. It runs on the finished image;
  the gear recolour data is untouched.
- Prop placement (`scene.js` placeProps): `floor` set pieces stand on ground only, `ground` pieces on any foothold they fit;
  nothing overlaps another piece, a ledge, a ladder, a portal or a townsperson; back-wall architecture may tuck its top
  behind a ledge; `wall` fixtures hang at one height on interior walls; `hang` lanterns drop on a chain from long ledges.
  Open-air themes repeat their tall pieces in a hazy parallax band behind the play space. Ledges are 3-slices of the theme's
  ledge art; ladders are one rung period of their art stacked from the floor up (no seams). Stone ledges stand on columns of the
  theme's stone down to what lies beneath (interiors hang them on chains where nothing does; earthy themes float); the
  little stepping ledges are solid blocks rising from the floor. Props treat columns and blocks as solid.
- Spells leave from the weapon tip (`muzzle()` in `skillrun.js`, from the held-gear data); dragon breath from the mouth.
- Assets under `assets/` come from the velscour, bellmourn and bm repos (see `tools/`); keep additions lean.

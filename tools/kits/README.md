# Biome kits: the "style lock" platforms, textures and set dressing

`py -3.12 tools/kits/import.py SRC` cuts the owner's sheets (SRC = the three unzipped packs) into `assets/env/kits/<biome>_<n>.webp`
and `src/data/kits.js`. `--only=marsh,ashen` re-bakes some biomes; `--sheets OUT` draws every sheet with its piece numbers.

* **No bleed.** `cut.py`: a piece is a connected run of hot (alpha >= 150) pixels; every fainter pixel belongs to the core it lies
  nearest to, and a crop is masked by that ownership map, so a neighbour whose box overlaps, and the sheets' haze, never come along.
* **By biome, then by type.** `spec.py` `BIOMES`: ten wild biomes (marsh, ashen, glacial, thornwood, saltwind, mycelium, tempest, cinder,
  aqueduct, starless), fifteen kinds of building (village, smithy, market, chapel, guard, mill, manor, tenement, river, crypt, charnel, necro,
  goblin, cult, keep) and `velscour` (the castle). Types: spans, plats, stones, arcades, mods, stairs, ramps, sags, lifts, nets, ladders, ropes,
  chains, vines, pillars, tex (castle textures: wall, iron, panel, frieze, floor, course), props.
* **The walk line is the DECK, never a handrail.** `import.py walk()` takes the first band deep enough to be a deck; where a balustrade is
  as solid as a deck the spec pins it (`0@50` = 50 units from the piece's top). After any re-bake look at `rails.py OUT` and `contact.py OUT`.
* Filter A as for every prop: one pixel per world unit, crisp alpha, the piece's own colours. Nothing is regraded.

In the game: a theme with `kits: ['marsh']` has its ledges, ladders, ropes and columns drawn from that kit (`src/gfx/kits.js`);
`dress: ['marsh', 'velscour.hall']` adds its set dressing. `?kits=marsh,river` tries kits on any map. Sagging bridges, stairs, ramps, lifts,
nets and arcades are library only (arcades because their upper arch would read as a ledge).

"""Classification spec for src/data/themes.js (hand-made by looking at contact sheets; see README.md).

Sprite codes:  e04#5 = env sheet 04, object 5 | a02#8 = acres sheet 02 | d13#4 = dng40 sheet 13 | x091#2 = dng100 sheet 091
Prop line:     "<code> <h> <layer> <on> <weight> [light] [head=<s>]"   light = a LIGHTS key; head = the lantern of a lamp
               post scaled by s about its hook (the source lanterns are torso-sized next to a hero)
Ledge/bridge:  "<code>" or "<code> ay=<y>" to override the computed walkable-top y (px inside the rect)
Tiles:         "s_005" (prefix of an s_ id) or "m_048_6" (set number + variant)
"""
LIGHTS = {'warm': [1.0, 0.78, 0.42], 'fire': [1.0, 0.62, 0.25], 'green': [0.45, 1.0, 0.35], 'amber': [1.0, 0.7, 0.3],
          'violet': [0.7, 0.5, 1.0], 'crystal': [0.8, 0.65, 1.0], 'pale': [1.0, 0.92, 0.7]}

# Prop lines: "<code> <h> <layer> <on> <weight> [light]". h = world height (the hero is ~100).
#   on: floor = big set pieces, ground platforms only | ground = any foothold it fits on | ledge = ledges only
#       wall  = fixtures mounted at one height on interior walls (sconces, windows, banners, crests)
#       hang  = short lanterns/cages hanging from a long ledge with walking room under them
# Every prop stands on its own: nothing floats, nothing needs a pipe or a beam the scene does not have.
THEMES = {
 'town': dict(
  ground=('s_005', 's_028'), ledge=('s_015', 'wood'), backwall=None,
  ledges='e02#16 e02#17 e02#18 e02#19 e12#16 e12#18 e12#19 e01#16', bridges='e01#6', ladders='e03#8', doors='e12#12',
  props='''e01#14 560 back floor 1 tag=landmark|e01#1 400 back floor 2|e03#0 320 back floor 1|e02#6 280 back floor 1|e02#14 200 back floor 1|e12#9 140 back ground 2
   e12#0 220 back floor 1|e12#3 220 back floor 1|e01#9 140 back ground 1|e01#8 70 back ground 2|e03#9 75 back ground 1|a04#9 55 back ground 1
   e02#0 170 mid floor 1|e02#1 200 mid floor 2|e02#2 100 mid ground 2|e02#3 55 mid ground 3|e02#4 60 mid ground 1|e01#4 172 mid ground 4 warm|e02#9 165 mid ground 2 warm head=0.6
   e02#12 150 mid ground 1|e02#13 50 mid ground 2|e01#0 150 mid floor 1|e12#2 140 mid ground 1|e03#4 140 mid ground 1
   x008#2 80 mid ground 2|a04#2 45 front ground 2|e02#3 50 front ground 1'''),
 'wilds': dict(
  ground=('s_022', 's_021'), ledge=('s_044', 'wood'), backwall=None,
  ledges='a01#9 a05#9 a05#1 a03#1 e03#15 e03#19 a02#1', bridges='e01#6', ladders='a02#8', doors='a04#7',
  props='''e03#0 320 back floor 2|e01#2 380 back floor 2|e03#1 160 back ground 2|a03#7 230 back floor 1|a03#5 160 back ground 1|a03#8 170 back floor 1
   e03#13 150 back floor 2|e03#14 150 back floor 1|a01#8 200 back floor 1|a05#8 200 back floor 1|a04#6 140 back ground 1|e03#6 75 back ground 3
   e03#5 75 back ground 1|e03#7 75 back ground 1|e03#9 80 back ground 1|a04#5 120 back ground 1|a04#3 70 mid ground 3|a03#6 80 back ground 1
   a04#0 170 mid ground 2|a04#1 80 mid ground 1|a04#8 160 mid ground 1|e03#3 150 mid ground 1|e03#4 140 mid ground 2
   e03#2 80 mid ground 2|a04#9 60 mid ground 1|e09#4 165 mid ground 1 warm head=0.62|a04#2 45 front ground 2|a04#4 50 front ground 3|a04#3 60 front ground 1'''),
 'forest': dict(
  ground=('s_023', 's_024'), ledge=('s_040', 'root'), backwall=None,
  ledges='e04#13 e04#14 e04#15 e04#16 e04#17 a05#5 d16#0', bridges='e01#6', ladders='e04#6', doors='e04#1',
  props='''e04#0 440 back floor 3|e04#2 420 back floor 3|e01#1 410 back floor 2|e09#0 380 back floor 1|e04#7 420 back floor 1|e04#1 280 back floor 1
   e04#3 150 back ground 2|e03#1 160 back ground 1|e04#11 80 back ground 2|e04#4 60 back ground 4|d16#4 170 back ground 1|a04#8 160 back ground 1|a04#7 220 back floor 1
   e04#10 60 mid ground 2|e04#12 165 mid ground 2 amber head=0.58|d16#3 80 mid ground 1 fire|d33#3 60 mid ground 1 amber|e03#3 150 mid ground 1|a03#5 160 mid ground 1
   x093#2 100 mid ground 1|e03#2 80 mid ground 1|e04#4 50 front ground 3|a04#4 50 front ground 2'''),
 'graveyard': dict(
  ground=('s_001', 's_026'), ledge=('m_002_1', 'stone'), backwall=None,
  ledges='e05#15 e05#16 e05#17 e05#18 e05#19 d04#2 d01#0', bridges='', ladders='e03#8', doors='e05#12 e05#7',
  props='''e05#3 420 back floor 3|e01#2 380 back floor 2|e05#11 320 back floor 1|e05#13 240 back floor 1|e05#7 220 back floor 1|e05#2 160 back ground 2
   e17#2 230 back floor 1|d08#3 230 back floor 1|e12#0 210 back floor 1|e17#1 120 back ground 1|e05#8 70 back ground 2
   e05#0 80 mid ground 5|e05#1 60 mid ground 2|d01#3 55 mid ground 1|e05#4 172 mid ground 2 warm head=0.62|d04#3 120 mid ground 1|d04#5 80 mid ground 1 warm
   d01#5 110 mid ground 1 warm|d40#3 60 mid ground 1|d40#5 45 mid ground 2|x090#2 170 mid ground 1|x090#3 165 mid ground 1 warm head=0.6
   d40#5 40 front ground 1|a04#4 50 front ground 2'''),
 'catacombs': dict(
  ground=('s_007', 's_009'), ledge=('s_008', 'bone'), backwall=('s_003', [0.62, 0.56, 0.5]),
  ledges='e07#15 e07#16 e07#17 e07#18 e07#19 d01#2 d01#0', bridges='', ladders='d02#3', doors='e07#12',
  props='''e07#0 210 back floor 2|e07#14 210 back floor 1|e07#13 190 back floor 1|e07#2 170 back floor 1|d01#4 170 back floor 2|d02#4 220 back floor 2
   e07#9 200 back floor 1|e07#11 140 back floor 1|x046#3 130 back floor 1|d02#5 90 back ground 1|d04#3 130 back ground 1|e07#3 165 mid ground 1 warm head=0.62
   e07#1 60 mid ground 2|d01#3 55 mid ground 1|d01#5 110 mid ground 2 warm|d04#5 90 mid ground 1 warm|x046#2 75 mid ground 1 fire|x091#2 120 mid ground 1
   d40#5 45 mid ground 2|e07#4 70 back wall 3 warm|d03#5 100 back wall 1 fire|d37#5 72 back hang 2 warm|d40#5 40 front ground 2'''),
 'sewers': dict(
  ground=('s_042', 's_041'), ledge=('s_017', 'iron'), backwall=('m_009_1', [0.5, 0.58, 0.46]),
  ledges='e06#16 e06#17 d09#1 d11#2 d35#0', bridges='', ladders='e06#7 d09#3', doors='e06#11',
  props='''e06#0 200 back floor 2|e06#3 190 back floor 2|e06#12 180 back floor 1|e06#13 170 back floor 1|e06#14 170 back floor 1|x061#3 160 back floor 2
   e06#1 150 back ground 2|e06#2 160 back floor 1|e06#4 210 back floor 1 green|d10#5 170 back floor 1|d12#3 150 back ground 1|d12#4 160 back ground 1
   x062#2 130 back ground 1|d10#3 140 mid ground 1|d12#1 120 mid ground 1|x062#3 120 mid ground 1|x063#3 80 mid ground 2|x012#3 90 mid ground 1
   d35#4 72 back hang 2 amber'''),
 'march': dict(
  ground=('s_025', 's_043'), ledge=('s_045', 'wood'), backwall=None,
  ledges='e09#15 e09#16 e09#17 e09#18 e09#19 a05#1 d34#1', bridges='e01#6', ladders='a02#8', doors='e09#12',
  props='''e09#0 400 back floor 3|e01#2 380 back floor 2|e05#3 400 back floor 2|e09#14 380 back floor 1|e09#12 240 back floor 1|e09#13 160 back ground 2
   e09#9 100 back ground 2|e09#1 70 mid ground 4|a04#6 140 back ground 1|a03#7 230 back floor 1|e03#1 160 back ground 1|a03#8 170 back floor 1
   e09#2 110 mid ground 2|e09#3 110 mid ground 2|e09#4 165 mid ground 3 warm head=0.62|a04#0 170 mid ground 1|a04#1 80 mid ground 1|d34#5 120 mid ground 1 warm
   e03#3 150 mid ground 1|a04#8 160 mid ground 1|a03#5 150 mid ground 1|e09#1 60 front ground 3|a04#4 50 front ground 2'''),
 'castle': dict(
  ground=('s_003', 's_006'), ledge=('s_005', 'stone'), backwall=None,
  ledges='e10#16 e10#17 e10#18 e10#19 e01#15 e01#17 e01#18 e01#19', bridges='e01#6', ladders='d13#4', doors='e10#12 e01#13',
  props='''e01#14 440 back floor 1|e17#14 400 back floor 1|e01#12 300 back floor 2|e10#5 200 back floor 2|e10#14 320 back floor 1|e10#13 270 back floor 1
   e10#6 170 back floor 1|e10#7 170 back floor 1|e10#3 150 back floor 1|e10#4 170 back ground 1|e10#9 230 back floor 1|e17#9 320 back floor 1
   e17#5 200 back floor 1|e17#7 200 back floor 1|e01#2 380 back floor 1|e01#9 140 back ground 1|e17#2 230 back floor 1
   e10#1 110 mid ground 3 fire|e01#4 172 mid ground 2 warm|e17#0 200 mid ground 2|e17#4 110 mid ground 2|e17#1 120 mid ground 1|e01#0 150 mid floor 1
   e01#8 70 mid ground 1|x007#3 120 mid ground 1|x010#2 120 mid ground 1|x009#1 100 mid ground 1|x008#2 80 mid ground 2
   d40#5 40 front ground 2|d07#3 50 front ground 1'''),
 'caves': dict(
  ground=('s_085', 's_030'), ledge=('s_057', 'stone'), backwall=('s_036', [0.55, 0.58, 0.68]),
  ledges='e08#14 e08#16 e08#17 e08#18 e08#19 d15#0 d14#0 d13#1', bridges='', ladders='d13#4', doors='e08#11',
  props='''e08#1 220 back floor 3|e08#11 240 back floor 2|e08#12 220 back floor 1|d15#3 150 back ground 3|d15#5 150 back ground 1|a03#5 140 back ground 1
   e08#2 120 back ground 2 amber|e08#3 168 mid ground 2 warm head=0.68|d16#4 170 back ground 1|d13#3 80 mid ground 2|d13#5 150 mid ground 2 warm head=0.72|d14#3 90 mid ground 2 crystal
   d15#4 50 mid ground 3|d16#3 80 mid ground 1 fire|x039#2 120 mid floor 1|x039#3 130 mid ground 1|x040#2 110 mid ground 1|x040#3 80 mid ground 1
   x041#3 130 mid ground 1|d15#4 45 front ground 2'''),
 'breach': dict(
  ground=('s_057', 's_059'), ledge=('s_055', 'stone'), backwall=None,
  ledges='e16#15 e16#16 e16#17 e16#18 e16#19 d23#1 d21#0 d32#0', bridges='', ladders='e16#9', doors='e16#12',
  props='''e16#0 400 back floor 3|e16#13 260 back floor 2|e16#14 230 back floor 1|e16#12 290 back floor 1|e17#7 200 back floor 1|e13#12 300 back floor 1
   d23#5 170 back ground 2|d24#3 170 back ground 1|d21#4 200 back floor 1 fire
   e16#1 80 mid ground 2|e16#2 140 mid ground 1|e16#3 110 mid ground 3|e16#4 168 mid ground 3 fire head=0.68|e16#8 70 mid ground 2|d23#3 80 mid ground 1
   d23#4 100 mid ground 2 fire|d22#5 90 mid ground 1 fire|e17#1 120 mid ground 1|e17#0 200 mid ground 1|x100#2 150 mid ground 1|x100#3 120 mid ground 1 fire
   d32#3 150 mid ground 1|d40#5 40 front ground 2|d07#3 50 front ground 1'''),
 'hall': dict(
  ground=('s_080', 's_077'), ledge=('s_015', 'wood'), backwall=('s_072', [0.5, 0.46, 0.42]),
  ledges='e11#14 e11#15 e11#16 e11#17 e11#18 e11#19 d39#0 d37#1', bridges='', ladders='a02#8', doors='e11#11',
  props='''e11#13 150 back wall 2 pale|e15#2 140 back wall 1|e13#2 90 back wall 2|d39#3 130 back wall 2 fire|e11#3 160 back wall 2|e13#3 160 back wall 1
   d37#5 72 back hang 2 warm
   e11#10 210 back floor 2|e11#12 300 back floor 2|e11#1 180 back floor 1|e11#2 210 back floor 1|e11#8 180 back floor 1|d37#3 200 back floor 1
   x087#2 200 back floor 1|e15#4 200 back floor 1|e11#0 110 mid ground 2 fire|e13#0 130 mid ground 2 warm|e15#1 150 mid ground 1 warm|e15#3 100 mid ground 1
   d37#4 100 mid ground 1|d06#3 100 mid ground 1|d06#4 130 mid ground 2|x085#3 45 mid ground 1|x086#2 130 mid ground 1|x089#2 60 mid ground 1
   x089#3 130 mid ground 1|x098#3 90 mid ground 1 warm|x098#2 170 mid ground 1|x004#2 140 mid ground 1'''),
 'arena': dict(
  ground=('s_068', 's_006'), ledge=('s_016', 'wood'), backwall=('s_012', [0.42, 0.36, 0.32]),
  ledges='e17#15 e17#16 e17#18 e17#19 d38#0 d07#2', bridges='', ladders='d13#4', doors='e17#12',
  props='''e17#3 110 back wall 3 fire|x097#3 100 back wall 2|x099#3 100 back wall 1|d05#4 100 back wall 1|e13#2 90 back wall 1|e10#2 150 back wall 1
   x088#2 170 back floor 1|x094#3 190 back floor 1|x009#1 100 back ground 2|x009#2 140 back floor 1|d06#2 120 back ground 1
   e17#4 110 mid ground 3|e17#0 200 mid ground 2|e10#1 110 mid ground 3 fire|d06#3 100 mid ground 2|d06#4 130 mid ground 1|d06#5 90 mid ground 1
   d07#5 120 mid ground 1|x097#2 110 mid ground 2|x088#3 130 mid ground 1|x094#2 90 mid ground 1|x010#3 50 mid ground 1|x008#2 80 mid ground 1
   d37#4 100 mid ground 1|d40#5 40 front ground 1'''),
 'barrow': dict(
  ground=('s_021', 's_042'), ledge=('s_089', 'root'), backwall=('s_024', [0.42, 0.48, 0.36]),
  ledges='d33#0 d34#1 d34#2 a05#1 a05#9 d16#2 x093#1', bridges='', ladders='e04#6', doors='d33#4',
  props='''a01#8 220 back floor 2|a05#8 220 back floor 1|d33#4 200 back floor 2|d34#4 180 back floor 1|d36#4 170 back floor 1|d36#5 190 back floor 1
   d36#3 190 back floor 1|d16#4 170 back ground 1|a04#8 160 back ground 1|a03#5 150 back ground 1|a03#7 220 back floor 1|a03#8 170 back floor 1
   e04#3 150 back ground 1|x093#2 100 mid ground 1|d33#3 60 mid ground 2 amber|d16#3 80 mid ground 1 fire|d34#5 120 mid ground 2 warm
   e04#10 60 mid ground 1|e04#4 55 mid ground 1|x093#3 60 mid ground 1|d01#3 55 mid ground 1|e09#13 150 mid ground 1|e04#4 50 front ground 2|a04#4 50 front ground 2'''),
 'cistern': dict(
  ground=('s_097', 's_099'), ledge=('s_019', 'iron'), backwall=('s_042', [0.5, 0.62, 0.64]),
  ledges='d11#0 d09#1 d11#2 d03#0 d03#2 d35#2 x065#1 x012#1', bridges='', ladders='d09#3 e06#7', doors='e06#11',
  props='''d11#5 150 back floor 2|d03#4 90 back floor 1|x012#2 140 back floor 2|x061#3 160 back floor 2|e06#3 180 back floor 1|e06#14 170 back floor 1
   d35#5 170 back floor 1|d11#3 200 back floor 1|d10#5 170 back floor 1|d12#3 150 back ground 1|x066#2 190 back floor 1|e06#4 200 back floor 1 green
   d12#4 160 back ground 1|d10#3 140 mid ground 1|d12#1 120 mid ground 1|d03#3 45 mid ground 1|x063#3 80 mid ground 2|x062#3 120 mid ground 1
   x005#2 120 mid floor 1|x012#3 90 mid ground 1|d03#5 100 back wall 2 fire|d35#4 72 back hang 2 amber'''),
 'ossuary': dict(
  ground=('s_010', 's_039'), ledge=('s_091', 'bone'), backwall=('s_008', [0.46, 0.42, 0.36]),
  ledges='d01#2 d04#2 e07#17 e07#19 d40#2 x046#0 e15#17', bridges='', ladders='d02#3', doors='e15#11',
  props='''e07#4 70 back wall 3 warm|e15#0 110 back wall 2 warm|e15#2 140 back wall 1|d40#4 150 back wall 1|x044#2 150 back wall 1
   e07#11 140 back floor 2|x046#3 130 back floor 1|d01#4 170 back floor 2|e07#0 210 back floor 1|d02#4 220 back floor 2|d02#5 90 back ground 1|e07#2 170 back floor 1
   d04#4 80 mid ground 2|d04#5 90 mid ground 2 warm|d04#3 130 mid ground 1|d01#3 55 mid ground 2|d01#5 110 mid ground 2 warm|e15#1 150 mid ground 1 warm
   e15#3 100 mid ground 1|x045#1 130 mid ground 1 warm|x045#2 150 mid ground 1|x046#2 75 mid ground 1 fire|x090#2 170 mid ground 1|x091#2 130 mid ground 1
   d37#5 72 back hang 1 warm'''),
 'gatehouse': dict(
  ground=('s_020', 's_013'), ledge=('s_083', 'iron'), backwall=('s_005', [0.5, 0.47, 0.5]),
  ledges='d05#0 d08#1 d08#2 e13#14 e13#18', bridges='', ladders='e06#7 d09#3', doors='e13#11',
  props='''d05#4 100 back wall 2|e13#2 90 back wall 2|x097#3 100 back wall 2|x099#3 100 back wall 1|d39#3 130 back wall 2 fire|e17#3 110 back wall 2 fire
   e13#3 160 back wall 1|d37#5 72 back hang 1 warm
   e13#4 200 back floor 1|d05#1 120 back floor 1|d08#3 230 back floor 1|d08#4 220 back floor 1|d06#2 120 back ground 1
   d05#3 120 mid ground 2|d13#5 150 mid ground 3 warm head=0.72|e13#0 130 mid ground 1 warm|d06#3 100 mid ground 2|d06#4 130 mid ground 2
   d06#5 90 mid ground 1|d07#0 60 mid ground 1|d07#4 55 mid ground 1|x007#2 110 mid ground 1|x008#2 80 mid ground 2
   x010#2 120 mid ground 1|x097#2 110 mid ground 1|e10#1 110 mid ground 2 fire|d07#3 45 front ground 1'''),
 'vault': dict(
  ground=('s_081', 's_029'), ledge=('s_092', 'bone'), backwall=('m_003_2', [0.4, 0.34, 0.46]),
  ledges='d01#2 d36#0 e07#15 e07#17', bridges='', ladders='d02#3', doors='d39#5',
  props='''e07#4 70 back wall 2 warm|d03#5 100 back wall 2 fire|d37#5 72 back hang 1 warm
   e07#11 140 back floor 2|d24#4 150 back floor 1|d02#4 220 back floor 3|d02#5 90 back ground 2|d36#3 190 back floor 1|d36#5 190 back floor 1|d36#4 170 back floor 1
   e07#0 210 back floor 1|e07#14 210 back floor 1|d01#4 170 back floor 2|d39#4 200 back floor 1|x091#2 130 mid ground 3|x090#2 170 mid ground 2
   x090#3 165 mid ground 2 warm head=0.6|d01#3 55 mid ground 1|e07#1 60 mid ground 2|d32#6 150 mid ground 1 violet|d32#3 150 mid ground 1|d23#3 80 mid ground 1
   e07#3 165 mid ground 1 warm head=0.62|d01#5 110 mid ground 1 warm|d40#5 45 mid ground 1|d40#5 40 front ground 2'''),
}

# What every prop IS, so the set dresser (placeProps in src/gfx/scene.js) can give it a reason to stand where it stands:
#   tree   trees: the skyline at lane ends and in the gaps between ledge clusters (and the hazy band behind the map)
#   set    architecture and big scenery of the back wall: one per bay, evenly composed, never the same piece twice in sight
#   gate   gateways: behind the portal at a road's end (the portal stands in the gateway)
#   bound  fences, hedges, railings, low walls, palisades, barricades: in runs along a boundary (map ends, terrace edges)
#   lamp   lamp posts: at doors, portals, ladder feet and terrace steps, then a street's rhythm where a stretch is unlit
#   fire   braziers, fire bowls, candle stands: in pairs flanking a portal, a gateway or a monument
#   banner standards on poles: in pairs flanking a portal or a monument
#   stall  market stalls: where a shopkeeper stands        well  wells and fountains: one, in the widest open stretch
#   board  notice boards: by the first portal              sign  signposts: at a road's end, pointing at the portal
#   seat   benches: beside a lamp, a well or a tree        cart  carts: beside a stall or at a door
#   goods  sacks, crates, barrels, urns, chests, offerings: in twos and threes against a door, a stall, a machine or a monument
#   grave  headstones and tombs: in rows, evenly spaced, with a path between the rows
#   work   machines, racks, engines, furniture: work stations of one or two pieces every long stretch
#   siege  ballistas and mantlets: at the ends of a lane, facing out
#   lone   monuments and markers (statues, standing stones, a scarecrow, a crow's perch): one to a stretch, in its middle
#   rubble debris, bones, rock piles, fallen masonry: at the foot of columns, ruins and ledge ends
#   plant  bushes, ferns, reeds, mushrooms, stumps, logs, crystals: in clumps at the foot of trees, rocks and ruins
#   landmark (tag=landmark on a prop line) a town's one tall landmark: the tower behind the roofs at the middle of the street
# (wall and hang fixtures are placed by their `on`.)
_T = dict(
 tree='e01#1 e03#0 e01#2 e04#0 e04#2 e09#0 e05#3 e16#0',
 set='e02#6 e12#3 a03#8 a01#8 a05#8 e04#7 e04#1 a04#7 e05#11 e05#13 e17#2 d08#3 e07#0 e07#14 e07#13 e07#2 d01#4 d02#4 e07#9 e07#11 x046#3 '
     'e06#0 e06#3 e06#12 e06#13 e06#14 x061#3 e06#4 e09#14 e01#14 e17#14 e01#12 e10#5 e10#14 e10#13 e10#9 e17#9 e17#5 e17#7 e08#1 e08#11 e08#12 '
     'e16#13 e16#14 e16#12 e13#12 d21#4 e11#10 e11#12 e11#1 e11#2 e11#8 d37#3 x087#2 e15#4 x088#2 x094#3 d33#4 d34#4 d36#4 d36#5 d36#3 '
     'd11#5 d03#4 x012#2 d35#5 d11#3 x066#2 e13#4 d08#4 d24#4 d39#4',
 gate='e02#14 e05#7 e09#12 e03#14',
 bound='e12#9 e01#9 e01#8 e03#9 a04#9 e03#13 a04#6 e03#6 e03#5 e03#7 a04#5 e05#8 d02#5 e09#9 e10#6 e10#7 e10#3 x009#1 x009#2 e16#8 d05#1',
 lamp='e02#9 e01#4 e09#4 e04#12 e05#4 x090#3 e07#3 e08#3 d13#5 e16#4 d34#5',
 fire='d01#5 x046#2 x091#2 e10#1 d23#4 d22#5 x100#3 e11#0 e13#0 e15#1',
 banner='x090#2 e17#0 x098#2',
 stall='e02#1', well='e02#0 e01#0', board='e02#12', sign='e03#4 e16#2', seat='e02#13 x085#3', cart='e02#2 d13#3 x040#3',
 goods='e02#3 e02#4 e12#2 x008#2 d04#5 x063#3 e16#1 d23#3 x089#2 x094#2 x010#3 d03#3 d07#4 d04#4',
 grave='e05#0 e05#1 d01#3 e07#1',
 work='e06#1 e06#2 d10#5 d12#3 d12#4 x062#2 d10#3 d12#1 x062#3 x012#3 e09#3 e10#4 e17#4 x039#2 x039#3 x041#3 d32#3 e15#3 d37#4 d06#3 d06#4 '
      'x089#3 x098#3 d06#2 d06#5 x097#2 x088#3 x005#2 x045#1 x045#2 d05#3 d07#0 x007#2',
 siege='x007#3 x010#2',
 lone='e12#0 a03#7 a03#5 a04#0 e03#3 e05#2 d04#3 e09#13 e09#2 d23#5 d24#3 x100#2 x086#2 x004#2 d07#5 d32#6',
 rubble='a03#6 a04#1 e17#1 d40#3 d40#5 d15#4 x040#2 e16#3 d07#3 x093#3',
 plant='a04#2 e03#1 a04#3 a04#8 e03#2 a04#4 e04#3 e04#11 e04#4 d16#4 e04#10 d16#3 d33#3 x093#2 e09#1 d15#3 d15#5 e08#2 d14#3',
)
TAGS = {c: t for t, cs in _T.items() for c in cs.split()}

# facade (town + castle): old surface path (basename) -> new tile
FACADE_TILES = {
 'town_wall_oak_plaster': 'm_040_6', 'town_wall_wattle_daub': 'm_048_6', 'town_wall_town_brick': 's_053', 'town_wall_fieldstone': 's_005',
 'town_wall_dressed_limestone': 's_072', 'town_wall_pine_siding': 's_015',
 'town_roof_oak_shingles': 's_016', 'town_roof_blue_slate': 's_046', 'town_roof_terracotta': 's_069', 'town_roof_straw_thatch': 's_068',
 'masonry_fieldstone_03': 's_028', 'town_dark_pine': 's_016',
 'masonry_grey_ashlar_01': 's_005', 'masonry_grey_ashlar_05': 's_001', 'masonry_slate_03': 's_003', 'masonry_blackstone_02': 's_020',
 'masonry_mossy_ashlar_02': 'm_009_1', 'castle_roof_black': 's_057', 'castle_roof_blue': 's_046', 'castle_roof_char': 's_055',
 'castle_roof_violet': 's_081', 'masonry_blackstone_05': 's_006', 'met_02_riveted_black_iron': 's_017',
}

# The platform-topper kits (assets/newgfx/Hollowbound_Platform_Toppers_041-070: sheet number) build every ledge (end cap,
# flats, end cap; the suspended piece or the landing for short ones) and the stepping blocks; gstrips (071-080 toppers,
# 'sheet_piece', or 'sheet_piece@up/face' for a strip with a deep top face: see refs.strip) are the ground's walk surfaces, gmat (081-090) the ground's body, cmat what the columns are cut from.
KITS = {
 'town': dict(kit='047', gstrips='73_17@13/27', gmat='83_04', cmat='83_04'),          # a flagged street: a top face deep enough to stand IN
 'wilds': dict(kit='041', gstrips='71_04 71_09 71_20 71_14', gmat='81_18', cmat=''),
 'forest': dict(kit='042', gstrips='71_02 71_13', gmat='81_01', cmat=''),
 'march': dict(kit='043', gstrips='77_03 77_10 77_17 77_08', gmat='81_08', cmat=''),
 'graveyard': dict(kit='056', gstrips='74_01 74_07 74_13', gmat='81_16', cmat='83_06'),
 'catacombs': dict(kit='057', gstrips='74_17 74_01', gmat='84_13', cmat='84_08'),
 'sewers': dict(kit='058', gstrips='76_13 76_06 76_04', gmat='86_13', cmat='86_01'),
 'caves': dict(kit='059', gstrips='75_01 75_03 75_19', gmat='85_17', cmat=''),
 'castle': dict(kit='053', gstrips='73_18 73_03 73_14', gmat='83_01', cmat='83_01'),
 'breach': dict(kit='069', gstrips='80_09 80_16 80_20', gmat='89_20', cmat='89_03'),
 'hall': dict(kit='054', gstrips='74_19 74_09 80_02', gmat='83_10', cmat='83_06'),
 'arena': dict(kit='055', gstrips='73_14 73_17', gmat='83_12', cmat='83_04'),
 'barrow': dict(kit='042', gstrips='71_02 71_18 75_14', gmat='81_07', cmat=''),
 'cistern': dict(kit='051', gstrips='76_08 76_12 76_16', gmat='86_11', cmat='86_08'),
 'ossuary': dict(kit='068', gstrips='74_10 74_11 74_17 74_03', gmat='84_02', cmat='84_08'),
 'gatehouse': dict(kit='044', gstrips='73_04 73_13 73_16 73_02', gmat='83_04', cmat='83_04'),
 'vault': dict(kit='070', gstrips='80_18 80_08 80_03', gmat='84_01', cmat='84_18'),
}
for _t, _k in KITS.items(): THEMES[_t].update(_k)


# ---- the biome kits' own places (tools/kits): ledges, ladders, ropes and columns come from src/data/kits.js (`kits`), part of the
# set dressing too (`dress`), and the castle's floors, walls and body stone from its texture sheets (`tex`, resolved in gfx/kits.js).
# A backwall may be a material: 'mat:85_08'.
def _b(ground, backwall, gstrips, gmat, cmat, kits, dress, props, **o):
    return dict(ground=ground, ledge=('s_005', 'stone'), backwall=backwall, ledges='', bridges='', ladders='', doors='', kit=None, gstrips=gstrips, gmat=gmat, cmat=cmat, kits=kits, dress=dress, props=props, **o)
THEMES.update({
 'marsh': _b(('s_022', 's_021'), None, '71_01 77_04', '81_07', '86_08', 'marsh river', 'marsh',
  """e04#2 380 back floor 2|e04#0 330 back floor 1|d34#4 230 back floor 1 tag=set|e14#11 210 back floor 1 tag=gate|x061#3 180 back floor 1|d38#3 150 back floor 1 tag=lone|e17#2 170 back floor 1
   e14#13 100 back ground 2 tag=bound|e14#4 170 mid floor 1 tag=gate|e14#1 130 mid floor 1 tag=work|x015#0 150 back floor 1 tag=set|x015#3 130 mid ground 1 tag=lone
   d34#5 150 mid ground 3 amber tag=lamp|e14#2 150 mid ground 2 amber tag=lamp head=0.8|e14#3 80 mid ground 1 tag=goods|e14#0 60 mid ground 1 tag=goods|e14#12 80 mid ground 2 tag=goods
   e04#10 60 mid ground 2|e04#4 60 mid ground 2|e04#3 90 mid ground 2|x061#2 110 mid ground 1 tag=work|e04#4 50 front ground 2"""),
 'ashen': _b(('s_020', 's_013'), None, '77_11 71_20', '83_12', '83_04', 'ashen', 'ashen',
  """e16#0 300 back floor 2|e16#12 220 back floor 2|e16#13 200 back floor 1|e16#14 170 back floor 1|e17#12 230 back floor 1 tag=gate|e17#2 170 back floor 1|e17#5 190 back floor 1|e15#0 110 back floor 1 tag=lone warm
   e16#8 80 back ground 2|e16#4 165 mid ground 3 fire|e16#2 130 mid ground 1|e16#1 80 mid ground 2|d23#3 70 mid ground 1|d23#4 100 mid ground 2 fire|e17#1 110 mid ground 2|e16#3 100 mid ground 2|d04#3 130 mid ground 1|e05#0 70 mid ground 1|e16#3 45 front ground 1"""),
 'glacial': _b(('s_020', 's_013'), None, '75_16', '87_11', '87_16', 'glacial', '',
  """e20#0 340 back floor 3 tag=tree|e20#1 260 back floor 1 tag=tree|e20#12 220 back floor 2 tag=gate|e20#13 240 back floor 1 tag=set|e20#14 220 back floor 1 tag=set|d18#0 170 back floor 1 tag=set|d17#3 180 back floor 1 tag=set|d20#3 170 back floor 1 tag=set|x071#2 100 back floor 1 tag=lone
   e20#9 90 back ground 3 tag=bound|e20#3 160 mid ground 2 amber tag=lamp|d19#5 150 mid ground 3 amber tag=lamp|e20#2 130 mid ground 1 tag=sign|d18#5 130 mid ground 2 warm tag=fire|e20#4 130 mid ground 2 tag=lone|d17#5 150 mid ground 2 tag=lone|x071#3 120 mid ground 1 crystal tag=work
   d20#4 90 mid ground 2 tag=plant|d20#5 80 mid ground 2 tag=rubble|d19#3 80 mid ground 1 tag=cart|d18#2 80 mid ground 1 tag=seat|x067#3 100 mid ground 1 tag=work|d20#4 50 front ground 1 tag=plant"""),
 'thornwood': _b(('s_022', 's_021'), None, '71_11 71_12', '81_18', '81_14', 'thornwood', 'thornwood',
  """e04#2 420 back floor 3|e16#0 300 back floor 1|e04#1 240 back floor 1|d33#4 220 back floor 1|x056#2 200 back floor 1 tag=gate|x056#1 180 back floor 1 tag=set|e17#13 170 back floor 1 tag=set
   e04#11 90 back ground 3 tag=bound|x093#2 120 back ground 2 tag=lone|x056#3 140 mid ground 2 tag=lone|e04#12 172 mid ground 3 amber|d16#4 110 mid ground 2|e04#10 60 mid ground 2|d33#3 80 mid ground 1 amber|x093#3 70 mid ground 2|e03#4 130 mid ground 1|e04#4 55 front ground 2"""),
 'saltwind': _b(('s_072', 's_077'), None, '75_17 75_12', '88_13', '83_06', 'saltwind', 'saltwind',
  """e17#12 220 back floor 1 tag=gate|e15#2 170 back floor 1 tag=set|e17#14 230 back floor 1|e17#5 190 back floor 1|e05#5 200 back floor 1 tag=set|d15#2 90 back ground 1 tag=set|e05#2 150 back ground 1
   d02#5 80 back ground 2|d07#1 80 back ground 1 tag=bound|x038#3 160 mid ground 2 amber tag=lamp|e05#4 165 mid ground 2 warm head=0.65|e05#0 75 mid ground 3|e05#1 80 mid ground 2|d01#3 55 mid ground 1|e17#1 110 mid ground 1|d15#3 60 mid ground 1|e07#1 60 mid ground 1|x038#2 90 mid ground 1 tag=goods|x091#2 120 mid ground 1|d40#5 40 front ground 1"""),
 'mycelium': _b(('s_085', 's_030'), ('mat:85_08', [.5, .42, .56]), '75_14 75_10', '85_04', '85_13', 'mycelium', '',
  """d16#4 260 back floor 2 tag=set|d16#4 180 back floor 2 tag=set|x058#2 300 back floor 2 tag=set|x058#2 220 back floor 3 tag=set|d34#4 220 back floor 1 tag=set|d33#4 200 back floor 1|e08#1 170 back floor 1|e08#11 200 back floor 1|x058#2 130 mid ground 2 tag=plant
   d16#3 100 mid ground 2 amber|x055#2 160 mid ground 2 crystal tag=lamp|e08#3 150 mid ground 1 warm|d33#3 70 mid ground 1 amber|d16#4 90 mid ground 2|e04#3 80 mid ground 1|d14#3 80 mid ground 1|x055#3 90 back hang 1|x058#2 55 front ground 1 tag=plant"""),
 'tempest': _b(('s_005', 's_013'), None, '73_18 73_09', '83_01', '83_01', 'tempest', '',
  """e19#14 300 back floor 2 tag=set|e19#12 230 back floor 1 tag=gate|e17#14 240 back floor 1|d30#4 220 back floor 1 tag=gate|e19#13 170 back floor 1 tag=set|d29#2 120 back ground 1 tag=bound|e19#6 90 back ground 2 tag=bound|d31#5 130 back ground 2 tag=bound
   e19#1 170 mid ground 2 tag=lone|d29#3 160 mid ground 1 tag=lone|d29#4 140 mid ground 2 tag=work|e19#2 130 mid ground 1 tag=work|e19#4 160 mid ground 1 crystal tag=lone|d31#3 160 mid ground 2 crystal tag=lone|x004#3 110 mid ground 1 tag=goods|x004#2 120 mid ground 1|e19#9 130 mid ground 1 tag=work
   e02#9 165 mid ground 2 warm head=0.6|e10#1 110 mid ground 1 fire|e17#1 100 mid ground 1|e17#0 150 mid ground 1"""),
 'cinder': _b(('s_081', 's_029'), ('mat:89_12', [.55, .42, .38]), '78_12 80_05', '89_07', '89_03', 'cinder smithy', 'cinder',
  """d21#3 330 back floor 2 tag=set fire|d21#4 290 back floor 1 fire tag=set|d22#5 150 back floor 2 fire tag=set|d24#4 170 back floor 1|e16#13 190 back floor 1|e16#12 210 back floor 1|d21#5 120 back hang 2 fire|d24#5 72 back hang 1 amber
   d22#4 110 mid ground 2 tag=work|x033#1 150 mid floor 2 tag=work|x033#3 150 mid ground 1 tag=work|x036#3 80 mid ground 1 tag=goods|x033#2 100 mid ground 1 tag=goods|d23#4 100 mid ground 3 fire|d23#3 70 mid ground 1|d23#5 150 mid ground 1|d24#3 160 mid ground 1|e16#3 90 mid ground 2|e16#4 160 mid ground 1 fire|e16#3 45 front ground 1"""),
 'aqueduct': _b(('s_097', 's_099'), ('mat:86_11', [.5, .55, .5]), '76_12 73_14', '86_08', '86_11', 'aqueduct', 'aqueduct',
  """d27#4 270 back floor 2 tag=set|d27#5 250 back floor 2 tag=set|x061#3 180 back floor 2|e06#3 280 back floor 1|d11#5 150 back floor 1|e06#4 200 back floor 1 green|x063#2 150 back floor 1 warm tag=set|e13#4 190 back floor 1|d03#5 100 back wall 2 fire|d35#4 72 back hang 1 amber
   d27#3 80 mid ground 2 tag=goods|x063#3 90 mid ground 2|x061#2 110 mid ground 1 tag=work|x013#2 130 mid ground 1 tag=work|d12#4 150 mid ground 1|d10#3 140 mid ground 1|x062#3 120 mid ground 1|d13#5 150 mid ground 2 warm head=0.72|d03#3 45 mid ground 1|d40#3 50 mid ground 1"""),
 'starless': _b(('s_081', 's_029'), ('mat:90_02', [.4, .36, .5]), '80_04 80_07', '90_04', '83_13', 'starless', 'starless',
  """e19#14 360 back floor 2 tag=set|d30#4 300 back floor 2 tag=set|d32#3 260 back floor 2 tag=set|x080#2 170 back floor 2 tag=set warm|d30#3 180 back floor 1 tag=set warm|e19#3 130 back wall 2|e19#0 110 back wall 2 crystal tag=wall|x080#3 110 back wall 1 pale
   d30#5 150 mid ground 2 crystal tag=lone|d32#6 150 mid ground 2 violet|e19#1 160 mid ground 1 tag=lone|x081#2 110 mid ground 1 tag=work crystal|x004#2 130 mid ground 1|d18#5 130 mid ground 2 warm tag=fire|e15#1 140 mid ground 1 warm|x049#2 90 mid ground 1 tag=goods|e17#1 100 mid ground 1|x049#3 72 back hang 2 crystal"""),
 'velgate': _b(('s_020', 's_013'), None, '73_18', '83_13', '83_13', 'velscour keep', 'velscour.gates', '', tex=dict(floor='floor0 floor5 floor15 floor17', body='wall12', column='wall12')),
 'velhall': _b(('s_020', 's_013'), ('s_005', [.5, .5, .5]), '73_18', '83_13', '83_13', 'velscour', 'velscour.hall velscour.pillars', '', tex=dict(wall='panel11', floor='floor8 floor18 floor3', body='wall12', column='wall0'), grand=1),
 'velchapel': _b(('s_020', 's_013'), ('s_005', [.5, .5, .5]), '73_18', '83_13', '83_13', 'velscour chapel', 'velscour.chapel velscour.pillars', '', tex=dict(wall='panel8', floor='floor13 floor9 floor2', body='panel0', column='wall12'), grand=1),
 'veldungeon': _b(('s_020', 's_013'), ('s_005', [.5, .5, .5]), '73_18', '83_13', '83_13', 'velscour', 'velscour.dungeon', '', tex=dict(wall='panel7', floor='course0 floor15 course2', body='wall5', column='wall8')),
})
for _t in ('mycelium', 'cinder', 'aqueduct', 'starless', 'velhall', 'velchapel', 'veldungeon'): THEMES[_t]['bays'] = 430          # how far apart the back wall's tall pieces stand
THEMES['marsh']['water'] = [0.16, 0.24, 0.17]          # standing water over the lowest ground (scene.js drawWater)
# The established places' walkways (their ground, walls and dressing stay as they were)
for _t, _k in {'town': 'village market', 'wilds': 'mill goblin', 'forest': 'thornwood', 'graveyard': 'crypt', 'catacombs': 'charnel crypt', 'sewers': 'aqueduct', 'march': 'river cult', 'castle': 'keep guard',
               'hall': 'manor', 'arena': 'guard', 'cistern': 'aqueduct', 'ossuary': 'charnel chapel', 'gatehouse': 'keep cult', 'vault': 'necro'}.items(): THEMES[_t]['kits'] = _k


# ---- Acts II and III (tools/gen_acts.mjs): the Sunscorch, Bellmourn and the high places, City State Phobos. Their themes are kept
# one file an act in tools/themes_new/acts/ (NEW_THEMES = {...}); they use the topper kits, strips, materials and prop sheets the
# older lands left unused (check sheets: contact.py, matsheet.py).
import os as _os
for _f in ('desert', 'north', 'phobos'):
    _ns = {'_b': _b}; exec(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'acts', _f + '.py')).read(), _ns); THEMES.update(_ns['NEW_THEMES'])

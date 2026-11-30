"""What every piece of the "style lock" art is: biome by biome, sheet by sheet (see README.md in this folder).

A sheet line: "<type> <piece numbers>; <type> ...".  Piece numbers are the importer's own (import.py --sheets DIR draws them).
  span    long bridges and walkways       plat   ledges, platforms, landings (walked on their top)
  arcade  platforms with a colonnade over them (walked on the lower floor)        stone  small stepping pieces
  mod     L,M[+M..],R modular ledge: end, repeating middle(s), end (-n = piece n mirrored)
  stair ramp sag lift net   kept in the library (nothing walks them yet)
  ladder rope chain vine    climbables (cut to one seamless period)
  pillar  columns, capital to base
A number may carry "@y": the walk line, in world units from the piece's top, where measuring it would go wrong.
"""
S = 0.62          # world units per source pixel of the biome and traversal sheets (a ladder is ~54 wide, a rail hip high)

BIOMES = {
 'marsh': dict(name='Drowned Bell Marsh', sheets={
  'new_01A': 'span 0; plat 1 3 6 8 12 13 14; stone 4 7; ladder 10 11; mod 18,20,17; mod 15,19,16',
  'new_01B': 'plat 1 2 13 15; stair 0 3 5; sag 4; ladder 6; net 7; lift 8; chain 9; rope 10; mod 12,13+18,-12; mod -14,16+15+20,14',
  'new_01C': 'plat 8 9 11 13; stair 5; sag 2 14; lift 0 7; mod 16,19+21,17; mod -18,20+22,18'}),
 'ashen': dict(name='Ashen Monastery', sheets={
  'new_02A': 'span 0 1; plat 4 5 9 10; arcade 2; stone 6 12 13; stair 3; ladder 7 8; mod 14,17+18,15',
  'new_02B': 'plat 2 12@75; arcade 0 11; stair 1 8 10; ramp 9; ladder 4; chain 5; rope 6; sag 7; mod 16,15,17; mod -18,19,18',
  'new_02C': 'arcade 2; plat 6 17; lift 3 14; ladder 4; sag 0 5; stair 7; net 15; mod 8,10,9; mod 11,13,12'}),
 'glacial': dict(name='Glacial Ossuary', sheets={
  'new_03A': 'span 0 1 2; plat 4 5 7 8 9; stone 6 10; ladder 12 13; mod 14,18+19,15',
  'new_03B': 'plat 5 6 11 12 14; arcade 0; stone 13 4; stair 1 3; sag 2; ladder 10; rope 8; chain 9; mod 16,19+17+18,15',
  'new_03C': 'plat 2 10 11@62 12 13; stone 14; ladder 3 4; sag 6; lift 1 7; stair 8; mod 16,15,17; mod 19,13,18; mod 20,14,21'}),
 'thornwood': dict(name='Petrified Thornwood', sheets={
  'new_04A': 'span 0 2; plat 1 3 6 7 10 11; stone 4 12 13; sag 5; ladder 8 9; mod 14,17+16+18,15',
  'new_04B': 'plat 1 3 4 10 21 24; stone 7 11 18 20; sag 2; stair 5 6 8; lift 12; ladder 13 17; vine 14; rope 15; chain 16',
  'new_04C': 'span 6; plat 7 9 11; lift 2 8; ladder 3; net 10; sag 1; mod 13,14+17,15'}),
 'saltwind': dict(name='Saltwind Necropolis', sheets={
  'new_05A': 'span 0; plat 2 3@94 4 5 13; stone 9 12 14 15 16; sag 6; ladder 10 11; mod 17,19+20,18',
  'new_05B': 'plat 2 6 17; arcade 0; ramp 4 5; stair 9 11; ladder 7; chain 8; rope 14; net 12; lift 13; sag 10; stone 15; mod 19,20+21,18',
  'new_05C': 'plat 10 12@70 15 16; arcade 2 5; lift 0 4 9 13; sag 1 11; stair 6; ladder 8; mod 17,19+20,18'}),
 'mycelium': dict(name='Mycelium Sinkhole', sheets={
  'new_06A': 'span 0; plat 1 2 3 6 8 9 11; stone 10 12; ramp 5; sag 7; ladder 13 14; mod 15,20,16; mod -17,19,17',
  'new_06B': 'plat 2 3 5 19; stone 6 7; ladder 9 12; rope 10; chain 11; stair 14 15 16; ramp 4; lift 1; sag 18; mod 7,8,6',
  'new_06C': 'plat 1 3 7 18 19; stone 4 20; lift 0 10; sag 2 5; mod 12,17,13; mod 14,16,15'}),
 'tempest': dict(name='Tempest Observatory', sheets={
  'new_07A': 'span 1 7; plat 2@90 3 4 5 8 11; stone 6 10 12; ladder 9 13; lift 14; mod 15,17+18,16',
  'new_07B': 'plat 1 2 5 6 11 12; arcade 0; ladder 3; ramp 4; stair 7 9 14; sag 8; lift 10; chain 13; mod 15,17,16; mod 18,20,19',
  'new_07C': 'span 0; plat 5 10 12 13 15; stone 14; ladder 3 4; sag 6; stair 7; lift 2 8 11; mod 16,19,17; mod 16,18,17'}),
 'cinder': dict(name='Cinder Forge Depths', sheets={
  'new_08A': 'span 0 2 3; plat 1 5 6 7 9 11 12; stone 10 13 14; ladder 4 8; mod 16,18+19+17,15',
  'new_08B': 'plat 0 1 6 7 12; stone 13; ramp 2 19; stair 3 20; sag 5; lift 8; ladder 9; chain 10; rope 11; mod -16,18,16; mod -15,14,15',
  'new_08C': 'span 1 2; plat 0@118 6 7 11 12 13 14; stone 10 19; lift 3 8; sag 5; mod 15,17+20,16'}),
 'aqueduct': dict(name='Forgotten Aqueduct', sheets={
  'new_09A': 'span 0@50 4; plat 1@84 2@42 3 5 6@71 7 12 14 16; stone 13 15; ramp 8; ladder 9 10 11; mod 17,19+20+21,18',
  'new_09B': 'plat 0 3 7 13 15 18; ramp 2; stair 4 9; lift 5 6; ladder 8 10; mod 14,16+19,-14',
  'new_09C': 'span 15; plat 2 6 7 8@63 10; arcade 0; lift 3 13 14; ladder 4; sag 5; stair 9; chain 11; mod 16,21,17; mod 19,20,18'}),
 'starless': dict(name='Starless Reliquary', sheets={
  'new_10A': 'span 0 3 6; plat 1 2 4 5 14 15 16; stone 17 18; ladder 12 13; mod 7,9,8; mod 14,10+11+15,16',
  'new_10B': 'plat 1 10 13 16; arcade 0 2; ramp 3; stair 4 11; lift 5; sag 6; rope 7; chain 8; ladder 9; mod 18,19,20',
  'new_10C': 'span 9; plat 2 7 8 10 12; arcade 0; stone 11 16 17; lift 1 4; sag 3; ladder 5; stair 6; mod 13,18+19+14,15'}),
 # the twenty traversal sheets, by the buildings they were drawn for
 'village': dict(name='Village houses and cottages', sheets={
  'platform_01': 'span 0 1 2; plat 10 11 12 13; stone 18 19; ladder 7 8; rope 5 6; chain 3; stair 14 15; lift 16',
  'platform_02': 'span 0 2 4; plat 1 3 5 6; stone 10; ladder 8 9; rope 13; chain 12; net 14; stair 7 11; lift 15'}),
 'smithy': dict(name='Smithies and foundries', sheets={'platform_03': 'span 4 6; plat 9 11 14; stone 10; ladder 3 5; rope 0; chain 1; stair 7'}),
 'market': dict(name='Markets and taverns', sheets={'platform_04': 'span 0 1; plat 7@41 9 11; arcade 2 3; stone 10; ladder 4; rope 5; chain 6; stair 12 13'}),
 'chapel': dict(name='Churches and civic halls', sheets={'platform_05': 'span 0 6 7@71; plat 9 10 11 12 16; stone 15; ladder 3 4 5; rope 1; chain 2; lift 8; stair 13 17'}),
 'guard': dict(name='Guard posts and watchtowers', sheets={'platform_06': 'span 0@74 5 6; plat 9@27 10 11 12 13; ladder 1; rope 2; chain 3; lift 8; stair 15 16'}),
 'mill': dict(name='Mills and granaries', sheets={'platform_07': 'span 0 5 6; plat 10 11 12; stone 15 16 19; ladder 7 8; rope 2 3; chain 1 4; stair 13 14; lift 9'}),
 'manor': dict(name='Manors and libraries', sheets={'platform_08': 'span 0 1 4; plat 6 7; stone 9 11; ladder 12 15 18; rope 13; chain 14; lift 16 17; stair 8 10; mod 2,1,3'}),
 'tenement': dict(name='Tenements and inns', sheets={'platform_09': 'span 0 1 3; plat 2@46 4 5 6; stair 8 9 10; ladder 11 14 15; rope 12; chain 13; sag 17'}),
 'river': dict(name='Riverside buildings', sheets={'platform_10': 'span 0 4 6; plat 7 17; stone 8; ladder 3; rope 1; chain 2; net 15; stair 9 10; lift 5'}),
 'crypt': dict(name='Crypts and mausoleums', sheets={'platform_11': 'span 0 3; plat 1 4 16; stone 2 7 8; stair 5 6; rope 11 12; chain 13; ladder 9 10'}),
 'charnel': dict(name='Ossuaries', sheets={'platform_12': 'span 0 5 6; plat 8 9 10 11 12 13; stair 14 15; rope 1; chain 2; ladder 3 4'}),
 'necro': dict(name='Necromancer keeps', sheets={'platform_13': 'span 0 5 8; plat 4 6 7; stone 3 10; stair 9 15; rope 1; chain 2; ladder 12 13; sag 14'}),
 'goblin': dict(name='Goblin shanties, palisades and mines', sheets={
  'platform_14': 'plat 11 13 14 16; stair 17 18; lift 12; ladder 3; rope 5; mod 0,6,2; mod 8,10,9',
  'platform_15': 'plat 4 5 6 7; stair 3 8; ladder 12 13; rope 15; chain 16; lift 9 10; mod 1,2,0',
  'platform_16': 'span 0 1 5; plat 6 7; stone 8; stair 9 11; ladder 2; chain 3; rope 4; lift 10; net 14; sag 15'}),
 'cult': dict(name='Velscour cult and barracks', sheets={'platform_17': 'span 0 4; plat 2 5 6; stone 1 9; stair 7 8; ladder 11 13; rope 12; chain 14'}),
 'keep': dict(name='Velscour towers, keeps and grand castles', sheets={
  'platform_18': 'span 0 4 14; plat 6 8 13@64; stone 7 15 16 17; stair 9 11; ladder 1 10; rope 2; chain 3; lift 5',
  'platform_19': 'span 0 1; plat 3 4 5 6; stone 7 18; stair 8 9; ladder 11 12; rope 13 14; chain 15 16; lift 2',
  'platform_20': 'span 0 7; plat 5 6 14; stone 9 18; stair 15 16; rope 2; chain 3; ladder 1; net 4; lift 13'}),
 # Velscour's Castle (native size: one source pixel = one world unit)
 'velscour': dict(name="Velscour's Castle", scale=1.0, sheets={
  'traversal_01': 'span 6 8 11; plat 16 17 18; stone 19 20 21; ladder 23 24 25; rope 12; pillar 26 27 28 31 32 33 38 39 40',
  'traversal_02': 'plat 21 23 24; stone 25 26 27 28; ladder 29 30; stair 31 36 37; pillar 0 1 2 9 10 11 17 18 19',
  'traversal_03': 'plat 32 33 34 35; stone 18 20 21 22; ladder 26 27 29; chain 28; pillar 36 37 38 39 43 44 46 47 48',
  'traversal_04': 'span 22@74 23; plat 4 8 24 28; ladder 21; rope 17; chain 18; pillar 1 2 3 5 6 7 9 10 11',
  'traversal_05': 'plat 2@114 4@57 5@57; ladder 15 17; chain 16; pillar 0 1 3 12 13 14 24 25 27'}),
}
# The castle's texture squares, 20 a sheet in reading order (made to wrap by import.py)
SWATCHES = {'tiles_01': 'wall', 'tiles_02': 'iron', 'tiles_04': 'panel', 'foreground_01': 'frieze', 'tiles_03': 'floor', 'foreground_02': 'course'}

# Props: "<sheet>#<n> <world height> <layer> <on> <weight> <tag> [light]" (layer / on / tag / light as in tools/themes_new/spec.py).
# Sets a theme may ask for: the castle's outside, its halls, its chapel, its dungeon; and a few from the biome sheets.
PROPS = {
 'velscour_gates': '''setpieces_01#1 440 back floor 2 set fire|setpieces_01#0 440 back floor 2 set fire|setpieces_01#2 430 back floor 2 set fire|traversal_03#1 350 back floor 1 set fire
   traversal_03#4 280 back floor 2 set|traversal_01#0 260 back floor 1 set fire|traversal_01#2 230 back floor 2 set fire|traversal_03#0 220 back floor 2 set|setpieces_04#3 400 back floor 2 set warm
   setpieces_01#5 250 back floor 1 gate warm|traversal_01#3 220 back floor 1 gate|setpieces_04#14 220 back floor 1 set|traversal_03#6 190 back floor 1 set|setpieces_04#16 190 mid ground 2 lone|setpieces_04#15 200 mid ground 2 lone
   traversal_02#38 180 mid ground 1 lone|traversal_02#39 180 mid ground 1 lone|traversal_02#40 180 mid ground 1 lone|setpieces_01#18 110 back ground 2 bound|setpieces_01#16 100 back ground 2 bound|traversal_02#43 110 back ground 2 bound|traversal_03#31 90 back ground 1 bound
   setpieces_01#15 130 mid ground 3 fire fire|traversal_03#45 125 mid ground 2 fire fire|setpieces_04#12 190 mid ground 2 banner|traversal_03#9 210 mid ground 1 banner|setpieces_03#4 130 mid ground 1 work|setpieces_01#17 110 mid ground 1 work|objects_02#18 100 mid ground 2 goods|objects_02#19 80 mid ground 1 goods''',
 'velscour_hall': '''setpieces_02#13 270 back floor 2 set fire|setpieces_04#2 360 back floor 2 set|setpieces_04#10 260 back floor 2 set|setpieces_02#4 300 back floor 1 set fire|setpieces_04#4 300 back floor 1 set fire|objects_01#14 170 back floor 2 set fire|objects_01#7 190 back floor 2 set
   objects_01#16 170 back floor 1 set|objects_01#17 160 back floor 1 set|objects_02#15 180 back floor 1 set|setpieces_02#16 130 mid floor 2 work warm|objects_01#9 120 mid floor 2 work warm|objects_01#19 95 mid ground 1 goods warm|objects_01#20 85 mid ground 2 goods|objects_01#8 110 mid ground 1 goods
   objects_01#10 170 mid ground 2 lone|setpieces_04#15 200 mid ground 2 lone|objects_01#12 170 mid ground 1 lone|setpieces_02#2 280 back floor 1 set|setpieces_02#3 280 back floor 1 set|objects_01#13 140 mid ground 3 fire warm|setpieces_02#12 170 mid ground 2 fire warm|setpieces_04#17 150 mid ground 2 fire warm|setpieces_02#11 180 mid ground 1 fire fire
   objects_01#2 200 back wall 2 |objects_01#18 110 back wall 2|objects_01#4 130 back wall 2|objects_01#1 170 back wall 2|setpieces_02#7 200 back wall 1|objects_01#15 80 back wall 3 warm|objects_02#13 80 back wall 3 warm|setpieces_02#5 190 back wall 2|objects_01#11 120 back hang 2 warm|setpieces_02#6 130 back hang 1 warm''',
 'velscour_chapel': '''setpieces_04#0 380 back floor 2 set|setpieces_04#1 380 back floor 2 set|setpieces_04#5 290 back floor 2 set warm|setpieces_04#7 270 back floor 1 set fire|objects_03#0 270 back floor 1 set|setpieces_02#3 280 back floor 2 set|setpieces_02#2 280 back floor 1 set|objects_03#5 220 back floor 2 set|objects_03#6 220 mid ground 2 lone
   objects_03#16 120 back ground 2 bound|objects_03#4 130 mid floor 2 work warm|objects_02#4 140 mid floor 1 work warm|objects_03#8 130 mid ground 2 work|objects_03#9 120 mid floor 1 work|objects_03#7 160 mid ground 1 lone amber|objects_03#12 150 mid ground 2 lone warm|objects_03#14 130 mid ground 1 lone fire|objects_03#15 130 mid ground 1 work|objects_03#2 200 back floor 1 set|objects_03#13 140 mid ground 1 lone
   objects_03#11 150 mid ground 3 fire warm|setpieces_04#17 150 mid ground 2 fire warm|setpieces_04#9 180 mid ground 1 fire fire|objects_03#17 60 mid ground 1 goods|objects_03#18 50 mid ground 1 goods|objects_03#19 70 mid ground 1 goods|objects_03#1 170 back wall 2|setpieces_02#9 160 back wall 1|setpieces_02#5 190 back wall 2|objects_01#15 80 back wall 3 warm|traversal_05#28 90 back wall 2 fire|setpieces_04#8 130 back hang 2 warm''',
 'velscour_dungeon': '''setpieces_03#0 290 back floor 1 set fire|objects_02#3 220 back floor 2 set|setpieces_03#17 180 back floor 2 set fire|setpieces_03#16 190 back floor 2 set fire|setpieces_03#18 180 back floor 1 set|setpieces_03#3 270 back floor 1 set fire|traversal_04#13 190 back floor 2 set|traversal_04#0 220 back floor 1 set
   objects_02#6 150 mid ground 2 work|objects_02#8 140 mid ground 2 work|objects_02#9 130 mid floor 2 work|setpieces_03#9 160 mid ground 2 work|setpieces_03#12 150 mid ground 1 work|setpieces_03#13 150 mid ground 1 work|setpieces_03#14 140 mid ground 1 work|setpieces_03#11 150 mid ground 1 work|setpieces_03#10 160 mid ground 1 lone|setpieces_03#4 120 mid floor 1 work|setpieces_03#5 130 mid floor 1 work|setpieces_03#7 100 mid ground 1 work|setpieces_03#6 120 mid ground 1 work|objects_02#16 120 mid ground 1 work|objects_02#17 110 mid ground 2 fire fire
   objects_02#18 100 mid ground 3 goods|objects_02#19 80 mid ground 1 goods|objects_02#7 140 mid ground 3 fire fire|setpieces_03#15 120 mid ground 2 fire fire|objects_02#14 110 back wall 2|objects_02#11 100 back wall 3 fire|traversal_04#20 90 back wall 2 fire|objects_02#1 170 back wall 1|objects_02#5 130 back hang 2|traversal_02#35 120 back hang 1|objects_02#10 120 back hang 1 warm''',
}
# Extra banner, window and lamp fixtures from the biome sheets: themes name them next to their own props.
BIOME_PROPS = {
 'marsh': 'new_01A#9 130 back ground 2 lone|new_01B#11 150 mid floor 2 lone',
 'ashen': 'new_02B#13 140 mid ground 3 fire fire|new_02B#14 100 back ground 1 bound|new_02C#19 120 mid ground 2 fire fire|new_02C#16 190 back floor 2 set warm|new_02C#18 170 mid ground 1 work|new_02A#16 90 back ground 1 bound',
 'thornwood': 'new_04B#22 110 back floor 1 set',
 'saltwind': 'new_05C#14 190 mid floor 1 work',
 'cinder': 'new_08B#22 50 mid ground 1 rubble',
 'aqueduct': 'new_09B#1 200 back floor 2 set|new_09B#12 210 back floor 2 set|new_09C#12 170 back floor 1 set',
 'starless': 'new_10B#12 120 back ground 2 lone',
}

# ACT II "The Sunscorch": a haunted desert of buried kings (levels 61-76). Nine themes.
def _k(kit, *a, **o):   # spec._b sets kit=None itself, so kit='NNN' cannot be passed through it
    d = _b(*a, **o); d['kit'] = kit; return d
NEW_THEMES = {
 # 1. the town: lamplit adobe caravan town round a spring
 'sunscorch': _k('065', ('s_072', 's_077'), None, '79_20 79_08', '88_04', '83_18', '', '',
  """e18#0 400 back floor 3 tag=tree|e18#0 320 back floor 2 tag=tree|e18#5 230 back floor 1 tag=gate|e18#13 250 back floor 2 tag=set|x051#2 200 back floor 1 tag=set|d27#4 175 back floor 1 tag=set
   d28#4 210 back floor 1 amber tag=lone|x098#2 190 back ground 1 tag=banner|e18#14 120 back ground 1 tag=bound|e18#9 85 back ground 2 tag=bound
   e18#4 195 back floor 2 tag=stall|e02#1 195 back floor 1 tag=stall|e18#2 95 mid floor 1 tag=well|e02#12 150 mid ground 1 tag=board|x092#3 150 mid ground 1 tag=sign
   e18#3 170 mid ground 3 warm tag=lamp|d28#5 150 mid ground 2 amber tag=lamp|e02#2 110 mid ground 1 tag=cart|x085#3 60 mid ground 1 tag=seat
   e18#16 125 mid ground 1 tag=work|x073#3 150 mid ground 1 tag=work|x078#2 165 back floor 1 fire tag=work|x077#2 140 mid ground 1 tag=goods
   e18#1 75 mid ground 2 tag=goods|x078#3 80 mid ground 2 tag=goods|x076#3 55 mid ground 2 tag=goods|e02#3 70 mid ground 1 tag=goods|a04#3 55 front ground 1 tag=plant"""),
 # 2. oasis fringe, mirror oases, dry river: palms, reeds, dark teal pools, timber jetties
 'oasis': _b(('s_022', 's_021'), None, '79_11 79_07 79_16', '86_18', '88_12', 'river', '',
  """e18#0 420 back floor 3 tag=tree|e18#0 340 back floor 3 tag=tree|e18#0 270 back floor 2 tag=tree|e18#12 220 back floor 1 tag=gate|x013#3 170 back floor 1 tag=set|x075#3 185 back floor 1 tag=set
   d27#4 180 back floor 2 tag=set|d27#5 165 back floor 1 tag=set|e18#13 230 back floor 1 tag=set|d28#4 200 back floor 1 tag=lone|e18#2 95 mid floor 1 tag=lone|x075#2 125 mid ground 1 tag=lone
   e18#9 85 back ground 2 tag=bound|x054#2 160 mid ground 2 amber tag=lamp|e18#3 165 mid ground 2 warm tag=lamp|x073#3 150 mid ground 1 tag=work
   e18#1 75 mid ground 2 tag=goods|d26#5 80 mid ground 1 tag=goods|x076#3 55 mid ground 2 tag=goods|d27#3 55 mid ground 2 tag=rubble
   a04#3 110 mid ground 3 tag=plant|a04#3 150 back ground 2 tag=plant|a04#4 70 mid ground 1 tag=plant|a04#3 55 front ground 2 tag=plant""", water=[0.07, 0.2, 0.2]),
 # 3. caravan roads, grave roads: wrecked wagons, waystones, bones, buried market stalls
 'caravan': _k('065', ('s_022', 's_021'), None, '79_13 79_08', '88_16', '88_04', '', '',
  """e01#2 340 back floor 2 tag=tree|e18#0 330 back floor 1 tag=tree|e01#2 260 back floor 1 tag=tree|e18#12 220 back floor 1 tag=gate|e18#4 190 back floor 2 tag=set|x100#2 180 back floor 2 tag=lone
   e18#13 210 back floor 1 tag=set|d02#4 160 back ground 2 tag=lone|a04#0 155 back ground 1 tag=lone|x060#2 120 back floor 2 tag=lone|x074#2 85 mid floor 1 tag=lone
   x034#3 135 back floor 2 tag=cart|x040#3 90 mid ground 2 tag=cart|d02#5 80 back ground 2 tag=bound|x092#3 150 mid ground 1 tag=sign
   e18#3 165 mid ground 2 amber tag=lamp|d28#5 150 mid ground 1 amber tag=lamp|x077#2 140 mid ground 1 tag=goods|x008#2 90 mid ground 1 tag=goods|e02#3 70 mid ground 2 tag=goods
   x076#3 55 mid ground 2 tag=goods|e18#1 70 mid ground 1 tag=goods|a04#1 80 mid ground 2 tag=rubble|x040#2 100 mid ground 1 tag=rubble|d27#3 55 mid ground 2 tag=rubble
   a04#4 70 mid ground 2 tag=plant|a04#4 45 front ground 1 tag=plant"""),
 # 4. shifting dunes, golden expanse, copper dunes: open sand sea, half-buried obelisks and colossi
 'dunes': _k('065', ('s_072', 's_077'), None, '79_13 79_14', '88_01', '83_06', '', '',
  """x100#2 340 back floor 3 tag=tree|d25#4 320 back floor 2 tag=tree|e01#2 300 back floor 1 tag=tree|x100#2 230 back floor 2 tag=set|e18#13 270 back floor 1 tag=set|d25#4 220 back floor 1 tag=set
   e18#12 225 back floor 1 tag=gate|x084#3 210 back floor 2 tag=lone|d40#3 120 back floor 2 tag=lone|x074#2 100 back floor 3 tag=lone|x060#2 130 back floor 1 tag=lone|x059#3 90 mid ground 1 amber tag=lone
   d02#5 80 back ground 2 tag=bound|d02#4 150 back ground 1 tag=lone|x057#3 130 mid ground 2 amber tag=lamp|e18#3 165 mid ground 1 amber tag=lamp
   d26#5 80 mid ground 2 tag=goods|x076#3 55 mid ground 1 tag=goods|d27#3 55 mid ground 3 tag=rubble|d40#5 70 mid ground 2 tag=rubble|x093#3 80 mid ground 1 tag=rubble
   a04#4 70 mid ground 2 tag=plant|a04#4 45 front ground 1 tag=plant"""),
 # 5. salt flats, white gypsum sea, salt and glass expanse: white crust and fused glass under a huge moon
 'saltglass': _b(('s_072', 's_077'), None, '79_09 75_04', '88_03', '85_12', 'glacial', '',
  """d30#5 340 back floor 3 crystal tag=tree|d20#4 300 back floor 2 tag=tree|d30#5 230 back floor 2 crystal tag=set|x094#3 210 back floor 1 tag=gate|x032#2 170 back floor 1 fire tag=set|x037#3 150 back floor 2 tag=set
   d20#4 180 back floor 2 tag=lone|x049#2 100 mid floor 1 crystal tag=lone|x042#2 110 mid ground 1 crystal tag=lone|x042#3 150 mid ground 1 pale tag=lone|x093#2 140 back ground 1 tag=lone
   x016#2 150 back ground 2 tag=work|x032#3 110 mid ground 1 fire tag=fire|x038#3 165 mid ground 3 pale tag=lamp|x070#3 160 mid ground 1 pale tag=lamp
   x038#2 100 mid ground 2 tag=goods|x016#3 85 mid ground 2 tag=goods|d20#5 80 mid ground 2 tag=rubble|x093#3 75 mid ground 1 tag=rubble
   d20#4 90 mid ground 3 tag=plant|d20#4 50 front ground 1 tag=plant"""),
 # 6. red erg, basalt ravines, storm sands: red sand, black basalt, a sandstorm at ember dusk
 'rederg': _k('063', ('s_020', 's_013'), None, '79_06 75_10', '88_07', '88_09', '', '',
  """d24#3 360 back floor 3 fire tag=tree|e16#0 320 back floor 2 tag=tree|e16#3 300 back floor 2 tag=tree|d24#3 240 back floor 2 fire tag=set|e16#13 260 back floor 1 tag=set|d23#5 230 back floor 1 fire tag=set
   e16#12 225 back floor 1 tag=gate|e16#3 160 back floor 2 tag=lone|x093#2 150 back ground 1 tag=lone|d02#4 150 back ground 1 tag=lone|x060#2 120 back floor 1 tag=lone
   e16#8 80 back ground 2 tag=bound|e16#4 165 mid ground 2 fire tag=lamp|d23#4 100 mid ground 2 fire tag=fire|e16#2 135 mid ground 1 tag=sign
   x040#3 90 mid ground 1 tag=cart|x039#3 140 mid ground 1 tag=work|e16#1 80 mid ground 1 tag=goods|d23#3 75 mid ground 1 tag=goods
   e16#3 90 mid ground 3 tag=rubble|x093#3 80 mid ground 2 tag=rubble|x040#2 100 mid ground 1 tag=rubble|a04#4 70 mid ground 2 tag=plant|e16#3 45 front ground 1 tag=rubble"""),
 # 7. necropolis of kings, temple roads, sunken monuments: an open-air avenue of ruined temples
 'necropolis': _k('066', ('s_072', 's_077'), None, '79_02 79_17', '84_15', '83_09', '', '',
  """d25#4 340 back floor 3 tag=tree|x100#2 310 back floor 2 tag=tree|e18#13 300 back floor 2 tag=tree|d25#5 230 back floor 1 tag=gate|d26#4 210 back floor 3 tag=set|x059#2 215 back floor 1 tag=set
   x051#2 200 back floor 1 tag=set|d25#4 240 back floor 2 tag=set|d28#4 235 back floor 2 tag=lone|x084#3 185 back floor 1 tag=lone|x076#2 150 back ground 1 tag=set|x074#2 95 mid floor 2 tag=lone
   e18#14 125 back ground 2 tag=bound|e18#9 85 back ground 1 tag=bound|d25#3 150 mid ground 3 crystal tag=fire|x100#3 150 mid ground 1 fire tag=fire|x054#2 160 mid ground 1 amber tag=lamp
   d26#3 105 mid ground 2 tag=grave|x074#3 130 mid ground 1 tag=work|d26#5 80 mid ground 2 tag=goods|x051#3 90 mid ground 1 tag=goods
   d40#5 70 mid ground 2 tag=rubble|d27#3 55 mid ground 2 tag=rubble|a04#4 65 mid ground 1 tag=plant|a04#4 45 front ground 1 tag=plant"""),
 # 8. inside the Great Pyramid: torchlit gold and sandstone, sarcophagi, canopic jars, linen and reliefs
 'pyramid': _k('066', ('s_072', 's_077'), ('mat:88_04', [.52, .42, .3]), '79_12 79_05', '83_18', '83_09', '', '',
  """d25#4 320 back floor 3 tag=set|e18#13 290 back floor 2 tag=set|d26#4 215 back floor 3 tag=set|x059#2 220 back floor 2 tag=set|x051#2 200 back floor 1 tag=set|d28#4 225 back floor 2 amber tag=lone
   d25#5 225 back floor 1 tag=gate|x025#3 175 back floor 2 tag=set|d26#3 110 mid ground 3 tag=grave|x028#2 110 mid ground 1 tag=work|x027#2 150 back ground 1 tag=work|x074#3 130 mid ground 1 tag=work
   x100#3 150 mid ground 2 fire tag=fire|x052#2 85 mid ground 2 warm tag=fire|x052#3 110 mid ground 1 warm tag=lamp|d28#5 150 mid ground 2 amber tag=lamp
   d26#5 80 mid ground 3 tag=goods|x051#3 90 mid ground 2 tag=goods|x078#3 80 mid ground 1 tag=goods|d28#3 70 mid ground 1 tag=goods|x089#2 85 mid ground 1 tag=goods|d27#3 55 mid ground 1 tag=rubble
   d39#3 135 back wall 3 fire|x054#3 115 back wall 2|x076#2 130 back wall 2|x077#3 140 back wall 1
   d37#5 75 back hang 2 warm|x043#3 100 back hang 1""", bays=430),
 # 9. buried astronomy halls, star vaults, the Dune Below: deep indigo and brass
 'starvault': _b(('s_081', 's_029'), ('mat:90_09', [.44, .42, .6]), '80_19 80_06', '90_03', '90_11', 'starless', '',
  """e19#13 320 back floor 3 tag=set|e19#1 230 back floor 2 tag=set|x083#2 235 back floor 2 tag=set|e19#12 230 back floor 1 tag=gate|x080#2 195 back floor 1 pale tag=set|d30#3 200 back floor 1 tag=set
   d30#5 230 back floor 2 crystal tag=lone|x079#3 175 back floor 3 tag=lone|x004#2 185 back floor 1 tag=lone|d29#3 170 mid floor 1 amber tag=lone|d32#6 170 mid ground 1 violet tag=lone
   e19#6 90 back ground 1 tag=bound|e19#4 150 mid ground 2 pale tag=lamp|x042#3 150 mid ground 1 crystal tag=lamp|x081#2 120 mid ground 1 violet tag=work
   x082#2 190 mid ground 2 tag=work|d29#4 165 mid ground 1 tag=work|e19#2 150 mid ground 1 tag=work|x079#2 60 mid ground 2 tag=work|x082#3 80 mid ground 1 tag=goods
   x004#3 130 mid ground 1 tag=goods|x003#2 110 mid ground 1 tag=goods|x042#2 110 mid ground 1 crystal tag=goods
   e19#14 230 back wall 2 pale|e19#3 150 back wall 2|e19#0 95 back wall 2 crystal|x080#3 95 back wall 1 pale|x081#3 80 back wall 1
   x049#3 85 back hang 2 crystal|d37#5 75 back hang 1 amber""", bays=430),
}

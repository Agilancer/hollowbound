# NOTE: spec._b() sets kit=None itself, so a topper kit is passed as dict(_b(...), kit='NNN')
# ACT III, CITY STATE PHOBOS: nine districts, west to east, poor and low to rich and high
NEW_THEMES = {
 # the Barbican and the Barracks Ward: grey killing ground, winches, racks, curfew lanterns
 'ph_barbican': _b(('s_020', 's_013'), None, '73_18 73_14 73_09', '83_01', '83_05', 'guard keep', '',
  """e13#13 460 back floor 2 tag=tree|e13#12 400 back floor 1 tag=tree|e01#14 540 back floor 1 tag=landmark|e10#13 290 back floor 2 tag=set|e10#9 250 back floor 1 tag=set|d05#4 190 back floor 1 tag=set
   e10#12 230 back floor 1 tag=gate|e10#4 150 back floor 1 tag=work|x097#3 140 back ground 1 tag=set|x088#2 190 back ground 1 tag=lone|x097#2 105 mid ground 1 tag=lone|x009#2 125 back ground 2 tag=bound|e12#9 125 back ground 1 tag=bound
   e12#1 170 mid ground 3 amber tag=lamp|d05#5 160 mid ground 1 amber tag=lamp|e10#1 130 mid ground 2 fire tag=fire|x090#2 175 mid ground 2 tag=banner|e02#12 150 mid ground 1 tag=board
   e17#4 125 mid ground 2 tag=work|d06#3 105 mid ground 1 tag=work|d06#4 125 mid ground 1 tag=lone|d06#5 90 mid ground 1 tag=work|d05#3 110 mid ground 1 tag=work|x007#2 100 mid ground 1 tag=work
   x010#2 120 mid floor 1 tag=siege|x007#3 130 mid floor 1 tag=siege|x008#2 85 mid ground 2 tag=goods|x010#3 50 mid ground 2 tag=goods|d07#3 60 mid ground 1 tag=rubble|d08#5 80 back hang 1|d40#5 40 front ground 1 tag=rubble"""),
 # the Cinder Quarter: soot-black shells, standing chimneys, a burnt chandlery, embers
 'ph_cinder': _b(('s_020', 's_013'), None, '77_11 80_05', '82_10', '88_09', 'smithy ashen', '',
  """x033#3 330 back floor 3 tag=tree|e16#0 320 back floor 2 tag=tree|e16#13 270 back floor 2 tag=set|e16#14 250 back floor 2 tag=set|x040#2 200 back floor 2 tag=set|e16#12 220 back floor 1 tag=gate
   x034#2 170 back floor 1 fire tag=set|x078#2 150 back ground 1 fire tag=set|x031#3 105 back ground 1 fire tag=set|d07#5 150 back ground 2 fire tag=lone|x052#2 95 mid ground 2 warm tag=lone|x052#3 80 mid ground 1 warm tag=work
   e16#8 85 back ground 2 tag=bound|e16#4 165 mid ground 3 fire tag=lamp|d23#4 95 mid ground 2 fire tag=fire|e16#2 135 mid ground 1 tag=sign
   x034#3 110 mid ground 1 tag=cart|x040#3 85 mid ground 1 tag=cart|e16#1 80 mid ground 1 tag=goods|d23#3 70 mid ground 1 tag=goods|x041#2 65 mid ground 1 tag=goods|d07#4 55 mid ground 1 tag=goods
   x002#3 70 mid ground 2 tag=rubble|e16#3 75 mid ground 2 tag=rubble|d07#3 60 mid ground 1 tag=rubble|e16#3 40 front ground 1 tag=rubble"""),
 # the Rookeries: sepia brick slums, washing lines, crows, rag-pickers' carts, hidden houses
 'ph_rookeries': _b(('s_022', 's_021'), None, '77_07 72_08', '82_12', '88_04', 'tenement', '',
  """e01#2 370 back floor 2 tag=tree|e12#13 320 back floor 2 tag=tree|e01#14 500 back floor 1 tag=landmark|e02#7 200 back floor 2 tag=set|e02#5 180 back floor 3 tag=set|e12#2 160 back floor 2 tag=set
   e12#12 220 back floor 1 tag=gate|e01#0 170 mid floor 1 tag=well|d31#5 135 back ground 3 tag=bound|x026#0 90 back ground 1 tag=bound|e03#3 150 mid ground 2 tag=lone|x088#2 185 back ground 1 tag=lone
   d13#5 160 mid ground 2 amber tag=lamp|e14#2 150 mid ground 1 amber tag=lamp head=0.8|e02#12 150 mid ground 1 tag=board|x092#3 150 mid ground 1 tag=sign
   e02#2 100 mid ground 2 tag=cart|x040#3 85 mid ground 1 tag=cart|x048#2 135 mid ground 1 tag=goods|x014#2 120 mid ground 1 tag=goods|x008#2 80 mid ground 2 tag=goods|e02#3 55 mid ground 2 tag=goods|d07#4 55 mid ground 2 tag=goods|x048#3 55 mid ground 1 tag=goods
   x027#2 115 mid ground 1 tag=work|e03#2 75 mid ground 1 tag=plant|a04#4 50 mid ground 1 tag=plant|a04#2 45 front ground 2 tag=plant"""),
 # Chainmarket: brick and paving, pillories, toll posts, chained stalls, relic sellers, the silent bell
 'ph_market': dict(_b(('s_072', 's_077'), None, '78_13 73_03', '83_04', '88_04', '', '',
  """e01#14 520 back floor 1 tag=landmark|e13#13 440 back floor 2 tag=tree|e12#13 310 back floor 1 tag=tree|e02#6 280 back floor 2 tag=set|e12#3 230 back floor 1 tag=lone|e12#0 230 back floor 1 tag=lone
   e12#12 220 back floor 1 tag=gate|e02#0 185 mid floor 1 tag=well|e02#1 190 mid floor 3 tag=stall|x089#3 165 mid floor 2 tag=stall|x048#2 145 mid floor 1 tag=stall|e07#2 180 back floor 1 tag=set
   x097#2 110 mid ground 3 tag=lone|x088#2 190 back ground 1 tag=lone|x095#2 170 mid ground 2 tag=lone|x095#3 150 back ground 1 tag=work|x088#3 110 mid ground 1 tag=work|e12#9 125 back ground 2 tag=bound
   e02#9 165 mid ground 3 warm tag=lamp head=0.6|e12#1 170 mid ground 1 amber tag=lamp|e02#12 150 mid ground 1 tag=board|x092#3 150 mid ground 1 tag=sign|x090#2 175 mid ground 1 tag=banner
   e02#2 100 mid ground 1 tag=cart|x003#2 130 mid ground 1 tag=goods|x008#2 80 mid ground 2 tag=goods|e02#3 55 mid ground 2 tag=goods|x048#3 55 mid ground 1 tag=goods|e02#13 50 mid ground 1 tag=seat|e02#3 45 front ground 1 tag=goods"""), kit='049'),
 # the Drowned Wharf and the Tanners' Steps: wet decking over a foul canal, cranes, hulks, hide racks
 'ph_wharf': _b(('s_022', 's_021'), None, '72_07 77_05', '86_07', '86_08', 'river mill', '',
  """x033#1 310 back floor 2 tag=tree|x009#3 290 back floor 2 tag=tree|x066#2 260 back floor 1 tag=set|e10#9 240 back floor 1 tag=set|x015#2 180 back floor 2 tag=set|d10#5 175 back floor 1 tag=set|x014#3 175 back floor 1 tag=set
   e14#4 185 mid floor 1 tag=gate|e14#11 215 back floor 1 tag=gate|e14#13 100 back ground 2 tag=bound|e14#12 90 back ground 2 tag=bound|x015#3 115 mid ground 1 tag=lone|x017#2 130 mid ground 1 tag=lone|x088#2 185 back ground 1 tag=lone
   e14#2 150 mid ground 3 amber tag=lamp head=0.8|d13#5 160 mid ground 1 amber tag=lamp|d12#4 150 mid ground 1 tag=sign
   e14#1 135 mid ground 1 tag=work|x016#2 150 mid ground 2 tag=work|x018#2 110 mid ground 1 tag=work|x017#3 100 mid ground 1 tag=work|x013#2 150 mid ground 1 tag=work|d10#3 130 mid ground 1 tag=work
   e14#3 80 mid ground 2 tag=goods|e14#0 60 mid ground 2 tag=goods|x036#3 70 mid ground 2 tag=goods|x016#3 90 mid ground 1 tag=goods|x029#2 80 mid ground 1 tag=goods|x008#2 80 mid ground 1 tag=goods|e14#0 45 front ground 1 tag=goods""",
  water=[0.07, 0.16, 0.15]),
 # the Bone Yards: bone-joint flags, grave rows, charnel niches, the cracked bell
 'ph_bones': _b(('s_072', 's_077'), None, '75_18 74_10', '84_02', '84_01', 'charnel crypt', '',
  """e05#3 400 back floor 2 tag=tree|e01#2 370 back floor 2 tag=tree|e05#11 300 back floor 1 tag=set|e17#2 235 back floor 1 tag=lone|d02#4 230 back floor 2 tag=set|e07#14 220 back floor 1 tag=set|e07#0 210 back floor 2 tag=set
   e07#13 190 back floor 1 tag=set|d01#4 170 back ground 1 tag=set|x050#3 130 back ground 1 tag=set|e05#12 220 back floor 1 tag=gate|d02#5 90 back ground 3 tag=bound|e05#8 80 back ground 1 tag=bound|x026#0 90 back ground 1 tag=bound
   e05#0 80 mid ground 4 tag=grave|e05#1 85 mid ground 2 tag=grave|e07#1 90 mid ground 2 tag=grave|d01#3 60 mid ground 2 tag=grave|e05#2 150 mid ground 1 tag=lone|x091#2 140 mid ground 1 tag=lone|x050#2 115 mid ground 1 tag=lone
   x090#3 165 mid ground 2 pale tag=lamp head=0.6|x026#2 160 mid ground 2 pale tag=lamp|e03#3 150 mid ground 1 tag=lone|x028#3 155 mid ground 1 tag=board
   x028#2 110 mid ground 1 tag=work|x026#3 160 back ground 1 tag=goods|x027#3 70 mid ground 1 tag=goods|d40#5 45 mid ground 2 tag=rubble|a04#4 50 mid ground 2 tag=plant|a04#4 40 front ground 1 tag=plant"""),
 # the Mages' Rise and Dukes' Row: violet-grey ashlar, ward anchors, orreries, statues, wrought iron
 'ph_rise': _b(('s_020', 's_013'), None, '80_04 80_08', '83_14', '90_18', 'manor cult', '',
  """e13#12 410 back floor 2 tag=tree|e13#13 460 back floor 1 tag=tree|e11#12 320 back floor 2 tag=set|e19#12 280 back floor 2 tag=set|e19#13 300 back floor 1 tag=set|e11#2 260 back floor 1 tag=lone|e12#0 230 back floor 1 tag=lone
   e11#11 225 back floor 1 tag=gate|e02#0 190 mid floor 1 tag=well|d30#5 220 back ground 2 crystal tag=lone|x099#2 175 mid ground 3 violet tag=lone|d31#3 220 back ground 1 tag=lone|d32#6 160 mid ground 1 violet tag=lone
   e19#1 190 back floor 1 tag=lone|x004#2 160 mid ground 1 tag=lone|e19#4 150 mid ground 1 crystal tag=lone|x022#2 150 mid ground 1 tag=lone|x020#3 175 back ground 1 tag=set|x021#2 140 mid ground 1 tag=lone|x086#2 150 mid ground 1 tag=lone
   e13#7 125 back ground 3 tag=bound|e12#9 125 back ground 1 tag=bound|x090#3 165 mid ground 3 violet tag=lamp head=0.6|e13#0 150 mid ground 1 violet tag=lamp|e11#0 150 mid ground 1 violet tag=fire|x090#2 175 mid ground 1 tag=banner
   x019#2 130 mid ground 1 tag=work|x022#3 90 mid ground 1 tag=work|x023#2 140 mid ground 1 tag=rubble|x085#3 60 mid ground 1 tag=seat|e02#13 50 mid ground 1 tag=seat|d37#5 75 back hang 2 violet|e03#2 70 mid ground 1 tag=plant"""),
 # the Foundry and Armoury works: iron floors, furnaces, bellows, bell moulds, automata
 'ph_foundry': dict(_b(('s_020', 's_013'), ('mat:89_01', [.52, .42, .38]), '78_01 78_07 78_05', '89_15', '89_09', '', '',
  """x033#3 340 back floor 2 tag=set|d21#3 300 back floor 1 fire tag=set|d38#3 260 back floor 1 tag=set|x033#1 240 back floor 2 tag=set|x035#2 190 back floor 2 tag=set|x035#3 200 back floor 1 tag=set|d38#5 200 back floor 1 tag=set
   x034#2 190 back floor 1 fire tag=set|x032#2 150 back floor 1 fire tag=set|x031#3 115 back ground 2 fire tag=set|x024#2 190 back ground 1 tag=lone|x062#2 170 back ground 1 tag=set|e16#12 220 back floor 1 tag=gate
   x031#2 150 mid ground 2 fire tag=work|d22#5 130 mid ground 2 fire tag=fire|x032#3 125 mid ground 1 fire tag=fire|d22#4 120 mid ground 2 tag=work|x021#3 140 mid ground 1 tag=work|x019#3 70 mid ground 2 tag=work|x019#2 140 mid ground 1 tag=work|x039#3 165 mid ground 1 tag=work
   x023#2 145 mid ground 2 tag=lone|x023#3 110 mid ground 2 tag=work|d06#4 125 mid ground 1 tag=lone|x062#3 140 mid ground 1 tag=lone|e16#4 165 mid ground 2 fire tag=lamp
   x034#3 110 mid ground 1 tag=cart|x008#2 80 mid ground 1 tag=goods|x010#3 50 mid ground 2 tag=goods|x036#3 70 mid ground 1 tag=goods
   d39#3 150 back wall 2 fire|e13#3 175 back wall 2|x065#3 130 back wall 2|e07#4 70 back wall 1 warm|d22#3 115 back hang 2|d21#5 85 back hang 1 fire""", bays=430), kit='052'),
 # the Undercroft: sewers, filter works, leech tanks, smugglers' cisterns, a green-lit lake
 'ph_undercroft': dict(_b(('s_020', 's_013'), ('mat:86_01', [.42, .5, .42]), '76_12 76_06 76_08', '86_08', '86_20', '', '',
  """e06#0 230 back floor 2 tag=set|e06#3 210 back floor 1 tag=set|d11#3 220 back floor 1 tag=set|x030#3 195 back floor 2 green tag=set|e06#1 190 back floor 1 tag=set|x061#3 190 back floor 1 tag=set|x014#3 180 back floor 2 tag=set
   e06#13 180 back floor 1 tag=set|d11#5 170 back floor 1 tag=set|x064#2 170 back floor 2 tag=set|d10#5 170 back ground 1 tag=set|x012#2 160 back floor 1 tag=set|e06#11 220 back floor 1 tag=gate|e06#8 90 back ground 2 tag=bound
   x026#2 160 mid ground 2 green tag=lamp|d13#5 160 mid ground 1 green tag=lamp|x063#2 150 back ground 1 warm tag=lone|x017#2 130 mid ground 1 tag=lone|x092#3 150 mid ground 1 tag=sign
   x064#3 150 mid ground 1 tag=work|x029#3 140 mid ground 2 tag=work|x013#2 150 mid ground 1 tag=work|x062#3 140 mid ground 1 tag=work|x012#3 110 mid ground 1 tag=work|d09#5 70 mid ground 1 tag=work
   x030#2 160 mid ground 1 tag=goods|x029#2 85 mid ground 3 tag=goods|x014#2 120 mid ground 2 tag=goods|x063#3 90 mid ground 1 tag=goods|x008#2 80 mid ground 1 tag=goods|d07#4 55 mid ground 1 tag=goods
   d35#3 90 back wall 2 green|x065#3 130 back wall 2|d03#5 100 back wall 1 green|d35#4 72 back hang 2 green|d11#4 110 back hang 1""", bays=430, water=[0.09, 0.2, 0.11]), kit='064'),
}

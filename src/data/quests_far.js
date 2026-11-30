// VELSCOUR : HOLLOWBOUND — the Far Road's quests (41-60): the main tale on from q_white_aisle, and errands by the way.
// farQuests(rw, gear) is joined into QUESTS by quests.js (the main chain after the older one, the errands at the end).
export function farMain(rw, gear) {
  const M = (id, name, giver, turnin, level, after, area, offer, progress, done, steps, reward) => ({ id, name, giver, turnin, level, after, area, main: true, offer, progress: [progress], done, steps, reward });
  return [
    M("q_postern", "What Was Under the Visors", "elsabet", "odlin", 41, "q_white_aisle", "drowned", [
      "We took the helms off. You were right not to stay for it. There was a road under them. A map, pricked into the skin, the same one a hundred times, and at the end of it a castle.",
      "The postern below the Ossuary Chapel has not been opened since my grandfather bricked it. My mason had it down by noon. He says the bricks were laid from outside.",
      "Go and see where the road begins. My grandfather's bailiff had charge of the Hundred beyond the wall. If there is still a bailiff, he will have kept the accounts. They always do.",
    ], "Through the White Door, down past the Ossuary Chapel, and out by the postern. Odlin Reed keeps the causeway.", [
      "From the Castellan? Of Thornwall? Well. She's eleven quarters behind on the causeway.",
      "Road? Oh, there's a road. It goes to a castle. You'll not want it. Nobody wants it. They only find they're on it.",
    ], [{ t: "visit", map: "drowned_1" }, { t: "kill", area: "drowned", n: 15 }, { t: "talk", npc: "odlin" }], rw(41, 1.0, gear("body", 3))),
    M("q_red_king", "Everything the Water Owes", "odlin", "odlin", 42, "q_postern", "drowned", [
      "You want the road, you want the tithe barn, for the road goes by it. And the Red King sits in it, taking tithe. He takes a tenth. He's very exact about which tenth.",
      "He was my lord's reeve. I know his writing. Put him off the land, and I'll show you the dry way to the Thornreach.",
    ], "The Sunken Tithe, past the causeway. He's red and he's large and he's in the barn.", [
      "Off the land. There. I can write that in. 'Evicted.' It's a lovely word, I'd forgot how it's spelt.",
      "The dry way's behind the barn. Mind the hedge. I mean it. Mind it. There's an anchoress up in the canopy will tell you the rest.",
    ], [{ t: "boss", mob: "red_king_of_the_mire" }], rw(42, 1.1, gear("offhand", 3))),
    M("q_rootthrone", "A Hedge to Keep His Road Private", "thistle", "thistle", 44, "q_red_king", "thornreach", [
      "He asked for a hedge, the lord of the road. He said please. I've it from my grandmother, who planted it. It was the please that frightened her.",
      "It has a seat now, at the bottom of the Knotted Stair. A hedge with a seat is thinking of being a king, dear. It grows toward Thornwall a hand every year, and it's done growing by hands.",
      "Five of you, down. I'll hold the gate open. It's fond of me.",
    ], "The gate's by Sister Thistle, in the Gallows Canopy.", [
      "I felt it sit down. No. I felt it stop.",
      "It'll be only a hedge, for a while. Follow the stone out of it: the aqueduct. It ran from his cisterns. Everything here ran from him or to him.",
    ], [{ t: "talk", npc: "thistle" }, { t: "dungeon", id: "rootthrone" }], rw(44, 1.2, gear("weapon", 3), 1)),
    M("q_floodgates", "Buried Upward", "thistle", "corbel", 46, "q_rootthrone", "aqueduct", [
      "There's a mason on the aqueduct, a cheerful sort, a brick a day. Tell him the hedge won't trouble his arches.",
      "And ask him what's walking in the dry channel. My birds won't cross it. What birds I have.",
    ], "The Dry Channel, past the canopy. The Undertaker walks it. The Cradle is at the far gates.", [
      "Both? The Undertaker, and the Cradle? Who's rocking it now, then? No. No, don't tell me. Nobody. Good.",
      "Channel's running. Listen to it. That's forty leagues of arch with something to do again. The coast's straight on.",
    ], [{ t: "boss", mob: "phx_dh_11_09_the_deluge_undertaker" }, { t: "boss", mob: "phx_dh_11_10_the_cradle_of_ten_floodgates" }, { t: "talk", npc: "corbel" }], rw(46, 1.1, gear("head", 3))),
    M("q_drowned_light", "They Always Arrive", "corbel", "marra", 48, "q_floodgates", "saltwind", [
      "There's a light at Lanternless Quay that went down whole. Standing up. I'd have liked to see the footings on that.",
      "Now the water's running I can see it from the last arch, nights, down under the swell. Somebody's lit it. Marra keeps the quay. She'll want to know who.",
    ], "Marra Coil, on Lanternless Quay. Five for the Drowned Light.", [
      "He's struck his colours? Him? ...Aye. I saw the lamp go out. First dark I've had off that water in twenty year.",
      "He had sailing orders on him, I'll wager. 'Hold the strait till I am home.' They've all got the one letter, these lords' men. Up, then. The Stormcrown. There's no other way round.",
    ], [{ t: "talk", npc: "marra" }, { t: "dungeon", id: "drownlight" }], rw(48, 1.2, gear("amulet", 3), 1)),
    M("q_stormcrown", "A Very Neat Row", "marra", "ashby", 49, "q_drowned_light", "stormcrown", [
      "There's a daft surveyor on the heights, mapping the lightning. Ashby. I sold them a hat. Find out if they've still got it.",
      "Every ship I ever lost was looking at a storm standing still over that crown. I'd know why it stands.",
    ], "The Rod-Fields, then the Crown Stair. The Manta rides the top of the storm.", [
      "She's down? Oh. Oh, she was beautiful. You're quite right. She was also the weather.",
      "Look: it's drifting. The storm's leaving! Do you know what that row of rods was for? It's a fence. They weren't keeping the sky out. They were keeping the castle lit.",
    ], [{ t: "boss", mob: "tempest_manta" }, { t: "talk", npc: "ashby" }], rw(49, 1.1, gear("ring", 3))),
    M("q_bastion", "Relief in the Spring", "ashby", "isolde", 51, "q_stormcrown", "hoarfrost", [
      "There's a knight down in the pass who waves to me. Every dawn. I wave back. I don't believe they can see me. I think they're keeping warm.",
      "Behind them there's a fort, and I've drawn it every week for a year, and it's never once been in the same place.",
    ], "Dame Isolde, in the Cloister Under Ice. Five for the Frozen Bastion.", [
      "It is down. Then the garrison is relieved. I shall enter it in the log when my hand opens.",
      "We were set to see that nothing came down this pass from the castle. I see now nothing was ever going to. We were the lock on the outside. Go on. I should like, just once, to be late somewhere.",
    ], [{ t: "talk", npc: "isolde" }, { t: "dungeon", id: "bastion" }], rw(51, 1.2, gear("body", 3), 1)),
    M("q_ash", "It Starts to Stand Up", "isolde", "ember_wick", 53, "q_bastion", "ashwaste", [
      "The far side of the pass is ash. There are children raking it. I have watched them from the wall for years and could not leave my post to ask why.",
      "I have no post now. But my knees are slow to believe it. Ask them for me, and do what wants doing.",
    ], "The Grey Harvest, then the Pyre Fields. The Mother of Ash is making more.", [
      "She's stopped? She's not making any more of him?",
      "I raked up what was left and there was a bit that wasn't grey. I'm keeping it. You can have this, it was going to be his.",
    ], [{ t: "kill", area: "ashwaste", n: 20 }, { t: "boss", mob: "mother_of_ash" }, { t: "talk", npc: "ember_wick" }], rw(53, 1.1, gear("offhand", 3))),
    M("q_furnace", "She's Never Been Hotter", "ember_wick", "grist", 54, "q_ash", "cinderworks", [
      "The fire came up out of the works. It's the hole in the Grey Harvest, you can feel it in your teeth.",
      "Grist went down to see about it, and Grist's too deaf to shout to. If it's still lit it'll come up again. It only burned us the once because there was only the once of us.",
    ], "Down through the Grey Harvest into the Cinderworks. Grist minds the stair at the Great Crucible.", [
      "Out? Stone out? Give us your hand. No, the other one. Feel that. That's cold iron. That's the loveliest thing.",
      "I had a look in the ash pan. Buckles. Thousands. She weren't smelting ore. She were making him a floor to walk home on.",
    ], [{ t: "talk", npc: "grist" }, { t: "dungeon", id: "furnace" }], rw(54, 1.2, gear("weapon", 3), 1)),
    M("q_eye_below", "Please Don't Be Interesting", "grist", "vesper", 56, "q_furnace", "starless", [
      "Past the pyres the road goes into the dark, and it's not a dark like a shut door. I tapped it with a hammer. It looked at the hammer.",
      "There's an astronomer lives in it. Lives. Sends up for lamp oil, and never lights a lamp. Ask about that, and all.",
    ], "Through the Pyre Fields to the Starless Deep. Vesper, at the Observatory.", [
      "Look up. No, do. There's one. That's Ansel's Nail. I named it for my brother.",
      "And there, that's not a star. That's a window. Somebody is sitting up in the castle with a lamp. Go and tell them he is not coming. Go and make it so.",
    ], [{ t: "talk", npc: "vesper" }, { t: "dungeon", id: "eyebelow" }], rw(56, 1.2, gear("head", 3), 1)),
    M("q_velgate", "Are You Expected?", "vesper", "king_osric", 57, "q_eye_below", "velgate", [
      "That is the Long Approach. I used to see him walk up it, evenings, with his hands behind his back, like a man thinking of a present to buy.",
      "There is an old fellow by the road who says he's a king. He is. Be kind, and ask him how the gate is opened.",
    ], "The Black Oathknight wears the nine keys, at the Gate of Nine Locks.", [
      "All nine? Let me... no. No, you hold them. I know what it does to one.",
      "He asked you, I suppose? And what did you say? ...Ha. Ha! Ninety years I stood here and it never came to me to say 'No.'",
    ], [{ t: "talk", npc: "king_osric" }, { t: "boss", mob: "black_oathknight" }], rw(57, 1.1, gear("ring", 3))),
    M("q_long_table", "Dinner Is Served", "king_osric", "dowager", 58, "q_velgate", "velhall", [
      "Through the doors, then. There will be an old lady by the fire. Give her my compliments. She will not remember me. We were engaged.",
      "She'll tell you not to sit. Do not sit. But somebody is sitting, at the head of the Long Table, and while he does this house thinks it has a master coming. Put out his light.",
    ], "Tib, the page, past the Gallery of Set Places. Five, and nobody sits down.", [
      "Out? The whole candelabrum? Then we have had the last course. How very strange to be merely old.",
      "Osric sent you. He never could say it himself. Ninety years, by a road, in the rain, for a woman who had gone in to supper. Well. Help me up.",
    ], [{ t: "talk", npc: "dowager" }, { t: "dungeon", id: "longtable" }], rw(58, 1.2, gear("amulet", 3), 1)),
    M("q_oubliette", "Say Each Other's Names", "dowager", "tally", 59, "q_long_table", "veldungeon", [
      "Beneath us are the ones who complained. I heard them, for the first thirty years. I took up humming.",
      "There was a midwife. Tally. She delivered one of mine. I should like to hear that she is alive, and I should like somebody else to go down and find out, and I am ashamed of both.",
    ], "The Cells, down from the Receiving Hall. Tally, in the Lower Kept. Five for the Oubliette.", [
      "He's let go? The Saint? Then read me one. Off the wall. Any one. ...Oh. Oh, that's her. That's my girl's name. I had it all the time, I only hadn't the light.",
      "I'll stop the count, then. Nine thousand, four hundred and seven. There's an abbot up in the Choir Loft who'll want you. Go and break that chair.",
    ], [{ t: "talk", npc: "tally" }, { t: "dungeon", id: "oubliette" }], rw(59, 1.2, gear("body", 3), 1)),
    M("q_empty_throne", "Nowhere for Him to Sit", "tally", "halden", 60, "q_oubliette", "velchapel", [
      "The Eighth Nave, past the gallery, and up. Abbot Halden. He's kept a door all his life that nobody told him was a door.",
      "Twenty of you. I'll count them out and I'll count them in. I'm good at it. It's all I am good at. Go on.",
    ], "The Choir Loft. Abbot Halden opens the Empty Throne. Twenty.", [
      "Listen. ...No. Nothing. I have been abbot of that sound for forty years. Forgive me. I'm going to sit on this step.",
      "It is firewood. He'll come up that stair one day, for he is still expected, and he will find a cold room, and no chair, and you. Tell the Castellan the coffin may be put to some other use.",
      "I did look, at the end. Where he'd have sat. The old king wanted to know. It was warm.",
    ], [{ t: "talk", npc: "halden" }, { t: "dungeon", id: "throne" }], rw(60, 1.2, gear("weapon", 3), 2)),
  ];
}
export function farSide(rw, gear) {
  const S = (id, name, who, level, after, area, offer, progress, done, steps, reward) => ({ id, name, giver: who, turnin: who, level, after, area, offer, progress: [progress], done, steps, reward });
  return [
    S("q_f_rent", "Eleven Quarters Behind", "odlin", 41, "q_postern", "drowned", ["The netters have been taking my fence posts. For the nets. There's nothing left to catch, so I'd call it spite.", "Fifteen posts, if you'd be so good. They've the Hundred's brand on."], "Netters, on the Postern Causeway. Green fellows. Sneer a lot.", ["Fifteen. That's a whole field. I'll put it up and stand in it.", "Your receipt. And your fee. I'm a fair man, I've just nobody to be fair to."], [{ t: "collect", item: "Branded Fence Post", from: "jade_netter", n: 15, chance: 0.6 }], rw(41, 0.9, "potions")),
    S("q_f_stag", "A Hole Where the Sun Was", "thistle", 43, "q_red_king", "thornreach", ["The stag came back, dear. The black one. Whatever it looks at wilts, and it's begun looking at me.", "It walks the Briar Walks at what used to be noon."], "The Black Sun Stag, the Briar Walks. Come at it from the side.", ["Gone to seed. Good. Feel that? That's a bit of sun. It had some in it after all.", "Take these. They'll do you more good than me, I only ever wear the one hat."], [{ t: "boss", mob: "black_sun_stag" }], rw(43, 1.0, gear("head", 3))),
    S("q_f_samples", "Sharing Notes", "morel", 44, "q_red_king", "underbloom", ["I require twelve lantern gills. Cut clean, at the stalk. I'd do it, but the left hand objects.", "The gatherers collar them. Do be quick. I'd like to have written this up while I'm still the one writing."], "Gill-Collared Gatherers, on the Gillwalk.", ["Twelve! Splendid. This is the... yes. Yes, I see. It isn't a disease. It's a parish.", "Go up. Tell Sister Thistle the tea was excellent. Take this; I shan't need a coat."], [{ t: "collect", item: "Lantern Gill", from: "phx_dh_06_01_gill_collared_gatherer", n: 12, chance: 0.6 }], rw(44, 0.9, gear("body", 3))),
    S("q_f_bell_bride", "When She Rings", "morel", 45, "q_f_samples", "underbloom", ["The Bride. One ring, and everything sets seed as far as the wind goes. I've worked out when. It's soon.", "I shan't ask you to be gentle. I was sentimental about her, and look at my feet."], "The Spore Bell, deeper in. Break her before she rings.", ["Quiet. Nobody else in here but me. How roomy.", "Four hundred and nine days. I think I'll stay and write it up. Somebody should know what a nice choir it was."], [{ t: "boss", mob: "phx_dh_13_02_bride_of_the_spore_bell" }], rw(45, 1.1, gear("ring", 3))),
    S("q_f_bricks", "A Brick a Day", "corbel", 45, "q_rootthrone", "aqueduct", ["Convicts have had my bricks away. They think they're building a way out. Forty leagues, and they're building it in a circle.", "Twenty, and I'm ahead till the month's end."], "Shackled Convicts in the Dry Channel.", ["Twenty! I'll do three on Sunday. Go mad.", "One's got a thumbprint. Not mine, this time. I'll set that one facing out."], [{ t: "collect", item: "Dressed Brick", from: "shackled_convict", n: 20, chance: 0.6 }], rw(45, 0.9, "potions")),
    S("q_f_siren", "The One Question", "marra", 48, "q_floodgates", "saltwind", ["She's back on the quay, the red one. Singing. I've wax in. I had a deckhand who hadn't.", "She asks if you're lonely. That's the whole song. I'd take it kind if it ended."], "The Blood Siren, along Lanternless Quay.", ["I took the wax out. It's just sea. I'd forgot it sounded like that.", "Here. It was the deckhand's. He'd have wanted it on somebody who came back."], [{ t: "boss", mob: "blood_siren" }], rw(48, 1.0, gear("amulet", 3))),
    S("q_f_vowels", "Missing the Vowels", "ashby", 48, "q_drowned_light", "stormcrown", ["The falcons! They're gilt, I said so, and every plate is stamped with one letter. It's the missing letters!", "Sixteen gilt plates. I'd go up myself, but I'm told I conduct."], "Golden Falcons over the Rod-Fields.", ["A, A, E, O... it's a sentence. 'ALL IS KEPT AS YOU LEFT IT.' Over and over. Along the whole ridge.", "I rather wish I'd left it in consonants."], [{ t: "collect", item: "Gilt Plate", from: "golden_falcon", n: 16, chance: 0.6 }], rw(48, 0.9, gear("offhand", 3))),
    S("q_f_bear", "Keep Walking in Place", "isolde", 50, "q_stormcrown", "hoarfrost", ["The Rimeback has my dispatches. It ate the rider in the first winter. I should like to know whether we were ever going to be relieved.", "Any satchel will do. I have stopped hoping for the rider."], "The Rimeback, on the Blue Road.", ["The satchel. It's... addressed to me. 'Dame Isolde. Hold until spring.' Dated autumn. It is in my own hand.", "I see. Thank you. I shall think about that on the march."], [{ t: "boss", mob: "rimeback_bear" }], rw(50, 1.0, gear("ring", 3))),
    S("q_f_rake", "A New Rake", "ember_wick", 52, "q_bastion", "ashwaste", ["The hounds had my rake. Pitch hounds. They bury things. They've buried my rake and it's got teeth they like.", "Get me ten of their teeth. I'll make one that bites back."], "Pitch Hounds, the Grey Harvest.", ["That's a good set. I'll call it Grandad.", "You can have what they'd buried. It's not ours. It was never ours, look how shiny."], [{ t: "collect", item: "Pitch Hound Tooth", from: "pitch_hound", n: 10, chance: 0.6 }], rw(52, 0.9, "potions")),
    S("q_f_warden", "Number Two Kiln", "grist", 54, "q_ash", "cinderworks", ["The Forge Warden's walking the Crucible, ringing the shift bell. There's no shift. There's only him, sending men in who've been dead since my dad.", "Clock him off."], "The Forge Warden, the Great Crucible.", ["Eh? Can't hear the bell. Is that me or him?", "Him! Good. That's me retired, then. Properly. Have my tools."], [{ t: "boss", mob: "forge_warden" }], rw(54, 1.0, gear("weapon", 3))),
    S("q_f_lens", "Blink One at a Time", "vesper", 55, "q_furnace", "starless", ["I need twelve lenses, unground. The drifting ones carry them. I'm aware of what the lenses are.", "With twelve I can look at the castle window without being seen to."], "Drifting Eyes, where the Road Forgets.", ["Twelve. All blue. How very touching, I don't know why that should be worse.", "I've looked. It's a small room, a lamp, a table. A coat on the chair. It has been brushed."], [{ t: "collect", item: "Unground Lens", from: "drifting_eye", n: 12, chance: 0.6 }], rw(55, 0.9, gear("head", 3))),
    S("q_f_gatecrasher", "The Eleventh King", "king_osric", 57, "q_eye_below", "velgate", ["There's a great brute on the Approach that beats on the gate all day with its head. I know that head. I crowned it. It was my son.", "He only ever wanted to be let in. Do it for me. I've a sword. I find I can't lift it today."], "The Gatecrasher, on the Long Approach.", ["He was a good boy. A bit loud. Thank you.", "This was to be his. He never would wear it. He said it pinched."], [{ t: "boss", mob: "gatecrasher" }], rw(57, 1.0, gear("offhand", 3))),
    S("q_f_matron", "You Have Already Been Given It", "dowager", 58, "q_velgate", "velhall", ["The Matron is coming up the hall with a key. She has not got one for you yet. She only stops when she has the number right.", "She put me in this chair. I should like to see her asked to sit."], "The Matron of Keys, in the Receiving Hall.", ["Down among her own locks. I could dance. I could not, but I could.", "One of these opens my trunk. Take what's in it. It's all ninety years out of fashion, so it must be nearly time again."], [{ t: "boss", mob: "ck_matron_of_keys" }], rw(58, 1.0, gear("amulet", 3))),
    S("q_f_last_bell", "Since Michaelmas", "halden", 59, "q_oubliette", "velchapel", ["There is a bell in the loft that has not stopped ringing. It's only that it is ringing very slowly. One stroke. It began before I took orders.", "I'd like it done before the stroke lands. I have an idea what it calls to supper."], "The Last Bell, in the Choir Loft.", ["Cracked through. It will never land. Do you know, I'd been leaning away from it for forty years. My back is quite straight.", "Here. The sexton's. He won't be needing an hour to keep."], [{ t: "boss", mob: "ck_the_last_bell" }], rw(59, 1.0, gear("ring", 3))),
  ];
}

// VELSCOUR : HOLLOWBOUND — the quests of Acts II and III (61-100): the main tale on from q_empty_throne, through the Sunscorch,
// Bellmourn, City State Phobos and Castle Velscour to the Throne Above, and errands by the way.
// actMain / actSide(rw, gear) are joined into QUESTS by quests.js (the main chain after the Far Road's, the errands at the end).
export function actMain(rw, gear) {
  const M = (id, name, giver, turnin, level, after, area, offer, progress, done, steps, reward) => ({ id, name, giver, turnin, level, after, area, main: true, offer, progress: [progress], done, steps, reward });
  return [
    // ═════════════════════════════ ACT II: THE SUNSCORCH ═════════════════════════════
    M("q_a_packet", "The Sunscorch Packet", "marra", "old_sabah", 61, "q_empty_throne", "sunscorch", [
      "So the chair's firewood. Good. Then tell me why the packet from the south came in last night with nobody on her but a goat.",
      "Sunscorch. Caravan town, round a spring, a week over the water. They've bought my lamp oil for thirty year. This time they sent the money and a note: 'More. He is awake here too.'",
      "Packet's at the quay door. I'd go, but I've a lamp to not light. Ask for Old Sabah. She keeps the spring, and the spring keeps the rest of them.",
    ], "The Sunscorch Packet, from the door on Lanternless Quay. Old Sabah sits by the spring.", [
      "From Marra? Then the oil is coming. Good. We light every lamp we have at dusk, and we have been lending them to the dead to make up the number.",
      "You broke his chair. We heard. The sand heard, and the kings under it sat up to listen. You have come to the first place he ever ate.",
    ], [{ t: "visit", map: "ss_square" }, { t: "talk", npc: "old_sabah" }], rw(61, 1.0, gear("head", 3))),
    M("q_a_bitterspring", "Sweet at Dawn, Bitter at Dusk", "old_sabah", "mesheri_keeper", 62, "q_a_packet", "oasis", [
      "Taste it. Go on. Now tell me that is the water of a living town.",
      "It turns bitter from the outside in. Idris has the outer wells. Clear the fringe as you go to him, for the things out there have begun to garden, and I do not like to think what they are planting.",
      "There is a queen in the Mirror Oases who has a spring of her own. Her cup-bearer sits at the door of it. If she is the cause, be the remedy.",
    ], "Warden Idris at the outer wells, then Henut at the Mirror Oases. Five for the Bitter Spring.", [
      "She has put the cup down? ...I felt the pools go still. Forty generations, and I am the one who gets to stop listening.",
      "Sweet. Taste it. Take it to Sabah in your own mouth, it is the only vessel I would trust. And know this: her bitterness was sent to her. From the north. In a sealed jar, once a reign. There is a king on the cinder road who carries such things.",
    ], [{ t: "kill", area: "oasis", n: 20 }, { t: "talk", npc: "well_warden" }, { t: "talk", npc: "mesheri_keeper" }, { t: "dungeon", id: "bitterspring" }], rw(62, 1.2, gear("weapon", 3), 1)),
    M("q_a_brasstoll", "The Brass Toll", "mesheri_keeper", "toll_widow", 64, "q_a_bitterspring", "caravan", [
      "The jar came by the caravan roads. Everything does. Find Jabari, who had ninety camels and has a ledger. He will tell you who takes the toll.",
      "Orvek. He is alive, which is the insult of it. He weighs what passes, and sends a tenth north, and keeps the rest to sit on.",
      "A widow keeps his gate, to warn people. Hear her out. She has earned being heard.",
    ], "Master Jabari on the Caravan Tracks, then Sanaa at the Cinder Caravans. Five for the Brass Toll.", [
      "Off his scale. Then the road is free, and I may stop saying the price. I have said it nine hundred times. I have counted, the way he taught us all to.",
      "They found my husband's ring in the counting house. Stamped with a face. Not Orvek's. A lord's face, a northern one. Take it to the reader on the glass. She will know what it saw.",
    ], [{ t: "talk", npc: "caravan_master" }, { t: "kill", area: "caravan", n: 20 }, { t: "talk", npc: "toll_widow" }, { t: "dungeon", id: "brasstoll" }], rw(64, 1.2, gear("offhand", 3), 1)),
    M("q_a_glass", "What the Glass Kept", "toll_widow", "glass_reader", 66, "q_a_brasstoll", "saltglass", [
      "Mother Tisket reads the glass on the salt. Lightning makes it, and it keeps what it saw. She is past the White Sea, where the mirage and the storm share a field.",
      "Show her the ring. Ask her whose face that is, and where the tenth went.",
    ], "Across the Salt and Glass to the Mirage and the Salt Storm. Mother Tisket reads there.", [
      "Give it here. Hm. Brass does not remember much. But it was carried over my glass, and the glass was watching.",
      "A rider. Tall, in livery, with a horn he never blew. Velscour's Dune Herald. He came every reign, with a jar going south and a tenth coming north. He stopped to look at himself in my salt. They always do. He rode on toward the wormsign.",
    ], [{ t: "kill", area: "saltglass", n: 20 }, { t: "visit", map: "saltglass_6" }, { t: "talk", npc: "glass_reader" }], rw(66, 1.0, gear("ring", 3))),
    M("q_a_wyrm", "A King a League Long", "glass_reader", "wyrm_caller", 67, "q_a_glass", "dunes", [
      "The Herald rode to the Shifting Dunes with a crown in his saddlebag. Brass. I saw it. I thought, that is a large crown for a small man.",
      "It was not for a man. Find the wyrm-caller at the Wormsign. Tread lightly. He will tell you that himself, at length.",
    ], "Zahir of the Thumpers, at the Wormsign. Five for the Crown of the Dune Wyrm.", [
      "It has thrown the crown. I felt it go, like a tooth. It is only a wyrm again. That is still a league of wyrm, but it is nobody's.",
      "We will ride it to the wells by spring. And the crown, look at it. Scorched inside. It was fired, not cast. There is only one kiln in the Erg that takes a piece that size.",
    ], [{ t: "talk", npc: "wyrm_caller" }, { t: "dungeon", id: "wyrmcrown" }], rw(67, 1.2, gear("body", 3), 1)),
    M("q_a_kiln", "The Storm Kiln", "wyrm_caller", "kiln_hermit", 69, "q_a_wyrm", "rederg", [
      "The Red Erg. Past the basalt, where the sand is fired hard. The djinn have an oven there, and a lord called Azhrum who keeps it.",
      "A hermit lives on the kiln road. A potter. He went out to be alone and found he had neighbours. He will show you the door.",
      "Walk in the storm, not ahead of it. Ahead of it is where it is going.",
    ], "Through the Red Erg to the Storm Sands. Old Ghanim keeps the kiln road. Five for the Storm Kiln.", [
      "Out? The kiln is out? I can hear my own wheel. I had forgotten it squeaked.",
      "I looked on the shelves, after. Crowns. Masks. A row of little clay kings, not yet fired. And an order, scratched in the wall, in a neat northern hand. 'Twelve, as before.' He was having them made. He has always had them made.",
    ], [{ t: "kill", area: "rederg", n: 20 }, { t: "talk", npc: "kiln_hermit" }, { t: "dungeon", id: "stormkiln" }], rw(69, 1.2, gear("amulet", 3), 1)),
    M("q_a_livingkings", "The Court of Living Kings", "kiln_hermit", "court_scribe", 73, "q_a_kiln", "necropolis", [
      "The clay kings were for the valley. The Necropolis. Three hundred tombs, and some of the tenants never took to lying down.",
      "There is a clerk in the robbers' camp who keeps a list. Start with him. Robbers are the only honest historians. They have looked inside.",
      "The ones who sit in court are the ones he made terms with. Go and move an adjournment.",
    ], "Clerk Pashet at the Tomb-Robbers' Camp, then Ameni at the Pyramid Burial Courts. Five for the Court.", [
      "Adjourned. I have written it. Look. 'Adjourned.' Four thousand years of minutes, and that is the first full stop.",
      "The Empress dropped her cup when she fell. The dregs ran toward the pyramid. Downhill, you would say, but it is not downhill. Something under there was drinking too, and it never held court. It did not need to.",
    ], [{ t: "talk", npc: "tomb_clerk" }, { t: "kill", area: "necropolis", n: 25 }, { t: "talk", npc: "court_scribe" }, { t: "dungeon", id: "livingkings" }], rw(73, 1.2, gear("head", 3), 1)),
    M("q_a_mask", "Nobody's Face", "court_scribe", "last_embalmer", 75, "q_a_livingkings", "pyramid", [
      "The Great Pyramid was not built for a king. I have the first minute of the first sitting. 'Resolved: that it be covered.'",
      "An apprentice works the Canopic Galleries. Teti. His master holds the lowest door and has not come up in a year. Go down through the linen and the oils, and do not let anything wrapped ask you for directions.",
      "Twenty for what is under it. I would second the motion, but I have just learned to close a meeting and I should like to stay out of them.",
    ], "Teti in the Canopic Galleries, then Master Khay in the Pyramid Vaults. Twenty for the Mask.", [
      "It is face down. I turned it myself, with a pole. There is nothing on the back. I do not know what I expected. A maker's mark.",
      "It was a mould, and he was the pattern. Every living king was a casting of him, a poor one. He was practising, here, on us, before he tried it in his own country. And it was looking up the whole time. At the ceiling. At the stars they painted there.",
    ], [{ t: "kill", area: "pyramid", n: 25 }, { t: "talk", npc: "embalmer_apprentice" }, { t: "talk", npc: "last_embalmer" }, { t: "dungeon", id: "maskbeneath" }], rw(75, 1.2, gear("weapon", 3), 1)),
    M("q_a_mirage", "The Last Mirage", "last_embalmer", "star_reader", 76, "q_a_mask", "starvault", [
      "Below the vaults are the astronomy halls. The old kings buried their star-readers standing, at the instruments. They are still at it.",
      "One of the living ones is down there with them. Nefer-Ka. She says the sky has been turned like a key. I am an embalmer. I know when a thing has been opened.",
      "Go to the bottom. There is a dune down there, under the rock, and something at the end of it that looks like home.",
    ], "Down through the Star Vaults to the Dune Below. Nefer-Ka marks the true ground. Twenty.", [
      "It is gone. There is only sand at the end of the dune, and it is the most beautiful thing I have seen in my life. Plain sand.",
      "The stars have not gone back. They will not. But they have stopped leaning. They leaned north, all of them, toward a city under a castle. Not the one you emptied. An older house. There is a town in the snow that tolls for it. Take the North Caravan. Follow the bells.",
      "Tell Sabah the spring is hers. Tell her I looked, and the bottom of it is only water.",
    ], [{ t: "visit", map: "starvault_1" }, { t: "talk", npc: "star_reader" }, { t: "dungeon", id: "lastmirage" }], rw(76, 1.2, gear("amulet", 3), 2)),
    // ═════════════════════════════ ACT III: BELLMOURN, PHOBOS, CASTLE VELSCOUR ═════════════════════════════
    M("q_b_bellmourn", "Under the Bells", "star_reader", "bell_warden", 77, "q_a_mirage", "bellmourn", [
      "The North Caravan leaves from the Spring Court gate. Bek drives it. The camels will complain. Let them. They are right.",
      "Bellmourn. A founders' town, where the Frozen Peaks begin. They cast bells for a city called Phobos, and now they ring them for it.",
      "Ask for the Bell-Warden. Say the stars sent you. No. Say the sand did. It will sound less mad in the cold.",
    ], "The North Caravan from the Spring Court. The Bell-Warden stands on Founders' Row.", [
      "From the south. With sand still in your boots. We have had dates off that caravan for thirty years and never once news.",
      "Then listen. One stroke. There. That was a chandler from the Cinder Quarter. One stroke each, for the dead of Phobos, from dawn. We are four days behind, and they are still dying. You have come to the right place. I am sorry for it.",
    ], [{ t: "visit", map: "bm_square" }, { t: "talk", npc: "bell_warden" }], rw(77, 1.0, gear("body", 3))),
    M("q_b_tongue", "The Bell Without a Tongue", "bell_warden", "old_ringer", 77, "q_b_bellmourn", "peaks", [
      "There is a bell in the yard we cast the winter the drawbridge went up. Nine ton. The greatest we ever poured. She has no tongue.",
      "The clapper iron was coming over Widow's Notch by sledge. The city's knights took the pass that week. The iron is still up there, in pieces, in their keeping. They know what it is for.",
      "Bring back twelve pigs of it. Old Tovin rang tenor in Phobos for forty years. He will know if it is sound. He can tell by holding it.",
    ], "Clapper iron, from whatever holds Widow's Notch and the Chasm. Old Tovin, in the Bell Yard.", [
      "Give it here. Cold. Good. Aye. That's bell iron. That's Hale's pour, I'd know her grain anywhere.",
      "We'll forge her tongue tonight. And then we don't ring her. Not here. The Warden will tell you. A bell like that, you ring where he can hear it.",
    ], [{ t: "collect", item: "Pig of Clapper Iron", from: { area: "peaks" }, n: 12, chance: 0.5 }, { t: "talk", npc: "old_ringer" }], rw(77, 1.1, gear("offhand", 3))),
    M("q_b_hoard", "What the Dragon Counts", "old_ringer", "hoard_teller", 79, "q_b_tongue", "peaks", [
      "A tongue wants a strap, and a strap wants a staple, and for a nine ton bell the staple wants gold in the weld. Don't ask me why. It's in the method.",
      "All the gold in the country is in a hole in the Chasm, under a dragon. The dukes sent the treasury up for safe keeping. There's a usurer sat on the lip, counting it through a glass.",
      "Nera Mill guides over the Notch. Go with her. Step where she steps.",
    ], "Nera Mill at Widow's Notch, then Orren Locke at the Chasm. Five for the Dragon Hoard.", [
      "It is down? And the hoard is... yes. One million, one hundred thousand, four hundred and seven. All there. I find I am almost sorry. It was the only depositor I ever respected.",
      "Take what the bell needs. I shall enter it as a loan to the city. No interest. Do not tell Chainmarket I said that. Now, since you are up here: look at the top of the Sky Stair. Sails. Black ones. They have been taking a great deal out of Phobos, and none of it was gold.",
    ], [{ t: "talk", npc: "notch_guide" }, { t: "talk", npc: "hoard_teller" }, { t: "dungeon", id: "dragonhoard" }], rw(79, 1.2, gear("ring", 3), 1)),
    M("q_b_skydocks", "Black Sails", "hoard_teller", "deserter_mate", 80, "q_b_hoard", "skydock", [
      "The Black-Sail fleet moors above the weather. They call it piracy. I have seen their bills of lading. Somebody is paying carriage.",
      "A mate of theirs deserted. She sits on the cargo gantries wishing she had both boots. She knows the watches.",
      "Up the Sky Stair, from the Chasm. Do not look down. I say that as a man who looks down for a living.",
    ], "Up the Sky Stair to the Sky Docks. Cossa Marr, on the Cargo Gantries. Five for the Flagship.", [
      "Struck. Veyl's struck. He went over the rail rather than be stood on a deck that wasn't his. I never heard him land.",
      "I went through his cabin. Manifests. 'Phobos to the Castle: stores, living.' Every week for two years. We weren't raiding the city. We were the butcher's cart. And there's this: 'No carriage by the Firmament. They have been spoken to.'",
    ], [{ t: "visit", map: "skydock_1" }, { t: "talk", npc: "deserter_mate" }, { t: "dungeon", id: "flagship" }], rw(80, 1.2, gear("head", 3), 1)),
    M("q_b_firstlight", "They Have Stopped Answering", "deserter_mate", "fallen_cantor", 82, "q_b_skydocks", "firmament", [
      "Above the docks there's another stair. White. We never sailed near it. The Admiral said the people up there had been spoken to, and he said it like a man who'd been in the room.",
      "A whole city prayed, and something up there was told not to hear. I'd want to know by who. I know by who. I'd want it said.",
      "There's a cantor on the top terrace who's lost his voice. Take him yours.",
    ], "The Pearly Stair, the Choir Terraces, up to the Wheel Within. Cantor Elyas. Twenty for the First Light.", [
      "It turned its head. It looked down. I saw it see the smoke. All those eyes, and every one of them had been shut by agreement.",
      "It did not speak. I do not think it remembers how. But the lower choirs are singing again, thin, and not to him. Heaven was not on his side. It was only very good at being asked nicely. Go down. They have heard, now. It is too late and it is not nothing.",
    ], [{ t: "kill", area: "firmament", n: 20 }, { t: "talk", npc: "fallen_cantor" }, { t: "dungeon", id: "firstlight" }], rw(82, 1.2, gear("amulet", 3), 1)),
    M("q_b_smoke", "Smoke over Phobos", "fallen_cantor", "wenna_starke", 82, "q_b_firstlight", "sill", [
      "From this terrace you can see it. There. That is not cloud. That is the Cinder Quarter, and it has been burning since the bells stopped.",
      "Tell the Bell-Warden the Firmament has looked down. He will want it for the ringers. Then go east, past the Broken Span, to the Sill.",
      "There is a woman lying out on it who deserted the Castle Gate. She will be the first living soul from inside that you meet. Be gentle. No. Be quick. Gentle can wait.",
    ], "The Bell-Warden in Bellmourn, then east past the Broken Span to the Sill. Wenna Starke keeps low there.", [
      "Down. Further down. There. Now you may tell me who you are.",
      "The Warden's sent you, and the bells are hanging again. Then there's hope yet. I never thought I'd say that lying in a ditch. That's Phobos. Twelve wards, twelve lords, and a gate that opens when they fall. I stood on it six years. I will tell you everything I can make my mouth say.",
    ], [{ t: "talk", npc: "bell_warden" }, { t: "visit", map: "sill_1" }, { t: "talk", npc: "wenna_starke" }], rw(82, 1.0, gear("body", 3))),
    M("q_b_sill", "The Dead Moat", "wenna_starke", "hobb_lantry", 82, "q_b_smoke", "sill", [
      "Between here and the wall is the moat. They drained it the year I joined. What was on the bottom stood up and went on guard. Cheaper than sentries.",
      "Thin them. Enough that the wall thinks it is a quiet night. Then cross to the killing ground under the Barbican.",
      "A man called Hobb Lantry will be in a doorway. You will not see him. Say 'Saint Olave's, tenor'. That was the password, before they changed it.",
    ], "Across the Sill and the Dead Moat to the Killing Ground. Hobb Lantry will find you.", [
      "Saint Olave's, tenor. Yes.",
      "Wenna's alive. Good. Say nothing else out here. The bridge is up. The city is behind it. First the winch.",
    ], [{ t: "kill", area: "sill", n: 25 }, { t: "visit", map: "sill_2" }, { t: "talk", npc: "hobb_lantry" }], rw(82, 1.1, gear("weapon", 3))),
    M("q_b_winch", "The Winch-House", "hobb_lantry", "last_winchman", 83, "q_b_sill", "barbican", [
      "The drawbridge. Ninety ton. Up two years.",
      "A boy hides in the winch-house yard. Hallard's apprentice. He knows the door. The Chainmaster has the winch.",
      "Five. Quietly, if you can. You can't. Go anyway.",
    ], "Jem Pitch, in the Winch-House Yard. Five for the Winch-House.", [
      "It's off her. It's off the drum. Oh, look at the state of that chain. Two years and not a spot of grease.",
      "I'm going to let her down. By myself. Up is easy, he said. Stand back. ...There. Hear that? That's ninety ton, laid down like a baby. Tell Master Hallard. Tell him I called the turn. Now go on in, before they think to look. Ash Lane, and a chandlery that's burnt.",
    ], [{ t: "talk", npc: "last_winchman" }, { t: "dungeon", id: "winchhouse" }], rw(83, 1.2, gear("offhand", 3), 1)),
    M("q_b_low_places", "Friends in Low Places", "last_winchman", "odo_varne", 84, "q_b_winch", "cinderq", [
      "There's folk hid in the city. Master Hallard used to pass them through on market days, in the carts, under the turnips.",
      "They've houses that aren't there. One's under the Burnt Chandlery, in the Cinder Quarter. The Pennyless. You knock with a loaf. I don't know why. Fenella Crust would.",
      "Mind Ash Lane. It's not all ash that blows about.",
    ], "Through the Cinder Quarter to the Burnt Chandlery, and the door under it. Serjeant Varne, of the Quiet Watch.", [
      "The bridge is down. I heard it. The whole city heard it and pretended it was thunder. Sit.",
      "Serjeant Varne. This is the Pennyless: a lodging keeper, a fence, a man from the sewers, an informant I keep where I can see him, and a herald who will not herald. It is not an army. It is what there is. Now. Twelve wards.",
    ], [{ t: "kill", area: "cinderq", n: 20 }, { t: "visit", map: "ph_haven" }, { t: "talk", npc: "odo_varne" }], rw(84, 1.1, gear("ring", 3))),
    M("q_b_wards", "The Wards of Phobos", "odo_varne", "aldric_ware", 86, "q_b_low_places", "rookeries", [
      "The castle gate only opens when twelve lords fall. The wards from here west have had theirs put down already, by the Ashwardens, at a cost. That leaves the strongholds.",
      "Start poor and go rich. That is the way the city runs, west to east, and it is the way the rot runs too. The Red Tenement, in the Rookeries. A ragpicker called Jo watches the stair.",
      "Then down Tanners' Steps to the Drowned Wharf. An exiled knight holds the two hundredth step. Ser Aldric. He will not draw steel. He will point.",
    ], "Ragpicker Jo for the Red Tenement, in the Rookeries. Then Ser Aldric Ware on the Tanners' Steps, for the Corpse Quay.", [
      "The barges are adrift. Empty. I watched the leviathan go out on the ebb with nothing in tow, and I found I had my hand on my knot.",
      "I did not draw. Mark that. But I untied it. Two wards. You will hear the latches, if you listen toward the castle. Like a clock clearing its throat. Go to the Bone Yards, and then to where the money is. It is always where the money is.",
    ], [{ t: "talk", npc: "ragpicker_jo" }, { t: "dungeon", id: "redtenement" }, { t: "talk", npc: "aldric_ware" }, { t: "dungeon", id: "corpsequay" }], rw(86, 1.2, gear("body", 3), 1)),
    M("q_b_twelve", "When Twelve Lords Fall", "aldric_ware", "orrin_vale", 89, "q_b_wards", "boneyards", [
      "The Charnel Yard, north of the Grave Rows. Young Osk keeps the register and the gate. The Marrow King keeps the rest.",
      "Then Dukes' Row. There is a sapper under the walled gardens who has been digging toward the Gilded Vault for a year. He calls it a heist. It is the nearest thing to justice the Row will see.",
      "When both are done, go back to the hidden house. The old Herald has a paper he has been waiting to read. I think you will have earned the hearing of it.",
    ], "Young Osk at the North Charnel Yard. Ket Hodd under the Walled Gardens, for the Gilded Vault. Then Orrin Vale, at the Pennyless.", [
      "Twelve. I heard the last latch from down here. So did he. Very well. I said I would read it.",
      "'By order of the Lord Velscour, to the Herald, for proclamation: that the City State of Phobos, having been kept and fattened these three hundred years, is this day entered in the household books under Stores.' Phobos was a larder. It was never occupied. It was stocked. The walls were not to keep an enemy out.",
      "There. Everybody knows, now. Burn it if you like. I shall go and say it from a roof. And you: the gate is unlatched. There is a boy with a horn on the Switchback.",
    ], [{ t: "talk", npc: "ashwarden_osk" }, { t: "dungeon", id: "charnelyard" }, { t: "talk", npc: "sapper_ket" }, { t: "dungeon", id: "gildedvault" }, { t: "talk", npc: "orrin_vale" }], rw(89, 1.2, gear("amulet", 3), 1)),
    M("q_b_gate", "The Castle Gate", "orrin_vale", "pip_harrow", 90, "q_b_twelve", "approach", [
      "The Castle Approach. A switchback, so that one arrives slowly and has time to reconsider.",
      "Twelve latches are drawn and the gate stands open. He has stood something in it. Of course he has. I announced the gate. I was never told about the cloth.",
      "Twenty. Pip Harrow has the horn. When he blows one long, all Phobos will know the gate is forced. I should like to hear that, from my roof.",
    ], "Up the Switchback. Pip Harrow, the horn-boy. Twenty for the Castle Gate.", [
      "One long. Did you hear it? That was me. I'd no lip left and I got it out anyway.",
      "The Pall's down. It's just cloth. There's lamps coming on, all down the hill, look. Twenty. Thirty. I've lost count. I'm not to go in with you. Odo said. So I'll stop here and blow when you come out. You are coming out.",
    ], [{ t: "talk", npc: "pip_harrow" }, { t: "dungeon", id: "castlegate" }], rw(90, 1.2, gear("weapon", 3), 2)),
    M("q_c_latch", "The Third Latch", "pip_harrow", "garrick_pell", 91, "q_b_gate", "cv_ward", [
      "Inside's the Lower Ward. The gatehouse. There's a man in the Captain's Yard who got out of the oubliettes. He waves at me sometimes. Then he looks at the sky and has to sit down.",
      "He says there's three latches inside and the third one's a person. I don't know what that means. I don't want to.",
    ], "Garrick Pell, in the Captain's Yard. Five for the Third Latch.", [
      "He's off the door? Then they're open. All of them. Every cell he had a turn of. I can hear them coming up. Listen. That's feet. On stairs. Going the right way.",
      "I said I'd go back. I'll meet them at the drain instead. It's the same thing. It's nearly the same thing. Go down to the crypt. Osk digs there. Tell him Pell's alive, he had a hole ready for me.",
    ], [{ t: "talk", npc: "garrick_pell" }, { t: "dungeon", id: "thirdlatch" }], rw(91, 1.1, gear("head", 3), 1)),
    M("q_c_pit", "The Elector's Pit", "garrick_pell", "osk_gravedigger", 92, "q_c_latch", "cv_crypt", [
      "Under the ward's the oubliettes, and under them the Generals' Crypt. I heard the generals through the floor. They vote. All night. Ayes and noes, in the dark.",
      "Whoever they elect climbs out and takes an army. Varkoth was the last. Stop it before there's a next.",
    ], "Down past the Oubliette Pits to the Generals' Crypt. Osk lowers the rope. Five for the Elector's Pit.", [
      "Quiet down there. First time. Forty-one generals, and not a motion among them.",
      "I'll fill it in. Take me a month. I've the time. And I'll go six foot, on every one, the old way. Up from here it's the Forge. My cousin's lad wrote that the Quartermaster's still at his counter. Fifty years. Ask him what he's been issuing.",
    ], [{ t: "visit", map: "cv_crypt_1" }, { t: "talk", npc: "osk_gravedigger" }, { t: "dungeon", id: "electorspit" }], rw(92, 1.1, gear("offhand", 3), 1)),
    M("q_c_forge", "An Idol's Mould", "osk_gravedigger", "quartermaster_tull", 93, "q_c_pit", "cv_forge", [
      "The Armoury and the Forge. You'll hear the Great Bellows before you see them. They breathe for the whole wing.",
      "There's a mould in the casting pit. My spade rang on the edge of it once, from below. It's the shape of a man, sat down, and it's bigger than the chapel.",
    ], "Quartermaster Tull, by the Great Bellows. Five for the Hollow Crown Forge.", [
      "The Armourer is down. I heard the crown roll. I have entered it. 'Crown, hollow, one, returned to store.' It is the first thing to come back in fifty years.",
      "The mould is for him. For when he is too large for a chair. He meant to be cast in bell metal, every bell in the country, so there should be nothing left to ring. I have the requisition. I told you I had lost it. Go up to the Great Hall. Tell the cook I sent you. She will throw something.",
    ], [{ t: "talk", npc: "quartermaster_tull" }, { t: "dungeon", id: "hollowcrown" }], rw(93, 1.1, gear("body", 3), 1)),
    M("q_c_table", "The Feast That Walks", "quartermaster_tull", "marrow_gell", 94, "q_c_forge", "cv_hall", [
      "The Great Hall and Kitchens. I victualled it for fifty years. Flour, salt, wine. Never meat. The meat came in by another door.",
      "Marrow Gell has the Great Hearth. She will know what is on the Long Table. Eat nothing. I cannot issue you an antidote. There is none on the books.",
    ], "Past the Long Table to the Horn Galleries. Marrow Gell, the cook. Five for the Iron Table.", [
      "He's put his knife down? Good. I've wanted that knife off him for thirty years. He never once wiped it.",
      "And that thing off the Long Table's stopped walking. It's only dinner. It was only ever dinner, God forgive me. I'm putting the fire out. Thirty years lit. You go on up to the Library, and you take this pie. It's rabbit. I swear on my mother it's rabbit.",
    ], [{ t: "visit", map: "cv_hall_1" }, { t: "talk", npc: "marrow_gell" }, { t: "dungeon", id: "irontable" }], rw(94, 1.1, gear("ring", 3), 1)),
    M("q_c_index", "The Forbidden Index", "marrow_gell", "ysenne_marl", 95, "q_c_table", "cv_library", [
      "Above me's the Library. I've sent up suppers to a map-maker in the Long Stacks for a year. The tray comes back with a drawing on it. The drawing's never the same.",
      "There's a list in there. Everything he's had off the world. The under-butler saw a page. That's where 'larder' came from.",
    ], "Ysenne Marl, in the Long Stacks. Follow the chalk. Five for the Forbidden Index.", [
      "The Regent has stopped reading. Good. He had got as far as my middle name.",
      "I have looked in the Index. It is alphabetical. Bellmourn is in it. Not under Stores. Under 'Pending'. And there is an entry for a princess, with 'keep' against it. The Conservatory is through the east bays. They have not moved today. Hurry, before they notice.",
    ], [{ t: "talk", npc: "ysenne_marl" }, { t: "dungeon", id: "forbiddenindex" }], rw(95, 1.1, gear("amulet", 3), 1)),
    M("q_c_garden", "Princess Apricot of the Sunk Garden", "ysenne_marl", "princess_apricot", 96, "q_c_index", "cv_garden", [
      "The Menagerie and the Drowned Conservatory. I have mapped it from the door. I did not go in. Things in it were looking at my chalk.",
      "'Apricot, one, keep.' She is real, she is in the Sunk Garden, and she has been there since she was seven. Be polite. I think it is what she has instead of armour.",
    ], "Through the Cage Rows to the Sunk Garden. Princess Apricot receives at four. Five for the Menagerie of Chains.", [
      "Miss Pennant has fallen? Oh. Oh dear. She would have been so cross about the cages being left open. I shall be cross for her, a little, later.",
      "My pony went past just now. All of his legs. He looked very well. Do you know, I think I shall stand up. I was told to wait, but I do not believe anyone is coming to say stop, and one can wait just as nicely walking. The chapel is up the wet stair. A sister keeps a lamp there. She does not pray, but she is very kind about it.",
    ], [{ t: "visit", map: "cv_garden_1" }, { t: "talk", npc: "princess_apricot" }, { t: "dungeon", id: "chains" }], rw(96, 1.1, gear("head", 3), 1)),
    M("q_c_nave", "Two Doors to the One Room", "princess_apricot", "hollis_wren", 97, "q_c_garden", "cv_nave", [
      "The Sanctuaries are above. One is all white and one is all black. I was taken to both as a child, on alternate Sundays, and given the same sweet after.",
      "Sister Hollis is in the Observatory. She used to count us at night. She has stopped counting. I think that is a good sign in a person.",
    ], "Through the Hall of Mirrors and the Ossuary Chapel to the Observatory. Hollis Wren holds the lamp. Five for the Black Nave.", [
      "He is down. The same words fell out of him at both ends and met in the middle and meant nothing. I could have told him that. I did tell him that. It is why I lapsed.",
      "Light and Void. He kept both so that whichever way you turned, you were facing him. I shall turn sideways, then. Toward Bellmourn. There are more lamps tonight. Go out on the ledges. Kael Dorran is there, with what is left of his guard.",
    ], [{ t: "kill", area: "cv_nave", n: 20 }, { t: "talk", npc: "hollis_wren" }, { t: "dungeon", id: "blacknave" }], rw(97, 1.1, gear("weapon", 3), 1)),
    M("q_c_bridge", "The Storm Bridge", "hollis_wren", "kael_dorran", 98, "q_c_nave", "cv_storm", [
      "The Ember Spire and the Storm Spire, and one bridge between them without a rail. It is the only way up to the High Ward.",
      "A knight of the old household holds this end. He changed sides in the middle of it, thirty years late. I do not hold the lateness against him. I was twenty.",
    ], "Out on the Outside Ledges. Kael Dorran. Twenty for the Storm Bridge.", [
      "He is off the span. He saluted, going over. Lance up. He taught me that, too.",
      "The bridge is yours. Both spires are quiet. I have never heard this ledge without wind, and I find I do not trust it. Up there are the last three: Bone, Blood, Shadow. Nessa Thorne has the lamp. Stay in it.",
    ], [{ t: "talk", npc: "kael_dorran" }, { t: "dungeon", id: "stormbridge" }], rw(98, 1.2, gear("offhand", 3), 1)),
    M("q_c_eclipse", "Only the Lamp Is Safe", "kael_dorran", "nessa_thorne", 99, "q_c_bridge", "cv_blood", [
      "Three spires. When they stand in a line, the High Ward goes dark at noon. It is not the sun that is covered.",
      "Nessa Thorne mended every lantern in this castle and watched him put them out. She has one left. Whatever she tells you about where to stand, do it.",
    ], "Up the Marrow Shaft to the Gloam Balconies. Nessa Thorne, and the one lamp. Twenty for the Eclipse.", [
      "It's passed. Look at the floor. That's ordinary shadow. You can put your foot in it. Go on. I did.",
      "Lamp's still lit. Three hours of oil, I said. I'll look in the reservoir now. ...Well. It's been empty since Tuesday. I don't know what she's been burning. I'm not going to ask her. The Keep's above. There's nothing between you and him but a stair and a valet.",
    ], [{ t: "visit", map: "cv_blood_1" }, { t: "talk", npc: "nessa_thorne" }, { t: "dungeon", id: "eclipse" }], rw(99, 1.2, gear("body", 3), 1)),
    M("q_c_throne", "The Throne Above", "nessa_thorne", "orrin_herald", 100, "q_c_eclipse", "cv_keep", [
      "The Keep. Antechambers, then the Crown Court, then the Last Stair. Ninety-nine steps.",
      "There's a man at the top who carried the trays. He's the last soul in this house on wages. He'll tell you that you're expected. He's not being clever. You are.",
      "Take the light with you. Not the lamp. I mean, be many, and stand close.",
    ], "Through the Keep to the Last Stair. The Herald's Shadow announces you. Twenty for the Throne Above.", [
      "Three times. The crimson, and the black, and then the roof. I had laid out all three. I did not think to see them all used in one evening.",
      "He is on the balcony. What is left. It is not dead. I told you. It cannot. But it is looking at the city, and every lamp in Phobos is lit, and I do not believe it was ever looked back at before. Go to the rail. There will be a light. Do not hide from it.",
    ], [{ t: "kill", area: "cv_keep", n: 20 }, { t: "talk", npc: "orrin_herald" }, { t: "dungeon", id: "throneabove" }], rw(100, 1.2, gear("weapon", 3), 2)),
    M("q_c_cannot_die", "He Cannot Truly Die", "orrin_herald", "bell_warden", 100, "q_c_throne", "bellmourn", [
      "That is the beam. It comes down the balcony like a door opening. I have seen it take a lord and leave the chair.",
      "You will not feel it. You will hear something, a long way off, low. Go toward that.",
      "I shall stay. Somebody must tidy. And I have a small bell in my pocket that I should like, at last, to ring.",
    ], "A long way off, low: one stroke. Follow it. The Bell-Warden is on Founders' Row.", [
      "Easy. You are in Bellmourn. You came down the Notch on a sledge, asleep, with a horn-boy sat on your chest to keep you on. That was three days since.",
      "You heard a stroke, in there? Nine ton, F below the stave? That was her. We hung her tongue the night the gate went. Tovin rang her once, toward the castle, and the beam came down the same breath. I do not say the one did the other. I am a founder, I only say what I can weigh.",
      "He cannot truly die. Very well. Then we shall want a ringer in that yard every night for as long as there is a Bellmourn, and I have forty-one names already. They are hanging bells again in Phobos. Sit up. Drink this. Listen.",
    ], [{ t: "visit", map: "bm_square" }, { t: "talk", npc: "bell_warden" }], rw(100, 1.2, gear("amulet", 3), 2)),
  ];
}
export function actSide(rw, gear) {
  const S = (id, name, who, level, after, area, offer, progress, done, steps, reward) => ({ id, name, giver: who, turnin: who, level, after, area, offer, progress: [progress], done, steps, reward });
  return [
    // ── the Sunscorch ──
    S("q_as_jars", "My Thumb on the Wax", "nuri", 61, "q_a_packet", "oasis", ["Something at the fringe has been making off with my jars. Full ones. Sealed. They do not drink. They pour it out and watch.", "Twelve jars, with my thumb in the wax. If the thumb is not mine, leave it where it is and walk away briskly."], "Sealed jars, off whatever has them in the Oasis Fringe.", ["Twelve. And every seal whole. They did not even want it. That is what I cannot forgive.", "Take these. On the house. I shall add it to the list of things the house cannot afford."], [{ t: "collect", item: "Sealed Water Jar", from: { area: "oasis" }, n: 12, chance: 0.6 }], rw(61, 0.9, "potions")),
    S("q_as_goat", "Answers to Nothing", "little_ife", 61, "q_a_packet", "oasis", ["My goat's gone to the Dry River. I know because she's not anywhere else and that's the only place I'm not allowed.", "She's brown. If you shout she won't come. If you don't shout she won't come either. But could you go and frighten things near her?"], "The Dry River, past the Oasis Outskirts. Frighten things.", ["She came back! By herself. She walked in like she'd been to market.", "This was round her neck. It's not ours. It's got a king on. She must have won it."], [{ t: "visit", map: "oasis_3" }, { t: "kill", area: "oasis", n: 12 }], rw(61, 0.9, gear("amulet", 3))),
    S("q_as_ledger", "Ninety Camels and a Ledger", "caravan_master", 63, "q_a_bitterspring", "caravan", ["My caravan still walks the route. All ninety. They keep to the timetable. I should be proud, if they would only lie down.", "Twenty-five of whatever is on those roads. I shall enter each in the ledger under 'delivered'."], "Anything walking the Caravan Roads. He is keeping count.", ["Twenty-five. Delivered. Signed for, in my own hand, since nobody else will.", "This was freight. Unclaimed. The consignee is four thousand years out of business."], [{ t: "kill", area: "caravan", n: 25 }], rw(63, 1.0, gear("body", 3))),
    S("q_as_dice", "A Flaw That Rolls Sixes", "kesh_the_dry", 65, "q_a_brasstoll", "dunes", ["The toll king's brass is loose all over the dunes, now nobody is collecting. Tokens. Stamped. The dead carry them out of habit.", "Fifteen. I shall sell them as lucky. They got as far as the dunes without being melted, which is luckier than most."], "Brass toll tokens, off the things in the Shifting Dunes.", ["Fifteen. Look at that. His face on every one, and not a smile among them.", "Pick a bundle. Any bundle. No, I am not charging. Do not tell Dalia. It would give her hope for me."], [{ t: "collect", item: "Brass Toll Token", from: { area: "dunes" }, n: 15, chance: 0.6 }], rw(65, 0.9, gear("ring", 3))),
    S("q_as_brine", "Never Served", "glass_reader", 66, "q_a_brasstoll", "saltglass", ["The giant in the Brine Court weeps. I see it in the glass, every night. Four thousand years in a pickling vat, waiting to be dinner for a king who lost his appetite.", "Five of you. It is not a rescue, exactly. But nobody should be kept that long for a meal that is not coming."], "Under the crust at the Mirage and the Salt Storm. Five for the Brine Court.", ["He is still. The glass has gone clear over the court. I can see the bottom of the vat. There was a lid, once. Somebody took it off to look, and never put it back.", "Salt keeps everything. But it does not have to. Here. This kept well."], [{ t: "dungeon", id: "brinecourt" }], rw(66, 1.1, gear("offhand", 3))),
    S("q_as_names", "A Name in a Rope", "tomb_clerk", 71, "q_a_kiln", "necropolis", ["I want rubbings. The cartouches off the walking ones. If I know which king is which, I can tell the diggers which shaft he has left empty.", "Twelve. Charcoal and linen. They hold still for it if you have knocked them down first."], "Cartouche rubbings, from the dead of the Necropolis of Kings.", ["Twelve. Let me see. Him, him, her. Oh. And this one is not on my list. This one is not on anybody's list.", "Shaft nine is free, then. That will please the widows. Take this, it came up from eight."], [{ t: "collect", item: "Cartouche Rubbing", from: { area: "necropolis" }, n: 12, chance: 0.6 }], rw(71, 0.9, gear("head", 3))),
    S("q_as_resin", "Seventy Days a King", "embalmer_apprentice", 74, "q_a_livingkings", "pyramid", ["We are out of resin. The risen ones are full of it. It seems a waste, and my master says waste is the only sin an embalmer can commit.", "Fourteen lumps. Do not sniff it. I sniffed it. I saw my grandmother, and she was not best pleased."], "Funeral resin, out of the wrapped dead of the Great Pyramid.", ["Fourteen. Good colour. That will do a king and a half.", "I have been unwrapping the quiet ones for linen, and I found this on one. He did not mind. He was one of the quiet ones."], [{ t: "collect", item: "Funeral Resin", from: { area: "pyramid" }, n: 14, chance: 0.6 }], rw(74, 0.9, "potions")),
    S("q_as_stars", "Checking Their Sums", "star_reader", 75, "q_a_mask", "starvault", ["The buried astronomers are still taking readings. The readings are wrong, and they are writing them down, and a thing written down often enough becomes the chart.", "Twenty-five of whatever is at the instruments. Gently. They were colleagues."], "The Star Vaults. Whatever is still observing.", ["Quiet at the instruments. I have gone round and closed the shutters. It felt like putting children to bed.", "Their sums were better than mine. I mean to keep their notebooks. I mean to cross out only the last page."], [{ t: "kill", area: "starvault", n: 25 }], rw(75, 1.0, gear("ring", 3))),
    // ── Bellmourn and the peaks ──
    S("q_as_lamps", "That's One More", "benn_thorn", 77, "q_b_bellmourn", "peaks", ["There's a lamp post at Widow's Notch. Nera put it there for them coming over. It keeps going out, and it's not the wind, because I trimmed it for wind.", "If there was twenty less of whatever's up there, I could keep it lit. I'd go, but I've forty-two here."], "The Frozen Peaks, from Widow's Notch on. Twenty less.", ["It's stayed lit! Nera sent word down. Three nights. A family came over by it.", "I was saving this for when I'm bigger. But I'm not bigger yet and you're going east."], [{ t: "kill", area: "peaks", n: 20 }], rw(77, 0.9, gear("head", 3))),
    S("q_as_bread", "If a Guard Stops You", "fenella_crust", 78, "q_b_tongue", "peaks", ["Nera Mill's been on the Notch nine days on dried pease. I've a loaf for her. Rye. Still warm, if you run.", "If a guard stops you, it's bread. This time it actually is. I feel quite strange about that."], "A warm loaf, to Nera Mill at Widow's Notch.", ["She ate it standing up? In the wind? Aye, she would.", "No message in it. First loaf in two years with nothing in but rye. Here. Baker's thirteenth."], [{ t: "deliver", npc: "notch_guide", item: "A Warm Rye Loaf" }], rw(78, 0.8, "potions")),
    S("q_as_crystal", "Lighter for the Telling", "crystal_delver", 80, "q_b_hoard", "peaks", ["The thing in the Deep has had three of my roped men. They went down delvers and came up having told it everything. Empty. Pleasant. No use to anybody.", "Five. Rope on. I shall be at the top with both hands on the line."], "Under the Broken Span. Five for the Crystal Deep.", ["All five tugs, coming up. I counted twice. I never get five.", "It has stopped singing down there. It is only a hole with crystal in. I can work a hole. Have the first piece out."], [{ t: "dungeon", id: "crystaldeep" }], rw(80, 1.1, gear("amulet", 3))),
    S("q_as_hunter", "Arrive Early", "isel_dunn", 81, "q_b_skydocks", "sill", ["The Sill is where the city puts out what it has finished with. It crawls about a while before it sets. The Ashwardens used to clear it weekly. There were more of us weekly.", "Twenty-five. Break what holds them up. I shall want to hear how each one fell. I am not morbid. It is how we train."], "The Sill and the Dead Moat. Twenty-five, and remember how.", ["Twenty-five. And the saint's lot go down on the left knee first. Good. I did not know that. That is worth a life, later.", "Off my own rack. It has a nick. The nick has a name, and you can ask me when you are back."], [{ t: "kill", area: "sill", n: 25 }], rw(81, 1.0, gear("weapon", 3))),
    // ── Phobos ──
    S("q_as_winch", "Sixty-Four Links to the Fathom", "wynn_hallard", 83, "q_b_sill", "barbican", ["If you're going under the Barbican, there's a lad in the winch-house yard. Jem. My apprentice. He'll be behind the pitch barrel. He always was when there was work.", "Tell him to grease her at Michaelmas and Lady Day. Tell him I said up is easy. And come back and tell me he's whole."], "Jem Pitch, in the Winch-House Yard under the Barbican. Then back to Wynn Hallard in Bellmourn.", ["Whole? And still in the yard? Two year. On his own. I'd not have thought he had it in him. I never told him he had.", "He's the Winchman now. Not me. You can tell him that and all. Here. It's my bar key. He'll not need it. The bridge knows him."], [{ t: "visit", map: "barbican_2" }, { t: "talk", npc: "last_winchman" }], rw(83, 0.9, gear("offhand", 3))),
    S("q_as_keys", "The Only Honest Currency", "kel_dace", 84, "q_b_low_places", "cinderq", ["When the Cinder Quarter burned, the locks went and the keys did not. They are in the ash, and in the pockets of what walks about in it.", "A dozen burnt keys. I do not need the doors to be standing. I need to know which of my neighbours had a strongbox."], "Burnt keys, from the Cinder Quarter.", ["Twelve. This one is the chandler's. This one, the priest's. This one is mine. I wondered where that had got to.", "Pick a parcel. Go on. I find I am sentimental today. It will pass, so be quick."], [{ t: "collect", item: "Burnt Key", from: { area: "cinderq" }, n: 12, chance: 0.6 }], rw(84, 0.9, gear("ring", 3))),
    S("q_as_sold", "Which Is New for Me", "osric_dell", 85, "q_b_low_places", "rookeries", ["I'll be honest, which is new for me. I sold them where you'd be. Crooked Mile, tonight. They have doubled the patrol.", "Here is the honest part. I sold it so they would all be in one street. Twenty of them, in a row, expecting somebody less than you."], "Crooked Mile and the Tenement Stair, in the Rookeries. They are expecting you.", ["Twenty. And they paid me in advance. I do like it when a thing comes together.", "Half the fee. No, do not look surprised, it is bad for my name. Take it before Odo sees me being decent."], [{ t: "kill", area: "rookeries", n: 20 }], rw(85, 1.0, gear("body", 3))),
    S("q_as_louis", "Do Not Say I Asked", "martleboro", 85, "q_b_low_places", "undercroft", ["My brother Louis wears green and keeps the Filter Works. We have not spoken since the flood of 'forty. It was his valve.", "Go down and see that he is well. Clear some of what is round him. Do not say I asked. Say you were passing. Through a sewer."], "Louis, in green, at the Filter Works in the Undercroft.", ["He is well? And he said to tell me so, and not to say he asked? Hm. That is very like him.", "It was his valve. But I shall send him down a bottle. Unlabelled. Here is one for you, with a label."], [{ t: "visit", map: "undercroft_1" }, { t: "talk", npc: "martle_louis" }, { t: "kill", area: "undercroft", n: 15 }], rw(85, 0.9, "potions")),
    S("q_as_relics", "Genuine in Every Respect but One", "relic_seller", 86, "q_b_wards", "chainmarket", ["The pillory guards have had my stock off me. For evidence. They are wearing it. I have seen a warder with eleven of Saint Olave's teeth round his neck.", "Ten relics back. They are false, so it is no sin to take them, and they are mine, so it is no sin to sell them again."], "Sibran Mott's relics, off the wardens of the Pillory Rows.", ["Ten. All here. And this one, I never made this one. This one is warm.", "You keep that. I am a dealer in false relics. I would not know what to charge for it."], [{ t: "collect", item: "Saint's Relic (Sworn)", from: { area: "chainmarket" }, n: 10, chance: 0.6 }], rw(86, 0.9, gear("amulet", 3))),
    S("q_as_boots", "Never Come Back Worn", "old_tull", 88, "q_b_wards", "barracks", ["Four thousand pair I've made the General, and never had one back worn. I want to see a sole. I want to know what they're walking on, if it's not feet.", "Fourteen parade boots. Left or right. They'll not hand them over. You'll have to stop the marching first."], "Parade boots, off General Varkoth's Parade in the Barracks Ward.", ["Fourteen. Not a mark on the sole. Not one. They've never touched the ground. Two year I've heard them march, and it's only the sound.", "My brother's up at the castle forge. If you get so far, tell him 'same'. He'll know. Have these. They're made for a foot."], [{ t: "collect", item: "Parade Boot", from: { area: "barracks" }, n: 14, chance: 0.6 }], rw(88, 0.9, gear("body", 3))),
    S("q_as_anchors", "See Stores", "aurel_quill", 89, "q_b_wards", "mages", ["Twelve ward anchors hold the city shut. They hum. The things on the Rise tend them the way one tends a fire. I should like the tending interrupted.", "Twenty. If the hum drops a tone, you are doing it correctly. If it rises, come back at once and we shall both go somewhere else."], "The Ward Anchors, on the Mages' Rise. Listen for the pitch.", ["Down a full tone. I could hear a gull over the wall. The first in two years. It thought better of it, but it was there.", "I took one book when I left the library. This was the bookmark. I do not know whose it is. It was in at 'P'."], [{ t: "kill", area: "mages", n: 20 }], rw(89, 1.0, gear("head", 3))),
    // ── Castle Velscour ──
    S("q_as_pantry", "The Resistance I Had to Hand", "marrow_gell", 94, "q_c_forge", "cv_hall", ["The Long Table's servers are in and out of my kitchen. They take, they never fetch. I have had a ladle to three of them and it only bends the ladle.", "Twenty. Off my flagstones. And mind the stock pot. That one's mine, and it's honest."], "The Long Table and the Horn Galleries. Clear the servers out.", ["Twenty. I can hear my own fire. Thirty years, and I never knew it crackled.", "From the high table. They never ate with it. Nothing up there ever needed a spoon."], [{ t: "kill", area: "cv_hall", n: 20 }], rw(94, 1.0, gear("offhand", 3))),
    S("q_as_map", "A Date and an Hour on It", "ysenne_marl", 95, "q_c_table", "cv_library", ["I am short of fixed points. The library moves, but the wings round it do not, and if I had three true bearings I could pin the stacks between them.", "The Captain's Yard, the Oubliette Pits, the Long Table. Stand in each. I shall know. I have string on you."], "Stand in the Captain's Yard, the Oubliette Pits and the Long Table. She has string on you.", ["Three bearings. And they agree. The castle is not moving. It is only the library, and it is only moving away from me. That is almost flattering.", "Have a copy. Dated, and timed. It was true when I drew it, which is all any map can say."], [{ t: "visit", map: "cv_ward_1" }, { t: "visit", map: "cv_crypt_1" }, { t: "visit", map: "cv_hall_1" }], rw(95, 0.9, gear("ring", 3))),
  ];
}
export const actQuests = actSide;   // the same errands under the other name

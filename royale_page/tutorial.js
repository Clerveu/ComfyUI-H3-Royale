// The storyboard page's tutorials: someone who has never seen the page makes a small film with their own hands, a line at
// a time. Who it is for, why, and its steps: spec/TUTORIAL.md.
// The first one starts on an empty film; after it, the film is given with everything in it but what is being taught.
// From there it points, shows and waits, and never changes the film: what is done in it, the person does, the way the page always has it
// done: + New, the computer's own file window, typing. Nothing here is a way of doing things that is gone afterwards. Where they are is worked out from the film each time the screen is drawn, so any way of doing a step counts,
// and undoing one brings its line back. What can't be read off the film (that it is on, which lines were read) is kept
// with the person's settings beside the film's scroll and marker (sb.js viewOf), never in the film.
window.H3Tutorial = (page) => {
  "use strict";
  const { $, el, lay } = page;
  // the lines to type, the owner's to the letter with their names in them
  const FIRST = (N) => `${N} walks in and says "First tip - make sure you give characters enough to say or do, or they'll babble."`;
  // how a card is best described: a short phrase that starts with "a", what it is and what stands out, as H3's guide and the owner's own cards have it. Of the two drawn pictures
  const LIKE = { person: "a clown woman with red pigtails and a rainbow striped top", place: "a circus tent with a popcorn cart and a teal ring" };
  const ZARA = { kind: "person", name: "zara", pron: "she", pic: "zaraflat" }, CIRCUS = { kind: "place", name: "circus", pic: "circus" };
  // each stands on its own (the owner): what it is offered as, its window, how many parts it has, and film: what it comes to when it is finished.
  // With begin, the tutorial starts on that film, and begin takes out what the person is to do; own: the first of its shots they add themselves
  const FILM1 = { cards: [{ ...ZARA, is: LIKE.person }, { ...CIRCUS, is: LIKE.place }], shots: [{ len: 124, text: FIRST("Zara") }] };
  const TUTS = {
    // what the page adds to their words, and how to change it: before anything else the first time the page is opened (the owner, 12-27), so it isn't
    // offered with the others. words: its window, in place of what they'll learn. Its film is only there to be looked at, and is gone afterwards
    how: { launch: true, title: "What this tool does", steps: 5, go: "Show me how",
      words: ["H3 needs a lot of specific formatting in its prompts to work well. You write what happens in a shot, and this tool adds that formatting for you.",
        "Sometimes what it adds won't suit your shot. If something comes out in a way you didn't ask for, you can look at everything that was added, and change it or take it out."],
      film: FILM1, begin: () => {} },
    first: { offer: "Make your first shot", what: "Someone, somewhere, saying something", title: "Your first shot", steps: 7,
      learn: ["What's where on the page", "What cards are", "How to create shots and assign cards to them", "How to prompt action and dialogue in a shot", "How to render it"],
      end: ["You'll finish with one basic shot of your own. We'll get into strategies for making your shots actually ", ["good"], " further down the line."],
      film: FILM1 },
    // watched, on the owner's own takes of one shot (12-29), his words to the letter: the first two on one seed with a word between them, then four more of the second's. tries: the takes
    fix: { offer: "Fix a shot that came out wrong", what: "When H3 does something you never asked for", title: "Fixing a shot", steps: 7, go: "Let's watch", watch: true,
      learn: ["How to find out why something showed up in your shot", "When to change the words, and when to just try again", "How to render one shot and leave the rest of your film alone", "How to go back to an older take"],
      end: ["This one's a demo, so there's nothing to do but watch. Each time you press Show me, the next thing happens on the page."],
      film: { volume: "match", lanes: ["person", "place"], cards: [
          { kind: "person", name: "zara", is: "a clown woman in a white short-sleeved shirt, a black tie, grey pants, glasses, and a headset", pron: "she", pic: "zaracontrol" },
          { kind: "place", name: "control", is: "a mission control room with a big red button on a console", pic: "control", framing: "frame" }],
        shots: [{ len: 124, seed: 774252712, keystone: "film", text: "Zara hits the button with her hand and all hell breaks loose." }],
        tries: [[774252712, "Zara hammers the button with her hand and all hell breaks loose."], ...[774252712, 507379024, 317463757, 11412091, 626578769].map((seed) => [seed, "Zara hits the button with her hand and all hell breaks loose."])] },
      begin: (P) => fixOf(P, FIX[0].v) },
    take: { offer: "Make one long take with no cuts", what: "Past the 15 seconds a single shot can last", title: "One long take", steps: 5,
      learn: ["How to keep the background still from one shot to the next", "What a bridge is, and how it gets from one shot into another", "What to write in a bridge, and how long to make it"],
      end: ["You'll finish with two shots and a bridge that play as one take, longer than any single shot can be."],
      // the owner's own film (12-27), to the letter but for her name; own: the first shot the person adds
      film: { cards: [{ kind: "person", name: "zara", is: "a clown woman wearing a tunic and chainmail", pron: "she", pic: "zarasquire" },
          { kind: "place", name: "beach", is: "a stony beach with two stools and a short table with a scythe stuck in the ground", pic: "beach", framing: "frame" }],
        shots: [
          { len: 124, seed: 326439009, text: "Zara walks on beach and stops right of center. Zara says \"Bridges automatically start on the last frame from their lead in shot.\"",
            join: { len: 131, seed: 599618481, text: "Zara stands in front of a table on beach and says \"Their last frame is forced to the start of your next shot, blending between them.\"" } },
          { len: 124, seed: 219738467, text: "Zara already stands in front of a table on beach and says \"As long as H-3 can draw from shot 1 to 2, it should be smooth.\"" }] },
      own: 0,
      begin: (P) => { P.shots = []; P.uses = []; delete P.cards.find((c) => c.kind === "place").framing; } },
    motion: { offer: "Keep one action going", what: "The same thing from shot to shot, with small changes", title: "Continuous motion", steps: 7,
      learn: ["What a keystone is, and how to turn it on", "How to use a picture's exact camera angle, or just its place", "How to keep an action going by repeating its prompt with small changes"],
      // the owner's own film (12-26), to the letter but for her name; blank: what the person writes
      film: { keystone: true, about: "Zara sits on a wooden stool in barn and smiles while churning butter in a tall wooden butter churn that sits on the floor between her knees.",
        cards: [{ kind: "soundscape", name: "sounds", is: "Her physical movement, her breathing, empty room reverb." }, { kind: "person", name: "zara", is: "a clown woman wearing a dirndl", pron: "she", pic: "zara" },
          { kind: "place", name: "barn", is: "an old barn", pic: "barn", framing: "frame" }, { kind: "thing", name: "churn", pic: "churn" }],
        shots: [
          { len: 124, seed: 358773066, text: "Zara pumps the churn's wooden handle up and down with both hands at a steady pace, looking down at the churn. She pumps the handle up and down, stroke after stroke. Then she looks up at the camera and says \"Alright then class, gather round.\" She pumps the handle up and down.",
            join: { len: 131, seed: 117931624, text: "Zara pumps the churn's wooden handle up and down with both hands at a fast pace, looking down at the churn. She pumps the handle up and down, stroke after stroke. Then she looks up at the camera and says \"I think it should be pretty obvious how this works\" She pumps the handle up and down." } },
          { len: 124, seed: 710394429, text: "Zara pumps the churn's wooden handle up and down with both hands at a steady pace, looking down at the churn. She pumps the handle up and down, stroke after stroke. Then she looks up at the camera and says \"Just paste the same prompt in every shot and add little variations.\" She pumps the handle up and down.",
            join: { len: 131, seed: 541756230, text: "Zara pumps the churn's wooden handle up and down with both hands at a slow pace, looking down at the churn. She pumps the handle up and down, stroke after stroke. Then she looks up at the camera and says \"Claude asked me what this would be most useful for while making this tutorial.\" She pumps the handle up and down." } },
          { len: 124, seed: 479378563, text: "Zara pumps the churn's wooden handle up and down with both hands at a steady pace, looking down at the churn. She stops churning, then she looks up at the camera with a blank look on her face and says \"I did not extrapolate.\" She starts to pump the handle up and down." }],
        done: [["Shot 2", "a new line"], ["The bridge after it", "a slow pace and a new line"], ["Shot 3", "she stops churning, and a new line"]] },
      begin: (P) => { P.settings.keystone = false; delete P.cards.find((c) => c.kind === "place").framing; P.shots[0].join.text = P.shots[1].text = ""; } },
    move: { offer: "Go from one place to another", what: "With a cut, or by walking there", title: "Location change", steps: 8,
      learn: ["How to start a shot somewhere new", "What a cut does, and what a bridge does", "How to plan and prompt a bridge between two places"],
      // the owner's own film (12-27), to the letter but for her name. under: what a card's bar runs from and to, where that isn't all of it. The
      // forest's card can't be called forest: the bridge says it in plain words too, before its picture is to be seen
      film: { cards: [{ kind: "person", name: "zara", is: "a clown woman in a sweater, glasses, and brown skirt", keep: "her appearance and clothing", pron: "she", pic: "zaraoffice" },
          { kind: "place", name: "magicforest", is: "a magical forest at night with a door standing in the middle of it", pic: "magicforest", under: ["j0", "s1"] },
          { kind: "place", name: "office", is: "an office with cubicle and door", pic: "office", under: ["s0", "j0"] }],
        shots: [
          { len: 124, seed: 354579655, text: "Zara sits on a chair in office. She stands up, faces the camera and says \"So the neat thing about bridges is they let you be real real lazy.\". ",
            join: { len: 250, seed: 217958284, text: "Zara turns towards the door in office and says \"All you need to do is prompt something that'll get you from one shot to the next, and you're golden.\" as she opens the door. The camera follows behind her as she takes a step through the door into a magical forest at night, nothing but trees, fireflies, and mist visible.  Zara says \"Helps to give tricky transitions a little direction.\"  She turns around to face the door she just stepped through, the camera rotating behind her, causing the door to show onscreen, open into the magicforest, the office still visible inside. She steps towards the door, grabs the door handle with her hand and pushes the door closed, looks back at the camera and says \"See? Easy.\" " } },
          { len: 124, seed: 851519952, text: "zara stands in front of a closed door in magicforest while looking at the camera and smiling. She says \"Now we can stay here as long as we like with more bridges or shots!\" The camera moves with her as she begins to explore the magicforest. " }] },
      own: 1,
      begin: (P) => { const s = P.shots[0], at = "s:" + s.id; P.shots.length = 1; s.join.text = ""; P.uses = P.uses.filter((u) => u.a === at); for (const u of P.uses) u.b = at; } },
    look: { offer: "Change how something looks while it's on screen", what: "An outfit, a room, an object, with no cut", title: "Wardrobe change", steps: 6,
      learn: ["How to give a character, a place or a thing a second look", "How to pick which look a shot uses", "How to use a bridge to keep it on screen through the change"],
      // the owner's own film (12-27), to the letter but for the names. of: whose variant it is
      film: { cards: [{ kind: "place", name: "castle", is: "a medieval castle with large window and weapon racks", pic: "castle", framing: "frame" },
          { kind: "person", name: "zara", is: "a clown woman in armor with a long red cloak", keep: "her appearance and clothing", pron: "she", voiceNote: "an old english accent spoken in a hoarse, tired tone", pic: "zaraknight", under: ["s0", "j0"] },
          { kind: "person", name: "burnt", of: "zara", is: "a clown woman with scorched and burnt armor and cloak", pic: "zaraburnt", under: ["j0", "s1"] }],
        shots: [
          { len: 141, seed: 677785987, text: "zara stands in castle and says \"Bridges let you transition smoothly between versions of cards.\" ",
            join: { len: 250, seed: 385542579, text: "zara says \"Just prompt the change in the bridge and use the new reference in the next shot\". A dragon enters frame right, only it's massive head in frame. It breathes a torrential jet of fire all over Zara. Zara screams as she is engulfed in flames. The dragon stops breathing fire and leaves the shot, leaving zara standing alone, her armor and cloak now scorched and burnt, tendrils of smoke rising off of her. She stares at the camera with an annoyed look on her face." } },
          { len: 124, seed: 3451139, text: "zara stands in castle with tendrils of smoke rising off of her and says. \"Jesus Christ, are you serious?\" before storming off the left side of the screen. " }] },
      begin: (P) => { const v = P.cards.find((c) => c.of), z = "s:" + P.shots[1].id; P.cards = P.cards.filter((c) => c !== v); P.uses = P.uses.filter((u) => u.card !== v.id); for (const u of P.uses) u.b = z; } },
    swap: { offer: "Put your character in a video", what: "They take the place of someone who's in it, moves and all", title: "Character swap", steps: 7,
      learn: ["How to swap your character in for someone in a video", "Why your film should be the same shape as the video", "How to leave the rest of the video as it was filmed", "How to describe your character so they're copied well"],
      // the owner's own film (12-27), to the letter but for her name, on his clip cropped to its picture. vid: a video that ships with the page; bar: what its bar is for
      film: { shape: "4:3 (Standard)", cards: [{ kind: "person", name: "zara", is: "a clown woman with a blue shirt, grey pants, and bandanas around her neck and waist", keep: "her appearance and clothing", pron: "she", pic: "zaratap" },
          { kind: "video", name: "tapdancing", vid: "tapdancing", dur: 13.041667, hasAudio: true, bar: { use: "swap", who: ["zara"], of: "the man dancing" } }],
        shots: [{ len: 311, seed: 597498957, text: "zara performs a short tap dancing routine." }] },
      begin: (P) => { const v = P.cards.find((c) => c.kind === "video"); P.uses = P.uses.filter((u) => u.card !== v.id); P.shots[0].len = P.shots[0].frames = 124; P.settings.aspect_ratio = "16:9 (Widescreen)"; } },
    // watched too (the owner, 12-29), his own film of that day, to the letter but for her card's name. Nothing in it makes a sound until it is rendered, so his takes come
    // with it (take) and are what is played; vox: a voice sample that ships with the page
    talk: { offer: "Get people talking", what: "Dialogue, voiceovers and background sound, all made by H3", title: "Dialogue and voiceovers", steps: 8, go: "Let's watch", watch: true,
      learn: ["How to choose who says each line", "How to have someone think out loud while their mouth stays closed", "How to keep a character's voice the same in every shot", "How to describe background sound, and when H3 might leave it out"],
      end: ["This one's a demo, so there's nothing to do but watch. Each time you press Show me, the next thing happens on the page."],
      film: { volume: "match", lanes: ["soundscape", "person", "place"], cards: [
          { kind: "person", name: "zara", is: "a clown woman in a purple dress and hat", pron: "she", pic: "zaratrain", under: ["s1", "s1"] },
          { kind: "person", name: "zarathoughts", pron: "she", narrator: true, under: ["s1", "s1"] },
          { kind: "person", name: "nun", is: "an old nun", pron: "she", pic: "nun", vox: "nunvoice.mp3", voiceNote: "a very old, kind grandmother's creaking but warm voice", under: ["s1", "s2"] },
          { kind: "place", name: "cabin", is: "a cozy cabin in a train", pic: "cabin", framing: "stage" },
          { kind: "soundscape", name: "train", is: "The train wheels produce a steady metallic rhythm as the wooden walls creak softly. Wind blows outside and continues throughout the video." }],
        shots: [
          { len: 73, seed: 420929451, keystone: "film", take: "talk1", text: "An exterior shot of a vintage passenger steam train rolling along train tracks through the countryside at night.", join: { kind: "cut", seed: 101991296 } },
          { len: 243, seed: 797144721, keystone: "film", take: "talk2", text: "Zara sits on the left in cabin at night, across from nun. The dark landscape behind them passes to the left. Zara smiles and says \"Where are you heading? I only ask because...\" and cuts herself off abruptly. Zarathoughts says \"Wow, I'm sure glad I didn't say that out loud.\" Zara's lips remain completely closed. The nun, still smiling at her, says \"Oh, just home to see my nieces and nephews.\"", join: { kind: "cut", seed: 339337206 } },
          { len: 124, seed: 223907521, keystone: "film", take: "talk3", text: "A closeup of nun riding on the right seat of cabin at night. The dark landscape behind her passes to the left.  Nun says \"Holy hell this chick won't stop talking, Lord, please take this clown right now.\"", said: { "Holy hell this chick won't stop talking, Lord, please take this clown right now.": { vo: true } }, join: { kind: "cut", seed: 557302398 } }] },
      begin: (P) => talkOf(P, TALK[0].v) },
    // watched, not made (the owner, 12-28): it does each step itself while they look on, at their pace (watching, below). The owner's own film, to the
    // letter but for the cards' names. snd: a sound that ships with the page; bar: what its bar is; under: the blocks it runs from and to
    sound: { offer: "Bring your own sound", what: "Dialogue, sound effects, ambience and music from your own files", title: "Your own audio", steps: 11, go: "Let's watch", watch: true,
      learn: ["How to have your characters speak a recording", "How to get enough shots to cover it, with no line cut in half", "The different ways a sound file can be used, and which one to pick", "How to add sound effects, ambience and music", "How to balance how loud everything is"],
      end: ["This one's a demo, so there's nothing to do but watch. Each time you press Show me, the next thing happens on the page."],
      film: { keystone: true, volume: "level", lanes: ["sound", "person", "place"], cards: [
          { kind: "sound", name: "dialogue", snd: "dialogue.mp3", dur: 29.732854, under: ["s0", "s3"], bar: { use: "copy", off: 0 }, lines: [[[0.17,1.48," Well,"],[1.48,1.54," you"],[1.54,1.78," used"],[1.78,1.84," to"],[1.84,2.1," really"],[2.1,2.28," be"],[2.28,2.68," scared"],[2.68,3.18," here."]],[[4.33,5.06," Johnny."]],[[5.7,6.08," You're"],[6.08,6.28," still"],[6.28,7.25," afraid."]],[[7.66,7.94," Stop"],[7.94,8.14," it"],[8.14,8.42," now."]],[[8.42,8.48," I"],[8.48,8.68," mean"],[8.68,9.07," it."]],[[13.46,13.66," They're"],[13.69,14.02," coming"],[14.02,14.36," to"],[14.36,14.68," get"],[14.68,15.16," you,"],[15.16,16.03," Barbara."]],[[16.9,17.3," Stop"],[17.3,17.79," it."]],[[18.19,18.4," You're"],[18.4,19.16," ignorant."]],[[19.39,19.58," They're"],[19.58,19.94," coming"],[19.94,20.32," for"],[20.32,20.66," you,"],[20.66,21.36," Barbara."]],[[22.36,22.54," Stop"],[22.54,23," it."]],[[23,23.24," You're"],[23.24,23.52," acting"],[23.52,23.76," like"],[23.76,23.88," a"],[23.88,24.64," child."]],[[24.7,25.04," Look,"],[25.04,25.22," they're"],[25.22,25.48," coming"],[25.48,25.74," for"],[25.74,26.16," you."]],[[27.22,27.78," Look,"],[27.78,27.96," there"],[27.96,28.22," comes"],[28.22,28.4," one"],[28.4,28.48," of"],[28.48,28.62," them"],[28.62,29.2," now."]]] },
          { kind: "sound", name: "ambience", snd: "ambience.wav", dur: 8, under: ["s0", "s3"], bar: { use: "amb", off: 0, db: -12 } },
          { kind: "sound", name: "strings", snd: "strings.wav", dur: 10, under: ["j2", "s3"], bar: { use: "under", off: 101, db: 0 } },
          { kind: "sound", name: "footsteps", snd: "footsteps.wav", dur: 5, under: ["j2", "s3"], bar: { use: "copy", off: 165, db: 10 } },
          { kind: "sound", name: "moan", snd: "moan.wav", dur: 2, t1: 1.69, under: ["s3", "s3"], bar: { use: "copy", off: 69 } },
          { kind: "sound", name: "clap", snd: "clap.mp3", dur: 18.096, under: ["s3", "s3"], bar: { use: "copy", off: 130, in: 349, db: 5 } },
          { kind: "person", name: "johnny", is: "a clean shaven man with short hair, glasses, a suit, and black leather driving gloves", pron: "he", pic: "johnny" },
          { kind: "person", name: "zombie", is: "a male zombie in a suit", pron: "he", pic: "zombie", under: ["j2", "s3"] },
          { kind: "person", name: "zara", is: "a clown woman in a tan double breasted raincoat", pron: "she", pic: "zaranight" },
          { kind: "place", name: "graveyard", is: "a gravel road in a graveyard", pic: "graveyard" }],
        shots: [
          { len: 124, seed: 16705224, keystone: "film", text: "medium shot of Johnny on the left and zara on the right walking along the path amongst tombstones in graveyard. Johnny says \"Well, you used to really be scared here.\" Zara says \"Johnny.\" with an annoyed look on her face.",
            join: { kind: "cut", seed: 533056523 } },
          { len: 124, seed: 838694876, keystone: "off", said: {"Stop it now. I mean. it.": "zara"}, text: "Closeup shot of Johnny walking slowly along the path amongst tombstones in graveyard speaking with someone offscreen. Johnny looks to the right and says \"You're still afraid.\". Cut to Zara, walking slowly along the path. She looks to her left and says \"Stop it now. I mean. it.\"",
            join: { kind: "cut", seed: 432005708 } },
          { len: 277, seed: 794345504, keystone: "film", said: {"Stop it. You're ignorant.": "zara"}, text: "medium shot of Johnny on the left and zara on the right walking along the path amongst tombstones in graveyard. Johnny leans in and with a gaunt look on his face says \"They're coming to get you, Barbara.\". Zara pulls back a bit, annoyed. She says \"Stop it. You're ignorant.\" Johnny keeps pace with her and leans in saying \"They're coming for you, Barbara.\".  Zara turns off the path and begins walking  on the grass up through the tombstones in graveyard with Johnny following after her. The camera follows close behind them. ",
            join: { kind: "flow", len: 182, seed: 669902333, text: "The camera follows zara and johnny as they walk through the tombstones in graveyard walking up the hill through the graves, zombie appears from offscreen, ambling towards them slowly. Zara looks back over her shoulder and says \"Stop it. You're acting like a child.\" Johnny says \"Look, they're coming for you.\" Johnny points at zombie and says \"Look, there comes one of them now.\"." } },
          { len: 175, seed: 738648963, keystone: "off", text: "The camera follows behind zara on the left and johnny trailing behind her on the right as they walk on the grass through the tombstones in graveyard walking up the hill through the graves, zombie ambling towards them slowly.  Zombie nears Zara, stepping through some leaves. Zombie makes a gutteral screech as it lunges at zara. Zombie clamps its mouth around zara's neck as Johnny stands by chuckling silently to himself and clapping politely. ",
            join: { kind: "cut", seed: 177119275 } }] },
      begin: (P) => sceneOf(P, SOUND[0].v) },
    // with their own song (the owner, 12-30), so nothing here can know its length or its words: the prompts are true of any song, and there is no finished film to open (theirs)
    song: { offer: "Make a music video", what: "Your own song, with someone singing it", title: "Automated music video", steps: 8, theirs: true,
      learn: ["How to get a song's lyrics, and make sure they're on time", "How to split the whole song into shots, and how long to let them be", "How to have one person sing while everyone else keeps quiet", "How to write one prompt for every shot, and then change just one of them"],
      end: ["Have a song ready on your computer, with the singing in it. You'll finish with all of it laid out in shots, and the first of the singing rendered."],
      film: { keystone: true, about: "Zara performs in a music video.", cards: [
          { kind: "person", name: "zara", is: "a clown woman in a silver jacket, a pink belt and black pants", pron: "she", pic: "zarachrome" },
          { kind: "person", name: "ricky", is: "a man with curly black hair and mirrored sunglasses in a pink suit", pron: "he", pic: "ricky" },
          { kind: "place", name: "rooftop", is: "a rooftop at night with a neon heart and a city skyline", pic: "rooftop", framing: "frame" }],
        shots: [{ len: 124, text: "" }],
        every: "Zara dances on rooftop in time with the beat, lost in the music. Ricky plays his keytar behind her, grooving with his mouth closed.",
        change: "Zara spins on rooftop with her arms out, lost in the music. Ricky plays his keytar behind her, grooving with his mouth closed." },
      begin: (P) => { P.shots = []; P.uses = []; P.mv = true; P.song = { artist: "", title: "", lines: [], offset: 0, version: null, who: [P.cards.find((c) => c.name === "zara").id], auto: { max: 4 } }; } },   // short clips, for them to make longer
    // watched too: the owner's own film of 12-29, to the letter but for the look card's name, on his takes (take), and shot 1 upscaled as well (silent1up)
    finish: { offer: "Give your film a look", what: "Color, film stocks, fades and a sharper picture, on shots you've already made", title: "Color and finishing", steps: 10, go: "Let's watch", watch: true,
      learn: ["What H3 decides about how a shot looks, and what's yours to change afterwards", "How to use black and white, the color settings and over 170 LUTs", "How to add fades and dissolves", "What upscaling does, and when to do it"],
      end: ["This one's a demo, so there's nothing to do but watch. Each time you press Show me, the next thing happens on the page."],
      film: { name: "Silent Film Tutorial", about: "A black and white 1920's silent film", volume: "match", lanes: ["look", "sound", "person", "place"], cards: [
          { kind: "person", name: "zaravoyage", is: "a clown woman wearing a vintage tweed explorer's outfit with a leather aviator cap and goggles.", keep: "her face, makeup, clown nose, hair, aviator cap, goggles, and explorer's outfit", pic: "zaravoyage", bars: [["s0", "s0"], ["s4", "s4"]] },
          { kind: "person", name: "moonman", is: "a man in a blue velvet robe with stars with a moon hat on his head and a silver painted face", pron: "he", pic: "moonman", bars: [["s0", "s0"], ["s2", "s2"], ["s4", "s4"]] },
          { kind: "place", name: "stage2", is: "a stage featuring large mushrooms, a throne, and starry backdrop with an earth and stars hung by thin ropes. ", framing: "stage", pic: "moonstage", bars: [["s0", "s0"], ["s2", "s2"], ["s4", "s4"]] },
          { kind: "sound", name: "pianomusic", snd: "piano.mp3", dur: 40, bar: {"use": "under", "off": 21, "db": 0} },
          { kind: "look", name: "silentfilm", is: "1920's black and white film", col: {"gamma": 0.9}, lut: {"file": "gmic/bw/rollei-ortho-25.cube"} }],
        shots: [
          { len: 192, seed: 555602085, keystone: "film", take: "silent1", hush: true, fade: [26, 0], said: {"HELLO? HELLO? WAKE UP": "zaravoyage"}, text: "static locked-off shot of Zaravoyage walks up to moonman who is sleeping in the throne on stage2 and yells at him loudly. \"HELLO? HELLO? WAKE UP\". moonman continues sleeping, snoring loudly.  Zaravoyage slaps moonman and he wakes up, startled and confused. He regains his bearings as Zaravoyage asks \"What the hell you deaf or something?\" ", join: {"kind": "cut", "seed": 378790131} },
          { len: 73, seed: 59239109, keystone: "film", take: "silent2", hush: true, text: "A full-screen intertitle card from a 1920s silent film: white serif lettering\ncentered on a black background, framed by a thin ornamental white border.\nThe card reads \"What the hell, you deaf or something?\"", join: {"kind": "cut", "seed": 175367770} },
          { len: 124, seed: 240472570, keystone: "film", take: "silent3", hush: true, text: "static locked off medium shot of moonman sitting on a throne on stage2. With an annoyed looked on his face he points up and to the left. Moonman says \"Read the tutorial title idiot.\" ", join: {"kind": "cut", "seed": 704274919} },
          { len: 73, seed: 105775756, keystone: "film", take: "silent4", hush: true, text: "A full-screen intertitle card from a 1920s silent film: white serif lettering\ncentered on a black background, framed by a thin ornamental white border.\nThe card reads \"Read the tutorial title, idiot.\"", join: {"kind": "cut", "seed": 396773849} },
          { len: 124, seed: 3916268, keystone: "film", take: "silent5", hush: true, text: "static locked off medium shot of Zaravoyage already standing on stage2 next to moonman sitting in a throne. Zaravoyage has an annoyed look on her face. Zaravoyage shrugs and says \"Well good, H 3 sucks at audio anyway.\" ", join: {"kind": "cut", "seed": 445658938} },
          { len: 90, seed: 874139905, keystone: "film", take: "silent6", hush: true, text: "A full-screen intertitle card from a 1920s silent film: white serif lettering\ncentered on a black background, framed by a thin ornamental white border.\nThe card reads \"Well good, H3 sucks at audio anyway.\"", join: {"kind": "cut", "seed": 289851543} }] },
      begin: (P) => silentOf(P, SILENT[0].v) },
  };
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---- two pictures for someone with none to hand: saved to their computer, to be picked there like any other
  const picURL = (pic) => `/h3royale/page/tutorial_${pic}.jpg`;
  async function hand(c) {
    const r = await fetch(picURL(c.pic)).catch(() => null); if (!r || !r.ok) return page.say("The picture couldn't be saved: it isn't there", true);
    const u = URL.createObjectURL(await r.blob()); el("a", { href: u, download: c.name + ".jpg" }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); saved = c.name;
  }
  let saved = null;
  let inHand = false;   // anything being dragged: what it is dragged to is what is pointed at then
  document.addEventListener("dragstart", () => { inHand = true; });
  // let go: a drag's own end isn't heard here once what was dragged has been drawn again, a moving mouse always is
  for (const t of ["dragend", "drop", "pointermove"]) window.addEventListener(t, () => { inHand = false; }, true);

  // ---- whether it is on for the film that is open, and what was read
  const mark = () => { const P = page.P(); return (P && page.viewOf(P.id).tutorial) || null; };
  const keep = (patch) => page.keepView(page.P().id, { tutorial: Object.assign({}, mark(), patch) }, true);
  const on = () => { const m = mark(); return !!m && !m.over && !m.look; };   // look: a finished film opened on 12-26, when those had a bar of their own
  const which = () => { const m = mark(); return (m && TUTS[m.which] && m.which) || "first"; };
  // how far each has been taken, whatever film is open: { film: the one being made in it, done: when it was last finished }
  const tuts = () => H3P.pref["sb.tuts"] || {}, setTut = (id, patch) => H3P.keep("sb.tuts", Object.assign({}, tuts(), { [id]: Object.assign({}, tuts()[id], patch) }), true);
  const cameFrom = () => { const m = mark(), P = page.P(); return on() && m.back ? m.back : P && P.id; };   // from one tutorial into another: what was open before the first
  // a film of its own, always: what they had open is left as it is, and opened again when this is over. again: from the start, if it was left part way
  async function start(id, again) {
    const T = TUTS[id], half = (tuts()[id] || {}).film, back = T.launch && !(on() && which() === id) ? page.P().id : cameFrom();   // launch: back to what was open, another tutorial too
    browse(false);
    if (half && !again) {
      const ok = page.P().id === half || await page.openProject(half);
      if (ok === null) return;
      if (ok) { keep({ which: id, read: (mark() || {}).read || ["hello"], over: false, back }); return; }
    }
    const pics = T.begin ? await pictures(T) : {}; if (!pics) return;
    if (!await page.newProject("last")) return;
    if (half) await page.deleteFilm(half).catch(() => {});
    ready(T, T.begin, pics);
    if (!H3P.has("sb.tools") && !T.launch) H3P.keep("sb.tools", "basic");   // launch: they are asked after it
    saved = copied = null; played = tried = false;
    keep({ which: id, read: [], over: false, back, pics }); setTut(id, { film: page.P().id });
    page.save(); page.draw();
  }
  // a copy of what one comes to, opened as a saved film is (the owner, 12-26): in place of the one that is open, whose changes are asked
  // about first where they aren't saved by themselves, and a film like any other from then on
  async function look(id) {
    const T = TUTS[id], pics = await pictures(T);
    if (!pics) { browse(false); return; }
    if (!await page.newProject("last")) return;   // they stay with what they have, and on this page
    ready(T, () => {}, pics, " (finished)");
    if (!lay.tools) page.setTools("basic");
    browse(false);
  }
  function ready(T, begin, pics, more = "") {   // the new film as this one starts: bridges join as the page has them, no keystone, and its own film in it if it comes with one
    const P = page.P(); delete P.flowHold; P.settings.keystone = false; P.name = (T.film.name || T.title) + more;
    if (begin) give(T, begin, pics);
  }
  async function goBack(back, film) {   // -> gone back, or not: they stayed (changes not saved)
    if (back && back !== film) { const ok = await page.openProject(back); if (ok !== false) return !!ok; }
    const other = (await page.listProjects().catch(() => [])).find((p) => p.id !== film);
    if (other) { const ok = await page.openProject(other.id); if (ok !== false) return !!ok; }
    return !!await page.newProject();
  }
  let going = false;
  async function leave(how) {   // later: it is kept, to carry on with; save, drop: it is over, and its film is kept or not
    if (going) return; going = true;
    try {
      const id = which(), m = mark(), film = page.P().id, over = (v) => page.keepView(film, { tutorial: Object.assign({}, m, { over: v }) }, true);
      if (how !== "later") over(true);
      await page.saveNow();   // it is settled here: never asked about again on the way out
      if (!await goBack(m.back, film)) { over(false); return; }
      if (how !== "later") setTut(id, how === "never" ? { film: null } : { film: null, done: Date.now() });
      if (how === "drop" || how === "never") await page.deleteFilm(film).catch((e) => page.say("Couldn't delete the tutorial's film: " + e.message, true));
      if (how === "later") page.say(`${TUTS[id].title} is in Tutorials, where you left it.`);
    } finally { going = false; }
  }
  const stopNow = () => leave(TUTS[which()].launch ? "drop" : mark().read.includes("hello") ? "later" : "never");
  function ending() {   // is the film they made kept: asked at the end of every tutorial
    if ($("#tutend")) return;
    const end = el("div", { id: "tutend", class: "tutwin" }), go = (how) => () => { end.remove(); leave(how); }, keep_ = el("button", { class: "go", text: "Save it", onclick: go("save") });
    end.append(el("div", { class: "dlg" }, el("div", { class: "dhead" }, el("h2", { text: "Save the film you made?" }), el("button", { class: "x", text: "✕", title: "Stay here", onclick: () => end.remove() })),
      el("p", { text: "It would be in Films, to open whenever you like. Either way, you go back to what you had open before." }), el("div", { class: "dfoot" }, el("span", { class: "grow" }), el("button", { text: "Don't save it", onclick: go("drop") }), keep_)));
    document.body.append(end); keep_.focus();
  }

  // the film a tutorial starts on, with its pictures in Comfy as if they had been picked from the computer
  async function pictures(T) {   // -> its pictures, put into Comfy; null: said why not
    const F = T.film, pics = {};
    page.say("Getting the film ready…");
    try {
      for (const c of F.cards) if (c.pic) {
        const r = await fetch(picURL(c.pic)); if (!r.ok) throw new Error(`its picture of ${c.name} isn't there`); pics[c.pic] = await page.upload(new File([await r.blob()], c.pic + ".jpg", { type: "image/jpeg" }));
      } else if (c.vid) {
        const r = await fetch(`/h3royale/page/tutorial_${c.vid}.mp4`); if (!r.ok) throw new Error(`its video ${c.name} isn't there`); pics[c.vid] = await page.upload(new File([await r.blob()], c.vid + ".mp4", { type: "video/mp4" }));
      }
      for (const c of F.cards) for (const snd of [c.snd, c.vox].filter(Boolean)) {
        const r = await fetch(`/h3royale/page/tutorial_${snd}`); if (!r.ok) throw new Error(`its sound ${c.name} isn't there`); pics[snd] = await page.upload(new File([await r.blob()], snd, { type: snd.endsWith(".mp3") ? "audio/mpeg" : "audio/wav" }));
      }
    } catch (e) { page.say("The tutorial's film couldn't be made ready: " + e.message, true); return null; }
    page.say("");
    return pics;
  }
  function give(T, begin, pics, named) {   // named: the same ids every time, for one that is given again at each step
    const P = page.P(), F = T.film, id = (x) => (named ? "t_" + x : page.uid());
    page.given(() => {
      P.about = F.about || ""; P.settings.keystone = !!F.keystone; P.language = "English"; P.settings.aspect_ratio = F.shape || "16:9 (Widescreen)";   // the shape of its picture
      if (F.volume) P.settings.volume = F.volume;
      if (F.lanes) P.tl = { lanes: F.lanes.map((k) => ({ id: k, home: k, name: { sound: "Sound files", person: "Characters", place: "Places", soundscape: "Soundscapes", look: "Looks" }[k] })) };   // which rows come first under the shots
      P.cards = F.cards.map(({ pic, vid, snd, vox, bar, bars, under, lines, ...c }) => ({ id: id(c.name), is: "", keep: "", of: null, voice: vox ? pics[vox] : null, voiceNote: "", pics: pic ? [pics[pic]] : [], ...(vid || snd ? { file: pics[vid || snd], t0: 0, t1: 0 } : {}),
        ...(snd ? { hasAudio: true, start: { use: "copy" } } : {}), ...(lines ? { speech: { file: pics[snd], language: "English", lines: JSON.parse(JSON.stringify(lines)) } } : {}), ...c }));
      for (const c of P.cards) if (c.of) c.of = P.cards.find((x) => x.name === c.of).id;
      const who = (n) => P.cards.find((x) => x.name === n).id;
      P.shots = F.shots.map(({ join, said, take, ...s }, k) => { const n = page.newShot(); Object.assign(n, s, { frames: s.len }); if (join) Object.assign(n.join, join); if (named) { n.id = id("s" + k); n.join.id = id("j" + k); }
        if (said) n.said = Object.fromEntries(Object.entries(said).map(([q, w]) => [q, typeof w === "string" ? { who: who(w) } : { ...w }])); return n; });
      const all = ["s0", "s" + (P.shots.length - 1)], ref = (r) => (r[0] === "j" ? "j:" + P.shots[+r[1]].join.id : "s:" + P.shots[+r[1]].id);
      // bars: a card with more than one of them; under: the one it has
      P.uses = P.cards.flatMap((c, k) => (F.cards[k].bars || [F.cards[k].under || all]).map(([a, z], n) => ({ id: id(c.name + (n || "")), card: c.id, a: ref(a), b: ref(z), ...(F.about && F.about.toLowerCase().includes(c.name) && c.kind !== "soundscape" ? { film: true } : {}),   // named in what the film is
        ...(F.cards[k].bar ? { ...F.cards[k].bar, who: (F.cards[k].bar.who || []).map(who), ...(c.kind === "sound" ? { music: false } : {}) } : {}) })));
      begin(P);
    });
  }

  // the shot a person adds where the film has one coming: as long as the owner's and on its seed, so what they paste into it is the take he had (the bridge after it too, but for its length)
  function nextShot(sh) { const T = TUTS[which()], k = page.P().shots.length, s = k >= T.own && T.film.shots[k]; if (s) { Object.assign(sh, { len: s.len, frames: s.len, seed: s.seed }); if (s.join) sh.join.seed = s.join.seed; } }

  // ---- where they are: the line, what it points at (functions, as everything on the page is drawn again and again), and how it is shown
  // The line is said beside what it is about (Location change is the standard, the owner, 12-27): next to the panel, window or list that is in, or over it
  // on the timeline. The bar at the top is only there from Render on (bar), when there is nothing to do but wait; until then its room is the page's
  //   act: to press, type in or drag, and the only thing that ever flashes; also: another that does as well; goal: where to; by: what the line is beside, where that isn't act
  //   look: something to read about, with nothing to do to it: it keeps still, and Got it is under the line; rows: under the line; then: what to do, said last
  //   wide: a wider note, for one with more to explain
  //   dim: the rest of the page is dark. Never after a step that did something to the page: what they did has to be seen to happen (the owner, 12-27)
  //   in: the panels it needs; eg: a prompt to copy, on a line of its own; copy: with a button that copies it (the owner, 12-27: wherever a prompt goes in, but where typing one is what is taught), and only its first lines, as it is read in the box it goes into;
  //   seen: kept as read as soon as it is shown; fill: what the tutorial puts in a window as it opens; letGo: the cursor is out of the box, so Ctrl+Z is the page's; live: what is said while something runs; offer: the picture they can save; next: a line that is read, or words typed
  const nextOne = () => $("#tutfx .note .next");
  const card = (c) => () => $(`#bin .card[data-id="${c.id}"]`) || $("#bin .binhead.shut") || $("#bin input.find");
  const block = (sh) => () => $(`#track .blk[data-ref="s:${sh.id}"]`);
  const MADE = { person: ZARA, place: CIRCUS };
  const b = (text, kind) => ({ text, kind });   // a name in its card's colour, or something to find on the page
  const nameOf = (c) => b(c.kind === "person" ? cap(c.name) : c.name, c.kind);
  const typing = (at) => { const n = at(); return !!n && (n === document.activeElement || n.contains(document.activeElement)); };
  function here() {
    const P = page.P(), read = mark().read || [], sel = page.sel(), menu = $("#newmenu"), of = (kind) => P.cards.filter((c) => c.kind === kind && !c.of);
    const barsOn = (sh) => page.onAtRef("s:" + sh.id).uses.map((u) => ({ u, c: P.cards.find((c) => c.id === u.card) })).filter((x) => x.c);
    const on = (sh, kind) => barsOn(sh).find((x) => x.c.kind === kind), used = (c) => P.uses.some((u) => u.card === c.id);
    const best = (kind) => of(kind).find(used) || of(kind).find((c) => (c.pics || []).length) || of(kind)[0];
    const star = best("person"), place = best("place");

    if (which() === "how") return added(P, read, sel);
    if (which() === "take") return long(P, read, sel);
    if (which() === "motion") return motion(P, read, sel, star, place);
    if (which() === "move") return crossing(P, read, sel);
    if (which() === "look") return wardrobe(P, read, sel);
    if (which() === "swap") return swapping(P, read, sel);
    if (which() === "song") return singing(P, read, sel);
    if (TUTS[which()].watch) return watching(P, read);

    if (!read.includes("hello") && !P.cards.length && !P.shots.length) return { n: 1, id: "hello", hello: true, say: [] };
    if ($("#veil").classList.contains("open") && $("#dlg [data-kind]")) return { n: star ? 2 : 1, id: "ask", by: () => $("#dlg"), say: ["Press what it is. A person or an animal is ", b("a character"), "."] };   // a picture they dropped on the page
    // a card: + New, its kind, then in its window its name, its picture, what it is in a few words and for someone how they are referred to, and Add to film; one that is
    // made already without them, on its panel. -> what is still to do of it, or null
    const make = (n, kind, made, first) => {
      const d = page.making(), mine = d && d.kind === kind && !d.of ? d : null, c = mine || made, at = mine ? "#dlg .making " : "#insp ", where = mine ? [] : ["insp"];
      if (d && d.of) { const go = () => $("#dlg .making .go"); return { n, id: "variant", act: go, say: ["Press ", b(go() ? go().textContent : "Add variant"), " when this variant is how you want it."] }; }
      const plus = () => $("#bin .newbtn"), item = () => $(`#newmenu [data-kind="${kind}"]`), one = kind === "person";
      if (!c && menu) return { n, id: kind + "kind", act: item, by: () => menu, say: one ? ["These are all the kinds of card you can make. For a person or an animal, press ", b("Character"), "."] : ["This time, press ", b("Place"), "."] };
      if (!c) return { n, in: ["bin"], id: kind + "new", act: plus, show: () => click(plus), say: [...first, b("+ New"), "."] };
      const name = () => $(at + "input[data-k=name]"), its = !!mine || (sel.type === "card" && sel.ids[0] === c.id), unnamed = /^(?:person|place)?\d*$/.test(c.name), unseen = !(c.pics || []).length && !(c.clips || []).length && !c.drawIt && !used(c) && (one || !(c.is || "").trim() || typing(() => $(at + "textarea[data-k=is]")));
      const described = () => $(at + "textarea[data-k=is]"), blank = !(c.is || "").trim(), untold = !c.narrator && (blank || (its && typing(described)));
      const unsaid = one && !c.pron && !c.narrator && !read.includes("pron");   // "she" until they say: always asked, or "She stops talking." is written about a man
      if (!unnamed && !unseen && !untold && !unsaid && !(its && typing(name))) {
        if (!mine) return null;
        const add = () => $("#dlg .making .go");
        return { n, id: kind + "add", act: add, show: () => click(add), say: ["That's all ", nameOf(c), " needs. Press ", b("Add to film"), "."] };
      }
      if (!its) return { n, in: ["bin"], id: kind + "open", act: card(c), show: () => click(card(c)), say: ["Click ", nameOf(c), "'s card to open it."] };
      if (unnamed || typing(name)) return { n, in: where, id: kind + "name" + unnamed, by: name, act: () => (unnamed || Date.now() - lastKey < 1200 ? name() : nextOne()), next: unnamed ? null : "blur", show: unnamed ? () => type(name, MADE[kind].name) : null,
        say: one ? ["Give them a name, in one word. Typing that name in a shot's prompt is what adds them to the shot."] : ["Give it a name, in one word."] };
      if (unseen) {
        const box = () => $(at + ".add.wide") || $(at + ".pics .add"), ours = MADE[kind];
        return { n, in: where, id: kind + "pic" + (saved === ours.name), act: box, show: () => click(box), offer: saved === ours.name ? null : ours,
          say: saved === ours.name ? [`It's in your downloads as ${ours.name}.jpg. Press `, b("+ Pictures"), " and pick it."] : one ? ["Press ", b("+ Pictures of them"), " and pick a photo or a drawing from your computer, so they look the same in every shot."] : ["Give it a picture the same way: press ", b("+ Pictures of the place"), "."] };
      }
      if (untold) return { n, in: where, id: kind + "is" + blank, by: described, eg: LIKE[kind], act: () => (blank || Date.now() - lastKey < 1200 ? described() : nextOne()), next: blank ? null : "blur", show: blank ? () => type(described, LIKE[kind]) : null,
        say: one ? ["Under ", b("Who this is"), ", say what they are and what stands out about them, in a short phrase that starts with \"a\" or \"an\". Like this:"] : ["Describe the place the same way, under ", b("What this place is"), ". Like this:"] };
      const row = () => { const p = $(at + "select[data-k=pron]"); return p && p.closest(".pr"); };
      return { n, in: where, id: "pron", act: row, next: "pron", show: () => click(() => $(at + "select[data-k=pron]")), say: ["Set ", b("Referred to as"), " to she, he or they. If it's wrong, their dialogue can come out strange."] };
    };
    const tour = !menu && !page.making() && around_(read, sel); if (tour) return tour;   // something they went ahead and made comes first, and the look around waits
    const a = make(2, "person", star, P.cards.length ? ["Now you need someone to be in it. Press "] : ["Last stop: your cards. A card is something you want in your film: a person, a place, a thing. To make your first one, press "]);
    if (a) return a;
    const z = make(3, "place", place, ["Places get a card too, so your shots can be set there. Press "]);
    if (z) return z;

    if (!P.shots.length) { const at = () => $("#add"); return { n: 4, in: ["tl"], id: "shot", say: ["To add your first shot, press the ", b("+ shot"), " button to start your storyboard."], act: at, show: () => click(at) }; }

    const chosen = sel.type === "shot" && P.shots.find((s) => "s:" + s.id === sel.ids[0]), sh = P.shots.find((s) => on(s, "person")) || chosen || P.shots[0];
    const who = on(sh, "person"), where = on(sh, "place"), she = who ? who.c : star, typed = !!(sh.text || "").trim();
    const speaks = page.quotes(sh, page.onAtRef("s:" + sh.id)).some((q) => q.speech), quiet = Date.now() - lastKey > 2500;   // speaks: something in it the page takes as said aloud
    const eg = FIRST(cap(she.name));
    const words = () => $("#insp .fld.words"), box = () => $("#insp .words textarea"), bar = (x) => () => $(`#lanes .bar[data-use="${x.u.id}"]`);
    if (!read.includes("words") || !speaks) {
      if (chosen !== sh) return { n: 5, in: ["tl"], id: "open:" + sh.id, say: ["Click the shot to open it."], act: block(sh), show: () => click(block(sh)) };
      return { n: 5, in: ["insp", "tl"], id: "words" + speaks, by: words, eg, say: [typed && !speaks && quiet ? "Now give them something to say, in quotes after \"says\". Try this:" : "This is the shot's prompt. Write what happens in it, and put anything they say in quotes. Try this:"],
        act: speaks && Date.now() - lastKey > 1200 ? nextOne : words, next: speaks ? "words" : null, show: speaks || (typed && !quiet) ? null : () => type(box, eg) };
    }
    if (!who) return { n: 5, in: ["bin", "tl"], id: "who", eg, act: words, also: card(star), goal: block(sh), show: () => pull(card(star), block(sh)),
      say: [nameOf(star), " isn't in this shot yet. Most cards are automatically added to shots when their name is typed in the prompt. All cards can be added by dragging them onto the shot."] };
    if (!read.includes("card")) return { n: 5, in: ["tl"], id: "card", look: bar(who), next: "card",
      say: [...(new RegExp(`\\b${who.c.name}\\b`, "i").test(sh.text) ? ["You typed ", nameOf(who.c), " in the prompt, so ", nameOf(who.c), "'s card was added to the shot."] : [nameOf(who.c), "'s card is on the shot."]), " The bars under a shot show you what's in it."] };
    if (!where) return { n: 6, in: ["bin", "tl"], id: "where", act: card(place), goal: block(sh), show: () => pull(card(place), block(sh)),
      say: ["Now add ", nameOf(place), ". Dragging a card onto the shot does the same thing as typing its name. We just aren't using the place in the prompt yet, so drag this one."] };
    if (!read.includes("place")) return { n: 6, in: ["tl"], id: "place", look: bar(where), next: "place", say: [b(cap(where.c.name), "place"), " has a bar now too, so that's where the shot is set."] };

    const all = () => $("#bAll"), state = page.stateOf("s:" + sh.id), bad = tried && $("#status").classList.contains("bad");
    if (page.busy()) return { n: 7, id: "busy", bar: true, say: ["Your shot is rendering."], live: () => $("#status").textContent };
    if (state !== "ok") return { n: 7, id: "render" + bad, bar: true, act: all, show: () => click(all), live: bad ? () => $("#status").textContent : null,
      say: bad ? ["That didn't render. Here is what was said about it. Press ", b("Render"), " to try again."] : ["Your shot has everything it needs. Press ", b("Render"), " to make it."] };
    if (!played) return { n: 7, id: "end", bar: true, last: true, act: () => $("#view .cap .pp:not(.pp0):not(.loopbtn)"), say: ["That's your first shot! Press play to watch it."] };
    return { n: 7, id: "seen", bar: true, done: true, say: ["If the background isn't quite what you expected, that's because we barely prompted for it here. We'll cover places in detail in another tutorial."] };
  }
  // the look around the page before the first card (the owner, 12-27), in his order: a stop at a time, only to be read. One that opens a window has its words beside that while it is open, where there is room
  function around_(read, sel) {
    const at = (q) => () => $(q), win = () => ($("#veil").classList.contains("open") ? $("#dlg") : null), beside_ = () => { const w = win(); return w && w.getBoundingClientRect().left > 480 ? w : null; };   // no room beside it: the line is back once it is closed
    const stop_ = (key, look, say, more) => (read.includes(key) ? null : { n: 1, id: key, look, by: beside_, next: key, after: () => { if (win()) page.closeDialog(); }, say, ...more });
    if (!read.includes("at:film") && sel.type) return { n: 1, in: ["insp"], id: "at:tofilm", act: at("#toFilm"), say: ["Press ", b("Whole film"), " to see what your shots share."] };
    return stop_("at:film", at("#inspp"), ["First, a quick look around. This is ", b("Whole film"), ", for everything your shots share, like the shape of the picture, its size and the model that makes it."], { in: ["insp"] })
      || stop_("at:films", at("#bProjects"), ["Every film you make is in ", b("Films"), ". That's where you go to open one, or to start a new one."])
      || stop_("at:make", () => around($("#bAll"), $("#aResults")), ["These are for when you have shots to make:"], { rows: [["Render", "Makes every shot that's new or that you've changed, each as its own clip. This isn't your movie yet."], ["Upscale", "Once you're happy with every shot, makes them bigger and sharper."],
        ["Print Film", "Joins your clips into one video file, with your color, fades and sound changes in it."], ["Results", "A direct link to the H3 Royale results page."]] })
      || stop_("at:tools", at("#tools"), [b("Basic"), " shows the controls every film needs, and ", b("Full"), " shows all of them. Stay in Basic until you want something it doesn't have."])
      || stop_("at:tuts", at("#bTuts"), ["We highly recommend the rest of the ", b("Tutorials"), ". Each one has you make something different, and they're the best way to find all the knobs and dials."])
      || stop_("at:set", at("#bSet"), ["Most of ", b("Settings"), " can wait. These are the ones you might want to change early on:"], { rows: [["Saving", [b("Autosave"), " saves your films as you work. Turn it off if you'd rather save them yourself."]],
        ["Privacy", ["Every render is saved with its prompts. Turn off ", b("Keep words in runs"), " to leave them out."]], ["Cache", ["Rendered pieces are kept so they don't have to render again. Set how much room they can take up, and which folder they go in."]]] });
  }
  // what is on a shot or a bridge, where it is, and a prompt copied from the line and pasted into it; words of their own do as well, once they put on
  // what the step is there for (needs), and someone speaks where it asks for that (talk). lit: a word of it lit up; then: said under it
  function ways(P, read, sel) {
    const at = (x) => (P.shots.includes(x) ? "s:" : "j:") + x.id, use = (x, c) => page.onAtRef(at(x)).uses.find((u) => u.card === c.id), spot = (x) => () => $(`#track .blk[data-ref="${at(x)}"]`), open = (x) => !!sel.ids && sel.ids.length === 1 && sel.ids[0] === at(x);
    const words = () => $("#insp .fld.words"), quiet = Date.now() - lastKey > 1200;
    const paste = (n, x, eg, key, needs, opens, say, { talk, lit, then } = {}) => {
      const t = (x.text || "").trim(), given_ = t === eg.trim(), lacks = needs.find((c) => !use(x, c)), mute = talk && !page.quotes(x, page.onAtRef(at(x))).some((q) => q.speech), own = !!t && !given_ && !lacks && !mute;
      if ((given_ && !lacks) || (own && read.includes(key))) return null;
      if (!open(x)) return { n, in: ["tl"], id: "open" + key, act: spot(x), show: () => click(spot(x)), say: opens };
      const at_ = lit ? eg.indexOf(lit) : -1, s = { n, in: ["insp", "tl"], text: eg, eg: at_ < 0 ? eg : [eg.slice(0, at_), { text: lit, lit: true }, eg.slice(at_ + lit.length)], copy: key, by: words, then };
      if (own) return { ...s, id: key + "own", act: quiet ? nextOne : words, next: key, say };
      if (t && quiet) return { ...s, id: key + "lacks" + (lacks ? lacks.id : ""), act: words, say: lacks ? [nameOf(lacks), " isn't in it yet. Type the name in the prompt, or paste this one:"] : ["Now give them something to say, in quotes after \"says\". Try this:"] };
      return copied === key ? { ...s, id: key + "paste", act: words, say: ["Now click in the box and press ", b("Ctrl+V"), " to paste it in."] } : { ...s, id: key + "copy", act: () => $("#tutfx .copy"), say: [...say, " Press ", b("Copy"), "."] };
    };
    return { use, spot, open, words, paste };
  }
  // One long take: shot, bridge, shot. The background is held by the place's exact framing, and the bridge is met where + shot
  // puts it. The cards are given, and the shots, the three prompts and the bridge's length are theirs to do
  const secs = (f) => (f / 24).toFixed(1);
  function long(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const F = TUTS.take.film.shots, [one, two] = P.shots, br = one && one.join, named = (n) => P.cards.find((c) => !c.of && c.name === n), who = named("zara"), place = named("beach"), plus = () => $("#add"), { spot, open, paste } = ways(P, read, sel);
    if (!who || !place) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    if (place.framing !== "frame" && !P.uses.some((u) => u.card === place.id && u.framing === "frame")) {
      const used = () => { const x = [...document.querySelectorAll("#insp select")].find((s) => s.querySelector("option[value=frame]")); return x && x.closest(".pr"); };
      if (sel.type !== "card" || sel.ids[0] !== place.id) return { n: 1, in: ["bin"], id: "openplace", act: card(place), show: () => click(card(place)), say: [nameOf(who), " and the ", nameOf(place), " already have their cards. Click ", nameOf(place), "'s card to open it."] };
      return { n: 1, in: ["insp"], id: "framing", act: used,
        say: ["Set ", b("Used as"), " to ", b("that exact framing"), ". That holds the background exactly as it's framed in your picture. Otherwise the picture is only a setting, each shot is seen from an angle of its own, and if the background shifts between them you risk a cut."] };
    }
    if (!one) return { n: 2, in: ["tl"], id: "shot", act: plus, show: () => click(plus), say: ["Now your first shot. Press ", b("+ shot"), "."] };
    const a = paste(2, one, F[0].text, "one", [who, place], ["Click shot 1 to open it."], ["This is where the take starts. Wherever they are when this shot ends is where the next part picks them up."], { talk: true });
    if (a) return a;
    if (!two) return { n: 3, in: ["tl"], id: "second", act: plus, show: () => click(plus), say: ["Press ", b("+ shot"), " again. The same cards come along, and a grey block appears between your two shots. We'll do that one last."] };
    const z = paste(3, two, F[1].text, "two", [who, place], ["Click shot 2 to open it."], ["Each shot is made on its own and knows nothing about the others, so always say where they are when it starts."],
      { talk: true, lit: "already", then: ["H3 sometimes likes to have people walk into frame, so this says she's ", b("already"), " standing there. It doesn't work 100% of the time, but nothing in H3 does."] });
    if (z) return z;
    if (br.kind !== "flow") {
      const back = () => (open(br) ? [...document.querySelectorAll("#insp .jseg button")].find((x) => x.textContent === "Bridge") : spot(br)());
      return { n: 4, in: ["insp", "tl"], id: "uncut" + open(br), act: back, show: () => click(back), say: open(br) ? ["This is a cut now. Press ", b("Bridge"), "."] : ["There's a cut between your shots now. Click it."] };
    }
    if (!read.includes("bridge")) return !open(br) ? { n: 4, in: ["insp", "tl"], id: "openbridge", act: spot(br), show: () => click(spot(br)), say: ["The grey block between your shots is a ", b("bridge"), ". Click it."] }
      : { n: 4, in: ["insp", "tl"], id: "bridge", look: spot(br), next: "bridge",
        say: ["A bridge is a piece of film of its own, made after both shots. The end of shot 1 and the start of shot 2 are forced into its two ends, so all that's left to draw is the movement from one to the other. It fills itself in."] };
    const x = paste(4, br, F[0].join.text, "across", [who, place], ["Click the bridge to open it."], ["Say what happens on the way from the end of shot 1 to the start of shot 2."], { talk: true });
    if (x) return x;
    const all = one.len + br.len + two.len, edge = () => { const n = spot(br)(); return n && n.querySelector(".edge"); };
    if (all <= 362) return { n: 4, in: ["tl"], id: "longer", act: edge, by: spot(br), show: () => stretch(edge, spot(br), (131 - br.len) / 24 * (P.zoom || 40)), live: () => `The take is ${secs(page.P().shots.slice(0, 2).reduce((f, s, k) => f + s.len + (k ? 0 : s.join.len), 0))} seconds so far.`,
      say: ["A bridge needs time for what happens in it, or it gets rushed. Drag its right edge out to about 5.5 seconds. That also takes you past 15 seconds, the longest a single shot can be."] };
    const refs = ["s:" + one.id, "j:" + br.id, "s:" + two.id], go_ = () => $("#bAll"), bad = tried && $("#status").classList.contains("bad");
    if (page.busy()) return { n: 5, id: "busy", bar: true, say: ["Your take is rendering: both shots first, then the bridge between them."], live: () => $("#status").textContent };
    if (refs.some((r) => page.stateOf(r) !== "ok")) return { n: 5, id: "render" + bad, bar: true, act: go_, show: () => click(go_), live: bad ? () => $("#status").textContent : null,
      say: bad ? ["That didn't render. Here is what was said about it. Press ", b("Render"), " to try again."] : ["That's everything. Press ", b("Render"), " to make it. Both shots are made first, then the bridge from the finished ends of them."] };
    if (!played) return { n: 5, id: "end", bar: true, last: true, act: () => $("#view .cap .pp:not(.pp0):not(.loopbtn)"), say: [`That's one take, ${secs(all)} seconds long, with no cut in it. Press play to watch it.`] };
    return { n: 5, id: "seen", bar: true, done: true, say: ["If a bridge ever cuts or jumps, compare the two shots beside it. The more they differ, the more the bridge's prompt has to say about how to get from one to the other. And watch out for camera movement, because a bridge tends to carry on whatever its shots were doing."] };
  }
  // What the page adds to a shot's words: seen, one line of it taken out or changed, and where to put it back. All on the page's own controls, where they
  // are in any film. The line is the one after what someone says: plain words, and easy to want gone
  function added(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const sh = P.shots[0], at = "s:" + (sh || {}).id, sent = b("What it is sent"), whole = b("Whole film"), WAS = "She stops talking.";
    if (!sh) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    const line = () => $('#sentpre [data-pid="say:stop"]'), theirs = (o) => Object.entries(o || {}).find(([k, v]) => k !== "say:stop" || v !== WAS), own = theirs(sh.parts), it = own || theirs(P.parts);
    const pressed = (q, t) => () => [...document.querySelectorAll(q + " button")].find((x) => x.textContent === t), button = pressed("#insp", "What it is sent"), film = () => $("#toFilm");
    if (it && read.includes("gone")) {
      if (!own && sel.type) return { n: 5, in: ["insp"], id: "tofilm", act: film, show: () => click(film), say: ["You changed it in every shot, so it's kept in ", whole, ". Press it."] };
      return { n: 5, in: ["insp"], id: "back", look: () => [...document.querySelectorAll("#insp .setrow, #insp .fs-line")].find((x) => /Put back/.test(x.textContent)), next: "back", after: () => { H3P.keep("sb.how", true, true); leave("drop"); },
        say: [b("Put back"), " undoes it."], then: ["To write everything a shot is sent yourself, switch to ", b("Full"), " and press ", b("Send it as written"), " under ", sent, "."] };
    }
    if (!sel.ids || sel.ids.length !== 1 || sel.ids[0] !== at) return { n: 1, in: ["tl"], id: "open", act: block(sh), show: () => click(block(sh)), say: ["This is a shot. Click it to open it."] };
    if (!lay.sentView) return { n: 2, in: ["insp"], id: "sent", act: button, show: () => click(button), say: ["This box is where you write. Press ", sent, " to see everything H3 gets."] };
    if (it && (!$("#sentpre *") || (line() && line().textContent === WAS))) return { n: 4, in: ["insp"], id: "going", quiet: true, say: [] };   // said once it is seen to go
    if (it) return { n: 4, in: ["insp"], id: "gone" + !!it[1], look: it[1] ? line : () => $('#sentpre [data-pid="words"]'), next: "gone", say: [it[1] ? "That's what H3 gets now." : "It's gone, and H3 won't get it."] };
    const ta = () => $("#dlg .partta");
    if ($("#veil").classList.contains("open") && ta()) return ta().value.trim() === WAS ? { n: 4, id: "change", act: ta, say: ["Delete this to leave it out, or write what you want there."] }
      : { n: 4, id: "put", act: pressed("#dlg", "On this shot"), also: pressed("#dlg", "In the whole film"), say: ["Now pick where: only ", b("On this shot"), ", or ", b("In the whole film"), "."] };
    return { n: 3, in: ["insp"], id: "line", act: line, show: () => click(line), say: ["Everything in ", b("orange"), " was added for you. This line is there so she doesn't babble once she's done talking. Say you don't want it. Click it."] };
  }
  // the first time, nothing but what it points at can be pressed: it can't be closed, or wandered away from
  const must = () => on() && !!TUTS[which()].launch && !H3P.pref["sb.how"];
  const meant = (n) => { if (!n || !n.closest || n.closest("#tutfx, #tuthello, #dlg, #veil2")) return true; const q = step && !step.hello ? [step.act, step.also].map((f) => f && f()) : []; return q.some((a) => a && a.contains(n)); };
  for (const t of ["pointerdown", "mousedown", "click", "dblclick", "contextmenu", "dragstart", "dragover", "drop", "beforeinput", "keydown"])
    window.addEventListener(t, (e) => { if (!must() || meant(e.target)) return; e.stopImmediatePropagation(); if (t !== "keydown") e.preventDefault(); }, true);
  // Continuous motion: one prompt repeated with small changes, the place held in one framing, and a keystone under all of it. The
  // film is given; the keystone, the framing, and the prompt pasted twice and changed once are theirs to do
  function motion(P, read, sel, star, place) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const [one, two, three] = P.shots, F = TUTS.motion.film.shots, br = one && one.join, key = b("Keystone");
    if (!star || !place || !three || br.kind !== "flow" || two.join.kind !== "flow") return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    const film = () => $("#toFilm"), words = () => $("#insp .fld.words"), box = () => $("#insp .words textarea");
    const panel = (n) => ({ n, in: ["insp"], id: "tofilm" + n, act: film, show: () => click(film), say: ["Press ", b("Whole film"), " to see what every shot shares."] });
    if (!read.includes("film")) return sel.type ? panel(1) : { n: 1, in: ["insp"], id: "film", look: () => $("#insp .fld.about"), next: "film",
      say: ["This goes to every shot and every bridge. Put what never changes in here, once: who's in it, where they are and what they're doing."] };
    const tick_ = () => [...document.querySelectorAll("#insp label")].find((x) => /^Keystone/.test(x.textContent.trim()));
    if (!P.settings.keystone && !P.shots.slice(1).every(page.keyed)) return sel.type ? panel(2) : { n: 2, in: ["insp", "tl"], id: "keystone", act: tick_, show: () => click(tick_),
      say: ["Each shot is made on its own, so little things can come out different from one to the next, like how they're sitting or the size of the churn. Tick ", key, " and every shot starts from the same moment: the first frame of shot 1."] };
    if (!read.includes("keybar")) return { n: 2, in: ["tl"], id: "keybar", look: () => $("#lanes .bar.keystone"), next: "keybar",
      say: ["That bar is your ", key, ". It runs under every shot that starts like shot 1. The striped part is shot 1 itself."] };
    if (place.framing !== "frame" && !P.uses.some((u) => u.card === place.id && u.framing === "frame")) {
      const used = () => { const x = [...document.querySelectorAll("#insp select")].find((s) => s.querySelector("option[value=frame]")); return x && x.closest(".pr"); };
      if (sel.type !== "card" || sel.ids[0] !== place.id) return { n: 3, in: ["bin"], id: "openplace", act: card(place), show: () => click(card(place)), say: ["Now the place. Click ", nameOf(place), "'s card to open it."] };
      return { n: 3, in: ["insp"], id: "framing", act: used,
        say: [key, " already gives every shot the same view as shot 1. ", b("Used as"), " decides what that view is:"],
        rows: [["That exact framing", "The view in your picture."], ["Somewhere to stage shots in", "The place, but not the picture's camera angle. Say your picture shows a room from above, and you want a close-up at its desk."]],
        then: ["Set it to ", b("that exact framing"), "."] };
    }
    const theirs = [br, two].some((x) => (x.text || "").trim()), at = (x) => (x === br ? "j:" + br.id : "s:" + x.id), open = (x) => sel.ids && sel.ids.length === 1 && sel.ids[0] === at(x), spot = (x) => () => $(`#track .blk[data-ref="${at(x)}"]`);
    if (!read.includes("copy") && !theirs) return open(one) ? { n: 4, in: ["insp"], id: "copy", act: words, show: () => click(box), say: ["This is the prompt you're going to repeat. Click in it, press ", b("Ctrl+A"), " to select all of it, then ", b("Ctrl+C"), " to copy it."] }
      : { n: 4, in: ["tl"], id: "open1", act: spot(one), show: () => click(spot(one)), say: ["Shot 1 already has its prompt. Click the shot to open it."] };
    // the same prompt into both first, then one of them changed: theirs or the owner's, as long as someone speaks and it isn't word for word the same
    const has = (x) => !!(x.text || "").trim(), is = (x, y) => (x.text || "").trim() === (y.text || "").trim(), talks = (x) => page.quotes(x, page.onAtRef(at(x))).some((q) => q.speech), quiet = Date.now() - lastKey > 1200, next = nextOne;
    const paste = (x, name, there, opens, says) => {
      if (has(x) && (is(x, one) || there || read.includes(name) || read.includes("across"))) return null;
      if (!open(x)) return { n: 5, in: ["tl"], id: "open" + name, act: spot(x), show: () => click(spot(x)), say: opens };
      const own = has(x) && talks(x);   // words of their own do as well
      return { n: 5, in: ["insp", "tl"], id: name + own, by: words, act: own && quiet ? next : words, next: own ? name : null, show: has(x) ? null : () => type(box, one.text), say: says };
    };
    const p = paste(br, "paste1", has(two), ["Now click the bridge after it. A bridge is film too, so the action has to carry on through it."], ["Click in the box and press ", b("Ctrl+V"), " to paste the prompt."])
      || paste(two, "paste2", false, ["Shot 2 gets the same prompt. Click it."], ["Paste it in here too, with ", b("Ctrl+V"), "."]);
    if (p) return p;
    const ok = talks(br) && !is(br, one);
    if (!ok || !read.includes("across")) return !open(br) ? { n: 6, in: ["tl"], id: "openedit", act: spot(br), show: () => click(spot(br)), say: ["Now they all say the same thing, so it's time for a small change. Click the bridge again."] }
      : { n: 6, in: ["insp", "tl"], id: "across" + ok, by: words, eg: changed(F[0].text, F[0].join.text), act: ok && quiet ? next : words, next: ok ? "across" : null, after: () => { if (is(two, one)) page.edit(() => { two.text = F[1].text; }); },
        say: !talks(br) && quiet ? ["Give them something to say, in quotes after \"says\". Try this:"] : ["Leave the rest alone and change only the parts that are lit up here:"] };
    if (!read.includes("rest")) return { n: 6, in: ["tl"], id: "rest", look: () => around(spot(two)(), spot(three)()), next: "rest", rows: TUTS.motion.film.done,
      say: ["I did the rest for you, including the other one you pasted. It's the same prompt every time, with one or two things changed:"] };
    return finish(P, 7, [b("Render")], { busy: "Your film is rendering. Shot 1 is made first, because the others start from it.", end: (s) => `That's ${s} seconds of churning butter. Press play to watch it.`,
      seen: ["To keep it going, press ", b("+ shot"), " and paste again. It works the same for dancing, driving or a whole music video. Leave ", b("Keystone"), " off when people should be somewhere else in each shot, because it holds them where shot 1 had them."] });
  }
  // Location change: out of one place and into another, with neither background held. The film is given up to its first shot. A shot that
  // starts clean, a cut and a bridge are theirs to do, and the two prompts are copied and pasted; the rest is to be read off what that made
  function crossing(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const F = TUTS.move.film.shots, [one, two] = P.shots, br = one && one.join, named = (n) => P.cards.find((c) => !c.of && c.name === n), who = named("zara"), from = named("office"), to = named("magicforest");
    const { use, spot, open, words, paste } = ways(P, read, sel);
    if (!one || !who || !from || !to || !use(one, from)) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    if (!read.includes("start")) return { n: 1, in: ["tl"], id: "start", look: spot(one), next: "start", say: ["Shot 1 starts Zara off in the ", nameOf(from), ". We're going to get her into ", nameOf(to), "."] };
    if (!two) return { n: 2, in: ["tl"], id: "empty", act: () => $("#addbare"),
      say: ["She's going somewhere new. ", b("+ shot"), " would bring the ", nameOf(from), " along, so press ", b("+ empty"), ", which starts with no cards."] };
    if (use(two, from) && !new RegExp(`\\b${from.name}\\b`, "i").test(two.text || "")) return { n: 2, id: "came", letGo: true, by: spot(two), say: ["The ", nameOf(from), " came along, so this shot would be in two places at once. Press ", b("Ctrl+Z"), " until the shot is gone, then press ", b("+ empty"), "."] };
    const p = paste(3, two, F[1].text, "there", [who, to], ["Click shot 2 to open it."], ["This is shot 2's prompt. Naming ", nameOf(to), " in it is what sets the shot there."]);
    if (p) return p;
    // a cut, and back to a bridge: each is pressed in the panel and happens on the timeline, so what is said about it is said there, with nothing dimmed
    const pick = (t) => () => [...document.querySelectorAll("#insp .jseg button")].find((x) => x.textContent === t);
    if (br.kind === "cut") return !read.includes("cut") ? { n: 4, in: ["tl"], id: "cut", seen: "wascut", look: spot(br), next: "cut", say: ["That's a ", b("cut"), ". Shot 2 starts the moment shot 1 ends, and often that's all you need."] }
      : open(br) ? { n: 4, in: ["insp", "tl"], id: "uncut", act: pick("Bridge"), say: ["This time we want to see her get there. Press ", b("Bridge"), " and watch the timeline."] }
      : { n: 4, in: ["tl"], id: "opencut", act: spot(br), show: () => click(spot(br)), say: ["There's a cut between your shots now. Click it."] };
    if (!read.includes("wascut")) return open(br) ? { n: 4, in: ["insp", "tl"], id: "bridge", act: pick("Cut"), say: ["The grey block is a ", b("bridge"), ", a piece of film that gets from one shot into the next. The other way to get there is a cut. Press ", b("Cut"), " and watch the timeline."] }
      : { n: 4, in: ["tl"], id: "openjoin", act: spot(br), show: () => click(spot(br)), say: ["Now for how she gets there. Click the grey block between your shots."] };
    const as = (x, k) => (x.text || "").trim() === k.trim();   // the owner's words, or theirs
    if (!read.includes("ends")) return { n: 4, in: ["tl"], id: "ends", look: spot(br), next: "ends",
      say: ["The bridge's first frame is the last frame of shot 1, and its last frame is forced to be the first frame of shot 2. So start shot 2 wherever you want the bridge to get pulled to.", ...(as(two, F[1].text) ? [" Ours starts in ", nameOf(to), ", in front of a closed door."] : [])] };
    const q = paste(5, br, F[0].join.text, "across", [who, from, to], ["Click the bridge to open it."], ["This is the bridge's prompt. It names both places, because it has to get her from one to the other."]);
    if (q) return q;
    const bar = (c) => $(`#lanes .bar[data-use="${use(br, c).id}"]`);
    if (!read.includes("overlap")) return { n: 6, in: ["tl"], id: "overlap", look: () => around(bar(from), bar(to)), dim: true, next: "overlap",
      say: ["Look at how the two places overlap. The bridge has both of them while she crosses, and each shot has only its own."] };
    if (!read.includes("way")) return !open(br) ? { n: 7, in: ["tl"], id: "openway", act: spot(br), show: () => click(spot(br)), say: ["Click the bridge again, to see how its prompt gets her there."] }
      : { n: 7, in: ["insp"], id: "way", look: words, dim: true, next: "way", say: ["The prompt has to get her from the ", nameOf(from), " to ", nameOf(to), " in a way that makes sense, with enough time to do it. Otherwise you risk a cut."],
        rows: as(br, F[0].join.text) ? [["How she moves", "She opens the door, steps through, turns around and closes it."], ["How the camera moves", "It follows behind her, then swings around as she turns."], ["Where it ends", "The door's closed, so the office is out of sight by the time shot 2 starts."]]
          : [["How she moves", "All the way from where shot 1 ends."], ["How the camera moves", "What it follows, and where it turns."], ["Where it ends", "Clear of the office by the time shot 2 starts."]] };
    return finish(P, 8, [b("Render")], { busy: "Your film is rendering: both shots first, then the bridge between them.", end: (s) => `That's ${s} seconds, from the office to the forest. Press play to watch it.`,
      seen: ["To stay in the forest, press ", b("+ shot"), " and it comes along."] });
  }
  // Wardrobe change: a variant of the person, on the shot after the change, and both of their looks on the bridge it happens in. The film is given
  // with its prompts; the variant, which look shot 2 has and the bar over the bridge are theirs to do
  function wardrobe(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const F = TUTS.look.film, NEW = F.cards.find((c) => c.of), [one, two] = P.shots, br = one && one.join, who = P.cards.find((c) => c.kind === "person" && !c.of && c.name === "zara"), look = who && P.cards.find((c) => c.of === who.id), { use, spot, open, words } = ways(P, read, sel);
    if (!two || !who || br.kind !== "flow" || !use(one, who)) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    if (!read.includes("start")) return { n: 1, in: ["tl"], id: "start", look: spot(one), next: "start", say: ["Shot 1 has ", nameOf(who), " in clean armor. By shot 2 a dragon has set fire to her, so she needs a second look."] };
    // the variant, in its window: a name, what it looks like, and its picture there already
    if (!look) {
      const d = page.making(), mine = d && d.of === who.id ? d : null, at = "#dlg .making ", name = () => $(at + "input[data-k=name]"), said = () => $(at + "textarea[data-k=is]"), quiet = Date.now() - lastKey > 1200;
      if (!mine) return sel.type === "card" && sel.ids[0] === who.id ? { n: 2, in: ["insp"], id: "variant", act: () => [...document.querySelectorAll("#insp button")].find((x) => x.textContent === "+ Variant"), say: ["A ", b("variant"), " is the same character with a different look, for the shots you choose. Press ", b("+ Variant"), "."] }
        : { n: 2, in: ["bin"], id: "openwho", act: card(who), show: () => click(card(who)), say: ["Click ", nameOf(who), "'s card to open it."] };
      if (!mine.name || typing(name)) return { n: 2, id: "lookname" + !mine.name, by: name, act: () => (mine.name && quiet ? nextOne() : name()), next: mine.name ? "blur" : null, show: mine.name ? null : () => type(name, NEW.name),
        fill: () => { const p = (mark().pics || {})[NEW.pic]; if (p && !(mine.pics || []).length) page.edit(() => { mine.pics = [p]; }); }, say: ["The picture of her new look is already in here. Give it a name in one word, like ", b(NEW.name), "."] };
      const is = (mine.is || "").trim();
      if (!is || (is !== NEW.is && typing(said))) return { n: 2, id: "lookis" + (is ? "own" : copied === "look" ? "paste" : "copy"), by: said, eg: NEW.is, copy: "look", act: () => (is && quiet ? nextOne() : is || copied === "look" ? said() : $("#tutfx .copy")), next: is ? "blur" : null,
        say: !is && copied === "look" ? ["Now click in the box and press ", b("Ctrl+V"), " to paste it in."] : ["Under ", b("Who this is"), ", describe her the way she looks now. Press ", b("Copy"), "."] };
      const add = () => $(at + ".go");
      return { n: 2, id: "lookadd", act: add, show: () => click(add), say: ["That's her second look. Press ", b("Add to film"), "."] };
    }
    if (use(two, look) && use(two, who)) return { n: 3, id: "twice", by: spot(two), say: ["Both of her looks are on shot 2, so there would be two of her in it. Press ", b("Ctrl+Z"), " to take that back."] };
    if (!use(two, look)) {
      if (!open(two)) return { n: 3, in: ["tl"], id: "opentwo", act: spot(two), show: () => click(spot(two)), say: ["Shot 2 still has her in clean armor. Click it."] };
      const chip = () => [...document.querySelectorAll("#insp .chips .chip")].find((x) => x.textContent.startsWith(who.name)), more = () => { const x = chip(); return x && x.querySelector(".more"); }, item = () => [...document.querySelectorAll("#newmenu .it")].find((x) => x.textContent.startsWith(`${who.name}.${look.name}`));
      return { n: 3, in: ["insp"], id: "swap", by: chip, act: () => item() || more(), say: ["Her name stays the same in the prompt. Press the arrow beside ", nameOf(who), " under the prompt, and pick ", b(`${who.name}.${look.name}`), "."] };
    }
    // both looks on the bridge, and the new one nowhere before it
    const bar = (x, c) => () => $(`#lanes .bar[data-use="${use(x, c).id}"]`), end = (x, c, k) => () => { const n = bar(x, c)(); return n && n.querySelector(".h." + k); };
    const pull_ = (id, x, c, k, say) => ({ n: 4, in: ["tl"], id, by: bar(x, c), act: end(x, c, k), goal: spot(br), show: () => stretch(end(x, c, k), bar(x, c), (k === "l" ? -1 : 1) * spot(br)().getBoundingClientRect().width), say });
    if (use(one, look)) return { ...pull_("toofar", one, look, "l", ["That's over shot 1 too. Pull it back to where the bridge starts."]), show: null };
    if (!use(br, look)) return pull_("over", two, look, "l", ["Shot 2 has her burnt now, but the bridge still only has her clean. It needs both, so it knows what she's changing into. Pull the left end of this bar over the bridge."]);
    if (!use(br, who)) return pull_("under", one, who, "r", ["The bridge needs her first look as well. Pull the right end of this bar over the bridge."]);
    if (!read.includes("way")) return !open(br) ? { n: 5, in: ["tl"], id: "openway", act: spot(br), show: () => click(spot(br)), say: ["Now the bridge has both of her looks. Click it to see its prompt."] }
      : { n: 5, in: ["insp"], id: "way", look: words, next: "way", say: ["The change happens in the bridge, so its prompt says what does it, and how she looks afterwards."],
        rows: (br.text || "").trim() === F.shots[0].join.text.trim() ? [["What does it", "A dragon breathes fire all over her."], ["How she looks afterwards", "Her armor and cloak are scorched and burnt, with smoke rising off of her. That's how shot 2 starts."]] : null };
    return finish(P, 6, [b("Render")], { busy: "Your film is rendering: both shots first, then the bridge between them.", end: (s) => `That's ${s} seconds, from clean armor to burnt. Press play to watch it.`,
      seen: ["Places and things can have variants too, like a room with the lights off."] });
  }
  // Character swap: a video put on a shot, someone in it replaced. The film is given with its person, her prompt and the video's card; the video on
  // the shot, what it is for, the film's shape and who is replaced are theirs to do
  function swapping(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const OF = TUTS.swap.film.cards[1].bar.of, [one] = P.shots, who = P.cards.find((c) => c.kind === "person" && c.name === "zara"), vid = P.cards.find((c) => c.kind === "video"), { use, spot } = ways(P, read, sel), quiet = Date.now() - lastKey > 1200;
    if (!one || !who || !vid || !use(one, who)) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    const u = use(one, vid), bar = () => $(`#lanes .bar[data-use="${u.id}"]`);
    if (!u) {
      const way = () => $('#dlg .way[data-use="swap"]'), put_ = () => $("#dlg .dfoot .go");
      if ($("#veil").classList.contains("open") && way()) return way().classList.contains("on") ? { n: 2, id: "for", act: put_, show: () => click(put_), say: ["This is where you say what a video is for. ", b("Put someone in it"), " is already picked, so press ", b("Put it on the shot"), "."] }
        : { n: 2, id: "forother", act: way, show: () => click(way), say: ["For this one, pick ", b("Put someone in it"), "."] };
      if (!read.includes("start")) return { n: 1, in: ["tl"], id: "start", look: spot(one), next: "start", say: ["Shot 1 has ", nameOf(who), " in it, and a prompt that says she tap dances. We're going to put her in a video of a man doing just that, in his place."] };
      return { n: 2, in: ["bin", "tl"], id: "drop", act: card(vid), goal: spot(one), show: () => pull(card(vid), spot(one)), say: ["The video has a card too. Drag ", b(vid.name), " onto the shot."] };
    }
    if (u.use !== "swap") return { n: 2, in: ["tl"], id: "otheruse", by: bar, say: ["The video is on the shot for something else. Press ", b("Ctrl+Z"), ", drag it on again and pick ", b("Put someone in it"), "."] };
    if (!read.includes("long")) return { n: 2, in: ["tl"], id: "long", look: () => around(spot(one)(), bar()), next: "long", say: ["The video has its own bar now, and the shot got longer to match it. All of the video is in there."],
      then: ["Your own videos can be as long as you want. One shot can only be 15 seconds, so for anything longer, pick ", b("Cover all of it"), " when you put it on, and choose how long the shots and bridges are. The page adds as many as it takes."] };
    const mine = sel.type === "use" && sel.ids[0] === u.id, opens = (n, id, say) => ({ n, in: ["tl"], id, act: bar, show: () => click(bar), say });
    // the film's shape: its button is only there while the two differ
    const shape = () => [...document.querySelectorAll("#insp .cutnote button")].find((x) => x.offsetParent && x.textContent.startsWith("Make the film"));
    if (!/^4:3/.test(P.settings.aspect_ratio || "") && !read.includes("who")) return !mine ? opens(3, "openshape", ["Click the video's bar to open it."])
      : { n: 3, in: ["insp"], id: "shape", act: shape, show: () => click(shape), say: ["The video is 4:3, but the film is 16:9. Whenever you put someone in a video, make the film the same shape as the video first, so all of it fits. Press ", b("Make the film 4:3"), "."] };
    const of = (u.of || "").trim(), box = () => $("#insp textarea[data-k=of]");
    if (!of || (of !== OF && !read.includes("who"))) return !mine ? opens(4, "openof", ["Click the video's bar to open it."])
      : { n: 4, in: ["insp"], id: "of" + (of ? "own" : copied === "of" ? "paste" : "copy"), by: box, eg: OF, copy: "of", act: () => (of && quiet ? nextOne() : of || copied === "of" ? box() : $("#tutfx .copy")), next: of ? "who" : null,
        say: !of && copied === "of" ? ["Now click in the box and press ", b("Ctrl+V"), " to paste it in."] : [nameOf(who), " is already picked to go in. Under ", b("Who they replace"), ", say whose place she takes, in words that fit only one person in the video. Press ", b("Copy"), "."] };
    const tick_ = () => [...document.querySelectorAll("#insp .tk")].find((x) => x.textContent === "Remake only around who they replace");
    if (!read.includes("mask")) return !mine ? opens(5, "openmask", ["Click the video's bar again, there's one more thing in there."])
      : { n: 5, in: ["insp"], id: "mask", letGo: true, look: tick_, next: "mask", say: ["Now that you've said who she replaces, this can be ticked. It goes by those same words."],
        rows: [["What it does", "Normally the whole picture is made again, so the background can change a little. With this ticked, only the area around that person is, and the rest stays as it was filmed."], ["What it costs", "A little more time. Before the render starts, they have to be found and traced in every frame of the video."]],
        then: ["Tick it when the background has to stay exactly the same. We'll leave it off here."] };
    const part_ = (k) => () => { const n = $(`#insp textarea[data-k=${k}]`); return n && (n.closest(".fld") || n); };
    if (!read.includes("keep")) {
      if (sel.type !== "card" || sel.ids[0] !== who.id) return { n: 6, in: ["bin"], id: "openwho", act: card(who), show: () => click(card(who)), say: ["What she looks like comes from her card. Click ", nameOf(who), "'s card to open it."] };
      if (!read.includes("is")) return { n: 6, in: ["insp"], id: "is", look: part_("is"), next: "is", say: [b("Who this is"), " has to say what she looks like: what she is, what she's wearing, anything that stands out. It matters even more in a swap, because it's what goes in place of the person in the video."] };
      return { n: 6, in: ["insp"], id: "keep", look: part_("keep"), next: "keep", say: [b("Keep"), " says what to copy from her picture. This is often enough. If something isn't being copied well, be more detailed and list it piece by piece."],
        rows: [["For example", "her face, makeup, clown nose, hair, shirt, pants, and bandanas"]] };
    }
    return finish(P, 7, [b("Render")], { busy: "Your film is rendering. The whole video is one shot, so give it a few minutes.", end: (s) => `That's ${s} seconds of Zara tap dancing. Press play to watch it.`,
      seen: ["What you hear is the video's own sound. To have new sound made for it, click the video's bar and untick ", b("Keep the video's own sound"), "."] });
  }
  // Automated music video: the person's own song through the page's wizard, its timing by ear and how it is split up first of all, as everything after goes by those; then one shot changed and that one rendered. Which shot that is
  // comes from their lyrics: the first after shot 1 that is sung in (shot 1 is what the others start from). A shot under a song is rendered with every shot before it
  function singing(P, read, sel) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const F = TUTS.song.film, named = (n) => P.cards.find((c) => !c.of && c.name === n), who = named("zara"), other = named("ricky"), place = named("rooftop"), { spot, open, words } = ways(P, read, sel), quiet = Date.now() - lastKey > 1200;
    if (!who || !other || !place) return { n: 1, id: "broken", by: () => $("#tl"), say: ["Something this tutorial needs was taken out of the film. Press ", b("Ctrl+Z"), " until it's back."] };
    const S = P.song || {}, song = P.cards.find((c) => c.kind === "sound" && c.file && c.id === S.card), use = song && P.uses.find((u) => u.card === song.id), lines = (S.lines || []).filter((l) => (l.text || "").trim()), every = ((S.auto || {}).every || "").trim();
    if (!(P.shots.length && use && lines.length)) {
      const at = $("#veil").classList.contains("open") ? [...document.querySelectorAll("#dlg .wizsteps button")].findIndex((x) => x.classList.contains("on")) : -1, add = () => $("#lanes .songadd"), go_ = () => $("#dlg .wiz .dfoot .go"), NAMES = ["The song", "Who is in it", "Where, and the look", "The shots"];
      if (at < 0) return { n: song ? 2 : 1, in: ["tl"], id: "start" + !!song, act: add, show: () => click(add), say: song ? ["There's still a bit to do in that window. Press ", b("Choose the song"), " to open it again."]
        : [nameOf(who), " is going to sing your song on ", nameOf(place), " while ", nameOf(other), " plays behind her. They all have their cards, so the only thing missing is the song. Press ", b("Choose the song"), "."] };
      const to = (n, k) => { const x = () => document.querySelectorAll("#dlg .wizsteps button")[k]; return { n, id: "to" + k, act: x, show: () => click(x), say: ["Go back to ", b(NAMES[k]), "."] }; };
      const next = (n, say) => ({ n, id: "next" + at, act: go_, show: () => click(go_), say: [...say, " Press ", b("Next"), "."] });
      const find = () => $("#dlg .lyfind"), look_ = () => find() && [...find().querySelectorAll("button")].find((x) => x.textContent === "Find lyrics");
      if (!song) return at ? to(2, 0) : { n: 2, id: "file", act: () => $("#dlg .wizbody .add"), say: ["Press here and pick a song from your computer, with the singing in it. That recording is what you'll hear in the finished film. H3 only makes the picture to go with it."] };
      if (!lines.length) {
        if (at) return to(2, 0);
        const w = find() && find().querySelector(".note.warn"), none = w && /^No timed/.test(w.textContent), blank = !(S.title || "").trim() || !(S.artist || "").trim();
        return none ? { n: 2, id: "none", act: look_, by: find, say: ["Nobody has timed that one, or it's spelled another way. Check the artist and title and press ", b("Find lyrics"), " again. If it still isn't there, press ", b("Replace"), " and use another song for now."],
            rows: [["For your own music", ["Press ", b("Paste lyrics"), " and paste an .lrc, which is lyrics with a time in front of every line."]]] }
          : { n: 2, id: "find" + blank, act: () => (blank && !quiet ? null : look_()), by: find, say: [blank ? "Type in who the song is by and what it's called. Then press " : "Check that the artist and title are right, then press ", b("Find lyrics"), ". It looks them up on lrclib.net, where people share lyrics with the time each line is sung."] };
      }
      const list = () => find() && find().querySelector("select");
      if (!read.includes("lyrics")) return at ? to(2, 0) : { n: 2, id: "lyrics", look: find, next: "lyrics", say: [`${lines.length} lines, and each one has the time it's sung. The rest is worked out from those times:`],
        rows: [["What she sings in a shot", "Each shot is sent only the lines sung during it."], ["Where a shot ends", "Just before a line starts, so nobody gets cut off halfway through one."]],
        then: list() && list().options.length > 1 ? ["There's more than one version of this song. The one closest in length to your file was picked, because a radio edit and an album version have their lines at different times."] : null };
      // on time first: whatever is off here is off in every shot
      const ear = () => $("#dlg .ear"), play_ = () => $("#dlg .earplay"), row = (t) => () => [...document.querySelectorAll("#dlg .wizbody .pr")].find((x) => x.textContent.startsWith(t)), split = page.split() || { clips: [], late: [] }, max = (S.auto || {}).max || 15;
      if (!read.includes("timing")) {
        if (at) return to(3, 0);
        if (!read.includes("heard") && !page.hearing()) return { n: 3, id: "listen", act: play_, show: () => click(play_), say: ["Next, check that the words are on time. Your shots get cut to them, so if they're off here, they're off everywhere. Press play, and each line should light up as it's sung."],
          then: S.version && S.version.moved ? [`They didn't quite match your file, so they've already been moved ${Math.abs(S.version.moved).toFixed(2)} seconds ${S.version.moved < 0 ? "earlier" : "later"}. Make sure that's right.`] : null };
        return { n: 3, id: "timing", seen: "heard", look: () => around(ear(), row("Timing")()), next: "timing", after: page.hush, say: ["If they light up on time, you're done here. If they don't, fix it while it plays:"],
          rows: [["Lit up too early", [b("▶"), " beside ", b("Timing"), " moves every line later."]], ["Lit up too late", [b("◀"), " moves every line earlier. Hold Shift for bigger steps, either way."]], ["Way off", "Try another version of the song in the list above, if there is one."]] };
      }
      // then how long the clips can be: from short ones, which don't fit, to long ones, which do
      if (!read.includes("length")) {
        if (at) return to(4, 0);
        const n = split.clips.length, late = split.late.length;
        if (!read.includes("short")) return { n: 4, id: "short", look: ear, next: "short", say: [`This is how your song gets split up if no shot or bridge can be longer than ${max} seconds. That's ${n} of them.`, late ? ` The red marks are the ${late === 1 ? "one that starts" : late + " that start"} in the middle of a line.` : ""] };
        if (!read.includes("long") && (max < 10 || held)) return { n: 4, id: "longer", act: row("Longest clip"), by: ear, say: ["Now drag ", b("Longest clip"), " to the right, and watch what happens to ", late ? "the red marks." : "them."] };
        return { n: 4, id: "length", seen: "long", look: row("Longest clip"), next: "length", say: ["The shorter your clips are, the harder it is to get everything to line up. The more leeway you give it, the easier it is to fit whole lines into every shot, and that generally gets the best results."],
          then: ["Set it to whatever you like. It's only a limit, so clips still end sooner wherever the lyrics call for it. 15 seconds is the most H3 can make in one go."] };
      }
      const tick_ = (c) => () => $(`#dlg .wrow[data-id="${c.id}"] .tk`), singers = (use || S).who || [];
      if (!singers.length) return at === 1 ? { n: 5, id: "sings", act: tick_(who), show: () => click(tick_(who)), say: ["Nobody's singing now. Tick ", b("sings"), " for ", nameOf(who), "."] } : at ? to(5, 1) : next(5, ["Now for who sings it."]);
      if (!read.includes("who")) return at === 1 ? { n: 5, id: "who", look: tick_(P.cards.find((c) => c.id === singers[0]) || who), next: "who", say: [b("sings"), " says whose mouth the lyrics come out of."],
          rows: [["While there's singing", "The shot is sent the words, and told that her lips match the recording."], ["While there isn't", "In an intro or a solo, the shot is told that nobody speaks. Otherwise H3 might have them mouth along to the music."]],
          then: ["For a duet, tick both. You can then choose who sings each line in ", b("Lyrics"), "."] } : at ? to(5, 1) : next(5, ["Now for who sings it."]);
      if (at < 2) return next(5, [at ? "Now for where they are." : "Now for who sings it."]);
      if (at === 2) return next(5, [nameOf(place), " is already set to ", b("that exact framing"), ", so the camera and the background stay put for the whole song."]);
      const box = () => $("#dlg .wizbody textarea");
      if (!read.includes("joins")) return { n: 6, id: "joins", look: row("Joined by"), next: "joins", say: ["Bridges carry each shot into the next, so the whole song plays as one take. With cuts, each shot just starts. We'll use bridges."] };
      const mine = every && every !== F.every, field = () => box() && box().closest(".fld");
      if (!every && !read.includes("true")) return { n: 6, id: "true", look: field, next: "true", say: ["What you write here goes in every shot and every bridge, however many your song needs. So it should be true from start to finish."],
        rows: [["Leave out the singing", `It's added for you wherever there are lyrics. If it's in here, ${cap(who.name)} is told to sing through the intro too.`], ["Say what his mouth does", `While she sings, nothing is said about ${cap(other.name)}'s mouth. If you don't mention it, he might sing along.`]] };
      if (!every || (mine && !read.includes("every"))) return { n: 6, id: "every" + (mine ? "own" : copied === "every" ? "paste" : "copy"), by: field, eg: F.every, copy: "every", act: () => (mine && quiet ? nextOne() : mine || copied === "every" ? box() : $("#tutfx .copy")), next: mine ? "every" : null,
        say: !mine && copied === "every" ? ["Now click in the box and press ", b("Ctrl+V"), " to paste it in."] : ["This one works for any song. She dances, he plays, and only his mouth is mentioned. Press ", b("Copy"), "."] };
      return { n: 6, id: "make", act: go_, show: () => click(go_), say: ["That's all it needs. This lays out the shots, and nothing gets rendered yet. Press ", b("Make the film"), "."] };
    }
    const [one] = P.shots, flows = P.shots.slice(0, -1).filter((s) => s.join.kind === "flow").length, block_ = (r) => () => $(`#track .blk[data-ref="${r}"]`), first = () => $("#lanes .songrow .ly"), auto_ = () => $(".lane.song .ln .hb");
    if (!read.includes("laid")) return { n: 7, in: ["tl"], id: "laid", look: () => around(spot(one)(), one.join.kind === "flow" && block_("j:" + one.join.id)(), first()), next: "laid",
      say: [`That's your whole song, in ${P.shots.length} shots${flows ? ` and ${flows} bridges` : ""}. They all have your prompt in them. Under them is the song, with each line where it's sung.`] };
    const n = Math.max(P.shots.length > 1 ? 1 : 0, P.shots.findIndex((s, i) => i > 0 && page.sung("s:" + s.id))), it = P.shots[n], t = (it.text || "").trim(), base = every || F.every, ours = base === F.every, isNew = !!t && t !== base;
    const sung = () => { const x = $("#insp .sungl"); return x && (x.closest(".part") || x); };
    if (!read.includes("kept")) {
      if (!isNew || (t !== F.change && !read.includes("change"))) {
        if (!open(it)) return { n: 7, in: ["tl"], id: "openit", act: spot(it), show: () => click(spot(it)), say: [`The same thing for a whole song gets old, so let's change what she does in one of the shots. Click shot ${n + 1}.`] };
        if (page.sung("s:" + it.id) && !read.includes("sung")) return { n: 7, in: ["insp"], id: "sung", look: sung, next: "sung", say: ["This is what gets sung during this shot. It's sent along with your prompt, so you never have to type lyrics into a shot."] };
        const s = { n: 7, in: ["insp", "tl"], by: words };
        if (isNew) return { ...s, id: "changeown", act: quiet ? nextOne : words, next: "change", say: ["Only this shot has changed. The others still say what they did."] };
        if (!ours) return { ...s, id: "change", act: words, say: ["Change one thing she does here, and leave the rest as it is."] };
        return { ...s, text: F.change, eg: F.change.split(/(spins|with her arms out)/).map((x, i) => (i % 2 ? { text: x, lit: true } : x)), copy: "change", ...(copied === "change" ? { id: "changepaste", act: words, say: ["Now click in the prompt, press ", b("Ctrl+A"), " to select all of it, and ", b("Ctrl+V"), " to paste over it."] }
          : { id: "changecopy", act: () => $("#tutfx .copy"), say: ["It's the same prompt, with only the parts that are lit up changed. Press ", b("Copy"), "."] }) };
      }
      return { n: 7, in: ["tl"], id: "kept", look: auto_, letGo: true, next: "kept", say: ["If you want different lengths later, or the words were off after all, ", b("Auto timeline"), " splits the song up again. It does that with new shots, so anything you changed in the old ones is gone. That's why the timing and the lengths came first."] };
    }
    const ref = "s:" + it.id, bad = tried && $("#status").classList.contains("bad"), press = () => [...document.querySelectorAll("#insp .takes button")].find((x) => x.textContent === "Render this shot");
    const upto = P.shots.slice(0, n + 1).flatMap((x, i) => (i < n && x.join.kind === "flow" ? ["s:" + x.id, "j:" + x.join.id] : ["s:" + x.id])), many = upto.length, between = many - n - 1, ready = page.stateOf(ref) === "ok";
    if (n && !ready && !page.busy() && !tried && !read.includes("along")) return { n: 8, in: ["tl"], id: "along", wide: true, look: () => around(...upto.map((r) => block_(r)())), next: "along",
      say: [`We're about to render shot ${n + 1}, to see it before you wait for the whole song. It can't be made by itself though, so all ${many} of these get made:`],
      rows: [["Shot 1", ["You have ", b("Keystone"), " on, so every shot starts from the first frame of shot 1. That has to exist first."]], [between ? "Everything in between" : n > 1 ? "The shots in between" : "In this order", "The song is one long recording. Making them in a row from the start is how each one gets its own part of it."]],
      then: ["None of it is wasted. It's the start of your video, and it won't be made again when you render the rest."] };
    if (page.busy()) return { n: 8, id: "busy", bar: true, say: [n ? `${many} clips are rendering, from the start of your song to the end of shot ${n + 1}.${between ? " The shots are made first, then the bridges between them." : ""}` : "Your shot is rendering."], live: () => $("#status").textContent };
    if (page.stateOf(ref) !== "ok") return !open(it) ? { n: 8, in: ["tl"], id: "openrender", act: spot(it), show: () => click(spot(it)), say: [`Click shot ${n + 1} again, to render it.`] }
      : { n: 8, in: ["insp"], id: "render" + bad, act: press, show: () => click(press), live: bad ? () => $("#status").textContent : null, say: bad ? ["That didn't render. Here is what was said about it. Press ", b("Render this shot"), " to try again."]
        : [n ? `Press ` : "A whole song takes a long time to render, so make sure you like what you're getting first. Press ", b("Render this shot"), n ? `, and all ${many} get made.` : "."] };
    if (!played) return { n: 8, id: "end", bar: true, last: true, act: () => $("#view .cap .pp:not(.pp0):not(.loopbtn)"), fill: () => page.player.seek(0), say: [`That's the first ${Math.round(P.shots.slice(0, n + 1).reduce((f, s, i) => f + s.len + (i < n && s.join.kind === "flow" ? s.join.len : 0), 0) / 24)} seconds of your music video. Press play to watch it.`] };
    const left = P.shots.flatMap((s, i) => (i < P.shots.length - 1 && s.join.kind === "flow" ? ["s:" + s.id, "j:" + s.join.id] : ["s:" + s.id])).filter((r) => page.stateOf(r) !== "ok").length;
    return { n: 8, id: "seen", bar: true, done: true, say: [...(left ? ["Press ", b("Render"), ` to make the other ${left}, and leave it running. `] : []), "Everything from the other tutorials works in here too, so she can change clothes or turn up somewhere else between verses."] };
  }
  // ---- one that is watched: at each step the hand works the page's own controls, and the film becomes what that comes to. What is said is about what
  // has just happened, and ends on what comes next, so one press goes with one line. A step: v, the film as it stands (sceneOf); pick, what is selected; enter,
  // what has to be open; look, by, say, rows, then as any other; press, on its button; run, what is then done in front of them. Every step gives the whole film
  // again, so it can be gone back from, skipped through or left half way and always comes to the same
  const useBar = (n) => () => $(`#lanes .bar[data-use="t_${n}"]`), cardOf_ = (n) => () => $(`#bin .card[data-id="t_${n}"]`), blk = (r) => () => $(`#track .blk[data-ref="${r[0]}:t_${r}"]`);
  const panelSel = (v) => () => [...document.querySelectorAll("#insp select")].find((x) => [...x.options].some((o) => o.value === v)), panelBtn = (t) => () => [...document.querySelectorAll("#insp button")].find((x) => x.textContent === t);
  const row_ = (find) => () => { const n = find(); return n && (n.closest(".pr") || n); }, level = () => [...document.querySelectorAll("#insp .pr")].filter((x) => /^Level/.test(x.textContent.trim())).map((x) => x.querySelector("input[type=range]")).find(Boolean);
  const heard = () => { const n = $("#insp .spokenc"); return n && (n.closest(".part") || n); }, soundSec = () => $('#insp [data-sec="film:audio"]'), dlg = () => ($("#veil").classList.contains("open") ? $("#dlg") : null);
  const at_ = (r, off) => () => { const n = blk(r)(); if (!n) return null; const q = n.getBoundingClientRect(), len = TUTS[which()].film.shots[+r[1]][r[0] === "j" ? "join" : "len"]; return { getBoundingClientRect: () => new DOMRect(q.left + off / (len.len || len) * q.width - 1, q.top, 2, q.height) }; };
  const UPTO = "medium shot of Johnny on the left and zara on the right walking along the path amongst tombstones in graveyard. ", COVER = [124, 192, 209, 175];   // COVER: what Cover it comes to there, at 10 s and with cuts
  const EFFECTS = ["footsteps", "moan", "clap"], quiet_ = (...n) => Object.fromEntries(n.map((x) => [x, { db: 0 }]));
  // the film at one point: shots, "one", "cover" or all of the owner's; written, whether its prompts are there, or only the "first"; lines, whether they were found; on, the sounds on it: { name: what is different about its bar }
  function sceneOf(P, { shots, written, lines, on = {}, copy, loud }) {
    const last = () => "s:" + P.shots[P.shots.length - 1].id;
    if (written !== true) P.shots.forEach((s, k) => { if (k || written !== "first") s.text = k ? "" : UPTO; s.join.text = ""; });
    if (shots === "one") P.shots.length = 1;
    if (shots === "cover") P.shots = COVER.map((len, k) => { const s = k ? page.newShot() : P.shots[0]; if (k) { s.id = "t_c" + k; s.join.id = "t_d" + k; } s.len = s.frames = len; s.join.kind = "cut"; return s; });
    const kind = (u) => P.cards.find((c) => c.id === u.card).kind, name = (u) => P.cards.find((c) => c.id === u.card).name;
    P.uses = P.uses.filter((u) => (kind(u) === "sound" ? on[name(u)] : !shots || name(u) !== "zombie"));
    for (const u of P.uses) { if (shots) u.b = last(); if (kind(u) === "sound") Object.assign(u, on[name(u)]); }
    if (copy) P.uses.push({ ...P.uses.find((u) => name(u) === copy.of), id: "t_copy", ...copy.bar });
    if (!lines) delete P.cards.find((c) => c.name === "dialogue").speech;
    if (!loud) P.settings.volume = "off";
    P.zoom = Math.max(10, Math.min(44, (innerWidth - 300) / 37));   // all of it in sight
  }
  const plain = (use) => ({ use, db: null }), SOUND = [
    { id: "cards", n: 1, v: { shots: "one" }, in: ["bin", "tl"], enter: () => { const n = cardOf_("clap")(); if (n) n.scrollIntoView({ block: "end" }); }, look: () => around(cardOf_("dialogue")(), cardOf_("clap")()), by: cardOf_("strings"),
      say: ["Sound files get cards too. Drop a file on the page, or press ", b("+ New"), " and pick ", b("Sound file"), ". These six are for one scene: its dialogue, and everything you hear around it."],
      then: ["The dialogue is a recording from an old film. Yours could be you, or a voice you made in something like ElevenLabs. Press ", b("Show me"), " to put it on the timeline."],
      run: () => drop("dialogue", "s0", 0) },
    { id: "past", n: 2, v: { shots: "one", on: { dialogue: {} } }, in: ["tl"], look: () => around(useBar("dialogue")(), $("#lanes .sndrest")), by: () => { const n = useBar("dialogue")(), q = around(n, $("#lanes .sndrest")); return q && { ...q, closest: (s) => n && n.closest(s) }; },
      say: ["A sound starts right where you drop it. This one is 30 seconds long and the shot is only 5, so most of it still needs shots to play over."],
      then: ["If people talk in a recording, have the page find what they say before you add any."],
      run: async () => { await press(useBar("dialogue")); await press(panelBtn("Find the spoken lines"), true); await pause(900); } },
    { id: "lines", n: 2, v: { shots: "one", lines: true, on: { dialogue: {} } }, pick: ["use", "dialogue"], in: ["insp", "tl"], look: heard,
      say: ["Here's every line it heard. They're on the timeline too, right where they're spoken."],
      rows: [["A word is wrong", "Click in the line and correct it."], ["Two people in one line", "Put the cursor between them and press Enter to split it."], ["The first time", "It downloads a speech model (1.6 GB)."]],
      run: () => press(() => $("#lanes .songmore")) },
    { id: "cover", n: 3, v: { shots: "one", lines: true, on: { dialogue: {} } }, pick: ["use", "dialogue"], in: ["tl"], enter: () => { if (!dlg() && $("#lanes .songmore")) $("#lanes .songmore").click(); }, look: dlg,
      say: ["Press ", b("Add shots to cover it"), " at the end of the bar and this opens. It adds as many shots as the recording needs, and puts every cut in a pause between two lines."],
      rows: [["Longest clip", "The longest any one shot or bridge can be."], ["Joined by", [b("Bridges"), " run one shot into the next. ", b("Cuts"), " don't."]]],
      run: async () => { await press(() => [...document.querySelectorAll("#dlg .seg button")].find((x) => x.textContent === "Cuts")); await slide(() => $("#dlg input[type=range]"), 10); await press(() => $("#dlg .dfoot .go"), true); } },
    { id: "covered", n: 3, v: { shots: "cover", lines: true, on: { dialogue: {} } }, in: ["tl"], look: () => around(...document.querySelectorAll("#track .blk")), by: () => $("#track .blk"),
      say: ["Now there's a shot for all of it. They're ordinary shots, so you can change them like any others. We dragged some of ours around and made one a bridge."],
      then: ["Next they need prompts."],
      run: async () => { lay.spoken = true; scene({ lines: true, on: { dialogue: {} } }); await pause(1500); await press(blk("s0")); await write(() => $("#insp .words textarea"), "Johnny says /1 Zara says /2 with an annoyed look on her face."); await pause(500); } },
    { id: "who", n: 4, v: { lines: true, written: "first", on: { dialogue: {} } }, pick: ["shot", "s:t_s0"], in: ["insp", "tl"], look: () => $("#insp .fld.words"),
      say: ["Write who says what, so the right person talks. The lines you hear in a shot are listed under its prompt. Click one to put it in, or type its number like we did: /1 turns into line 1."],
      then: ["The rest are written the same way. Let's hear some of it."], press: "Play it",
      run: async () => { scene({ written: true, lines: true, on: { dialogue: {} } }); await hear(0, 222); } },
    { id: "copy", n: 5, v: { written: true, lines: true, on: { dialogue: {} } }, pick: ["use", "dialogue"], in: ["tl"], look: useBar("dialogue"),
      say: ["This is a ", b("Direct copy"), ", which is what every sound file starts as. While one is playing, H3 can't make any sound of its own. It has to take yours exactly as it is and draw the picture around it, down to the lips."],
      then: ["Every other sound you add plays right along with it. H3 can't put any wind or footsteps in here, so we will. Ambience first."],
      run: async () => { await drop("ambience", "s0", 0); scene({ written: true, lines: true, on: { dialogue: {}, ambience: plain("copy") } }); await pause(500); await press(useBar("ambience")); } },
    { id: "used", n: 6, v: { written: true, lines: true, on: { dialogue: {}, ambience: plain("copy") } }, pick: ["use", "ambience"], in: ["insp", "tl"], look: row_(panelSel("amb")),
      say: [b("Used as"), " is where you choose what a sound file does:"],
      rows: [["Direct copy", "H3 can't make its own sound while this plays, and draws the picture around it. For dialogue and sound effects."], ["Overlay", "It plays once, over the finished shots. For music."], ["Ambience", "The page loops it for you, under the finished shots. For rain, wind or a busy street."], ["Reference", "H3 makes a sound of its own that's like it. We'll cover that in another tutorial."]],
      run: async () => { await choose(panelSel("amb"), "amb"); await slide(level, -12); await pause(400); } },
    { id: "amb", n: 6, v: { written: true, lines: true, on: { dialogue: {}, ambience: {} } }, pick: ["use", "ambience"], in: ["tl"], look: useBar("ambience"),
      say: ["You don't have to make a loop yourself. Use a recording of any length, and the page repeats it with no seam until the bar is full. This one is only 8 seconds long, and it now runs under all 37 seconds of the film."],
      rows: [["How it repeats", "It never just plays the same 8 seconds over and over. It takes random stretches of the recording and fades each one into the next, so it's about a minute before you'd hear them in the same order again."]],
      then: ["Drag either end of the bar to say where it starts and stops. Now some music, for when the zombie shows up."],
      run: async () => { await drop("strings", "j2", 101); scene({ written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: plain("copy") } }); await pause(500); await press(useBar("strings")); await choose(panelSel("amb"), "under"); await pause(300); } },
    { id: "over", n: 7, v: { written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: {} } }, pick: ["use", "strings"], in: ["tl"], look: useBar("strings"),
      say: ["An ", b("Overlay"), " starts where you drop it and plays once. People can talk right over it. H3 never hears an overlay or ambience, so you can change them after you render, and nothing has to render again."],
      press: "Play it", run: () => hear(746, 866) },   // they are all but silent for their first 5 s
    { id: "effects", n: 8, v: { written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: {} } }, in: ["bin", "tl"], look: blk("s3"),
      say: ["The last shot has a zombie walking through leaves, a moan and some polite clapping. We want to see those happen as we hear them, so they're going in as ", b("Direct copies"), "."],
      run: async () => { const on = { dialogue: {}, ambience: {}, strings: {} }; for (const [n, r, off] of [["footsteps", "j2", 165], ["moan", "s3", 69], ["clap", "s3", 130]]) { await drop(n, r, off); on[n] = { db: 0 }; scene({ written: true, lines: true, on: { ...on } }); await pause(350); } } },
    { id: "match", n: 8, v: { written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: {}, ...quiet_(...EFFECTS) } }, pick: ["shot", "s:t_s3"], in: ["insp", "tl"], look: () => $("#insp .fld.words"),
      say: ["Where you drop a sound is when it plays, whatever the prompt says. The prompt is for who or what is making it, so H3 can show that on screen:"],
      rows: [["footsteps", "The zombie, \u201cstepping through some leaves\u201d"], ["moan", "The zombie, who \u201cmakes a gutteral screech\u201d"], ["clap", "Johnny, \u201cclapping politely\u201d"]],
      then: ["Sounds can overlap, and they can run on from one shot into the next, like the footsteps do."], press: "Next", run: null },
    { id: "gap", n: 8, v: { written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: {}, ...quiet_(...EFFECTS) } }, in: ["tl"],
      look: () => { const a = useBar("moan")(), z = useBar("clap")(); if (!a || !z) return null; const q = a.getBoundingClientRect(), r = z.getBoundingClientRect(); return { matches: () => false, closest: (s) => a.closest(s), getBoundingClientRect: () => new DOMRect(q.right, q.top, r.left - q.right, r.bottom - q.top) }; },
      say: ["We left a tiny gap here on purpose. H3 can only make its own sound where there's no Direct copy, so it fills the space between the moan and the clap with whatever it comes up with."],
      then: ["To hear only your own sounds, click a shot and tick ", b("No sound from H3"), ". Gaps like this one are silent then. Next, the footsteps are too quiet."],
      run: async () => { await press(useBar("footsteps")); await slide(level, 10); await pause(300); } },
    { id: "level", n: 9, v: { written: true, lines: true, on: { dialogue: {}, ambience: {}, strings: {}, footsteps: {}, ...quiet_("moan", "clap") } }, pick: ["use", "footsteps"], in: ["insp", "tl"], look: row_(() => level()),
      say: [b("Level"), " sets how loud a sound is. What 0 means depends on how it's used:"],
      rows: [["Direct copy", "As loud as the file is."], ["Overlay, Ambience", "As loud as the rest of the scene. Go below 0 to put it in the background."]],
      then: ["We turned the clap up a little too. Here's how it all sounds."], press: "Play it",
      run: async () => { scene({ written: true, lines: true, loud: false, on: ALL }); await hear(676, 879); } },
    { id: "bars", n: 9, v: { written: true, lines: true, on: "all" }, pick: ["use", "clap"], in: ["tl"], look: useBar("clap"),
      say: ["If something lands in the wrong spot, fix it right on the timeline."], press: "Show me",
      run: async () => {
        const v = (bar, copy) => scene({ written: true, lines: true, on: { ...ALL, clap: bar }, copy }), px = page.P().zoom / 24;
        await shift("clap", -48 * px); v({ off: 82 }); await pause(700);
        await stretch(() => $(".h.r", useBar("clap")()), useBar("clap"), -30 * px); v({ off: 82, run: 55 }); await pause(700);
        await shift("clap", 60 * px, "Alt"); v({ off: 82, run: 55 }, { of: "clap", bar: { off: 142 } }); await pause(1000); } },
    { id: "moved", n: 9, v: { written: true, lines: true, on: "all" }, pick: ["use", "clap"], in: ["tl"], look: useBar("clap"),
      say: ["We moved it, shortened it, made a copy, and put it all back."],
      rows: [["Drag the bar", "Moves it."], ["Drag an end", "Shortens it."], ["Alt and drag", "Makes a copy."], ["Choose its part", "On its card. Picks which stretch of the file is used."]],
      then: ["One last thing, for the film as a whole."],
      run: async () => { await press(() => $("#toFilm")); const s = await until(soundSec); await seen(s); if (!s.open) await press(() => $("summary", soundSec())); await choose(panelSel("level"), "level"); } },
    { id: "film", n: 10, v: { written: true, lines: true, loud: true, on: "all" }, in: ["insp"], enter: async () => { const s = await until(soundSec); if (s && !s.open) s.open = true; }, look: soundSec,
      say: ["You can't tell H3 how loud to make things, so the speech and sound effects it makes can jump in volume from clip to clip. ", b("Loudness normalization"), " deals with that in the saved video, and nothing has to render again when you change it."],
      rows: [["Moment by moment", "Turns quiet spots up and loud spots down, all the way through. Use it when your clips don't match each other."], ["Whole film", "Turns all of it up or down by the same amount. Clips stay as different as they were, so use it when they already sound right together."]],
      then: ["Both also bring the video to a common loudness for online video. Ours is on ", b("Moment by moment"), "."], press: "Next", run: null },
  ], ALL = Object.fromEntries(["dialogue", "ambience", "strings", ...EFFECTS].map((n) => [n, {}]));
  // the other one that is watched: the film with the first shots of it, bed, whether its soundscape is on, vo, whether the nun's line is a voiceover; taken, his takes, until it is theirs to render
  function talkOf(P, { shots = 3, bed = true, vo = true, taken = true }) {
    const F = TUTS.talk.film.shots, at = (r) => P.shots.findIndex((s) => "s:" + s.id === r);
    P.uses = P.uses.filter((u) => at(u.a) < shots && (bed || u.card !== "t_train")); for (const u of P.uses) if (at(u.b) >= shots) u.b = "s:" + P.shots[shots - 1].id;
    if (!vo) delete P.shots[2].said;
    P.shots.length = shots; P.takes = {}; P.picks = {};
    if (taken) P.shots.forEach((s, k) => { const r = "s:" + s.id; P.picks[r] = "t_k" + k; P.takes[r] = [{ id: "t_k" + k, file: `tutorial_${F[k].take}.mp4`, given: true, sig: "", at: 0, snap: { v: 2, seed: s.seed, frames: s.len, len: s.len, on: s.len, skip: 0, text: s.text, keystone: s.keystone, own: null, pins: [] } }]; });
    P.zoom = Math.max(10, Math.min(44, (innerWidth - 300) / 19));
  }
  const spokenRow = () => $("#insp .said .sl1"), voiceover = () => [...document.querySelectorAll("#insp .said button")].find((x) => x.textContent === "Voiceover");
  const TALK = [
    { id: "bed", n: 1, v: { shots: 1, bed: false }, in: ["bin", "tl"], look: cardOf_("train"),
      say: ["H3 makes the sound for every shot it renders. To say what should be going on in the background, make a ", b("Soundscape"), " card."],
      then: ["This one is for a train at night. Press ", b("Show me"), " to put it on the shot."],
      run: () => drop("train", "s0", 36) },
    { id: "scape", n: 1, v: { shots: 1 }, pick: ["card", "t_train"], in: ["insp", "tl"], look: () => { const n = $("#insp textarea[data-k=is]"); return n && (n.closest(".fld") || n); },
      say: ["Describe what you'd hear, in full sentences."],
      rows: [["Music", "Has its own card and works the same way. Say what's playing, how fast it is, and how it changes."]],
      then: ["Here's what H3 made from this one."], press: "Play it", run: () => hear(0, 71) },
    { id: "says", n: 2, v: { shots: 2 }, pick: ["shot", "s:t_s1"], in: ["insp", "tl"], look: () => around($("#insp .fld.words"), ...document.querySelectorAll("#insp .said .sl1")), by: () => $("#insp .fld.words"),
      say: ["Now they talk. Write who's speaking, then \"says\", then their line in quotes. Every line is listed under the prompt with who says it."],
      rows: [["Wrong person", "Pick the right one from the list."], ["Not spoken", "For words nobody says out loud, like the writing on a sign."]],
      then: ["Zara says the first line. The second one is what she's thinking, so it's set up differently."],
      run: () => press(cardOf_("zarathoughts")) },
    { id: "thinks", n: 3, wide: true, v: { shots: 2 }, pick: ["card", "t_zarathoughts"], in: ["insp", "bin"], look: row_(panelSel("voice")),
      say: ["Zara talks and thinks in the same shot, so her thoughts get a character of their own, set to ", b("a narrator: heard, not seen"), "."],
      rows: [["Why", "H3 has a hard time keeping track of who's talking, and there are already two people talking here. If both of these lines were Zara's, she'd have to say one, then stop and keep her mouth shut while we still hear her. That's hard to spell out in a prompt and hard for H3 to follow, so her mouth often keeps moving."],
        ["What this does", "To H3, her thoughts are now a different person who's never on screen. Zara has one line to say, and then she's done."],
        ["In the prompt", "Right after the thought, say her mouth is closed. Ours says \u201cZara's lips remain completely closed.\u201d"]],
      then: ["Let's hear it, starting from the train."], press: "Play it", run: () => hear(18, 313) },
    { id: "gone", n: 4, v: { shots: 2 }, in: ["tl"], look: useBar("train"),
      say: ["The train went silent as soon as they started talking, and its soundscape is on both shots. H3 often drops the background when people talk."],
      rows: [["It isn't you", "Sometimes you can do everything right and H3 still won't do it. It helps to know that early."], ["What to do", ["Put a recording of a train under the scene yourself. ", b("Your own audio"), " in Tutorials shows you how."]]],
      then: ["Next, the nun has a thought of her own."],
      run: async () => { scene({ vo: false }); await pause(700); await press(blk("s2")); await press(voiceover); } },
    { id: "over", n: 5, wide: true, v: {}, pick: ["shot", "s:t_s2"], in: ["insp", "tl"], look: spokenRow,
      say: ["The nun doesn't need a second character. We pressed ", b("Voiceover"), " on her line, and her own card does the rest."],
      rows: [["Why", "Hers is the only voice in this shot, and she never talks out loud. Her mouth is closed from start to finish, so there's nothing for H3 to mix up. The page tells it to keep her lips closed for you."],
        ["Which one to use", ["If they only think in the shot, press ", b("Voiceover"), ". If they talk in it too, give their thoughts to a second character."]]],
      then: ["Now for how she sounds."], run: () => press(cardOf_("nun")) },
    { id: "voice", n: 6, v: {}, pick: ["card", "t_nun"], in: ["insp", "bin"], look: () => $('#insp [data-sec="card:voice"]'),
      say: ["H3 makes up a voice for anyone who talks, and it can be a new one in every shot, even if you describe it. Give a character a voice sample and they'll sound like the same person all the way through."],
      rows: [["Voice sample", "4 to 6 seconds of them talking, starting and ending on a pause. Press Trim to pick that part of a longer one."], ["Their voice", "Describe it as well: \u201ca hoarse voice with a Scottish accent\u201d."]],
      then: ["We made hers in ElevenLabs. Here she is out loud, and then in her head."], press: "Play it", run: () => hear(229, 437) },
    { id: "volume", n: 7, v: {}, pick: ["shot", "s:t_s2"], in: ["insp", "tl"], look: () => { const n = $("#insp .mute"); return n && n.closest(".pr"); },
      say: ["If a shot comes out too loud or too quiet, change its ", b("Volume"), " here, or press ", b("Mute"), " to silence it. The shot doesn't have to render again."],
      press: "Next", run: null },
  ];
  // one shot and its takes: how many there are, which is shown, and text, where its words aren't that take's any more; none, once it is theirs to render
  function fixOf(P, { takes = 6, pick = 2, text }) {
    const s = P.shots[0], r = "s:" + s.id, tries = TUTS.fix.film.tries, now_ = tries[(pick || 2) - 1];
    s.seed = now_[0]; s.text = text || now_[1]; P.picks = takes ? { [r]: "t_k" + pick } : {};
    P.takes = { [r]: tries.slice(0, takes).map(([seed, words], k) => ({ id: "t_k" + (k + 1), file: `tutorial_fix${k + 1}.mp4`, given: true, sig: "", at: 0, snap: { v: 2, seed, frames: s.len, len: s.len, on: s.len, skip: 0, text: words, keystone: s.keystone, own: null, pins: [] } })) };
    P.zoom = 44;
  }
  const takeBtn = (t) => () => [...document.querySelectorAll("#insp .takes button")].find((x) => x.textContent === String(t)), nums = () => $("#insp .takes"), box_ = () => $("#insp .fld.words");
  async function reword(from, to) {   // a word in the prompt picked out, and another typed over it
    const at = () => $("#insp .words textarea"), n = await until(at); await seen(n); const q = n.getBoundingClientRect(), k = n.value.indexOf(from); if (k < 0) return;
    await go({ x: q.left + q.width * 0.35, y: q.top + 16 }, 750); await tap(); n.focus({ preventScroll: true }); n.setSelectionRange(k, k + from.length); await pause(900);
    let sofar = ""; for (const ch of to) { const t = at(); t.setRangeText(ch, sofar ? k + sofar.length : k, sofar ? k + sofar.length : k + from.length, "end"); sofar += ch; t.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ch })); await pause(140); }
    await pause(700);
  }
  const ONE = ["shot", "s:t_s0"], HITS = "Zara hits the button with her hand and all hell breaks loose.", FIX = [
    { id: "asked", n: 1, v: { takes: 1, pick: 1 }, pick: ONE, in: ["insp", "tl"], look: box_,
      say: ["Zara, a button, and her hand. That's all we asked for. Here's what H3 made."], press: "Play it", run: () => hear(0, 122) },
    { id: "why", n: 2, wide: true, v: { takes: 1, pick: 1 }, pick: ONE, in: ["insp", "tl"], look: box_,
      say: ["She brought a hammer."],
      rows: [["Why", "We wrote \u201chammers\u201d. H3 tries to show you everything you write, so it gave her one."],
        ["It could be any word", "Literally any line can go wrong like this. \u201cAll hell breaks loose\u201d is in there too, and the room blew up. We liked that part, so it stays."]],
      then: ["When something shows up that you didn't ask for, look for it in your own words first. Then change the one that caused it."], run: () => reword("hammers", "hits") },
    { id: "one", n: 3, wide: true, v: { takes: 1, pick: 1, text: HITS }, pick: ONE, in: ["insp", "tl"], look: takeBtn("Render this shot"),
      say: ["Now it says \u201chits\u201d, and nothing else is different. ", b("Render this shot"), " makes only this one again."],
      rows: [["The rest of your film", "Stays as it is. If there's a bridge on either side of the shot, that needs rendering again too, because it's made from this shot."], ["Why one word", "It's the same roll of the dice as last time, so whatever changes comes from what you changed. Change five things and you won't know which one did it."]],
      then: ["We'll skip the wait."], run: async () => { await press(takeBtn("Render this shot"), true); scene({ takes: 2, pick: 2 }); page.select(...ONE); await pause(900); await hear(0, 122); } },
    { id: "roll", n: 4, wide: true, v: { takes: 2, pick: 2 }, pick: ONE, in: ["insp", "tl"], look: nums,
      say: ["No more hammer. Every time you render a shot it's kept as a ", b("take"), ", and the numbers switch between them."],
      rows: [["Words are fine, shot isn't", "Leave the words alone and roll the dice again. H3 does it differently every time."], ["New take", "Makes one more."], ["Roll 4", "Makes four in a row, so you have some to pick from."]],
      then: ["Let's roll four."], run: async () => { await press(takeBtn("Roll 4"), true); scene({ takes: 6, pick: 6 }); page.select(...ONE); await pause(900); } },
    { id: "pick", n: 5, v: { takes: 6, pick: 6 }, pick: ONE, in: ["insp", "tl"], look: nums,
      say: ["Four new takes, all from exactly the same words. Here they are."], press: "Play them",
      run: async () => { for (const k of [3, 4, 5, 6]) { await press(takeBtn(k)); await hear(0, 122); } } },
    { id: "back", n: 6, wide: true, v: { takes: 6, pick: 6 }, pick: ONE, in: ["insp", "tl"], look: nums,
      say: ["You can't lose anything by trying things. Press an older take and you get it back, along with the words that made it."],
      then: ["Watch the prompt when we press 1."], run: async () => { await press(takeBtn(1)); await pause(1800); await press(takeBtn(2)); await pause(900); } },
    { id: "rule", n: 6, wide: true, v: { takes: 6, pick: 2 }, pick: ONE, in: ["insp", "tl"], look: box_,
      say: ["The hammer came back with its word. We liked number 2 best, so we picked that one again. For your own shots:"],
      rows: [["It went wrong once", "Roll again."], ["It keeps going wrong the same way", "Change the words."],
        ["Something's there that you never wrote", ["Press ", b("What it is sent"), " above the prompt. It could be from a card, or something the page added."]],
        ["They babble or stand around", "Give them more to say or do, or make the shot shorter."]],
      press: "Next", run: null },
  ];
  // a finished film and its look: bw, col and lut, what is on the look card; dis, a dissolve into the first title card; fade, the film's first; up, whether shot 1's take is upscaled; taken, his takes, until it is theirs to render
  function silentOf(P, { bw, col, lut, dis, fade, up, taken = true }) {
    const F = TUTS.finish.film, L = P.cards.find((c) => c.kind === "look"), of = F.cards.find((c) => c.kind === "look");
    L.bw = bw || null; L.col = col ? { ...of.col } : {}; if (lut) L.lut = { ...of.lut }; else delete L.lut;
    P.shots.forEach((s, k) => { s.dis = dis && k === 1 ? dis : null; s.fade = fade && F.shots[k].fade ? [...F.shots[k].fade] : null; });
    P.takes = {}; P.picks = {};
    if (taken) P.shots.forEach((s, k) => { const r = "s:" + s.id; P.picks[r] = "t_k" + k; P.takes[r] = [{ id: "t_k" + k, file: `tutorial_${F.shots[k].take}.mp4`, given: true, sig: "", at: 0, snap: { v: 2, seed: s.seed, frames: s.len, len: s.len, on: s.len, skip: 0, text: s.text, keystone: s.keystone, own: null, pins: [] },
      ...(up && !k ? { fin: { file: "tutorial_silent1up.mp4", up: page.upSig() } } : {}) }]; });
    P.zoom = Math.max(10, Math.min(44, (innerWidth - 300) / 29));
  }
  const ticked = (t) => () => [...document.querySelectorAll("#insp label.tk")].find((x) => x.textContent.trim() === t), sliderOf = (t) => () => { const n = [...document.querySelectorAll("#insp .pr.sl")].find((x) => x.querySelector(".pl").textContent.trim() === t); return n && n.querySelector("input[type=range]"); };
  const lutRow = (name) => () => [...document.querySelectorAll("#insp .lutrow")].find((x) => x.firstChild.textContent === name), browseBtn = () => panelBtn("Browse the library")(), lutBox = () => { const n = browseBtn(); return n && around(n.closest(".row").previousElementSibling, n.closest(".row"), (sliderOf("Strength")() || n).closest(".pr, .row")); };
  let nudge = 0;
  async function over(name) {   // the mouse over a LUT's name in the list, which shows it in the viewer
    const n = await until(lutRow(name)); n.scrollIntoView({ block: "center" }); await pause(200); await go(mid(n), 550);
    for (const k of [0, 1]) n.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, screenX: ++nudge, screenY: k }));
    await pause(1300);
  }
  const LOOK = ["card", "t_silentfilm"], KING = [265, 386], BLUE = 302, DONE_ = { col: true, lut: true }, SILENT = [   // KING: the moon king's own shot; BLUE: a frame of it where his robe shows
    { id: "asked", n: 1, v: {}, at: BLUE, in: ["tl"], look: blk("s2"),
      say: ["This is a silent film. H3 has already made every shot, and we asked it for black and white. Here's how this one came out."], press: "Play it", run: () => hear(...KING) },
    { id: "mouths", n: 1, wide: true, v: {}, pick: ["shot", "s:t_s2"], at: BLUE, in: ["insp", "tl"], look: ticked("No sound from H3"),
      say: ["His robe is still blue. We'll get to that. First, his mouth: it moves, but it doesn't match his line. That's from ", b("No sound from H3"), ", which is on for every shot."],
      rows: [["What it does", "H3 gets silence as the finished sound and draws the shot to go with it. The only thing you hear is your own sound files, which here is the piano."],
        ["Why there's dialogue", "It still gets their mouths moving some, like people in a silent film."],
        ["If you want it to match", ["Leave it off, and press ", b("Mute"), " on the shot once it's rendered. H3 makes the voices along with the mouths, and you just don't hear them."]]],
      then: ["Now, about that robe."], run: () => press(cardOf_("silentfilm")) },
    { id: "two", n: 2, wide: true, v: {}, pick: LOOK, at: BLUE, in: ["insp", "bin"], look: () => { const n = $("#insp textarea[data-k=is]"); return n && (n.closest(".fld") || n); },
      say: ["We asked for black and white twice, here on the ", b("Look"), " card and in ", b("Sent to every shot"), ". H3 got close. But the picture of him we gave it is in color, and some of that came along too."],
      rows: [["In the prompt", "Asks H3 for a look while it makes the shot. It might not listen."], ["After rendering", "Recolors the finished shot, whatever H3 did. Nothing renders again."]],
      then: ["So we'll do it ourselves."], run: async () => { await press(ticked("Black and white")); await pause(1200); } },
    { id: "colours", n: 3, v: { bw: true }, pick: LOOK, at: BLUE, in: ["insp"], look: () => around(ticked("Black and white")(), ...["Brightness", "Contrast", "Saturation", "Gamma", "Warmth"].map((t) => { const n = sliderOf(t)(); return n && n.closest(".pr"); })), by: ticked("Black and white"),
      say: ["One tick, and the robe is grey. The rest of the color settings are right under it."],
      rows: [["Contrast", "Up makes darks darker and brights brighter. Down flattens them toward grey."], ["Gamma", "Up brightens the midtones, down darkens them. Pure black and pure white don't move."], ["Put one back", "Double-click it."]],
      then: ["Watch the picture while we move two of them."],
      run: async () => { await slide(sliderOf("Contrast"), 45); await pause(900); await slide(sliderOf("Gamma"), 0.6); await pause(1100); await slide(sliderOf("Gamma"), 1); await slide(sliderOf("Contrast"), 0); await press(ticked("Black and white")); await pause(500); } },
    { id: "luts", n: 4, wide: true, v: {}, pick: LOOK, at: BLUE, in: ["insp"], look: lutBox, by: browseBtn,
      say: ["A ", b("LUT"), " is a table of colors: for every color in your shot, it says which color to put there instead. A film stock's LUT swaps your colors for the ones that film would give you."],
      rows: [["What it can't do", "Add grain, blur or glow. It only changes colors."], ["The order", "Color settings, then the LUT, then Black and white. We turned Black and white off because with it on, every LUT comes out grey."]],
      then: ["There are over 170 in the library, and most of them are gorgeous, vibrant color. So naturally, we made a black and white movie."],
      run: async () => { await press(browseBtn); for (const n of ["Agfa APX 100", "Fuji FP-3000B, negative, early", "Polaroid 672", "Rollei Retro 80s"]) await over(n); } },
    { id: "ortho", n: 5, v: {}, pick: LOOK, at: BLUE, in: ["insp"], enter: async () => { const n = await until(browseBtn); if (n && !$("#insp .lutbrowse")) n.click(); await until(() => $("#insp .lutrow")); }, look: () => $("#insp .lutbrowse"),
      say: ["Those four were black and white film stocks. What sets them apart is how much contrast they have, and how light or dark they make each color."],
      rows: [["The one we want", "Rollei Ortho 25. It can't see red, like most film in the silent days, so in a color shot red lips go nearly black."], ["To try one", "Move over its name and it's on your shot right away."], ["To keep one", "Click it. The arrow keys and Enter work too."]],
      run: async () => { await write(() => $("#insp .lutfind"), "ortho"); await pause(500); await press(lutRow("Rollei Ortho 25")); await until(sliderOf("Strength")); await pause(900); await slide(sliderOf("Gamma"), 0.9); await pause(500); } },
    { id: "kept", n: 5, v: DONE_, pick: LOOK, at: BLUE, in: ["insp"], look: lutBox, by: browseBtn,
      say: ["Now it looks like a silent film. We brought Gamma down a touch too, and not one shot had to render again."],
      rows: [["Strength", "How much of the LUT is mixed in: 1 is all of it, 0 is none."], ["+ File", "Uses a .cube LUT of your own."]],
      then: ["Here's the same shot again."], press: "Play it", run: () => hear(...KING) },
    { id: "covers", n: 6, v: DONE_, pick: ["use", "silentfilm"], at: BLUE, in: ["tl"], look: useBar("silentfilm"),
      say: ["A look is on every shot its bar covers. Ours covers the whole film."],
      rows: [["Only some shots", "Drag an end of the bar."], ["A different look elsewhere", "Make another Look card, and put it on those shots."]],
      then: ["Next, how the film opens. We'll drag the first shot's top corner."],
      run: async () => { await stretch(() => $("#track .egrip.fi"), () => $("#track .egrip.fi"), 26 / 24 * page.P().zoom); scene({ ...DONE_, fade: true }); await pause(500); await hear(0, 72); } },
    { id: "fades", n: 7, v: { ...DONE_, fade: true }, at: 0, in: ["tl"], look: () => $("#track .egrip.fi"),
      say: ["That's a ", b("fade"), ". The further you drag, the longer it takes."],
      rows: [["Top left corner", "Drag it right to fade in from black."], ["Top right corner", "Drag it left to fade out to black."], ["Sound", "It fades along with the picture, and so does music laid under the film."]],
      then: ["Now the cut into the first title card. We'll drag it sideways."],
      run: async () => { await stretch(blk("j0"), blk("j0"), 34); scene({ ...DONE_, fade: true, dis: 24 }); await pause(500); await hear(130, 236); } },
    { id: "dissolve", n: 7, v: { ...DONE_, fade: true, dis: 24 }, at: 180, in: ["tl"], look: blk("j0"),
      say: ["That's a ", b("dissolve"), ". The two shots overlap, and one fades out while the other fades in. It looks super bad here, so it's coming right back out."],
      rows: [["To make one", "Drag a cut sideways. The further you drag, the longer it is."], ["Your film gets shorter", "By as long as the shots overlap. This one takes off a second."], ["To take it out", "Click it, then press \u2715 beside Dissolve."]],
      run: async () => { await press(blk("j0")); await press(() => $('#insp button[title="Remove the dissolve"]')); await pause(700); } },
    { id: "upscale", n: 8, wide: true, v: { ...DONE_, fade: true }, pick: ["shot", "s:t_s0"], at: 60, in: ["insp", "tl"], look: takeBtn("Upscale this take"),
      say: [b("Upscale"), " runs a finished shot through H3 again at a bigger size, which adds detail. Set how big, and how many steps it gets, beside Upscale in Whole film."],
      rows: [["Upscale this take", "Does this one shot."], ["Upscale, at the top", "Does the whole film."], ["When to do it", "Last, once you like your shots. If you render a shot again, it has to be upscaled again."]],
      then: ["Yes, we're sharpening a film that's supposed to look a hundred years old. We'll skip the wait."],
      run: async () => { await press(takeBtn("Upscale this take"), true); scene({ ...DONE_, fade: true, up: true }); page.select("shot", "s:t_s0"); await pause(900); await hear(26, 120); } },
    { id: "again", n: 9, wide: true, v: { ...DONE_, fade: true, up: true }, pick: ["shot", "s:t_s0"], at: 60, in: ["insp", "tl"], look: blk("s0"),
      say: ["Since it goes through H3 again, things can change. This time a little color came back. You never saw it, because the look goes on after upscaling."],
      then: ["Here's that upscaled shot with our look taken off."], press: "Play it",
      run: async () => { scene({ fade: true, up: true }); page.select("shot", "s:t_s0"); await pause(500); await hear(26, 150); } },
    { id: "order", n: 10, wide: true, v: { ...DONE_, fade: true, up: true }, at: 60, look: () => around($("#bAll"), $("#bFinish"), $("#bExport")), by: () => $("#bFinish"),
      say: ["Everything under ", b("After rendering"), " is only in the viewer so far. Your clips haven't changed."],
      rows: [["1. Render", "Makes each shot as its own clip."], ["2. Upscale", "Makes those clips bigger, one by one."], ["3. Print Film", "Joins them and puts in your color, fades and sound. Change something afterwards, and you print again."]],
      press: "Next", run: null },
  ];
  // each one that is watched: its steps, the film at one of them, the film it ends on, and what is said once it is theirs to render
  const WATCHED = {
    sound: { steps: SOUND, film: (P, v) => sceneOf(P, v.on === "all" ? { ...v, on: ALL } : v), last: { written: true, lines: true, loud: true, on: "all" }, n: 11,
      says: { busy: "Your film is rendering. It's four shots and a bridge, so give it a few minutes.", end: (n) => `That's ${n} seconds, and every sound in it came from a file. Press play to watch it.`,
        seen: ["Got a script? Have a voice made for all of it as one recording, then cover it with shots like we did here."] } },
    talk: { steps: TALK, film: talkOf, last: { taken: false }, n: 8,
      says: { busy: "Your film is rendering. It's three shots, so give it a few minutes.", end: (n) => `That's ${n} seconds, and H3 made every sound in it. Press play to watch it.`,
        seen: ["To have the train under the talking too, do ", b("Your own audio"), " next. It's in Tutorials."] } },
    finish: { steps: SILENT, film: silentOf, last: { ...DONE_, fade: true, taken: false }, n: 10,
      says: { busy: "Your film is rendering. It's six shots, so give it a few minutes.", end: (n) => `That's ${n} seconds, with the look already on it. Press play to watch it.`,
        seen: ["The look's on its card, so try a few LUTs on it. When you like it, press ", b("Print Film"), " at the top to save it."] } },
    fix: { steps: FIX, film: fixOf, last: { takes: 0 }, n: 7,
      says: { busy: "Your shot is rendering.", end: () => "That's your own take of it. Press play to watch it.",
        seen: ["This shot's yours to break now. Change a word, press ", b("Render this shot"), ", and see what H3 does with it."] } },
  }, W = () => WATCHED[which()];
  const scene = (v) => give(TUTS[which()], (P) => W().film(P, v), mark().pics, true);
  const stepAt = () => W().steps.findIndex((w) => !(mark().read || []).includes(w.id));
  const stands = () => { const P = page.P(); return JSON.stringify([P.cards.map((c) => [c.id, c.name, !!c.speech, !!c.bw, c.col, c.lut]), P.shots.map((s) => [s.id, s.len, s.text, s.said, s.join.kind, s.join.len, s.join.text, s.fade, s.dis]), P.uses.map((u) => [u.id, u.a, u.b, u.use, u.off, u.run, u.db])]); };
  let acting = false, stood = "", unhushed = false;   // unhushed: it was unmuted to be heard, and goes back to how they have it
  async function stand(k) {   // the film as it is at that step, and what is open there
    const w = W().steps[k]; if (dlg()) page.closeDialog();
    scene(w ? w.v : W().last);
    if (w && w.pick) page.select(w.pick[0], w.pick[0] === "use" ? "t_" + w.pick[1] : w.pick[1]);
    if (w && w.at != null) page.player.seek(w.at);   // the frame it is about
    const sc = $("#tlscroll"); if (sc) sc.scrollLeft = 0;
    stood = stands();
    if (w && w.enter) await w.enter();
  }
  async function advance(k, by) {   // by: 1, what comes next, in front of them; -1, back a step
    if (acting) return; acting = true;
    const w = W().steps[k], q = $("#tutfx .gotit").getBoundingClientRect(); stop();
    try {
      if (by > 0 && w.run) {
        if (stands() !== stood) await stand(k);   // they changed something meanwhile
        const r = running = { moves: [], made: [], x: q.left + q.width / 2, y: q.top + q.height / 2 };
        put(el("div", { class: "hush" })); put(el("div", { class: "skip", text: "Click anywhere to skip" }));
        r.hand = put(el("i", { class: "hand", style: `left:${r.x}px;top:${r.y}px` }));
        try { await w.run(); await pause(250); } catch (e) { if (!r.off) console.error(e); }
        page.player.pause(); if (running === r) stop();
      }
      if (!on() || !TUTS[which()].watch) return;
      const read = mark().read || []; keep({ read: by > 0 ? [...read, w.id] : read.filter((x) => x !== W().steps[k - 1].id) });
      await stand(k + by); page.save();
    } finally { acting = false; }
  }
  function watching(P, read) {
    if (!read.includes("hello")) return { n: 1, id: "hello", hello: true, say: [] };
    const k = stepAt(), w = W().steps[k];
    if (w) return { ...w, watch: k };
    const s = finish(P, W().n, [b("Render")], W().says);
    if (s.id === "renderfalse") Object.assign(s, { show: null, done: true, say: ["That's everything. Press ", b("Render"), " to make this scene yourself, or ", b("Done"), " to finish the tutorial here."] });
    return s;
  }
  // what the hand does there, for real: over the page like Show me, and then on the control itself
  async function until(find) { for (let k = 0; k < 60; k++) { const n = find(); if (n && n.getBoundingClientRect().width) return n; if (running) await pause(50); else await wait(50); } if (running) throw new Error("not on the page: " + find); return null; }
  async function seen(n) { const p = n.closest("#insp, #bin"), q = p && p.getBoundingClientRect(), a = n.getBoundingClientRect(); if (q && (a.top < q.top || a.bottom > q.bottom)) { n.scrollIntoView({ block: "center", behavior: "smooth" }); await pause(500); } }
  async function press(find, only) {   // only: shown, and what it comes to is given instead
    const n = await until(find);
    await seen(n); await click(find); if (!only) { const x = find(); if (x.matches(".blk")) page.select(x.dataset.ref[0] === "j" ? "join" : "shot", x.dataset.ref); else x.click(); } await pause(350);   // a shot is chosen as the mouse goes down
  }
  async function drop(name, r, off) { const n = await until(cardOf_(name)); await seen(n); await pull(cardOf_(name), at_(r, off)); }
  async function choose(find, value) {
    const n = await until(find); await seen(n); await go(mid(n), 750); await tap();
    const q = n.getBoundingClientRect(), list = put(el("div", { class: "choices", style: `left:${q.left}px;top:${q.bottom + 2}px;min-width:${q.width}px` }, ...[...n.options].map((o) => el("div", { class: o.value === n.value ? "on" : "", text: o.text }))));
    fx.append(running.hand); await pause(700);
    const it = list.children[[...n.options].findIndex((o) => o.value === value)]; await go(mid(it), 700); it.classList.add("to"); await tap(); await pause(200); list.remove();
    const x = find(); x.value = value; x.dispatchEvent(new Event("change", { bubbles: true })); await pause(400);
  }
  async function slide(find, value) {
    const n = await until(find); await seen(n);
    const q = n.getBoundingClientRect(), from = +n.value, x = (v) => q.left + 8 + (v - n.min) / (n.max - n.min) * (q.width - 16), y = q.top + q.height / 2, N = Math.max(12, Math.round(Math.abs(value - from)));
    await go({ x: x(from), y }, 750); await move(running.hand, [{ scale: 1 }, { scale: 0.72 }], 160);
    await Promise.all([go({ x: x(value), y }, 900), (async () => { for (let k = 1; k <= N; k++) { await pause(900 / N); const m = find(); m.value = from + (value - from) * k / N; m.dispatchEvent(new Event("input", { bubbles: true })); } })()]);
    find().dispatchEvent(new Event("change", { bubbles: true })); await move(running.hand, [{ scale: 0.72 }, { scale: 1 }], 160); await pause(300);
  }
  async function write(find, text) {   // into the box itself, so what it makes of it is seen
    const n = await until(find); await seen(n); const q = n.getBoundingClientRect(); await go({ x: q.left + q.width * 0.6, y: q.bottom - 12 }, 750); await tap();
    n.focus({ preventScroll: true }); n.setSelectionRange(n.value.length, n.value.length);
    const typed = (t, ch) => t.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: ch ? "insertText" : "", data: ch || null }));
    for (const ch of text) {
      const t = find(), code = /\d/.test(ch); t.setRangeText(ch, t.selectionStart, t.selectionEnd, "end");
      if (code) {   // a line's number stays a moment, with its line lit in the list under it, before it becomes that line
        typed(t); const l = $(`#insp .spokenl[data-n="${ch}"]`), q = l && l.getBoundingClientRect(), g = q && q.width && put(el("i", { class: "hit", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` }));
        await pause(1300); if (g) g.remove();
      }
      typed(find(), ch); await pause(ch === "/" ? 500 : code ? 1500 : 55);
    }
  }
  async function shift(name, px, key) {   // a bar dragged along, or with key held
    const n = useBar(name)(); if (!n) return; const q = n.getBoundingClientRect(); await go(mid(n), 700); await move(running.hand, [{ scale: 1 }, { scale: 0.72 }], 160);
    const g = put(el("i", { class: "hit", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` }, key ? el("b", { text: key }) : null)); fx.append(running.hand); if (key) await pause(500);
    await go({ x: running.x + px, y: running.y }, 1100, g); await move(running.hand, [{ scale: 0.72 }, { scale: 1 }], 160); g.remove();
  }
  async function hear(a, z) {
    const p = page.player, r = running; r.hand.style.display = "none"; p.mute(false); unhushed = true; p.seek(a); p.play();
    try { for (;;) { await wait(50); live(r); const f = p.frameNow(); if (f >= z || f < a) break; } } finally { p.pause(); r.hand.style.display = ""; }
  }
  for (const t of ["keydown", "keyup"]) window.addEventListener(t, (e) => { if (!acting || !e.isTrusted) return; if (t === "keydown") stop(); e.preventDefault(); e.stopImmediatePropagation(); }, true);
  // several things looked at as one
  const around = (...ns) => { const q = ns.filter(Boolean).map((n) => n.getBoundingClientRect()); if (!q.length) return null;
    const l = Math.min(...q.map((r) => r.left)), t_ = Math.min(...q.map((r) => r.top)), r_ = Math.max(...q.map((r) => r.right)), m = Math.max(...q.map((r) => r.bottom)); return { matches: () => false, within: ns.find(Boolean), getBoundingClientRect: () => new DOMRect(l, t_, r_ - l, m - t_) }; };
  function finish(P, n, [press], says) {
    const refs = P.shots.flatMap((s, k) => (k < P.shots.length - 1 && s.join.kind === "flow" ? ["s:" + s.id, "j:" + s.join.id] : ["s:" + s.id])), all = P.shots.reduce((f, s, k) => f + s.len + (k < P.shots.length - 1 && s.join.kind === "flow" ? s.join.len : 0), 0);
    const go_ = () => $("#bAll"), bad = tried && $("#status").classList.contains("bad");
    if (page.busy()) return { n, id: "busy", bar: true, say: [says.busy], live: () => $("#status").textContent };
    if (refs.some((r) => page.stateOf(r) !== "ok")) return { n, id: "render" + bad, bar: true, act: go_, show: () => click(go_), live: bad ? () => $("#status").textContent : null,
      say: bad ? ["That didn't render. Here is what was said about it. Press ", press, " to try again."] : ["That's everything. Press ", press, " to make it."] };
    if (!played) return { n, id: "end", bar: true, last: true, act: () => $("#view .cap .pp:not(.pp0):not(.loopbtn)"), say: [says.end(Math.round(all / 24))] };
    return { n, id: "seen", bar: true, done: true, say: says.seen };
  }
  // a prompt with what is different from another lit up, word by word: [text, {lit}, text ...]
  function changed(from, to) {
    const A = from.split(/(\s+)/), Z = to.split(/(\s+)/), L = Array.from({ length: A.length + 1 }, () => new Array(Z.length + 1).fill(0));
    for (let i = A.length - 1; i >= 0; i--) for (let j = Z.length - 1; j >= 0; j--) L[i][j] = A[i] === Z[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const lit = new Set(); let i = 0, j = 0;
    while (j < Z.length) if (i < A.length && A[i] === Z[j]) { i++; j++; } else if (i < A.length && L[i + 1][j] >= L[i][j + 1]) i++; else lit.add(j++);
    const q0 = Z.findIndex((w) => /^["“]/.test(w)), q1 = Z.findIndex((w, k) => k >= q0 && /["”]$/.test(w));   // a line said is one change, whole
    if (q0 >= 0 && [...lit].some((k) => k >= q0 && k <= q1)) for (let k = q0; k <= q1; k++) lit.add(k);
    Z.forEach((w, k) => { if (!w.trim()) { if (lit.has(k - 1) && lit.has(k + 1)) lit.add(k); else lit.delete(k); } });   // a space only between two that are
    const out = []; Z.forEach((w, k) => { const on_ = lit.has(k), last = out[out.length - 1]; if (last && last.lit === on_) last.text += w; else out.push({ text: w, lit: on_ }); });
    return out;
  }
  let copied = null;   // the step whose prompt was copied last
  document.addEventListener("copy", () => { if (step && step.copy) copied = step.copy; });
  // Comfy is opened by its address on the network, and there a browser has no clipboard for a page to write to: the older way, from a box of its own
  function copyOut(text) { const was = document.activeElement, t = el("textarea", { style: "position:fixed;left:0;top:0;opacity:0" }); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); if (was && was !== document.body) was.focus({ preventScroll: true }); }
  document.addEventListener("copy", () => { if (step && step.id === "copy" && typing(() => $("#insp .fld.words"))) { const t = document.activeElement; if (t.selectionEnd - t.selectionStart > t.value.length / 2) keep({ read: [...(mark().read || []), "copy"] }); } });
  // what a step needs is behind the library: back from there first
  function now() {
    const s = here(), at = () => $('#binp .tabs [data-tab="film"]');
    if ((s.in || []).includes("bin") && lay.binTab === "lib") return { n: s.n, eg: s.eg, id: "library", say: ["Go back to this film's cards."], act: at, show: () => click(at) };
    s.note = !s.bar && !s.hello && !s.quiet;
    return s;
  }
  let lastKey = 0, played = false, tried = false;   // tried: a render was asked for here, so what is said in red is about it
  document.addEventListener("input", () => { lastKey = Date.now(); }, true);
  document.addEventListener("click", (e) => { if (step && step.last && e.target.closest("#view .cap .pp:not(.loopbtn):not(.mutebtn)")) played = true; if (e.target.closest("button") && /^Render/.test(e.target.closest("button").textContent)) tried = true; }, true);

  // ---- its strip under the top bar, and the rings
  let strip = null, fx = null, drawn = "", step = null;
  // every panel, lane and kind of card is open while it runs, and as they had it afterwards: kept with the layout, so closing the page loses nothing
  const FOLDS = { bin: false, insp: false, tl: false, lanes: {}, kfold: {}, hideShy: false, tlH: null, spoken: true }, fresh = (k) => JSON.parse(JSON.stringify(FOLDS[k]));
  function unfold() { const was = JSON.stringify(Object.keys(FOLDS).map((k) => lay[k] || null)); for (const k in FOLDS) lay[k] = fresh(k); return JSON.stringify(Object.keys(FOLDS).map((k) => lay[k] || null)) !== was; }
  function open() {
    if (!lay.before) { lay.before = {}; for (const k in FOLDS) lay.before[k] = lay[k] === undefined ? fresh(k) : lay[k]; if (TUTS[which()].launch) { lay.before.sentView = !!lay.sentView; lay.sentView = false; } }
    lay.tools = "basic"; page.applyTools();   // for this film; the choice they made is kept as it was, and is back when this is over
    unfold(); page.keepLay();
    if (lay.binTab !== "film") lay.binTab = "film";
    strip = el("div", { id: "tut" }); fx = el("div", { id: "tutfx" }); drawn = "";
    $("#top").after(strip); document.body.append(fx); $("#app").classList.add("tut");
    page.applyLay(); page.draw();
    if (TUTS[which()].watch && W().steps[stepAt()]) stand(stepAt());
  }
  function restore() {
    Object.assign(lay, lay.before); delete lay.before;
    lay.tools = H3P.has("sb.tools") ? H3P.pref["sb.tools"] : null;
    page.applyTools(); page.applyLay(); page.keepLay(); page.draw();
    if (!lay.tools && !browsing()) page.askTools();   // someone new, after what is shown first
  }
  function close() { stop(); if (unhushed) { unhushed = false; page.player.mute(null); } for (const h of document.querySelectorAll("#tuthello, #tutend")) h.remove(); strip.remove(); fx.remove(); strip = fx = null; $("#app").classList.remove("tut", "tutbar"); barred = false; }
  // what it is for, in a window before the first line (the owner's words)
  function hello() {
    const T = TUTS[which()], go_ = el("button", { class: "go", text: T.go || "Let's make one", onclick: () => keep({ read: [...(mark().read || []), "hello"] }) });
    document.body.append(el("div", { id: "tuthello", class: "tutwin" }, el("div", { class: "dlg" },
      el("div", { class: "dhead" }, el("h2", { text: T.title }), must() ? null : el("button", { class: "x", text: "✕", title: "Not now", onclick: stopNow })),
      ...(T.words ? T.words.map((t) => el("p", { text: t })) : [el("p", { text: "In this tutorial you'll learn:" }), el("ul", {}, ...T.learn.map((t) => el("li", { text: t })))]),
      T.end ? el("p", {}, ...T.end.map((t) => (typeof t === "string" ? t : el("i", { text: t[0] })))) : null,
      el("div", { class: "dfoot" }, el("span", { class: "grow" }), go_))));
    go_.focus();
  }
  // a step that is only read is over when they say so, right where it is read
  const past = (s) => { if (!on()) return; if (s.after) s.after(); keep({ read: [...(mark().read || []), s.next] }); };
  function gotIt(s) { const n = el("button", { class: "gotit", onclick: () => { if (n.classList.contains("on")) return; n.classList.add("on"); setTimeout(() => past(s), 360); } }, el("i"), "Got it"); return n; }
  function paint(s) {
    const h = $("#tuthello"); if (h) h.remove();
    if (s.hello) hello();
    strip.textContent = "";
    for (const n of fx.querySelectorAll(".note")) n.remove();
    const words = (q) => q.filter(Boolean).map((x) => (typeof x === "string" ? x : el("b", { class: x.kind || "", text: x.text }))), eg = [s.eg || ""].flat();
    const said = [el("div", { class: "say" }, ...words(s.say)),
      s.eg ? el("div", { class: "eg" }, el("div", { class: s.copy ? "brief" : "" }, ...eg.map((x) => (x.lit ? el("mark", { text: x.text }) : x.text || x)))) : null, s.live ? el("div", { class: "live" }) : null];
    const press = [s.watch > 0 ? el("button", { text: "Back", onclick: () => advance(s.watch, -1) }) : null, s.watch != null ? el("button", { class: "gotit", text: s.press || "Show me", onclick: () => advance(s.watch, 1) }) : null,
      s.copy ? el("button", { class: "copy", text: copied === s.copy ? "Copy again" : "Copy", onpointerdown: (e) => e.preventDefault(), onclick: () => copyOut(s.text || s.eg) }) : null,
      s.show ? el("button", { class: "how", text: "Show me", onclick: () => play(step) }) : null,
      s.next && s.look ? gotIt(s) : s.next ? el("button", { class: "go next", text: "Next", onclick: () => { if (s.next === "blur") document.activeElement.blur(); else past(s); } }) : null,
      s.offer ? el("button", { class: "offer", title: `Save ${s.offer.name}.jpg to your computer`, onclick: () => hand(s.offer) }, el("img", { src: picURL(s.offer.pic), draggable: "false" }), "No picture? Save this one") : null,
      s.done ? el("button", { class: "go", text: "Done", onclick: ending }) : null, el("span", { class: "grow" }),
      el("span", { class: "dots" }, ...Array.from({ length: TUTS[which()].steps }, (_, k) => el("i", { class: k + 1 < s.n ? "past" : k + 1 === s.n ? "now" : "" })))].filter(Boolean);
    const out_ = must() ? null : el("button", { class: "x", text: "✕", title: TUTS[which()].launch ? "Close" : "Stop for now. It stays in Tutorials, where you left it", onclick: stopNow });
    if (s.note) fx.append(el("div", { class: s.wide ? "note wide" : "note" }, out_, ...said, s.rows ? el("div", { class: "rows" }, ...s.rows.map(([k, v]) => el("div", {}, el("b", { text: k }), el("span", {}, ...words([v].flat()))))) : null, s.then ? el("div", { class: "say then" }, ...words(s.then)) : null, el("div", { class: "press" }, ...press)));
    if (s.bar) strip.append(el("div", {}, ...said.filter(Boolean)), ...press, out_);
    if ($("#app").classList.toggle("tutbar", !!s.bar) !== barred) { barred = !!s.bar; page.applyLay(); page.draw(); }
  }
  let barred = false;
  function rings(s) {   // on what they are on now: everything moves as the film grows
    const veil = $("#veil").classList.contains("open"), over = $("#veil2").classList.contains("open") || !!shelf || !!$("#tutend"), note = fx.querySelector(".note");
    const covered = (n) => veil && !((n = n.within || n).nodeType && ($("#dlg").contains(n) || strip.contains(n)));   // by a window it isn't in
    // up: a text box's name sits on its top edge, and is part of it
    for (const [k, find] of [["act", !inHand && s.act], ["also", !inHand && s.also], ["goal", s.goal], ["look", s.look]]) {
      const n = (find && find()) || null, own = !!n && !!note && !!n.nodeType && note.contains(n), r = n && n.getBoundingClientRect(), far = (k === "act" || k === "look") && r ? out(n) : 0, hid = !r || !r.width || own || over || covered(n) || running || acting || !!far;
      if (n && !own && (k === "act" || k === "look")) reach(n, far);
      let g = fx.querySelector(".ring." + k); if (!g) fx.append(g = el("i", { class: "ring " + k }));
      g.style.display = hid ? "none" : "";
      g.classList.toggle("on", inHand);
      if (!hid) { const m = k === "goal" && r.width < 400 && r.height > 300 ? -5 : 4, up = n.matches(".fld") ? 8 : 0; Object.assign(g.style, { left: r.left - m + "px", top: r.top - m - up + "px", width: r.width + 2 * m + "px", height: r.height + 2 * m + up + "px" }); }
      if (k !== (s.look ? "look" : "act")) continue;
      g.classList.toggle("still", !!s.dim);
      if (!note) continue;
      const at = (s.by && s.by()) || (own ? null : n), q = at && at.getBoundingClientRect();
      for (const x of note.querySelectorAll(".next, .copy")) x.classList.toggle("now", x === n);
      note.style.display = over || inHand || acting || far || (at && covered(at)) ? "none" : "";
      if (!held || !note.dataset.side) beside(note, at, q);
    }
  }
  let held = false;   // the mouse is down: a line doesn't move off while something is dragged by it
  for (const [t, on_] of [["pointerdown", true], ["pointerup", false], ["pointercancel", false]]) window.addEventListener(t, () => { held = on_; }, true);
  // where the line goes: next to the panel, window or list that what it is about is in, so it is never over the rest of that; on the timeline, over it
  function beside(n, at, r) {
    const inside = (q) => { const m = at && (at.within || at), p = m && m.closest && m.closest(q); return p ? p.getBoundingClientRect() : null; }, keepIn = (v, a, z) => Math.max(a, Math.min(z, v));
    const list = inside("#newmenu"), win = inside("#dlg"), box = win || inside("#inspp"), bin = inside("#binp"), edge = box ? Math.min(r.left, box.left + 12) : 0;
    // past: what it is to the right of, where that is its side: the cards, a window's right half, a bar with room after it, so the shots over it are in sight
    const past = !r ? 0 : win && r.left > (win.left + win.right) / 2 ? win.right : bin ? bin.right : inside("#lanes") ? r.right + 6 : 0, room = innerWidth - past - 34;
    const top = r && !win && r.bottom <= $("#top").getBoundingClientRect().bottom, side = !r ? "" : list || top ? "under" : past && room > 300 ? "right" : box && edge > 300 ? "left" : "over";
    n.style.maxWidth = side === "left" ? edge - 40 + "px" : side === "right" ? room + "px" : "";
    const w = n.offsetWidth, h = n.offsetHeight, level = r && keepIn(r.top - 4, 54, innerHeight - h - 12);
    const [x, y] = { "": () => [(innerWidth - w) / 2, (innerHeight - h) / 2], left: () => [edge - w - 28, level], right: () => [past + 22, inside("#lanes") ? keepIn(r.top + r.height / 2 - h / 2, 54, innerHeight - h - 8) : level], under: () => [list ? list.left : keepIn(r.left + r.width / 2 - w / 2, 12, innerWidth - w - 12), Math.min((list || r).bottom + 20, innerHeight - h - 8)],
      over: () => [keepIn(r.left + r.width / 2 - w / 2, 12, innerWidth - w - 12), Math.max(54, (inside("#lanes") ? Math.min(r.top, $("#track").getBoundingClientRect().top) : r.top) - h - 28)] }[side]();
    n.dataset.side = side; Object.assign(n.style, { left: x + "px", top: y + "px" });
    if (r) n.style.setProperty("--at", (side === "left" || side === "right" ? keepIn(r.top + Math.min(r.height / 2, 40) - y, 18, h - 18) : keepIn((list || r).left + (list || r).width / 2 - x, 24, w - 24)) + "px");
  }
  // a panel too short for what is in it: it is brought into sight, until they scroll it themselves; from then on, which way it is
  let theirs_ = false, went = 0;
  const holder = (n) => { if (!n || !n.nodeType) return null; const v = n.closest(".sv"), a = n.getBoundingClientRect(), q = v && v.getBoundingClientRect(); return q && (a.bottom > q.bottom || a.top < q.top) && a.height < q.height ? v : n.closest("#insp, #bin"); };   // .sv scrolls inside the panel
  function out(n) {
    const p = holder(n); if (!p) return 0;
    const a = n.getBoundingClientRect(), q = p.getBoundingClientRect(); if (!a.width) return 0;
    const m = a.height > q.height - 16 ? 40 : a.height; return a.top + m > q.bottom - 4 ? 1 : a.bottom - m < q.top + 2 ? -1 : 0;
  }
  function bring(n) { const p = holder(n), a = n.getBoundingClientRect(), q = p.getBoundingClientRect(); p.scrollTo({ top: p.scrollTop + a.top - q.top - Math.max(12, (q.height - a.height) / 2), behavior: "smooth" }); }
  function reach(n, far) {
    let c = fx.querySelector(".further");
    if (far && !theirs_ && Date.now() - went > 700) { went = Date.now(); bring(n); }
    if (!far || !theirs_ || running) { if (c) c.remove(); return; }
    if (!c) fx.append(c = el("button", { class: "further", onclick: () => { theirs_ = false; went = 0; } }));
    const q = holder(n).getBoundingClientRect(); c.textContent = far > 0 ? "▼ Further down" : "▲ Further up";
    Object.assign(c.style, { left: q.left + q.width / 2 - c.offsetWidth / 2 + "px", top: (far > 0 ? q.bottom - c.offsetHeight - 10 : q.top + 10) + "px" });
  }
  for (const t of ["wheel", "touchmove"]) window.addEventListener(t, (e) => { if (strip && e.target.closest && e.target.closest("#insp, #bin")) theirs_ = true; }, { capture: true, passive: true });
  window.addEventListener("pointerdown", (e) => { if (strip && (e.target.id === "insp" || e.target.id === "bin")) theirs_ = true; }, true);   // its scroll bar
  function tick() {
    const run = on();
    if (run && !strip) { saved = copied = null; played = tried = false; open(); } else if (!run && strip) close();
    if (!run && lay.before && page.P()) restore();
    if (strip) {
      step = now();
      if (step.seen && !mark().read.includes(step.seen)) keep({ read: [...mark().read, step.seen] });
      const k = JSON.stringify([page.P().id, step.id, step.say, !!step.show]);
      // a panel this step needs never stays folded; with a new line, everything folded meanwhile is open again
      if ((k !== drawn || (step.in || []).some((x) => lay[x])) && unfold()) { page.applyLay(); page.draw(); step = now(); }
      if (k !== drawn && step.letGo && document.activeElement.matches("#insp textarea")) document.activeElement.blur();
      if (k !== drawn && step.fill) step.fill();
      if (k !== drawn) { drawn = k; stop(); theirs_ = false; went = 0; paint(step); }
      const l = step.live && $("#tut .live, #tutfx .note .live"); if (l && l.textContent !== step.live()) l.textContent = step.live();
      rings(step); requestAnimationFrame(tick);
    } else setTimeout(tick, 200);
  }

  // ---- Show me: a hand does it over the page, on copies. Any press or key stops it
  let running = null;
  function stop() { const r = running; running = null; if (r) { r.off = true; for (const a of r.moves) a.cancel(); for (const n of r.made) n.remove(); const h = strip && $(".how"); if (h) h.disabled = false; } }
  async function play(s) {
    stop(); if (!s || !s.show) return;
    const from = $(".how").getBoundingClientRect();
    const r = running = { moves: [], made: [], x: from.left + from.width / 2, y: from.top + from.height / 2 };
    r.hand = put(el("i", { class: "hand", style: `left:${r.x}px;top:${r.y}px` })); $(".how").disabled = true;
    try { await s.show(); await wait(250); } catch (e) { if (!r.off) throw e; }
    if (running === r) stop();
  }
  const put = (n) => { running.made.push(n); fx.append(n); return n; };
  const live = (r) => { if (r.off) throw new Error("stopped"); };
  async function move(n, frames, ms) { const r = running, a = n.animate(frames, { duration: ms, easing: "cubic-bezier(.45,.05,.3,1)", fill: "forwards" }); r.moves.push(a); await a.finished; live(r); }
  const pause = async (ms) => { const r = running; await wait(ms); live(r); };
  const mid = (n) => { const q = n.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; };
  const go = async (to, ms, along) => {   // the hand there, and what it carries with it
    const r = running, a = { left: r.x + "px", top: r.y + "px" }, z = { left: to.x + "px", top: to.y + "px" };
    await Promise.all([move(r.hand, [a, z], ms), along ? move(along, [{ transform: "none" }, { transform: `translate(${to.x - r.x}px, ${to.y - r.y}px)` }], ms) : null]);
    r.x = to.x; r.y = to.y;
  };
  const tap = () => move(running.hand, [{ scale: 1 }, { scale: 0.72 }, { scale: 1 }], 320);
  async function click(find) {
    const n = find(); if (!n) return;
    const q = n.getBoundingClientRect(); await go(mid(n), 750); await tap();
    await move(put(el("i", { class: "hit", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` })), [{ opacity: 1 }, { opacity: 0 }], 600);
  }
  async function pull(a, z) {
    const n = a(), to = z(); if (!n || !to) return;
    const q = n.getBoundingClientRect(); await go(mid(n), 650);
    await move(running.hand, [{ scale: 1 }, { scale: 0.72 }], 160);
    const g = n.cloneNode(true); g.removeAttribute("id"); g.classList.add("ghost"); Object.assign(g.style, { left: q.left + "px", top: q.top + "px", width: q.width + "px", height: q.height + "px" }); put(g); fx.append(running.hand);
    const t = to.getBoundingClientRect(); await go(t.height > 300 ? { x: t.left + t.width / 2, y: t.top + 130 } : mid(to), 1100, g);
    await move(running.hand, [{ scale: 0.72 }, { scale: 1 }], 160);
    await move(g, [{ opacity: 0.95 }, { opacity: 0 }], 450);
  }
  async function stretch(find, whole, px) {   // an edge pulled out, on an outline of what it belongs to
    const n = find(), w = whole(); if (!n || !w) return;
    const q = w.getBoundingClientRect(); await go(mid(n), 750); await move(running.hand, [{ scale: 1 }, { scale: 0.72 }], 160);
    const g = put(el("i", { class: "hit", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` })); fx.append(running.hand);
    await Promise.all([go({ x: running.x + px, y: running.y }, 1300), move(g, [{ left: q.left + "px", width: q.width + "px" }, { left: q.left + Math.min(0, px) + "px", width: q.width + Math.abs(px) + "px" }], 1300)]);
    await move(running.hand, [{ scale: 0.72 }, { scale: 1 }], 160); await move(g, [{ opacity: 1 }, { opacity: 0 }], 450);
  }
  async function type(find, text) {
    const n = find(); if (!n) return;
    const q = n.getBoundingClientRect(); await go({ x: q.left + 40, y: q.top + 24 }, 750); await tap();
    const t = put(el("div", { class: "typed", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` })); fx.append(running.hand);
    for (let k = 1; k <= text.length; k++) { t.textContent = text.slice(0, k); await pause(32); }
    await pause(1100); await move(t, [{ opacity: 1 }, { opacity: 0 }], 350);
  }
  for (const t of ["pointerdown", "keydown"]) window.addEventListener(t, (e) => { if (running && !(e.target.closest && e.target.closest(".how"))) stop(); }, true);

  // one that isn't made yet: its card says so, and there is nothing on it to press
  const SOON = { offer: "Take control of how shots join", what: "Advanced continuity", pics: ["pizzeria", "zara", "scooter", "mansion"],
    learn: ["How much of each shot a bridge overlaps, and when to change it", "How to carry a movement all the way through a join", "How to open a shot like any shot before it"] };

  // ---- the tutorials' own page, over the storyboard: all of them, how far each has been taken, and what each comes to. At #tutorials, so the browser's Back leaves it
  let shelf = null;
  const browsing = () => location.hash === "#tutorials";
  function browse(open_) { if (open_ === browsing()) { shelve(); return; } if (open_) location.hash = "tutorials"; else { history.replaceState(null, "", location.pathname + location.search); shelve(); } }
  const putAway = () => { browse(false); if (!lay.tools && !on()) page.askTools(); };   // someone new who only had a look still has a toolset to pick
  function shelve() {
    if (shelf) { shelf.remove(); shelf = null; }
    if (!browsing()) return;
    stop();
    const tile = ([id, T]) => {
      const t = tuts()[id] || {}, half = !!t.film, btn = (text, fn, cls) => el("button", { class: cls || "", text, onclick: fn });
      const over = async () => { if (await page.ask(`Start “${T.title}” over? The film you have in it so far is deleted.`, { yes: "Start over" })) start(id, true); };
      return el("div", { class: "tile", "data-tut": id }, el("div", { class: "pics" }, ...T.film.cards.filter((c) => c.pic || c.vid).map((c) => (c.vid ? el("video", { src: `/h3royale/page/tutorial_${c.vid}.mp4`, muted: true, preload: "metadata" }) : el("img", { src: picURL(c.pic), class: c.kind, draggable: "false" })))),
        el("div", { class: "in" }, el("div", { class: "hd" }, el("h3", { text: T.offer }), half ? el("span", { class: "st half", text: "Part way" }) : t.done ? el("span", { class: "st done", text: "✓ Done" }) : null), el("div", { class: "what", text: T.what }), el("ul", {}, ...T.learn.map((x) => el("li", { text: x }))),
          el("div", { class: "acts" }, btn(half ? "Continue" : t.done ? "Do it again" : "Start", () => start(id), "go"), half ? btn("Start over", over) : null, el("span", { class: "grow" }), T.theirs ? null : btn("Open the finished film", () => look(id)))));
    };
    shelf = el("div", { id: "tutshelf" }, el("div", { class: "wrap" }, el("div", { class: "top" }, el("h2", { text: "Tutorials" }), el("span", { class: "grow" }), el("button", { text: "Back to your film", onclick: putAway })), el("button", { class: "cardsway", onclick: page.cards }, el("b", { text: "What each card does" }), el("span", { class: "dim", text: "Every kind of card, with an example" })), el("button", { class: "cardsway", onclick: () => start("how", true) }, el("b", { text: "What this tool adds to your prompts" }), el("span", { class: "dim", text: "And how to change it or take it out" })), el("div", { class: "tiles" }, ...Object.entries(TUTS).filter(([, T]) => !T.launch).map(tile),
      el("div", { class: "tile soon" }, el("div", { class: "pics" }, ...SOON.pics.map((p) => el("img", { src: picURL("soon" + p), draggable: "false" }))),
        el("div", { class: "in" }, el("div", { class: "hd" }, el("h3", { text: SOON.offer })), el("div", { class: "what", text: SOON.what }), el("ul", {}, ...SOON.learn.map((x) => el("li", { text: x }))), el("div", { class: "acts" }, el("span", { class: "st", text: "Coming Soon" })))))));
    document.body.append(shelf);
  }
  window.addEventListener("hashchange", () => (browsing() || location.hash === "#cards" ? shelve() : putAway()));   // #cards: the card guide, over this page (cards.js)
  // while it is up, or a window of the tutorial's, no key reaches the film under it
  window.addEventListener("keydown", (e) => { if (!shelf && !$("#tutend")) return; if ($("#veil2").classList.contains("open")) return; if (e.key === "Escape") { if ($("#tutend")) $("#tutend").remove(); else putAway(); } e.stopImmediatePropagation(); }, true);

  tick(); shelve();
  return { on, start, nextShot, browse, browsing, list: Object.entries(TUTS).filter(([, t]) => !t.launch).map(([id, t]) => ({ id, offer: t.offer, what: t.what })) };
};

# Storyboards: one video from several shots

A single render needs none of this. Use it when you want one continuous video that is longer than a single H3 clip, or one where different things happen in different stretches.

> **H3 is Ron Burgundy: if it's in the prompt, it's on the screen.** Every word is read as something to show or hear, whatever it was meant as. "The rain hammers on the tin roof" brings a hammer. "Shot on a 35mm lens" can come back as "35mm" printed in the picture. A voice you only want heard, described by how the person looks, walks into the shot and says the line. Write only what should be seen or heard, and say what happens in every stretch, joins included.

## What you can do with it
- Write a scene as a list of moments, one line each, and get them back as one video with no cuts.
- Cut hard from one moment to the next where you want a cut, and flow everywhere else.
- Give each moment its own length, its own pictures and its own seed.
- Re-roll one moment without rendering the rest again.
- Change what is in the scene partway through, such as a prop, an outfit or the room.

## The idea: two boxes that work together
The H3 Royale Words box has a **prompt** and a **storyboard**.
- **The prompt** holds what is true for the whole video: who is in it, where they are, how the camera sees them, the style. You write it once.
- **The storyboard** holds what happens, one line per piece of the video.
- Put `{beat}` in the prompt at the spot where "what happens" belongs. For each piece, the node sends H3 the whole prompt with that piece's line dropped in where `{beat}` is.

So every piece gets the same who, where and camera, and its own action. If something changes during the video, it belongs in a storyboard line and not in the prompt.

## A complete example
One picture is in the media loader: a photo of the woman.

The prompt:
```
<Subject 1> is the woman in <Picture 1>.
A static, locked-off view of a small kitchen in morning light. <Subject 1> stands at the counter. {beat}
```

The storyboard:
```
> She fills the kettle at the tap and sets it on the stove.
~ She takes a mug down from the shelf and spoons coffee into it.
> She pours the hot water into the mug and stirs it.
```

Each line starts with a marker: `>` is a **shot** and `~` is a **bridge**. A bridge goes between two shots, and the list starts and ends on a shot. A shot straight after a shot is a hard cut.

What H3 is sent for the first piece:
```
<Subject 1> is the woman in <Picture 1>.
A static, locked-off view of a small kitchen in morning light. <Subject 1> stands at the counter. She fills the kettle at the tap and sets it on the stove.
```

What comes back is one video of about 15 seconds: she fills the kettle, gets the mug and the coffee, pours and stirs, with no cut between them. Set mode to plan only to see the pieces and the exact words before anything renders.

## Shots and bridges: what the two markers mean
- A **shot** is rendered by itself, from the pictures and its own words. It knows nothing about the pieces around it.
- A **bridge** is rendered afterwards, between two finished shots. It starts on the last frames of the shot before it and has to arrive at the first frames of the shot after it, so it joins them without a cut.
- Both are real stretches of video with their own action. A bridge is not a quick transition.
- Two shots in a row, with no bridge between them, are a **hard cut**: the picture and the sound change on one frame.
- Nothing is ever made from a bridge, so a long video doesn't wear down as it goes.

What that means when you write:
- A shot starts fresh, so say where the person is and what they are doing, even if the line before already did.
- A bridge knows where it has to end up. Anything that changes the scene, such as writing on a board or putting on a coat, goes in a bridge, and the shot after it carries on with the change in place.
- Give each piece one action, and a length that fits it. Too short and the action is rushed; too long and H3 pads it.

## Without a storyboard
- `shots` on the node: at 0 with a reference video picked, as many shots as it takes to fill that video, the last one cut to fit. Or leave the storyboard empty and set this to 3, and the prompt is sent as it is to three shots with a bridge between each pair. Good for one repeating action held for a long time

## Tuning one piece
Settings go right after the marker, in lowercase, before the words.

```
> 7s She fills the kettle at the tap and sets it on the stove.
~ 11s overlap 22 redraw 17 She walks across the kitchen to the shelf and takes a mug down.
> take 2 She pours the hot water into the mug and stirs it.
```
- `7s` / `158f` this piece's length, in seconds or frames. It snaps to the nearest length H3 can make
- `take 2` another roll of this piece only. The rest comes back from the cache
- `seed 5001` this exact seed for this piece
- `solo` render only this piece, to try it by itself. A bridge brings its two shots
- `overlap 5` / `overlap 22` on a bridge: how many frames it shares with its two shots: 5, 22, 39, 56 …
- `overlap 5 22` on a bridge: 5 frames of the shot before, 22 of the shot after (`overlap 22 5` the other way round). For a join that starts still and silent and ends in movement or sound
- `redraw 17` on a bridge: the shot before renders a 17-frame tail handle past its end, and the bridge draws those frames again itself, after its overlap: 0, 17, 34 … `overlap 22 redraw 17` when a movement has to keep its pace across the join
- With a redraw, what happens at the very end of a shot may land in the frames the bridge after it draws again
- `roll video 2` on a shot: from this shot on, each piece is handed its own stretch of the loader's video 2 (counted from this shot's first frame), not the whole video. `roll video 2 from 48`: from the video's frame 48 on (`guide video 2 0.8 from 48`, `edit video 2 from 48` and `copy audio 1 from 48` too). `-video 2` stops it
- `guide video 2 0.8` on a shot: from this shot on, video 2 steers each piece's layout and camera by its own stretch, at that strength (1 when left out). Under a video card, `guide: edges, people free` (the default: its edges with the people in it left out), `guide: edges`, or `guide: as is` (a video that is already a guide: edges, depth or a pose). `-video 2` stops it
- `edit video 2` on a shot: from this shot on, each piece is its stretch of video 2 remade only where the card's `mask:` line says (`mask: the man in the pirate hat`, followed through the video); the rest of each frame is the video's own. With a card: `edit clip`
- `mask shape: grow 24, feather 8, invert, hide blur 24` under a video card: how that mask is shaped, as the media loader's mask window has it. `grow` widens it (pixels; 16 when left off), `feather` softens its edge, `invert` remakes everything but who it names, `hide blur 24` / `hide invert` / `hide blur_invert 24` hides the area remade in the video H3 is shown (blurred by that many pixels, a negative, or both)
- `size: 480p` under a video card: H3 is handed that video with its short edge at 480 (360p when only its motion matters). Left off: H3's own size, about 768p
- `continue video 2 22` on a shot: the shot opens on the last 22 frames of video 2 (5, 22, 39 ...) and goes on from there. With a card: `continue prev 22`
- `loop` on a last bridge (`~` after the last shot): it arrives back at the first shot, so the film plays round and round. The file ends where shot 1 begins
- Done to the film after rendering, when it is put together again from the cache. Nothing is rendered again:
  - `trim 5 12` on a shot with a hard cut on both sides: the film shows it without its first 5 and last 12 frames
  - `speed 1.5` on a shot with a hard cut on both sides: played at 1.5x (0.25 to 4), its sound at its own pitch
  - `reverse` on a shot with a hard cut on both sides: played backwards, silent
  - `freeze 12 0` on a shot with a hard cut on both sides: its first 12 frames show its 12th frame held, its last 0 the frame before them; the length is the same, silent while held
  - `fade 12 0` on a shot: in from black over its first 12 frames, out to black over its last 0, its sound with it. The fade in goes at a hard cut or the film's start, the fade out at a hard cut or its end
  - `dissolve 12` on a shot after a hard cut: the shot before overlaps its first 12 frames, fading across, the sound crossfading
  - `volume -6` on a shot or bridge: its sound 6 dB down; `mute`: silent
- `draft` on any piece, with the upscale pass on: that piece at its first stage, scaled to the film's size; its second stage isn't made
- `steps 12`, `sampler euler`, `scheduler beta`, `shift 6`, `audio shift 3`: this piece renders with these in place of the node's
- `lora "zara_v2.safetensors" 0.6`: a LoRA at that strength on this piece only (one the node already has takes this strength; 0 takes it off)
- `lora "zara_v2.safetensors" 0.6 picture 1 sound 0 words 1`: how much of it reaches the picture, the sound and the words on this piece (0 to 2; 1 = all of it)
- `lora "zara_v2.safetensors" 0.6 blocks 0-24`: which of H3's 50 blocks it goes onto on this piece (`0-9+40-49` for two stretches; `all`). Blocks or picture / sound / words, not both
- `eta 0.5`, `s noise 0.9`: the sampler's own two numbers on this piece, where its sampler has them
- `pin hold 0.95`, `pin hold sound 0.9`: how clean H3 is shown this piece's pinned and reference pictures and sounds (0 to 1)

## Hard cuts
A bridge flows one shot into the next. Where you want a cut instead, leave the bridge out, or let it overlap one side only.

```
> She fills the kettle at the tap and sets it on the stove.
> A close view of the kettle on the stove as it starts to steam.
~ overlap end She takes a mug down from the shelf and spoons coffee into it.
> She pours the hot water into the mug and stirs it.
```
- `>` straight after `>` a hard cut between the two shots, in picture and sound
- `overlap start` on a bridge: it flows out of the shot before it and ends on a hard cut to the next shot
- `overlap end` on a bridge: a hard cut in from the shot before it, then it flows into the next shot
- `overlap 22 overlap end` either one goes with an overlap of its own
- A side that is cut shares no frames: the pieces follow each other, and changing the shot on that side doesn't render the bridge again.
- A bridge that is cut into (`overlap end`) starts fresh, as a shot does: say where the person is and what they are doing.

## Changing pictures along the way
Pictures stay in play from piece to piece until you say otherwise. By number, as here, or by name with cards (the next section), which is easier once a picture is a person or a place.

```
> She stands at the counter in her dressing gown.
~ She pulls on the coat from the hook by the door.
> image 2 -image 1 She stands at the counter in the coat.
```
- `image 2` hand picture 2 to this piece and every piece after it
- `-image 1` stop handing picture 1 over, from this piece on
- The switch goes on the shot after the change. The bridge before it keeps the old picture and arrives at a shot made from the new one.
- `video 2` / `-video 2` and `audio 4` / `-audio 4` do the same for the media loader's videos and sounds, by the numbers the loader shows. A video brings its paired soundtrack with it; `-audio 1` drops just the soundtrack. Each is handed to H3 whole, and the prompt says what it is for (edit, continue, structure; `fully_copy`, `reference`). H3 takes 3 videos and 3 sounds on their own in a piece
- `pin image 3 first` on a shot: lock picture 3 onto that shot's first frame. Also last, or a frame number. A picture that is only pinned, on no card, is that frame and nothing else: it isn't handed over as a reference unless a line says `image 3`
- `pin image 3 start` on a shot: the shot is framed like picture 3, without the picture being seen. The picture is locked onto the first frame of the head handle, so every shot that has it starts from the same frame. H3 is told it is the shot's first frame, and on a bridge between two such shots that it is the composition. A picture of another shape than the film is cut about its middle to the film's, and that is all H3 is handed of it, on those shots and the bridges at their ends. Such a shot always has that handle, shot 1 included. The sound of every shot's head handle is held silent, so a line isn't started in it and cut off. With the keystone on that shot as well, it starts on shot 1's first frame, people and all, and picture 3 is still the framing it is told to keep. On the page: a place used as that exact framing
- `anchor image 3` / `anchor off` on a bridge: it is told to keep picture 3's framing all the way across, or isn't, whatever its shots do. On the page: the arrow on a place under a shot's or a bridge's words, for that one alone
- `pin image 3 frame 30` on a bridge: lock picture 3 onto a frame the bridge draws itself, counted from the first one it draws (the frames it overlaps are its shots' own)
- `pin source first` on a shot: the source video, starting on that shot's first frame
- `pin audio 4 frame 48` on a shot: the media loader's sound 4, from its start, anchored from that frame on. H3 is steered to it there
- `copy audio 4` on a shot: sound 4 is the sound from that shot on, the recording itself, running on through the pieces after it until it ends or `-audio 4` stops it. Above the first piece, on a line of its own: from the take's first frame
- `copy audio 4 frame 48 -6` on a shot or a bridge: from its frame 48, 6 dB quieter than the file (either can be left out; the level has its sign). Copied sounds play together and can overlap. While one plays it is all the sound there is; H3 makes the sound of the rest. `copied in part` on the line of a piece they leave gaps in, so its words say so
- `song door: audio 3, as it is` above the first piece: a copied recording of anything but music (talk, effects). H3 is told it is copied, and what is heard in it goes in the shot's words
- `roll audio 4` on a shot: sound 4 runs along the take from that shot on (counted from this shot's first frame), and every piece is handed its own stretch of it as `<Audio 4>`, a plain reference. Above the first piece, on a line of its own: from the take's first frame. `-audio 4` stops it. `mix audio 4 frame 48 -8` starts it on that frame of the shot or bridge
- `mix audio 4 -8` on a shot: sound 4 is laid under the finished take's own sound from that shot on, 8 dB below it (0 when the number is left out). H3 never hears it. `mix audio 4 -4` on a later shot changes the level, gliding across the bridge before it; `-audio 4` stops it the same way. Above the first piece, on a line of its own: from the take's first frame

## Cards: a person, a place, a thing, a look or a sound, described once
Optional, above the first line of the storyboard. A card gives a thing a name and says what it is. Put the name on a shot and the node hands that piece the card's pictures and writes its lines into the prompt, with the subject and picture numbers worked out for you.

```
person zara: image 1, 2
  is: a woman in a red coat
  keep: her appearance and clothing
person zara.soaked: image 5
  is: zara, drenched, hair flat
place pier: image 4
thing guitar: image 6
  is: a black electric guitar with white tribal graphics
look night: cold blue light, wet boards, handheld
soundscape harbour: gulls, wind, water against the posts
music score: slow solo piano, sparse

> 5s zara, pier, night, harbour
{zara} walks to the end of {pier}.
~ 3s
> 7s zara.soaked, -night
{zara} climbs out of the water.
```
- `person` / `place` / `thing` and a name, then the pictures it is made of, by the loader's numbers. A thing is a prop, an animal, a creature; with no picture, its `is:` words are all it is, repeated the same in every piece it is on
- `is:` what it is. The node writes `<Subject 1> is a woman in a red coat in <Picture 1> and <Picture 2>.` Write `<Picture>` in the sentence to say where the pictures are named (`is: the woman from the sheet <Picture>`)
- `keep:` what H3 preserves from the pictures. Left off: a person's appearance and clothing, a thing's appearance, a place as shown (so the room a person was photographed in doesn't come along with them)
- `look` and a name, then words. They are added to every piece the look is on: where `{look}` is in the prompt, or after the piece's own words
- `colour: black and white, brightness 10, contrast 20, saturation 120, gamma 1.1, warmth 15` under a look: done to the frames of every piece the look is on, after rendering. Never sent to H3. Any of them can be left out
- `lut: gmic/bw/kodak-tri-x-400.cube, 0.8` under a look: a LUT (a 3D .cube file) at a strength from 0 to 1, left off for all of it. The path is inside the pack's library (its `luts` folder) or the file in Comfy's input folder. Done after the colour settings and before black and white; never sent to H3
- `soundscape` and a name, then words: what the place sounds like, with no voices in it. They go where `{soundscape}` is in the prompt, or under `overall_soundscape:` (made at the end if the prompt has none)
- `music` and a name, then words: a score laid over the scene. Where `{music}` is, or under `non_diegetic_music:`. `{music}` with no music on is `N/A`, H3's word for none
- `voice: audio 3, hoarse` under a person: a sample of their voice from the loader, and anything to say about it. It goes along only in the pieces where they speak, which is where the words give them a speaker label ahead of a line: `{zara} (S1) says, <d>[English] Hi.</d>`. There the node hands the sample over, writes its definition and retention lines, and puts `<Subject 1>'s voice is the voice in <Audio 3>, hoarse.` ahead of the sentence she first speaks in
- `{task}` in the prompt is the kind of job in H3's words, from what the piece is handed: `[reference generation]`, with `+ audio reference` where a voice goes along
- On a shot: names go on the marker's own line, after the settings, with commas between them. The words start on the next line
- A card stays on, through bridges too, until `-zara` takes it off
- `{zara}` in the words or the prompt is her subject tag in that piece
- `zara.soaked` is a variant: it takes zara's place while it is on, one variant at a time. `-zara.soaked`, or `zara` again, gives her back. It uses zara's pictures, description and keep line where it has none of its own
- `lora grimy: grimy_v2.safetensors, 0.8` a LoRA card: on the pieces whose line names it (`grimy`), until `-grimy`, bridges included
- `also zara.soaked` puts that variant on beside the look of her that is on: two of her in one piece, each a subject of its own. `{zara.soaked}` in the words is that one, `{zara}` is zara herself (`also voice zara.soaked`: heard, not seen)
- On the page, typing the name of a card with variants brings the one it last had before that shot (Settings: Typing a name adds). The arrow on a card under a shot's words swaps its variant on that shot. A variant dragged onto a shot its card is on goes on beside it, for two of them in the shot: write `zara` and `zara.soaked` for which is which
- `goes with: zara` under a LoRA card: on every piece where zara (or one of her variants) is seen, not where she is only heard. A LoRA card that goes with `zara.soaked` takes over while the variant is on
- `picture: 0.5` / `sound: 0` / `words: 0` under a LoRA card: how much of it reaches each side (1 leaves it alone; needs the H3 Modality LoRA Loader pack)
- `blocks: 0-24` under a LoRA card: which of H3's blocks it goes onto (not together with the three above)
- `lora: zara_v2.safetensors, 0.8` under a person, place, thing, look or camera still reads: the same as a LoRA card that goes with it
- `refmod: Mira v2, look 0.8, voice 1` under a person: a RefMod from the stack wired into the box's mods input, by its name in the RefMod library, for her look, her voice or both (neither said: all it has), each at a strength (up to 1; above 1 it is handed over again at what is left over). Under a place, a thing or a picture card: its look. A sound or video card can be a RefMod and nothing else: `sound narr:` with `refmod: Mira v2, voice 1` under it. It is handed only to the pieces its card is on, the look where the card is seen and the voice where the person speaks (a `voice:` sample comes first, and never under a copied song), and the card's lines are written as with a picture, a video or a sample: a look made from several pictures is a `<Video n>`, from one a `<Picture n>`, a voice an `<Audio n>`, numbered after the piece's own media. A RefMod in the stack that no card names still goes to every piece
- On the page, wherever a card takes a picture, a video or a sound, the layers button beside the folder picks a RefMod from the library instead (shown while the Fantastic H3 Prompt Builder pack has any): a character's, place's or thing's pictures, a character's voice, a picture card, a sound card or a video card. It sits on the card as a tile with its name; one with a look and a voice gives a character both. Look strength and Voice strength are under it (Advanced in Basic). A RefMod is not a file, so it has no crop or part to choose, can't be a place's exact framing, and a sound or video card that is one offers only the bar uses that hand it over as a reference. A change to a card's RefMod renders only the clips that card is on again
- A card's pictures are handed only to the pieces the card is on. A picture on no card goes by its number: `image 2`, `-image 1`, and `start: image 1, image 2` for which of those the take starts with (left off: all of them)
- The storyboard page (`/h3royale/storyboard` on your Comfy) writes all of this for you: cards are made in its bin and dragged onto shots. It also writes H3's six-section layout around every shot, turns words in quotation marks after "says" into spoken lines, and closes the line with "stops talking" in a shot where only one person speaks
- On the page, click a picture on a card or on a frame to crop it (drag on it), turn it, mirror it or cap its size. Click a person's video to choose its part, crop or mirror it, and Trim beside a voice to choose its part. On a sound or video card, Choose its part opens it in a window: drag the handles under it to choose the part H3 is handed, and on a video drag on its picture to crop it. Everything shows as H3 will get it; the same file set up two ways is two pictures, videos or sounds to H3
- On the page, the viewer plays the clips' takes (⏮ beside its play button: from the film's start) with everything done to them after rendering, as Print Film will have it. A clip not rendered yet shows its words and its cards' pictures, with the recording or the music laid under it playing. Drag the triangles above a shot's corners for a fade, from its bottom corners into the shot to hold a frame over its start or end (the shot keeps its length), and drag a cut sideways for a dissolve. Volume, Speed, Backwards and Trim are in the shot's panel, under After rendering; black and white, the colour settings and a LUT on a look card. A look card's LUT comes from Browse the library (film stocks, black and white, grades: moving over a name or through the list with the arrow keys shows it in the viewer at once, a click or Enter keeps it), or from + File (the computer; the folder beside it: Comfy's folders); one made for camera log footage, or that isn't a 3D .cube, is refused with the reason. The viewer always shows the film where the marker is: clicking a block puts the marker on its first frame, selecting a card puts it on a shot the card is on, clicking the ruler puts it there, and Space plays from it. Use this frame takes the frame under the marker
- On the page, the cards are in two tabs. In this film: + New makes any kind of card. Moving over a kind says what it does, and What are these for? opens the guide to all of them. Its window has everything to fill in for it and every choice of how it's used; nothing is made until Add to film is pressed. A character's, place's or thing's window has + Variant too, for the variants it starts with. A place's window also has Create a picture from a description, beside + Pictures of the place: describe it there, and four pictures are rendered once the card is added. They pop up on its card; click one to go through them large and choose. The rest fold away under Pictures to choose from, and Create on the card makes others. The card then opens in the details, with its colour. A look's window shows its After rendering settings on a picture as they are changed. A sound or video card starts the way it was set there each time it's put on a shot, and its bar can be changed for its own shots; a video with nothing chosen asks. In the list, the box above them finds one by name, a kind's heading folds it away, and the + on it adds one from the library. Library: cards for any film, made there with + New (Save to library, and it is in no film yet) or kept with Save to library on a card's panel, found the same way; click one to see or change it in the details (a change is kept in the library), + Variant there gives it a variant, listed under it, its + adds it to the film, and dragging it onto a shot adds it and puts it there. Pictures, videos or sounds dropped anywhere on the page but a shot become cards: a video or a sound a card each, pictures one card, after asking whether they are a character, a place or a thing (one picture can also be a picture card; its window opens with the picture in it). Dropped on a shot, a picture still goes on that frame and a video or sound onto that shot. Anything dropped on the timeline below a shot or a bridge, in any lane or none, goes on that clip as if dropped on it; files dropped there become cards first. A card's bar is moved by dragging its middle: it lifts and follows the pointer; dropped on a shot or a bridge it goes on that clip, dropped in the lanes it keeps its length (as many shots and bridges, starting on either). Hold Alt as you start the drag to leave the bar where it is and drop a copy
- On the page, a card is on the shots its bar covers. Typing the name of a character, place, thing or picture in a shot's words puts its card on the shot, and the name lights up. The start of a name shows the rest of it faintly after the cursor: Tab writes it. Deleting the name takes the card off (Settings: Deleting a name takes its card off the shot). Names inside quotes are only talk and move nothing. A card taken off by hand stays off while its name is still there: there the name is a plain word, and the shot says so, with Add. The box Sent to every shot, under Whole film at the top of the right panel, goes to every shot and bridge (the timeline's title line shows what is in it): a name typed there puts its card on all of them, and on shots added later. Deleting it takes off what it put on, and leaves the bars you placed and the shots whose own words name the card. Use it for what goes on throughout (`zara dances slowly on a stage in the lounge`), with what changes in each shot's words. A sound's or a video's name is a plain word unless it is in braces: `the man in {clip}`
- On the page, when someone talks in a shot and we also hear their thoughts in it, make a second character for the thoughts, set it to a narrator: heard, not seen, and have that one say the line: `zara says "Where are you heading?" zarathoughts says "Glad I didn't say that out loud." Zara's lips remain completely closed.` With both lines given to the same person, their lips tend to keep moving through the voiceover. Put the same voice sample on both cards to make them sound alike
- On the page, drop files anywhere for new cards, or on any box that takes a file. Several pictures at once: a card each, or one card from all of them
- On the page, a bridge overlaps the end of the shot before it and the start of the shot after: drawn on those shots in the bridge's grey, with a tab above each that is dragged by its outer edge. Its length is dragged by its right edge, as a shot's is. Its panel says how it joins its shots: Smooth join, 22 frames of each (what a new bridge does; 5 of a shot too short for that), Quick join, 5 of each, or Carry a movement through, where the shot before renders a 17-frame tail handle past its end that is never seen, so a movement doesn't slow down at the join (the faint end of the shot's line, under the start of the bridge; drag its handle). The line under each shot is everything it renders: solid where it is seen, faint where it isn't (a tail handle, frames trimmed off). In the written storyboard these are overlap and redraw
- On the page, + shot adds a shot at the end with the cards and length of the selected shot (the last one if none is selected); + empty adds one with no cards. A shot's length can be typed in its panel. Delete removes what is selected
- On the page, shots are moved by dragging them, with the cards on them; a sound that runs along the film (a song, a copied recording) stays where it starts. Hold Alt as you start the drag to drop a copy. Click a shot to select it, Ctrl+click for one more, Shift+click for every shot from the last one clicked, Ctrl+A for all; hold Shift or Ctrl and drag across the timeline's empty space for every shot in a box (a plain drag there scrubs). Shots leaving a place with a cut on both sides close the film up; where a bridge led into or out of them, a blank shot of their length stays, holding the bridges (their words kept, to render again). With a sound or video on the timeline that runs along the film (a copied song, a video handed over stretch by stretch), the film is in time with it (the timeline's line says so) and shots moved or deleted always leave a blank shot, so the shots after them stay where they are against it. A blank shot says why it is there. Dropped on a cut, shots land with cuts on both sides; dropped on a bridge, it leads into them and a new bridge leads out (a trimmed shot gets cuts); dropped on the middle of a blank shot, they take its place and its bridges (in time, what they don't fill stays blank). Delete does the same as moving away; Delete on a blank shot closes the gap. Ctrl+V with a blank shot selected pastes in its place. Ctrl+C copies the selected shots (their words, cards, settings, pictures on frames, seed and takes, so a copy starts out rendered with the same footage, and the bridges between them), Ctrl+X cuts, Ctrl+V pastes after the selected shot or at the end, also into another film (its cards come along; a card of the same name there is used). Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes
- On the page, the timeline's rows are dragged up and down by their names, into any lane; a lane is moved by dragging its title and renamed by double-clicking it. Click a row's name to select it, Shift+click for a range, Ctrl+click for one more (Ctrl+Shift for another range); Group then groups them. A click on a group's name collapses it onto as few lines as its bars need, or expands it (Ctrl or Shift+click selects it; a double-click renames it); Ungroup undoes it, Out takes one card out. A card's variants start in a group with it. None of this changes what renders
- On the page, Whole film at the top of the right panel (or Esc, or a click on the timeline away from any shot, join or bar) shows what every shot shares: the words sent to all of them, the language of the spoken lines, the keystone, then Render settings: a template of them to load or save, the picture's shape and size, the model, steps, what Upscale makes of a take, and the LoRAs. The rest fold under it by their heading (in Basic, in Advanced): Sampling, Upscale, Sound, Shots and bridges, Model files, Reference pictures, Pictures on frames, For review. A long list, as of LoRAs, has a search box in it
- On the page, Sound under Whole film is about the saved video, and nothing is rendered again for it. Save without sound leaves the sound out. Loudness normalization brings it to -14 LUFS, a common loudness for online video: Whole film is one change for all of it, so quiet parts stay quieter than loud ones; Moment by moment brings quiet parts up and loud parts down
- On the page, a video put on a shot asks what it is for. Put someone in it: your character takes the place of someone in the video. A reference for my prompts: write the card's name in curly brackets in a prompt (`she dances like the woman in {clip}`) to say what to use from it; the page adds nothing to your words. Carry on from where it ends: the shot starts on the video's last frames. Follow its layout and camera (Full): the shots keep its framing and camera movement. Each shot under the bar is handed the stretch of the video that falls on it, drawn in the bar: drag the pictures along to choose the part these shots get (each bar has its own), drag the bar by its name to move it to other shots, and drag its ends over more or fewer. The button beside the lane's name shows videos as frames, waveform or both. Preview, at the top of a video's panel, shows the frame of the video at the marker, and follows as you scrub, play, or drag the video along in its bar. Where the video isn't the film's shape, its card and its bar have a button that gives the film the nearest shape to it. Remake only around who they replace leaves the rest of each frame as it was filmed; it goes by the words in Who they replace, needs SAM 3.1 (`sam3.1_multiplex_fp16.safetensors`) in `models/checkpoints`, and adds a little to the render, as that person is followed through every frame first. Put on one shot, the shot takes the video's length (the part its card uses), unless a song or recording runs on over the shots after it, which would lose their place against it. A video longer than one shot can be (15 seconds) asks how much of it: Cover all of it adds the shots it takes with bridges between them, as long as you choose there; Cover all of it in the bar's panel does the same later
- On the page, the cards, the details and the timeline each fold away with the arrow at their corner (or Alt+1, Alt+2 and Alt+3) and are resized by dragging their edge; double-click the edge for its own size. Click a lane's name at the left of the timeline to fold it to one line, and again to open it. The eye beside a row marks it shy, and Hide shy rows hides every shy row. Sizes and folds are kept in this browser; shy rows are kept with your settings in Comfy, and each film reopens where you left it (the marker, what was selected, where the timeline was scrolled). Click or drag along the ruler above the shots, or on the timeline's empty space, to move the marker and scrub (from a small copy of each take Comfy makes the first time, so any frame shows at once); over a cut the ruler shows a break, as no time passes there. The viewer plays round and round unless its ⟲ is off. A card's panel has its name in its heading, changed there; the square at the heading's right is its colour on the page, and on a look, a sound, a video, a LoRA or any card that is only words the square at its left is a thumbnail for the list (click it to pick one). A shot or bridge with settings of its own (steps, a sampler, an overlap, keystone) says own settings on its clip, and its panel lists each under Its own, not the film's, with Put back beside it
- On the page, the button beside Shots at the left of the timeline steps through three ways of showing the clips: their words, pictures (frames of each clip's picked take along it, as an editor shows them), and pictures with the words over them. The pictures follow a trim, a speed, backwards, held frames and a look's black and white; a look's colours and LUT show in the viewer only. A clip with no take yet shows its words. Kept in this browser
- On the page, Basic and Full in the top bar pick the toolset; the page asks the first time it is opened, and keeps it with your settings in Comfy. Full shows every control. Basic shows what every film needs: each panel's other controls are in one Advanced fold at its bottom, overlaps and tail handles aren't shown at all (on the timeline or in a panel), and there is no way to put a picture on a frame (a picture dropped on a shot becomes a card on it). A character's keep level is in Basic. + New offers every kind but Summaries, Pictures and LoRAs. Anything else already set still shows in Basic, on its clip and in its panel, with Put back, and the film is the same in either. Every panel reads the same way down: what H3 needs (the words), what the thing brings (pictures, a file, a voice), what is done after rendering, expert controls, and its actions last. A text box says what to type inside itself until something is typed; hover a control's name for the longer explanation
- On the page, What it is sent, on the top edge of a shot's or bridge's words box, shows what H3 is sent for it, each part tinted by where it came from: your words, a card, H3's own layout, or a sentence the page writes. Hover a part to light up where it came from; click it to go there. Click a part the page writes (a definition or keep line, "stops talking", the task label and the like) to change it or empty it, on that clip or in the whole film. In Full, Send it as written sends the clip exactly as you write it. A changed part shows dashed, the clip says words changed or own prompt, and its panel lists each with Put back (the whole film's are in the film's panel). Changes are written in the storyboard text as `part:` lines, `part shot 2: prompt = "..."` for one sent as written.
- On the page, a cut inside a shot is typed in its words: `at 3s cut to a close-up of zara` (or `3s cut to`, `3.5s, cuts to`). It is sent in H3's form, a line of its own: `[Shot 2] At 00:03.000, the shot cuts to a close-up of <Subject 1>`, numbered on in the shot. The time is how far into the shot it is as the film shows it; the page puts it on H3's clock (a shot after the first renders a 17-frame head handle first, never shown, so 3s there is sent as 00:03.708). A mark on the shot shows where each cut falls, and one past the shot's end is warned about under the words and not made. `Cut to` at the start of a sentence, with no time, is a cut H3 places itself: `[Shot 2] The shot cuts to ...`. With cuts in a shot, each keep line says which of its shots that subject appears in (a place: all of them)
- On the page, Settings at the right end of the top bar holds your own settings, kept in Comfy so they follow you to any browser: Autosave (off: Save appears beside Films, and Ctrl+S does the same), what a new film starts from (the last film's settings, the defaults, or a template), its language, its first shot's length, whether a new shot joins with a bridge or a cut, how bridges join (Full), how many takes Roll makes, what happens when a render finishes, the volume and Start muted (shared with the results page), and time shown as seconds, frames or timecode. Reset layout puts the panels back. Print Film sets the folder Save to folder uses and the file name (`{film}`, `{date}`, `{time}`). Then this Comfy's own: Keep words, the runs and cache folders and sizes, the same as on the results page. Last, On your disk: how big everything the pack keeps is and where it is, with a button that clears it (for the films' takes, the ones that aren't picked), and Remove everything. The player has mute and a volume slider beside Use this frame
- Renders from the page are drafts. Upscale, beside Render, upscales every clip's picked take that isn't upscaled yet; Upscale this take does one. The upscale settings are in the film's panel, under Upscale. Print Film puts the film together first when it has changed since it was last put together

More cards:

```
camera push: Shot on 35mm film.
  move: The camera pushes in at slow speed toward {zara}.
summary act1: A product keynote.
picture palette: image 7
  is: <Picture> is the color palette for the cups.
  keep: weak_reference - only its colors
person data: video 1
  is: an android in a gold tunic
  keep: partially_preserved - only his face
song main: audio 1, sung by zara (her)
song score: audio 2, sung by nobody

> 5s zara, push, act1, palette
> 5s voice zara          heard, not seen; zara again = seen
> 5s main                the recording is the sound; its lines for H3 are written
```

## Videos and sounds from the media loader
The loader's videos and sounds work the way its pictures do: any number loaded, each shot handed the ones it needs, by the numbers the loader shows on its slots. Each is handed to H3 whole, and the prompt says what it is for.

```
video original: video 1
  is: <Video> is the source video for the target video edit.
sound track: audio 1
  is: <Audio> is the synchronized audio track of <Video 1>.
  keep: fully_copy - <Audio> is reused 1:1 as the complete final audio track
sound timbre: audio 3
  is: <Audio> is the voice-timbre reference for <Subject 1> (S1).
  keep: reference - its timbre guides the delivery without copying the signal
start:

> 8s original, track, timbre
The target video is an edited version of <Video 1>. She turns to the window.
> 8s -original, video 2, audio 4
She walks out, paced like <Video 2>, over the music of <Audio 4>.
```
- `video original: video 1` and `sound track: audio 1` are cards for a loader video and a loader sound. Their `is:` and `keep:` lines are sent as typed, with the tag put in for `<Video>` / `<Audio>`. The name on a shot hands it over from there on; `-original` stops
- `video 2` hand video 2 to this piece and every piece after it by its number, with its paired soundtrack if it has one. `-video 2` stop. A video or sound on no card is handed to every piece unless `start:` says which the take starts with (`start: video 1, audio 2`; `start:` with nothing after it, as here: none, so each arrives where a shot names it)
- `audio 4` the same for a sound. `-audio 1` on a paired soundtrack drops the sound and keeps the video
- `<Video 2>`, `<Audio 4>` typed as the loader numbers them. Each piece gets them rewritten to what H3 calls them there
- The loader counts sounds in this order: the soundtracks of videos set to `paired`, then the sounds on their own (a video set to `alone` gives one)
- H3 takes 3 videos and 3 sounds on their own in a piece. More is refused, with the lines to type
- No `keep:` under a video or a sound, no retention line: copy or reference, edit or structure are yours to say
- `copy audio 4` on a shot's line puts the recording itself into the take from that shot's first frame, and the picture is drawn to fit it (lip-sync to a line, a song, a music bed that must not change). It runs on through the shots and bridges after it until the sound ends (then H3 makes the rest) or a later line says `-audio 4`: a musical number in the middle of a scene, with H3's own sound on either side. For one shot only, trim the sound in the loader to that shot's length. On a line of its own above the first shot it starts on the take's first frame
- `roll audio 4` hands each piece the stretch of sound 4 that goes with its frames, as a reference, the way `audio 4` hands the whole of it. H3 hears it and makes the sound itself, so a song comes back as H3's own version. A sound on its own only; when it runs out, the next piece is refused until `-audio 4` stops it. For a song to be heard as it is: `copy audio 4` or `mix audio 4`, and the Music section below
- `mix audio 4` is for a song under a scene where people still talk: H3 makes the scene's own sound (voices, footsteps, the room) and the song is added underneath afterwards, at one steady level below it, no ducking. The level is measured against the whole take, so -8 sits the same under a loud scene as a quiet one. -8 is a background bed under talk; a song over footsteps and street sound wants 0 or above (+4, +6), and one meant to be noticed louder still. `copy audio 4` instead when the picture should move to the song and nobody talks
- `pin audio 4 frame 48` on a shot's line anchors the sound from that frame of the shot on: H3 is steered to it there and still makes the sound itself
- Nothing is fitted to the shot: make a clip the length the shot needs

## Music: music videos, soundtracks and songs in the room
Three ways to put a song in a take, by what the song is doing. The song is a sound in the media loader, cut to start where the take starts and as long as the take (nothing is fitted).

**She sings it: a music video.** The recording is the take's sound, and the picture is drawn to fit it, mouth included.
```
copy audio 1                       above the first piece
retention:   <Audio 1>: fully_copy - <Audio 1> is reused 1:1 as the complete final audio track; it is <Subject 1>'s singing voice and the band behind her.
soundscape:  <Audio 1> only, copied exactly as the complete final audio track.
a shot:      ... singing along to <Audio 1>, her lips matching every word: <d>[English] the line she sings there.</d>
a break:     ... Her mouth stays closed; she does not sing.
```
- Type the lyrics, each line in the piece its time falls in. A line that crosses a join is split across it. Without them the mouth only roughly follows the words, and less the harder the vocal is to make out
- Start the cut about half a second before the first sung word: a word on the take's first frame gets missed
- The pieces can be anywhere: a bridge can sing, and a bridge's warp from one place to the next makes a music-video transition for free
- A number in the middle of a scene: `copy audio 1` on the shot it starts on, `-audio 1` on the shot after it ends. The pieces before and after keep H3's own sound

**It plays over the picture: a soundtrack, nobody talking.** The same `copy audio 1`, with the song as the score. The picture moves to the music.
```
retention:          <Audio 1>: fully_copy - <Audio 1> is reused 1:1 as the complete final audio track: the film's soundtrack over the scene. No one in the scene sings it.
soundscape:         <Audio 1> only, copied exactly as the complete final audio track.
non_diegetic_music: <Audio 1>, the song itself, is the film's soundtrack over the whole scene.
a shot:             ... Her mouth stays closed; no one in the scene sings or speaks.
```
- "Her mouth stays closed" is what keeps a sung song from becoming her lines

**People talk over it, or it plays in the room.** `copy` leaves no room for H3's own voices, so the song goes in afterwards instead.
```
mix audio 1 -8                     above the first piece (or on the shot it should start on)
> mix audio 1 -16 ...              a later shot: quieter under a line, gliding across the bridge before it
mix audio 2 -18 loop               ambience: looped to the film's end
> mix audio 2 -18 loop 240 fade 24 ...   for 240 frames, fading in and out over 24
```
- Nothing about the song in the words: H3 makes the voices, footsteps and room, and the song is laid underneath at one steady level, no ducking
- -8 is a bed under talk; over footsteps and street sound alone a song wants 0 or above (+4, +6)
- With `volume = level` the scene is evened out first and the song goes in after, so it never dips under a line

**Talk and effects from recordings, on the page.** Used as Direct copy, a sound file is the sound where it plays, and the picture is drawn around it.
- Drop it where it should be heard, drag it along, drag an end to shorten it, Alt and drag for a copy. Any number can overlap, each at its own level
- Write what is heard in each shot: `zara says "Get out."`, `ben laughs`, `the door slams`. Type a recorded line word for word
- While one plays, H3 adds nothing: its rain or its voices stop for the length of a door slam. Put your own rain or room sound under the whole shot, or use the effect as an Overlay
- No sound from H3, ticked on a shot or a bridge: only your own sound files are heard there, and it is silent where none plays. In a storyboard typed by hand: `copied only` on its line
- It's music, ticked: who sings it, lyrics, and mouths kept closed where no one does

**Ambience, on the page.** Rain, a street, an empty room: set a sound file to Ambience under Used as, and drag its bar over the shots it should be heard under. A short file is looped without a seam. H3 never hears it. Overlap two by as much as they fade and one passes into the other.

**The spoken lines, on the page.** Click the sound's card, then Find the spoken lines (the first time, it downloads a 1.6 GB speech model). Each shot and bridge then lists what is said in it under its prompt: click a line to put it in, or type its number (`zara says /3`). Correct a misheard word on the card.

- On the page, a film with a song is a music video: Films has New music video, and any film becomes one when a sound card is used as Direct copy with It's music ticked. The wizard (Set up, beside Song on the timeline, or in the film's panel) goes through the song (its file, artist and title, Find lyrics from lrclib.net, their timing against the singing, set by ear with the play button there, the language, which stretch the film covers), Longest clip (15 s unless lowered: every shot and bridge runs as long as that allows, and each cut lands just ahead of a sung line, about half a second, so no line is cut in two; lower it for faster cutting; the strip under the song shows where each one would end, in red where that is inside a line), who is in it and who sings, the places and the look, and how the shots are joined with the words for every one of them; every step can be skipped and Make the film fills the timeline, with ordinary cards and shots. Under the shots the Song lane shows the waveform, the beats as ticks and each lyric line where it is sung: click it to move the marker, drag a line to where it is sung. The Lyrics tab beside the cards lists every line with its time, lit and kept in view as the film plays; click a line to go there, type in it to change its words, ⇥ sets its time to the marker, Paste takes an .lrc or plain lines (new words for the lines there are, in order: a cover), and an .lrc can be dropped on it. A shot or bridge under the song shows the lines sung in it under its words and is sent them as a sung line for whoever of the song's singers is on it (Sung by changes it for that clip; with no one, mouths stay closed). A clip that starts on a sung line, or up to 0.75 s into one, has a red edge and says so; nothing is moved. A deleted shot leaves an empty stretch with Fill it and Close it, and rendering waits while one is open. Where the song runs past the last shot, Add shots to cover it; Auto timeline fills the film or the selected shots again the same way, in one undo. Where nothing is rendered yet, playing the film plays the song

`roll audio 1` is not for music you want heard: H3 hears the stretch and makes its own version of it, so a song comes back as H3's cover, close when the lyrics are typed and loose when they aren't.

## Lengths and joins
Settings on the node. Each is also something an arm line can change.
- `shot seconds = 5` a shot's length when its line doesn't give one
- `bridge seconds = 3` the same for a bridge
- `overlap = 5 | 22` how many frames of each shot a bridge overlaps. 5 for short transitions; 22 for continuous movement that has to keep its pace
- `same seed = on` every shot and bridge renders on the take's seed (off: each piece counts up from it)
- `head handle = off` later shots render from their first shown frame (on: a 17-frame head handle ahead of it, never shown)
- `colour match = off` a bridge's colours aren't eased onto its two shots
- `bridge method = keyframe` a bridge gets its shots as guides and each join is a crossfade (mask: their own frames, plain cuts)

## Keeping the place the same from shot to shot
Each shot is drawn fresh, so a room that is only described in words can come out different each time. Three ways to hold it:
- A picture of the place: wire one in and say so in the prompt. Every piece gets it.
- `keystone = on` on the node (Geiru Keystone, from roycho87's Geiru Context Suite): shot 1's first frame is locked into the hidden start of every later shot, so every shot opens the way shot 1 did. A shot framed like another picture than shot 1 (`pin image 3 start`) keeps its own, unless its line says `keystone on`. For one act in one spot. Off when people move or change and stay changed
- `{still} shows the place and how the camera frames <Subject 1> in it.` a line of its own in the prompt: a frame from the middle of shot 1 is handed to every later piece
- `{still 2} is a bedroom, used as the environment.` the same, starting from a photo: picture 2 goes to shot 1 only, and every later piece gets a frame of shot 1 under the same tag
- `keystone 3` on a storyboard line: that shot opens the way shot 3 did (any shot before it). So a film can go to a second setup and come back to the first: shots 4 and 5 with `keystone 3`, shot 7 with `keystone 6`, shot 8 with `keystone 3` again
- `keystone on` / `keystone off` on a storyboard line: shot 1's, or none, for that shot only
- On the page: `Keystone: every shot opens like shot 1` in the film's panel (Film, or click away from everything) puts one under every shot, those added later too. For any other shot's opening, select that shot and press + New, Keystone. Its card (`keystone3`) goes on later shots like any card: drag it onto one, or stretch its bar, which starts at the shot it comes from (hatched). A shot is on one at a time. Writing `keystone3` in a shot's words does the same, with or without a card made first, and deleting it takes it off; the word is never sent to H3 and keeps up with its shot's number. A shot set by hand stays as it is when the film's tick changes

## When a piece comes out wrong
- Put `take 2` on its line and queue again. Only that piece and the bridges that overlap it render.
- To look at it alone first, add `solo`.
- If a bridge jumps into the next shot, check that its words end where that shot's words begin.
- A full scene with every setting in use and the reason for each: `STORYBOARD_EXAMPLE.md` in the pack.

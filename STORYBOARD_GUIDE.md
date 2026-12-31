# Storyboards written as text

> **All of this was made before the visual storyboard existed.** If you're here to make long-form content, you'll most likely want [the storyboard page](docs/storyboard.md) instead: the same films, on a timeline you can see, with far more to work with. Writing a storyboard as text still works, but it isn't really being developed any more.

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
- `anchor image 3` / `anchor off` on a bridge: it is told to keep picture 3's framing all the way across, or isn't, whatever its shots do.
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
- `goes with: zara` under a LoRA card: on every piece where zara (or one of her variants) is seen, not where she is only heard. A LoRA card that goes with `zara.soaked` takes over while the variant is on
- `picture: 0.5` / `sound: 0` / `words: 0` under a LoRA card: how much of it reaches each side (1 leaves it alone; needs the H3 Modality LoRA Loader pack)
- `blocks: 0-24` under a LoRA card: which of H3's blocks it goes onto (not together with the three above)
- `lora: zara_v2.safetensors, 0.8` under a person, place, thing, look or camera still reads: the same as a LoRA card that goes with it
- `refmod: Mira v2, look 0.8, voice 1` under a person: a RefMod from the stack wired into the box's mods input, by its name in the RefMod library, for her look, her voice or both (neither said: all it has), each at a strength (up to 1; above 1 it is handed over again at what is left over). Under a place, a thing or a picture card: its look. A sound or video card can be a RefMod and nothing else: `sound narr:` with `refmod: Mira v2, voice 1` under it. It is handed only to the pieces its card is on, the look where the card is seen and the voice where the person speaks (a `voice:` sample comes first, and never under a copied song), and the card's lines are written as with a picture, a video or a sample: a look made from several pictures is a `<Video n>`, from one a `<Picture n>`, a voice an `<Audio n>`, numbered after the piece's own media. A RefMod in the stack that no card names still goes to every piece
- A card's pictures are handed only to the pieces the card is on. A picture on no card goes by its number: `image 2`, `-image 1`, and `start: image 1, image 2` for which of those the take starts with (left off: all of them)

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
- `keystone = on` on the node (the same technique as roycho87's Geiru Keystone, used here to make separate shots match): shot 1's first frame is locked into the hidden start of every later shot, so every shot opens the way shot 1 did. A shot framed like another picture than shot 1 (`pin image 3 start`) keeps its own, unless its line says `keystone on`. For one act in one spot. Off when people move or change and stay changed
- `{still} shows the place and how the camera frames <Subject 1> in it.` a line of its own in the prompt: a frame from the middle of shot 1 is handed to every later piece
- `{still 2} is a bedroom, used as the environment.` the same, starting from a photo: picture 2 goes to shot 1 only, and every later piece gets a frame of shot 1 under the same tag
- `keystone 3` on a storyboard line: that shot opens the way shot 3 did (any shot before it). So a film can go to a second setup and come back to the first: shots 4 and 5 with `keystone 3`, shot 7 with `keystone 6`, shot 8 with `keystone 3` again
- `keystone on` / `keystone off` on a storyboard line: shot 1's, or none, for that shot only

## When a piece comes out wrong
- Put `take 2` on its line and queue again. Only that piece and the bridges that overlap it render.
- To look at it alone first, add `solo`.
- If a bridge jumps into the next shot, check that its words end where that shot's words begin.
- A full scene with every setting in use and the reason for each: `STORYBOARD_EXAMPLE.md` in the pack.

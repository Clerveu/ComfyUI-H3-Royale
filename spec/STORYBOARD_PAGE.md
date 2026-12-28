# The storyboard page: development

The working document for a visual front end to the storyboard engine: what it is for, the shape agreed so far, and what has to be established before anything is built. Started 12-14-2026.

## 0. Status
- **Stage:** the first build is in (12-14, section 16): the card language, the page at `/h3royale/storyboard`, the documents, templates and skills in line.
- **Next step:** the order of work in section 18 (the owner, 12-16). The owner keeps using it and reporting friction. Section 7 is the inventory; 7.12 lists what was found and not changed. Section 9 is the older outline and is replaced by 11 to 15.
- **What you see is what renders; only valid things can be done (the owner, 12-17). The page's first rule.** "The *entire point of this entire app is so that nobody needs to even know the storyboard plumbing exists*" (the owner). The page will sit in front of an engine built not to lock anyone in, with a great many options, and the people most drawn to it will know nothing of how it works. So the timeline depicts each thing as it will actually be on screen, given every setting that bears on it, and it only lets a person make configurations the engine can render. Nothing on the timeline can be placed, dragged or set into a state the engine refuses; nobody needs to know why, and ideally nobody notices they were limited. A refusal at render time for something the timeline allowed is a bug in the page.
- **No backward compatibility.** Nothing here has been deployed or finished; everything so far is development. The storyboard text language, the node's fields, the piece and its data form, the cache, the music video page: any of it may change or go. No translators, no old forms kept working.
- **Rearchitecting is open.** If the text language is not the right thing for the engine to be driven by, it changes.
- **What a refactor means here (the owner, 12-14).** Not the engine: how shots are drawn, joined and cached stays. What is open is the scripting language: what is tracked as a variable, how a thing is defined once and swapped in and out, how modular it is.
- **Two buckets (the owner, 12-14).** H3's own functions are surfaced and not policed: the page puts the right media in front of H3 and makes swapping easy, and what the words tell H3 to do with it is the user's business (a sound three times longer than the clip gets whatever a stock H3 workflow gives it). What this pack added is what gets hand-holding, and some of it need not be surfaced unless asked for. A simple surface has to exist beside the full one. Every item in section 7 is to be sorted into one of the two.
- **End to end, from a blank timeline (the owner, 12-14).** Create a shot and get only what a basic shot needs; anything fancier is added to it. Never more on screen than the person needs for what they are doing. The range is one shot, one prompt, no references, up to an hour with a dozen places, fifty people, musical numbers, sound in and out of the scene, and a hand-picked hold on every join. Showing every control at once is as confusing as the written method; giving no easy way to reach and understand them means nobody ever does. The screen will be settled by use: a big discussion first, then the owner using it and reporting friction.
- **The music video page is not a template.** It was built in two hours with no plan. It works as far as is known; its code and its handling are expected to be rebuilt around this page, not the other way round.

## 1. Why
The engine's strength is a large number of small mechanics, each added for a case that needed it: which pictures a piece is handed, how a bridge holds its shots, how a place is kept, what a sound is for. Driven by text (a prompt with `{beat}`, a storyboard of `>` and `~` lines with settings and tags), it works very well when an LLM writes it, and asks too much of a person: keeping track of which of fifty tags is in play at piece 7, and which prompting strategy a scene needs.

The page is an abstraction layer. The person says what they want, over which stretch, and the page picks the mechanics and writes the words. Ideally they never learn that `{beat}` exists.

**Why share it.** As far as has been found, nothing else does what this engine does. The comparison below is from code and docs, not from impressions. The aim of publishing is that the ideas are usable by others, so the page and its docs are written to be understood rather than to impress.

### What exists (12-14 reading)
- **comfyui-obvpm-timeline** (H3; GPL-3.0; read on 12-14 for section 10). A strong editor around a narrow engine: one queue run makes one clip, continued from the previous clip's saved latents (extend, prepend, bridge, loop). One fixed set of references per run (four pictures, a video, a sound). Chains, so clips wear with length, and their own docs say to bridge onto a fresh generation to recover. Ahead of us on: loops; latents kept beside every clip for good; editing after the render (trim, split, reorder, gaps); a one-pass upscale of the whole sequence; a measured rating of each join; a live preview of the whole clip.
- **Geiru Context Suite** (code not read). Focused on chaining and on image quality along the chain; keystone and the anchoring method here come from it.
- **This engine.** No chain: every shot is drawn fresh and joined by bridges made afterwards from the shots' own latents; nothing is ever made from a bridge, so there is no wear with length. References are any number, switched on and off piece by piece. Sounds copied, rolled, mixed or pinned across pieces. Places drawn by H3. Structure lock, masked edits, a reference video remade stretch by stretch. A cache that re-renders only what a change touches.

## 2. The principle: intent, not mechanism
- People choose between intents ("same room, H3 may reframe it", "this exact view, the camera holds it"). They cannot reasonably choose between mechanics (`{still 2}`, keystone, a pin). Each intent brings its mechanics and the wording that goes with them, so the prompting strategy lives in the page, not in the person's head.
- **Cards with variants.** A person, a place, a sound, a look is a card defined once. A card has variants: a person with "native look", "costume in words", "costume from a picture"; a place with its ways of being held.
- **Bars on lanes.** A bar puts a card (in one of its variants) over a stretch of pieces. Several lanes run under the timeline at once. Changing something partway through is ending one bar and starting another.
- **Moments are markers,** not bars: a picture locked onto a frame, a sound anchored at a frame, a cut, a lyric line.
- **Escape hatches.** Every piece has an advanced drawer with its raw settings; what H3 is sent for each piece is always one click away.

## 3. The bridge
1. **Cast and places.** Load the people and places as cards: a picture or drawn by H3, a name, what to keep.
2. **Sound.** Is there a song, and what is it doing: sung on screen, score with nobody talking, playing in the room, none. Each answer is a whole recipe.
3. **Lay out the pieces.** Clips on a timeline. Each join is a chip: cut, bridge, bridge keeping the motion, cut in then bridge, bridge then cut.
4. **Fill each piece.** Its action, its dialogue or lyrics. Camera and style are written once for the scene.
5. **Check.** Per piece, what H3 gets (words and pictures), and warnings on the piece they are about.
6. **Render, then re-roll pieces.** Each clip keeps its takes; pick one.

The music video page (unfinished: its notes list resizing and auto-fill as broken, and no full render through it has been watched) becomes a mode of this page: the song lane on, lyrics placed on the pieces.

## 4. Lanes
- **Cast:** a bar per person over the pieces they are in, in a variant.
- **Place:** a bar per place, with how it is held.
- **Sound:** a bar per sound, with what it is for.
- **Look:** light, weather, grade, camera behaviour: words over a stretch.
- **Footage,** shown only when used: a reference video, a source to continue or edit, a structure lock.
- **Model,** when the engine supports it: LoRAs and sampling over a stretch.

## 5. What people may want to set over a stretch
✓ the engine already varies it piece by piece. W words only: the page writes them into each piece of the stretch. E one setting for the whole take today; per stretch needs engine work. Confirmed by the audit (12-14); 7.10 says which E items are cheap.

```
The world
  place, and how it is held                                  ✓
  time of day, light                                         W, or ✓ as a lighting picture
  weather, atmosphere                                        W
  era, production design                                     W
  props in play                                              ✓ as pictures, or W
  extras, crowd                                              W

The people
  who is in the stretch                                      ✓
  each person's look: native / costume in words / picture    ✓ / W
  state: wet, injured, aged, makeup                          W, or ✓ as a picture
  voice: H3's own / imitate this voice / copied recording    ✓
  performance, mood                                          W
  RefMod cast looks and weights                              E (every piece is handed every RefMod)
  a person's LoRA                                            E

Camera and look
  camera behaviour, framing, lens                            W
  grade, film stock, style words                             W
  a style or detail LoRA                                     E
  motion or structure guide (pose, edges)                    E (each piece already gets its own stretch of the control video)
  sampling, pin hold strengths                               E
  upscale                                                    E

Sound
  a number she sings (copied, lyrics per piece)              ✓
  score over picture, nobody talks                           ✓
  song in the room or under dialogue, level changes          ✓
  sound steered by a reference stretch (roll)                ✓
  dialogue lines                                             W
  ambience, room tone                                        W

Joins and continuity
  montage (cuts) or flowing (bridges)                        ✓
  keep the motion going (overlap 22)                            ✓
  same opening every shot (keystone)                         ✓
  one seed for a stretch                                     ✓

Footage
  remake this stretch of a video                             ✓ loader videos; the long reference video is per take
  edit this stretch with a mask                              E
  carry on from a source video                               ✓ at the start only

Moments (markers)
  picture locked onto a frame, sound anchored at a frame, a cut, a lyric line, a place switch

For finding your way (no engine meaning)
  scenes and acts, song sections, notes
```

## 6. Engine facts that shape the page (confirmed by the audit, 12-14)
- **Two ways in.** The storyboard box is read as text (`>` and `~` lines, `storyboard.build`) or, when it starts with `[` or `{`, as a list of pieces (`rolling_timeline.parse_timeline`). Both end as the same list of pieces; they do not offer the same things (7.9).
- **Where a piece sits decides what it is.** A piece's seed goes by how many shots come before it. Its stretch of the long reference video, of a copied or rolled sound, of the control video and of an edit goes by its start frame. So a clip that is inserted, removed or moved changes every piece after it unless each piece carries its own seed (7.11, finding 1).
- **Shot 1 is special.** It has no head handle unless it is locked onto a place's picture, the still is cut from it, the keystone is its first frame, and "continue" pins onto it. A change to shot 1 re-renders every piece that uses the still or the keystone.
- **Nothing is made from a bridge.** A bridge is drawn after its two shots, from their latents. A change to one shot re-renders that shot and the bridges touching it.
- **A model per piece** is already built when a structure lock is on (a patched copy with that piece's stretch of the control video). Sampling (steps, sampler, shifts) and the cache's shared part are worked out once per take.
- **Free after the render:** sound on or off, volume, a mixed sound and its levels, bridge colour match, frame labels, an edit's paste. None of them is in a piece's cache name, so changing one re-renders nothing.
- **The cache** names each piece by everything that went into it: the model as patched, the text encoder and both VAEs by their weights, size, sampler and steps, its words as sent, length, seed, each picture, video and sound it is handed, pins, lock stretch, edit stretch; a bridge adds how it holds and both neighbours' names.

## 7. Inventory of the mechanics (the audit, 12-14)
Each item: what it is; **scope** (moment, piece, stretch = carried from piece to piece, take, run); how it is **set** today (node = the Royale box's panel, arm = an arms line, text = a storyboard line, data = a piece in a storyboard given as data); what it works **with**; any **gap**. Code names are in backticks at the end of each item. Files: `storyboard.py` (sb), `rolling_timeline.py` (tl), `rolling_royale.py` (ry), `royale_fields.py` (rf), `rolling_core.py` (core), `royale_loader.py` (ld), `rolling_refmods.py` (rm).

### 7.1 Words
- **The scene's words and the action slot.** The prompt is sent to every piece; a piece's own text goes where `{beat}` is, on the end if there is no `{beat}`, or is the whole prompt if the prompt box is empty. With no text, `{beat}` and the line it leaves empty are taken out. Scope: take (prompt), piece (text). Set: Words box; text after the marker; data `beat`. Gap: on the data route a prompt with `{beat}` and a piece with no beat is refused instead. `sb._fill_beat`, `tl.parse_timeline`
- **A whole prompt for one piece.** Scope: piece. Set: data `prompt` only. Gap: no text form.
- **Describe once.** `image 1: ...` / `video 1:` / `audio 2:` with an optional `keep:` above the first piece. For each piece the engine writes one line under `subject_definitions:` per described thing that piece is handed, and one under `retention_analysis:` (pictures: needs a `<Subject N>` in the description; videos and sounds: only when `keep:` is typed). `<Picture>`, `<Video>`, `<Audio>` without a number are filled in. The sections are made if the prompt has none. Scope: take, applied per piece. Set: text only. Gap: not on the data route; the retention line's wording ("(throughout [Shot 1]): fully_preserved") is fixed in code. `sb.compose`
- **Tag renumbering.** Typed tags use the media loader's numbers; H3 counts only what a piece is handed. Pictures: `<Picture N>` rewritten per piece; a tag for a picture the piece lacks is left as typed with a note (text) or refused (data). Videos: the loader's first, then the long reference video. Sounds: paired soundtracks in the order of their videos, then sounds on their own (loader's, then the node's), then RefMod voices. RefMod looks come after the pictures or videos a piece has. Scope: piece. Set: automatic. `sb.compose`, `tl.renumber_pictures`, `tl.video_words`, `tl.all_sound_words`, `tl.sound_words`, `tl.look_words`
- **Slots.** `{a}` or `{a: baseline words}` in the prompt, storyboard or place words; an arm fills it (`a = ...`). Scope: take (per arm). Set: Words box and arms. `ry.slots_in`, `ry.fill_slots`
- **Dialogue, lyrics, camera, look, weather, mood.** Words only; the engine has no mechanic for them. (The music video page writes `<d>[English] ...</d>` and "keeps her mouth closed" lines itself.)

### 7.2 Pieces
- **Shot, bridge, hard cut.** `>` a shot, `~` a bridge; a shot straight after a shot is a hard cut in picture and sound. A bridge must sit between two shots; a take must end on a shot. Scope: piece. Set: text, data `kind`. Gap: so a take cannot end on a bridge back to its first shot (no loop).
- **Length.** 17k+5 frames, at least 22. `7s` snaps to the nearest, `158f` is rounded up. Defaults: `shot_seconds`, `bridge_seconds` (node, arm; 0.9 to 15 s). A bridge's length includes the frames it shares. Scope: piece. Set: text, data `frames` / `seconds`, node. Gap: a length typed on a line has no ceiling (`40s` asks H3 for 957 frames); the node's own boxes stop at 15 s. `sb.nearest_length`, `core.align`
- **Minimum lengths.** A bridge needs its held frames + re-made frames + 5; a shot needs what its bridges take of it. Refused before rendering with the length it needs. `tl.run_timeline`
- **No pieces typed.** `shots` on the node: that many shots with a bridge between each pair. `shots = 0` with a long reference video (or an edit's source): as many as fill it, the last cut to fit. Scope: take. Set: node. Gap: text route only. `sb.fill_shots`, `tl.fill_of`
- **Seed.** Shot N: seed + N-1; bridge N: seed + 50000 + shots before it - 1; the upscale stage +100000; an arm's take k: +1000 x k. `seed 5001` on a line is that exact seed. `take 2` is the piece's seed + 7919. `same_seed`: every piece on the take's seed. Scope: piece (`seed`, `take`), take (`same_seed`). Set: text, data `seed` (no `take`), node, arm. `tl.seeds`, `sb.TAKE_STEP`
- **Solo.** Render only this piece (a bridge brings its two shots); it keeps its place in the whole take. Scope: one piece per take. Set: text only. Gap: finding 3. `tl.run_timeline`
- **Head handle.** Every shot after the first renders 17 hidden frames first, and shot 1 too when it is locked onto a place's picture. Their sound is held silent (12-25), or a line gets started in them and cut off. Scope: take. Set: node, arm. The engine takes any multiple of 17. `runup`

### 7.3 Joins
- **Hold.** How many frames a bridge shares with each neighbour: 5, or 22 (which also re-makes the last 17 of the shot before). `overlap 5 22` differs per side. Scope: bridge; default per take (`bridge_hold`). Set: text, data `hold` [in, re-made, out], node, arm. The engine takes 5, 22, 39 ... and any multiple of 17 re-made; text and node offer 5 and 22. With: a pin on frames a bridge re-makes is refused. `tl.set_holds`, `tl.layout`
- **One-sided bridge.** `overlap start`: holds the shot before, hard cut to the next. `overlap end`: the other way. Scope: bridge. Set: text, data `ends`.
- **Bridge method.** mask: the shots' own frames written in and locked (plain cuts). keyframe: guides, a 5-frame crossfade, always holds 5. Scope: take (node, arm); bridge (data `pin` only). Gap: no text form per bridge. `tl.held`, `tl.pins`
- **Bridge colour match.** After decoding, a bridge's free frames are eased onto its shots' colours; an end that shows a different picture is left alone. Scope: take. Set: node, arm. Free after the render. `tl.colorfix`

### 7.4 What a piece is handed
- **Pictures.** Any number in the media loader; 9 a piece. `start:` names what the take starts with (default: all). `image 3` / `-image 2` from that piece on, on a shot or a bridge line. Scope: stretch. Set: text; data `media` (counts loaded pictures, not loader numbers). `sb.build`, `tl.pick_media`
- **Loader videos and sounds.** Any number; 3 videos and 3 sounds on their own a piece. `video 2`, `-video 2`, `audio 4`, `-audio 4`. A video brings its paired soundtrack. Each is handed whole; the words say what it is for. A video the lock uses is handed over only where named. Scope: stretch. Set: text; data `clip_N`, `track_N`, `sound_N`. `tl.pick_refs`, `ld.media`
- **The long reference video.** A file picked on the node, with start and end. Every piece gets the stretch that falls where it sits (head handle included), looping if short; `its sound` = source hands each piece the matching stretch of sound. Scope: take. Set: node. Gap: on the text route every piece gets it; only data `media` can leave it out of a piece. `core.VideoFile`, `p["vstart"]`
- **RefMods.** A stack wired in; look and voice weights. Every piece is handed every RefMod. Scope: take. Set: the stack; arm (`refmod 1 look = 0.6`); `refmod_pictures`. Gap: cannot be dropped or weighted per piece on either route (encoding is already per piece). `rm`, `tl.encode`
- **Places drawn by H3.** With the place switch on, each place is one 73-frame clip from its words with the baseline's settings and the scene's pictures and RefMods; its middle frame goes into the next free picture slot. `{place}`, `{place 2}` are those pictures' tags; from there a place is a picture like any other (`image 4` / `-image 4`). Kept by fingerprint. Scope: run (drawn once, for every arm); stretch (handed over). Set: node (`place`, `place_prompt`, `place_seed`, more places); `mode = places only` draws four candidates. `ry.draw_place`, `tl.place_frame`
- **The still.** `{still}`: the middle frame of shot 1 (always from the first stage) is an extra picture for every later piece whose words say `{still}`; lines that say it are dropped from shot 1. `{still 2}`: picture 2 stands in for it in shot 1 and is not handed to later pieces. Scope: take (one still, one stand-in). Set: words. With: not in a solo run, not with model kind image. Gap: `{still N}` is text route only; the frame is fixed. `tl.with_still`, `sb.build`
- **Keystone.** A shot's first frame locked into the hidden first frame of a later shot: shot 1's, or any before it. Scope: shot (`keystone on` / `off` / `3`); default per take. Set: node, arm, text, data. With: left off under an edit and in a solo run without the shot it comes from; with head handle off it is in view and a pin on that frame is refused. `tl.set_keystone`, `tl.keyed`
- **Picture size.** max, or matched to the take. Scope: take. Set: node, arm.

### 7.5 Locked moments (pins)
- **A picture on a frame.** `pin image 3 first | last | frame 48` (negative counts from the end). One picture per frame. The pinned picture is also a reference unless `"ref": false`. Scope: moment on a shot. Set: text; data `pins`; node Pins (land on shot 1, or the last shot for "last", or `"shot": N` in JSON). Gaps: `"ref": false` and `"shot"` are JSON only; the node's Pins list offers pictures 1 to 9. `tl.plan_pins`, `sb.read_pins`
- **A clip of the source video.** `pin source first | last | frame 48`; a stretch is `{"what": "source", "start": 10, "frames": 22, "where": 48}`, cut to 1 or 17k+5 frames. Its sound rides with it when the source's sound is on source. Scope: moment. Gap: in text it is the whole source video from its first frame, so it must fit the shot; a stretch is JSON only.
- **A sound from a frame.** `pin audio 4 frame 48`: loader sound 4 from its start, steered from that frame of the shot on. One sound per frame. Scope: moment.
- **How hard a pin holds.** `pin_hold` (pictures, 0.999 is H3's), `pin_hold_sound` (1). One number covers pins, keyframe bridges and every reference; masked frames are not touched. Scope: take. Set: node, arm. Gap: applied per piece already, so per stretch is cheap. `tl.read_holds`
- **Image-to-video model.** `model_kind = image`: a picture pinned on a piece's very first or last rendered frame goes in as that frame; other pins as usual; no references at all (pictures, reference video, voices, RefMods, `{still}` left out, a reference tag refused). Scope: take. Set: node, arm. `tl.set_kind`

### 7.6 Sound
- **H3 makes it.** The default. Each piece has its own sound; joins are short fades, hard cuts are cuts.
- **A voice or sound to refer to.** `audio 4` hands loader sound 4 over whole as `<Audio 4>`. Scope: stretch.
- **Copy.** `copy audio 4` on a shot: the recording itself is that shot's sound from its first frame, written in and locked, the picture drawn to fit; it runs on through later pieces, bridges included, until it ends (H3 makes the rest) or `-audio 4`. Above the first piece: from the take's first frame. Scope: stretch from a shot. Set: text; data `copy`. With: one held sound a piece (refused beside `its sound = copy` or an edit holding the source's sound); done again in the upscale stage. Gap: finding 2. `tl.sounded`, `tl.fitted`
- **Roll.** `roll audio 4`: from this shot on, every piece is handed its own stretch of the sound as `<Audio 4>`, a plain reference. `-audio 4` stops it; refused when it runs out. A sound on its own only. Scope: stretch from a shot. Set: text; data `roll`. `p["rolled"]`
- **Mix.** `mix audio 4 -8`: laid under the finished take's sound from this shot on, 8 dB under it (measured over the whole take, no ducking). A later `mix audio 4 -4` changes the level and `-audio 4` stops it, each gliding across the bridge before that shot. H3 never hears it. Scope: stretch from a shot; free after the render. Set: text; data `mix`. Gaps: starts, level changes and stops only at shot starts; the glide is the whole bridge; finding 4. `tl.mix_under`
- **The reference video's own sound** (`its sound`: source, copy, reference, generate) and **the source video's** (source, off, reference, copy). Scope: take. Set: node, arm. At most one copy and one source.
- **The file.** `sound` on or off; `volume` off, level (ridden to one level, then -14), match (one gain to -14). With a mix and level: the scene is ridden first, the song goes in after. Scope: take; free after the render. `core.volume_filter`, `core.ride_sound`

### 7.7 Footage
- **Carry on from a source video.** Its last 5, 22, 39 or 56 frames pinned from shot 1's first frame. Scope: take start only. Set: node (`source = continue 22`), arm.
- **Edit.** Video to video: each piece starts from its own stretch of the source; the mask's white is made again (grow, feather, invert), the rest put back from the source after decoding (no paste turns that off). The clip and mask marked in the media loader are used; the take's size follows the source. Scope: take. Set: node, arm, the loader's mask window. With: keystone off; tiled upscale refused; the mask must mark something in every piece; the source must reach the take's end. Gap: not per stretch. `tl.based`, `tl.pasted`, `tl.check_edit`, `ld.edit`
- **Structure lock.** A control video steers every piece by its own stretch: a loader video (`lock = video 3`) or one drawn from the source video (the tracked person blanked out of an edge drawing; track, grow, people). strength, start, end. A drawn lock writes a preview before rendering. Scope: take. Set: node, arm. Gap: not per stretch, though the patched model is already built per piece. `tl.read_lock`, `tl.model_of`, `core._build_control`

### 7.8 Running
- **Arms and seeds.** The node is the baseline; each arms line changes settings for one more arm; `|` sweeps, `cross:` combinations, `control` = cache off; `seeds_per_arm`. Scope: run. `ry.parse_arms`, `ry.apply_change`
- **Plan only.** Lists arms, counts takes, estimates time, checks every refusal, draws a lock preview, shows the words shot 1 is sent. Gap: finding 6.
- **The cache.** Section 6. Sizes in `h3_royale.json`.
- **Upscale.** Per piece: latent upscale then polish steps (3d, 2d, tiled). Scope: take. Set: node, arm; the results page can upscale a finished take later, reusing its pieces. Each piece's second stage is cached on its own.
- **Model and sampling.** Model, LoRAs (strength, picture / sound / words share, blocks), text encoder, VAEs, steps, sampler, scheduler, shift, audio shift, eta, s noise, attention, sparse attention, size. Scope: take. Set: node, arm.
- **Frame labels, run name, keep_words.** Review and housekeeping; no piece changes.

### 7.9 What only one route can do
```
text only    describe-once lines; media carried forward; start:; take N; solo; shots = 0 fill;
             {still N}; a mixed sound kept from H3; notes instead of refusals
data only    a whole prompt per piece; mask or keyframe per bridge; hold beyond 5 / 22;
             leaving the long reference video or the node's own sounds out of one piece;
             a defaults clip (lengths, prompt, beat, media)
both         length, seed, pins, hold, one-sided bridge, keystone, copy, roll, mix
node only    everything in 7.8, places, lock, edit, continue, the long videos and what their sound is for,
             head handle, colour match, pin hold, a pinned stretch of the source video, "ref": false
```
The data route's `copy`, `roll` and `mix` are the engine's inner forms (sound indexes and piece indexes), not something a person would write. Slots are filled into the data as text, so slot words with a `"` in them break it.

### 7.10 Not exposed yet
Fixed in code today:
```
the place's clip length (73 frames) and which frame is taken (the middle)
which frame of shot 1 is the still (the middle); which frame is the keystone (shot 1's first)
head handle length (17; the engine takes 34, 51 ...)
mix: -8 dB default, glide = the bridge before, no ducking
colour match: 3 frames compared at each end, left alone above 6 levels of difference
keyframe bridge: 5-frame crossfade
drawn lock: edge thresholds, tracking window, detection threshold, how blank the silhouette is
upscale: the 2D and tiled passes' own numbers
```
Per take today, per stretch with little engine work (the engine already does it piece by piece inside):
```
pin hold strengths; lock strength, start, end, on or off; bridge method (data has it);
colour match; head handle; RefMods and their weights; the long reference video on or off
```
Per take today, per stretch with real engine work:
```
LoRAs (weights re-patched per piece: costs time at every change); steps, sampler, scheduler, shifts
(worked out once per take, and in the cache's shared part); an edit over part of a take
```
Per take for good: size, VAEs, upscale (pieces share frames at joins).

### 7.11 What a person would want, against the engine
Served today: a new person or place from shot N; a costume as another picture; a voice to imitate per stretch; a recorded line or song as a shot's sound; a song under dialogue with level changes; a cut on a given picture (pin first / last); end on a given frame; carry on from a clip; remake a video stretch by stretch; replace a person in a clip; hold a framing (keystone, pins, lock); re-roll one piece; extend a take at its end with everything before it from the cache.

Not served:
```
a loop (the take ending where it began)
inserting, removing or moving a clip without changing the pieces after it (finding 1)
a stretch of a loader video rolling along like roll audio (loader videos are handed whole)
an edit, a lock or a LoRA over part of a take
continuing from a source video anywhere but shot 1 (a pinned clip can stand in, by JSON)
a sound starting mid-shot as the shot's own sound (copy starts at a shot's first frame; a pin steers, it does not copy)
a mix that starts, changes or stops mid-shot, or ducks under dialogue
trimming or reordering after the render without re-rendering (lengths move in 17-frame steps)
seeing what every piece will be sent before rendering (finding 6)
keeping a piece's earlier takes to pick from (the cache holds them only until it fills)
```

### 7.12 Found while reading
Sized as: changes what a take renders / a user would notice / nobody would hit it. Nothing here was changed.
1. **Changes what a take renders.** (The page writes a seed on every clip, so it does not hit this; hand-written storyboards still do.) Seeds go by position. Insert, remove or reorder a shot and every later piece that has no seed of its own gets a new seed and renders again as a different piece. The page should write a seed on every clip.
2. **Changes what a take renders.** With `copy audio N` alone, every piece is also handed the whole recording as `<Audio N>`, not its own stretch; `copy audio N` with `roll audio N` hands each piece its stretch. What H3 does with a long whole recording as a reference was not measured. The music video page writes copy alone.
3. **A user would notice.** A solo of a later shot leaves out the keystone and the still (the plan says so), so it is not the piece the full take renders, and the full take renders it again.
4. **A user would notice.** `roll audio N` and `mix audio N` on the same sound: the roll is dropped with no note (H3 is not handed the sound at all). `copy audio N` with `mix audio N`: both happen, so the recording is in the file twice.
5. **A user would notice.** A typed length has no ceiling (7.2).
6. **A user would notice.** (The page asks what every clip is sent before rendering, so it does not hit this; the node still shows only shot 1.) Before rendering, only shot 1's words are shown. Every other piece's words and media are worked out at the same moment and not handed back until the take has rendered (the results page's per-piece view). Step 5 of the flow needs them in a plan-only run.
7. **A user would notice.** The node's Pins list offers pictures 1 to 9 and calls the sounds "ref_audio" and "ref_audio_2"; with sounds in the media loader the number is the loader's.
8. **Nobody would hit it.** `take 2` with same seed on counts from seed + position, not from the take's seed. `158f` rounds up where `7s` goes to the nearest.

## 8. The audit (done 12-14)
Read in full: `storyboard.py`, `royale_fields.py`, `rolling_royale.py`, `rolling_timeline.py`, `rolling_core.py`, `rolling_refmods.py`, `royale_loader.py`, `royale_jobs.py`, `royale_config.py`, `__init__.py`, `web/h3_royale_node.js`, `web/h3_royale_loader.js`, `royale_page/mv_core.js`; `royale_server.py` where it starts runs. Five small storyboards were run through `storyboard.build` to confirm findings 2, 4 and 5 and how media carries.

Not read: `royale_page/mv.js` (the music video page's screen code), the results page (`index.html`, `core.js`), the rest of `royale_server.py`, `royale_proxy.py`, the small `web/` files. Comfy's own H3 nodes and the other packs were not opened, so nothing here says what H3 does with what it is handed. Nothing was rendered.

## 9. After the audit
- The UI in detail: each card, variant, lane and chip, and the mapping from each intent to its mechanics. Questions parked for then: which ways of holding a place the place chip offers, and where a place switch falls relative to its bridge.
- The backend: whether the text language stays the engine's input, how pieces as data should look, what moves into the engine (describe-once lines, carry-forward), and what becomes per stretch (LoRAs, lock, edit, sampling).
- Then: parity items worth having (take history per piece kept for good, editing after the render, loops, a join rating).

## 10. What another timeline had to answer (12-14)
comfyui-obvpm-timeline, read for the questions a timeline over H3 runs into, not for its answers. It is GPL-3.0: none of its code, layout or wording comes across. Where an idea is distinctly its own and is wanted here, it is credited, as the keystone is. Each item: the question; what they decided and what it cost; whether this pack has the question; where this pack stands.

Read: its README and change history (80 commits), `docs/h3.md`, all 93 issue titles and 15 issues with their replies, the function list of its timeline code (`web/h3_mctx_ui.js`, 11,400 lines) and the explanatory comments in eight parts of it. Not read: the bodies of most of that file, its player, its Python nodes, `docs/h3-nodes.md`. Nothing was run.

### 10.1 What a clip is
1. **How is a clip told apart from the others?** They began by position. Pins then pointed at the wrong part as soon as a clip was split, moved or deleted, and it was fixed by giving a part an id written on its own line, with rules for copying, splitting and deleting. Applies: yes, and it is this pack's finding 1 (a piece's seed and name go by position).
2. **Where do a join's settings live?** On the line of the clip beside the join, never in a table of positions, "so they survive reorders". Applies: yes, for anything the page attaches to a piece or a join.
3. **Is there a text form behind the screen?** Yes: the strip is a view over a plain sequence text that can be edited by hand. Applies: yes; this pack has the text already, and section 9 decides which of the two is the master.
4. **What does a clip remember about how it was made?** Everything: prompt, seed, settings, references and the whole workflow ride in each file, and "load settings" replays a chosen part as a list of changes to tick. Applies: yes. Here a run folder keeps the job and each piece's sent words; nothing is kept per clip across runs.
5. **What is a project?** Nothing: a folder and a copy of the workflow. Users ask how to start, reopen, reset and delete one (two issues), and deleting files by hand breaks the timeline. Applies: yes; the page needs a project that owns its clips and can be reset.

### 10.2 When rendering happens
6. **Render one piece and judge it, or lay out everything and render?** One run is one take; it is shown joined to its neighbours and then added, deleted or dismissed. Composing never renders. Applies: yes, as a choice of how the page is worked. This pack renders a whole take and the cache makes the unchanged pieces free, and `solo` renders one; both ways of working are open.
7. **Where do earlier takes of a piece live?** As files beside the take, for good; a join's menu lists every take made for it and swaps between them. Applies: yes. Here an earlier take is in the cache only until the cache fills.
8. **What is shown while it renders?** The sampler's picture on the take's own timeline, with a player bar. Applies: yes, for the page.
9. **The timeline was edited while a take rendered.** They ask: put the cut back, or keep yours. Before that it was reset without asking. Applies: yes, if the page can be edited during a render.
10. **Can the whole timeline be made again with other references, another model or another size?** No; it is an open request, with others for unattended runs. Applies: no, this pack does it by nature (every piece is drawn from the take's settings).

### 10.3 Time
11. **Which lengths are possible, and how is that shown?** A snap switch, tick marks on the frames a cut may land on, and refusals that name the nearest frames that work. Applies: yes (17k+5 here too).
12. **What does a length mean?** Their duration includes the frames carried over, so "10 seconds" gives 7.42 new; a user asked for it to mean new footage, and it cannot on their route. Applies: yes for bridges: a bridge's length here includes the frames it shares with its shots. A shot's length is what is shown.
13. **Where will the next piece land?** A band on the ruler, and the length is fitted to the gap it lands in. Applies: yes; here a gap between two shots is a bridge and its length moves in steps of 17.
14. **Does the scale follow the content?** It did (fit to width) and was replaced: the scale is the user's and holds still, zoom is continuous and anchored at the pointer, edge handles keep one size and are withdrawn when a clip is too narrow to aim at. Applies: yes.
15. **How are numbers shown?** Seconds to two decimals everywhere, so two readouts can be compared. Applies: yes.

### 10.4 Changing the cut
16. **Move in order, or move in time?** Two gestures, because the outcomes differ: plain drag changes which clip plays next, ctrl-drag only when this one plays. Applies: yes, and it costs more here: a moved piece renders again (its seed if it has none of its own, its stretch of a song or a reference video).
17. **What happens to everything after a deleted clip?** First it slid left; now the clip leaves empty space of its own length and nothing moves. Applies: yes.
18. **What happens to something that pointed at a deleted clip?** It is cleared and the screen says so; it never jumps to another clip. Applies: yes (pins, a sound that starts on a shot, a bar's end).
19. **Can a finished clip be trimmed or split without rendering?** Yes: a clip is a file and a cut is a play range, so cutting off a bad ending and continuing from the good part is free. Applies: partly. Here a shorter shot is another shot. A bridge can already leave its shot early in steps of 17 frames (the re-made frames, data route only); nothing lets a shot be entered late.
20. **Empty space.** A first-class thing: where a generation lands, and what a deleted clip leaves. Users asked for a way to generate between two clips without a trick. Applies: yes, and simpler here (a new shot between two shots).
21. **Undo.** Comfy's undo does not see changes a widget makes, so every edit nudges it; what a result preview shows is kept out of undo and out of the workflow. Applies: only if the page lives inside Comfy's canvas.

### 10.5 Joins
22. **Is a join real, and is it good?** Two separate things in two places: colour on the strip says a join is derived from the clips' own records; a measured verdict (the motion step across the join against the clip's usual step) says how it looks. The verdict is distinctly theirs. Applies: yes. Here the log prints, for every join, how far the shared frames differ; nothing is shown on a screen.
23. **Two renderings of one moment.** Their level lock and crossfade exist for joins where the same frames were drawn twice, and are off where the neighbour's own latents are held, having been measured to add flicker there. Applies: mostly no; a masked bridge here holds the shot's own latents, and bridge colour match is this pack's answer to the brightness step.
24. **The decoder's edge.** A file's last frames are decoded with nothing after them and do not quite match the same latents decoded mid-file; they moved the handover one latent step. Applies: yes in principle (a shot's shared frames and its bridge's are decoded apart); not measured here.
25. **A click at a cut.** A 5 ms taper each side where no crossfade covers a join. Applies: yes; here a hard cut is a plain cut in the sound. Not listened to.
26. **A loop.** The wrap is a join like any other and one word in the text. Applies: a want this pack does not serve.

### 10.6 The second pass
27. **Upscale piece by piece or all at once?** All at once, in overlapping windows, because pieces refined apart invent fine detail differently on each side of a join. Applies: yes, as a thing to look at. Here each piece is upscaled apart, a bridge holding its shots' upscaled frames. Whether detail carries across a join is a visual judgement and the owner's.
28. **The upscaler along time.** It must work in chunks or it invents detail. Applies: already so here.

### 10.7 What their users ask for
Evidence of wants, each against this pack:
```
a frame of an earlier clip as a reference, grabbed from the timeline   three issues; here only {still} (shot 1's middle frame),
                                                                       the keystone and places: any frame of any piece is not served
who speaks each line                                                   words only here; a speaker picked per line is a page intent
a full song locked to the timeline                                     served (copy audio)
the same look and voice held along a long video                        served by design (no chain)
make it all again with new references                                  served by design
a seed per clip, several takes to choose from                          served (seed, take N, arms and seeds)
show where a continuation reaches back to                              the frame labels show it; the page could
a length that means new footage                                        item 12
start, reopen, reset a project                                         item 5
memory on a long upscale                                               bounded here (one piece at a time)
```

## 11. How the page is worked (decided with the owner, 12-14)
1. **Two ways to render.** "Render this clip" and "Render". Every clip shows its state: rendered, needs rendering, rendering. A clip can be watched on its own. (A piece is a plain H3 render kept on disk as its raw result; a clip already in the cache is shown by decoding it, with no rendering.)
2. **A clip keeps its takes for good,** inside the project, outside the cache's housekeeping. Flip between them on the clip and pick one; picking another re-renders only the joins either side.
3. **A clip has its own seed from the moment it is made,** so its place in the order no longer decides its roll. A move then changes a clip only for the reasons that are real.
4. **A new length is a new shot.** Dragging an edge marks the clip as needing rendering and keeps its current take in its list. No trimming of finished footage. This is how H3 works and is not worked around.
5. **Order or time.** With no song or reference video on the timeline, clips sit in order and deleting one closes the space. With one, clips sit in time against it and a deleted clip leaves its space, flagged to fill or close. Whenever something is filled in or moved by the page, it has to be plain on screen why.
6. **Editing during a render is free.** A render works from what was queued; a clip changed meanwhile is marked as needing rendering when it finishes. Nothing is asked.

## 12. The buckets (agreed 12-14 as a starting split; expected to shift with use)
Every item of section 7 in one of four places.

**H3's own: surfaced, not policed.** The page puts it in front of H3; what the words tell H3 to do with it is the user's.
```
the words: the scene, each clip's action, dialogue, lyrics, camera, look, weather, mood
pictures, videos and sounds as references, and what each is for
nine pictures, three videos, three sounds a clip; lengths in steps, 15 s at most
a picture locked on a frame, a clip locked on frames, a sound steered from a frame
the model and its kind, LoRAs, steps, sampler, shifts, size
RefMods; the upscale pass; a structure lock; an edit with a mask (other packs' and Comfy's own)
```
**Ours, on the simple surface.** What someone meets without asking.
```
a shot; a join that is a cut or a bridge
the scene written once, and an action per clip
a card for a person or a place, described once; a place from a picture or drawn by H3
which cards are in which clips
takes per clip; render this clip; render what needs it; a clip's state
a song she sings (the recording copied, lyrics on the clips); music under the scene (mixed)
what a clip will be sent, one click away
a project
```
**Ours, only when asked for.** Behind a clip's or a join's drawer, or a lane that appears when used.
```
how much a bridge holds of each shot (5 or 22, per side); a bridge that cuts on one side;
  how a bridge holds (the shots' own frames, or guides); colour match
the same opening on a shot (keystone); a frame of shot 1 as a picture (the still)
a sound that rolls along as a reference; level changes and stops in a mix; a recording copied from a later shot
one seed for a stretch; a clip's seed
the footage lane: a long video remade stretch by stretch, carrying on from a clip
comparing settings side by side (arms, slots)
head handle; how hard a pin holds; frame labels; plan only; the file's volume
```
**Ours, never shown.** The page or the engine does it and says nothing.
```
tag numbers per clip; where the action goes in the scene's words; the lines written from a card
carrying a card from clip to clip; a seed per clip; snapping lengths (shown as ticks);
lengths too short for their joins (shown as a refusal on the clip); the cache
```

## 13. The language: named things (decided with the owner, 12-14)
The storyboard language gets cards: things defined once, by name, that a shot refers to by name. What the engine is handed does not change; numbers, subject tags and description lines are worked out from the names.
```
person zara: image 1, 2
  is: a woman of 34 in a red coat
  keep: her appearance and clothing
  voice: audio 3

person zara.soaked: image 5
  is: zara, drenched, hair flat

place pier: drawn "a wooden pier at dusk, no people"

look night: cold blue light, wet boards, handheld

song main: audio 1, sung by zara

> 5s  zara, pier, night
She walks to the end of the pier.
~ 3s
> 7s  zara.soaked, -night
She climbs out of the water.
```
1. **Names, not numbers.** Plain numbers still work for anything without a card.
2. **A card bundles.** A person: pictures, description, what to keep, optionally a voice. A song: its sound and who sings it. **A place has two sources and two ways of being used** (the owner): a picture the user provides or one H3 draws; and either that exact framing, or an environment H3 composes shots inside, depending on how the shot is described. The way of using it has a default on the card and can be said on a shot. Exact framing was settled with the owner on 12-25: its first picture alone, cut about its middle to the film's shape, locked into the hidden start of every shot under its bar (shot 1 gets a hidden start for it); H3's first-frame lines on those shots and its composition-anchor lines on the bridges between them; "A static, locked-off view of" opening the words. With the keystone on such a shot (12-26), it starts on the first frame seen of shot 1, with whoever is in it, and everything it is told about the place and the camera stays, the picture as its composition anchor; the film's switch does this where the shot is framed like shot 1, a shot's own switch anywhere. A keystone comes from any shot before (12-26): a card and a bar of its own, called by its shot's number, with the film's switch as the one-click way to put shot 1's under everything. The words themselves are never read to decide any of it.
3. **Variants.** `zara.soaked` takes zara's place while it is on.
4. **Looks.** Named words, on over a stretch and off again.
5. **Carrying.** What is on stays on until a line takes it off.
6. **Page and text are the same film.** The page writes this text and opens it. What has no written form (a clip's earlier takes) lives in the project only.
7. **The numbered description lines go.** To be brought in line when this is built: `STORYBOARD_GUIDE.md`, `STORYBOARD_EXAMPLE.md`, the cheat sheet, `AGENTS.md`, `docs/`, the box's tooltip, the music video page (it writes the old form), the owner's two saved templates (a copy kept first), and the storyboard parts of the implementer's skills (h3, musicvideo: five files), which the owner has said to bring in line in the same go (12-14).

## 14. The first screen (decided with the owner, 12-14)
- **Its own site on the user's Comfy,** not something in the canvas. Someone whose agent installed it could use it without knowing Comfy exists. **Everything a person needs to do is done through the page;** it need not all be in front of them.
- **Tactile.** Things are objects with a place: dragged, dropped, stretched, and shown where they act and over what. The owner asked for this by name.
- **The owner judges by using, not by reading.** After the first build the screen is settled by him using it and reporting friction.
1. **Layout:** the bin on the left (cards: people, places, sounds, looks), the viewer in the centre, a panel on the right for whatever is selected (a shot, a join, a card), the timeline along the bottom. A blank project is an empty bin with its four add buttons, an empty timeline with "+ shot", and nothing else.
2. **A basic shot** shows its length and a box for what happens. Everything else is behind "more".
3. **The scene's words** are hidden until wanted. With none, a shot's words are the whole prompt; with some, each shot's words slot into them. The page writes only the lines cards require; the rest of the prompt's structure is the user's, and a scene can start from a saved text.
4. **This film's settings** (model, size, steps, LoRAs and the rest of the box's panel): one set per film, on a sub-page of this site, complete: every setting can be changed there and a set can be saved and loaded as a template there. A new project starts from a saved template or from the last run. Nobody is sent to the node to do any of it (the music video page did that, and it was half-baked).
5. **The second shot** joins with a bridge by default. A chip on the join switches cut and bridge; its drawer holds the rest.
6. **Timeline handling:** nothing moves on its own; ticks show where an edge can land; click selects, shift-click selects several, drag moves, Delete, Ctrl+Z, wheel zooms, Space plays; the zoom stays where it is put and never refits.
7. **A card goes onto shots by dragging it** from the bin onto a shot. It shows as a bar in a lane under the timeline; the bar's ends drag to stretch it over more shots. A lane exists once a card of its kind does.
8. **The viewer** plays the selected clip's picked take; "Play film" plays everything rendered so far in order; a clip not yet rendered shows its words and its cards' pictures.

## 15. The first build
In one go:
```
the language of section 13 (cards by name, variants, looks, carrying), in the language layer in front of the engine
the page of section 14 with: shots, joins, scene words, people and places from the user's own pictures,
  both render buttons, a state on every clip, takes per clip kept for good, "what this clip is sent", projects,
  the settings sub-page with templates
every document, template and skill of section 13 item 7 brought in line
the music video page changed only enough to write the new language
```
After the owner has used that: sounds and the two song recipes, looks on the timeline, places H3 draws (two sources, two ways of use), pictures locked on frames, the footage lane, comparing settings, the music video page folded in.

Plumbing calls already made (not the owner's to decide):
- The engine (how shots are drawn, joined and cached) is not touched. The language layer in front of it is what changes.
- The project is the master and is stored as data; the page writes the storyboard text from it.
- Every clip has an id and its own seed from creation; every hidden thing is a stored value, never implied, so a control can be surfaced later without changing how anything works.
- Take-wide settings are kept in one place and not shown as per clip until the engine takes them per clip (7.10 lists which are cheap).
- Needed around the engine, small: a clip's takes held outside the cache's housekeeping; a clip shown on its own (a solo run of cached pieces decodes without rendering); every piece's sent words handed back by a plan-only run (finding 6).
- The settings sub-page is drawn from the same field list the box's panel is (Comfy's own description of the box carries it).

## 16. The first build, as built (12-14)
What is there, and where a call was made while building. `storyboard.py`'s docstring (4) is the language's reference; `royale_server.py`'s header lists the page's routes.

**The language**
```
person / place NAME: image N, M     is: ...   keep: ...   voice: audio N (person)
look NAME: words                     where {look} is in the prompt, or after the piece's own words
sound / song / video NAME: audio N / video N      is: and keep: are its own lines, <Audio> / <Video> for its tag
> 5s zara, pier, night               names on the marker's own line, commas between; the words start on the next line
{zara}                               her subject tag in that piece
zara.soaked                          a variant: one at a time; -zara.soaked or zara again gives her back
start:                               with nothing after it: none of the numbered media to begin with
```
- A card's pictures and sounds are handed over only where the card is on. Anything on no card goes by number as before.
- "is:" is what follows "<Subject N> is"; a line that begins with its own `<Subject ...>` is sent as typed, once per picture (how the music video page and the implementer's 20-picture film keep fixed subject numbers).
- The numbered description lines still read (old run folders are re-queued from the results page); nothing writes them any more.
- Checked as numbers: the classroom example (19 pieces), the owner's saved music video film (23 pieces), the implementer's example builder (38 pieces) and the two saved templates (3 pieces each) come out piece for piece identical in the card form.

**The page**
- The project is one file in Comfy's user folder (`h3_storyboard/<id>.json`): cards, card bars (a card, from shot, to shot), shots each with the join to the next shot, takes and picks per clip, the film's settings, the scene's words.
- The page writes the text (`compile` in `sb.js`), asks the pack what each piece would be sent (`/h3royale/sb/plan`, nothing rendered) after every change, and names each clip's state from that: a clip is rendered when its picked take was made from exactly what it would be sent now (words, pictures, length, seed, the settings that change a piece; a join also from its two shots; a shot after the first also from shot 1 when the keystone or a still is in play).
- A person's or place's name typed in a clip's words becomes its tag (`zara` -> `{zara}`) when the card is on that clip. Typing the name puts the card on the clip and deleting it takes it off, however it got there (the owner, 12-23): nobody types a card's name without wanting it in the shot, and it was the first thing newcomers tried. Not inside quotes. Two looks of one card can be on a clip together, for two of the same person in a shot.
- Render this clip is a solo run; with the keystone or a still in play it is a short storyboard of shot 1 and the clip instead, because a solo run leaves those out (7.12, 3). Render, in the top bar, is the whole film; the cache does the rest.
- After a run, each piece's stretch of the take is cut out and kept as the clip's take (`<Comfy>/user/h3_royale_storyboard/<project>/`), the film too, and the pieces' cache names are added to `held.txt` in the piece cache, which housekeeping skips. A take remembers the seed, length and words it was made from; picking it puts those back.
- New take renders a clip again on a new seed and keeps the takes it has.
- The settings page is drawn from the box's own field list; the page sets name, seed, arms, seeds per arm, mode and shots itself, and leaves off what every clip says for itself (shot and bridge seconds, bridge overlap, same seed). Pins, the source video, the lock and places are plain boxes there until their lanes exist.

**Not in this build** (section 15's second wave, unchanged): sounds and songs in the bin, looks' own controls, places H3 draws and the two ways of using a place, pictures locked on frames, the footage lane, comparing settings, the music video page folded in. Order-or-time (11.5) has no song lane to act on yet.

**Tested / not tested.** Headless on the owner's Comfy: blank film, shots, cards and variants, bars and stretching, multi-select drop, cut and bridge, what a shot is sent, text out and back in, length by the edge, move, delete, undo, settings change, saved settings save / load / delete. Two short renders (1.6 s shots of the test subject): render this shot, then render what needs it (shot 1 back from the cache, takes and film kept and served). Not rendered: a bridge join, the keystone path of render this clip, picking an older take, Stop.

## 17. After the owner's first use (12-14)
What his first shots turned up, decided with him and built the same day.
- **Speech.** Words in quotation marks are a spoken line when a speaking word leads into them (or follows), or when they stand alone; not when a writing word or a thing that carries words does (writes "X", a sign that says "X"). The page sends H3's form, `{zara} (S1) says, <d>[English] Hi.</d>`: the speaker is whoever is named in the sentence, or the only person on the clip; "she" becomes her tag; with several people and no name it does not guess. The words box stays a plain text box (the owner: nothing but a plain text box); a layer behind it tints spoken lines with the speaker's name and card names in their colour, and a row per quote under it overrules the page. The owner's rule: automated, visible, never asking.
- **Quiet unless someone speaks.** H3 makes people talk when nothing says they don't (his first shot babbled; "in silence" moved the voice to a narrator). The wording is the owner's, from storyboards that rendered silent, and is used word for word: one person and no line, "Her mouth stays closed; no one speaks."; two, "Neither of them speaks."; after a spoken line, "She stops talking." (she / he / they is on the person's card). One switch for the film, one per clip, the sentences visible in what the clip is sent.
- **Established prompt wording is not improved on (the owner, 12-14).** The first build of this added a sentence from other people's untested notes ("No dialogue, narration or voice of any kind is heard.") and a mouths-closed sentence for non-speakers; the next silent shot babbled, and he asked that nothing be fed in beside what he has tested. Anything the page writes into a prompt is his wording from a working storyboard, or is put to him first.
- **No master prompt.** The page writes H3's six sections around every clip; each is filled from parts (cards, the clip's words, looks, soundscape, music, the kind of job). What is true of the whole film is a look or a soundscape stretched over it. A layout of the film's own is the exception, in the Whole film window, sent as written.
- **Soundscape and music** are cards of words, for H3's own two sections; no music on is "N/A".
- **Things**: a fourth picture kind, for props, animals and creatures, with or without a picture.
- **A voice** is a property of a person: a sample and a note. It goes along only where they speak. The accent or manner is the note; LoRAs, RefMods and dubbing with a finished recording stay where they are.
- A join shows its words and the pictures it is handed before it is rendered, like a shot.
- **A card's name in the words is the new `<Subject N>`** (the owner's first film described "a clown woman" and never named the card, so H3 was handed her and the room and told nothing about either). A person or thing on a clip that the words never name is flagged under the box; an unnamed place gets "The scene is set in ..." written for it. With no keep typed, a person keeps appearance and clothing and a thing its appearance, not the whole picture (her bedroom came along); a place stays as shown.
- **The line to hold (the owner):** hand-holding is for what this pack controls or added (which card the words mean, what is handed over, the sentences the page writes). How H3 reads a well-formed prompt is H3's.
- **A heading never goes out blank (the owner, 12-14).** One of H3's six section headings with nothing under it is left out of what a piece is sent (in the language layer, so it holds for hand-written prompts too). Seen in the quiet tests: with `retention_analysis:` sent bare, the babble had the word "retention" in it; with the heading removed or filled it did not. Removing it did not stop the talking.
- **The quiet tests (12-14, the owner's thumbs; runs named "Quiet test N" and "Quiet fix A/B/C").** Idle or soundless action talks; an action that makes its own sound was quiet 12 of 12; on the couch (person and room from pictures) any plain rewrite that says she is silent in the shot's own words was quiet 15 of 15, and "She does not speak." talked 3 of 3; in the office (a man in words only, no pictures) the same rewrites were quiet 2 of 15. Vague soundscapes did nothing. Two scenes, not a rule. The page's mouth-closed sentence alone did not hold in any of them.
- **After the quiet tests (the owner, 12-14).** The mouth-closed sentence is off by default (a film can switch it on in Whole film); "She stops talking." after a spoken line stays, always (changed 12-16: only where one person speaks; see section 17b). A summary that would hold only the job label is left out, heading and all ("a dead header"). His three prompts that stayed quiet had neither the lone summary nor the mouth-closed sentence, and said it in the shot's own words ("sits quietly", "sits silently"). No ages on people in examples or test prompts: that was an instruction for the implementer's adaptation work, not for this pack.
- **The result (the owner's thumbs, 12-14, "Quiet fix E"):** the office lines that had talked were quiet on 11 of 12 once the lone summary heading and the mouth-closed sentence were gone. His words: fewer words and no extra header sections.
- **Cards on joins (built 12-14).** A card's stretch runs from any clip to any clip, joins included; a card dropped on a shot runs on over the bridge after it (what the engine's carrying always did), a card dropped on a bridge sits on it alone, and a bar's ends land on shots and bridges. The join's line in the text carries its own names.
- **Still open:** a spoken line by someone not on the shot; whether a line fits its shot's length.
- Not rendered by the reviewer: any of the above. The owner's couch shot is the test of the quiet sentences.

## 17b. The eleven cards (decided with the owner and built, 12-15)
Two things are one card only if their words go to the same place in the prompt in the same form. Checked against H3's two guides, the owner's own prompts and a film script's breakdown sheet.
```
Character, Place, Thing   a subject: its definition and retention lines. From pictures or a video; how strictly it is kept
Look                      ahead of [Shot 1]
Camera                    two boxes: how it's filmed (with the look) and framing and movement (opens the shot's words); ready-made moves
Summary                   the summary section
Soundscape, Music         their own sections. Music is score the characters don't hear; music in the scene goes in the shot's words
Sound file, Video         a file; each bar says what it is for, and that picks the lines
Picture                   a picture with the person's own two lines (a palette, an abstract image)
```
- **What a bar is for.** Sound: Direct copy; Overlay; Reference; my own words. Video (asked in a window as it is put on a shot, with how much of a long one to cover; 12-26): put someone in it; a reference for my prompts (each shot handed its stretch, no words added, `{its name}` in a prompt means it); carry on from where it ends (no words added); follow its layout and camera (Full). My own words is only there where a film read from text has it.
- **Direct copy is for any recording (the owner, 12-26)**: talk between several people, effects, music. H3 draws the picture around whatever is in it, so what is heard is for the shot's words, and the page says nothing about what it is. It's music, ticked, brings what only music has: who sings it, lyrics, closed mouths, the film as a music video. Everything else gets H3's guide's plain line for a copied track; where the recordings leave gaps in a clip, `partially_copy`, which the guide names and gives no sentence for.
- **Copied and overlaid sounds sit by time, not by shots (the owner, 12-26).** Dropped where the pointer is, dragged, shortened at either end, overlapping, a level each. They catch on shot edges, the marker and each other. While a copied one plays it is all the sound there is; H3 makes the rest. One inside a single shot goes with that shot.
- **Ambience (the owner, 12-28).** Rain, a street, room tone, laid over the finished film for as long as its bar is dragged, however short the file: a use of a sound beside Direct copy and Overlay, and H3 never hears it. A file that isn't a perfect loop shows its seam, and one bird every 8 s is noticed, so it is looped in passes over different stretches of the file, crossfaded, the quiet at its ends left out. The player plays the same loop, over rendered clips and ones not rendered yet. Shots are not kept in time with it. Neither ambience nor an overlay is ever in a take: the player lays them over the clips at the level Download does, so adding or moving one leaves rendered clips rendered.
- **The spoken lines of a recording (the owner, 12-28).** Someone with recorded dialogue had to type every line by ear into the shot it falls in. A sound's card has Find the spoken lines (Whisper, `royale_speech.py`; asked for, not automatic). They are then under each shot's and bridge's prompt, only the words heard in that block: a click puts one in at the cursor in quotation marks and on the clipboard, `/3` typed does the same, one already in the prompt is ticked, and the strip folds. On the card they are corrected, split and joined. The timeline shows them where they are spoken, with a button to hide them. A copied recording that runs past the film has Add shots to cover it: its window asks for the lines to be found first, and every join then goes in a pause between two of them. Nothing of them is sent unless someone puts it in a prompt.
- **The wording** of a swap and a copied song is the owner's, from jobs that worked, with who and whom left open. It is in one place in the page and isn't changed without the owner.
- **A narrator** is a choice on a character's bar ("a narrator: heard, not seen"): no subject, no pictures, and "Female / Male narrator voice (S1)" as the speaker label, never their looks. Someone on screen can have a line as a voiceover: it goes out as that narrator voice, then "<Subject 1>'s lips remain completely closed." as a sentence of its own (H3 still moves the lips; left as H3's).
- **Copying a movement is gone (the owner, 12-16).** It failed in every render (0 of 6, with the summary and keep line H3's guide asks for, and with the movement written out in the shot). A movement from a video is the person's own words on the bar.
- **A variant with no picture of its own (the owner, 12-16)** is kept "partially_preserved", with its box's words: "partially_preserved - the diner with every light switched off, from <Picture 2>". "fully_preserved - as shown" had told H3 to keep the very picture the variant changes. Rendered: a place, a thing and a person variant.
- **A voice note (the owner, 12-16)** goes after the verb of the person's first line in a shot, H3's guide's place for a speaker's voice: "<Subject 1> (S1) says in a hoarse voice with a Scottish accent, <d>...". With or without a sample. A narrator's goes on their name instead (12-23), H3's guide's form for someone unseen, a voice description and then the label: "Female narrator voice, a hoarse voice with a Scottish accent (S1) says in an off-screen voiceover: <d>...". The box asks: "Describe their voice: a hoarse voice with a Scottish accent". Rendered: an accent with no sample.
- **A voice sample** is asked for as "Provide a clear 4-6 second voice sample starting and ending on a pause." A 12 s sample cut mid-sentence put a fragment ahead of the line 2 of 2; a clean 4 s one, 0 of 4.
- **The mouth-closed sentence** is back where it belongs: copied music, on shots where no one sings or speaks a line.
- A card's name works inside looks, cameras, soundscapes, music and summaries.
- **From the audit and H3's guides (the owner, 12-16).** Someone only heard is a "female / male narrator voice", never their looks (their looks brought them on screen 3 of 3; the narrator wording held 5 of 5, turbo and full steps). Subjects are kept "(appears in [Shot 1])", the guide's words: "throughout" is untrue for anyone who walks in. Copying a movement keeps its summary ("the movements of X from <Video 1> are copied onto Y") and maps it onto them in the keep line; still 0 of 2 on turbo. An on-screen voiceover in H3's own phrase kept her lips moving 4 of 4 (left as H3's). A voice sample cut mid-sentence brought a fragment before the line 2 of 2; a clean 4 s one, 0 of 4.
- **"Stops talking" only where one person speaks (the owner, 12-16, from the audit).** One shot, two speakers, three seeds: with the sentence after both lines 3 of 3 babbled, after the last line only 2 of 3, with none 0 of 3. One speaker with it was clean in 13 of 14 audit takes. Left out of any clip where two or more people speak.
- **A bridge's length is what it adds between its two shots** (the owner, 12-16), everywhere on the page. What it shares with them is rendered on top, so changing what it holds moves nothing. The text and the engine still say the rendered length.

## 18. To do: outside the current window (started 12-14)
Things the page will need that are not being worked on now. Added to as they come up; nothing here is decided beyond the line it sits on.

**The order of work (the owner, 12-16).** What changes the words a clip is sent is settled before the audit of them; what doesn't waits until after.
```
1  what the audit needs     a seed on every clip (in), what every clip is sent before rendering (in), Roll 4 (built 12-16)
2  the audit                done 12-16: 78 films rated by the owner, then the fixes in section 17b (stops talking, narrators,
                            appears in, variants, voice notes, no movement copy). Next: 3, done 12-18; 4's engine half done
                            12-18 (below, "Stage 4, the engine half, as built"); next: 4's page-only items
3  what adds words          an offscreen voice (done 12-17: someone with no bar who speaks a line is heard as a narrator);
                            places H3 draws (done 12-18: Draw four on a place card, one clicked becomes its picture;
                            a place's bar is somewhere to stage shots in, or that exact framing: its picture locked at each shot's
                            hidden start, the card saying which by default; how it is held, and what it is for: TUTORIAL.md section 7); pins as markers on a shot (done 12-17: marks dragged along the shot, set from
                            its panel, a file dropped on it, or a frame of another take; on a bridge too, anywhere on it)
4  everything else          engine work that changes the picture, not the words: a LoRA on a card, one shot's own settings,
                            a structure guide on some shots, a swap with a drawn mask, carrying on from a video past shot 1,
                            the footage lane, a film that loops, trimming a finished shot.
                            The page only: the queue, getting the film out, pictures from Comfy's folders (those three done
                            12-17: Queue and Stop for this film's job only; Export; From Comfy's folders, Use this frame), the way back into
                            the graph, saved cards and libraries, comparing settings from the page (those three done 12-19, below). In order of friction
5  every feature still to come   what is listed below and not built, and anything new that comes up before 6. All of it
                            lands before the polish (the owner, 12-19). Not the look's effects or frame interpolation
                            (idea pile): polish after the fact, not needed for the beta (the owner, 12-20)
6  the page's polish        the screen's physical setup: clips, bars and boxes and how they are moved and handled, made
                            standard here first; with it, order or time once a song or reference video is on the timeline (11.5).
                            Holistic: done once everything that will be on the page is known (the owner, 12-19).
                            Done 12-20 (the owner), open to further polish: Basic and Full, the panels ordered and formatted,
                            what a clip is sent, pictures on the timeline, Settings. Order or time (11.5) built 12-20 with moving and copying shots
last  the music video page  rebuilt around this one, only after 6 (the owner, 12-17: stretch polish at the very end; it should
                            never have sat in step 3). Built 12-20 as a mode of this page (below, "Music videos, as built");
                            the old page stays until the owner has used the mode
```

**Stage 4, the engine half, as built (12-18).** Each item: what was built, and any call made that the owner would see.
- **A LoRA on a card (done 12-18).** A person, place, thing, look or camera card has "Pick a LoRA to use on every shot
  this is on" and a strength. It goes on every clip the card's bar covers, bridges included, and not where a person is
  only heard; a variant uses its own LoRA or else the one it is a variant of. Its bar says "· LoRA". Call: a bridge
  between a shot with the card and one without gets the LoRA when the bar covers the bridge (the bar shows it, as it
  does for the card's pictures; a bar dropped on a shot runs over the bridge after it). Text: `lora: file, 0.8` under the card.
- **LoRA cards (12-19, replacing the LoRA on a card).** A LoRA is a card of its own in a LoRA lane: file, strength,
  picture / sound / words and blocks. Its bars are dragged like any card's, or it goes with a card and is on wherever
  that card is seen (any card; a sound or video: wherever its bars are). The film's own LoRAs show in the lane as
  bars over the whole film. A clip's own strength shows on its stretch of the bar. A LoRA that was on a card became a
  LoRA card that goes with it. Text: `lora grimy: file, 0.8`, `goes with: zara` under it.
- **One clip's own settings (done 12-18).** Under More on a shot or a bridge: steps, sampler, scheduler, shift, audio
  shift, and a strength for each LoRA on that clip (the film's and its cards'), each empty meaning the film's. The
  clip says "own settings" on the timeline. Call: a bridge has its own settings like a shot and takes the film's
  unless given some; it does not follow the shots either side. The film's eta and s noise go along only where the
  clip's sampler takes them. Text: `steps 12 sampler euler scheduler beta shift 6 audio shift 3 lora "file" 0.5` on
  the clip's line. A clip whose LoRAs differ from the one rendered before it costs a re-patch of the model (seconds).
  Tested on the owner's Comfy: a card LoRA on shot 1 and its bridge, shot 2 on 4 steps without it; changing shot 2 alone
  brought shot 1 back from the cache. Headless: both panels, the marks, the text out and back in.
- **A video over part of the film (done 12-18).** A video's bar now always runs from a shot's first frame, and
  every clip under it is handed the stretch of the video that falls on it (frame f of the film is frame f of the
  video, counted from the bar's start; a later shot's hidden run-up gets the video's first frame). A video can't be
  dropped on a bridge alone; a bar's left end lands only on shots; a bar stops at the end of its video as a sound's does.
  Call: a swap ("put someone in it") always runs along like this now, where it used to hand every shot the whole
  video; "my own words" asks whole or stretch by stretch. Text: `roll video 2` / `roll clip`.
- **A structure guide on some shots (done 12-18).** A video bar's new use, "a structure guide: its layout and
  camera steer the shots": each clip under it is steered by its stretch, through H3's Fun ControlNet. What steers:
  its edges with the people left out (the default, the drawn lock's own way), its edges with people, or the video as
  it is (already edges, depth or a pose); and how hard (1 = fully). A guide on a clip replaces the film's lock there.
  Text: `guide video 2 0.8`, `guide: edges` under the card. Rendered (edges, 0.8, on one shot of three).
- **A swap with a drawn mask (done 12-18).** On a swap bar, "Remake only around who they replace; the rest of each
  frame stays the video's own" (ticked once "Who they replace" is filled in). Each clip under it is an edit of its
  stretch: who they replace is followed through the video (SAM3, as the drawn lock does) and only there is made again,
  the rest pasted back from the video. Call: the mask is drawn by following the words in "Who they replace", not
  painted; a stretch where nobody is found is left as the video's own (no refusal). The video is cropped about its
  centre to the film's shape. The swap's words are the owner's, unchanged. The keystone is left off on those clips.
  Text: `edit clip` on a shot, `mask: the woman` under the card.
- **Carrying on from a video past shot 1 (done 12-18).** "Carry on from where it ends" works on any shot: the shot
  its bar starts on opens on the video's last 5, 22 or 39 frames, a picture can't go on those frames, and the shot
  can't be made shorter than them. Shot 1 now goes the same way (a clip of the loader's video pinned on the shot)
  instead of through the film's source video. Text: `continue video 2 22` / `continue prev 22`.
- **The footage lane (done 12-18).** A swap or own-words bar that runs along and ends on the last shot offers "Add
  shots to the end of the video": shots as long as the bar's first shot, bridges between them, the last cut to fit,
  until the video is covered; what was on the last shot carries on. Call: the lane is the Videos lane with this
  button, not a lane of its own. Rendered through the page: a 4.5 s clip remade around one person over two shots and
  a bridge, every clip on its own stretch, all three kept as rendered takes.
- **A film that loops (done 12-18).** "Loop to shot 1" at the end of the timeline (greyed out where shot 1 or the
  last shot can't give a bridge its frames) adds a bridge after the last shot that arrives back at shot 1. It is drawn and
  handled like any bridge (grips on the last shot and on shot 1, its own panel), and its panel's "End here" takes it
  away. The engine draws it after the last shot from its frames and shot 1's own and ends the file where shot 1
  begins, so the file plays seamlessly on repeat; nothing else renders again. Calls: "Render this join" on it renders
  the whole film (the rest from the cache); the film plays round in the viewer. The sound across the seam is H3's own,
  arriving on shot 1's first frames as any bridge arrives on a shot's. Text: `loop` on a last `~` line. Rendered: two
  shots, a bridge and the loop bridge (119 frames as laid out); a second pass came back whole from the cache.
- **Trimming a finished shot (done 12-18).** A shot with a cut on both sides has "Frames to cut off its start and its
  end" under Length. The film shows it without them; the shot itself is not made again (its cache name is unchanged),
  only the film is put together again, from the cache. The clip is drawn at its trimmed length and pictures on frames
  count from what is shown. Calls: a trimmed shot can't take a bridge on either side (the Bridge button is greyed out), and
  dragging its edge is a new length, so the trim goes; a trimmed clip shows "needs rendering" until the film is put
  together again, and that take keeps its trim (picking an older take puts its trim back). Text: `trim 5 12`.
  Rendered: shot 1 trimmed 5 and 12, then 17 and 0: the second pass rendered nothing.

**Stage 4, three page-only items (agreed with the owner and built, 12-19).**
- **A take's run.** The take shown on a shot or bridge has "Open its run": its run on the results page, where Load into
  Workflow and Royale from This Take open it in Comfy. This is the way back into the graph; nothing more (the owner).
- **Compare.** Beside Roll 4: one or more of the clip's settings, crossed, each with the values to try, and seeds for
  each. A clip's own settings (steps, sampler, scheduler, shift, audio shift, eta and s noise where its sampler has
  them, pin hold, pin hold sound) and, per LoRA on it, its strength, another file in its place (epochs), how much
  reaches the picture / sound / words, its blocks; on a shot after the first, keystone; on a bridge, how much it holds
  of each shot; words from the clip's words and what to try in their place. One run of the clip alone, an arm per
  combination; viewed on the results page. Each take lands on the clip labelled with its values; picking it makes
  them the clip's own (the seed, words and holds as any take puts them back). Calls: each setting is a slot of the
  run (`steps {z:8}`, an arms line per combination `z = 12; y = 0.7`), so an arm reaches a LoRA card's strength and
  a bridge's shots come back from the cache; the results page names each slot's column by its setting. Every
  combination is checked with the run's own plan check before queueing; words that would change more of what the
  clip is sent than themselves (a card's name, a spoken line) are refused in the window.
- **Saved cards.** "Save to library" on a card's panel; "From the library" beside a kind's + in the bin, when the
  library has one of that kind. A card goes with its variants and its LoRA cards (a variant saves the card it is a
  variant of; a LoRA card saved alone goes with nothing); not its bars. Loading makes a copy; a name the film has
  becomes the next free one. One library for every film, `h3_royale_cards.json` beside the templates; paths, not copies.
  Variants (the owner, 12-27) are made wherever their card is: in the window it is made in, on its panel in the film,
  and on its panel in the Library tab, where they are listed under it, opened, dragged and removed as in the film.

**The timeline shows each clip as long as it is on screen, by whose words made each frame (decided with the owner
and built, 12-17).** A first build drew a bridge from where its render starts; the frames it holds of the shot before
are that shot's own, made from that shot's words and only decoded again by the bridge, so that drew shot 1's content as
the bridge's. As built: a shot's length is its own frames on screen, the frames its bridges hold of it included; a bridge's
clip is what it draws itself, the end of the shot before drawn again (the redraw) and then its own frames, to the
shot after's first frame. What H3 renders is worked out and never shown: a shot before a bridge renders its length plus
the redraw, a bridge its length plus both holds. A hold changes only what the bridge renders; a redraw makes the shot
before render more (a new take), and so does adding a shot after the last when new bridges redraw. The ruler, card
bars, kept clips, pictures on frames and frame labels all go by these lengths: a picture on a bridge is counted from
the first frame it draws, on the page, in the text (the engine counts a bridge's pins that way since 12-17) and in the
log, and frame labels name the piece whose content a frame is. A bridge's grips: what it holds of the shot before, on
the end of that shot's clip; what it redraws, on the start of its own; what it holds of the shot after, on the start
of that shot's clip. Steps of 17 frames; the same three amounts are in the bridge's panel. The text reads any hold
(5, 22, 39 ...) and a redraw of its own: `overlap 22 5 redraw 17`; `overlap 22` alone redraws nothing; the node's
bridge_hold "22 frames" and the page's "Bridges overlap 22" are still 22 + 17. Keyframe bridges are drawn the same, their
5-frame ends as fades, with no grips.
Every stop is silent: a length, arm, bridge/cut switch or move between shots that a run would refuse doesn't happen
(too long for H3, shorter than what its bridges hold of it, a bridge with no frames of its own after its redraw,
shot 1 shorter than the clip it carries on from, a sound past the end of its recording); a card, bar or picture that
would hand a clip more than H3 takes is taken back; frame 0 of a shot that gets the keystone with no head handle, and
the frames of the clip shot 1 carries on from, take no picture ("First frame of shot N" turns that shot's keystone
off); a card can't take a word the text uses as its name. The page's plan check runs everything a run checks before
rendering (holds, keystone, carried-on clip, pins, model kind, lengths). On the film's settings page (12-19) each change
goes through the Royale box's own run up to where it would start rendering (a check mode: nothing queued, drawn or
written; the videos read a stretch at a time, so nothing is decoded); a change a run refuses is taken back with the
run's words, and settings already refused (a template) are said at the top. Greyed: eta / s noise on a sampler
without them, and such a sampler while one is set; a LoRA row's picture / sound / words or its blocks, not both.

**Full controls on a card's media (agreed with the owner and built, 12-19).** Parity with the media loader on the
Royale box for every picture, video and sound a card hands H3, pictures on frames included, each shown on the page
as H3 will get it. As built:
- **Pictures.** Clicking a picture on a card or on a frame opens it: a crop dragged on it (moved, sized by its edges
  and corners, or drawn anew; a shape to keep: any, the film's, 1:1, 16:9, 9:16, 4:3, 3:4), Turn left / Turn right,
  Mirror, Whole picture, and "Largest side H3 is handed" (as it is, or the loader's presets); it says the size H3 is
  handed. Tiles, the bin, the library, pins and the viewer show the picture through the loader's own reader. Calls: a
  crop turns and mirrors with the picture (the loader's editor keeps it in place when mirroring); a place's framing on
  a shot's first frame is the place card's picture, set up on the card.
- **Videos.** A video card in the viewer: its frame with the crop dragged on it, Mirror, Whole frame, the shape; the
  trim on a strip of its frames with its waveform. A person's video opens the same in a window; a voice has Trim.
  The typed start and end are gone. A person's video tile shows its crop and mirror.
- **Where it lives.** A picture, a person's video or a voice carries its settings in its own entry (after the file
  name); a video or sound card on the card. So it goes wherever the file goes (bin, bars, pins, a place's draw, the
  library, what each clip is signed by), the same file set up two ways is two items, and a change marks only the
  clips it is on. Not in the storyboard text.
- **A swap bar's mask.** Under "Remake only around who they replace": Widen the area by (grow, 16), Soften its edge
  over (feather, 0), Keep who they replace as filmed and remake everything else (invert), and what H3 is shown of the
  area remade (as filmed, blurred, a negative, both; Blur it by). Hide is in because the bar hands H3 its stretch of
  the video with the person in it as filmed. The engine shapes each clip's mask from them (the paste-back edge
  follows the feather) and hides with the loader's own function. Defaults are what it was, so nothing renders again.
  Text: `mask shape: grow 24, feather 8, invert, hide blur 24` under the video card.
- Crop to mask and a reference strength below 1 are not offered: a run refuses both.

**The page's own player, draft then finish, and editing a finished film (agreed with the owner, 12-19; built 12-19, as
built at the end of this item).**
In this order:
- **The page's own player.** The viewer and Play film play the film straight from the clips' kept takes: two clips
  loaded in turn so joins have no gap, drawn through a shader on the page that applies every edit below as it plays,
  two clips overlapping for a dissolve. Any change shows at once, with nothing queued. The engine puts the film
  together with the same formulas, and its file is needed only for Download.
- **Draft then finish.** Renders are always drafts: the upscale pass tick comes off the page's settings page (the
  box keeps its own); the upscale settings stay there, as how upscaling is done. "Upscale" beside Render
  upscales the picked take of every clip not yet upscaled; "Upscale this take" on a clip. An upscaled take is the same
  take with "upscaled" on it, not a new one; the viewer, Play film and Download use the upscaled version where there is
  one; one not upscaled shows its draft. Changing the upscale settings marks upscaled takes as needing upscaling
  again and leaves drafts alone.
- **Black and white, and colour.** On a look card: "Make the shots it is on black and white", and brightness,
  contrast, saturation and the rest of an editor's simplest colour panel (gamma, warmth). They act wherever the
  look's bars are, bridges included when a bar covers them; where a bar ends the next clip is as rendered (a bar
  ending on a shot before a bridge: at the bridge's start). The look's words go to H3 as typed; nothing is added. True
  black and white: each frame's brightness, no colour left; on or off.
- **Editing a finished film.** Fade in from black / out to black on a shot's start or end at a cut or the film's
  ends, dragged from the clip's top corner, the sound fading with it. A dissolve on a cut, dragged on the cut, the
  two shots overlapping by that many frames and their sound crossfading, up to what both have to spare. Speed 0.25x
  to 4x, its sound stretched at its own pitch; reverse, silent (Comfy writes a reversed copy); a freeze of the first
  or last frame for a length dragged out, silent: these three on a shot with a cut on both sides, as the trim is.
  Volume in dB, or mute, on any shot or bridge.
- All of it after rendering: nothing renders again, and each clip is drawn at its length on screen.
- **As built (12-19).** The player draws from the picked takes through a WebGL shader; the next clips load ahead, a
  dissolve plays two at once; a clip with no take is grey with its words, in its place. A playhead runs on the
  timeline; clicking the ruler shows the film from there. The engine's last stage (post_film) does the same with the
  same formulas when the film is put together. Calls, replacing the trim's of 12-18: a take is kept as rendered, with
  nothing done to it; everything after rendering is the clip's (`trim`, `speed`, `reverse`, `freeze 12 0`, `fade 12 0`,
  `dissolve 12`, `volume -6`, `mute`) and the look's (`colour: black and white, contrast 20`), written in the text for
  the plan check and the film Download puts together, never in a render. So none of it marks a clip as needing
  rendering, and picking another take leaves it as it is. Pictures on frames stay on the frame rendered: a trim, speed
  or reverse moves where they show, never what renders; one a trim cuts off is drawn faint at the clip's edge.
  Fades from a shot's top corners, a hold of the first or last frame from its bottom corners (dragged right), a
  dissolve by dragging the cut sideways (a crossed band, the shots overlapping); a cut with a dissolve has no fade.
  Speed (16 steps, 0.25x to 4x), "Play it backwards, silent", Volume (-30 to +12 dB) and Mute in the panel, and "Done
  to it after rendering" listing the fades, holds and dissolve, each with a ✕. A look card: "Make the shots it is on
  black and white" and Brightness, Contrast, Saturation, Gamma, Warmth (double-click puts one back). Upscale and
  Upscale this take are greyed while a clip they would include needs rendering (upscaling never makes a draft); a
  take upscaled with other settings plays its draft and says "needs upscaling". Download's film needs every
  clip rendered; out of date, it is put together from the cache first, finished clips at their finished size and
  drafts scaled to it. Each clip's own file is its finished take where there is one, without the edits. Takes
  made before this keep their names (a trimmed one is made again, from the cache). Tested on the owner's Comfy, a
  two-shot test film from the cache: page frame against exported frame within 1.3 levels on average (5 at most) for
  colour, black and white, a fade and a dissolve on test-pattern takes, each frame the same one (reverse, 1.5x, a
  hold); 75 frames on the timeline and in the file; Finish of the 1.6 s shot rendered nothing and upscaled one; a
  mixed Export rendered nothing.

**LUTs on a look card, and the viewer always at the marker (built 12-19, as built).**
- **The viewer** always shows the film where the marker is; there is no other viewer mode. Clicking a clip puts the
  marker on its first frame (a cut: the next shot's), selecting a card or a bar puts it on the first clip the card is
  on when it isn't on one already, the ruler and Space as before. The caption names the clip under the marker and its
  take's state. A video or sound card's part, crop and mirror are chosen in a window (Choose its part). Use this frame
  takes the clip under the marker.
- **A LUT on a look card:** a 3D .cube and a strength (0 to 1), under the colour settings; `lut: gmic/bw/kodak-tri-x-400.cube, 0.8`
  under the look (the path in the library, or the file in Comfy's input folder; the strength left off at 1). From
  Browse the library (a list in the panel grouped Film stocks, Black and white, Grades, each with whose it is;
  moving over a name, or through the list with the arrow keys from its box, shows it in the viewer at once; a click
  or Enter keeps it, leaving the list or Escape puts back the one kept; typing narrows the list; selecting
  anything, the look itself included, shuts it), From Comfy's
  folders (.cube files) or From the computer. Refused when picked, with the reason: not a 3D .cube, a 1D shaper ahead
  of the table, an input range other than 0 to 1, or a name, title or note that says camera log (S-Log, LogC, V-Log,
  Cineon and the like). The engine reads it the same way and the plan check refuses a film naming one it can't use.
  Order in both: warmth, brightness, contrast, saturation, gamma, the LUT mixed with the frame before it at its
  strength, black and white. Trilinear in both: the engine through grid_sample, the page as a 2D texture of the blue
  slices (float where the browser has it), red and green by the texture's filter, blue blended by hand. Never sent.
- **The library** (`luts/`, 176 files), one entry per film stock: 18 stocks made with spektrafilm from the makers'
  published measurements (12-27; CC BY-SA 4.0; `luts/spektrafilm/CHANGELOG.txt` says how), and for everything else the
  RawTherapee / G'MIC film simulation collection from NatronGitHub/clut (CC BY-SA 4.0), matched by eye by its authors.
  Each in its own folder with its licence and credits, and `luts/THIRD_PARTY.md`. G'MIC's are converted from its Hald
  CLUTs to 33 steps a side, marked as converted.
- **Tested on the owner's Comfy, 12-19,** a two-shot test film with a bridge, test-pattern takes and a temporary
  readout (no film was in the cache under today's code: during the test a piece stood in for itself unsampled and
  nothing went into the cache). Page frame against exported frame, exact cell averages of the full frames: the
  graded shots (a LUT at 1 and at 0.5 on its own, at 1 with the colour settings, at 0.5 with the colour settings and
  black and white) within 1.8 to 2.3 levels on average (4.5 at most), the ungraded bridge 2.3: video decoding and the
  export's encode, the same with or without a grade (graded minus ungraded within 0.15 by channel). All 224 library
  files read through Comfy; the conversions against their Hald images 0.2 levels on average (the worst file 0.74).

**Cards and videos, second round** (agreed with the owner, 12-15: each needs engine work)
- A LoRA that belongs to a card; a structure guide on some shots only; a swap with a drawn mask; carrying on from a video anywhere but the first shot. All four built 12-18.
- The footage lane (a long video remade stretch by stretch, carrying on from a clip) from section 15. Built 12-18.

**From section 15's second wave, not started**
- Comparing settings side by side from the page. Built 12-19 (Compare, one setting at a time).
- The music video page rebuilt around this one: last of all, after the page's polish (the owner, 12-17).

**Found in use, not built**
- (12-15, the owner, from a day of use: renders, re-renders and keystones from the page are good across the board.)

**What a long-time Comfy user would reach for and not find** (the reviewer's, 12-15, asked for by the owner; not weighed with him yet)
- Several takes of a clip in one go: "roll 4" and pick. Built 12-16: Roll 4 beside New take.
- A LoRA that belongs to a card: a character or style LoRA that rides with its person or look, on only the shots they are on. Built 12-18.
- Per-shot overrides of the film's settings: steps, sampler, shifts, LoRA strengths, for the one shot that needs them. Built 12-18.
- A picture as a shot's first or last frame, straight from the shot's panel. Built 12-17: Pictures on frames, any frame.
- Pictures already on the machine: choose from Comfy's input and output folders, not only upload; send a finished frame of one shot to a card or to the next shot's first frame. Built 12-17 (sounds and videos too).
- Draft then finish: work small and fast, then one button to run the upscale pass over the takes that were picked. Built 12-19: Finish.
- Getting the film out: save or download the finished file under the film's name, and each clip's take as its own file. Built 12-17: Export (output/h3_storyboard/<film>).
- The way back into the graph: open a shot or the film as a workflow in Comfy, for anyone who wants to wire something the page doesn't offer. Built 12-19 as a take's link to its run.
- The queue: see what is waiting in Comfy, and cancel only this film's job. Built 12-17.

**Idea pile** (the owner's, not weighed yet)
- Saved cards: any card kept outside its film and loaded into another, the way saved settings are, so a person, a place or a look is made once and reused. Built 12-19.
- The frames a bridge holds of each shot, shown on the bridge's clip as handles that are dragged to set the overlap, past 22 too. Built 12-17 (the paragraph above on lengths on screen).
- More effects on a look card besides colour (the owner, 12-19): vignette, grain, and the like (colour fringing for a
  VHS look, ghosting, lens distortion, curve presets). Worked out further with the owner the same day:
  - **A stock's own grain.** A checkbox, "use this stock's own grain", shown when the LUT picked is a film stock (a
    grade has no stock to take it from); never forced. Each stock's grain from its published numbers, not guessed
    from its ISO: Kodak and Fuji datasheets give RMS granularity for black and white and slide films (Tri-X about
    17, T-Max 100 about 8, Velvia 50 about 8), Kodak's colour negatives a Print Grain Index (Portra 400 about 37), a
    different scale needing a conversion; old Polaroid and Agfa stocks have patchier data. A physical model to
    draw it from: Newson et al. 2017, a stochastic film grain model (grains as randomly placed crystals of a given
    size), with published code; any resolution.
  - **Film size.** Presets by gauge (8mm, 16mm, 35mm and the like), with lens distortion and other lens presets
    beside them. The published grain numbers are measured on the film itself, so grain on screen scales with how
    much the frame is enlarged: 16mm about twice as coarse as 35mm, 8mm more. The gauge does more of the work than
    the lens; exact accuracy would need the lens and the film size, to be settled later.
  - **Page and engine: the same randomness, not the same pattern (the owner).** The grain's size, strength and
    character the same in the viewer and the export; the specks need not be the same ones. So the engine can use the
    best (slow) method and the page a fast one in its shader, tuned to the same statistics; checked by measuring
    grain strength and speck size on both, as the colour is checked by numbers. The page makes its grain at the
    film's own resolution and scales it with the picture, or the viewer's grain changes with the window's size.
  - **The order (the owner): the glass first, the film last.** In a real camera the lens acts on the light before
    the film does. A soft picture with crisp grain on it reads as film; grain blurred with the picture reads as a
    bad JPEG. In order:
    1. The lens: softness, colour fringing, dark corners (vignette), glow around bright things.
    2. Halation: a soft reddish halo around only the very brightest things, from light bouncing back off the film's
       own backing; tighter than lens glow, which is wider and neutral. Inside the film, so before the stock's
       colours. It differs by stock: most hold it back with an anti-halation layer.
    3. The stock: the colour settings, then the LUT, as built.
    4. Black and white, before the grain: a black and white stock's grain is grey, a colour stock's slightly
       coloured (a grain per colour layer).
    5. Grain, crisp, over everything above. Strongest in the midtones, fading in deep shadows and bright highlights
       (the published numbers are measured at one density).
    6. Gate weave (the small gauges' tell, the owner): the frame wobbles a little in the gate, more the smaller the
       film; picture and grain move together. A part-pixel shift would soften the grain, so the picture is moved
       before the grain goes on and the grain drawn at the same offset.
    7. Fades and dissolves, as now: edits made after the film was shot.
  - **Others' tools (the reviewer, from memory, not checked):** FilmConvert and Dehancer (commercial) pick a stock and
    a film size and give that stock's grain; DaVinci Resolve's film grain has stock and gauge presets. No open or
    Comfy one tied to real stock data is known; the Comfy grain nodes known are plain noise with a strength.
- Frame interpolation in Upscale (the reviewer, 12-20): the film smoothed from 24 to 48 or 60 fps, beside the upscale,
  as Comfy video work usually does it with a frame interpolation pack. After the beta, with the look's effects (the owner).
- A film that loops (the owner, 12-15). The likely way (the reviewer's reading, not tried): a bridge after the last shot that arrives at shot 1. A bridge is drawn after its two shots, from their own frames, so closing the loop would re-render neither; for one shot it runs from its end to its own start. Built 12-18 that way (above, "Stage 4").
- Trimming a finished shot that no join relies on, and more or less anything a standard video editor does to a standalone clip. (Section 11.4 decided a new length is a new shot because joins are made from a shot's own frames; a shot with a cut on both sides has no join depending on it, which is the opening.) The trim built 12-18. Built 12-20 (the owner): shots moved with their cards (a sound that runs along stays where it starts); a run leaving from beside a bridge leaves a blank shot of its length holding the bridges, else the film closes up; landing on a cut gives cuts, on a bridge a bridge both sides; Delete the same, Delete on a blank shot closes up; copy, cut and paste (takes and seed kept, into other films with their cards), Alt-drag for a copy; redo; Ctrl / Shift click and box selection (Shift or Ctrl and a drag on empty timeline; a plain drag scrubs). Order or time (11.5): a film is in time while a bar runs along it (a sound copied, rolled or laid under, a video handed by stretch or keeping its sound), said on the timeline's line; then a shot moved or deleted always leaves a blank shot. Shots dropped on a blank shot's middle (or pasted with it selected) take its place and its bridges; in time, what they leave of it stays blank. A blank the page leaves says why on its clip and panel.

- Basic and full toolsets (the owner, 12-17; long assumed, never discussed till now). Once what the page does is settled,
  go through the whole page and sort every control into what everyone needs to make a film (click a few things, fill
  some boxes, prompt) and what only a power user reaches for (pictures on frames, holds and redraws, and the like).
  The basic things first; the rest after them, collapsible, still there. On first use a person picks the basic or the
  full toolset: basic opens with the advanced parts collapsed, to be ignored; full shows everything, much as now.
  Section 0's "a simple surface has to exist beside the full one" is this. One reading to start from (12-17, on holds):
  time on the timeline is whose words are on screen; a hold is a tie between a bridge and a shot, not a stretch of time,
  so it can live with the advanced controls without changing what the basic timeline shows.
  Every control sorted into three buckets on 12-19 (everyone; advanced, the page writes H3's prompting; expert, needs H3
  or the engine), with a layout plan; the layout comes first, the tiers as their own step after. Built 12-19: panels that
  resize, fold and are kept per browser; lanes in three heights with shy rows; anything set on a clip shows on it, with
  Put back. Then the left panel as two tabs (In this film with + New and a search; Library, searched, loaded by a click
  or a drag onto a shot) and a card made from any file dropped off a clip.
  Built 12-26: a card is made in a window (+ New in either tab, + Variant, one picture dropped; a kind's + in
  this film's tab adds one from the library), so a
  click elsewhere never loses what was typed; every choice of how a card is sent or used is in that window (the owner,
  12-26: nobody should have to find the rest of it on the right; it can be left for each shot), and a sound's or video's
  is kept on the card (`c.start`) for its next bars to start with. A look is two things and is said as two
  everywhere (the owner, 12-26): in the prompt, and after rendering. What a kind does is said beside it under + New, in its
  window and in the card guide (`#cards`), all from `cards.js`; it is nowhere until Add to film or, from the Library tab, Save to library.
  Then the film in the details panel when nothing is selected: the whole film and the settings as folding sections
  (the Whole film window, the Settings page and their top-bar buttons gone), each row marked with its bucket.
  As built 12-20: Basic and Full in the top bar, asked on first open, kept per browser; basic folds each panel's tier 2
  and 3 controls into one Advanced fold and leaves the overlap tabs, the tail handle handle and the ways to add
  pictures on frames off the timeline; what is set still shows, with Put back.
  After use (12-20): holds and tail handles are full only (not shown in basic at all); a character's keep level is
  basic. What a clip is sent (the owner, 12-20): a window beside its words, each part tinted by source (its words, a
  card, the film's layout, the page's sentence); a click on a part the page or engine writes changes it or leaves it
  out, on the clip or in the whole film, in basic too; in full a clip can be sent as written. It teaches H3 prompting.
  Built 12-20: the engine marks parts and checks the marked copy against what is sent; changes are part: lines.
  Ordered and formatted (the owner's brief, 12-20: what a thing needs first, then what adds to the film, last what only
  the page shows; text on a panel at a minimum, explanations on hover, an instruction inside its control until used;
  Basic and Full the same things in the same order; a control shows its own effect; clean and dark). Built 12-20: one
  kit every panel is made from (`sb.js`, "the panels' kit"): a heading; a text box with its name set into its top edge
  and what to type as its placeholder; rows of a name and a control; folding sections kept per browser; cards as
  coloured chips; one add-a-file control with Comfy's folders beside it; sliders filled from where they rest. A shot or
  bridge: its state in the heading, the words (What it is sent on the box's edge), the cards on it as chips (one the
  words don't name is outlined), Takes with the render button, Length, After rendering, then in Full pictures on frames
  and its own settings. A card: thumbnail, name and colour in the heading; its words; its pictures (one tile takes
  pictures and videos; a place's Create a picture from a description beside them); Keep only once it has a picture; a voice; actions last.
  A bar: On these shots, then The card. The film (the Whole film tab; 12-26): what is sent to every shot, its language, the
  keystone; Render settings, always open (template, shape, megapixels, model, steps, upscale, LoRAs: the owner's order); the rest folded, most used
  first. The box's own routes (pins list, places, long videos) aren't on the page and are off in its runs.
  The top bar in the order a film is made (Render the page's one filled button, Upscale, Download), Play
  film as a button in the viewer, the timeline's keys under "?", every window with one heading and one last row.
  Nothing a control does, sends or is tiered as changed.
  Pictures on the timeline (the owner, 12-20; built 12-20): the button beside Shots steps through words, pictures,
  pictures with the words over them on a tint. Each block shows frames of its picked take along its length, one per
  frame's width, each the frame the film shows where that picture starts (trim, speed, backwards and held frames
  included; a look's black and white; not its colours or LUT), read from the take's scrubbing copy and kept.

- Settings (the owner, 12-20; built 12-20). A Settings window from the top bar: the person's own settings in Comfy's
  own settings file (`H3Royale.*`, shared with the results page through `prefs.js`), so they follow them to any browser:
  what a new film starts from (the last film's settings, the defaults or saved settings; no longer the last run's), its
  language, first shot length, cut or bridge for a new shot, bridge joins (full), Roll's count, a ping when a render
  finishes (tab mark, sound, both, a notification only where the browser allows it), volume and start muted (the player
  gained both), time as seconds, frames or timecode, Reset layout; takes kept (space used, clear the unpicked, one film
  or all); the export folder and name pattern; and the Comfy-wide rows the results page has. Each film reopens where
  it was left (marker, selection, scroll); shy rows and Basic / Full moved into the same keeping. Panel sizes stay per
  browser.

- RefMods on cards, as built (the owner, 12-20). A RefMod (a saved, encoded look, voice or both from the Fantastic H3
  Prompt Builder pack's library) is a third source wherever a card takes a picture, a video or a sound: a character's,
  place's or thing's pictures, a character's voice, a picture card, a sound card, a video card. A tile with its name on
  the card; Look strength and Voice strength (0.05 to 2, tier 2). Not a file: no crop, part, frame or exact framing,
  and a sound or video card that is one offers only "a reference" / "my own words" on its bars. Text: `refmod: name,
  look 0.8, voice 1` under the card. The engine's one change: a card's RefMod is handed to the pieces that card is on
  (the look where it is seen, the voice where the person speaks, never under a copied recording) and to no other, its
  tag numbered after the piece's own media, the card's lines written as with a picture, a video or a sample; a stack
  whose RefMods are all on cards leaves every other piece as it was, cache name included. It counts in H3's 9 pictures,
  3 videos and 3 sounds, and a change that would go past them is taken back with the reason. The page wires one stack
  of the film's RefMods into each run. Not built: RefMod strength in Compare (a card's strength is the card's, and
  Compare changes one clip's own values). Tested 12-20 on the owner's Comfy: headless in Basic and Full (picking, the
  tile, strengths, the text out and back, what each clip is handed, the bars' choices, the count limit); rendered,
  two 1.6 s shots with the test subject's RefMod on shot 1: it read `<Picture 1>` there and nothing on shot 2, and
  after a strength change shot 1 rendered again and shot 2 came from the cache.

- Music videos, as built (the owner, 12-20). A mode of this page: a film is one once a sound card is used
  as Direct copy with It's music ticked (Films: New music video; the list marks them). The song's facts are the film's (`P.song`:
  artist, title, lyric lines with their times and singers, their offset, the version looked up); its waveform and
  beats are read in the browser (`song_core.js`, copied from the old page's `mv_core.js`, which is untouched). The
  wizard (the song, who is in it, where and the look, the shots; every step skippable; opened again from the film's
  panel or beside Song on the timeline) makes ordinary cards and shots: characters over the whole film, places taking
  turns a few shots each, the look over it all, and the clips: one setting, Longest clip (15 s, H3's limit; the
  owner, 12-21: no minimum, no paces, shots and bridges treated alike, each as long as it can be). Every cut lands
  just ahead of a sung line (0.25 to 1.2 s, aiming at 0.5), so each clip holds whole lines; where nothing is sung a
  cut is free, better on a beat; a cut on a line or inside one only when the longest clip forces it. Solved over the
  whole stretch at once (the fewest clips whose cuts are all good), joined by bridges or cuts; the words for every
  clip go on bridges too. The Song lane under the shots: waveform,
  beats, each lyric line where it is sung (clicked for the marker, dragged for its time), the song past the last shot
  with Add shots to cover it. The Lyrics tab: every line, the one sung lit and in view while the film plays, a click
  to go there, words typed in place, its time set to the marker, an .lrc pasted or dropped, plain lines pasted as new
  words on the timed lines. A clip under the song shows the lines sung in it and is sent them through its words as a
  sung line typed by hand would be (the page's wording, unchanged), for the line's singer or the first of the song's
  singers who is on the clip; Sung by changes it for one clip; no one singing gets the mouths-closed sentence. Calls
  made: a line has one singer (the page has no wording for two singing one line together); a line's words are spread
  evenly to the next line, 8 s at most, as the old page did, except that a cut up to 1.2 s ahead of the next line
  leaves the whole line in the clip before it; Auto timeline over part of the film lands the shots after
  it as near to where they were as H3's lengths allow and says by how much (they rarely add up exactly, as with a blank
  shot); an edge dragged still moves what follows, as on any film. A clip starting on a sung line or up to 0.75 s into
  one has a red edge and a note. An empty stretch (a blank shot in time) has Fill it and Close it, and rendering
  waits while one is open. Playing an unrendered stretch plays the song. Tested 12-20 on the owner's Comfy, headless,
  Basic and Full, with a click track and made-up lines: the wizard end to end, the lyrics following playback and
  jumping on a click, a line edited and dragged, a shot deleted then filled and closed, Add shots to cover it, Auto
  timeline over two shots and its undo, the red edge, what a shot is sent; the lrclib lookup once. Rendered: one 1.6 s
  shot under the song; the take's loudness over time matched the song's (0.996). Not rendered: a sung line judged by
  eye, a whole film, several singers, a bridge under the song.

- A black and white mode (the owner, 12-16, from the audit): H3 asked for black and white gives a desaturated picture; the take is re-encoded to true black and white after rendering, on any shots that ask for it. Built 12-19: "Make the shots it is on black and white" on a look card.

# Steer: an experiment, archived (12-17)

This branch was archived as the tag `archive/steer-2026-12-17` and is not in v2. To look at it again:
`git checkout archive/steer-2026-12-17`.

## What it was
H3 Latent Steer's method (github.com/randallvollen-boop/h3-latent-steer) built into the Royale: a video's frames,
encoded at the take's size, ride along with each piece as keyframe guides at the same frames, for the first steps
only, seen only by the first blocks of the model. Settings on the Royale box:
```
steer steps = 3          how many of the first steps the video is in. 0 = off
steer video = 1          which of the media loader's videos steers; not handed to H3 as a reference
steer blocks = 0-19      which of the model's 50 blocks see it
steer cut out = person   only who SAM3 finds steers, cut out of the video
steer backdrop = 2       the loader's picture put behind the cut-out. 0 = grey
```
Steered takes are in the piece cache, told apart by their frames of the steer video, steps, blocks and cut-out.

## Setup of every test
H3 ref2va (Singularity int8), the 4-step ref2v turbo LoRA at 6 steps, er_sde / beta, shift 12. Zara
(input/cast/zara_track.png) and a diner picture as references; shot line "{zara} stands in the middle of {diner},
looking around her in confusion." (Travolta) or "{zara} performs a drunken-fist kata in the middle of {diner}."
(Jackie). Graded by the user: a look score (10 = she is unchanged) and a thumbs up when the movement is enough of a
match to be useful. 2 to 4 seeds per setting (5150, 6150, 7150, 8150).

## What was found
Travolta (Pulp Fiction, 7.3 s, still camera, one person, mid shot, slow), 21:9, 175 frames. Runs S4, S5, T1.
- No steer: the movement 0 of 2.
- 2 of 6 steps, blocks 0-9 / 0-14 / 0-19: look 10 every time, the movement 0 of 6.
- 2 of 6 steps, blocks 0-29: the movement 2 of 2, look 8 (his black jacket, his room showing).
- 3 of 6 steps, blocks 0-19 / 0-21 / 0-24: the movement 4 of 4 each, look 8, 9, 9, 9 each (seed 5150 always had
  a green jacket). 0-17: a jacket on 3 of 4 (7-8). 0-9, 0-14: jackets on all (6).
- 3 of 6 steps, blocks 0-29: his room's objects copied and turned into diner things (reel-to-reel to coffee
  machines, CD racks to plate stacks), look 5. At 0-19 only the rough shapes and sizes carried, filled with
  diner things.
- His coat over his arm came through as her own outfit over her arm at 0-19, as other jackets elsewhere.
- The steer carries the donor's layout and camera; the place reference loses even as fully_preserved.
- Cut-out (SAM3 "person" over the diner picture), 3 of 6, 0-19: the diner kept 4 of 4, the coat gone 4 of 4, the
  movement solid 2 of 4 (the other two missed the start, then picked it up), look slightly worse than the whole
  frame. Travolta covered 13.2% of the frame.

Drunken Master (1978, 10.8 s, still camera, wide shot, fast full-body kata, letterboxed), 16:9, 260 frames. Runs
J1, J2, J3.
- Text alone: H3 has no idea what drunken boxing looks like.
- Whole frame, 3 of 6, 0-19: a vague feel of the movement only, and every take in his field, not the diner.
- Cut-out over the diner: the diner kept, the movement worse, her look worse. Jackie covered 4.4% of the frame.
- 3 of 8 steps (the post's numbers), whole frame: his field back, the movement still poor (stopped part way).

## Not tried
Any prompting beyond the generic shot line; a pinned first frame of her in the scene; a softer cut-out (feathered
edge, blurred backdrop); a donor rendered by H3 itself, as the post's were; a bigger take for a small figure.

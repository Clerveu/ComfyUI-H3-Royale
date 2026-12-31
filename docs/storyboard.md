# The storyboard page

[Back to the front page](../README.md) · [Install](../README.md#install) · [The Royale box](royale.md) · [The results page](results-page.md)

> This page is about making films. Comparing settings is on [the Royale page](royale.md).

Open `/h3royale/storyboard` on your ComfyUI's address, for example `http://127.0.0.1:8188/h3royale/storyboard`. ComfyUI serves it, and no workflow has to be open.

![The storyboard page: cards on the left, the film in the middle, the shot being written on the right, and the timeline underneath](media/storyboard-basic.png)

**On this page:** [Your first film](#your-first-film) · [Cards](#cards) · [Writing a shot](#writing-a-shot) · [Shots, bridges and cuts](#shots-bridges-and-cuts) · [Keeping things the same](#keeping-things-the-same) · [Rendering and takes](#rendering-and-takes) · [Sound](#sound) · [Music videos](#music-videos) · [Using a video you have](#using-a-video-you-have) · [Looks](#looks) · [After rendering](#after-rendering) · [The finished film](#the-finished-film) · [The timeline](#the-timeline) · [Settings](#settings)

## Your first film

The quickest way in is **Tutorials**, in the top bar: the first one takes you from an empty film to a finished shot. Or, on your own:

1. The page asks whether you want **Basic** or **Full**. Basic shows what every film needs. You can switch at any time in the top bar, and the film is the same in either.
2. Press **+ New** and make a **Character**: a name, a picture, and what they are ("a clown woman in a leather jacket"). Make a **Place** the same way.
3. Press **+ shot** on the timeline, and write what happens, using their names: `Zara sits on the couch in livingroom and laughs.` Their cards go on the shot as you type.
4. Press **Render**.
5. Press **+ shot** again for the next one. A bridge joins it to the last: click the bridge and write what happens between the two, or turn it into a cut.
6. When you like it, press **Upscale**, then **Print Film**.

> **H3 is Ron Burgundy: if it's in the prompt, it's on the screen.** Every word is read as something to show or hear, whatever it was meant as. "The rain hammers on the tin roof" brings a hammer. Write only what should be seen or heard.

## Cards

A card keeps something the same from shot to shot. Each card has a bar on the timeline, and it's on the shots its bar covers. Something that's only in one shot can just be written in the prompt.

| Card | What it does |
|---|---|
| **Character** | Keeps someone looking the same in every shot. Can have a voice, or be a narrator who is heard and not seen. |
| **Place** | Sets your shots somewhere, and keeps it the same place. |
| **Thing** | Keeps an object looking the same in every shot. |
| **Keystone** | Opens later shots the way an earlier one opened. |
| **Look** | Styles your shots: in the prompt, or after they're rendered. |
| **Camera** | Sets how your shots are filmed, and moves the camera. Twelve ready-made moves. |
| **Soundscape** | Puts background noise in: rain, traffic, a humming fridge. |
| **Music (described)** | Makes up new music for each shot, from your description. |
| **Sound file** | Puts your own recording in the film. |
| **Video** | Makes shots out of a video you have. |
| **Picture** (Full) | Takes one thing from a picture, like its colors. |
| **Summary** (Full) | Adds a sentence about the film, on just the shots you choose. |
| **LoRA** (Full) | Applies a LoRA to just the shots you choose, or wherever a character is. |

**What are these for?** under **+ New** opens a guide to all of them, with examples.

**Making them**
- **+ New** opens a window with everything that kind of card takes.
- Or drop files anywhere on the page. A picture asks whether it's a character, a place or a thing.
- Click a picture to crop it, turn it, mirror it or cap its size. Your file isn't touched.

**Putting them on shots**
- Type the card's name in the shot's words, drag the card onto the shot, or stretch its bar over more shots.
- Hold **Alt** as you drag a bar to drop a copy.

**Variants.** The same character soaked, a place at night. A variant borrows whatever you don't give it from its card. The arrow on a card under a shot's words swaps it for that shot. Two variants can be in one shot together.

**References.** H3 takes nine pictures, three videos and three sounds at a time. A film can have any number: each shot is only handed what's on the cards that are on it.

**RefMods.** With the Fantastic H3 Prompt Builder pack's library, a saved RefMod can stand in for a card's pictures or voice.

**The library.** **Save to library** on any card keeps it for other films.

## Writing a shot

https://github.com/user-attachments/assets/6c5c0b7a-eb64-4a30-ade5-4d232f585445

- **Names.** Typing a card's name puts it on the shot, and deleting the name takes it off. The rest of a name shows faintly as you type it: **Tab** finishes it.
- **Sent to every shot**, under **Whole film**, is for what never changes. A card named there goes on every shot and bridge.
- **Dialogue.** Write it the way a story does: `Zara says "Get out."` The page works out who is speaking and writes it in H3's speech format. Each line is listed under your words, where you can change who says it.
- **Voiceover.** Mark a line **Voiceover** and it's heard while the speaker's mouth stays closed. **Not spoken** is for writing on a sign.
- **Someone who talks and thinks in the same shot.** Make a second character for the thoughts and set it to a narrator. With both lines given to one person, their lips tend to keep moving through the voiceover. Put the same voice sample on both cards to make them sound alike.
- **A cut inside the shot.** Type it: `at 3s cut to a close-up of Zara`. `Cut to` with no time lets H3 choose the moment.

**What it is sent**, on the top edge of the words box, shows the whole prompt H3 is given, tinted by where each part came from. Click any part the page wrote to change it or empty it, for that shot or the whole film. In Full, **Send it as written** sends exactly your words and nothing else.

## Shots, bridges and cuts

- A **shot** is a clip of its own, up to 15 seconds, made from its words and its cards. It knows nothing about the shots around it.
- A **bridge** is a clip made between two finished shots. It starts on the real frames at the end of one and arrives on the real frames at the start of the next, so there is no cut. It has its own words, cards and takes.
- A **cut** is a cut.

**A bridge can change things on the way.** Put her in the dressing gown in one shot and the coat in the next, and say in the bridge that she puts it on. The same goes for places: one room can turn into another.

**Why long films don't wear out.** Chained clips are each rendered from the end of the last, so errors pile up. Here nothing is ever rendered from a bridge. Every frame is at most one step from a fresh render, however long the film is.

**Lengths** are what you see on screen. H3 makes clips in steps of 17 frames, so a length goes to the nearest one it can make.

**The last bridge can loop.** **Loop to shot 1** adds a bridge that arrives back where the film started.

### How a bridge joins its shots (Full)

| Joins as | What it does |
|---|---|
| **Smooth join** | Overlaps 22 frames of each shot: enough for H3 to see the movement and keep its pace. This is what a new bridge does. |
| **Quick join** | Overlaps 5 frames of each. For short transitions with little movement. |
| **Carry a movement through** | Overlaps 22, and the shot before renders 17 more past its end for the bridge to draw again. |

- You can also set the frames by hand, or overlap only one of the two shots, so the other side is a cut.
- Every shot after the first renders 17 frames ahead of its start that are never shown. The first frames of a clip can hesitate, and this way a bridge arrives on a shot that's already moving.
- Each end of a bridge is eased onto the colours of the shot it meets.

### Moving shots around

- Drag shots to move them; their cards go along. **Ctrl+C**, **Ctrl+X** and **Ctrl+V** copy, cut and paste them, into another film too.
- When a film runs in time with a song or a recording, a shot you move or delete leaves a **blank shot**, so everything after it stays in time. **Fill it** or **Close it**.

## Keeping things the same

Each shot is drawn fresh, so a room that's only described in words comes out different each time.

- **A place card with a picture**, used as **somewhere to stage shots in**: the same room, from any angle.
- **The same card, used as that exact framing**: every shot is framed like the picture, and the camera stays put. Match the film's shape to the picture's for the best result.
- **A keystone**: later shots open on an earlier shot's first frame, so the framing, the place and where everyone is standing all carry over. Tick **Keystone** under **Whole film** for shot 1, or select any shot and press **+ New**, **Keystone**. The opening frame itself is never shown. Keystones are roycho87's idea, used here for something else: see [If you know Geiru Keystone](#if-you-know-geiru-keystone).
- **No picture of the place?** Choose **Create a picture from a description** in the place's window. H3 draws four, and you pick one.
- **A picture on a frame** (Full): drop a picture on a shot to lock it to the first frame, the last, or any frame between.

### If you know Geiru Keystone

Keystones come from roycho87's [Geiru Context Suite](https://github.com/roycho87/geiru_context_suite). If you've used his, you'd expect this to be chaining clips. It isn't, on purpose, and that changes what a keystone is for.

**In a chain**, each clip starts on the last frames of the one before. That keeps the movement going, but every handoff wears the picture a little, and it adds up. Clip 1's first frame is the only one from before any of that. Geiru Keystone locks it into the start of every clip, which pulls them all back toward it.

**Here, nothing is chained.** Every shot is rendered fresh, so there's no wear to pull back from. Fresh shots have a different problem: they've never seen each other. The room, the framing and where everyone is standing can come out different every time. Locking the same first frame into the start of each one is what makes them match.

So the technique is his, and the problem it solves is another one.

| | Geiru Keystone, in a chain | A keystone here |
|---|---|---|
| **What joins the clips** | Each clip carries on from the last | A bridge, made between two finished shots |
| **What the keystone fixes** | Clips wearing out | Shots that don't match |
| **Without it** | The chain wears out faster | The film is just as clean, but the shots can look like different places |
| **Movement** | Carries on from wherever the last clip ended | Each shot starts from the same pose, and the bridge gets everyone back to it |
| **Changing one clip** | Everything after it was made from it | Only that shot and the bridges beside it, unless other shots open on it |

**Use one** for one person, in one place, doing one thing: dancing, talking to camera, working at a bench. **Leave it off** when people move from place to place, or when something changes and stays changed. For that, make a shot in each place and let the bridges travel between them.

**What you won't find:** Keystone Attention and late lock work on the frames carried over from the clip before. Nothing is carried over here, so they'd have nothing to do. Capstones aren't here either. If you want to chain clips, use his pack: that's what it's built for.

## Rendering and takes

- **Render** makes every shot and bridge that needs it, and says how many that is. A dot on each clip shows whether it's rendered. Change one shot, and only it and the bridges touching it render again.
- **Render this shot** does just the one you're on. **New take** makes another version. **Roll** makes several.
- Every take is kept with the film. Click a number to see it. Going back to an old take brings back the words, seed and settings that made it.
- Renders are drafts. **Upscale this take** does one; **Upscale** in the top bar does every take you've picked that isn't done yet. Needs the Latent Upscaler pack.
- **Compare** renders one shot several ways: steps, a LoRA's strength, other words, any of its settings, on as many seeds as you like. Pick the winner, and the shot takes its settings.
- A shot can have **its own settings**: steps, sampler, seed, LoRA strengths. Everything else stays the film's. In Basic, these and Compare are under **Advanced**.
- A clip that isn't rendered yet plays as a card with its words and pictures, with your sound under it. So you can watch the timing of the whole film before you render any of it.

## Sound

![A film cut to a recorded conversation: the spoken lines on the timeline, footsteps, strings and an attack laid over it, and a graveyard's ambience under all of it](media/storyboard-own-audio.png)

H3 makes sound for every shot by itself. To use your own, drop in a sound file and choose what it's **used as**:

| Used as | What it does |
|---|---|
| **Direct copy** | Plays your recording exactly as it is. H3 makes no sound of its own while it plays, and draws the picture around it: lips follow it. |
| **Overlay** | Lays your file over the finished shots, at the level you set. |
| **Ambience** | Loops your file under the finished shots with no seam, for as long as you drag it. |
| **Reference** | Hands your file to H3 to make something like it. |

- Drag a sound to the exact moment it should be heard, and drag its ends to trim it.
- Write what's heard in each shot, too: `Ben laughs`, `the door slams`. Type a recorded line word for word.
- An effect used as Direct copy silences H3 while it plays: its rain stops for the length of a door slam. Use the effect as an Overlay, or lay your own rain under the whole shot.
- **No sound from H3**, on a shot or bridge: only your own files are heard there.

### A recording of people talking

https://github.com/user-attachments/assets/1285310d-bd35-4c73-951a-a339ac3db8d6

1. Drop the recording on the first shot and choose **Direct copy**.
2. Click it, then **Find the spoken lines**. The first time, this downloads a 1.6 GB speech model.
3. **Add shots to cover it** lays out the shots, each cut in a pause. Set the longest clip, and whether they join with bridges or cuts.
4. Each shot lists the lines heard in it. Click one to put it in the shot's words, or type its number: `Zara says /3`.

A misheard word is corrected on the card.

## Music videos

https://github.com/user-attachments/assets/02889b99-2850-471e-96d4-e03f14705d88

**Films**, **New music video** opens a wizard in four steps. Every step can be skipped.

1. **The song.** A sound file, or a video. **Find lyrics** looks them up on [LRCLIB](https://lrclib.net), already timed, and lines them up with the singing in your file. Play it and watch the lines light up to check. **Longest clip** decides how fast it cuts, and the strip under the song shows where each shot would end, in red where it would land in the middle of a line.
2. **Who is in it**, and who sings.
3. **Where, and the look.** With several places, the film moves between them.
4. **The shots**: joined with bridges or cuts, and the words that go in all of them.

**Make the film** lays it all out in ordinary cards and shots that you can change like any others.

![A finished music video: the lyrics on the left, and the song's waveform, beats and lyric lines under the shots](media/storyboard-music-video.png)

- Each shot is sent the words sung in it. Move a cut or a line, and they follow.
- For a duet, say who sings each line.
- Mouths stay closed where nobody sings.
- **Your own words to someone else's song**: **Paste** plain lines in the **Lyrics** tab, and they take over the timing of the lines that are there.
- A clip that starts right on a sung word gets a red edge: a word on a clip's first frame tends to get missed.

Any film with a song used as **Direct copy** with **It's music** ticked is a music video.

## Using a video you have

https://github.com/user-attachments/assets/5a216a27-9bd0-4bfd-96dd-94d528cf8d91

Put a video on a shot, and it asks what it's for:

| Used as | What it does |
|---|---|
| **Put someone in it** | Your character takes the place of someone in the video, with the same moves and camera. |
| **A reference for my prompts** | Lets your words point at something in it: `Zara dances like the woman in {clip}`. |
| **Carry on from where it ends** | Starts your shot on the video's last frames. |
| **Follow its layout and camera** (Full) | Copies the video's framing and camera movement, with its people left out if you like. Needs the H3 Fun ControlNet model. |

- The video can be any length. **Cover all of it** adds the shots it takes, and each one is handed its own stretch.
- Drag the pictures inside the video's bar to choose which part the shots get.
- **Remake only around who they replace** leaves the rest of every frame exactly as it was filmed. Needs SAM 3.1.

## Looks

https://github.com/user-attachments/assets/b7f6361f-d600-4e00-a44f-5aee1c2442a4

A **Look** card works two ways, and you can use both:

- **In the prompt**: H3 is asked to draw your shots that way. "A 1950s Technicolor musical."
- **After rendering**: your finished shots are recoloured, and nothing renders again. Black and white, brightness, contrast, saturation, gamma, warmth, and a LUT.

**Browse the library** has 176 LUTs: 73 film stocks, 33 black and white films and 70 grades. Move down the list and each one shows on your film. **+ File** takes your own `.cube`.

![A silent film: black and white from a film stock's LUT, title cards, and a piano over the whole thing](media/storyboard-look.png)

## After rendering

None of this renders anything again.

```
Trim, Speed, Backwards      in the shot's panel. 0.25x to 4x
Hold a frame                drag in from the shot's bottom corners
Fade                        drag the triangles above the shot's corners
Dissolve                    drag a cut sideways
Volume, Mute                on any shot or bridge
```

Trim, speed, backwards and hold are for a shot with a cut on both sides. Backwards is silent. Slowing down repeats frames.

**Use this frame**, by the player, puts the frame you're looking at on a card, or makes it the first frame of the next shot.

## The finished film

**Print Film** saves the film as you see it in the player: one video, or every clip numbered for an editor. Download it, or save it to a folder of your own. **Sound** under **Whole film** can even out the loudness first.

## The timeline

This is every row of a 29-shot film.

![A 29-shot film with every row of its timeline open](media/storyboard-every-row.png)

- Drag a row by its name to move it. Select a few and **Group** them. Click a lane's title to fold it.
- The eye beside a row marks it shy, and **Hide shy rows** hides them all.
- The button beside **Shots** shows each clip's words, its pictures, or both.
- The wheel zooms, from the whole film down to single frames.
- Drag on the ruler or on empty timeline to scrub.

```
Space              play / pause
Delete             remove what's selected
Ctrl+Z             undo; Ctrl+Y redoes
Ctrl+C, X, V       copy, cut and paste shots
Ctrl+A             select every shot; Shift+click for a run of them, Ctrl+click for one more
Alt+drag           drop a copy
Tab                finish a card's name
Alt+1, 2, 3        fold the cards, the details, the timeline
Esc                back out one step
```

## Settings

**Whole film**, at the top of the right panel, has what every shot shares: the words sent to all of them, the language, the shape and size, the model, steps, LoRAs and everything else about the render. Sets of them can be saved as templates.

**Settings**, in the top bar, has your own: autosave, what a new film starts from, how many takes **Roll** makes, what happens when a render finishes, and time as seconds, frames or timecode. They're kept in ComfyUI, so they follow you to any browser. **On Your Disk**, in the same window, shows how big everything the pack keeps is, and clears any of it: for your takes, just the ones you didn't pick.

**Films** has all your films. They're kept in ComfyUI's user folder, and each opens where you left it.

Every render is also a run on [the results page](results-page.md), and a take links to its own.

## For agents

An AI agent can work this page by commands while you watch: [AGENTSstoryboard.md](../AGENTSstoryboard.md) (beta).

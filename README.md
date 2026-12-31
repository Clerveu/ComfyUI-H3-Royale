# H3 Royale

A ComfyUI node pack for MiniMax H3 video.

- **[The storyboard page](docs/storyboard.md)**: make a film on a timeline, as long as you like, without it degrading as it goes.
- Two sides of one coin, for finding out what your settings actually do:
  - **[The Royale](docs/royale.md)**: render one scene many ways at once.
  - **[The results page](docs/results-page.md)**: watch them side by side, rate them, and see which setting did what.
- **[The engine](#the-engine)**: what all of it runs on.

**Featuring 51\* features.**<br>
<sub>\* As determined by Claude Opus 5.6 in our final feature audit.</sub>

**This is 0.9, a public beta.** I made this for myself. Then I spent over a week building tutorials for it, so apparently I made it for you too.

It's good, and it would make me super happy to see others getting use out of it. But I've only ever used it the way I use it, so there are bound to be gaps I can't see. If something is broken, [tell me](https://github.com/Clerveu/ComfyUI-H3-Royale/issues) and I'll try to fix it. If it's confusing or missing something, [come talk about it](https://github.com/Clerveu/ComfyUI-H3-Royale/discussions). You don't need to credit me or link back.

[Install](#install) · [What it needs](#what-it-needs) · [All the docs](#reference) · [For AI agents](#for-ai-agents)

## The storyboard page

A page in your browser, served by ComfyUI. Make a card for everyone and everything in your film, put them on your shots, write what happens, and press Render.

![The storyboard page: cards on the left, the film in the middle, the shot being written on the right, and the timeline underneath](docs/media/storyboard-basic.png)

That's four shots, with three bridges carrying one into the next. This is every row of a bigger one: 29 shots, just under three minutes.

![A 29-shot film with every row of its timeline open: keystones, characters, places, things, looks, cameras, sounds, videos, music and LoRAs](docs/media/storyboard-every-row.png)

### Learn it by making something

There are eleven tutorials built into the page. In seven of them you make a real film yourself, one step at a time. In the other four you watch it being done. They start with your first shot, and go all the way to a music video with your own song. Press **Tutorials** at the top of the page.

### Write the shot, and the cards go where they belong

Type someone's name and their card goes on the shot. Delete it and it comes off. You write plain English, and the page writes H3's own prompt format around it. **What it is sent** shows you every word, and you can change any of it.

https://github.com/user-attachments/assets/6c5c0b7a-eb64-4a30-ade5-4d232f585445

### Make it as long as you like

The usual way to make a long AI video is to chain clips: each one continues from the end of the one before. Every link is a copy of a copy, so colours drift, detail goes soft, and faces wander.

Here every shot is rendered fresh. A **bridge** is then rendered between two finished shots: it starts on the real end of one and arrives on the real start of the next, so there is no cut. Nothing is ever rendered from a bridge, so nothing builds up. Where you want a cut, you use a cut.

Change one shot, and only that shot and the bridges touching it render again.

This is 16 shots and the 15 bridges between them, two and a half minutes. The last second looks like the first.

[![A run in 16 shots and 15 bridges, 2 minutes 34 seconds](https://img.youtube.com/vi/4NjcilVhwvI/hqdefault.jpg)](https://youtube.com/shorts/4NjcilVhwvI)

<sub>That run is there for one thing: the picture not wearing out. Her pace wanders from clip to clip because it was rendered with an older, shorter handoff between clips, since fixed, and with 5-second clips, far shorter than you'd use for real, to pack that many joins into one video.</sub>

### Use your own recording

Drop in a recording of people talking. The page finds each line and when it's said, lays out shots that cut in the pauses, and H3 draws the picture around your sound.

https://github.com/user-attachments/assets/1285310d-bd35-4c73-951a-a339ac3db8d6

### Make a music video

Give it a song. The page finds the lyrics, already timed, and cuts the whole song into shots that keep out of the middle of a line. Pick who sings, and each shot is told the words sung in it.

https://github.com/user-attachments/assets/02889b99-2850-471e-96d4-e03f14705d88

### Put someone in a video you already have

Your character takes someone's place, with the same moves, the same camera and the original sound. The video can be any length.

https://github.com/user-attachments/assets/5a216a27-9bd0-4bfd-96dd-94d528cf8d91

### Give it a look

176 film stocks, black and whites and grades, shown on your own film as you move down the list. Nothing renders again.

https://github.com/user-attachments/assets/b7f6361f-d600-4e00-a44f-5aee1c2442a4

### And the rest

- **Takes**: roll a shot as many times as you like and flip between them. Go back to an old one and its words and settings come back too.
- **Drafts first**: upscale only the takes you like.
- **Voices**: give a character a few seconds of recording and they keep that voice.
- **Variants**: the same character soaked, or in a coat, on the shots you choose.
- **Places**: no picture of your location? Describe it, and H3 draws four to pick from.
- **Ambience**: eight seconds of rain, looped under the whole film with no seam.
- **Loops**: the end of the film runs back into its beginning.
- **LoRAs**: on just the shots you choose, or wherever a character is.
- **Compare**: try a setting several ways on one shot, and keep the winner.
- **Agents** (beta): your AI agent can [make a film on the page](AGENTSstoryboard.md) while you watch.

**[Read more: the storyboard page](docs/storyboard.md)**

## The Royale and the results page

When I went looking for what other people used to compare MiniMax H3 renders side by side, I couldn't find a single tool that did it. So here's mine.

https://github.com/user-attachments/assets/c3762447-741b-470a-849b-a8b4cd83c1fe

### The Royale: set up the comparison

One box in ComfyUI. You set a scene up once, the way you normally would. Then you list what you want to try, one row each: a different number of steps, a LoRA on and off, a LoRA at five strengths, another model, different words in the prompt. The same goes for things a plain H3 workflow makes awkward: a LoRA on only some of the model's blocks, or kept off the sound; a saved character's look and voice at separate strengths; a picture held on a chosen frame.

Press Run once and it renders every version on the same seeds, so the only difference between any two of them is the thing you changed. It tells you what it is about to do and roughly how long it will take before it renders anything.

<img src="docs/media/royale-box.png" alt="The H3 Royale box with its panel open: every setting for the render on the left, what to compare on the right" width="640">

**[Read more: the Royale box](docs/royale.md)**

### The results page: look at what came back

A page in your browser that fills in while the run renders. Every take sits in a grid. Pick any two and watch them side by side on one playhead, or flip between them in place. As you watch, give each take a score out of ten, a thumbs up or down on whatever you care about, and a note.

https://github.com/user-attachments/assets/ae1175cc-4ec1-40c9-9682-415f15778a5c

Then lay the grid out by the settings you changed and colour it by your ratings. Now the whole run is one picture: a setting that helps shows up as a row of green, a setting that hurts as a row of red, and a setting that makes no difference as a patchwork. That is the part built for how people actually see things.

https://github.com/user-attachments/assets/97b21125-9320-42f2-a75e-b17b140d0799

**[Read more: the results page](docs/results-page.md)**

## The engine

If this were something you paid for, the engine would be half of what you were paying for. Unless you're running a Royale, you'll probably never touch it or need to know it's there. It's what does this:

- **Films that don't wear out.** Shots are rendered fresh, and bridges are locked to the real frames on both sides.
- **Only what changed renders again.** Every finished shot and bridge is kept, and used again wherever nothing about it has changed.
- **As many pictures, videos and sounds as you like.** H3 takes nine, three and three at a time. Each shot is handed just the ones it needs.
- **LoRAs where you want them.** On one shot, on some of the model's 50 blocks, or on the picture and not the sound.
- **Checks before it renders.** If H3 can't make what you've set up, it says so and says what to change, before your card does any work.
- **Time left, learned from your own card.**

It also ties the two halves together. **Compare** on the storyboard page is a Royale of a single shot in your film, and every render from the storyboard page is a run on the results page.

You can use it straight from ComfyUI, too. The H3 Royale box is a full node: with nothing to compare, it just renders your scene. It can even make a long one, [written as text](docs/long-scenes.md), though that part isn't really being developed any more and the storyboard page gives you far more to work with.

## Why I built it

### 1. Long videos that don't fall apart

I wanted long, continuous scenes where the last second looks as good as the first, and I wanted to write them the way you'd describe a scene to someone: this happens, then this, then this.

### 2. Finding out what a setting actually does

Every H3 render is a roll of the dice. Change a setting, render again, and the new clip is different, but you can't tell whether that was the setting or just the roll. To know, you have to render the same scene both ways on the same seed, and then again on a few more seeds to be sure, and then again for the next setting you're curious about. That is a lot of wiring, a lot of queueing, and at the end a folder full of videos with names like `00042.mp4`.

Then comes the harder half: actually comparing them. Nobody can watch thirty clips and hold in their head which one had which settings and which ones had the good hands. People are good at spotting a difference between two things side by side, and good at seeing a pattern in a picture. They are bad at remembering a pile of numbers.

## Install

1. Clone or download this folder into `ComfyUI/custom_nodes/`.
2. Install the [Fantastic H3 Prompt Builder](https://github.com/Adudeguyman/ComfyUI-Fantastic-MiniMaxH3-PromptBuilder) pack: pictures, videos and sounds go in through its media loader.
3. Restart ComfyUI.

Then, on your ComfyUI's address:

```
http://127.0.0.1:8188/h3royale/storyboard     the storyboard page
http://127.0.0.1:8188/h3royale                the results page
```

Both are also buttons at the top of the H3 Royale node.

The Royale's boxes are under **MiniMax H3/rolling**. Its starter workflow is `workflows/H3_Rolling_Royale.json`. The storyboard page doesn't need a workflow open.

### What it needs

- A ComfyUI recent enough to include native MiniMax H3 support.
- The H3 models, in ComfyUI's usual folders: a diffusion model ([MiniMax H3](https://huggingface.co/MiniMaxAI/MiniMax-H3)), the H3 text encoder, the video VAE and the audio VAE.
- **ffmpeg on PATH.** Every take is written with it; a run is refused with a message if it is missing.

| Pack | Needed for |
|---|---|
| [Fantastic H3 Prompt Builder](https://github.com/Adudeguyman/ComfyUI-Fantastic-MiniMaxH3-PromptBuilder) | The media loader every picture, video and sound goes in through. Also RefMods: saved characters, with their pictures and a voice. |
| [Minimax H3 Latent Upscaler](https://github.com/LBH-123-AI/Comfyui_Minimax_h3_latent_Upscaler) (optional) | Upscaling. Its [model files](https://huggingface.co/LBH-123-AI/Minimax_h3_latent_Upscaler) go in `models/latent_upscale_models`. |
| [H3 Modality LoRA Loader](https://github.com/Dantemss/ComfyUI-H3-Modality-Lora-Loader) (optional) | Setting how much of a LoRA reaches the picture, the sound and the words, each on its own number. A style LoRA can stay off the voice. |

| Optional model | Needed for |
|---|---|
| [SAM 3.1](https://huggingface.co/Comfy-Org/sam3.1/tree/main/checkpoints): `sam3.1_multiplex_fp16.safetensors` in `models/checkpoints` | Swapping someone in a video and leaving the rest of it as it was filmed. |
| [H3 Fun ControlNet](https://huggingface.co/Comfy-Org/MiniMax-H3): `minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors` in `models/model_patches` | Following a video's layout and camera. |
| Whisper large-v3-turbo, 1.6 GB: downloads itself the first time | Finding the spoken lines in a recording. |

### What it runs on

Built on a 32 GB card with 64 GB of RAM; nothing smaller has been tested. ComfyUI moves the model between the card and RAM as needed, so a smaller card makes a take slower rather than refusing it.

- **Card:** 24 to 32 GB recommended. 16 GB should work, slower.
- **RAM:** 64 GB recommended. The H3 model is about 21 GB and its text encoder up to 27 GB, and whatever doesn't fit on the card waits in RAM.

A long film doesn't need more of either. It is made one shot or bridge at a time and written to disk as it goes. Put simply, a 10 hour video is only as expensive as its biggest single clip.

If a take runs out of memory, make the longest clip shorter, or the picture smaller. For the Royale box that's `shot seconds`, `bridge seconds`, `mp` and `upscale mp`; the [Royale page](docs/royale.md#if-a-take-runs-out-of-memory) has the rest.

### What it keeps on disk

All of it is inside Comfy's own folders. Before your first render, in Comfy or on the storyboard page, a note says what and where.

- **A cache**, so the same piece is never rendered twice: `user/h3_royale_cache`. Up to 8 GB of rendered pieces, 4 GB of prompts and references as they were read and 4 GB of masks, the oldest going first, and pictures of places for 30 days.
- **A folder for each run**: `output/h3_royale`. The takes, small copies for the results page, what is needed to reopen the run, and your prompts (turn `keep words` off and they are left out).
- **Storyboard films**: `user/default/h3_storyboard`, with the takes they keep in `user/h3_royale_storyboard`. The rendered pieces behind those takes stay in the cache on top of its limit. Deleting a take lets its pieces go; deleting a film deletes its takes and its runs. A film always keeps its own words, whatever `keep words` says.
- **The pictures, videos and sounds you add** on the storyboard page or the box: `input/storyboard` and `input/h3_royale`.
- **Films you print**: `output/h3_storyboard`.
- **A speech model** (1.6 GB) in `models/whisper`, only if you use Find the spoken lines, which says so first.

**On Your Disk**, in Settings on the results page and the storyboard page, shows how big each of these is, with a button to clear it.

### Removing it

Deleting the pack, or uninstalling it from a manager, leaves the files above where they are. To take everything:

1. In Settings, under On Your Disk, press **Remove everything**. It deletes all of the above except the films you printed.
2. Close Comfy and delete the pack's folder from `custom_nodes`.

Already deleted the pack? These are the folders and files to delete, inside Comfy's folders:

```
user/h3_royale.json
user/h3_royale_cache/
user/h3_royale_storyboard/
user/default/h3_storyboard/
user/default/h3_musicvideo/
user/default/h3_royale_cards.json
user/default/h3_royale_templates.json
input/storyboard/
input/musicvideo/
input/h3_royale/
output/h3_royale/
output/h3_storyboard/                     the films you printed
output/h3_rolling/                        from earlier versions
models/whisper/whisper-large-v3-turbo/    if no other pack of yours uses it
```

If you gave the cache, the runs or the printed films a folder of their own in Settings, they are there instead.

## Reference

- [The storyboard page](docs/storyboard.md)
- [The Royale box](docs/royale.md), and its [cheat sheet](ROYALE_CHEATSHEET.md): every line an arm can take, with an example for each
- [The results page](docs/results-page.md)
- Storyboards written as text, no longer developed: [how they work](docs/long-scenes.md), a [cheat sheet](STORYBOARD_GUIDE.md) and [a full one, explained](STORYBOARD_EXAMPLE.md)

## Credits

- **roycho87** ([Geiru Context Suite](https://github.com/roycho87/geiru_context_suite), [NerdNotes](https://github.com/roycho87/NerdNotes)) helped with this directly. His feedback is why bridges overlap 22 frames. Locking a shot's real frames into the bridge, instead of only showing them to H3, is how his nodes do it.
- **Keystones are roycho87's too**, used here for something else. His keep a chain of clips from wearing out. Nothing is chained here, so ours keep separate shots looking like the same place. [How the two compare](docs/storyboard.md#if-you-know-geiru-keystone).
- **drozbay** ([MaskVidExperiments](https://github.com/drozbay/MaskVidExperiments)) and **seitanism** ([Motion-Context-MultiRef](https://github.com/seitanism/ComfyUI-H3-Motion-Context-MultiRef)) worked out the masked-latent method underneath his nodes, and **kijai** did ComfyUI's H3 support.
- The LUTs: 158 converted from the [RawTherapee / G'MIC film simulation collection](https://github.com/NatronGitHub/clut) (Pat David, Marc Roovers and others), and 18 made with [spektrafilm](https://github.com/andreavolpato/spektrafilm) by Andrea Volpato. Both are CC BY-SA 4.0; the details are in [`luts/`](luts/THIRD_PARTY.md).
- Timed lyrics come from [LRCLIB](https://lrclib.net).

No code from any of these projects is in this pack.

### Packs it uses directly

These do real work in here. You install them yourself, and H3 Royale runs their nodes.

- **Adudeguyman**, [Fantastic H3 Prompt Builder](https://github.com/Adudeguyman/ComfyUI-Fantastic-MiniMaxH3-PromptBuilder): the media loader every picture, video and sound goes in through, its mask window, and RefMods.
- **Dantemss**, [H3 Modality LoRA Loader](https://github.com/Dantemss/ComfyUI-H3-Modality-Lora-Loader): setting how much of a LoRA reaches the picture, the sound and the words.
- **LBH-123-AI**, [Minimax H3 Latent Upscaler](https://github.com/LBH-123-AI/Comfyui_Minimax_h3_latent_Upscaler): the upscaling.

If something here is wrong about your work, or I've missed crediting someone, open an issue and I'll fix it.

## For AI agents

If you are an agent reading this for someone, go to the file that matches what they asked for. Each one is written for you and stands on its own.

| They asked you to… | Read |
|---|---|
| install this, set it up, or check that it works | [`AGENTSinstall.md`](AGENTSinstall.md) |
| make a film or a long video | [`AGENTSstoryboard.md`](AGENTSstoryboard.md) (beta): the storyboard page, worked by commands |
| run a comparison, queue a run, read or rate results, or use the results page | [`AGENTS.md`](AGENTS.md), Part 1 |
| write arm lines | [`ROYALE_CHEATSHEET.md`](ROYALE_CHEATSHEET.md) |
| make a long video with the Royale box, from a storyboard written as text | [`AGENTS.md`](AGENTS.md), Part 2 (it builds on Part 1's queueing) |
| write a text storyboard's lines | [`STORYBOARD_GUIDE.md`](STORYBOARD_GUIDE.md) and [`STORYBOARD_EXAMPLE.md`](STORYBOARD_EXAMPLE.md) |

The rest of this page and the pages under `docs/` are written for people; you don't need them to do the work.

## License

MIT

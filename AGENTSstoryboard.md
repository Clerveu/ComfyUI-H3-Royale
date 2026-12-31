# For agents: making a film on the storyboard page (beta)

**This is a beta.** It is new (12-30-2026) and has hardly been used. Commands and their names can still change, and some of
them have never been tried on a real film.

The storyboard page (`<comfy>/h3royale/storyboard`) is where a film is made: cards for who and what is in it, shots and
bridges on a timeline, sound, rendering, and the finished file. You work it by sending commands. Each one is done in the
page itself, so anyone who has it open sees it happen, and Undo takes it back.

## Open the page
A page has to be open. One the person has open is used. With none open, open one nobody sees and leave it running:

    chrome --headless=new --user-data-dir=<a new empty folder> "<comfy>/h3royale/storyboard?agent"

(`msedge` works the same.) If the person opens the film later, the hidden page saves it and closes, and commands go to theirs.

## Send commands
    POST <comfy>/h3royale/agent
    {"do": "help"}                                   every command
    {"do": "help", "about": "shot"}                  every setting a shot has, and what each one takes
    {"do": "film"}                                   the open film: cards, timeline, what is rendered

`about` also takes `film`, `settings`, `bridge`, `card`, `bar`, a kind of card, or a command. A list of commands is done in order,
up to the first that is refused. A refusal says why, and changes nothing.

    [{"do": "new", "name": "Fixing a shot"},
     {"do": "add_card", "kind": "character", "name": "zara", "is": "a clown woman in a white short-sleeved shirt", "pictures": ["zara.jpg"]},
     {"do": "add_card", "kind": "place", "name": "control", "is": "a mission control room with a big red button on a console", "pictures": ["control.jpg"]},
     {"do": "add_shot", "cards": ["control"], "prompt": "Zara hits the button with her hand and all hell breaks loose.", "seconds": 5},
     {"do": "render", "wait": 100}]

`wait` holds the answer until the render ends or that many seconds pass. `{"do": "status", "wait": 100}` goes on waiting.
A render goes on if the page closes; its takes are on the film when it is next opened.

Files go in with Comfy's own `POST /upload/image` (form field `image`; pictures, videos and sounds alike). The name it
answers with is what a card takes.

## What the pieces are
    card       someone or something that stays the same from shot to shot
    shot       a clip of its own, up to 15.1 s, made from its words and the cards on it
    bridge     a clip that starts on the last frame of the shot before it and ends on the first frame of the shot after it
    cut        no clip: the next shot starts
    bar        where a card is on the timeline, and what it is for there
    take       one render of a clip. A clip keeps all of its takes and shows one

## What the tools do
    pictures on a card             H3 is handed them wherever the card is on. A character with none is someone new in every shot
    variant of a card              the same character, place or thing looking different. A bridge can have both looks on it
    place, used_as frame           every shot it is on is framed like its picture
    place, used_as stage           the place, from any angle
    keystone, on the film          every shot starts from the first frame of shot 1
    keystone, on a shot            that shot starts from the first frame of the shot it names
    every_shot, on the film        words sent to every shot and bridge
    narrator                       a character who is heard and not seen
    voice                          a sample of how a character sounds. With none, the voice is new in every shot
    soundscape, music              made by H3, new in every shot
    sound file, direct copy        it is the sound there. H3 makes none of its own while it plays
    sound file, overlay            plays once, over the finished shots
    sound file, ambience           goes round without a seam for as long as its bar is
    no_sound_from_h3               only the film's own sound files are heard there
    video, put someone in it       a character takes the place of someone in the video
    video, carry on                the shot starts on the video's last frames
    video, follow its layout       the shots keep its framing and camera movement
    look                           asked of H3 in the prompt, or done after rendering: black and white, color, a LUT
    draw_place                     four pictures of a place, made from a description
    music_video                    shots and bridges laid along a whole song, each ending just ahead of a sung line
    render with takes              the same words on another seed each
    pick                           shows another take. Its words and seed come back with it
    frame                          a frame of a take as a picture, for a card or to look at
    upscale                        the takes shown, made again bigger
    print                          the finished film, as a file on Comfy's machine

## How the engine behaves
**Shots and bridges.** Each shot is made on its own, from its words and its cards, and knows nothing of the clips around it. A
bridge is made once both of its shots exist: it is given the last frames of one and the first frames of the other as they are, and
draws what happens between them. Nothing is ever made from a bridge, so a long film doesn't wear down as it goes.

- When the two shots are so different that H3 finds no way from one to the other, it draws a cut inside the bridge.
- A bridge tends to take on the camera movement of its shots.
- Changing a shot renders that shot again and the bridges beside it. The rest comes back from the cache. With a keystone, every shot that opens like the changed one renders again too.

**How a bridge joins its shots** (`joins_as`): how many frames of each shot it is given.

    quick     5 frames. That fixes where everything is at the join, but is too few for H3 to see how fast it is moving,
              so the pace can change there. For short transitions with little movement
    smooth    22 frames, about a second: enough for H3 to see the movement and carry on at its pace. What a new bridge
              does. A shot too short to give 22 gives 5
    carry     22 frames and a tail handle. For movement that has to keep its pace all the way through

**Tail handle** (`tail_handle`). The last frames of a clip tend to be stiff. With one, the shot before renders 17 frames past its
end, which are never seen, and the bridge draws that stretch again itself. What happens at the very end of that shot can land
in the part the bridge draws. `overlap_frames` and `tail_handle` set the amounts by hand, in steps of 17 frames.

**Head handle** (the `lead_in` setting, on). The first frames of a clip can hesitate. Every shot after the first renders 17 frames
ahead of its start, which are never seen, so a bridge arrives on a shot that is already moving.

**One side only** (`overlaps`). A bridge can be joined to just the shot before it or just the one after. The other side is a cut.

**Keystone, and a place's exact framing.** Both lock one frame into that hidden head handle, so shots start from the same view. A
keystone is a frame of another shot, with whoever is in it, where they are and how they stand. A place's `frame` is its picture:
the room holds, and whoever is in it is free.

**Lengths.** H3 makes clips in steps of 17 frames at 24 a second, up to 15.1 s. A length goes to the nearest one.

**How much a clip can be given.** 9 pictures, 3 videos and 3 sounds, voices counted.

**Seeds.** The same words, cards, settings and seed give the same take. Another seed is another take of the same words.

**After rendering.** Trim, speed, backwards, hold, fade, dissolve, volume and mute, and a look's colors and LUT, are done to the take.
Changing them renders nothing. Trim, speed, backwards and hold are for a shot with a cut on both sides, a fade for a side with a cut or
the film's end, a dissolve for a shot with a cut before it.

**The film's settings.** `{"do": "help", "about": "settings"}` says what each one does: size, steps, sampler, shift, LoRAs, upscale.

## What to write in a shot
The page writes H3's format for you, from the cards and your words. `{"do": "sent", "what": "shot 1"}` shows the full prompt for a clip.

- How H3 reads a prompt: MiniMax's own guide,
  https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md
- Finished films to look at, with every prompt in them: `examples/storyboard_films.json`

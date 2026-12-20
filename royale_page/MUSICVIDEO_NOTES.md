# Music video page: working notes (not user docs)

Unfinished. Not linked from the README, AGENTS.md or the guides on purpose. Next step: a full audit and debug pass.

## What it is
`<comfy>/h3royale/musicvideo` (route in `royale_server.py`). A song, its timed lyrics and a timeline of shots,
compiled into an ordinary Royale storyboard and queued through Comfy's API. The engine is not touched.
- `musicvideo.html`: layout and styles (the results page's palette and spacing).
- `mv_core.js`: no DOM. Audio analysis, lrclib.net lookup, `layout` (copies `rolling_timeline.layout`'s arithmetic),
  `compile` (prompt, storyboard, media, RefMod picks, notes, flags), `autoTimeline`, Comfy calls.
- `mv.js`: the page. Projects are files in Comfy's user folder (`user/<user>/h3_musicvideo/<id>.json`, through Comfy's
  userdata API). One project per song: it is first written when it has something in it, then auto-saved a second
  after each change (or on Save with auto-save off). New, Open (list, delete), Duplicate (empty timeline). Swapping
  the song inside a project keeps its shots. This browser remembers the last project open and the auto-save switch.

## Decisions (the owner's, keep them)
- Nothing moves on its own. Every length is rounded down to H3's 17k+5 frames, so a cut lands on the notch at or
  before where it was dropped. No guards, no auto-stepping, no dead zones (tried, removed: miserable to use).
- While anything is dragged, the take's ruler shows through the waveform: every piece starts on T0 + 17n frames
  (bridges keep it; a hard cut shifts it 5). Dragging the first shot slides the whole ruler. Ends show their own ticks.
- One flag, never a fix: a cut right on a sung line, or up to 0.75 s into one. Red edge + a note.
- Hard cut = two shots touching; a gap = a bridge. Worked out from positions, nothing stored. The card's button and
  deleting a bridge open or close the gap.
- Click selects (and moves an open card); double-click opens the card; shift-click selects a block that drags as one;
  Delete; Ctrl+Z (all timeline edits); wheel zooms; the left column folds.
- Snapping reaches 8 px but never more than 0.35 s (zoomed out, 8 px was seconds).
- A shot is never held longer than 15 s; dragging an edge past it slides the shot at full length.
- Singing goes in each piece's `<d>` tag from the lyrics; a piece with words and nobody singing says mouths closed.
  RefMods give looks only: the voice is never used, the song is copied.
- Auto timeline: min/max shot and bridge set by the user, built from 17k+5 lengths, next shot landed ~0.5 s ahead
  of a line, nothing starting on a line; optional text for every piece.
- Prompt advice: "visuals become whatever she sings about" came out weird; don't suggest it.
- The preview plays the decoded samples (an `<audio>` element seeks VBR mp3 seconds off). The loader decodes whole
  files and cuts by sample, so the take's sound was always right.

## Proven
- Plan-only through the page: accepted, shot 1's sent words correct (one cast member, early version).
- Auto timeline over a 9.5 min song at three settings: lengths in range, every sung word placed.
- Browser tests (Playwright, headless, against the desktop Comfy) for each interaction above as it was added.

## Broken or unproven (for the audit)
- Owner, end of first session: resizing and auto-fill "still jacked up". Reproduce with him before fixing.
- Stored shot times (a, b) and drawn times differ (drawn is rounded to the grid). Edges are dragged from stored values;
  suspect for jumps and stuck edges.
- A full Render through the page: not yet watched end to end. Places, RefMod cast, several singers, keyframe bridges,
  overlap 22: never rendered from this page.
- Auto lyric lineup (`autoOffset`) is unsure on dense mixes; it says so and leaves the lyrics alone.
- lrclib.net often lists one file many times (same timing under several albums); folding identical ones was offered,
  not built.
- Tight auto-fill settings (2-5 s shots, 1-2 s bridges) can leave one cut on a line.

## Testing
- Logic: run `mv_core.js` in node with `global.window = {}`, build a project object, call `MV.layout` / `MV.compile`.
- Page: Playwright on another machine against `http://<comfy>:8188/h3royale/musicvideo`; delete the test projects after.
  Page files are read on every request (copy them to the desktop's checkout to try before committing); the route
  itself needs a Comfy restart.

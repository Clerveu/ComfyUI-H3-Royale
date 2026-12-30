"""The storyboard box: plain text in, a timeline for rolling_timeline out.

Nothing typed means nothing added. Every layer below is optional, and a missing one never raises and never
leaves a placeholder, an empty section or a half-built line in what H3 receives. One of H3's own section
headings (subject_definitions: ... non_diegetic_music:) that ends up with nothing under it is left out.

1. Just a prompt (the prompt box). Sent as typed, with every loaded picture, to every piece.

2. Pieces, in the storyboard box.  >  starts a shot,  ~  starts a bridge. A shot straight after a shot is a
   hard cut, in picture and sound. A bridge sits between two shots. Everything up to the next marker is
   that piece's text, line breaks or not. If the prompt has {beat} in it the text goes there; if it doesn't,
   the text goes on the end; with no prompt at all the text is the prompt.

3. Settings: bare lowercase words right after the marker, before the text.
     7s  or  158f    length (seconds snap to the nearest length H3 can make: 17k+5 frames, at least 22)
     image 3         hand picture_3 to this piece and every piece after it
     -image 2        stop handing picture_2 over, from this piece on
     video 2         the same for the media loader's videos, by its numbers: hand video 2 over (with its paired
     -video 2        soundtrack, when it has one) / stop
     audio 4         and for its sounds: a paired soundtrack or a sound on its own, as the loader numbers them.
     -audio 4        Each is handed to H3 whole; the prompt says what it is for. Three videos and three sounds a piece
     take 2          another roll of this piece (a different seed); take 1 is the normal one. Take N is the
                     seed the piece would have had + 7919 x (N - 1), which is not the piece any other seed of a
                     Royale run renders (short of 9 seeds and 82 shots at once)
     seed 5001       this exact seed for this piece
     solo            render only this piece (a bridge brings its two shots)
   On a shot only:
     pin image 3 first       lock picture_3 onto this shot's first frame
     pin image 3 last        ... its last frame
     pin image 3 frame 48    ... its frame 48 (the shot's first frame is 0; -1 is the last)
     pin image 3 start       ... the start of its head handle, which is never shown: the shot is framed like the picture
                             without the picture being seen (such a shot always has that handle, shot 1 too)
     pin source first        the source video, as a clip, starting on this shot's first frame (last: ending on its
                             last frame; frame 48: starting there). A stretch of it is a pin given as JSON
     pin audio 4 frame 48    the media loader's sound 4 (<Audio 4>), from its start, pinned from this shot's frame 48 on
                             (Comfy's Add Guide: H3 is steered to it from there; pin audio = pin audio 1)
     copy audio 4            the media loader's sound 4 is the sound from this shot on, the recording itself, from
                             the shot's first frame: written into each piece before H3 renders and locked, the
                             picture drawn to fit it. It runs on through the pieces after it, bridges included,
                             until it ends (H3 makes the rest) or -audio 4 stops it; trim it in the loader to fit
                             one shot. Above the first piece, on a line of its own: from the take's first frame
     copy audio 4 frame 48 -6     ... from frame 48 of this shot (or bridge: from the first frame it draws itself),
                             6 dB quieter than it is; either can be left out, and the level has its sign. Copied
                             sounds play together, overlapping or not, each until it ends. While one plays it is
                             all the sound there is; H3 makes the sound of the rest
     copied in part          on a piece whose copied sounds leave some of it to H3: its words then say so
     copied only             H3 makes no sound in this piece: its copied sounds are all there is, and it is silent where none plays
     roll audio 4            the media loader's sound 4 runs along the take from this shot's first frame on: every piece from
                             here is handed its own stretch of it as <Audio 4>, a plain reference (the prompt says
                             what it is for), the stretch going with the frames the piece renders. Above the first
                             piece, on a line of its own: from the take's first frame. -audio 4 on a later line
                             stops it. A sound on its own, not a video's soundtrack
     mix audio 4 -8         the media loader's sound 4 is laid under the finished take's own sound from this
                             shot on, 8 dB below it (the number is optional: 0 when left out). H3 never hears
                             it. On a later shot, mix audio 4 -4 changes its level, gliding across the bridge
                             before that shot; -audio 4 stops it the same way. Above the first piece, on a line
                             of its own: from the take's first frame. mix audio 4 frame 48 -8 starts it on frame 48
                             of this shot or bridge as it is shown
     mix audio 4 -18 loop    the same, looped with no seam to the film's end (ambience). loop 240: for 240 frames.
                             loop 240 fade 24: fading in and out over 24 frames (12 when left out)
   A pin holds one frame. A picture that is only pinned, on no card, is not handed over as a reference: "image 3"
   on a line hands it over from there, as any picture.
   Done to the film after rendering (the shot renders the same; the film is put together again from the cache):
     trim 5 12       5 frames off its start and 12 off its end      )
     speed 1.5       played at 1.5x (0.25 to 4), its sound kept at  ) a shot with a hard cut
                     its own pitch                                  ) on both sides
     reverse         played backwards, silent                       )
     freeze 12 0     its first 12 frames show its 12th, held, its   )
                     last 0 its last frame but 0; silent there      )
     fade 12 0       in from black over its first 12 frames, out to black over its last 0, the sound with it
                     (in: at a hard cut or the film's start; out: at a hard cut or its end)
     dissolve 12     the shot before overlaps this one's first 12 frames, fading across, the sound crossfading
                     (after a hard cut)
     volume -6       its sound 6 dB down (a bridge too); mute: silent
   On a bridge only:
     overlap 5       this bridge shares 5 frames with each neighbour
     overlap 22      ... 22 frames with each neighbour (5, 22, 39, 56 ...: 17 more each step)
     overlap 22 5    22 frames of the shot before, 5 of the shot after (the first number is the way in,
                     the second the way out)
     redraw 17       the bridge draws the shot before's 17-frame tail handle itself, after its overlap
                     (0, 17, 34 ...; none without it). overlap 22 redraw 17 carries pace across the join
   Without overlap a bridge uses the node's bridge_overlap setting (22 frames there is overlap 22 redraw 17). It
   applies to that one bridge only.
     overlap start   this bridge overlaps the shot before it only, and ends on a hard cut to the next shot
     overlap end     ... the shot after it only: a hard cut in from the shot before
   Without either a bridge overlaps both. Goes with overlap 5 / overlap 22 (overlap 22 overlap end).
     pin image 3 frame 30    a picture on a frame the bridge draws itself, counted from the first one it draws
                             (the frames it overlaps are its shots' own: a picture there goes on the shot)
     anchor image 3  it is told to keep picture 3's framing all the way across; anchor off: it isn't. With neither, it is
                     where both of its shots start on that picture (pin image 3 start)
   On a shot after the first only:
     keystone on     this shot gets the keystone (shot 1's first frame locked into its hidden first frame)
     keystone 3      it gets shot 3's first frame instead: any shot before it
     keystone off    this shot gets none
   Without it the shot follows the node's keystone switch, unless it is framed like another picture (pin image 3 start)
   than shot 1 is.
   draft             (any piece) with the upscale pass on: this piece is used at its first stage, scaled to the film's
                     size, and its second stage isn't made

4. Cards, above the first piece: a thing described once, by name, and put on shots by name.
     person zara: image 1, 2
       is: a woman in a red coat
       keep: her appearance and clothing
       voice: audio 3, hoarse       (a sample of her voice, and anything to say about it)
       heard: female narrator voice, hoarse and slow (what she is called where she is only heard; without it, her is: line)
     person zara.soaked: image 5
       is: zara, drenched, hair flat
     place pier: image 4
     thing guitar: image 6          (a prop, an animal, a creature; with no picture its words are all it is)
       is: a black electric guitar with white tribal graphics
     look night: cold blue light, wet boards, handheld
     soundscape harbour: gulls, wind, water against the posts
     music score: slow solo piano, sparse
     song main: audio 1
     sound rain: audio 2
       is: <Audio> is rain on the boards.
     video walk: video 1
       is: <Video> shows the walk to copy.
       keep: (movement and timing): fully_preserved
     camera push: Shot on 35mm film.      (how it is filmed: goes with the look, ahead of [Shot 1])
       move: The camera pushes in at slow speed toward {zara}.      (opens the piece's own words)
     summary act1: A product keynote.     (goes where {summary} is, or at the end of summary:)
     picture palette: image 7             (a picture that is no one and nowhere: its lines are sent as typed)
       is: <Picture> is the color palette for the cups.
       keep: weak_reference - only its colors
     person mira:
       refmod: Mira v2, look 0.8, voice 1  (a RefMod from the stack wired into mods, by its name in the library:
                                            its look, its voice, or both, each at a strength; neither said = all it has)
   On a shot's line, after its settings and before its words (the marker's own line only; commas between names):
     > 5s zara, pier, night
     > 7s zara.soaked, -night
   A card that is on stays on, bridges included, until -name takes it off. A piece is handed the pictures of the
   people and places that are on, and for each the node writes one subject_definitions line and one
   retention_analysis line, with the subject and picture numbers worked out for that piece. {zara} in the words
   is that person's subject tag. "is:" is what follows "<Subject N> is" (with pictures, an opening "a" or "an"
   is sent as "the": the woman in <Picture 1>); the pictures are named at its end, or
   where it says <Picture> ("is: the woman from the sheet <Picture>"). "keep:" is what is preserved; left off =
   a person's appearance and clothing, a thing's appearance, a place as shown in its pictures. A line that begins with its own <Subject ...> is sent as typed, once per picture.
   A variant (zara.soaked) takes zara's place while it is on, one variant at a time; -zara.soaked gives her
   back, and so does naming zara again. It uses zara's pictures, words, keep and voice where it gives none.
   "also zara.soaked" puts it beside the look of her that is on, for two of her in one piece ("also voice
   zara.soaked": heard, not seen). Each is a subject of its own: {zara.soaked} in the words is that one, and {zara}
   is zara herself, or where only variants are on, the first of them.
   A look is words: they go where {look} is in the prompt, or after the piece's own text. "colour:" under a look
   ("colour: black and white, brightness 10, contrast 20, saturation 120, gamma 1.1, warmth 15") is done to the
   film's frames after rendering, on every piece the look is on; it is never sent. "lut:" under a look ("lut:
   gmic/bw/kodak-tri-x-400.cube, 0.8") is a 3D .cube file in the pack's library (luts/) or in Comfy's input folder,
   at a strength of 0 to 1 (1 when not said), done after the colour line's gamma and before its black and white;
   never sent either. A soundscape's words
   go where {soundscape} is, or under overall_soundscape: (made at the end if the prompt has none); music's go
   where {music} is, or under non_diegetic_music:. {music} with no music on is "N/A", H3's word for none.
   {task} in the prompt is the kind of job from what the piece is handed: [reference generation], with
   "+ audio reference" where a voice goes along; nothing where the piece is handed nothing, and nothing where
   {task} is all its line has (the label alone says nothing to H3).
   A person's voice is a loader sound that goes along in the pieces where that person speaks: where the words
   give them a speaker label ahead of a line ({zara} (S1) says, <d>[English] Hi.</d>). There the node hands the
   sample over, writes its definition and retention lines, and puts "<Subject 1>'s voice is the voice in
   <Audio 3>, hoarse." ahead of the sentence she first speaks in. A sound card names a loader sound:
   rain / -rain hand it over or stop, and copy rain, roll rain, mix rain -8, pin rain frame 48 read as with a
   number. Naming a song on a shot copies it from that shot on (copy audio N); -main stops it. A video card
   names a loader video the same way: walk / -walk. What a sound, song or video card says under is: and keep:
   are its own lines for H3, written as typed with its tag put in for <Audio> or <Video>; a keep line is only
   written when one is typed.
   A cut inside a piece is a line of its own in its words, "[Shot 2] At 00:03.000, the shot cuts to ..." (the
   storyboard page writes it from "at 3s cut to ..."): each keep line then says which shots its subject appears in.
   A person, place or thing can come from a loader video, beside pictures or instead: person data: video 1. A keep
   line may open with another of H3's levels: keep: partially_preserved - only his boots.
   voice zara on a line: she is heard from there on and not seen. No subject and no pictures; {zara} (S1) in the
   words is sent as her heard: line, or her description without one. zara again: she is seen. Seen and narrating:
   {zara.narrator} (S1) says in an off-screen voiceover: <d>...</d>, sent as her heard: line, her sample its voice.
   Under a sound, song, video or picture card, is: and keep: may be written more than once, {names} in them are the
   cards' tags, and: job: audio reuse (what {task} adds for it), summary: (a sentence after {task}), soundscape: (in
   place of the soundscape while it is on). "is: +zara Her movement comes from <Video>." goes on the end of zara's
   own definition. Under a video card <Audio> is its paired soundtrack. One loader sound used in two ways is loaded
   twice, with a card each: main.copy and main.under; {main} in the words is whichever is on.
   song main: audio 1, sung by zara (her), ben (him): the retention and soundscape lines of a copied song are written
   for each piece, by who of them is on it. "sung by nobody": a soundtrack no one in the scene sings.
   song door: audio 3, as it is: a copied recording of anything else (talk, effects). H3 is told it is copied and
   nothing about what is in it: that is for the shot's words. copy door frame 48 -6 starts it partway.
   A picture or sound that is on a card is handed over only where the card is on. Anything without a card goes
   by its number, as in 3 above.
   A RefMod on a card ("refmod:" under a person, place, thing, picture, sound or video card; twice for a look from one
   and a voice from another) is handed over only in the pieces that card is on, as its pictures are: the look where
   the card is seen, the voice where the person speaks (a voice: line's sample comes first) and never under a copied
   recording. Its lines are the card's own, with the RefMod's tag where a picture's, a video's or a sample's would be:
   a look made from several pictures is a <Video n>, from one a <Picture n>, a voice an <Audio n>, numbered after the
   piece's own media. A sound or video card with no "audio N" / "video N" is its RefMod alone: handed over where it is
   named, and never copied, rolled, mixed, pinned, guided by, edited or carried on from. A RefMod in the stack that no
   card names goes to every piece, as before. It counts among H3's 9 pictures, 3 videos and 3 sounds a piece.
     start: image 1, image 2     which numbered pictures, videos and sounds the take starts with; left off = every
                                 loaded one that is on no card. "start:" with nothing after it = none of them

5. Parts of what a piece is sent, changed by hand, above the first piece (the storyboard page writes them):
     part: def:zara = "<Subject> ..."        in every piece: zara's subject_definitions line is these words
     part shot 2: keep:zara = "..."          in shot 2 only (bridge 1, bridge 2 ... for bridges)
     part shot 2: prompt = "..."             shot 2 is sent these words, as written
   The words are a JSON string. {names} and <Picture N> in them are put in as everywhere else; "" leaves the part
   out. A part is: def / keep / open / openkeep / voice / voicedef / voicekeep / heard / move / media / mediakeep / sum / bed and a
   card's name, task, nomusic. say:stop, say:lips, say:scene, say:frame, say:quiet are the storyboard page's own sentences,
   changed where it writes them; here they are only kept with the text.

<Picture N> typed by hand always means picture_N; it is rewritten to the number H3 will know that picture by
in each piece. A tag for a picture a piece doesn't have is reported in the plan and left alone.

{still} in the prompt is the frame the node cuts from shot 1 and hands to every later piece (rolling_timeline
does that part). {still 2} is the same thing with a stand-in: shot 1 is handed picture_2 where the still will
be, and every later piece gets the still there and is never handed picture_2.
"""
import json
import os
import re

try:
    from .royale_fields import FPS
except ImportError:  # read on its own, outside the pack
    from royale_fields import FPS
MIN_LEN = 22
# 'take N' on a piece: the seed it would have had (the run's seed + its place) + TAKE_STEP x (N - 1). A Royale run's
# own takes are 1000 apart, so a step of 1000 made 'take 2' in the first take the very piece the second take
# renders. 7919 = 8 x 1000 - 81, so take 2 of shot j is the seed of shot j - 81 eight Royale seeds on: out of reach
# until a run has 9 seeds and 82 shots at once, and even then the two pieces would need the same words and media.
TAKE_STEP = 7919

MARK = re.compile(r"(?m)(?:^[ \t]*|(?<=[ \t]))([>~])(?=[ \t\r\n]|$)|^[ \t]*([>~])")
SETTINGS = [
    ("pin", re.compile(r"\[?pin\s+(?:image\s+(\d+)|(source|audio(?:\s*\d+)?))\s+(first|last|start|frame\s+-?\d+)\]?(?=[\s,]|$)")),
    ("anchor", re.compile(r"\[?anchor\s+(?:image\s+(\d+)|off)\]?(?=[\s,]|$)")),
    ("copy", re.compile(r"\[?copy\s+audio\s+(\d+)(?:\s+frame\s+(\d+))?(?:\s+from\s+(\d+))?(?:\s+([+-]\d+(?:\.\d+)?))?\]?(?=[\s,]|$)")),
    ("part", re.compile(r"\[?copied\s+in\s+part\]?(?=[\s,]|$)")),
    ("quiet", re.compile(r"\[?copied\s+only\]?(?=[\s,]|$)")),
    ("roll", re.compile(r"\[?roll\s+(?:audio\s+(\d+)|video\s+(\d+)(?:\s+from\s+(\d+))?)\]?(?=[\s,]|$)")),
    ("guide", re.compile(r"\[?guide\s+video\s+(\d+)(?:\s+(\d+(?:\.\d+)?))?(?:\s+from\s+(\d+))?\]?(?=[\s,]|$)")),
    ("edit", re.compile(r"\[?edit\s+video\s+(\d+)(?:\s+from\s+(\d+))?\]?(?=[\s,]|$)")),
    ("continue", re.compile(r"\[?continue\s+video\s+(\d+)(?:\s+(\d+))?\]?(?=[\s,]|$)")),
    ("mix", re.compile(r"\[?mix\s+audio\s+(\d+)(?:\s+frame\s+(\d+))?(?:\s+([+-]?\d+(?:\.\d+)?))?(\s+loop(?:\s+(\d+))?(?:\s+fade\s+(\d+))?)?\]?(?=[\s,]|$)")),
    ("steps", re.compile(r"\[?steps\s+(\d+)\]?(?=[\s,]|$)")),
    ("sampler", re.compile(r"\[?sampler\s+([A-Za-z0-9_]+)\]?(?=[\s,]|$)")),
    ("scheduler", re.compile(r"\[?scheduler\s+([A-Za-z0-9_]+)\]?(?=[\s,]|$)")),
    ("shift", re.compile(r"\[?(audio\s+)?shift\s+(\d+(?:\.\d+)?)\]?(?=[\s,]|$)")),
    ("lora", re.compile(r"\[?lora\s+(\"[^\"]+\"|[^\s\"]+)\s+([+-]?\d+(?:\.\d+)?)((?:\s+(?:picture|sound|words)\s+\d+(?:\.\d+)?)*)(?:\s+blocks\s+(all|\d+(?:-\d+)?(?:\+\d+(?:-\d+)?)*))?\]?(?=[\s,]|$)")),
    ("dial", re.compile(r"\[?(eta|s\s+noise|pin\s+hold(?:\s+sound)?)\s+(\d+(?:\.\d+)?)\]?(?=[\s,]|$)")),
    ("seconds", re.compile(r"\[?(\d+(?:\.\d+)?)s\]?(?=[\s,]|$)")),
    ("frames", re.compile(r"\[?(\d+)f\]?(?=[\s,]|$)")),
    ("image", re.compile(r"\[?([+-]?)image\s+(\d+)\]?(?=[\s,]|$)")),
    ("video", re.compile(r"\[?([+-]?)video\s+(\d+)\]?(?=[\s,]|$)")),
    ("audio", re.compile(r"\[?([+-]?)audio\s+(\d+)\]?(?=[\s,]|$)")),
    ("take", re.compile(r"\[?take\s+(\d+)\]?(?=[\s,]|$)")),
    ("seed", re.compile(r"\[?seed\s+(\d+)\]?(?=[\s,]|$)")),
    ("solo", re.compile(r"\[?solo\]?(?=[\s,]|$)")),
    ("loop", re.compile(r"\[?loop\]?(?=[\s,]|$)")),
    ("trim", re.compile(r"\[?trim\s+(\d+)\s+(\d+)\]?(?=[\s,]|$)")),
    ("speed", re.compile(r"\[?speed\s+(\d+(?:\.\d+)?)\]?(?=[\s,]|$)")),
    ("freeze", re.compile(r"\[?freeze\s+(\d+)\s+(\d+)\]?(?=[\s,]|$)")),
    ("fade", re.compile(r"\[?fade\s+(\d+)\s+(\d+)\]?(?=[\s,]|$)")),
    ("dissolve", re.compile(r"\[?dissolve\s+(\d+)\]?(?=[\s,]|$)")),
    ("volume", re.compile(r"\[?volume\s+([+-]?\d+(?:\.\d+)?)\]?(?=[\s,]|$)")),
    ("reverse", re.compile(r"\[?reverse\]?(?=[\s,]|$)")),
    ("mute", re.compile(r"\[?mute\]?(?=[\s,]|$)")),
    ("draft", re.compile(r"\[?draft\]?(?=[\s,]|$)")),
    ("hold", re.compile(r"\[?(?:overlap|hold)\s+(\d+)(?:\s+(\d+))?\]?(?=[\s,]|$)")),
    ("redraw", re.compile(r"\[?redraw\s+(\d+)\]?(?=[\s,]|$)")),
    ("ends", re.compile(r"\[?(?:overlap|hold)\s+(start|end)\]?(?=[\s,]|$)")),
    ("keystone", re.compile(r"\[?keystone\s+(on|off|\d+)\]?(?=[\s,]|$)")),
]
IMAGE_LINE = re.compile(r"(?i)^\s*images?\s+(\d+(?:\s*,\s*(?:images?\s+)?\d+)*)\s*:\s*(.*)$")
REF_LINE = re.compile(r"(?i)^\s*(video|audio)s?\s+(\d+(?:\s*,\s*(?:(?:video|audio)s?\s+)?\d+)*)\s*:\s*(.*)$")
COPY_LINE = re.compile(r"(?i)^\s*copy\s+audio\s+(\d+)\s*$")
ROLL_LINE = re.compile(r"(?i)^\s*roll\s+audio\s+(\d+)\s*$")
MIX_LINE = re.compile(r"(?i)^\s*mix\s+audio\s+(\d+)(?:\s+([+-]?\d+(?:\.\d+)?))?(\s+loop(?:\s+(\d+))?(?:\s+fade\s+(\d+))?)?\s*$")
MIX_LEVEL = 0.0   # dB under the take's own sound, when a mix line gives no number
LOOP_FADE = 12     # frames a looped sound comes in and goes out over, when its line doesn't say
KEEP_LINE = re.compile(r"(?i)^\s*keep\s*:\s*(.*)$")
CARD_LINE = re.compile(r"^\s*(person|place|thing|look|camera|summary|soundscape|music|sound|song|video|picture|lora)\s+([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)?)\s*:\s*(.*)$")
IS_LINE = re.compile(r"(?i)^\s*is\s*:\s*(.*)$")
VOICE_LINE = re.compile(r"(?i)^\s*voice\s*:\s*audio\s+(\d+)\s*(?:,\s*(.*))?$")
SIZE_LINE = re.compile(r"(?i)^\s*size\s*:\s*(\d+)p\s*$")   # under a video card: the size it is handed to H3 at (its short edge)
COLOUR_LINE = re.compile(r"(?i)^\s*colou?r\s*:\s*(.*)$")   # under a look card: what is done to the colour of the blocks it is on
MASK_LINE = re.compile(r"(?i)^\s*mask\s*:\s*(.*)$")     # under a video card: who an edit of it makes again, tracked
# under a video card: how that mask is shaped, as the media loader's mask window has it: grow 16, feather 8, invert,
# hide blur 24 (blur | invert | blur_invert: who is made again, hidden in the video H3 is shown)
MASK_SHAPE_LINE = re.compile(r"(?i)^\s*mask\s+shape\s*:\s*(.*)$")
MASK_SHAPE0 = {"grow": 16, "feather": 0, "invert": False, "hide": "off", "blur": 24}


# Where each part of a piece's prompt came from, for the storyboard page's view of what a piece is sent: a part is
# M_OPEN, its id (each character moved into the private-use area, so no pattern here can match it), M_SEP, its text,
# M_CLOSE. Only in the copy made for that view and in the words the page sends to be planned; never in what H3 is
# sent, which is made exactly as without them and checked against the marked copy (build)
M_OPEN, M_SEP, M_CLOSE, M_GONE = "\ue000", "\ue001", "\ue002", "\ue003"
M_ANY = re.compile("[\ue000-\ue003]")
M_HEAD = re.compile("\ue000[\ue100-\ue17f]*\ue001")
PART_LINE = re.compile(r'^\s*part(?:\s+(shot|bridge)\s+(\d+))?\s*:\s*([a-z]+(?::[A-Za-z0-9_.]+)?)\s*=\s*(".*")\s*$')


def mk(pid, text):
    """text marked as the part pid ("def:zara"); nothing for nothing."""
    return f"{M_OPEN}{''.join(chr(0xE100 + ord(c)) for c in pid)}{M_SEP}{text}{M_CLOSE}" if text else text


def strip_marks(text):
    return M_HEAD.sub("", text or "").replace(M_CLOSE, "").replace(M_GONE, "")


def _put_parts(text, new):
    """Each marked part whose id is in new, in place of its words (itself still marked); "" takes it out, with the
    line it leaves empty or one space beside it."""
    def walk(t):
        out, i = [], 0
        while i < len(t):
            if t[i] != M_OPEN:
                out.append(t[i]); i += 1; continue
            j = t.index(M_SEP, i)
            pid = "".join(chr(ord(c) - 0xE100) for c in t[i + 1:j])
            d, k = 1, j + 1
            while d:
                d += (t[k] == M_OPEN) - (t[k] == M_CLOSE); k += 1
            inner = t[j + 1:k - 1]
            if pid in new:
                out.append(mk(pid, new[pid]) if new[pid] else M_GONE)
            else:
                out.append(t[i:j + 1] + walk(inner) + M_CLOSE)
            i = k
        return "".join(out)
    t, lines = walk(text), []
    for line in t.split("\n"):
        if M_GONE in line and not strip_marks(line).strip():
            continue
        lines.append(re.sub(" ?\ue003 ?", lambda m: " " if m.group(0) == " \ue003 " else "", line))
    return _no_blank_headings("\n".join(lines)).strip()


COLOUR_KEYS = {"brightness": (-100, 100), "contrast": (-100, 100), "saturation": (0, 200), "gamma": (0.2, 5), "warmth": (-100, 100)}


def read_colour(said, where):
    """A look's colour line: "black and white, brightness 10, contrast 20, saturation 120, gamma 1.1, warmth 15" ->
    {"bw": bool, "brightness", "contrast", "saturation", "gamma", "warmth"} (what it doesn't say stays as rendered:
    0, 0, 100, 1, 0). Applied to the film's frames where the look is on, after rendering (rolling_timeline, grade)."""
    out = {"bw": False, "brightness": 0.0, "contrast": 0.0, "saturation": 100.0, "gamma": 1.0, "warmth": 0.0}
    for part in [x.strip().lower() for x in (said or "").split(",") if x.strip()]:
        if part in ("black and white", "bw", "b&w"):
            out["bw"] = True
            continue
        m = re.match(r"^([a-z]+)\s+([+-]?\d+(?:\.\d+)?)$", part)
        if not m or m.group(1) not in COLOUR_KEYS:
            raise ValueError(f"storyboard: {where}: colour: {part!r} isn't read. It takes black and white, and brightness, contrast, "
                             "saturation, gamma or warmth with a number: colour: black and white, contrast 20")
        lo, hi = COLOUR_KEYS[m.group(1)]
        v = float(m.group(2))
        if not lo <= v <= hi:
            raise ValueError(f"storyboard: {where}: colour: {m.group(1)} is {lo} to {hi}, not {m.group(2)}")
        out[m.group(1)] = v
    return out


LUT_LINE = re.compile(r"(?i)^\s*lut\s*:\s*(.*)$")   # under a look card: a .cube file and how much of it: lut: gmic/bw/kodak-tri-x-400.cube, 0.8
LUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "luts")
# words in a LUT's name, title or notes that say it is made for a camera's log footage (or Cineon, ACEScc)
LOG_WORDS = re.compile(r"(?i)(?<![a-z0-9])(s[ -]?log ?[23]?|log ?c ?[34]?|v[ -]?log|c[ -]?log ?[23]?|f[ -]?log ?2?|n[ -]?log|d[ -]?log|l[ -]?log|"
                       r"red ?log ?film|log3g1[02]|bmd ?film|blackmagic ?film|apple ?log|canon ?log|arri ?log|cineon|acescct?|log)(?![a-z0-9])")


def lut_file(name):
    """A look's LUT as the storyboard names it -> its path: in the pack's library (luts/), else in Comfy's input
    folder. Raises ValueError when it is in neither."""
    import os
    n = str(name or "").strip().replace("\\", "/")
    if not n.lower().endswith(".cube") or n.startswith("/") or ":" in n or ".." in n.split("/"):
        raise ValueError(f"lut: {n or 'nothing'} isn't a .cube file in the pack's library or in Comfy's input folder")
    p = os.path.join(LUT_DIR, *n.split("/"))
    if os.path.isfile(p):
        return p
    try:
        import folder_paths
        p = os.path.join(folder_paths.get_input_directory(), *n.split("/"))
        if os.path.isfile(p):
            return p
    except ImportError:
        pass
    raise ValueError(f"lut: there is no {n} in the pack's library or in Comfy's input folder")


def read_cube(path, name=None):
    """A 3D .cube file -> (its size n, its table as float32 [n (blue), n (green), n (red), 3]), red running fastest as
    the file lists it. Refuses, with a sentence why, a file that isn't a plain 3D .cube for ordinary video: a 1D LUT,
    a 1D shaper ahead of the table, an input range other than 0 to 1, or one made for camera log footage."""
    import os
    import numpy as np
    name = name or os.path.basename(path)
    rec = "Pick one made for ordinary (Rec.709) video."
    hit = LOG_WORDS.search(re.sub(r"[_.]+", " ", os.path.splitext(os.path.basename(path))[0]))
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            text = f.read()
    except OSError as e:
        raise ValueError(f"{name} can't be read: {e.strerror or e}")
    n, one, lo, hi, data, said = 0, 0, None, None, [], []
    for line in text.splitlines():
        s = line.strip()
        if not s:
            continue
        if s[0] == "#":
            said.append(s[1:])
            continue
        if s[0].isalpha():
            k, _, v = s.partition(" ")
            k, v = k.upper(), v.strip()
            try:
                if k == "TITLE":
                    said.append(v.strip('"'))
                elif k == "LUT_3D_SIZE":
                    n = int(v)
                elif k == "LUT_1D_SIZE":
                    one = int(v)
                elif k == "DOMAIN_MIN":
                    lo = [float(x) for x in v.split()]
                elif k == "DOMAIN_MAX":
                    hi = [float(x) for x in v.split()]
                elif k == "LUT_3D_INPUT_RANGE":
                    lo, hi = [float(v.split()[0])] * 3, [float(v.split()[1])] * 3
            except (ValueError, IndexError):
                raise ValueError(f"{name} can't be read as a .cube file: its line “{s[:60]}” isn't understood")
            continue
        data.append(s)
    if not n:
        raise ValueError(f"{name} is a 1D LUT, which only changes each colour channel on its own. Pick a 3D .cube." if one else
                         f"{name} isn't a 3D .cube file: it has no LUT_3D_SIZE line.")
    if one:
        raise ValueError(f"{name} has a 1D part ahead of its 3D table, which is how LUTs for log or linear footage are made. {rec}")
    for w in [hit] + [LOG_WORDS.search(re.sub(r"[_.]+", " ", x)) for x in said]:
        if w:
            raise ValueError(f"{name} is made for footage shot in a camera's log mode (it says “{w.group(0).strip()}”). "
                             f"H3's frames are ordinary video, so it would come out wrong. {rec}")
    if (lo and any(abs(x) > 1e-6 for x in lo)) or (hi and any(abs(x - 1) > 1e-6 for x in hi)):
        num = lambda v, d: (lambda x: " ".join(x) if len(set(x)) > 1 else x[0])([f"{a:g}" for a in (v or [d] * 3)])
        raise ValueError(f"{name} takes colours from {num(lo, 0)} to {num(hi, 1)}, not ordinary video's 0 to 1: it is made for log or linear footage. {rec}")
    if not 2 <= n <= 256:
        raise ValueError(f"{name} can't be read as a .cube file: its size {n} is out of range")
    try:
        t = np.array(" ".join(data).split(), dtype=np.float32)
    except ValueError:
        raise ValueError(f"{name} can't be read as a .cube file: some of its numbers aren't numbers")
    if t.size != n ** 3 * 3:
        raise ValueError(f"{name} can't be read as a .cube file: it says {n} a side ({n ** 3} entries) and has {t.size // 3}")
    return n, np.clip(t.reshape(n, n, n, 3), 0, 1)


def read_lut(said, where):
    """A look's lut line: "gmic/bw/kodak-tri-x-400.cube, 0.8" -> {"lut", "lut_mix"} (its strength 0 to 1; 1 when
    not said). The file is found and read here, so a film that names one it can't use is refused before rendering."""
    s = (said or "").strip()
    m = re.match(r"^(.*?)\s*,\s*([+-]?\d+(?:\.\d+)?)$", s)
    name, mix = (m.group(1), float(m.group(2))) if m else (s, 1.0)
    if not 0 <= mix <= 1:
        raise ValueError(f"storyboard: {where}: lut: its strength is 0 to 1, not {m.group(2)}")
    try:
        read_cube(lut_file(name), name)
    except ValueError as e:
        raise ValueError(f"storyboard: {where}: {e}")
    return {"lut": name.strip().replace("\\", "/"), "lut_mix": mix}


def look_tint(card):
    """What a look card does to the colour of the blocks it is on, after rendering, or None: its colour line and its
    LUT together (rolling_timeline, grade)."""
    if not card.get("colour") and not card.get("lut"):
        return None
    t = dict(card.get("colour") or read_colour("", ""))
    t.update(card.get("lut") or {})
    return t


def mask_shape(said, where):
    """A mask shape line's words -> {"grow", "feather", "invert", "hide", "blur"}."""
    out = dict(MASK_SHAPE0)
    for part in [x.strip() for x in said.split(",") if x.strip()]:
        t = part.lower().split()
        if t[0] in ("grow", "feather") and len(t) == 2 and t[1].isdigit() and int(t[1]) <= 400:
            out[t[0]] = int(t[1])
        elif t == ["invert"]:
            out["invert"] = True
        elif t[0] == "hide" and len(t) in (2, 3) and t[1] in ("blur", "invert", "blur_invert") and (len(t) == 2 or (t[1] != "invert" and t[2].isdigit() and 1 <= int(t[2]) <= 256)):
            out["hide"], out["blur"] = t[1], int(t[2]) if len(t) == 3 else 24
        else:
            raise ValueError(f"{where}: mask shape: {part!r} isn't one of grow 16, feather 8, invert, hide blur 24, hide invert, hide blur_invert 24")
    return out
GUIDE_LINE = re.compile(r"(?i)^\s*guide\s*:\s*(as is|edges|edges, people free)\s*$")   # under a video card: what it steers by
LORA_LINE = re.compile(r"(?i)^\s*lora\s*:\s*(.+?)(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*$")   # under a card: a LoRA that rides with it
# under a LoRA card: how much of it reaches the picture, the sound or the text rows; which blocks; the card it goes with
LORA_SIDE_LINE = re.compile(r"(?i)^\s*(picture|sound|words)\s*:\s*(\d+(?:\.\d+)?)\s*$")
LORA_BLOCKS_LINE = re.compile(r"(?i)^\s*blocks\s*:\s*(.*?)\s*$")
GOES_LINE = re.compile(r"(?i)^\s*goes\s+with\s*:\s*([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)?)\s*$")
# under a card: a RefMod of the stack by its name, and which of its look and voice at what strength
REFMOD_LINE = re.compile(r"(?i)^\s*refmod\s*:\s*([A-Za-z0-9._ +()\-]+?)\s*((?:,\s*(?:look|voice)(?:\s+\d+(?:\.\d+)?)?\s*)*)$")
MOD_TAG = re.compile(r"<RefMod (\d+)>")   # a card's RefMod in a piece's words: its place in the piece's "refmods"; rolling_timeline gives it its tag
HEARD_LINE = re.compile(r"(?i)^\s*heard\s*:\s*(.*)$")                        # under a person: what they are while only heard
SUBJECTS = ("person", "place", "thing")       # cards with pictures: a subject each
WORDS = ("look", "camera", "summary", "soundscape", "music")       # cards that are words
FILES = ("sound", "song", "video", "picture")  # cards that are a file, with their own lines for H3
MOVE_LINE = re.compile(r"(?i)^\s*move\s*:\s*(.*)$")                          # under a camera: its framing and movement
FILE_LINE = re.compile(r"(?i)^\s*(job|summary|soundscape)\s*:\s*(.*)$")     # under a file card
SUNG = re.compile(r"(?i)^sung by\s+(.+)$")
AS_IS = re.compile(r"(?i)^as it is$")   # a copied recording nothing is said of: talk, effects, anything
LEVELS = ("fully_preserved", "partially_preserved", "attribute_transfer", "weak_reference")
LEVEL = re.compile(rf"({'|'.join(LEVELS)})\b\s*(?:-\s*(.*))?$", re.S)
# the kinds of job, in the order they are written on the summary's label
JOBS = ("video editing", "video continuation", "reference generation", "keyframe completion", "audio reuse", "audio reference")
COPIED = "<Audio copied>"    # a copied sound H3 isn't also handed: rolling_timeline gives it the number after those it is
# a card's name can't be a word the storyboard already reads, or a slot the prompt already has
RESERVED = {"beat", "still", "place", "look", "person", "thing", "soundscape", "music", "summary", "task", "sound", "song", "image", "video", "audio", "take", "seed", "solo",
            "overlap", "hold", "redraw", "keystone", "pin", "copy", "roll", "mix", "source", "start", "keep", "first", "last", "frame", "is", "voice",
            "steps", "sampler", "scheduler", "shift", "lora", "guide", "edit", "continue", "mask", "loop", "trim", "eta", "noise",
            "speed", "freeze", "fade", "dissolve", "volume", "reverse", "mute", "draft", "colour", "anchor"}
START_LINE = re.compile(r"(?i)^\s*start\s*:\s*(.*)$")
STILL_N = re.compile(r"\{still (\d+)\}")


def nearest_length(frames):
    """The closest length H3 can make (17k+5), at least 22."""
    k = max(1, round((frames - 5) / 17))
    return 17 * k + 5


def ref_sounds(shape):
    """The media loader's sounds in its own numbering: the soundtracks paired with its videos, in the videos'
    order ("t", video), then the sounds on their own ("s", sound). shape: {"videos": n, "tracks": [bool], "sounds": n}."""
    return [("t", v) for v, t in enumerate(shape["tracks"]) if t] + [("s", j) for j in range(shape["sounds"])]


def parse(text):
    """Storyboard text -> {"images": {n: {"desc", "keep"}}, "videos": {...}, "audios": {...} (the same for the media
    loader's videos and sounds), "start": [n] or None, "start_refs": {"video": [n], "audio": [n]} (with a start
    line), "pieces": [...], "notes": [...]}."""
    text = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    marks = list(MARK.finditer(text))
    header = text[:marks[0].start()] if marks else text
    notes, images, start = [], {}, None
    cards = {}         # name -> a card, in the order written (see the docstring, 4)
    described, start_refs = {"video": {}, "audio": {}}, {"video": [], "audio": []}
    copy_take = None   # "copy audio N" above the first piece: that sound is the take's, along the whole of it
    roll_take = []     # "roll audio N" above the first piece: those sounds run along the take from its start
    mix_take = []      # "mix audio N [dB]" above the first piece: laid under the take's sound from its start

    cur, last = None, None  # the entries being written, and which of their fields the last line went to
    parts = {}         # "" (every piece) or "shot 2": {part: its words} (see the docstring, 5)
    for line in header.split("\n"):
        if not line.strip():
            continue
        pm = PART_LINE.match(line)
        if pm:
            try:
                said = json.loads(pm.group(4))
            except ValueError:
                said = None
            if not isinstance(said, str):
                raise ValueError(f"storyboard: {line.strip()[:60]}: a part's words go in double quotes, as JSON")
            parts.setdefault(f"{pm.group(1)} {pm.group(2)}" if pm.group(1) else "", {})[pm.group(3)] = said
            cur = None
            continue
        m = CARD_LINE.match(line)
        if m:
            kind, name, rest = m.group(1), m.group(2).lower(), m.group(3).strip()
            if name.split(".")[0] in RESERVED or len(name.split(".")[0]) < 2:
                raise ValueError(f"storyboard: a card can't be called {name!r}: " + ("that word already means something here"
                                 if name.split(".")[0] in RESERVED else "a name is two letters or more"))
            if name in cards:
                notes.append(f"{kind} {name} is written twice; the second one counts")
            cur = cards[name] = {"kind": kind, "name": name, "images": [], "desc": "", "keep": None, "voice": None, "voice_note": "", "heard": "", "audio": None, "video": None,
                                 "clips": [], "move": "", "job": "", "sum": "", "amb": "", "sung": None, "plain": False, "lora": None, "mask": "", "mask_shape": None, "guide": "edges, people free", "size": None, "refmod": {}}
            last = "desc"
            if kind == "lora":   # lora grimy: grimy_v2.safetensors, 0.8 (a LoRA of its own, on the pieces that name it)
                a = re.match(r'^"?(.+?)"?\s*(?:,\s*([+-]?\d+(?:\.\d+)?))?$', rest)
                if not a:
                    raise ValueError(f"storyboard: lora {name}: it names a LoRA file and a strength, like \"lora {name}: grimy.safetensors, 0.8\"")
                cur.update(file=a.group(1).strip(), strength=float(a.group(2)) if a.group(2) else 1.0, sides={}, blocks=None, follows=None)
            elif kind in WORDS:
                cur["desc"] = rest
            elif kind in ("sound", "song", "video"):
                word = "video" if kind == "video" else "audio"
                a = re.match(rf"(?i){word}\s+(\d+)\s*(?:,\s*(.*))?$", rest)
                if not a and not rest and kind != "song":   # nothing loaded: its RefMod, on a refmod: line under it
                    cur["desc"] = ""
                    continue
                if not a:
                    raise ValueError(f"storyboard: {kind} {name}: it names a {'video' if kind == 'video' else 'sound'} of the media loader, "
                                     f"like \"{kind} {name}: {word} 1\"")
                cur[word], cur["desc"] = int(a.group(1)), ""
                by = SUNG.match((a.group(2) or "").strip()) if kind == "song" else None
                if by:   # "sung by zara (her), ben (him)" or "sung by nobody": [(name, the pronoun)]
                    cur["sung"] = [] if by.group(1).strip().lower() == "nobody" else [
                        (n.lower(), (w or "them").lower()) for n, w in re.findall(r"([A-Za-z][\w.]*)(?:\s*\((her|him|them)\))?", by.group(1))]
                    cur["job"] = "audio reuse"
                elif kind == "song" and AS_IS.match((a.group(2) or "").strip()):
                    cur["plain"], cur["job"] = True, "audio reuse"
            else:
                a = re.match(r"(?i)(?:images?\s+(\d+(?:\s*,\s*(?:images?\s+)?\d+)*))?\s*,?\s*(?:videos?\s+(\d+(?:\s*,\s*(?:videos?\s+)?\d+)*))?\s*(.*)$", rest)
                cur["images"] = [int(n) for n in re.findall(r"\d+", a.group(1) or "")]
                cur["clips"] = [int(n) for n in re.findall(r"\d+", a.group(2) or "")]
                if a.group(3).strip():
                    notes.append(f"{kind} {name}: after its pictures the line says {a.group(3).strip()[:40]!r}, which isn't read. "
                                 "What it is goes on an \"is:\" line under it")
            continue
        if cur is not None and cur.get("kind") == "lora":
            m = LORA_SIDE_LINE.match(line)
            if m:
                cur["sides"][m.group(1).lower()] = float(m.group(2))
                continue
            m = LORA_BLOCKS_LINE.match(line)
            if m:
                cur["blocks"] = m.group(1) or None
                continue
            m = GOES_LINE.match(line)
            if m:
                cur["follows"] = m.group(1).lower()
                continue
        m = IS_LINE.match(line)
        if m and cur is not None and "kind" in cur:
            # a file card's lines add up; a person's, place's or thing's second one counts
            said = m.group(1).strip()
            cur["desc"], last = (cur["desc"] + "\n" + said).strip() if cur["kind"] in FILES else said, "desc"
            continue
        m = COLOUR_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "look":
            cur["colour"] = read_colour(m.group(1), f"look {cur['name']}")
            continue
        m = LUT_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "look":
            cur["lut"] = read_lut(m.group(1), f"look {cur['name']}")
            continue
        m = SIZE_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "video":
            cur["size"] = int(m.group(1))
            continue
        m = MASK_SHAPE_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "video":
            cur["mask_shape"] = mask_shape(m.group(1), f"video {cur['name']}")
            continue
        m = MASK_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "video":
            cur["mask"] = m.group(1).strip()
            continue
        m = GUIDE_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "video":
            cur["guide"] = m.group(1).lower()
            continue
        m = LORA_LINE.match(line)
        if m and cur is not None and cur.get("kind") in SUBJECTS + WORDS + ("picture",):
            cur["lora"] = [m.group(1).strip().strip('"'), float(m.group(2)) if m.group(2) else 1.0]
            continue
        m = REFMOD_LINE.match(line)
        if m and cur is not None and cur.get("kind") in SUBJECTS + ("picture", "sound", "video"):
            said = {ch.lower(): float(w) if w else 1.0 for ch, w in re.findall(r"(?i)(look|voice)(?:\s+(\d+(?:\.\d+)?))?", m.group(2))}
            can = ("voice",) if cur["kind"] == "sound" else ("look", "voice") if cur["kind"] == "person" else ("look",)
            for ch in said:
                if ch not in can:
                    raise ValueError(f"storyboard: {cur['kind']} {cur['name']}: a {cur['kind']} takes a RefMod's {can[0]}, not its {ch}")
            for ch in (said or can):   # neither said: all it has that the card takes ("asked": False = only if it has one)
                cur["refmod"][ch] = {"name": m.group(1).strip(), "weight": said.get(ch, 1.0), "asked": ch in said}
            continue
        m = MOVE_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "camera":
            cur["move"], last = m.group(1).strip(), "move"
            continue
        m = FILE_LINE.match(line)
        if m and cur is not None and cur.get("kind") in FILES:
            last = {"job": "job", "summary": "sum", "soundscape": "amb"}[m.group(1).lower()]
            cur[last] = m.group(2).strip()
            continue
        m = VOICE_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "person":
            cur["voice"], cur["voice_note"] = int(m.group(1)), (m.group(2) or "").strip()
            continue
        m = HEARD_LINE.match(line)
        if m and cur is not None and cur.get("kind") == "person":
            cur["heard"] = m.group(1).strip()
            continue
        m = IMAGE_LINE.match(line)
        if m:
            cur = {"desc": m.group(2).strip(), "keep": None}
            last = "desc"
            for n in re.findall(r"\d+", m.group(1)):
                images[int(n)] = cur
            continue
        m = REF_LINE.match(line)
        if m:
            cur = {"desc": m.group(3).strip(), "keep": None}
            last = "desc"
            for n in re.findall(r"\d+", m.group(2)):
                described[m.group(1).lower()][int(n)] = cur
            continue
        m = COPY_LINE.match(line)
        if m:
            copy_take, cur = int(m.group(1)), None
            continue
        m = ROLL_LINE.match(line)
        if m:
            roll_take.append(int(m.group(1)))
            cur = None
            continue
        m = MIX_LINE.match(line)
        if m:
            mix_take.append((int(m.group(1)), float(m.group(2)) if m.group(2) else None,
                             [int(m.group(4) or 0), int(LOOP_FADE if m.group(5) is None else m.group(5))] if m.group(3) else None))
            cur = None
            continue
        m = KEEP_LINE.match(line)
        if m:
            if cur is None:
                notes.append("a \"keep:\" line with no card above it was ignored")
            else:
                said = m.group(1).strip()
                cur["keep"] = (cur["keep"] + "\n" + said).strip() if cur.get("kind") in FILES and cur["keep"] else said
                last = "keep"
            continue
        m = START_LINE.match(line)
        if m:
            start, kind = [], "image"   # image 1, 2, video 1, audio 2: a bare number is one more of the kind before it
            for word, n in re.findall(r"(?i)(image|picture|video|audio)?s?\s*(\d+)", m.group(1)):
                kind = {"picture": "image"}.get(word.lower(), word.lower()) if word else kind
                (start if kind == "image" else start_refs[kind]).append(int(n))
            cur = None
            continue
        if cur is not None:  # a description or keep that runs onto another line
            cur[last] = (cur[last] + " " + line.strip()).strip()
        else:
            notes.append(f"storyboard line ignored (it is above the first > or ~ and isn't a card, start, copy audio, roll audio or mix audio): "
                         f"{line.strip()[:60]!r}")

    for c in cards.values():
        if c["kind"] in ("sound", "video") and c["audio"] is None and c["video"] is None and not c["refmod"]:
            word = "video" if c["kind"] == "video" else "audio"
            raise ValueError(f"storyboard: {c['kind']} {c['name']}: it names a {'video' if c['kind'] == 'video' else 'sound'} of the media loader, "
                             f"like \"{c['kind']} {c['name']}: {word} 1\", or has a refmod: line under it")
    for c in cards.values():
        f = c.get("follows") if c["kind"] == "lora" else None
        if f and f not in cards and not any(n.startswith(f + ".") for n in cards):
            notes.append(f"lora {c['name']}: goes with {f}, and there is no card called {f}")
    pieces = []
    # a card's name on a piece's line: on the marker's own line only, with a comma, the line's end or another
    # name after it, so words that begin with a name stay words
    alt = "|".join(re.escape(n) for n in sorted(cards, key=len, reverse=True))
    card_rx = re.compile(rf"([+-]?)({alt})(?![\w.])(?=[ \t]*(?:,|\n|$)|[ \t]+[+-]?(?:{alt})(?![\w.]))") if cards else None
    ppl = "|".join(re.escape(n) for n in sorted((n for n, c in cards.items() if c["kind"] == "person"), key=len, reverse=True))
    subj = "|".join(re.escape(n) for n in sorted((n for n, c in cards.items() if c["kind"] in SUBJECTS), key=len, reverse=True))
    also_rx = re.compile(rf"also[ \t]+(voice[ \t]+)?({subj})(?![\w.])(?=[ \t]*(?:,|\n|$))") if subj else None   # beside its other looks
    voice_rx = re.compile(rf"voice[ \t]+({ppl})(?![\w.])(?=[ \t]*(?:,|\n|$))") if ppl else None   # heard, not seen
    sounds = {n: c["audio"] for n, c in cards.items() if c["audio"] is not None}
    snd_alt = "|".join(re.escape(n) for n in sorted(sounds, key=len, reverse=True))
    vids = {n: c["video"] for n, c in cards.items() if c["video"] is not None}
    vid_alt = "|".join(re.escape(n) for n in sorted(vids, key=len, reverse=True))

    def numbered(line):
        """copy rain, roll rain, mix rain -8, pin rain frame 48, pin zara first -> the same with the number."""
        if snd_alt:
            line = re.sub(rf"\b(copy|roll|mix|pin)\s+({snd_alt})(?![\w.])", lambda x: f"{x.group(1)} audio {sounds[x.group(2)]}", line)
        if vid_alt:   # roll walk, guide walk 0.8, edit walk, continue walk 22
            line = re.sub(rf"\b(roll|guide|edit|continue)\s+({vid_alt})(?![\w.])", lambda x: f"{x.group(1)} video {vids[x.group(2)]}", line)
        if alt:
            line = re.sub(rf"\bpin\s+({alt})(?![\w.])", lambda x: f"pin image {cards[x.group(1)]['images'][0]}"
                          if cards[x.group(1)]["images"] else x.group(0), line)
        return line

    for j, m in enumerate(marks):
        body = text[m.end():marks[j + 1].start() if j + 1 < len(marks) else len(text)]
        p = {"kind": "shot" if (m.group(1) or m.group(2)) == ">" else "bridge", "add": [], "remove": []}
        if cards:
            line, nl, rest = body.partition("\n")
            body = numbered(line) + nl + rest
        first_line = True
        while True:
            cut = body.lstrip(" \t\r\n,")
            first_line = first_line and "\n" not in body[:len(body) - len(cut)]
            body = cut
            s = also_rx.match(body) if also_rx and first_line else None
            if s:
                p.setdefault("cards", []).append((s.group(2), "also voice" if s.group(1) else "also"))
                body = body[s.end():]
                continue
            s = voice_rx.match(body) if voice_rx and first_line else None
            if s:
                p.setdefault("cards", []).append((s.group(1), "voice"))
                body = body[s.end():]
                continue
            s = card_rx.match(body) if card_rx and first_line else None
            if s:
                name, on = s.group(2), s.group(1) != "-"
                c = cards[name]
                if c["kind"] in ("sound", "video") and c["audio"] is None and c["video"] is None:
                    p.setdefault("modfiles", []).append((name, on))   # its RefMod alone
                elif c["kind"] == "sound":
                    p.setdefault("refs", []).append(("audio", c["audio"], on))
                elif c["kind"] == "video":
                    p.setdefault("refs", []).append(("video", c["video"], on))
                elif c["kind"] == "song":
                    if on:
                        p.setdefault("copy", []).append((c["audio"], 0, 0.0, 0))
                    else:
                        p.setdefault("refs", []).append(("audio", c["audio"], False))
                else:
                    p.setdefault("cards", []).append((name, on))
                body = body[s.end():]
                continue
            for key, rx in SETTINGS:
                if key in ("reverse", "mute", "draft", "anchor", "part", "quiet") and not first_line:   # bare words: on the piece's own line only, never in its words
                    continue
                s = rx.match(body)
                if not s:
                    continue
                if key == "pin":
                    p.setdefault("pins", []).append({"what": int(s.group(1)) if s.group(1) else s.group(2), "where": s.group(3)})
                elif key == "anchor":
                    p["anchor"] = int(s.group(1) or 0)
                elif key == "image":
                    p["remove" if s.group(1) == "-" else "add"].append(int(s.group(2)))
                elif key in ("video", "audio"):   # the media loader's, by its numbers: (kind, number, hand over or stop)
                    p.setdefault("refs", []).append((key, int(s.group(2)), s.group(1) != "-"))
                elif key == "solo":
                    p["solo"] = True
                elif key == "loop":
                    p["loop"] = True
                elif key == "trim":
                    p["trim"] = [int(s.group(1)), int(s.group(2))]
                elif key in ("reverse", "mute", "draft", "part", "quiet"):
                    p[key] = True
                elif key == "copy":   # (number, the frame of this piece it starts on, dB, its own first frames left out)
                    p.setdefault("copy", []).append((int(s.group(1)), int(s.group(2) or 0), float(s.group(4) or 0), int(s.group(3) or 0)))
                elif key == "speed":
                    p["speed"] = float(s.group(1))
                elif key in ("freeze", "fade"):
                    p[key] = [int(s.group(1)), int(s.group(2))]
                elif key == "volume":
                    p["volume"] = float(s.group(1))
                elif key == "roll":
                    p.setdefault("roll" if s.group(1) else "vroll", []).append(int(s.group(1) or s.group(2)))
                    if s.group(3):   # the frame of the video it starts from, here and for guide and edit
                        p.setdefault("vfrom", {})[int(s.group(2))] = int(s.group(3))
                elif key == "guide":
                    p["guide"] = (int(s.group(1)), float(s.group(2)) if s.group(2) else 1.0)
                    if s.group(3):
                        p.setdefault("vfrom", {})[int(s.group(1))] = int(s.group(3))
                elif key == "edit":
                    p["edit"] = int(s.group(1))
                    if s.group(2):
                        p.setdefault("vfrom", {})[int(s.group(1))] = int(s.group(2))
                elif key == "continue":
                    p.setdefault("pins", []).append({"what": f"video {int(s.group(1))}", "tail": int(s.group(2) or 22), "where": "first"})
                elif key == "mix":
                    p.setdefault("mix", []).append((int(s.group(1)), float(s.group(3)) if s.group(3) else None, int(s.group(2) or 0),
                                                      [int(s.group(5) or 0), int(LOOP_FADE if s.group(6) is None else s.group(6))] if s.group(4) else None))
                elif key == "hold":
                    h_in, h_out = int(s.group(1)), int(s.group(2) or s.group(1))
                    p["hold"] = [h_in, p.get("redraw", 0), h_out]   # way in, what it re-makes of the shot before, way out
                elif key == "redraw":
                    p["redraw"] = int(s.group(1))
                    if "hold" in p:
                        p["hold"][1] = p["redraw"]
                elif key == "ends":
                    p["ends"] = s.group(1)
                elif key == "seconds":
                    p["seconds"] = float(s.group(1))
                elif key == "keystone":
                    p["keystone"] = {"on": True, "off": False}.get(s.group(1)) if s.group(1) in ("on", "off") else int(s.group(1))
                elif key in ("sampler", "scheduler"):
                    p.setdefault("own", {})[key] = s.group(1)
                elif key == "steps":
                    p.setdefault("own", {})["steps"] = int(s.group(1))
                elif key == "shift":
                    p.setdefault("own", {})["audio_shift" if s.group(1) else "shift"] = float(s.group(2))
                elif key == "lora":   # lora "file" 0.8, and how much reaches the picture / sound / words, or its blocks (0-9+40-49)
                    x = {k: float(v) for k, v in re.findall(r"(picture|sound|words)\s+(\d+(?:\.\d+)?)", s.group(3) or "")}
                    if s.group(4):
                        x["blocks"] = s.group(4).replace("+", ",")
                    p.setdefault("own", {}).setdefault("loras", {})[s.group(1).strip('"')] = dict(x, strength=float(s.group(2))) if x else float(s.group(2))
                elif key == "dial":
                    p.setdefault("own", {})[" ".join(s.group(1).split()).replace(" ", "_")] = float(s.group(2))
                else:
                    p[key] = int(s.group(1))
                body = body[s.end():]
                break
            else:
                break
        p["text"] = body.strip()
        pieces.append(p)
    for c in cards.values():   # what a video, sound or song card says of itself: its lines, with <Video> / <Audio> for its tag
        for word in ("video", "audio"):
            if c[word] is not None and (c["desc"] or c["keep"] or c["job"] or c["sum"] or c["amb"] or c["sung"] is not None):
                described[word][c[word]] = {k: c[k] for k in ("desc", "keep", "job", "sum", "amb", "sung", "plain")}
    return {"images": images, "videos": described["video"], "audios": described["audio"], "start": start, "cards": cards,
            "start_refs": start_refs if start is not None else None, "copy": copy_take, "roll": roll_take, "mix": mix_take, "pieces": pieces, "notes": notes,
            "parts": parts}


# ---------------------------------------------------------------- pins: a picture locked onto a frame of a shot

def read_pins(pins):
    """Pins as given (None, JSON text, one dict or a list of dicts) -> a list in one form:
    {"what": "picture 3", "where": "first" | "last" | <frame, negative from the end>, "ref": bool, "on": bool,
     "shot": <shot number> or None}.
    what: "picture 3", "picture_3", "image 3" or 3; or "source", a clip out of the source video, which also has
    "start" (the clip's first frame in the source video, 0 if not said) and "frames" (how many; None = all of
    it from there). A clip is pinned as a clip: where is the frame its first frame lands on, and "last" ends it
    on the shot's last frame. Or "audio" / "audio 2": the sound wired into ref_audio / ref_audio_2, from its
    start, pinned from that frame on. where: "first", "last", "first frame", "last frame",
    "frame 48", "48" or 48. ref: the pinned picture is also handed over as a reference picture (default yes).
    on: False = this pin is left out (an arm switched it off); it keeps its place in the list.
    shot: which shot of a storyboard; None = the last shot for "last" (the video's last frame), the first shot
    for anything else."""
    import json
    if pins is None or pins == "":
        return []
    if isinstance(pins, str):
        try:
            pins = json.loads(pins)
        except ValueError as e:
            raise ValueError(f"pins isn't valid JSON: {e}")
    if isinstance(pins, dict):
        pins = [pins]
    if not isinstance(pins, (list, tuple)):
        raise ValueError("pins is a list like [{\"what\": \"picture 1\", \"where\": \"first\"}]")
    out = []
    for n, p in enumerate(pins, 1):
        if not isinstance(p, dict) or "what" not in p or "where" not in p:
            raise ValueError(f"pin {n}: it needs \"what\" (picture 1) and \"where\" (first, last or a frame number)")
        what = " ".join(str(p["what"]).strip().lower().replace("_", " ").split())
        clip = what in ("source", "source video", "clip")
        snd = re.fullmatch(r"audio ?(\d+)?", what)
        m = re.fullmatch(r"(?:(?:picture|image) ?)?(\d+)", what)
        if not clip and not snd and not re.fullmatch(r"video ?(\d+)", what) and (not m or int(m.group(1)) < 1):
            raise ValueError(f"pin {n}: \"what\" is a picture (picture 1, picture 2 ...), source, audio or audio 2, got {p['what']!r}")
        shot = p.get("shot")
        if shot is not None and (isinstance(shot, bool) or not isinstance(shot, int) or shot < 1):
            raise ValueError(f"pin {n}: \"shot\" is a shot number, 1 or more, got {shot!r}")
        for k in ("ref", "on"):
            if not isinstance(p.get(k, True), bool):
                raise ValueError(f"pin {n}: \"{k}\" is true or false, got {p[k]!r}")
        vid = re.fullmatch(r"video ?(\d+)", what)
        if vid:   # the media loader's video N, its last `tail` frames (or from `start`, `frames` of them), as a clip
            tail = p.get("tail")
            if tail is not None and (isinstance(tail, bool) or not isinstance(tail, int) or tail < 5 or (tail - 5) % 17):
                raise ValueError(f"pin {n}: \"tail\" is 5, 22, 39, 56 ... frames (17k+5), got {tail!r}")
            out.append({"what": f"video {int(vid.group(1))}", "where": read_where(p["where"], f"pin {n}"), "ref": True,
                        "on": p.get("on", True), "shot": shot, "tail": tail, "start": p.get("start"), "frames": p.get("frames")})
            continue
        if snd:
            out.append({"what": "audio" if int(snd.group(1) or 1) <= 1 else f"audio {int(snd.group(1))}", "where": read_where(p["where"], f"pin {n}"),
                        "ref": True, "on": p.get("on", True), "shot": shot})
            continue
        if clip:
            start, frames = p.get("start", 0), p.get("frames")
            if isinstance(start, bool) or not isinstance(start, int) or start < 0:
                raise ValueError(f"pin {n}: \"start\" is a frame of the source video, 0 or more, got {start!r}")
            if frames is not None and (isinstance(frames, bool) or not isinstance(frames, int) or frames < 1):
                raise ValueError(f"pin {n}: \"frames\" is how many frames of the source video, 1 or more, got {frames!r}")
            out.append({"what": "source", "where": read_where(p["where"], f"pin {n}"), "ref": True,
                        "on": p.get("on", True), "shot": shot, "start": start, "frames": frames})
            continue
        out.append({"what": f"picture {int(m.group(1))}", "where": read_where(p["where"], f"pin {n}"),
                    "ref": p.get("ref", True), "on": p.get("on", True), "shot": shot})
    return out


def read_where(where, who="the pin"):
    """"first" / "last" / a frame number, from any of the ways it can be written."""
    if isinstance(where, bool):
        raise ValueError(f"{who}: \"where\" is first, last or a frame number")
    if isinstance(where, int):
        return where
    w = " ".join(str(where).lower().split())
    if w in ("first", "first frame"):
        return "first"
    if w in ("last", "last frame"):
        return "last"
    if w == "start":   # the first frame the shot renders: its head handle's, never shown
        return "start"
    m = re.fullmatch(r"(?:frame )?(-?\d+)", w)
    if not m:
        raise ValueError(f"{who}: \"where\" is first, last or a frame number, got {where!r}")
    return int(m.group(1))


def pin_slot(pin):
    """The picture slot a pin names; None for a clip out of the source video or a sound."""
    return int(pin["what"].split()[-1]) if pin["what"].startswith("picture") else None


def pin_words(pin):
    w = pin["where"]
    what = pin["what"]
    if what.startswith("video"):
        what = f"the last {pin['tail']} frames of {what}" if pin.get("tail") else what
    if what == "source":
        s, n = pin.get("start", 0), pin.get("frames")
        what = "the source video" + (f" from its frame {s}" if s else "") + (f", {n} frame{'s' if n != 1 else ''}" if n else "")
    if what.startswith("audio"):
        return ("audio 1" if what == "audio" else what) + " from " + (f"the {w} frame" if isinstance(w, str) else f"frame {w}")
    return f"{what} at " + ("the start" if w == "start" else f"{w} frame" if isinstance(w, str) else f"frame {w}")


def pins_by_shot(pins, n_shots):
    """Which shot each of the run's pins lands on -> {shot index (0-based): [pin, ...]}. Pins that are off are
    left out. A pin with no shot of its own: "last" is the last shot (the last frame of the video), anything
    else is on the first shot."""
    out = {}
    for n, p in enumerate(read_pins(pins), 1):
        if not p["on"]:
            continue
        k = p["shot"]
        if k is None:
            k = n_shots if p["where"] == "last" else 1
        if k > n_shots:
            raise ValueError(f"pin {n} ({pin_words(p)}): it is on shot {k} and there are {n_shots} shot(s)")
        out.setdefault(k - 1, []).append(p)
    return out


def _fill_beat(prompt, beat, slot="{beat}"):
    """Put the beat where {beat} is. With no beat, {beat} goes and so does any line it leaves empty."""
    if slot not in prompt:
        if not beat:
            return prompt
        return (prompt + "\n" + beat) if prompt else beat
    if beat:
        return prompt.replace(slot, beat)
    out = []
    for line in prompt.split("\n"):
        if slot in line:
            line = re.sub(r"[ \t]{2,}", " ", line.replace(slot, "")).rstrip()
            if line[:1] == " " and line.lstrip() and not line.startswith("  "):   # the slot opened the line
                line = line.lstrip()
            if not line.strip():
                continue
        out.append(line)
    return "\n".join(out)


def keystone_wins(said, film, picture, first):
    """Whether a shot after the first starts on a keystone. said: its own line's keystone on / off / 3 (None: nothing said).
    film: the run's switch. picture: the picture that shot is framed like (pin ... start), first: the one shot 1 is, or
    None. The run's switch leaves a shot framed like another picture than shot 1's on its own: shot 1's first frame is
    another place there. The shot's own line is done as it says."""
    return bool(said) if said is not None else bool(film) and picture in (None, first)


def _insert_under(text, header, lines, before=None):
    """Put lines under the section called header. If the prompt has no such section one is made: ahead of the
    section `before` if that exists, otherwise at the top."""
    block = "\n".join(lines)
    m = re.search(rf"(?mi)^[ \t]*{re.escape(header)}[ \t]*$", text)
    if m:
        return text[:m.end()] + "\n" + block + text[m.end():]
    made = f"{header}\n{block}"
    b = re.search(rf"(?mi)^[ \t]*{re.escape(before)}[ \t]*$", text) if before else None
    if b:
        return text[:b.start()] + made + "\n\n" + text[b.start():]
    return (made + "\n\n" + text) if text else made


HEADINGS = ("subject_definitions:", "summary:", "retention_analysis:", "detailed_description:", "overall_soundscape:",
            "non_diegetic_music:")


def _no_blank_headings(text):
    """One of H3's six section headings with nothing under it is left out of what a piece is sent. A bare heading
    isn't nothing to H3: with "retention_analysis:" sent blank, takes that babbled had the word in the babble
    (the owner, 12-14: a heading never goes out blank)."""
    lines, out, i = text.split("\n"), [], 0
    while i < len(lines):
        if lines[i].strip().lower() in HEADINGS:
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            if j == len(lines) or lines[j].strip().lower() in HEADINGS:
                i = j
                continue
        out.append(lines[i])
        i += 1
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out))


def _tags(word, numbers):
    t = [f"<{word} {n}>" for n in numbers]
    return t[0] if len(t) == 1 else ", ".join(t[:-1]) + " and " + t[-1]


def active_cards(cards, on, beside=()):
    """The cards that are on, in the order they were written. A variant that is on stands in for its person or
    place, and takes the pictures, keep and voice it doesn't give from them. beside: the variants that are on
    beside their other looks and stand in for no one."""
    out = []
    for name, c in cards.items():
        if name not in on or c["kind"] not in SUBJECTS + WORDS + ("picture",):
            continue
        base = cards.get(name.split(".")[0]) if "." in name else None
        if "." not in name and any(o.startswith(name + ".") and o not in beside for o in on):
            continue
        if base:
            own = c["images"] or c["clips"] or c["refmod"].get("look")
            c = dict(c, images=c["images"] if own else base["images"], clips=c["clips"] if own else base["clips"], desc=c["desc"] or base["desc"], keep=c["keep"] if c["keep"] is not None else base["keep"],
                     voice=c["voice"] if c["voice"] is not None else base["voice"], voice_note=c["voice_note"] or base["voice_note"], heard=c.get("heard") or base.get("heard", ""),
                     lora=c.get("lora") or base.get("lora"),
                     refmod=dict({ch: x for ch, x in base["refmod"].items() if ch == "voice" or not own}, **c["refmod"]))
        out.append(c)
    return out


def _under_summary(text, line):
    """A sentence at the end of the summary section; one is made, ahead of the retention or the description, if the
    prompt has sections and no summary. A prompt with no sections at all takes none: there is nowhere for it."""
    m = re.search(r"(?mi)^[ \t]*summary:", text)
    if m:
        nxt = re.search(r"(?mi)^[ \t]*(?:" + "|".join(HEADINGS) + r")", text[m.end():])
        end = m.end() + (nxt.start() if nxt else len(text) - m.end())
        body = text[m.end():end].rstrip()
        bare = strip_marks(body).rstrip()
        gap = "" if not bare.strip() else " " if bare[-1] in ".!?]" else ". "
        return text[:m.end()] + (body + gap + line if bare.strip() else "\n" + line) + ("\n\n" + text[end:] if nxt else "")
    b = re.search(r"(?mi)^[ \t]*(?:retention_analysis|detailed_description):", text)
    return text[:b.start()] + f"summary:\n{line}\n\n" + text[b.start():] if b else text


def _level(kept, unsaid, shown):
    """What a person, place or thing keeps -> "fully_preserved - her appearance from <Picture 1>". The words may open
    with another of H3's four levels: "partially_preserved - only his boots"."""
    m = LEVEL.match(kept)
    level, kept = (m.group(1), (m.group(2) or "").strip()) if m else ("fully_preserved", kept)
    if not kept:
        return f"{level} - {unsaid}" if unsaid else level
    if "<Picture>" in kept:
        return f"{level} - " + kept.replace("<Picture>", shown)
    return f"{level} - {kept}" + (f" from {shown}" if shown else "")


def compose(prompt, beat, have, images, where, notes, refs=None, cards=(), all_cards=None, copied=(), part=False, quiet=False, marks=False, parts=None, info=None, mod_files=(), opens=None, anchor=None):
    """The words one piece is sent. have = the picture slots this piece is handed, in order. refs: the media
    loader's videos and sounds this piece is handed, {"video": [n], "audio": [n], "all": (videos, sounds),
    "videos": described, "audios": described}; their tags stay as the loader numbers them, and the engine rewrites
    them to what H3 calls each in the piece (rolling_timeline.all_sound_words, video_words). copied: the numbers of
    the loader sounds that are this piece's own sound (copy). part: they leave some of it for H3 to make. quiet: H3 makes none of it. A card marked "offscreen" is a person who is
    heard and not seen: no subject, no pictures, their description ahead of the speaker label instead.
    marks: each part marked with where it came from (mk); parts: {part: words} put in place of those parts (marks
    only). info, when given, is told each subject's number: info["subjects"] = {"1": "zara"}.
    A card's RefMod: "mod_look" / "mod_voice" on the card is its tag in this piece (MOD_TAG), written where a
    picture's or a voice sample's would be. mod_files: the sound and video cards that are a RefMod alone and are on,
    [("audio" | "video", the card, its tag)]. opens: the picture slot this shot's start is locked onto (pin ... start).
    anchor: the one both shots of this bridge are locked onto: it starts on neither, and stays in that framing."""
    W = mk if marks else (lambda pid, t: t)
    B = strip_marks if marks else (lambda t: t)
    endp = lambda t: B(t)[-1:] in (".", "!", "?")
    if marks and (beat or "").strip():
        beat = mk("words", beat.strip())
    pos = {slot: k + 1 for k, slot in enumerate(have)}
    text = (prompt or "").replace("\r\n", "\n").strip()
    said = {k: "\n".join(W("card:" + c["name"], c["desc"]) for c in cards if c["kind"] == k and c["desc"]) for k in WORDS}
    unseen = {c["name"].split(".")[0]: c for c in cards if c.get("offscreen")}
    # each person, place and thing that is on and in the picture: its subject number in this piece
    subjects = {}
    for c in cards:
        if c["kind"] in SUBJECTS and not c.get("offscreen"):
            k = len(set(subjects.values())) + 1
            subjects[c["name"]] = k
    for name, k in list(subjects.items()):   # {zara}: zara herself, or the first of her looks that is on
        subjects.setdefault(name.split(".")[0], k)
    if info is not None:
        info["subjects"] = {str(k): n for n, k in subjects.items() if "." in n}
        info["subjects"].update({str(k): n for n, k in subjects.items() if "." not in n})
    files = {}   # a file card that is on -> its tag here; "main.copy" answers to "main" as well
    for c in cards:
        if c["kind"] == "picture" and c["images"] and c["images"][0] in pos:
            files[c["name"]] = files[c["name"].split(".")[0]] = f"<Picture\x00{pos[c['images'][0]]}>"
        elif c["kind"] == "picture" and c.get("mod_look"):
            files[c["name"]] = files[c["name"].split(".")[0]] = c["mod_look"]
    active = []  # the sounds and videos this piece has, with what their cards say: (word, number, card, tag)
    for kind, word in (("video", "Video"), ("audio", "Audio")) if refs else ():
        mine = refs[kind]
        for n in mine + ([c for c in copied if c not in mine] if kind == "audio" else []):
            tag = f"<{word} {n}>" if n in mine else COPIED
            if refs[kind + "s"].get(n):
                nm = next((x for x, c in (all_cards or {}).items() if c["kind"] in FILES and c[kind] == n), f"{kind}{n}")
                active.append((kind, n, dict(refs[kind + "s"][n], _name=nm), tag))
            for name, c in (all_cards or {}).items():
                if c["kind"] in FILES and c[kind] == n:
                    files[name] = files[name.split(".")[0]] = tag
    tracks = refs["tracks"] if refs else {}
    for kind, c, tag in mod_files:   # a sound or video card that is its RefMod alone: its own lines, its tag the RefMod's
        if c["desc"] or c["keep"] or c["job"] or c["sum"] or c["amb"]:
            active.append((kind, None, dict({k: c[k] for k in ("desc", "keep", "job", "sum", "amb", "sung")}, _name=c["name"]), tag))
        files[c["name"]] = files[c["name"].split(".")[0]] = tag

    def put_names(t, quiet=False):   # {zara} -> her subject tag, {song} -> its sound's
        def one(m):
            name = m.group(1).lower()
            if name in subjects:
                return f"<Subject {subjects[name]}>"
            if name in files:
                return files[name]
            base = name.split(".")[0]
            c = (all_cards or {}).get(name)
            if c is None:   # "main" where the cards are main.copy and main.under
                c = next((x for k, x in (all_cards or {}).items() if x["kind"] in FILES and k.split(".")[0] == name), None)
            if c is not None and c["kind"] in SUBJECTS + FILES:
                if not quiet and base not in unseen:
                    notes.append(f"{where}: the words say {{{name}}} and {name} isn't on in this piece; the name was sent as a plain word")
                return base
            return m.group(0)
        return re.sub(r"\{([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)?)\}", one, t) if all_cards else t

    said = {k: put_names(t, True) for k, t in said.items()}
    sung = {}   # a copied song whose card says who sings it: the music videos' own lines (the owner's wording)
    for kind, n, d, tag in active:
        if d.get("sung") is not None:
            here = [(f"<Subject {subjects[w]}>", pr) for w, pr in d["sung"] if w in subjects]
            line = f"fully_copy - {tag} is reused 1:1 as the complete final audio track"
            if not d["sung"]:
                line += ": the film's soundtrack over the scene. No one in the scene sings it."
            elif not here:
                line += "; it is the singing and the band behind it."
            elif len(here) == 1:
                line += f"; it is {here[0][0]}'s singing voice and the band behind {here[0][1]}."
            else:
                names = [w for w, _ in here]
                line += f"; its singing voices belong to {', '.join(names[:-1])} and {names[-1]}, and the music is the band behind them."
            sung[n] = line
    # recordings nothing is said of (talk, effects): one line for all of them, H3's guide's own for a copied track. What is
    # heard in them is for the shot's words. In part: the guide's marker for it, which it gives no sentence for
    if not sung and not any(d["keep"] for kind, n, d, tag in active if kind == "audio" and n in copied):
        for kind, n, d, tag in active:
            if d.get("plain") and n in copied:
                sung[n] = (f"partially_copy - {tag} is reused 1:1 as part of the target video's final audio track." if part else
                           f"fully_copy - {tag} is reused 1:1 as the target video's complete final audio track.")
                break
    beds = [d.get("amb") or (f"{tag} only, copied exactly as the complete final audio track." if n in sung and kind == "audio" and not part else "")
            for kind, n, d, tag in active]
    beds = [W("bed:" + d["_name"], put_names(b, True).replace("<Video>", tag).replace("<Audio>", tracks.get(n, tag) if kind == "video" else tag))
            for b, (kind, n, d, tag) in zip(beds, active) if b]
    silent = quiet and not any(kind == "audio" and n in copied for kind, n, d, tag in active)   # nothing of its own to play: silence is what is copied
    if silent:
        beds.append(W("bed:silence", f"{COPIED} only, copied exactly as the complete final audio track."))
    if beds:   # the copied recording is all the sound there is: its line stands in for a described soundscape
        said["soundscape"] = " ".join(dict.fromkeys(beds))
    # a camera's first box goes where looks go, after them; its second opens the piece's own words
    look = "\n".join(x for x in (said["look"], said["camera"]) if x)
    moves = [W("move:" + c["name"], c["move"] if c["move"][-1] in ".!?" else c["move"] + ".") for c in cards if c["kind"] == "camera" and c["move"]]
    if moves:
        beat = (" ".join(put_names(m, True) for m in moves) + " " + (beat or "").strip()).strip()
    spoken = [c for c in cards if c.get("speaks") and (c.get("mod_voice") or (refs and c["voice"] in refs["audio"]))]   # their voices go along
    # what the files' cards add to the summary follows the label; a summary card comes after what the prompt has
    sums = [W("sum:" + d["_name"], put_names(d["sum"], True).replace("<Video>", tag).replace("<Audio>", tracks.get(n, tag) if kind == "video" else tag))
            for kind, n, d, tag in active if d.get("sum")]
    if "{summary}" in text:
        text = _fill_beat(text, said["summary"], "{summary}")
        said["summary"] = ""
    if "{task}" in text:   # the kind of job, in H3's own words, from what this piece is handed
        jobs = {j.strip().lower() for _, _, d, _ in active for j in d.get("job", "").split("+") if j.strip()}
        jobs |= {j.strip().lower() for c in cards if c["kind"] == "picture" for j in c["job"].split("+") if j.strip()}
        jobs |= {"reference generation"} if have or any(c.get("clips") or c.get("mod_look") for c in cards if c["name"] in subjects) else set()
        jobs |= {"audio reference"} if spoken else set()
        jobs |= {"keyframe completion"} if opens in pos else set()
        task = [j for j in JOBS if j in jobs] + sorted(jobs - set(JOBS))
        # the label alone says nothing (the owner, 12-14: a dead heading): it is written only ahead of other words
        alone = re.search(r"(?m)^[ \t]*\{task\}[ \t]*$", text)
        text = _fill_beat(text, " ".join(([W("task", f"[{' + '.join(task)}]")] if task and (sums or not alone) else []) + sums), "{task}")
        sums = []
    for line in sums + ([said["summary"]] if said["summary"] else []):
        text = _under_summary(text, line)
    if "{soundscape}" in text:
        text = _fill_beat(text, said["soundscape"], "{soundscape}")
        said["soundscape"] = ""
    if "{music}" in text:      # "N/A" is H3's own word for no music
        text = text.replace("{music}", said["music"] or W("nomusic", "N/A"))
        said["music"] = ""
    if "{look}" in text or "{look}" in (beat or ""):
        text = _fill_beat(_fill_beat(text, (beat or "").strip()), look, "{look}")
    else:
        text = _fill_beat(text, ((beat or "").strip() + "\n" + look).strip())
    # the people and places that are on: a subject each, numbered for this piece; {name} in the words is its tag
    card_defs, card_keeps = [], []
    voiced, def_at = [], {}
    for c in cards:
        if c["kind"] not in SUBJECTS:
            continue
        if c.get("offscreen"):
            if c in spoken:
                voiced.append((None, c))
            continue
        k = subjects[c["name"]]
        pics = [pos[n] for n in c["images"] if n in pos]
        clips = [n for n in c.get("clips") or () if refs and n in refs["video"]]
        # what it is shown in: its pictures, then the videos it comes from
        seen_in = [f"<Picture {n}>" for n in pics] + [f"<Video {n}>" for n in clips] + ([c["mod_look"]] if c.get("mod_look") else [])
        shown = seen_in[0] if len(seen_in) == 1 else ", ".join(seen_in[:-1]) + " and " + seen_in[-1] if seen_in else ""
        desc = c["desc"]
        def whole(line):   # a whole line typed by hand: once for each picture it has a <Picture> for
            line = line.replace("<Subject>", f"<Subject {k}>")
            return [line.replace("<Picture>", f"<Picture {n}>") for n in pics] if "<Picture>" in line and pics else [line]

        if shown and "<Subject" not in desc:
            # something in a picture is "the woman in <Picture 1>", not "a woman": it points at the one shown there
            desc = re.sub(r"^(?:an?|the)\s+", "the ", desc, flags=re.I)
        dn = "def:" + c["name"]
        if "<Subject" in desc:
            card_defs += [W(dn, x if x[-1] in ".!?" else x + ".") for x in whole(desc)[:-1]]
            line = whole(desc)[-1]
        elif "<Picture>" in desc:   # the sentence says where the picture comes in
            line = f"<Subject {k}> is " + desc.replace("<Picture>", shown or "the picture")
        else:
            line = f"<Subject {k}> is " + (W("card:" + c["name"], desc) if desc else f"the {c['kind']}") + (f" in {shown}" if shown else "")
        def_at[k] = len(card_defs)
        card_defs.append(W(dn, line if endp(line) else line + "."))
        kept = (c["keep"] or "").strip()
        if kept.startswith("<"):
            card_keeps += [W("keep:" + c["name"], x if x[-1] in ".!?" else x + ".") for x in whole(kept)[:-1]]
            line = whole(kept)[-1]
        elif shown or kept:
            # nothing typed: a person keeps their appearance and clothing and a thing its appearance, not everything
            # in the picture (the room a person was photographed in would come along); a place is the whole picture
            unsaid = {"person": f"appearance and clothing from {shown}", "thing": f"appearance from {shown}"}.get(c["kind"], f"as shown in {shown}")
            line = f"<Subject {k}> (appears in [Shot 1]): " + _level(kept, unsaid if shown else "", shown)
        else:
            line = ""
        if line:
            card_keeps.append(W("keep:" + c["name"], line if line[-1] in ".!?" else line + "."))
        if c in spoken:
            voiced.append((k, c))

    # someone heard and not seen: "A calm, deep-voiced narrator (S1) says ...", and "The calm ..." from then on
    def phrase(c, first, opens):
        d = (c.get("heard") or c["desc"] or "").strip().rstrip(".")
        if not d or "<" in d:
            return c["name"].split(".")[0]
        d = d if first else re.sub(r"^(?:an?)\s+", "the ", d, flags=re.I) if not c.get("heard") or re.match(r"(?i)(an?|the)\s", d) else "the " + d
        return (d[0].upper() if opens else d[0].lower() if re.match(r"(?i)(an?|the)\s", d) else d[0]) + d[1:]

    for name, c in unseen.items():
        done = []

        def heard(m):
            done.append(1)
            before = B(text[:m.start()]).rstrip(" \t")
            return W("heard:" + c["name"], phrase(c, len(done) == 1, not before or before[-1] in ".!?\n]>")) + m.group(1)
        text = re.sub(rf"(?i)\{{{re.escape(name)}(?:\.[A-Za-z0-9_]+)?\}}(\s*\(S\d+\))", heard, text)
    text = put_names(text)
    # cuts inside the piece ([Shot 2] At 00:03.000, the shot cuts to ...): each subject's keep line says which of the
    # piece's shots it appears in, as H3's guide has it ("<Subject 1> (appears in [Shot 1], [Shot 3])"): the shots
    # whose words name it, or all of them for a place, or for someone named in none
    shot_at = list(re.finditer(r"\[Shot (\d+)\]", text))
    if len({x.group(1) for x in shot_at}) > 1:
        segs = [(x.group(1), text[x.end():shot_at[j + 1].start() if j + 1 < len(shot_at) else len(text)]) for j, x in enumerate(shot_at)]
        every = list(dict.fromkeys(n for n, _ in segs))
        for c in cards:
            if c["kind"] not in SUBJECTS or c.get("offscreen"):
                continue
            k = subjects[c["name"]]
            ins = every if c["kind"] == "place" else list(dict.fromkeys(n for n, t in segs if f"<Subject {k}>" in t)) or every
            was, now = f"<Subject {k}> (appears in [Shot 1])", f"<Subject {k}> (appears in {', '.join(f'[Shot {n}]' for n in ins)})"
            card_keeps = [x.replace(was, now) for x in card_keeps]
    # a voice: its sample is tied to its person just ahead of the sentence they first speak in
    for k, c in voiced:
        me = f"<Subject {k}>" if k else phrase(c, True, False)
        m = re.search(rf"{'' if k else '(?i)'}{re.escape(me)} \(S(\d+)\)", text)
        heard_as = None
        if not m and k and c.get("heard") and c.get("narrates", True):   # on screen, heard as narration: the sample is the narrator voice's
            m = re.search(rf"(?i)(?<!\w){re.escape(c['heard'])} \(S(\d+)\)", text)
            heard_as = m and c["heard"][0].lower() + c["heard"][1:]
        if not m:
            continue
        tag = c.get("mod_voice") or f"<Audio {c['voice']}>"
        # the end of the sentence before: a mark's end may sit between its stop and the space after it
        at = max([0] + [x.end() for x in re.finditer(r"(?:[.?!]|</d>|\])\ue002* |\n", text[:m.start()])])
        note = f", {c['voice_note'].rstrip('.')}" if c["voice_note"] else ""
        vn = c["name"]
        if heard_as:
            card_defs.append(W("voicedef:" + vn, f"{tag} is the voice-timbre reference for the {heard_as} (S{m.group(1)}){note}."))
        elif k:
            text = text[:at] + W("voice:" + vn, f"{me}'s voice is the voice in {tag}{note}.") + " " + text[at:]
            card_defs.append(W("voicedef:" + vn, f"{tag} is the voice-timbre reference for {me} (S{m.group(1)})."))
        else:   # someone unseen: no sentence of their own in the shot, or they would be introduced twice
            card_defs.append(W("voicedef:" + vn, f"{tag} is the voice-timbre reference for {phrase(c, False, False)} (S{m.group(1)}){note}."))
        card_keeps.append(W("voicekeep:" + vn, f"{tag}: reference - its timbre guides the delivery without copying the signal."))

    def renumber(m):
        n = int(m.group(1))
        if n in pos:
            return f"<Picture {pos[n]}>"
        notes.append(f"{where}: the words mention <Picture {n}> and this piece isn't handed picture {n}; "
                     "the tag was left as typed")
        return m.group(0)

    text = re.sub(r"<Picture (\d+)>", renumber, text).replace("<Picture\x00", "<Picture ")
    if "<Picture>" in text:
        notes.append(f"{where}: a <Picture> with no number is in the prompt or the piece's text; numbers are "
                     "only filled in inside \"image N:\" descriptions")

    defs, keeps = card_defs, card_keeps
    for slot in have:
        d = images.get(slot)
        if not d or not d["desc"]:
            continue
        tag = f"<Picture {pos[slot]}>"
        defs.append(d["desc"].replace("<Picture>", tag))
        subject = re.search(r"<Subject \d+>", d["desc"])
        kept = (d["keep"] or "").replace("<Picture>", tag).strip()
        if kept.startswith("<"):  # a whole retention line typed by hand
            line = kept
        elif subject:
            line = f"{subject.group(0)} (appears in [Shot 1]): fully_preserved - {kept or 'as shown in ' + tag}"
        else:
            if kept:
                notes.append(f"{where}: image {slot} has a keep line and no <Subject N> in its description to hang "
                             "it on; no retention line was written for it")
            continue
        keeps.append(line if line[-1] in ".!?" else line + ".")
    for kind, word in (("video", "Video"), ("audio", "Audio")) if refs else ():
        mine = refs[kind]
        for n in sorted({int(x) for x in re.findall(rf"<{word} (\d+)>", text)}):
            if n <= refs["all"][kind == "audio"] and n not in mine and not (kind == "audio" and n == copied):
                notes.append(f"{where}: the words mention <{word} {n}> and this piece isn't handed {kind} {n}; the tag "
                             "was left as typed")

    def own_lines(d, tag, fill, nm):   # a file card's lines, its tag and the names in them put in
        for line in (d["desc"] or "").split("\n"):
            plus = re.match(r"\+([A-Za-z][\w.]*)\s+(.+)$", line.strip())
            if plus:   # "+zara Her movement ..." goes on the end of zara's own definition
                k = subjects.get(plus.group(1).lower())
                if k in def_at:
                    defs[def_at[k]] += " " + W("media:" + nm, fill(plus.group(2)))
            elif line.strip():
                defs.append(W("media:" + nm, fill(line.strip())))
        for line in (d["keep"] or "").split("\n"):   # only when typed: copy or reference are opposite instructions
            line = fill(line.strip())
            if line:
                line = line if line.startswith("<") else tag + (" " if line.startswith("(") else ": ") + line
                keeps.append(W("mediakeep:" + nm, line if line[-1] in ".!?" else line + "."))

    for c in cards:
        if c["kind"] == "picture" and c["name"] in files:
            tag = files[c["name"]].replace("\x00", " ")
            own_lines(c, tag, lambda t: put_names(t, True).replace("\x00", " ").replace("<Picture>", tag), c["name"])
    for kind, n, d, tag in active:
        def fill(t, kind=kind, n=n, tag=tag):
            t = put_names(t, True).replace("\x00", " ")
            return t.replace("<Video>", tag).replace("<Audio>", tracks.get(n, "its soundtrack")) if kind == "video" else t.replace("<Audio>", tag)
        own_lines(d, tag, fill, d["_name"])
        if n in sung and kind == "audio":
            keeps.append(W("mediakeep:" + d["_name"], f"{tag}: {sung[n]}"))
    if silent:
        keeps.append(W("mediakeep:silence", f"{COPIED}: fully_copy - {COPIED} is reused 1:1 as the target video's complete final audio track."))
    slot, role = (opens, "first frame") if opens in pos else (anchor, "composition anchor")
    if slot in pos:   # H3's own two lines for a picture that is a shot's first frame, or the composition of a bridge that stays in it. Without them the place is only somewhere to stage the
        # shot in, and it leaves the frame it is locked onto; what is kept is in the owner's words for a swap
        tag, c = f"<Picture {pos[slot]}>", next((c for c in cards if c["kind"] == "place" and c["name"] in subjects and slot in c["images"]), None)
        nm = c["name"] if c else "picture"
        defs.append(W("open:" + nm, f"{tag} is the {role} of [Shot 1]" + (f", showing <Subject {subjects[nm]}>." if c else ".")))
        keeps.append(W("openkeep:" + nm, f"{tag} ([Shot 1] {role}): fully_preserved - the camera framing and environment are kept unchanged."))
    if defs:
        text = _insert_under(text, "subject_definitions:", defs)
    if keeps:
        if re.search(r"(?mi)^[ \t]*retention_analysis:[ \t]*$", text):
            text = _insert_under(text, "retention_analysis:", keeps)
        elif re.search(r"(?mi)^[ \t]*detailed_description:[ \t]*$", text):
            text = _insert_under(text, "retention_analysis:", keeps, before="detailed_description:")
        elif defs:  # no sections of its own: straight after the definitions
            end = text.index(defs[-1]) + len(defs[-1])
            text = text[:end] + "\n\nretention_analysis:\n" + "\n".join(keeps) + text[end:]
        else:   # nor any definitions: at the end
            text = text.rstrip() + "\n\nretention_analysis:\n" + "\n".join(keeps)
    for kind, header in (("soundscape", "overall_soundscape:"), ("music", "non_diegetic_music:")):
        if said[kind]:
            if re.search(rf"(?mi)^[ \t]*{header}[ \t]*$", text):
                text = _insert_under(text, header, [said[kind]])
            else:
                text = text.rstrip() + f"\n\n{header}\n{said[kind]}"
    text = _no_blank_headings(text).strip()
    if marks and parts:   # what was changed by hand, in this piece's own numbers: {zara} and <Picture N> put in
        def here(t):
            t = put_names(t.replace("\r\n", "\n"), True)
            return re.sub(r"<Picture (\d+)>", renumber, t).replace("<Picture\x00", "<Picture ")
        if "prompt" in parts:
            return mk("prompt", here(parts["prompt"]).strip())
        text = _put_parts(text, {k: here(v) for k, v in parts.items()})
    return text


MAX_LEN = 362  # the longest piece asked of H3 here: 15 seconds on its 17k+5 grid


def fill_shots(n, shot, bridge, hold=5, drop=0):
    """shots = 0: the pieces that fill a video of n frames. Shots of `shot` frames with a bridge of `bridge`
    frames between each pair (a bridge shares `hold` frames with each neighbour and re-makes the last `drop` of
    the shot before it), for as long as whole ones fit. What is left of the video then goes to one more bridge
    and a shorter last shot, or, when that shot would be too short to make, onto the end of the last shot. The
    take is never longer than the video, so the video never loops.
    -> ([{"kind", "frames"}, ...], the take's frames)."""
    def down(f):  # the longest length H3 can make that fits in f frames
        return 17 * ((int(f) - 5) // 17) + 5

    shot, bridge = nearest_length(shot), nearest_length(bridge)
    if n < shot:
        first = max(MIN_LEN, down(n))
        return [{"kind": "shot", "frames": first}], first
    gap = bridge - 2 * hold - drop   # what a bridge adds to the take
    lens, total = [shot], shot
    if gap > 0:
        while total + gap + shot <= n:
            lens.append(shot)
            total += gap + shot
        last = down(n - total - gap)
        if last >= max(MIN_LEN, 2 * hold + drop):
            lens.append(last)
            total += gap + last
    if lens[-1] == shot and total < n:
        longer = min(MAX_LEN, down(shot + n - total))
        total += longer - shot
        lens[-1] = longer
    pieces = []
    for k, f in enumerate(lens):
        if k:
            pieces.append({"kind": "bridge", "frames": bridge})
        pieces.append({"kind": "shot", "frames": f})
    return pieces, total


def build(storyboard, prompt, shots, seed, loaded, has_video=False, audios=(), beat="", pins=None, fill=None, refs=None, view=False, mods=None, keystone=False):
    """Everything the node was given -> {"pieces": timeline pieces, "solo": piece index or None, "notes": [...]}.
    loaded = the picture slot numbers (1, 2 ...) that have a picture plugged in.
    audios = the media names of the sounds every piece is handed as references (rolling_timeline.sound_media).
    pins = the run's own pins (see read_pins). Each lands on its shot, beside any that shot's line names; a pin
    that says "ref": false takes its picture out of what that shot is handed as references.
    refs = the media loader's videos and sounds, {"videos": n, "tracks": [bool], "sounds": n}: which of them each
    piece is handed goes into its media as clip_N, track_N (video N's paired soundtrack) and sound_N.
    view: each piece also says where each part of what it is sent came from ("marked", see mk) and its subjects'
    names ("subjects"). The page may mark its own sentences in a piece's words; they are read only for that.
    mods: the RefMods in the stack wired into the node (rolling_refmods.shape): [{"name", "look": "image" | "video" |
    None, "voice": bool}]. When a card names one, every piece says which it is handed, "refmods": [[name, "look" |
    "voice", strength]] in the order MOD_TAG counts them, and "mods_owned": the names cards use (those go nowhere
    else)."""
    storyboard = storyboard or ""
    page_marked = None
    if M_ANY.search(storyboard):
        try:
            page_marked = [p["text"] for p in parse(storyboard)["pieces"]]
        except ValueError:
            page_marked = None
        storyboard = strip_marks(storyboard)
    sb = parse(storyboard)
    if page_marked is not None and len(page_marked) != len(sb["pieces"]):
        page_marked = None
    refs = refs if refs and (refs["videos"] or refs["sounds"]) else None
    ref_items = ref_sounds(refs) if refs else []
    notes, images, cards = sb["notes"], sb["images"], sb["cards"]
    raw = sb["pieces"]
    if not raw and int(shots) < 1 and fill:  # shots = 0 and a video to fill: as many as it takes
        made, total = fill_shots(fill["frames"], fill["shot"], fill["bridge"], fill.get("hold", 5), fill.get("drop", 0))
        raw = [dict(p, add=[], remove=[], text="") for p in made]
        n_made = sum(p["kind"] == "shot" for p in made)
        notes.append(f"shots = 0: {n_made} shot{'s' if n_made != 1 else ''} to fill the video ({fill['frames'] / FPS:.2f}s); the take is "
                     f"{total / FPS:.2f}s" + (f", the last shot {made[-1]['frames'] / FPS:.2f}s" if made[-1]["frames"] != nearest_length(fill["shot"]) else "")
                     + (f", and the video's last {fill['frames'] - total} frames are left out" if fill["frames"] > total else ""))
    if not raw:  # no pieces typed: the same words for every piece
        raw = []
        for k in range(max(1, int(shots))):
            if k:
                raw.append({"kind": "bridge", "add": [], "remove": [], "text": ""})
            raw.append({"kind": "shot", "add": [], "remove": [], "text": ""})
    for i, p in enumerate(raw):
        if p["kind"] == "bridge" and (i == 0 or raw[i - 1]["kind"] == "bridge"):
            raise ValueError(
                f"storyboard, piece {i + 1}: a bridge (~) " + ("opens the storyboard" if i == 0 else "straight after a bridge")
                + f". A bridge sits between two shots (>). It begins: {p['text'][:50]!r}")
    if raw[-1]["kind"] == "bridge" and not raw[-1].get("loop"):
        raise ValueError("storyboard: it ends on a bridge (~). A bridge needs a shot (>) after it to arrive at, or loop on its line "
                         "to arrive back at the first shot.")
    # names and seeds: shots count 1, 2, 3 ...; so do bridges. A piece's seed goes by the shots before it, so a
    # bridge turned into a hard cut (or back) leaves every other piece on the seed it had
    n_shots = n_bridges = 0
    for p in raw:
        if p["kind"] == "shot":
            n_shots += 1
            p["where"], p["si"] = f"shot {n_shots}", n_shots - 1
        else:
            n_bridges += 1
            p["where"], p["si"] = f"bridge {n_bridges}", n_shots - 1
    if not (prompt or "").strip() and not (beat or "").strip() and not any(p["text"] for p in raw) and not images and not cards:
        raise ValueError("there is nothing to send H3: the prompt box and the storyboard are both empty")

    run_pins = pins_by_shot(pins, n_shots)

    have = set(loaded)
    if sb["start"] is not None:
        missing = [n for n in sb["start"] if n not in have]
        if missing:
            notes.append("start: names " + ", ".join(f"image {n}" for n in missing) + " and the media loader has no such picture")
        have = {n for n in sb["start"] if n in have}
    for n in sorted(images):
        if n not in loaded:
            notes.append(f"image {n} has a description and there is no picture {n} in the media loader")
    # a picture or sound that is on a card is handed over where the card is on, not to every piece
    card_pics = {n for c in cards.values() for n in c["images"]}
    card_pics |= {n for c in cards.values() if c["kind"] == "picture" for n in c["images"]}
    card_auds = {n for c in cards.values() for n in (c["voice"], c["audio"]) if n is not None}
    # a picture that is only pinned is the frame it is pinned on, not a reference: handed over where a line says image N
    pin_pics = {g["what"] for p in raw for g in p.get("pins") or () if isinstance(g["what"], int)} - card_pics
    if sb["start"] is None:
        have -= card_pics | pin_pics
    for c in cards.values():
        gone = [n for n in c["images"] if n not in loaded]
        if gone:
            notes.append(f"{c['kind']} {c['name']} names " + ", ".join(f"image {n}" for n in gone) + " and the media loader has no such picture")
        if "." in c["name"] and c["name"].split(".")[0] in cards and cards[c["name"].split(".")[0]]["kind"] != c["kind"]:
            notes.append(f"{c['kind']} {c['name']} is a variant of a {cards[c['name'].split('.')[0]]['kind']}; it is read as one")
    # RefMods on cards: each by its name in the stack, with the kind of thing H3 counts it as
    lib = {m["name"].lower(): m for m in mods or ()}
    for c in cards.values():
        for ch, x in list(c["refmod"].items()):
            g = lib.get(x["name"].lower())
            if g is None:
                raise ValueError(f"{c['kind']} {c['name']}: the RefMod {x['name']} " + (
                    "isn't in the RefMod Stack wired into mods" if mods is not None else "is asked for and no RefMod Stack is wired into mods"))
            if not g.get(ch):
                if x["asked"]:
                    raise ValueError(f"{c['kind']} {c['name']}: the RefMod {g['name']} has no {ch}")
                del c["refmod"][ch]
            else:
                x.update(name=g["name"], kind=g["look"] if ch == "look" else "audio")
    owned = sorted({x["name"] for c in cards.values() for x in c["refmod"].values()})
    modfiles_on = []   # the sound and video cards that are a RefMod alone and are on
    cards_on = []      # the cards that are on, carried from piece to piece
    voice_on = set()   # of those, the people who are only heard ("voice zara"), until they are named again
    beside = set()     # of those, the variants that are on beside another look of their card ("also zara.soaked")
    # the media loader's videos and sounds, by its numbers: every one, or what the start line names
    there = {"video": refs["videos"] if refs else 0, "audio": len(ref_items)}
    have_refs = {k: set(range(1, there[k] + 1)) for k in there}
    # a video the lock uses as its control video is handed over only where the storyboard names it
    have_refs["video"] -= {v + 1 for v in (refs.get("skip") or [])} if refs else set()
    if sb["start_refs"] is not None:
        for k in there:
            missing = [n for n in sb["start_refs"][k] if not 1 <= n <= there[k]]
            if missing:
                notes.append("start: names " + ", ".join(f"{k} {n}" for n in missing) + " and the media loader has "
                             + (f"{there[k]} of them" if there[k] else "none"))
            have_refs[k] = {n for n in sb["start_refs"][k] if 1 <= n <= there[k]}
    track_no = {v + 1: a + 1 for a, (kind, v) in enumerate(ref_items) if kind == "t"}   # video -> its soundtrack's number
    if sb["start_refs"] is None:   # a paired soundtrack goes with its video
        have_refs["audio"] -= {a for v, a in track_no.items() if v not in have_refs["video"]}
        have_refs["audio"] -= card_auds
        have_refs["video"] -= {c["video"] for c in cards.values() if c["video"] is not None}
        have_refs["video"] -= {n for c in cards.values() for n in c["clips"]}
    for c in cards.values():
        for n in (c["voice"], c["audio"]):
            if n is not None and not 1 <= n <= there["audio"]:
                notes.append(f"{c['kind']} {c['name']} names audio {n} and the media loader has " + (f"{there['audio']} sound(s)" if there["audio"] else "no sounds"))
    if sb["start_refs"] is not None:   # a video comes with its paired soundtrack, on the start line as on a shot's
        have_refs["audio"] |= {track_no[n] for n in have_refs["video"] if n in track_no}

    # roll audio N: the loader's sound N runs along the take from where it is named; it is handed over from there
    # on like "audio N", and each piece gets its own stretch of it (rolling_timeline)
    def roll_check(n, where):
        if not 1 <= n <= there["audio"]:
            raise ValueError(f"{where}roll audio {n}: the media loader has " + (f"{there['audio']} sound(s)" if there["audio"] else "no sounds"))
        if ref_items[n - 1][0] != "s":
            raise ValueError(f"{where}roll audio {n}: that is video {ref_items[n - 1][1] + 1}'s soundtrack, and it goes "
                             "with its video. Set the video's sound to \"alone\" in the loader to roll it on its own")
    # mix audio N: laid under the finished take's sound, never handed to H3. Events go on the piece they happen at:
    # [loader sound index, its number, "start" | "level" | "stop", dB or None, "take" above the first piece, and for a
    # start: the frame of the piece it starts on, [the frames it is looped for (0: to the film's end), its fades]]
    mixed = {n for n, *_ in sb["mix"]} | {n for p in raw for n, *_ in p.get("mix") or ()}
    for n in mixed:
        if not 1 <= n <= there["audio"]:
            raise ValueError(f"mix audio {n}: the media loader has " + (f"{there['audio']} sound(s)" if there["audio"] else "no sounds"))
        if ref_items[n - 1][0] != "s":
            raise ValueError(f"mix audio {n}: that is video {ref_items[n - 1][1] + 1}'s soundtrack. Set the video's sound "
                             "to \"alone\" in the loader to mix it on its own")
    have_refs["audio"] -= mixed
    mixing, mix_first = {}, []
    # copy audio N: above the first piece, from the take's first frame; on a shot's line, from that shot on. Either
    # runs through the pieces after it until the sound ends or "-audio N" stops it, beside any other that is on.
    # number -> (the piece it started on, from which frame of it, dB, how many of its own first frames are left out)
    copying = {sb["copy"]: ("take", 0, 0.0, 0)} if sb["copy"] is not None else {}
    for n, db, loop in sb["mix"]:
        mixing[n] = MIX_LEVEL if db is None else db
        mix_first.append([ref_items[n - 1][1], n, "start", mixing[n], "take"] + ([0, loop] if loop else []))

    # roll / guide / edit video N: a loader video running along from the shot that names it (see the docstring, 3)
    vrolling, guiding, editing = {}, None, None
    vcard = {c["video"]: c for c in reversed(list(cards.values())) if c["video"] is not None}

    def vid_check(n, what, where):
        if not 1 <= n <= there["video"]:
            raise ValueError(f"{where}: {what} video {n}: the media loader has " + (f"{there['video']} video(s)" if there["video"] else "no videos"))

    rolling = {}
    for n in sb["roll"]:
        roll_check(n, "")
        rolling[n] = "take"
        have_refs["audio"].add(n)

    # {still N}: picture_N stands in for the still in shot 1, and is dropped once the still exists
    words = [prompt or "", beat or ""] + [p["text"] for p in raw]
    named = {int(n) for w in words for n in STILL_N.findall(w)}
    if len(named) > 1:
        raise ValueError("{still N}: one picture stands in for the still, and the words name "
                         + " and ".join(f"{{still {n}}}" for n in sorted(named)))
    stand_in = named.pop() if named else None
    if stand_in is not None and stand_in not in loaded:
        notes.append(f"{{still {stand_in}}}: there is no picture {stand_in} in the media loader, so it was read as a plain {{still}}")
        stand_in, no_stand_in = None, True
    else:
        no_stand_in = False
    if stand_in is not None:
        notes.append(f"{{still {stand_in}}}: picture {stand_in} goes to shot 1 only; every later piece gets the "
                     "frame of shot 1 in its place")

    def still_words(text, first):
        if stand_in is not None:
            return STILL_N.sub(f"<Picture {stand_in}>" if first else "{still}", text or "")
        return STILL_N.sub("{still}", text or "") if no_stand_in else (text or "")

    pieces, solo, framed1 = [], None, None   # framed1: the picture shot 1 is framed like (pin ... start)
    alone = next((k for k, q in enumerate(raw) if q.get("solo")), None)   # a run of one piece has only the keystones of the shots it renders
    span = range(len(raw)) if alone is None or raw[alone].get("loop") else (alone,) if raw[alone]["kind"] == "shot" else (alone - 1, alone + 1)
    shot_no = [sum(q["kind"] == "shot" for q in raw[:k + 1]) for k in range(len(raw))]
    in_run = {shot_no[k] for k in span if 0 <= k < len(raw) and raw[k]["kind"] == "shot"}
    for i, p in enumerate(raw):
        where = p["where"]
        mine_cards = []
        tells = set()   # who narrates in it while on screen: {zara.narrator} (S1), sent as her heard: line

        def as_narrator(m):
            name = m.group(1).lower()
            c = next((x for x in mine_cards if x["name"].split(".")[0] == name), cards.get(name))   # as they are here: a variant's own voice
            if c is None or c["kind"] != "person":
                return m.group(0)
            tells.add(name)
            h = c.get("heard") or "narrator voice"
            return h[0].upper() + h[1:]
        narrated = lambda t: re.sub(r"(?i)\{([a-z]\w*)\.narrator\}(?=\s*\(S\d+\))", as_narrator, t or "")
        for n in p["add"]:
            if n in loaded:
                have.add(n)
            else:
                notes.append(f"{where}: image {n} asked for and there is no picture {n} in the media loader")
        for n in p["remove"]:
            have.discard(n)
        for name, put in p.get("cards") or ():
            if str(put).startswith("also"):   # beside the look that is on: a look that had stepped back for it goes
                base = name.split(".")[0]
                if base in cards_on and any(o.startswith(base + ".") and o not in beside for o in cards_on):
                    cards_on.remove(base)
                if name not in cards_on:
                    cards_on.append(name)
                beside.update(o for o in cards_on if o.startswith(base + "."))
                (voice_on.add if put == "also voice" else voice_on.discard)(name)
            elif put:
                beside.discard(name)
                # the person or place itself again: its variants step back. A variant: the other variants do
                cards_on = [o for o in cards_on if o == name or not o.startswith(name.split(".")[0] + ".")]
                if name not in cards_on:
                    cards_on.append(name)
                (voice_on.add if put == "voice" else voice_on.discard)(name)
            else:
                cards_on = [o for o in cards_on if o != name and not o.startswith(name + ".")]
        mine_cards = [dict(c, offscreen=True) if c["name"] in voice_on else c for c in active_cards(cards, cards_on, beside)]
        # a place held as one of its pictures (pin ... start) is that picture alone, here and on the bridges at that shot's
        # ends: another view of it beside the one it is held to is another framing asked for
        near = [p] if p["kind"] == "shot" else [raw[i - 1], raw[i + 1] if i + 1 < len(raw) else raw[0]]
        held = {g["what"] for q in near for g in q.get("pins") or () if g.get("where") == "start"}
        if "anchor" in p and p["kind"] != "shot":   # said on the bridge itself
            held = {p["anchor"]} - {0}
        mine_cards = [dict(c, images=[n for n in c["images"] if n in held][:1]) if c["kind"] == "place" and len(c["images"]) > 1 and held & set(c["images"]) else c
                      for c in mine_cards]
        meant = {}   # whom {zara} is: herself, or the first of her looks that is on
        for c in mine_cards:
            b = c["name"].split(".")[0]
            meant[b] = b if c["name"] == b else meant.get(b, c["name"])
        p = dict(p, text=narrated(p["text"]))
        for k, n, on in p.get("refs") or ():
            if k == "audio" and not on:
                copying.pop(n, None)   # -audio N stops a copied sound from this piece on
        for n, at, db, skip in p.get("copy") or ():
            copying[n] = (i, at, db, skip)
        # a recording that is the whole of the sound by its own card: no voice sample goes along with it
        whole = not p.get("part") and any("audio reuse" in (sb["audios"].get(n) or {}).get("job", "") for n in copying)
        # a person speaks in this piece when the words give them a speaker label ahead of a line: {zara} (S1) ... <d>
        raw_words = (prompt or "") + "\n" + (p["text"] or beat or "")
        for k, c in enumerate(mine_cards):
            if c["kind"] == "person" and not whole and ((c["voice"] is not None and 1 <= c["voice"] <= there["audio"]) or c["refmod"].get("voice")):
                own = re.escape(c["name"]) + (f"|{re.escape(c['name'].split('.')[0])}" if meant[c["name"].split(".")[0]] == c["name"] else "")
                said_as = rf"\{{(?:{own})\}}" + (rf"|(?<!\w){re.escape(c['heard'])}" if c.get("heard") and (not tells or c["name"].split(".")[0] in tells) else "")   # or as their narrator voice
                m = re.search(rf"(?:{said_as})\s*\(S\d+\)", raw_words, re.I)
                if m and "<d>" in raw_words[m.end():]:
                    mine_cards[k] = dict(c, speaks=True, narrates=not tells or c["name"].split(".")[0] in tells)
        voices = {c["voice"] for c in mine_cards if c.get("speaks") and c["voice"] is not None and 1 <= c["voice"] <= there["audio"]}
        # the RefMods this piece is handed, from the cards on it: a look where the card is seen, a voice where they
        # speak and have no sample. One RefMod's look used by two cards is handed over once
        rows = []

        def mod_tag(x, ch):
            if not x["weight"] > 0:
                return None
            for k, r in enumerate(rows):
                if r[0] == x["name"] and r[1] == ch:
                    r[2] = max(r[2], x["weight"])
                    return f"<RefMod {k}>"
            rows.append([x["name"], ch, x["weight"], x["kind"]])
            return f"<RefMod {len(rows) - 1}>"

        for name, on in p.get("modfiles") or ():
            modfiles_on = [o for o in modfiles_on if o != name] + ([name] if on else [])
        for k, c in enumerate(mine_cards):
            look, voice, tags = c["refmod"].get("look"), c["refmod"].get("voice"), {}
            if look and c["kind"] in SUBJECTS + ("picture",) and not c.get("offscreen"):
                tags["mod_look"] = mod_tag(look, "look")
            if voice and c.get("speaks") and c["voice"] not in voices:
                tags["mod_voice"] = mod_tag(voice, "voice")
            if tags:
                mine_cards[k] = dict(c, **tags)
        mod_files = []
        for name in modfiles_on:
            ch = "voice" if cards[name]["kind"] == "sound" else "look"
            tag = cards[name]["refmod"].get(ch) and mod_tag(cards[name]["refmod"][ch], ch)
            if tag:
                mod_files.append(("audio" if ch == "voice" else "video", cards[name], tag))
        mod_n = {k: [f"refmod {r[0]}" for r in rows if r[3] == k] for k in ("image", "video", "audio")}
        for kind, n, on in p.get("refs") or ():
            if not 1 <= n <= there[kind]:
                notes.append(f"{where}: {kind} {n} asked for and the media loader has " + (f"{there[kind]} of them" if there[kind] else "none"))
            elif on:
                have_refs[kind].add(n)
                if kind == "video" and n in track_no:   # a video comes with its paired soundtrack
                    have_refs["audio"].add(track_no[n])
                if kind == "audio" and ref_items[n - 1][0] == "t" and ref_items[n - 1][1] + 1 not in have_refs["video"]:
                    notes.append(f"{where}: audio {n} is video {ref_items[n - 1][1] + 1}'s soundtrack, and it goes with "
                                 "its video: this piece isn't handed that video")
            else:
                have_refs[kind].discard(n)
        for n in p.get("roll") or ():
            roll_check(n, f"{where}: ")
            if p["kind"] != "shot":
                notes.append(f"{where}: roll audio {n} goes on a shot (>), or above the first piece; on a bridge it does nothing")
                continue
            rolling[n] = i
            have_refs["audio"].add(n)
        rolling = {n: o for n, o in rolling.items() if n in have_refs["audio"]}   # -audio N stops a rolling sound
        stops = {n for kind, n, on in p.get("refs") or () if kind == "video" and not on}   # -video N stops all it does
        vrolling = {n: o for n, o in vrolling.items() if n not in stops}   # stopped first: the same line may start it again, on another part of it
        guiding, editing = (None if g and g["n"] in stops else g for g in (guiding, editing))
        vfrom = p.get("vfrom") or {}
        for what in ("vroll", "guide", "edit"):
            said = p.get(what)
            if said is None:
                continue
            for n in ([said] if what == "edit" else [said[0]] if what == "guide" else said):
                vid_check(n, "roll" if what == "vroll" else what, where)
            if p["kind"] != "shot":
                notes.append(f"{where}: {'roll' if what == 'vroll' else what} video goes on a shot (>); on a bridge it does nothing")
                continue
            if what == "vroll":
                for n in said:
                    vrolling[n] = (i, vfrom.get(n, 0))
                    have_refs["video"].add(n)
                    if n in track_no:   # a video comes with its paired soundtrack
                        have_refs["audio"].add(track_no[n])
            elif what == "guide":
                guiding = {"n": said[0], "origin": i, "from": vfrom.get(said[0], 0), "strength": said[1], "how": (vcard.get(said[0]) or {}).get("guide") or "edges, people free"}
            else:
                track = ((vcard.get(said) or {}).get("mask") or "").strip()
                if not track:
                    raise ValueError(f"{where}: edit video {said}: say who is made again, on a mask: line under the video's card "
                                     "(mask: the man in the pirate hat)")
                editing = {"n": said, "origin": i, "from": vfrom.get(said, 0), "track": track, **((vcard.get(said) or {}).get("mask_shape") or {})}
        vrolling = {n: o for n, o in vrolling.items() if n in have_refs["video"]}
        my_mix = list(mix_first) if i == 0 else []
        for kind, n, on in p.get("refs") or ():
            if kind == "audio" and n in mixed:
                if on:
                    notes.append(f"{where}: audio {n} is mixed under the take, and isn't handed to H3 as well")
                elif n in mixing:
                    if p["kind"] != "shot":
                        notes.append(f"{where}: -audio {n} stops a mixed sound on a shot (>); on a bridge it does nothing")
                    else:
                        del mixing[n]
                        my_mix.append([ref_items[n - 1][1], n, "stop", None, None])
        for n, db, at, loop in p.get("mix") or ():
            if n in mixing and p["kind"] != "shot":
                notes.append(f"{where}: mix audio {n} is playing already, and its level changes on a shot (>); on a bridge it does nothing")
                continue
            if n in mixing:
                if db is not None:
                    mixing[n] = db
                    my_mix.append([ref_items[n - 1][1], n, "level", db, None])
            else:
                mixing[n] = MIX_LEVEL if db is None else db
                my_mix.append([ref_items[n - 1][1], n, "start", mixing[n], None] + ([at, loop] if loop else [at] if at else []))
        have_refs["audio"] -= mixed
        clips = {n for c in mine_cards if c["kind"] in SUBJECTS and not c.get("offscreen") for n in c["clips"] if 1 <= n <= there["video"]}
        my_videos = sorted(have_refs["video"] | clips)
        my_audio = [n for n in sorted((have_refs["audio"] | voices) - mixed) if ref_items[n - 1][0] == "s" or ref_items[n - 1][1] + 1 in have_refs["video"]]
        my_alone = [n for n in my_audio if ref_items[n - 1][0] == "s"]
        if len(my_videos) + len(mod_n["video"]) > 3 or len(my_alone) + len(mod_n["audio"]) > 3:
            over = [f"video {n}" for n in my_videos] + mod_n["video"]
            raise ValueError(f"{where} is handed " + (f"{len(over)} videos (" + ", ".join(over) + ")" if len(over) > 3 else
                                                      f"{len(my_alone) + len(mod_n['audio'])} sounds (" + ", ".join([f"audio {n}" for n in my_alone] + mod_n["audio"]) + ")")
                             + " and H3 takes 3 at a time. Say in the storyboard which the take starts with "
                             "(start: image 1, video 1, audio 2), then video 2 or -audio 1 on a shot's line to hand "
                             "one over or stop handing it over from there on")
        mine = set(have) | {n for c in mine_cards if c["kind"] in SUBJECTS + ("picture",) and not c.get("offscreen") for n in c["images"] if n in loaded}
        if stand_in is not None:
            (mine.add if i == 0 else mine.discard)(stand_in)
        my_pins = []
        if p["kind"] == "shot" or p.get("pins"):   # a bridge's own: pictures on the frames it draws itself
            try:
                my_pins = (list(run_pins.get(p["si"], [])) if p["kind"] == "shot" else []) + read_pins(p.get("pins"))
            except ValueError as e:
                raise ValueError(f"{where}: {e}")
            for g in my_pins:
                if g["on"] and not g["ref"]:
                    n = pin_slot(g)
                    mine.discard(n)
                    # left as typed, the tag would point at whichever picture takes its number
                    if f"<Picture {n}>" in still_words(prompt, i == 0) + still_words(p["text"] or beat, i == 0):
                        raise ValueError(f"{where}: picture {n} is pinned with \"ref\": false, so this shot isn't handed "
                                         f"it as a reference, and its words still say <Picture {n}>. Take the tag out "
                                         "of the words, or let the pinned picture stay a reference")
        mine = sorted(mine)
        if len(mine) + len(mod_n["image"]) > 9:
            raise ValueError(f"{where} is handed {len(mine) + len(mod_n['image'])} pictures (" + ", ".join([f"image {n}" for n in mine] + mod_n["image"]) + ") and H3 "
                             "takes 9 at a time. Say in the storyboard which pictures the take starts with "
                             "(start: image 1, image 2), then image 5 or -image 2 on a shot's line to hand one over "
                             "or stop handing it over from there on")
        c_refs = ({"video": my_videos, "audio": my_audio, "all": (there["video"], there["audio"]),
                   "videos": sb["videos"], "audios": sb["audios"],
                   "tracks": {v: f"<Audio {a}>" for v, a in track_no.items() if a in my_audio}} if refs else None)
        c_args = (still_words(prompt, i == 0), still_words(p["text"] or beat, i == 0), mine, images, where)
        opens = next((pin_slot(g) for g in my_pins if g["on"] and g["where"] == "start" and pin_slot(g)), None) if p["kind"] == "shot" else None
        framing = None
        if p["kind"] == "shot":
            framed1 = opens if i == 0 else framed1
            if opens and i and int(p.get("keystone") or 1) in in_run and not editing and keystone_wins(p.get("keystone"), keystone, opens, framed1):
                opens, framing = None, opens   # it starts on another shot's first frame: the picture is how it is framed, not its first frame
        both = set.intersection(*({g["what"] for g in q.get("pins") or () if g.get("where") == "start"} for q in near)) if p["kind"] != "shot" else ()
        if "anchor" in p:
            if p["kind"] == "shot":
                notes.append(f"{where}: anchor goes on a bridge (~); a shot starts on a picture with pin image N start")
            else:
                both = held
        c_kw = dict(opens=opens, anchor=framing or next(iter(both), None), refs=c_refs, cards=mine_cards, all_cards=cards, copied=tuple(copying), part=bool(p.get("part")) and not p.get("quiet"), quiet=bool(p.get("quiet")), mod_files=mod_files)
        said_plain = compose(*c_args, notes, **c_kw)
        # the parts changed by hand (the film's, then this piece's own), and the marked copy: made from the same
        # words, it must come to the same thing once its marks are taken out, or nothing marked is used
        my_parts = {k: v for k, v in dict(sb["parts"].get("", {}), **sb["parts"].get(where, {})).items() if not k.startswith("say:")}   # say: the page's own, put in where it writes them
        marked, info = None, {}
        if view or my_parts:
            shown = narrated(page_marked[i]) if page_marked else None
            beats = ([still_words(shown or beat, i == 0)] if page_marked and shown != p["text"] else []) + [c_args[1]]
            for b_ in beats:
                m0 = compose(c_args[0], b_, *c_args[2:], [], marks=True, info=info, **c_kw)
                if strip_marks(m0) == said_plain:
                    marked = m0
                    break
            if my_parts:
                if marked is None and "prompt" not in my_parts:
                    raise ValueError(f"{where}: the parts of what it is sent that were changed by hand can't be found in it. "
                                     "Put them back, or send it as written")
                more = []
                marked = compose(c_args[0], b_ if marked is not None else c_args[1], *c_args[2:], more, marks=True, parts=my_parts, **c_kw)
                notes.extend(x for x in more if x not in notes)
                said_plain = strip_marks(marked)
        for n in copying:   # a copied sound by its loader number, as the page shows it: the one it copies
            if n not in my_audio:
                said_plain = said_plain.replace(f"<Audio {n}>", COPIED)
                marked = marked and marked.replace(f"<Audio {n}>", COPIED)
        out = {"kind": p["kind"], "final": True,
               "prompt": said_plain,
               "media": [f"picture_{loaded.index(n) + 1}" for n in mine]
                        + ["video"] * bool(has_video) + list(audios)
                        + [f"clip_{n}" for n in my_videos]
                        + [("track_%d" if ref_items[n - 1][0] == "t" else "sound_%d") % (ref_items[n - 1][1] + 1) for n in my_audio]}
        if owned:
            out["refmods"], out["mods_owned"] = [r[:3] for r in rows], owned
        if not out["prompt"]:
            notes.append(f"{where} has no words (nothing after its marker and no prompt in the prompt box); H3 gets an empty prompt")
        for n, (o, at, db, skip) in copying.items():
            if not 1 <= n <= there["audio"]:
                raise ValueError(f"{where}: copy audio {n}: the media loader has " + (f"{there['audio']} sound(s)" if there["audio"] else "no sounds"))
            c = {"audio": n, "from": "take"} if o == "take" else {"audio": n, "from": "shot", "origin": o}
            out.setdefault("copy", []).append(dict(c, **({"at": at} if at else {}), **({"db": db} if db else {}), **({"skip": skip} if skip else {})))
        if p.get("quiet"):
            out["quiet"] = True
        my_sizes = {n - 1: vcard[n]["size"] for n in my_videos if (vcard.get(n) or {}).get("size")}
        if my_sizes:   # {loader video index: short edge}: handed to H3 at that size
            out["vsize"] = my_sizes
        my_vrolls = [[n - 1, o, n] + [k] * bool(k) for n, (o, k) in sorted(vrolling.items()) if n in my_videos]
        if my_vrolls:   # [loader video index, the index of the shot it started on, its number, the frame of it it started from when not 0]
            out["vroll"] = my_vrolls
        if guiding:
            out["guide"] = {"video": guiding["n"] - 1, "origin": guiding["origin"], "n": guiding["n"], "how": guiding["how"], "strength": guiding["strength"],
                            **({"from": guiding["from"]} if guiding["from"] else {})}
        if editing:
            out["edit"] = {"video": editing["n"] - 1, "origin": editing["origin"], "n": editing["n"], "track": editing["track"],
                           **({"from": editing["from"]} if editing["from"] else {}), **{k: editing[k] for k in MASK_SHAPE0 if k in editing}}
        my_rolls = [[ref_items[n - 1][1], o, n] for n, o in sorted(rolling.items()) if n in my_audio]
        if my_rolls:   # [loader sound index, where it started ("take" or a piece's index), its number]
            out["roll"] = my_rolls
        if my_mix:
            out["mix"] = my_mix
        if my_pins:
            out["pins"] = [{k: g[k] for k in ("what", "where", "start", "frames", "tail") if g.get(k) is not None or k in ("what", "where")} for g in my_pins]
        if "frames" in p:
            out["frames"] = max(MIN_LEN, p["frames"])
        elif "seconds" in p:
            out["frames"] = nearest_length(max(MIN_LEN, round(p["seconds"] * FPS)))
        if "seed" in p:
            out["seed"] = p["seed"]
        elif p.get("take", 1) > 1:
            base = seed + p["si"] if p["kind"] == "shot" else seed + 50000 + p["si"]
            out["seed"] = base + (p["take"] - 1) * TAKE_STEP
        if "hold" in p:
            if p["kind"] == "bridge":
                out["hold"] = p["hold"]
            else:
                notes.append(f"{where}: \"overlap\" is a bridge setting (how many frames a ~ line shares with its two shots); "
                             "on a shot it does nothing")
        if "redraw" in p and (p["kind"] != "bridge" or "hold" not in p):
            notes.append(f"{where}: \"redraw\" goes with overlap on a bridge (overlap 22 redraw 17); here it does nothing")
        if "ends" in p:
            if p["kind"] == "bridge":
                out["ends"] = p["ends"]
            else:
                notes.append(f"{where}: \"overlap {p['ends']}\" is a bridge setting (which of its two shots a ~ line "
                             "overlaps); on a shot it does nothing")
        if "keystone" in p:
            if p["kind"] == "shot" and i > 0:
                out["keystone"] = p["keystone"]
                if p["keystone"] is not False and not 1 <= int(p["keystone"]) < shot_no[i]:
                    raise ValueError(f"{where}: keystone {int(p['keystone'])}: a shot can only open like a shot before it")
            else:
                notes.append(f"{where}: \"keystone\" is for a shot after the first (it gets an earlier shot's first frame); "
                             "here it does nothing")
        # its own settings: the LoRAs of the cards on it that are seen, then what its line says
        own = {}
        for c in mine_cards:
            if c.get("lora") and not c.get("offscreen"):
                own.setdefault("loras", {})[c["lora"][0]] = c["lora"][1]
        # LoRA cards: named on the piece's line, or going with a card that is seen on it (a variant of that card
        # counts, unless a LoRA card goes with the variant itself)
        seen = {c["name"] for c in mine_cards if not c.get("offscreen")}
        followed = {c["follows"] for c in cards.values() if c["kind"] == "lora" and c.get("follows")}
        for c in cards.values():
            if c["kind"] != "lora":
                continue
            f = c.get("follows")
            if c["name"] in cards_on or (f and (f in seen or any("." in n and n.split(".")[0] == f and n not in followed for n in seen))):
                extra = {k: v for k, v in c["sides"].items() if v != 1.0}
                if c.get("blocks"):
                    extra["blocks"] = c["blocks"]
                own.setdefault("loras", {})[c["file"]] = dict(strength=c["strength"], **extra) if extra else c["strength"]
        for k, v in (p.get("own") or {}).items():
            if k == "loras":   # a strength on the piece's line: the LoRA's sides and blocks stay
                L = own.setdefault("loras", {})
                for f, x in v.items():   # its own sides and blocks in place of the card's
                    if isinstance(x, dict):   # sides drop the card's blocks, blocks drop its sides; the rest stays
                        base = dict(L[f]) if isinstance(L.get(f), dict) else {}
                        if any(k in x for k in ("picture", "sound", "words")):
                            base.pop("blocks", None)
                        if "blocks" in x:
                            base = {k: w for k, w in base.items() if k not in ("picture", "sound", "words")}
                        L[f] = dict(base, **x)
                    else:
                        L[f] = dict(L[f], strength=x) if isinstance(L.get(f), dict) else x
            else:
                own[k] = v
        if own:
            out["own"] = own
        # done to the film's frames after rendering (rolling_timeline, post_film): the piece renders the same
        for k, said in (("trim", "trim"), ("speed", "speed"), ("reverse", "reverse"), ("freeze", "freeze"), ("fade", "fade"), ("dissolve", "dissolve")):
            if p.get(k) is not None:
                if p["kind"] == "shot":
                    out[k] = p[k]
                else:
                    notes.append(f"{where}: \"{said}\" is for a shot; on a bridge it does nothing")
        for k in ("volume", "mute", "draft"):
            if p.get(k) is not None:
                out[k] = p[k]
        tints = [look_tint(cards[n]) for n in cards_on if cards.get(n, {}).get("kind") == "look" and look_tint(cards[n])]
        if tints:
            out["colour"] = tints
        if p.get("loop"):
            if p["kind"] == "bridge" and i == len(raw) - 1:
                out["loop"] = True
            else:
                notes.append(f"{where}: \"loop\" goes on a last bridge (~), which then arrives back at the first shot; here it does nothing")
        if p.get("solo"):
            if solo is None:
                solo = i
            else:
                notes.append(f"{where}: a second \"solo\"; only the first one counts")
        if view:
            out["marked"], out["subjects"] = marked, info.get("subjects") or {}
        pieces.append(out)
    return {"pieces": pieces, "solo": solo, "notes": notes}

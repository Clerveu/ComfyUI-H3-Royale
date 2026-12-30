"""H3 Rolling Timeline: a long H3 video from an ordered list of pieces. The engine behind both the Timeline
node and the Royale node (rolling_royale.py calls run_timeline once per take).

A piece is a SHOT (rendered on its own from its references and its prompt) or a BRIDGE (a normal clip whose
two ends are held to the shots on each side: 5 frames of each, or 22, see `hold`). Shots come from the
references. Bridges come from two shots. Nothing is rendered from a bridge, so nothing is ever more than one
generation from a fresh render.

Every piece can have its own length, its own prompt (or a beat that goes into the shared prompt), its own
choice of the loaded media, its own seed, and pictures pinned to its frames. Anything a piece doesn't say
comes from the run's defaults.

In this file, in order: the timeline as data (parse_timeline; the storyboard box in storyboard.py writes one),
pins (plan_pins), the source video (read_source, set_source), the structure lock (read_lock, lock_control), frame labels, the piece cache and what a fingerprint holds, what each wired sound is for and whether the file gets sound,
run_timeline itself, and place_frame (a picture of a place drawn by H3).
"""
import contextlib
import json
import math
import os
import re
import time

import numpy as np
import torch

from . import rolling_refmods, royale_config, royale_loader
from .rolling_core import FPS, FrameSink, _mark, _stream_path, _T, align, read_volume, video_latent_t
from .storyboard import nearest_length, ref_sounds   # ref_sounds: the loader's sounds in its own numbering

PIN = 5       # frames a bridge shares with the shot on each side (one 1-frame latent + one 4-frame latent)
GRID_CONTEXT = 8   # audio latents of sound either side of a held stretch that are encoded with it (see on_grid)
MIN_LEN = 22  # shortest piece: 17 + 5


# ---------------------------------------------------------------- the timeline as data

def parse_timeline(timeline, prompt, beat, shot_frames, bridge_frames):
    """Timeline (dict, list of pieces, or JSON text of either) -> list of pieces with everything filled in:
    {"kind", "frames", "text", "media", "seed"}.

    {"defaults": {"shot_frames": 22, "bridge_frames": 124, "prompt": "...{beat}...", "beat": "...", "media": "all"},
     "pieces": [{"kind": "shot"}, {"kind": "bridge", "seconds": 4, "beat": "she walks to the couch"},
                {"kind": "shot", "prompt": "a whole prompt", "media": ["picture_1", "video"]}]}

    A shot straight after a shot is a hard cut; a bridge sits between two shots.
    Per piece, all optional: ends (a bridge only: "both", "start" or "end": which of its two shots it holds; the
    other side is a hard cut), pins (a shot only: pictures locked onto its frames, see plan_pins; a pin names a
    picture by its slot on the node, picture 3 = picture_3, where media and <Picture N> here count the pictures
    that are plugged in), pin (a bridge only: mask or keyframe), frames or seconds, beat (goes where {beat} is in the shared prompt) or prompt
    (a whole prompt of its own, may also use {beat}), media ("all" or a list of picture_N / video / audio),
    seed. The arguments are the run's defaults; a "defaults" block in the timeline overrides them.
    """
    if isinstance(timeline, str):
        try:
            timeline = json.loads(timeline)
        except ValueError as e:
            raise ValueError(f"the timeline isn't valid JSON: {e}")
    if isinstance(timeline, list):
        timeline = {"pieces": timeline}
    d = timeline.get("defaults") or {}
    prompt = d.get("prompt", prompt)
    beat = d.get("beat", beat)
    lens = {"shot": d.get("shot_frames", shot_frames), "bridge": d.get("bridge_frames", bridge_frames)}
    media = d.get("media", "all")
    raw = timeline.get("pieces") or []
    if not raw:
        raise ValueError("the timeline has no pieces")
    out, notes = [], []
    for i, p in enumerate(raw):
        kind = p.get("kind")
        if kind not in ("shot", "bridge"):
            raise ValueError(f"piece {i + 1}: kind must be \"shot\" or \"bridge\", got {kind!r}")
        if kind == "bridge" and (i == 0 or raw[i - 1].get("kind") == "bridge"):
            raise ValueError(f"piece {i + 1} is a bridge " + ("at the start" if i == 0 else "straight after a bridge")
                             + ": a bridge sits between two shots (two shots in a row are a hard cut)")
        if p.get("ends") not in (None, "both", "start", "end"):
            raise ValueError(f"piece {i + 1}: ends must be \"both\", \"start\" or \"end\", got {p.get('ends')!r}")
        if "frames" in p:
            asked = int(p["frames"])
        elif "seconds" in p:
            asked = round(float(p["seconds"]) * FPS)
        else:  # the run's own length: the nearest H3 can make, as a length typed on a storyboard line is
            asked = nearest_length(max(int(lens[kind]), MIN_LEN))
        frames = align(max(asked, MIN_LEN))
        if frames != asked and ("frames" in p or "seconds" in p):  # only a length the piece itself asked for
            notes.append(f"piece {i + 1} ({kind}): {asked} frames -> {frames} (lengths are 17k+5, at least {MIN_LEN})")
        text = p.get("prompt", prompt)
        b = p.get("beat", beat)
        if "{beat}" in text:
            if not (b or "").strip():
                raise ValueError(f"piece {i + 1}: the prompt has {{beat}} in it and this piece has no beat")
            text = text.replace("{beat}", b.strip())
        if p.get("pin") not in (None, "mask", "keyframe"):
            raise ValueError(f"piece {i + 1}: pin must be \"mask\" or \"keyframe\", got {p.get('pin')!r}")
        out.append({"kind": kind, "frames": frames, "text": text.strip(), "media": p.get("media", media),
                    "seed": p.get("seed"), "pin": p.get("pin"), "final": bool(p.get("final")),
                    "hold_set": p.get("hold") if kind == "bridge" else None, "pins": p.get("pins"),
                    "ends": (p.get("ends") or "both") if kind == "bridge" else None,
                    # None: as the run's switch says; False: none; a number: the shot whose first frame it starts on
                    "key_set": None if kind != "shot" or i == 0 or p.get("keystone") is None else int(p["keystone"]) or False,
                    # [{"audio": N, "from": "take" | "shot", "origin": the piece it started on, "at": from which frame of it,
                    # "db"}]: the media loader's sounds that are this piece's sound (see "copy" in the run)
                    "copy": [p["copy"]] if isinstance(p.get("copy"), dict) else p.get("copy") or None,
                    # H3 makes none of this piece's sound: silence is held where nothing is copied
                    "quiet": bool(p.get("quiet")),
                    # [[loader sound index, "take" or the index of the shot it started on, its number]]: the sounds
                    # this piece is handed a stretch of, not the whole (see "roll" in the run)
                    "roll": p.get("roll"),
                    # [[loader sound index, its number, "start" | "level" | "stop", dB, "take" or None]]: a sound laid
                    # under the finished take's own sound from this piece (see mix_under). A sixth: the frame of it it starts on
                    "mix": p.get("mix"),
                    # {"loras": {file: strength}, "steps", "sampler", "scheduler", "shift", "audio_shift", "eta", "s_noise",
                    # "pin_hold", "pin_hold_sound"}: what this
                    # piece renders with in place of the take's (see "a piece's own settings" in the run)
                    "own": read_own(p.get("own"), f"piece {i + 1}"),
                    # [[loader video index, the index of the shot it started on, its number]]: videos this piece is
                    # handed its own stretch of, not the whole (see "a loader video running along" in the run)
                    "vroll": p.get("vroll"),
                    # {"video", "origin", "n", "how", "strength"}: a loader video steering this piece by its stretch
                    "guide": p.get("guide"),
                    # {"video", "origin", "n", "track"}: this piece is an edit of its stretch of a loader video, what
                    # "track" names (followed by SAM3) made again and the rest put back
                    "pedit": p.get("edit"),
                    # {loader video index: short edge}: the videos this piece hands H3 at a size of their own
                    "vsize": {int(k): int(v) for k, v in (p.get("vsize") or {}).items()} or None,
                    # the last piece only: a bridge from the last shot back into shot 1, so the film loops
                    "loop": bool(p.get("loop")) and i == len(raw) - 1 and kind == "bridge",
                    # a shot only: [frames cut from its start, from its end] after rendering, in the film only
                    "trim": [int(x) for x in p["trim"]] if kind == "shot" and p.get("trim") and any(p["trim"]) else None,
                    # done to the film's frames once it is put together (post_film); the piece renders the same
                    "post": read_post(p, kind, i),
                    # with the upscale pass on: this piece at its first stage, scaled to the film's size
                    "draft": bool(p.get("draft")),
                    # [[name, "look" | "voice", strength]]: the RefMods of the cards on this piece, and the names
                    # cards use at all (those are handed to no other piece). See set_mods
                    "mods": p.get("refmods"), "mods_owned": p.get("mods_owned")})
    if out[-1]["kind"] == "bridge" and not out[-1]["loop"]:
        raise ValueError("the timeline ends on a bridge: a bridge needs a shot after it to arrive at")
    return number(out), notes


OWN_KEYS = ("loras", "steps", "sampler", "scheduler", "shift", "audio_shift", "eta", "s_noise", "pin_hold", "pin_hold_sound")


def read_own(own, where):
    """A piece's own settings, checked -> the same dict with only what was said, or None."""
    if not own:
        return None
    if not isinstance(own, dict) or set(own) - set(OWN_KEYS):
        raise ValueError(f"{where}: its own settings are " + ", ".join(OWN_KEYS) + f" (got {own!r})")
    o = {}
    if own.get("loras"):
        if not isinstance(own["loras"], dict):
            raise ValueError(f"{where}: its own LoRAs are {{file: strength}}")
        o["loras"] = {str(f): read_own_lora(v, f"{where}: LoRA {f}") for f, v in sorted(own["loras"].items())}
    if own.get("steps") is not None:
        o["steps"] = read_number(own["steps"], f"{where}: steps", 1, 200)
        if o["steps"] != int(o["steps"]):
            raise ValueError(f"{where}: steps is a whole number")
        o["steps"] = int(o["steps"])
    for k in ("sampler", "scheduler"):
        if own.get(k):
            o[k] = str(own[k])
    for k, lo, hi in (("shift", 0.01, 100), ("audio_shift", 0.01, 100), ("eta", 0, 10), ("s_noise", 0, 100), ("pin_hold", 0, 1), ("pin_hold_sound", 0, 1)):
        if own.get(k) is not None:
            o[k] = read_number(own[k], f"{where}: {k.replace('_', ' ')}", lo, hi)
    return o or None


def own_holds(holds, o):
    """The take's pin holds (read_holds) with a piece's own pin hold / pin hold sound in their place."""
    if not o or ("pin_hold" not in o and "pin_hold_sound" not in o):
        return holds
    h = dict(holds)
    for (what, key, base), k in zip(PIN_HOLDS, ("pin_hold", "pin_hold_sound")):
        if k in o:
            if o[k] == base:
                h.pop(key, None)
            else:
                h[key] = o[k]
    return h


LORA_SIDES = ("picture", "sound", "words")


def read_own_lora(v, where):
    """A piece's LoRA: a strength, or {"strength", "picture", "sound", "words", "blocks"} (each but the strength
    optional; a side number is how much of it reaches the picture, the sound and the text rows, 1 = left alone)."""
    if not isinstance(v, dict):
        return round(float(v), 4)
    if set(v) - {"strength", *LORA_SIDES, "blocks"}:
        raise ValueError(f"{where}: a LoRA has strength, picture, sound, words and blocks (got {v!r})")
    out = {"strength": round(float(v.get("strength", 1.0)), 4)}
    for k in LORA_SIDES:
        if v.get(k) is not None and float(v[k]) != 1.0:
            out[k] = round(float(v[k]), 4)
    if v.get("blocks"):
        out["blocks"] = str(v["blocks"]).strip()
    if out.get("blocks") and any(k in out for k in LORA_SIDES):
        raise ValueError(f"{where}: a LoRA can have blocks or a picture / sound / words number, not both")
    return out if len(out) > 1 else out["strength"]


def lora_strength(v):
    """A piece's LoRA as read_own_lora gives it -> its strength."""
    return v["strength"] if isinstance(v, dict) else v


def own_line(o):
    """A piece's own settings in a few words, for the plan."""
    parts = [f"{k.replace('_', ' ')} {o[k]:g}" if isinstance(o[k], float) else f"{k} {o[k]}" for k in OWN_KEYS[1:] if k in o]
    parts += [f"LoRA {os.path.splitext(os.path.basename(f))[0]} {lora_strength(v):g}"
              + ("" if not isinstance(v, dict) else " (" + ", ".join(f"{k} {v[k]:g}" if k != "blocks" else f"blocks {v[k]}" for k in v if k != "strength") + ")")
              for f, v in (o.get("loras") or {}).items()]
    return ", ".join(parts)


def number(pieces):
    """Names and places, settled on the pieces: "no" (shots count 1, 2, 3 ...; so do bridges), "name", "gi" (its
    index in the whole timeline, kept through a solo run) and "si", what its seed goes by: the shots before it
    (a bridge: before it, less one). So a bridge turned into a hard cut, or back, leaves every other piece on the
    seed it had, and a timeline that alternates has the seeds it always had."""
    shots = bridges = 0
    for i, p in enumerate(pieces):
        if p["kind"] == "shot":
            shots += 1
            p["no"], p["si"] = shots, shots - 1
        else:
            bridges += 1
            p["no"], p["si"] = bridges, shots - 1
        p["name"], p["gi"] = f"{p['kind']} {p['no']}", i
    return pieces


def bridge_at(pieces, i):
    """The bridge at index i, or None when i is outside the list or a shot sits there. Before shot 1: the bridge
    that loops back into it, if the timeline ends on one."""
    if i == -1 and pieces and pieces[-1].get("loop"):
        return pieces[-1]
    return pieces[i] if 0 <= i < len(pieces) and pieces[i]["kind"] == "bridge" else None


def after(pieces, i):
    """The index of the piece after piece i: the next one, or shot 1 after a bridge that loops."""
    return 0 if pieces[i].get("loop") else i + 1


def with_still(text, tag):
    """{still} is the tag of the frame taken from the first shot. Lines that mention it only exist once
    that frame exists: for the first shot itself (tag None) they are dropped."""
    if "{still}" not in text:
        return text
    if tag is None:
        return "\n".join(ln for ln in text.splitlines() if "{still}" not in ln)
    return text.replace("{still}", tag)


def pick_media(media, n_pics, has_video, has_audio, where):
    """A piece's media choice -> (indexes into the loaded pictures, use video, which wired sounds).
    has_audio: one answer per sound input, (ref_audio wired, ref_audio_2 wired). The sounds come back as their
    places in that list: "audio" (or audio_1) is 0, audio_2 is 1."""
    has_audio = [bool(x) for x in (has_audio if isinstance(has_audio, (list, tuple)) else [has_audio])]
    if media in (None, "all"):
        return list(range(n_pics)), has_video, [k for k, x in enumerate(has_audio) if x]
    if isinstance(media, str):
        media = [media]
    idx, vid, aud = [], False, set()
    for m in media:
        m = str(m).strip().lower()
        mm = re.fullmatch(r"picture[_ ]?(\d+)", m)
        if mm:
            n = int(mm.group(1))
            if not 1 <= n <= n_pics:
                raise ValueError(f"{where}: media asks for picture_{n} and {n_pics} picture(s) are loaded")
            idx.append(n - 1)
        elif m == "video":
            if not has_video:
                raise ValueError(f"{where}: media asks for the video and none is loaded")
            vid = True
        elif re.fullmatch(r"audio(?:[_ ]?([12]))?", m):
            k = int(re.fullmatch(r"audio(?:[_ ]?([12]))?", m).group(1) or 1) - 1
            if k >= len(has_audio) or not has_audio[k]:
                raise ValueError(f"{where}: media asks for " + ("the audio" if k == 0 else "audio_2") + " and none is loaded")
            aud.add(k)
        elif REF_NAME.fullmatch(m):   # a video or sound out of the media loader: pick_refs
            continue
        else:
            raise ValueError(f"{where}: media entry {m!r} isn't picture_N, video, audio, audio_2, clip_N, track_N or sound_N")
    return sorted(set(idx)), vid, sorted(aud)


# ---------------------------------------------------------------- videos and sounds out of the media loader
# Beside the pictures, the media loader hands over videos and sounds, any number of them. Each is given to H3
# whole, as its own Reference to Video node takes it: a video (ref_video_N), the soundtrack paired with it when
# the loader has that video on "paired" (ref_video_audio_N), a sound on its own (ref_audio_N). What H3 does with
# one is the prompt's business. H3 takes three videos and three sounds on their own at a time.
#   refs (the run's):   {"videos": [frames], "tracks": [sound or None, one per video], "sounds": [sound],
#                        "names": {"videos": [...], "sounds": [...]}}
#   shape:              the same without the media, for the plan: {"videos": n, "tracks": [bool], "sounds": n}
#   in a piece's media: clip_N (video N), track_N (video N's paired soundtrack; only with clip_N), sound_N
# The words name them as the loader numbers them, and those numbers come first: <Video 1> is the loader's first
# video, <Audio 1> its first paired soundtrack, then the sounds on their own. The reference video and the sounds
# wired into the node's own sockets are numbered after them, RefMods after those. all_sound_words and
# video_words rewrite each tag to what H3 calls that thing in the piece at hand.
REF_NAME = re.compile(r"(clip|track|sound)[_ ]?(\d+)")
REF_MAX = 3


def refs_shape(refs):
    if not refs:
        return {"videos": 0, "tracks": [], "sounds": 0, "skip": []}
    if isinstance(refs.get("videos"), int):
        return dict(refs, skip=list(refs.get("skip") or []))
    # skip: videos a lock uses as its control video; they are handed over only where a piece names them
    return {"videos": len(refs["videos"]), "tracks": [t is not None for t in refs["tracks"]], "sounds": len(refs["sounds"]),
            "skip": list(refs.get("skip") or [])}


def pick_refs(media, shape, where):
    """A piece's media choice -> (videos, soundtracks (the videos whose paired sound goes along), sounds), each
    a list of indexes into the loader's. Nothing said: all of them."""
    shape = refs_shape(shape)
    if media in (None, "all"):
        vids = [v for v in range(shape["videos"]) if v not in shape["skip"]]
        return (vids, [v for v in vids if shape["tracks"][v]], list(range(shape["sounds"])))
    got = {"clip": set(), "track": set(), "sound": set()}
    for m in [media] if isinstance(media, str) else media:
        mm = REF_NAME.fullmatch(str(m).strip().lower())
        if not mm:
            continue
        n = int(mm.group(2))
        if not 1 <= n <= shape["sounds" if mm.group(1) == "sound" else "videos"]:
            raise ValueError(f"{where}: media asks for {mm.group(1)}_{n} and the media loader has "
                             f"{shape['videos']} video(s) and {shape['sounds']} sound(s) on their own")
        got[mm.group(1)].add(n - 1)
    return (sorted(got["clip"]), sorted(v for v in got["track"] if v in got["clip"] and shape["tracks"][v]), sorted(got["sound"]))


def video_words(text, shape, vids, had_video, video):
    """A piece's words with the loader's video tags, and the reference video's after them, as H3 numbers the
    videos this piece is handed: the loader's first, then the reference video. A tag for one the piece isn't
    handed is left as typed. RefMod looks come after every video: look_words."""
    n_all = shape["videos"]
    if not n_all:
        return text

    def sub(m):
        n = int(m.group(1))
        if n <= n_all:
            return f"<Video {vids.index(n - 1) + 1}>" if n - 1 in vids else m.group(0)
        if n == n_all + 1 and had_video and video:
            return f"<Video {len(vids) + 1}>"
        return m.group(0)

    return re.sub(r"<Video (\d+)>", sub, text)


def all_sound_words(text, roles, has_video, auds, video, ended, where, voices=0, shape=None, mine=((), (), ())):
    """sound_words for a run that also has the loader's sounds. Typed, the loader's come first (ref_sounds), then
    the node's own as sound_order has them, then RefMod voices. H3 numbers what a piece is handed: the paired
    soundtracks in the order of their videos (the loader's, then the reference video's own), then the sounds on
    their own (the loader's, then the node's), then RefMod voices. A tag for a loader sound the piece isn't
    handed is left as typed."""
    shape = refs_shape(shape)
    items = ref_sounds(shape)
    if not items:
        return sound_words(text, roles, has_video, auds, video, ended, where, voices).replace(
            "<Audio copied>", f"<Audio {len(sound_order(roles, has_video, auds, video)) + voices + 1}>")
    _, tracks, snds = mine
    own = sound_order(roles, has_video, auds, video)
    src_in = any(roles[k] == "source" for k in own)

    def first(m):   # the loader's: settled here, and kept out of sound_words' sight. The node's: as it knows them
        n = int(m.group(1))
        if n > len(items):
            return f"<Audio {n - len(items)}>"
        kind, j = items[n - 1]
        if kind == "t" and j in tracks:
            return f"<Audio\x00{tracks.index(j) + 1}>"
        if kind == "s" and j in snds:
            return f"<Audio\x00{len(tracks) + src_in + snds.index(j) + 1}>"
        return f"<Audio\x00{n}>"

    text = sound_words(re.sub(r"<Audio (\d+)>", first, text), roles, has_video, auds, video, ended, where, voices)

    def second(m):  # the node's own, among everything the piece has: the video's soundtrack sits with the paired ones
        n = int(m.group(1))
        return f"<Audio {len(tracks) + 1}>" if src_in and n == 1 else f"<Audio {n + len(tracks) + len(snds)}>"

    text = re.sub(r"<Audio (\d+)>", second, text).replace("<Audio\x00", "<Audio ")
    # a copied sound H3 isn't also handed: the number after the ones it is (storyboard.COPIED)
    return text.replace("<Audio copied>", f"<Audio {len(tracks) + len(snds) + len(own) + voices + 1}>")


def renumber_pictures(text, idx, n_pics, where):
    """Prompts name pictures by their loaded number. H3 numbers them by position among the ones it is
    handed, so a piece that gets pictures 1 and 3 has to call the second one <Picture 2>."""
    if idx == list(range(n_pics)):
        return text
    pos = {old + 1: new + 1 for new, old in enumerate(idx)}

    def sub(m):
        n = int(m.group(1))
        if n > n_pics:
            return m.group(0)
        if n not in pos:
            raise ValueError(f"{where}: the prompt mentions <Picture {n}> and this piece's media leaves that picture out")
        return f"<Picture {pos[n]}>"

    return re.sub(r"<Picture (\d+)>", sub, text)


def read_bridge_method(value):
    """How a bridge holds its two shots: mask (their own frames, written in and locked) or keyframe (guides)."""
    v = " ".join(str(value if value is not None else "mask").lower().split())
    if v in ("", "mask", "keyframe"):
        return v or "mask"
    raise ValueError("bridge method is  mask  or  keyframe")


def set_keystone(pieces, keystone):
    """Which shots get a keystone, settled on the pieces (p["key"]), and the shot whose first frame it is (p["key_from"]):
    shot 1's on every shot after the first when the run's switch is on, unless the shot's own line says another
    (keystone 3) or none (keystone off). -> True when any shot gets one."""
    for p in pieces:
        own = p.get("key_set")
        p["key"] = p["kind"] == "shot" and p["no"] > 1 and bool(keystone if own is None else own)
        p["key_from"] = (own or 1) if p["key"] else None
        if p["key"] and not 1 <= p["key_from"] < p["no"]:
            raise ValueError(f"{p['name']}: keystone {p['key_from']}: a shot can only open like a shot before it")
    return any(p["key"] for p in pieces)


def run_pieces(pieces, solo):
    """The pieces a run renders: all of them, or with solo that one (a bridge with its two shots)."""
    if solo is None or pieces[solo].get("loop"):
        return pieces
    return pieces[solo - 1:solo + 2] if pieces[solo]["kind"] == "bridge" else pieces[solo:solo + 1]


def keystone_here(run):
    """A shot whose keystone comes from a shot this run doesn't render goes without. -> the names of those shots."""
    there, out = {p["no"] for p in run if p["kind"] == "shot"}, []
    for p in run:
        if p.get("key") and p["key_from"] not in there:
            p["key"], p["key_from"] = False, None
            out.append(p["name"])
    return out


def set_mods(pieces, mods, groups=None):
    """Which RefMods each piece is handed, settled on the pieces. mods: the run's bundle (rolling_refmods.rows),
    None with no stack wired or model kind = image. groups: the stack by name (rolling_refmods.groups). A RefMod
    that a card names goes to the pieces the storyboard says (p["mods"]), at the strength it says, and to no
    other; the rest of the bundle goes to every piece and comes first, so the words' numbers for those hold.
      p["mrows"]   the bundle this piece's encoder gets ([] = none), or None: Comfy's own Reference to Video
                   encodes it. A stack whose RefMods are all on cards leaves a piece with none of them exactly
                   the piece it was before the stack was wired, cache name included
      p["mkinds"]  for each of p["mods"]: (image | video | audio, how many rows it has), for its tag (mod_words)
      p["mfree"]   how many rows of each kind come before them
    One place, so the Royale's plan reads it exactly as a take does."""
    owned = {str(n).lower() for p in pieces for n in (p.get("mods_owned") or ())}
    by = {g["name"].lower(): g for g in groups or ()}
    free = [(m, x) for m, x in (mods or ()) if rolling_refmods.label(m).lower() not in owned]
    cards_only = bool(owned) and all(n in owned for n in by)
    for p in pieces:
        rows, kinds = [], []
        for name, ch, w in (p.get("mods") or ()) if mods is not None else ():
            g = by.get(str(name).lower())
            if g is None or g.get(ch) is None:
                raise ValueError(f"{p['name']}: the RefMod {name} " + ("isn't in the RefMod Stack wired into mods" if g is None else f"has no {ch}"))
            copies = rolling_refmods.expand(w)
            kinds.append((g[ch].kind, len(copies)))
            rows += [(g[ch], x) for x in copies]
        p["mrows"] = None if mods is None or (cards_only and not rows) else free + rows
        p["mkinds"] = kinds
        p["mfree"] = {k: sum(1 for m, _ in free if m.kind == k) for k in ("image", "video", "audio")}


def mod_words(text, p, n_pics):
    """A piece's words with its cards' RefMods called what H3 will call them here (storyboard.MOD_TAG -> <Picture
    n>, <Video n>, <Audio n>): each kind is numbered after the media of that kind the piece is handed (n_pics
    pictures, the still among them) and after the run's own RefMods; a RefMod handed over more than once is
    cited by its first."""
    if "<RefMod " not in text:
        return text
    at = dict(p.get("mfree") or {"image": 0, "video": 0, "audio": 0})
    at["image"] += n_pics
    at["video"] += int(bool(p["video"])) + len(p.get("refs", ((),))[0])
    at["audio"] += p.get("n_snd", 0)
    tags = []
    for kind, copies in p.get("mkinds") or ():
        tags.append(f"<{rolling_refmods._TAG[kind]} {at[kind] + 1}>")
        at[kind] += copies
    return re.sub(r"<RefMod (\d+)>", lambda m: tags[int(m.group(1))] if int(m.group(1)) < len(tags) else m.group(0), text)


def look_words(text, all_pics, my_pics, all_video, my_video, looks):
    """A piece's words with its RefMod look tags renumbered. H3 numbers the pictures (and the video) a piece is
    handed first and the RefMods after them, so the words name a look by its number when a piece has all the
    media, and a piece with fewer (or with the still as one more) has to call it by the number it gets there.
    looks: {"image": how many RefMod picture tags, "video": how many RefMod video tags}."""
    for word, kind, full, mine in (("Picture", "image", all_pics, my_pics), ("Video", "video", all_video, my_video)):
        n_mods = int((looks or {}).get(kind) or 0)
        if not n_mods or full == mine:
            continue

        def sub(m, word=word, full=full, mine=mine, n_mods=n_mods):
            n = int(m.group(1))
            return f"<{word} {n - full + mine}>" if full < n <= full + n_mods else m.group(0)

        text = re.sub(rf"<{word} (\d+)>", sub, text)
    return text


def sent_words(p, all_pics, all_video, looks, with_the_still):
    """The words one piece is sent and the number of pictures it is handed, after piece_media. One place: a take's
    render, its cache name and the Royale's plan all read the words here."""
    n = len(p["pics"])
    k = n + 1 if p["still"] and with_the_still else n
    text = look_words(p["text"], all_pics, k, int(bool(all_video)) + p.get("refs_all", 0),
                      int(bool(p["video"])) + len(p.get("refs", ((),))[0]), looks)
    return mod_words(with_still(text, f"<Picture {k}>" if k > n else None), p, k), k


def piece_media(p, where, n_pics, slot_at, had_video, wired, roles, cp, ended, image, voices, has_video, later, shape=None):
    """What one piece is handed, settled on the piece: p["pics"] (which of the loaded pictures), p["video"],
    p["auds"], whether it gets the still, and p["text"] with its picture and sound tags renumbered to what H3 will
    call them in this piece. where: the piece's name for a refusal. n_pics, slot_at: the loaded pictures and their
    slots. wired: is a sound wired, per input. cp: which sound is copied (None: none); ended: that sound has run
    out before this piece. voices: how many RefMod voices follow the sounds (after set_mods: the piece's own count).
    later: not the first piece."""
    if "mrows" in p:
        voices = sum(1 for m, _ in p["mrows"] or () if m.kind == "audio")
    p["pics"], p["video"], p["auds"] = pick_media(p["media"], n_pics, had_video, wired, where)
    shape = refs_shape(shape)
    p["refs"], p["refs_all"] = pick_refs(p["media"], shape, where), shape["videos"]   # shape: the loader's videos and sounds
    # a media list may name a sound whatever it is for; it is a reference only when its setting makes it one.
    # A copied sound that has run out before this piece: nothing to hold, nothing to refer to
    p["auds"] = [k for k in p["auds"] if roles[k] in ("reference", "copy") and not (k == cp and ended)]
    for g in p["fpins"]:
        if "aud" in g or "laud" in g or g.get("clip"):
            continue
        g["pic"] = slot_at.index(g["slot"])
        if not g["ref"] and not p["final"] and g["pic"] in p["pics"]:  # pinned, and not also a reference
            p["pics"].remove(g["pic"])
    if image:  # nothing is handed over as a reference, and set_kind has refused any tag
        p["pics"], p["video"], p["auds"], p["still"] = [], False, [], False
        p["refs"] = ([], [], [])
        p["n_snd"] = 0
        p["text"] = with_still(p["text"], None)
        return
    if not p["final"]:  # the storyboard box has already numbered its pieces' pictures
        p["text"] = renumber_pictures(p["text"], p["pics"], n_pics, where)
    p["text"] = all_sound_words(p["text"], roles, has_video, p["auds"], p["video"], ended, where, voices, shape, p["refs"])
    p["text"] = video_words(p["text"], shape, p["refs"][0], had_video, p["video"])
    p["n_snd"] = len(p["refs"][1]) + len(p["refs"][2]) + len(sound_order(roles, has_video, p["auds"], p["video"]))   # the sounds ahead of a RefMod's voice
    p["still"] = later and "{still}" in p["text"]
    n_vid, n_snd = len(p["refs"][0]) + bool(p["video"]), len(p["refs"][2]) + len(p["auds"])
    if n_vid > REF_MAX or n_snd > REF_MAX:
        raise ValueError(f"{where}: H3 takes {REF_MAX} videos and {REF_MAX} sounds on their own at a time, and this piece has "
                         f"{n_vid} video(s) and {n_snd} sound(s)"
                         + (" (the reference video and the sounds wired into the node count)" if p["video"] or p["auds"] else ""))
    if len(p["pics"]) + p["still"] > 9:
        raise ValueError(f"{where}: H3 takes 9 pictures and this piece has {len(p['pics'])} plus the still")


# ---------------------------------------------------------------- how much H3 works through
# One step of H3 takes as long as what is in front of it: the picture and sound being made, the words, and all it is
# handed, in tokens (H3's own count, Layout in comfy/ldm/minimax/model.py). A token is 32 x 32 px of one latent
# frame; a sound is 80 a second. A reference picture, video or RefMod look is in there twice: once for H3 and once for
# the text encoder, which passes on what it saw. The Royale turns these into seconds (rolling_royale.py, "time").
def _cells(w, h):
    return max(1, round(w / 32)) * max(1, round(h / 32))


def _sound_rows(snd, longest=None):
    if snd is None:
        return 0
    s = snd["waveform"].shape[-1] / max(1, snd["sample_rate"])
    return 2 * round((s if longest is None else min(s, longest)) * 40)


def _shown_rows(frames, cells):
    """A video as the text encoder is shown it: two frames a second, two to a block."""
    return math.ceil(math.ceil(frames / 12) / 2) * cells


def _mod_rows(m, stack_pictures):
    n, cells = int(m.latent_t), (int(m.latent_h) // 2) * (int(m.latent_w) // 2)
    if m.kind == "audio":
        return 2 * n
    if m.kind == "image":
        return 2 * cells
    if getattr(m, "source", "") == "stack":
        seen = n if stack_pictures == "all" else math.ceil(math.ceil(n / 4) / 2)
        return (n + seen) * cells
    return n * cells + _shown_rows(sum((1, 4, 4, 4, 4)[k % 5] for k in range(n)), cells)


def rows_ahead(p, w, h, ref_image_size, pics, refs, ref_video, sounds, stack_pictures="every 4th", pin_mode="mask"):
    """Piece p's tokens before it is encoded, worked out from the sizes of what it will be handed (after piece_media
    and set_mods): (what doesn't change with the size of the picture made, latent frames at that size). At
    W x H that is fixed + frames * _cells(W, H). pics: a (height, width) for each loaded picture."""
    n = int(p["render"] if p.get("render") else p["frames"])
    secs = n / FPS
    fixed, at_size = len(p["text"]) / 4.3 + 2 * round(secs * 40), video_latent_t(n)
    seen = [pics[j] for j in p["pics"]] + ([(h, w)] if p.get("still") else [])
    for ph, pw in seen:
        k = min(1.0, math.sqrt(w * h / (pw * ph)) if ref_image_size == "match" else 2048 / min(pw, ph))
        fixed += 2 * _cells(pw * k, ph * k)
    videos = [(refs["videos"][v], (p.get("vsize") or {}).get(v)) for v in p["refs"][0]] if refs else []
    for v, short in videos + ([(ref_video, None)] if p.get("video") and ref_video is not None else []):
        vh, vw = int(v.shape[1]), int(v.shape[2])
        k = min(1.0, (short or 768) / min(vw, vh), math.sqrt(768 * 1344 / (vw * vh)))
        f, cells = min(n, int(v.shape[0])), _cells(vw * k, vh * k)
        fixed += video_latent_t(max(5, f - (f - 5) % 17)) * cells + _shown_rows(f, cells)
    if refs:
        fixed += sum(_sound_rows(refs["tracks"][v], secs) for v in p["refs"][1]) + sum(_sound_rows(refs["sounds"][j]) for j in p["refs"][2])
    fixed += sum(_sound_rows(p["snd"] if p.get("snd") is not None else sounds[k]) for k in p.get("auds") or () if sounds[k] is not None)
    fixed += sum(_mod_rows(m, stack_pictures) for m, _ in p.get("mrows") or ())
    for g in p.get("fpins") or ():
        if "aud" in g or "laud" in g:
            fixed += _sound_rows(g.get("snd"))
        elif not g.get("start"):   # that one is in the latent itself
            at_size += video_latent_t(int(g["clip"][1])) if g.get("clip") else 1
    if p["kind"] == "bridge" and (p.get("pin") or pin_mode) != "mask":
        at_size += video_latent_t(PIN) * (bool(p.get("hin")) + bool(p.get("hout")))
    return round(fixed), at_size


def rows_now(cond, samples):
    """The same, counted: from the conditioning and the latent a stage is about to be sampled with."""
    v, a = samples.unbind()[:2]
    cells = math.ceil(v.shape[-2] / 2) * math.ceil(v.shape[-1] / 2)
    n, info = cond[0][0].shape[1] + v.shape[2] * cells + 2 * a.shape[-1], cond[0][1]
    for k in info.get("minimax_keyframes") or ():
        if k.get("latent") is not None:
            n += k["latent"].shape[2] * cells
        if k.get("audio_latent") is not None:
            n += 2 * k["audio_latent"].shape[-1]
    for r in info.get("minimax_refs") or ():
        if r["kind"] != "audio":
            n += int(r.get("latent_t", 1)) * math.ceil(r["latent_h"] / 2) * math.ceil(r["latent_w"] / 2)
        n += 2 * int(r.get("ref_audio_t") or 0)
    return int(n)


def set_holds(pieces, hold, pin_mode):
    """Every bridge gets its own "hold" and "drop": the run's (hold, drop) and pin_mode, unless the bridge says
    otherwise. A bridge held as keyframe guides holds 5 and re-makes nothing. And "hin" / "hout": the frames it
    shares with the shot before / after, which is its hold, or 0 on a side its "ends" leaves as a hard cut (a
    bridge that doesn't hold the shot before re-makes none of it). One place, so a plan made ahead of
    the render (the Royale's) reads them exactly as a take does.
    -> (hold, drop, pin_mode) for the run."""
    hold, drop = int(hold[0]), int(hold[1])
    if pin_mode != "mask":
        hold, drop = PIN, 0
    for p in pieces:
        if p["kind"] != "bridge":
            continue
        hs = p["hold_set"]
        h, d = (hold, drop) if hs is None else (int(hs[0]), int(hs[1]))
        ho = int(hs[2]) if hs is not None and len(hs) > 2 else h   # "hold 5 22": a different hold on the way out
        if (p["pin"] or pin_mode) != "mask":
            h, d, ho = PIN, 0, PIN
        if (h - 5) % 17 or h < 5 or d % 17 or d < 0 or (ho - 5) % 17 or ho < 5:
            raise ValueError(f"{p['name']}: overlap {h} / {ho} / redraw {d}: overlap is 5, 22, 39 ... and redraw is a multiple of 17")
        ends = p.get("ends") or "both"
        p["hold"], p["hold_out"] = h, ho
        p["hin"], p["hout"] = (0 if ends == "end" else h), (0 if ends == "start" else ho)
        p["drop"] = d if p["hin"] else 0
    return hold, drop, pin_mode


def fill_of(ref_video, source_video, source_mask, source, shot_seconds, bridge_seconds, hold, pin_mode):
    """What shots = 0 fills (storyboard.fill_shots): the reference video, or under an edit the source video,
    with the run's lengths and how much a bridge shares. None when there is no such video."""
    video = ref_video
    if video is None and source_video is not None:
        mode = str(source or "").split()[:1]
        if mode == ["edit"] or (not mode and source_mask is not None):
            video = source_video
    if video is None:
        return None
    h, d = (int(hold[0]), int(hold[1])) if pin_mode == "mask" else (PIN, 0)
    return {"frames": int(video.shape[0]), "shot": round(float(shot_seconds) * FPS),
            "bridge": round(float(bridge_seconds) * FPS), "hold": h, "drop": d}


def read_post(p, kind, i):
    """What the storyboard says is done to a piece's frames after rendering, besides its trim (post_film):
    {"speed", "reverse", "freeze": [first, last], "fade": [in, out], "dissolve", "volume", "mute", "colour": [look]}
    or None. A shot's own only, but volume, mute and colour, which a bridge has as well."""
    out = {}
    if kind == "shot":
        if p.get("speed") is not None and float(p["speed"]) != 1:
            out["speed"] = float(p["speed"])
        if p.get("reverse"):
            out["reverse"] = True
        for k in ("freeze", "fade"):
            if p.get(k) and any(p[k]):
                out[k] = [int(x) for x in p[k]]
        if p.get("dissolve"):
            out["dissolve"] = int(p["dissolve"])
    if p.get("volume") is not None and float(p["volume"]) != 0:
        out["volume"] = float(p["volume"])
    if p.get("mute"):
        out["mute"] = True
    if p.get("colour"):
        out["colour"] = [dict(c) for c in p["colour"]]
    return out or None


def has_post(pieces):
    return any(p.get("trim") or p.get("post") for p in pieces)


def block_spans(pieces, starts):
    """Each piece's block in the film as rendered, before anything is done to it: (its first frame, its length).
    A shot's block is its own frames less what the bridge after it redraws; a bridge's, the frames it draws itself
    between what it holds of its two shots. The blocks follow one another with no gap and no overlap."""
    out = []
    for i, p in enumerate(pieces):
        if p["kind"] == "shot":
            nb = bridge_at(pieces, i + 1)
            out.append((starts[i], p["frames"] - (nb["drop"] if nb else 0)))
        else:
            out.append((starts[i] + p["hin"], p["frames"] - p["hin"] - p["hout"]))
    return out


def post_frames(p, n):
    """The frames a block shows, as indices into its n rendered frames: its trim, reverse, speed and freeze."""
    a, b = p.get("trim") or (0, 0)
    q = p.get("post") or {}
    src = list(range(a, n - b))
    if q.get("reverse"):
        src.reverse()
    sp = q.get("speed", 1)
    if sp != 1:
        k = len(src)
        src = [src[min(k - 1, int(j * sp + 1e-6))] for j in range(max(1, _half(k / sp)))]
    f1, f2 = q.get("freeze") or (0, 0)   # a held frame over its first f1 and last f2 frames: the frame there, the length the same
    k = len(src); f1 = min(f1, k - 1); f2 = min(f2, k - 1 - f1)
    return [src[f1]] * f1 + src[f1:k - f2] + [src[k - 1 - f2]] * f2


def post_len(p, n):
    a, b = p.get("trim") or (0, 0)
    q = p.get("post") or {}
    k = n - a - b
    sp = q.get("speed", 1)
    return max(1, _half(k / sp)) if sp != 1 else k


def post_work(pieces, starts):
    """What post_film has to get through, for the time left: the frames shown, those times the colour adjustments on
    them (grade), those times the LUTs. None when nothing is done to the film."""
    if not has_post(pieces):
        return None
    shown = adjusted = lutted = 0
    for p, (_, n) in zip(pieces, block_spans(pieces, starts)):
        m = post_len(p, n) if p["kind"] == "shot" else n
        shown += m
        for t in (p.get("post") or {}).get("colour") or []:
            adjusted += m * sum((bool(t.get("warmth")), bool(t.get("brightness")), bool(t.get("contrast")), t.get("saturation", 100) != 100,
                                 (t.get("gamma") or 1) != 1, bool(t.get("bw"))))
            lutted += m * bool(t.get("lut") and float(t.get("lut_mix", 1)) > 0)
    return shown, adjusted, lutted


def _half(x):
    """x rounded half up, as the page's Math.round does (Python's round goes half to even)."""
    return int(math.floor(x + 0.5))


def check_post(pieces):
    """What is done to the film after rendering: where each thing can go and how long it can be. The storyboard page
    lets nothing else be set; a refusal here is a page bug."""
    if not has_post(pieces):
        return
    starts, _ = layout(pieces)
    spans = block_spans(pieces, starts)
    outs = [post_len(p, n) if p["kind"] == "shot" else n for p, (_, n) in zip(pieces, spans)]
    for i, p in enumerate(pieces):
        q, nm = p.get("post") or {}, p["name"]
        b_in, b_out = bridge_at(pieces, i - 1), bridge_at(pieces, i + 1)
        held = (b_in or {}).get("hout", 0) + (b_out or {}).get("hin", 0)
        if p["kind"] != "shot":
            continue
        if any(k in q for k in ("speed", "reverse", "freeze")) and held:
            raise ValueError(f"{nm}: speed, reverse and freeze are for a shot with a hard cut on both sides; a bridge overlaps its frames")
        if "speed" in q and not 0.25 <= q["speed"] <= 4:
            raise ValueError(f"{nm}: speed {q['speed']:g} is outside 0.25 to 4")
        fi, fo = q.get("fade") or (0, 0)
        if fi and b_in:
            raise ValueError(f"{nm}: a fade in goes at a hard cut or the film's start; a bridge comes before it")
        if fo and b_out:
            raise ValueError(f"{nm}: a fade out goes at a hard cut or the film's end; a bridge comes after it")
        d = q.get("dissolve", 0)
        nxt = pieces[i + 1] if i + 1 < len(pieces) and pieces[i + 1]["kind"] == "shot" else None
        d_next = (nxt.get("post") or {}).get("dissolve", 0) if nxt else 0
        if d and (i == 0 or pieces[i - 1]["kind"] != "shot"):
            raise ValueError(f"{nm}: a dissolve goes on a hard cut from the shot before")
        if (fi and d) or (fo and d_next):
            raise ValueError(f"{nm}: a cut with a dissolve has no fade")
        if fi + fo > outs[i]:
            raise ValueError(f"{nm}: its fades ({fi} and {fo} frames) are longer than the {outs[i]} frames it shows")
        if d + d_next + held > outs[i]:
            raise ValueError(f"{nm}: its dissolves ({d} and {d_next} frames) and its bridges' overlap ({held}) are more than the {outs[i]} frames it shows")


_LUTS = {}   # (path, mtime, size) -> the table as grid_sample takes it, for this run


def lut_table(name):
    """A look's LUT by its storyboard name -> its table [1, 3, n (blue), n (green), n (red)] as float32."""
    from .storyboard import lut_file, read_cube
    p = lut_file(name)
    st = os.stat(p)
    k = (p, st.st_mtime_ns, st.st_size)
    if k not in _LUTS:
        _, t = read_cube(p, name)
        _LUTS[k] = torch.from_numpy(t).permute(3, 0, 1, 2).unsqueeze(0).contiguous()
    return _LUTS[k]


def apply_lut(x, tab):
    """Frames [n, H, W, 3] (0..1) through a 3D LUT, trilinear: the colour (r, g, b) is looked up at r, g, b times
    (size - 1) between the table's entries. The page's shader does the same (royale_page/sb.js, GRADE)."""
    out = torch.empty_like(x)
    for i in range(x.shape[0]):   # a frame at a time, to keep the lookup's memory small
        grid = (x[i].float() * 2 - 1).reshape(1, 1, x.shape[1], x.shape[2], 3)   # x, y, z: red, green, blue
        y = torch.nn.functional.grid_sample(tab, grid, mode="bilinear", padding_mode="border", align_corners=True)
        out[i] = y[0, :, 0].permute(1, 2, 0).to(x.dtype)
    return out


def grade(x, tints):
    """A look's colour on frames [n, H, W, 3] (0..1), in place where it can be: the page's player does the same in
    its shader (royale_page/sb.js, GRADE). Warmth, brightness, contrast, saturation, gamma, then the LUT at its
    strength (mixed with the frame before it), then black and white."""
    luma = torch.tensor([0.2126, 0.7152, 0.0722], dtype=x.dtype, device=x.device)
    for t in tints:
        w = float(t.get("warmth", 0)) / 100
        if w:
            x[..., 0] *= 1 + 0.2 * w
            x[..., 2] *= 1 - 0.2 * w
        if t.get("brightness"):
            x += float(t["brightness"]) / 200
        if t.get("contrast"):
            x.sub_(0.5).mul_(1 + float(t["contrast"]) / 100).add_(0.5)
        sat = float(t.get("saturation", 100)) / 100
        if sat != 1:
            y = (x * luma).sum(-1, keepdim=True)
            x.sub_(y).mul_(sat).add_(y)
        x.clamp_(0, 1)
        g = float(t.get("gamma", 1) or 1)
        if g != 1:
            x.pow_(1 / g)
        mix = float(t.get("lut_mix", 1))
        if t.get("lut") and mix > 0:
            y = apply_lut(x, lut_table(t["lut"]).to(x.device))
            if mix >= 1:
                x[...] = y
            else:
                x.add_((y - x) * mix)
        if t.get("bw"):
            x[...] = (x * luma).sum(-1, keepdim=True)
    return x.clamp_(0, 1)


def graded(x, tints):
    """grade, on the graphics card. -> the frames, back in memory: 0..1, or as they came if that was 1-byte frames."""
    import comfy.model_management as mm
    dev = mm.get_torch_device()
    try:
        mm.free_memory(20 * x.numel(), dev)   # the block as floats, and what its sums need beside it
        if x.dtype == torch.uint8:
            return grade(x.to(dev).float() / 255, tints).mul_(255).round_().to(torch.uint8).cpu()
        return grade(x.to(dev, copy=True), tints).cpu()
    except mm.OOM_EXCEPTION:   # no room on the card: the same sums on the CPU, on the frames as they came
        mm.soft_empty_cache()
        if x.dtype == torch.uint8:
            return grade(x.float() / 255, tints).mul_(255).round_().to(torch.uint8)
        return grade(x, tints)


def stretch_sound(wf, sr, speed, n_out):
    """[C, S] played at speed, its pitch kept (ffmpeg's atempo), as n_out samples."""
    import shutil
    import subprocess
    exe, C = shutil.which("ffmpeg"), wf.shape[0]
    chain, s = [], float(speed)
    while s > 2.0:
        chain.append("atempo=2.0")
        s /= 2.0
    while s < 0.5:
        chain.append("atempo=0.5")
        s /= 0.5
    chain.append(f"atempo={s:.6f}")
    out = None
    if exe and wf.shape[-1]:
        r = subprocess.run([exe, "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", str(C), "-i", "-", "-filter:a", ",".join(chain),
                            "-f", "f32le", "-ar", str(sr), "-ac", str(C), "-"], input=wf.float().t().contiguous().numpy().tobytes(), capture_output=True)
        if r.returncode == 0 and r.stdout:
            out = torch.frombuffer(bytearray(r.stdout), dtype=torch.float32).reshape(-1, C).t()
    if out is None:
        out = torch.zeros((C, 0))
    return out[:, :n_out] if out.shape[1] >= n_out else torch.nn.functional.pad(out, (0, n_out - out.shape[1]))


def frames_from(pipe, n, H, W):
    """n frames of rgb24 off a pipe -> uint8 [as many as came, H, W, 3]. A megabyte at a time: on Windows each read of a
    pipe costs as much as the room it is given, so one read for a whole shot took 43 s where this takes two."""
    out = torch.empty(n * H * W * 3, dtype=torch.uint8)
    room, at = memoryview(out.numpy()), 0
    while at < len(room):
        k = pipe.readinto(room[at:at + 2**20])
        if not k:
            break
        at += k
    k = at // (H * W * 3)
    return out[:k * H * W * 3].reshape(k, H, W, 3)


class _RawReader:
    """The film as rendered, read back a block at a time in order: from the sink's buffer, or from the video file
    the sink has streamed so far."""

    def __init__(self, sink):
        self.sink, self.proc, self.pos, self.raw = sink, None, 0, None
        if sink.path is not None:
            import os
            import subprocess
            sink.flush(sink.F)
            sink.proc.stdin.close()
            if sink.proc.wait() != 0:
                raise RuntimeError("ffmpeg failed while writing " + sink.tmp)
            self.raw = sink.path[:-4] + ".raw.mp4"
            os.replace(sink.tmp, self.raw)
            self.proc = subprocess.Popen([sink.exe, "-v", "error", "-i", self.raw, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                                         stdout=subprocess.PIPE)

    def read(self, a, n):
        if self.proc is None:
            return self.sink.buf[a:a + n]
        while self.pos < a:   # blocks follow one another: nothing is skipped in practice
            frames_from(self.proc.stdout, 1, self.sink.H, self.sink.W)
            self.pos += 1
        out = frames_from(self.proc.stdout, n, self.sink.H, self.sink.W)
        got = out.shape[0]
        self.pos += got
        if got < n:   # the file came up short (the encoder's last frames): its last frame held
            last = out[-1:] if got else torch.zeros((1, self.sink.H, self.sink.W, 3), dtype=torch.uint8)
            out = torch.cat([out, last.expand(n - got, -1, -1, -1)])
        return out

    def close(self):
        if self.proc is not None:
            import os
            self.proc.stdout.close()
            self.proc.wait()
            try:
                os.remove(self.raw)
            except OSError:
                pass


def film_clips(film, pieces, starts):
    """film: {"project", "clips": [a file of the project's per piece, in order]}, the takes the storyboard page shows
    -> [(path, H, W)], each holding its piece's block (block_spans); None when they don't hold all of the film."""
    import os
    import re
    import shutil
    import subprocess
    import folder_paths
    try:
        project, files = str(film["project"]), [str(f) for f in film["clips"]]
    except (KeyError, TypeError):
        return None
    exe = shutil.which("ffprobe")
    if exe is None or len(files) != len(pieces) or not re.match(r"^[A-Za-z0-9_-]{1,64}$", project):
        return None
    out = []
    for f, (_, n) in zip(files, block_spans(pieces, starts)):
        path = os.path.join(folder_paths.get_user_directory(), "h3_royale_storyboard", project, f)
        if not re.match(r"^[A-Za-z0-9_-]{1,80}\.mp4$", f) or not os.path.isfile(path):
            return None
        r = subprocess.run([exe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_frames", "-of", "csv=p=0", path], capture_output=True, text=True)
        try:
            w, h, k = (int(x) for x in r.stdout.strip().split(",")[:3])
        except ValueError:
            return None
        if k != n:
            return None
        out.append((path, h, w))
    return out


class _ClipReader:
    """The film as rendered, a block at a time, from its takes' own files (film_clips): each at the film's size."""

    def __init__(self, clips, pieces, starts, H, W):
        self.at, self.H, self.W = {s: c for c, (s, _) in zip(clips, block_spans(pieces, starts))}, H, W

    def read(self, a, n):
        import shutil
        import subprocess
        path, h, w = self.at[a]
        p = subprocess.Popen([shutil.which("ffmpeg"), "-v", "error", "-i", path, "-an"] + ([] if (h, w) == (self.H, self.W) else ["-vf", f"scale={self.W}:{self.H}:flags=bilinear"])
                             + ["-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        try:
            out = frames_from(p.stdout, n, self.H, self.W)
        finally:
            p.stdout.close()
            p.wait()
        if out.shape[0] < n:
            raise RuntimeError(f"ffmpeg read {out.shape[0]} of the {n} frames of {path}")
        return out

    def close(self):
        pass


def post_film(sink, audio, sr, pieces, starts, stream_to, tag, reader=None):
    """The film as rendered -> the film as it is shown: each block's trim, reverse, speed and freeze, the colour of
    the looks on it, its fades and volume, and the dissolves between shots. Each block is worked out from its own
    frames and sound only, the way the storyboard page's player plays the blocks' kept clips, with the same
    formulas. -> (a sink holding the film, its sound [1, C, S], its length in frames)."""
    from .rolling_core import FrameSink, _stream_path
    spans = block_spans(pieces, starts)
    plan, F2 = shown_plan(pieces, starts)
    spf = sr / FPS
    H, W = sink.H, sink.W
    reader = reader or _RawReader(sink)
    new = FrameSink(F2, (H, W), sink.path if sink.path is not None else _stream_path({}, F2, H, W), proxy=sink.keep_proxy)
    C = audio.shape[1]
    snd = torch.zeros((1, C, round(F2 * spf)), dtype=torch.float32)
    env = torch.ones(snd.shape[-1])   # the fades to and from black, for a sound laid under the film afterwards
    try:
        for k, b in enumerate(plan):
            p, q = pieces[b["i"]], pieces[b["i"]].get("post") or {}
            raw = reader.read(b["s0"], b["n"])
            idx = post_frames(p, b["n"]) if p["kind"] == "shot" else list(range(b["n"]))
            fi, fo = q.get("fade") or (0, 0)
            tints, m = q.get("colour") or [], b["out"]
            for j0 in range(0, m, 16):
                js = list(range(j0, min(m, j0 + 16)))
                x = raw[[idx[j] for j in js]]
                mixed = fi or fo or any(j < b["d"] for j in js)
                if raw.dtype != torch.uint8:
                    x = x.float()
                elif mixed:   # something is blended with it here, so not rounded in between
                    x = x.float() / 255
                if tints:
                    x = graded(x, tints)
                g = torch.tensor([min(1.0, j / fi if fi and j < fi else 1.0, (m - 1 - j) / fo if fo and j >= m - fo else 1.0) for j in js])
                if (g < 1).any():
                    x *= g.view(-1, 1, 1, 1)
                wts = [(j + 1) / (b["d"] + 1) for j in js if j < b["d"]]
                if wts:
                    new.mix(b["at"] + j0, x[:len(wts)], torch.tensor(wts))
                if len(wts) < len(js):
                    new.mix(b["at"] + j0 + len(wts), x[len(wts):])
            del raw
            # its sound, from the block's own stretch
            a0, a1 = round(b["s0"] * spf), round((b["s0"] + b["n"]) * spf)
            wf = audio[0, :, a0:a1].float()
            o0, o1 = round(b["at"] * spf), round((b["at"] + m) * spf)
            L = o1 - o0
            if p["kind"] == "shot":
                ta, tb = p.get("trim") or (0, 0)
                wf = wf[:, round(ta * spf):max(round(ta * spf), wf.shape[1] - round(tb * spf))]
                if q.get("reverse"):
                    wf = torch.zeros_like(wf)
                if q.get("speed", 1) != 1:
                    core = max(1, _half((b["n"] - ta - tb) / q["speed"]))
                    wf = stretch_sound(wf, sr, q["speed"], round(core * spf))
                f1, f2 = q.get("freeze") or (0, 0)   # silent while a frame is held
                if f1 or f2:
                    wf = wf.clone()
                if f1:
                    wf[:, :round(f1 * spf)] = 0
                if f2:
                    wf[:, max(0, wf.shape[1] - round(f2 * spf)):] = 0
            wf = wf[:, :L] if wf.shape[1] >= L else torch.nn.functional.pad(wf, (0, L - wf.shape[1]))
            gain = 0.0 if q.get("mute") else 10 ** (q.get("volume", 0) / 20)
            if gain != 1:
                wf = wf * gain
            if fi:
                Fi = min(L, round(fi * spf))
                wf[:, :Fi] *= torch.arange(Fi, dtype=wf.dtype) / max(1, Fi)
                env[o0:o0 + Fi] *= torch.arange(Fi, dtype=env.dtype) / max(1, Fi)
            if fo:
                Fo = min(L, round(fo * spf))
                wf[:, L - Fo:] *= (Fo - 1 - torch.arange(Fo, dtype=wf.dtype)).clamp(min=0) / max(1, Fo)
                env[o1 - Fo:o1] *= (Fo - 1 - torch.arange(Fo, dtype=env.dtype)).clamp(min=0) / max(1, Fo)
            D = min(L, round(b["d"] * spf))
            if D:
                r = torch.arange(1, D + 1, dtype=wf.dtype) / (D + 1)
                snd[0, :, o0:o0 + D] = snd[0, :, o0:o0 + D] * (1 - r) + wf[:, :D] * r
            snd[0, :, o0 + D:o1] = wf[:, D:]
            nxt = plan[k + 1]["at"] if k + 1 < len(plan) else F2
            new.flush(nxt)
    finally:
        reader.close()
    shown = sum(1 for p in pieces if p.get("trim") or p.get("post"))
    print(f"{tag} put together as shown: {shown} block{'s' if shown != 1 else ''} edited, {F2} frames ({F2 / FPS:.2f}s) from {sum(n for _, n in spans)} rendered")
    return new, snd, F2, env


def shown_plan(pieces, starts):
    """Where each piece's block sits in the film as it is shown: [{i, s0, n: its block as rendered, out: its length
    as shown, at: its first frame as shown, d: the frames it dissolves in over}], and the film's length as shown.
    With nothing done to the film after rendering, at is s0 and out is n."""
    plan, at = [], 0
    for i, (p, (s0, n)) in enumerate(zip(pieces, block_spans(pieces, starts))):
        q = p.get("post") or {}
        out = post_len(p, n) if p["kind"] == "shot" else n
        d = q.get("dissolve", 0) if plan else 0
        at = at - d if plan else 0
        plan.append({"i": i, "s0": s0, "n": n, "out": out, "at": at, "d": d})
        at += out
    return plan, at


def check_lengths(pieces):
    """Every piece long enough for what its bridges hold of it, and every bridge for what it holds and re-makes
    with frames of its own between. A trimmed shot: no bridge holds it, and 5 frames or more are left.
    pieces: after set_holds."""
    for i, p in enumerate(pieces):
        if p.get("trim"):
            a, b = p["trim"]
            if a < 0 or b < 0 or p["frames"] - a - b < 5:
                raise ValueError(f"{p['name']}: trim {a} {b} leaves {p['frames'] - a - b} of its {p['frames']} frames; it keeps 5 or more")
            if (bridge_at(pieces, i - 1) or {}).get("hout") or (bridge_at(pieces, i + 1) or {}).get("hin"):
                raise ValueError(f"{p['name']} is trimmed and a bridge overlaps its frames: trim a shot with a hard cut on both sides")
        if p["kind"] == "bridge":
            need, why = p["hin"] + p["hout"] + p["drop"] + 5, f"overlaps {p['hin'] or p['hout']} frames at " + (
                "each end" if p["hin"] and p["hout"] else "one end") + (f" and re-makes {p['drop']}" if p["drop"] else "")
        else:
            before, nxt = bridge_at(pieces, i - 1), bridge_at(pieces, i + 1)
            h_in = before["hout"] if before else 0
            h_out, d_out = (nxt["hin"], nxt["drop"]) if nxt else (0, 0)
            need, why = h_in + h_out + d_out, "gives its bridges " + " + ".join(str(x) for x in (h_in, h_out, d_out) if x) + " frames"
        if p["frames"] < need:
            nm = p["name"]
            raise ValueError(f"{nm} is {p['frames']} frames ({p['frames'] / FPS:.1f}s) and {why}: it needs at least "
                             f"{align(need)} frames ({align(need) / FPS:.1f}s). Make it longer, or overlap less on that bridge.")


def pre_checks(pieces, runup, solo=None):
    """What a run refuses before rendering that the plan ahead of it (the Royale's, the storyboard page's) has to
    refuse as well, once holds, the keystone and the pins are settled: lengths, and a pin where the keystone goes.
    solo: the piece a solo run renders (a keystone stays only when that run has the shot it comes from)."""
    check_lengths(pieces)
    check_post(pieces)
    run = run_pieces(pieces, solo)
    there = {p["no"] for p in run if p["kind"] == "shot"}
    keystone_clash([p for p in run if p.get("key_from") in there], runup)


def keystone_clash(pieces, runup):
    """With no run-up, frame 0 of a shot that gets the keystone is the keystone's: a pin there is refused.
    pieces: after plan_pins and set_keystone. A piece's place in the whole timeline is its "gi" (a solo run) or
    its index."""
    if runup:
        return
    for p in pieces:
        seen = [x for x in p["fpins"] if "aud" not in x and "laud" not in x]  # a pinned sound takes no picture's frame
        if any(x.get("start") for x in seen):   # it has a head handle whatever the run says
            continue
        if p.get("key") and seen and seen[0]["frame"] == 0:
            raise ValueError(f"{p['name']}: {seen[0]['words']} is where the keystone goes when there is no "
                             "head handle; turn one of them off")


def plan_pins(pieces, run_pins, loaded, hold=(PIN, 0), sv=None, wired=(False, False), shape=None, vlens=None):
    """Pins: a picture locked onto one frame of a shot, or a clip out of the source video locked onto a run of
    its frames (H3's keyframe guide, Comfy's Add Guide node).

    pieces: from parse_timeline; a shot may carry its own "pins". run_pins: the run's own list, for a timeline
    that didn't come from the storyboard box (the box has already put the run's pins on its shots).
    loaded: the picture slot numbers (1, 2 ...) with a picture plugged in.
    hold: the run's (hold, drop) for bridges that don't set their own. A bridge with a drop draws the last
    `drop` frames of the shot before it itself, so a pin there would be rendered and never shown: refused.
    sv: the source video as read_source gives it (None: none is wired). wired: is a sound wired into ref_audio,
    into ref_audio_2. A pin can name one ("audio", "audio 2"): that sound, from its start, is pinned from the
    pin's frame on (Add Guide's audio). It has "slot" None and "aud": 0 or 1, and takes no picture's frame.

    Sets p["fpins"] on every piece: [{"slot", "frame", "ref", "words"}] in frame order, "frame" counted in the
    shot as shown (0 = its first frame). A clip has "slot" None and "clip": (its first frame in the source video,
    how many frames), cut down the way Add Guide would cut it (1 frame, or 17k+5). Raises ValueError, before
    anything renders, for a picture that isn't plugged in, a frame outside the shot, and two pins on one frame.
    Returns one plan line per pinned shot."""
    from . import storyboard
    n_shots = sum(p["kind"] == "shot" for p in pieces)
    extra = storyboard.pins_by_shot(run_pins, n_shots)
    lines, left_out, framed1 = [], [], None   # framed1: the picture shot 1 is framed like (pin ... start)
    for i, p in enumerate(pieces):
        p["fpins"] = []
        bridge = p["kind"] == "bridge"
        if bridge and not p.get("pins"):
            continue
        nm, ln, at = p["name"], p["frames"], {}
        nxt = None if bridge else bridge_at(pieces, i + 1)  # a hard cut after this shot: nothing re-makes its ending
        drop = (0 if nxt is None else int(nxt["drop"]) if "drop" in nxt else
                0 if nxt.get("ends") == "end" else int((nxt.get("hold_set") or hold)[1]))
        # a bridge draws its frames from hin (the shot before's held frames) to its length less hout (the shot after's)
        free = (p.get("hin", 0), ln - p.get("hout", 0)) if bridge else (0, ln)
        try:
            own = [x for x in storyboard.read_pins(p.get("pins")) if x["on"]]
        except ValueError as e:
            raise ValueError(f"{nm}: {e}")
        heard = {}
        for g in ([] if bridge else extra.get(p["si"], [])) + own:
            slot, w, n, clip = storyboard.pin_slot(g), g["where"], 1, None
            if g["what"].startswith("audio"):  # a sound, from this frame on
                n_snd = int(g["what"].split()[-1]) if g["what"] != "audio" else 1
                loader = len(ref_sounds(refs_shape(shape)))   # with sounds in the media loader, the number is the loader's
                if loader:
                    if n_snd > loader:
                        raise ValueError(f"{nm}: {storyboard.pin_words(g)}: the media loader has {loader} sound(s)")
                    k, name = None, f"audio {n_snd}"
                else:   # the node's own two sounds: a picked video's, or wired by a job from before 12-12
                    k = n_snd - 1
                    name = ("the reference video's sound", "the source video's sound")[k] if k < 2 else ""
                    if k > 1 or not wired[k]:
                        raise ValueError(f"{nm}: {storyboard.pin_words(g)}: there is no such sound. Put it in the media "
                                         "loader; audio 1 is the loader's first sound")
                f = 0 if w in ("first", "start") else ln - 1 if w == "last" else w if w >= 0 else ln + w
                if not 0 <= f < ln:
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: the shot is {ln} frames, 0 to {ln - 1}")
                if f in heard:
                    raise ValueError(f"{nm}: {heard[f]} and {name} are both pinned from frame {f}; one sound starts at a frame")
                heard[f] = name
                p["fpins"].append(dict({"slot": None, "frame": f, "ref": True,
                                        "words": f"{name} from " + ("the first frame" if f == 0 else f"frame {f}") + " on"},
                                       **({"laud": n_snd} if k is None else {"aud": k})))
                continue
            if g["what"].startswith("video"):   # a clip out of one of the media loader's videos (vlens: their frames)
                j = int(g["what"].split()[-1]) - 1
                if vlens is not None and not 0 <= j < len(vlens):
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: the media loader has {len(vlens)} video(s)")
                vn = vlens[j] if vlens is not None else (g.get("tail") or g.get("frames") or 1) + (g.get("start") or 0)
                n = g["tail"] if g.get("tail") else (g.get("frames") or vn - (g.get("start") or 0))
                s0 = vn - n if g.get("tail") else (g.get("start") or 0)
                if s0 < 0 or s0 + n > vn:
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: video {j + 1} is {vn} frames")
                n = 1 if n < 5 else (n - 5) // 17 * 17 + 5
                clip, who = (s0, n), ("frame" if n == 1 else "frames") + f" {s0}" + ("" if n == 1 else f"-{s0 + n - 1}") + f" of video {j + 1}"
            elif slot is None:  # a clip out of the source video
                if sv is None:
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: there is no source video: pick one on the node as the source video file")
                if not sv["on"]:
                    left_out.append(f"{nm}: source = off, so its pin of {storyboard.pin_words(g)} is left out")
                    continue
                s0 = g.get("start", 0)
                n = sv["n"] - s0 if g.get("frames") is None else g["frames"]
                if s0 >= sv["n"] or s0 + n > sv["n"]:
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: the source video is {sv['n']} frames, 0 to {sv['n'] - 1}")
                n = 1 if n < 5 else (n - 5) // 17 * 17 + 5  # as Add Guide takes a clip: one frame, or 17k+5
                clip, who = (s0, n), ("frame" if n == 1 else "frames") + f" {s0}" + ("" if n == 1 else f"-{s0 + n - 1}") + " of the source video"
            else:
                who = f"picture {slot}"
                if slot not in loaded:
                    raise ValueError(f"{nm}: {storyboard.pin_words(g)}: there is no picture {slot} in the media loader")
            # a bridge's frames are counted from the first one it draws itself (its held frames are its shots' own)
            base, span = free[0], free[1] - free[0]
            f = 0 if w in ("first", "start") else span - n if w == "last" else w if w >= 0 else span + w
            if not 0 <= f < span or f + n > span:
                raise ValueError(f"{nm}: {storyboard.pin_words(g)}: " + (f"the bridge draws {span} frames of its own, 0 to {span - 1}" if bridge else
                                 f"the shot is {ln} frames, 0 to {ln - 1}") + (f", and the clip is {n}" if n > 1 else ""))
            if f + n > ln - drop:
                raise ValueError(f"{nm}: {storyboard.pin_words(g)}: the bridge after this shot draws its last {drop} "
                                 f"frames itself{' (overlap 22 redraw 17)' if (nxt.get('hold'), drop) == (22, 17) else ''}, so a pin there would never be "
                                 f"seen. Pin frame {ln - drop - n} or earlier, or use overlap 5 on that bridge")
            for k in range(f, f + n):
                if k in at:
                    raise ValueError(f"{nm}: {at[k]} and {who} are both pinned at frame {k}"
                                     + (" (its first frame)" if k == 0 else " (its last frame)" if k == span - 1 else "")
                                     + "; a frame holds one picture")
            at.update({k: who for k in range(f, f + n)})
            where = ("the first frame" if f == 0 else f"the last frame ({f})" if f == span - 1 else f"frame {f}") if n == 1 else (
                f"frames {f}-{f + n - 1}" + (" (from its first frame)" if f == 0 else " (to its last frame)" if f + n == span else ""))
            p["fpins"].append({"slot": slot, "frame": base + f, "ref": g["ref"], "words": f"{who} at {where}"})
            if w == "start" and slot is not None and not bridge:   # locked onto the first frame it renders, out of sight; or the keystone is, and the picture is only how it is framed (opened)
                framed1 = slot if i == 0 else framed1
                p["key"] = bool(p.get("key")) and storyboard.keystone_wins(p.get("key_set"), True, slot, framed1)
                p["fpins"][-1].update(start=True, words=f"framed like {who}, starting on shot {p['key_from']}'s first frame, not shown" if p["key"] else
                                      f"{who} locked at its start, not shown")
            if clip:
                p["fpins"][-1]["clip"] = clip
                if g["what"].startswith("video"):
                    p["fpins"][-1]["vid"] = int(g["what"].split()[-1]) - 1
        p["fpins"].sort(key=lambda g: g["frame"])
        if not p.get("final") and any(not g["ref"] for g in p["fpins"]):
            # a pinned picture that isn't also a reference, and words that still name it: the same refusal the
            # render would give, here, before anything renders (the storyboard box checks its own pieces)
            pics, _, _ = pick_media(p["media"], len(loaded), True, (True, True), nm)
            gone = {loaded.index(g["slot"]) for g in p["fpins"] if not g["ref"]}
            renumber_pictures(p["text"], [j for j in pics if j not in gone], len(loaded), nm)
        if p["fpins"]:
            lines.append(f"{nm} pins: " + ", ".join(g["words"] for g in p["fpins"]))
    return lines + left_out


# ---------------------------------------------------------------- the model kind
# H3 checkpoints come in two families that take their inputs through different Comfy nodes. `model kind` says
# which node builds every piece's conditioning:
#   reference   Reference to Video (ref2va checkpoints): the prompt points at pictures, a video and sounds by
#               tag. Pins go on through Add Guide. This is what nothing said means.
#   image       Image to Video (fl2va checkpoints): a prompt, and optionally a first and a last frame. A picture
#               pinned on the very first or the very last frame a piece renders goes in through that node's own
#               first_frame / last_frame (the first is stretched to the size, the last cropped to fit, and the
#               text encoder is shown both). Every other pin (another frame, a clip of the source video, a
#               sound) goes on through Add Guide as it does for reference. There are no references: wired
#               pictures that aren't pinned, the reference video, a sound that is a reference or that video's
#               own, RefMods and {still} are left out, with a line in the plan. A <Picture n>, <Video n> or
#               <Audio n> in a piece's words is refused. A copied sound, the source video (pins, continue,
#               edit), bridges, the keystone and the upscale pass work as they do for reference.
# The two families' checkpoints have the same weights by name and shape, so the kind can't be read off the model.

MODEL_KINDS = ("reference", "image")


def read_kind(value):
    v = "reference" if value in (None, "") else " ".join(str(value).lower().split())
    v = {"ref2va": "reference", "fl2va": "image"}.get(v, v)
    if v not in MODEL_KINDS:
        raise ValueError(f"model kind is reference (ref2va checkpoints) or image (fl2va checkpoints), not \"{value}\"")
    return v


def kind_roles(kind, roles):
    """What each sound is for once the model kind is counted: image has no references, so only a copied sound
    and the source video's own are left."""
    return list(roles) if kind != "image" else [r if r in ("copy", "clip") else None for r in roles]


SHAPE_SLACK = 0.04   # a picture this near the film's shape is that shape: a film's sides are whole multiples of 32


def head_handle(p, first, runup):
    """The frames a piece renders ahead of the ones that are shown: none on a bridge, `runup` on every shot after the
    first. A shot locked onto a place's picture (pin ... start) always has them, the first one too: whoever is in the shot
    isn't in the picture, and H3 takes about half a second to draw them into it."""
    if p["kind"] != "shot":
        return 0
    if any(g.get("start") for g in p.get("fpins") or ()):
        return max(17, runup)
    return 0 if first else runup


def set_kind(pieces, kind, runup, loaded=(), has_video=False, roles=(None, None), has_mods=False):
    """model kind = image, settled on the pieces (after plan_pins): marks each picture pin that sits on the
    very first or very last frame its shot renders with "i2v": "first" | "last" (a later shot renders `runup`
    frames before the ones that are shown, so its first shown frame is not the render's first), refuses a
    reference tag in any piece's words, and returns the plan's lines: how those pins go in and what is left out.
    One place, so the Royale's plan reads it exactly as a take does. reference: nothing to do, no lines."""
    if kind != "image":
        return []
    lines, pinned = [], set()
    for i, p in enumerate(pieces):
        nm = p["name"]
        m = re.search(r"<(?:Picture|Video|Audio|RefMod) \d+>|<Audio copied>", p["text"])
        if m and "copied" in m.group(0):   # the sound is held all the same; H3 has no name for it here
            raise ValueError(f"{nm}: its words name the sound copied into it, and model kind = image hands H3 no references "
                             "(Image to Video takes a prompt, a first frame and a last frame). Take the sound out of "
                             "the words (it is copied all the same), or use model kind = reference")
        if m:
            raise ValueError(f"{nm}: its words say {'a RefMod of a card on it' if 'RefMod' in m.group(0) else m.group(0)}, and model kind = image hands H3 no references "
                             "(Image to Video takes a prompt, a first frame and a last frame). Take the tag out, "
                             "pin the picture to the first or last frame, or use model kind = reference")
        lead = head_handle(p, p["no"] == 1, runup)
        ways = []
        for g in p.get("fpins") or []:
            if g["slot"] is None:
                continue
            pinned.add(g["slot"])
            if g.get("start"):   # written into the latent, as the keystone is
                continue
            f = lead + g["frame"]
            if f == 0 and "first" not in [g2.get("i2v") for g2 in p["fpins"]]:
                g["i2v"] = "first"
                ways.append(f"picture {g['slot']} is Image to Video's first frame (stretched to the size)")
            elif f == p["frames"] + lead - 1:
                g["i2v"] = "last"
                ways.append(f"picture {g['slot']} is Image to Video's last frame (cropped to fit)")
        if ways:
            lines.append(f"{nm}: " + ", ".join(ways))
    out = [f"picture_{n}" for n in loaded if n not in pinned]
    if has_video:
        out.append("the reference video")
    out += [("the node's first sound", "the node's second sound")[k] + (" as a voice" if r == "reference" else " as the reference video's sound")
            for k, r in enumerate(roles) if r in ("reference", "source")]
    if has_mods:
        out.append("the RefMods")
    if any("{still}" in p["text"] for p in pieces):
        out.append("{still}")
    lines.insert(0, "model kind = image: every piece is built by Image to Video, which takes no references"
                 + (". Left out: " + ", ".join(out) if out else ""))
    return lines


# ---------------------------------------------------------------- the dials
# Settings that turn something H3 or Comfy already has. Each is None while nothing was said, and a value equal to
# the one it would have had anyway counts as nothing said, so it changes no piece and no cache name.
#   eta, s noise        the sampler's own two numbers. On er_sde they go through Comfy's ER-SDE sampler node (eta 0
#                       makes it a plain ODE and switches its noise off). On another sampler they are handed to
#                       it by name; a sampler that has no such number is refused.
#   pin hold            how clean H3 is shown the pictures it is handed: 0.999 is H3's own. Below it, that
#                       fraction of the picture and the rest noise. H3 keeps ONE number for every picture that
#                       rides in the conditioning, so it covers pins (Add Guide's and Image to Video's), a bridge
#                       held as keyframe guides, and reference pictures and videos alike. It does not touch what
#                       is held by a mask: a bridge's shared frames, the keystone, an edit.
#   pin hold sound      the same for sounds in the conditioning: a pinned sound, reference sounds. 1.0 is H3's own.
#                       A copied sound is held by a mask and isn't touched.
#   upscaler            what the upscale pass runs. 3d: the pack's 3D latent upscaler, then the polish steps on
#                       the whole piece (as always). 2d: its 2D upscaler and that upscaler's own model file, then
#                       the same polish. tiled: the 3D
#                       upscaler, then the pack's Split Upscale does the polish steps in tiles (512 px, in
#                       stretches of 73 frames) for sizes the card can't polish whole. That sampler makes its own
#                       masks, so tiled is for a single shot that isn't an edit; it also keeps the first stage's
#                       sound as it is.

PIN_HOLDS = (("pin hold", "minimax_visual_cond_noise_aug", 0.999), ("pin hold sound", "minimax_audio_cond_noise_aug", 1.0))
UPSCALERS = ("3d", "2d", "tiled")


def read_number(value, what, lo, hi):
    """None when nothing was said; else the number, checked."""
    if value in (None, ""):
        return None
    try:
        v = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{what} is a number from {lo:g} to {hi:g}, not \"{value}\"")
    if not lo <= v <= hi:
        raise ValueError(f"{what} is from {lo:g} to {hi:g}, not {v:g}")
    return round(v, 6)


def read_holds(pin_hold=None, pin_hold_sound=None):
    """-> {conditioning key: value} for whichever was said and isn't H3's own number."""
    out = {}
    for (what, key, own), value in zip(PIN_HOLDS, (pin_hold, pin_hold_sound)):
        v = read_number(value, what, 0, 1)
        if v is not None and v != own:
            out[key] = v
    return out


def hold_lines(holds):
    out = []
    for what, key, own in PIN_HOLDS:
        if key in holds:
            out.append(f"{what} {holds[key]:g} (H3's own is {own:g}): every " + (
                "pinned and reference picture" if what == "pin hold" else "pinned and reference sound")
                + " is shown to H3 that clean; H3 has one number for pins and references alike")
    return out


def read_upscaler(value):
    v = "3d" if value in (None, "") else str(value).strip().lower()
    if v not in UPSCALERS:
        raise ValueError(f"upscaler is one of {' | '.join(UPSCALERS)}, not \"{value}\"")
    return v


def pick_upscaler(kind, file=None):
    """-> (the pack's upscaler node, the model file) for upscaler = 3d | 2d | tiled. The file has to be of the
    node's own build: a 3D file through the 2D node (or the other way round) loads without a word and gives noise
    (seen 12-04, in Comfy's own graph too). So it goes by the file's name: 2d needs one that says 2d, 3d and tiled
    one that says 3d or, failing that, one that doesn't say 2d."""
    import sys

    import nodes
    two = kind == "2d"
    node = nodes.NODE_CLASS_MAPPINGS.get("MinimaxH3LatentUpscalerNode2D" if two else "MinimaxH3LatentUpscaler3D")
    if node is None:
        raise ValueError("the upscale pass needs the Minimax H3 Latent Upscaler node pack")
    names = [m for m in sys.modules[node.__module__].scan_models() if not m.startswith("(")]
    if file not in (None, "", "auto"):  # the file picked on the node
        if file not in names:
            raise ValueError(f"upscale model {file} isn't in models/latent_upscale_models"
                             + (f" (there: {', '.join(names)})" if names else " (the folder is empty)"))
        return node, file
    if two:
        got = next((m for m in names if "2d" in m.lower()), None)
    else:
        got = next((m for m in names if "3d" in m.lower()), None) or next((m for m in names if "2d" not in m.lower()), None)
    if two and not hasattr(node, "execute"):
        raise ValueError("upscaler = 2d: this copy of the Minimax H3 Latent Upscaler pack has its first 2D node, which can't "
                         "load the pack's own 2D model. Update the pack (its 2D node was rewritten in November 2026)")
    if got is None:
        raise ValueError(f"upscaler = {kind} needs a {'2D' if two else '3D'} latent upscaler model in models/latent_upscale_models "
                         f"(a file with {'2d' if two else '3d'} in its name; the pack's own is minimax_h3_latent_upscaler_"
                         f"{'2d' if two else '3d'}_conv_v1_fp16.safetensors). "
                         + (f"There: {', '.join(names)}. " if names else "The folder is empty. ")
                         + "A file of the other build loads and gives noise, so it isn't used")
    return node, got


def check_tiled(upscaler, n_pieces, edit):
    """upscaler = tiled, checked before anything renders."""
    if upscaler != "tiled":
        return
    if n_pieces > 1:
        raise ValueError("upscaler = tiled is for a single shot: the tiled sampler makes its own masks, so a bridge "
                         "would lose the frames it shares with its two shots. Use 3d or 2d on a storyboard, or solo one shot")
    if edit:
        raise ValueError("upscaler = tiled can't be used on an edit: the tiled sampler makes its own masks, and the "
                         "edit's mask would be lost. Use 3d or 2d")


def sampler_own_dials(name):
    """-> {"eta": its own number, "s_noise": ...}: the two numbers a sampler has, with its own values."""
    import inspect

    import comfy.k_diffusion.sampling as kd
    if name == "er_sde":  # eta is the ER-SDE node's; the sampler itself only has s_noise
        return {"eta": 1.0, "s_noise": 1.0}
    fn = getattr(kd, f"sample_{name}", None)
    if fn is None:
        return {}
    ps = inspect.signature(fn).parameters
    return {k: float(ps[k].default) for k in ("eta", "s_noise") if k in ps and isinstance(ps[k].default, (int, float))}


def sampler_dials(sampler_name, eta=None, s_noise=None):
    """-> {"eta": x, "s_noise": y}: only what was said and isn't the sampler's own number. Raises, in plain
    words, for a sampler that has no such setting."""
    said = {k: v for k, v in (("eta", read_number(eta, "eta", 0, 10)), ("s_noise", read_number(s_noise, "s noise", 0, 100)))
            if v is not None}
    if not said:
        return {}
    import comfy.samplers
    own_of = sampler_own_dials
    own = own_of(sampler_name)
    for k in said:
        if k not in own:
            have = [n for n in comfy.samplers.KSampler.SAMPLERS if k in own_of(n)]
            raise ValueError(f"the sampler {sampler_name} has no {k.replace('_', ' ')}. Samplers that do: {', '.join(have)}")
    return {k: v for k, v in said.items() if v != round(own[k], 6)}


def dialed_sampler(sampler_name, dials):
    """The sampler with its dials set (sampler_dials). On er_sde: Comfy's own ER-SDE node, as wired on a canvas."""
    import comfy.samplers
    if not dials:
        return comfy.samplers.sampler_object(sampler_name)
    if sampler_name == "er_sde":
        from comfy_extras.nodes_custom_sampler import SamplerER_SDE
        return SamplerER_SDE.execute("ER-SDE", 3, float(dials.get("eta", 1.0)), float(dials.get("s_noise", 1.0))).args[0]
    return comfy.samplers.ksampler(sampler_name, dict(dials))


# ---------------------------------------------------------------- the source video
# A video the take is built on, wired into source_video (the reference video, ref_video, is something else: a
# video the prompt points at as <Video 1>). `source` says what it is for:
#   off             not used. Pins that name it are left out, and so is a sound that belongs to it.
#   pins            used only where a pin names it: {"what": "source", "start": 10, "frames": 22, "where": 48}
#                   locks frames 10-31 of it onto frames 48-69 of a shot, as a clip (Comfy's Add Guide).
#   continue [N]    the take carries on from it: its last N frames (22 if not said; 5, 22, 39 ... 17k+5) are
#                   pinned from shot 1's first frame. Any other pins that name it still apply.
#   edit            video to video. Every piece starts from its own stretch of the source video (the source runs
#                   along the timeline from the first frame, as a copied sound does) and source_mask says what
#                   is made again: white is regenerated, the rest is held. The Fantastic pack's own builder makes
#                   the latent and the mask. The take's size is the source video's shape at the node's pixel
#                   count. After decoding, everything outside the mask is put back from the source's own frames
#                   ("paste", on unless "no paste"). Words after edit: grow 16 (widen the mask, source pixels),
#                   feather 0 (a soft edge), invert (regenerate everything but the masked thing), no paste.
#   nothing said    edit when a mask is wired; else pins when a pin names it; else continue.
# The source video's own sound is a sound wired into ref_audio or ref_audio_2 with its setting on source: with a
# source video wired, source means that video's soundtrack (with only a reference video wired it is that one's,
# as before). It goes where the source video goes: pinned with every clip of it (Add Guide's audio, from the
# clip's first frame on), and under an edit it is held the way a copied sound is, without being a reference.

SOURCE_MODES = ("off", "pins", "continue", "edit")
SAM3 = "sam3.1_multiplex_fp16.safetensors"   # what follows someone through a video (rolling_core._track_windows)


def read_source(value, video=None, mask=None):
    """The source setting as typed (or as JSON: {"mode": "edit", "grow": 24}) -> {"mode", "tail", "grow",
    "feather", "invert", "paste", "n", "on", "said"}. mode is None while nothing was said (set_source settles
    it). n: frames in the wired source video. None when no source video is wired and nothing asks for one."""
    d, words = {}, "" if value is None else value
    if isinstance(words, str) and words.strip()[:1] == "{":
        try:
            words = json.loads(words)
        except ValueError as e:
            raise ValueError(f"source isn't valid JSON: {e}")
    if isinstance(words, dict):
        d = {k: v for k, v in words.items() if k != "mode"}
        if set(d) - {"tail", "grow", "feather", "invert", "paste"}:
            raise ValueError(f"source: {sorted(set(d) - {'tail', 'grow', 'feather', 'invert', 'paste'})[0]!r} isn't one "
                             "of its settings (mode, tail, grow, feather, invert, paste)")
        words = str(words.get("mode", ""))
    t = str(words).lower().split()
    mode = t.pop(0) if t else None
    if mode is not None and mode not in SOURCE_MODES:
        raise ValueError(f"source is one of {' | '.join(SOURCE_MODES)}, not \"{value}\"")
    while t:
        k = t.pop(0)
        if mode == "continue" and re.fullmatch(r"\d+", k) and "tail" not in d:
            d["tail"] = int(k)
        elif mode == "edit" and k in ("grow", "feather") and t and re.fullmatch(r"\d+", t[0]):
            d[k] = int(t.pop(0))
        elif mode == "edit" and k == "invert":
            d["invert"] = True
        elif mode == "edit" and k == "no" and t and t[0] == "paste":
            t.pop(0)
            d["paste"] = False
        elif mode == "edit" and k == "paste":
            d["paste"] = True
        else:
            raise ValueError(f"source = {value}: \"{k}\" isn't understood. It is off, pins, continue 22, or edit "
                             "with any of: grow 16, feather 8, invert, no paste")
    out = {"mode": mode, "said": mode is not None, "tail": int(d.get("tail", 22)), "grow": int(d.get("grow", 16)),
           "feather": int(d.get("feather", 0)), "invert": bool(d.get("invert", False)),
           "paste": bool(d.get("paste", True))}
    if out["tail"] < 5 or (out["tail"] - 5) % 17:
        raise ValueError(f"source = continue {out['tail']}: a clip H3 carries on from is 5, 22, 39, 56 ... frames (17k+5)")
    if video is None:
        if mode not in (None, "off"):
            raise ValueError(f"source = {mode} needs a source video: pick one on the node as the source video file"
                             + (", or mark a clip for editing, with its mask, in the media loader" if mode == "edit" else ""))
        return None
    out["n"] = int(video.shape[0])
    if mode == "edit" and mask is None:
        raise ValueError("source = edit needs a mask: mark the clip for editing in the media loader and draw its mask "
                         "there (white is the area that is made again)")
    out["on"] = mode != "off"
    return out


def source_words(sv):
    """The setting written back as words, for the manifest and for a run started from a take."""
    if sv is None or sv["mode"] is None:
        return ""
    if sv["mode"] == "continue":
        return f"continue {sv['tail']}"
    if sv["mode"] == "edit":
        return "edit" + (f" grow {sv['grow']}" if sv["grow"] != 16 else "") + (f" feather {sv['feather']}" if sv["feather"] else "") + (
            " invert" if sv["invert"] else "") + ("" if sv["paste"] else " no paste")
    return sv["mode"]


def set_source(pieces, run_pins, sv, has_mask=False, drawn=False):
    """Settles what the source video is for when nothing was said, and for continue puts the clip on shot 1 as a
    pin. Call it on the whole timeline, before plan_pins. One place, so a plan made ahead of the render (the
    Royale's) reads it exactly as a take does. drawn: the structure lock draws its control video from the source
    video, which is then what the video is there for: the film follows it from its first frame, and doesn't also
    open on its last ones. -> sv, settled (None stays None)."""
    from . import storyboard
    if sv is None:
        return None
    sv = dict(sv)
    if sv["mode"] is None:
        named = any(g["what"] == "source" and g["on"] for p in pieces if p["kind"] == "shot" for g in storyboard.read_pins(p.get("pins")))
        named = named or any(g["what"] == "source" and g["on"] for g in storyboard.read_pins(run_pins))
        sv["mode"] = "edit" if has_mask else "pins" if named or drawn else "continue"
    if sv["mode"] == "continue":
        if sv["n"] < sv["tail"]:
            raise ValueError(f"source = continue {sv['tail']}: the source video is {sv['n']} frames; it needs {sv['tail']}. "
                             + (f"Say continue {(sv['n'] - 5) // 17 * 17 + 5}" if sv["n"] >= 5 else "It needs at least 5"))
        pieces[0]["pins"] = storyboard.read_pins(pieces[0].get("pins")) + storyboard.read_pins(
            {"what": "source", "start": sv["n"] - sv["tail"], "frames": sv["tail"], "where": "first"})
    return sv


def check_edit(pieces, sv, mask, runup, total, roles=()):
    """An edit, checked before anything renders: the source video has to reach the end of the timeline, the
    mask has to mark something in every piece's stretch, and only one sound can be held. pieces: after set_holds
    (for layout)."""
    if sv is None or sv["mode"] != "edit":
        return
    if "copy" in roles and "clip" in roles:
        raise ValueError("an edit holds the source video's own sound (its setting is source) and copy holds "
                         "another: a take has one sound. Make one of them a reference, or switch it off")
    if sv["n"] < total:
        fit = (sv["n"] - 5) // 17 * 17 + 5
        raise ValueError(f"source = edit: the source video is {sv['n']} frames ({sv['n'] / FPS:.2f}s) and the video is "
                         f"{total} ({total / FPS:.2f}s). An edit can't run past its source: "
                         + (f"make it {fit} frames ({fit / FPS:.2f}s) or shorter" if sv["n"] >= MIN_LEN else "the source is too short to edit"))
    m = mask.reshape(-1, mask.shape[-2], mask.shape[-1])
    if m.shape[0] != 1 and m.shape[0] < total:
        raise ValueError(f"source = edit: the mask has {m.shape[0]} frames and the video is {total}. Give one mask per "
                         "frame of the source video, or a single mask for the whole clip")
    starts, _ = layout(pieces)
    for i, p in enumerate(pieces):
        lead = head_handle(p, p["no"] == 1, runup)
        a = starts[i] - lead
        part = m if m.shape[0] == 1 else m[max(0, a):a + p["frames"] + lead]
        if not sv["invert"] and not bool((part > 0.5).any()):
            nm = p["name"]
            raise ValueError(f"source = edit: the mask is empty over {nm}'s frames ({a}-{a + part.shape[0] - 1} of the "
                             "source video), so nothing there would be made again")


# ---------------------------------------------------------------- the structure lock
#
# Comfy's Fun ControlNet for H3 (Apply MiniMax H3 Fun ControlNet): a model patch that is shown a control video
# (edges, a pose, depth) and steers the take along it, while the prompt and the references draw it.
#
#   control_video   frames made anywhere, wired in. They run along the timeline from frame 0, a later shot's
#                   run-up included, the way an edit's source video does; each piece is patched with its own stretch
#   the lock        with no control video wired, `lock = on` draws one from the source video: SAM3 tracks who is
#                   being replaced, the rest of the frame becomes a Canny edge drawing and the tracked person's
#                   grown silhouette is blanked out of it (rolling_core._build_control). The scene,
#                   the framing and the camera follow the source; the person is drawn freely
#   lock            off | on, then any of: strength 0.8, start 0.1, end 0.7 (the control net's own three numbers);
#                   and for a drawn lock: track "woman in red", grow 40, people 2
#   nothing said    on at strength 1 when a control video is wired; off when none is
#
# Comfy's node fits the control video to the latent it is asked about (resized, cropped about the centre), so
# the upscale pass is steered by the same stretch at its own size with nothing done here.

LOCK_PATCH = "minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors"
LOCK_OWN = {"strength": 1.0, "start": 0.0, "end": 1.0, "track": "person", "grow": 40, "people": 2}
# kept across the reload each queue does: the last few control videos drawn, and the patch file
_LOCK_MEMO = globals().get("_LOCK_MEMO") or {}


def read_lock(value, control_video=None, source_video=None):
    """The lock setting against what is wired -> None (no control net on this take) or
    {"from": "wire" | "source", "strength", "start", "end", "track", "grow", "people"}."""
    said = {}
    if isinstance(value, dict):
        said = dict(value)
    else:
        text = " ".join(str(value or "").split())
        if text[:1] == "{":
            said = json.loads(text)
        elif text:
            rest = text
            m = re.search(r"\btrack\s+(\"[^\"]*\"|'[^']*'|\S+)", rest, re.I)
            if m:
                said["track"] = m.group(1).strip("\"'")
                rest = rest[:m.start()] + rest[m.end():]
            for key in ("strength", "start", "end", "grow", "people"):
                m = re.search(rf"\b{key}\s+(\S+)", rest, re.I)
                if m:
                    said[key] = m.group(1)
                    rest = rest[:m.start()] + rest[m.end():]
            rest = rest.lower().split()
            if rest and rest[0] in ("on", "off"):
                said["mode"] = rest.pop(0)
            if rest:
                raise ValueError(f"lock = {text}: \"{' '.join(rest)}\" isn't part of it. It is off or on, then any of: "
                                 "strength 0.8, start 0.1, end 0.7, track \"who\", grow 40, people 2")
    mode = str(said.pop("mode", "") or ("on" if said else "")).lower()
    if mode not in ("", "on", "off"):
        raise ValueError(f"lock is off or on, not \"{mode}\"")
    unknown = set(said) - set(LOCK_OWN)
    if unknown:
        raise ValueError(f"lock: {', '.join(sorted(unknown))} isn't one of its settings ({', '.join(LOCK_OWN)})")
    if mode == "off" or (not mode and control_video is None):
        return None
    lk = {"from": "wire" if control_video is not None else "source",
          "strength": read_number(said.get("strength", 1.0), "lock strength", 0, 10),
          "start": read_number(said.get("start", 0.0), "lock start", 0, 1),
          "end": read_number(said.get("end", 1.0), "lock end", 0, 1),
          "track": str(said.get("track") or LOCK_OWN["track"]).strip(),
          "grow": int(read_number(said.get("grow", 40), "lock grow", 0, 400)),
          "people": int(read_number(said.get("people", 2), "lock people", 1, 8))}
    if lk["start"] >= lk["end"]:
        raise ValueError(f"lock: start {lk['start']:g} has to come before end {lk['end']:g} (0 is the first step, 1 the last)")
    if lk["from"] == "wire" and any(k in said for k in ("track", "grow", "people")):
        raise ValueError("lock: track, grow and people shape the drawing the node makes from the source video, and a control "
                         "video is named (lock = video N), so nothing is drawn. Take the video out of the lock, or leave "
                         "those three out")
    if lk["from"] == "source" and source_video is None:
        raise ValueError("lock = on draws its control video from the source video, and there is none: pick a source video "
                         "file on the node, or name a control video of your own in the media loader (lock = video 3)")
    return lk if lk["strength"] else None


def lock_words(lk):
    """The lock as the words that set it; "" when there is none."""
    if lk is None:
        return ""
    out = ["on"] + [f"{k} {lk[k]:g}" for k in ("strength", "start", "end") if lk[k] != LOCK_OWN[k]]
    if lk["from"] == "source":
        out += [f"track \"{lk['track']}\""] * (lk["track"] != LOCK_OWN["track"]) + [
            f"{k} {lk[k]}" for k in ("grow", "people") if lk[k] != LOCK_OWN[k]]
    return " ".join(out)


def lock_line(lk, n_frames=None):
    """One plan line for a lock."""
    what = ("the control video" if lk["from"] == "wire" else
            f"an edge drawing of the source video with \"{lk['track']}\" tracked and blanked out (grown {lk['grow']} px, "
            f"up to {lk['people']})") + (f", {n_frames} frames" if n_frames else "")
    return (f"structure lock: {what}, strength {lk['strength']:g}"
            + ("" if (lk["start"], lk["end"]) == (0.0, 1.0) else f", steps {lk['start']:g} to {lk['end']:g} of the way")
            + "; each piece is steered by its own stretch")


def check_followed(pieces):
    """A swap remade only around who is replaced needs the model that follows them: refused here, before anything loads."""
    if any(p.get("pedit") for p in pieces):
        import folder_paths
        if SAM3 not in folder_paths.get_filename_list("checkpoints"):
            raise ValueError(f"Remake only around who they replace needs {SAM3} in models/checkpoints: "
                             "https://huggingface.co/Comfy-Org/sam3.1/tree/main/checkpoints")


def check_lock(lk, upscaler, upscale_pass):
    if lk is not None and upscale_pass and upscaler == "tiled":
        raise ValueError("upscaler = tiled polishes in tiles, and the control net would be shown the whole control video "
                         "squeezed into each tile: use 3d or 2d with a lock, or lock = off")


def lock_control(lk, control_video, source_video, preview_dir=None):
    """The control video a lock steers by -> (frames [N, H, W, 3], uint8 or float; the tracking's check list; the
    preview file, written in preview_dir, or output/h3_rolling). The last four drawn are kept, so the arms and takes
    of a run share them. A drawn one is on disk (rolling_core.DiskFrames) and read a piece's stretch at a time."""
    if lk["from"] == "wire":
        return control_video, "", None
    from . import rolling_core
    key = (_tensor_id(source_video), lk["track"], lk["grow"], lk["people"])
    drawn = _LOCK_MEMO.setdefault("drawn", {})
    if key not in drawn:
        while len(drawn) >= 4:  # the last few, so arms that draw it differently don't redraw it take by take
            old = drawn.pop(next(iter(drawn)))[0]
            if hasattr(old, "close"):
                old.close()
        sweep_drawn()
        spec = {"track": lk["track"], "grow": lk["grow"], "max_objects": lk["people"], "preview_dir": preview_dir}
        ctrl, checks = rolling_core._build_control(source_video, spec)
        drawn[key] = (ctrl, checks, spec.get("preview_file"))
    return drawn[key]


def sweep_drawn():
    """Takes away the drawings and masks on disk that nothing kept here reads: what a Comfy that was stopped left."""
    from . import rolling_core
    had = [x for t in _LOCK_MEMO.get("drawn", {}).values() for x in t] + [getattr(x, "disk", None) for t in _LOCK_MEMO.get("prepared", {}).values() for x in t]
    rolling_core.DiskFrames.sweep(royale_config.cache_dir("lock"), {getattr(x, "path", None) for x in had})


def lock_patch():
    """The control net's own weights, loaded once and kept."""
    if _LOCK_MEMO.get("patch_name") != LOCK_PATCH:
        from comfy_extras.nodes_model_patch import ModelPatchLoader
        import folder_paths
        if LOCK_PATCH not in folder_paths.get_filename_list("model_patches"):
            raise ValueError(f"the structure lock needs {LOCK_PATCH} in models/model_patches")
        _LOCK_MEMO.update(patch=ModelPatchLoader().load_model_patch(LOCK_PATCH)[0], patch_name=LOCK_PATCH)
    return _LOCK_MEMO["patch"]


def layout(pieces):
    """Start frame of every piece, and the total. A bridge starts hold + drop frames before its left shot
    ends (it holds `hold` frames and re-makes the shot's last `drop`) and ends `hold` frames into its right
    shot. Every bridge carries its own hold and drop. On a side a bridge doesn't hold (its "hin" / "hout" is
    0), and between two shots in a row, nothing is shared: the next piece starts on the next frame."""
    starts, pos = [], 0
    for i, p in enumerate(pieces):
        if i:
            q = pieces[i - 1]
            pos = starts[-1] + q["frames"]
            if p["kind"] == "bridge":    # placed against the shot before it
                pos -= p.get("hin", p.get("hold", PIN)) + p.get("drop", 0)
            elif q["kind"] == "bridge":  # a shot, placed against the bridge before it
                pos -= q.get("hout", q.get("hold", PIN))
        starts.append(pos)
    last = pieces[-1]
    # a bridge that loops: its last frames are shot 1's first, which the film already opens on
    return starts, starts[-1] + last["frames"] - (last.get("hout", last.get("hold", PIN)) if last.get("loop") else 0)


def frame_label(n, pieces, starts):
    """(text, color) for the top-left label of global frame n: the piece whose content it is, its frame counted the
    way the storyboard counts it (a shot from its first frame, a bridge from the first frame it draws itself; the
    frames a bridge holds are its shots' own), and the film's time."""
    own = [s + (p.get("hin", 0) if p["kind"] == "bridge" else 0) for p, s in zip(pieces, starts)]
    i = max((k for k, s in enumerate(own) if s <= n), default=None)
    if i is None:
        return "", (255, 255, 255)
    shot = pieces[i]["kind"] == "shot"
    return (f"{'SHOT' if shot else 'BRIDGE'} {pieces[i]['no']}  {n / FPS:.2f} s  f {n - own[i]}",
            (255, 255, 255) if shot else (255, 165, 0))


def _font(size):
    from PIL import ImageFont
    for name in ("consolab.ttf", "DejaVuSansMono-Bold.ttf", "cour.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def draw_label(arr, n, pieces, starts):
    """Burn the piece/frame label (top-left) and the global frame + time (bottom-left) into one uint8 frame."""
    from PIL import Image, ImageDraw
    img = Image.fromarray(arr)
    d = ImageDraw.Draw(img)
    h = arr.shape[0]
    text, color = frame_label(n, pieces, starts)
    t = n / FPS
    rows = [(text, color, _font(max(10, h // 26)), 16),
            (f"frame {n}  {int(t // 60)}:{t % 60:05.2f}", (255, 255, 255), _font(max(9, h // 32)), None)]
    for txt, col, font, y in rows:
        if not txt:
            continue
        box = d.textbbox((0, 0), txt, font=font)
        tw, th = box[2] - box[0], box[3] - box[1]
        if y is None:
            y = h - th - 16 - 8
        d.rectangle([8, y - 8, 16 + tw + 8, y + th + 8], fill=(0, 0, 0))
        d.text((16 - box[0], y - box[1]), txt, font=font, fill=col)
    return np.asarray(img).copy()


# ---------------------------------------------------------------- the piece cache
# Every rendered piece is saved under a fingerprint of everything that went into it. A shot depends only
# on its own prompt, length, media, seed and the run's settings; a bridge on those plus its two shots. So
# changing one shot re-renders that shot and the two bridges touching it, and nothing else.
#
# What is in a piece's fingerprint (run_timeline, `common` and `fingerprint`):
#   every piece     the model as patched (weights, LoRA patches, options: both shifts live there), the text encoder,
#                   the video VAE and the audio VAE (each by its weights, so it is the same for both nodes and
#                   needs no file name), width, height, ref_image_size, the sampler, the sigmas; and, only when
#                   said and not the default: the sampler's eta / s noise, pin hold / pin hold sound
#   its own         kind, words as sent, frames rendered (run-up included), seed, its pictures, the reference video
#                   and where its stretch starts, the reference sound, the still's source render
#   when used       RefMods and their strengths; cond_tag (what the caller knows that the objects don't show: the
#                   RefMod picture count, a trimmed LoRA's sound share); audio copy / source and the sound's
#                   stretch; pins (frame and picture; for a clip of the source video its frames themselves, and
#                   its sound and where the stretch starts); an edit (the piece's own stretch of the source video
#                   and of the mask, grow, feather, invert; a held source sound counts as a copied one). Paste and
#                   the source setting's name are not in it: paste happens after decoding
#   a bridge        how it holds (mask / keyframe, hold, drop), both neighbours' fingerprints, the next shot's run-up
#   a later shot    the keystone's source, when the keystone is on
#   second stage    the first stage's fingerprint, the upscaler model, size and sigmas, its seed, and the
#                   neighbours' (or the keystone's) second-stage fingerprints; the upscaler when it isn't 3d
# A place picture (place_frame) is named the same way: every "every piece" entry, plus its words, frames, seed,
# pictures, RefMods and cond_tag.

CACHE_VERSION = 3  # 3: every LoRA patch is read, and the Royale names its model file and LoRAs. 2: the text encoder
# and the VAEs joined `common`. Pieces named under an older number are never found again;
# nothing here deletes them (they leave as the cache fills). Emptying the folder is a step of moving to v2.


def _fp(*parts):
    import hashlib
    return hashlib.sha1(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()


_IDS = globals().get("_IDS") or {}   # big tensors' fingerprints, kept across the reload each queue does

def _sums(t):
    """A big tensor by what is in it, without hashing all of it: for each frame its sum, and its sum weighted by
    place, so a frame painted on or moved gives other numbers. Rounded, so the order the sums are taken in doesn't show."""
    x = t.detach()
    x = x.reshape(x.shape[0], -1) if x.dim() > 1 else x.reshape(1, -1)
    w = (torch.arange(x.shape[1], device=x.device, dtype=torch.float64) % 8191 + 1) / 8192
    out = []
    for f in x:
        d = f.to(torch.float64)
        out.append((float(f"{float(d.sum()):.10g}"), float(f"{float(torch.dot(d, w)):.10g}")))
    return (tuple(t.shape), str(t.dtype), tuple(out))


class _Worked(royale_loader._Stretches):
    """A video made smaller, cut to shape or drawn over a stretch at a time, from one that is itself read that way
    (royale_loader.LoaderVideo), so a long video never sits in memory whole. make(a, b): its frames a..b-1. name: what
    was done to what, which with its shape is its fingerprint. keep: the last stretch read is kept, for what asks twice.
    disk: a rolling_core.DiskFrames it reads from, let go of with it."""

    def __init__(self, shape, make, name, keep=False, disk=None):
        import hashlib
        import json
        self.shape, self.make, self.keep, self.disk, self.had = torch.Size(shape), make, keep, disk, None
        self.file_id = hashlib.sha1(json.dumps([name, list(shape)], default=str).encode()).hexdigest()

    def _read(self, a, b):
        if self.had is not None and self.had[0] == (a, b):
            return self.had[1]
        x = self.make(a, b)
        if self.keep:
            self.had = ((a, b), x)
        return x

    def close(self):
        self.had = None
        if self.disk is not None:
            self.disk.close()


def _tensor_id(t):
    import hashlib
    if getattr(t, "file_id", None):  # a video picked on the Royale box: its file and stretch, not every frame read
        return t.file_id
    key = None
    if t.numel() > 20_000_000:   # a long or large video or mask: hashed once, then known by every frame's sums
        # (it was known by where it sat in memory and 4096 samples of it: a stretch read again sits somewhere
        # else, so it was hashed again every time, and a mask repainted on a few frames, landing where the old
        # one had been, would have passed for the old one)
        key = _sums(t)
        if key in _IDS:
            return _IDS[key]
    h = hashlib.sha1(str(tuple(t.shape)).encode())
    h.update(t.detach().cpu().contiguous().numpy().tobytes())
    if key is not None:
        while len(_IDS) > 16:
            _IDS.pop(next(iter(_IDS)))
        _IDS[key] = h.hexdigest()
    return h.hexdigest()


def _feed(h, obj, depth=0):
    """Hash what identifies an object across restarts: values and the heads of tensors, type names for the rest."""
    if depth > 6:
        return
    if isinstance(obj, torch.Tensor):
        h.update(str(tuple(obj.shape)).encode())
        h.update(obj.detach().flatten()[:16].float().cpu().numpy().tobytes())
    elif isinstance(obj, (str, int, float, bool)) or obj is None:
        h.update(repr(obj).encode())
    elif isinstance(obj, dict):
        for k in sorted(obj, key=str):
            h.update(str(k).encode())
            _feed(h, obj[k], depth + 1)
    elif isinstance(obj, (list, tuple)):
        for x in obj:
            _feed(h, x, depth + 1)
    elif callable(obj):
        h.update(getattr(obj, "__qualname__", type(obj).__name__).encode())
    else:
        h.update(type(obj).__name__.encode())
        for attr in ("weights", "strength"):
            if hasattr(obj, attr):
                _feed(h, getattr(obj, attr), depth + 1)


def model_id(model):
    """A fingerprint of the model as patched: base weights (sampled), LoRA patches, and its options."""
    import hashlib
    h = hashlib.sha1(type(model.model).__name__.encode())
    sd = model.model.diffusion_model.state_dict()
    keys = sorted(sd)
    h.update(str(len(keys)).encode())
    for k in keys[::max(1, len(keys) // 12)]:
        h.update(k.encode())
        _feed(h, sd[k])
    patches = getattr(model, "patches", {}) or {}
    pk = sorted(patches, key=str)
    h.update(str(len(pk)).encode())
    for k in pk:  # every patched layer, not a sample: a LoRA on a few layers, or its strength, must never go unseen
        h.update(str(k).encode())
        _feed(h, patches[k])
    # model_options carries more than it looks: Comfy's ModelSamplingMiniMaxH3 writes both shifts into
    # transformer_options, which is how a video or audio shift reaches every piece's and place's fingerprint
    _feed(h, getattr(model, "model_options", {}))
    _feed(h, sorted(str(k) for k in (getattr(model, "object_patches", {}) or {})))
    return h.hexdigest()


@contextlib.contextmanager
def halved_mlp():
    """While H3 samples: each block's MLP runs on half of the sequence at a time, which halves its largest buffer
    (over 9 GB on a 379-frame piece at 1.5 MP). Comfy's own change of 12-09-2026 (ComfyUI PR 18298), for a Comfy from
    before it; the same numbers bit for bit on int8 weights. A Comfy that has it is left alone."""
    import comfy.ldm.minimax.model as h3
    import comfy.model_management
    if hasattr(h3, "MLP_CHUNK_TOKENS"):
        yield
        return
    whole = h3.MLP.forward

    def forward(self, x):
        if x.shape[0] <= 8192 or comfy.model_management.in_training:
            return whole(self, x)
        for part in x.tensor_split(2):   # x is the block's own normed copy: written over, as Comfy does
            part.copy_(whole(self, part))
        return x

    h3.MLP.forward = forward
    try:
        yield
    finally:
        h3.MLP.forward = whole


def sampler_id(sampler, sampler_name):
    import hashlib
    h = hashlib.sha1()
    _feed(h, [getattr(sampler, "sampler_function", None), getattr(sampler, "extra_options", None),
              getattr(sampler, "inpaint_options", None)])
    return h.hexdigest()


def weights_id(obj):
    """A fingerprint of a text encoder or a VAE: every tensor in it by name and shape (every one, so an edit to
    some layers only, an abliterated encoder say, still shows), any patches on it, and the options that change
    what it does without changing a weight.

    What is read of a tensor has to be the same before and after Comfy has used the object: a freshly loaded H3
    video VAE holds some of its weights as fp32 and casts them to fp16 on first use, so their values read
    differently an hour later. A cast never changes a packed tensor or the sign of a float, so: integer and 8-bit
    float tensors (a quantized model's bulk) by their first bytes, 16-bit and wider float tensors by the signs of
    their first 256 values.
    Two float files that differ in size only, with no sign changed anywhere in those, would be taken for the
    same; a fine-tune or an edit moves signs all over."""
    import hashlib
    net = getattr(obj, "cond_stage_model", None)
    if net is None:
        net = getattr(obj, "first_stage_model", None)
    if net is None or not hasattr(net, "state_dict"):
        raise ValueError(f"no weights found on a {type(obj).__name__}")
    h = hashlib.sha1(type(net).__name__.encode())
    sd = net.state_dict()
    h.update(str(len(sd)).encode())
    for k in sorted(sd):
        t = sd[k].detach()
        h.update(k.encode())
        h.update(str(tuple(t.shape)).encode())
        if t.dtype in (torch.float16, torch.bfloat16, torch.float32, torch.float64):
            h.update(torch.signbit(t.flatten()[:256]).cpu().numpy().tobytes())
        else:  # integers, and the 8-bit float formats quantized files are packed in: nothing casts these
            h.update(t.flatten()[:64].contiguous().view(torch.uint8).cpu().numpy().tobytes())
    patcher = getattr(obj, "patcher", None)
    patches = getattr(patcher, "patches", {}) or {}
    h.update(str(len(patches)).encode())
    for k in sorted(patches, key=str):
        h.update(str(k).encode())
        _feed(h, patches[k])
    _feed(h, getattr(patcher, "model_options", None))
    _feed(h, sorted(str(k) for k in (getattr(patcher, "object_patches", {}) or {})))
    # a text encoder's layer choice and tokenizer options; an H3 video VAE's still-frame slice (file metadata)
    _feed(h, [getattr(obj, "layer_idx", None), getattr(obj, "tokenizer_options", None), getattr(net, "still_frame", None)])
    return h.hexdigest()


def _cache_dir():
    return royale_config.cache_dir("pieces")


def cache_has(fp):
    return fp is not None and os.path.exists(os.path.join(_cache_dir(), fp + ".pt"))


def cache_get(fp):
    p = os.path.join(_cache_dir(), fp + ".pt")
    try:
        d = torch.load(p, map_location="cpu", weights_only=True)
    except Exception:
        return None
    try:
        os.utime(p)  # newest-used survives pruning
    except OSError:
        pass
    return d["v"], d["a"]


def cache_put(fp, v, a, budget=None):
    d = _cache_dir()
    budget = float(royale_config.load()["cache_gb"]) * 2**30 if budget is None else budget
    tmp = os.path.join(d, fp + ".tmp")
    try:
        torch.save({"v": v.detach().cpu(), "a": a.detach().cpu()}, tmp)
        os.replace(tmp, os.path.join(d, fp + ".pt"))
    except (OSError, RuntimeError) as e:   # a full disk: the piece is still in hand and the take goes on, it just isn't kept
        print(f"[H3 Rolling Timeline] this piece couldn't be written to the cache ({type(e).__name__}: {e}); the take goes on")
        try:
            os.remove(tmp)
        except OSError:
            pass
        return
    _prune(budget)


def _prune(budget):
    """Rendered pieces stay under the budget, and readings (read_put) under half of it again, in a folder of their
    own: the oldest of each go first. (Sharing the one budget doesn't work: the pieces fill theirs and stay there.)"""
    d = _cache_dir()
    try:  # pieces a storyboard project keeps a take of (royale_server, /h3royale/sb/keep): never pruned
        with open(os.path.join(d, "held.txt"), encoding="utf-8") as f:
            held = set(f.read().split())
    except OSError:
        held = set()

    def listed(folder, skip=()):   # a file that went away meanwhile (the cache cleared from the page during a render): nothing to count
        out = []
        try:
            names = os.listdir(folder)
        except OSError:
            return out
        for f in names:
            if f.endswith(".pt") and f[:-3] not in skip:
                try:
                    st = os.stat(os.path.join(folder, f))
                    out.append((st.st_mtime, st.st_size, os.path.join(folder, f)))
                except OSError:
                    pass
        return sorted(out)

    for files, room in ((listed(d, held), budget), (listed(_read_dir()), budget / 2)):
        total = sum(x[1] for x in files)
        while files and total > room:
            _, size, f = files.pop(0)
            total -= size
            try:
                os.remove(f)
            except OSError:
                pass


# What a piece's words and references were read as (the text encoder's and the VAEs' work, some 10 to 15 s a piece),
# kept on disk beside the rendered pieces (up to half the pieces' own limit again): another seed, sampler or LoRA strength on the same words and references
# reads nothing again, and the text encoder isn't loaded for it. Named by the piece's own fingerprint less what the
# reading never sees (enc_fp in fingerprint). Written and read back whole, so a kept reading is the same numbers.
def _read_dir():
    return royale_config.cache_dir("read")


def _pack(x, depth=0):
    """An encode's result as plain tensors, lists, dicts, words and numbers, which is all that is read back from a
    file. Anything else in it, or a tensor that isn't in main memory: TypeError, and the reading isn't kept."""
    if isinstance(x, torch.Tensor):
        if x.device.type != "cpu":
            raise TypeError("a tensor on the card")
        return x.detach()
    if x is None or isinstance(x, (str, int, float, bool)):
        return x
    if depth > 8:
        raise TypeError("too deep")
    if type(x).__name__ == "NestedTensor" and isinstance(getattr(x, "tensors", None), list):   # Comfy's picture + sound latent
        return {"\x00nested": [_pack(t, depth + 1) for t in x.tensors]}
    if type(x) is dict and all(isinstance(k, str) and not k.startswith("\x00") for k in x):
        return {k: _pack(v, depth + 1) for k, v in x.items()}
    if type(x) is list:
        return [_pack(v, depth + 1) for v in x]
    if type(x) is tuple:
        return {"\x00tuple": [_pack(v, depth + 1) for v in x]}
    raise TypeError(type(x).__name__)


def _unpack(x):
    if isinstance(x, dict):
        if "\x00nested" in x:
            import comfy.nested_tensor
            return comfy.nested_tensor.NestedTensor([_unpack(t) for t in x["\x00nested"]])
        if "\x00tuple" in x:
            return tuple(_unpack(v) for v in x["\x00tuple"])
        return {k: _unpack(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_unpack(v) for v in x]
    return x


def read_has(key):
    return bool(key) and os.path.exists(os.path.join(_read_dir(), key + ".pt"))


def read_get(key):
    if not key:
        return None
    p = os.path.join(_read_dir(), key + ".pt")
    if not os.path.exists(p):
        return None
    try:
        out = _unpack(torch.load(p, map_location="cpu", weights_only=True)["r"])
    except Exception:
        return None
    try:
        os.utime(p)  # newest-used survives pruning
    except OSError:
        pass
    return out


def read_put(key, value, budget=None):
    if not key:
        return
    try:
        packed = _pack(value)
    except TypeError:
        return
    d = _read_dir()
    tmp = os.path.join(d, key + ".tmp")
    try:
        torch.save({"r": packed}, tmp)
        os.replace(tmp, os.path.join(d, key + ".pt"))
    except (OSError, RuntimeError):   # a full disk: the reading is in hand and the take goes on
        try:
            os.remove(tmp)
        except OSError:
            pass
        return
    _prune(float(royale_config.load()["cache_gb"]) * 2**30 if budget is None else budget)


# ---------------------------------------------------------------- sound
# Two sounds can be wired in, ref_audio and ref_audio_2. `audio` says what the first is for, `audio 2` the second:
#   generate    (audio only) H3 makes the sound; the first sound, if one is wired, isn't used.
#   off         (audio 2 only) the second sound isn't used.
#   reference   a voice to imitate (an <Audio n> in the prompt); it isn't copied.
#   source      the reference video's own soundtrack: each piece gets the stretch that goes with its stretch of
#               the video, paired with it.
#   copy        this sound is the take's sound. Each piece gets its stretch of it (the sound starts at the
#               video's first frame), VAE-encoded into its audio latent and locked, so the sampler keeps it and
#               draws the picture to fit. This is Seed Hunter's "<Audio 1> is Forced" group, through the same two
#               core nodes. The stretch is also a reference for the piece unless its media leaves that sound out.
#               Where the sound has run out, H3 makes the rest.
# One sound at most is copy and one at most is source, so a voice to imitate can ride beside a video's own sound
# or beside a sound that is copied. The tags, when a piece has all of it: the video's soundtrack is <Audio 1>
# (Comfy labels it ahead of its video), then the reference and copied sounds in the order of their inputs, then
# RefMod voices. A piece that lacks one of them has the tags in its words renumbered (sound_words).
# `sound` (on / off) is separate from all of that: whether the finished file gets a sound stream. It changes no
# piece and no cache name. `audio = silent` is the old word for generate with sound off.

AUDIO_MODES = ("generate", "reference", "source", "copy")
AUDIO_2_MODES = ("off", "reference", "source", "copy")
SOUND_MIN = 0.25  # seconds: a shorter leftover of the sound isn't worth encoding and is treated as its end


def read_audio(value):
    """What the first sound is for. (silent is read by read_sound_setting: it is two settings.)"""
    v = "generate" if value in (None, "") else str(value).strip().lower()
    if v not in AUDIO_MODES:
        raise ValueError(f"audio is one of {' | '.join(AUDIO_MODES)}, not \"{value}\"")
    return v


def read_audio_2(value, wired=False):
    """What the second sound is for. Nothing said: a reference when one is wired (a wired sound always was)."""
    if value in (None, ""):
        return "reference" if wired else "off"
    v = str(value).strip().lower()
    if v not in AUDIO_2_MODES:
        raise ValueError(f"audio 2 is one of {' | '.join(AUDIO_2_MODES)}, not \"{value}\"")
    return v


def read_onoff(value, what="sound"):
    if isinstance(value, bool):
        return value
    v = str(value).strip().lower()
    if v not in ("on", "off", "true", "false", "yes", "no", "1", "0"):
        raise ValueError(f"{what} is on or off, not \"{value}\"")
    return v in ("on", "true", "yes", "1")


def read_sound_setting(audio, sound=None):
    """(audio, sound) as typed -> (what the first sound is for, does the file get sound). audio = silent is
    generate with the sound off; a `sound` that is given outright wins over that."""
    on = True
    if str(audio).strip().lower() == "silent":
        audio, on = "generate", False
    if sound not in (None, ""):
        on = read_onoff(sound)
    return read_audio(audio), on


def node_sound(audio, sound, has_sound):
    """The node's settings -> (what the first sound is for, does the file get sound). With nothing said in
    `audio`, a wired sound is a reference."""
    if audio in (None, ""):
        audio = "reference" if has_sound else "generate"
    return read_sound_setting(audio, sound)


def sound_roles(audio, audio_2, has_1, has_2, has_video, has_source=False):
    """What each wired sound is for, checked -> [first, second], each None (not used), "reference", "source",
    "copy", or "clip": the source video's own sound (the setting is source, and a source video is wired; see
    "the source video"). Raises in plain words when a setting has nothing wired for it or the two can't both
    be had."""
    a1, a2 = read_audio(audio), read_audio_2(audio_2, has_2)
    if a1 != "generate" and not has_1:
        raise ValueError(f"audio = {a1} is about the reference video's own sound, and there is none: pick a reference video "
                         "file that has sound (a sound in the media loader is handed over, pinned or copied from the storyboard)")
    if a2 != "off" and not has_2:
        raise ValueError(f"audio 2 = {a2} is about the source video's own sound, and there is none: pick a source video "
                         "file that has sound, or mark a clip with sound for editing in the media loader")
    if a1 == a2 == "copy":
        raise ValueError("audio = copy and audio 2 = copy: a take has one sound, so only one of the two can be copied")
    if a1 == a2 == "source":
        raise ValueError("audio = source and audio 2 = source: the reference video has one soundtrack")
    if "source" in (a1, a2) and not (has_video or has_source):
        raise ValueError("audio" + (" 2" if a2 == "source" else "") + " = source is a video's own soundtrack, "
                         "and no ref_video or source_video is wired")
    # the first sound is the reference video's own and the second the source video's. With only a source video
    # wired, its sound may sit first (a graph from before each video had its own)
    if a1 == "source" and has_source and not has_video:
        a1 = "clip"
    if a2 == "source" and has_source:
        a2 = "clip"
    return [None if a1 == "generate" else a1, None if a2 == "off" else a2]


def sound_media(roles):
    """The media names of the sounds a piece is handed as references of their own (the storyboard box lists them)."""
    return [("audio", "audio_2")[k] for k, r in enumerate(roles) if r in ("reference", "copy")]


def sound_order(roles, has_video, auds=None, video=True):
    """Which sound each <Audio n> is, in order, for a piece that is handed the sounds in `auds` (None: every one)
    and the video or not. The video's soundtrack comes first, as Comfy labels it; then the references."""
    out = [k for k, r in enumerate(roles) if r == "source" and has_video and video]
    return out + [k for k, r in enumerate(roles) if r in ("reference", "copy") and (auds is None or k in auds)]


def sound_words(text, roles, has_video, auds, video, ended, where, voices=0):
    """A piece's words with its sound tags renumbered. The words name sounds as they are numbered when a piece
    has all of them (sound_order); H3 numbers them among the ones the piece is handed, and RefMod voices after
    those. A tag for a sound the piece's own media list leaves out is refused, as a picture's is. A tag for the
    copied sound in a piece that starts after that sound has ended (ended) is let through pointing at nothing:
    it gets the number after the last sound the piece has (voices = how many RefMod voices follow), which with
    no other sound is the tag as typed."""
    full, mine = sound_order(roles, has_video), sound_order(roles, has_video, auds, video)
    if mine == full:
        return text
    pos = {full.index(k) + 1: n + 1 for n, k in enumerate(mine)}

    def sub(m):
        n = int(m.group(1))
        if n > len(full):  # a RefMod voice: numbered after the sounds this piece has
            return f"<Audio {n - len(full) + len(mine)}>"
        if n not in pos:
            k = full[n - 1]
            name = "the node's first sound" if k == 0 else "the node's second sound"
            if roles[k] == "copy" and ended:
                return f"<Audio {len(mine) + voices + 1}>"
            raise ValueError(f"{where}: its words say <Audio {n}> ({name}) and this piece's media leaves that "
                             + ("video" if roles[k] == "source" else "sound") + " out")
        return f"<Audio {pos[n]}>"

    return re.sub(r"<Audio (\d+)>", sub, text)


def sound_lines(roles, has, has_video, sound=True, sv=None, pinned=(), tags=True, after=0):
    """The plan's words for the sound settings, one phrase each. sv: the source video, settled (set_source).
    pinned: the sounds (0, 1) a pin names. tags: False for model kind = image, where no sound has an <Audio n>."""
    full = sound_order(roles, has_video)
    out = []
    for k, r in enumerate(roles):
        name = "the node's first sound" if k == 0 else "the node's second sound"
        tag = f"<Audio {full.index(k) + 1 + after}>" if k in full else ""   # after: how many loader sounds come first
        if r == "reference":
            out.append(f"{name} is {tag}, a voice to imitate")
        elif r == "source":
            out.append(f"{name} is the reference video's own sound: each piece gets it for its stretch of the video, as {tag}")
        elif r == "copy":
            out.append(f"{name} is copied: held from the first frame, the picture drawn to fit it"
                       + (f"; each piece's stretch is its {tag}" if tags else ""))
        elif r == "clip":
            out.append(f"{name} is the source video's own sound: " + (
                "source = off, so it isn't used" if sv is None or not sv["on"] else
                "held under the edit from the first frame" if sv["mode"] == "edit" else
                "pinned with each clip of the source video, from the clip's first frame"))
        elif has[k] and k not in pinned:
            out.append(f"the sound wired into {name} isn't used")
        if has[k] and k in pinned:
            out.append(f"{name} is pinned from a frame on (see the pins)")
    if not sound:
        out.append("sound off: the pieces are the same, and the file has no sound")
    return out


def sound_left(sound, f0):
    """Is there still (SOUND_MIN or more of) this sound at video frame f0?"""
    return sound["waveform"].shape[-1] - round(f0 / FPS * sound["sample_rate"]) >= SOUND_MIN * sound["sample_rate"]


def check_sound_words(pieces, roles, sounds, has_video, n_pics, runup, shape=None):
    """The refusal sound_words makes (a tag for a sound the piece's media list leaves out), for a plan drawn up
    ahead of the render (the Royale's). pieces: after set_holds."""
    starts, _ = layout(pieces)
    cp = next((k for k, r in enumerate(roles) if r == "copy"), None)
    for i, p in enumerate(pieces):
        where = p["name"]
        _, video, auds = pick_media(p["media"], n_pics, has_video, [x is not None for x in sounds], where)
        ended = cp is not None and not sound_left(sounds[cp], starts[i] - head_handle(p, i == 0, runup))
        auds = [k for k in auds if roles[k] in ("reference", "copy") and not (k == cp and ended)]
        all_sound_words(p["text"], roles, has_video, auds, video, ended, where, 0, shape, pick_refs(p["media"], shape, where))


def gated_db(wf, sr):
    """How loud a sound is, in dB, from its 400 ms blocks louder than -50 dB (the quiet gaps left out): the measure
    the mix sets a song's level by, so a level means the same against a busy scene and a quiet one. A sound shorter
    than a block (a click, a slam) is one block. None: silent."""
    x = wf.float().reshape(-1, wf.shape[-1]).pow(2).mean(0)
    n = min(int(0.4 * sr), x.shape[-1])
    if n < 1:
        return None
    blocks = x[: x.shape[-1] // n * n].reshape(-1, n).mean(-1)
    loud = blocks[blocks > 10 ** (-50 / 10)]
    return None if loud.numel() == 0 else float(10 * torch.log10(loud.mean()))


# A looped sound (mix audio N loop: ambience). One pass over the file's ends is heard as a seam, and the same pass again
# and again as a pattern (one bird, every 8 s), so a loop is made of passes over different stretches of the file, each
# crossfaded into the next at equal power, till there is a minute of it; the last runs into the first. The quiet a file
# fades in from and out to is left out. Joins are where the two sides are most alike and nothing stands out. Worked out
# from the sound alone, the same every time; the storyboard page plays the same passes (/h3royale/sb/loop).
LOOP_HOP = 0.05     # s: what a plan is counted in
LOOP_ROUND = 60.0   # s of it before it comes round


def loop_plan(wf, sr):
    """A sound [C, S] -> (the crossfade, [(from, to)]: its passes), in LOOP_HOPs of the sound."""
    hop = round(LOOP_HOP * sr)
    n = wf.shape[-1] // hop
    if n < 8:
        return 0, [(0, max(1, n))]
    e = 10 * torch.log10(wf[:, :n * hop].float().pow(2).mean(0).reshape(n, hop).mean(-1) + 1e-9)
    e = torch.nn.functional.avg_pool1d(e.view(1, 1, -1), 5, 1, 2, count_include_pad=False).flatten()
    env = [round(2 * v) / 2 for v in e.tolist()]
    mid, most = sorted(env)[n // 2], min(n // 5, round(3 / LOOP_HOP))
    s, z = 0, n
    while s < most and env[s] < mid - 6:
        s += 1
    while n - z < most and env[z - 1] < mid - 6:
        z -= 1
    L, need = z - s, round(LOOP_ROUND / LOOP_HOP)
    x = max(1, min(round(2 / LOOP_HOP), L // 4))
    if L - x >= need:
        return x, [(s, z)]
    level = lambda a: sum(env[a:a + x]) / x
    lump = lambda a: max(env[a:a + x]) - sorted(env[a:a + x])[x // 2]   # something standing out of the bed there
    r = 1

    def rnd(k):
        nonlocal r
        r = (r * 1103515245 + 12345) & 0x7FFFFFFF
        return (r >> 8) % k

    half, passes, a, total, past = max(2 * x, (L + 1) // 2), [], s, 0, [s]
    while True:
        last, best = total + L - x >= need, None
        for _ in range(40):
            b = a + half + rnd(z - a - half + 1)
            c = passes[0][0] if last else s + rnd(L - half + 1)
            cost = abs(level(b - x) - level(c)) + 0.5 * (lump(b - x) + lump(c))
            cost += 20 if abs(c - (b - x)) < x else 0   # a stretch laid over itself, a moment late, rings
            cost += 0 if last else sum(4 for p in past[-2:] if abs(c - p) < x)
            if best is None or cost < best[0]:
                best = (cost, b, c)
        passes.append((a, best[1]))
        total += best[1] - a - x
        if last:
            return x, passes
        a = best[2]
        past.append(a)


def looped(wf, sr):
    """A sound [C, S] -> one round of its loop [C, S2], to be played round and round."""
    hop = round(LOOP_HOP * sr)
    x, passes = loop_plan(wf, sr)
    X, P = x * hop, sum(b - a - x for a, b in passes) * hop
    out, at = torch.zeros((wf.shape[0], P)), 0
    ramp = torch.sin((torch.arange(X) + 0.5) / max(1, X) * math.pi / 2)
    for a, b in passes:
        seg = wf[:, a * hop:b * hop].float().clone()
        if X:
            seg[:, :X] *= ramp
            seg[:, -X:] *= ramp.flip(0)
        out.index_add_(1, (torch.arange(seg.shape[-1]) + at) % P, seg)
        at += (b - a - x) * hop
    return out


def mix_events(pieces, starts):
    """The storyboard's mixed sounds, from the whole timeline, before a solo run cuts it down: {(j, n): [(what, db,
    glide, at)]}, the frames counted on the whole film as it is shown (shown_plan: a song runs on under a shot that
    is trimmed, sped up, reversed or held, and isn't cut with it). A level change or a stop glides across the bridge
    before the shot it is on. A start that is looped has a fifth: (the frame it ends on, the frames it fades over)."""
    events = {}
    plan, end = shown_plan(pieces, starts)
    for i, p in enumerate(pieces):
        for j, n, what, db, where, *more in p.get("mix") or ():
            at = 0 if where == "take" else plan[i]["at"] + (more[0] if more else 0)
            glide = at
            if where != "take" and what != "start" and i and pieces[i - 1]["kind"] == "bridge":   # from the bridge's first frame, the ones it holds of the shot before included
                glide = max(plan[i - 2]["at"] if i > 1 else 0, plan[i - 1]["at"] - pieces[i - 1]["hin"])
            loop = more[1] if len(more) > 1 else None
            events.setdefault((j, n), []).append((what, db, glide, at) + (((min(end, at + loop[0]) if loop[0] else end, loop[1]),) if loop else ()))
    return events


def mix_under(out, sr, events, refs, tag="", shift=0, env=None):
    """Lay the storyboard's mixed sounds (mix_events) under the take's finished sound, in place. Each runs from the
    shot that started it (or the take's first frame), at its level below the take's own sound (measured over the
    whole take, one gain, no ducking), until it stops; started again later, it plays again from its own start.
    shift: the frame of the whole timeline this take starts on (a solo run's piece), so a sound started before it
    comes in at the point it has reached there. env: a gain per sample of the take (post_film's fades to and from
    black), which the mixed sounds follow."""
    scene = gated_db(out, sr)
    if scene is None:
        scene = -20.0
        print(f"{tag} mix: the take's own sound is all but silent; mixed sounds are set against -20 dB")
    spf = sr / FPS
    T = out.shape[-1]
    for (j, n), evs in events.items():
        snd = refs["sounds"][j]
        wf, ssr = snd["waveform"][0].float(), int(snd["sample_rate"])
        loops = any(len(e) > 4 for e in evs)
        if loops:   # planned on the file as it is, as the page does; a little of each end round the other, for the resampling
            wf = looped(wf, ssr)
            h = min(round(LOOP_HOP * ssr), wf.shape[-1]) if ssr != sr else 0
            wf = torch.cat([wf[:, wf.shape[-1] - h:], wf, wf[:, :h]], -1) if h else wf
        if ssr != sr:
            import torchaudio
            wf = torchaudio.functional.resample(wf, ssr, sr)
            if loops:
                h = round(h * sr / ssr)
                wf = wf[:, h:wf.shape[-1] - h]
        if wf.shape[0] != out.shape[1]:
            wf = wf.mean(0, keepdim=True).expand(out.shape[1], -1)
        own = gated_db(wf, sr)
        if own is None:
            print(f"{tag} mix: audio {n} is all but silent; left out")
            continue
        S = lambda f: round((f - shift) * spf)   # a frame of the whole timeline -> a sample of this take
        gain = torch.full((T,), float("-inf"))   # in dB under the scene; -inf where the sound isn't playing
        def put(a, b, v):   # gain over samples a..b of the take (either may fall outside it); v a value or a ramp
            lo, hi = max(0, a), min(T, b)
            if hi > lo:
                gain[lo:hi] = v if not torch.is_tensor(v) else v[lo - a:hi - a]
        runs, s0, cur, pos, till = [], None, None, 0, None   # till: a looped one's (last sample, samples it fades over)
        for what, db, g0, a, *lp in evs:
            g0, a = S(g0), S(a)
            if what == "start":
                if s0 is not None:
                    put(pos, a, cur)
                    runs.append((s0, a, till))
                s0, cur, pos, till = a, db, a, (S(lp[0][0]), round(lp[0][1] * spf)) if lp else None
                continue
            if s0 is None:
                continue
            put(pos, g0, cur)
            new = db if what == "level" else -60.0
            if a > g0:
                put(g0, a, torch.linspace(cur, new, a - g0))
            if what == "stop":
                runs.append((s0, a, till))
                s0, pos = None, a
                continue
            cur, pos = new, a
        if s0 is not None:
            put(pos, T, cur)
            runs.append((s0, T, till))
        laid = []
        for r0, r1, till in runs:   # each run plays the sound from its own start
            lo, hi = max(0, r0), min(T, r1, till[0] if till else r0 + wf.shape[-1])
            if hi <= lo:
                continue
            lin = 10 ** ((gain[lo:hi] + scene - own) / 20)
            lin[torch.isinf(gain[lo:hi])] = 0
            if env is not None:
                lin = lin * env[lo:hi]
            if till:   # round and round, in and out at equal power, so two that overlap by their fades pass into each other
                t, over = torch.arange(lo, hi), min(till[1], (till[0] - r0) // 2)
                if over > 0:
                    lin = lin * torch.sin((torch.minimum(t - r0, till[0] - 1 - t).float() / over).clamp(0, 1) * math.pi / 2)
                out[0, :, lo:hi] += wf[:, (t - r0) % wf.shape[-1]] * lin
            else:
                out[0, :, lo:hi] += wf[:, lo - r0:hi - r0] * lin
            laid.append(f"{lo / sr:.2f}s" + (f" to {hi / sr:.2f}s, looped" if till else ""))
        if laid:
            print(f"{tag} mix: audio {n} under the take from {', '.join(laid)}, the take at {scene:.1f} dB, "
                  f"audio {n} at {own:.1f} dB, set {evs[0][1]:+g} dB under it" + (" (levels change along the take)" if len(evs) > 1 else ""))


def sound_slice(sound, f0, n, loop_frames=None):
    """The sound from video frame f0, n frames long, as an AUDIO dict. loop_frames: the sound is read as exactly
    that long and looping, the way the reference video it belongs to is. Without it the sound simply ends:
    a stretch that starts after the end (or with under SOUND_MIN of it left) is None, one that runs past the end
    comes back shorter."""
    wf, sr = sound["waveform"][:1], sound["sample_rate"]  # one sound, as Comfy's own reference encode takes it
    s0, s1 = round(f0 / FPS * sr), round((f0 + n) / FPS * sr)
    if loop_frames:
        L = round(loop_frames / FPS * sr)
        wf = wf[..., :L]
        if wf.shape[-1] < L:
            wf = torch.nn.functional.pad(wf, (0, L - wf.shape[-1]))
        return {"waveform": wf[..., torch.arange(s0, s1) % L].clone(), "sample_rate": sr}
    if wf.shape[-1] - s0 < SOUND_MIN * sr:
        return None
    if s0 < 0:   # starts before the sound does: silence until it does
        return {"waveform": torch.nn.functional.pad(wf[..., :max(0, s1)], (-s0, 0)).clone(), "sample_rate": sr}
    return {"waveform": wf[..., s0:s1].clone(), "sample_rate": sr}


# ---------------------------------------------------------------- the run

def run_timeline(model, clip, vae, audio_vae, timeline, prompt, beat, shot_frames, bridge_frames, width, height,
                 steps, sampler_name, scheduler, seed, ref_image_size, pin_mode="mask", audio="generate",
                 audio_2=None, ref_audio_2=None, sound=None, volume=None,
                 upscale_pass=False, upscale_megapixels=1.5, upscale_steps=2, upscale_denoise=0.4,
                 frame_labels=False, pictures=(), ref_video=None, ref_audio=None,
                 solo=None, extra_notes=(), hold=(PIN, 0), piece_cache=None, stream_to=None, report=None,
                 keystone=False, mods=None, stack_pictures="every 4th", cond_tag=None, progress=None,
                 same_seed=False, frame_pins=None, source_video=None, source_mask=None, source=None,
                 model_kind=None, eta=None, s_noise=None, pin_hold=None, pin_hold_sound=None, upscaler=None,
                 control_video=None, lock=None, upscale_model=None, runup=17, bridge_color=True,
                 names_only=False, refs=None, own_model=None, mod_groups=None, film=None):
    # mod_groups: the stack by name (rolling_refmods.groups), for the RefMods cards name: see set_mods.
    # own_model: a function handed a piece's own settings ({"loras", "shift", "audio_shift"}, see read_own) that
    # returns the model that piece is sampled with: the take's chain with those LoRAs at those strengths, those
    # shifts. A piece with own LoRAs or shifts and no such function is refused.
    # runup: frames every shot after the first renders ahead of the ones that are shown (0 or a multiple of 17).
    # bridge_color: ease each bridge's free frames onto the colours of its two shots, after decoding.
    # pin_mode: how a bridge holds its shots, mask or keyframe (read_bridge_method).
    # control_video, lock: a control video for Comfy's Fun ControlNet, and its setting. See "the structure lock" above.
    # eta, s_noise, pin_hold, pin_hold_sound, upscaler: see "the dials" above. None = nothing said.
    # model_kind: reference | image, which Comfy node builds every piece's conditioning. See "the model kind" above.
    # source_video, source_mask, source: a video the take is built on, the mask of an edit, and what the video is
    # for (off | pins | continue N | edit ...). See "the source video" above.
    # audio: generate | reference | source | copy, what ref_audio is for. audio_2: off | reference | source | copy,
    # what ref_audio_2 is for. sound: on / off, whether the file gets sound. See "sound" above.
    # frame_pins: the run's pins (storyboard.read_pins has the form), for a timeline handed over as data. A
    # timeline the storyboard box built already carries them on its shots, and gets None here. See plan_pins.
    # same_seed: every piece that has no seed of its own renders on the run's seed (no counting up per piece).
    # progress: a function handed a dict as the take moves along: once {"event": "pieces", "pieces": [...],
    # "upscale": bool} before anything renders (each piece with "cached": [first stage, upscale] already in the cache), then {"piece": i, "stage": "lo" | "hi", "state": "rendering" |
    # "done" | "cached", "seconds": the sampling steps alone} per piece. If it raises, a line is printed and the
    # render goes on.
    # stack_pictures: how many pictures of a RefMod made from several the text encoder is shown ("every 4th" is
    # the pack's own default, "all" is every one). The model itself always gets all of them.
    # cond_tag: anything else that makes a piece a different piece and that the objects handed in don't show
    # (stack_pictures other than the default, how much of a LoRA reaches the sound). It goes into every piece's
    # cache fingerprint. The text encoder and the VAEs need no tag: their weights are fingerprinted here.
    # mods: a RefMod bundle (rolling_refmods). None = Comfy's own Reference to Video encodes every piece, as
    # always. A bundle, even an empty one, = the Fantastic pack's RefMod Text Encode does, so an arm with its
    # RefMods switched off is encoded the same way as the arms it is compared with.
    # keystone: shot 1's first frame is written into frame 0 of every later shot and locked (roycho87's Geiru
    # Keystone, here on fresh shots). That frame sits in the shot's run-up, so it is never shown. It gives a
    # shot rendered on its own the place and framing of shot 1 without another reference picture. A shot's own line can
    # name another shot before it (keystone 3), or none. A later shot framed like
    # the picture shot 1 is framed like (pin ... start) starts on the keystone too; that picture is then how it is framed.
    # piece_cache: None = on, False = render everything fresh and save nothing.
    # stream_to: write the finished video straight to this mp4 (what comes back is then the small proxy).
    # report: a dict that is filled with what was made (frames, size, file, pieces, what came from the cache).
    # names_only: render nothing, return each piece's cache names: {"upscale", "cache": on or off, "pieces": [{"name",
    # "kind", "frames", "render", "lo", "hi"}]}. What it costs is what a take does before its first piece renders.
    import sys

    import comfy.model_management
    import comfy.nested_tensor
    import comfy.sample
    import comfy.samplers
    import comfy.utils
    import folder_paths
    import latent_preview
    import node_helpers
    import nodes
    from comfy.ldm.minimax.model import FRAME_RESCALE
    from comfy_extras.nodes_audio import VAEEncodeAudio, vae_decode_audio
    from comfy_extras.nodes_custom_sampler import Guider_Basic
    from comfy_extras.nodes_minimax_h3 import MiniMaxH3ImageToVideo, MiniMaxH3ReferenceToVideo

    NT = comfy.nested_tensor.NestedTensor
    tag = "[H3 Rolling Timeline]"
    audio, sound = read_sound_setting(audio, sound)
    sounds = [ref_audio, ref_audio_2]
    sv = read_source(source, source_video, source_mask)
    roles = sound_roles(audio, audio_2, ref_audio is not None, ref_audio_2 is not None, ref_video is not None,
                        source_video is not None)
    audio_2 = {None: "off", "clip": "source"}.get(roles[1], roles[1])
    kind = read_kind(model_kind)
    image = kind == "image"
    dials = sampler_dials(sampler_name, eta, s_noise)
    holds = read_holds(pin_hold, pin_hold_sound)
    up_kind = read_upscaler(upscaler)
    had_video, had_mods, wired_roles = ref_video is not None, bool(mods), roles
    # refs: the videos and sounds out of the media loader (see "videos and sounds out of the media loader")
    refs = refs if refs and (refs.get("videos") or refs.get("sounds")) else None
    shape = refs_shape(refs)
    if image:  # no references: see set_kind for the plan's line about what is left out
        roles, ref_video, mods = kind_roles(kind, roles), None, None
    cp = next((k for k, r in enumerate(roles) if r == "copy"), None)   # which sound is the take's own, if one is
    src = next((k for k, r in enumerate(roles) if r == "source"), None)
    clip_k = next((k for k, r in enumerate(roles) if r == "clip"), None)  # which is the source video's own sound
    pin_mode = read_bridge_method(pin_mode)
    runup = int(runup)
    if runup % 17 or runup < 0:
        raise ValueError(f"runup {runup}: it has to be a multiple of 17 frames (H3's block size) so the pins line up")
    pieces, notes = parse_timeline(timeline, prompt, beat, shot_frames, bridge_frames)
    set_mods(pieces, mods, mod_groups)
    if mods is not None:   # the run's own: what every piece is handed. A card's are on its pieces (p["mrows"])
        mods = [(m, x) for m, x in mods if rolling_refmods.label(m).lower() not in {str(n).lower() for p in pieces for n in (p["mods_owned"] or ())}]
    keystone = set_keystone(pieces, keystone)
    notes = list(extra_notes) + notes
    slot_at = [n + 1 for n, x in enumerate(pictures) if x is not None]  # loaded picture k is slot slot_at[k]
    P = len(pieces)
    N = sum(p["kind"] == "shot" for p in pieces)
    hold, drop, pin_mode = set_holds(pieces, hold, pin_mode)
    sv = set_source(pieces, frame_pins, sv, source_mask is not None,
                    (read_lock(lock, control_video, source_video) or {}).get("from") == "source")
    edit = sv is not None and sv["mode"] == "edit"
    # the sound that is held from the first frame: a copied one, or under an edit the source video's own
    hk = cp if cp is not None else clip_k if edit else None
    copied = sounds[hk] if hk is not None else None
    def ref_sound(n, where):
        """The media loader's sound n, by its own numbering (ref_sounds)."""
        items = ref_sounds(shape)
        if not refs or not 1 <= n <= len(items):
            raise ValueError(f"{where}: audio {n} is asked for and the media loader has " + (f"{len(items)} sound(s)" if items else "no sounds"))
        kind_, j = items[n - 1]
        return refs["tracks"][j] if kind_ == "t" else refs["sounds"][j]

    def snd_key(x):
        return [_tensor_id(x["waveform"]), x["sample_rate"]]

    pin_lines = plan_pins(pieces, frame_pins, slot_at, sv=sv, wired=[x is not None for x in sounds], shape=shape,
                          vlens=[int(v.shape[0]) for v in refs["videos"]] if refs else [])
    pin_lines += set_kind(pieces, kind, runup, slot_at, had_video, wired_roles, had_mods)
    check_lengths(pieces)
    check_post(pieces)
    starts, F = layout(pieces)
    w, h = max(32, int(width) // 32 * 32), max(32, int(height) // 32 * 32)
    na = round(PIN * FRAME_RESCALE)
    _T[0] = 0.0
    _mark("start")

    def placed_sounds(i, p, own):
        """The copied sounds of a piece where there are several, or one that starts partway or at another level: laid
        into one sound the piece long, each from its own frame of the film, and p["locks"], the frames of the render
        they fill. Those are held (sounded) and H3 makes the sound of the rest. Past full scale where they add up, the
        peaks are rounded off. A shot's hidden start is held silent up to what plays there, as it is without them.
        quiet: all of it is held, silent where nothing plays (a bridge: what it draws itself, its ends are its shots')."""
        import torchaudio
        at = []
        for c in own:
            snd, o, skip = ref_sound(c["audio"], p["name"]), c.get("origin", i), int(c.get("skip") or 0)
            key = [snd_key(snd), skip] if skip else snd_key(snd)
            if skip:   # its own first frames left out
                snd = dict(snd, waveform=snd["waveform"][..., round(skip / FPS * snd["sample_rate"]):])
            f = (0 if c.get("from") == "take" else starts[o] + (pieces[o]["hin"] if pieces[o]["kind"] == "bridge" else 0)) + int(c.get("at") or 0) - p["astart"]
            n = snd["waveform"].shape[-1] / snd["sample_rate"] * FPS
            if f < p["render"] and f + n > 0.5:
                at.append((snd, f, n, float(c.get("db") or 0), key))
        p["cat"], p["locks"] = 0, []
        if not at and not p.get("quiet"):   # none of them sounds here: H3 makes all of this piece's
            p["cps"], p["cpid"] = None, None
            return
        sr = max((int(snd["sample_rate"]) for snd, *_ in at), default=48000)
        buf = torch.zeros(1, 2, math.ceil((p["render"] + 4) / FPS * sr))   # a little past the end: fitted fills out whole latents
        for snd, f, n, db, _ in at:
            wf = snd["waveform"][:1].float()
            if int(snd["sample_rate"]) != sr:
                wf = torchaudio.functional.resample(wf, int(snd["sample_rate"]), sr)
            wf = wf[:, :2] if wf.shape[1] >= 2 else wf.expand(-1, 2, -1)
            s0 = round(f / FPS * sr)
            a, b = max(0, s0), min(buf.shape[-1], s0 + wf.shape[-1])
            if b > a:
                buf[..., a:b] += wf[..., a - s0:b - s0] * 10 ** (db / 20)
            p["locks"].append((max(0.0, f), min(float(p["render"]), f + n)))
        if len(at) > 1 or at and at[0][3] > 0:   # a recording alone, at its own level or under it, is left exactly as it is
            over = buf.abs() > 0.95
            buf[over] = torch.sign(buf[over]) * (0.95 + 0.05 * torch.tanh((buf[over].abs() - 0.95) / 0.05))
        if p["lead"] and p["kind"] == "shot":
            p["locks"].append((0.0, float(p["lead"])))
        if p.get("quiet"):
            p["locks"].append((float(p["hin"]), float(p["render"] - p["hout"])) if p["kind"] == "bridge" else (0.0, float(p["render"])))
        p["cps"] = {"waveform": buf, "sample_rate": sr}
        p["cpid"] = [[key, f, db] for _, f, _, db, key in at] + [["placed", p["lead"]] + (["quiet"] if p.get("quiet") else [])]

    # Run-up. H3 doesn't always start a clip in motion: the first few frames of a shot can hesitate (a held
    # frame at 0->1, sometimes again at 5->6), which nobody sees at the head of a standalone clip but which
    # is exactly what a bridge is asked to arrive on. With a run-up, each shot after the first renders that
    # many extra frames at its start, the bridge arrives on the frames right after them (the shot in full
    # motion, same as the frames a bridge leaves from), and the run-up is never shown.
    # A piece's "frames" stays the length that is shown; "render" is what H3 makes.
    for i, p in enumerate(pieces):
        p["lead"] = head_handle(p, i == 0, runup)  # its name, number and seed place: see number()
        p["render"] = p["frames"] + p["lead"]
        for g in p["fpins"]:
            if g.get("start"):   # counted from the first frame shown, as every pin is
                g["frame"] = -p["lead"]
        # The reference video is read as a source as long as the whole timeline, looping if it is shorter:
        # each piece gets the frames that fall where it sits (its run-up included). A looping motion
        # reference (a run cycle) then drives every piece at one pace and in step with its neighbours.
        p["vstart"] = (starts[i] - p["lead"]) % ref_video.shape[0] if ref_video is not None else 0
        # copy: the sound runs along the timeline from its first frame, so a piece's stretch starts where its
        # render does (a later shot's run-up included) and joins line up with the neighbours' stretches
        p["astart"] = starts[i] - p["lead"]
        # what is held as this piece's sound, and where in it the piece's render starts (p["cat"], in frames): the
        # sound copied by setting, along the timeline; or a sound out of the media loader that the storyboard
        # copies, along the whole take the same way ("take") or into one shot from the sound's own start ("shot",
        # the shot's hidden run-up left silent ahead of it)
        p["cps"], p["cat"], p["cpid"], p["locks"] = copied, p["astart"], None, None
        own = p.get("copy") or ([] if p.get("quiet") else None)
        if own is not None:   # under model kind = image too: a copied sound is held, not handed over as a reference
            if copied is not None:
                raise ValueError(f"{p['name']}: the storyboard " + (f"copies audio {own[0]['audio']} into it" if own else "says copied only") + ", and "
                                 + ("a sound is already copied by the audio setting" if cp is not None else
                                    "an edit already holds the source video's own sound") + ": a piece has one sound")
            if p.get("quiet") or len(own) > 1 or own[0].get("at") or own[0].get("db") or (own[0].get("from") != "take" and pieces[own[0].get("origin", i)]["kind"] == "bridge"):
                placed_sounds(i, p, own)
                p["snd"] = sound_slice(p["cps"], 0, p["render"]) if p["cps"] is not None else None
                own = None
        if own:   # one sound from a shot's first frame, or the take's
            own = own[0]
            snd = ref_sound(own["audio"], p["name"])
            if own.get("from") == "take":
                p["cps"], p["cpid"] = snd, [snd_key(snd), "take"]
            elif own.get("skip"):   # the same, from partway into the sound: what this piece renders falls here in it
                at = p["astart"] - starts[own.get("origin", i)] + int(own["skip"])
                quiet = torch.zeros(snd["waveform"].shape[:-1] + (round(max(0, -at) / FPS * snd["sample_rate"]),), dtype=snd["waveform"].dtype)
                p["cps"] = {"waveform": torch.cat([quiet, snd["waveform"]], -1), "sample_rate": snd["sample_rate"]} if at < 0 else snd
                p["cat"], p["cpid"] = max(0, at), [snd_key(snd), "shot", max(0, -at)]
            else:   # from the shot that named it (its hidden run-up silent ahead of the sound), on through later pieces
                o = own.get("origin", i)
                lead_o = pieces[o]["lead"]
                quiet = torch.zeros(snd["waveform"].shape[:-1] + (round(lead_o / FPS * snd["sample_rate"]),),
                                    dtype=snd["waveform"].dtype)
                p["cps"] = {"waveform": torch.cat([quiet, snd["waveform"]], -1), "sample_rate": snd["sample_rate"]}
                p["cat"] = p["astart"] - pieces[o]["astart"]
                p["cpid"] = [snd_key(snd), "shot", lead_o]
        if p["locks"] is None:
            p["snd"] = sound_slice(p["cps"], p["cat"], p["render"]) if p["cps"] is not None else None
        # roll: a loader sound running along the take from the take's start or from the shot that named it. This
        # piece is handed the stretch that goes with the frames it renders, its run-up and held frames included,
        # in place of the whole sound: a plain reference, which the words say what to do with. From a shot, the
        # sound starts on that shot's first frame on screen, as a copied one does: its hidden run-up is silent
        p["rolled"] = {}
        for j, o, n in ([] if image else p.get("roll") or ()):
            o0 = 0 if o == "take" else starts[o]
            if not refs or j >= len(refs["sounds"]):
                raise ValueError(f"{p['name']}: roll audio {n}: the media loader has no such sound")
            off = p["astart"] - o0
            sl = sound_slice(refs["sounds"][j], off, p["render"])
            if sl is None:
                raise ValueError(f"{p['name']}: roll audio {n} has run out by here. Put -audio {n} on this piece's line "
                                 "(or the shot before it), or load a longer sound")
            p["rolled"][j] = (sl, off, n)
        # a loader video running along from the shot that named it: this piece's stretch starts where its render
        # does, counted from that shot's first frame on screen (its hidden run-up gets the video's first frame)
        p["vrolled"] = {}
        for j, o, n, *skip in ([] if image else p.get("vroll") or ()):   # skip: the frame of the video it started from
            if not refs or j >= len(refs["videos"]):
                raise ValueError(f"{p['name']}: roll video {n}: the media loader has no such video")
            p["vrolled"][j] = p["astart"] - starts[o] + sum(skip)
        for k in ("guide", "pedit"):
            if p.get(k):
                if not refs or p[k]["video"] >= len(refs["videos"]):
                    raise ValueError(f"{p['name']}: {'guide' if k == 'guide' else 'edit'} video {p[k]['n']}: the media loader has no such video")
                p[k] = dict(p[k], off=p["astart"] - starts[p[k]["origin"]] + int(p[k].get("from") or 0))

    ve = None
    if any(p.get("pedit") for p in pieces):
        ve = rolling_refmods.video_edit()
        for p in pieces:
            if p.get("pedit") and p.get("key"):
                p["key"] = False
                notes.append(f"keystone: left off on {p['name']}, a remake of its stretch of video {p['pedit']['n']}")
    if edit:
        # the take's size is the source video's shape at the node's pixel count (never enlarged), as the Fantastic
        # pack sizes an edit; every piece is the same size because every piece is cut from the one video
        check_edit(pieces, sv, source_mask, runup, F, roles)
        ve = rolling_refmods.video_edit()
        w, h, _ = ve.budget_size(source_video.shape[2], source_video.shape[1], w, h)
        if keystone:
            keystone = any(p.update(key=False) for p in pieces)
            notes.append("keystone: left off, an edit already holds every shot to the source video")

    lk = read_lock(lock, control_video, source_video)
    check_lock(lk, up_kind, upscale_pass)
    ctrl = lock_checks = lock_preview = None
    if lk is not None:
        if progress is not None and not names_only:   # drawn here when no plan drew it already: tracking can take minutes
            try:
                progress({"event": "doing", "what": "lock"})
            except Exception:
                pass
        ctrl, lock_checks, lock_preview = lock_control(lk, control_video, source_video)
        if ctrl.shape[0] < F:
            notes.append(f"structure lock: the control video is {ctrl.shape[0]} frames and the take is longer; its last "
                         "frame is held from there on")

    def ctrl_part(p):
        """The stretch of the control video that goes with this piece, held on its last frame past its end."""
        idx = torch.arange(p["astart"], p["astart"] + p["render"]).clamp(0, ctrl.shape[0] - 1)
        seg = ctrl[idx][..., :3]
        return seg.float() / 255 if seg.dtype == torch.uint8 else seg

    def stretch(frames, off, n):
        """n frames of a video from its frame off on, held on its first frame before it and its last after it."""
        N = int(frames.shape[0])
        if 0 <= off and off + n <= N:
            return frames[off:off + n]   # no copy
        a = min(max(off, 0), N - 1)
        x = frames[a:max(a + 1, min(off + n, N))]
        ahead = min(n - x.shape[0], max(0, -off))
        return torch.cat([x[:1].expand(ahead, *x.shape[1:]), x, x[-1:].expand(n - x.shape[0] - ahead, *x.shape[1:])])

    def whole(frames):
        """Every frame of a video handed over whole, read now if it is one read by the stretch."""
        return frames if torch.is_tensor(frames) else frames[0:frames.shape[0]]

    def snd_stretch(snd, off, n):
        """n frames' worth of a sound from video frame off, with silence ahead of its start; None where it has ended."""
        if snd is None:
            return None
        if off >= 0:
            return sound_slice(snd, off, n)
        sr, quiet = snd["sample_rate"], round(-off / FPS * snd["sample_rate"])
        rest = sound_slice(snd, 0, n + off) if n + off > 0 else None
        z = torch.zeros(snd["waveform"].shape[:-1] + (quiet,), dtype=snd["waveform"].dtype)
        return {"waveform": torch.cat([z, rest["waveform"]], -1) if rest is not None else z, "sample_rate": sr}

    # A loader video that runs along (handed over by the stretch, remade around someone, steering as a guide) is
    # prepared once and kept across the run's takes (one that is read by the stretch is prepared by the stretch too): at the size Comfy's H3 node brings a reference video to anyway
    # (its own canvas rule and resize, so H3 is handed what it was handed before), and for an edit or a guide cut
    # about its centre to the take's shape. Who an edit makes again is followed at the take's size. A 4K clip is
    # never held, copied or followed at 4K.
    prep = _LOCK_MEMO.setdefault("prepared", {})

    def vkey(j):
        v = refs["videos"][j]
        return ("v", _tensor_id(v))

    def kept(key, make):
        if key not in prep:
            while len(prep) >= 6 and (len(prep) >= 24 or any(torch.is_tensor(x) for t in prep.values() for x in t)):   # one clip's copies; an older clip's go
                for x in prep.pop(next(iter(prep))):
                    if hasattr(x, "close"):
                        x.close()
            if key[2] in ("guide", "edit"):   # these may draw on disk
                sweep_drawn()
            prep[key] = make()
        return prep[key]

    def worked(v, size, fn, name, keep=False):
        """Every frame of v through fn (frames -> frames of that size): made now for one in memory, by the stretch for one read that way."""
        N, step = int(v.shape[0]), max(24, 1_500_000_000 // (int(v.shape[1]) * int(v.shape[2]) * 3))   # frames held at a time as the file has them
        raw = getattr(v, "u8", None)

        def part(a, b):
            return torch.cat([fn(raw(k, min(b, k + step)) if raw else v[k:min(b, k + step)]) for k in range(a, b, step)])
        if torch.is_tensor(v):
            return part(0, N)
        return _Worked((N, *size), part, [name, v.file_id], keep)

    def smaller(ch, cw):
        """Frames brought down to ch x cw on the card, by area."""
        dev = comfy.model_management.get_torch_device()

        def f(x):
            over = 255 if x.dtype == torch.uint8 else 1
            return torch.cat([torch.nn.functional.interpolate(x[k:k + 8, ..., :3].to(dev).movedim(-1, 1).float() / over, size=(ch, cw), mode="area")
                              .clamp(0, 1).movedim(1, -1).cpu() for k in range(0, x.shape[0], 8)])
        return f

    def as_floats(x):
        return x[..., :3].float() / 255 if x.dtype == torch.uint8 else x

    def canvas(j):
        """Loader video j at the size Comfy's H3 node brings a reference video to (its own canvas rule): (frames,
        their fingerprint). Brought down on the card by area (the node's own lanczos runs on the CPU: 33 s for 211
        frames of 4K); the node's resize then has nothing left to do."""
        def make():
            from comfy_extras import nodes_minimax_h3 as nm
            v = refs["videos"][j]
            vh, vw = int(v.shape[1]), int(v.shape[2])
            cw, ch = nm.adapt_canvas(vw, vh)
            if vw * vh > cw * ch:
                v = worked(v, (ch, cw, 3), smaller(ch, cw), "canvas")
            return v, _tensor_id(v)
        return kept(vkey(j) + ("canvas",), make)

    def sized(j, short):
        """Loader video j with its short edge at `short` (rounded to 32 as H3's node rounds a reference video; never
        enlarged past the size the node would give it): (frames, fingerprint)."""
        def make():
            v = canvas(j)[0]
            vh, vw = int(v.shape[1]), int(v.shape[2])
            if min(vh, vw) <= short:
                return canvas(j)
            ch, cw = (short, vw * short / vh) if vh <= vw else (vh * short / vw, short)
            ch, cw = max(32, round(ch / 32) * 32), max(32, round(cw / 32) * 32)
            v = worked(refs["videos"][j], (ch, cw, 3), smaller(ch, cw), "sized")
            return v, _tensor_id(v)
        return kept(vkey(j) + ("sized", short), make)

    def handed(p, v):
        """Loader video v as piece p hands it to H3: at its own size if it has one, else as loaded."""
        short = (p.get("vsize") or {}).get(v)
        return sized(v, short)[0] if short else None

    def shaped(j):
        """Loader video j at that size, cut about its centre to the take's shape: (frames, fingerprint)."""
        def make():
            v = canvas(j)[0]
            hh, ww = int(v.shape[1]), int(v.shape[2])
            x0 = y0 = 0
            cw, ch = ww, hh
            if ww * h > hh * w:
                cw = max(1, round(hh * w / h)); x0 = (ww - cw) // 2
            elif ww * h < hh * w:
                ch = max(1, round(ww * h / w)); y0 = (hh - ch) // 2
            v = worked(v, (ch, cw, 3), lambda x: as_floats(x[:, y0:y0 + ch, x0:x0 + cw]).contiguous(), ["shaped", y0, x0], keep=True)
            return v, _tensor_id(v)
        return kept(vkey(j) + ("shaped", w, h), make)

    def clip_frames(g):
        """The frames a clip pin locks on: the source video's, or a loader video's."""
        v = refs["videos"][g["vid"]] if "vid" in g else source_video
        return v[g["clip"][0]:g["clip"][0] + g["clip"][1]]

    def guide_part(p):
        """A piece's own structure guide: its stretch of the guide's control video, 0..1. The control video is made
        once per video and way: the video itself, its edges, or its edges with the people in it blanked out."""
        return stretch(guide_video(p["guide"])[0], p["guide"]["off"], p["render"]).float() / 255

    def guide_video(gd):
        """The control video a guide steers by, made once per video and way: (uint8 frames, fingerprint)."""
        def make():
            from . import rolling_core
            src, src_id = shaped(gd["video"])
            size = (int(src.shape[1]), int(src.shape[2]), 3)
            if gd["how"] == "as is":
                ctrl = worked(src, size, lambda x: (x[..., :3].float().clamp(0, 1) * 255).round().to(torch.uint8), "guide", keep=True)
            elif gd["how"] == "edges":
                ctrl = worked(src, size, rolling_core.edges_of, "edges", keep=True)
            else:
                disk, _ = rolling_core._build_control(src, {"track": "person", "grow": 40, "max_objects": 2})
                if torch.is_tensor(src):
                    ctrl = disk[:]   # as long as its clip, which is in memory whole as well: kept beside it
                    disk.close()
                else:
                    ctrl = _Worked((int(src.shape[0]), *size), lambda a, b: disk[a:b], ["edges, people free", src_id], True, disk)
            return ctrl, _tensor_id(ctrl)
        return kept(vkey(gd["video"]) + ("guide", w, h, gd["how"]), make)

    def edits(i):
        """Is piece i an edit: the whole take's (source = edit), or its own (a loader video remade around who it names)."""
        return i is not None and (edit or bool(pieces[i].get("pedit")))

    def pastes(i):
        return edits(i) and (sv["paste"] if edit else True)

    def eset(i):
        """How piece i's edit mask is shaped: (grow, feather, invert): the source setting's, or its own edit's (a
        storyboard's mask shape, as the media loader's mask window has them)."""
        if edit:
            return (sv["grow"], sv["feather"], sv["invert"])
        pe = pieces[i].get("pedit") or {}
        return (int(pe.get("grow", 16)), int(pe.get("feather", 0)), bool(pe.get("invert", False)))

    def hidden_ref(i, frames):
        """Piece i's stretch of the video its own edit remakes, as H3 is shown it: with the area made again hidden
        the way the media loader's hide does it (blurred, a negative, or both; the Fantastic pack's own function), so
        what is replaced doesn't creep back in. frames: that stretch at the size it is handed. None: nothing hidden."""
        pe = pieces[i].get("pedit") or {}
        if pe.get("hide", "off") not in ("blur", "invert", "blur_invert"):
            return None
        grow, _, invert = eset(i)
        sv_, m = shaped(pe["video"])[0], ex_mask(i)
        cv_ = canvas(pe["video"])[0]
        full = torch.zeros((m.shape[0], cv_.shape[1], cv_.shape[2]))   # the mask over the whole frame: the take's shape is cut about its centre
        y0, x0 = (cv_.shape[1] - sv_.shape[1]) // 2, (cv_.shape[2] - sv_.shape[2]) // 2
        full[:, y0:y0 + sv_.shape[1], x0:x0 + sv_.shape[2]] = m.float()   # followed on the shaped frames, at their size
        obj, _ = ve.shape(full, full.shape[0], full.shape[2], full.shape[1], grow, invert, 0)
        return ve.hide_area(frames, obj, None, frames.shape[2], frames.shape[1], invert, pe["hide"], float(pe.get("blur", 24)))

    def own_edit(j, track):
        """Loader video j shaped to the take, and the masks of who an edit of it makes again: (frames, masks, fingerprint)."""
        def make():
            from . import rolling_core
            v, vid = shaped(j)
            F_ = torch.nn.functional
            small = worked(v, (h, w, 3), lambda x: torch.cat([F_.interpolate(x[k:k + 16, ..., :3].float().movedim(-1, 1), size=(h, w), mode="area").movedim(1, -1)
                                                              for k in range(0, x.shape[0], 16)]), "followed")   # followed at the take's size

            def full(m):
                return torch.cat([F_.interpolate(m[k:k + 32, None].float(), size=tuple(v.shape[1:3]), mode="bilinear", align_corners=False)[:, 0]
                                  for k in range(0, m.shape[0], 32)]).clamp(0, 1)
            if torch.is_tensor(v):
                return v, full(rolling_core._track_people(small, {"track": track, "max_objects": 2})[0]), [vid, track]
            N, lost = int(v.shape[0]), 0   # the masks at the size they were followed at, on disk
            disk = rolling_core.DiskFrames(os.path.join(royale_config.cache_dir("lock"), f"{time.time_ns():x}.npy"), N, h, w, 1)
            try:
                for a, m in rolling_core._track_windows(small, {"track": track, "max_objects": 2}):
                    disk.put(a, (m.clamp(0, 1) * 255).round().to(torch.uint8)[..., None])
                    lost += int((m.flatten(1).amax(1) == 0).sum())
            except BaseException:
                disk.close()
                raise
            if lost:
                print(f"[H3 Rolling] tracking '{track}': nobody found in {lost} of {N} frames")
            return v, _Worked((N, *v.shape[1:3]), lambda a, b: full(disk[a:b][..., 0].float() / 255), ["mask", vid, track], True, disk), [vid, track]
        return kept(vkey(j) + ("edit", w, h, track), make)

    def ex_frames(i):
        """The frames piece i's edit starts from: its stretch of the source video, or of its own loader video."""
        p = pieces[i]
        if edit:
            return stretch(source_video, p["astart"], p["render"]) if p["astart"] < 0 else source_video[p["astart"]:p["astart"] + p["render"]]
        return stretch(own_edit(p["pedit"]["video"], p["pedit"]["track"])[0], p["pedit"]["off"], p["render"])

    def ex_mask(i):
        p = pieces[i]
        if edit:
            return mask_part(p)
        return stretch(own_edit(p["pedit"]["video"], p["pedit"]["track"])[1], p["pedit"]["off"], p["render"])

    cur = {"i": None}  # the piece being rendered: sample() asks model_of for its model. Nothing else is named cur: a shot's
    # result under this name had the bridge's number written into it, and was put back from the source as the bridge

    def model_of(i):
        """The model piece i is sampled with: under a lock, a copy patched with the control net and the piece's own
        stretch of the control video (Comfy's own Apply node); otherwise the model as handed in."""
        from comfy_extras.nodes_minimax_h3 import MiniMaxH3FunControlNetApply
        if i is not None and pieces[i].get("guide"):   # its own guide, in place of the take's lock
            gd = pieces[i]["guide"]
            out = MiniMaxH3FunControlNetApply.execute(model=M(i), model_patch=lock_patch(), vae=vae, strength=gd["strength"],
                                                      start_percent=0.0, end_percent=1.0, control_video=guide_part(pieces[i]))
            return (getattr(out, "args", None) or out.result)[0]
        if lk is None or i is None:
            return M(i)
        out = MiniMaxH3FunControlNetApply.execute(model=M(i), model_patch=lock_patch(), vae=vae, strength=lk["strength"],
                                                  start_percent=lk["start"], end_percent=lk["end"],
                                                  control_video=ctrl_part(pieces[i]))
        return (getattr(out, "args", None) or out.result)[0]

    def fitted(snd, f0, n):
        """The sound from video frame f0, n frames of it, at the audio VAE's rate and a whole number of latents
        long, or None where it has ended. Comfy's VAE encode crops whatever isn't a whole number of latents (800
        samples at 32 kHz) off BOTH ends of what it is given, so a stretch of an odd length would lose up to 12 ms
        from its front and play that much early (measured: a 56-frame shot, 4.2 ms). So the stretch is brought to
        the VAE's rate here and filled out to whole latents: with the sound that follows it where there is some,
        with silence where the sound has ended."""
        import comfy.audio
        rate = int(getattr(audio_vae, "audio_sample_rate", 32000))
        hop = int(getattr(audio_vae, "downscale_ratio", 800))
        more = sound_slice(snd, f0, n + math.ceil(hop / rate * FPS) + 1)
        if more is None:
            return None
        wf, sr = more["waveform"], more["sample_rate"]
        if sr != rate:
            wf = comfy.audio.resample(wf, sr, rate)
        wf = wf[..., :-(-round(n / FPS * rate) // hop) * hop]
        if wf.shape[-1] % hop:
            wf = torch.nn.functional.pad(wf, (0, hop - wf.shape[-1] % hop))
        return {"waveform": wf, "sample_rate": rate}

    gridded = {}  # a latent's sound, decoded once: (its data, shape) -> (latent, waveform)

    def on_grid(sound_lat, t0, steps):
        """`steps` audio latents of a placed piece's sound (sound_lat, its audio latent) from t0 seconds into it, made
        again on another piece's grid: decoded, cut at the exact sample and encoded. An audio latent is 1/40 s and a
        frame 1/24 s, so latents copied across land up to a third of a latent (8 ms) off wherever the stretch
        doesn't start on a multiple of 3 frames; cut from the sound itself it lands where it belongs. A few latents
        of sound on either side go into the encode with it and are dropped, so its edges encode as they do in the
        shot. Decoded without vae_decode_audio's loudness scaling, so the level is the shot's own. None: no sound there."""
        hop = int(getattr(audio_vae, "downscale_ratio", 800))
        key = (sound_lat.data_ptr(), tuple(sound_lat.shape))  # unbind hands out a new view each time; this is its data
        if key not in gridded:
            if len(gridded) > 3:
                gridded.pop(next(iter(gridded)))
            gridded[key] = (sound_lat, audio_vae.decode(sound_lat).movedim(-1, 1).float().cpu())
        wf = gridded[key][1]
        s0 = round(t0 * int(getattr(audio_vae, "audio_sample_rate", 32000)))
        if steps <= 0 or not 0 <= s0 < wf.shape[-1]:
            return None
        pre = min(GRID_CONTEXT, s0 // hop)
        a, b = s0 - pre * hop, s0 + (steps + GRID_CONTEXT) * hop
        seg = wf[..., a:b]
        if seg.shape[-1] < b - a:
            seg = torch.nn.functional.pad(seg, (0, b - a - seg.shape[-1]))
        z = audio_vae.encode(seg.movedim(1, -1))
        return z[..., pre:pre + steps]

    def mask_part(p):
        """The stretch of the edit's mask that goes with this piece: [frames, H, W]."""
        m = source_mask.reshape(-1, source_mask.shape[-2], source_mask.shape[-1]).float()
        return m.expand(p["render"], -1, -1) if m.shape[0] == 1 else stretch(m, p["astart"], p["render"]) if p["astart"] < 0 else m[p["astart"]:p["astart"] + p["render"]]

    def name(i):
        return pieces[i]["name"]

    def pin_of(i):
        """How bridge i holds its ends.
        mask: the ends it holds are the shots' real latents, written in and locked (exact frames, plain cuts).
        keyframe: as guide clips only; the bridge draws its own copy and the joins are crossfades."""
        return pieces[i]["pin"] or pin_mode

    def joint(i):
        """How piece i meets what is already placed: (the frames they share, the bridge's method), or None where
        nothing is shared: the first piece, a shot straight after a shot, the side of a bridge that isn't held."""
        if i == 0:
            return None
        if pieces[i]["kind"] == "bridge":
            return (pieces[i]["hin"], pin_of(i)) if pieces[i]["hin"] else None
        q = bridge_at(pieces, i - 1)
        return (q["hout"], pin_of(i - 1)) if q and q["hout"] else None

    pics = [p for p in pictures if p is not None]

    def middle(x):
        """A picture cut about its centre to the film's shape: what a shot's start is locked onto (pin ... start)."""
        ph, pw = int(x.shape[1]), int(x.shape[2])
        cw, ch = (max(1, round(ph * w / h)), ph) if pw * h > ph * w else (pw, max(1, round(pw * h / w)))
        return x[:, (ph - ch) // 2:(ph - ch) // 2 + ch, (pw - cw) // 2:(pw - cw) // 2 + cw]

    looks = {k: sum(1 for m, _ in mods or () if m.kind == k) for k in ("image", "video")}
    for i, p in enumerate(pieces):
        piece_media(p, name(i), len(pics), slot_at, had_video, [x is not None for x in sounds], roles, cp,
                    copied is not None and p["cps"] is copied and p["snd"] is None, image, sum(1 for m, _ in mods or () if m.kind == "audio"),
                    ref_video is not None, i > 0, shape)
        for g in p["fpins"]:
            if "aud" in g or "laud" in g:  # a sound from this frame on: as much of it as the shot has left
                g["snd"] = fitted(sounds[g["aud"]] if "aud" in g else ref_sound(g["laud"], name(i)), 0, p["render"] - p["lead"] - g["frame"])
                if g["snd"] is None:
                    raise ValueError(f"{name(i)}: {g['words']}: that sound is under {SOUND_MIN:g} seconds long")
                continue
            if g.get("clip"):  # a clip of the source video, and its stretch of that video's sound when one is wired
                g["snd"] = fitted(sounds[clip_k], *g["clip"]) if clip_k is not None and not edit and "vid" not in g else None

    # Solo: only one piece of the timeline is rendered (a bridge brings its two shots). The piece keeps its
    # place in the whole timeline (seed, run-up, slice of the reference video), so what it renders is exactly
    # what the full run would, and the full run then finds it in the piece cache.
    # a picture that shots are locked onto and that isn't the film's shape: H3 is handed the same middle of it as its reference,
    # on those shots and on the bridges at their ends. Handed all of it, it was told a picture is the first frame that isn't
    for i, p in enumerate(pieces):
        ends = [p] if p["kind"] == "shot" else [pieces[i - 1], pieces[after(pieces, i)]]
        p["cut"] = sorted({g["pic"] for q in ends for g in q["fpins"] if g.get("start") and g["pic"] in p["pics"]
                           and abs(pics[g["pic"]].shape[2] * h / (pics[g["pic"]].shape[1] * w) - 1) > SHAPE_SLACK})
    solo_line = ""
    mix_ev, mix_shift = mix_events(pieces, starts), 0   # from the whole timeline: a solo piece under a mixed sound gets its stretch
    if solo is not None and 0 <= solo < P and pieces[solo].get("loop"):
        notes.append(f"solo: {name(solo)} goes back into {name(0)}, so the whole film renders (the rest comes from the cache)")
        solo = None
    if solo is not None and 0 <= solo < P:
        on_bridge = pieces[solo]["kind"] == "bridge"
        a, b = (solo - 1, solo + 1) if on_bridge else (solo, solo)
        solo_line = f"solo: only {name(solo)} of the {P} pieces" + (" (with its two shots)" if on_bridge else "")
        if any(p["still"] for p in pieces[a:b + 1]):
            solo_line += "; {still} isn't available in a solo run and was left out"
        mix_shift = shown_plan(pieces, starts)[0][a]["at"]
        pieces = pieces[a:b + 1]
        for p in pieces:
            p["still"] = False
        P = len(pieces)
        N = sum(p["kind"] == "shot" for p in pieces)
        starts, F = layout(pieces)
        # the plan lists the pins of the pieces this run makes, not of the whole storyboard
        pin_lines = [f"{p['name']} pins: " + ", ".join(g["words"] for g in p["fpins"]) for p in pieces if p["fpins"]] + [
            x for x in pin_lines if image and (x.startswith("model kind") or x.split(":")[0] in [p["name"] for p in pieces])]
    use_still = any(p["still"] for p in pieces)
    refmod_encoder = rolling_refmods.encoder() if mods is not None else None
    if mods:
        notes.append("RefMods, with all the media: " + "; ".join(
            rolling_refmods.tags(mods, len(pics), (ref_video is not None) + shape["videos"],
                                 len(sound_order(roles, ref_video is not None)) + len(ref_sounds(shape)))))
    if refs and not image:
        nm = refs.get("names") or {}
        vn, sn = nm.get("videos") or [], nm.get("sounds") or []
        along = {j for p in pieces for j in (p.get("vrolled") or {})}
        said = [f"<Video {v + 1}> = {vn[v] if v < len(vn) else 'video ' + str(v + 1)}" + (" (where it runs along, the stretch that falls on the piece)" if v in along else "")
                for v in range(shape["videos"])]
        said += [f"<Audio {n + 1}> = " + ((vn[j] if j < len(vn) else f"video {j + 1}") + "'s soundtrack" if k == "t" else
                                           (sn[j] if j < len(sn) else f"sound {j + 1}")) for n, (k, j) in enumerate(ref_sounds(shape))]
        notes.append("from the media loader, each handed to H3 whole unless said: " + "; ".join(said))
    came = {p["name"]: p["key_from"] for p in pieces if p["key"]}
    for nm in keystone_here(pieces):
        solo_line += f"; the keystone needs shot {came[nm]} and was left out of this solo run"
    keystone = any(p["key"] for p in pieces)
    keystone_clash(pieces, runup)
    at_no = {p["no"]: k for k, p in enumerate(pieces) if p["kind"] == "shot"}
    key_at = {i: at_no[p["key_from"]] for i, p in enumerate(pieces) if p["key"]}   # a shot with a keystone -> the piece it comes from
    keyed_from = {}   # the shot a keystone comes from -> the shots that start on it
    for i, k in key_at.items():
        keyed_from.setdefault(pieces[k]["no"], []).append(pieces[i]["no"])
    if any(p["key"] and not p["lead"] for p in pieces):
        notes.append("keystone with no head handle: a shot that gets it opens on that first frame, in view")

    upscaler, up_model, tiler = None, None, None
    if upscale_pass:
        upscaler, up_model = pick_upscaler(up_kind, upscale_model)
        check_tiled(up_kind, P, edit or any(p.get("pedit") or p.get("guide") for p in pieces))
        if up_kind == "tiled":
            tiler = [nodes.NODE_CLASS_MAPPINGS.get(n) for n in ("MMH3SplitUpscale", "MMH3TemporalSplitParamsV10", "MMH3SpatialSplitParamsV10")]
            if None in tiler:
                raise ValueError("upscaler = tiled needs the Split Upscale nodes of the Minimax H3 Latent Upscaler pack, and this copy of it has none")

    def ts(f):
        return f"{f / FPS:.2f}s"

    rows = []
    for i, p in enumerate(pieces):
        s, ln = starts[i], p["frames"]
        row = f"  {name(i)}: frames {s}-{s + ln - 1} ({ts(s)}, {ln} frames)"
        if p["kind"] == "bridge":
            row += f", free {s + p['hin']}-{s + ln - p['hout'] - 1}"
            ho = p.get("hold_out", p["hold"])
            if (p["hold"], p["drop"] if p["hin"] else drop) != (hold, drop) or ho != p["hold"]:
                row += (f" | overlap {p['hold']}" if ho == p["hold"] else f" | overlap {p['hold']} in, {ho} out") \
                       + (f", redraws the shot before's {p['drop']}-frame tail handle" if p["drop"] else "")
            if not p["hout"]:
                row += f" | overlaps {name(i - 1)} only: a hard cut to {name(after(pieces, i))}"
            if not p["hin"]:
                row += f" | overlaps {name(after(pieces, i))} only: a hard cut in from {name(i - 1)}"
            if pin_of(i) != pin_mode:
                row += " | joins its shots " + ("as keyframe guides" if pin_of(i) != "mask" else "as their own frames")
        elif i and pieces[i - 1]["kind"] == "shot":
            row += f" | a hard cut from {name(i - 1)}"
        if p["media"] not in (None, "all"):
            got = [f"picture_{j + 1}" for j in p["pics"]] + ["video"] * p["video"] + [("audio", "audio_2")[k] for k in p["auds"]]
            row += f" | media: {', '.join(got) or 'none'}"
        for j, (sl, off, n) in sorted((p.get("rolled") or {}).items()):
            row += f" | audio {n} rolls along: its stretch from {ts(off)}" if off >= 0 else f" | audio {n} rolls along from here, from its start"
        for j, off in sorted((p.get("vrolled") or {}).items()):
            row += f" | video {j + 1} runs along: its stretch from its frame {off}"
        for j, n in sorted((p.get("vsize") or {}).items()):
            row += f" | video {j + 1} handed at {n}p"
        if p.get("guide"):
            row += f" | steered by its stretch of video {p['guide']['n']} ({p['guide']['how']}, strength {p['guide']['strength']:g})"
        if p.get("pedit"):
            pe = p["pedit"]
            row += (f" | a remake of its stretch of video {pe['n']}: " + (f"all but \"{pe['track']}\"" if pe.get("invert") else f"\"{pe['track']}\"")
                    + " made again, the rest the video's own" + (f" (grown {pe.get('grow', 16)} px" + (f", feather {pe['feather']}" if pe.get("feather") else "") + ")")
                    + (f"; hidden in what H3 is shown ({pe['hide']})" if pe.get("hide", "off") != "off" else ""))
        if p.get("quiet"):
            row += " | H3 makes no sound in it: " + (", ".join(f"audio {c['audio']}" for c in p["copy"] or ()) or "nothing") + " copied, silent where none plays"
        elif p.get("copy") and p["locks"] is not None:
            row += " | copied into it: " + (", ".join(f"audio {c['audio']}" for c in p["copy"]) if p["locks"] else "nothing, its sounds don't reach here")
            if p["locks"]:
                row += " (held " + ", ".join(f"{a / FPS:.2f}-{b / FPS:.2f}s" for a, b in sorted(p["locks"])) + " of the render, H3 makes the rest)"
        elif p.get("copy") and p["cps"] is not None:
            row += f" | audio {p['copy'][0]['audio']} is copied into it" + (", along the take" if p["copy"][0].get("from") == "take" else ", from its start" if p["copy"][0].get("origin", i) == i else f", running on from {name(p['copy'][0]['origin'])}")
        if p["cps"] is not None and (p["snd"] is None or p["snd"]["waveform"].shape[-1] < round(p["render"] / FPS * p["cps"]["sample_rate"]) - 1):
            row += (" | the copied sound " if cp is not None or p.get("copy") else " | the source video's sound ") + ("has ended: H3 makes this piece's" if p["snd"] is None else
                                             f"ends {p['snd']['waveform'].shape[-1] / p['cps']['sample_rate']:.2f}s into this piece: H3 makes the rest")
        if p.get("loop"):
            row += f" | back into {name(0)}: the film loops, ending where {name(0)} begins"
        if p.get("trim"):
            row += f" | trimmed: {p['trim'][0]} frames off its start, {p['trim'][1]} off its end ({p['frames'] - sum(p['trim'])} shown)"
        if p["seed"] is not None:
            row += f" | seed {p['seed']}"
        if p.get("own"):
            row += f" | its own settings: {own_line(p['own'])}"
        rows.append(row)
    shot_lens = sorted({p["frames"] for p in pieces if p["kind"] == "shot"})
    bridge_lens = sorted({p["frames"] for p in pieces if p["kind"] == "bridge"})
    B = P - N  # bridges; the other joins between shots are hard cuts (a bridge back into shot 1 is no join between two of them)
    cuts = N - 1 - (B - bool(pieces[-1].get("loop")))
    plan = (f"{N} shot(s) of {'/'.join(map(str, shot_lens))} frames"
            + (f" + {B} bridge(s) of {'/'.join(map(str, bridge_lens))} frames" if B else "")
            + (f" + {cuts} hard cut(s)" if cuts else "")
            + f" at {w}x{h} -> {F} frames ({F / FPS:.2f}s)"
            # how a bridge grips its two shots. Not called pins: a pin is a picture locked onto a frame (plan_pins)
            + (f" | each bridge overlaps {hold} frames of the shot on each side"
               + ("" if pin_mode == "mask" else ", as keyframe guides") if B else "")
            + (f" | each bridge redraws the {drop}-frame tail handle of the shot before it" if drop and B else "")
            + (f" | head handle: every shot after the first renders {runup} extra frames at its start that aren't shown"
               if runup and P > 1 else "")
            + (" | a frame of shot 1 is an extra picture for every later piece whose prompt says {still}"
               if use_still else "")
            + (" | keystone: " + "; ".join(f"shot {k}'s first frame is locked into frame 0 of "
               + ("every later shot" if k == 1 and len(ns) == N - 1 else "shot " + ", ".join(map(str, ns))) for k, ns in keyed_from.items()) if keystone else "")
            + (f" | same seed: every piece renders on seed {seed}" if same_seed and P > 1 else "")
            + ("" if sv is None else " | source = off: the source video isn't used" if not sv["on"] else
               f" | an edit of the source video at {w}x{h}: each piece starts from its own stretch of it, the mask's white is made again"
               + (f" (grown {sv['grow']} px" + (f", feather {sv['feather']}" if sv["feather"] else "") + (", inverted" if sv["invert"] else "") + ")")
               + (", and the rest is put back from the source's own frames" if sv["paste"] else ", and the rest is held, not put back")
               if edit else f" | carries on from the source video: its last {sv['tail']} frames are pinned from shot 1's first frame"
               if sv["mode"] == "continue" else "")
            + "".join(" | " + x for x in sound_lines(roles, [x is not None for x in sounds], ref_video is not None, sound, sv,
                                                     {g["aud"] for p in pieces for g in p["fpins"] if "aud" in g}, tags=not image,
                                                     after=len(ref_sounds(shape))))
            + (f" | upscale to {upscale_megapixels} MP with {up_model}" + (", polished in tiles" if up_kind == "tiled" else "")
               + f", {upscale_steps} steps @ {upscale_denoise}" if upscaler else "")
            + (" | sampler " + ", ".join(f"{k.replace('_', ' ')} {v:g}" for k, v in dials.items()) if dials else "")
            + "".join(" | " + x for x in hold_lines(holds))
            + ("" if lk is None else " | " + lock_line(lk, ctrl.shape[0])) + "\n" + "\n".join(([f"  {solo_line}"] if solo_line else []) + rows
                                                       + ["  " + x for x in pin_lines] + ["  note: " + n for n in notes]))
    if lock_checks:
        plan += "\n  " + lock_checks.replace("\n", "\n  ") + (f"\n  lock preview: {lock_preview}" if lock_preview else "")
    if not names_only:
        print(f"{tag} {plan}")

    model_sampling = model.get_model_object("model_sampling")
    sigmas = comfy.samplers.calculate_sigmas(model_sampling, scheduler, steps).cpu()
    sampler = dialed_sampler(sampler_name, dials)
    up_sigmas = None
    if upscaler:
        total = max(upscale_steps, int(upscale_steps / max(upscale_denoise, 1e-3)))
        up_sigmas = comfy.samplers.calculate_sigmas(model_sampling, "linear_quadratic", total).cpu()[-(upscale_steps + 1):]

    # ---- a piece's own settings: LoRAs and their strengths, steps, sampler, scheduler, shifts in place of the
    # take's (read_own). The model is the take's chain with them, from own_model, made the first time a piece needs
    # it and shared by the pieces that ask for the same; the sigmas and the sampler are worked out here, the film's
    # eta / s noise going along where the sampler takes them. Each change of model between pieces re-patches the
    # weights on the card.
    take_res = {"sigmas": sigmas, "up": up_sigmas, "sampler": sampler, "fp": None, "o": None}
    res_by, own_models = {}, {}

    def needs_model(o):
        return bool(o.get("loras")) or "shift" in o or "audio_shift" in o

    def R(i):
        """What piece i is sampled with: {"sigmas", "up", "sampler", "fp" (for its cache name), "o"}."""
        o = pieces[i]["own"] if i is not None else None
        if not o:
            return take_res
        key = json.dumps(o, sort_keys=True)
        if key in res_by:
            return res_by[key]
        if needs_model(o) and own_model is None:
            raise ValueError(f"{name(i)} has LoRAs or shifts of its own, and this run can't put them on (the Royale node does)")
        sn = o.get("sampler", sampler_name)
        if sn not in comfy.samplers.KSampler.SAMPLERS:
            raise ValueError(f"{name(i)}: there is no sampler called {sn}")
        sch = o.get("scheduler", scheduler)
        if sch not in comfy.samplers.SCHEDULER_NAMES:
            raise ValueError(f"{name(i)}: there is no scheduler called {sch}")
        # the sigmas go by the model's sampling, which the shifts change and LoRAs don't
        ms = (own_model({k: v for k, v in o.items() if k != "loras"}) if "shift" in o or "audio_shift" in o else model).get_model_object("model_sampling")
        sg = comfy.samplers.calculate_sigmas(ms, sch, o.get("steps", steps)).cpu()
        try:
            d = sampler_dials(sn, eta, s_noise)
        except ValueError:   # the film's eta / s noise, on a sampler that has no such number
            d = {}
        if "eta" in o or "s_noise" in o:   # its own: on a sampler that has them, or refused
            try:
                mine = sampler_dials(sn, o.get("eta"), o.get("s_noise"))
                d = {k: v for k, v in d.items() if k not in o}   # its own, the sampler's own number included, in place of the film's
                d.update(mine)
            except ValueError as e:
                raise ValueError(f"{name(i)}: {e}")
        smp = dialed_sampler(sn, d) if (sn, d) != (sampler_name, dials) else sampler
        up = None
        if upscaler:
            tot = max(upscale_steps, int(upscale_steps / max(upscale_denoise, 1e-3)))
            up = comfy.samplers.calculate_sigmas(ms, "linear_quadratic", tot).cpu()[-(upscale_steps + 1):]
        res_by[key] = {"sigmas": sg, "up": up, "sampler": smp, "o": o,
                       "fp": [key, sampler_id(smp, sn), sorted(d.items()), [round(float(x), 6) for x in sg]]
                             + ([[round(float(x), 6) for x in up]] if up is not None else [])}
        return res_by[key]

    def M(i):
        """The model piece i is sampled with, before any lock goes on."""
        o = pieces[i]["own"] if i is not None else None
        if not o or not needs_model(o):
            return model
        key = json.dumps({k: o[k] for k in ("loras", "shift", "audio_shift") if k in o}, sort_keys=True)
        if key not in own_models:
            own_models.clear()   # one patched copy at a time
            own_models[key] = own_model(o)
        return own_models[key]

    # ---- fingerprints (see "the piece cache" above)
    use_cache = royale_config.size("cache_gb") > 0 if piece_cache is None else bool(piece_cache)
    common = None
    if use_cache:
        try:
            common = [CACHE_VERSION, model_id(model), weights_id(clip), weights_id(vae), weights_id(audio_vae),
                      w, h, ref_image_size, sampler_id(sampler, sampler_name), [round(float(x), 6) for x in sigmas]]
            # the dials, only when one was said: a sampler built with them is fingerprinted by its function's name
            # alone, and the holds are two numbers on the conditioning
            if dials:
                common.append(["sampler dials", sorted(dials.items())])
            if holds:
                common.append(["holds", sorted(holds.items())])
            pic_ids = [_tensor_id(p) for p in pics]
            vid_id = _tensor_id(ref_video) if ref_video is not None else None
            aud_ids = [[_tensor_id(x["waveform"]), x["sample_rate"]] if x is not None else None for x in sounds]
            snd_id = lambda x: [_tensor_id(x["waveform"]), x["sample_rate"]] if x is not None else None
            ref_ids = ({"v": [_tensor_id(v) for v in refs["videos"]], "t": [snd_id(t) for t in refs["tracks"]],
                        "s": [snd_id(x) for x in refs["sounds"]]} if refs else None)
            up_parts = ([upscale_megapixels, up_model, [round(float(x), 6) for x in up_sigmas]] if upscaler else None)
            if upscaler and up_kind != "3d":
                up_parts.append(up_kind)
            for p in pieces:   # each piece by the RefMods it is handed
                p["mod_ids"] = [[_tensor_id(m.latent), m.kind, round(float(x), 4)] for m, x in p["mrows"]] if p["mrows"] is not None else None
            for p in pieces:  # the source video by the frames a piece actually uses, so another video with those frames is a hit
                for g in p["fpins"]:
                    if g.get("clip"):
                        g["cid"] = _tensor_id(clip_frames(g))
                if lk is not None:  # by the frames the piece is steered with, wherever they came from
                    p["ctl"] = _tensor_id(ctrl_part(p))
        except Exception as e:
            print(f"{tag} piece cache off for this run: couldn't fingerprint the inputs ({e})")
            use_cache = False
            plan += f"\n  note: the piece cache is off for this take: the inputs couldn't be fingerprinted ({e})"

    def seeds(i):
        own, g = pieces[i]["seed"], pieces[i]["si"]
        if own is not None:
            s = int(own)  # own seed: same prompt + same seed = the same clip
        elif same_seed:
            s = seed
        elif pieces[i]["kind"] == "shot":
            s = seed + g
        else:
            s = seed + 50000 + g
        return s, s + 100000

    def resolved(p, with_the_still):
        """The words and the number of pictures this piece is actually handed."""
        return sent_words(p, len(pics), ref_video is not None, looks, with_the_still)

    fps = {}

    def hushed(p):
        """A shot with a hidden start, and no recording held as its sound: that start is locked silent (hush)."""
        return p["kind"] == "shot" and p["lead"] > 0 and p["snd"] is None

    def fingerprint(i, still_from=None):
        """(lo, hi) fingerprints of piece i. still_from = the fingerprint of the render the still was cut from."""
        pieces[i]["sent_text"] = resolved(pieces[i], still_from is not None)[0]   # for the report: the words as handed over
        if not use_cache:
            fps[i] = (None, None)
            return
        p = pieces[i]
        text, _ = resolved(p, still_from is not None)
        s_lo, s_hi = seeds(i)
        lo = [p["kind"], common, text, p["render"], s_lo, [pic_ids[j] for j in p["pics"]],
              [vid_id, p["vstart"]] if p["video"] else None, [aud_ids[k] for k in p["auds"]] or None,
              still_from if p["still"] else None]
        if p["cut"]:   # handed cut to the film's shape
            lo += ["middle of", p["cut"], w, h]
        if p["mod_ids"] is not None:
            lo += ["refmods", p["mod_ids"]]
        if any(p["refs"]):   # the loader's videos (each with its paired sound or without) and sounds this piece is handed
            lo += ["loader", [[ref_ids["v"][v], ref_ids["t"][v] if v in p["refs"][1] else None] for v in p["refs"][0]],
                   [ref_ids["s"][j] for j in p["refs"][2]]]
        if p.get("rolled"):   # which stretch of a rolling sound this piece is handed
            lo += ["roll", [[j, off] for j, (_, off, _) in sorted(p["rolled"].items())]]
        if p.get("vrolled"):   # which stretch of a loader video running along this piece is handed
            lo += ["vroll", sorted([j, off] for j, off in p["vrolled"].items())]
        if p.get("vsize"):   # the size it hands a loader video at
            lo += ["vsize", sorted([j, n] for j, n in p["vsize"].items() if j in p["refs"][0])]
        if p.get("guide"):   # its own structure guide: the stretch it is steered by, and how hard
            lo += ["guide", LOCK_PATCH, [guide_video(p["guide"])[1], p["guide"]["off"], p["render"]], p["guide"]["how"], p["guide"]["strength"]]
        if cond_tag:
            lo += ["cond", cond_tag]
        own_at = len(lo)
        if p.get("own"):   # what it renders with in place of the take's
            lo += ["own", R(i)["fp"]]
        own_to = len(lo)
        if p["cps"] is not None and p["snd"] is not None:  # the sound itself and which stretch of it this piece holds
            lo += ["copy", aud_ids[hk] if p["cpid"] is None else p["cpid"], p["cat"], "whole latents"]
        if src is not None and p["video"]:  # the stretch is the video's, already above
            lo += ["source", aud_ids[src]]
        if image:  # the same model and words through the other node are another piece
            lo += ["kind", "image"]
        if p["fpins"]:  # which frame of the render, and the picture itself; the size is in `common`
            lo += ["pins", [[p["lead"] + g["frame"], "sound", aud_ids[g["aud"]]] if "aud" in g else
                            [p["lead"] + g["frame"], "sound", snd_key(ref_sound(g["laud"], p["name"]))] if "laud" in g else
                            [p["lead"] + g["frame"], pic_ids[g["pic"]]] + ([g["i2v"]] if g.get("i2v") else []) + (["locked"] if g.get("start") else []) if not g.get("clip") else
                            [p["lead"] + g["frame"], "clip", g["cid"], [aud_ids[clip_k], g["clip"][0]] if g["snd"] is not None else None]
                            for g in p["fpins"]]]
        if lk is not None and not p.get("guide"):  # a model patch: the model's own fingerprint is taken before it goes on
            lo += ["control", LOCK_PATCH, p["ctl"], lk["strength"], lk["start"], lk["end"]]
        if edits(i):  # the stretch and its mask, and how the mask is shaped. The size is in `common`; paste comes after decoding
            lo += ["edit", ([_tensor_id(ex_frames(i)), _tensor_id(ex_mask(i))] if edit else
                            [own_edit(p["pedit"]["video"], p["pedit"]["track"])[2], p["pedit"]["off"], p["render"]]), *eset(i)]
            if p.get("pedit") and p["pedit"].get("hide", "off") != "off":   # what H3 is shown of it, hidden
                lo += ["hide", p["pedit"]["hide"], float(p["pedit"].get("blur", 24))]
        # what its words and references are read from (encode): all of the above but its seed, the model, the sampler
        # and the piece's own settings, which the text encoder and the VAEs never see; and not its neighbours below
        p["enc_fp"] = _fp("encode", common[0], common[2:8], lo[0], lo[2:4], lo[5:own_at], lo[own_to:])
        bridge = p["kind"] == "bridge"
        if bridge:  # the shots it holds; a side that is a hard cut has no say in what the bridge renders
            nx = after(pieces, i)
            fa, fb = fps[i - 1] if p["hin"] else ("cut", "cut"), fps[nx] if p["hout"] else ("cut", "cut")
            lo += [pin_of(i), fa[0], fb[0]] + ([pieces[nx]["lead"]] if p["hout"] and pieces[nx]["lead"] else []) + (["loop"] if p.get("loop") else [])
            ho = p.get("hold_out", p["hold"])
            if (p["hold"], p["drop"]) != (PIN, 0) or ho != p["hold"]:
                lo += ["hold", p["hold"], p["drop"]] + (["out", ho] if ho != p["hold"] else [])
        elif p["key"]:
            k = key_at[i]
            lo += ["keystone", fps[k][0]] + ((["first frame shown"] + (["pasted"] if pastes(k) else [])) if pieces[k]["lead"] else [])
        if hushed(p):
            lo += ["quiet start"]
        lo = _fp(*lo)
        hi = None
        if upscaler:
            hi = [lo, up_parts, s_hi]
            if bridge:
                hi += [fa[1], fb[1]]
            elif p["key"]:
                hi += [fps[key_at[i]][1]]
            hi = _fp(*hi)
        fps[i] = (lo, hi)

    def cached(i):
        lo, hi = fps[i]
        return cache_has(lo) and (not upscaler or pieces[i].get("draft") or cache_has(hi))

    # every piece's cache names before anything renders: shots first, then bridges (a bridge's includes its two
    # shots'). The still is identified by the render it was cut from, shot 1, so its name is known now too and a
    # cached shot 1 gives the same still fingerprint every run.
    pasting = pastes(0)   # shot 1's frames are pasted before the still is cut from them
    fingerprint(0)
    still_from = (([fps[0][0], "pasted"] if pasting else fps[0][0]) if use_cache else "the still") if use_still else None
    for i in [k for k in range(1, P) if pieces[k]["kind"] == "shot"] + [k for k in range(P) if pieces[k]["kind"] == "bridge"]:
        fingerprint(i, still_from)

    def work(i):
        """What the time left needs of piece i: its tokens (rows_ahead), steps and sampler. {} if they can't be told."""
        try:
            rows = rows_ahead(pieces[i], w, h, ref_image_size, [tuple(int(x) for x in t.shape[1:3]) for t in pics], refs, ref_video,
                              sounds, stack_pictures, pin_mode)
            return {"rows": rows, "steps": R(i)["sigmas"].shape[-1] - 1, "sampler": (R(i)["o"] or {}).get("sampler", sampler_name)}
        except Exception as e:  # only the time left reads this
            print(f"{tag} {name(i)}: couldn't count its tokens for the time left ({type(e).__name__}: {e})")
            return {}

    if names_only:
        return {"upscale": bool(upscaler), "cache": use_cache,
                "frames": F, "post": post_work(pieces, starts),
                "pieces": [{"name": name(i), "kind": p["kind"], "frames": p["frames"], "render": p["render"],
                            "lo": fps[i][0], "hi": fps[i][1],
                            # for the time left: the name its words and references are read under (read_has), and is it eased
                            "read": p.get("enc_fp") if use_cache else None, "ease": bool(bridge_color) and p["kind"] == "bridge",
                            "work": work(i)}
                           for i, p in enumerate(pieces)]}

    used = {"rendered": [], "upscaled": [], "cached": []}
    timing = {"secs": None}

    def tell(**ev):
        if progress is None:
            return
        try:
            progress(ev)
        except Exception as e:
            print(f"{tag} progress report failed ({type(e).__name__}: {e}); the render goes on")

    read_before = []

    def encode(p, still):
        key = p.get("enc_fp") if use_cache else None
        out = read_get(key)
        if out is not None:
            read_before.append(p["name"])
            return out
        i = next(k for k, q in enumerate(pieces) if q is p)
        tell(piece=i, stage="read", state="doing")
        out = encode_now(p, still)
        tell(piece=i, stage="read", state="done")
        read_put(key, out)
        return out

    def encode_now(p, still):
        if image:  # a prompt, and the pictures pinned on the render's first and last frame, if any
            ends = {g["i2v"]: pics[g["pic"]][:1] for g in p["fpins"] if g.get("i2v")}
            return MiniMaxH3ImageToVideo.execute(clip=clip, vae=vae, prompt=p["text"], width=w, height=h, length=p["render"],
                                                 first_frame=ends.get("first"), last_frame=ends.get("last")).args
        images = [middle(pics[j]) if j in p["cut"] else pics[j] for j in p["pics"]]
        if p["still"] and still is not None:
            images = images + [still]
        words = resolved(p, still is not None)[0]
        video = (ref_video[[(p["vstart"] + t) % ref_video.shape[0] for t in range(p["render"])]] if p["video"] else None)
        voices = [p["snd"] if k == cp else sounds[k] for k in p["auds"]]  # a copied sound: this piece's stretch of it
        track = (sound_slice(sounds[src], p["vstart"], p["render"], ref_video.shape[0])
                 if src is not None and video is not None else None)
        # the loader's come first, whole; then the reference video's stretch and the node's own sounds
        rv, rt, rs = p["refs"]
        vr = p.get("vrolled") or {}
        videos = [stretch(handed(p, v) if handed(p, v) is not None else canvas(v)[0], vr[v], p["render"]) if v in vr else
                  whole(handed(p, v) if handed(p, v) is not None else refs["videos"][v]) for v in rv] + ([video] if video is not None else [])
        if p.get("pedit") and p["pedit"]["video"] in vr and p["pedit"]["video"] in rv:   # who is made again, hidden in what H3 is shown
            k = rv.index(p["pedit"]["video"])
            hid = hidden_ref(pieces.index(p), videos[k])
            if hid is not None:
                videos[k] = hid
        tracks = [(snd_stretch(refs["tracks"][v], vr[v], p["render"]) if v in vr else refs["tracks"][v]) if v in rt else None
                  for v in rv] + ([track] if video is not None else [])
        voices = [p["rolled"][j][0] if j in p["rolled"] else refs["sounds"][j] for j in rs] + voices
        if refmod_encoder is not None and p["mrows"] is not None:
            cond, ref_map, latent = refmod_encoder.encode(
                clip, words, width=w, height=h, length=p["render"],
                ref_image_size=ref_image_size, mods=list(p["mrows"]), vae=vae, audio_vae=audio_vae,
                stack_pictures="all" if stack_pictures == "all" else "every 4th",
                references={"pictures": images, "videos": videos,
                            "video_audios": tracks if any(t is not None for t in tracks) else [],
                            "audios": voices})
            if not p.get("map_shown"):
                p["map_shown"] = True
                print(f"{tag} {p['name']} reads its references as: " + " | ".join(ref_map.splitlines()))
            return cond, latent
        out = MiniMaxH3ReferenceToVideo.execute(
            clip=clip, prompt=words, width=w, height=h, length=p["render"],
            ref_image_size=ref_image_size, vae=vae, audio_vae=audio_vae,
            ref_images={f"ref_image_{j + 1}": im for j, im in enumerate(images)} or None,
            ref_videos={f"ref_video_{j + 1}": v for j, v in enumerate(videos)} or None,
            ref_video_audios={f"ref_video_audio_{j + 1}": t for j, t in enumerate(tracks) if t is not None} or None,
            ref_audios={f"ref_audio_{j + 1}": v for j, v in enumerate(voices)} or None)
        return out.args

    def sample(cond, latent_samples, sig, noise_seed, mask=None):
        hd = own_holds(holds, pieces[cur["i"]]["own"] if cur["i"] is not None else None)
        if hd:  # one place: after Add Guide, Image to Video, a keyframe bridge and the RefMod encoder alike
            cond = node_helpers.conditioning_set_values(cond, hd)
        guider = Guider_Basic(model_of(cur["i"]))
        guider.set_conds(cond)
        noise = comfy.sample.prepare_noise(latent_samples, noise_seed)
        if cur["i"] is not None:
            try:
                tell(piece=cur["i"], rows=rows_now(cond, latent_samples))
            except Exception as e:  # only the time left reads this
                print(f"{tag} couldn't count the tokens for the time left ({type(e).__name__}: {e})")
        show = latent_preview.prepare_callback(model, sig.shape[-1] - 1, {})
        ticks = []

        def callback(*a, **k):
            ticks.append(time.perf_counter())
            if cur["i"] is not None:
                tell(piece=cur["i"], tick=len(ticks), of=sig.shape[-1] - 1)
            return show(*a, **k)

        with halved_mlp():
            result = guider.sample(noise, latent_samples, R(cur["i"])["sampler"], sig, denoise_mask=mask, callback=callback,
                                   disable_pbar=not comfy.utils.PROGRESS_BAR_ENABLED, seed=noise_seed)
        # the steps alone: first step's end to the last one's, plus one step's worth for the first. Loading the
        # model onto the card happens before the first step ends, so it isn't in this number.
        timing["secs"] = (ticks[-1] - ticks[0]) * len(ticks) / (len(ticks) - 1) if len(ticks) > 1 else None
        return result.to(comfy.model_management.intermediate_device())

    def guided(i, cond, samples):
        """The shot's pins: each picture goes onto its frame as a keyframe guide, through Comfy's own Add Guide
        node, in frame order. The guide is made at the size of the latent it is for, so the upscale pass gets
        its own. Frames are counted in the render, which for a later shot starts with its run-up."""
        p = pieces[i]
        if p["fpins"]:
            from comfy_extras.nodes_minimax_h3 import MiniMaxH3AddGuide
        ends = [g for g in p["fpins"] if g.get("i2v")]
        v = samples.unbind()[0]
        if ends and (v.shape[4] * 16, v.shape[3] * 16) != (w, h):
            # the upscale pass: Image to Video made its first and last frame at the first stage's size, and a
            # keyframe has to be the size of the latent it is for. The same two pictures, fitted the same way
            # (first stretched, last cropped), at this size, in the order Image to Video lists them
            kfs = list(cond[0][1]["minimax_keyframes"])
            for n, way in enumerate(x for x in ("first", "last") if any(g["i2v"] == x for g in ends)):
                g = next(g for g in ends if g["i2v"] == way)
                img = comfy.utils.common_upscale(pics[g["pic"]][:1, ..., :3].movedim(-1, 1), v.shape[4] * 16, v.shape[3] * 16,
                                                 "lanczos", "disabled" if way == "first" else "center").movedim(1, -1)
                kfs[n] = dict(kfs[n], latent=vae.encode(img))
            cond = node_helpers.conditioning_set_values(cond, {"minimax_keyframes": kfs})
        for g in p["fpins"]:
            if g.get("i2v") or g.get("start"):  # already in the conditioning: Image to Video put it there; or locked into the latent (opened)
                continue
            if "aud" in g or "laud" in g:  # a sound alone
                kw = {"audio": g["snd"], "audio_vae": audio_vae}
            elif g.get("clip"):  # a clip of the source video (or a loader video); with its own stretch of sound when that is wired
                kw = {"image": clip_frames(g)}
                if g["snd"] is not None:
                    kw.update(audio=g["snd"], audio_vae=audio_vae)
            else:
                kw = {"image": pics[g["pic"]][:1]}
            cond = MiniMaxH3AddGuide.execute(positive=cond, latent={"samples": samples}, vae=vae,
                                             frame_idx=p["lead"] + g["frame"], **kw).args[0]
        return cond

    def edit_mask(i):
        """What an edit makes again in piece i, on the latent grid: [1, 1, T, h, w], 1 = regenerated. The pack's
        own function, the one its builder and its Edit Composite both use."""
        p = pieces[i]
        if "emask" not in p:
            grow, feather, invert = eset(i)
            fr = ex_frames(i)
            obj, _ = ve.shape(ex_mask(i), p["render"], fr.shape[2], fr.shape[1], grow, invert, 0)
            p["emask"] = ve.cell_mask(obj, None, fr.shape[2], fr.shape[1], w, h, invert, feather)[0]
        return p["emask"]

    def based(i, samples, big=False):
        """An edit: the piece starts from its own stretch of the source video instead of an empty latent, with the
        mask as its noise mask, so the sampler makes the white area again and keeps the rest (the Fantastic pack's
        Video Edit Latent, called through its own builder). For the upscale pass (big) the first stage's result is
        already that, upscaled; it gets the same mask at its own size, so what was held stays held.
        -> (samples, mask); (samples, None) when the piece isn't an edit."""
        if not edits(i):
            return samples, None
        p = pieces[i]
        v0, a0 = samples.unbind()[:2]
        if big:
            m = torch.nn.functional.interpolate(edit_mask(i)[0].float(), size=v0.shape[-2:], mode="nearest")[None]
            return samples, NT((m.to(v0), torch.ones_like(a0)))
        grow, feather, invert = eset(i)
        fr = ex_frames(i)
        small = not edit and ve.budget_size(fr.shape[2], fr.shape[1], w, h)[:2] != (w, h)
        if small:   # a loader video smaller than the take: the builder never enlarges one, and the take has its own size
            fr = ve.resize_frames(fr, w, h)
        video, vmask, _, _, _ = ve.build_latent(vae, fr, ex_mask(i), grow, None, None, w, h, feather=feather, invert=invert)
        if small:   # its grow and feather are in the video's own pixels, as what is put back after decoding has them
            vmask = edit_mask(i)
        if video.shape != v0.shape:
            raise ValueError(f"{p['name']}: the source video's stretch encodes to {tuple(video.shape)} and the piece is "
                             f"{tuple(v0.shape)}")
        return NT((video.to(v0), a0)), NT((vmask.to(v0), torch.ones_like(a0)))

    def pasted(i, imgs, at=0):
        """An edit, after decoding: everything outside the mask is the source video's own frames again, brought to
        the take's size, so only the area that was made again has been through the VAE. The edge is the latent
        cells' own (16 px, bilinear) plus 8 px of blur, as the pack's Edit Composite does it. imgs: the piece's
        decoded frames from its frame `at` on; changed in place."""
        from comfy.ldm.minimax.model import FRAME_PER_TOKEN
        F_ = torch.nn.functional
        cells = edit_mask(i)[0, 0].float()
        src_all = ex_frames(i)
        latent_of = [t for t in range(cells.shape[0]) for _ in range(FRAME_PER_TOKEN[t % 5])]
        hh, ww = imgs.shape[1], imgs.shape[2]
        dev = comfy.model_management.get_torch_device()
        latent_of = latent_of[at:]
        for j in range(0, min(imgs.shape[0], len(latent_of)), 16):
            k = min(imgs.shape[0], len(latent_of), j + 16)
            a = F_.interpolate(cells[latent_of[j:k]].to(dev)[:, None], size=(hh, ww), mode="bilinear", align_corners=False)
            a = F_.avg_pool2d(a, (1, 9), stride=1, padding=(0, 4), count_include_pad=False)
            a = F_.avg_pool2d(a, (9, 1), stride=1, padding=(4, 0), count_include_pad=False).movedim(1, -1)
            s = src_all[at + j:at + k, ..., :3].to(dev).float().movedim(-1, 1)
            if s.shape[-2:] != (hh, ww):
                small = hh * ww < s.shape[-2] * s.shape[-1]
                s = (F_.interpolate(s, size=(hh, ww), mode="area") if small else
                     F_.interpolate(s, size=(hh, ww), mode="bicubic", align_corners=False).clamp(0, 1))
            imgs[j:k] = (a * imgs[j:k].to(dev) + (1 - a) * s.movedim(1, -1)).cpu()
        return imgs

    def sounded(i, samples, mask=None):
        """audio = copy: the piece's stretch of the sound, VAE-encoded, replaces the audio stream of its starting
        latent and is masked 0, so the sampler keeps it. Comfy's own VAE Encode Audio and Concat AV Latent do the
        work (Seed Hunter's forced-audio group); Concat trims a stretch that is too long and leaves the tail of a
        short one free for H3 to fill. Whatever mask the picture already has (a bridge's held frames, the
        keystone) is kept. On a bridge the stretch takes the place of the neighbours' held sound as far as it
        reaches (it is the same sound); past its end the bridge keeps what it was already holding of its
        neighbours. Done again for the upscale pass, which would otherwise re-make the sound."""
        p = pieces[i]
        if p["cps"] is None or p["snd"] is None:
            return samples, mask
        if "snd_lat" not in p:
            # the stretch at the VAE's rate, a whole number of latents long (see fitted). Concat trims the extra latent
            p["snd_lat"] = VAEEncodeAudio.execute(vae=audio_vae, audio=fitted(p["cps"], p["cat"], p["render"])).args[0]["samples"]
        from comfy_extras.nodes_lt import LTXVConcatAVLatent
        src = {"samples": samples}
        if mask is not None:
            src["noise_mask"] = mask
        z = p["snd_lat"]
        if p["locks"]:   # held where they play, each on whole latents; the rest is as it was, H3's or its neighbours'
            v, a = [t.clone() for t in samples.unbind()[:2]]
            mv, ma = (torch.ones_like(v), torch.ones_like(a)) if mask is None else [t.clone() for t in mask.unbind()[:2]]
            hold = torch.zeros(a.shape[-1], dtype=torch.bool)
            for f0, f1 in p["locks"]:
                hold[math.floor(f0 * FRAME_RESCALE + 1e-6):math.ceil(f1 * FRAME_RESCALE - 1e-6)] = True
            k = hold[:z.shape[-1]].nonzero()[:, 0]
            a[..., k.to(a.device)] = z[..., k.to(z.device)].to(a)
            ma[..., k.to(ma.device)] = 0
            return NT((v, a)), NT((mv, ma))
        out = LTXVConcatAVLatent.execute(video_latent=src, audio_latent={"samples": z, "noise_mask": torch.zeros_like(z)}).args[0]
        was_a = samples.unbind()[1]
        if mask is not None and z.shape[-1] < was_a.shape[-1]:
            # Concat drops the sound and sound mask that were there. Where the stretch ends short of the piece,
            # put back what was held beyond it (a bridge's right-hand neighbour), so that stays locked
            n = z.shape[-1]
            v, a = out["samples"].unbind()[:2]
            mv, ma = out["noise_mask"].unbind()[:2]
            a, ma = a.clone(), ma.clone()
            a[..., n:] = was_a[..., n:].to(a)
            ma[..., n:] = mask.unbind()[1][..., n:].to(ma)
            return NT((v, a)), NT((mv, ma))
        return out["samples"], out["noise_mask"]

    def upscale(samples):
        video_lat, audio_lat = samples.unbind()
        if up_kind == "2d":  # the 2D node, its megapixels mode and its own defaults (sharpness 1, 32-frame chunks)
            res = upscaler.execute(latent={"samples": video_lat}, model_name=up_model,
                                   mode={"mode": "megapixels", "megapixels": upscale_megapixels}, align=32,
                                   force_unload=True, device="cuda", precision="fp16", sharpness=1,
                                   temporal_chunking={"temporal_chunking": "chunked", "chunk_frames": 32})
            res = getattr(res, "args", None) or res.result
            return NT((res[0]["samples"], audio_lat))
        res = upscaler.execute(latent={"samples": video_lat}, model_name=up_model,
                               mode={"mode": "megapixels", "megapixels": upscale_megapixels}, align=32,
                               enable_temporal_chunking=True, force_unload=True, device="cuda", precision="fp16")
        res = getattr(res, "args", None) or res.result
        return NT((res[0]["samples"], audio_lat))

    def polish(cond, big, noise_seed, mask):
        """The second stage's steps: on the whole piece, or (upscaler = tiled) in tiles through the pack's Split
        Upscale with its own two param nodes at their defaults. That sampler makes its own masks and keeps the
        sound it is given; check_tiled has refused the takes where a mask of ours would be lost."""
        if tiler is None:
            return sample(cond, big, R(cur["i"])["up"], noise_seed, mask)
        from comfy_extras.nodes_custom_sampler import Noise_RandomNoise
        split, t_par, s_par = tiler
        hd = own_holds(holds, pieces[cur["i"]]["own"] if cur["i"] is not None else None)
        if hd:
            cond = node_helpers.conditioning_set_values(cond, hd)
        with halved_mlp():
            out = split.execute(latent={"samples": big}, conditioning=cond, model=M(cur["i"]), noise=Noise_RandomNoise(noise_seed),
                                sampler=R(cur["i"])["sampler"], sigmas=R(cur["i"])["up"],
                                temporal_split_param=t_par.execute(73, 22, 0.999, "22", 24).args[0],
                                spatial_split_param=s_par.execute(512, 512, 0.25, 0.50, 256, 1.0).args[0])
        timing["secs"] = None
        return out.args[0]["samples"].to(comfy.model_management.intermediate_device())

    def held(samples, a_lat, a_len, b_lat, bl, lead=0, hd=(PIN, 0), mask=None, ends=(True, True)):
        """mask pins: the left shot's last 5 frames and the right shot's first 5 written straight into the
        bridge's own starting latent and masked 0, so the sampler keeps them and they decode as the shots'
        own frames (roycho87's Geiru Context / Anchoring method, here into a piece nothing is rendered from).
        ends: (hold the left shot, hold the right shot); a side that isn't held is left free, picture and sound."""
        v, a = [t.clone() for t in samples.unbind()[:2]]
        av, aa = a_lat.unbind()[:2]
        bv, ba = b_lat.unbind()[:2]
        # mask: what the piece already has (an edit's); the held frames are locked on top of it
        mv, ma = (torch.ones_like(v), torch.ones_like(a)) if mask is None else [t.clone() for t in mask.unbind()[:2]]
        hold, drop = hd[0], hd[1]
        hold_out = hd[2] if len(hd) > 2 else hold   # frames held of the right shot ("hold 5 22")
        n = video_latent_t(hold)
        n2 = video_latent_t(hold_out)
        t = v.shape[2]
        nh = round(hold * FRAME_RESCALE)
        nh2 = round(hold_out * FRAME_RESCALE)
        if ends[0]:
            d = drop // 17 * 5  # latents at the left shot's end that the bridge re-makes instead of holding
            e = av.shape[2] - d
            v[:, :, :n] = av[:, :, e - n:e].to(v)
            mv[:, :, :n] = 0
            src = on_grid(aa, (a_len - drop - hold) / FPS, nh)   # the bridge's frame 0 is that frame of the left shot
            if src is None or src.shape[:-1] != a.shape[:-1]:
                a0 = round((a_len - drop - hold) * FRAME_RESCALE)
                src = aa[..., a0:a0 + nh]
            k0 = min(src.shape[-1], a.shape[-1])
            a[..., :k0] = src[..., :k0].to(a)
            ma[..., :k0] = 0
        if ends[1]:
            o = lead // 17 * 5  # latents in the right shot's run-up
            v[:, :, t - n2:] = bv[:, :, o:o + n2].to(v)
            mv[:, :, t - n2:] = 0
            # the bridge's frame bl - hold_out is the right shot's frame `lead`; the held sound starts at the first
            # whole latent from there, cut from the right shot's sound at that same moment
            b0 = math.ceil(FRAME_RESCALE * (bl - hold_out) - 1e-6)
            k1 = max(0, min(nh2, a.shape[-1] - b0))
            src = on_grid(ba, lead / FPS + b0 / (FPS * FRAME_RESCALE) - (bl - hold_out) / FPS, k1)
            if src is None or src.shape[:-1] != a.shape[:-1]:
                b0, ao = round(FRAME_RESCALE * (bl - hold_out)), round(lead * FRAME_RESCALE)
                k1 = max(0, min(nh2, a.shape[-1] - b0, ba.shape[-1] - ao))
                src = ba[..., ao:ao + k1]
            k1 = min(k1, src.shape[-1])
            if k1:
                a[..., b0:b0 + k1] = src[..., :k1].to(a)
                ma[..., b0:b0 + k1] = 0
        return NT((v, a)), NT((mv, ma))

    def keyed(samples, one, mask=None):
        """One frame (a one-frame video latent) written into this latent's frame 0 and masked 0."""
        v, a = [t.clone() for t in samples.unbind()[:2]]
        mv, ma = (torch.ones_like(v), torch.ones_like(a)) if mask is None else [t.clone() for t in mask.unbind()[:2]]
        v[:, :, :1] = one[:, :, :1].to(v)
        mv[:, :, :1] = 0
        return NT((v, a)), NT((mv, ma))

    rooms = {}

    def one_frame(x, v):
        """A picture as a one-frame latent the size of v."""
        return vae.encode(comfy.utils.common_upscale(x.movedim(-1, 1), v.shape[4] * 16, v.shape[3] * 16, "lanczos", "disabled").movedim(1, -1))

    def keystone_of(k, stage):
        """What piece k's keystone locks: that shot's first frame as it is seen, from this stage ("lo", "hi"). A shot with a
        head handle starts out of sight (on a place's empty picture, say): its first frame shown is cut from it."""
        src = made[k]
        if not pieces[k]["lead"]:
            return src[stage].unbind()[0]
        if ("key", k, stage) not in rooms:
            x = src["seen"].get(stage)
            if x is None:
                x = nodes.VAEDecode().decode(vae, {"samples": src[stage]})[0].float().cpu()
                x = (pasted(k, x) if pastes(k) else x)[pieces[k]["lead"]:][:1].clone()
            rooms[("key", k, stage)] = one_frame(x[..., :3], src[stage].unbind()[0])
        return rooms[("key", k, stage)]

    def keep_first(k, shot, frames):
        """A shot kept by for the keystones that come from it, with its first frame shown (keystone_of); a draft's frames
        are scaled up here, so that one is cut from its own."""
        made[k] = {"lo": shot["lo"], "hi": shot["hi"],
                   "seen": {} if upscaler and shot["hi"] is None else {"lo" if shot["hi"] is None else "hi": frames[:1].clone()}}

    def opened(i, samples, mask=None):
        """A picture at the shot's start (pin ... start): the picture itself, cut to the film's shape, written into this
        latent's frame 0 and masked 0 the way the keystone is, so every shot that has it starts from the same frame and
        H3 can't draw its own copy of it. Where the shot gets the keystone, that is what it starts on."""
        g = next((g for g in pieces[i]["fpins"] if g.get("start")), None)
        if g is None or pieces[i]["key"]:
            return samples, mask
        v = samples.unbind()[0]
        key = (g["pic"], tuple(v.shape[-2:]))
        if key not in rooms:
            rooms[key] = one_frame(middle(pics[g["pic"]][:1, ..., :3]), v)   # then fitted: the upscale pass is a hair off the film's shape
        return keyed(samples, rooms[key], mask)

    def hush(i, samples, mask=None):
        """A shot's hidden start held silent, picture untouched. H3 often has someone talking from its first frame, and what
        was said before the shot is seen was cut off with those frames: held silent there, the line starts after."""
        if not hushed(pieces[i]):
            return samples, mask
        v, a = [t.clone() for t in samples.unbind()[:2]]
        mv, ma = (torch.ones_like(v), torch.ones_like(a)) if mask is None else [t.clone() for t in mask.unbind()[:2]]
        k = math.floor(pieces[i]["lead"] * FRAME_RESCALE + 1e-6)   # the whole sound latents inside it
        if "silence" not in rooms:
            rate, hop = int(getattr(audio_vae, "audio_sample_rate", 32000)), int(getattr(audio_vae, "downscale_ratio", 800))
            rooms["silence"] = VAEEncodeAudio.execute(vae=audio_vae, audio={"waveform": torch.zeros(1, 2, hop * (k + 12)), "sample_rate": rate}).args[0]["samples"]
        a[..., :k] = rooms["silence"][..., :k].to(a)
        ma[..., :k] = 0
        return NT((v, a)), NT((mv, ma))

    made = {}   # shot 1, and every shot a keystone comes from: see keep_first

    def pins(cond, a_lat, a_len, b_lat, bl, bridge_audio_t, lead=0, ends=(True, True)):
        """keyframe pins: the same latents passed as H3 keyframe guides; the bridge draws its own copy.
        ends: (guide from the left shot, guide to the right shot)."""
        av, aa = a_lat.unbind()[:2]
        bv, ba = b_lat.unbind()[:2]
        n = video_latent_t(PIN)
        kfs = list(cond[0][1].get("minimax_keyframes", []))

        def snd(lat, f, k):
            """k audio latents of a shot's sound from its frame f. H3 places a keyframe's sound at the keyframe's own
            moment, not on whole latents, so it is cut from the sound at that exact moment (see on_grid)."""
            z = on_grid(lat, f / FPS, k)
            if z is None or z.shape[:-1] != lat.shape[:-1]:
                f0 = round(f * FRAME_RESCALE)
                z = lat[..., f0:f0 + k]
            return z.to(lat).clone()

        if ends[0]:
            kfs.append({"resolved_frame_index": 0, "latent": av[:, :, -n:].clone(), "audio_latent": snd(aa, a_len - PIN, na)})
        if ends[1]:
            o = lead // 17 * 5
            end = {"resolved_frame_index": bl - PIN, "latent": bv[:, :, o:o + n].clone()}
            room = math.floor(bridge_audio_t - FRAME_RESCALE * (bl - PIN))
            if room > 0:
                end["audio_latent"] = snd(ba, lead, min(na, room))
            kfs.append(end)
        return node_helpers.conditioning_set_values(cond, {"minimax_keyframes": kfs})

    def load(fp):
        got = cache_get(fp) if cache_has(fp) else None
        return None if got is None else NT(got)

    def keep(fp, samples):
        if fp is not None:
            v, a = samples.unbind()[:2]
            cache_put(fp, v, a)

    def render_shot(i, enc):
        """enc is only needed (and only made) when something has to be rendered."""
        f_lo, f_hi = fps[i]
        s_lo, s_hi = seeds(i)
        cur["i"] = i
        fresh = fresh_lo = False
        lo = load(f_lo)
        if lo is None:
            cond, latent = enc()
            tell(piece=i, stage="lo", state="rendering")
            cond = guided(i, cond, latent["samples"])
            start, mask = based(i, latent["samples"])
            if pieces[i]["key"]:
                start, mask = keyed(start, keystone_of(key_at[i], "lo"), mask)
            start, mask = hush(i, *opened(i, start, mask))
            start, mask = sounded(i, start, mask)
            lo = sample(cond, start, R(i)["sigmas"], s_lo, mask)
            keep(f_lo, lo)
            fresh = fresh_lo = True
            _mark(f"{name(i)} sample")
            tell(piece=i, stage="lo", state="done", seconds=timing["secs"])
        else:
            tell(piece=i, stage="lo", state="cached")
        hi = None
        if upscaler and not pieces[i].get("draft"):
            hi = load(f_hi)
            if hi is not None:
                tell(piece=i, stage="hi", state="cached")
            if hi is None:
                cond, latent = enc()
                tell(piece=i, stage="hi", state="rendering")
                big = upscale(lo)
                cond = guided(i, cond, big)
                big, mask = based(i, big, True)
                if pieces[i]["key"]:
                    big, mask = keyed(big, keystone_of(key_at[i], "hi"), mask)
                big, mask = hush(i, *opened(i, big, mask))
                big, mask = sounded(i, big, mask)
                hi = polish(cond, big, s_hi, mask)
                keep(f_hi, hi)
                fresh = True
                _mark(f"{name(i)} upscale+polish")
                tell(piece=i, stage="hi", state="done", seconds=timing["secs"])
        used["rendered" if fresh_lo else "upscaled" if fresh else "cached"].append(name(i))
        return {"i": i, "lo": lo, "hi": hi, "len": pieces[i]["frames"], "rlen": pieces[i]["render"], "lead": pieces[i]["lead"]}

    def render_bridge(i, enc, a, b):
        f_lo, f_hi = fps[i]
        s_lo, s_hi = seeds(i)
        cur["i"] = i
        bl = pieces[i]["frames"]
        masked = pin_of(i) == "mask"
        hd = (pieces[i]["hold"], pieces[i]["drop"], pieces[i].get("hold_out", pieces[i]["hold"]))
        ends = (bool(pieces[i]["hin"]), bool(pieces[i]["hout"]))
        fresh = fresh_lo = False
        lo = load(f_lo)
        if lo is None:
            cond, latent = enc()
            tell(piece=i, stage="lo", state="rendering")
            cond = guided(i, cond, latent["samples"])   # its own pins, on the frames it draws itself
            if masked:
                start, mask = based(i, latent["samples"])
                start, mask = sounded(i, *held(start, a["lo"], a["rlen"], b["lo"], bl, b["lead"], hd, mask, ends))
                lo = sample(cond, start, R(i)["sigmas"], s_lo, mask)
            else:
                at = latent["samples"].unbind()[1].shape[-1]
                start, mask = sounded(i, *based(i, latent["samples"]))
                lo = sample(pins(cond, a["lo"], a["rlen"], b["lo"], bl, at, b["lead"], ends), start, R(i)["sigmas"], s_lo, mask)
            keep(f_lo, lo)
            fresh = fresh_lo = True
            _mark(f"{name(i)} sample")
            tell(piece=i, stage="lo", state="done", seconds=timing["secs"])
        else:
            tell(piece=i, stage="lo", state="cached")
        hi = None
        if upscaler and not pieces[i].get("draft"):
            hi = load(f_hi)
            if hi is not None:
                tell(piece=i, stage="hi", state="cached")
            if hi is None:
                cond, latent = enc()
                tell(piece=i, stage="hi", state="rendering")
                big = upscale(lo)
                cond = guided(i, cond, big)
                if masked:
                    big, mask = sounded(i, *held(big, a["hi"], a["rlen"], b["hi"], bl, b["lead"], hd, based(i, big, True)[1], ends))
                    hi = sample(cond, big, R(i)["up"], s_hi, mask)
                else:
                    at = latent["samples"].unbind()[1].shape[-1]
                    big, mask = sounded(i, *based(i, big, True))
                    hi = sample(pins(cond, a["hi"], a["rlen"], b["hi"], bl, at, b["lead"], ends), big, R(i)["up"], s_hi, mask)
                keep(f_hi, hi)
                fresh = True
                _mark(f"{name(i)} upscale+polish")
                tell(piece=i, stage="hi", state="done", seconds=timing["secs"])
        used["rendered" if fresh_lo else "upscaled" if fresh else "cached"].append(name(i))
        return {"i": i, "lo": lo, "hi": hi, "len": bl}

    def to_film_size(imgs, lo):
        """A draft piece's frames (its first stage) scaled to the size of the finished pieces beside it: the size
        the upscale pass gave the first piece that isn't a draft, read off its cached second stage."""
        if "film_hw" not in st:
            st["film_hw"] = None
            k = next((k for k in range(len(pieces)) if not pieces[k].get("draft")), None)
            big = load(fps[k][1]) if k is not None and fps[k][1] else None
            if big is not None:
                (bh, bw), (lh, lw) = big.unbind()[0].shape[-2:], lo.unbind()[0].shape[-2:]
                st["film_hw"] = (round(bh * imgs.shape[1] / lh), round(bw * imgs.shape[2] / lw))
        hw = st["film_hw"]
        if hw is None or tuple(imgs.shape[1:3]) == hw:
            return imgs
        out = torch.empty((imgs.shape[0], hw[0], hw[1], imgs.shape[3]), dtype=imgs.dtype)
        for a in range(0, imgs.shape[0], 16):
            x = imgs[a:a + 16].movedim(-1, 1).float()
            out[a:a + 16] = torch.nn.functional.interpolate(x, size=hw, mode="bilinear", align_corners=False).clamp(0, 1).movedim(1, -1)
        return out

    def heard(r):
        """A piece's sound: [1, C, S] and its rate, its hidden start still on it."""
        samples = r["hi"] if r["hi"] is not None else r["lo"]
        if r.get("i") is not None and pieces[r["i"]]["cps"] is not None and pieces[r["i"]]["snd"] is not None:
            # a recording copied into it: at its own level. Comfy's node turns each loud clip down by itself, so a
            # recording running over a cut would change level there
            wf = audio_vae.decode(samples.unbind()[-1]).movedim(-1, 1).float().cpu()
            sr = int(getattr(audio_vae, "audio_sample_rate_output", getattr(audio_vae, "audio_sample_rate", 44100)))
        else:
            aud = vae_decode_audio(audio_vae, {"samples": samples})
            wf, sr = aud["waveform"].float().cpu(), aud["sample_rate"]
        return wf, sr

    def decode(r, paste=True):
        if r.get("i") is not None:
            tell(piece=r["i"], stage="dec", state="doing")
        imgs = nodes.VAEDecode().decode(vae, {"samples": r["hi"] if r["hi"] is not None else r["lo"]})[0].float().cpu()
        wf, sr = heard(r)
        if paste and r.get("i") is not None and pastes(r["i"]):
            imgs = pasted(r["i"], imgs)
        lead = r.get("lead", 0)
        if lead:
            imgs, wf = imgs[lead:], wf[..., round(lead / FPS * sr):]
        if r.get("i") is not None and pieces[r["i"]].get("draft") and r["hi"] is None and upscaler:
            imgs = to_film_size(imgs, r["lo"])
        if r.get("i") is not None:
            tell(piece=r["i"], stage="dec", state="done")
        return imgs, wf, sr

    st = {"sink": None, "audio": None, "sr": None, "stamped": 0}

    def place(i, r, dec=None):
        nm, s = name(i), starts[i]
        j = joint(i)  # None: nothing shared with what is placed (the first piece, a hard cut): no blend, in picture or sound
        fade = PIN if j and j[1] != "mask" else 0  # masked pins decode as the same frames: plain cuts
        imgs, wf, sr = dec if dec is not None else decode(r)
        _mark(f"{nm} decode")
        if st["sink"] is None:
            hh, ww = imgs.shape[1], imgs.shape[2]
            st["sink"] = FrameSink(F, (hh, ww), stream_to or _stream_path({}, F, hh, ww), proxy=not stream_to)  # stream_to: the caller has the file
            st["sr"] = sr
            st["audio"] = torch.zeros((1, wf.shape[1], round(F / FPS * sr)), dtype=torch.float32)
        seg = imgs[:max(0, min(imgs.shape[0], r["len"], F - s))]
        if j:
            m = min(j[0], seg.shape[0])
            d = (st["sink"].get(s, s + m) - seg[:m].float()).abs().mean(dim=(1, 2, 3)) * 255
            print(f"{tag} join {nm} @ {s}: mean abs diff over the {m} shared frames "
                  f"{' '.join(f'{x:.2f}' for x in d.tolist())} (0-255)")
        st["sink"].place(1 if fade else 0, s, seg, fade)
        del imgs, seg
        place_sound(r, wf, s, j, fade)

    def place_sound(r, wf, s, j, fade):
        out = st["audio"]
        spf = st["sr"] / FPS
        a0 = round(s * spf)
        want = max(0, min(round(r["len"] * spf), out.shape[-1] - a0))
        seg_a = wf[..., :want]
        if seg_a.shape[-1] < want:
            seg_a = torch.nn.functional.pad(seg_a, (0, want - seg_a.shape[-1]))
        ab = min(max(round(fade * spf), round(0.05 * st["sr"])), want) if j else 0
        if ab:
            ramp = torch.linspace(0, 1, ab + 2)[1:-1]
            out[..., a0:a0 + ab] = out[..., a0:a0 + ab] * (1 - ramp) + seg_a[..., :ab] * ramp
        out[..., a0 + ab:a0 + want] = seg_a[..., ab:]

    def colorfix(i, br_dec, b_imgs):
        tell(piece=i, stage="ease", state="doing")
        try:
            return colorfix_now(i, br_dec, b_imgs)
        finally:
            tell(piece=i, stage="ease", state="done")

    def colorfix_now(i, br_dec, b_imgs):
        """Ease the bridge's free frames onto the real frames at both ends: a per-channel quantile curve where the
        free part starts (vs the left shot's frames just before it) and one where it ends (vs the right shot's
        first frames), blended linearly across the free part. Takes out the brightness step where free frames
        meet pinned ones. An end the bridge doesn't hold is a hard cut to another picture: no ease at that end,
        and the other end's fades out toward it."""
        imgs = br_dec[0]
        hin, hout = pieces[i]["hin"], pieces[i]["hout"]
        b0, f0, f1, k = starts[i], hin, pieces[i]["frames"] - hout, 3
        qs = torch.linspace(0, 1, 65)

        def curve(src, ref):
            src = src[:, ::4, ::4].reshape(-1, 3).float()
            ref = ref[:, ::4, ::4].reshape(-1, 3).float()
            return [(torch.quantile(src[:, ch], qs).numpy(), torch.quantile(ref[:, ch], qs).numpy()) for ch in range(3)]

        # an edit that pastes: the shots' frames are already pasted and the bridge's aren't yet (the paste comes
        # after the ease, so the source's own pixels are never eased). The curves compare like with like.
        like = (lambda x, at: pasted(i, x.clone(), at)) if pastes(i) else (lambda x, at: x)
        ca = curve(like(imgs[f0:f0 + k], f0), st["sink"].get(b0 + f0 - k, b0 + f0)) if hin else None
        cb = curve(like(imgs[f1 - k:f1], f1 - k), b_imgs[:k]) if hout else None
        same = [(qs.numpy(), qs.numpy())] * 3  # a curve that changes nothing

        # The ease is for the small brightness step between frames of one continuous picture. If an end of
        # the bridge shows a different picture from its shot (the bridge cut to another framing), the curve
        # would "correct" one image toward another, so that end is left alone.
        def sane(c, end):
            shift = float(np.mean([np.abs(y - x).mean() for x, y in c])) * 255
            if shift <= 6:
                return c
            print(f"{tag} {name(i)}: its {end} frames differ from the shot's by {shift:.1f} levels, which is a "
                  f"different picture, not a brightness step; no color ease at that end")
            return [(x, x) for x, _ in c]

        ca, cb = sane(ca, "first free") if ca else same, sane(cb, "last free") if cb else same
        # Eased in place, on the decode this function was handed. A 15 s piece at 1.5 MP is 6.8 GB of frames;
        # a working copy and a clamped copy on top of it ran the machine out of RAM (11-29).
        was_a, was_b = imgs[f0:f0 + k].clone(), imgs[f1 - k:f1].clone()
        n = f1 - f0

        def interp(x, xp, fp):
            """np.interp for a whole batch of frames: x of any shape, xp and fp one curve's 65 points."""
            j = (torch.searchsorted(xp, x.contiguous(), right=True) - 1).clamp_(0, xp.numel() - 2)
            x0, x1 = xp[j], xp[j + 1]
            t = torch.where(x1 > x0, (x - x0) / (x1 - x0).clamp_min(1e-300), (x >= x1).to(x.dtype)).clamp_(0, 1)
            return fp[j] + t * (fp[j + 1] - fp[j])

        def ease(dev):
            # on the card, a few frames at a time, in the precision np.interp works in (it took 55 ms a frame on
            # the CPU, 45 s of a 77 s film at 960x544)
            curves = [[torch.tensor(np.asarray(c[ch][k]), dtype=torch.float64, device=dev) for k in (0, 1)] for c in (ca, cb) for ch in range(3)]
            step = max(1, 4_000_000 // (imgs.shape[1] * imgs.shape[2]))   # about half a GB at work at a time
            for a in range(f0, f1, step):
                b = min(a + step, f1)
                x = imgs[a:b].to(dev, torch.float64)
                wt = ((torch.arange(a, b, device=dev, dtype=torch.float64) - f0 + 0.5) / n).view(-1, 1, 1)
                for ch in range(3):
                    x[..., ch] = (1 - wt) * interp(x[..., ch], *curves[ch]) + wt * interp(x[..., ch], *curves[3 + ch])
                imgs[a:b] = x.to(imgs.dtype).cpu()

        dev = comfy.model_management.get_torch_device()
        try:
            comfy.model_management.free_memory(0.75 * 2**30, dev)
            ease(dev)
        except comfy.model_management.OOM_EXCEPTION:   # no room on the card: the same sums on the CPU
            comfy.model_management.soft_empty_cache()
            ease(torch.device("cpu"))
        a_gain = (imgs[f0:f0 + k] - was_a).mean().item() * 255
        b_gain = (imgs[f1 - k:f1] - was_b).mean().item() * 255
        print(f"{tag} {name(i)} color eased onto its shots: {a_gain:+.2f} levels where it leaves {name(i - 1)}, "
              f"{b_gain:+.2f} where it reaches {name(after(pieces, i))}")
        return (imgs.clamp_(0, 1),) + tuple(br_dec[1:])

    def settle(upto):
        """Frames before `upto` can no longer change: label them (if asked) and let the sink write them out.
        Labels go on only here, so nothing that compares frames ever sees one."""
        sink = st["sink"]
        upto = min(upto, F)
        if frame_labels:
            for n in range(st["stamped"], upto):
                if sink.path is None:
                    arr = draw_label(sink._u8(sink.buf[n]).numpy(), n, pieces, starts)
                    sink.buf[n] = torch.from_numpy(arr).float() / 255
                else:
                    o = n - sink.p0
                    sink.frames[o] = torch.from_numpy(draw_label(sink.frames[o].numpy(), n, pieces, starts))
            st["stamped"] = max(st["stamped"], upto)
        sink.flush(upto)

    color = bool(bridge_color)

    # a piece the upscale pass finishes is made from its neighbours' finished frames. One of them a draft, and the
    # piece not in the cache already: refused here, before anything renders
    if upscaler:
        for i, p in enumerate(pieces):
            if p.get("draft") or (use_cache and fps[i] and cache_has(fps[i][1])):
                continue
            near = (([i - 1] if p["hin"] else []) + ([after(pieces, i)] if p["hout"] else []) if p["kind"] == "bridge" else
                    [key_at[i]] if p["key"] else [])
            k = next((k for k in near if pieces[k].get("draft")), None)
            if k is not None:
                raise ValueError(f"{name(i)} is finished by the upscale pass and {name(k)} is a draft: "
                                 + ("a finished bridge is made from its shots' finished frames" if p["kind"] == "bridge" else
                                    f"its keystone is {name(k)}'s finished first frame")
                                 + f". Take draft off {name(k)}, or put draft on {name(i)} as well")
    # every step the take will go through, for the page's progress line and its time left: which pieces render, which
    # have their words and references to read first, which bridges are eased; then each step is told as it starts
    tell(event="pieces", upscale=bool(upscaler), frames=F, post=post_work(pieces, starts),
         pieces=[{"name": name(i), "kind": p["kind"], "frames": p["frames"], "render": p["render"],
                  "cached": [cache_has(fps[i][0]), bool(upscaler) and cache_has(fps[i][1])],
                  "read": not (use_cache and cached(i)) and not (use_cache and read_has(p.get("enc_fp"))),
                  "ease": color and p["kind"] == "bridge", "work": work(i)}
                 for i, p in enumerate(pieces)])

    # Print Film on the storyboard page: every piece is made and its take is a file already. The picture comes from those
    # files, so nothing is decoded again but the sound, which is still taken as it was made (a take's file has its own volume)
    clips = film_clips(film, pieces, starts) if film and use_cache and not frame_labels and all(cached(i) for i in range(P)) else None
    if clips:
        for i, p in enumerate(pieces):
            comfy.model_management.throw_exception_if_processing_interrupted()
            up = bool(upscaler) and not p.get("draft")
            x = load(fps[i][1 if up else 0])
            if x is None:   # its cache file went away meanwhile: the whole film the long way
                clips = None
                used["cached"].clear()
                st.update(audio=None, sr=None)
                break
            for stage in ("lo", "hi") if up else ("lo",):
                tell(piece=i, stage=stage, state="cached")
            tell(piece=i, stage="dec", state="doing")
            r = {"i": i, "lo": x, "hi": None, "len": p["frames"]}
            wf, st["sr"] = heard(r)
            lead = p["lead"] if p["kind"] == "shot" else 0
            if st["audio"] is None:
                st["audio"] = torch.zeros((1, wf.shape[1], round(F / FPS * st["sr"])), dtype=torch.float32)
            j = joint(i)
            place_sound(r, wf[..., round(lead / FPS * st["sr"]):], starts[i], j, PIN if j and j[1] != "mask" else 0)
            used["cached"].append(name(i))
            tell(piece=i, stage="dec", state="done")
    if not clips:
        # shot 1: from the pictures alone
        enc0 = []

        def enc_first():  # asked for once by each stage that renders; the text encoder runs once
            if not enc0:
                enc0.append(encode(pieces[0], None))
            return enc0[0]

        prev = render_shot(0, enc_first)
        enc0.clear()
        dec0 = decode(prev)
        keep_first(0, prev, dec0[0])
        still = None
        if use_still:
            # always cut from the first stage, upscaled run or not: the later pieces are then handed the same
            # picture either way, so turning the upscale on reuses every cached first-stage piece (and keeps
            # the performance that was approved at preview size)
            # (an edit that pastes: from the pasted frames in both cases, and the pieces' cache name says so)
            src = dec0[0] if prev["hi"] is None else decode({"i": 0, "lo": prev["lo"], "hi": None, "lead": prev["lead"]})[0]
            mid = src.shape[0] // 2
            still = src[mid:mid + 1].clone()
            del src
            plan += f"\n  the still = frame {mid} of shot 1"
        place(0, prev, dec0)
        loop_head = dec0[0][:max(3, PIN, pieces[-1]["hout"])].clone() if pieces[-1].get("loop") else None
        del dec0

        # every later piece that has to be rendered is encoded now, in one go, so the text encoder comes back
        # only once. Pieces coming from the cache aren't encoded at all.
        enc, seen = {}, {}
        for i in range(1, P):
            p = pieces[i]
            if use_cache and cached(i):
                continue
            key = (p["text"], p["render"], tuple(p["pics"]), p["vstart"] if p["video"] else None, tuple(p["auds"]),
                   p["astart"] if cp is not None and cp in p["auds"] else None,
                   tuple((g["i2v"], g["pic"]) for g in p["fpins"] if g.get("i2v")), tuple(p["cut"]),
                   tuple(sorted(p.get("vrolled", {}).items())), tuple((j, off) for j, (_, off, _) in sorted((p.get("rolled") or {}).items())),
                   # which of the loader's videos and sounds, at what size, which cards' RefMods, its own edit: two shots
                   # can read the same after the tags are renumbered (<Video 1> in both) and still be handed different ones
                   tuple(tuple(x) for x in p["refs"]), tuple(sorted((p.get("vsize") or {}).items())),
                   tuple((id(m), round(float(x), 4)) for m, x in p["mrows"]) if p["mrows"] is not None else None,
                   json.dumps(p.get("pedit"), sort_keys=True, default=str))
            if key not in seen:  # pieces with the same words, length and media (the same stretch of the video) share one encode
                seen[key] = encode(p, still)
                _mark(f"encode piece {i + 1}/{P}")
            else:
                tell(piece=i, stage="read", state="done")
            enc[i] = seen[key]
        if read_before:
            print(f"{tag} words and references read on an earlier take and not again: {', '.join(read_before)}")

        def get_enc(i):
            if i not in enc:  # the cache file went away between the check and the render
                enc[i] = encode(pieces[i], still)
            return enc[i]

        # each later shot, with the bridge before it when there is one (a shot straight after a shot: a hard cut)
        for i in [k for k in range(1, P) if pieces[k]["kind"] == "shot"] + ([P - 1] if pieces[-1].get("loop") else []):
            comfy.model_management.throw_exception_if_processing_interrupted()
            if pieces[i].get("loop"):   # the bridge back into shot 1, from the last shot's frames and shot 1's own
                head = {"i": 0, "lo": made[0]["lo"], "hi": made[0]["hi"], "len": pieces[0]["frames"], "rlen": pieces[0]["render"], "lead": pieces[0]["lead"]}
                br = render_bridge(i, lambda: get_enc(i), prev, head)
                br_dec = colorfix(i, decode(br, paste=False), loop_head) if color else decode(br, paste=False)
                if pastes(i):
                    br_dec = (pasted(i, br_dec[0]),) + tuple(br_dec[1:])
                place(i, br, br_dec)
                del br_dec, br
                print(f"{tag} rendered {name(i)}, back into {name(0)}: the film loops")
                break
            shot = render_shot(i, lambda: get_enc(i))
            cur_dec = None
            if i in key_at.values():   # a later shot opens on its first frame
                cur_dec = decode(shot)
                keep_first(i, shot, cur_dec[0])
            if pieces[i - 1]["kind"] != "bridge":
                place(i, shot, cur_dec)
                print(f"{tag} rendered {name(i)}/{N}, a hard cut from {name(i - 1)}")
                settle(starts[i + 1] if i < P - 1 else F)
                prev = shot
                continue
            br = render_bridge(i - 1, lambda: get_enc(i - 1), prev, shot)
            if color:
                cur_dec = cur_dec or decode(shot)
                jt = joint(i)  # the shot waits while its bridge is decoded and eased: held small, its seam frames as they are
                cur_dec = (st["sink"].hold(cur_dec[0], max(3, PIN, jt[0] if jt else 0)),) + tuple(cur_dec[1:])
                br_dec = colorfix(i - 1, decode(br, paste=False), cur_dec[0])
                if pastes(i - 1):
                    br_dec = (pasted(i - 1, br_dec[0]),) + tuple(br_dec[1:])
                place(i - 1, br, br_dec)
                del br_dec
                place(i, shot, cur_dec)
                del cur_dec
            else:
                place(i - 1, br)
                place(i, shot, cur_dec)
            print(f"{tag} rendered {name(i)}/{N} + {name(i - 1)}")
            settle(starts[i + 1] if i < P - 1 else F)
            prev = shot
            del br
        settle(F)

    tell(event="doing", what="together" if has_post(pieces) else "write")
    vol = read_volume(volume)
    mixing, fades = bool(sound and refs and mix_ev), None
    if mixing and vol == "level":
        # level rides the scene's own sound first and the mixed song goes in after, so nothing pulls the song
        # down under a line; then one gain for the whole file (match), the same loudness level would have given
        from .rolling_core import ride_sound
        st["audio"] = ride_sound(st["audio"], st["sr"])
        vol = "match"
    if clips:
        import types
        hh, ww = next((c[1:] for c, p in zip(clips, pieces) if not p.get("draft")), clips[0][1:])
        st["sink"] = types.SimpleNamespace(H=hh, W=ww, path=stream_to, keep_proxy=not stream_to)
        print(f"{tag} the picture comes from the takes' own files: nothing is decoded again but the sound")
    if has_post(pieces) or clips:   # the film as it is shown: trims, speed, reverse, freeze, colour, fades, dissolves, volume
        st["sink"], st["audio"], F, fades = post_film(st["sink"], st["audio"], st["sr"], pieces, starts, stream_to, tag,
                                                      _ClipReader(clips, pieces, starts, hh, ww) if clips else None)
    if mixing:   # under the film as it is shown: a song isn't cut, stretched or silenced with the shots over it
        mix_under(st["audio"], st["sr"], mix_ev, refs, tag, mix_shift, fades)
    final_audio = {"waveform": st["audio"], "sample_rate": st["sr"]} if sound else None
    tell(event="doing", what="write")
    frames_out = st["sink"].finish(final_audio, vol)
    tell(event="doing", what="done")
    if st["sink"].path:
        plan += f"\n  full video: {st['sink'].path}"
    if use_cache:
        line = (f"rendered {len(used['rendered'])} of {P} pieces"
                + (f" ({', '.join(used['rendered'])})" if used["rendered"] else "")
                + (f"; upscaled from a cached first stage: {', '.join(used['upscaled'])}" if used["upscaled"] else "")
                + (f"; from the piece cache: {', '.join(used['cached'])}" if used["cached"] else ""))
        plan += "\n  " + line
        print(f"{tag} {line}")
    if report is not None:
        report.update({"lock": lock_words(lk), "lock_preview": lock_preview, "dials": dict(dials), "holds": {w: holds[k] for w, k, _ in PIN_HOLDS if k in holds}, "upscaler": up_kind, "model_kind": kind, "audio": audio, "audio_2": audio_2, "sound": bool(sound), "source": source_words(sv), "frames": F, "width": st["sink"].W, "height": st["sink"].H, "path": st["sink"].path, "used": used,
                       "pieces": [{"name": name(i), "kind": p["kind"], "start": starts[i], "frames": p["frames"],
                                   "gi": p.get("gi"), "cache": [x for x in fps.get(i) or () if x],
                                   "hold": p.get("hold"), "hin": p.get("hin"), "hout": p.get("hout"),
                                   # what this piece was handed (the results page's per-piece view)
                                   "sent": {"words": p.get("sent_text") or resolved(p, False)[0],
                                            "pictures": [j + 1 for j in p["pics"]], "still": bool(p.get("still")),
                                            "video": bool(p.get("video")), "sounds": len(p.get("auds") or []),
                                            # out of the media loader, by its numbers: videos, and sounds (ref_sounds)
                                            "loader_videos": [v + 1 for v in p["refs"][0]],
                                            "loader_sounds": [n + 1 for n, (k, j) in enumerate(ref_sounds(shape))
                                                              if j in p["refs"][1 if k == "t" else 2]],
                                            "rendered": p["render"], "runup": p.get("lead", 0),
                                            "keystone": bool(p.get("key")), "keystone_from": p.get("key_from")},
                                   "pins": [{"frame": g["frame"], "sound": ("ref_audio", "ref_audio_2")[g["aud"]]} if "aud" in g else
                                            {"frame": g["frame"], "sound": f"audio {g['laud']}"} if "laud" in g else
                                            {"frame": g["frame"], "picture": g["slot"], **({"start": True} if g.get("start") else {})} if not g.get("clip") else
                                            {"frame": g["frame"], "source": list(g["clip"])} for g in p["fpins"]]}
                                  for i, p in enumerate(pieces)]})
    return frames_out, final_audio, plan


# ---------------------------------------------------------------- a place drawn by H3 itself

PLACE_FRAMES = 73  # 3 seconds


def place_frame(model, clip, vae, audio_vae, words, width, height, steps, sampler_name, scheduler, seed,
                ref_image_size, pictures=(), mods=None, stack_pictures="every 4th", cond_tag=None,
                frames=PLACE_FRAMES, model_kind=None, eta=None, s_noise=None,
                pin_hold=None, pin_hold_sound=None):
    """One picture of a place, made by H3 from words: a short clip rendered with the same model, pictures and
    RefMods as the scene it is for, and its middle frame. The caller puts that frame in a picture slot, and from
    there it is a reference picture like any other.

    The frame is kept as a PNG under a fingerprint of everything that went into it (piece_cache/places), and is
    always read back from that file, so the same words, seed and settings hand over the identical picture on
    every run and the pieces rendered with it are found in the piece cache again.

    -> (image [1, H, W, 3] float, {"cached", "seconds", "file"})"""
    from PIL import Image
    tag = "[H3 Rolling Timeline]"
    words = (words or "").strip()
    if not words:
        raise ValueError("place is on and place_prompt is empty: it needs the words that describe the place")
    w, h = max(32, int(width) // 32 * 32), max(32, int(height) // 32 * 32)
    frames = align(max(int(frames), MIN_LEN))
    pics = [p for p in pictures if p is not None]
    try:
        key = _fp("place", CACHE_VERSION, model_id(model), weights_id(clip), weights_id(vae), weights_id(audio_vae),
                  w, h, ref_image_size, sampler_name,
                  [steps, scheduler], words, frames, int(seed),
                  [_tensor_id(p) for p in pics],
                  [[_tensor_id(m.latent), m.kind, round(float(x), 4)] for m, x in mods] if mods is not None else None,
                  stack_pictures, cond_tag, *(["kind", "image"] if read_kind(model_kind) == "image" else []),
                  *([["dials", sorted(sampler_dials(sampler_name, eta, s_noise).items()), sorted(read_holds(pin_hold, pin_hold_sound).items())]]
                    if sampler_dials(sampler_name, eta, s_noise) or read_holds(pin_hold, pin_hold_sound) else []))
    except Exception as e:  # the same failure turns the piece cache off in run_timeline; here it means: draw it again
        print(f"{tag} place: couldn't fingerprint the inputs ({e}); drawing it fresh, and it won't be found again")
        key = _fp("place, not fingerprinted", time.time(), words, int(seed))
    d = royale_config.cache_dir("places")
    royale_config.trim_days(d, royale_config.size("places_keep_days"))
    path = os.path.join(d, key + ".png")
    info = {"cached": os.path.exists(path), "seconds": None, "file": path}
    if not info["cached"]:
        t0 = time.time()
        out, _, _ = run_timeline(
            model, clip, vae, audio_vae, {"pieces": [{"kind": "shot", "frames": frames, "prompt": words}]}, words, "",
            frames, frames, w, h, steps, sampler_name, scheduler, int(seed), ref_image_size, sound=False,
            pictures=list(pictures), keystone=False, mods=mods,
            stack_pictures=stack_pictures, cond_tag=cond_tag, model_kind=model_kind, eta=eta, s_noise=s_noise,
            pin_hold=pin_hold, pin_hold_sound=pin_hold_sound)
        if out.shape[0] != frames:
            raise ValueError(f"the place clip came back as {out.shape[0]} frames, not {frames}; no frame was taken")
        arr = (out[frames // 2].float().clamp(0, 1) * 255).round().byte().cpu().numpy()
        del out
        tmp = path + ".tmp"
        Image.fromarray(arr).save(tmp, format="PNG")
        os.replace(tmp, path)
        info["seconds"] = round(time.time() - t0, 1)
        print(f"{tag} place: frame {frames // 2} of a {frames}-frame clip on seed {seed}, {info['seconds']}s")
    else:
        print(f"{tag} place: seed {seed} was already drawn with these words and settings; using that picture")
    img = torch.from_numpy(np.asarray(Image.open(path).convert("RGB")).copy()).float().div(255.0).unsqueeze(0)
    return img, info

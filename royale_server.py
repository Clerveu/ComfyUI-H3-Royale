"""The Royale results page, served by Comfy itself: http://<comfy>:8188/h3royale

  GET  /h3royale                      the page (royale_page/index.html, read from disk on every request)
  GET  /h3royale/page/<file>          the page's own .js and .css files, and the tutorials' pictures, videos and sounds
  GET  /h3royale/musicvideo            the music video page (royale_page/musicvideo.html): a song, its lyrics and
                                      a timeline of shots, written out as a storyboard for the Royale node
  GET  /h3royale/storyboard           the storyboard page (royale_page/storyboard.html): a film as shots, joins and
                                      cards, written out as a storyboard for the Royale node
  POST /h3royale/sb/plan              {storyboard, prompt, pictures, tracks, sounds, seed, checks, refmods}: what each piece would be sent;
                                      with checks (the film's settings), everything a run refuses before rendering
                                      (storyboard.build, nothing rendered): {pieces: [{kind, prompt, media, frames,
                                      seed}], notes} or {error}
  POST /h3royale/sb/check             {settings, prompt, storyboard, media}: the film through the Royale box's own run, up to
                                      where it would start drawing or rendering: {ok} or {error: what a run refuses}
  POST /h3royale/sb/keep              {project, name, run, file, start, frames, cache: [names]}: that stretch of a
                                      run's take saved as the project's own clip, and its pieces held in the piece
                                      cache whatever the cache's size; answers {file}
  POST /h3royale/sb/speech            {file}: the spoken lines of a sound in the input folder, read in the background
                                      (royale_speech.py): {id}
  GET  /h3royale/sb/speech            {model}: whether the speech model is there; ?id= that reading: {state, doing, at,
                                      lines, language, error}
  GET  /h3royale/sb/loop              ?file, t0, t1: how a sound in the input folder is looped as ambience: {hop, fade,
                                      passes: [[from, to]]}, in hops of that part of it (rolling_timeline.loop_plan)
  GET  /h3royale/sb/take/<project>/<file>    a clip kept that way
  GET  /h3royale/sb/rev/<project>/<file>     that clip backwards and silent, written the first time it is asked for
  GET  /h3royale/sb/proxy/<project>/<file>   ?rev=1: a small silent copy of that clip (or of it backwards) with every
                                      frame a keyframe, for scrubbing; written the first time, one at a time
  GET  /h3royale/sb/pic               ?file, rotate, mirror, crop, size, w: a picture as the media loader hands it to H3
  POST /h3royale/sb/drop              {project, files or all}: removes kept clips (a deleted take or project)
  GET  /h3royale/files?where=input|output&kind=picture|video|sound    the files of that kind anywhere in Comfy's
                                      input or output folder, newest first: [{file: "sub/folder/name.png", t}]
  POST /h3royale/sb/export            {project, folder, files: [{file, as}]}: kept clips copied into the export folder
                                      (Settings; Comfy's output/h3_storyboard), <folder>/<as>.mp4; answers {folder}
  GET  /h3royale/sb/space             the space each film's kept clips take: {films: {project: bytes}, total}
  GET  /h3royale/runs                 every v2 run in output/h3_royale, newest first, one row each (a run whose
                                      name an older run already has is given a number, kept in its page.json):
                                      id, name, started, finished, status, arms, seeds, takes, done, failed, mode,
                                      still, what, notes, origin, words
       ?since=<rev>                   {boot, rev, runs: the rows that changed after <rev>, ids: every run there is}
  GET  /h3royale/search?q=            {words, hits: {run id: [1 or 0 per word]}}: name, prompt, storyboard, notes,
                                      arm labels, take notes
  GET  /h3royale/run/<id>/<file>      royale.json (with the page's name and notes, a still and a proxy named per
                                      take, and no words when keep_words is off), ratings.json, job.json, a take's
                                      mp4 (range requests work, so video seeks), its .jpg still (made the first time
                                      it is asked for), a place's png; ?dl=1 sends it as a download
  POST /h3royale/run/<id>/meta        {name, notes, place}: kept in page.json in the run folder
  POST /h3royale/run/<id>/rate        {key, patch} or {prefs}: merged into ratings.json; answers with all of it
  POST /h3royale/run/<id>/delete      removes the run folder (not while it is rendering)
  POST /h3royale/run/<id>/control     {stop_after, order}: kept in control.json, which the run reads between
                                      takes (rolling_royale.py)
  GET  /h3royale/run/<id>/frame/<take file>/<n>     frame n of a take as a small jpg (the join strip)
  POST /h3royale/run/<id>/export      {takes: [arm-take], labels: [png data] or [], w, h, label_h, cols or pos: [[col, row]],
                                      canvas: [w, h] or null, sound}: one mp4 of those takes
                                      side by side on one playhead, each under its label; answers {file}
  POST /h3royale/run/<id>/queue       {what: upscale, arm, take}, {what: place, seed}, {what: continue} or
                                      {what: places}: builds a job from the run's job.json (royale_jobs.py) and puts
                                      it in Comfy's queue
  POST /h3royale/agent                {do: a command, ...} or a list of them: done by the storyboard page that is open
                                      (royale_page/agent.js), in a browser someone sees or a hidden one; {do: help} lists them
  GET  /h3royale/agent                the same as {do: help}
  GET  /h3royale/status               {keep_words, cache: {files, bytes}}
  GET  /h3royale/disk                 [{what, path, files, bytes, n}]: everything the pack keeps on disk (royale_disk.py)
  POST /h3royale/disk/clear           {what: cache, runs, added or speech; days: runs older than that (0 = every one); look: true =
                                      only count it; open: the film open on the page, as text} -> {files, bytes, left}
  POST /h3royale/disk/remove          all of it, but for the printed films -> {left: [paths], pack: the pack's own folder}
  POST /h3royale/cache/clear          empties the cache
  GET  /h3royale/where                {root, sep}: the folder the runs are saved in, for the pages' Copy path
"""
import asyncio
import base64
import importlib
import json
import os
import re
import shutil
import subprocess
import time

from aiohttp import web

import folder_paths

from . import royale_config, royale_disk, royale_proxy, royale_speech

PAGE_DIR = os.path.join(os.path.dirname(__file__), "royale_page")
RUN_ID = re.compile(r"^[0-9]{8}_[0-9]{6}$")
FILE = re.compile(r"^[A-Za-z0-9_.-]+\.(json|mp4|png|jpg)$")
SB_ID = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
SB_FILE = re.compile(r"^[A-Za-z0-9_-]{1,80}\.mp4$")
PAGE_FILE = re.compile(r"^[a-z0-9_.-]+\.(js|css|jpg|mp4|mp3|wav)$")
BOOT = time.time()

_index = {}                 # run id -> {sig, man, row, hay, body, etag}; man None = not a v2 run
_state = {"rev": 0, "listed": 0.0, "ids": []}
_locks = {}
_stills = asyncio.Semaphore(2)


def _root():
    """Where new runs go."""
    return royale_config.runs_dir()


def _roots():
    """Every folder runs are listed from: the one in Settings, Comfy's output folder, and those it was set to before."""
    return royale_config.runs_dirs()


def _dir(rid):
    """A run's folder, in whichever of the folders it is."""
    for root in _roots():
        d = os.path.join(root, rid)
        if os.path.isdir(d):
            return d
    return os.path.join(_root(), rid)


def _run_dir(request):
    rid = request.match_info["run"]
    if not RUN_ID.match(rid):
        raise web.HTTPNotFound()
    d = _dir(rid)
    if not os.path.isdir(d):
        raise web.HTTPNotFound()
    return d


def _stat(path):
    try:
        s = os.stat(path)
        return (s.st_mtime_ns, s.st_size)
    except OSError:
        return None


def _read_json(path, tries=4):
    """A run rewrites royale.json after every take, and on Windows a read can land in the middle of the swap:
    tried a few times, then None."""
    for k in range(tries):
        try:
            with open(path, "rb") as f:
                return json.loads(f.read())
        except FileNotFoundError:
            return None
        except (OSError, ValueError):
            if k < tries - 1:
                time.sleep(0.02)
    return None


async def _save_json(path, data):
    """Written beside the file and swapped in; False when the swap can't land (the file is held open)."""
    tmp = f"{path}.{os.getpid()}.{time.time_ns()}.tmp"
    landed = False
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=1)
        for _ in range(40):
            try:
                os.replace(tmp, path)
                landed = True
                break
            except PermissionError:
                await asyncio.sleep(0.05)
    except OSError:
        pass
    finally:
        if not landed:
            try:
                os.remove(tmp)
            except OSError:
                pass
    return landed


TRACK = re.compile(r"""\btrack\s+("[^"]*"|'[^']*'|\S+)""", re.I)  # as rolling_royale.hide_track


def _no_words(man):
    """The manifest with what was typed taken out, the way a run made with keep_words off is written: prompt,
    storyboard, arms box, plan, place words, slot words (in settings, diffs and labels), who a lock tracks, what
    each piece was sent, the copies of the pictures and the label of the take the run came from."""
    man.update(prompt="", storyboard="", arms_box="", plan="", privacy="no words")
    man.pop("pictures", None)
    if isinstance(man.get("place"), dict):
        man["place"]["words"] = ""
    for pl in man.get("more_places") or []:
        if isinstance(pl, dict):
            pl["words"] = ""
    if isinstance(man.get("origin"), dict) and man["origin"].get("label") not in (None, "", "baseline"):
        man["origin"]["label"] = "an arm" if man["origin"].get("arm") else "baseline"
    numbered = {}

    def number(k, v):
        return f"(words {numbered.setdefault((k, v), sum(1 for x in numbered if x[0] == k) + 1)})" if v else ""

    def scrub(S):
        if isinstance(S, dict):
            if isinstance(S.get("slots"), dict):
                S["slots"] = {k: number(k, v) if not str(v).startswith("(words ") else v for k, v in sorted(S["slots"].items())}
            if S.get("lock"):
                S["lock"] = TRACK.sub("track (words)", str(S["lock"]))
        return S

    scrub(man.get("baseline"))
    for a in man["arms"]:
        slots = scrub(a.get("settings")).get("slots") or {} if isinstance(a.get("settings"), dict) else {}
        diff = []
        for line in a.get("diff") or []:
            line = str(line)
            m = re.match(r"^\{([a-z])\}: ", line) or re.match(r"^([a-z]) = ", line)
            if m and m.group(1) in slots:
                line = f"{{{m.group(1)}}}: {slots[m.group(1)] or '(empty)'}"
            elif line.startswith("lock "):
                line = TRACK.sub("track (words)", line)
            diff.append(line)
        a["diff"] = diff
        if a.get("n") and not a.get("control"):
            a["label"] = "; ".join((ln[1] + " = " + ln[5:]) if re.match(r"^.[a-z].: ", ln) and ln[0] == "{" else ln for ln in diff)   # as the run writes a label
        for t in a["takes"]:
            t.pop("plan", None)
            for p in t.get("pieces") or []:
                if isinstance(p, dict):
                    p.pop("sent", None)


def _shape(rid, d, keep):
    """royale.json as the page gets it, or None when the folder holds no v2 run."""
    man = _read_json(os.path.join(d, "royale.json"))
    if not isinstance(man, dict) or man.get("v") != 2 or not isinstance(man.get("arms"), list):
        return None
    man["id"] = rid
    man["arms"] = [a for a in man["arms"] if isinstance(a, dict)]
    page = _read_json(os.path.join(d, "page.json"))
    page = page if isinstance(page, dict) else {}
    if isinstance(page.get("name"), str):
        man["name"] = page["name"]
    man["notes"] = page["notes"] if isinstance(page.get("notes"), str) else ""
    try:
        files = set(os.listdir(d))
    except OSError:
        files = set()
    # a run that says it is rendering, last written before this Comfy started: it was cut off
    stale = man.get("status") == "running" and (_stat(os.path.join(d, "royale.json")) or (0,))[0] / 1e9 < BOOT
    if stale:
        man["status"] = "stopped"
    for n, a in enumerate(man["arms"]):
        a["n"] = a.get("n", n)
        a["takes"] = [t for t in a.get("takes") or [] if isinstance(t, dict)]
        for t in a["takes"]:
            if stale and t.get("status") == "rendering":
                t["status"] = "stopped"
            f = t.get("file")
            if t.get("status") == "done" and isinstance(f, str) and f.endswith(".mp4"):
                t["still"] = f[:-4] + ".jpg"
                proxy = f[:-4] + ".proxy.mp4"
                t["proxy"] = proxy if proxy in files else None
    man["places"] = [p for p in man.get("places") or [] if isinstance(p, dict)]
    if "place" in page:
        for p in man["places"]:
            p["used"] = p.get("seed") == page["place"]
    ctl = _read_json(os.path.join(d, "control.json")) if man.get("status") in ("running", "stopped") else None
    ctl = ctl if isinstance(ctl, dict) else {}
    man["control"] = ctl if man.get("status") == "running" else {}
    # ended by Pause run (the take that was rendering finished), not cut off
    man["paused"] = (man.get("status") == "stopped" and not stale and bool(ctl.get("stop_after"))
                     and not any(t.get("status") == "stopped" for a in man["arms"] for t in a["takes"]))
    man["has_job"] = "job.json" in files
    man["words"] = keep and man.get("privacy") != "no words"
    if not man["words"]:
        _no_words(man)
    return man


def _row(man):
    takes = [t for a in man["arms"] for t in a["takes"]]
    first = next((t for t in takes if t.get("status") == "done" and t.get("still")), None)
    place = next((p for p in man["places"] if p.get("file")), None)
    return {"id": man["id"], "name": man.get("name") or "", "started": man.get("started"), "finished": man.get("finished"),
            "status": man.get("status"), "arms": len(man["arms"]), "seeds": max([len(a["takes"]) for a in man["arms"]] or [0]),
            "takes": len(takes), "done": sum(t.get("status") == "done" for t in takes),
            "failed": sum(t.get("status") == "failed" for t in takes), "mode": man.get("mode") or "run",
            "still": first["still"] if first else place["file"] if place else None,
            "what": re.sub(r"\s+", " ", re.sub(r"[{}<>]", "", str(man.get("prompt") or ""))).strip()[:90],
            "notes": man["notes"], "origin": man.get("origin"), "words": man["words"], "paused": man["paused"]}


def _entry(rid):
    d = _dir(rid)
    keep = royale_config.keep_words()
    sig = (_stat(os.path.join(d, "royale.json")), _stat(os.path.join(d, "page.json")),
           _stat(os.path.join(d, "ratings.json")), keep, _stat(os.path.join(d, "control.json")))
    e = _index.get(rid)
    if e and e["sig"] == sig:
        return e
    man = _shape(rid, d, keep) if sig[0] else None
    if man is None:
        if e and e["man"] is not None and sig[0]:
            return e                       # caught mid-rewrite: what was read last stands until the next look
        e = _index[rid] = {"sig": sig, "man": None}
        return e
    row = _row(man)
    rates = _read_json(os.path.join(d, "ratings.json"))
    notes = [str(v.get("note") or "") for k, v in rates.items() if isinstance(v, dict) and k != "_"] if isinstance(rates, dict) else []
    hay = " ".join([row["name"], row["notes"], str(row["status"]), str(man.get("prompt") or ""), str(man.get("storyboard") or ""),
                    " ".join(str(a.get("label") or "") for a in man["arms"]), " ".join(notes)]).lower()
    changed = not e or e.get("row") != row
    if changed:
        _state["rev"] += 1
    e = _index[rid] = {"sig": sig, "man": man, "row": row, "hay": hay, "rev": _state["rev"] if changed else e["rev"],
                       "body": json.dumps(man).encode("utf-8"), "etag": '"%x"' % (hash(sig) & 0xffffffffffff)}
    return e


def _list():
    """Every v2 run, newest first. The folder is looked at no more than once a second."""
    if time.time() - _state["listed"] > 1.0:
        names = set()
        for root in _roots():
            try:
                names.update(x for x in os.listdir(root) if RUN_ID.match(x))
            except OSError:
                pass
        for gone in set(_index) - set(names):
            del _index[gone]
        _state["ids"] = [rid for rid in sorted(names, reverse=True) if _entry(rid)["man"] is not None]
        _number(_state["ids"])
        _state["listed"] = time.time()
    return [_index[rid] for rid in _state["ids"] if rid in _index and _index[rid]["man"] is not None]


def _number(ids):
    """A run whose name an older run already has gets a number after it ("Den test 2"), written once into its
    page.json the way a rename is, so same-named runs stay apart and a search for the name finds them all. A name
    the user gave a run on the page is left alone."""
    taken = {_index[rid]["row"]["name"].lower() for rid in ids}
    seen = set()
    for rid in reversed(ids):                      # oldest first: the first run of a name keeps it as it is
        name = _index[rid]["row"]["name"]
        if not name:
            continue
        if name.lower() not in seen:
            seen.add(name.lower())
            continue
        d = _dir(rid)
        page = _read_json(os.path.join(d, "page.json"))
        page = page if isinstance(page, dict) else {}
        if isinstance(page.get("name"), str):
            continue
        n = 2
        while f"{name} {n}".lower() in taken:
            n += 1
        page["name"] = f"{name} {n}"
        try:
            tmp = os.path.join(d, f"page.json.{os.getpid()}.tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(page, f, indent=1)
            os.replace(tmp, os.path.join(d, "page.json"))
        except OSError:
            continue
        taken.add(page["name"].lower())
        seen.add(page["name"].lower())
        _entry(rid)


def _forget(rid=None):
    _state["listed"] = 0.0
    if rid:
        _index.pop(rid, None)


def _json(data, status=200):
    return web.json_response(data, status=status, headers={"Cache-Control": "no-store"})


def _fail(msg, status=400):
    return _json({"error": msg}, status)


_TYPES = {".mp4": "video/mp4", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json"}


async def _send_file(request, path, extra=None):
    """Send a file in plain chunks, with byte ranges. Not aiohttp's FileResponse: on Windows that goes through
    the system's sendfile, and video downloads were seen to hang with headers sent and no bytes (12-04)."""
    size = os.path.getsize(path)
    start, end, status = 0, size - 1, 200
    rng = request.headers.get("Range", "")
    m = re.match(r"bytes=(\d*)-(\d*)$", rng.strip())
    if m and (m.group(1) or m.group(2)) and size:
        if m.group(1):
            start = int(m.group(1))
            end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        else:
            start = max(0, size - int(m.group(2)))
        if start > end or start >= size:
            return web.Response(status=416, headers={"Content-Range": f"bytes */{size}"})
        status = 206
    length = end - start + 1 if size else 0
    headers = {"Content-Type": _TYPES.get(os.path.splitext(path)[1].lower(), "application/octet-stream"),
               "Accept-Ranges": "bytes", "Content-Length": str(length)}
    if status == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    headers.update(extra or {})
    resp = web.StreamResponse(status=status, headers=headers)
    await resp.prepare(request)
    if request.method == "HEAD" or not length:
        return resp
    try:
        with open(path, "rb") as f:
            f.seek(start)
            left = length
            while left > 0:
                chunk = f.read(min(262144, left))
                if not chunk:
                    break
                await resp.write(chunk)
                left -= len(chunk)
        await resp.write_eof()
    except (ConnectionError, asyncio.CancelledError, OSError):
        pass  # the browser dropped the player; nothing to finish
    return resp


def _frame(video, out, n, fps):
    """Frame n of a take as a 270 px tall jpg."""
    exe = shutil.which("ffmpeg")
    if exe is None:
        return False
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out[:-4] + ".tmp.jpg"
    r = subprocess.run([exe, "-v", "error", "-y", "-ss", f"{max(0, n) / fps:.4f}", "-i", video, "-frames:v", "1",
                        "-vf", "scale=-2:270", "-q:v", "4", tmp])
    if r.returncode != 0 or not os.path.isfile(tmp):
        return False
    os.replace(tmp, out)
    return True


def _export(d, files, labels, w, h, lh, pos, canvas, sound, out):
    """One mp4: each take scaled into a w x h box under its label (a picture lh tall; none when lh is 0), each at its
    (column, row) in pos, all on one playhead, centred on a canvas of a set size when one is given; the sound is the
    first take's, or none. Returns "" or what went wrong."""
    exe = shutil.which("ffmpeg")
    if exe is None:
        return "ffmpeg isn't installed on the Comfy machine"
    n, cmd, graph, tmp = len(files), [exe, "-v", "error", "-y"], [], []
    try:
        for f in files:
            cmd += ["-i", os.path.join(d, f)]
        for k, png in enumerate(labels):
            path = os.path.join(d, f"export_label_{os.getpid()}_{k}.png")
            with open(path, "wb") as f:
                f.write(png)
            tmp.append(path)
            cmd += ["-i", path]
        for k in range(n):
            box = f"[{k}:v]fps=24,scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h + lh}:(ow-iw)/2:{lh}+({h}-ih)/2:black,setsar=1"
            graph.append(f"{box}[p{k}];[{n + k}:v]scale={w}:{lh}[l{k}];[p{k}][l{k}]overlay=0:0[t{k}]" if lh else f"{box}[t{k}]")
        if n == 1:
            graph.append("[t0]null[g]")
        else:
            layout = "|".join(f"{c * w}_{r * (h + lh)}" for c, r in pos)
            graph.append("".join(f"[t{k}]" for k in range(n)) + f"xstack=inputs={n}:layout={layout}:fill=black[g]")
        graph.append(f"[g]pad={canvas[0]}:{canvas[1]}:(ow-iw)/2:(oh-ih)/2:black[out]" if canvas else "[g]null[out]")
        part = out[:-4] + ".tmp.mp4"
        cmd += ["-filter_complex", ";".join(graph), "-map", "[out]"] + (["-map", "0:a?"] if sound else []) + ["-c:v", "libx264", "-preset", "veryfast",
                "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", part]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode != 0 or not os.path.isfile(part):
            return "ffmpeg couldn't make the video: " + (r.stderr or "").strip()[-300:]
        os.replace(part, out)
        return ""
    finally:
        for path in tmp:
            try:
                os.remove(path)
            except OSError:
                pass


def _cache_size():
    got = royale_disk.cache_files()
    return {"files": len(got), "bytes": sum(f[1] for f in got)}


def _held(d, change=None):
    """The pieces a film's kept clips are made of, {clip: [names in the cache]}, in its folder (royale_config.held);
    change(that) is written back."""
    p = os.path.join(d, "held.json")
    got = _read_json(p)
    got = got if isinstance(got, dict) else {}
    if change is not None:
        change(got)
        try:
            with open(p + ".tmp", "w", encoding="utf-8") as f:
                json.dump(got, f)
            os.replace(p + ".tmp", p)
        except OSError as e:
            print(f"[H3 Royale] couldn't note which pieces a take is made of ({e}): they may be rendered again")
    return got


def register(routes):
    def static(name, kind):
        async def handler(request):
            with open(os.path.join(PAGE_DIR, name), encoding="utf-8") as f:
                return web.Response(text=f.read(), content_type=kind, headers={"Cache-Control": "no-store"})
        return handler

    routes.get("/h3royale")(static("index.html", "text/html"))
    routes.get("/h3royale/musicvideo")(static("musicvideo.html", "text/html"))
    routes.get("/h3royale/storyboard")(static("storyboard.html", "text/html"))
    routes.get("/h3royale/removed")(static("removed.html", "text/html"))

    def sb_dir(project):
        if not isinstance(project, str) or not SB_ID.match(project):
            raise web.HTTPBadRequest()
        return os.path.join(folder_paths.get_user_directory(), "h3_royale_storyboard", project)

    def _sb_checks(built, prompt, ck, loaded, refs):
        """The refusals a run of the Royale gives before rendering, for the storyboard page's film: holds, the
        keystone, a clip carried on from, pins, the model kind, lengths. Raises ValueError as the run would."""
        from . import rolling_timeline, royale_fields
        pieces, _ = rolling_timeline.parse_timeline({"pieces": built["pieces"]}, prompt, "", 124, 73)
        method = rolling_timeline.read_bridge_method(ck.get("bridge_method") or "mask")
        rolling_timeline.set_holds(pieces, royale_fields.BRIDGE_HOLDS.get(ck.get("bridge_hold"), (5, 0)), method)
        rolling_timeline.set_keystone(pieces, bool(ck.get("keystone")))
        src, sv = ck.get("source"), None
        if isinstance(src, dict) and int(src.get("frames") or 0) > 0:   # the film carries on from a clip's last frames
            sv = {"mode": "continue", "said": True, "tail": int(src.get("tail") or 22), "n": int(src["frames"]), "on": True,
                  "grow": 16, "feather": 0, "invert": False, "paste": True}
        sv = rolling_timeline.set_source(pieces, None, sv, False)
        shape = rolling_timeline.refs_shape(refs)
        rolling_timeline.plan_pins(pieces, None, loaded, sv=sv, wired=(False, False), shape=shape)
        runup = 17 if ck.get("lead_in") else 0
        rolling_timeline.set_kind(pieces, rolling_timeline.read_kind(ck.get("model_kind") or "reference"), runup, loaded,
                                  has_mods=any(p.get("mods") for p in pieces))
        rolling_timeline.pre_checks(pieces, runup, built["solo"])
        for p in pieces:   # a block's own eta / s noise, on a sampler that has them
            o = p.get("own") or {}
            if "eta" in o or "s_noise" in o:
                try:
                    rolling_timeline.sampler_dials(o.get("sampler") or ck.get("sampler_name") or "euler", o.get("eta"), o.get("s_noise"))
                except ValueError as e:
                    raise ValueError(f"{p['name']}: {e}")

    def _check_media(media):
        """The film's media as the run gets them from the media loader, for /sb/check: a stand-in for each picture,
        each video read a stretch at a time (nothing decoded until asked for), the sounds themselves."""
        from types import SimpleNamespace

        from . import rolling_core
        pics, vids, tracks, snds, vn, sn = [], [], [], [], [], []
        for m in media if isinstance(media, list) else []:
            if not isinstance(m, dict) or m.get("enabled") is False:
                continue
            kind, f = m.get("kind"), str(m.get("file") or "")
            if kind == "picture":
                pics.append(SimpleNamespace(shape=(1, 1088, 1920, 3)))   # its size only counts in the time a run is thought to take
                continue
            path = folder_paths.get_annotated_filepath(f)
            if not path or not os.path.isfile(path):
                raise ValueError(f"the {kind} {f} isn't in the input folder")
            t = m.get("trim") if isinstance(m.get("trim"), dict) else {}
            a, b = float(t.get("start") or 0), float(t.get("end") or 0)
            if kind == "video":
                v = rolling_core.VideoFile(path, a, b)
                vids.append(v)
                tracks.append(rolling_core._load_audio(path, a, v.shape[0] / rolling_core.FPS) if m.get("has_audio") else None)
                vn.append(str(m.get("name") or f))
            elif kind == "audio":
                snds.append(rolling_core._load_audio(path, a, (b - a) if b > a else None))
                sn.append(str(m.get("name") or f))
        refs = {"videos": vids, "tracks": tracks, "sounds": [x for x in snds if x is not None], "names": {"videos": vn, "sounds": sn}} if vids or snds else None
        return pics, refs

    def _mods_said(said):
        """The RefMods a film's cards use, as the page lists them from the library: [{"name", "look": "image" |
        "video" | None, "voice": bool}] (rolling_refmods.shape's form), or None when it names none."""
        out = [{"name": str(m.get("name") or ""), "look": m.get("look") if m.get("look") in ("image", "video") else None, "voice": bool(m.get("voice"))}
               for m in (said if isinstance(said, list) else []) if isinstance(m, dict) and m.get("name")]
        return out or None

    def _mods_stand_in(said):
        """A bundle with the shape of the stack a run would be handed, for /sb/check: nothing of a RefMod is read."""
        from types import SimpleNamespace
        rows = []
        for m in _mods_said(said) or []:
            if m["look"]:
                rows.append((SimpleNamespace(kind=m["look"], path="", name=m["name"], latent=None), 1.0))
            if m["voice"]:
                rows.append((SimpleNamespace(kind="audio", path="", name=m["name"], latent=None), 1.0))
        return rows or None

    @routes.post("/h3royale/sb/check")
    async def sb_check(request):
        """{settings, prompt, storyboard, media}: the storyboard page's film through the Royale box's own run, up to
        where it starts drawing or rendering -> {ok} or {error: what the run refuses}. Nothing is queued."""
        import sys
        try:
            b = await request.json()
            settings, media = b.get("settings"), b.get("media")
            prompt, sb = str(b.get("prompt") or ""), str(b.get("storyboard") or "")
            mods = _mods_stand_in(b.get("refmods"))
        except (ValueError, TypeError, AttributeError):
            return _fail("the request isn't in the shape expected")
        pkg = sys.modules[__package__]

        def go():
            try:
                pkg.royale(prompt, settings, sb, None, mods, None, None, None, {}, check=_check_media(media))
                return {"ok": True}
            except ValueError as e:
                return {"error": str(e)}
            except Exception as e:   # not a refusal (Comfy reloading the pack mid-run, a file being written): no verdict
                return {"ok": True, "unsure": f"{type(e).__name__}: {e}"}
        return _json(await asyncio.get_running_loop().run_in_executor(None, go))

    @routes.post("/h3royale/sb/plan")
    async def sb_plan(request):
        from . import storyboard
        importlib.reload(storyboard)
        try:
            b = await request.json()
            n_s, trk = int(b.get("sounds") or 0), [bool(t) for t in b.get("tracks") or []]   # tracks: a video each, has its sound
            refs = {"videos": len(trk), "tracks": trk, "sounds": n_s} if n_s or trk else None
            loaded = list(range(1, int(b.get("pictures") or 0) + 1))
            mods = _mods_said(b.get("refmods"))
            ck = b.get("checks")
            built = storyboard.build(str(b.get("storyboard") or ""), str(b.get("prompt") or ""), 1, int(b.get("seed") or 0),
                                     loaded, refs=refs, view=True, mods=mods, keystone=isinstance(ck, dict) and bool(ck.get("keystone")))
            if isinstance(ck, dict):   # what a run checks before it renders anything, with the film's settings
                _sb_checks(built, str(b.get("prompt") or ""), ck, loaded, refs)
        except ValueError as e:
            return _json({"error": str(e)})
        except (TypeError, AttributeError, OverflowError):
            return _fail("the request isn't in the shape expected")
        for p in built["pieces"]:   # a copied sound's tag, by its number in the media loader like every other tag here
            if not p.get("copy") and not p.get("quiet"):
                continue
            tag = f"<Audio {p['copy'][0]['audio'] if p.get('copy') else sum(trk) + n_s + sum(r[1] == 'voice' for r in p.get('refmods') or []) + 1}>"
            p["prompt"] = p["prompt"].replace(storyboard.COPIED, tag)
            if p.get("marked"):
                p["marked"] = p["marked"].replace(storyboard.COPIED, tag)
        # a card's RefMod, by the tag the page shows it under: a picture numbered after the piece's own, a video or a
        # sound after the media loader's (as every video and sound tag is here). "refmods": [[name, look | voice,
        # strength, its tag]]
        kinds = {m["name"]: m for m in mods or []}
        for p in built["pieces"]:
            at = {"image": sum(1 for m in p["media"] if m.startswith("picture_")), "video": len(trk), "audio": sum(trk) + n_s}
            word, tags = {"image": "Picture", "video": "Video", "audio": "Audio"}, []
            for r in p.get("refmods") or []:
                kind = "audio" if r[1] == "voice" else kinds[r[0]]["look"]
                at[kind] += 1
                tags.append(f"<{word[kind]} {at[kind]}>")
                r.append(tags[-1])
            if tags:
                put = lambda t, tags=tags: storyboard.MOD_TAG.sub(lambda m: tags[int(m.group(1))] if int(m.group(1)) < len(tags) else m.group(0), t)
                p["prompt"] = put(p["prompt"])
                if p.get("marked"):
                    p["marked"] = put(p["marked"])
        # marked: what it is sent with where each part came from (storyboard.mk); subjects: {"1": "zara"}
        return _json({"pieces": [{k: p.get(k) for k in ("kind", "prompt", "media", "frames", "seed", "hold", "ends", "own", "marked", "subjects", "refmods")} for p in built["pieces"]],
                      "notes": built["notes"]})

    @routes.post("/h3royale/sb/keep")
    async def sb_keep(request):
        try:
            b = await request.json()
            rid, name, clip = str(b["run"]), str(b["file"]), str(b["name"]) + ".mp4"
            start, frames = max(0, int(b["start"])), max(1, int(b["frames"]))
            d = sb_dir(b.get("project"))
        except (ValueError, KeyError, TypeError):
            return _fail("the request isn't in the shape expected")
        if not RUN_ID.match(rid) or not FILE.match(name) or not name.endswith(".mp4") or not SB_FILE.match(clip):
            return _fail("the request isn't in the shape expected")
        video = os.path.join(_dir(rid), name)
        exe = shutil.which("ffmpeg")
        if not os.path.isfile(video) or exe is None:
            return _fail("that take's file isn't there any more" if exe else "ffmpeg isn't installed on this machine", 404)
        man = _read_json(os.path.join(_dir(rid), "royale.json"))
        fps = int((man or {}).get("fps") or 24) if isinstance(man, dict) else 24
        os.makedirs(d, exist_ok=True)
        out, tmp = os.path.join(d, clip), os.path.join(d, clip[:-4] + ".tmp.mp4")

        def cut():
            if b.get("whole"):   # all of the file (a film): copied as it is
                shutil.copyfile(video, tmp)
                os.replace(tmp, out)
                return True
            r = subprocess.run([exe, "-v", "error", "-y", "-ss", f"{start / fps:.4f}", "-i", video, "-frames:v", str(frames),
                                "-c:v", "libx264", "-crf", "17", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                                "-movflags", "+faststart", tmp])
            if r.returncode != 0 or not os.path.isfile(tmp):
                return False
            os.replace(tmp, out)
            return True
        if not await asyncio.get_running_loop().run_in_executor(None, cut):
            return _fail("couldn't cut that stretch out of the take", 500)
        names = [n for n in b.get("cache") or [] if isinstance(n, str) and re.match(r"^[0-9a-f]{8,128}$", n)]
        if names:   # these pieces stay in the cache, whatever its size, for as long as the clip is kept
            _held(d, lambda h: h.update({clip: names}))
        return _json({"file": clip})

    def in_input(name):
        """A file of the input folder by its name there; None: it isn't one."""
        root = os.path.realpath(folder_paths.get_input_directory())
        path = os.path.realpath(os.path.join(root, name))
        return path if name and path.startswith(root + os.sep) and os.path.isfile(path) else None

    @routes.get("/h3royale/sb/loop")
    async def sb_loop(request):
        q = request.query
        path = in_input(q.get("file") or "")
        if not path:
            return _fail(f"{q.get('file') or 'the sound'} isn't in the input folder")
        try:
            t0, t1 = float(q.get("t0") or 0), float(q.get("t1") or 0)
        except ValueError:
            return _fail("t0 and t1 are seconds")

        def go():
            from . import rolling_core, rolling_timeline
            snd = rolling_core._load_audio(path, t0, t1 - t0 if t1 > t0 else None)
            if snd is None:
                raise ValueError("there is no sound in this file")
            fade, passes = rolling_timeline.loop_plan(snd["waveform"][0], int(snd["sample_rate"]))
            return {"hop": rolling_timeline.LOOP_HOP, "fade": fade, "passes": passes}
        try:
            return _json(await asyncio.get_running_loop().run_in_executor(None, go))
        except Exception as e:
            return _fail(str(e))

    @routes.post("/h3royale/sb/speech")
    async def sb_speech(request):
        d = await request.json()
        name = str((d if isinstance(d, dict) else {}).get("file") or "")
        path = in_input(name)
        if not path:
            return _fail(f"{name or 'the sound'} isn't in the input folder")
        if not royale_speech.busy():   # as the engine's modules are: read again, so an update needs no restart
            importlib.reload(royale_speech)
        return _json({"id": royale_speech.start(path)})

    @routes.get("/h3royale/sb/speech")
    async def sb_speech_look(request):
        jid = request.query.get("id")
        if not jid:
            return _json({"model": royale_speech.have()})
        job = royale_speech.look(jid)
        return _json(job) if job else _fail("that reading is gone: Comfy was restarted", 404)

    @routes.get("/h3royale/sb/take/{project}/{file}")
    async def sb_take(request):
        name = request.match_info["file"]
        if not SB_FILE.match(name):
            raise web.HTTPNotFound()
        path = os.path.join(sb_dir(request.match_info["project"]), name)
        if not os.path.isfile(path):
            raise web.HTTPNotFound()
        return await _send_file(request, path)

    @routes.get("/h3royale/sb/rev/{project}/{file}")
    async def sb_rev(request):
        """A kept clip played backwards, silent, written beside it the first time it is asked for (<name>_rev.mp4)."""
        name = request.match_info["file"]
        if not SB_FILE.match(name) or name.endswith("_rev.mp4"):
            raise web.HTTPNotFound()
        d = sb_dir(request.match_info["project"])
        src, out = os.path.join(d, name), os.path.join(d, name[:-4] + "_rev.mp4")
        exe = shutil.which("ffmpeg")
        if not os.path.isfile(src) or exe is None:
            raise web.HTTPNotFound()
        if not os.path.isfile(out):
            tmp = out[:-4] + ".tmp.mp4"

            def make():
                r = subprocess.run([exe, "-v", "error", "-y", "-i", src, "-vf", "reverse", "-an", "-c:v", "libx264", "-crf", "17",
                                    "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp])
                if r.returncode == 0 and os.path.isfile(tmp):
                    os.replace(tmp, out)
            await asyncio.get_running_loop().run_in_executor(None, make)
            if not os.path.isfile(out):
                return _fail("couldn't write the clip backwards", 500)
        return await _send_file(request, out)

    proxy_lock = asyncio.Lock()   # one proxy written at a time: the Comfy machine may be rendering

    @routes.get("/h3royale/sb/proxy/{project}/{file}")
    async def sb_proxy(request):
        """A kept clip (or its copy backwards, ?rev=1) at 360 lines, silent, every frame a keyframe, so any frame is
        shown at once while scrubbing: <name>_px.mp4 / <name>_rev_px.mp4, written beside it the first time."""
        name = request.match_info["file"]
        if not SB_FILE.match(name) or name.endswith(("_rev.mp4", "_px.mp4")):
            raise web.HTTPNotFound()
        d = sb_dir(request.match_info["project"])
        src = os.path.join(d, name[:-4] + ("_rev.mp4" if request.query.get("rev") else ".mp4"))
        out = src[:-4] + "_px.mp4"
        exe = shutil.which("ffmpeg")
        if not os.path.isfile(src) or exe is None:
            raise web.HTTPNotFound()
        if not os.path.isfile(out):
            async with proxy_lock:
                if not os.path.isfile(out):
                    tmp = out[:-4] + ".tmp.mp4"

                    def make():
                        r = subprocess.run([exe, "-v", "error", "-y", "-i", src, "-an", "-vf", "scale=-2:360", "-fps_mode", "passthrough",
                                            "-c:v", "libx264", "-preset", "veryfast", "-tune", "fastdecode", "-crf", "26", "-g", "1",
                                            "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp])
                        if r.returncode == 0 and os.path.isfile(tmp):
                            os.replace(tmp, out)
                    await asyncio.get_running_loop().run_in_executor(None, make)
            if not os.path.isfile(out):
                return _fail("couldn't write the clip's scrubbing copy", 500)
        return await _send_file(request, out)

    pics_made = {}

    @routes.get("/h3royale/sb/pic")
    async def sb_pic(request):
        """A picture as the media loader hands it to H3, turned, mirrored, cropped and capped by its own reader, as a
        JPEG: ?file (in the input folder), rotate, mirror, crop=x,y,w,h (0..1, on the turned picture), size (its long
        edge cap), w (the long edge to show it at; display only)."""
        from . import royale_loader
        q = request.query
        try:
            f = str(q.get("file") or "")
            rotate, mirror, size, w = int(q.get("rotate") or 0), q.get("mirror") == "1", int(q.get("size") or 0), int(q.get("w") or 0)
            crop = [float(x) for x in q["crop"].split(",")] if q.get("crop") else None
            if crop is not None and len(crop) != 4:
                raise ValueError
            path = folder_paths.get_annotated_filepath(f)
            if not f or not path or not os.path.isfile(path):
                raise web.HTTPNotFound()
            key = (path, os.stat(path).st_mtime_ns, rotate, mirror, tuple(crop or ()), size, w)
        except (ValueError, TypeError):
            return _fail("the request isn't in the shape expected")

        def make():
            import io as _io
            from PIL import Image
            io, _, _ = royale_loader._pack()
            t = io.load_image(f, crop=dict(zip("xywh", crop)) if crop else None, mirror=mirror, rotate=rotate, resize=size)
            img = Image.fromarray((t[0].clamp(0, 1) * 255).round().byte().numpy())
            if w > 0 and max(img.size) > w:
                img.thumbnail((w, w), Image.LANCZOS)
            out = _io.BytesIO()
            img.save(out, "JPEG", quality=90)
            return out.getvalue()
        if key not in pics_made:
            try:
                data = await asyncio.get_running_loop().run_in_executor(None, make)
            except ValueError as e:
                return _fail(str(e))
            while len(pics_made) >= 96:
                pics_made.pop(next(iter(pics_made)))
            pics_made[key] = data
        return web.Response(body=pics_made[key], content_type="image/jpeg", headers={"Cache-Control": "no-cache"})

    @routes.post("/h3royale/sb/drop")
    async def sb_drop(request):
        try:
            b = await request.json()
            d = sb_dir(b.get("project"))
        except (ValueError, TypeError, AttributeError):
            return _fail("the request isn't in the shape expected")
        if b.get("all"):   # the film is gone: its clips, and its runs but for those another film has a take or a picture of
            shutil.rmtree(d, ignore_errors=True)
            mine = {r for r in b.get("runs") or [] if isinstance(r, str) and RUN_ID.match(r)}

            def its_runs():
                mine.update(e["man"]["id"] for e in _list() if e["man"].get("film") == b["project"])
                others = royale_disk.named_runs(royale_disk.film_texts())
                for rid in mine - others:
                    if os.path.isdir(_dir(rid)) and (_entry(rid)["man"] or {}).get("status") != "running":
                        royale_disk.delete_run(_dir(rid))
                    _forget(rid)
            try:
                await asyncio.get_running_loop().run_in_executor(None, its_runs)
            except OSError as e:
                print(f"[H3 Royale] the film's runs were left: a film couldn't be read, so they may be another's too ({e})")
            return _json({"ok": True})
        names = [n for n in b.get("files") or [] if isinstance(n, str) and SB_FILE.match(n)]
        if names and os.path.isfile(os.path.join(d, "held.json")):
            _held(d, lambda h: [h.pop(n, None) for n in names])
        for name in names:
            for f in (name, name[:-4] + "_rev.mp4", name[:-4] + "_px.mp4", name[:-4] + "_rev_px.mp4"):   # and its copies backwards and for scrubbing
                try:
                    os.remove(os.path.join(d, f))
                except OSError:
                    pass
        return _json({"ok": True})

    @routes.post("/h3royale/sb/copy")
    async def sb_copy(request):
        """{from, to}: a film's kept clips for a copy of the film: the same files under another folder, no more space used
        where the disk can link them."""
        try:
            b = await request.json()
            a, z = sb_dir(b.get("from")), sb_dir(b.get("to"))
        except (ValueError, TypeError, AttributeError):
            return _fail("the request isn't in the shape expected")

        def go():
            if not os.path.isdir(a):
                return
            os.makedirs(z, exist_ok=True)
            for n in os.listdir(a):
                if SB_FILE.match(n) and not os.path.exists(os.path.join(z, n)):
                    try:
                        os.link(os.path.join(a, n), os.path.join(z, n))
                    except OSError:
                        shutil.copyfile(os.path.join(a, n), os.path.join(z, n))
            if os.path.isfile(os.path.join(a, "held.json")):
                shutil.copyfile(os.path.join(a, "held.json"), os.path.join(z, "held.json"))
        await asyncio.get_running_loop().run_in_executor(None, go)
        return _json({"ok": True})

    # ---- the storyboard page worked by an agent. The film is made in the page, so what is asked here is handed to a page
    # that is open and its answer handed back. Each open page keeps a line here and says which film it has. Asked for a film
    # by name: the page that has it. Else the page the agent was last on; a hidden page (?agent) is the agent's own from the
    # moment it opens. A film opened where someone can see it is let go by the hidden page that had it, and the agent goes along
    pages, asks, mine = {}, {}, {"page": 0, "n": 0}

    async def ask_page(p, body, wait=None):
        mine["n"] += 1
        n = mine["n"]
        asks[n] = (p["id"], asyncio.get_running_loop().create_future())
        try:
            await p["ws"].send_json({"id": n, **body})
            return await asyncio.wait_for(asks[n][1], wait)
        except (asyncio.TimeoutError, ConnectionError, RuntimeError):
            return {"error": "The page didn't answer."}
        finally:
            asks.pop(n, None)

    @routes.get("/h3royale/agent/page")
    async def agent_line(request):
        ws = web.WebSocketResponse(heartbeat=20, max_msg_size=64 * 1024 * 1024)
        await ws.prepare(request)
        mine["n"] += 1
        me = {"id": mine["n"], "ws": ws, "hidden": request.query.get("hidden") == "1", "film": "", "name": "", "seen": time.time()}
        pages[me["id"]] = me
        if me["hidden"]:
            mine["page"] = me["id"]
        try:
            async for m in ws:
                if m.type != web.WSMsgType.TEXT:
                    continue
                d = json.loads(m.data)
                if "answer" in d:
                    if d.get("id") in asks and not asks[d["id"]][1].done():
                        asks[d["id"]][1].set_result(d["answer"])
                elif d.get("seen"):
                    me["seen"] = time.time()
                else:
                    me["film"], me["name"] = str(d.get("film") or ""), str(d.get("name") or "")
        finally:
            pages.pop(me["id"], None)
            for page, answer in list(asks.values()):
                if page == me["id"] and not answer.done():
                    answer.set_result({"error": "The page that was doing this closed. Ask again: a page that has the film open now answers."})
        return ws

    @routes.post("/h3royale/agent/claim")
    async def agent_claim(request):
        """{film}: a page someone sees is about to open it: a hidden page that has it saves it and closes first."""
        try:
            film = str((await request.json()).get("film") or "")
        except (ValueError, AttributeError):
            return _fail("the request isn't in the shape expected")
        for p in [p for p in pages.values() if p["hidden"] and film and p["film"] == film]:
            await ask_page(p, {"leave": True}, 20)
            mine["page"], mine["film"] = 0, film
        return _json({"ok": True})

    async def agent_do(ask, base):
        one = next((x for x in ask if isinstance(x, dict)), {}) if isinstance(ask, list) else ask
        film = str(one.get("film") or "") if isinstance(one, dict) else ""
        live = sorted(pages.values(), key=lambda p: (p["hidden"], -p["seen"]))   # one someone sees first, the last looked at first
        p = next((p for p in live if film and (p["film"] == film or p["name"].lower() == film.lower())), None)
        if film and p is None and one.get("do") != "open":
            return {"error": f"{film} isn't open in any page. open opens it."}
        gone = mine.get("film")   # the film the agent had in a page that closed for someone to see it
        p = p or pages.get(mine["page"]) or next((p for p in live if gone and p["film"] == gone), None) or next((p for p in live if p["hidden"]), None) or (live[0] if live else None)
        if p is None:
            return {"error": "No storyboard page is open. Open one in a browser, or in one nobody sees: chrome (or msedge) --headless=new --user-data-dir=<a new empty folder> "
                             f"{base}/h3royale/storyboard?agent   and leave it running."}
        mine["page"] = p["id"]
        mine.pop("film", None)
        return await ask_page(p, {"ask": ask})

    @routes.post("/h3royale/agent")
    async def agent(request):
        try:
            ask = await request.json()
        except ValueError:
            ask = None
        if not isinstance(ask, (dict, list)) or not ask:
            return _fail('send {"do": a command, ...} or a list of them; {"do": "help"} lists them')
        return _json(await agent_do(ask, f"{request.scheme}://{request.host}"))

    @routes.get("/h3royale/agent")
    async def agent_help(request):
        return _json(await agent_do({"do": "help"}, f"{request.scheme}://{request.host}"))

    KINDS = {"picture": (".png", ".jpg", ".jpeg", ".webp", ".bmp"), "video": (".mp4", ".webm", ".mov", ".mkv"),
             "sound": (".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac", ".opus"), "lut": (".cube",)}

    @routes.get("/h3royale/files")
    async def media_files(request):
        where, kind = request.query.get("where", "input"), request.query.get("kind", "picture")
        if where not in ("input", "output") or kind not in KINDS:
            return _fail("where is input or output; kind is picture, video, sound or lut")
        root = folder_paths.get_input_directory() if where == "input" else folder_paths.get_output_directory()

        def walk():
            out = []
            for dp, dns, fns in os.walk(root):
                dns[:] = [d for d in dns if not d.startswith(".")]
                for fn in fns:
                    if fn.lower().endswith(KINDS[kind]) and not fn.startswith("."):
                        path = os.path.join(dp, fn)
                        try:
                            out.append((os.path.getmtime(path), os.path.relpath(path, root).replace(os.sep, "/")))
                        except OSError:
                            pass
            out.sort(reverse=True)
            return [{"file": f, "t": int(t)} for t, f in out[:5000]]
        return _json(await asyncio.get_running_loop().run_in_executor(None, walk))

    @routes.get("/h3royale/luts")
    async def lut_library(request):
        """The pack's own LUTs (luts/index.json): [{file, name, kind: film | bw | grade, by}]."""
        from . import storyboard
        return _json(_read_json(os.path.join(storyboard.LUT_DIR, "index.json")) or [])

    luts_read = {}

    @routes.get("/h3royale/lut")
    async def lut_data(request):
        """?file: a LUT as a look names it (in the library, else in the input folder), read and checked as the engine
        reads it -> its size n as a little-endian uint32, then its n^3 entries (red fastest, then green, then blue)
        as r, g, b uint16 (0..65535). A file the engine would refuse -> {error: the sentence why}, 400."""
        from . import storyboard
        importlib.reload(storyboard)
        name = str(request.query.get("file") or "")
        try:
            path = storyboard.lut_file(name)
            key = (path, os.stat(path).st_mtime_ns)
        except ValueError as e:
            return _fail(str(e).removeprefix("lut: "))

        def make():
            import numpy as np
            n, t = storyboard.read_cube(path, name.split("/")[-1])
            return np.uint32(n).tobytes() + np.round(t.reshape(-1) * 65535).astype("<u2").tobytes()
        if key not in luts_read:
            try:
                data = await asyncio.get_running_loop().run_in_executor(None, make)
            except ValueError as e:
                return _fail(str(e))
            while len(luts_read) >= 64:
                luts_read.pop(next(iter(luts_read)))
            luts_read[key] = data
        return web.Response(body=luts_read[key], content_type="application/octet-stream", headers={"Cache-Control": "no-cache"})

    @routes.post("/h3royale/sb/export")
    async def sb_export(request):
        def clean(t):
            t = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", str(t or "")).strip(" .")
            return re.sub(r"\s+", " ", t)[:80]
        try:
            b = await request.json()
            d = sb_dir(b.get("project"))
            folder = clean(b.get("folder")) or "film"
            files = [(f["file"], clean(f["as"])) for f in b.get("files") or []]
        except (ValueError, TypeError, AttributeError, KeyError):
            return _fail("the request isn't in the shape expected")
        out = os.path.join(royale_config.export_dir(), folder)
        try:
            os.makedirs(out, exist_ok=True)
        except OSError as e:
            return _fail(f"the folder to save to can't be made: {e.strerror or e}")
        for name, to in files:
            if not SB_FILE.match(name) or not to or not os.path.isfile(os.path.join(d, name)):
                return _fail(f"there is no kept clip {name}")
            shutil.copyfile(os.path.join(d, name), os.path.join(out, to + ".mp4"))
        return _json({"folder": out})

    @routes.get("/h3royale/sb/space")
    async def sb_space(request):
        def sizes():
            root, out = os.path.join(folder_paths.get_user_directory(), "h3_royale_storyboard"), {}
            try:
                for d in os.scandir(root):
                    if d.is_dir() and SB_ID.match(d.name):
                        out[d.name] = sum(e.stat().st_size for e in os.scandir(d.path) if e.is_file())
            except OSError:
                pass
            return out
        got = await asyncio.get_running_loop().run_in_executor(None, sizes)
        return _json({"films": got, "total": sum(got.values())})

    @routes.get("/h3royale/page/{file}")
    async def page_file(request):
        name = request.match_info["file"]
        if not PAGE_FILE.match(name) or not os.path.isfile(os.path.join(PAGE_DIR, name)):
            raise web.HTTPNotFound()
        kind = {".jpg": "image/jpeg", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav"}.get(os.path.splitext(name)[1])
        if kind:
            return web.FileResponse(os.path.join(PAGE_DIR, name), headers={"Content-Type": kind})
        return await static(name, "text/css" if name.endswith(".css") else "application/javascript")(request)

    @routes.get("/h3royale/howto")
    async def howto(request):
        # a sheet as it is on disk right now (the How To boxes, web/h3_royale_boxes.js): the cheat sheet, or with
        # ?sheet=storyboard the storyboard guide
        name = "STORYBOARD_GUIDE.md" if request.query.get("sheet") == "storyboard" else "ROYALE_CHEATSHEET.md"
        try:
            with open(os.path.join(os.path.dirname(__file__), name), encoding="utf-8") as f:
                return web.Response(text=f.read(), content_type="text/plain", headers={"Cache-Control": "no-store"})
        except OSError:
            raise web.HTTPNotFound()

    @routes.get("/h3royale/run/{run}/open")
    async def open_run(request):
        """What web/h3_royale_open.js needs to show a run, or one take of it, in an unsaved Comfy tab: the run's
        canvas if it saved one, the node's settings as queued, and for a take what to lay over them."""
        from . import royale_jobs
        importlib.reload(royale_jobs)
        d = _run_dir(request)
        man = _read_json(os.path.join(d, "royale.json"))
        if not isinstance(man, dict):
            return _fail("couldn't read this run's royale.json", 404)
        out = {"run": request.match_info["run"], "name": man.get("name") or request.match_info["run"],
               "canvas": _read_json(os.path.join(d, "canvas.json")) if man.get("canvas") else None,
               "settings": None, "take": None}
        job = _read_json(os.path.join(d, "job.json"))
        try:  # the node's settings as the run was queued with them: for a run that has no canvas
            st = job["prompt"][str(job["node_id"])]["inputs"].get("settings")
            out["settings"] = json.loads(st) if isinstance(st, str) else st
        except (KeyError, TypeError, ValueError):
            pass
        if request.query.get("arm") not in (None, ""):
            try:
                out["take"] = royale_jobs.open_take(man, int(request.query["arm"]), int(request.query.get("take", 0)))
            except (ValueError, KeyError, TypeError) as e:
                return _fail(str(e) if isinstance(e, ValueError) else f"this run's royale.json isn't in the shape expected ({type(e).__name__}: {e})")
        elif out["canvas"] is None and man.get("privacy") != "no words" and man.get("words") is not False:
            out["take"] = {"patch": {}, "prompt": man.get("prompt", ""), "storyboard": man.get("storyboard", ""), "encoder": None, "notes": []}
        if not royale_config.keep_words():  # the switch is off now: a run recorded with words is shown without them
            from . import rolling_royale
            out["settings"] = None
            if out["canvas"] is not None:
                out["canvas"] = rolling_royale.blank_canvas(out["canvas"])
            if out["take"]:
                out["take"]["prompt"] = out["take"]["storyboard"] = None
                if "track" in str(out["take"]["patch"].get("lock") or ""):
                    del out["take"]["patch"]["lock"]
        return _json(out)

    @routes.get("/h3royale/runs")
    async def runs(request):
        entries = _list()
        if "since" not in request.query:
            return _json([e["row"] for e in entries])
        try:
            since = int(request.query["since"])
        except ValueError:
            since = 0
        return _json({"boot": BOOT, "rev": _state["rev"], "ids": [e["row"]["id"] for e in entries],
                      "runs": [e["row"] for e in entries if e["rev"] > since]})

    @routes.get("/h3royale/search")
    async def search(request):
        words = [w for w in request.query.get("q", "").lower().split() if w][:12]
        hits = {}
        for e in _list():
            got = [int(w in e["hay"]) for w in words]
            if any(got):
                hits[e["row"]["id"]] = got
        return _json({"words": words, "hits": hits})

    @routes.get("/h3royale/where")
    async def where(request):
        rid = request.query.get("run", "")
        return _json({"root": os.path.dirname(_dir(rid)) if RUN_ID.match(rid) else _root(), "sep": os.sep})

    @routes.get("/h3royale/loader")
    async def loader(request):
        # can the media loader hand over more than nine pictures (royale_loader.py), and what to tell the user if not
        from . import royale_loader
        st = royale_loader.status()
        return _json(dict(st, told=royale_loader.told()))

    @routes.get("/h3royale/status")
    async def status(request):
        size = await asyncio.get_running_loop().run_in_executor(None, _cache_size)
        return _json({"keep_words": royale_config.keep_words(), "cache": size})

    @routes.get("/h3royale/settings")
    async def settings_get(request):
        return _json({"settings": royale_config.load(), "defaults": royale_config.DEFAULTS, "cache_path": royale_config.cache_path(),
                      "runs_path": _root(), "export_path": royale_config.export_dir(), "note": royale_disk.note()})

    @routes.post("/h3royale/settings")
    async def settings_set(request):
        try:
            got = royale_config.save(await request.json())
        except (ValueError, TypeError) as e:
            return _json({"error": str(e)}, status=400)
        return _json({"settings": got, "defaults": royale_config.DEFAULTS})

    @routes.post("/h3royale/cache/clear")
    async def cache_clear(request):
        gone = (await asyncio.get_running_loop().run_in_executor(None, royale_disk.clear_cache))[0]
        return _json({"ok": True, "removed": gone, "cache": _cache_size()})

    @routes.get("/h3royale/disk")
    async def disk(request):
        return _json(await asyncio.get_running_loop().run_in_executor(None, royale_disk.sizes))

    @routes.post("/h3royale/disk/clear")
    async def disk_clear(request):
        try:
            b = await request.json()
            what, look, days = b["what"], bool(b.get("look")), float(b.get("days") or 0)
        except (ValueError, KeyError, TypeError):
            return _fail("the request isn't in the shape expected")

        def go():
            if what == "runs":
                them = [r for r in royale_disk.older(days) if (_entry(r[0][:15])["man"] or {}).get("status") != "running"]
                fs = royale_disk._files(*(p for _, p in them))
                n, left = len(them), []
                if not look:
                    left = [p for _, p in them if not royale_disk.delete_run(p)]
                    _forget()
                return n - len(left), sum(f[1] for f in fs if not f[0].startswith(tuple(p + os.sep for p in left))), left
            if what == "cache" and not look:
                return royale_disk.clear_cache()
            if what == "speech" and not look:
                return royale_disk.remove_speech()
            fs = (royale_disk.unused(str(b.get("open") or "")) if what == "added" else royale_disk.cache_files() if what == "cache"
                  else royale_disk._files(royale_speech.ours() or ""))
            if look:
                return len(fs), sum(f[1] for f in fs), []
            return royale_disk._remove([f[0] for f in fs])
        if what not in ("cache", "runs", "added", "speech"):
            return _fail(f"there is no {what} to clear")
        try:
            n, size, left = await asyncio.get_running_loop().run_in_executor(None, go)
        except OSError as e:
            return _fail(f"a film or workflow couldn't be read, so what it uses isn't known: {e.filename or e}", 500)
        return _json({"files": n, "bytes": size, "left": len(left)})

    @routes.post("/h3royale/disk/remove")
    async def disk_remove(request):
        if royale_disk.busy() or royale_speech.busy():
            return _fail("Something is rendering. Wait for it to finish, or stop it.", 409)
        left = await asyncio.get_running_loop().run_in_executor(None, royale_disk.remove_all)
        _index.clear()
        _forget()
        return _json({"left": left, "pack": os.path.dirname(os.path.abspath(__file__))})

    @routes.get("/h3royale/run/{run}/{file}")
    async def run_file(request):
        name, rid = request.match_info["file"], request.match_info["run"]
        if not FILE.match(name):
            raise web.HTTPNotFound()
        d = _run_dir(request)
        path = os.path.join(d, name)
        if name == "royale.json":
            e = _entry(rid)
            if e["man"] is None:
                raise web.HTTPNotFound()
            if request.headers.get("If-None-Match") == e["etag"]:
                return web.Response(status=304, headers={"ETag": e["etag"], "Cache-Control": "no-cache"})
            return web.Response(body=e["body"], content_type="application/json",
                                headers={"ETag": e["etag"], "Cache-Control": "no-cache"})
        if name.endswith(".json"):
            if name == "job.json" and not royale_config.keep_words():
                return _fail("keep_words is off, so a run's saved job isn't shown", 403)
            data = _read_json(path)
            if data is None:
                if name == "ratings.json":
                    return _json({})
                raise web.HTTPNotFound()
            return _json(data)
        if re.match(r"^picture_\d+\.jpg$", name) and not (_entry(rid)["man"] or {}).get("words"):
            raise web.HTTPNotFound()   # a copy of a picture the run was handed: not shown with words not kept
        if name.endswith(".jpg") and not os.path.isfile(path):
            # a take's still, made the first time it is asked for: its middle frame
            video = path[:-4] + ".mp4"
            if not os.path.isfile(video):
                raise web.HTTPNotFound()
            man = _entry(rid)["man"] or {}
            take = next((t for a in man.get("arms") or [] for t in a["takes"] if t.get("file") == name[:-4] + ".mp4"), {})
            async with _stills:
                if not os.path.isfile(path):
                    await asyncio.get_running_loop().run_in_executor(
                        None, royale_proxy.make_still, video, int(take.get("frames") or 0) // 2, int(man.get("fps") or 24))
        if not os.path.isfile(path):
            raise web.HTTPNotFound()
        if request.query.get("dl"):
            # ?dl=1: save it instead of playing it, named after the run so takes from different runs don't collide
            return await _send_file(request, path, {"Content-Disposition": f'attachment; filename="royale_{rid}_{name}"'})
        return await _send_file(request, path)

    @routes.post("/h3royale/run/{run}/meta")
    async def meta(request):
        d, rid = _run_dir(request), request.match_info["run"]
        try:
            body = await request.json()
        except (ValueError, RecursionError):
            body = None
        if not isinstance(body, dict):
            return _fail("the request wasn't readable")
        async with _locks.setdefault(rid, asyncio.Lock()):
            page = _read_json(os.path.join(d, "page.json"))
            page = page if isinstance(page, dict) else {}
            for key in ("name", "notes"):
                if isinstance(body.get(key), str):
                    page[key] = body[key].strip()[:2000]
            if "place" in body:
                page["place"] = body["place"] if isinstance(body["place"], int) else None
            if not await _save_json(os.path.join(d, "page.json"), page):
                return _fail("couldn't save it (the run folder can't be written)", 503)
        _forget()
        return _json({"ok": True, "row": (_entry(rid).get("row"))})

    @routes.post("/h3royale/run/{run}/rate")
    async def rate(request):
        d, rid = _run_dir(request), request.match_info["run"]
        try:
            body = await request.json()
        except (ValueError, RecursionError):
            body = None
        if not isinstance(body, dict) or len(json.dumps(body)) > 20000:
            return _fail("the rating wasn't readable")
        async with _locks.setdefault(rid, asyncio.Lock()):
            rates = _read_json(os.path.join(d, "ratings.json"))
            rates = rates if isinstance(rates, dict) else {}
            key, patch = body.get("key"), body.get("patch")
            if isinstance(key, str) and re.match(r"^\d+-\d+$", key) and isinstance(patch, dict):
                rates[key] = dict(rates.get(key) if isinstance(rates.get(key), dict) else {}, **patch)
            if isinstance(body.get("prefs"), dict):
                rates["_"] = dict(rates.get("_") if isinstance(rates.get("_"), dict) else {}, **body["prefs"])
            if not await _save_json(os.path.join(d, "ratings.json"), rates):
                return _fail("couldn't save the rating (the run folder can't be written)", 503)
        return _json(rates)

    @routes.post("/h3royale/run/{run}/control")
    async def control(request):
        d, rid = _run_dir(request), request.match_info["run"]
        try:
            body = await request.json()
        except (ValueError, RecursionError):
            body = None
        if not isinstance(body, dict):
            return _fail("the request wasn't readable")
        async with _locks.setdefault(rid, asyncio.Lock()):
            ctl = _read_json(os.path.join(d, "control.json"))
            ctl = ctl if isinstance(ctl, dict) else {}
            if "stop_after" in body:
                ctl["stop_after"] = bool(body["stop_after"])
            if isinstance(body.get("order"), list):
                ctl["order"] = [k for k in body["order"] if isinstance(k, str) and re.match(r"^\d+-\d+$", k)][:5000]
            if not await _save_json(os.path.join(d, "control.json"), ctl):
                return _fail("couldn't save it (the run folder can't be written)", 503)
        return _json(ctl)

    @routes.get("/h3royale/run/{run}/frame/{file}/{n}")
    async def frame(request):
        d, name = _run_dir(request), request.match_info["file"]
        try:
            n = int(request.match_info["n"])
        except ValueError:
            raise web.HTTPNotFound()
        if not FILE.match(name) or not name.endswith(".mp4") or not os.path.isfile(os.path.join(d, name)) or not 0 <= n < 100000:
            raise web.HTTPNotFound()
        out = os.path.join(d, "frames", f"{name[:-4]}_{n}.jpg")
        if not os.path.isfile(out):
            fps = int((_entry(request.match_info["run"])["man"] or {}).get("fps") or 24)
            async with _stills:
                if not os.path.isfile(out):
                    await asyncio.get_running_loop().run_in_executor(None, _frame, os.path.join(d, name), out, n, fps)
        if not os.path.isfile(out):
            raise web.HTTPNotFound()
        return await _send_file(request, out, {"Cache-Control": "max-age=86400"})

    @routes.post("/h3royale/run/{run}/export")
    async def export(request):
        d, rid = _run_dir(request), request.match_info["run"]
        man = _entry(rid)["man"]
        try:
            body = await request.json()
            keys, w, h, lh = list(body["takes"]), int(body["w"]), int(body["h"]), int(body["label_h"])
            labels = [base64.b64decode(str(x).split(",", 1)[-1]) for x in body["labels"]] if lh else []
            if body.get("pos") is not None:
                pos = [(int(c), int(r)) for c, r in body["pos"]]
            else:
                cols = int(body["cols"])
                pos = [(k % cols, k // cols) for k in range(len(keys))] if cols >= 1 else []
            canvas = [int(x) for x in body["canvas"]] if body.get("canvas") else None
            sound = bool(body.get("sound", True))
        except (ValueError, KeyError, TypeError, RecursionError, ZeroDivisionError):
            return _fail("the export request wasn't readable")
        if man is None or not 1 <= len(keys) <= 12 or len(labels) != (len(keys) if lh else 0) or len(pos) != len(keys) \
                or len(set(pos)) != len(pos) or any(not (0 <= c < 12 and 0 <= r < 12) for c, r in pos):
            return _fail("an export is 1 to 12 takes of one run, each in its own spot")
        gw, gh = (1 + max(c for c, _ in pos)) * w, (1 + max(r for _, r in pos)) * (h + lh)
        if w % 2 or h % 2 or lh % 2 or not (64 <= w <= 3840 and 64 <= h <= 3840 and (lh == 0 or 16 <= lh <= 200)) \
                or sum(map(len, labels)) > 8_000_000 or gw > 7680 or gh > 7680:
            return _fail("the export's sizes are out of range")
        if canvas and (len(canvas) != 2 or canvas[0] % 2 or canvas[1] % 2 or not (gw <= canvas[0] <= 7680 and gh <= canvas[1] <= 7680)):
            return _fail("the export's size is smaller than its takes, or out of range")
        files = []
        for key in keys:
            m = re.match(r"^(\d+)-(\d+)$", str(key))
            arm = next((a for a in man["arms"] if m and a.get("n") == int(m.group(1))), None)
            take = arm["takes"][int(m.group(2))] if arm and int(m.group(2)) < len(arm["takes"]) else None
            if not take or take.get("status") != "done" or not os.path.isfile(os.path.join(d, str(take.get("file")))):
                return _fail(f"take {key} isn't finished, so it can't be in the export")
            files.append(take["file"])
        stem, k = f"export_{time.strftime('%H%M%S')}", 1
        name = stem + ".mp4"
        while os.path.exists(os.path.join(d, name)):      # several videos of one export land in the same second
            k += 1
            name = f"{stem}_{k}.mp4"
        err = await asyncio.get_running_loop().run_in_executor(None, _export, d, files, labels, w, h, lh, pos, canvas, sound, os.path.join(d, name))
        return _fail(err, 500) if err else _json({"ok": True, "file": name})

    @routes.post("/h3royale/run/{run}/delete")
    async def delete(request):
        d, rid = _run_dir(request), request.match_info["run"]
        e = _entry(rid)
        if e["man"] is not None and e["man"].get("status") == "running":
            return _fail("This run is still rendering. Stop it first, then delete it.", 409)
        if os.path.dirname(os.path.realpath(d)) not in [os.path.realpath(r) for r in _roots()]:
            raise web.HTTPNotFound()
        # moved aside first: on Windows that only works when no file of the run is open, so a run is deleted
        # whole or not at all
        gone = f"{d}.deleting"
        for k in range(12):
            try:
                os.rename(d, gone)
                break
            except OSError:
                if k == 11:
                    return _fail("A file of this run is open somewhere (a player, or Comfy still writing it). Close it and delete again.", 503)
                await asyncio.sleep(0.3)
        _forget(rid)
        await asyncio.get_running_loop().run_in_executor(None, royale_disk.delete_run, gone)
        return _json({"ok": True})

    @routes.post("/h3royale/run/{run}/queue")
    async def queue(request):
        import aiohttp

        from . import royale_jobs
        importlib.reload(royale_jobs)
        d = _run_dir(request)

        def fail(msg, status=400):
            return web.json_response({"error": msg}, status=status)
        try:
            body = await request.json()
            with open(os.path.join(d, "royale.json"), "rb") as f:
                man = json.loads(f.read())
        except (OSError, ValueError, RecursionError):
            return fail("couldn't read the request or this run's royale.json")
        if not isinstance(body, dict) or not isinstance(man, dict):
            return fail("the request and this run's royale.json both have to be JSON objects")
        try:
            with open(os.path.join(d, "job.json"), "rb") as f:
                job = json.loads(f.read())
        except (OSError, ValueError):
            return fail("This run has no saved job, so a new render can't be started from it. Runs made from now on have one.", 409)
        try:
            arm_n, take_i = int(body.get("arm", -1)), int(body.get("take", -1))
        except (ValueError, TypeError, OverflowError):
            return fail("arm and take have to be whole numbers")
        if not royale_config.keep_words():
            return fail("keep_words is off, so nothing is started from a run's saved words", 403)
        what = body.get("what")
        # a run that says it is rendering, last written before this Comfy started, was cut off: stopped, as the page shows it
        if man.get("status") == "running" and (_stat(os.path.join(d, "royale.json")) or (0,))[0] / 1e9 < BOOT:
            man["status"] = "stopped"
        try:
            if what == "place":   # a places-only run, started for real in the place that was picked
                graph, extra = royale_jobs.build_place_job(job, man, body.get("seed"))
            elif what == "continue":   # a stopped or paused run, queued again as it was
                graph, extra = royale_jobs.build_continue_job(job, man)
                canvas = _read_json(os.path.join(d, "canvas.json")) if man.get("canvas") else None
                if isinstance(canvas, dict):   # so the new run keeps its canvas too
                    extra["workflow"] = canvas
            elif what == "places":   # four more candidate places
                graph, extra = royale_jobs.build_more_places_job(job, man)
            elif what == "upscale":
                graph, extra = royale_jobs.build_job(job, man, arm_n, take_i)
            else:
                return fail(f"don't know how to start '{what}'")
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError) as e:
            return fail(str(e) if isinstance(e, ValueError) else f"this run's saved job or royale.json isn't in the shape expected ({type(e).__name__}: {e})")
        if man.get("film"):
            extra["h3royale_film"] = man["film"]
        url = f"http://127.0.0.1:{request.url.port or 8188}/prompt"
        try:
            async with aiohttp.ClientSession() as s:
                async with s.post(url, json={"prompt": graph, "client_id": "h3royale",
                                             "extra_data": {"extra_pnginfo": extra}}) as r:
                    data = await r.json(content_type=None)
                    if r.status != 200:
                        err = data.get("error") if isinstance(data, dict) else None
                        msg = (err.get("message") if isinstance(err, dict) else str(err or data))[:400]
                        nodes_err = data.get("node_errors") if isinstance(data, dict) else None
                        if nodes_err:
                            msg += " | " + "; ".join(f"{k}: " + ", ".join(e.get("details", e.get("message", "")) for e in v.get("errors", []))
                                                     for k, v in nodes_err.items())[:600]
                        return fail("Comfy didn't take the job: " + msg)
        except (aiohttp.ClientError, ValueError) as e:
            return fail(f"couldn't reach Comfy's queue: {e}", 502)
        if not isinstance(data, dict):
            return fail("Comfy answered the queue request with something that isn't a job receipt", 502)
        return web.json_response({"ok": True, "prompt_id": data.get("prompt_id"), "number": data.get("number"),
                                  "node_id": str(job["node_id"])})

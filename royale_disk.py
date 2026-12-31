"""What the pack keeps on disk, for Settings on both pages (royale_page/disk.js): how much of each kind there is, each
emptied by itself, and all of it taken away for someone who is done with the pack (royale_server, /h3royale/disk).

Only what the pack made is ever touched, by the names it gives things: a folder someone picked for the cache or the runs
may have other things of theirs in it. The films printed on the storyboard page are never deleted here."""
import glob
import json
import os
import re
import shutil
import sys
import time

import folder_paths

from . import royale_config, royale_speech

CACHES = ("pieces", "read", "masks", "places", "lock", "transcripts")   # transcripts: from before 12-06
RUN = re.compile(r"^\d{8}_\d{6}(\.deleting)?$")
ADDED = ("storyboard", "musicvideo", "h3_royale")   # in Comfy's input folder: what is added on the storyboard page, the music video page and the Royale box
FILMS = ("h3_storyboard/*.json", "h3_musicvideo/*.json", "h3_royale_*.json")   # in each Comfy user's folder


def _files(*folders):
    """Every file under the folders: (path, bytes, last written)."""
    out, todo = [], list(folders)
    while todo:
        try:
            for e in os.scandir(todo.pop()):
                try:
                    if e.is_dir(follow_symlinks=False):
                        todo.append(e.path)
                    else:
                        s = e.stat()
                        out.append((e.path, s.st_size, s.st_mtime))
                except OSError:
                    pass
        except OSError:
            pass
    return out


def _sum(files, **more):
    return {"files": len(files), "bytes": sum(f[1] for f in files), **more}


def _users(pattern):
    return glob.glob(os.path.join(glob.escape(folder_paths.get_user_directory()), "*", *pattern.split("/")))


def busy():
    """Is Comfy running a job."""
    try:
        from server import PromptServer
        return bool(PromptServer.instance.prompt_queue.currently_running)
    except Exception:
        return False


def _remove(paths):
    """-> (how many went, their bytes, those that are held open)"""
    n, size, left = 0, 0, []
    for p in paths:
        try:
            s = os.path.getsize(p)
            os.remove(p)
            n, size = n + 1, size + s
        except FileNotFoundError:
            pass
        except OSError:
            left.append(p)
    return n, size, left


def _rmdir(*folders):
    """The folders that are empty now."""
    for d in folders:
        try:
            os.rmdir(d)
        except OSError:
            pass


# ---------------------------------------------------------------- the cache

def cache_files():
    return _files(*(os.path.join(d, sub) for d in royale_config.cache_dirs() for sub in CACHES))


def clear_cache():
    if not busy():   # the structure lock's drawings are open for as long as Comfy keeps them for the next run
        engine = sys.modules.get(__package__ + ".rolling_timeline")
        if engine is not None:
            engine.drop_drawn()
    return _remove([f[0] for f in cache_files()])


# ---------------------------------------------------------------- the runs

def runs():
    """Every run's folder: [(its name, its path)]. In a folder someone picked, only one with a run's own file in it."""
    out, own = [], os.path.normcase(os.path.abspath(royale_config.default_runs_dir()))
    for root in royale_config.runs_dirs():
        try:
            for e in os.scandir(root):
                if RUN.match(e.name) and e.is_dir() and (os.path.normcase(os.path.abspath(root)) == own or os.path.isfile(os.path.join(e.path, "royale.json"))):
                    out.append((e.name, e.path))
        except OSError:
            pass
    return out


def older(days):
    """The runs started more than so many days ago; 0 = every run."""
    if days <= 0:
        return runs()
    line = time.strftime("%Y%m%d_%H%M%S", time.localtime(time.time() - days * 86400))
    return [r for r in runs() if r[0][:15] < line]


def delete_run(path):
    """Moved aside first: on Windows that only works when no file of the run is open, so a run is deleted whole or not
    at all. -> deleted, or a file of it is open somewhere."""
    gone = path if path.endswith(".deleting") else path + ".deleting"
    if gone != path:
        try:
            os.rename(path, gone)
        except FileNotFoundError:
            return True
        except OSError:
            return False
    shutil.rmtree(gone, ignore_errors=True)
    return True


def named_runs(texts):
    return {m for t in texts for m in re.findall(r'"run":\s*"(\d{8}_\d{6})"', t)}


# ---------------------------------------------------------------- films, and what they use

def film_texts():
    """Every film, card and template saved, as text. One that can't be read stops whoever asks (OSError): what it uses
    would look unused."""
    out = []
    for pat in FILMS:
        for p in _users(pat):
            with open(p, encoding="utf-8") as f:
                out.append(f.read())
    return out


def _names(text):
    """The files of ADDED's folders a text names, however deep in quotes the name is: {"storyboard/x.png", ...}"""
    out = set()
    for d, n in re.findall(r"(storyboard|musicvideo|h3_royale)(?:/|\\+)([^\"/]+?\.\w{2,5})(?=\\*\"| \[(?:input|output|temp)\])", text):
        n = re.sub(r"\\+u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), n)
        out.add(f"{d}/{n.encode('utf-16', 'surrogatepass').decode('utf-16', 'ignore')}".lower())
    return out


def added():
    root = folder_paths.get_input_directory()
    return _files(*(os.path.join(root, d) for d in ADDED))


def unused(also=""):
    """The files added on the pages that no film, card, template, workflow or run names, and that are more than a day
    old (what was just added may be on a film that isn't saved yet). also: the film open on the page, as text."""
    used = _names(also)
    for t in film_texts():
        used |= _names(t)
    for p in glob.glob(os.path.join(glob.escape(folder_paths.get_user_directory()), "*", "workflows", "**", "*.json"), recursive=True):
        with open(p, encoding="utf-8", errors="replace") as f:
            used |= _names(f.read())
    for _, d in runs():
        try:
            with open(os.path.join(d, "job.json"), encoding="utf-8") as f:
                used |= _names(f.read())
        except OSError:
            pass
    root, line = folder_paths.get_input_directory(), time.time() - 86400
    return [f for f in added() if f[2] < line and os.path.relpath(f[0], root).replace(os.sep, "/").lower() not in used]


# ---------------------------------------------------------------- what Settings shows, and the way out

def sizes():
    """[{what, path, files, bytes, n}] of what there is, in the order it is shown."""
    root = folder_paths.get_input_directory()
    films = [f for pat in FILMS for f in _users(pat)]
    printed = os.path.join(folder_paths.get_output_directory(), "h3_storyboard")
    export = royale_config.export_dir()
    rr = runs()
    out = [
        _sum(cache_files(), what="cache", path=royale_config.cache_path()),
        _sum(_files(*(r[1] for r in rr)), what="runs", n=len(rr), path=royale_config.runs_dir()),
        _sum(_files(royale_config.takes_dir()), what="takes", path=royale_config.takes_dir()),
        _sum([(p, os.path.getsize(p), 0) for p in films if os.path.isfile(p)], what="films", n=len(_users(FILMS[0])),
             path=os.path.join(folder_paths.get_user_directory(), "default")),
        _sum(added(), what="added", path=os.path.join(root, "storyboard")),
        # a folder someone picked may hold other things: only the pack's own is measured
        _sum(_files(printed), what="printed", path=export) if os.path.abspath(export) == os.path.abspath(printed)
        else {"what": "printed", "path": export, "files": None, "bytes": None},
    ]
    model = royale_speech.ours()
    if model:
        out.append(_sum(_files(model), what="speech", path=model))
    return out


def remove_speech():
    model = royale_speech.ours()
    if not model:
        return 0, 0, []
    fs = _files(model)
    fs.sort(key=lambda f: os.path.basename(f[0]) == royale_speech.OURS)   # the note that it is ours goes last
    got = _remove([f[0] for f in fs])
    for d, _, _ in sorted(os.walk(model), key=lambda x: -len(x[0])):
        _rmdir(d)
    _rmdir(os.path.dirname(model))
    return got


def remove_all():
    """Everything but the printed films and the pack's own folder. -> what is still there: [path]"""
    left = []
    dirs, picked = royale_config.cache_dirs(), royale_config.runs_dirs()
    left += clear_cache()[2]
    left += _remove([os.path.join(d, "royale_timing.json") for d in dirs])[2]
    _rmdir(*(os.path.join(d, sub) for d in dirs for sub in CACHES), *dirs)
    left += [p for _, p in runs() if not delete_run(p)]
    _rmdir(*picked)
    shutil.rmtree(royale_config.takes_dir(), ignore_errors=True)
    films = [f for pat in FILMS for f in _users(pat)]
    left += _remove(films)[2]
    _rmdir(*_users("h3_storyboard"), *_users("h3_musicvideo"))
    root = folder_paths.get_input_directory()
    for d in ADDED:
        shutil.rmtree(os.path.join(root, d), ignore_errors=True)
    left += remove_speech()[2]
    left += [d for d in (royale_config.takes_dir(), *(os.path.join(root, d) for d in ADDED)) if os.path.isdir(d)]
    for p in _users("comfy.settings.json"):   # the pages' own settings, among Comfy's
        try:
            with open(p, encoding="utf-8") as f:
                was = json.load(f)
            now = {k: v for k, v in was.items() if not k.startswith("H3Royale.")}
            if len(now) != len(was):
                with open(p + ".h3tmp", "w", encoding="utf-8") as f:
                    json.dump(now, f, indent=4)
                os.replace(p + ".h3tmp", p)
        except (OSError, ValueError, AttributeError):
            left.append(p)
    try:
        royale_config.forget()
    except OSError:
        left.append(royale_config.path())
    return left


def note():
    """What is said once, before the first render, in Comfy or on the storyboard page: one paragraph each."""
    c = royale_config.load()
    gb = lambda x: f"{x:g} GB"
    pieces, masks, days = royale_config.size("cache_gb"), royale_config.size("mask_cache_gb"), royale_config.size("places_keep_days")
    kept = ([f"up to {gb(pieces)} of rendered pieces", f"{gb(pieces / 2)} of prompts and references as they were read"] if pieces else []) \
        + ([f"{gb(masks)} of masks"] if masks else []) + ([f"pictures of places for {days:g} days"] if days else [])
    said = (", ".join(kept[:-1]) + " and " + kept[-1]) if len(kept) > 1 else "".join(kept)
    return {"title": "H3 Royale saves extra files to make reruns fast", "lines": [
        f"{said[0].upper() + said[1:]}, in {royale_config.cache_path()}" if said else "The cache is off.",
        f"Every render, in a folder of its own, in {royale_config.runs_dir()}",
        f"The takes of storyboard films, and the rendered pieces behind them, until you delete the take or the film, in {royale_config.takes_dir()}",
        "Prompts and storyboards, with each render." if royale_config.flag("keep_words") else "Prompts and storyboards are not saved with a render.",
        "Settings shows how much there is, and deletes any of it or all of it."], "told": bool(c.get("told_cache"))}

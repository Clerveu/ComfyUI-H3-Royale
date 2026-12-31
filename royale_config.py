"""The one config file: h3_royale.json in Comfy's user folder, made when a setting is first changed.

    keep_words        true     false = no prompt, storyboard, arm words, place words or plan text is written
                               anywhere (run folders, saved jobs, the console); every setting still is
    cache_dir         ""       where rendered pieces, masks and places are kept; empty = <user folder>/h3_royale_cache
    cache_gb          8        rendered pieces; the oldest go first. 0 = off: nothing is kept, every piece renders fresh.
                               Half as much again holds what pieces' words and references were read as. The pieces behind
                               a storyboard film's takes are on top of it, until the take or the film is deleted (held)
    mask_cache_gb     4        0 = off
    places_keep_days  30       0 = off: a place is kept only in its run folder
    runs_dir          ""       where new runs are saved; empty = <Comfy's output folder>/h3_royale. Runs already in
                               the output folder stay there and stay in the page's list
    default_thumbs    ""       the thumbs a run starts with on the results page, separated by commas, four at most
    blind_new         false    runs started from now on open blind on the results page (blind_new_at: since when)
    told_cache        false    the first Run in Comfy has shown what is kept where, and it was acknowledged
    export_dir        ""       where the storyboard page's Download saves; empty = <Comfy's output folder>/h3_storyboard
    export_name       "{film}" the name of what Export saves or downloads: {film}, {date} and {time} are filled in
    cache_dirs_was, runs_dirs_was   folders these were set to before, so what is in them can still be listed and deleted
"""
import glob
import json
import os
import re
import time

DEFAULTS = {"keep_words": True, "cache_dir": "", "cache_gb": 8, "mask_cache_gb": 4, "places_keep_days": 30,
            "told_cache": False, "runs_dir": "", "default_thumbs": "", "blind_new": False,
            "blind_new_at": 0, "export_dir": "", "export_name": "{film}", "cache_dirs_was": [], "runs_dirs_was": []}
_state = {"at": 0.0, "cfg": None}


def _user_dir():
    import folder_paths
    return folder_paths.get_user_directory()


def path():
    return os.path.join(_user_dir(), "h3_royale.json")


def load():
    """Read at most once a second; a file that can't be read is the defaults, with a line saying so."""
    if _state["cfg"] is not None and time.time() - _state["at"] < 1.0:
        return _state["cfg"]
    cfg, p = dict(DEFAULTS), path()
    try:
        with open(p, encoding="utf-8") as f:
            got = json.load(f)
        cfg.update({k: v for k, v in got.items() if k in DEFAULTS})
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as e:
        print(f"[H3 Royale] {p} can't be read ({e}); using the defaults")
    _state.update(at=time.time(), cfg=cfg)
    return cfg


def what(k):
    return {"runs_dir": "runs folder", "export_dir": "folder to save to"}[k]


def save(values):
    """Write the settings the results page sends; only known keys, each checked. -> the settings as now saved."""
    cur = dict(load())
    for k, v in (values or {}).items():
        if k not in DEFAULTS or k in ("blind_new_at", "cache_dirs_was", "runs_dirs_was"):
            continue
        if k in ("keep_words", "told_cache"):
            v = bool(v)
        elif k == "blind_new":
            v = bool(v)
            if v and not flag("blind_new"):
                cur["blind_new_at"] = time.time()
        elif k == "default_thumbs":
            v = ", ".join([x.strip() for x in str(v or "").split(",") if x.strip()][:4])
        elif k == "export_name":
            v = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", str(v or "")).strip() or "{film}"
        elif k in ("runs_dir", "export_dir"):
            v = str(v or "").strip()
            if v:
                if not os.path.isabs(v):
                    raise ValueError(f"The {what(k)} has to be a full path, such as D:\\h3_{k[:-4]}.")
                try:
                    os.makedirs(v, exist_ok=True)
                except OSError as e:
                    raise ValueError(f"The {what(k)} can't be made there: {e.strerror or e}")
        elif k == "cache_dir":
            v = str(v or "").strip()
            if v:
                if not os.path.isabs(v):
                    raise ValueError("The cache folder has to be a full path, such as D:\\h3_cache.")
                try:
                    os.makedirs(v, exist_ok=True)
                except OSError as e:
                    raise ValueError(f"The cache folder can't be made there: {e.strerror or e}")
        elif k == "places_keep_days":
            v = int(float(v))
            if v < 0:
                raise ValueError("Days to keep places can't be below 0 (0 = don't keep them).")
        else:
            v = float(v)
            if v < 0:
                raise ValueError("A cache size can't be below 0 GB (0 = off).")
            v = int(v) if v == int(v) else v
        if k in ("cache_dir", "runs_dir"):
            was, own = str(cur.get(k) or "").strip(), cache_dirs if k == "cache_dir" else runs_dirs
            cur[k + "s_was"] = [x for x in dict.fromkeys([*own()[1:], was]) if x and not _same(x, v)]
        cur[k] = v
    with open(path(), "w", encoding="utf-8") as f:
        json.dump(cur, f, indent=1)
    _state.update(at=0.0, cfg=None)
    if {"cache_gb", "mask_cache_gb", "places_keep_days"} & set(values or {}):
        fit()
    return load()


def forget():
    """The file taken away, and every setting back to its default."""
    try:
        os.remove(path())
    except FileNotFoundError:
        pass
    _state.update(at=0.0, cfg=None)


def keep_words():
    return flag("keep_words")


def flag(k):
    """Off is false, 0, or the text false / off / no / 0, however the file has it written."""
    v = load()[k]
    if isinstance(v, str):
        return v.strip().lower() not in ("false", "off", "no", "0", "")
    return bool(v)


def size(k):
    """A cache's size or days as a number; anything unreadable counts as off."""
    try:
        return max(0.0, float(load()[k]))
    except (TypeError, ValueError):
        return 0.0


def default_runs_dir():
    import folder_paths
    return os.path.join(folder_paths.get_output_directory(), "h3_royale")


def runs_dir():
    """Where a new run's folder is made."""
    return str(load().get("runs_dir") or "").strip() or default_runs_dir()


def export_dir():
    """Where the storyboard page's Export saves."""
    import folder_paths
    return str(load().get("export_dir") or "").strip() or os.path.join(folder_paths.get_output_directory(), "h3_storyboard")


def _same(a, b):
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b)) if a and b else a == b


def _each(first, *more):
    out = []
    for x in (first, *more):
        if x and not any(_same(x, y) for y in out):
            out.append(x)
    return out


def _was(k):
    v = load().get(k)
    return [str(x) for x in v if x] if isinstance(v, list) else []


def runs_dirs():
    """Every folder runs are in: where new ones go, Comfy's output folder, and those it was set to before."""
    return _each(runs_dir(), default_runs_dir(), *_was("runs_dirs_was"))


def cache_dirs():
    """The cache's folder, then the ones it had before."""
    return _each(cache_path(), os.path.join(_user_dir(), "h3_royale_cache"), *_was("cache_dirs_was"))


def cache_path(sub=""):
    root = str(load()["cache_dir"] or "").strip() or os.path.join(_user_dir(), "h3_royale_cache")
    return os.path.join(root, sub) if sub else root


def cache_dir(sub=""):
    """cache_path, made if it isn't there: for writing to."""
    d = cache_path(sub)
    os.makedirs(d, exist_ok=True)
    return d


def takes_dir():
    """The clips kept for the storyboard page's films, a folder for each film."""
    return os.path.join(_user_dir(), "h3_royale_storyboard")


def held():
    """The pieces behind the takes films keep, by their names in the cache: each film's folder says which its clips are
    made of (held.json, royale_server's sb_keep), so they are let go with the take or the film."""
    out = set()
    for p in glob.glob(os.path.join(glob.escape(takes_dir()), "*", "held.json")):
        try:
            with open(p, encoding="utf-8") as f:
                out.update(n for names in json.load(f).values() for n in names)
        except (OSError, ValueError, AttributeError, TypeError):
            pass
    return out


def trim(folder, room, keep=()):
    """The files of a cache's folder brought under `room` bytes, the longest unused going first. keep: names (without
    their ending) that stay and aren't counted."""
    files = []
    try:
        for e in os.scandir(folder):
            try:
                if e.is_file() and ".tmp" not in e.name and e.name.split(".")[0] not in keep:
                    st = e.stat()
                    files.append((st.st_mtime, st.st_size, e.path))
            except OSError:   # gone meanwhile (the cache cleared from a page during a render)
                pass
    except OSError:
        return
    total = sum(x[1] for x in files)
    for _, size_, p in sorted(files):
        if total <= room:
            break
        total -= size_
        try:
            os.remove(p)
        except OSError:
            pass


def fit():
    """Every cache brought to what Settings says now: one that was turned off is emptied, not just left."""
    gb = size("cache_gb") * 2**30
    for d in cache_dirs():
        trim(os.path.join(d, "pieces"), gb, held() if gb else ())
        trim(os.path.join(d, "read"), gb / 2)
        trim(os.path.join(d, "masks"), size("mask_cache_gb") * 2**30)
        trim_days(os.path.join(d, "places"), size("places_keep_days"))


def trim_days(folder, days):
    try:
        old = time.time() - float(days) * 86400
        for e in os.scandir(folder):
            if e.is_file() and e.stat().st_mtime < old:
                os.remove(e.path)
    except OSError:
        pass

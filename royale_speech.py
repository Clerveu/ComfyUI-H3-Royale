"""The spoken lines of a recording, for the storyboard page: what is said and when each word is.

Whisper large-v3-turbo through transformers, which Comfy itself needs, so nothing is installed. The model (1.6 GB) is
downloaded the first time it is asked for, into models/whisper beside Comfy's other models. One recording at a time;
on the GPU when nothing is rendering and there is room beside what Comfy keeps there, else on the CPU, so a render
never gives anything up for it.

  start(path) -> id                 reads it in the background
  look(id)    -> {state: busy | done | error, doing: download | load | read, at: 0..1, lines, language, error}
  have()      -> whether the model is there

A line is a list of words, each [from, to, text] in seconds of the file; a word's text has the space ahead of it, if its
language writes one. A line ends with its sentence or at a pause.
"""
import gc
import os
import re
import threading
import uuid

REPO = "openai/whisper-large-v3-turbo"
NAME = "whisper-large-v3-turbo"
SIZE = 1.62e9
RATE = 16000
HOP = 160            # 10 ms: what the loudness is read in
LONGEST = 28.0       # Whisper hears 30 s at a time
PAUSE = 0.6          # a pause this long ends a line
ROOM = 3.5e9         # free on the card before it is used

_jobs, _one = {}, threading.Lock()


def _dirs():
    """The folders models are kept in, the one Comfy puts new ones in first."""
    import folder_paths
    out = []
    for p in list(folder_paths.get_folder_paths("checkpoints")) + [os.path.join(folder_paths.models_dir, "x")]:
        d = os.path.dirname(os.path.normpath(p))
        if d not in out:
            out.append(d)
    return out


def _found():
    for d in _dirs():
        for sub in ("whisper", "stt", "audio_encoders", ""):
            p = os.path.join(d, sub, NAME)
            if all(os.path.isfile(os.path.join(p, f)) for f in ("model.safetensors", "config.json", "tokenizer.json", "preprocessor_config.json")):
                return p
    return None


def have():
    return _found() is not None


def look(jid):
    return _jobs.get(jid)


def start(path):
    for k in [k for k, j in _jobs.items() if j["state"] != "busy"][:-20]:
        _jobs.pop(k, None)
    jid = uuid.uuid4().hex[:12]
    job = _jobs[jid] = {"state": "busy", "doing": "load", "at": 0.0}

    def run():
        try:
            with _one:
                lines, language = _read(path, job)
            job.update(state="done", lines=lines, language=language, at=1.0)
        except Exception as e:
            print(f"[H3 Royale] reading the speech in {os.path.basename(path)}: {type(e).__name__}: {e}")
            job.update(state="error", error=str(e) or type(e).__name__)

    threading.Thread(target=run, name="h3-royale-speech", daemon=True).start()
    return jid


def _download(job):
    from huggingface_hub import snapshot_download
    to = os.path.join(_dirs()[0], "whisper", NAME)
    os.makedirs(to, exist_ok=True)
    job.update(doing="download", at=0.0)
    done = threading.Event()

    def watch():
        while not done.wait(1.0):
            n = 0
            for d, _, files in os.walk(to):
                for f in files:
                    try:
                        n += os.path.getsize(os.path.join(d, f))
                    except OSError:
                        pass
            job["at"] = min(0.99, n / SIZE)

    threading.Thread(target=watch, daemon=True).start()
    try:
        snapshot_download(repo_id=REPO, local_dir=to, allow_patterns=["*.json", "*.txt", "model.safetensors"], ignore_patterns=["*fp32*"])
    except Exception as e:
        raise RuntimeError(f"The speech model couldn't be downloaded: {e}")
    finally:
        done.set()
    p = _found()
    if p is None:
        raise RuntimeError(f"The speech model's download is incomplete. Try again, or put {REPO} from huggingface.co in {to}")
    return p


def _loud(wav):
    """How loud each 10 ms is, in dB, and the level under which nothing is being said."""
    import numpy as np
    n = max(1, len(wav) // HOP)
    db = 10 * np.log10(np.square(wav[:n * HOP].reshape(n, HOP) if len(wav) >= HOP else wav.reshape(1, -1)).mean(axis=1) + 1e-12)
    hi = float(np.percentile(db, 95))
    lo = max(float(np.percentile(db, 10)), hi - 50)
    return db, (lo + 0.25 * (hi - lo) if hi - lo > 12 else -200.0)


def _stretches(db, thr):
    """The recording in stretches Whisper can hear at once, parted in the longest pause there is: [(from, to)] in 10 ms."""
    import numpy as np
    n, out, a, most, least = len(db), [], 0, int(LONGEST * 100), 800
    soft = np.convolve(db, np.ones(15) / 15, mode="same")
    while n - a > most:
        lo, hi = a + least, a + most
        best, run = None, None
        for f in range(lo, hi + 1):
            if f < hi and db[f] < thr:
                run = f if run is None else run
                continue
            if run is not None and f - run >= 15 and (best is None or f - run >= best[1] - best[0]):
                best = (run, f)
            run = None
        cut = (best[0] + best[1]) // 2 if best else lo + int(np.argmin(soft[lo:hi]))
        out.append((a, cut))
        a = cut
    out.append((a, n))
    return out


def _tighten(a, b, db, thr):
    """A word's own time, without the pause Whisper leaves on it."""
    f0, f1 = int(a * 100), min(len(db), max(int(a * 100) + 1, int(round(b * 100))))
    on = [f for f in range(f0, f1) if db[f] >= thr]
    if not on:
        return None
    # the last run of sound that isn't cut off from the word by a real pause
    first, last = on[0], on[0]
    for f in on[1:]:
        if f - last > 25:
            break
        last = f
    return max(a, first / 100 - 0.02), min(b, (last + 1) / 100 + 0.04)


SHORT = re.compile(r"(?i)^(?:mr|mrs|ms|dr|st|sr|jr|vs|prof|gen|sgt|lt|col|capt|no|[a-z])\.$")


def _lines(words):
    out, line = [], []
    for k, w in enumerate(words):
        line.append(w)
        nxt = words[k + 1] if k + 1 < len(words) else None
        gap = nxt[0] - w[1] if nxt else 9
        t = w[2].strip()
        ends = re.search(r"[.!?…。！？][\"'”’)\]]*$", t) and not SHORT.match(t)
        long_ = w[1] - line[0][0] > 8 and gap >= 0.2 and re.search(r"[,;:、，]$", t)
        if ends or gap >= PAUSE or long_:
            out.append(line)
            line = []
    return out


def _read(path, job):
    import numpy as np
    import torch
    import torchaudio

    from . import rolling_core
    snd = rolling_core._load_audio(path, 0, None)
    if snd is None:
        raise RuntimeError("There is no sound in this file.")
    model_dir = _found() or _download(job)
    job.update(doing="load", at=0.0)
    wf = snd["waveform"][0].float().mean(0)
    if int(snd["sample_rate"]) != RATE:
        wf = torchaudio.functional.resample(wf, int(snd["sample_rate"]), RATE)
    wav = wf.cpu().numpy().astype(np.float32)
    db, thr = _loud(wav)
    where = "cpu"
    if torch.cuda.is_available():
        import comfy.model_management as mm
        from server import PromptServer
        dev = mm.get_torch_device()
        if dev.type == "cuda" and not PromptServer.instance.prompt_queue.currently_running and torch.cuda.mem_get_info(dev)[0] > ROOM:
            where = dev
    try:
        return _hear(model_dir, wav, db, thr, where, job)
    except torch.cuda.OutOfMemoryError:
        if where == "cpu":
            raise
    gc.collect()
    torch.cuda.empty_cache()
    return _hear(model_dir, wav, db, thr, "cpu", job)


def _hear(model_dir, wav, db, thr, where, job):
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor, pipeline
    from transformers.models.whisper.tokenization_whisper import LANGUAGES
    dtype = torch.float32 if str(where) == "cpu" else torch.float16
    model = pipe = None
    try:
        proc = WhisperProcessor.from_pretrained(model_dir, local_files_only=True)
        # eager: a word's time is read from the attention, which the faster kinds don't give back
        model = WhisperForConditionalGeneration.from_pretrained(model_dir, local_files_only=True, attn_implementation="eager").to(where, dtype).eval()
        pipe = pipeline("automatic-speech-recognition", model=model, tokenizer=proc.tokenizer, feature_extractor=proc.feature_extractor)
        job.update(doing="read", at=0.0)
        words, lang = [], None
        for a, b in _stretches(db, thr):
            piece = wav[a * HOP:b * HOP]
            if (db[a:b] >= thr).sum() >= 10:   # something is heard in it
                with torch.inference_mode():
                    if lang is None:   # one language for all of it, from the first stretch with anything in it
                        feats = proc.feature_extractor(piece, sampling_rate=RATE, return_tensors="pt").input_features.to(where, dtype)
                        code = proc.tokenizer.decode(int(model.detect_language(input_features=feats).reshape(-1)[0])).strip("<|>")
                        lang = code if code in LANGUAGES else "en"
                    got = pipe({"raw": piece, "sampling_rate": RATE}, return_timestamps="word", generate_kwargs={"language": lang, "task": "transcribe"})
                t0, end = a / 100, b / 100
                for c in got.get("chunks") or []:
                    s, e = (list(c.get("timestamp") or ()) + [None, None])[:2]
                    if s is None or not c["text"].strip():
                        continue
                    s, e = t0 + s, min(end, t0 + (e if e is not None else s + 0.4))
                    t = _tighten(s, max(e, s + 0.02), db, thr)
                    if t:
                        words.append([round(t[0], 2), round(max(t[1], t[0] + 0.02), 2), c["text"]])
            job["at"] = b / max(1, len(db))
    finally:
        del model, pipe
        gc.collect()
        if str(where) != "cpu":
            torch.cuda.empty_cache()
    # what it writes for a sound that isn't speech: [music], (laughs), a note
    kept, inside = [], None
    for w in words:
        t = w[2].strip()
        if inside is None and t[0] in "[(":
            inside = "]" if t[0] == "[" else ")"
        if inside is not None:
            if inside in t:
                inside = None
            continue
        if re.search(r"\w", t) and "♪" not in t:
            kept.append(w)
        elif kept and re.fullmatch(r"[.,!?…。！？、，;:]+", t):
            kept[-1][2] += t
    return _lines(kept), LANGUAGES.get(lang or "en", "english").title()

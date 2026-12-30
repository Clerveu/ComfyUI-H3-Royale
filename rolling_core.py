"""What the Timeline and Royale engine (rolling_timeline.py) and the nodes build on. Reloaded on every run, so
edits apply without a restart.

  FPS, align    24 fps; frame counts snap up to 17k+5. video_latent_t: frames -> latent frames.
  VideoFile     a video picked on the Royale box, read a stretch at a time.
  FrameSink     frames written straight to an mp4 as they settle, so a long video never sits in memory whole
                (_stream_path picks the file).
  _build_control  the drawn structure lock: SAM3 tracks a person, the rest becomes an edge drawing; its mask cache.
  _mark, _T     the phase timings printed as [H3 Rolling][t].
"""

import math

import numpy as np
import torch

from . import royale_config
from .royale_fields import FPS

# What a written file says its colours are. ffmpeg turns the frames (RGB) into YUV with the BT.601 matrix when nothing
# is said; a file that doesn't say so is taken for BT.709 by browsers and players once it is 720 high or more (a
# portrait take, an upscaled one), and its colours shift. The tags name what was done, so the pixels are the same.
# (x264's own parameters as well: ffmpeg 7 and later drop the primaries and transfer given as plain options.)
COLOR_TAGS = ["-colorspace", "smpte170m", "-color_range", "tv",
              "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=smpte170m"]


def align(n):
    """Snap a frame count up to H3's 17k+5 grid."""
    n = max(5, int(n))
    while n % 17 != 5:
        n += 1
    return n


# ---------------------------------------------------------------- source

class VideoFile:
    """A video picked on the Royale box, read a stretch at a time. It answers what a take asks of a wired video
    (its shape, [a:b], [a:b, ..., :3], a list of frame numbers) with the file's frames on a 24 fps grid (any frame rate is resampled by sample-and-hold)
    at full size, and only the stretch asked for is ever decoded into RAM. file_id stands in for a
    hash of every frame in the fingerprints: the file's name, size and time, and the stretch."""

    def __init__(self, path, start=0.0, end=0.0):
        import av
        import hashlib
        import json
        import os

        self.path = path
        self.start = max(0.0, float(start or 0.0))
        end = float(end or 0.0)
        with av.open(path) as c:
            vs = c.streams.video[0]
            dur = None
            if c.duration:
                dur = c.duration / av.time_base
            elif vs.duration and vs.time_base:
                dur = float(vs.duration * vs.time_base)
            src_w, src_h = vs.codec_context.width, vs.codec_context.height
            # a phone's video is stored lying down with a note of how far to turn it: read it as it is shown
            try:
                self.turn = _quarter_turns(next(c.decode(vs)))
            except Exception:
                self.turn = 0
            if self.turn % 2:
                src_w, src_h = src_h, src_w
        end_t = end if end and end > self.start else dur
        if end_t is None:
            raise ValueError(f"{os.path.basename(path)}: its length can't be read from the file; set an end on the box")
        n = math.floor((end_t - self.start) * FPS + 1e-6)
        if n < 5:
            raise ValueError(f"{os.path.basename(path)}: only {max(0, n)} frames between {self.start:g}s and {end_t:g}s")
        self.w, self.h = src_w - src_w % 2, src_h - src_h % 2
        self.shape = (n, self.h, self.w, 3)
        st = os.stat(path)
        self.file_id = hashlib.sha1(json.dumps(["video file", os.path.basename(path), st.st_size, st.st_mtime_ns,
                                                self.start, end, list(self.shape)]).encode()).hexdigest()

    def __len__(self):
        return self.shape[0]

    def __getitem__(self, key):
        n = self.shape[0]
        if isinstance(key, tuple):
            return self[key[0]][(slice(None),) + key[1:]]
        if isinstance(key, int):
            return self[key:key + 1][0] if key >= 0 else self[n + key]
        if isinstance(key, slice):
            a, b, step = key.indices(n)
            if step != 1:
                raise IndexError("a picked video is read in plain stretches")
            return self._read(a, b) if b > a else torch.zeros((0, self.h, self.w, 3))
        idx = [int(i) for i in key]
        runs, s = [], 0  # consecutive frame numbers are read as one stretch
        for k in range(1, len(idx) + 1):
            if k == len(idx) or idx[k] != idx[k - 1] + 1:
                runs.append(self[idx[s]:idx[k - 1] + 1])
                s = k
        return torch.cat(runs) if runs else torch.zeros((0, self.h, self.w, 3))

    def _read(self, a, b):
        """Frames a..b-1 of the 24 fps grid, by sample-and-hold, from a seek just before frame a."""
        import av

        turn = self.turn
        w, h = (self.h, self.w) if turn % 2 else (self.w, self.h)   # as stored, before it is turned

        def rgb(frame):
            try:
                f = frame.reformat(width=w, height=h, format="rgb24", interpolation="AREA")
            except TypeError:
                f = frame.reformat(width=w, height=h, format="rgb24")
            x = f.to_ndarray()
            return np.ascontiguousarray(np.rot90(x, k=turn, axes=(0, 1))) if turn else x

        t_a = self.start + a / FPS
        back = 0.0
        while True:
            seek_t = max(0.0, t_a - back)
            with av.open(self.path) as c:
                vs = c.streams.video[0]
                vs.thread_type = "AUTO"
                if seek_t > 0:
                    c.seek(int(seek_t * av.time_base), backward=True, any_frame=False)
                out, prev, prev_rgb, pending, gi, late = [], None, None, 0, a, False
                for frame in c.decode(vs):
                    ft = frame.time
                    if ft is None:
                        continue
                    if prev is None and seek_t > 0 and t_a < ft - 1e-6:
                        late = True  # the seek landed after frame a: start further back
                        break
                    while gi < b and self.start + gi / FPS < ft - 1e-6:
                        if prev is None:
                            pending += 1
                        else:
                            if prev_rgb is None:
                                prev_rgb = rgb(prev)
                            out.append(prev_rgb)
                        gi += 1
                    if gi >= b:
                        break
                    prev, prev_rgb = frame, None
                    if pending:
                        prev_rgb = rgb(prev)
                        out.extend([prev_rgb] * pending)
                        pending = 0
                if not late:
                    if gi < b and prev is not None:  # the file ends first: its last frame is held
                        last = prev_rgb if prev_rgb is not None else rgb(prev)
                        out.extend([last] * (b - gi))
                    break
            back = back * 2 + 1.0
        if len(out) != b - a:
            raise ValueError(f"{self.path}: frames {a}-{b - 1} couldn't be read")
        return torch.from_numpy(np.stack(out)).float().div_(255.0)


def _quarter_turns(frame):
    """How many quarter turns anticlockwise a decoded frame is shown at (its file's rotation note), as Comfy's own
    video reader counts them."""
    r = getattr(frame, "rotation", 0) or 0
    return int(round(r // 90)) % 4


def _load_audio(path, start, seconds):
    """seconds None: to the end of the file."""
    import av

    with av.open(path) as c:
        if not c.streams.audio:
            return None
        a = c.streams.audio[0]
        sr = a.codec_context.sample_rate or 44100
        res = av.AudioResampler(format="fltp", layout="stereo", rate=sr)
        if start > 0:
            c.seek(int(start * av.time_base), backward=True, any_frame=False)
        chunks, first_t = [], None
        stop_t = start + seconds + 1.0 if seconds is not None else float("inf")
        for fr in c.decode(a):
            if first_t is None and fr.time is not None:
                first_t = fr.time
            for rf in res.resample(fr):
                chunks.append(rf.to_ndarray())
            if fr.time is not None and fr.time > stop_t:
                break
        for rf in res.resample(None):
            chunks.append(rf.to_ndarray())
    if not chunks:
        return None
    arr = np.concatenate(chunks, axis=1).astype(np.float32)
    off = int(round((start - (first_t or 0.0)) * sr))
    if off > 0:
        arr = arr[:, off:]
    elif off < 0:
        arr = np.pad(arr, ((0, 0), (-off, 0)))
    n = int(round(seconds * sr)) if seconds is not None else arr.shape[1]
    arr = arr[:, :n]
    if arr.shape[1] < n:
        arr = np.pad(arr, ((0, 0), (0, n - arr.shape[1])))
    return {"waveform": torch.from_numpy(arr).unsqueeze(0), "sample_rate": sr}


# ---------------------------------------------------------------- rolling render

def video_latent_t(frames):
    return 2 if frames <= 5 else ((frames - 5) // 17) * 5 + 2


class FrameSink:
    """Assembles the output video. Normal mode: one float32 [F,H,W,3] buffer, returned as IMAGE.
    Stream mode (output too big for RAM): frames that can no longer change are encoded straight to
    an mp4 as soon as each chunk lands, only the still-open tail stays in memory, and the node
    returns a small proxy video (240p) so the graph still has something to show.
    In stream mode the tail is a list of uint8 frames: growing it appends frames and flushing drops
    them, so nothing ever copies the whole tail (the old fp16 tensor + torch.cat doubled it)."""

    PROXY_SHORT = 240

    def __init__(self, F, hw, stream_path=None, proxy=True):
        # proxy: keep the small copy that comes back from finish. It is every frame of the film at 240p, held to
        # the end and then turned to float in one piece, so it grows with the film (about 0.4 GB a minute, five
        # times that at the end). A caller that has the file and no use for the copy says False.
        self.F, (self.H, self.W) = F, hw
        self.path = stream_path
        self.keep_proxy = bool(proxy)
        self.p0 = 0
        if stream_path is None:
            self.buf = torch.zeros((F, self.H, self.W, 3), dtype=torch.float32)
        else:
            import subprocess
            import shutil
            self.frames = []
            self.proxy = []
            self.tmp = stream_path[:-4] + ".video.mp4"
            exe = shutil.which("ffmpeg")
            if exe is None:
                raise RuntimeError("streaming the output needs ffmpeg on PATH")
            self.exe = exe
            self.proc = subprocess.Popen(
                [exe, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{self.W}x{self.H}",
                 "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "16",
                 "-pix_fmt", "yuv420p", *COLOR_TAGS, self.tmp],
                stdin=subprocess.PIPE)

    @staticmethod
    def _u8(x):
        if x.dtype == torch.uint8:  # a held piece's frames: rounded already (see hold)
            return x
        return (x.float().clamp(0, 1) * 255).round().to(torch.uint8)

    def hold(self, imgs, head):
        """A decoded piece that has to wait while another is decoded (a bridge being colour-eased): in stream mode
        everything after its first `head` frames is rounded to 1-byte frames now, as place would round them
        later, so it waits in a quarter of the RAM and the file is the same. The first `head` frames (the ones
        a seam blends or compares) stay as decoded. Normal mode keeps the piece as it is."""
        if self.path is None or imgs.shape[0] <= head:
            return imgs
        tail = torch.empty((imgs.shape[0] - head,) + tuple(imgs.shape[1:]), dtype=torch.uint8)
        for i in range(head, imgs.shape[0], 16):
            tail[i - head:i - head + 16] = self._u8(imgs[i:i + 16])
        return _Held(imgs[:head].clone(), tail)

    def _ensure(self, end):
        if self.path is None:
            return
        end = min(end, self.F)
        while self.p0 + len(self.frames) < end:
            self.frames.append(torch.zeros((self.H, self.W, 3), dtype=torch.uint8))

    def get(self, a, b):
        if self.path is None:
            return self.buf[a:b].float()
        return torch.stack(self.frames[a - self.p0:b - self.p0]).float() / 255

    def place(self, k, s, seg, ov):
        n = min(seg.shape[0], self.F - s)
        b = 0 if k == 0 else min(ov, n)
        wts = torch.linspace(0, 1, b + 2)[1:-1].view(-1, 1, 1, 1)
        if self.path is None:
            if b:
                self.buf[s:s + b] = self.buf[s:s + b] * (1 - wts) + seg[:b].float() * wts
            self.buf[s + b:s + n] = seg[b:n]
            return
        self._ensure(s + n)
        o = s - self.p0
        if b:
            mixed = self.get(s, s + b) * (1 - wts) + seg[:b].float() * wts
            for i in range(b):
                self.frames[o + i] = self._u8(mixed[i])
        for i in range(b, n):
            self.frames[o + i] = self._u8(seg[i])

    def mix(self, s, seg, wts=None):
        """seg's frames from frame s on; with wts (one per frame, 0..1), each its share over the frame already there
        (a dissolve)."""
        n = min(seg.shape[0], self.F - s)
        if seg.dtype == torch.uint8:   # rounded already, with nothing to mix it with
            if self.path is not None and wts is None:
                self._ensure(s + n)
                self.frames[s - self.p0:s - self.p0 + n] = list(seg[:n])
                return
            seg = seg[:n].float() / 255
        seg = seg[:n].float()
        if wts is not None:
            w = wts[:n].view(-1, 1, 1, 1).float()
            seg = self.get(s, s + n) * (1 - w) + seg * w if self.path is not None else self.buf[s:s + n] * (1 - w) + seg * w
        if self.path is None:
            self.buf[s:s + n] = seg
            return
        self._ensure(s + n)
        o = s - self.p0
        for i in range(n):
            self.frames[o + i] = self._u8(seg[i])

    def flush(self, upto):
        """Stream mode: frames before `upto` are final; encode them and drop them from RAM."""
        if self.path is None or upto <= self.p0:
            return
        n = upto - self.p0
        s = self.PROXY_SHORT / min(self.H, self.W)
        ph, pw = max(2, round(self.H * s / 2) * 2), max(2, round(self.W * s / 2) * 2)
        for i in range(0, n, 16):
            blk = torch.stack(self.frames[i:min(i + 16, n)])
            self.proc.stdin.write(blk.numpy().tobytes())
            if self.keep_proxy:
                small = torch.nn.functional.interpolate(blk.movedim(-1, 1).float() / 255, size=(ph, pw), mode="area")
                self.proxy.append(self._u8(small.movedim(1, -1)))
        self.frames = self.frames[n:]
        self.p0 = upto

    def finish(self, audio, volume="off"):
        if self.path is None:
            return self.buf
        import subprocess
        import wave
        self.flush(self.F)
        self.proc.stdin.close()
        if self.proc.wait() != 0:
            raise RuntimeError("ffmpeg failed while writing " + self.tmp)
        if audio is not None:
            wav = self.path[:-4] + ".audio.wav"
            wf = audio["waveform"][0].float().clamp(-1, 1)
            with wave.open(wav, "wb") as w:
                w.setnchannels(wf.shape[0])
                w.setsampwidth(2)
                w.setframerate(int(audio["sample_rate"]))
                w.writeframes((wf.t() * 32767).round().to(torch.int16).numpy().tobytes())
            af = volume_filter(self.exe, wav, volume)
            r = subprocess.run([self.exe, "-v", "error", "-y", "-i", self.tmp, "-i", wav, "-c:v", "copy"]
                               + (["-af", af] if af else [])
                               + ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", self.path])   # no -shortest: it cut the film's last 1 to 3 frames
            if r.returncode == 0:
                import os
                os.remove(self.tmp)
                os.remove(wav)
            else:   # raised: the take's own file was never made, and a take reported as done would point at nothing
                raise RuntimeError(f"ffmpeg couldn't put the sound into the file, so the take has none. The picture alone is at {self.tmp} and the sound at {wav}")
        else:
            import os
            os.replace(self.tmp, self.path)
        print(f"[H3 Rolling] full-resolution video written to {self.path}")
        return torch.cat(self.proxy).float() / 255 if self.keep_proxy else torch.zeros((1, 2, 2, 3))


class _Held:
    """FrameSink.hold's piece: its first frames as decoded, the rest as 1-byte frames. Answers what placing a
    piece asks of it: its shape, its first n frames ([:n]) and one frame ([i])."""

    def __init__(self, head, tail):
        self.head, self.tail = head, tail
        self.shape = (head.shape[0] + tail.shape[0],) + tuple(head.shape[1:])

    def __getitem__(self, key):
        h = self.head.shape[0]
        if isinstance(key, int):
            return self.head[key] if key < h else self.tail[key - h]
        if isinstance(key, slice) and key.start in (None, 0) and key.step is None:
            n = self.shape[0] if key.stop is None else max(0, key.stop)
            return self.head[:n] if n <= h else _Held(self.head, self.tail[:n - h])
        raise IndexError("a held piece is read from its start")


# ---------------------------------------------------------------- the file's volume
#   off     the sound as it was made.
#   level   the volume is ridden, about a second at a time, toward one level (a quiet shot comes up, a loud one
#           comes down), then the whole file is set to VOLUME_LOUD with its peaks under VOLUME_PEAK.
#   match   one gain for the whole file to VOLUME_LOUD, peaks under VOLUME_PEAK; loud and quiet parts keep their distance.
# Only the saved file: no piece and no cache name changes. A file that is all but silent is left as it is.
VOLUMES = ("off", "level", "match")
VOLUME_LOUD, VOLUME_PEAK, VOLUME_FLOOR = -14.0, -1.0, -50.0  # LUFS, dB, LUFS (quieter than the floor: left alone)
VOLUME_RIDE = "dynaudnorm=f=250:g=5:m=8:r=0.08:t=0.003"  # 250 ms frames smoothed over 5, at most 18 dB up, near-silence not lifted


def read_volume(value):
    v = str("off" if value in (None, "", False) else value).strip().lower()
    if v not in VOLUMES:
        raise ValueError(f"volume = {value}: it is one of {', '.join(VOLUMES)}")
    return v


def volume_filter(exe, wav, how):
    """The ffmpeg audio filter that gives this sound file the asked volume, or None to leave it as it is."""
    import json
    import subprocess
    if how not in ("level", "match"):
        return None
    ride = VOLUME_RIDE + "," if how == "level" else ""
    r = subprocess.run([exe, "-hide_banner", "-nostats", "-i", wav, "-af", ride + "loudnorm=print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True, errors="replace")
    try:
        loud = float(json.loads(r.stderr[r.stderr.rindex("{"):r.stderr.rindex("}") + 1])["input_i"])
    except (ValueError, KeyError):
        print("[H3 Rolling] volume: the sound couldn't be measured; it is saved as it is")
        return None
    if not loud > VOLUME_FLOOR:  # -inf too
        print(f"[H3 Rolling] volume: the sound is all but silent ({loud:g} LUFS); it is saved as it is")
        return None
    print(f"[H3 Rolling] volume {how}: {loud:.1f} LUFS -> {VOLUME_LOUD:g} ({VOLUME_LOUD - loud:+.1f} dB)")
    return (f"{ride}volume={VOLUME_LOUD - loud:.2f}dB,"
            f"alimiter=limit={10 ** (VOLUME_PEAK / 20):.4f}:level=disabled:attack=5:release=50")


def ride_sound(waveform, sr):
    """volume = level's ride (VOLUME_RIDE) on a sound, as a tensor of the same shape, without the final gain. Used
    before a mixed song goes in, so the ride evens out the scene and never pulls the song down under a line.
    The sound unchanged if ffmpeg isn't there or fails."""
    import shutil
    import subprocess
    exe = shutil.which("ffmpeg")
    if exe is None:
        return waveform
    wf = waveform[0].float().clamp(-1, 1)
    ch, n = wf.shape
    r = subprocess.run([exe, "-v", "error", "-f", "f32le", "-ar", str(int(sr)), "-ac", str(ch), "-i", "-",
                        "-af", VOLUME_RIDE, "-f", "f32le", "-ar", str(int(sr)), "-ac", str(ch), "-"],
                       input=wf.t().contiguous().numpy().tobytes(), capture_output=True)
    if r.returncode != 0:
        print("[H3 Rolling] volume: the ride before the mix failed; the scene's sound is mixed as it was")
        return waveform
    out = torch.frombuffer(bytearray(r.stdout), dtype=torch.float32).reshape(-1, ch).t()
    out = out[:, :n] if out.shape[1] >= n else torch.nn.functional.pad(out, (0, n - out.shape[1]))
    return out.unsqueeze(0).to(waveform.dtype)


def _stream_path(lab, F, H, W):
    """Where to stream the output, or None to assemble it in RAM as usual."""
    import os
    import time
    want = lab.get("stream")
    need = F * H * W * 3 * 4
    if want is None:
        try:
            import psutil
            avail = psutil.virtual_memory().available
        except Exception:
            avail = 16 * 2**30
        want = need > min(12 * 2**30, 0.35 * avail)
    if not want:
        return None
    import folder_paths
    d = os.path.join(folder_paths.get_output_directory(), "h3_rolling")
    os.makedirs(d, exist_ok=True)
    print(f"[H3 Rolling] output would need {need / 2**30:.1f} GB of RAM as one image batch; streaming it to disk instead")
    return os.path.join(d, time.strftime("rolling_%Y%m%d_%H%M%S.mp4"))


class DiskFrames:
    """uint8 frames kept in a file and read a stretch at a time, so a drawing as long as the film takes disk, not
    memory. One channel is stored when the three are the same (an edge drawing). It answers what is asked of a
    frame tensor here: shape, dtype, and a stretch by slice or by a list of frame numbers (-> uint8 [n, H, W, 3])."""
    dtype = torch.uint8

    def __init__(self, path, n, h, w, channels):
        self.path = path
        self.mm = np.lib.format.open_memmap(path, mode="w+", dtype=np.uint8, shape=(n, h, w, channels))
        self.shape = torch.Size((n, h, w, 3))

    def put(self, a, frames):
        self.mm[a:a + frames.shape[0]] = frames[..., :self.mm.shape[3]].numpy()

    def __getitem__(self, idx):
        if torch.is_tensor(idx):
            idx = idx.cpu().numpy()
        x = torch.from_numpy(np.array(self.mm[idx]))
        return x.expand(*x.shape[:-1], 3) if x.shape[-1] == 1 else x

    @staticmethod
    def sweep(folder, keep):
        """Takes away every drawing in the folder that isn't one of `keep` (paths): what a Comfy that was stopped left."""
        import os
        try:
            for e in os.scandir(folder):
                if e.is_file() and e.name.endswith(".npy") and e.path not in keep:
                    try:
                        os.remove(e.path)
                    except OSError:
                        pass
        except OSError:
            pass

    def close(self):
        """Lets go of the file and takes it away (a file still read by a take stays until the folder is next swept)."""
        import os
        mm, self.mm = self.mm, None
        try:
            mm._mmap.close()
        except Exception:
            pass
        try:
            os.remove(self.path)
        except OSError:
            pass


def _grown(mask, px):
    """Masks [n, H, W] widened by px pixels on the graphics card, exactly as Comfy's Grow Mask does it with tapered
    corners (one pixel to each side, px times): that node works on the CPU, a frame at a time."""
    import comfy.model_management as mm
    pool, step = torch.nn.functional.max_pool2d, max(1, 16_000_000 // (mask.shape[1] * mask.shape[2]))

    def run(dev):
        out = torch.empty_like(mask)
        for i in range(0, mask.shape[0], step):
            x = mask[i:i + step].to(dev)[:, None]
            for _ in range(px):
                x = torch.maximum(pool(x, (1, 3), 1, (0, 1)), pool(x, (3, 1), 1, (1, 0)))
            out[i:i + step] = x[:, 0].cpu()
        return out
    dev = mm.get_torch_device()
    try:
        mm.free_memory(0.35 * 2**30, dev)
        return run(dev)
    except mm.OOM_EXCEPTION:   # no room on the card: the same sums on the CPU
        mm.soft_empty_cache()
        return run(torch.device("cpu"))


def _build_control(frames, lock):
    """Structure lock: SAM3 tracks the person being replaced, the rest of the frame becomes a Canny
    edge map, and the person's (grown) silhouette is blacked out of it. Fed to the H3 Fun ControlNet,
    it pins the background, framing and camera to the source while the person is drawn freely.
    -> (the drawing, DiskFrames; the tracking's check list). Made a tracking window at a time and written to disk as
    it goes, so what it takes in memory is one window, however long the video is (made whole, a minute of 1080p
    held about 100 GB for a moment)."""
    import os
    import time
    from comfy_extras.nodes_canny import Canny

    def first(out):
        return (getattr(out, "args", None) or out.result)[0]

    win = int(lock.get("window", 120))
    grow = int(lock.get("grow", 40))
    lo, hi = lock.get("canny", [0.2, 0.5])
    hole = float(lock.get("hole", 0.0))  # share of the source's own edges left inside the silhouette (0 = blank)
    N, H, W = int(frames.shape[0]), int(frames.shape[1]), int(frames.shape[2])
    d = royale_config.cache_dir("lock")
    store = view = None
    stats, covered, lost = _MaskStats(), 0.0, 0
    try:
        step = max(1, 16_000_000 // (H * W))   # frames drawn at a time: about 0.2 GB a copy, at any size
        for a, mask in _track_windows(frames, lock):
            lost += int((mask.flatten(1).amax(1) == 0).sum())
            n0 = len(stats.cov)
            stats.add(mask)
            flagged = {i - n0 for i in range(n0, len(stats.cov)) if stats.reason(i, win)}
            grown = _grown(mask, grow).clamp(0, 1)
            covered += float(grown.double().sum())
            del mask
            for i in range(0, grown.shape[0], step):
                m = grown[i:i + step]
                clip = frames[a + i:a + i + m.shape[0]]   # no further than this window: the next one draws the rest
                edges = first(Canny.execute(image=clip, low_threshold=lo, high_threshold=hi)).cpu()
                ctrl = edges * (1.0 - m * (1.0 - hole)).unsqueeze(-1)
                u8 = (ctrl[..., :3].clamp(0, 1) * 255).round().to(torch.uint8)
                if store is None:
                    one = bool((u8[..., 0] == u8[..., 1]).all() and (u8[..., 0] == u8[..., 2]).all())
                    store = DiskFrames(os.path.join(d, f"{time.time_ns():x}.npy"), N, H, W, 1 if one else 3)
                    view = _LockPreview(H, W, lock.get("preview_dir"))
                store.put(a + i, u8)
                view.add(clip, m, ctrl, {j - i for j in flagged if i <= j < i + step})
                del clip, edges, ctrl, u8
            del grown
    except BaseException:
        if store is not None:
            store.close()
        if view is not None:
            view.finish("", keep=False)
        raise
    if lost:
        print(f"[H3 Rolling] tracking '{lock.get('track', 'person')}': nobody found in {lost} of {N} frames")
    checks, _ = stats.finish(win)
    store.mm.flush()
    print(f"[H3 Rolling] structure lock: tracked '{lock.get('track', 'person')}', person mask covers "
          f"{covered / max(1, N * H * W) * 100:.1f}% of the frame on average (grown {grow} px)")
    lock["preview_file"] = view.finish(checks)
    return store, checks


def edges_of(frames, canny=(0.2, 0.5)):
    """A Canny edge drawing of every frame (Comfy's own node), as a control video: uint8 [N, H, W, 3]."""
    from comfy_extras.nodes_canny import Canny
    out = []
    for i in range(0, frames.shape[0], 64):
        r = Canny.execute(image=frames[i:i + 64, ..., :3].float(), low_threshold=canny[0], high_threshold=canny[1])
        out.append(((getattr(r, "args", None) or r.result)[0].cpu()[..., :3].clamp(0, 1) * 255).round().to(torch.uint8))
    return torch.cat(out)


def _track_people(frames, lock):
    """SAM3 follows what lock["track"] names through the frames -> (masks [N, H, W] in 0..1, not grown; the check
    list; the frames flagged in it). All of it in memory at once: for a stretch as long as one piece."""
    mask = torch.cat([m for _, m in _track_windows(frames, lock)])
    checks, flagged = _mask_checks(mask, int(lock.get("window", 120)))
    lost = int((mask.flatten(1).amax(1) == 0).sum())
    if lost:
        print(f"[H3 Rolling] tracking '{lock.get('track', 'person')}': nobody found in {lost} of {mask.shape[0]} frames")
    return mask, checks, flagged


def _track_windows(frames, lock):
    """SAM3 follows what lock["track"] names through the frames, a window at a time: yields (the window's first
    frame, its masks [n, H, W] in 0..1, not grown). Windows are cached on disk (the mask cache)."""
    import nodes
    from comfy_extras.nodes_sam3 import SAM3_TrackToMask, SAM3_VideoTrack

    def first(out):
        return (getattr(out, "args", None) or out.result)[0]

    sam_ckpt = lock.get("sam_ckpt", "sam3.1_multiplex_fp16.safetensors")
    track_text = lock.get("track", "person")
    threshold = float(lock.get("threshold", 0.4))
    max_objects = int(lock.get("max_objects", 2))
    sam = []  # loaded on the first window that isn't cached

    # SAM3 loses people over long runs and doesn't pick them back up, so track in short windows that
    # each start with a fresh detection; a lost track then only stays lost until the next window.
    # Handoff: each window after the first starts one frame early, on the last frame of the window
    # before, with that frame's per-person masks as SAM3's initial masks, so it keeps following the
    # same people instead of choosing again from everything the text matches (crowds).
    # A track that dies (a cut, someone walking out) keeps its slot, so SAM3 can't pick anyone up
    # again inside that window: when a window ends with half a second or more of nobody, that stretch
    # is tracked again fresh from the frame the person was lost, and fills in wherever it finds someone.
    # Windows are cached by their pixels + settings + the incoming handoff.
    win = int(lock.get("window", 120))
    carry_on = bool(lock.get("carry", True))
    settings = f"{sam_ckpt}|{track_text}|{threshold}|{max_objects}|refill"
    refill_min = int(lock.get("refill_frames", 12))

    def track(clip, init=None):
        if not sam:
            sam_model, sam_clip = nodes.CheckpointLoaderSimple().load_checkpoint(sam_ckpt)[:2]
            sam.extend([sam_model, nodes.CLIPTextEncode().encode(sam_clip, track_text)[0]])
        t = first(SAM3_VideoTrack.execute(images=clip, model=sam[0], conditioning=sam[1], initial_mask=init,
                                          detection_threshold=threshold, max_objects=max_objects,
                                          detect_interval=1))
        m = first(SAM3_TrackToMask.execute(track_data=t, object_indices="")).cpu().float()
        if m.shape[0] != clip.shape[0]:
            raise RuntimeError(f"SAM3 returned {m.shape[0]} masks for {clip.shape[0]} frames")
        return m, _last_people(t)

    n_win, hits, carried, refilled = 0, 0, 0, 0
    carry = None
    for a in range(0, frames.shape[0], win):
        clip = frames[a:a + win]
        handoff = carry_on and a > 0 and carry is not None and carry.shape[0] > 0
        if handoff:
            import hashlib
            ckey = hashlib.sha1(carry.numpy().tobytes()).hexdigest()[:16]
            key = _mask_key(frames[a - 1:a + win], f"{settings}|carry {ckey}")
        else:
            key = _mask_key(clip, settings)
        keep = royale_config.size("mask_cache_gb") > 0
        m = _mask_cache_get(key, clip.shape[:3]) if keep else None
        nxt = _carry_cache_get(key) if m is not None else None
        if m is not None and (nxt is not None or not carry_on):
            hits += 1
        else:
            if handoff:
                m, nxt = track(frames[a - 1:a + win], carry)
                m = m[1:]
                carried += 1
            else:
                m, nxt = track(clip)
            empty = m.flatten(1).amax(1) <= 0.5
            e = m.shape[0]
            while e > 0 and bool(empty[e - 1]):
                e -= 1
            if m.shape[0] - e >= refill_min and e > 0:
                fm, fnxt = track(clip[e:])
                m[e:] = torch.where(empty[e:].view(-1, 1, 1), fm, m[e:])
                nxt = fnxt
                refilled += 1
            if keep:
                _mask_cache_put(key, m)
                _carry_cache_put(key, nxt)
        carry = nxt
        n_win += 1
        yield a, m
    print(f"[H3 Rolling] tracking '{track_text}': {hits} of {n_win} windows reused from cache, {n_win - hits} tracked"
          + ((f" ({carried} handed off from the window before" if carried else " (")
             + (f", {refilled} re-tracked after losing the person)" if refilled else ")")
             if carried or refilled else ""))


def _mask_cache_dir():
    return royale_config.cache_dir("masks")


def _mask_key(clip, settings):
    import hashlib
    h = hashlib.sha1(settings.encode())
    h.update(str(tuple(clip.shape)).encode())
    h.update((clip[..., :3].clamp(0, 1) * 255).round().to(torch.uint8).cpu().numpy().tobytes())
    return h.hexdigest()


def _mask_cache_get(key, shape):
    import os
    p = os.path.join(_mask_cache_dir(), key + ".npz")
    try:
        a = np.load(p)["m"]
    except Exception:   # a file cut short reads as a bad zip, which is none of OSError, KeyError, ValueError
        return None
    if tuple(a.shape) != tuple(shape):
        return None
    os.utime(p)  # newest-used survives pruning
    return torch.from_numpy(a.astype(np.float32) / 255.0)


def _mask_cache_put(key, m, budget=None):
    """Masks compress to almost nothing (mostly flat 0/1). Oldest-used files go past `budget` bytes."""
    import os
    d = _mask_cache_dir()
    a = (m.clamp(0, 1) * 255).round().to(torch.uint8).numpy()
    tmp = os.path.join(d, key + ".tmp.npz")
    np.savez_compressed(tmp, m=a)
    os.replace(tmp, os.path.join(d, key + ".npz"))
    budget = float(royale_config.load()["mask_cache_gb"]) * 2**30 if budget is None else budget
    files = sorted((os.path.join(d, f) for f in os.listdir(d) if f.endswith(".npz")), key=os.path.getmtime)
    total = sum(os.path.getsize(f) for f in files)
    while files and total > budget:
        f = files.pop(0)
        total -= os.path.getsize(f)
        os.remove(f)


def _last_people(track_data):
    """Per-person masks on the last frame of a SAM3 track, [K, h, w] uint8 (people present only)."""
    from comfy.ldm.sam3.tracker import unpack_masks
    packed = track_data.get("packed_masks")
    if packed is None:
        return torch.zeros((0, 1, 1), dtype=torch.uint8)
    last = unpack_masks(packed[-1]).cpu()
    keep = last.flatten(1).any(1)
    return last[keep].to(torch.uint8)


def _carry_cache_get(key):
    import os
    try:
        return torch.from_numpy(np.load(os.path.join(_mask_cache_dir(), key + ".carry.npz"))["c"])
    except Exception:   # a file cut short reads as a bad zip, which is none of OSError, KeyError, ValueError
        return None


def _carry_cache_put(key, c):
    import os
    d = _mask_cache_dir()
    tmp = os.path.join(d, key + ".carry.tmp.npz")
    np.savez_compressed(tmp, c=c.numpy())
    os.replace(tmp, os.path.join(d, key + ".carry.npz"))


def _mask_checks(mask, win):
    """Spots in the tracked mask worth a look (see _MaskStats). Returns (text, flagged frame list)."""
    stats = _MaskStats()
    stats.add(mask)
    return stats.finish(win)


class _MaskStats:
    """Spots in the tracked mask worth a look: nobody found, the size or position jumping between two
    frames (a cut, an occlusion, or SAM3 grabbing someone else), and window starts where the fresh
    detection doesn't line up with the end of the previous window. Fed the mask a stretch at a time (add), it
    keeps a few numbers per frame and not the mask; a frame's verdict (reason) needs only it and the one before."""

    def __init__(self):
        self.cov, self.cx, self.cy, self.inter, self.union, self.last = [], [], [], [], [], None

    def add(self, mask):
        h, w = mask.shape[1], mask.shape[2]
        ys = torch.arange(h).view(1, h, 1).float()
        xs = torch.arange(w).view(1, 1, w).float()
        for a in range(0, mask.shape[0], 32):
            b = mask[a:a + 32] > 0.5
            area = b.flatten(1).sum(1).clamp_min(1).float()
            self.cov += b.flatten(1).float().mean(1).tolist()
            self.cx += ((b * xs).flatten(1).sum(1) / area / w).tolist()
            self.cy += ((b * ys).flatten(1).sum(1) / area / h).tolist()
            before = torch.cat([(self.last if self.last is not None else b[0])[None], b[:-1]])   # each frame's frame before
            self.inter += (before & b).flatten(1).sum(1).tolist()
            self.union += (before | b).flatten(1).sum(1).tolist()
            self.last = b[-1].clone()

    def iou(self, i):
        return float(self.inter[i]) / max(1.0, float(self.union[i]))

    def reason(self, i, win):
        cov, cx, cy = self.cov, self.cx, self.cy
        if cov[i] == 0:
            return "nobody found"
        if i == 0 or cov[i - 1] == 0:
            return None
        a0, a1 = cov[i - 1], cov[i]
        if i % win == 0 and self.iou(i) < 0.5:
            return "tracking restart doesn't match the previous window"
        if max(a0, a1) / min(a0, a1) > 1.8 and max(a0, a1) > 0.005:
            return "mask size jumps"
        if max(abs(cx[i] - cx[i - 1]), abs(cy[i] - cy[i - 1])) > 0.12:
            return "mask jumps across the frame"
        return None

    def finish(self, win):
        """-> (the check list as text, the flagged frames)."""
        return _mask_report(self, win)


def _mask_report(stats, win):
    n, cov = len(stats.cov), stats.cov
    reason = {i: why for i in range(n) for why in [stats.reason(i, win)] if why}
    # how well each window restart lines up with the frame before it (1.0 = same silhouette)
    seam_iou = []
    for i in range(win, n, win):
        if cov[i - 1] > 0 and cov[i] > 0:
            seam_iou.append((stats.iou(i), i))
    if seam_iou:
        vals = sorted(v for v, _ in seam_iou)
        worst = min(seam_iou)
        print(f"[H3 Rolling] structure lock: {len(seam_iou)} window seams, overlap median {vals[len(vals) // 2]:.3f}, "
              f"worst {worst[0]:.3f} at {int(worst[1] / FPS // 60)}:{worst[1] / FPS % 60:05.2f}; "
              f"all: {' '.join(f'{v:.2f}' for v, _ in seam_iou)}")
    flagged = sorted(reason)
    spans = []
    for i in flagged:
        if spans and i - spans[-1][1] <= 12 and reason[spans[-1][0]] == reason[i]:
            spans[-1][1] = i
        else:
            spans.append([i, i])

    def ts(f):
        return f"{int(f / FPS // 60)}:{f / FPS % 60:05.2f}"

    if not spans:
        text = "structure lock check: nothing suspicious in the tracking"
    else:
        lines = [f"  {ts(s)}" + (f"-{ts(e)}" if e > s else "") + f"  {reason[s]}" for s, e in spans[:25]]
        if len(spans) > 25:
            lines.append(f"  ... and {len(spans) - 25} more")
        text = (f"structure lock check: {len(spans)} spot(s) worth a look (times from the start of the selection; "
                f"flagged frames have a yellow border in the preview):\n" + "\n".join(lines))
    print(f"[H3 Rolling] {text}")
    return text, flagged


class _LockPreview:
    """Side-by-side check video: source with the tracked person tinted red | the edge drawing H3 gets.
    Frames flagged by the checks get a yellow border on the left half. Written a stretch at a time (add)."""

    def __init__(self, h, w, folder=None):
        import os
        import shutil
        import subprocess
        import time
        import folder_paths
        self.proc = self.path = None
        self.h = h
        exe = shutil.which("ffmpeg")
        if exe is None:
            print("[H3 Rolling] no ffmpeg on PATH; skipping the structure-lock preview")
            return
        d = folder or os.path.join(folder_paths.get_output_directory(), "h3_rolling")
        os.makedirs(d, exist_ok=True)
        self.path = os.path.join(d, time.strftime("lock_preview_%Y%m%d_%H%M%S.mp4"))
        self.proc = subprocess.Popen([exe, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w * 2}x{h}",
                                      "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
                                      "-pix_fmt", "yuv420p", *COLOR_TAGS, self.path], stdin=subprocess.PIPE)

    def add(self, frames, mask, ctrl, flagged=()):
        """frames, their (grown) mask and their drawing; flagged: which of these frames, counted from 0."""
        if self.proc is None:
            return
        red = torch.tensor([1.0, 0.15, 0.15]).view(1, 1, 1, 3)
        yellow = torch.tensor([1.0, 0.85, 0.0])
        bw = max(4, self.h // 60)
        for i in range(0, frames.shape[0], 32):
            f = frames[i:i + 32, ..., :3].float().cpu()
            mk = mask[i:i + 32].unsqueeze(-1)
            tint = f * (1 - 0.45 * mk) + red * 0.45 * mk
            for j in range(tint.shape[0]):
                if i + j in flagged:
                    t = tint[j]
                    t[:bw], t[-bw:], t[:, :bw], t[:, -bw:] = yellow, yellow, yellow, yellow
            both = torch.cat([tint, ctrl[i:i + 32].float()], dim=2)
            self.proc.stdin.write((both.clamp(0, 1) * 255).round().to(torch.uint8).numpy().tobytes())

    def finish(self, checks="", keep=True):
        """-> the file, or None when there was no ffmpeg to write it."""
        import os
        if self.proc is None:
            return None
        self.proc.stdin.close()
        self.proc.wait()
        if not keep:
            try:
                os.remove(self.path)
            except OSError:
                pass
            return None
        if checks:
            with open(self.path[:-4] + ".txt", "w", encoding="utf-8") as fh:
                fh.write(checks + "\n")
        print(f"[H3 Rolling] structure-lock preview written to {self.path}")
        return self.path


_T = [0.0]


def _mark(label):
    """Phase timing + VRAM snapshot, for benchmarking (shows up in Comfy's log)."""
    import time
    now = time.perf_counter()
    dt = now - _T[0] if _T[0] else 0.0
    _T[0] = now
    try:
        free, total = torch.cuda.mem_get_info()
        alloc = torch.cuda.memory_allocated() / 2**30
        print(f"[H3 Rolling][t] {label}: {dt:.2f}s | torch alloc {alloc:.1f}G, card free {free / 2**30:.1f}G")
    except Exception:
        print(f"[H3 Rolling][t] {label}: {dt:.2f}s")

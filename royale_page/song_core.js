// A song for the storyboard page's music video mode: nothing here touches the page. Copied from the older music
// video page's mv_core.js (which keeps its own), with the shot filler rewritten for the storyboard page's blocks.
//
//   SONG.analyze(arrayBuffer)            -> {dur, buffer, peaks, vocal, beatEnv}: the song read in the browser, 100 frames a second
//   SONG.beats(an)                       -> beat times in seconds
//   SONG.findLyrics(artist, title, dur)  -> {versions, pick}: lrclib.net's timed versions, the one whose length is nearest the file's
//   SONG.parseLRC(text)                  -> [{t, text}]
//   SONG.toLRC(lines)                    -> the same lines as .lrc text
//   SONG.autoOffset(lines, an)           -> {offset, sure}: how far the lyrics have to move to land on the singing in this file
//   SONG.fill(o)                         -> [{shot, bridge}]: shots (and the bridge after each, or 0 for a cut) over a stretch
(function () {
  const FPS = 24, HOP = 100, MIN_LEN = 22, MAX_LEN = 362;   // the engine's numbers (royale_fields.py, storyboard.py)
  const LANGS = ["English", "Spanish", "French", "German", "Italian", "Portuguese", "Japanese", "Korean", "Chinese", "Russian", "Dutch", "Swedish", "Polish"];

  // ---------------------------------------------------------------- the song, read in the browser
  async function analyze(buf) {
    const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf);
    const sr = audio.sampleRate, n = audio.length, hop = Math.round(sr / HOP), frames = Math.floor(n / hop);
    const mono = new Float32Array(n);
    for (let c = 0; c < audio.numberOfChannels; c++) { const d = audio.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / audio.numberOfChannels; }
    // the singing's band: a voice sits roughly between 250 Hz and 3 kHz, the kick and the cymbals mostly don't
    const off = new OfflineAudioContext(1, n, sr), src = off.createBufferSource(), hp = off.createBiquadFilter(), lp = off.createBiquadFilter();
    const mb = off.createBuffer(1, n, sr); mb.copyToChannel(mono, 0); src.buffer = mb;
    hp.type = "highpass"; hp.frequency.value = 250; lp.type = "lowpass"; lp.frequency.value = 3000;
    src.connect(hp).connect(lp).connect(off.destination); src.start();
    const band = (await off.startRendering()).getChannelData(0);
    const peaks = new Float32Array(frames), eAll = new Float32Array(frames), eVox = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      let pk = 0, sa = 0, sv = 0;
      for (let i = f * hop, e = i + hop; i < e; i++) { const a = mono[i], v = band[i]; if (Math.abs(a) > pk) pk = Math.abs(a); sa += a * a; sv += v * v; }
      peaks[f] = pk; eAll[f] = Math.log(1e-6 + sa / hop); eVox[f] = Math.log(1e-6 + sv / hop);
    }
    const rise = (e) => { const o = new Float32Array(frames); for (let f = 2; f < frames; f++) o[f] = Math.max(0, e[f] - Math.min(e[f - 1], e[f - 2])); return o; };
    return { dur: audio.duration, buffer: audio, peaks, vocal: smooth(rise(eVox), 2), beatEnv: rise(eAll) };
  }
  function smooth(a, r) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0, k = 0; for (let j = i - r; j <= i + r; j++) if (j >= 0 && j < a.length) { s += a[j]; k++; } o[i] = s / k; } return o; }

  // tempo from the onsets' self-similarity (60-200 bpm, leaning to 120), then the phase that lands on the most onsets
  function beats(an) {
    const o = an.beatEnv, N = o.length; if (N < 400) return [];
    let best = 0, lag = 50;
    for (let L = 30; L <= 100; L++) {
      let s = 0; for (let i = L; i < N; i++) s += o[i] * o[i - L];
      s *= Math.exp(-0.5 * Math.pow(Math.log2((60 * HOP / L) / 120) / 0.9, 2));
      if (s > best) { best = s; lag = L; }
    }
    let ph = 0, pb = -1;
    for (let p = 0; p < lag; p++) { let s = 0; for (let i = p; i < N; i += lag) s += o[i]; if (s > pb) { pb = s; ph = p; } }
    const out = []; for (let i = ph; i < N; i += lag) out.push(i / HOP);
    return out;
  }

  // ---------------------------------------------------------------- lyrics
  async function findLyrics(artist, title, dur) {
    const q = new URLSearchParams(); if (artist) q.set("artist_name", artist); q.set("track_name", title);
    const r = await fetch("https://lrclib.net/api/search?" + q);
    if (!r.ok) throw new Error(`lrclib.net answered ${r.status}`);
    const seen = new Set(), versions = [];
    for (const v of (await r.json()).filter((x) => x.syncedLyrics)) {   // one file is often listed many times, the same timing under several albums
      if (seen.has(v.syncedLyrics)) continue;
      seen.add(v.syncedLyrics); versions.push(v);
    }
    let pick = null;
    for (const v of versions) if (!pick || Math.abs(v.duration - dur) < Math.abs(pick.duration - dur)) pick = v;
    return { versions, pick };
  }
  function parseLRC(text) {
    const out = [];
    for (const raw of String(text || "").split(/\r?\n/)) {
      const tags = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
      if (!tags.length) continue;
      const words = raw.replace(/\[[^\]]*\]/g, "").replace(/<\d+:\d+(?:\.\d+)?>/g, "").trim();
      for (const m of tags) out.push({ t: +m[1] * 60 + +String(m[2]).replace(":", "."), text: words });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  const toLRC = (lines) => (lines || []).map((l) => { const m = Math.floor(l.t / 60), s = l.t - 60 * m; return `[${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}]${l.text || ""}`; }).join("\n");
  // Move the lyrics until their line starts sit on the singing: the offset where the most lines begin on a rise in the
  // voice band wins. "sure" is false when no offset stands out, and then the page says to check by ear.
  function autoOffset(lines, an) {
    const sung = lines.filter((l) => l.text).slice(0, 60), v = an.vocal, N = v.length;
    if (sung.length < 3) return { offset: 0, sure: false };
    const scores = [];
    for (let o = -300; o <= 300; o++) {
      let s = 0;
      for (const l of sung) {
        const c = Math.round(l.t * HOP) + o; let m = 0;
        for (let i = c - 5; i <= c + 8; i++) if (i >= 0 && i < N && v[i] > m) m = v[i];
        s += m;
      }
      scores.push(s);
    }
    let bi = 0; scores.forEach((s, i) => { if (s > scores[bi]) bi = i; });
    const sorted = [...scores].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
    return { offset: (bi - 300) / HOP, sure: scores[bi] > med * 1.35 };
  }

  // ---------------------------------------------------------------- shots over a stretch
  // Shot, bridge, shot, bridge ... (or shot, shot, shot with cuts) over o.frames frames, built straight from the
  // lengths H3 makes (17k+5 frames). o.lines: where sung lines start, in frames from the stretch's start. Each step
  // tries every shot length and bridge length allowed and keeps the pair whose next shot starts best: just ahead of a
  // sung line (about half a second before it), never on one or in its first 0.75 s (what the page flags), else
  // nearest the middle lengths. A bridge overlaps each of its shots by 5 frames, so on screen it adds its length
  // less 10. o.exact: the stretch has shots after it, so the last pieces are picked to end on its last frame, or as
  // near as H3's lengths allow.
  // o: {frames, lines, smin, smax, bmin, bmax (seconds), bridges: true | false, exact}
  // -> {pieces: [{shot, bridge}] (frames; bridge: the bridge after it as rendered, 0 = a cut or the end), used: frames covered}
  function fill(o) {
    const H = 5, end = Math.floor(o.frames), lines = o.lines || [];
    const grid = (lo, hi) => { const g = []; for (let f = MIN_LEN; f <= MAX_LEN; f += 17) if (f >= lo * FPS - 0.5 && f <= hi * FPS + 0.5) g.push(f);
      return g.length ? g : [Math.min(MAX_LEN, Math.max(MIN_LEN, 17 * Math.max(1, Math.round((((lo + hi) / 2) * FPS - 5) / 17)) + 5))]; };
    const S = grid(o.smin, o.smax), B = o.bridges ? grid(o.bmin, o.bmax) : [0];
    const own = (lb) => (lb ? lb - 2 * H : 0);   // what a bridge adds on screen
    const midS = (o.smin + o.smax) / 2 * FPS, midB = o.bridges ? (o.bmin + o.bmax) / 2 * FPS : 0;
    const onLine = (f) => lines.some((L) => L - f >= -0.75 * FPS && L - f < 0.05 * FPS);
    const score = (f, ls, lb, bf) => {   // lower is better; f: the next shot's start, bf: the bridge's start
      let best = Infinity;
      for (const L of lines) { const d = (L - f) / FPS; if (d >= 0.25 && d <= 1.2) best = Math.min(best, Math.abs(d - 0.5)); }
      return (onLine(f) ? 10 : 0) + (lb && onLine(bf) ? 10 : 0) + (best < Infinity ? best : 2) + 0.03 * (Math.abs(ls - midS) + Math.abs(lb - midB)) / FPS;
    };
    const out = []; let f = 0;
    for (let guard = 0; guard < 2000; guard++) {
      const room = end - f, last = S.filter((ls) => ls <= room).pop();
      if (room < S[0] + own(B[0]) + S[0]) {   // no room for another shot after this one: this one is the last
        if (last) { out.push({ shot: last, bridge: 0 }); f += last; }
        break;
      }
      let pick = null;
      for (const ls of S) for (const lb of B) {
        const nf = f + ls + own(lb); if (end - nf < S[0]) continue;
        const sc = score(nf, ls, lb, f + ls); if (!pick || sc < pick[0]) pick = [sc, ls, lb, nf];
      }
      if (!pick) { if (last) { out.push({ shot: last, bridge: 0 }); f += last; } break; }
      out.push({ shot: pick[1], bridge: pick[2] }); f = pick[3];
    }
    if (o.exact && out.length && f !== end) {   // the last three shots again, any length H3 makes, to end where the stretch ends
      const k = Math.max(0, out.length - 3), head = out.slice(0, k), tail = out.slice(k);
      const f0 = head.reduce((a, p) => a + p.shot + own(p.bridge), 0), all = []; for (let g = MIN_LEN; g <= MAX_LEN; g += 17) all.push(g);
      const Bs = o.bridges ? [...new Set([...B, ...all.filter((g) => g <= Math.max(...B) + 34)])] : [0];
      let best = null;
      const walk = (i, at, acc) => {
        if (i === tail.length) { const miss = Math.abs(end - at), far = acc.reduce((a, p, j) => a + Math.abs(p.shot - tail[j].shot) + Math.abs(p.bridge - tail[j].bridge), 0);
          if (!best || miss < best[0] || (miss === best[0] && far < best[1])) best = [miss, far, acc.slice(), at]; return; }
        const lastOne = i === tail.length - 1;
        for (const ls of all) { if (at + ls > end + 8) break;
          for (const lb of lastOne ? [0] : Bs) { acc.push({ shot: ls, bridge: lb }); walk(i + 1, at + ls + own(lb), acc); acc.pop(); } }
      };
      walk(0, f0, []);
      if (best) { out.length = 0; out.push(...head, ...best[2]); f = best[3]; }
    }
    return { pieces: out, used: f };
  }

  window.SONG = { FPS, LANGS, analyze, beats, findLyrics, parseLRC, toLRC, autoOffset, fill };
})();

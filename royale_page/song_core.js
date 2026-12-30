// A song for the storyboard page's music video mode: nothing here touches the page. Copied from the older music
// video page's mv_core.js (which keeps its own); the shot filler is this page's own.
//
//   SONG.analyze(arrayBuffer)            -> {dur, buffer, peaks, vocal, beatEnv}: the song read in the browser, 100 frames a second
//   SONG.beats(an)                       -> beat times in seconds
//   SONG.findLyrics(artist, title, dur)  -> {versions, pick}: lrclib.net's timed versions, the one whose length is nearest the file's
//   SONG.parseLRC(text)                  -> [{t, text}]
//   SONG.toLRC(lines)                    -> the same lines as .lrc text
//   SONG.autoOffset(lines, an)           -> {offset, sure}: how far the lyrics have to move to land on the singing in this file
//   SONG.fill(o)                         -> {pieces: [{shot, bridge}], used, late}: clips over a stretch, as long as they can be, each cut just ahead of a sung line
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
  // Clips over o.frames frames, each as long as it can be, every cut just ahead of a sung line. A clip is a shot or
  // a bridge, handled alike: shot, bridge, shot ... ending on a shot (or shot, shot, shot with cuts), in the lengths
  // H3 makes (17k+5 frames; a bridge shares 5 frames with each of its shots, so on screen it adds its length less 10).
  // Only where a line starts is known, so a cut is good where the next line starts 0.25 to 1.2 s after it (0.5 s is
  // the aim): then no line straddles a cut and each clip holds whole lines. H3's lengths are 0.7 s apart and that
  // window is about 1 s wide, so a cut can be put ahead of any line within reach. Where nothing is sung a cut is free,
  // better on a beat. A cut on a line or inside one is the last resort (a line longer than the longest clip).
  // The whole stretch is solved at once (the fewest clips whose cuts are all good), so going long early never forces
  // a cut through a line later.
  // o: {frames, lines: where sung lines start (frames from the stretch's start), beats: the same for beats, max: the
  //     longest clip in seconds, bridges: true | false, exact: the stretch has shots after it, so it ends on its last
  //     frame or as near as H3's lengths allow, ends: where each line ends, for talk, where that is known: a cut then
  //     goes in the pause between two lines however short it is, and the last clip runs past the recording's end where
  //     stopping short would lose words ([] with no lines: nobody knows where the words are), after: the stretch starts
  //     with the bridge out of a shot that is there already}
  // Clips joined by cuts add up to 17k + 5 for each of them, so which frame they can end on is set by how many there
  // are: the last few frames are never worth another clip, or the count comes from that and not from the longest clip.
  // -> {pieces: [{shot, bridge}] (frames; bridge: the bridge after it as rendered, 0 = a cut or the end), used: frames covered, lead: that first bridge on screen,
  //     late: the frames where a clip starts on a line or inside one}
  function fill(o) {
    const end = Math.floor(o.frames), H = 5, lines = [...(o.lines || [])].sort((a, b) => a - b), beats = o.beats || [];
    if (end < MIN_LEN) return { pieces: [], used: 0, late: [] };
    const maxF = Math.min(MAX_LEN, Math.max(MIN_LEN, Math.round((o.max || 15) * FPS)));
    const shots = [], owns = [];   // what a shot, and a bridge, can add on screen
    for (let g = MIN_LEN; g <= MAX_LEN; g += 17) { if (g <= maxF || !shots.length) shots.push(g); if (g - 2 * H <= maxF || !owns.length) owns.push(g - 2 * H); }
    // how long a line is taken to last, where o.ends doesn't say (in the lines' own order, which is then by time): to the next line, or one and a half times the usual gap (3 to 8 s)
    const gaps = lines.slice(1).map((t, i) => t - lines[i]).sort((a, b) => a - b), usual = gaps.length ? gaps[gaps.length >> 1] : 4 * FPS;
    const D = Math.min(8 * FPS, Math.max(3 * FPS, 1.5 * usual)), ends = o.ends || lines.map((t, i) => Math.min(i + 1 < lines.length ? lines[i + 1] : Infinity, t + D));
    const talk = !!o.ends && !o.exact, limit = o.exact ? end + 8 : talk ? end + 16 : end;
    const top = limit + 1, cut = new Float32Array(top + 1);   // what a cut at each frame costs
    let li = 0, bi = 0;
    for (let f = 0; f <= top; f++) {
      while (li < lines.length && ends[li] <= f) li++;          // lines[li]: the first line not over yet
      while (bi < beats.length && beats[bi] < f - 1.5) bi++;
      if (o.ends) {   // talk: both ends of every line are known
        const a = li < lines.length ? lines[li] : Infinity, z = li ? ends[li - 1] : -Infinity, to = a - f, since = f - z;
        if (to < 0) cut[f] = Math.min(-to, ends[li] - f) > 3 ? 40 : 4;   // inside a line, or on the edge of one
        else if (to <= 1.2 * FPS) cut[f] = 0.02 * Math.abs(to - Math.min(0.5 * FPS, (a - z) / 2)) + (Math.min(to, since) < 2 ? 0.5 : 0);   // in the pause ahead of a line
        else cut[f] = 0.6;
        continue;
      }
      let lead = Infinity, hit = false;
      for (let k = li; k < lines.length && lines[k] - f <= 1.2 * FPS; k++) { const d = lines[k] - f;
        if (d < 0.25 * FPS && d >= -0.75 * FPS) hit = true;        // on a line, or in its first 0.75 s: what the page flags
        else if (d >= 0.25 * FPS) lead = Math.min(lead, Math.abs(d - 0.5 * FPS)); }
      if (hit) { cut[f] = 100; continue; }
      if (lead < Infinity) { cut[f] = 0.02 * lead; continue; }   // just ahead of a line
      if (li < lines.length && lines[li] <= f) { cut[f] = 40; continue; }   // inside a line that is still going
      cut[f] = bi < beats.length && Math.abs(beats[bi] - f) <= 1.5 ? 0.3 : 0.6;   // nothing sung here
    }
    // a clip under 2.5 s only when nothing else fits; and of two ways with as many clips, the one without a short one among long ones
    const short = (n) => (n < 60 ? 0.8 * (60 - n) / 60 : 0) + 0.15 * Math.pow(Math.max(0, maxF - n) / maxF, 2);
    const INF = 1e18, cs = new Float64Array(top + 1).fill(INF), cb = new Float64Array(top + 1).fill(INF), ps = new Int32Array(top + 1).fill(-1), pb = new Int32Array(top + 1).fill(-1);
    const said = Math.min(end, lines.length ? Math.max(...ends) : end);   // talk: where the last word ends, as far as is known
    const last = (e) => { const d = Math.abs(end - e);   // what ending there costs: under one of H3's steps short of the end is let go, more is not
      if (o.exact) return d <= 8 ? 0.25 * d : 60 * d;
      if (e >= end) return d ? 0.5 + 0.02 * d : 0;
      return d < 17 && (!talk || d < 3 || said <= e + 2) ? 0.02 * d : 600 * d / FPS; };
    let best = INF, bestAt = -1, bestLen = 0;
    (o.after ? cb : cs)[0] = 0;
    for (let f = 0; f <= limit; f++) {
      if (cs[f] < INF) for (const g of shots) {   // a shot from f: the film's last, or on to what follows
        const e = f + g; if (e > limit) break;
        const c = cs[f] + 1 + short(g), fin = c + last(e);
        if (fin < best) { best = fin; bestAt = f; bestLen = g; }
        if (e + MIN_LEN > limit) continue;
        const to = o.bridges ? cb : cs, from = o.bridges ? pb : ps, v = c + cut[e];
        if (v < to[e]) { to[e] = v; from[e] = f; }
      }
      if (o.bridges && cb[f] < INF) for (const n of owns) {   // a bridge from f, to the shot after it
        const e = f + n; if (e + MIN_LEN > limit) break;
        const v = cb[f] + 1 + short(n) + cut[e];
        if (v < cs[e]) { cs[e] = v; ps[e] = f; }
      }
    }
    if (bestAt < 0) return { pieces: [], used: 0, late: [] };
    const out = [{ shot: bestLen, bridge: 0 }], late = [], note = (f) => { if (f > 0 && cut[f] >= 40) late.unshift(f); }; let lead = 0;
    for (let f = bestAt; f > 0;) {   // back along the way it came
      note(f);
      if (o.bridges) { const b0 = ps[f], s0 = pb[b0]; note(b0); if (!b0) { lead = f; break; } out.unshift({ shot: b0 - s0, bridge: f - b0 + 2 * H }); f = s0; }
      else { const s0 = ps[f]; out.unshift({ shot: f - s0, bridge: 0 }); f = s0; }
    }
    return { pieces: out, used: bestAt + bestLen, lead, late };
  }

  window.SONG = { FPS, LANGS, analyze, beats, findLyrics, parseLRC, toLRC, autoOffset, fill };
})();

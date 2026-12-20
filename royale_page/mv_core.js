// The data layer of the music video page (musicvideo.html). Nothing in this file touches the DOM: the page (mv.js)
// draws what MV hands it.
//
//   MV.analyze(arrayBuffer)            -> {dur, peaks, vocal, beatEnv}: the song read in the browser (100 frames a second)
//   MV.beats(an)                       -> beat times in seconds
//   MV.findLyrics(artist, title, dur)  -> {versions, pick}: lrclib.net's timed versions, the one whose length matches the file picked
//   MV.parseLRC(text)                  -> [{t, text}]
//   MV.autoOffset(lines, an)           -> {offset, sure}: how far the lyrics have to move to land on the singing in this file
//   MV.layout(project)                 -> {pieces, T0, total, notes}: every piece on H3's frame grid, placed the way the engine places them
//   MV.compile(project, lay)           -> {prompt, storyboard, media, picks, notes}: exactly what the Royale is handed
//   MV.upload(file), MV.viewURL(name), MV.runs(), MV.baseSettings(runId), MV.queue(project, compiled, base, mode), MV.wait(id)
//   MV.projects(), MV.loadProject(id), MV.saveProject(project), MV.deleteProject(id), MV.projectName(project)
(function () {
  const FPS = 24, HOP = 100, MIN_LEN = 22, MAX_LEN = 362;   // the engine's numbers (royale_fields.py, storyboard.py)
  const LANGS = { en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ja: "Japanese",
                  ko: "Korean", zh: "Chinese", ru: "Russian", nl: "Dutch", sv: "Swedish", pl: "Polish" };

  // ---------------------------------------------------------------- H3's frame grid
  const nearestLen = (f) => 17 * Math.max(1, Math.round((f - 5) / 17)) + 5;
  const fitLen = (f) => Math.min(MAX_LEN, Math.max(MIN_LEN, nearestLen(f)));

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
    const versions = (await r.json()).filter((v) => v.syncedLyrics);
    let pick = null;
    for (const v of versions) if (!pick || Math.abs(v.duration - dur) < Math.abs(pick.duration - dur)) pick = v;
    return { versions, pick };
  }
  function parseLRC(text) {
    const out = [];
    for (const raw of String(text || "").split(/\r?\n/)) {
      const tags = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      if (!tags.length) continue;
      const words = raw.replace(/\[[^\]]*\]/g, "").trim();
      for (const m of tags) out.push({ t: +m[1] * 60 + +m[2], text: words });
    }
    return out.sort((a, b) => a.t - b.t);
  }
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

  // ---------------------------------------------------------------- the take, laid out the way rolling_timeline.layout does it
  // A shot asks for a stretch of the song [a, b]. The first shot's start is where the video starts in the song (T0).
  // Two shots that touch are a hard cut; a gap between them is a bridge (worked out from where they sit, nothing
  // stored). Bridge start = shot end - hold - drop; the next
  // shot starts hold frames before the bridge's end. Lengths snap to 17k+5 frames, 22 to 362.
  const touching = (a, b) => b.a - a.b <= 0.02;   // shot b starts where shot a ends: a hard cut, no bridge
  function layout(P) {
    const shots = [...P.shots].sort((x, y) => x.a - y.a), notes = [], pieces = [];
    if (!shots.length) return { pieces, T0: 0, total: 0, notes };
    const T0 = shots[0].a, mask = (P.settings.bmethod || "mask") === "mask";
    const fr = (sec) => Math.round((sec - T0) * FPS);
    // Once the take has started, cuts can only fall every 17 frames (every piece is 17k+5 frames). Every length is
    // rounded down, so each cut lands on the notch at or before where it was dropped and nothing moves on its own.
    const down = (f) => Math.min(MAX_LEN, Math.max(MIN_LEN, 17 * Math.floor((f - 5) / 17) + 5));
    let start = 0;
    shots.forEach((s, i) => {
      if (i) {
        const prev = shots[i - 1], pp = pieces[pieces.length - 1];
        if (touching(prev, s)) start = pp.start + pp.frames;
        else {
          const h = mask && prev.bridge && +prev.bridge.hold === 22 ? 22 : 5, drop = h === 22 ? 17 : 0;
          const bs = pp.start + pp.frames - h - drop, want = fr(s.a) - bs + h, len = down(want);
          if (want < MIN_LEN) notes.push(`The bridge before shot ${i + 1} wants room: the shots are too close, so shot ${i + 1} starts a little later.`);
          if (want > MAX_LEN) notes.push(`The gap before shot ${i + 1} is longer than a 15 second bridge; shot ${i + 1} starts earlier than dragged.`);
          pieces.push({ kind: "bridge", owner: prev, start: bs, frames: len, hold: h, drop, index: i });
          start = bs + len - h;
        }
      }
      const want = fr(s.b) - start, len = down(want);
      if (want > MAX_LEN) notes.push(`Shot ${i + 1} is longer than 15 seconds, the most H3 makes in one piece; it was cut to 15.`);
      pieces.push({ kind: "shot", owner: s, start, frames: len, index: i + 1 });
    });
    for (const p of pieces) { p.songA = T0 + p.start / FPS; p.songB = T0 + (p.start + p.frames) / FPS; }
    const last = pieces[pieces.length - 1];
    return { pieces, T0, total: last.start + last.frames, notes };
  }



  // Words to pieces: a line runs to the next line (at most 8 s); its words are spread evenly over that time, and each
  // word goes to the piece showing that moment. Where a bridge overlaps a shot, the later piece has it.
  function sungWords(P, lay) {
    const lines = (P.song.lines || []).map((l) => ({ t: l.t + (P.song.offset || 0), text: l.text }));
    const per = lay.pieces.map(() => []);
    lines.forEach((l, i) => {
      if (!l.text) return;
      const end = Math.min(i + 1 < lines.length ? lines[i + 1].t : l.t + 8, l.t + 8);
      const words = l.text.split(/\s+/), got = new Map();
      let lastOwner = -1;
      words.forEach((w, k) => {
        const f = (l.t + (end - l.t) * k / words.length - lay.T0) * FPS;
        if (f < 0 || f >= lay.total) return;
        let owner = -1; lay.pieces.forEach((p, j) => { if (p.start <= f) owner = j; });
        if (owner < 0) return;
        if (!got.has(owner)) got.set(owner, []); got.get(owner).push(w);
        if (k === words.length - 1) lastOwner = owner;
      });
      // only a whole line's end gets a full stop; half a line split across a join runs on into the next piece
      for (const [j, ws] of got) per[j].push(ws.join(" ") + (j === lastOwner && !/[.!?,;:]$/.test(ws[ws.length - 1]) ? "." : ""));
    });
    return per.map((ls) => ls.join(" "));
  }

  // ---------------------------------------------------------------- auto timeline
  // Shot, bridge, shot, bridge ... over [from, to], ending on a shot, built straight from the lengths H3 makes
  // (17k+5 frames) so every piece renders inside the limits asked. Each step tries every shot length and bridge
  // length allowed and keeps the pair whose next shot starts best: just ahead of a sung line (about half a second
  // before it), never on or just after one, else nearest the middle lengths. A bridge overlaps each shot by 5 frames,
  // so the next shot starts at shot start + shot + bridge - 10 frames.
  // -> [[a, b], ...]: shots in song seconds (the gaps between them are the bridges).
  function autoTimeline(P, o) {
    const off = P.song.offset || 0, H = 5, eps = 0.002;
    const lines = (P.song.lines || []).filter((l) => l.text).map((l) => l.t + off);
    const grid = (lo, hi) => { const g = []; for (let f = MIN_LEN; f <= MAX_LEN; f += 17) if (f >= lo * FPS - 0.5 && f <= hi * FPS + 0.5) g.push(f); return g.length ? g : [Math.min(MAX_LEN, Math.max(MIN_LEN, nearestLen(((lo + hi) / 2) * FPS)))]; };
    const S = grid(o.smin, o.smax), B = grid(o.bmin, o.bmax);
    const midS = (o.smin + o.smax) / 2 * FPS, midB = (o.bmin + o.bmax) / 2 * FPS, end = Math.floor((o.to - o.from) * FPS);
    const onLine = (fr) => { const t = o.from + fr / FPS; return lines.some((L) => L - t >= -0.75 && L - t < 0.05); };   // what the page flags
    const score = (f, ls, lb, bf) => {   // lower is better; f: the next shot's start, bf: the bridge's start
      const t = o.from + f / FPS;
      let best = Infinity;
      for (const L of lines) { const d = L - t; if (d >= 0.25 && d <= 1.2) best = Math.min(best, Math.abs(d - 0.5)); }
      return (onLine(f) ? 10 : 0) + (onLine(bf) ? 10 : 0) + (best < Infinity ? best : 2) + 0.03 * (Math.abs(ls - midS) + Math.abs(lb - midB)) / FPS;
    };
    const shots = []; let f = 0;
    for (let guard = 0; guard < 1000; guard++) {
      const room = end - f;
      const last = S.filter((ls) => ls <= room).pop();
      if (room < S[0] + B[0] - 2 * H + S[0]) {   // no room for another shot after this one: this one is the last
        if (last) shots.push([f, last]); else if (shots.length) shots[shots.length - 1][1] = Math.min(MAX_LEN, shots[shots.length - 1][1] + Math.max(0, room));
        break;
      }
      let pick = null;
      for (const ls of S) for (const lb of B) {
        const nf = f + ls + lb - 2 * H; if (end - nf < S[0]) continue;
        const sc = score(nf, ls, lb, f + ls - H); if (!pick || sc < pick[0]) pick = [sc, ls, lb, nf];
      }
      if (!pick) { if (last) shots.push([f, last]); break; }
      shots.push([f, pick[1]]); f = pick[3];
    }
    return shots.map(([f0, ls]) => [o.from + f0 / FPS + eps, o.from + (f0 + ls) / FPS + 2 * eps]);
  }

  // ---------------------------------------------------------------- what the Royale is handed
  function compile(P, lay) {
    const notes = [], cast = P.cast || [], sets = P.sets || [];
    const lang = LANGS[P.song.lang || "en"] || "English";
    // Subjects: the cast in order, then the places. Pictures: the cast's, then the places'. RefMods after the pictures.
    const subj = new Map(); let k = 0;
    for (const c of cast) subj.set(c.id, ++k);
    for (const s of sets) subj.set(s.id, ++k);
    const pics = [], picsOf = new Map();
    for (const e of [...cast.filter((c) => !c.refmod), ...sets]) {
      picsOf.set(e.id, (e.pics || []).map((file) => { pics.push(file); return pics.length; }));
      if (!(e.pics || []).length) notes.push(`${e.name || "Someone"} has no picture yet.`);
    }
    const mods = cast.filter((c) => c.refmod);
    const modPic = new Map(mods.map((c, i) => [c.id, pics.length + i + 1]));
    const tag = (id) => `<Subject ${subj.get(id)}>`;
    const byId = new Map([...cast, ...sets].map((e) => [e.id, e]));
    const pron = (id) => ({ her: "her", him: "his", them: "their" })[(byId.get(id) || {}).pron || "her"];
    const names = [...cast, ...sets].filter((e) => e.name).sort((x, y) => y.name.length - x.name.length);
    const tagNames = (text) => names.reduce((t, e) => t.replace(new RegExp(`(^|[^\\w<])${e.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w>])`, "g"), `$1${tag(e.id)}`), text || "");
    const list = (ids) => ids.map(tag).reduce((s, t, i, a) => s + (i ? (i === a.length - 1 ? " and " : ", ") : "") + t, "");

    // prompt: the structure the Cranekiss takes were made with; per-piece picture lines are filled in by the node
    const castTags = list(cast.map((c) => c.id)) || "The singer";
    const prompt = [
      "subject_definitions:",
      ...mods.map((c) => `${tag(c.id)} is ${c.name}${c.desc ? ", " + c.desc : ""}, as in <Picture ${modPic.get(c.id)}>.`),
      "", "summary:", `[reference generation] ${castTags} in a music video.`,
      "", "retention_analysis:",
      ...mods.map((c) => `${tag(c.id)} (throughout): fully_preserved - ${pron(c.id)} appearance and clothing from <Picture ${modPic.get(c.id)}>.`),
      `<Audio 1>: fully_copy - <Audio 1> is reused 1:1 as the complete final audio track; it is the singing and the band behind it.`,
      "", "detailed_description:", (P.look || "").trim() || "Live-action music video footage.",
      "", "[Shot 1] {beat}",
      "", "overall_soundscape:", "<Audio 1> only, copied exactly as the complete final audio track.",
      "", "non_diegetic_music:", "N/A",
    ].join("\n");

    // storyboard: a card for each person and place with a picture (the storyboard's cards: named once, put on shots
    // by name), then the song from the first frame, then the pieces. The subject numbers stay this page's own, so
    // each card's lines are written whole.
    const head = [], cardOf = new Map();
    cast.filter((c) => !c.refmod).forEach((c, i) => {
      const n = picsOf.get(c.id); if (!n.length) return;
      cardOf.set(c.id, `c${i + 1}`);
      head.push(`person c${i + 1}: image ${n.join(", ")}`, `  is: ${tag(c.id)} is ${c.name}${c.desc ? ", " + c.desc : ""}, in <Picture>.`,
                `  keep: ${tag(c.id)} (throughout [Shot 1]): fully_preserved - ${pron(c.id)} appearance and clothing in <Picture>`);
    });
    sets.forEach((s, i) => {
      const n = picsOf.get(s.id); if (!n.length) return;
      cardOf.set(s.id, `s${i + 1}`);
      head.push(`place s${i + 1}: image ${n.join(", ")}`, `  is: ${tag(s.id)} is ${s.desc || s.name}, in <Picture>.`,
                `  keep: ${tag(s.id)} (throughout [Shot 1]): fully_preserved - the place in <Picture>, as it looks there`);
    });
    const imgs = (shot) => new Set([...(shot.cast || []), ...(shot.set ? [shot.set] : [])].map((id) => cardOf.get(id)).filter(Boolean));
    const sung = sungWords(P, lay);
    let have = null, castNow = [];
    const lines = lay.pieces.map((p, j) => {
      const o = p.owner, d = p.kind === "shot" ? o : (o.bridge || {});
      const tok = [`${p.frames}f`], cards = [];
      if (p.kind === "shot") {
        let want = imgs(o);
        if (have === null && !want.size && pics.length) {
          want = new Set(cardOf.values());
          notes.push("Shot 1 has no one and no place picked, so it is handed every picture.");
        }
        for (const n of want) if (!have || !have.has(n)) cards.push(n);
        for (const n of have || []) if (!want.has(n)) cards.push("-" + n);
        have = want;
        castNow = o.cast || [];
      } else if (p.hold === 22) tok.push("overlap 22");
      if (d.take > 1) tok.push(`take ${d.take}`);
      const words = sung[j], singers = (d.sing || []).filter((id) => byId.has(id));
      const where = p.kind === "shot" ? "shot " + p.index : "the bridge after shot " + p.index;
      for (const id of singers) if (!castNow.includes(id) && !(byId.get(id) || {}).refmod)
        notes.push(`${byId.get(id).name || "Someone"} sings in ${where} but isn't in that shot, so H3 has no picture of them there.`);
      const present = [...new Set([...castNow, ...singers])], rest = present.filter((id) => !singers.includes(id));
      let act;
      if (words && singers.length) {
        act = singers.length === 1 ? `${tag(singers[0])} sings along to <Audio 1>, ${pron(singers[0])} lips matching every word`
                                    : `${list(singers)} sing along to <Audio 1> together, their lips matching every word`;
        if (rest.length) act += rest.length === 1 ? `, while ${tag(rest[0])} keeps ${pron(rest[0])} mouth closed` : `, while ${list(rest)} keep their mouths closed`;
        act += `: <d>[${lang}] ${words}</d>`;
      } else if (present.length) {
        act = present.length === 1 ? `${tag(present[0])} keeps ${pron(present[0])} mouth closed; no one sings.` : `${list(present)} keep their mouths closed; no one sings.`;
        if (words) notes.push(`${p.kind === "shot" ? "Shot " + p.index : "The bridge after shot " + p.index} has sung words but nobody singing them.`);
      } else act = "No one in the scene sings.";
      const text = tagNames((d.text || "").trim());
      if (!text) notes.push(`${p.kind === "shot" ? "Shot " + p.index : "The bridge after shot " + p.index} doesn't say what's on screen yet.`);
      return `${p.kind === "shot" ? ">" : "~"} ${tok.join(" ")}${cards.length ? " " + cards.join(", ") : ""}\n`
             + `${text}${text && !/[.!?]$/.test(text) ? "." : ""} ${act}`.replace(/\s+/g, " ").trim();
    });
    // One flag, nothing moved: a cut that lands right on a line (a word on a piece's first frame gets missed) or just
    // after one has started (within 0.75 s), so its first word is sung in the piece before, or before the video starts.
    const off = P.song.offset || 0;
    const tight = lay.pieces.map((p) => {
      for (const l of P.song.lines || []) {
        if (!l.text) continue;
        const d = p.songA - (l.t + off);
        if (d > -0.05 && d <= 0.75) return [d, l.text.split(/\s+/).slice(0, 4).join(" ")];
      }
      return null;
    });
    lay.pieces.forEach((p, j) => {
      if (!tight[j]) return;
      const [d, w] = tight[j], name = p.kind === "shot" ? "Shot " + p.index : "The bridge after shot " + p.index;
      notes.push(d < 0.05 ? `${j === 0 ? "The video" : name} starts right on "${w}…": a word on a piece's first frame tends to get missed.`
                 : j === 0 ? `The video starts ${d.toFixed(2)} s into "${w}…", so its first word isn't in it.`
                 : `${name} starts ${d.toFixed(2)} s into "${w}…", so its first word is sung in the piece before.`);
    });
    head.push("start:", "copy audio 1");   // start: with nothing = the song is copied, and not handed over as a reference as well
    const storyboard = head.join("\n") + "\n\n" + lines.join("\n\n");
    const media = pics.map((file) => ({ kind: "picture", file, name: file.split("/").pop(), enabled: true }));
    if (P.song.file) media.push({ kind: "audio", file: P.song.file, name: P.song.file.split("/").pop(), enabled: true,
                                  trim: { start: +lay.T0.toFixed(3), end: +(lay.T0 + lay.total / FPS + 0.5).toFixed(3) } });
    else notes.push("No song yet.");
    const picks = mods.map((c) => ({ visual: { file: c.refmod, w: 1 } }));   // the voice isn't used: the song is copied
    if (pics.length > 9) notes.push(`${pics.length} pictures: H3 takes 9 in a piece; a shot that holds more is refused before rendering.`);
    return { prompt, storyboard, media, picks, notes, words: sung, tight };
  }

  // ---------------------------------------------------------------- Comfy
  async function getJSON(url, opts) {
    const r = await fetch(url, Object.assign({ cache: "no-store" }, opts));
    if (!r.ok) { let m = `${r.status}`; try { const j = await r.json(); m = (j.error && (j.error.message || j.error)) || JSON.stringify(j).slice(0, 600); } catch (e) {} throw new Error(m); }
    return r.json();
  }
  async function upload(file) {
    const fd = new FormData(); fd.append("image", file, file.name); fd.append("subfolder", "musicvideo"); fd.append("overwrite", "true");
    const r = await getJSON("/upload/image", { method: "POST", body: fd });
    return (r.subfolder ? r.subfolder + "/" : "") + r.name;
  }
  const viewURL = (name) => { const i = name.lastIndexOf("/"); return `/view?type=input&filename=${encodeURIComponent(name.slice(i + 1))}&subfolder=${encodeURIComponent(i < 0 ? "" : name.slice(0, i))}`; };
  const runs = () => getJSON("/h3royale/runs");
  const refmods = () => getJSON("/minimax_h3/refmods").then((d) => (d.items || []).filter((x) => x.visual));
  async function baseSettings(id) { const d = await getJSON(`/h3royale/run/${id}/open`); return d.settings || null; }
  async function queue(P, C, base, mode) {
    const S = Object.assign({}, base || {});
    delete S.arms; delete S.mode;
    Object.assign(S, { name: P.settings.name || [P.song.artist, P.song.title].filter(Boolean).join(" - ") || "Music video",
                       seed: +P.settings.seed || 2007, seeds_per_arm: 1, bridge_method: P.settings.bmethod || "mask" });
    if (mode === "plan") S.mode = "plan only";
    const words = { prompt: C.prompt, storyboard: C.storyboard };
    const G = {
      "10": { class_type: "H3RoyaleWords", inputs: { words } },
      "20": { class_type: "MiniMaxH3MediaLoader", inputs: { media_state: JSON.stringify(C.media) } },
      "50": { class_type: "H3RollingRoyale", inputs: { prompt: ["10", 0], storyboard: ["10", 1], references: ["20", 0], settings: S } },
    };
    if (C.picks.length) {
      G["60"] = { class_type: "MiniMaxH3RefModStack", inputs: { stack_state: JSON.stringify({ picks: C.picks, budget: 0 }) } };
      G["50"].inputs.mods = ["60", 0];
    }
    const canvas = { nodes: [{ id: 10, type: "H3RoyaleWords", widgets_values: [words] }, { id: 50, type: "H3RollingRoyale", inputs: [{ name: "prompt", link: 1 }], widgets_values: [S] }],
                     links: [[1, 10, 0, 50, 0, "STRING"]] };
    return (await getJSON("/prompt", { method: "POST", headers: { "Content-Type": "application/json" },
                                       body: JSON.stringify({ prompt: G, extra_data: { extra_pnginfo: { workflow: canvas } } }) })).prompt_id;
  }
  // -> {done, error, text}: the Royale's report (plan, takes, page line) or the refusal, in the node's own words
  async function wait(id) {
    const h = (await getJSON(`/history/${id}`))[id];
    if (!h) return { done: false };
    const st = h.status || {};
    const err = (st.messages || []).find((m) => m[0] === "execution_error");
    if (err) return { done: true, error: err[1].exception_message || "refused" };
    const text = Object.values(h.outputs || {}).flatMap((o) => o.text || []).join("\n");
    return { done: st.completed !== undefined || !!text, text };
  }

  // ---------------------------------------------------------------- projects: one file each in Comfy's user folder (user/<user>/h3_musicvideo/<id>.json)
  const PDIR = "h3_musicvideo";
  const pURL = (id) => `/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`;
  const projectName = (p) => (p.settings && p.settings.name) || [p.song && p.song.artist, p.song && p.song.title].filter(Boolean).join(" – ") || "Untitled";
  async function projects() {   // newest first: {id, name, edited, shots}
    const r = await fetch(`/api/userdata?dir=${PDIR}`, { cache: "no-store" });
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`${r.status}`);
    const ids = (await r.json()).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    const all = await Promise.all(ids.map((id) => getJSON(pURL(id)).then((p) => ({ id, name: projectName(p), edited: p.edited || 0, shots: (p.shots || []).length }), () => null)));
    return all.filter(Boolean).sort((a, b) => b.edited - a.edited);
  }
  const loadProject = (id) => getJSON(pURL(id));
  const saveProject = (p) => getJSON(pURL(p.id), { method: "POST", body: JSON.stringify(p) });
  async function deleteProject(id) { const r = await fetch(pURL(id), { method: "DELETE" }); if (!r.ok && r.status !== 404) throw new Error(`${r.status}`); }

  window.MV = { FPS, LANGS, nearestLen, fitLen, touching, autoTimeline, analyze, beats, findLyrics, parseLRC, autoOffset, layout, compile,
                upload, viewURL, runs, refmods, baseSettings, queue, wait, projects, projectName, loadProject, saveProject, deleteProject };
})();

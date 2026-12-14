// The music video page: draws the project and edits it. Everything it knows about H3 comes from mv_core.js (MV).
(function () {
  const $ = (id) => document.getElementById(id);
  const KEY = "h3royale.musicvideo";   // this browser's choices: .current (the project last open), .autosave, .fold
  const uid = () => Math.random().toString(36).slice(2, 9);
  const newId = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14) + "-" + uid();
  const blank = () => ({ id: newId(), song: { lang: "en", offset: 0, lines: [] }, cast: [], sets: [], look: "", shots: [],
                         settings: { seed: 2007, bmethod: "mask", bsec: 3, base: "", name: "" } });
  let P = blank(), an = null, beatT = [], lay = { pieces: [], T0: 0, total: 0, notes: [] }, C = null;
  let pxs = 40, sel = null, refmodList = [], runList = [];
  const MAXS = 362 / MV.FPS;   // the longest shot H3 makes in one piece (15 s); a shot is never held longer than it's drawn
  const reach = () => Math.min(8 / pxs, 0.35);   // how far snapping reaches: 8 pixels, but never more than 0.35 s, so a zoomed-out view doesn't snap from seconds away
  const fmt = (s) => { if (!isFinite(s)) return "–"; const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`; };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const el = (tag, attrs, ...kids) => { const e = document.createElement(tag); Object.assign(e, attrs || {}); kids.flat().forEach((k) => e.append(k)); return e; };

  // ---------------------------------------------------------------- the player
  // Song time is what the timeline is drawn in. The song plays from the same decoded samples the waveform is drawn
  // from, so what is heard is always where the playhead is (an <audio> element seeks a VBR mp3 by estimate and lands
  // seconds off). A rendered take will plug in here as a <video> whose time is song time minus lay.T0, so the same
  // playhead and scrubbing drive it.
  let actx = null, src = null, startedAt = 0, from = 0;
  const player = {
    playing: false,
    time: () => player.playing ? from + actx.currentTime - startedAt : from,
    play() {
      if (!an || !an.buffer || player.playing) return;
      actx ||= new AudioContext(); actx.resume();
      if (from >= an.dur - 0.05) from = 0;
      src = actx.createBufferSource(); src.buffer = an.buffer; src.connect(actx.destination);
      const mine = src; src.onended = () => { if (src === mine && player.playing) { from = an.dur; player.playing = false; played(); } };
      src.start(0, Math.max(0, from)); startedAt = actx.currentTime; player.playing = true; played();
    },
    pause() { if (!player.playing) return; from = player.time(); player.playing = false; const s = src; src = null; s.stop(); played(); },
    seek(t) { const was = player.playing; if (was) player.pause(); from = Math.max(0, Math.min(t, an ? an.dur : t)); if (was) player.play(); draw(); },
    toggle: () => player.playing ? player.pause() : player.play(),
  };
  function played() { $("play").textContent = player.playing ? "Pause" : "Play"; if (player.playing) tick(); else moveHead(); }
  function tick() { moveHead(); if (player.playing) requestAnimationFrame(tick); }

  // ---------------------------------------------------------------- keep, change, redraw
  function changed() {
    lay = MV.layout(P);
    try { C = MV.compile(P, lay); } catch (e) { C = null; console.error(e); }
    drawLane(); drawWords(); drawCard(); draw();
  }
  function status(msg, cls) { $("status").className = "note " + (cls || ""); $("status").textContent = msg || ""; }

  // ---------------------------------------------------------------- the song
  async function loadSong(buf) {
    $("songnote").textContent = "Reading the song…";
    const mine = P, a = await MV.analyze(buf);
    if (P !== mine) return;
    an = a; P.song.dur = an.dur; beatT = MV.beats(an);
    const bpm = beatT.length > 2 ? 60 / ((beatT[beatT.length - 1] - beatT[0]) / (beatT.length - 1)) : 0;
    $("songnote").textContent = `${fmt(an.dur)} long${bpm ? `, about ${Math.round(bpm)} bpm` : ""}.`;
    $("hint").style.display = P.shots.length ? "none" : "";
    $("hint").textContent = "↔ Drag across this strip to make a shot. Double-click a shot to say what happens in it."; $("hint").className = "ready";
    sizeTimeline(); changed(); autoDefaults();
  }
  $("songfile").onchange = async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    const mine = P;
    const guess = f.name.replace(/\.[^.]+$/, "").replace(/^\d+[\s._-]+/, "").split(/\s+-\s+/);
    if (guess.length > 1) { P.song.artist ||= guess[0]; P.song.title ||= guess.slice(1).join(" - "); } else P.song.title ||= guess[0];
    $("artist").value = P.song.artist || ""; $("title").value = P.song.title || ""; songTitle();
    const buf = await f.arrayBuffer();
    status("Sending the song to Comfy…");
    try { mine.song.file = await MV.upload(f); status(""); } catch (e) { status("Couldn't send the song to Comfy: " + e.message, "bad"); }
    if (P === mine) await loadSong(buf);
  };
  const songTitle = () => { $("songttl").textContent = [P.song.artist, P.song.title].filter(Boolean).join(" – ") || "No song yet"; };
  $("artist").oninput = () => { P.song.artist = $("artist").value; songTitle(); changed(); };
  $("title").oninput = () => { P.song.title = $("title").value; songTitle(); changed(); };
  for (const [code, name] of Object.entries(MV.LANGS)) $("lang").append(el("option", { value: code, textContent: name }));
  $("lang").onchange = () => { P.song.lang = $("lang").value; changed(); };

  $("findly").onclick = async () => {
    if (!P.song.title) return status("Type the song's title first.", "bad");
    $("vers").textContent = "Looking it up…";
    try {
      const { versions, pick } = await MV.findLyrics(P.song.artist, P.song.title, P.song.dur || 0);
      P.song.versions = versions.map((v) => ({ id: v.id, duration: v.duration, album: v.albumName, artist: v.artistName, synced: v.syncedLyrics }));
      if (!versions.length) { $("vers").innerHTML = `<div class="note bad">lrclib.net has no timed lyrics for this. Check the spelling, or try without the artist.</div>`; return; }
      pickVersion(pick.id);
    } catch (e) { $("vers").innerHTML = `<div class="note bad">${esc(e.message)}</div>`; }
  };
  function pickVersion(id) {
    const v = (P.song.versions || []).find((x) => x.id === id); if (!v) return;
    P.song.lrc = v.id; P.song.lines = MV.parseLRC(v.synced); P.song.offset = 0; $("aufrom").value = $("auto").value = ""; setTimeout(autoDefaults, 0);
    drawVersions(); autoTime(); drawLyrics(); changed();
  }
  // once a version is picked the list folds down to that one line; "change" opens it again
  let allVersions = false;
  function drawVersions() {
    const box = $("vers"); box.innerHTML = "";
    const dur = P.song.dur || 0;
    const shown = (P.song.versions || []).filter((v) => allVersions || !P.song.lrc || v.id === P.song.lrc);
    for (const v of shown) {
      const off = dur ? Math.abs(v.duration - dur) : 0;
      const row = el("div", { className: "ver" + (v.id === P.song.lrc ? " pick" : "") });
      row.innerHTML = `<b>${v.id === P.song.lrc ? "●" : "○"}</b><span>${fmt(v.duration)} · ${esc(v.album || v.artist || "")}</span>` +
        (dur ? (off <= 2 ? ` <span class="good sm">same length</span>` : ` <span class="bad sm">${off.toFixed(1)} s off: another edit</span>`) : "");
      row.onclick = () => { allVersions = false; pickVersion(v.id); };
      if (!allVersions && P.song.lrc && (P.song.versions || []).length > 1) {
        const ch = el("a", { href: "#", className: "sm", textContent: "change" });
        ch.onclick = (e) => { e.preventDefault(); e.stopPropagation(); allVersions = true; drawVersions(); };
        row.append(" ", ch);
      }
      box.append(row);
    }
  }
  function autoTime() {
    if (!an || !P.song.lines.length) return offText();
    const r = MV.autoOffset(P.song.lines, an);
    // an answer it isn't sure of never moves the lyrics: the page says so and leaves them where lrclib.net has them
    if (r.sure) P.song.offset = r.offset;
    P.song.sure = r.sure; offText(); drawLyrics(); changed();
  }
  function offText() {
    if (!P.song.lines.length) { $("offv").textContent = "no lyrics yet"; return; }
    const o = P.song.offset || 0;
    $("offv").innerHTML = `${o >= 0 ? "+" : "−"}${Math.abs(o).toFixed(2)} s ` +
      (P.song.sure === false ? `<span class="bad">check by ear</span>` : P.song.sure ? `<span class="good">lined up</span>` : "");
  }
  // drag the number left or right to move the lyrics: 0.01 s a pixel, 0.002 with shift held
  $("offv").style.cursor = "ew-resize"; $("offv").style.userSelect = "none"; $("offv").title = "Drag left or right to move the lyrics";
  $("offv").onmousedown = (ev) => {
    if (!P.song.lines.length) return;
    ev.preventDefault();
    const x0 = ev.clientX, o0 = P.song.offset || 0;
    const mv = (e) => { P.song.offset = Math.round((o0 + (e.clientX - x0) * (e.shiftKey ? 0.002 : 0.01)) * 1000) / 1000; P.song.sure = null; offText(); draw(); };
    const up = () => { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); drawLyrics(); changed(); };
    document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
  };
  $("offm").onclick = () => { P.song.offset = (P.song.offset || 0) - 0.05; P.song.sure = null; offText(); drawLyrics(); changed(); };
  $("offp").onclick = () => { P.song.offset = (P.song.offset || 0) + 0.05; P.song.sure = null; offText(); drawLyrics(); changed(); };
  $("offa").onclick = autoTime;

  function drawLyrics() {
    const box = $("lyr"); box.innerHTML = "";
    if (!P.song.lines.length) { box.innerHTML = `<div class="note" style="padding:8px 14px">The lyrics show up here once they're found. Click a line to hear it.</div>`; return; }
    P.song.lines.forEach((l, i) => {
      const t = l.t + (P.song.offset || 0);
      const row = el("div", { className: "ly" }); row.dataset.i = i;
      row.innerHTML = `<span class="tm">${fmt(t)}</span><span class="tx">${esc(l.text || "♪")}</span>`;
      row.onclick = () => { player.seek(t - 0.3); player.play(); };
      box.append(row);
    });
  }

  // ---------------------------------------------------------------- cast and places
  function entityBox(e, kind) {
    const box = el("div", { className: "ent" });
    const name = el("input", { type: "text", value: e.name || "", placeholder: kind === "cast" ? "Name (used in the shots)" : "Name (used in the shots)" });
    name.oninput = () => { e.name = name.value; changed(); drawCardChips(); };
    const x = el("button", { className: "x", textContent: "✕", title: "Remove" });
    x.onclick = () => { const list = kind === "cast" ? P.cast : P.sets; list.splice(list.indexOf(e), 1);
                        P.shots.forEach((s) => { s.cast = (s.cast || []).filter((i) => i !== e.id); s.sing = (s.sing || []).filter((i) => i !== e.id); if (s.set === e.id) s.set = null; if (s.bridge) s.bridge.sing = (s.bridge.sing || []).filter((i) => i !== e.id); });
                        drawEntities(); changed(); };
    const top = el("div", { className: "row" }, name);
    if (kind === "cast") {
      const pr = el("select"); for (const [v, t] of [["her", "she"], ["him", "he"], ["them", "they"]]) pr.append(el("option", { value: v, textContent: t, selected: (e.pron || "her") === v }));
      pr.onchange = () => { e.pron = pr.value; changed(); };
      top.append(pr);
    }
    top.append(x);
    const desc = el("input", { type: "text", value: e.desc || "", placeholder: kind === "cast" ? "Who they are, briefly" : "What the place is" });
    desc.oninput = () => { e.desc = desc.value; changed(); };
    const thumbs = el("div", { className: "thumbs" });
    for (const p of e.pics || []) {
      const im = el("img", { src: MV.viewURL(p), title: "Click to remove" });
      im.onclick = () => { e.pics.splice(e.pics.indexOf(p), 1); drawEntities(); changed(); };
      thumbs.append(im);
    }
    const add = el("input", { type: "file", accept: "image/*", multiple: true }); add.style.fontSize = "12px";
    add.onchange = async () => {
      status("Sending pictures to Comfy…");
      try { for (const f of add.files) (e.pics ||= []).push(await MV.upload(f)); status(""); } catch (er) { status("Couldn't send a picture: " + er.message, "bad"); }
      drawEntities(); changed();
    };
    box.append(top, desc);
    if (kind === "cast") {
      const rm = el("select"); rm.append(el("option", { value: "", textContent: "Pictures" }));
      for (const r of refmodList) rm.append(el("option", { value: r.visual.file, textContent: "RefMod: " + r.label, selected: e.refmod === r.visual.file }));
      rm.onchange = () => { e.refmod = rm.value || null; drawEntities(); changed(); };
      box.append(el("div", { className: "row" }, el("span", { className: "dim sm", textContent: "Looks from" }), rm));
    }
    if (!e.refmod) box.append(thumbs, add);
    return box;
  }
  function drawEntities() {
    $("cast").innerHTML = ""; P.cast.forEach((c) => $("cast").append(entityBox(c, "cast")));
    $("sets").innerHTML = ""; P.sets.forEach((s) => $("sets").append(entityBox(s, "sets")));
    if (!P.cast.length) $("cast").append(el("div", { className: "note", textContent: "Who's in the video. Each person needs a picture (or a RefMod) and a name you'll use in the shots." }));
    if (!P.sets.length) $("sets").append(el("div", { className: "note", textContent: "Optional: places with a picture each, picked per shot." }));
  }
  $("addcast").onclick = () => { P.cast.push({ id: uid(), name: "", pron: "her", desc: "", pics: [] }); drawEntities(); changed(); };
  $("addset").onclick = () => { P.sets.push({ id: uid(), name: "", desc: "", pics: [] }); drawEntities(); changed(); };
  $("look").oninput = () => { P.look = $("look").value; changed(); };

  // ---------------------------------------------------------------- auto timeline
  const parseT = (v) => { const m = String(v).trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+(m[1] || 0)) * 60 + +m[2] : NaN; };
  function autoDefaults() {   // the sung part of the song, through the last line's words (spread over up to 8 s)
    const sung = (P.song.lines || []).filter((l) => l.text), off = P.song.offset || 0;
    if (!sung.length || !P.song.dur) return;
    if (!$("aufrom").value) $("aufrom").value = fmt(Math.max(0, sung[0].t + off - 0.5));
    const all = P.song.lines || [], li = all.indexOf(sung[sung.length - 1]), next = all.slice(li + 1).find((l) => l.t > sung[sung.length - 1].t);
    const ends = next ? Math.min(next.t, sung[sung.length - 1].t + 8) : sung[sung.length - 1].t + 8;   // a line runs to the next timestamp, at most 8 s
    if (!$("auto").value) $("auto").value = fmt(Math.min(P.song.dur, ends + off + 0.5));
  }
  $("aufill").onclick = () => {
    if (!an) return status("Load a song first.", "bad");
    autoDefaults();
    const o = { from: parseT($("aufrom").value), to: parseT($("auto").value), smin: +$("ausmin").value, smax: +$("ausmax").value, bmin: +$("aubmin").value, bmax: +$("aubmax").value };
    if (!(o.from >= 0 && o.to > o.from)) return status("From and to are times in the song, like 3:31 or 211.5.", "bad");
    if (!(o.smin >= 1 && o.smax <= 15.1 && o.smin <= o.smax && o.bmin >= 1 && o.bmax <= 15.1 && o.bmin <= o.bmax)) return status("Shots and bridges are 1 to 15 seconds, the smaller number first.", "bad");
    if (o.to - o.from < o.smin) return status("That stretch is shorter than the shortest shot.", "bad");
    remember();
    P.shots = P.shots.filter((x) => x.b <= o.from + 0.02 || x.a >= o.to - 0.02);   // the stretch is replaced
    const text = $("autext").value.trim(), singer = P.cast[0] ? [P.cast[0].id] : [];
    for (const [a, b] of MV.autoTimeline(P, o))
      P.shots.push({ id: uid(), a, b, text, cast: P.cast.map((c) => c.id), set: P.sets[0] ? P.sets[0].id : null, sing: [...singer], bridge: { text, sing: [...singer], hold: 5 } });
    picks.clear(); sel = null; document.body.classList.remove("cardon"); $("hint").style.display = "none";
    status(`Laid down ${MV.autoTimeline(P, o).length} shots. Drag any of them; Ctrl+Z takes the whole fill back.`, "good");
    sizeTimeline(); changed();
    wrap.scrollLeft = o.from * pxs - 40;
  };

  // ---------------------------------------------------------------- render settings
  $("seed").oninput = () => { P.settings.seed = +$("seed").value; changed(); };
  $("bmethod").onchange = () => { P.settings.bmethod = $("bmethod").value; changed(); };
  $("bsec").oninput = () => { P.settings.bsec = +$("bsec").value || 3; };
  $("rname").oninput = () => { P.settings.name = $("rname").value; };
  $("base").onchange = () => { P.settings.base = $("base").value; changed(); };

  // ---------------------------------------------------------------- the timeline
  const wrap = $("tlwrap"), tl = $("tl"), lane = $("lane"), cv = $("wave");
  function sizeTimeline() { tl.style.width = Math.max(wrap.clientWidth, (P.song.dur || 60) * pxs) + "px"; draw(); drawLane(); }
  $("zoom").oninput = () => { const mid = (wrap.scrollLeft + wrap.clientWidth / 2) / pxs; pxs = +$("zoom").value; sizeTimeline(); wrap.scrollLeft = mid * pxs - wrap.clientWidth / 2; };
  wrap.addEventListener("scroll", draw);
  wrap.addEventListener("wheel", (ev) => {
    if (ev.shiftKey || !an) return;
    ev.preventDefault();
    const x = ev.clientX - wrap.getBoundingClientRect().left, t = (wrap.scrollLeft + x) / pxs;
    pxs = Math.max(1, Math.min(400, pxs * Math.pow(1.0015, -ev.deltaY)));
    $("zoom").value = Math.round(pxs); sizeTimeline(); wrap.scrollLeft = t * pxs - x;
  }, { passive: false });
  window.addEventListener("resize", sizeTimeline);

  // the waveform is drawn for the visible stretch only, so a long song at a deep zoom stays one small canvas
  function draw() {
    const w = wrap.clientWidth, h = 150, x0 = wrap.scrollLeft, dpr = window.devicePixelRatio || 1;
    cv.style.left = x0 + "px"; cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext("2d"); g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
    const t0 = x0 / pxs, t1 = (x0 + w) / pxs;
    // the stretch the take covers
    if (lay.pieces.length) { g.fillStyle = "#ffb45412"; g.fillRect(lay.T0 * pxs - x0, 0, lay.total / MV.FPS * pxs, h); }
    if (an) {
      g.fillStyle = "#4b5263";
      for (let x = 0; x < w; x++) {
        const a = Math.floor((t0 + x / pxs) * 100), b = Math.max(a + 1, Math.floor((t0 + (x + 1) / pxs) * 100));
        let m = 0; for (let i = a; i < b && i < an.peaks.length; i++) if (i >= 0 && an.peaks[i] > m) m = an.peaks[i];
        const y = m * (h - 30) / 2; g.fillRect(x, 85 - y, 1, Math.max(1, y * 2));
      }
      g.fillStyle = "#ffffff18";
      for (const b of beatT) if (b >= t0 && b <= t1) g.fillRect(b * pxs - x0, 20, 1, h - 20);
    }
    g.font = "11px system-ui, sans-serif";
    let room = -1e9;   // a line's words are drawn only where the one before them has ended, so zoomed out they don't pile up
    for (const l of P.song.lines || []) {
      const t = l.t + (P.song.offset || 0); if (t < t0 - 10 || t > t1) continue;
      const x = t * pxs - x0;
      g.fillStyle = l.text ? "#ffb454" : "#8d93a0"; g.fillRect(x, 0, 1, h);
      if (l.text && x > room) {
        const s = l.text.length > 40 ? l.text.slice(0, 38) + "…" : l.text;
        g.fillStyle = "#e4e6ea"; g.fillText(s, x + 3, 12); room = x + g.measureText(s).width + 10;
      }
    }
    for (let s = Math.ceil(t0 / 10) * 10; s < t1; s += 10) { g.fillStyle = "#8d93a0"; g.fillText(fmt(s).replace(/\.0$/, ""), s * pxs - x0 + 2, h - 3); }
    moveHead();
  }
  function moveHead() {
    const t = player.time(); $("playhead").style.left = t * pxs + "px";
    $("clock").textContent = `${fmt(t)} / ${fmt(P.song.dur)}`;
    const off = P.song.offset || 0; let now = -1;
    (P.song.lines || []).forEach((l, i) => { if (l.t + off <= t) now = i; });
    document.querySelectorAll(".ly").forEach((r) => r.classList.toggle("now", +r.dataset.i === now));
    if (player.playing) { const x = t * pxs; if (x < wrap.scrollLeft || x > wrap.scrollLeft + wrap.clientWidth - 40) wrap.scrollLeft = x - 80; }
  }
  cv.onclick = (ev) => player.seek((ev.offsetX + wrap.scrollLeft) / pxs);
  $("play").onclick = player.toggle;
  document.addEventListener("keydown", (ev) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;   // typing: the box's own keys, its own undo
    if (ev.code === "Space") { ev.preventDefault(); player.toggle(); }
    else if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); deletePicked(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") { ev.preventDefault(); undoLast(); }
    else if (ev.key === "Escape") { picks.clear(); changed(); }
  });

  // snapping: beats, and line starts half a second early (a word on a take's first frame gets missed)
  // a start aimed anywhere from half a second before a line to the line itself lands on the half second before it
  function snap(t, edge) {
    const cands = [];   // [point to measure from, where it lands]
    if ($("snapb").checked) for (const b of beatT) cands.push([b, b]);
    if ($("snapl").checked) for (const l of P.song.lines || []) {
      if (!l.text) continue;
      const c = l.t + (P.song.offset || 0);
      if (edge === "a") { cands.push([c - 0.5, c - 0.5]); if (t >= c - 0.5 && t <= c + reach()) return Math.max(0, c - 0.5); }
      else cands.push([c, c]);
    }
    let best = t, d = reach();
    for (const [c, to] of cands) if (Math.abs(c - t) < d) { d = Math.abs(c - t); best = to; }
    return Math.max(0, Math.min(P.song.dur || 1e9, best));
  }
  const sorted = () => [...P.shots].sort((a, b) => a.a - b.a);
  const tAt = (ev) => (ev.clientX - lane.getBoundingClientRect().left) / pxs;

  // ---------------------------------------------------------------- selection, undo
  // A piece is "<shot id>:shot" or "<shot id>:bridge" (a bridge belongs to the shot before it). picks is what is
  // selected; anchor is where a shift-click range starts from. The card shows sel, the piece last double-clicked.
  let picks = new Set(), anchor = null, lastClick = { key: null, t: 0 };
  const keyOf = (p) => `${p.owner.id}:${p.kind}`;
  const undo = [];
  function remember() { undo.push(JSON.stringify(P.shots)); if (undo.length > 60) undo.shift(); }
  function undoLast() {
    if (!undo.length) return status("Nothing to undo.");
    P.shots = JSON.parse(undo.pop()); picks.clear();
    if (sel && !P.shots.some((x) => x.id === sel.id)) { sel = null; document.body.classList.remove("cardon"); }
    $("hint").style.display = P.shots.length ? "none" : ""; status(""); sizeTimeline(); changed();
  }
  // A hard cut is two shots touching, a bridge is a gap. Closing the gap: the next shot reaches back to this one's end.
  // Opening it: the next shot starts a bridge's length later, or if it hasn't the room, this one ends that much sooner.
  const nextOf = (s) => sorted().find((x) => x.a >= s.b - 0.02 && x !== s);
  function closeGap(s) { const n = nextOf(s); if (!n) return; n.a = s.b; if (n.b - n.a > MAXS) n.b = n.a + MAXS; }
  function openGap(s) {
    const n = nextOf(s); if (!n) return; const g = +P.settings.bsec || 3;
    if (n.b - (s.b + g) >= 0.5) n.a = s.b + g; else s.b = Math.max(s.a + 0.5, n.a - g);
  }
  function deletePicked() {
    if (!picks.size) return;
    remember();
    const gone = new Set([...picks].filter((k) => k.endsWith(":shot")).map((k) => k.split(":")[0]));
    for (const k of picks) if (k.endsWith(":bridge")) { const sh = P.shots.find((x) => x.id === k.split(":")[0]); if (sh && !gone.has(sh.id)) closeGap(sh); }
    P.shots = P.shots.filter((x) => !gone.has(x.id));
    if (sel && (gone.has(sel.id) || picks.has(`${sel.id}:${sel.kind}`))) { sel = null; document.body.classList.remove("cardon"); }
    picks.clear(); $("hint").style.display = P.shots.length ? "none" : ""; sizeTimeline(); changed();
  }
  function pick(p, shift) {
    const k = keyOf(p);
    if (shift && anchor) {   // a shift-click takes everything from the anchor to here, shots and bridges alike
      const keys = lay.pieces.map(keyOf), i = keys.indexOf(anchor), j = keys.indexOf(k);
      if (i >= 0 && j >= 0) { picks = new Set(keys.slice(Math.min(i, j), Math.max(i, j) + 1)); return; }
    }
    if (!picks.has(k)) picks = new Set([k]);
    anchor = k;
  }
  // a double-click is two clicks on the same piece within 400 ms; the browser's own dblclick never fires here,
  // because a click redraws the strip and the second click lands on a new element
  function clicked(p) {
    const k = keyOf(p), now = Date.now();
    if (lastClick.key === k && now - lastClick.t < 400) { sel = { id: p.owner.id, kind: p.kind }; lastClick = { key: null, t: 0 }; openCard(); }
    else lastClick = { key: k, t: now };
  }

  // make a shot: drag across empty lane
  lane.addEventListener("mousedown", (ev) => {
    if (ev.target !== lane || !an) return;
    if (!ev.shiftKey && picks.size) { picks.clear(); drawLane(); }
    const a0 = tAt(ev), ghost = $("ghost"); let b0 = a0;
    ghost.style.display = "block";
    const mv = (e) => {
      b0 = tAt(e);
      if (Math.abs(b0 - a0) > MAXS) b0 = a0 + Math.sign(b0 - a0) * MAXS;
      let [l, r] = [snap(Math.min(a0, b0), "a"), snap(Math.max(a0, b0), "b")];
      if (r - l > MAXS) { if (b0 < a0) l = r - MAXS; else r = l + MAXS; }
      if (r < l) r = l; ghost.style.left = l * pxs + "px"; ghost.style.width = (r - l) * pxs + "px";
      const f = MV.fitLen(Math.round((r - l) * MV.FPS));
      ticks(null, "grid");
      tip(e, `New shot <b>${(f / MV.FPS).toFixed(1)} s</b> · ${fmt(l)} – ${fmt(r)}` + (r - l >= MAXS - 0.01 ? ` <span class="dim">15 s is the most H3 makes in one shot</span>` : ""));
    };
    const up = () => {
      document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); ghost.style.display = "none"; tip(); ticks();
      let [a, b] = [snap(Math.min(a0, b0), "a"), snap(Math.max(a0, b0), "b")];
      if (b - a > MAXS) { if (b0 < a0) a = b - MAXS; else b = a + MAXS; }
      if (b - a < 0.5) return;
      for (const s of P.shots) { if (s.a < b && s.b > a) { if (s.a >= a) b = s.a; else a = s.b; } }   // never over another shot
      if (b - a < 0.5) return;
      remember();
      const prev = sorted().filter((s) => s.b <= a).pop();
      const shot = { id: uid(), a, b, text: "", cast: P.cast.map((c) => c.id), set: P.sets[0] ? P.sets[0].id : null,
                     sing: P.cast[0] ? [P.cast[0].id] : [], bridge: { text: "", sing: P.cast[0] ? [P.cast[0].id] : [], hold: 5 } };
      P.shots.push(shot); $("hint").style.display = "none";
      picks = new Set([`${shot.id}:shot`]); anchor = `${shot.id}:shot`;
      sel = { id: shot.id, kind: "shot" }; openCard(); changed();
    };
    document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
  });

  function drawLane() {
    lane.querySelectorAll(".pc").forEach((n) => n.remove());
    const nameOf = (id) => ([...P.cast, ...P.sets].find((e) => e.id === id) || {}).name || "?";
    lay.pieces.forEach((p, j) => {
      const s = p.owner, isShot = p.kind === "shot";
      const d = isShot ? s : (s.bridge || {});
      const box = el("div", { className: `pc ${p.kind}` + (picks.has(keyOf(p)) ? " sel" : "") + (C && C.tight[j] ? " warn" : "") });
      box.style.left = p.songA * pxs + "px"; box.style.width = Math.max(4, p.frames / MV.FPS * pxs) + "px";
      const who = (d.sing || []).map(nameOf).join(", ");
      box.innerHTML = `<div class="t">${isShot ? "Shot " + p.index : "Bridge"} <span class="dim">${(p.frames / MV.FPS).toFixed(1)}s</span></div>` +
        `<div class="m">${esc(d.text || (isShot ? "double-click to say what happens" : ""))}</div>` + (C && C.words[j] ? `<div class="m">♪ ${esc(who || "nobody singing")}</div>` : "");
      box.title = "Double-click to edit · shift-click to select a block · Delete removes · Ctrl+Z undoes";
      if (isShot) box.append(el("div", { className: "eg l" }), el("div", { className: "eg r" }));
      box.onmousedown = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const edge = isShot && ev.target.classList.contains("l") ? "a" : isShot && ev.target.classList.contains("r") ? "b" : null;
        if (edge) { picks = new Set([keyOf(p)]); anchor = keyOf(p); return dragShot(ev, s, edge, p); }
        pick(p, ev.shiftKey); drawLane();
        dragShot(ev, s, "move", p);
      };
      lane.append(box);
    });
    // hard cuts between shots
    sorted().forEach((s, i, all) => { if (all[i + 1] && MV.touching(s, all[i + 1])) { const c = el("div", { className: "pc cut", title: "Hard cut" }); const p = lay.pieces.find((q) => q.owner === s && q.kind === "shot"); if (p) { c.style.left = p.songB * pxs + "px"; lane.append(c); } } });
  }

  // The take's ruler, shown while anything is dragged. Every piece starts on the first shot's start plus a multiple of
  // 17 frames (bridges keep that; a hard cut shifts it by the 5 frames the shot before it ends past a notch), so the
  // notches are one ruler for the whole take, carried on to the end of the view for shots not made yet. Dragging the
  // first shot slides the whole ruler. A shot's end lands 5 frames past a notch: dragging an end shows those instead.
  function ticks(s, what) {
    tl.querySelectorAll(".tick").forEach((n) => n.remove());
    if (what === undefined || !lay.pieces.length) return;
    const F = MV.FPS, v0 = (wrap.scrollLeft / pxs - lay.T0) * F, v1 = ((wrap.scrollLeft + wrap.clientWidth) / pxs - lay.T0) * F;
    const mark = (f, cls) => { if (f < v0 || f > v1 || f < 0) return; const k = el("div", { className: "tick " + cls }); k.style.left = (lay.T0 + f / F) * pxs + "px"; tl.append(k); };
    if (what === "b" && s) {
      const p = lay.pieces.find((q) => q.owner === s && q.kind === "shot");
      if (p) for (let f = p.start + 22; f <= p.start + 362; f += 17) mark(f, "end");
      return;
    }
    const anchors = [0];
    lay.pieces.forEach((p, j) => { if (j && p.kind === "shot" && lay.pieces[j - 1].kind === "shot") anchors.push(p.start); });
    anchors.forEach((a, i) => {
      const until = i + 1 < anchors.length ? anchors[i + 1] : v1;
      for (let f = a + 17 * Math.max(0, Math.ceil((v0 - a) / 17)); f < until && f <= v1; f += 17) mark(f, "");
    });
  }
  // the label that rides with the pointer while dragging: the lengths as the engine will make them
  function tip(e, html) {
    const t = $("dragtip");
    if (!html) { t.style.display = "none"; t.innerHTML = ""; return; }
    t.innerHTML = html; t.style.display = "block";
    t.style.left = Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8) + "px"; t.style.top = (e.clientY + 18) + "px";
  }
  function pieceSizes(s) {
    const sec = (p) => (p.frames / MV.FPS).toFixed(1) + " s";
    const j = lay.pieces.findIndex((p) => p.owner === s && p.kind === "shot"); if (j < 0) return "";
    const p = lay.pieces[j], before = lay.pieces[j - 1], after = lay.pieces[j + 1];
    let h = `Shot ${p.index} <b>${sec(p)}</b> · ${fmt(p.songA)} – ${fmt(p.songB)}`;
    if (before) h += before.kind === "bridge" ? ` · bridge before ${sec(before)}` : " · hard cut before";
    if (after) h += after.kind === "bridge" ? ` · bridge after ${sec(after)}` : " · hard cut after";
    return h;
  }
  // Drag a shot's edge to resize it, or drag any selected piece to move every selected shot together (a selected
  // bridge comes along with its shots). The group stops at the shots that aren't selected and at the song's ends.
  function dragShot(ev, s, what, p) {
    const start = tAt(ev), all = sorted();
    let group = what === "move" ? all.filter((x) => picks.has(`${x.id}:shot`)) : [s];
    if (what === "move" && !group.length) group = [];   // a lone bridge: nothing to move, it's a click
    const orig = new Map(group.map((x) => [x.id, [x.a, x.b]]));
    let lo = -Infinity, hi = Infinity;
    for (const x of group) {
      const i = all.indexOf(x), prev = all.slice(0, i).reverse().find((y) => !orig.has(y.id)), next = all.slice(i + 1).find((y) => !orig.has(y.id));
      lo = Math.max(lo, (prev ? prev.b : 0) - x.a); hi = Math.min(hi, (next ? next.a : (P.song.dur || 1e9)) - x.b);
    }
    let moved = false;
    const mv = (e) => {
      if (what === "move" && !group.length) return;   // a bridge alone doesn't move; its shots do
      const dt = tAt(e) - start; if (!moved && Math.abs(dt) * pxs <= 3) return;
      if (!moved) { moved = true; remember(); }
      // a few pixels from a neighbour clicks flush against it: touching is a hard cut, so it has to be easy to hit
      const mag = reach();
      if (what !== "move") {
        // an edge goes where it's dragged, up to the neighbour; past 15 s the other end comes along, so a full-length
        // shot slides instead of stopping
        const [a0, b0] = orig.get(s.id), wall = what === "a" ? a0 + lo : b0 + hi;
        if (what === "a") {
          let a = Math.max(wall, Math.min(snap(a0 + dt, "a"), b0 - 0.5)); if (a - wall < mag) a = wall;
          s.a = a; s.b = Math.min(b0, a + MAXS);
        } else {
          let b = Math.min(wall, Math.max(snap(b0 + dt, "b"), a0 + 0.5)); if (wall - b < mag) b = wall;
          s.b = b; s.a = Math.max(a0, b - MAXS);
        }
      } else if (group.length) {
        const lead = group[0], [la] = orig.get(lead.id);
        let d = Math.max(lo, Math.min(hi, snap(la + dt, "a") - la));
        if (d - lo < mag) d = lo; else if (hi - d < mag) d = hi;
        for (const x of group) { const [a0, b0] = orig.get(x.id); x.a = a0 + d; x.b = b0 + d; }
      }
      changed(); ticks(what === "move" ? group[0] : s, what === "move" ? "a" : what);
      tip(e, group.length > 1 ? `Moving ${group.length} shots · ${fmt(group[0].a)} – ${fmt(group[group.length - 1].b)}` : pieceSizes(group[0] || s));
    };
    const up = () => {
      document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); tip(); ticks();
      if (!moved) {
        if (!ev.shiftKey && what === "move") { picks = new Set([keyOf(p)]); anchor = keyOf(p); }
        if (!ev.shiftKey && document.body.classList.contains("cardon")) sel = { id: p.owner.id, kind: p.kind };
        clicked(p); changed();
      }
    };
    document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
  }

  // ---------------------------------------------------------------- a piece's card
  const cur = () => { if (!sel) return null; const s = P.shots.find((x) => x.id === sel.id); if (!s) return null;
                      if (sel.kind === "bridge") s.bridge ||= { text: "", sing: [], hold: 5 }; return { s, d: sel.kind === "shot" ? s : s.bridge }; };
  function openCard() { document.body.classList.add("cardon"); sizeTimeline(); drawCard(); setTimeout(() => $("ctext").focus(), 0); }
  $("cclose").onclick = () => { document.body.classList.remove("cardon"); sel = null; sizeTimeline(); changed(); };
  $("cdel").onclick = () => { const c = cur(); if (!c) return; remember(); if (sel.kind === "bridge") { closeGap(c.s); } else P.shots.splice(P.shots.indexOf(c.s), 1);
                              document.body.classList.remove("cardon"); sel = null; sizeTimeline(); changed(); };
  $("ctext").oninput = () => { const c = cur(); if (c) { c.d.text = $("ctext").value; changed(); } };
  $("ctake").oninput = () => { const c = cur(); if (c) { c.d.take = +$("ctake").value || null; changed(); } };
  $("chold").onchange = () => { const c = cur(); if (c) { c.d.hold = +$("chold").value; changed(); } };
  function chips(box, ids, on, cls, toggle) {
    box.innerHTML = "";
    for (const e of ids) { const c = el("span", { className: `chip ${cls}` + (on(e.id) ? " on" : ""), textContent: e.name || "(no name)" }); c.onclick = () => { toggle(e.id); changed(); }; box.append(c); }
    if (!ids.length) box.append(el("span", { className: "dim sm", textContent: cls === "set" ? "No places yet." : "No cast yet." }));
  }
  function drawCardChips() {
    const c = cur(); if (!c) return;
    const isShot = sel.kind === "shot";
    $("cwho").style.display = isShot ? "" : "none";
    if (isShot) {
      chips($("ccast"), P.cast, (id) => (c.s.cast || []).includes(id), "", (id) => { const l = c.s.cast ||= []; l.includes(id) ? l.splice(l.indexOf(id), 1) : l.push(id); });
      chips($("cset"), P.sets, (id) => c.s.set === id, "set", (id) => { c.s.set = c.s.set === id ? null : id; });
    }
    chips($("csing"), P.cast, (id) => (c.d.sing || []).includes(id), "sing", (id) => { const l = c.d.sing ||= []; l.includes(id) ? l.splice(l.indexOf(id), 1) : l.push(id); });
  }
  let cardShows = null;
  function drawCard() {
    const c = cur();
    if (!c) { if (document.body.classList.contains("cardon")) document.body.classList.remove("cardon"); return; }
    const isShot = sel.kind === "shot", j = lay.pieces.findIndex((p) => p.owner === c.s && p.kind === sel.kind), p = lay.pieces[j];
    $("ctitle").textContent = isShot ? `Shot ${p ? p.index : ""}` : `Bridge after shot ${p ? p.index : ""}`;
    $("cdel").textContent = isShot ? "Delete" : "Make it a hard cut";
    $("cwhen").textContent = p ? `${fmt(p.songA)} – ${fmt(p.songB)} of the song · ${p.frames} frames (${(p.frames / MV.FPS).toFixed(1)} s)` : "";
    // the box always shows the piece the card is on; it is only left alone while you're typing in that same piece
    const showing = `${sel.id}:${sel.kind}`;
    if (cardShows !== showing || document.activeElement !== $("ctext")) { $("ctext").value = c.d.text || ""; cardShows = showing; }
    $("ctake").value = c.d.take || "";
    $("choldrow").style.display = !isShot && P.settings.bmethod === "mask" ? "" : "none";
    $("chold").value = String(c.d.hold || 5);
    $("csung").textContent = C && j >= 0 && C.words[j] ? C.words[j] : "No words are sung in this piece.";
    const all = sorted(), i = all.indexOf(c.s), join = $("cjoin"); join.innerHTML = "";
    if (isShot && all[i + 1]) {
      const cut = MV.touching(c.s, all[i + 1]);
      const b = el("button", { className: "sm", textContent: cut ? "Put a bridge after this shot" : "Hard cut after this shot instead of a bridge" });
      b.onclick = () => { remember(); cut ? openGap(c.s) : closeGap(c.s); changed(); };
      join.append(el("div", { className: "note", textContent: cut ? "This shot and the next touch, so it's a hard cut. Pull them apart for a bridge." : "There's a gap after this shot, so a bridge fills it. Push the next shot up against this one for a hard cut." }));
      join.append(b);
    }
    drawCardChips();
  }

  // ---------------------------------------------------------------- what goes to H3
  function drawWords() {
    const box = $("words");
    if (!C || !lay.pieces.length) { box.className = "note"; box.textContent = "Make a shot to see the words."; return; }
    box.className = "";
    const notes = [...lay.notes, ...C.notes];
    box.innerHTML = (notes.length ? `<div class="note bad" style="margin-bottom:6px">${notes.map(esc).join("<br>")}</div>` : "") +
      `<div class="note">${lay.pieces.length} pieces, ${(lay.total / MV.FPS).toFixed(1)} s of video from ${fmt(lay.T0)} in the song.</div>` +
      `<h4>Prompt</h4><pre>${esc(C.prompt)}</pre><h4>Storyboard</h4><pre>${esc(C.storyboard)}</pre>` +
      `<h4>Media</h4><pre>${esc(C.media.map((m, i) => m.kind === "audio" ? `sound 1: ${m.name}, ${fmt(m.trim.start)} – ${fmt(m.trim.end)}` : `picture ${i + 1}: ${m.name}`).join("\n") + (C.picks.length ? `\nRefMods: ${C.picks.map((p) => p.visual.file).join(", ")} (looks only)` : ""))}</pre>`;
  }

  // ---------------------------------------------------------------- queueing
  async function go(mode) {
    if (!C || !lay.pieces.length) return status("Make a shot first.", "bad");
    if (!P.song.file) return status("The song hasn't reached Comfy yet.", "bad");
    if (!P.settings.base) return status("Pick a run to take the model and settings from.", "bad");
    const rep = $("report"); rep.className = ""; rep.innerHTML = "";
    try {
      const base = await MV.baseSettings(P.settings.base);
      if (!base) return status("That run has no saved settings to start from; pick another.", "bad");
      status(mode === "plan" ? "Asking the Royale to plan it…" : "Queued. Rendering…");
      const id = await MV.queue(P, C, base, mode);
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        const r = await MV.wait(id);
        if (!r.done) continue;
        if (r.error) { rep.className = "bad"; rep.innerHTML = `<h4>Refused</h4><pre>${esc(r.error)}</pre>`; status("The Royale refused it; the reason is below.", "bad"); return; }
        const m = /page: (\/h3royale\?run=\S+)/.exec(r.text || "");
        rep.innerHTML = `<h4>${mode === "plan" ? "The Royale's plan" : "Done"}</h4>` + (m ? `<div class="note"><a href="${m[1]}" target="_blank">Open it on the results page</a></div>` : "") + `<pre>${esc(r.text || "(no report)")}</pre>`;
        status(mode === "plan" ? "Planned: nothing was rendered." : "Rendered.", "good"); return;
      }
    } catch (e) { status(e.message, "bad"); }
  }
  $("plan").onclick = () => go("plan");
  $("render").onclick = () => go("run");

  // ---------------------------------------------------------------- projects
  // One project per file in Comfy's user folder. A project is first written once it has something in it (a song
  // picked); after that every change is saved a second later, or only on Save with auto-save off.
  let savedAs = null, saving = false, loading = false, autosave = localStorage.getItem(KEY + ".autosave") !== "0";
  const asJSON = () => JSON.stringify(P);
  const isEmpty = () => !P.song.file && !P.song.title && !P.song.artist && !P.shots.length && !P.cast.length && !P.sets.length && !P.look;
  const dirty = () => !loading && !isEmpty() && asJSON() !== savedAs;
  async function saveNow() {
    if (isEmpty() || saving) return;
    saving = true;
    const mine = P; P.created ||= Date.now(); P.edited = Date.now();
    const s = asJSON();
    try { await MV.saveProject(mine); if (P === mine) savedAs = s; localStorage.setItem(KEY + ".current", mine.id); }
    catch (e) { status("Couldn't save the project in Comfy: " + e.message, "bad"); }
    saving = false; projState();
  }
  function projState() {
    const d = dirty();
    $("pname").textContent = isEmpty() ? "New project" : MV.projectName(P);
    $("pstate").className = "note" + (d && !autosave ? " due" : "");
    $("pstate").textContent = isEmpty() ? "starts when you pick a song" : d ? (autosave ? "saving…" : "not saved") : "saved";
    $("psave").className = "sm" + (d ? " due" : ""); $("psave").disabled = !d;
    $("pdup").disabled = isEmpty();
  }
  setInterval(() => { if (autosave && dirty()) saveNow(); else projState(); }, 1000);
  window.addEventListener("beforeunload", (ev) => { if (dirty()) { ev.preventDefault(); ev.returnValue = ""; } });
  $("pauto").checked = autosave;
  $("pauto").onchange = () => { autosave = $("pauto").checked; localStorage.setItem(KEY + ".autosave", autosave ? "1" : "0"); projState(); };
  $("psave").onclick = () => saveNow();

  async function leave() {   // true when the open project can be left: saved, or the user says to drop the changes
    if (!dirty()) return true;
    if (autosave) { await saveNow(); return !dirty(); }
    return confirm(`"${MV.projectName(P)}" has changes that aren't saved. Leave it without saving them?`);
  }
  async function switchTo(next) {
    player.pause(); from = 0; an = null; beatT = [];
    undo.length = 0; picks.clear(); anchor = null; sel = null; allVersions = false; document.body.classList.remove("cardon");
    for (const id of ["aufrom", "auto", "autext"]) $(id).value = "";
    $("songfile").value = ""; $("songnote").textContent = ""; $("report").innerHTML = ""; $("report").className = ""; status("");
    $("plist").classList.remove("on");
    P = Object.assign(blank(), next);
    loading = true;   // opening a project isn't a change to it
    try { await restore(); } finally { loading = false; }
    savedAs = isEmpty() ? null : asJSON(); projState();
    if (!isEmpty()) localStorage.setItem(KEY + ".current", P.id);
  }
  async function openProject(id) {
    if (id === P.id) return $("plist").classList.remove("on");
    if (!(await leave())) return;
    try { await switchTo(await MV.loadProject(id)); } catch (e) { status("Couldn't open that project: " + e.message, "bad"); }
  }
  $("pnew").onclick = async () => { if (await leave()) { await switchTo(blank()); localStorage.removeItem(KEY + ".current"); } };
  $("pdup").onclick = async () => {
    if (isEmpty() || !(await leave())) return;
    const d = JSON.parse(asJSON());
    Object.assign(d, { id: newId(), shots: [], created: 0, edited: 0 });
    d.settings.name = MV.projectName(P) + " (copy)";
    await switchTo(d); await saveNow();
    status("A copy with an empty timeline. The original is in Open.", "good");
  };
  $("popen").onclick = async () => {
    const box = $("plist");
    if (box.classList.toggle("on") === false) return;
    box.innerHTML = `<div class="note">Looking…</div>`;
    let list = [];
    try { list = await MV.projects(); } catch (e) { box.innerHTML = `<div class="note bad">Couldn't list the projects: ${esc(e.message)}</div>`; return; }
    box.innerHTML = "";
    if (!list.length) box.innerHTML = `<div class="note">No saved projects yet.</div>`;
    for (const p of list) {
      const when = p.edited ? new Date(p.edited).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
      const row = el("div", { className: "pj" + (p.id === P.id ? " cur" : ""), title: "Open this project" });
      row.innerHTML = `<div><b>${esc(p.name)}</b><span class="note">${esc(when)} · ${p.shots} shot${p.shots === 1 ? "" : "s"}</span></div>`;
      const x = el("button", { className: "x", textContent: "✕", title: "Delete this project" });
      x.onclick = async (ev) => {
        ev.stopPropagation();
        if (!confirm(`Delete "${p.name}"? This can't be undone.`)) return;
        if (p.id === P.id) loading = true;   // so it isn't saved again on the way out
        try { await MV.deleteProject(p.id); } catch (e) { loading = false; return status("Couldn't delete it: " + e.message, "bad"); }
        row.remove();
        if (p.id === P.id) { loading = false; savedAs = asJSON(); const rest = list.filter((q) => q.id !== p.id); localStorage.removeItem(KEY + ".current");
          if (rest[0]) await openProject(rest[0].id); else await switchTo(blank()); }
      };
      row.append(x); row.onclick = () => openProject(p.id);
      box.append(row);
    }
  };

  $("fold").onclick = () => { const on = $("side").classList.toggle("collapsed"); localStorage.setItem(KEY + ".fold", on ? "1" : ""); sizeTimeline(); };
  if (localStorage.getItem(KEY + ".fold")) $("side").classList.add("collapsed");

  // ---------------------------------------------------------------- start
  async function restore() {
    for (const x of P.shots) if (x.b - x.a > MAXS) x.b = x.a + MAXS;
    $("artist").value = P.song.artist || ""; $("title").value = P.song.title || ""; $("lang").value = P.song.lang || "en"; songTitle();
    $("look").value = P.look || ""; $("seed").value = P.settings.seed || 2007; $("bmethod").value = P.settings.bmethod || "mask";
    $("bsec").value = P.settings.bsec || 3; $("rname").value = P.settings.name || "";
    if (!P.settings.base && runList[0]) P.settings.base = runList[0].id;
    $("base").value = P.settings.base;
    $("hint").className = ""; $("hint").style.display = ""; $("hint").textContent = "Pick a song to start (Song, on the left).";
    drawEntities(); drawVersions(); drawLyrics(); offText();
    if (P.song.file) {
      try { await loadSong(await (await fetch(MV.viewURL(P.song.file))).arrayBuffer()); } catch (e) { $("songnote").textContent = "The song isn't in Comfy's input folder any more; load it again."; sizeTimeline(); changed(); }
    } else { sizeTimeline(); changed(); }
  }
  (async () => {
    try { refmodList = await MV.refmods(); } catch (e) { refmodList = []; }
    try {
      runList = await MV.runs();
      for (const r of runList.slice(0, 40)) $("base").append(el("option", { value: r.id, textContent: (r.name || r.id).slice(0, 60) }));
    } catch (e) { status("Couldn't list the Royale's runs: " + e.message, "bad"); }
    const old = localStorage.getItem(KEY);   // the page used to keep one project in the browser
    if (old) {
      try { const o = Object.assign(blank(), JSON.parse(old)); if (o.song.file || o.shots.length) { await MV.saveProject(o); localStorage.setItem(KEY + ".current", o.id); } localStorage.removeItem(KEY); }
      catch (e) { status("Couldn't move the project this browser kept into Comfy: " + e.message, "bad"); }
    }
    let start = null;
    try {
      const list = await MV.projects(), want = localStorage.getItem(KEY + ".current");
      const pick = list.find((p) => p.id === want) || list[0];
      if (pick) start = await MV.loadProject(pick.id);
    } catch (e) { status("Couldn't open the last project: " + e.message, "bad"); }
    await switchTo(start || blank());
  })();
})();

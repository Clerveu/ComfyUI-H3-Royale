// The storyboard page (royale_page/storyboard.html): a film as shots, joins and cards.
// The project is the master and is kept as data (one file in Comfy's user folder). The page writes the storyboard
// text from it (compile), asks the node pack what each piece would be sent (/h3royale/sb/plan), queues runs of the
// Royale node, and keeps a clip of every take a block gets (/h3royale/sb/keep).
// Every block has an id and its own seed; every setting of a block is a stored value, never implied.
(() => {
  "use strict";
  const FPS = 24, GRID = Array.from({ length: 21 }, (_, k) => 17 * (k + 1) + 5);   // the lengths H3 makes: 22 ... 362
  const PDIR = "h3_storyboard", TPL_FILE = "h3_royale_templates.json";
  const pref = H3P.pref;   // the person's own settings (Settings), kept in Comfy: prefs.js
  const KINDS = [["person", "Characters"], ["place", "Places"], ["thing", "Things"], ["look", "Looks"], ["camera", "Cameras"], ["summary", "Summaries"],
                 ["soundscape", "Soundscapes"], ["music", "Music (described)"], ["sound", "Sound files"], ["video", "Videos"], ["picture", "Pictures"], ["lora", "LoRAs"]];
  const isWords = (c) => ["look", "camera", "summary", "soundscape", "music"].includes(c.kind);   // a card that is only words
  const isFile = (c) => c.kind === "sound" || c.kind === "video";   // a card that is a file; what it is for is said on each bar
  const isLora = (c) => c.kind === "lora";   // a LoRA, on its own bars or going with a card
  const isSubject = (c) => c.kind === "person" || c.kind === "place" || c.kind === "thing";
  // H3's four levels of keeping something, in everyday words
  const LEVELS = [["fully_preserved", "all of it"], ["partially_preserved", "part of it"], ["attribute_transfer", "its qualities, given to something else"], ["weak_reference", "only a loose likeness"]];
  const JOBS = ["reference generation", "video editing", "video continuation", "audio reuse", "audio reference"];
  // ready-made moves for a camera card, in the movement terms of H3's own guide; they go in as text to change
  const MOVES = [["Static", "The camera holds a static shot."], ["Push in", "The camera pushes in at slow speed."], ["Pull out", "The camera pulls out at slow speed."],
                 ["Pan left", "The camera pans left at slow speed."], ["Pan right", "The camera pans right at slow speed."], ["Truck left", "The camera trucks left at slow speed."],
                 ["Truck right", "The camera trucks right at slow speed."], ["Tilt up", "The camera tilts up at slow speed."], ["Tilt down", "The camera tilts down at slow speed."],
                 ["Arc", "The camera moves in a slow arc around the subject."], ["Tracking", "The camera follows the subject in a tracking shot."], ["Handheld", "The camera shakes slightly."]];
  // settings the page sets itself on every run, so they aren't on its settings page
  // words the storyboard text uses, which can't be a card's name (storyboard.RESERVED)
  const RESERVED = { has: (n) => WORDS_TAKEN.has(n) || /^keystone\d+$/.test(n) };   // keystone3: shot 3's keystone
  const WORDS_TAKEN = new Set(["beat", "still", "place", "look", "person", "thing", "soundscape", "music", "summary", "task", "sound", "song", "image", "video", "audio", "take", "seed", "solo",
                            "hold", "redraw", "keystone", "pin", "copy", "roll", "mix", "source", "start", "keep", "first", "last", "frame", "is", "voice",
                            "steps", "sampler", "scheduler", "shift", "lora", "guide", "edit", "continue", "mask", "loop", "trim", "eta", "noise",
                            "speed", "freeze", "fade", "dissolve", "volume", "reverse", "mute", "draft", "colour", "anchor"]);
  const OWN = new Set(["name", "seed", "arms", "seeds_per_arm", "mode", "shots", "_arms_view", "_seed_after"]);
  // not on the settings page: the page's own, and what every block says for itself (length, hold, seed)
  const HIDE = new Set([...OWN, "keystone", "shot_seconds", "bridge_seconds", "bridge_hold", "same_seed", "upscale_pass"]);
  // the Royale box's own ways to what cards, bars and pictures on frames do here: not shown, and off in every run,
  // whatever a template made on the box says
  const NODES = { pins: [], place: false, place_prompt: "", place_seed: -1, more_places: [], ref_file: { file: "", start: 0, end: 0 }, audio: "auto", source_file: { file: "", start: 0, end: 0 }, audio_2: "auto", source: "", lock: "" };
  for (const k of Object.keys(NODES)) HIDE.add(k);
  // settings that change no piece (so a block rendered before stays rendered)
  const FREE = new Set([...OWN, "sound", "volume", "frame_labels", "bridge_color"]);
  // of those, the ones that change the clip a take is kept from (labels drawn on it, its sound, colour across a join):
  // a take is current only with the values it was kept with
  const KEPT = ["sound", "volume", "frame_labels", "bridge_color"];
  // how finishing is done: the upscale pass's own settings. A finished take is finished with these; a change marks it
  // as needing finishing again and leaves drafts alone. Renders are drafts: the pass's tick is the page's, not on its settings page
  const UPS = ["upscaler", "upscale_model", "upscale_megapixels", "upscale_steps", "upscale_denoise"];

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") e.className = v; else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e[k] = v; else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const newSeed = () => Math.floor(Math.random() * 900000000) + 1000;
  const nearestLen = (f) => GRID[Math.max(0, Math.min(GRID.length - 1, Math.round((f - 5) / 17) - 1))];
  // a time as Settings shows it: seconds (5.2 s), frames (124f) or timecode (00:05:04, minutes, seconds, frames)
  const tcOf = (f) => { f = Math.max(0, Math.round(f)); const s = Math.floor(f / FPS), h = Math.floor(s / 3600), p2 = (n) => String(n).padStart(2, "0");
    return (h ? h + ":" : "") + p2(Math.floor(s / 60) % 60) + ":" + p2(s % 60) + ":" + p2(f % FPS); };
  const secs = (f) => (pref["sb.time"] === "f" ? Math.round(f) + "f" : pref["sb.time"] === "tc" ? tcOf(f) : (f / FPS).toFixed(1) + " s");
  // the page's layout, kept in this browser: the panels' sizes, which are folded, each lane's height, hide shy rows
  const LAY0 = { binW: 230, inspW: 330, tlH: null, bin: false, insp: false, tl: false, lanes: {}, hideShy: false };
  const lay = Object.assign({}, LAY0, (() => { try { return JSON.parse(localStorage.getItem("h3sb.layout")) || {}; } catch (e) { return {}; } })());
  lay.lanes = Object.assign({}, lay.lanes);
  const keepLay = () => localStorage.setItem("h3sb.layout", JSON.stringify(lay));
  // the toolset, kept in this browser with the layout: basic folds the advanced (2) and expert (3) controls of each
  // panel into one Advanced fold at its bottom and leaves the timeline's advanced handles off; full shows everything.
  // Only what is shown: nothing about the film, what it is sent or what it renders depends on it. Basic hides ways to
  // add or set things, never what is already set
  const basic = () => lay.tools === "basic";
  const tier = (n, ...els) => { for (const e of els.flat()) if (e && e.dataset) e.dataset.tier = n; return els.flat(); };
  const KTIER = { summary: 2, picture: 3, lora: 3 };   // the kinds of card + New offers in basic: the rest
  const USE_TIER = { own: 3, guide: 3 };   // what a sound's or a video's bar is for, likewise
  const oneLine = (t) => (t || "").replace(/\s*\n\s*/g, " ").trim();
  const hash = (v) => { let h = 2166136261; const s = JSON.stringify(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  // A picture, a person's video or a voice is its file and how the media loader is to set it up, in one string:
  // the file, then after a "?" (no Windows file name has one) rotate (quarter turns), mirror, crop (x,y,w,h, 0..1 of
  // the turned picture or the frame), size (a picture's long edge cap), trim (from,to in seconds; 0 = its end).
  // The same file set up two ways is two items. It goes wherever the file goes: tiles, bars, pins, the library.
  const refFile = (r) => { const s = String(r || ""), i = s.lastIndexOf("?"); return i >= 0 && /^(?:rotate|mirror|crop|size|trim)=/.test(s.slice(i + 1)) ? s.slice(0, i) : s; };
  const refSet = (r) => {
    const s = String(r || ""), f = refFile(s), out = {};
    if (f.length < s.length) for (const kv of s.slice(f.length + 1).split("&")) {
      const [k, v] = kv.split("="), n = String(v || "").split(",").map(Number);
      if (k === "rotate") out.rotate = n[0] || 0; else if (k === "mirror") out.mirror = true; else if (k === "size") out.size = n[0] || 0;
      else if (k === "crop" && n.length === 4) out.crop = { x: n[0], y: n[1], w: n[2], h: n[3] }; else if (k === "trim") out.trim = { start: n[0] || 0, end: n[1] || 0 };
    }
    return out;
  };
  const mkRef = (file, s) => {
    const q = [], r = ((+s.rotate || 0) % 360 + 360) % 360, c = s.crop, t = s.trim;
    if (r) q.push("rotate=" + r);
    if (s.mirror) q.push("mirror=1");
    if (c && !(c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.999 && c.h >= 0.999)) q.push("crop=" + [c.x, c.y, c.w, c.h].map((x) => +(+x).toFixed(4)).join(","));
    if (+s.size) q.push("size=" + +s.size);
    if (t && (+t.start || +t.end)) q.push("trim=" + +(+t.start || 0).toFixed(2) + "," + +(+t.end || 0).toFixed(2));
    return refFile(file) + (q.length ? "?" + q.join("&") : "");
  };
  // what the media loader's list says for it: its own keys (rotate, mirror, crop, resize, trim)
  const loaderSet = (s) => Object.assign({}, s.rotate ? { rotate: s.rotate } : {}, s.mirror ? { mirror: true } : {}, s.crop ? { crop: s.crop } : {}, s.size ? { resize: s.size } : {},
                                         s.trim && (s.trim.start || s.trim.end) ? { trim: { start: +s.trim.start || 0, end: +s.trim.end || null } } : {});
  const refItem = (kind, r) => Object.assign({ kind, file: refFile(r), name: refFile(r).split("/").pop(), enabled: true }, loaderSet(refSet(r)));
  const viewURL = (name) => { name = refFile(name); const i = name.lastIndexOf("/"); return `/view?type=input&filename=${encodeURIComponent(name.slice(i + 1))}&subfolder=${encodeURIComponent(i < 0 ? "" : name.slice(0, i))}`; };
  // a picture as H3 is handed it (the media loader's own reader turns, mirrors, crops and caps it); w: shown at most that wide
  const picURL = (r, w) => {
    const s = refSet(r);
    if (!s.rotate && !s.mirror && !s.crop && !s.size) return viewURL(r);
    const q = new URLSearchParams({ file: refFile(r) });
    if (s.rotate) q.set("rotate", s.rotate); if (s.mirror) q.set("mirror", "1"); if (s.crop) q.set("crop", [s.crop.x, s.crop.y, s.crop.w, s.crop.h].join(","));
    if (s.size) q.set("size", s.size); if (w) q.set("w", w);
    return "/h3royale/sb/pic?" + q;
  };
  const sameFile = (a, b) => refFile(a) === refFile(b);
  const clipLook = (r) => {   // a video's tile style: its crop and mirror, as H3 is handed it
    const s = refSet(r), c = s.crop, out = [];
    if (c) { const l = s.mirror ? 1 - c.x - c.w : c.x; out.push(`object-view-box:inset(${c.y * 100}% ${(1 - l - c.w) * 100}% ${(1 - c.y - c.h) * 100}% ${l * 100}%)`); }
    if (s.mirror) out.push("transform:scaleX(-1)");
    return out.join(";") || null;
  };
  async function getJSON(url, opts) {
    const r = await fetch(url, Object.assign({ cache: "no-store" }, opts));
    if (!r.ok) { let m = `${r.status}`; try { const j = await r.json(); m = (j.error && (j.error.message || j.error)) || JSON.stringify(j).slice(0, 600); } catch (e) {} throw new Error(m); }
    return r.json();
  }
  const post = (url, body) => getJSON(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  // ---------------------------------------------------------------- state
  let P = null;                       // the project
  let sel = { type: null, ids: [] };  // what is selected: shot / join / card / use
  let plan = { pieces: [], refs: [], notes: [], error: null };
  let sigs = new Map();               // block ref -> what it would be rendered from, as one short name
  let job = null;                     // the render in the queue
  let roll = null;                    // new takes of one block, one run after another: { ref, n, k, fresh }
  let undo = [];
  let lastL = null;                   // the timeline as last drawn (layout)
  let panel = null;                   // the Royale box's own list of settings
  let agent = null;                   // the page as an agent works it (agent.js)

  // a join has an id of its own (a film's first joins took their shot's), so its takes go with it when shots move
  const sref = (sh) => "s:" + sh.id, jref = (sh) => "j:" + ((sh.join && sh.join.id) || sh.id);
  const shotOf = (ref) => { const k = ref.slice(2); return ref[0] === "j" ? P.shots.find((s) => ((s.join && s.join.id) || s.id) === k) : P.shots.find((s) => s.id === k); };
  const blockOf = (ref) => { const s = shotOf(ref); return !s ? null : ref[0] === "s" ? s : s.join; };
  const takesOf = (ref) => P.takes[ref] || (P.takes[ref] = []);
  const picked = (ref) => takesOf(ref).find((t) => t.id === P.picks[ref]) || null;
  let startFor = null;   // the card whose starting choices (startOf) are being drawn: it can be one that is in no film yet
  const cardOf = (id) => (startFor && startFor.id === id ? startFor : P.cards.find((c) => c.id === id));
  const cardName = (c) => { const b = c.of && cardOf(c.of); return b ? `${b.name}.${c.name}` : c.name; };
  // A block's length is what it is on screen (len): a shot's own frames, a flow's own. What H3 renders (frames, what the
  // text says) is worked out from it. A flow holds the last frames of the shot before (armIn) and the first of the shot
  // after (armOut): those are the shots' own frames, made from their words, and they are on the shots' blocks. What the
  // flow draws itself is its block: the end of the shot before drawn again (redraw), then its own frames. So a shot before
  // a flow renders its length and the redraw; a flow renders its length and both holds.
  const newJoin = () => { const j = { id: uid(), kind: "flow", text: "", seed: newSeed(), ends: "both", ...holdPatch((P && P.flowHold) || 0) }; j.len = 63 + j.drop; j.frames = nearestLen(j.hin + j.len + j.hout); return j; };   // P.flowHold: the film's own way, 5 or 22 (HOLDS)
  const KEYF = () => !!P && P.settings.bridge_method === "keyframe";   // keyframe flows hold 5 of each shot and redraw nothing
  const armIn = (j) => (j.ends === "end" ? 0 : KEYF() ? 5 : +j.hin);
  const redraw = (j) => (j.ends === "end" || KEYF() ? 0 : +j.drop || 0);
  const armOut = (j) => (j.ends === "start" ? 0 : KEYF() ? 5 : +j.hout);
  const isFlow = (b) => !!b.kind;
  // a shot's join: to the next shot, or after the last one a flow back to shot 1 when the film loops
  const hasJoin = (k) => k >= 0 && (k < P.shots.length - 1 || (k === P.shots.length - 1 && !!P.loop));
  const loopJoin = () => (P.loop && P.shots.length ? P.shots[P.shots.length - 1].join : null);
  const flowAfter = (sh) => { const k = P.shots.indexOf(sh); return hasJoin(k) && sh.join.kind === "flow" ? sh.join : null; };
  const flowBefore = (sh) => { const k = P.shots.indexOf(sh); return k > 0 && P.shots[k - 1].join.kind === "flow" ? P.shots[k - 1].join : k === 0 ? loopJoin() : null; };
  const shotBefore = (j) => P.shots.find((s) => s.join === j);
  const lead = (sh) => { const j = flowAfter(sh); return j ? redraw(j) : 0; };   // what a shot renders past its last frame on screen: what the flow after redraws
  // a shot trimmed after rendering: frames off its start and its end that the film doesn't show (cut on both sides only)
  const cutA = (b) => (!isFlow(b) && b.trim ? +b.trim[0] || 0 : 0), cutB = (b) => (!isFlow(b) && b.trim ? +b.trim[1] || 0 : 0);
  // A block's rendered frames (what its kept clip holds) and what the film shows of them: a shot with a cut on both
  // sides can be trimmed, sped up or slowed (0.25x to 4x), reversed and frozen on its first or last frame; a fade
  // goes at a cut or the film's ends; a dissolve on a cut overlaps the two shots; volume on any block. All of it is
  // done after rendering, by the page's player as it plays and by the engine when it puts the film together
  const rawOn = (b) => (isFlow(b) ? b.frames - armIn(b) - armOut(b) : b.frames - lead(b));
  const spd = (b) => (!isFlow(b) && +b.speed && +b.speed !== 1 ? +b.speed : 1);
  const frz = (b) => (!isFlow(b) && b.frz ? [+b.frz[0] || 0, +b.frz[1] || 0] : [0, 0]);
  const fadeOf = (b) => (!isFlow(b) && b.fade ? [+b.fade[0] || 0, +b.fade[1] || 0] : [0, 0]);
  const disOf = (b) => (!isFlow(b) ? +b.dis || 0 : 0);   // a dissolve from the shot before, over this one's first frames
  const coreLen = (b) => { const k = rawOn(b) - cutA(b) - cutB(b), sp = spd(b); return sp !== 1 ? Math.max(1, Math.round(k / sp)) : k; };
  const onScreen = (b) => (isFlow(b) ? rawOn(b) : coreLen(b));   // a freeze holds a frame over the shot's own, its length the same
  const edited = (b) => !isFlow(b) && (cutA(b) || cutB(b) || spd(b) !== 1 || !!b.rev || frz(b)[0] || frz(b)[1]);   // needs a cut on both sides
  const gainOf = (b) => (b.mute ? 0 : Math.pow(10, (+b.vol || 0) / 20));
  const blockLen = (ref) => { const b = blockOf(ref); return !b ? 0 : !isFlow(b) ? rawOn(b) : b.kind === "flow" ? rawOn(b) : 0; };   // as rendered
  // a smooth join (auto) overlaps 22 frames of each shot: 5 of one too short to give 22 to every flow on it, and 5 of both
  // where 22 would make the flow longer than H3 goes. Worked out again with every change, until amounts are set by hand
  function autoHolds() {
    const roomy = (s) => { const nx = P.shots[P.shots.indexOf(s) + 1], n = (flowBefore(s) ? 1 : 0) + (flowAfter(s) ? 1 : 0); return s.len - disOf(s) - (nx && !flowAfter(s) ? disOf(nx) : 0) >= 22 * n; };
    P.shots.forEach((s, i) => { const j = s.join; if (!j || j.kind !== "flow" || !j.auto) return;
      j.hin = roomy(s) ? 22 : 5; j.hout = roomy(P.shots[i + 1] || P.shots[0]) ? 22 : 5; if (j.hin + j.len + j.hout > GRID[GRID.length - 1]) j.hin = j.hout = 5; });
  }
  function derive() {   // what H3 renders, from what is on screen
    autoHolds();
    for (const s of P.shots) { s.frames = nearestLen(s.len + lead(s)); const j = s.join; if (j && j.kind === "flow") j.frames = nearestLen(armIn(j) + j.len + armOut(j)); }
  }
  // the picture a shot is framed like
  const framePic = (sh) => ((sh.pins || []).find((p) => p.from || p.where === "start") || {}).file || null;
  // A keystone: a shot's first frame, locked out of sight at the start of later shots, so they open the way it did. What a
  // shot says of it (sh.keystone): "film", as the film's switch says (shot 1's; it leaves a shot framed like another picture
  // than shot 1 on its own: storyboard.py, keystone_wins), "off", or the id of the shot before it that it opens like. It
  // is a card in the list and on the timeline, called by its shot's number (P.keys: the shots made into one)
  const isKeyId = (v) => !!v && !["film", "on", "off"].includes(v);
  const keyFrom = (sh) => {   // the shot it opens like, or null
    const k = P.shots.indexOf(sh), v = k > 0 ? sh.keystone : "off";
    if (isKeyId(v)) { const j = P.shots.findIndex((s) => s.id === v); return j >= 0 && j < k ? P.shots[j] : null; }
    return v === "on" || (v !== "off" && !!P.settings.keystone && [null, framePic(P.shots[0])].includes(framePic(sh))) ? P.shots[0] : null;
  };
  const keyed = (sh) => !!keyFrom(sh);
  const keyNone = () => (P.settings.keystone ? "off" : "film");   // what a shot says when it is taken off one
  const keyName = (s) => "keystone" + (P.shots.indexOf(s) + 1), keyNo = (n) => +(/^keystone(\d+)$/i.exec(n) || [])[1] || 0;
  const keySrcs = () => { const on = new Set(P.shots.map(keyFrom)); return P.shots.filter((s) => on.has(s) || (P.keys || []).includes(s.id)); };
  const setKey = (sh, src) => { sh.keystone = src.id; P.keys = [...new Set([...(P.keys || []), src.id])]; };
  // one taken from elsewhere (an older take, a copy) that isn't before the shot in this film
  const keySane = (sh) => { if (isKeyId(sh.keystone) && !keyFrom(sh)) sh.keystone = keyNone(); };
  function putKey(id, shotIds) {   // onto shots after the one it comes from
    const src = P.shots.find((s) => s.id === id), k = P.shots.indexOf(src), on = P.shots.filter((s, n) => n > k && shotIds.includes(s.id));
    if (!src) return;
    if (!on.length) return say(`A shot can only open like one before it: drop ${keyName(src)} on a shot after shot ${k + 1}.`, true);
    return guarded(() => { for (const s of on) setKey(s, src); });
  }
  function removeKey(src) {
    edit(() => { const on = P.shots.filter((s) => keyFrom(s) === src); if (src === P.shots[0]) P.settings.keystone = false;
      for (const s of on) s.keystone = keyNone(); P.keys = (P.keys || []).filter((id) => id !== src.id); sel = { type: null, ids: [] }; });
  }
  function makeKey() {   // + New: from the shot that is selected (shot 1 with none), which draws its own opening
    if (!P.shots.length) return say("Add a shot first.", true);
    const s = (sel.type === "shot" && sel.ids.length === 1 && blockOf(sel.ids[0])) || P.shots[0];
    edit(() => { P.keys = [...new Set([...(P.keys || []), s.id])]; if (keyed(s)) s.keystone = keyNone(); sel = { type: "key", ids: [s.id] }; });
  }
  // the shots a run of these (by number, from 0) has to have beside them: the ones they open like, and the ones those do
  function keyNeeds(ks) {
    const out = new Set(), go = (k) => { const s = P.shots[k] && keyFrom(P.shots[k]), j = s ? P.shots.indexOf(s) : -1; if (j >= 0 && !out.has(j)) { out.add(j); go(j); } };
    ks.forEach(go); return out;
  }
  // its name typed in a shot's words puts it on that shot and deleted takes it off. It is nothing to see, so the word
  // itself is never sent: out it comes, with the comma or full stop that was only there for it
  const KEYW = "(?<![{\\w.<])keystone\\d+(?![\\w}>])";
  const keyless = (t) => (!/keystone\d/i.test(t || "") ? t : t.split(QUOTED).map((x, n) => (n % 2 ? x : x.replace(new RegExp(`([,;:]?)([ \\t]*)${KEYW}([.,;:!?]?)([ \\t]*)`, "gi"), (m, a, s1, z, s2, i, all) => {
    const before = all.slice(0, i), none = !n && !before.trim();
    if (none || /\n[ \t]*$/.test(before)) return "";
    if (!a && /[.!?]\s*$/.test(before)) return s1 || s2 ? " " : "";
    return a && z ? z + s2 : a ? a + (s2 || s1) : z ? z + s2 : s1 && s2 ? " " : s1 + s2;
  }))).join(""));
  function tidyKeys() {
    const at = new Map(P.shots.map((s, k) => [s.id, k]));
    P.shots.forEach((s, k) => { if (!s.keystone) s.keystone = "film"; if (s.keystone === "on") { if (k) setKey(s, P.shots[0]); else s.keystone = "film"; } });
    // the shot a keystone comes from is gone, or was moved past one that opens like it: the first of them draws the opening now
    for (const id of new Set(P.shots.map((s) => s.keystone).filter(isKeyId))) {
      const on = P.shots.filter((s) => s.keystone === id), k = at.get(id);
      if (k != null && k < at.get(on[0].id)) continue;
      const first = on.shift(); first.keystone = keyNone(); first.text = keyless(first.text);
      if (k != null && P.shots[k] !== first) on.push(P.shots[k]);
      for (const s of on) s.keystone = first.id;
      P.keys = (P.keys || []).flatMap((x) => (x !== id ? [x] : on.length ? [first.id] : []));
    }
    if (P.keys) P.keys = [...new Set(P.keys)].filter((id) => at.has(id));
    for (const s of P.shots) if (isKeyId(s.keystone) && /keystone\d/i.test(s.text || "")) {   // the word follows its shot's number
      const n = keyName(keyFrom(s)), rx = new RegExp(KEYW, "gi"), bits = s.text.split(QUOTED);
      if (!bits.some((t, k) => !(k % 2) && (t.match(rx) || []).some((w) => w.toLowerCase() === n))) s.text = bits.map((t, k) => (k % 2 ? t : t.replace(rx, n))).join("");
    }
  }
  const carryTail = (sh) => { const o = carriesOnAt(sh); return o ? +o.u.tail || 22 : 0; };
  const clipFrames = (c) => Math.round(((+c.t1 || c.dur || 0) - (+c.t0 || 0)) * FPS);
  function overruns(u) {   // a sound running along from its bar's start, past the end of its recording
    const c = cardOf(u.card); if (!c || c.kind !== "sound" || !timed(u) || placed(u)) return false;
    const len = (+c.t1 || c.dur || 0) - (+c.t0 || 0); if (!len) return false;
    const at = startsAt(); return at.has(u.a) && at.has(u.b) && (at.get(u.b) + blockLen(u.b) - at.get(u.a)) / FPS > len + 0.05;
  }
  function faults() {   // what a run would refuse in the lengths and holds, and sounds past their recording, as keys
    const out = new Set(), off = (x, want) => Math.abs(x - want) > 8;   // H3 can't render that length
    P.shots.forEach((s, i) => {
      if (off(s.frames, s.len + lead(s))) out.add("len:" + s.id);
      const fb = flowBefore(s), on = rawOn(s);
      const fa = flowAfter(s);
      if (on < Math.max(1, (fb ? armOut(fb) : 0) + (fa ? armIn(fa) : 0))) out.add("short:" + s.id);   // shorter than what its flows hold of it
      if (edited(s) && (fb || fa || rawOn(s) - cutA(s) - cutB(s) < 5)) out.add("trim:" + s.id);   // trimmed, sped, reversed or frozen: no flow holds it, 5 frames or more left
      if (spd(s) !== 1 && (spd(s) < 0.25 || spd(s) > 4)) out.add("trim:" + s.id);
      const [fi, fo] = fadeOf(s), d = disOf(s), nx = P.shots[i + 1], dn = nx && s.join.kind === "cut" ? disOf(nx) : 0;
      if ((fi && fb) || (fo && fa) || fi + fo > onScreen(s)) out.add("fade:" + s.id);   // a fade at a cut or the film's ends
      if (d && (i === 0 || P.shots[i - 1].join.kind !== "cut")) out.add("dis:" + s.id);   // a dissolve on a cut
      if ((fi && d) || (fo && dn) || d + dn + (fb ? armOut(fb) : 0) + (fa ? armIn(fa) : 0) > onScreen(s)) out.add("dis:" + s.id);
      if (carryTail(s) && on < carryTail(s)) out.add("tail:" + s.id);
      const j = flowAfter(s);
      if (j && off(j.frames, armIn(j) + j.len + armOut(j))) out.add("len:j" + s.id);
      if (j && onScreen(j) - redraw(j) < 5) out.add("own:" + s.id);   // a flow keeps frames of its own after what it redraws
    });
    for (const u of P.uses) if (overruns(u)) out.add("snd:" + u.id);
    return out;
  }
  function fits(fn) {   // would fn leave nothing a run refuses that wasn't refused already? Tried, then undone
    const order = [...P.shots], before = faults(), saved = P.shots.map((s) => [s, { ...s }, s.join, { ...s.join }]);
    fn(); derive();
    const good = [...faults()].every((k) => before.has(k));
    P.shots = order;
    for (const [s, a, j, b] of saved) { for (const k of Object.keys(s)) if (!(k in a)) delete s[k]; Object.assign(s, a); for (const k of Object.keys(j)) if (!(k in b)) delete j[k]; Object.assign(j, b); }
    derive();
    return good;
  }
  function holdAll(js, patch) {   // the same holds on several flows: on the ones there is room for
    const left = [];
    edit(() => { for (const j of js) { if (fits(() => Object.assign(j, patch))) { Object.assign(j, patch); derive(); } else left.push(`the bridge after shot ${P.shots.indexOf(shotBefore(j)) + 1}`); } });
    if (left.length) say(`Left as ${left.length > 1 ? "they were" : "it was"}, too short for it: ${listed(left)}.`);
  }
  const flows = () => P.shots.slice(0, -1).filter((s) => s.join.kind === "flow");
  const ENDS = [["both", "both shots"], ["start", "only the shot before (then a cut)"], ["end", "only the shot after (a cut in)"]];
  const HOLDS = [[0, "Smooth join (overlaps 22)"], [5, "Quick join (overlaps 5)"], [22, "Carry a movement through (overlaps 22, tail handle 17)"]];
  const holdPatch = (h) => ({ hin: h || 22, hout: h || 22, drop: h === 22 ? 17 : 0, auto: h ? null : true });
  const holdIs = (j, h) => { const x = holdPatch(h); return j.auto ? !h : (j.hin ?? 5) === x.hin && (j.hout ?? 5) === x.hout && (+j.drop || 0) === x.drop; };
  // ---- pictures locked on frames (pins): {id, file, where}. On a shot: "first" | "last" | a frame of it on screen. On a
  // flow: a frame it draws, from its first (the text counts the same way)
  const pinCount = (b) => rawOn(b);   // on its rendered frames: what is done to them after rendering doesn't move a picture
  const pinTop = (b) => rawOn(b) - 1;
  // the frames before a shot's first free one: the keystone's frame 0 (no lead-in), the clip shot 1 carries on from
  const pinBottom = (b) => (isFlow(b) ? 0 : Math.max(Math.min(carryTail(b), pinTop(b)), keyed(b) && P.settings.lead_in === false && !framePic(b) ? 1 : 0));
  const pinFrame = (p, b) => { const top = pinTop(b), lo = pinBottom(b); return Math.max(lo, p.where === "first" ? 0 : p.where === "last" ? top : Math.min(Math.round(+p.where || 0), top)); };
  const pinWhere = (f, b) => (isFlow(b) ? Math.round(f) : f <= 0 ? "first" : f >= pinTop(b) ? "last" : Math.round(f));
  // a place's exact framing is on the first frame the shot renders, which isn't shown: a picture of an empty room would be seen
  const pinWords = (p, b) => { const f = pinFrame(p, b); if (p.from || p.where === "start") return "start"; return isFlow(b) ? `frame ${f}` : f === 0 ? "first" : f === b.frames - 1 ? "last" : `frame ${f}`; };
  // the frames a shot renders ahead of the ones shown, which its cuts' times count from: every shot after the first, and one
  // that starts locked onto a place's picture
  const headOf = (later, wheres) => ((later && P.settings.lead_in !== false) || wheres.includes("start") ? 17 : 0);
  const pinLabel = (f, b) => (isFlow(b) ? `${secs(f)} into the bridge` : f === 0 ? "first frame" : f === pinTop(b) ? "last frame" : `frame ${f} · ${secs(f)}`);
  function tidyPins(b) {   // one picture a frame, whatever moved under them (a hold, a length): later ones step to the nearest free frame
    const ps = b.pins || [], taken = new Set(), lo = pinBottom(b), top = pinTop(b);
    for (const p of ps) { let f = pinFrame(p, b); if (taken.has(f)) { for (let d = 1; d < pinCount(b); d++) { const g = [f - d, f + d].find((x) => x >= lo && x <= top && !taken.has(x)); if (g != null) { f = g; break; } } p.where = pinWhere(f, b); } taken.add(f); }
  }
  function freeFrame(b, f, me) {   // the nearest frame to f with no other picture on it (one picture a frame)
    const taken = new Set((b.pins || []).filter((p) => p !== me).map((p) => pinFrame(p, b))), lo = pinBottom(b), top = pinTop(b);
    for (let d = 0; d < pinCount(b); d++) for (const g of [f - d, f + d]) if (g >= lo && g <= top && !taken.has(g)) return g;
    return null;
  }
  const addPin = (b, file, f) => { const g = freeFrame(b, f, null); if (g != null) guarded(() => { b.pins = b.pins || []; b.pins.push({ id: uid(), file, where: pinWhere(g, b) }); }); };
  async function guarded(fn) {   // an edit a run would refuse (more pictures, videos or sounds on a block than H3 takes ...) is taken back
    await replanNow(); const had = plan.error, before = faults();
    edit(fn);
    const fresh = [...faults()].filter((k) => !before.has(k));
    if (fresh.length) { undoOne(true); say("Not done: " + faultWords(fresh[0]), true); return faultWords(fresh[0]); }   // -> why, where it was taken back
    await replanNow();
    if (plan.error && !had) { const why = plan.error; undoOne(true); planSaid = false; say("Not done: " + why, true); return why; }   // planSaid: or the next clean plan would wipe the reason
  }
  function faultWords(k) {   // why a change was taken back, from the key faults() gives it
    const t = k.split(":")[0];
    return { short: "a shot would be shorter than what its bridges overlap of it.", snd: "a sound would run past the end of its recording.",
             tail: "a shot would be shorter than the clip it carries on from.", trim: "a trimmed, sped up, slowed, reversed or frozen shot can't have a bridge on either side.",
             own: "a bridge would have no frames of its own after it redraws the tail handle.",
             fade: "a fade goes at a cut or at the film's start or end, and fits in its shot.",
             dis: "a dissolve goes on a cut, up to the frames both shots have to spare." }[t] || "a clip would be a length H3 can't make.";
  }
  // a video or sound file dropped on a shot from the computer: a card of its own, put on that shot
  function nameFrom(f, kind, also) {   // a card's name from a file's: one word, free in this film (and not one of also's)
    let base = f.name.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9_]+/, "").slice(0, 20);
    if (base.length < 2 || RESERVED.has(base)) base = { video: "clip", sound: "track", person: "person", place: "place", thing: "thing", picture: "pic" }[kind] || kind;
    let name = base, n = 1; while (P.cards.some((c) => c.name === name && !c.of) || (also && also.has(name))) name = base + ++n;
    return name;
  }
  // files dropped anywhere but on a block: a card each for videos and sounds; for pictures it is asked (several: see askCards).
  // Dropped below a block, put(id) puts each card made onto it
  async function filesToCards(files, put) {
    const pics = files.filter((f) => f.type.startsWith("image/")), media = files.filter((f) => f.type.startsWith("video/") || f.type.startsWith("audio/"));
    const rest = files.filter((f) => !pics.includes(f) && !media.includes(f));
    if (rest.length) say(`Not a picture, video or sound: ${rest.map((f) => f.name).join(", ")}`, true);
    let last = null; const made = [];
    for (const f of media) {
      const kind = f.type.startsWith("video/") ? "video" : "sound";
      let got; try { got = await upload(f); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); continue; }
      const c = { id: uid(), kind, name: nameFrom(f, kind), pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "", file: got, t0: 0, t1: 0, ...(await probe({ kind, file: got })) };
      edit(() => { P.cards.push(c); }); last = c.id; made.push(c.id);
    }
    if (pics.length > 1) {
      const asked = await askCards(pics);
      if (asked) for (const c of await picCards(asked)) { last = c.id; made.push(c.id); }
    } else if (pics.length) {
      const kinds = [["person", "A character"], ["place", "A place"], ["thing", "A thing"], ...(!basic() ? [["picture", "A picture H3 sees, and you say what for"]] : [])];
      const kind = await new Promise((done) => {
        const end = (k) => { closeDialog(); done(k); };
        dialog(el("h2", { text: "Make a card from this picture" }),
          el("div", { class: "dim sm", text: pics[0].name }),
          el("div", { class: "row", style: "margin-top:12px;gap:6px;flex-wrap:wrap" }, ...kinds.map(([k, t]) => el("button", { text: t, "data-kind": k, onclick: () => end(k) }))),
          el("div", { class: "row", style: "margin-top:14px" }, el("span", { class: "grow" }), el("button", { text: "Cancel", onclick: () => end(null) })));
      });
      if (kind && !put) {   // the card's window, with the picture in it
        let got; try { got = await upload(pics[0]); } catch (e) { say("Couldn't add " + pics[0].name + ": " + e.message, true); return; }
        makeCard(kind, { pics: [got], name: nameFrom(pics[0], kind) }); return;
      }
      if (kind) for (const c of await picCards([{ files: pics, kind, name: null }])) { last = c.id; made.push(c.id); }
    }
    if (put) for (const id of made) await put(id);
    if (last && !put) { if (binTab() !== "film") { lay.binTab = "film"; keepLay(); } select("card", last); }   // opened, not an edit: one Ctrl+Z takes the card back
  }
  // several pictures at once: a card each, or one from all of them, each with its kind and its name.
  // only: the kind, where it is already settled (a step of the wizard). -> [{files, kind, name}], or null
  function askCards(pics, only) {
    return new Promise((done) => {
      const urls = pics.map((f) => URL.createObjectURL(f)), blank = () => ({ kind: only || "person", typed: null });
      const each = pics.map(blank), all = blank(); let one = false;
      const names = () => { if (one) return [nameFrom(all.typed ? { name: all.typed + ".x" } : pics[0], all.kind)];
        const used = new Set(); return each.map((r, k) => { const n = nameFrom(r.typed ? { name: r.typed + ".x" } : pics[k], r.kind, used); used.add(n); return n; }); };
      const boxes = [], allBox = [];
      const show = () => names().forEach((n, k) => { (one ? allBox : boxes)[k].value = n; });
      const seg = (opts, get, set) => { const bs = opts.map(([v, t]) => el("button", { text: t, onclick: () => { set(v); paint(); } }));
        const paint = () => bs.forEach((b, k) => b.classList.toggle("on", opts[k][0] === get())); paint(); return el("div", { class: "seg" }, ...bs); };
      const thumb = (k) => el("img", { class: "wth", src: urls[k], title: pics[k].name });
      const row = (r, into, lead) => {
        const nm = el("input", { type: "text", class: "wnm", title: "One word. It is what a shot's words call them." }); into.push(nm);
        nm.oninput = () => { r.typed = nm.value = nm.value.toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9_]+/, ""); };
        nm.onchange = show;
        return el("div", { class: "wrow" }, lead, el("div", { class: "wbody" }, nm,
          only ? null : el("div", {}, seg([["person", "Character"], ["place", "Place"], ["thing", "Thing"]], () => r.kind, (v) => { r.kind = v; show(); }))));
      };
      const eachRows = el("div", {}, ...each.map((r, k) => row(r, boxes, thumb(k))));
      const allRow = el("div", { style: "display:none" }, row(all, allBox, el("div", { class: "picsall" }, ...pics.map((f, k) => thumb(k)))));
      const go = el("button", { class: "go", text: "Make the cards" });
      const how = seg([[false, "A card each"], [true, "One card from all of them"]], () => one, (v) => { one = v; eachRows.style.display = one ? "none" : ""; allRow.style.display = one ? "" : "none"; go.textContent = one ? "Make the card" : "Make the cards"; show(); });
      const end = (ok) => {
        const n = ok && names(), out = !ok ? null : one ? [{ files: pics, kind: all.kind, name: n[0] }] : each.map((r, k) => ({ files: [pics[k]], kind: r.kind, name: n[k] }));
        closeDialog(); urls.forEach((u) => URL.revokeObjectURL(u)); done(out);
      };
      go.onclick = () => end(true);
      dialog(el("h2", { text: `${pics.length} pictures` }), how, eachRows, allRow, dlgFoot(null, el("button", { text: "Cancel", onclick: () => end(false) }), go));
      show();
    });
  }
  // the cards asked for, their pictures uploaded: one step to undo
  async function picCards(asked) {
    const made = [];
    for (const a of asked) {
      const got = [];
      for (const f of a.files) { try { got.push(await upload(f)); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); } }
      if (got.length) made.push({ id: uid(), kind: a.kind, name: a.name || nameFrom(a.files[0], a.kind), pics: a.kind === "picture" ? [got[0]] : got, is: "", keep: "", of: null, voice: null, voiceNote: "", ...(a.kind === "picture" ? { level: "weak_reference" } : {}) });
    }
    if (made.length) edit(() => { P.cards.push(...made); });
    return made;
  }
  async function fileOnShot(f, shotIds, at) {
    const kind = f.type.startsWith("video/") ? "video" : "sound";
    let got;
    try { got = await upload(f); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); return; }
    const info = await probe({ kind, file: got });
    const c = { id: uid(), kind, name: nameFrom(f, kind), pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "", file: got, t0: 0, t1: 0, ...info };
    edit(() => { P.cards.push(c); });
    await addUse(c.id, shotIds, at);
  }
  async function upload(f) {
    const fd = new FormData(); fd.append("image", f, f.name); fd.append("subfolder", "storyboard");   // not overwriting: another file of that name is another card's, and Comfy gives this one a name of its own
    const r = await getJSON("/upload/image", { method: "POST", body: fd }); return (r.subfolder ? r.subfolder + "/" : "") + r.name;
  }
  const firstLen = () => (GRID.includes(+pref["sb.first"]) ? +pref["sb.first"] : 124);   // Settings: a film's first shot
  const newShot = () => ({ id: uid(), len: firstLen(), frames: firstLen(), text: "", seed: newSeed(), keystone: "film", join: newJoin() });

  function blank(settings) {
    return { v: 3, id: uid() + uid(), name: "Untitled film", edited: Date.now(), scene: "", settings: settings || {}, cards: [], uses: [], shots: [],
             takes: {}, picks: {}, film: null, zoom: 40, language: "English", about: "" };
  }

  // ---------------------------------------------------------------- the film as storyboard text
  function orderedCards() {   // a person or place, then its variants
    const out = [];
    for (const c of P.cards) if (!c.of) { out.push(c); for (const v of P.cards) if (v.of === c.id) out.push(v); }
    return out;
  }
  // A card's stretch runs from one block to another, joins included: u.a and u.b are block refs ("s:id" a shot,
  // "j:id" the join after that shot). Blocks in film order: shot, its join, the next shot ...
  function posMap() { const m = new Map(); P.shots.forEach((s, k) => { m.set(sref(s), 2 * k); if (hasJoin(k)) m.set(jref(s), 2 * k + 1); }); return m; }
  function onAtRef(ref) {   // the cards on a block, as the storyboard names them, in the order they are written
    const pos = posMap(), at = pos.get(ref);
    const uses = at == null ? [] : P.uses.filter((u) => pos.get(u.a) <= at && at <= pos.get(u.b));
    const cards = orderedCards().filter((c) => !isLora(c) && uses.some((u) => u.card === c.id));
    return withAway(withCtx(cards, uses), blockOf(ref));
  }
  // someone in the film with no bar here who speaks a line in its words is heard here as a narrator (the owner, 12-17)
  function withAway(cards, b) {
    const text = (b && b.text) || "", here = new Set(cards.map(baseOf));
    if (!/["“]/.test(text)) return cards;
    const away = P.cards.filter((c) => c.kind === "person" && !c.of && c.name && !here.has(c) && new RegExp(`\\b${c.name}\\b`, "i").test(text));
    if (!away.length) return cards;
    const qs = quotes(b, withCtx([...cards, ...away], cards.uses));
    const speak = away.filter((p) => qs.some((q) => q.speech && !q.sing && q.who === p));
    if (!speak.length) return cards;
    const out = withCtx(orderedCards().filter((c) => cards.includes(c) || speak.includes(c)), cards.uses);
    for (const p of speak) out.heard.add(p.id);
    return out;
  }
  // beside the cards of a block: its bars, who is only heard there, and the recording that is its whole sound
  function withCtx(cards, uses) {
    const copies = uses.filter((u) => (cardOf(u.card) || {}).kind === "sound" && howOf(u) === "copy"), song = copies.find((u) => u.use === "own" || musicUse(u));
    cards.uses = uses;
    cards.copied = copies.length > 0;
    cards.heard = new Set(uses.filter(heardUse).map((u) => u.card));
    cards.song = song ? { name: cardOf(song.card).name, quiet: song.use === "copy" && song.quiet !== false } : null;
    return cards;
  }
  // someone set as a narrator on their card is only heard, on every bar that doesn't say otherwise
  function narratorCard(c) { if (!c || c.kind !== "person") return false; return !!(parentOf(c) || c).narrator; }
  function heardUse(u) { return u.voice != null ? !!u.voice : narratorCard(cardOf(u.card)); }
  function setHeard(u, v) { if (v === narratorCard(cardOf(u.card))) delete u.voice; else u.voice = v; }
  const heardOnly = (cards, c) => !!cards.heard && (cards.heard.has(c.id) || (!c.look && !cards.includes(c) && P.cards.some((v) => v.of === c.id && cards.heard.has(v.id))));
  // How H3 gets a file, from what its bar is for. sound: copy (the recording is the sound), under (mixed in afterwards),
  // roll (runs along as a reference), whole (handed over as it is). video: whole, or frames (carried on from)
  const howOf = (u) => { const c = cardOf(u.card) || {}; return isMod(c) ? "whole" : c.kind === "video" ? (u.use === "continue" ? "frames" : u.use === "guide" ? "guide" : u.use === "swap" || u.use === "ref" || (u.use === "own" && u.how === "roll") ? "roll" : "whole")
    : u.use === "copy" || u.use === "under" ? u.use : u.use === "amb" ? "under" : u.use === "own" ? u.how || "whole" : u.along ? "roll" : "whole"; };
  const timed = (u) => isFile(cardOf(u.card) || {}) && (["copy", "under", "roll", "guide"].includes(howOf(u)) || keepsSound(u));   // runs along the film from where its bar starts
  const keepsSound = (u) => { const c = cardOf(u.card) || {}; return c.kind === "video" && c.hasAudio && (u.use === "swap" ? u.sound !== false : u.use === "own" && !!u.sound); };
  // ---- a recording copied or overlaid sits on the film by time, not by blocks, as in any editor: it starts u.off frames
  // into block u.a, leaves out the first u.in frames of the card's part of the file, and plays u.run frames (not said: to
  // its own end). u.b, the block it ends in, is worked out from that (tidySounds). A copied one goes by the film as it is
  // rendered, an overlay by the film as it is shown, which is what it is laid under
  const placed = (u) => { const c = cardOf(u.card); return !!c && c.kind === "sound" && !isMod(c) && ["copy", "under"].includes(howOf(u)); };
  // ambience (u.use "amb") is an overlay looped for as long as its bar is (rolling_timeline.looped): u.run frames, or to
  // the film's end; u.fade, the frames it comes in and goes out over
  // a video that runs along its bar is played from frame u.in of its card's part on, each bar its own
  const filmed = (u) => { const c = cardOf(u.card) || {}; return c.kind === "video" && !!c.file && ["roll", "guide"].includes(howOf(u)); };
  const vin = (u) => (filmed(u) ? +u.in || 0 : 0), filmLeft = (u) => clipFrames(cardOf(u.card)) - vin(u);   // filmLeft: the frames there are from there on
  const looped = (u) => u.use === "amb", ambFade = (u) => (u.fade == null ? 12 : +u.fade);
  const dbOf = (u) => (u.db != null ? +u.db : looped(u) ? -10 : 0);
  const timesOf = (u) => (howOf(u) === "under" ? { at: screenAt(), len: (r) => (blockLen(r) ? onScreen(blockOf(r)) : 0) } : { at: startsAt(), len: blockLen });
  const recLen = (u) => { if (looped(u)) return 1e7; const c = cardOf(u.card), n = (+c.t1 || c.dur || 0) - (+c.t0 || 0); return n > 0 ? Math.max(1, Math.round(n * FPS) - (+u.in || 0)) : null; };   // frames of it there are to play; null: not known
  const soundFrom = (u, K = timesOf(u)) => (K.at.get(u.a) || 0) + (placed(u) ? +u.off || 0 : 0);
  function soundTo(u, K = timesOf(u)) {
    const end = K.at.get(u.b) + K.len(u.b); if (!placed(u)) return end;
    const rec = recLen(u), n = u.run != null ? (rec == null ? +u.run : Math.min(+u.run, rec)) : rec;
    return n == null ? end : Math.min(soundFrom(u, K) + n, filmEnd(K));
  }
  const filmEnd = (K) => { const l = P.shots[P.shots.length - 1]; if (!l) return 0; const j = hasJoin(P.shots.length - 1) ? jref(l) : null; return j && K.len(j) ? K.at.get(j) + K.len(j) : K.at.get(sref(l)) + K.len(sref(l)); };
  // the part of the file a bar plays, as a card says its own
  const partOf = (u) => { const c = cardOf(u.card); if (!placed(u) || looped(u) || (!u.in && u.run == null)) return c;
    const t0 = (+c.t0 || 0) + (+u.in || 0) / FPS; return Object.assign({}, c, { t0, t1: u.run != null ? Math.min(+c.t1 || c.dur || Infinity, t0 + u.run / FPS) : c.t1 }); };
  function tidySounds() {
    const refs = blockList(); if (!refs.length) return;
    for (const u of P.uses) {
      if (filmed(u) && u.in) { const n = clipFrames(cardOf(u.card)); if (n && u.in >= n) u.in = n - 1; }   // its card uses less of the video now
      if (!placed(u)) continue;
      if (u.use === "copy" && u.music == null) u.music = musicUse(u);
      if (looped(u)) { if (u.db == null) u.db = -10; delete u.in; }
      const K = timesOf(u), on = refs.filter((r) => K.len(r) > 0), end = filmEnd(K), rec = recLen(u); if (!on.length) continue;
      if (u.off == null) {   // a bar from before they sat by time, or one that was a reference: it goes on ending where it ended
        u.off = 0; const n = K.at.get(u.b) + K.len(u.b) - K.at.get(u.a);
        if (n > 0 && rec != null && n < rec - 1 && K.at.get(u.a) + n < end) u.run = n;
      }
      const f = Math.max(0, Math.min(end - 1, K.at.get(u.a) + Math.round(+u.off || 0))), a = [...on].reverse().find((r) => K.at.get(r) <= f) || on[0];
      u.a = a; u.off = f - K.at.get(a);
      if (rec == null) { if (posMap().get(u.b) < posMap().get(a)) u.b = a; continue; }
      const z = soundTo(u, K); u.b = [...on].reverse().find((r) => K.at.get(r) < z) || a;
    }
  }
  function startSound(u, f) { u.a = blockList()[0]; u.off = Math.max(0, Math.round(f)); }   // at a frame of the film; tidySounds finds the block
  // music: someone may sing it, it can have lyrics, and mouths stay closed where no one does. Anything else (talk, effects)
  // is sent as a copied recording and nothing more: what is heard in it is for the shot's words
  const musicUse = (u) => u.use === "copy" && (u.music != null ? !!u.music : (u.who || []).length > 0 || !!P.mv || lyricLines().length > 0);
  // the recordings of a block leave some of it for H3 to make
  function copiedInPart(ref, uses) {
    if ((blockOf(ref) || {}).hush) return false;   // nothing there is H3's: silent where none plays
    const at = startsAt(), a = at.get(ref), z = a + blockLen(ref), us = uses.filter((u) => placed(u) && howOf(u) === "copy");
    if (!us.length || us.some((u) => u.use === "own" || musicUse(u))) return false;
    let f = a; for (const [x, y] of us.map((u) => [soundFrom(u), soundTo(u)]).sort((p, q) => p[0] - q[0])) { if (x > f + 3) return true; f = Math.max(f, y); }
    return f < z - 3;
  }
  // a place is somewhere to stage shots in, or that exact framing: its picture at the start of each shot under the bar, not shown
  const placePic = (c) => (c.pics || [])[0] || (c.of && (cardOf(c.of) || {}).pics || [])[0] || null;
  const framingOf = (u) => { const c = cardOf(u.card) || {}; return u.framing || c.framing || (c.of && (cardOf(c.of) || {}).framing) || "stage"; };
  // the place a block keeps still: used for its exact framing, on a flow by the shots at both its ends too (else it is on its
  // way somewhere else), or because that was picked on the flow itself (own). What someone writes beside it is theirs: the words are never read to decide this (the owner, 12-24)
  function heldStill(b, cards) {
    const uses = cards.uses || [], at = (r) => { const pos = posMap(), k = pos.get(r); return P.uses.filter((u) => pos.get(u.a) <= k && k <= pos.get(u.b)); };
    const framed = (us, c) => us.some((u) => u.card === c.id && framingOf(u) === "frame") && !!placePic(c), i = isFlow(b) ? P.shots.findIndex((s) => s.join === b) : -1, ends = [P.shots[i], P.shots[i + 1] || P.shots[0]];
    return cards.find((c) => c.kind === "place" && (isFlow(b) && !uses.some((u) => u.card === c.id && u.own) ? ends.every((s) => s && framed(at(sref(s)), c)) : framed(uses, c))) || null;
  }
  // what a flow says for itself about the place on it, in the storyboard's words
  const anchorTok = (ref, num) => onAtRef(ref).uses.filter((u) => u.own && (cardOf(u.card) || {}).kind === "place").map((u) => { const f = placePic(cardOf(u.card)); return framingOf(u) !== "frame" ? "anchor off" : f && num.has(f) ? `anchor image ${num.get(f)}` : null; }).filter(Boolean).slice(0, 1);
  // ---- RefMods: saved, already encoded references of the Fantastic H3 Prompt Builder pack, picked from its library by
  // name. A card's look (c.mod: {name, w}) or voice (c.vmod) can be one, beside or in place of pictures or a sample; a
  // sound or video card can be one in place of its file. A RefMod is not a file: nothing that needs the file's own
  // frames or samples is offered for it. Without that pack, or with nothing in its library, none of this is shown.
  // One the library no longer has stays on its card, marked, and is left out of what is sent
  let modLib = [];   // [{name, look: {file, kind: image | video} | null, voice: {file} | null, preview, mtime}]
  async function readMods() {
    try { const d = await getJSON("/minimax_h3/refmods");
      modLib = (d.items || []).filter((x) => x && x.name && (x.visual || x.audio)).map((x) => ({ name: x.name, preview: x.preview || null, mtime: x.mtime || 0, folder: x.folder || "",
        look: x.visual && x.visual.file ? { file: x.visual.file, kind: x.visual.kind === "image" ? "image" : "video" } : null, voice: x.audio && x.audio.file ? { file: x.audio.file } : null })); }
    catch (e) { modLib = []; }
  }
  const modOf = (name) => modLib.find((m) => m.name === name) || null;
  const modW = (x) => (x && said(x.w) ? Math.min(2, Math.max(0.05, +x.w || 1)) : 1);
  // a card's RefMod look and voice as they are sent: a variant with no look of its own is seen by the one it is a variant of
  const lookMod = (c) => { const m = c && c.mod && modOf(c.mod.name); return m && m.look ? { name: m.name, kind: m.look.kind, file: m.look.file, w: modW(c.mod), mtime: m.mtime } : null; };
  const voiceMod = (c) => { const m = c && c.vmod && modOf(c.vmod.name); return m && m.voice ? { name: m.name, kind: "audio", file: m.voice.file, w: modW(c.vmod), mtime: m.mtime } : null; };
  const isMod = (c) => isFile(c) && !c.file && !!(c.kind === "sound" ? c.vmod : c.mod);   // a sound or video card that is a RefMod, not a file
  const fileMod = (c) => (!isMod(c) ? null : c.kind === "sound" ? voiceMod(c) : lookMod(c));
  const modPic = (name) => { const m = modOf(name); return m && m.preview ? "/minimax_h3/refmods/preview?name=" + encodeURIComponent(m.preview) : null; };
  // what a bar of a RefMod card can be for: a reference, or the person's own words. Never copied, mixed, rolled, carried on from, a guide or a swap
  const modUses = (c) => (c.kind === "sound" ? ["ref", "own"] : ["own"]);
  const freshUse0 = (c) => (isMod(c) ? (c.kind === "sound" ? { use: "ref" } : { use: "own", how: "whole" }) : c.kind === "sound" ? { use: "copy", who: [], music: !!P.mv && !songUse() } : c.kind === "video" ? { use: "swap", who: P.cards.filter((x) => x.kind === "person" && !x.of).slice(0, 1).map((x) => x.id) } : {});
  // What a sound's or a video's bars start with, chosen on its card (c.start: what a bar says, without a place on the timeline).
  // A video with nothing chosen asks as it is put on a shot. Bars that are there already keep what they say
  const startOk = (c, use) => (isMod(c) ? modUses(c).includes(use) : !!use && use !== "own");
  const freshUse = (c) => {
    const d = freshUse0(c), s = isFile(c) && c.start; if (!s || !startOk(c, s.use)) return d;
    const { who, ...rest } = copyOf(s), on = (who || []).filter((id) => cardOf(id));
    return { ...d, ...rest, who: on.length || s.use !== "swap" ? on : d.who || [] };
  };
  function startOf(c) {
    const s = c.start = c.start || {};
    if (!startOk(c, s.use)) s.use = isMod(c) ? modUses(c)[0] : c.kind === "sound" ? "copy" : "";
    if (s.who) s.who = s.who.filter((id) => P.cards.some((x) => x.id === id));
    for (const [k, value] of [["card", c.id], ["a", "s:"], ["b", "s:"]]) Object.defineProperty(s, k, { value, configurable: true });   // what a bar has: here for the controls to read, never kept
    return s;
  }
  function startFields(c) { startFor = c; try { return useFields(startOf(c), c); } finally { startFor = null; } }

  // ---- the lines a sound or a video sends, by what its bar is for. The wording is the owner's, from jobs of his that
  // worked (a swap, a motion reference, a copied song); what is left open is who, and in whose place. Change none of it
  // without him. -> {is: [lines], keep: [lines], job, sum, amb, sung}
  function fileLines(u) {
    const c = cardOf(u.card), V = "<Video>", who = (u.who || []).map(cardOf).filter(Boolean), me = who[0] ? `{${who[0].name}}` : "", of = oneLine(u.of);
    const his = who[0] ? { she: "Her", he: "His", they: "Their" }[who[0].pron || "she"] : "Its", low = his.toLowerCase();
    if (u.use === "own") {
      const tag = c.kind === "video" ? V : "<Audio>", lines = (t) => (t || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const typed = (t) => /^[<+{(]/.test(t) || t.includes(tag);
      return { is: lines(u.is).map((t) => (typed(t) ? t : `${tag} is ${stopped(t)}`)),
        keep: lines(u.keep).map((t) => (typed(t) || /^(fully|partially|attribute|weak)_|^reference\b/.test(t) ? t : `${u.level || (c.kind === "video" ? "weak_reference" : "reference")} - ${t}`)), job: u.job || "", sum: oneLine(u.sum), amb: oneLine(u.amb) };
    }
    if (c.kind === "sound") {
      if (u.use === "copy" && !musicUse(u)) return { is: [], keep: [], job: "audio reuse", sum: "", amb: "", plain: true };
      if (u.use === "copy") return { is: [], keep: [], job: "audio reuse", sum: "", amb: "",
        sung: who.length ? who.map((p) => `${p.name} (${{ she: "her", he: "him", they: "them" }[p.pron || "she"]})`).join(", ") : "nobody" };
      if (u.use === "ref") return { is: [], keep: of ? [`reference - ${of}`] : [], job: of ? "audio reference" : "", sum: "", amb: "" };
      return { is: [], keep: [], job: "", sum: "", amb: "" };   // mixed under the film: H3 never hears it
    }
    if (u.use === "swap") { const r = of || "the original performer", snd = keepsSound(u);
      return { job: "video editing" + (snd ? " + audio reuse" : ""),
        is: me ? [`+${who[0].name} ${his} position and movements copy ${r} in ${V} exactly frame for frame.`] : [],
        sum: `The target video is an edited version of ${V} in which only the identity of ${r} is replaced by ${me || "someone new"}; the video quality, camera framing, art style, camera movement, and environment are kept unchanged frame-for-frame.`,
        keep: [`(camera framing, motion and drift if present, environmental setting, full choreography and timing): fully_preserved - every camera position, movement, angle change, and the precise sequence and rhythm of ${r}'s actions, but not identity, are kept exactly as in ${V}; nothing about the shot itself is altered apart from ${low} appearance.`,
               me ? `${me} (appears throughout [Shot 1]): attribute_transfer - ${me} replaces ${r} in ${V}, mapped exactly onto the same body position, pose, and movement at every moment; no new actions, timing, or framing are introduced.` : "",
               snd ? "<Audio>: fully_copy - <Audio> is reused 1:1 as the target video's complete final audio track." : ""].filter(Boolean),
        amb: snd ? `Audio is copied directly from ${V}` : "" }; }
    return { is: [], keep: [], job: "", sum: "", amb: "" };   // continue: the shot starts on its last frames; ref: the prompts say what it is for, by {its name}
  }
  const onAt = (i) => (P.shots[i] ? onAtRef(sref(P.shots[i])) : []);
  // ---- speech. Words in quotation marks are spoken when a speaking word leads into them (or follows them), or when
  // they stand as a sentence of their own; not when a writing word does (writes "EXIT" on the door). What the page
  // decided is tinted in the box as it is typed, and a block's own say-so (b.said, by the quoted words) overrules it.
  const SAY = /\b(says?|said|asks?|asked|repl(?:y|ies|ied)|answers?|shouts?|yells?|whispers?|mutters?|murmurs?|mumbles?|calls(?: out)?|cries|screams?|sings?|adds?|continues?|announces?|declares?|exclaims?|tells?|states?|repeats?|snaps?|growls?|stammers?|begs?|pleads?|greets?|responds?|speaks?|laughs?|sighs?|groans?|chants?|recites?|narrates?)\b/i;
  // the same words as "saying", "whispering": only where none of the above leads in ("zara says while ben is laughing" is zara's line).
  // Not when the quote is a thing's own words (whispering under the "Open" sign), and those that are as often something
  // else (adding, laughing) only right ahead of the quote or with a comma or a colon before it
  const SAYING = new RegExp("\\b(?:(?:saying|asking|replying|answering|shouting|yelling|whispering|muttering|murmuring|mumbling|calling out|screaming|singing|announcing|declaring|exclaiming|telling|stating|repeating|stammering|begging|pleading|greeting|responding|chanting|reciting|narrating)\\b(?![\\s\\S]*\\b(?:the|an?)\\s*$)"
    + "|(?:calling|crying|adding|continuing|snapping|growling|speaking|laughing|sighing|groaning)\\b(?=(?:[\\s\\S]*[,:]|(?:\\s+\\w+ly)*)\\s*$))", "i");
  const SING = /\b(?:sings?|singing)\b/i;
  const NOT = /\b(writes?|written|wrote|writing|reads?|label(?:led|ed)|titled|called|named|spell(?:s|ed)?|printed|engraved|painted|carved|tattooed|nicknamed)\b/i;
  // a thing that carries words: what it "says" is writing, unless someone is named between it and the quote
  const THING = /\b(signs?|labels?|title|letters?|lettering|text|caption|banner|poster|placard|note|card|screen|tattoo|logo|headline|nickname|subtitle|graffiti)\b/i;
  // someone does something with it "and says": their line, not its writing ("looks at the sign and says"; not "a sign that is lit and says")
  const AND_SAYS = new RegExp("^(?!\\w+\\s+(?:that|which)\\b)[\\s\\S]*\\b(?:and|then)(?:\\s+(?:then|just|\\w+ly),?)*\\s+" + SAY.source, "i");
  const lastOf = (rx, t) => { let i = -1, x; const r = new RegExp(rx.source, "gi"); while ((x = r.exec(t))) i = x.index; return i; };
  const baseOf = (c) => (c.of ? cardOf(c.of) || c : c);
  // One card can be on a block in several looks (itself, its variants), each a subject of its own there. kinOn: those
  // of them that are on it. meantBy: the one a name in the words is ("zara" herself, or the first of her looks that is on;
  // "zara.soaked" that one). nameHere: the name that means a card there
  const kinOn = (cards, c) => cards.filter((x) => isSubject(x) && baseOf(x) === baseOf(c));
  const nameHere = (cards, c) => (kinOn(cards, c).length > 1 ? cardName(c) : baseOf(c).name);
  function meantBy(cards, name) {
    const n = name.toLowerCase(), seen = cards.filter((c) => isSubject(c) || c.kind === "picture"), all = seen.filter((c) => baseOf(c).name === n.split(".")[0]);
    return all.find((c) => cardName(c) === n) || all[0] || null;
  }
  const tagOf = (n) => n.replace(".", "__l__");   // "zara.soaked" while the words are worked on, where a full stop ends a sentence
  // a variant that shares a block with another look of its card, as a person there: what it doesn't say is its card's
  const lookAs = new WeakMap();
  function lookOf(c) {
    const base = baseOf(c); let p = lookAs.get(c);
    if (!p || Object.getPrototypeOf(p) !== base) lookAs.set(c, p = Object.create(base, { look: { value: c }, id: { value: c.id }, name: { get: () => cardName(c) }, color: { get: () => colOf(c) } }));
    return p;
  }
  const realOf = (p) => (p.look ? baseOf(p.look) : p);
  function people(cards) {
    const out = [];
    for (const c of cards) if (c.kind === "person") { const p = c.of && kinOn(cards, c).length > 1 ? lookOf(c) : baseOf(c); if (!out.includes(p)) out.push(p); }
    return out;
  }
  // the names a person goes by in a block's words, as a pattern for flat() words, where "zara.soaked" is one word
  function nameRxOf(cards, p) {
    const base = realOf(p), on = kinOn(cards, base), mine = p.look ? [p.look] : on.includes(base) ? [base] : on;
    return `(?:${[...mine.filter((c) => c.of).map((c) => `${base.name}_${c.name}`), ...(!p.look || p.look === on[0] ? [base.name] : [])].join("|")})`;
  }
  function flat(t, cards) {
    const v = cards.filter((c) => c.of && isSubject(c) && c.name).map((c) => cardName(c).replace(".", "\\."));
    return v.length ? t.replace(new RegExp(`(?<![\\w.])(?:${v.join("|")})(?!\\w)`, "gi"), (m) => m.replace(".", "_")) : t;
  }
  // Whose words a quote is: the name ahead of the speaking word, not whichever is nearest the quote ("The captain says
  // to the pilot"). A name something is done to or beside ("to the pilot", "looks at ben and says", "ben's cup") gives
  // way to one that isn't. first: the earliest such name rather than the latest, for what follows a quote
  const TO = /\b(?:to|at|toward|towards|with|for|of|from|about|near|behind|past|beside|by|around|between|against|into|onto|over|under|on|after|before|opposite)\s+(?:(?:the|an?|his|her|their)\s+)?$/i;
  function subjectIn(cards, ppl, t, first) {   // t: flat() words
    const hits = [];
    for (const p of ppl) for (const m of t.matchAll(new RegExp(`\\b${nameRxOf(cards, p)}\\b`, "gi"))) {
      const object = TO.test(t.slice(0, m.index)), owner = /^['’]s\b(?!\s+(?:[\w-]+\s+){0,2}voice)/i.test(t.slice(m.index + m[0].length));
      hits.push({ p, i: m.index, weak: object ? 2 : owner ? 1 : 0 });
    }
    hits.sort((a, b) => a.weak - b.weak || (first ? a.i - b.i : b.i - a.i));
    return hits.length ? hits[0].p : null;
  }
  function quotes(b, cards) {   // every quoted stretch of a block's words: where, spoken or not, and by whom
    const raw = b.text || "", text = flat(raw, cards), ppl = people(cards), out = [], rx = /"([^"\n]+)"|“([^”\n]+)”/g;
    let m, prev = 0;
    while ((m = rx.exec(text))) {
      const a = m.index, z = a + m[0].length, inner = raw.slice(a + 1, z - 1).trim(), before = text.slice(prev, a);
      const lead = before.slice(Math.max(...[".", "!", "?", "\n"].map((ch) => before.lastIndexOf(ch))) + 1);
      const after = text.slice(z, z + 40).split(/[.!?\n"“]/)[0];
      let say = lastOf(SAY, lead), verb = SAY;   // verb: which of the two led in
      const thing = lastOf(THING, lead.replace(/\boff[- ]screen\b/gi, "off_screen")), o = (b.said || {})[inner] || {};
      const someone = new RegExp(`\\b(she|he|they${ppl.map((p) => "|" + nameRxOf(cards, p)).join("")})\\b`, "i");
      const not = Math.max(lastOf(NOT, lead), thing >= 0 && !someone.test(lead.slice(thing)) && !(someone.test(lead.slice(0, thing)) && AND_SAYS.test(lead.slice(thing))) ? lead.length : -1);
      if (say <= not) { const i = lastOf(SAYING, lead); if (i >= 0 && (i > not || say < 0)) { say = i; verb = SAYING; } }
      const sing = !!cards.song && lastOf(SING, lead) >= 0 && lastOf(SING, lead) >= say;   // a line of the copied song
      const speech = o.speech != null ? o.speech : sing || say > not || (say < 0 && not < 0 && (!lead.trim() || SAY.test(after)));
      let who = null;
      if (o.who) who = ppl.find((p) => p.id === o.who) || (cardOf(o.who) && ppl.find((p) => realOf(p) === baseOf(cardOf(o.who)))) || null;
      else {
        if (say >= 0) who = subjectIn(cards, ppl, lead.slice(0, say));
        if (!who) { let at = -1; for (const p of ppl) { const i = lastOf(new RegExp(`\\b${nameRxOf(cards, p)}\\b`), lead); if (i > at) { at = i; who = p; } } }
        if (!who) who = subjectIn(cards, ppl, after, true) || (ppl.length === 1 ? ppl[0] : null);
      }
      // a voiceover: said so in the words or on its row, or by someone who is only heard here
      const vo = speech && !sing && !!who && (heardOnly(cards, who) || (o.vo != null ? o.vo : /\bvoice-?\s?over\b/i.test(lead)));
      out.push({ a, z, inner, speech, who, verb, sing: sing && speech, vo, unsure: speech && !who && !o.who && ppl.length > 1 });
      prev = z;
    }
    return out;
  }
  function nameRx(cards, looks = true, keys = false) {   // what can be seen: a sound's or a video's name ("rain") is a word like any other, unless in {braces}
    const names = [...new Set(cards.filter((c) => isSubject(c) || c.kind === "picture").flatMap((c) => [baseOf(c).name, looks && c.of && c.name ? cardName(c) : ""]))].filter(Boolean).sort((a, b) => b.length - a.length);
    const all = names.map((n) => n.replace(/\./g, "\\.")).concat(keys ? ["keystone\\d+"] : []);   // keys: and keystones
    return all.length ? new RegExp(`(?<![{\\w.<])(${all.join("|")})(?![\\w}>])`, "gi") : null;
  }
  // cards that can be seen, named in a block's words (its quotes aside) with no bar on it. here: the cards with one
  const QUOTED = /("[^"\n]+"|“[^”\n]+”)/;
  const nameIn = (c, flags) => new RegExp(`(?<![{\\w.<])${c.name}(?![\\w}>])`, flags);
  const unquoted = (b, here) => quotes(b, here).reduceRight((t, q) => t.slice(0, q.a) + " " + t.slice(q.z), b.text || "");
  function namedAway(b, here) {
    const text = unquoted(b, here), on = new Set(here.map(baseOf));
    return P.cards.filter((c) => !c.of && c.name && (isSubject(c) || c.kind === "picture") && !on.has(c) && nameIn(c, "i").test(text));
  }
  // A block's words as they are sent: a person's or place's name becomes its tag, and speech becomes H3's own form,
  // "<Subject 1> (S1) says, <d>[English] Hi.</d>", the speakers numbered in the order they first speak in the block.
  // "Her mouth stays closed; no one speaks." is not written by the page: it is for a copied recording with singing in it,
  // on a shot where no one should sing along, and comes back with that object (spec, section 18).
  const listed = (xs) => xs.reduce((t, x, i) => t + (i ? (i === xs.length - 1 ? " and " : ", ") : "") + x, "");
  // After a spoken line the page writes "She stops talking.", the owner's wording from dialogue shots that worked, in a
  // block where one person speaks. Where two or more do, it is left out: there it brought on babble (the audit, 12-16)
  const PRON = { she: ["She", "Her"], he: ["He", "His"], they: ["They", "Their"] };
  const pron = (p) => PRON[p.pron] || PRON.she;
  // what a person's voice is, as typed on their card (a variant's own note first)
  const ownLook = (cards, p) => (p.look ? [p.look] : cards.includes(p) ? [] : cards.filter((c) => c.of === p.id));   // the variants a person is there
  const voiceOf = (cards, p) => oneLine(((ownLook(cards, p).find((c) => oneLine(c.voiceNote)) || realOf(p)).voiceNote) || "").replace(/[.,;]+$/, "");
  const asLike = (t) => oneLine(t).replace(/[.,;]+$/, "").replace(/^(?:An?|The)(?= )/, (x) => x.toLowerCase());   // as it goes on a narrator's name: "..., a hoarse voice"
  // what someone is while their voice is heard and they aren't speaking on screen (the owner, 12-16)
  const narrator = (p) => ({ she: "Female narrator voice", he: "Male narrator voice" })[p.pron || "she"] || "Narrator voice";
  // The words ahead of someone who narrates: what only introduces them ("A warm woman", "We hear the", "A calm woman's") goes,
  // a clause of its own ("The rain stops and") stays. -> where the introduction starts in t. act: t is what they do ahead of
  // the line ("turns to the window and her voice"), where only what follows a comma or an "and" can be one
  const JOINS = "[,;:]|\\b(?:and|as|while|then|but|when)\\b", JOINED = new RegExp(`^([\\s\\S]*(?:${JOINS}))?\\s*([\\s\\S]*)$`, "i"), LOOSE = new RegExp(`(?:\\s|${JOINS})+$`, "i");
  const NOUN = /^(?:the|an?|his|her|their|our|my|this|that|its|one)\b/i, WHEN = /\b(?:night|morning|afternoon|evening|day|dawn|dusk|noon|midnight|week|month|year|hour|minute|moment|later)s?\b/i;
  const introduces = (t, act) => {   // no verb, nothing about where or when: only who
    if (!t) return true;
    if (/^(?:we|you|i)\s+(?:(?:can|only)\s+)*hear\b/i.test(t)) return true;
    const w = t.split(/\s+/).filter((x) => !/^(?:this|his|its|always|perhaps|sometimes)$/i.test(x));
    if (/[{<]/.test(t) || WHEN.test(t) || w.some((x) => /[^s'’]s$/i.test(x) || /^(?:is|are|was|were|has|have|had|in|on|at|to|by|over|under|into|from|with|through|across|behind|inside|outside|near|after|before)$/i.test(x))) return false;
    return NOUN.test(t) ? w.length <= 7 : !act && w.length <= 3 && !w.some((x) => /ing$/i.test(x));
  };
  function introAt(t, act) {
    let end = t.length;
    for (;;) {
      const m = JOINED.exec(t.slice(0, end)), last = m[2].trim();
      if ((act && m[1] == null) || !introduces(last, act)) return end;
      end = (m[1] || "").length;
      if (!end || !last || NOUN.test(last)) return end;   // its beginning is found: what is ahead of it is its own
      end = m[1].replace(LOOSE, "").length;   // "a warm and gentle": the rest of it is further back
      if (!introduces(m[1].slice(0, end).trim(), act)) return m[1].length;
    }
  }
  // Where a part of what a block is sent came from, as the engine marks it (storyboard.mk): only in the words sent to be
  // planned, for the window that shows what a block is sent; never in a run's
  const mk = (pid, t) => (t ? "\ue000" + [...pid].map((c) => String.fromCharCode(0xE100 + c.charCodeAt(0))).join("") + "\ue001" + t + "\ue002" : t);
  const unmark = (t) => (t || "").replace(/\ue000[\ue100-\ue17f]*\ue001/g, "").replace(/[\ue002\ue003]/g, "");
  // the parts of what a block is sent changed by hand: the film's, then the block's own ({part: words}, "" leaves it out)
  const partsOf = (b) => Object.assign({}, P.parts || {}, (b && b.parts) || {});
  // A cut inside a shot, typed in its words: "at 3s cut to ...", "3.5s, cuts to ...". Sent in H3's own form, a line of
  // its own: "[Shot 2] At 00:03.708, the shot cuts to ...". The time is how far into the shot it is as the film shows
  // it; H3's clock counts the frames the shot renders, from the 17 a shot after the first renders first, unseen
  const CUT_RX = /[ \t]*(?:\bat[ \t]+)?(?<![\w.])(\d+(?:\.\d+)?)[ \t]?(?:s|secs?|seconds?)\b[ \t]*,?[ \t]+(?:the[ \t]+(?:shot|camera)[ \t]+)?cuts?[ \t]+to\b/gi;
  // With no time ("Cut to ...") the moment is H3's to pick: "[Shot 2] The shot cuts to ...". Only where it starts a sentence:
  // "hair cut to her chin" is hair. As a shot's first words it stays as typed, as nothing comes before it
  const CUT_BARE = /[ \t]*\b(?:the[ \t]+(?:shot|camera)[ \t]+)?cuts?[ \t]+to\b/i, CUT_ANY = new RegExp(`\\s*(?:${CUT_RX.source}|${CUT_BARE.source})`, "gi");
  const cutsOf = (b) => (isFlow(b) ? [] : [...(b.text || "").matchAll(CUT_RX)].map((m) => { const t = +m[1], f = Math.round(t * FPS); return { t, f, ok: f > 0 && f < onScreen(b) }; }));
  const clockH3 = (s) => { const m = Math.floor(s / 60), r = s - 60 * m; return `${String(m).padStart(2, "0")}:${r.toFixed(3).padStart(6, "0")}`; };
  // info, when given, is told which cards on the block its words never name: info.unnamed. marks: the page's own
  // sentences marked (mk), for the plan; a sentence changed by hand is put in as it was changed
  // under a song with lyrics, the lines sung in the block follow its words, written as a sung line typed by hand
  // would be (sungText); from there on they are the block's words like any others
  function sendable(b, cards, info, marks, lead) {
    const add = sungText(b, cards), was = b.text, bare = keyless(was);
    if (!add && bare === was) return sendable0(b, cards, info, marks, lead);
    b.text = !add ? bare : ((bare || "").trim() ? stopped(bare.trim()) + " " : "") + add;
    try { return sendable0(b, cards, info, marks, lead); } finally { b.text = was; }
  }
  function sendable0(b, cards, info, marks, lead) {
    const own = partsOf(b), M = marks ? mk : (pid, t) => t, said = (pid, t) => M(pid, pid in own ? own[pid] : t);
    const text = b.text || "", rx = nameRx(cards), order = [], seen = new Set();
    const art = rx && new RegExp(`\\b(?:the|an?)\\s+(?=(?:${rx.source})(?:['’]s\\b|\\s*[^\\w\\s'’]|\\s*$))`, "gi");   // "the guitar." -> the tag alone; "the diner counter" keeps its "the"
    const tag = (t) => (rx ? t.replace(art, "").replace(rx, (n) => { const c = meantBy(cards, n); seen.add(c); return `{${tagOf(nameHere(cards, c))}}`; }) : t);
    const qs = quotes(b, cards), spoke = new Set(), voiced = new Set();
    const many = new Set(qs.filter((q) => q.speech && !q.sing && q.who).map((q) => q.who)).size > 1;   // two or more people speak here
    let out = "", at = 0, stop = null;   // stop: [where in the text, the sentence] still to be put in after a line
    const seg = (from, to) => {
      if (!stop || stop[0] < from || stop[0] > to) return tag(text.slice(from, to));
      const [i, words] = stop; stop = null;
      return tag(text.slice(from, i)) + " " + words + tag(text.slice(i, to));
    };
    qs.forEach((q, n) => {
      let lead = seg(at, q.a);
      at = q.z;
      if (!q.speech) { out += lead + text.slice(q.a, q.z); return; }
      if (q.who) {
        spoke.add(q.who); seen.add(q.who.look || meantBy(cards, q.who.name));
        if (!q.sing && !order.includes(q.who)) order.push(q.who);
        const me = `{${tagOf(q.who.name)}}`, sk = q.sing ? "" : ` (S${order.indexOf(q.who) + 1})`;
        const cut = Math.max(...[".", "!", "?", "\n"].map((ch) => lead.lastIndexOf(ch))) + 1;
        let sent = lead.slice(cut);
        if (q.verb === SAYING) sent = sent.replace(/(\}|\b(?:she|he))['’]s(?=\s+(?:\w+ly\s+)?\w+ing\b)/gi, "$1 is").replace(/\b(they)['’]re(?=\s+(?:\w+ly\s+)?\w+ing\b)/gi, "$1 are");   // "she's saying"
        const i = sent.lastIndexOf(me);
        if (i >= 0) { const e = i + me.length; if (!/^ \(S\d+\)/.test(sent.slice(e))) sent = sent.slice(0, e) + sk + sent.slice(e); }
        else if (/\b(she|he|they)\b/i.test(sent)) sent = sent.replace(/\b(she|he|they)\b/i, me + sk);
        else if (!sent.trim()) sent += me + sk + " says";
        else if (q.vo && lastOf(q.verb, sent) >= 0) { const v = lastOf(q.verb, sent); sent = sent.slice(0, v) + me + sk + " " + sent.slice(v); }   // "a calm woman's voiceover says"
        else if (q.vo || q.sing) sent = sent.trimEnd() + " " + me + sk;
        if (q.vo || q.sing) {   // H3's own phrase for a voiceover; the music videos' for a sung line
          const e = sent.lastIndexOf(me + sk) + (me + sk).length, rest = sent.slice(e), v = lastOf(q.sing ? SING : q.verb, q.sing ? rest : rest.replace(/\bin\s+(?:(?:an?|his|her|their)\s+)?(?:(?!and\b)[\w-]+\s+){0,2}?(?:whisper|murmur|shout|sigh|laugh|scream|growl|chant)\b/gi, (x) => "_".repeat(x.length)));   // "in a low whisper" is how, not the verb
          const VO = /,?\s*\b(?:(?:in|as)\s+)?(?:an?\s+|(?:his|her|their)\s+)?(?:off-?screen\s+)?voice-?\s?over\b,?/i, at0 = e - (me + sk).length;
          let pre = (v >= 0 ? rest.slice(0, v) : rest).replace(VO, "").replace(/[,:\s]+$/, ""), head = q.sing ? sent.slice(0, at0) : sent.slice(0, at0).replace(new RegExp(VO.source + "\\s*", "i"), (m0, i) => (i || /^\s/.test(m0) ? " " : ""));
          let how = "";   // how they say it: "calmly" ahead of the verb, "in a whisper" after it
          if (q.vo) {
            const verb = v >= 0 && /^sa(?:ys?|id|ying)\b/i.exec(rest.slice(v)), after = verb ? rest.slice(v + verb[0].length).replace(VO, "").replace(/^[,:\s]+|[,:\s]+$/g, "") : "";
            if (after) how = " " + after;
            pre = pre.replace(/^['’]s\b(?:\s+[\w-]+){0,4}$/, "");   // "zara's calm voice"
            if (q.verb === SAYING) pre = pre.replace(/\s*\b(?:is|are|was|were|keeps|starts|begins)(?=(?:\s+\w+ly)?\s*$)/i, "");   // "is saying", "is softly saying"
            pre = pre.slice(0, introAt(pre, true)).trimEnd();
            if (/^[,\s]*\w+ly$/i.test(pre)) { how = " " + pre.replace(/^[,\s]+/, "") + " says" + how; pre = ""; } else how = " says" + how;
          }
          const from = pre.replace(/^[,;:\s]+/, "") ? head.length : Math.max(/^\s*/.exec(head)[0].length, introAt(head));   // someone who does something as well is part of the picture, and so are the words ahead of them
          if (q.vo && !heardOnly(cards, q.who)) {   // on screen, heard as narration: no "she says"; her closed lips are a sentence of their own after the line
            const act = pre.replace(/^[,;:\s]+/, "").replace(LOOSE, ""), soft = /^\s*(\w+ly),?\s*$/i.exec(head.slice(0, from));   // "Softly, zara says"
            let h = (act ? head + me + " " + act : head.slice(0, from)).replace(LOOSE, "").trim();   // what they do in the same sentence stays
            if (soft && !act && !/^(?:finally|suddenly|early)$/i.test(soft[1])) how = " " + soft[1].toLowerCase() + how;
            if (!act && (soft || /^(?:meanwhile|then|next|now|so|later|again|still|over (?:this|that|it|the (?:shot|scene|image|picture|top)s?)|(?:from )?off-? ?screen)$/i.test(h))) h = "";
            sent = /^\s*/.exec(head)[0] + (h ? h + (/[.!?]$/.test(h) ? " " : ". ") : "") + `{${realOf(q.who).name}.narrator}` + sk + how + " in an off-screen voiceover:";
          } else if (q.vo) sent = head.slice(0, from).replace(/([^\s])$/, "$1 ") + me + sk + pre + how + " in an off-screen voiceover:";
          else sent = head + me + sk + pre + (q.sing ? ` sings along to {${cards.song.name}}, ${pron(q.who)[1].toLowerCase()} lips matching every word:` : "");
        }
        // their voice, at their first line in the block, straight after the verb: "says in a hoarse voice," (H3's guide)
        const note = !q.vo && !q.sing && !voiced.has(q.who) && voiceOf(cards, q.who);
        if (note) { voiced.add(q.who); const v = lastOf(q.verb, sent), m = v >= 0 && new RegExp(q.verb.source, "i").exec(sent.slice(v)); if (m) sent = sent.slice(0, v + m[0].length) + " in " + note + sent.slice(v + m[0].length); }
        lead = lead.slice(0, cut) + sent;
      }
      lead = lead.replace(/\s+$/, "");
      const inner = q.inner.replace(/[,;:]+$/, ""), ends = /[.!?]$/.test(inner) ? "" : /[.!?]/.test(text[q.z] || "") ? text[q.z] : ".";   // a line cut off with a comma ends on a full stop
      if (ends && ends === text[q.z]) at = q.z + 1;
      out += lead + (/[\w)}]$/.test(lead) ? "," : "") + (lead ? " " : "") + `<d>[${(P.language || "English").trim()}] ${inner}${ends}</d>`;
      // narrated: what they go on to do in the same sentence ("... and walks out") gets them back as its subject
      if (q.vo && q.who && !heardOnly(cards, q.who)) { const m = /^\s*,?\s*(?:and|then)\s+(?=[a-z])/.exec(text.slice(at)); if (m) { out += ` {${tagOf(q.who.name)}} `; at += m[0].length; } }
      // the line is closed off: "... stops talking." straight after it, or after the sentence it sits in
      if (!q.who || q.sing || (q.vo && heardOnly(cards, q.who))) return;   // who stops isn't known, or no one seen was talking
      if (many && !q.vo) return;   // two or more speak in this block: no "stops talking"
      const words = q.vo ? said("say:lips", `{${tagOf(q.who.name)}}'s lips remain completely closed.`) : said("say:stop", q.who.pron === "they" ? "They stop talking." : pron(q.who)[0] + " stops talking."), end = n + 1 < qs.length ? qs[n + 1].a : text.length;
      if (!words) return;
      const tail = text.slice(q.z, end), dots = /^[.!?]*/.exec(tail)[0].length, rest = tail.slice(dots);
      const fresh = /^\s+[A-Z"“{]/.test(rest) || (rx && new RegExp(`^\\s+(?:${rx.source})`, "i").test(rest));   // a new sentence, or a card's name opening one
      if (!rest.trim() || fresh) { out += " " + words; at = q.z + dots; }
      else { const m = /[.!?](?=\s|$)/.exec(tail); if (m) stop = [q.z + m.index + 1, words]; }
    });
    out = (out + seg(at, text.length)).trim();
    // a card that is on the block and never named in its words: H3 is handed it and told nothing about it. A place
    // can only mean one thing, so the block is told it is set there, unless its words are set in another ("in the garden",
    // "The garden is dark"; not "walks to the garden"); the rest are flagged under the box
    const unnamed = cards.filter((c) => isSubject(c) && !heardOnly(cards, c) && !seen.has(c));
    const away = unquoted(b, cards), there = rx && [...away.matchAll(rx)].some((m) => meantBy(cards, m[0]).kind === "place" && /(?:^|[.!?\n]\s*|\b(?:in|inside|at|on|within|around|across|outside)\s+)(?:(?:the|an?)\s+)?$/i.test(away.slice(0, m.index)));
    const still = heldStill(b, cards), places = (there ? [] : unnamed.filter((c) => c.kind === "place")).filter((c) => c !== still);
    const view = still ? said("say:frame", `A static, locked-off view of {${tagOf(nameHere(cards, still))}}.`) : "";   // the words the owner's chalkboard scene was held still with
    const scene = places.length ? said("say:scene", `The scene is set in ${listed(places.map((c) => `{${tagOf(nameHere(cards, c))}}`))}.`) : "";
    if (scene) out = scene + (out ? " " + out : "");
    if (view) out = view + (out ? " " + out : "");
    if (info) { info.unnamed = unnamed; info.set = view ? [...places, still] : places; }
    // a copied recording is on and no one sings or speaks a line of it here: mouths stay closed (the owner's wording)
    if (cards.song && cards.song.quiet && !qs.some((q) => q.speech)) {
      const seenHere = people(cards).filter((p) => !heardOnly(cards, p));
      let line = seenHere.length === 1 ? pron(seenHere[0])[1] + " mouth stays closed; no one speaks." : seenHere.length === 2 ? "Neither of them speaks."
        : seenHere.length ? `${listed(seenHere.map((p) => `{${tagOf(p.name)}}`))} keep their mouths closed; no one sings.` : "";
      line = line && said("say:quiet", line);
      if (line) out = (out + (out && !/[.!?>]$/.test(out) ? "." : "") + " " + line).trim();
    }
    if (!isFlow(b) && text.search(CUT_ANY) >= 0) {   // the cuts typed in it, outside its spoken lines; one past its end isn't made
      let n = 1, first = new RegExp("^\\s*" + CUT_BARE.source, "i").test(text);
      out = out.split(/(<d>[\s\S]*?<\/d>)/).map((part, k) => (k % 2 ? part : part.replace(CUT_ANY, (m0, sec, off, str) => {
        const before = unmark(str.slice(0, off)).trim(), dot = before && !/[.!?>:]["”]?$/.test(before) ? "." : "";
        if (sec == null) {
          if (first) { first = false; return m0; }
          return dot && !/^\s*\n/.test(m0) ? m0 : dot + "\n" + M("fmt:cut", `[Shot ${++n}] The shot cuts to`);
        }
        const f = Math.round(+sec * FPS); if (!(f > 0 && f < onScreen(b))) return "";   // the warning under the words says so; the words after it stay
        return dot + "\n" + M("fmt:cut", `[Shot ${++n}] At ${clockH3(((lead || 0) + shownToRaw(b, f)) / FPS)}, the shot cuts to`);
      }))).join("").replace(/^\n+/, "");
    }
    return out.replace(/\{(look|music|task|summary|soundscape|beat)\}/gi, "$1").replace(/\{(\w+?)__l__(\w+)\}/g, "{$1.$2}");
  }
  function tintHTML(b, cards) {   // the same words with what the page understood coloured in; laid behind the box
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;"), text = b.text || "", rx = nameRx(cards, true, true), key = keyFrom(b);
    const mark = (x) => { if (keyNo(x)) return key && keyName(key) === x.toLowerCase() ? `<mark class="keystone">${esc(x)}</mark>` : esc(x); const c = meantBy(cards, x), hue = colOf(c); return `<mark class="${c.kind}"${hue ? ` style="background:${hue}55"` : ""}>${esc(x)}</mark>`; };
    const plain = (t) => (rx ? t.split(rx).map((x, k) => (k % 2 ? mark(x) : esc(x))).join("") : esc(t));
    let out = "", at = 0;
    for (const q of quotes(b, cards)) {
      out += plain(text.slice(at, q.a)) + (q.speech ? `<mark class="sp" data-who="${q.who ? esc(q.who.name) : q.unsure ? "who?" : "spoken"}">` : '<mark class="q">') + esc(text.slice(q.a, q.z)) + "</mark>";
      at = q.z;
    }
    return out + plain(text.slice(at)) + "\n ";
  }
  // a card's name in another card's words means that card, as it does in a shot's
  function wrapNames(t, self) {   // self: the card the words are on, whose own name is just a word there
    t = keyless(t);
    const plus = /^\+[\w.]+\s+/.exec(t || ""), head = plus ? plus[0] : "", rx = nameRx(P.cards.filter((c) => c !== self), false);
    const body = (t || "").slice(head.length);
    return head + (rx ? body.replace(new RegExp(`\\b(?:the|an?)\\s+(?=(?:${rx.source})(?:['’]s\\b|\\s*[^\\w\\s'’]|\\s*$))`, "gi"), "").replace(rx, (n) => `{${n.toLowerCase()}}`) : body);
  }
  const stopped = (t) => (/[.!?]$/.test(t) ? t : t + ".");
  const trimOf = (c) => (c.t0 || c.t1 ? { start: +c.t0 || 0, end: +c.t1 || null } : null);
  // a video card's crop and mirror, as the media loader's list says them
  const vidSet = (c) => Object.assign({}, c.kind === "video" && c.crop ? { crop: c.crop } : {}, c.kind === "video" && c.mirror ? { mirror: true } : {});
  const fileKey = (c) => (trimOf(c) ? `${c.file}@${+c.t0 || 0}-${+c.t1 || ""}` : c.file) + (c.kind === "video" && (c.crop || c.mirror) ? "#" + JSON.stringify(vidSet(c)) : "");
  // the sounds and videos as they are used: a card for the text per way of using one ("main.copy", "main.under")
  const masked = (u) => u.use === "swap" && !!u.masked && !!oneLine(u.of);   // remade only around who they replace
  // how a swap's mask is shaped, as the media loader's mask window has it: grown, softened, inverted, and how who they
  // replace is hidden in what H3 is shown. The text's words for it ("" = as it always was: grown 16, nothing else)
  const MASK0 = { grow: 16, feather: 0, invert: false, hide: "off", blur: 24 };
  const maskOf = (u) => Object.assign({}, MASK0, ...Object.keys(MASK0).filter((k) => u[k] != null).map((k) => ({ [k]: u[k] })));
  const maskWords = (u) => {
    const m = maskOf(u), t = [];
    if (m.grow !== 16) t.push(`grow ${m.grow}`); if (m.feather) t.push(`feather ${m.feather}`); if (m.invert) t.push("invert");
    if (m.hide !== "off") t.push(`hide ${m.hide}` + (m.hide !== "invert" ? ` ${m.blur}` : ""));
    return t.join(", ");
  };
  // the size a video is handed to H3 at, by its short edge: 480p (detail), 360p (motion only), or H3's own (about 768p)
  const VSIZES = [["480", "480p, for detail"], ["360", "360p, motion only"], ["own", "H3's own size (about 768p)"]];
  const vidSize = (u) => { const c = cardOf(u.card) || {}; return c.kind === "video" && c.file && ["roll", "whole"].includes(howOf(u)) ? u.size || "480" : null; };
  function fileEntries() {
    const pos = posMap(), out = new Map(), names = new Set(), meets = (x, y) => pos.get(x.a) <= pos.get(y.b) && pos.get(y.a) <= pos.get(x.b);
    for (const u of [...P.uses].sort((x, y) => pos.get(x.a) - pos.get(y.a))) {
      const c = cardOf(u.card); if (!c || !isFile(c) || !(c.file || fileMod(c))) continue;
      const how = howOf(u), lines = fileLines(u), snd = keepsSound(u), db = how === "under" ? dbOf(u) : null;
      let key = placed(u) ? "placed " + u.id : JSON.stringify([c.id, u.use, how, lines, snd, db, how === "frames" ? +u.tail || 22 : 0, u.use === "swap" && masked(u) ? [oneLine(u.of), maskWords(u)] : "",
                                  how === "guide" ? [u.guide || "edges, people free", +(u.strength ?? 1)] : 0, vidSize(u)]);
      if (out.has(key) && out.get(key).uses.some((x) => vin(x) !== vin(u) && meets(x, u))) key += u.id;   // two parts of one video on the same shot: two videos
      if (!out.has(key)) {
        let nm = `${c.name}.${u.use}`, k = 1; while (names.has(nm)) nm = `${c.name}.${u.use}${++k}`; names.add(nm);
        out.set(key, { name: nm, card: c, how, lines, snd, db, uses: [], like: u, mod: fileMod(c) });
      }
      out.get(key).uses.push(u);
    }
    return [...out.values()];
  }
  // a shot that starts on the last frames of a video: a bar for "carry on from where it ends" that starts on it
  const carriesOnAt = (sh) => { const u = sh && P.uses.find((x) => x.a === sref(sh) && x.use === "continue" && (cardOf(x.card) || {}).kind === "video" && (cardOf(x.card) || {}).file); return u ? { u, c: cardOf(u.card) } : null; };
  // Typed words as the storyboard reads them: a > or ~ standing alone would start a piece, and words that start
  // with a setting's word ("solo violin", "5s later") would be read as that setting. A no-break space before
  // the mark, and ahead of a block's words, keeps them words; the engine strips it from the words it sends
  const noMark = (t) => (t || "").replace(/(^|[ \t])([>~])(?=[ \t\r\n]|$)/gm, (m0, a, b) => "\u00a0" + b);
  const asWords = (t) => (t ? "\u00a0" + noMark(t) : t);
  // what a variant with no picture of its own keeps when nothing is typed: what it is, from the one it borrows
  function borrowedKeep(c, noMods) {
    const base = cardOf(c.of) || {}, is = oneLine(c.is).replace(/[.]+$/, "").replace(/^(?:an?)\s+/i, "the ");   // it means the one shown
    return is && ((base.pics || []).length || (base.clips || []).length || (!noMods && lookMod(base))) ? `${is}, from <Picture>` : is;
  }
  // opt.only: a set of shot numbers (from 0) to write, the rest left out; opt.solo: the block a run is for
  function compile(opt = {}) {
    sungMemo = null;
    tidy();   // a setting (bridge method, keystone, lead-in) can change what a block renders and where its pictures can go
    const pics = [], num = new Map();
    for (const c of P.cards) if (!isWords(c)) for (const f of c.pics || []) if (!num.has(f)) { pics.push(f); num.set(f, pics.length); }
    for (const s of P.shots) for (const p of [...(s.pins || []), ...(s.join.kind === "flow" ? s.join.pins || [] : [])]) if (p.file && !num.has(p.file)) { pics.push(p.file); num.set(p.file, pics.length); }
    // videos: the ones a person, place or thing comes from (no sound), then each way a video card is used
    const vids = [], clipNo = new Map(), entries = fileEntries();
    for (const c of P.cards) if (isSubject(c)) for (const f of c.clips || []) if (!clipNo.has(f)) { vids.push({ file: refFile(f), key: f, snd: false, set: loaderSet(refSet(f)) }); clipNo.set(f, vids.length); }
    for (const e of entries) if (e.card.kind === "video" && !e.mod) { vids.push({ file: e.card.file, key: fileKey(e.card), snd: e.snd, set: Object.assign(trimOf(e.card) ? { trim: trimOf(e.card) } : {}, vidSet(e.card)) }); e.n = vids.length; }
    // sounds as the loader numbers them: the videos' own first, then the rest (voices, then each way a sound card is used)
    const tracks = vids.filter((v) => v.snd).length, trackNo = (n) => vids.slice(0, n).filter((v) => v.snd).length;
    const sounds = [], snum = new Map(), trims = new Map();
    for (const c of P.cards) if (c.kind === "person" && c.voice && !snum.has(c.voice)) { sounds.push(c.voice); snum.set(c.voice, tracks + sounds.length); }
    for (const e of entries) if (e.card.kind === "sound" && !e.mod) { sounds.push(e.card.file); trims.set(sounds.length - 1, partOf(e.like)); e.n = tracks + sounds.length; }
    const head = [], mods = new Map();   // mods: the RefMods the film's cards use, by name: which of its look and voice
    const modLine = (x, ch) => { if (!x || opt.noMods) return;
      const m = mods.get(x.name) || { name: x.name, look: null, voice: false, mtime: x.mtime }; if (ch === "look") { m.look = x.kind; m.vfile = x.file; } else { m.voice = true; m.afile = x.file; } mods.set(x.name, m);
      head.push(`  refmod: ${x.name}, ${ch} ${numW(x.w)}`); };
    for (const c of orderedCards()) {
      const nm = cardName(c);
      if (isFile(c)) continue;
      if (isLora(c)) {   // a LoRA of its own: on the blocks that name it, or wherever the card it goes with is seen
        if (!c.file || c.file === "none") continue;
        head.push(`lora ${nm}: ${c.file}, ${numW(strengthOf(c))}`);
        for (const k of ["picture", "sound", "words"]) if (said(c[k]) && +c[k] !== 1) head.push(`  ${k}: ${numW(+c[k])}`);
        if (oneLine(c.blocks)) head.push(`  blocks: ${oneLine(c.blocks)}`);
        const t = c.follows && cardOf(c.follows);
        if (t) head.push(`  goes with: ${cardName(t)}`);
        continue;
      }
      if (isWords(c)) {
        head.push(`${c.kind} ${nm}: ${wrapNames(oneLine(c.is))}`);
        if (c.kind === "look" && !opt.raw && colourWords(c)) head.push(`  colour: ${colourWords(c)}`);
        if (c.kind === "look" && !opt.raw && lutOn(c)) head.push(`  lut: ${c.lut.file}${mixOf(c) < 1 ? ", " + mixOf(c) : ""}`);
        if (c.kind === "camera" && oneLine(c.move)) head.push(`  move: ${wrapNames(oneLine(c.move))}`);
        continue;
      }
      const n = (c.pics || []).map((f) => num.get(f)), v = isSubject(c) ? (c.clips || []).map((f) => clipNo.get(f)) : [];
      head.push(`${c.kind} ${nm}:${n.length ? " image " + n.join(", ") : ""}${v.length ? (n.length ? ", " : " ") + "video " + v.join(", ") : ""}`);
      if (c.kind === "picture") {   // in the person's own words: what it is, and what to take from it
        const is = oneLine(c.is), keep = oneLine(c.keep), typed = (t) => /^[<{(]/.test(t) || t.includes("<Picture>");
        if (is) head.push(`  is: ${wrapNames(typed(is) ? is : "<Picture> is " + stopped(is), c)}`);
        if (keep) head.push(`  keep: ${wrapNames(typed(keep) || LEVELS.some(([l]) => keep.startsWith(l)) ? keep : `${c.level || "weak_reference"} - ${keep}`, c)}`);
        head.push("  job: reference generation");
        if (!n.length) modLine(lookMod(c), "look");
        continue;
      }
      if (oneLine(c.is)) head.push(`  is: ${oneLine(c.is)}`);
      let keep = oneLine(c.keep), level = c.level && c.level !== "fully_preserved" ? c.level : "";
      // a variant with no picture of its own changes the one it borrows: kept in part, as its box says (the owner, 12-16)
      if (c.of && !(c.pics || []).length && !(c.clips || []).length && !c.level) {
        level = "partially_preserved";
        if (!keep) keep = borrowedKeep(c, opt.noMods);
      }
      if (keep || level) head.push(`  keep: ${level ? level + (keep ? " - " + keep : "") : keep}`);
      const voice = c.voice;
      if (c.kind === "person" && voice) head.push(`  voice: audio ${snum.get(voice)}`);   // the note goes in their line
      modLine(lookMod(c), "look");
      if (c.kind === "person" && !voice) modLine(voiceMod(c), "voice");
      // only heard somewhere: named as a narrator's voice there, never by their looks (the owner, 12-16; from a report that it worked)
      // and what is typed of their voice after it: H3's guide names someone unseen by a stable voice description, then (S1)
      const how = c.kind === "person" ? asLike(c.voiceNote) : "";
      if (c.kind === "person" && (!c.of || how)) head.push(`  heard: ${narrator(baseOf(c)).toLowerCase()}${how ? ", " + how : ""}`);
    }
    for (const e of entries) {
      const L = e.lines, kind = e.card.kind === "video" ? "video" : e.how === "copy" ? "song" : "sound";
      if ((e.mod && opt.noMods) || (opt.raw && e.how === "under")) continue;   // laid under the film afterwards: never in a take
      head.push(e.mod ? `${kind} ${e.name}:` : `${kind} ${e.name}: ${kind === "video" ? "video" : "audio"} ${e.n}${L.sung ? ", sung by " + L.sung : L.plain ? ", as it is" : ""}`);
      if (e.mod) modLine(e.mod, kind === "video" ? "look" : "voice");
      if (kind === "video" && masked(e.like)) head.push(`  mask: ${oneLine(e.like.of)}`);
      if (kind === "video" && masked(e.like) && maskWords(e.like)) head.push(`  mask shape: ${maskWords(e.like)}`);
      if (kind === "video" && vidSize(e.like) && vidSize(e.like) !== "own") head.push(`  size: ${vidSize(e.like)}p`);
      if (kind === "video" && e.how === "guide") head.push(`  guide: ${e.like.guide || "edges, people free"}`);
      for (const x of L.is) head.push(`  is: ${wrapNames(x, e.card)}`);
      for (const x of L.keep) head.push(`  keep: ${wrapNames(x, e.card)}`);
      if (L.job && !L.sung && !L.plain) head.push(`  job: ${L.job}`);
      if (L.sum) head.push(`  summary: ${wrapNames(L.sum, e.card)}`);
      if (L.amb) head.push(`  soundscape: ${wrapNames(L.amb, e.card)}`);
    }
    const lines = [], refs = [], heard = new Map(), going = new Map();   // going: a file's way of use that is on -> the bar it is on by
    let on = [], prev = -1;
    const step = (ref) => {   // the cards on a block, and what its line says to get there from the block before
      const all = onAtRef(ref), cards = all;
      const lw = lorasAt(ref).filter((l) => !l.follows || isFile(cardOf(l.follows) || {})).map(cardName);
      const mine = cards.filter((c) => !isFile(c)), want = [...mine.map(cardName), ...lw], names = [];
      for (const o of [...on]) if (!want.includes(o) && on.includes(o)) { names.push("-" + o); on = on.filter((x) => x !== o && !x.startsWith(o + ".")); }
      mine.forEach((c, k) => {
        const w = want[k], only = all.heard.has(c.id);   // named again when they go from seen to only heard, or back
        if (on.includes(w) && !!heard.get(w) === only) return;
        const also = isSubject(c) && on.some((x) => x !== w && x.split(".")[0] === w.split(".")[0]);   // beside another look of the same card
        names.push((also ? "also " : "") + (only ? "voice " : "") + w); heard.set(w, only);
        if (!on.includes(w)) on.push(w);
      });
      for (const w of lw) if (!on.includes(w)) { names.push(w); on.push(w); }
      const shot = ref[0] === "s", here = entries.filter((e) => !(e.mod && opt.noMods) && !(opt.raw && e.how === "under") && e.uses.some((u) => all.uses.includes(u)));
      for (const [e, u0] of [...going]) if ((!here.includes(e) && (shot || e.how !== "under")) || (shot && here.includes(e) && !e.uses.some((u) => u === u0 && all.uses.includes(u)))) {   // a mixed sound stops on a shot, gliding over the flow before it; on another bar of it, it starts again
        if (!(placed(u0) && e.how === "under")) names.push("-" + e.name);   // an overlay ends by itself
        going.delete(e);
        if (e.snd) names.push("-audio " + trackNo(e.n));
      }
      for (const e of here) if (e.how === "frames") {   // carries on from its last frames: on the shot its bar starts on
        const u = e.uses.find((x) => x.a === ref);
        if (u && shot) names.push(`continue ${e.name} ${+u.tail || 22}`);
      }
      for (const e of here) if (!going.has(e) && e.how !== "frames") {
        const u = e.uses.find((x) => all.uses.includes(x)); going.set(e, u);
        if (placed(u)) {
          const off = +u.off || 0, db = e.how === "under" ? e.db : +u.db || 0, sign = (v) => (v > 0 ? "+" : "") + v;
          names.push(e.how === "under" ? `mix ${e.name}${off ? ` frame ${off}` : ""} ${e.db}${looped(u) ? ` loop${u.run != null ? " " + Math.round(u.run) : ""} fade ${ambFade(u)}` : ""}` : off || db || !shot ? `copy ${e.name}${off ? ` frame ${off}` : ""}${db ? " " + sign(db) : ""}` : e.name);
          continue;
        }
        const from = vin(u) ? ` from ${vin(u)}` : "";
        names.push(e.how === "under" ? `mix ${e.name} ${e.db}` : e.how === "roll" ? `roll ${e.name}${from}` : e.how === "guide" ? `guide ${e.name} ${+(e.like.strength ?? 1)}${from}` : e.name);
        if (masked(e.like)) names.push(`edit ${e.name}${from}`);
        if (e.snd) names.push(`copy audio ${trackNo(e.n)}${from}`);
      }
      if ((blockOf(ref) || {}).hush) names.push("copied only"); else if (copiedInPart(ref, all.uses)) names.push("copied in part");
      return [cards, names.length ? " " + names.join(", ") : ""];
    };
    keyNos = new Map();
    P.shots.forEach((sh, i) => {
      if (opt.only && !opt.only.has(i)) return;
      keyNos.set(sh.id, keyNos.size + 1);
      if (prev >= 0 && prev === i - 1) {
        const before = P.shots[prev], j = before.join;
        if (j.kind === "flow") {
          const cs = cmpSlot && cmpSlot.b === j ? cmpSlot : {};
          const tok = [`${cs.frames || j.frames}f`, `seed ${cs.seed || j.seed}`, KEYF() ? "overlap 5" : `overlap ${cs.hin || j.hin} ${cs.hout || j.hout}`];
          if (redraw(j)) tok.push(`redraw ${redraw(j)}`);
          if (j.ends !== "both") tok.push(`overlap ${j.ends}`);
          tok.push(...ownTokens(j), ...anchorTok(jref(before), num));
          for (const p of j.pins || []) if (num.has(p.file)) tok.push(`pin image ${num.get(p.file)} ${pinWords(p, j)}`);
          if (opt.solo === jref(before)) tok.push("solo");
          if (!opt.raw) tok.push(...postTokens(j));
          if (opt.drafts && opt.drafts.has(jref(before))) tok.push("draft");
          const [jcards, jnames] = step(jref(before));
          lines.push(`~ ${tok.join(" ")}${jnames}\n${asWords(sendable(j, jcards, null, opt.marks))}`.trim());
          refs.push(jref(before));
        }
      }
      const [cards, names] = step(sref(sh));
      const cs = cmpSlot && cmpSlot.b === sh ? cmpSlot : {};
      const tok = [`${sh.frames}f`, `seed ${cs.seed || sh.seed}`];
      if (refs.length && (cs.keystone || sh.keystone !== "film")) { const s = keyFrom(sh); tok.push(`keystone ${cs.keystone || (s && keyNos.get(s.id)) || "off"}`); }
      tok.push(...ownTokens(sh));
      if (!opt.raw) tok.push(...postTokens(sh));   // done after rendering: written only where the film is put together
      if (opt.drafts && opt.drafts.has(sref(sh))) tok.push("draft");
      for (const p of sh.pins || []) if (num.has(p.file)) tok.push(`pin image ${num.get(p.file)} ${pinWords(p, sh)}`);
      if (opt.solo === sref(sh)) tok.push("solo");
      lines.push(`> ${tok.join(" ")}${names}\n${asWords(sendable(sh, cards, null, opt.marks, headOf(refs.length, (sh.pins || []).map((p) => pinWords(p, sh)))))}`.trim());
      refs.push(sref(sh));
      prev = i;
      const lj = i === P.shots.length - 1 && flowAfter(sh);   // the flow back into shot 1: the film loops
      if (lj && (!opt.only || opt.only.has(0))) {
        const tok = [`${lj.frames}f`, `seed ${lj.seed}`, KEYF() ? "overlap 5" : `overlap ${lj.hin} ${lj.hout}`];
        if (redraw(lj)) tok.push(`redraw ${redraw(lj)}`);
        if (lj.ends !== "both") tok.push(`overlap ${lj.ends}`);
        for (const p of lj.pins || []) if (num.has(p.file)) tok.push(`pin image ${num.get(p.file)} ${pinWords(p, lj)}`);
        tok.push(...ownTokens(lj), ...anchorTok(jref(sh), num), "loop");
        if (!opt.raw) tok.push(...postTokens(lj));
        if (opt.drafts && opt.drafts.has(jref(sh))) tok.push("draft");
        const [jcards, jnames] = step(jref(sh));
        lines.push(`~ ${tok.join(" ")}${jnames}\n${asWords(sendable(lj, jcards, null, opt.marks))}`.trim());
        refs.push(jref(sh));
      }
    });
    // the parts of what a block is sent changed by hand, as the storyboard has them (its section 5). The page's own
    // sentences (say:) are changed where it writes them (sendable); they are in the text so it reads back whole
    const nm = namesOf(refs);
    for (const [id, v] of Object.entries(P.parts || {})) head.push(`part: ${id} = ${JSON.stringify(v)}`);
    refs.forEach((r, k) => { const b = blockOf(r); if (!b) return;
      for (const [id, v] of Object.entries(b.parts || {})) head.push(`part ${nm[k]}: ${id} = ${JSON.stringify(v)}`);
      if (b.prompt != null) head.push(`part ${nm[k]}: prompt = ${JSON.stringify(b.prompt)}`); });
    const media = pics.map((r) => refItem("picture", r))
      .concat(vids.map((v) => ({ kind: "video", file: v.file, name: v.file.split("/").pop(), enabled: true, royale_stretches: true, has_audio: v.snd, audio_mode: v.snd ? "paired" : "off", ...v.set })))
      .concat(sounds.map((r, k) => (trims.has(k) ? { kind: "audio", file: r, name: r.split("/").pop(), enabled: true, ...(trimOf(trims.get(k)) ? { trim: trimOf(trims.get(k)) } : {}) } : refItem("audio", r))));
    // start: with nothing after it: nothing loaded is handed over by default. Everything the page loads is on a card
    // or pinned, and goes only where that says; a pinned picture of a block left out of a partial run stays a pin
    head.unshift("start:");
    return { mods: [...mods.values()], entries, vids, tracks: vids.map((v) => v.snd), soundKeys: sounds.map((f, k) => (trims.has(k) ? fileKey(trims.get(k)) : f)), sounds, prompt: (P.scene || "").trim() || layoutText(), storyboard: noMark(head.join("\n")) + "\n\n" + lines.join("\n\n"), media, pics, refs };
  }
  function postTokens(b) {   // what is done to a block after rendering, as the text says it (storyboard.py)
    const t = [];
    if (!isFlow(b)) {
      if (cutA(b) || cutB(b)) t.push(`trim ${cutA(b)} ${cutB(b)}`);
      if (spd(b) !== 1) t.push(`speed ${spd(b)}`);
      if (b.rev) t.push("reverse");
      if (frz(b)[0] || frz(b)[1]) t.push(`freeze ${frz(b)[0]} ${frz(b)[1]}`);
      if (fadeOf(b)[0] || fadeOf(b)[1]) t.push(`fade ${fadeOf(b)[0]} ${fadeOf(b)[1]}`);
      if (disOf(b)) t.push(`dissolve ${disOf(b)}`);
    }
    if (b.mute) t.push("mute"); else if (+b.vol) t.push(`volume ${+b.vol}`);
    return t;
  }
  // a look's colour settings: black and white, brightness, contrast, saturation, gamma, warmth (the engine's grade)
  const COLOUR = [["brightness", "Brightness", -100, 100, 1, 0], ["contrast", "Contrast", -100, 100, 1, 0], ["saturation", "Saturation", 0, 200, 1, 100],
                  ["gamma", "Gamma", 0.2, 3, 0.05, 1], ["warmth", "Warmth", -100, 100, 1, 0]];
  const tintOf = (c) => { const t = { bw: !!c.bw, lut: lutOn(c) ? c.lut.file : null, mix: mixOf(c) }; for (const [k, , , , , d] of COLOUR) t[k] = c.col && said(c.col[k]) ? +c.col[k] : d; return t; };
  // a look's LUT: {file: in the pack's library or Comfy's input folder, mix: 0..1, 1 when not said}
  const lutOn = (c) => !!(c.lut && c.lut.file), mixOf = (c) => (c.lut && said(c.lut.mix) ? +c.lut.mix : 1);
  const colourWords = (c) => { const t = tintOf(c), w = t.bw ? ["black and white"] : [];
    for (const [k, , , , , d] of COLOUR) if (t[k] !== d) w.push(`${k} ${t[k]}`); return w.join(", "); };
  // H3's own six sections, written by the page unless the film has a layout of its own (the Whole film window).
  // The slots are filled per block by the node: the kind of job, the looks, soundscape and music that are on.
  // what the film is, as it goes to every block: its cards' names are the cards, as in a shot's words; quotes are only talk
  const aboutSent = () => { const rx = nameRx(P.cards), art = rx && new RegExp(`\\b(?:the|an?)\\s+(?=(?:${rx.source})(?:['’]s\\b|\\s*[^\\w\\s'’]|\\s*$))`, "gi");
    return oneLine(keyless(P.about)).split(QUOTED).map((t, k) => (k % 2 || !rx ? t : t.replace(art, "").replace(rx, (n) => `{${n.toLowerCase()}}`))).join(""); };
  const layoutText = () => ["subject_definitions:", "", "summary:", ["{task}", aboutSent() + (oneLine(P.about) && P.cards.some((c) => c.kind === "summary") && /[^.!?]$/.test(oneLine(P.about)) ? "." : ""), P.cards.some((c) => c.kind === "summary") ? "{summary}" : ""].filter(Boolean).join(" "), "", "retention_analysis:", "", "detailed_description:", "{look}", "[Shot 1] {beat}",
                            "", "overall_soundscape:", "{soundscape}", "", "non_diegetic_music:", "{music}"].join("\n");
  // a block's own settings, in place of the film's: steps, sampler, scheduler, shifts, LoRA strengths
  const OWN_SET = [["steps", "steps"], ["sampler", "sampler"], ["scheduler", "scheduler"], ["shift", "shift"], ["audio_shift", "audio shift"],
                   ["eta", "eta"], ["s_noise", "s noise"], ["pin_hold", "pin hold"], ["pin_hold_sound", "pin hold sound"]];
  const SIDES = ["picture", "sound", "words"];
  const said = (v) => v != null && v !== "";
  const numW = (v) => { const x = +v; return Math.abs(x) < 1e-6 ? 0 : +x.toFixed(6); };   // a number as the storyboard reads it (never 1e-7)
  const hasOwn = (b) => !!b.own && ownTokens(b).length > 0;
  // while a comparison is written out: { b, own: {key: slot}, loras: {file: {strength, file, picture, sound, words, blocks: slot}},
  // keystone, hin, hout, frames, seed: slot }, that block's settings given as the run's slots
  let cmpSlot = null;
  let keyNos = new Map();   // each shot's number in the storyboard written last (a run of a few of them counts its own)
  const refOf = (b) => { for (const s of P.shots) { if (s === b) return sref(s); if (s.join === b) return jref(s); } return null; };
  // a block's own LoRA settings, file by file: { strength, file (another in its place), picture, sound, words, blocks }
  function ownLoras(b, c) {
    const o = b.own || {}, out = {};
    const fs = new Set([...Object.keys(o.loras || {}), ...Object.keys(o.lfile || {}), ...Object.keys(o.lside || {}), ...Object.keys((c && c.loras) || {})]);
    for (const f of fs) {
      const x = Object.assign({}, (o.lside || {})[f] || {});
      if (said((o.loras || {})[f])) x.strength = +o.loras[f];
      if (said((o.lfile || {})[f]) && o.lfile[f] !== f) x.file = o.lfile[f];
      Object.assign(x, (c && c.loras && c.loras[f]) || {});
      for (const k of Object.keys(x)) if (!said(x[k])) delete x[k];
      if (Object.keys(x).length) out[f] = x;
    }
    return out;
  }
  function ownTokens(b) {
    const c = cmpSlot && cmpSlot.b === b ? cmpSlot : null, o = Object.assign({}, b.own || {}, c ? c.own : {});
    const t = OWN_SET.filter(([k]) => said(o[k])).map(([k, w]) => `${w} ${typeof o[k] === "number" ? numW(o[k]) : o[k]}`);
    const L = ownLoras(b, c), on = Object.keys(L).length ? lorasOn(refOf(b)) : new Map();
    for (const [f, x] of Object.entries(L)) {
      const s = said(x.strength) ? x.strength : (on.get(f) || { s: 1 }).s, num = (v) => (typeof v === "number" ? numW(v) : v);
      const tail = SIDES.filter((k) => said(x[k])).map((k) => ` ${k} ${num(x[k])}`).join("") + (said(x.blocks) ? ` blocks ${String(x.blocks).replace(/,/g, "+")}` : "");
      if (said(x.file)) t.push(`lora "${f}" 0`, `lora "${x.file}" ${num(s)}${tail}`);   // another file in its place: this one off, that one on
      else t.push(`lora "${f}" ${num(s)}${tail}`);
    }
    return t;
  }
  // the LoRAs a block is rendered with, and the strength each has there before its own settings: the film's that are
  // on, then those of the cards on it that are seen (a variant's, or the one it is a variant of)
  const filmLoras = () => (P.settings.loras || []).filter((l) => l.on && l.file && l.file !== "none" && +l.strength);
  const strengthOf = (l) => (said(l.strength) ? +l.strength : 1);
  function lorasOn(ref) {
    const out = new Map();
    for (const l of filmLoras()) out.set(l.file, { s: +l.strength, from: "the film", src: l });
    for (const l of lorasAt(ref)) out.set(l.file, { s: strengthOf(l), from: cardName(l), src: l });
    return out;
  }
  // The LoRA cards on a block: on their own bars, or going with a card that is seen there (one of its variants
  // counts, unless a LoRA goes with that variant itself). A sound or video it goes with: wherever that file's bars are
  function lorasAt(ref) {
    const ls = P.cards.filter((l) => isLora(l) && l.file && l.file !== "none");
    if (!ls.length) return [];
    const pos = posMap(), at = pos.get(ref), covers = (u) => pos.get(u.a) <= at && at <= pos.get(u.b);
    const cs = onAtRef(ref), seen = cs.filter((c) => !cs.heard.has(c.id));
    const followed = new Set(ls.filter((l) => l.follows).map((l) => l.follows));
    return ls.filter((l) => {
      if (!l.follows) return P.uses.some((u) => u.card === l.id && covers(u));
      const t = cardOf(l.follows); if (!t) return false;
      if (isFile(t)) return P.uses.some((u) => u.card === t.id && covers(u));
      return seen.some((c) => c.id === t.id || (c.of === t.id && !followed.has(c.id)));
    });
  }
  // a LoRA that goes with a card: the stretches it is on, [first block, last block] in film order
  function followRuns(l) {
    const refs = [...posMap()].sort((x, y) => x[1] - y[1]).map(([r]) => r), out = [];
    let run = null;
    for (const r of refs) {
      if (lorasAt(r).includes(l)) { if (run) run[1] = r; else out.push(run = [r, r]); }
      else run = null;
    }
    return out;
  }
  // a LoRA card's name from its file: one word, not taken
  function loraName(file, self) {
    let base = file.split(/[\\/]/).pop().replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9][a-z0-9]*_(?=[a-z])/, "").replace(/^[0-9_]+/, "").slice(0, 20);
    if (base.length < 2 || RESERVED.has(base)) base = "lora";
    let name = base === "lora" ? "lora1" : base, n = 1; while (P.cards.some((c) => c !== self && c.name === name && !c.of)) name = base + ++n;
    return name;
  }
  function namesOf(refs) { let s = 0, b = 0; return refs.map((r) => (r[0] === "s" ? `shot ${++s}` : `bridge ${++b}`)); }

  // ---------------------------------------------------------------- what each block would be sent, and whether it is rendered
  let planTimer = 0, planSeq = 0, planSaid = false;
  function replan() { clearTimeout(planTimer); planTimer = setTimeout(replanNow, 250); }
  async function replanNow() {
    clearTimeout(planTimer);
    const seq = ++planSeq, C = compile({ marks: true });
    if (!C.refs.length) { plan = { pieces: [], refs: [], notes: [], error: null }; sigs = new Map(); drawStates(); return; }
    let r;
    try { r = await post("/h3royale/sb/plan", { storyboard: C.storyboard, prompt: C.prompt, pictures: C.pics.length, tracks: C.tracks, sounds: C.sounds.length, seed: 1, checks: checks(), refmods: C.mods }); }
    catch (e) { r = { error: "couldn't ask what each clip is sent: " + e.message }; }
    if (seq !== planSeq) return;
    plan = { pieces: r.pieces || [], refs: C.refs, notes: r.notes || [], error: r.error ? limitWords(r.error, C) : null, pics: C.pics, sounds: C.sounds, vids: C.vids,
             names: new Map(C.entries.map((e) => [e.name, e.card])), entryOf: new Map(C.entries.flatMap((e) => e.uses.map((u) => [u.id, e]))) };
    sigs = new Map();
    if (!plan.error) {
      const still = /\{still/.test(C.prompt + C.storyboard), first = C.refs[0];
      const media = (p) => (p.media || []).map((m) => (/^picture_(\d+)$/.test(m) ? C.pics[+m.slice(8) - 1] : /^sound_(\d+)$/.test(m) ? C.soundKeys[+m.slice(6) - 1] : /^(clip|track)_/.test(m) ? m[0] + ":" + C.vids[+m.split("_")[1] - 1].key : m));
      // what its words don't show: a sound that runs along the film, by the stretch of it that falls here, and a carried-on clip
      const sigMap = (S, begins, cuts, fx) => {
        // what the words and media don't show either: its pinned pictures, and how each video on it is handed over
        // (its size, what a guide steers by and how hard, who an edit makes again)
        const looks = (k) => { const ref = C.refs[k], b = blockOf(ref) || {};
          const pins = (b.pins || []).filter((p) => p.file).map((p) => [p.file, pinWords(p, b), ...(pinWords(p, b) === "start" ? [k ? "locked" : "locked, with a quiet head handle"] : [])]);
          const vids = onAtRef(ref).uses.filter((u) => (cardOf(u.card) || {}).kind === "video" && cardOf(u.card).file).map((u) => [fileKey(cardOf(u.card)), howOf(u), vidSize(u),
            howOf(u) === "guide" ? [u.guide || "edges, people free", +(u.strength ?? 1)] : 0, masked(u) ? [oneLine(u.of), maskWords(u)] : 0]);
          return fx && (pins.length || vids.length) ? [[pins, vids]] : []; };
        const out = new Map();
        const runsAlong = (k) => { const ref = C.refs[k], x = onAtRef(ref).uses.filter((u) => timed(u) && howOf(u) !== "under" && cardOf(u.card).file)
          .map((u) => [fileKey(cardOf(u.card)), howOf(u), placed(u) ? +u.db || 0 : 0, begins.get(ref) - begins.get(u.a) - (placed(u) ? +u.off || 0 : 0) + vin(u),
            ...(placed(u) && (u.in || u.run != null) ? [+u.in || 0, u.run ?? -1] : [])]);
          const on0 = ref[0] === "s" && carriesOnAt(shotOf(ref)); if (on0) x.push(["continue", fileKey(on0.c), +on0.u.tail || 22]);
          return x.length ? [x] : []; };
        const stamp = new Map(C.mods.map((m) => [m.name, m.mtime]));   // a RefMod made again under its name is another RefMod
        const own = (k) => { const p = plan.pieces[k]; return [p.prompt, media(p), p.frames, p.seed, p.hold, p.ends, S, ...(p.own ? [p.own] : []), ...((blockOf(C.refs[k]) || {}).hush ? ["copied only"] : []), ...runsAlong(k), ...looks(k),
          ...(p.refmods && p.refmods.length ? [p.refmods.map(([n, ch, w]) => [n, ch, w, stamp.get(n) || 0])] : [])]; };
        C.refs.forEach((ref, k) => { if (ref[0] === "s") {
          const sh = shotOf(ref), key = keyFrom(sh), key1 = !!key && key === P.shots[0];
          out.set(ref, hash([own(k), k === 0, ...(k && headOf(k, (sh.pins || []).map((p) => pinWords(p, sh))) ? ["a quiet head handle"] : []), (key1 || still) && k > 0 ? out.get(first) : 0, ...(key1 && framePic(P.shots[0]) ? ["keystone, as shown"] : []), ...(key && !key1 ? ["keystone", out.get(sref(key))] : []), ...(cuts && (cutA(sh) || cutB(sh)) ? [[cutA(sh), cutB(sh)]] : [])]));
        } });
        C.refs.forEach((ref, k) => { if (ref[0] === "j") out.set(ref, hash([own(k), out.get(C.refs[k - 1]), out.get(C.refs[k + 1] || C.refs[0])])); });
        return out;
      };
      const S0 = hash(Object.entries(P.settings).filter(([k]) => !FREE.has(k) && !UPS.includes(k) && k !== "upscale_pass").sort());
      const kept = KEPT.filter((k) => P.settings[k] !== undefined).map((k) => [k, P.settings[k]]);
      sigs = sigMap(kept.length ? hash([S0, kept]) : S0, startsAt(), false, true);
      // takes kept before pins, videos and the kept clip's settings were part of what a take is: taken as made with
      // what the block has now, once
      if ((P.sigv || 0) < 3) {
        const plain = sigMap(S0, startsAt(), false, false);
        for (const [ref, o] of plain) for (const t of P.takes[ref] || []) if (t.sig === o && o !== sigs.get(ref)) t.sig = sigs.get(ref);
        P.sigv = 3; saveAside();
      }
      // takes made before the upscale settings became finishing's own, and before a trim was done after rendering:
      // the same render under its new name (it comes from the same pieces)
      const was = new Map(); let f = 0;
      P.shots.forEach((x) => { was.set(sref(x), f); f += rawOn(x) - cutA(x) - cutB(x); was.set(jref(x), f); if (flowAfter(x)) f += rawOn(x.join); });
      const old = sigMap(hash(Object.entries(P.settings).filter(([k]) => !FREE.has(k)).sort()), was, true, false);
      let moved = false;
      for (const [ref, o] of old) for (const t of P.takes[ref] || []) if (t.sig === o && o !== sigs.get(ref) && !(t.snap && t.snap.trim)) { t.sig = sigs.get(ref); moved = true; }   // a trimmed one's clip is cut short: it is made again, from the cache
      if (moved) saveAside();
    }
    drawStates();
  }
  // more on a block than H3 takes, said with what the page shows (the storyboard's own words for it tell someone
  // typing the text how to write around it)
  function limitWords(err, C) {
    const m = /^(.+?) is handed (\d+) (pictures|videos|sounds) \((.*)\) and H3 takes (\d+) at a time/.exec(err);
    if (!m) return err;
    const base = (f) => refFile(f || "").split("/").pop(), nT = C.vids.filter((v) => v.snd).length;
    const ofVid = (n) => { const e = C.entries.find((x) => x.card.kind === "video" && x.n === n), c = !e && P.cards.find((x) => (x.clips || []).some((f) => refFile(f) === (C.vids[n - 1] || {}).file));
      return e ? cardName(e.card) : c ? `${cardName(c)}'s video` : base((C.vids[n - 1] || {}).file); };
    const what = m[4].split(", ").map((x) => { const n = +x.split(" ").pop();
      if (x.startsWith("refmod ")) { const nm = x.slice(7), c = P.cards.find((o) => (o.mod && o.mod.name === nm) || (o.vmod && o.vmod.name === nm)); return c ? `${cardName(c)}'s RefMod` : nm; }
      if (m[3] === "pictures") { const c = P.cards.find((x) => (x.pics || []).includes(C.pics[n - 1])); return c ? cardName(c) : "a pinned picture"; }
      if (m[3] === "videos") return ofVid(n);
      if (n <= nT) return `the sound of ${ofVid(C.vids.findIndex((v, k) => v.snd && C.vids.slice(0, k + 1).filter((w) => w.snd).length === n) + 1)}`;
      const e = C.entries.find((x) => x.card.kind === "sound" && x.n === n), v = !e && P.cards.find((x) => x.kind === "person" && x.voice === C.sounds[n - nT - 1]);
      return e ? cardName(e.card) : v ? `${cardName(v)}'s voice` : base(C.sounds[n - nT - 1]); });
    const one = { pictures: "a card with a picture", videos: "a video bar or a card that comes from a video", sounds: "a sound bar or a voice" }[m[3]];
    return `${m[1][0].toUpperCase() + m[1].slice(1)} would be handed ${m[2]} ${m[3]} (${what.join(", ")}); H3 takes ${m[5]}. Take ${one} off it.`;
  }
  function checks() {   // the film's settings a run checks the storyboard against before rendering
    const S = P.settings;
    return { keystone: !!S.keystone, lead_in: S.lead_in !== false, bridge_hold: S.bridge_hold, bridge_method: S.bridge_method, model_kind: S.model_kind, source: null, sampler_name: S.sampler_name };
  }
  function startsAt() {   // the frame each block starts on
    const m = new Map(); let f = 0;
    P.shots.forEach((s) => { m.set(sref(s), f); f += rawOn(s); m.set(jref(s), f); if (flowAfter(s)) f += rawOn(s.join); });
    return m;
  }
  function screenAt() {   // the frame each block starts on in the film as shown: a dissolve starts a shot early
    const m = new Map(); let f = 0;
    P.shots.forEach((s) => { const a = Math.max(0, f - disOf(s)); m.set(sref(s), a); f = a + onScreen(s); m.set(jref(s), f); if (flowAfter(s)) f += onScreen(s.join); });
    return Object.assign(m, { end: f });
  }
  function stateOf(ref) {
    if (job && job.busy.has(ref)) return "busy";
    if (!takesOf(ref).length) return "new";
    const t = picked(ref), b = t && t.given && blockOf(ref);   // given: one that comes with a tutorial, for the words and the seed it was made from
    return t && (b ? b.text === t.snap.text && b.seed === t.snap.seed : sigs.has(ref) && t.sig === sigs.get(ref)) ? "ok" : "need";
  }
  const STATE = { ok: ["rendered", "ok"], need: ["needs rendering", "need"], new: ["not rendered yet", "need"], busy: ["rendering", "busy"] };
  const filmSig = () => hash(plan.refs.map((r) => sigs.get(r)));
  // finishing: the picked take upscaled, kept on the take itself (t.fin: {file, up, run}); up says with what
  const upSig = () => hash(UPS.map((k) => (P.settings[k] === undefined ? null : P.settings[k])));
  const finOf = (ref) => { const t = picked(ref); return t && t.fin && t.fin.up === upSig() ? t.fin : null; };
  const finState = (ref) => { const t = picked(ref); return !t || !t.fin ? null : t.fin.up === upSig() ? "fin" : "stale"; };
  const clipOf = (ref) => { const t = picked(ref); return !t ? null : (finOf(ref) || t).file; };   // the finished version where there is one
  // the film as a run puts it together: what it says and what it is made with, as one short name
  const filmKey = (C, S) => hash([C.prompt, C.storyboard, C.media, Object.entries(S).filter(([k]) => k !== "name").sort(), ...(C.mods.length ? [C.mods] : [])]);
  // the film's RefMods as the stack node takes them: each one's look and voice, whichever its cards use, at full strength
  // (a card's own strength is in the text, for the clips it is on)
  const modStack = (C) => ({ class_type: "MiniMaxH3RefModStack", inputs: { stack_state: JSON.stringify({ budget: 0,
    picks: C.mods.map((m) => Object.assign({}, m.look ? { visual: { file: m.vfile, w: 1 } } : {}, m.voice ? { audio: { file: m.afile, w: 1 } } : {})) }) } });

  // ---------------------------------------------------------------- saving, undo
  let saveTimer = 0, rev = 0, savedRev = 0;   // the changes made, and how many of them are kept
  let removed = false;   // everything was removed from the disk (disk.js): nothing is written back as this page closes
  // Autosave (Settings): each change is kept as it is made. Off: the film's file changes only on Save or Ctrl+S. Its
  // saved file still names the clips taken off it until then, so they are deleted when it is saved (drops)
  const auto = () => pref["sb.autosave"] !== false;
  let untouched = -1, drops = [];   // untouched: a new film as it started, with nothing in it to ask about
  const unsaved = () => !!P && !removed && savedRev !== rev && rev !== untouched;
  const paintSaved = () => {   // by the film's title
    $("#saved").textContent = savedRev === rev ? "Saved" : "";
    const b = $("#bSave"); b.style.display = auto() ? "none" : ""; b.disabled = savedRev === rev;
  };
  function save() { rev++; paintSaved(); clearTimeout(saveTimer); if (auto()) saveTimer = setTimeout(saveNow, 700); }
  const saveAside = () => { if (auto()) save(); };   // for what isn't a change of theirs (the zoom, a take's record brought up to date): kept with the next save
  function dropFiles(files) {   // clips no longer on the film
    if (!auto()) drops.push(...files);
    else if (files.length) post("/h3royale/sb/drop", { project: P.id, files }).catch(() => {});
  }
  // before another film takes this one's place. -> "stay", "drop" (its changes let go: letGo, once the other is open) or "go"
  async function leave() {
    if (auto()) { await saveNow(); return "go"; }
    if (!unsaved()) return "go";
    const r = await ask(`Save the changes to “${P.name || "Untitled film"}”?`, { yes: "Save", other: "Don't save" });
    if (r === "other") return "drop";
    if (r) await saveNow();
    return r && !unsaved() ? "go" : "stay";
  }
  const filesOf = (p) => [...Object.values(p.takes || {}).flat().flatMap((t) => (t ? [t.file, t.fin && t.fin.file] : [])), p.film && p.film.file].filter(Boolean);
  const filmRuns = (p) => [...new Set([...JSON.stringify(p).matchAll(/"run":"(\d{8}_\d{6})"/g)].map((m) => m[1]))];   // the runs its takes and its places' pictures came from
  async function letGo(was, gone) {   // a film left without saving: the clips its saved file doesn't name go with the changes
    const mine = [...filesOf(was), ...gone]; if (!mine.length) return;
    try {
      const r = await fetch(`/api/userdata/${encodeURIComponent(`${PDIR}/${was.id}.json`)}`, { cache: "no-store" });
      if (r.status === 404) { await post("/h3royale/sb/drop", { project: was.id, all: true, runs: filmRuns(was) }); return; }   // it was never saved
      if (!r.ok) return;
      const stay = new Set(filesOf(await r.json())), files = mine.filter((f) => !stay.has(f));
      if (files.length) await post("/h3royale/sb/drop", { project: was.id, files });
    } catch (e) { /* they stay */ }
  }
  // The render under way is kept in the film's file, so whichever page opens the film next goes on waiting for it and puts
  // its takes on the film. It is never in P itself, or an undo would bring back one that has ended
  const heldJob = () => { const j = job; if (!j) return null; const { busy, man, film, cmp, ...o } = j; return { ...o, sigs: [...j.sigs], snaps: [...j.snaps], ...(film ? { film: { film: true, up: film.up, drafts: film.drafts ? [...film.drafts] : null } } : {}),
    ...(cmp ? { cmp: { ref: cmp.ref, what: cmp.what, combos: cmp.combos } } : {}), ...(roll ? { roll } : {}) }; };
  function takeJob(h) {
    if (!h || !h.pid) return;
    const { roll: r, ...j } = h; job = { ...j, sigs: new Map(j.sigs), snaps: new Map(j.snaps), busy: new Set(j.film || j.place ? [] : (j.refs || []).filter((x) => blockOf(x) && stateOf(x) !== "ok")), back: 0 };
    if (j.film) job.film.drafts = j.film.drafts ? new Set(j.film.drafts) : null;
    roll = r || null; poll();
  }
  async function saveNow() {
    clearTimeout(saveTimer);
    if (!P || removed) return;
    P.edited = Date.now();
    const at = rev, id = P.id, gone = drops; drops = [];
    try { await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${P.id}.json`)}?overwrite=true`, { method: "POST", body: JSON.stringify(job ? { ...P, job: heldJob() } : P) }); savedRev = Math.max(savedRev, at); paintSaved(); if (gone.length) post("/h3royale/sb/drop", { project: id, files: gone }).catch(() => {}); }
    catch (e) { drops = gone.concat(drops); say("Couldn't save this film: " + e.message, true); }
  }
  // undo and redo: the film as it was, without its takes (a render that lands meanwhile is never undone)
  const frozen = () => JSON.stringify({ ...P, takes: null, picks: null, film: null });
  let redo = [], redoWas = [];
  const snap = () => { undo.push(frozen()); if (undo.length > 100) undo.shift(); redoWas = redo; redo = []; };
  function edit(fn) {
    snap(); fn();
    // a card that isn't in the film (being made, or the library's) is changed: the film has nothing to keep or to undo
    if ((making || sel.type === "lib") && undo[undo.length - 1] === frozen()) { undo.pop(); redo = redoWas; if (making) makePaint(); else { libSoon(); draw(); } return; }
    tidy(); changed(); draw(); if (making) makePaint();
  }
  // the card being made in its window (makeCard): { c, parent: the card it is a variant of, kids: its own variants, up: the window it was
  // opened from, edit: the variant there it is a copy of, lib: for the library, was: as it started, busy: files on their way }
  let making = null;
  // the library's card that is selected: its key, and for one of its variants that one's id too
  const libCard = () => { const e = sel.type === "lib" && lib[sel.ids[0]]; return e ? (sel.ids[1] && e.cards.find((x) => x.id === sel.ids[1])) || e.cards[0] : null; };
  const entryOf = (c) => Object.values(lib).find((e) => e.cards.includes(c));
  // the card a variant is of. A card loaded from the library or saved to it can have the same id in both, so it is looked for where the variant is
  function parentOf(c) {
    if (!c || !c.of) return null;
    if (making && making.c === c) return making.parent;
    if (making && making.kids.includes(c)) return making.c;
    const e = P.cards.includes(c) ? null : entryOf(c);
    return (e ? e.cards.find((x) => x.id === c.of) : cardOf(c.of)) || null;
  }
  const its = (c, obj) => !!c && (obj === c || obj === c.start);
  const beingMade = (obj) => { for (let m = making; m; m = m.up) if (its(m.c, obj)) return m; return null; };
  const inFilm = (obj) => !beingMade(obj) && !its(libCard(), obj);
  const typedOn = (obj) => { if (inFilm(obj)) changed(); else if (its(libCard(), obj)) libSoon(); };
  function changed() { sungMemo = null; save(); replan(); if (sel.type === "lib") libSoon(); }
  let libTimer = 0, libKey = null;
  function libSoon() { clearTimeout(libTimer); if (sel.type === "lib") libKey = sel.ids[0]; libTimer = setTimeout(libNow, 600); }
  async function libNow() {
    clearTimeout(libTimer); libTimer = 0;
    const k = libKey, e = lib[k];   // its key follows its name
    if (e) { const r = e.cards[0], nk = `${r.kind}:${r.name}`; e.name = r.name; e.saved = Date.now(); if (nk !== k && !lib[nk]) { lib[nk] = e; delete lib[k]; if (sel.type === "lib" && sel.ids[0] === k) sel.ids = [nk, ...sel.ids.slice(1)]; } }
    try { await writeLib(lib); } catch (er) { say("Couldn't change the library: " + er.message, true); }
    drawBin();
  }
  // pictures made for a place since then stay on its card, as takes do
  const withMade = (was) => { for (const c of was.cards || []) { const x = c.kind === "place" && P.cards.find((y) => y.id === c.id); if (x && x.draws && (!c.draws || c.draws.run !== x.draws.run)) c.draws = x.draws; } return was; };
  function undoOne(drop) {   // drop: an edit taken back because a run would refuse it, as if never made
    if (!undo.length) return;
    if (drop) redo = redoWas; else redo.push(frozen());
    const was = withMade(JSON.parse(undo.pop()));
    P = Object.assign(was, { takes: P.takes, picks: P.picks, film: P.film });
    sel = { type: null, ids: [] };
    changed(); draw();
  }
  function redoOne() {
    if (!redo.length) return;
    undo.push(frozen());
    const was = withMade(JSON.parse(redo.pop()));
    P = Object.assign(was, { takes: P.takes, picks: P.picks, film: P.film });
    sel = { type: null, ids: [] };
    changed(); draw();
  }
  function tidy() {   // card bars follow the blocks they sit on
    for (const c of [...P.cards]) if (c.lora !== undefined) {
      const l = c.lora; delete c.lora;
      if (l && l.file && l.file !== "none") P.cards.push({ id: uid(), kind: "lora", name: loraName(l.file), pics: [], of: null, file: l.file, strength: strengthOf(l), follows: c.id });
    }
    for (const l of P.cards) if (isLora(l) && l.follows && !cardOf(l.follows)) l.follows = null;
    P.uses = P.uses.filter((u) => { const c = cardOf(u.card); return !(c && isLora(c) && c.follows); });
    P.shots.forEach((s) => { if (!s.join) s.join = newJoin(); if (!s.join.id) s.join.id = s.id; if (s.join.drop == null) s.join.drop = +s.join.hin === 22 ? 17 : 0; });
    // a block's own strength for a LoRA that is no longer on it goes: it would put the LoRA back on
    for (const s of P.shots) for (const [b, ref] of [[s, sref(s)], [s.join, jref(s)]]) if (b && b.own && (b.own.loras || b.own.lfile || b.own.lside)) {
      const ls = lorasOn(ref); for (const k of ["loras", "lfile", "lside"]) for (const f of Object.keys(b.own[k] || {})) if (!ls.has(f)) delete b.own[k][f];
    }
    // a film from before lengths were what is on screen: the same renders, and a flow's pictures counted from its first frame
    if ((P.v || 1) < 2) {   // a film from before lengths were what is on screen: the same renders, its pictures on the same moments
      for (const s of P.shots) {
        const j = s.join, fa = flowAfter(s), was = j.len;
        // a flow's pictures as frames it renders: counted from what it added (never opened since), or from its first held frame (12-17)
        const at = (j.pins || []).map((p) => [p, Math.round(+p.where || 0) + (was == null ? (j.ends === "end" ? 0 : +j.hin + (+j.hin === 22 ? 17 : 0)) : 0)]);
        s.len = s.frames - (fa ? redraw(fa) : 0);
        j.len = j.frames - armIn(j) - armOut(j);
        if (!fa) continue;
        j.pins = [];
        for (const [p, f] of at) if (f < armIn(j)) (s.pins = s.pins || []).push(Object.assign(p, { where: s.len - armIn(j) + f })); else j.pins.push(Object.assign(p, { where: f - armIn(j) }));
      }
      P.v = 2;
    }
    for (const s of P.shots) {   // a film read in from text: lengths from what it renders
      if (s.len == null) s.len = s.frames - lead(s);
      if (s.join.len == null) s.join.len = s.join.frames - armIn(s.join) - armOut(s.join);
    }
    tidyKeys();
    derive();
    P.shots.forEach((s) => { tidyPins(s); if (s.join.pins) tidyPins(s.join); });
    const pos = posMap(), has = (id) => pos.has("s:" + id);
    for (const u of P.uses) {
      // a film from before joins could hold cards: a bar that ended on a shot also covered the flow after it
      if (!String(u.a).includes(":")) u.a = "s:" + u.a;
      if (!String(u.b).includes(":")) { const sh = P.shots.find((x) => x.id === u.b); u.b = sh && pos.has(jref(sh)) && sh.join.kind === "flow" ? jref(sh) : "s:" + u.b; }
      for (const k of ["a", "b"]) if (!pos.has(u[k]) && u[k][0] === "j" && shotOf(u[k])) u[k] = sref(shotOf(u[k]));   // the last shot has no join after it
    }
    P.uses = P.uses.filter((u) => cardOf(u.card) && pos.has(u.a) && pos.has(u.b));
    for (const u of P.uses) {
      if (pos.get(u.a) > pos.get(u.b)) [u.a, u.b] = [u.b, u.a];
      if (isFile(cardOf(u.card)) && !u.use) Object.assign(u, freshUse(cardOf(u.card)));
      if (timed(u) && !placed(u) && u.a[0] === "j") {   // a sound that runs along starts on a shot: the next one, or the one it follows
        const k = P.shots.findIndex((s) => jref(s) === u.a), nx = P.shots[k + 1];
        u.a = nx && pos.get(sref(nx)) <= pos.get(u.b) ? sref(nx) : sref(P.shots[k]);
      }
    }
    tidySounds();
    const same = (a, b) => { const of = ({ id, a: x, b: y, ...rest }) => JSON.stringify(Object.entries(rest).sort()); return of(a) === of(b); };
    for (const c of P.cards) {   // two bars of one card that touch are one bar; of a video, each plays from its own start: only where one lies on the other
      const mine = P.uses.filter((u) => u.card === c.id && !placed(u)).sort((x, y) => pos.get(x.a) - pos.get(y.a));
      for (let k = 1; k < mine.length; k++) {
        const a = mine[k - 1], b = mine[k];
        if (pos.get(b.a) <= pos.get(a.b) + (filmed(a) ? 0 : 1) && same(a, b)) { if (pos.get(b.b) > pos.get(a.b)) a.b = b.b; P.uses.splice(P.uses.indexOf(b), 1); mine.splice(k--, 1); }
      }
    }
    P.cards = P.cards.filter((c) => !c.of || cardOf(c.of));
    if (P.v < 3) {   // a film from before two looks of a card could share a block: where they did, the last one was sent. Only its bar stays there
      const was = barsBefore(), had = was.map((w) => [cardOf(w.u.card), new Set(w.cover)]), at = orderedCards(); let cut = false;
      was.forEach((w, k) => { const c = had[k][0]; if (isSubject(c)) for (const r of had[k][1]) {
        if (had.some(([y, cover]) => y !== c && y.of && baseOf(y) === baseOf(c) && cover.has(r) && (!c.of || at.indexOf(y) > at.indexOf(c)))) { w.cover.delete(r); cut = true; }
      } });
      if (cut) barsAfter(was);
      P.v = 3;
    }
    const want = new Map();   // a place used for its exact framing: its picture is at the start of each shot under the bar
    for (const u of P.uses) {
      const c = cardOf(u.card), file = c && c.kind === "place" && framingOf(u) === "frame" && placePic(c);
      if (file) for (const sh of P.shots) if (pos.get(sref(sh)) >= pos.get(u.a) && pos.get(sref(sh)) <= pos.get(u.b)) want.set(sh, [u.id, file]);
    }
    for (const sh of P.shots) {
      const w = want.get(sh), had = (sh.pins || []).find((x) => x.from), rest = (sh.pins || []).filter((x) => !x.from);
      if (!w && !had) continue;
      sh.pins = w ? [Object.assign(had || { id: uid() }, { from: w[0], file: w[1], where: "first" }), ...rest] : rest;
      tidyPins(sh);
    }
  }
  function say(text, bad) { if (roll && roll.n > 1 && text && !bad) text = `Take ${roll.k} of ${roll.n} · ` + text; const s = $("#status"); s.textContent = text || ""; s.className = "sm " + (bad ? "bad" : "dim"); s.title = text || ""; }

  // ---------------------------------------------------------------- drawing
  function draw() { sungMemo = null; lineNow = -2; wizPaint(); drawBin(); drawTimeline(); drawInspector(); drawViewer(); $("#pname").value = P.name; paintSaved(); if (agent) agent.here(); }
  function drawStates() {
    for (const b of document.querySelectorAll(".blk[data-ref]")) {
      const st = stateOf(b.dataset.ref), dot = $(".dot", b);
      if (dot) dot.className = "dot " + (st === "need" ? "" : st), dot.title = STATE[st][0];
    }
    const st = $("#insp .state");
    if (st && sel.ids.length === 1 && (sel.type === "shot" || sel.type === "join")) {
      const [w, c] = STATE[stateOf(sel.ids[0])]; st.textContent = w; st.className = "state " + c;
    }
    if ($("#sentpre")) fillSent();
    drawTabs(); drawSent();
    const need = plan.refs.filter((r) => stateOf(r) !== "ok").length;
    $("#bAll").disabled = !!job || !plan.refs.length || !need;
    $("#bAll").textContent = need && plan.refs.length ? `Render (${need})` : "Render";
    const left = unfinished().length, fin = $("#bFinish"), ok = canFinish(plan.refs);
    fin.disabled = !ok || !left; fin.textContent = left && plan.refs.length && left < plan.refs.length ? `Upscale (${left})` : "Upscale";
    fin.title = !plan.refs.length ? "" : !left ? "Every clip's take is upscaled" : ok ? "Upscale the picked take of every clip not yet upscaled" : job ? "" : "Render every clip first";
    $("#bStop").style.display = job ? "" : "none";
    const tot = plan.pieces.length ? null : 0;
    let frames = 0;
    frames = screenAt().end;
    $("#tlinfo").textContent = P.shots.length ? `${P.shots.length} shot${P.shots.length > 1 ? "s" : ""} · about ${secs(frames)}` + (plan.error ? "" : plan.notes.length ? ` · ${plan.notes.length} note${plan.notes.length > 1 ? "s" : ""}` : "") : "";
    if (P.shots.length && inTime()) $("#tlinfo").textContent += ` · in time with ${timeName()}`;
    $("#tlinfo").title = (inTime() ? `In time with ${timeName()}: a shot moved or deleted leaves its space as a blank shot, so the shots after it stay where they are against it.\n` : "") + plan.notes.join("\n");
    if (plan.error && !job) { say(plan.error, true); planSaid = true; } else if (!job && planSaid && !plan.error) { say(""); planSaid = false; }
    void tot;
  }

  // ---- the bin
  // ---- the left panel: two tabs. In this film: + New, a search, the film's cards by kind (each kind folds). Library:
  // the saved cards by kind, with a search; click one, or drag it onto a shot, to load it into the film
  // a card's own colour (a variant without one has its card's), else its kind's; the ink that reads on it
  const colOf = (c) => (c && (c.color || (parentOf(c) || {}).color)) || null;
  const kindHex = (k) => getComputedStyle(document.documentElement).getPropertyValue("--" + k).trim() || "#888888";
  const inkOn = (h) => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140 ? "#0b0d10" : "#f4f5f7"; };
  const tintStyle = (c) => { const h = colOf(c); return h ? `background:${h};color:${inkOn(h)};` : ""; };
  const thumbOf = (c) => c.thumb || (c.pics || [])[0] || ((parentOf(c) || {}).pics || [])[0] || null;
  // the picture a card is shown by: its own, or its RefMod's preview from the library
  const thumbURL = (c) => { const p = thumbOf(c), m = !p && ((c.mod && c.mod.name) || ((parentOf(c) || {}).mod || {}).name); return p ? picURL(p, 240) : (m && modPic(m)) || null; };
  const KIND1 = { person: "Character", place: "Place", thing: "Thing", look: "Look", camera: "Camera", summary: "Summary", soundscape: "Soundscape", music: "Music (described)", sound: "Sound file", video: "Video", picture: "Picture", lora: "LoRA", keystone: "Keystone" };
  let binFind = "", libFind = "", dragLib = null;
  const binTab = () => (lay.binTab === "lib" ? "lib" : lay.binTab === "lyr" && isMV() ? "lyr" : "film");
  const kindFolded = (tab, kind) => !!(lay.kfold || {})[tab + ":" + kind];
  function kindHead(tab, kind, title, n, extra) {   // a kind's heading: click it to fold the kind away
    const shut = kindFolded(tab, kind) && !(tab === "film" ? binFind : libFind);
    const h = el("div", { class: "binhead" + (shut ? " shut" : "") }, el("span", { class: "tw", text: shut ? "▸" : "▾" }), el("span", { text: title + (shut ? ` (${n})` : "") }), extra);
    h.onclick = (e) => { if (e.target.closest("button")) return; lay.kfold = Object.assign({}, lay.kfold, { [tab + ":" + kind]: !kindFolded(tab, kind) }); keepLay(); drawBin(); };
    return [h, shut];
  }
  function findBox(get, put, ph) {
    const i = el("input", { type: "search", class: "find", placeholder: ph, value: get() });
    i.oninput = () => { put(i.value); const at = i.selectionStart; drawBin(); const j = $("#bin input.find"); if (j) { j.focus(); j.setSelectionRange(at, at); } };
    return i;
  }
  function drawBin() {
    const bin = $("#bin"); bin.textContent = "";
    const tab = binTab();
    for (const b of document.querySelectorAll("#binp .tabs button")) { b.classList.toggle("on", b.dataset.tab === tab); if (b.dataset.tab === "lyr") b.style.display = isMV() ? "" : "none"; }
    bin.ondragover = bin.ondrop = null;
    if (tab === "lib") return drawLib(bin);
    if (tab === "lyr") return drawLyrics(bin);
    const q = binFind.trim().toLowerCase(), hit = (c) => !q || (c.name || "").includes(q) || (c.is || "").toLowerCase().includes(q);
    const newBtn = el("button", { class: "newbtn", text: "+ New", title: "Make a card", onclick: (e) => { e.stopPropagation(); newMenu(newBtn); } });
    bin.append(el("div", { class: "bintop" }, findBox(() => binFind, (v) => { binFind = v; }, "Find a card"), newBtn));
    let shown = 0;
    {   // keystones: no window to make one and nothing of theirs in the library, they are shots of this film
      const all = keySrcs(), ks = all.filter((s) => !q || keyName(s).includes(q));
      if (ks.length) {
        shown += ks.length;
        const [h, shut] = kindHead("film", "keystone", "Keystones", all.length); bin.append(h);
        for (const s of shut ? [] : ks) {
          const id = "key:" + s.id, d = el("div", { class: "card keystone" + (sel.type === "key" && sel.ids[0] === s.id ? " sel" : ""), "data-id": id, draggable: "true", title: "Drag onto a later shot to open it like this one" },
            keyPic(s) || el("div", { class: "noimg", text: "no take" }), el("div", { class: "nm", text: keyName(s) }));
          d.onclick = () => select("key", s.id);
          d.ondragstart = (e) => { e.dataTransfer.setData("text/h3card", id); e.dataTransfer.effectAllowed = "copy"; dragCard = id; if (lay.lanes.keystone === "fold" || shy.has(id)) requestAnimationFrame(drawTimeline); };
          d.ondragend = () => { const was = dragCard; dragCard = null; if (was) drawTimeline(); };
          bin.append(d);
        }
      }
    }
    for (const [kind, title] of KINDS) {
      const all = orderedCards().filter((c) => c.kind === kind), cards = all.filter((c) => hit(c) || (c.of && hit(cardOf(c.of) || {})) || all.some((v) => v.of === c.id && hit(v)));
      if (!cards.length) continue;
      shown += cards.length;
      const [h, shut] = kindHead("film", kind, title, all.length, basic() && KTIER[kind] ? null : fromLibBtn(kind));
      bin.append(h);
      if (shut) continue;
      for (const c of cards) {
        const pic = thumbURL(c);
        const d = el("div", { class: `card ${kind}${c.of ? " variant" : ""}${sel.type === "card" && sel.ids[0] === c.id ? " sel" : ""}`, "data-id": c.id, draggable: "true", title: "Drag onto a shot to put it there", style: colOf(c) ? `border-left-color:${colOf(c)}` : null },
          pic ? el("img", { src: pic, draggable: "false" }) : isWords(c) || isLora(c) ? null : el("div", { class: "noimg", text: isFile(c) ? (c.file ? (c.kind === "sound" ? "♪" : "▶") : isMod(c) ? "RefMod" : "no file") : (c.clips || []).length ? "▶" : c.mod ? "RefMod" : "no pic" }),
          el("div", { class: "nm" }, el("div", { text: c.name || "(no name)" }), madeState(c) ? el("div", { class: "dim sm", text: { now: "rendering pictures", wait: "waiting to render", pick: "pictures to choose from" }[madeState(c)] }) : null));
        d.onclick = () => select("card", c.id);
        d.ondragstart = (e) => { e.dataTransfer.setData("text/h3card", c.id); e.dataTransfer.effectAllowed = "copy"; dragCard = c.id; if (lay.lanes[(tlRows().rows.find((r) => r.id === c.id) || {}).lane] === "fold" || hideRow(c.id) || shy.has(c.id)) requestAnimationFrame(drawTimeline); };
        d.ondragend = () => { const was = dragCard; dragCard = null; if (was) drawTimeline(); };
        bin.append(d);
      }
    }
    if (!P.cards.length) bin.append(el("div", { class: "note bnote", text: "Make a card for each person, place, thing, look and sound, then drag it onto its shots. Start with + New, or drop files anywhere on the page." }));
    else if (!shown) bin.append(el("div", { class: "note bnote", text: "No card with that name." }));
  }
  const libOf = (kind) => Object.values(lib).filter((e) => e.kind === kind).sort((a, b) => a.cards[0].name.localeCompare(b.cards[0].name));
  function fromLibBtn(kind) {   // a kind's +, in this film: the library's cards of that kind, one click each
    const none = !libOf(kind).length;
    return el("button", { text: "+", title: none ? "The library has none of these" : "Add from the library", disabled: none, onclick: (e) => popMenu(e.currentTarget, libOf(kind).map((x) => {
      const r = x.cards[0], pic = r.thumb || (r.pics || [])[0], here = P.cards.some((c) => !c.of && c.kind === kind && c.name === r.name);
      return [r.name, () => loadFromLib(x), { pic: pic ? picURL(pic, 240) : null, dot: pic ? null : r.color || `var(--${kind})`, more: here ? "in this film" : null }];
    })) });
  }
  function newMenu(btn, forLib) {   // + New: every kind of card, one click each
    const old = $("#newmenu"); if (old) { old.remove(); return; }
    const says = el("div", { class: "kindtell" }), r = btn.getBoundingClientRect(), m = el("div", { id: "newmenu", style: `left:${Math.round(r.left)}px;top:${Math.round(r.bottom + 4)}px` },
      ...KINDS.filter(([k]) => !basic() || !KTIER[k]).flatMap(([k]) => (k === "thing" && !forLib ? ["keystone", k] : [k])).map((k) => el("div", { class: "it", "data-kind": k, onpointerenter: (e) => tell(k, e.currentTarget),
        onclick: () => { m.remove(); if (k === "keystone") makeKey(); else makeCard(k, { lib: forLib }); } }, el("i", { style: `background:var(--${k})` }), KIND1[k])),
      el("div", { class: "it ask", text: "What are these for?", onpointerenter: () => says.classList.remove("on"), onclick: () => { m.remove(); guide.open(); } }), says);
    function tell(k, it) {   // what it does, beside the one the pointer is on
      says.replaceChildren(...guide.brief(k)); says.classList.add("on");
      const a = m.getBoundingClientRect(), b = it.getBoundingClientRect(); says.style.left = Math.round(a.right + 6) + "px"; says.style.top = Math.round(Math.max(8, Math.min(b.top - 10, innerHeight - says.offsetHeight - 8))) + "px";
    }
    m.onpointerleave = () => says.classList.remove("on");
    document.body.append(m);
    setTimeout(() => document.addEventListener("pointerdown", function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("pointerdown", off); } }), 0);
  }
  function drawLib(bin) {
    const q = libFind.trim().toLowerCase(), names = new Set(P.cards.filter((c) => !c.of).map((c) => c.kind + ":" + c.name));
    if (sel.type === "lib" && !lib[sel.ids[0]]) sel = { type: null, ids: [] };
    const newBtn = el("button", { class: "newbtn", text: "+ New", title: "Make a card for the library", onclick: (e) => { e.stopPropagation(); newMenu(newBtn, true); } });
    bin.append(el("div", { class: "bintop" }, findBox(() => libFind, (v) => { libFind = v; }, "Find a card"), newBtn));
    const all = Object.entries(lib);
    if (!all.length) { bin.append(el("div", { class: "note bnote", text: "Keep cards here for any film. Start with + New, or press Save to library on a card of this film." })); return; }
    let shown = 0;
    for (const [kind, title] of KINDS) {
      const items = all.filter(([, e]) => e.kind === kind).sort((a, b) => a[1].cards[0].name.localeCompare(b[1].cards[0].name)), hits = items.filter(([, e]) => !q || e.cards.some((x, k) => (!k || x.of) && (x.name.toLowerCase().includes(q) || (x.is || "").toLowerCase().includes(q))));
      if (!hits.length) continue;
      shown += hits.length;
      const [h, shut] = kindHead("lib", kind, title, items.length);
      bin.append(h);
      if (shut) continue;
      for (const [key, e] of hits) {
        const r = e.cards[0], pic = r.thumb || (r.pics || [])[0], with_ = e.cards.slice(1).filter(isLora).map((x) => `LoRA ${x.name}`).join(", "), on = sel.type === "lib" && sel.ids[0] === key ? libCard() : null;
        const d = el("div", { class: `card ${kind}${on === r ? " sel" : ""}`, draggable: "true", title: "Click to see or change it; drag it onto a shot to put it in this film there", style: r.color ? `border-left-color:${r.color}` : null },
          pic ? el("img", { src: picURL(pic, 240), draggable: "false" }) : isWords(r) || isLora(r) ? null : el("div", { class: "noimg", text: isFile(r) ? (r.kind === "sound" ? "♪" : "▶") : "no pic" }),
          el("div", { class: "nm" }, el("div", { text: r.name }), with_ || names.has(key) ? el("div", { class: "dim sm", text: [with_ ? "with " + with_ : "", names.has(key) ? "in this film" : ""].filter(Boolean).join(" · ") }) : null),
          el("button", { class: "x", text: "+", title: "Add it to this film", onclick: (ev) => { ev.stopPropagation(); loadFromLib(e); } }),
          el("button", { class: "x", text: "✕", title: "Remove it from the library", onclick: async (ev) => {
            ev.stopPropagation();
            if (!await ask(`Remove “${e.name}” from the library?`, { yes: "Remove" })) return;
            const all2 = await readLib(); delete all2[key];
            try { await writeLib(all2); lib = all2; } catch (er) { say("Couldn't change the library: " + er.message, true); }
            drawBin();
          } }));
        d.onclick = () => select("lib", key);
        d.ondragstart = (ev) => { ev.dataTransfer.setData("text/h3lib", key); ev.dataTransfer.effectAllowed = "copy"; dragLib = key; };
        d.ondragend = () => { dragLib = null; };
        bin.append(d);
        for (const v of e.cards.filter((x) => x.of)) {   // under it, as in the film
          const vd = variantRow(v, { on: on === v, draggable: "true", title: "Click to see or change it; drag it onto a shot to put it in this film there", open: () => select("lib", [key, v.id]), tip: "Remove it from the library", drop: () => dropLibVariant(v) });
          vd.ondragstart = (ev) => { dragLib = key + " " + v.id; ev.dataTransfer.setData("text/h3lib", dragLib); ev.dataTransfer.effectAllowed = "copy"; };
          vd.ondragend = () => { dragLib = null; };
          bin.append(vd);
        }
      }
    }
    if (!shown) bin.append(el("div", { class: "note bnote", text: "No card with that name." }));
  }
  // a variant in a list: its picture, its name, and a way to take it out
  function variantRow(v, o) {
    const pic = thumbURL(v), col = colOf(v);
    return el("div", { class: `card ${v.kind} variant${o.on ? " sel" : ""}`, title: o.title, draggable: o.draggable || null, style: col ? `border-left-color:${col}` : null, onclick: o.open },
      pic ? el("img", { src: pic, draggable: "false" }) : el("div", { class: "noimg", text: (v.clips || []).length ? "▶" : v.mod ? "RefMod" : "no pic" }), el("div", { class: "nm", text: v.name }),
      el("button", { class: "x", text: "✕", title: o.tip, onclick: (e) => { e.stopPropagation(); o.drop(); } }));
  }
  async function dropLibVariant(v) {   // a LoRA that goes with it goes too
    const e = entryOf(v), ls = e.cards.filter((x) => isLora(x) && x.follows === v.id);
    if (!await ask(`Remove “${e.cards[0].name}.${v.name}”${ls.length ? ` and its LoRA ${ls.map((x) => x.name).join(", ")}` : ""} from the library?`, { yes: "Remove" })) return;
    e.cards = e.cards.filter((x) => x !== v && !ls.includes(x));
    if (sel.type === "lib" && sel.ids[1] === v.id) sel.ids = [sel.ids[0]];
    libSoon(); draw();
  }
  // a card dragged from the library onto a block: loaded into the film, then put there; a variant of one, with its card
  const libDropped = (e) => { const [k, v] = ((e.dataTransfer && e.dataTransfer.getData("text/h3lib")) || dragLib || "").split(" "); return k && lib[k] ? loadFromLib(lib[k], v) : null; };
  let dragCard = null;
  const oneWord = (t) => t.toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9_]+/, "");
  function freeName(c, inLib) {   // a card's name as it is, or the next one free where it is kept: "look" becomes "look2", none "person1"
    const kin = !c.of ? null : making && making.c === c && making.up ? making.up.kids.filter((x) => x !== making.edit) : inLib ? (entryOf(parentOf(c)) || { cards: [] }).cards.filter((x) => x.of) : null;   // the variants beside it, where they aren't the film's
    const taken = (n) => n.length < 2 || RESERVED.has(n) || (kin ? kin.some((x) => x !== c && x.name === n) : inLib ? Object.values(lib).some((e) => e.cards[0] !== c && e.kind === c.kind && e.cards[0].name === n) : P.cards.some((x) => x !== c && x.name === n && (x.of || null) === (c.of || null)));   // a name is one card's, whatever its kind
    if (c.name && !taken(c.name)) return c.name;
    let n = c.name ? 2 : 1, base = c.name.length > 1 ? c.name : c.of ? "variant" : { soundscape: "sounds", music: "score", camera: "cam", summary: "about", sound: "track", video: "clip", picture: "pic" }[c.kind] || c.kind;
    while (taken(base + n)) n++;
    return base + n;
  }
  // ---- making a card: a window with what it needs, name first. The card is nowhere until the button at its end is pressed:
  // Add to film, or Save to library. A click outside the window does nothing, so what was typed is never lost to one.
  // Everything that changes how it is sent or used is in it (the owner, 12-26: no second place to go and set it). A place's
  // picture can be asked for here too: it renders once the card is made, and what comes back is chosen from on its panel
  const NAME_EG = { person: "nell", place: "kitchen", thing: "guitar", look: "noir", camera: "handheld", summary: "keynote", soundscape: "harbour", music: "piano", sound: "interview", video: "dance", picture: "palette", lora: "grain" };
  const madeSo = (m) => JSON.stringify([m.c, m.kids]);
  const callIt = (c) => c.name || "the " + KIND1[c.kind].toLowerCase();
  const variantTip = (c) => "The same " + (c.kind === "person" ? "character" : c.kind) + " looking different (soaked, in a coat, at night)";
  // o.parent: a variant of that card; o.up: made from that card's own window, o.edit: one made there, opened again; o.lib: for the
  // library; o.pics, o.name: what it starts with
  function makeCard(kind, o = {}) {
    const c = o.edit ? copyOf(o.edit) : { id: uid(), kind, name: o.name || "", pics: o.pics || [], is: "", keep: "", of: o.parent ? o.parent.id : null, voice: null, voiceNote: "", ...(kind === "lora" ? { file: "", strength: 1, follows: null } : {}) };
    if (isFile(c)) startOf(c);
    if (o.up) o.up.top = $("#dlg").scrollTop;
    making = { c, parent: o.parent || null, kids: [], up: o.up || null, edit: o.edit || null, lib: !!o.lib, busy: 0 };
    making.was = madeSo(making);
    showMaking(); $("#dlg").scrollTop = 0;
    const nm = $("#dlg .making input[data-k=name]"); nm.focus(); nm.select();
  }
  const makingShown = () => !!making && $("#veil").classList.contains("open") && !!$("#dlg .making");   // and not a picker opened from it
  function showMaking() {
    const m = making, { c, lib: inLib, parent } = m, parts = cardParts(c, { inLib, parent, making: true });
    const of = (...ks) => ks.flatMap((k) => parts.filter(([x]) => x === k).flatMap(([, ...els]) => els)), it = c.kind === "person" ? "them" : "it";
    const nm = el("input", { type: "text", "data-k": "name", placeholder: `Type a name: ${parent ? "soaked" : NAME_EG[c.kind]}` });
    nm.value = c.name; nm.oninput = () => { nm.value = c.name = oneWord(nm.value); };
    nm.onblur = () => { if (c.name) nm.value = c.name = freeName(c, inLib); };
    nm.onkeydown = (e) => { if (e.key === "Enter") nm.blur(); };
    const pics = of("pics"), look = c.kind === "person" ? "they look" : "it looks";
    const go = el("button", { class: "go", onclick: madeCard }); m.go = () => { go.disabled = m.busy > 0; go.textContent = m.busy > 0 ? "Adding the file…" : m.edit ? "Done" : m.up ? "Add variant" : inLib ? "Save to library" : "Add to film"; }; m.go();
    m.drawing = true;
    const win = el("div", { class: "making" + (c.kind === "look" ? " look" : "") },
      dlgHead((parent ? `${m.edit ? "Variant" : "New variant"} of ${callIt(parent)}` : `New ${c.kind === "lora" ? "LoRA" : KIND1[c.kind].toLowerCase()}`) + (inLib && !m.up ? " for the library" : ""), dropMaking),
      el("div", { class: "does", text: parent ? `Changes how ${callIt(parent)} looks, on the shots you choose.` : H3Cards.DOES[c.kind].does }),
      fld("Name", nm, { cls: "cf" }), el("div", { class: "note", text: parent ? "Give this variant a name, in one word." : `Give ${it} a name, in one word.` + (isSubject(c) ? ` Typing it in a shot's prompt adds ${it} to the shot.` : "") }),
      pics.length && isSubject(c) ? part("Pictures", [parent ? null : el("div", { class: "note", text: `Provide a photo or a drawing${c.kind === "place" ? ", or create one" : ""}, so ${look} the same in every shot.` }), ...pics]) : null, ...(isSubject(c) ? [] : pics),
      ...of("file", "is", "colour", "pron", "they", "keep", "used", "start", "voice"),
      isSubject(c) && !parent ? part("Variants", [el("div", { class: "note", text: `Changes how ${look}, on the shots you choose.` }),
        ...m.kids.map((v) => variantRow(v, { title: "Click to change it", open: () => makeCard(v.kind, { parent: c, up: m, edit: v, lib: inLib }), tip: "Remove this variant", drop: () => edit(() => { m.kids = m.kids.filter((x) => x !== v); }) })),
        el("button", { class: "addvar", text: "+ Variant", title: variantTip(c), onclick: () => makeCard(c.kind, { parent: c, up: m, lib: inLib }) })]) : null);
    advFold(win, "make:" + c.kind);
    win.append(dlgFoot(null, el("button", { text: "Cancel", onclick: dropMaking }), go)); dialog(win);
    m.drawing = false; dlgBack = null;
  }
  function makePaint() {   // drawn again as it changes: what is being typed in, and where it was scrolled to, stay. Never in the middle of a press
    if (!makingShown()) return;
    if (wizDown) { wizLater = true; return; }
    const d = $("#dlg"), a = document.activeElement, k = d.contains(a) && a.dataset.k, at = k && a.selectionStart, end = k && a.selectionEnd, top = d.scrollTop;
    showMaking(); d.scrollTop = top;
    const n = k && $(`#dlg .making [data-k="${k}"]`); if (n) { n.focus({ preventScroll: true }); if (at != null && n.setSelectionRange) try { n.setSelectionRange(at, end); } catch (e) { /* a list has none */ } }
  }
  function endMaking() {   // one opened from its card's window goes back to it
    const up = making.up; making = up; dlgBack = null;
    if (up) { showMaking(); $("#dlg").scrollTop = up.top; } else closeDialog();
  }
  async function dropMaking() {
    const m = making; if (!m) return;
    if ((madeSo(m) !== m.was || m.busy) && !await ask(m.edit ? "Discard the changes to this variant?" : m.parent ? "Discard this variant?" : "Discard this card?", { yes: "Discard", no: "Keep editing" })) return;
    if (making === m) endMaking();
  }
  async function madeCard() {
    const m = making, c = m && m.c; if (!m || m.busy || m.saving) return;
    c.name = freeName(c, m.lib);
    if (m.up) {
      const { kids } = m.up; if (m.edit) kids[kids.indexOf(m.edit)] = c; else kids.push(c);
      endMaking(); return;
    }
    const want = askedFor([c, ...m.kids]);
    if (m.lib && m.parent) {   // beside its card in the library, before the LoRAs that go with it
      const e = entryOf(m.parent), n = e.cards.filter((x) => !isLora(x)).length;
      e.cards.splice(n, 0, c); endMaking(); sel = { type: "lib", ids: [sel.ids[0], c.id] }; libSoon(); draw(); makePics(want, { lib: true }); return;
    }
    if (m.lib) {
      m.saving = true; const ok = await saveToLib(c, m.kids); m.saving = false; if (!ok) { for (const x of want) x.drawIt = true; return; }
      endMaking(); sel = { type: "lib", ids: [`${c.kind}:${c.name}`] }; draw(); makePics(want, { lib: true }); return;
    }
    endMaking(); if (binTab() === "lib") { lay.binTab = "film"; keepLay(); }
    edit(() => { P.cards.push(c, ...m.kids); sel = { type: "card", ids: [c.id] }; });
    makePics(want);
  }
  function dropOnMaking(e) {   // files let go anywhere on the window
    const { c } = making, files = [...(e.dataTransfer.files || [])]; if (!files.length) return;
    const what = narratorCard(c) || (c.kind === "person" && files.every((f) => f.type.startsWith("audio/"))) ? "voice" : isSubject(c) ? "media" : isFile(c) || c.kind === "picture" ? c.kind : null; if (!what) return;
    const into = cardFiles(c, what), got = files.filter((f) => taken(into, f));
    if (got.length) into.take(into.multi ? got : got.slice(0, 1)); else say(into.not, true);
  }
  // files on their way to the card being made: its last button waits for them
  const onWay = (c, n) => { const m = beingMade(c); if (m) { m.busy += n; if (m === making && makingShown()) m.go(); } };
  // ---- the library: cards kept outside any film, for every film on this Comfy (beside the saved settings). A card
  // goes with its variants and the LoRA cards that go with it; loading makes a copy in the film
  const LIB_FILE = "h3_royale_cards.json";
  let lib = {};   // "kind:name" -> { kind, name, saved, cards: [the card first, then its variants and LoRA cards] }
  async function readLib() {
    if (libTimer) return lib;   // a change on its way to the library: what is here is newer
    try { const r = await fetch(`/api/userdata/${LIB_FILE}`, { cache: "no-store" }); lib = r.ok ? (await r.json()).cards || {} : {}; } catch (e) { lib = {}; }
    return lib;
  }
  const writeLib = (all) => getJSON(`/api/userdata/${LIB_FILE}?overwrite=true`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cards: all }, null, 1) });
  const copyOf = (x) => JSON.parse(JSON.stringify(x));
  function bundleOf(c, kids) {   // a LoRA card saved by itself goes with nothing; a variant is saved as the card it is a variant of. kids: the variants of one that isn't in the film
    if (isLora(c)) return [Object.assign(copyOf(c), { follows: null })];
    const root = baseOf(c), from = kids || P.cards, vs = from.filter((v) => v.of === root.id), ids = new Set([root.id, ...vs.map((v) => v.id)]);
    return [root, ...vs, ...from.filter((x) => isLora(x) && ids.has(x.follows))].map(copyOf).map((x) => { if (x.start) delete x.start.who; return x; });
  }
  async function saveToLib(c, kids) {
    const cards = bundleOf(c, kids), root = cards[0], key = `${root.kind}:${root.name}`, title = (KINDS.find((k) => k[0] === root.kind) || [])[1];
    const all = { ...(await readLib()) };   // a copy: a save that fails leaves the library as it is
    const lost = ((all[key] || {}).cards || []).filter((v) => v.of && !cards.some((x) => x.of && x.name === v.name)).map((v) => v.name);
    if (all[key] && !await ask(`The library's ${title} already have one called “${root.name}”${lost.length ? `, with ${lost.length > 1 ? "variants" : "a variant"} this one doesn't have (${lost.join(", ")})` : ""}. Replace it?`, { yes: "Replace" })) return false;
    all[key] = { kind: root.kind, name: root.name, saved: Date.now(), cards };
    let ok = false;
    try { await writeLib(all); lib = all; ok = true; say(`${root.name} is in the library.`); } catch (e) { say("Couldn't save it to the library: " + e.message, true); }
    drawBin();
    return ok;
  }
  function loadFromLib(e, vid) {   // a copy, with new ids; a name the film already has becomes the next free one. vid: the variant of it that was meant
    const ids = new Map(e.cards.map((x) => [x.id, uid()])), got = ids.get(vid) || ids.get(e.cards[0].id);
    edit(() => {
      for (const x of e.cards) {
        const c = Object.assign(copyOf(x), { id: ids.get(x.id), of: x.of ? ids.get(x.of) || null : null });
        if (isLora(c)) c.follows = x.follows ? ids.get(x.follows) || null : null;
        if (!c.of && P.cards.some((y) => y.name === c.name && !y.of)) {
          const base = c.name.replace(/[0-9]+$/, "").length >= 2 ? c.name.replace(/[0-9]+$/, "") : c.name; let n = 2;
          while (P.cards.some((y) => y.name === base + n && !y.of)) n++;
          c.name = base + n;
        }
        P.cards.push(c);
      }
      sel = { type: "card", ids: [got] };
    });
    say(`${cardName(cardOf(got))} is in this film's cards.`);
    return got;
  }

  const follows = (cardId) => { const c = cardOf(cardId); return c && isLora(c) && c.follows ? cardOf(c.follows) : null; };
  const followSay = (t) => say(`It goes with ${cardName(t)}. To drag it onto shots, set its Goes with to its own bars.`);
  function addUse(cardId, shotIds, f) {   // onto shots: each unbroken run is one bar, and it runs on over the flow after its last shot
    if (String(cardId).startsWith("key:")) return putKey(cardId.slice(4), shotIds);
    if (follows(cardId)) { followSay(follows(cardId)); return; }
    const idx = new Map(P.shots.map((s, k) => [s.id, k]));
    const ks = shotIds.map((id) => idx.get(id)).filter((k) => k != null).sort((a, b) => a - b);
    if (!ks.length) return;
    if (soundCard(cardId)) return addSound(cardId, sref(P.shots[ks[0]]), f);
    const vid = (cardOf(cardId) || {}).kind === "video";   // a video goes on the shots it is dropped on, not the flow after
    if (vid && cardOf(cardId).file) return askVideo(cardOf(cardId), ks);
    const end = (k) => (!vid && hasJoin(k) && P.shots[k].join.kind === "flow" ? jref(P.shots[k]) : sref(P.shots[k]));
    return guarded(() => {
      let a = ks[0];
      for (let k = 0; k < ks.length; k++) if (k === ks.length - 1 || ks[k + 1] !== ks[k] + 1) { P.uses.push({ id: uid(), card: cardId, a: sref(P.shots[a]), b: end(ks[k]), ...freshUse(cardOf(cardId)) }); a = ks[k + 1]; }
    });
  }
  const addUseAt = (cardId, ref, f) => (soundCard(cardId) ? addSound(cardId, ref, f) : String(cardId).startsWith("key:") ? say("A keystone goes on a shot: drop it on one.", true) : follows(cardId) ? followSay(follows(cardId)) : (cardOf(cardId) || {}).kind === "video" ? say("A video goes on from a shot's first frame: drop it on a shot.") : guarded(() => { P.uses.push({ id: uid(), card: cardId, a: ref, b: ref, ...freshUse(cardOf(cardId)) }); }));   // onto one join

  // ---- a card goes on a shot as its name is typed in the words, and comes off as the name is deleted (the owner, 12-23).
  // What is in quotes is only talk, from the opening mark on. Names and bars stay two things: only typing and deleting a
  // name moves a card, so one taken off by hand stays off though it is still named. All of it is done to that block
  // alone, never to the shots or bridges beside it (the owner)
  function usesOn(ref, id) { const pos = posMap(), at = pos.get(ref); return P.uses.filter((u) => u.card === id && pos.get(u.a) <= at && at <= pos.get(u.b)); }
  const barred = (ref) => { const all = onAtRef(ref); return withCtx(all.filter((c) => all.uses.some((u) => u.card === c.id)), all.uses); };   // the cards with a bar there
  const saysOf = ({ id, card, a, b, ...rest }) => JSON.parse(JSON.stringify(rest));   // what a bar says, besides whose it is and where
  function rebar(ref, us, put) {   // bars taken off a block, and one put on it
    const was = barsBefore();
    for (const w of was) if (us.includes(w.u)) w.cover.delete(ref);
    if (put) was.push({ u: { ...put.says, id: uid(), card: put.card, a: ref, b: ref }, cover: new Set([ref]), run: 0 });
    barsAfter(was);
  }
  const wentOff = new Map();   // block -> card -> the look of it that came off with its name, and what its bar said
  function takeOff(c, ref) {
    const us = usesOn(ref, c.id), base = baseOf(c); if (!us.length) return;
    if (!wentOff.has(ref)) wentOff.set(ref, new Map());
    wentOff.get(ref).set(base.id, { card: c.id, says: saysOf(us[0]) });
    rebar(ref, us);
  }
  const putOn = (c, ref, says) => rebar(ref, [], { card: c.id, says: says || freshUse(c) });
  // which look of a card its name brings: the one that came off with it here, else the one it last had before this; or
  // always the card itself (Settings)
  function lookFor(base, ref) {
    const off = (wentOff.get(ref) || new Map()).get(base.id), back = off && cardOf(off.card);
    if (pref["sb.look"] === "base") return [base, back === base ? off.says : null];
    if (back) return [back, off.says];
    const pos = posMap(), at = pos.get(ref); let best = null, far = -1;
    for (const c of [base, ...P.cards.filter((v) => v.of === base.id)]) for (const u of P.uses) {
      if (u.card !== c.id || pos.get(u.a) >= at) continue;
      const till = Math.min(pos.get(u.b), at - 1); if (till > far) { far = till; best = c; }
    }
    return [best || base, null];
  }
  // the bar a card has on a block, there only: another look of it
  function rebarHere(c, ref, to) {
    const us = usesOn(ref, c.id); if (!us.length) return;
    rebar(ref, us, { card: to.id, says: saysOf(us[0]) });
  }
  // how a place is used on one block alone, whatever its bar says beside it: "frame", "stage", or on a flow null, as the shots
  // at its ends have it. A flow that says it for itself has a bar of its own (own)
  function setFramingHere(c, ref, v) {
    const us = usesOn(ref, c.id); if (!us.length) return;
    const says = saysOf(us[0]), dflt = c.framing || (c.of && (cardOf(c.of) || {}).framing) || "stage"; delete says.own;
    if (v == null) { const sh = P.shots.find((s) => jref(s) === ref), n = sh && usesOn(sref(sh), c.id)[0]; v = n ? framingOf(n) : dflt; } else if (ref[0] === "j") says.own = true;
    if (v === dflt && !says.own) delete says.framing; else says.framing = v;
    guarded(() => { rebar(ref, us, { card: c.id, says }); joinBars(c.id); });
  }
  function joinBars(id) {   // bars of a card that touch and say the same are one bar
    // one on a flow alone that doesn't say it for itself is as the shot before it has it
    for (const u of P.uses) if (u.card === id && u.a === u.b && u.a[0] === "j" && !u.own) { const n = usesOn(sref(shotOf(u.a)), id)[0]; if (n && n.framing) u.framing = n.framing; else if (n) delete u.framing; }
    const order = blockList().filter((r) => !(r[0] === "j" && blockOf(r).kind === "cut")), same = (u, v) => JSON.stringify(Object.entries(saysOf(u)).sort()) === JSON.stringify(Object.entries(saysOf(v)).sort());
    for (let k = 1; k < order.length; k++) { const u = P.uses.find((x) => x.card === id && x.b === order[k - 1]), v = P.uses.find((x) => x.card === id && x.a === order[k]);
      if (u && v && u !== v && !u.own && !v.own && same(u, v)) { u.b = v.b; P.uses.splice(P.uses.indexOf(v), 1); } }
  }
  function swapLook(c, ref, to) {   // the words go on meaning whom they meant
    const b = blockOf(ref);
    guarded(() => {
      const was = barred(ref); rebarHere(c, ref, to);
      const now = barred(ref), rx = nameRx([...was, to]);
      if (rx) b.text = (b.text || "").split(/("[^"\n]+"|“[^”\n]+”)/).map((t, k) => (k % 2 ? t : t.replace(rx, (n) => {
        const m = meantBy(was, n), want = m === c ? to : m; return !want || (meantBy(now, n) === want && (!n.includes(".") || cardName(want) === n.toLowerCase())) ? n : nameHere(now, want); }))).join("");
    });
  }
  // the names of cards in a text. out: outside its quotes. maybe: past a quote mark whose other half isn't there yet, or not
  // typed to its end. caret: where typing is (null: it has stopped); edit: the stretch just typed. wait: a name to look at again
  function namesIn(text, caret, edit) {
    const out = new Set(), maybe = new Set(), rx = nameRx(P.cards.filter((c) => c.name), true, true); let at = 0, wait = false, open = false;
    if (rx) for (const line of text.split("\n")) {
      const said_ = [...line.matchAll(/"[^"]+"|“[^”]+”/g)].map((m) => [m.index, m.index + m[0].length]);
      const bare = said_.reduce((t, [a, z]) => t.slice(0, a) + " ".repeat(z - a) + t.slice(z), line);
      const q = (bare.match(/"/g) || []).length % 2 ? bare.lastIndexOf('"') : -1, c = bare.lastIndexOf("“"), curly = c >= 0 && bare.indexOf("”", c) < 0 ? c : -1;
      const from = q >= 0 && curly >= 0 ? Math.min(q, curly) : Math.max(q, curly), first = line.search(/["“]/), pen = caret == null ? -1 : caret - at;
      if (from >= 0) open = true;
      const next = pen > 0 && pen < line.length && /\w/.test(line[pen - 1]) && line.slice(pen).match(new RegExp(rx.source.replace(/^\(\?<![^)]*\)/, "^"), "i"));   // typed straight in front of a name: "Sheben", on the way to "She ben"
      if (next) maybe.add(next[1].toLowerCase());
      for (const m of line.matchAll(rx)) {
        const a = m.index, z = a + m[0].length, n = m[0].toLowerCase(), talk = said_.some(([x, y]) => a >= x && a < y) || (from >= 0 && a > from), base = !n.includes(".") && P.cards.find((x) => !x.of && x.name === n);
        const more = pen > z && base && !/\w/.test(line[pen] || "") && /^\.\w*$/.test(line.slice(z, pen)) && P.cards.some((v) => v.of === base.id && v.name && v.name.startsWith(line.slice(z + 1, pen).toLowerCase()));
        const half = (pen === z && z === line.length) || more;   // "car", on the way to "carpet"; "zara.", on the way to "zara.soaked"
        const put = () => { if (half) { maybe.add(n); wait = true; } else out.add(n); };
        if (from < 0 || a < first) { if (!talk) put(); continue; }
        maybe.add(n);
        if (!talk && edit && a + at <= edit[1] && z + at >= edit[0]) put();
      }
      at += line.length + 1;
    }
    return { out, maybe, wait, open };
  }
  const namedAt = new Map();   // block -> { text, names }: the names in its words outside its quotes, kept for while a quote is open
  function namesAt(b, ref) { const t = b.text || "", k = namedAt.get(ref), n = namesIn(t); return { text: t, names: n.open && k && k.text === t ? k.names : n.out }; }
  function namesNow(t, was, caret) {   // the names in a text just typed in. was: its text and names before
    const o = was.text; let i = 0, j = 0;
    while (i < t.length && i < o.length && t[i] === o[i]) i++;
    while (j < t.length - i && j < o.length - i && t[t.length - 1 - j] === o[o.length - 1 - j]) j++;
    const n = namesIn(t, caret, [i, t.length - j]);
    return { names: new Set([...n.out, ...[...was.names].filter((x) => n.maybe.has(x))]), wait: n.wait };
  }
  function typedIn(b, ref, was, caret) {   // -> { names, put: the cards it put on, moved: whether any bar changed, wait }
    const t = b.text || "", n = namesNow(t, was, caret), names = n.names, told = filmNames();
    const exact = (cs, x) => { const c = meantBy(cs, x); return c && x.includes(".") && cardName(c) !== x ? null : c; };
    const on = barred(ref), still = new Set([...names].map((x) => exact(on, x))), put = []; let moved = false;
    if (pref["sb.nameoff"] !== false) for (const x of was.names) if (!names.has(x)) { const c = exact(on, x); if (c && !still.has(c) && !told.has(baseOf(c))) { takeOff(c, ref); moved = true; } }
    for (const x of names) if (!was.names.has(x) && !exact(barred(ref), x)) {
      const base = P.cards.find((c) => !c.of && c.name === x.split(".")[0] && (isSubject(c) || c.kind === "picture")); if (!base) continue;
      const [c, says] = x.includes(".") ? [P.cards.find((v) => v.of === base.id && cardName(v) === x)] : lookFor(base, ref);
      if (c) { putOn(c, ref, says); put.push(c); moved = true; }
    }
    if (!isFlow(b)) {
      const src = keyFrom(b); if (src && pref["sb.nameoff"] !== false && was.names.has(keyName(src)) && !names.has(keyName(src))) { b.keystone = keyNone(); moved = true; }
      for (const x of names) if (keyNo(x) && !was.names.has(x)) { const s = P.shots[keyNo(x) - 1]; if (s && P.shots.indexOf(s) < P.shots.indexOf(b) && keyFrom(b) !== s) { setKey(b, s); moved = true; } }
    }
    namedAt.set(ref, { text: t, names });
    return { names, put, moved, wait: n.wait };
  }
  // What the film is goes to every block, so a name typed there puts its card on all of them, and on shots added with no
  // cards. Deleted, what it put on comes off again (film: true on the bar), but for blocks whose own words name it; bars
  // put on by hand stay. It isn't sent where the prompt's layout is written by hand, and moves nothing then
  const nameBase = (x) => P.cards.find((c) => !c.of && c.name === x.split(".")[0] && (isSubject(c) || c.kind === "picture"));
  const filmNames = () => new Map([...((P.scene || "").trim() ? [] : namesIn(oneLine(P.about)).out)].map((x) => [nameBase(x), x]).filter(([c]) => c));   // card -> as it is named there
  const lookOn = (base, ref) => barred(ref).some((c) => baseOf(c) === base);   // the card, in any of its looks
  const cutAt = (r) => r[0] === "j" && blockOf(r).kind === "cut";
  function filmOn(base, name, refs) {   // onto those of refs it isn't on: a bar for each run of them, or on from its last one
    const order = blockList(), here = new Set(refs || order), runs = []; let run = null;
    for (const r of order) {
      if (cutAt(r)) continue;
      if (!here.has(r) || lookOn(base, r)) run = null; else if (run) run.b = r; else runs.push(run = { a: r, b: r });
    }
    for (const { a, b } of runs) {
      const c = (name.includes(".") && P.cards.find((v) => v.of === base.id && cardName(v) === name)) || lookFor(base, a)[0];
      let k = order.indexOf(a) - 1; while (k >= 0 && cutAt(order[k])) k--;
      const u = k >= 0 && P.uses.find((x) => x.film && x.card === c.id && x.b === order[k]);
      if (u) u.b = b; else P.uses.push({ ...freshUse(c), id: uid(), card: c.id, a, b, film: true });
    }
    return runs.length > 0;
  }
  function filmOff(base) {
    const was = barsBefore(); let moved = false;
    for (const w of was) if (w.u.film && baseOf(cardOf(w.u.card)) === base)
      for (const r of [...w.cover]) if (![...namesIn(blockOf(r).text || "").out].some((x) => nameBase(x) === base)) { w.cover.delete(r); moved = true; }
    if (moved) barsAfter(was);
    return moved;
  }
  // ---- animations: one bucket, on or off in Settings (Animations). What the styles move stops with html.still; what is
  // moved from here asks motion() first. Until someone says, it goes by what their system is set to
  const motion = () => (H3P.has("sb.motion") ? pref["sb.motion"] !== false : !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const applyMotion = () => document.documentElement.classList.toggle("still", !motion());
  // a card whose name is typed flies out of the words onto its shot, and back in as the name is deleted
  function barsAt(ref) {   // the cards with a bar on a block, and where on screen each is there: card -> {c, use, bar, x, y}
    const out = new Map(); if (!motion()) return out;
    const box = (n) => n && n.getBoundingClientRect(), k = box($(`#track .blk[data-ref="${ref}"]`)), sc = box($("#tlscroll")), hd = box($("#tlhead")), tb = box($("#tlbar")), pos = posMap(), at = pos.get(ref);
    const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    for (const u of P.uses) if (pos.get(u.a) <= at && at <= pos.get(u.b) && cardOf(u.card)) {
      const bar = $(`#lanes .bar[data-use="${u.id}"]`), r = box(bar);
      out.set(u.card, { c: cardOf(u.card), use: u.id, bar, ...(!sc.width || !k ? { x: tb.left + 150, y: tb.top - 8 }   // the timeline is folded: to its title
        : { x: within(k.left, hd.right + 4, sc.right - 120), y: within(r ? r.top - 14 : k.bottom, sc.top, sc.bottom - 30) }) });
    }
    return out;
  }
  function penAt(ta, back) {   // where the cursor is in the words, on screen: after the letter before it, in the layer behind them, which has the same text
    const w = document.createTreeWalker(back, NodeFilter.SHOW_TEXT), r = document.createRange(); let at = ta.selectionStart || 0, n;
    while ((n = w.nextNode())) { if (at <= n.length) { r.setStart(n, Math.max(0, at - 1)); r.setEnd(n, at); const q = [...r.getClientRects()].pop(); if (q) return { x: q.right, y: q.top - 10 }; break; } at -= n.length; }
    const q = back.getBoundingClientRect(); return { x: q.left + 8, y: q.top };
  }
  function flyCards(ref, was, film) {   // was: barsAt before what was just done; film: out of what the film is
    if (!motion() || !(film || sel.ids.includes(ref))) return;
    const at_ = film ? "#insp .about" : "#insp .words", back = $(at_ + " .hl .back"), ta = $(at_ + " .hl textarea"); if (!back || !ta) return;
    const now = barsAt(ref), pen = penAt(ta, back), had = new Set([...was.values()].map((w) => w.use)); let n = 0;
    for (const [id, to] of now) if (!was.has(id)) {
      const names = [baseOf(to.c).name, cardName(to.c)], far = (q) => Math.hypot(q.left - pen.x, q.top - pen.y);
      const q = [...back.querySelectorAll("mark")].filter((m) => names.includes(m.textContent.toLowerCase())).map((m) => m.getBoundingClientRect()).sort((a, b) => far(a) - far(b))[0];
      fly(to.c, q ? { x: q.left, y: q.top - 10 } : pen, to, n);
      if (to.bar && !had.has(to.use)) to.bar.animate([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], { duration: 700 + 70 * n });   // its bar is there as it lands
      n++;
    }
    for (const [id, at] of was) if (!now.has(id)) fly(at.c, at, pen, n++, true);
  }
  function fly(c, a, z, n, home) {   // home: back to the cursor, and into the words there
    const pic = thumbURL(c), face = el("div", { class: "card " + c.kind, style: colOf(c) ? `border-left-color:${colOf(c)}` : null }, pic ? el("img", { src: pic }) : null, el("div", { class: "nm", text: cardName(c) }));
    const out = el("div", { class: "fly", style: `left:${a.x}px;top:${a.y}px` }, face), dx = z.x - a.x, dy = z.y - a.y; document.body.append(out);
    const go = (n_, frames) => n_.animate(frames, { duration: home ? 600 : 700, delay: 70 * n, fill: "both" }), till = home ? 0.8 : 1;
    const [x, y] = home ? ["cubic-bezier(.6,0,.4,1)", "cubic-bezier(.4,0,.5,1)"] : ["cubic-bezier(.3,.1,.3,1)", "cubic-bezier(.5,0,.5,1)"];   // apart, so it goes in a curve
    go(out, [{ translate: "0 0", easing: x }, { translate: `${dx}px 0`, offset: till }, { translate: `${dx}px 0` }].slice(0, home ? 3 : 2));
    go(face, [{ translate: "0 0", easing: y }, { translate: `0 ${dy}px`, offset: till }, { translate: `0 ${dy}px` }].slice(0, home ? 3 : 2));
    go(face, home ? [{ scale: 0.6 }, { scale: 0.9, offset: 0.3 }, { scale: 0.7, offset: 0.72, easing: "ease-in" }, { scale: 0.05 }] : [{ scale: 0.4 }, { scale: 1, offset: 0.35 }, { scale: 1, offset: 0.7 }, { scale: 0.55 }]);
    go(face, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: home ? 0.95 : 0.85 }, { opacity: 0 }]).onfinish = () => out.remove();
  }
  let pressed = false;   // a button or a drag on the way: nothing is drawn again under it
  for (const [t, v] of [["pointerdown", true], ["pointerup", false], ["pointercancel", false], ["dragend", false]]) window.addEventListener(t, () => { pressed = v; }, true);

  // ---- the timeline
  const small = () => Math.min(1, P.zoom / 6);   // zoomed out past 6, the least a block is drawn at shrinks with the rest
  // the furthest the wheel zooms out: 6, or where the whole film fits (under 6 everything on the timeline is in proportion)
  function minZoom() {
    const sc = $("#tlscroll"), was = P.zoom; P.zoom = 6; const w = layout().width; P.zoom = was;
    return Math.min(6, 6 * Math.max(100, sc.clientWidth - $("#tlin").offsetLeft - 12) / Math.max(1, w));
  }
  function layout() {   // each block at its length on screen (at: where it starts in the film as shown, rat: as rendered)
    const z = P.zoom, m = small(), items = [], at = screenAt(), ra = startsAt(); let x = 0;
    P.shots.forEach((sh, i) => {
      const dW = disOf(sh) / FPS * z;   // a dissolve: the shot starts under the end of the one before
      x -= dW;
      const w = Math.max(46 * m, onScreen(sh) / FPS * z);
      items.push({ ref: sref(sh), kind: "shot", x, w, sh, i, at: at.get(sref(sh)), rat: ra.get(sref(sh)), dW }); x += w;
      if (hasJoin(i)) {
        const j = sh.join, add = j.kind === "flow" ? onScreen(j) : 0, nx = P.shots[i + 1];
        const jw = j.kind === "flow" ? Math.max(34 * m, add / FPS * z) : nx && disOf(nx) ? 0 : 18 * m;
        items.push({ ref: jref(sh), kind: "join", x, w: jw, sh, i, at: at.get(jref(sh)), rat: ra.get(jref(sh)) }); x += jw;
      }
    });
    return { items, width: Math.max(0, x) };
  }
  // ---- pictures on the timeline: each block shows frames of its picked take along its length, as the film shows it
  // (its trim, speed, backwards and held frames included; a look's black and white too, its colours and LUT not).
  // Read one at a time from the take's scrubbing copy, where any frame is there at once, and kept. Three ways, kept
  // in this browser: words (as it was), pictures, pictures with the words over them
  const TL_VIEWS = [["words", "their words", "pictures"], ["pics", "pictures", "pictures with their words"], ["both", "pictures with their words", "their words"]];
  const tlView = () => (TL_VIEWS.some(([k]) => k === lay.tlView) ? lay.tlView : "words");
  const TL_ICON = { words: '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h7"/>', pics: '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"/><path d="M5.9 3.2v9.6M10.1 3.2v9.6"/>',
                    both: '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"/><path d="M4.2 6.6h7.6M4.2 9.4h5"/>' };
  const THUMB_H = 128, THUMB_STEP = 4, THUMB_MAX = 1500;   // a kept frame's height; frames are kept every 4th; how many are kept
  const thumbs = new Map(), thumbWant = new Map(), thumbBad = new Set();   // "url#frame" -> its picture; what is still to read; copies that can't be read
  let thumbVid = null, thumbUrl = "", thumbBusy = false, strips_ = [];
  async function thumbWork() {
    if (thumbBusy) return; thumbBusy = true;
    const v = thumbVid || (thumbVid = Object.assign(document.createElement("video"), { muted: true, preload: "auto" }));
    while (thumbWant.size) {
      let key = null;   // the clip that is open first, so one clip is read through before the next is opened
      for (const k of thumbWant.keys()) if (k.startsWith(thumbUrl + "#")) { key = k; break; }
      if (key == null) key = thumbWant.keys().next().value;
      const { url, f, cbs } = thumbWant.get(key); thumbWant.delete(key);
      if (thumbBad.has(url)) continue;
      try {
        if (url !== thumbUrl) { thumbUrl = ""; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; v.src = url; setTimeout(no, 90000); }); thumbUrl = url; }
        const t = Math.min((f + 0.5) / FPS, Math.max(0, (v.duration || 1e9) - 0.01));
        if (Math.abs(v.currentTime - t) > 1e-4) await new Promise((ok) => { v.onseeked = ok; v.currentTime = t; setTimeout(ok, 3000); });
        if (!v.videoWidth) throw new Error("no picture");
        const c = el("canvas", { width: Math.max(8, Math.round(THUMB_H * v.videoWidth / v.videoHeight)), height: THUMB_H }); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        thumbs.set(key, c); if (thumbs.size > THUMB_MAX) thumbs.delete(thumbs.keys().next().value);
        for (const cb of cbs) cb();
      } catch (e) { thumbUrl = ""; thumbBad.add(url); }
    }
    thumbBusy = false;
  }
  // a block's pictures: one per frame's width along it, each the frame the film shows where the picture starts
  function filmStrip(it) {
    const g = segOf(it.ref, 0, true); if (!g.url || thumbBad.has(pxOf(g.url))) return null;
    const url = pxOf(g.url), W = Math.max(1, it.w - 2), H = 64, dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = el("canvas", { class: "film", width: Math.round(W * dpr), height: Math.round(H * dpr) }), cx = cv.getContext("2d");
    const tw = Math.max(24, Math.round(H * (filmShape() || 16 / 9))), n = Math.ceil(W / tw);
    if (looksOn(it.ref).some((t) => t.bw)) cv.style.filter = "grayscale(1)";
    const frameAt = (k) => { const f = clipFrame(g, Math.min(g.out - 1, Math.floor(k * tw / W * g.out))); return k ? Math.min(g.N - 1, Math.round(f / THUMB_STEP) * THUMB_STEP) : f; };
    const near = (f) => { for (let d = THUMB_STEP; d <= THUMB_STEP * 8; d += THUMB_STEP) for (const x of [f - d, f + d]) { const c = thumbs.get(url + "#" + Math.round(x / THUMB_STEP) * THUMB_STEP); if (c) return c; } return null; };
    const paint = () => {
      if (!cv.isConnected) return;
      const r = cv.getBoundingClientRect(), sc = $("#tlscroll").getBoundingClientRect();
      for (let k = 0; k < n; k++) {
        const f = frameAt(k), key = url + "#" + f, x0 = r.left + k * tw, seen = x0 + tw > sc.left - tw && x0 < sc.right + tw;
        let c = thumbs.get(key);
        if (c) { thumbs.delete(key); thumbs.set(key, c); }   // used: kept longest
        else if (seen) { const w = thumbWant.get(key); if (w) w.cbs.add(paint); else thumbWant.set(key, { url, f, cbs: new Set([paint]) }); c = near(f); }
        if (!c) continue;
        const s = Math.max(tw * dpr / c.width, H * dpr / c.height), dw = c.width * s, dh = c.height * s;   // filling its place, cut to fit
        cx.save(); cx.beginPath(); cx.rect(k * tw * dpr, 0, tw * dpr, H * dpr); cx.clip();
        cx.drawImage(c, k * tw * dpr + (tw * dpr - dw) / 2, (H * dpr - dh) / 2, dw, dh); cx.restore();
      }
      if (thumbWant.size) thumbWork();
    };
    strips_.push(paint); requestAnimationFrame(paint);   // once it is on the page
    return cv;
  }
  // a keystone's picture: the first frame of its shot's picked take
  const keyPics = new Set();
  function keyPic(s, cls) {
    const file = clipOf(sref(s)), url = file && pxOf(takeURL(file)); if (!url || thumbBad.has(url)) return null;
    const cv = el("canvas", { class: cls || null }), key = url + "#0";
    const paint = () => {
      if (!cv.isConnected) { keyPics.delete(paint); return; }
      const c = thumbs.get(key); if (c) { cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0); keyPics.delete(paint); return; }
      const w = thumbWant.get(key); if (w) w.cbs.add(paint); else thumbWant.set(key, { url, f: 0, cbs: new Set([paint]) }); thumbWork();
    };
    keyPics.add(paint); requestAnimationFrame(paint);
    return cv;
  }
  // A keystone's row: a bar from the shot it comes from (hatched: that one draws the opening) over the shots after it
  // that open like it, and one for each stretch further on. An end dragged puts shots on it or takes them off; a bar
  // further on is dragged whole to other shots
  const keyRuns = (src) => { const out = []; P.shots.forEach((s, k) => { if (keyFrom(s) !== src) return; const z = out[out.length - 1]; if (z && z[1] === k - 1) z[1] = k; else out.push([k, k]); }); return out; };
  const shotsSaid = ([a, z]) => (a === z ? `Shot ${a + 1}` : `Shots ${a + 1}-${z + 1}`);
  function keyRow(src, L, at, row, tick) {
    const k0 = P.shots.indexOf(src), X = (k) => at.get(sref(P.shots[k])), runs = keyRuns(src);
    if (runs.length && runs[0][0] === k0 + 1) runs[0][0] = k0; else runs.unshift([k0, k0]);
    const place = (bar, [a, z]) => { const p = X(a), q = X(z); bar.style.left = p.x + "px"; bar.style.width = q.x + q.w - p.x - 2 + "px"; };
    for (const [a, z] of runs) {
      const own = a === k0, over = own ? (z > a ? [a + 1, z] : null) : [a, z];
      const bar = el("div", { class: `bar keystone${tick ? " tick" : ""}${sel.type === "key" && sel.ids[0] === src.id ? " sel" : ""}${shy.has("key:" + src.id) ? " shy" : ""}`, "data-keystone": src.id,
        title: (over ? `${shotsSaid(over)} open${over[0] === over[1] ? "s" : ""} like shot ${k0 + 1}` : `Drag its end over the shots that open like shot ${k0 + 1}`) });
      place(bar, [a, z]); row.append(bar);
      bar.onclick = () => { if (Date.now() - barMoved > 400) select("key", src.id); };
      if (tick) continue;
      if (own) bar.append(el("div", { class: "ksrc", style: `width:${X(k0).w - 2}px` }));
      bar.append(el("span", { text: keyName(src) }));
      const drag = (n, how) => { n.onpointerdown = (e) => {
        if (e.button) return;
        e.stopPropagation(); n.setPointerCapture(e.pointerId);
        const last = P.shots.length - 1, i0 = blockAtX(L, tlX(e)).i; let to = [a, z], did = false;
        n.onpointermove = (m) => {
          if (!did && Math.abs(m.clientX - e.clientX) < 4) return;
          did = true; const i = blockAtX(L, tlX(m)).i;
          if (how === "l") to = [Math.max(k0 + 1, Math.min(i, z)), z]; else if (how === "r") to = [a, Math.max(a, i)];
          else { const d = Math.max(k0 + 1 - a, Math.min(last - z, i - i0)); to = [a + d, z + d]; bar.classList.add("moving"); }
          place(bar, to);
        };
        n.onpointerup = n.onpointercancel = (v) => {
          n.onpointermove = n.onpointerup = n.onpointercancel = null; bar.classList.remove("moving");
          if (!did) return;
          barMoved = Date.now();
          if (v.type !== "pointerup" || (to[0] === a && to[1] === z)) { place(bar, [a, z]); return; }
          guarded(() => P.shots.forEach((s, k) => { const was = k >= a && k <= z && k > k0, now = k >= to[0] && k <= to[1] && k > k0;
            if (now && !was) setKey(s, src); else if (was && !now) s.keystone = keyNone(); }));
        };
      }; return n; };
      if (own) bar.onpointerdown = (e) => e.stopPropagation(); else { bar.append(drag(el("div", { class: "h l" }), "l")); drag(bar, "m"); }
      bar.append(drag(el("div", { class: "h r" }), "r"));
    }
  }
  let stripsSoon = 0;
  $("#tlscroll").addEventListener("scroll", () => { clearTimeout(stripsSoon); stripsSoon = setTimeout(() => { for (const p of strips_) p(); }, 120); }, { passive: true });
  function drawTimeline() {
    derive();
    for (const p of keyPics) requestAnimationFrame(p);
    thumbWant.clear(); strips_ = [];   // what the last drawing still wanted is asked for again by this one, if it is still in sight
    const view = tlView();
    const L = lastL = layout(), track = $("#track"), ruler = $("#ruler"), lanes = $("#lanes");
    track.textContent = ""; ruler.textContent = ""; lanes.textContent = ""; $("#gridmarks").textContent = "";
    $("#tlin").style.width = L.width + 140 + "px";
    const tights = tightAt();   // blocks that start on a sung line
    for (const it of L.items) {
      const st = stateOf(it.ref), isSel = (sel.type === it.kind) && sel.ids.includes(it.ref);
      let b;
      if (it.kind === "shot") {
        b = el("div", { class: "blk" + (isSel ? " sel" : ""), "data-ref": it.ref, style: `left:${it.x}px;width:${it.w - 2}px` },
          el("div", { class: "t", text: `${it.i + 1} · ${secs(onScreen(it.sh))}${marksOf(it.ref)}`, title: setsTitle(it.ref) }), el("div", { class: "w" + (!it.sh.text && gapWhy(it.sh) ? " gapw" : ""), text: it.sh.text || gapWhy(it.sh) }),
          el("div", { class: "dot " + (st === "need" ? "" : st), title: STATE[st][0] }), el("div", { class: "edge", title: "Drag for length" }));
        {   // its words, length and dot only where it isn't crossing into or out of another shot
          const nx = L.items.find((x) => x.kind === "shot" && x.i === it.i + 1), inW = disOf(it.sh) ? it.dW || 0 : 0;
          const outW = nx && it.sh.join.kind === "cut" && disOf(nx.sh) ? nx.dW || 0 : 0;
          if (inW || outW) { Object.assign(b.style, { paddingLeft: 7 + inW + "px", paddingRight: 7 + outW + "px" }); $(".dot", b).style.right = 5 + outW + "px"; }
        }
        if (view !== "words") { const cv = filmStrip(it); if (cv) { b.prepend(cv); b.classList.add("pic", "v-" + view); if (view === "pics") $(".t", b).textContent = secs(onScreen(it.kind === "shot" ? it.sh : it.sh.join)); } }
        shotPointer(b, it);
        lengthDrag($(".edge", b), it);
        shotEdits(b, it);
        if (it.sh.gap && isBlank(it.sh) && inTime()) {   // an empty stretch: to fill or to close
          b.classList.add("gapb");
          if (it.w > 106) b.append(el("div", { class: "gapacts" }, el("button", { text: "Fill it", title: "Shots in its place", onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); fillBlank(it.sh); } }),
            el("button", { text: "Close it", title: "Take it out: the shots after it move earlier", onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); deleteShots([it.sh.id]); } })));
        }
        for (const p of it.sh.pins || []) b.append(pinMark(p, it, b));
        cutsOf(it.sh).filter((c) => c.ok).forEach((c, k) => b.append(el("div", { class: "cutmark", style: `left:${Math.round(c.f / Math.max(1, onScreen(it.sh)) * (it.w - 2))}px`, title: `Cuts to shot ${k + 2} here, ${c.t} s in` })));
        const dropPic = pinDrop(it, b);
        b.ondragover = (e) => { if (dragCard || dragLib || [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); b.classList.add("over"); } };
        b.ondragleave = () => b.classList.remove("over");
        b.ondrop = async (e) => { e.preventDefault(); b.classList.remove("over"); const at = dropAt(e);
          const files = [...(e.dataTransfer.files || [])], file = files.find((f) => f.type.startsWith("image/"));
          const shots = sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids.map((r) => r.slice(2)) : [it.sh.id];
          if (file) return basic() || files.length > 1 ? filesToCards(files, (id) => addUse(id, shots, at)) : dropPic(e, file);
          const media = files.find((f) => f.type.startsWith("video/") || f.type.startsWith("audio/"));
          if (media) return fileOnShot(media, shots, at);
          const id = e.dataTransfer.getData("text/h3card") || dragCard || libDropped(e); if (!id) return;
          if (shy.has(id)) setShy(id, false);
          addUse(id, shots, at); };
      } else {
        const j = it.sh.join;
        b = el("div", { class: `blk join${j.kind === "cut" ? " cut" : ""}${isSel ? " sel" : ""}`, "data-ref": it.ref, style: `left:${it.x}px;width:${it.w - 2}px`, title: j.kind === "cut" ? "A cut. Click to change it" : "A bridge from one shot into the next. Click to change it" },
          el("div", { class: "t", text: j.kind === "cut" ? "" : it.w > 60 ? `bridge ${secs(onScreen(j))}${marksOf(it.ref)}` : setHere(it.ref).length ? "~ ●" : "~", title: j.kind === "cut" ? "" : setsTitle(it.ref) }),
          j.kind === "flow" ? el("div", { class: "w", text: j.text || "" }) : null,
          j.kind === "flow" ? el("div", { class: "dot " + (st === "need" ? "" : st), title: STATE[st][0] }) : null,
          j.kind === "flow" ? el("div", { class: "edge", title: "Drag for length" }) : null);
        if (j.kind === "flow") lengthDrag($(".edge", b), it);
        if (view !== "words" && j.kind === "flow") { const cv = filmStrip(it); if (cv) { b.prepend(cv); b.classList.add("pic", "v-" + view); if (view === "pics") $(".t", b).textContent = secs(onScreen(it.kind === "shot" ? it.sh : it.sh.join)); } }
        b.onclick = (e) => select("join", it.ref, e.shiftKey || e.ctrlKey || e.metaKey);
        if (j.kind === "cut" && P.shots[it.i + 1]) cutPointer(b, it);
        if (j.kind === "flow") {   // a card can go on a flow by itself: someone who arrives or leaves during it
          for (const p of j.pins || []) b.append(pinMark(p, it, b));
          const dropPic = pinDrop(it, b);
          b.ondragover = (e) => { if (dragCard || dragLib || [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); b.classList.add("over"); } };
          b.ondragleave = () => b.classList.remove("over");
          b.ondrop = (e) => { e.preventDefault(); b.classList.remove("over"); const at = dropAt(e);
            const files = [...(e.dataTransfer.files || [])], file = files.find((f) => f.type.startsWith("image/"));
            if (file) { if (basic() || files.length > 1) filesToCards(files, (id) => addUseAt(id, it.ref, at)); else dropPic(e, file); return; }
            const id = e.dataTransfer.getData("text/h3card") || dragCard || libDropped(e); if (id) { if (shy.has(id)) setShy(id, false); addUseAt(id, it.ref, at); } };
        }
      }
      if (P.zoom < 6 && it.w < 30) b.classList.add("thin");
      if (tights.has(it.ref)) { b.classList.add("late"); b.append(el("div", { class: "latemark", title: tights.get(it.ref) })); }
      track.append(b);
    }
    arms(L);
    renderLines(L);
    drawRuler(L, ruler);
    track.append(el("div", { id: "dropmark" }));
    track.append(el("button", { id: "add", style: `left:${L.width + 8}px`, text: "+ shot", title: "With the cards and length of the selected shot", onclick: () => addShot() }),
      el("button", { id: "addbare", style: `left:${L.width + 76}px`, text: "+ empty", title: filmNames().size ? "With only the cards named in “Sent to every shot”" : "With no cards", onclick: () => addShot(true) }));
    if (P.shots.length && !P.loop) {
      const last = P.shots[P.shots.length - 1], ok = fits(() => { P.loop = true; last.join.kind = "flow"; });
      P.loop = false; derive();   // fits puts the shots back, not the film's own switch: their lengths again without the loop
      track.append(el("button", { id: "addloop", style: `left:${L.width + 154}px`, text: "Loop to shot 1", disabled: !ok,
        title: ok ? "A bridge after the last shot that arrives back at shot 1, so the film plays round and round" : "Shot 1 or the last shot is trimmed, or too short for a bridge to overlap",
        onclick: () => { edit(() => { P.loop = true; last.join.kind = "flow"; derive(); }); select("join", jref(last)); } }));
    }
    // lanes: the film's own (P.tl), named and ordered by the person, each with its rows in their order and rows grouped;
    // a bar per stretch of blocks a card is on, a row's bars on as few lines as their overlaps need. Only how the
    // timeline is drawn: nothing here is sent
    const at = new Map(L.items.map((i) => [i.ref, i]));
    // a LoRA's strength where a block has its own, on that block's stretch of the bar
    const ovr = (bar, file, a, z) => { for (const it of L.items) if (it.x >= a.x && it.x + it.w <= z.x + z.w) {
      const b = blockOf(it.ref), v = b && b.own && b.own.loras && b.own.loras[file];
      if (said(v)) bar.append(el("span", { class: "ovr", style: `left:${it.x - a.x + Math.max(0, it.w - 36)}px;width:${Math.min(32, it.w - 4)}px`, text: String(+v), title: "This clip's own strength" }));
    } };
    // a row's name, what a click on it opens, and its bars (into a row, as ticks on a folded lane's title line, or
    // packed with a collapsed group's); null for a card with no bars
    const specOf = (id) => {
      if (id.startsWith("film:")) {   // the film's own LoRAs: on every block, set in the film's settings
        const l = L.items.length && filmLoras().find((x) => "film:" + x.file === id); if (!l) return null;
        return { name: `${loraShort(l.file)} · the film's`, onName: () => openFilm("loras"), fill: (row, tk) => {
          const a = L.items[0], z = L.items[L.items.length - 1];
          const bar = el("div", { class: "bar lora film" + (tk ? " tick" : ""), style: `left:0;width:${L.width - 2}px`, title: "The film's own LoRA: click to see it in the film's settings" },
            tk ? null : `${loraShort(l.file)} ${+l.strength} · the film's`);
          bar.onclick = () => openFilm("loras");
          if (!tk) ovr(bar, l.file, a, z);
          row.append(bar);
        } };
      }
      if (id.startsWith("key:")) {
        const s = P.shots.find((x) => x.id === id.slice(4)); if (!s) return null;
        return { name: keyName(s), onName: () => select("key", s.id), fill: (row, tk) => keyRow(s, L, at, row, tk) };
      }
      const c = cardOf(id); if (!c) return null;
      if (isLora(c) && c.follows) {   // its bars are where the card it goes with is seen: not dragged
        const t = cardOf(c.follows);
        return { name: cardName(c), onName: () => select("card", c.id), fill: (row, tk) => {
          for (const [ra, rb] of followRuns(c)) {
            const a = at.get(ra), z = at.get(rb); if (!a || !z) continue;
            const bar = el("div", { class: `bar lora follow${tk ? " tick" : ""}${sel.type === "card" && sel.ids[0] === c.id ? " sel" : ""}`, style: `left:${a.x}px;width:${z.x + z.w - a.x - 2}px;${tintStyle(c)}`,
              title: tk ? `${cardName(c)} · with ${cardName(t)}` : `On wherever ${cardName(t)} is seen` }, tk ? null : `${cardName(c)} ${strengthOf(c)} · with ${cardName(t)}`);
            bar.onclick = () => select("card", c.id);
            if (!tk) ovr(bar, c.file, a, z);
            row.append(bar);
          }
        } };
      }
      const mine = P.uses.filter((u) => u.card === c.id);
      if (!mine.length) return null;
      return { name: cardName(c), onName: () => select("card", c.id), fill: (row, tk, packed) => {
        for (const u of mine) {
          const a = at.get(u.a), z = at.get(u.b); if (!a || !z) continue;
          const label = cardName(c) + (isLora(c) ? " " + strengthOf(c) : useNote(u));
          if (placed(u)) { soundBar(row, u, c, L, label, tk, packed, shy.has(id)); continue; }
          const bar = el("div", { class: `bar ${c.kind}${tk ? " tick" : ""}${sel.type === "use" && sel.ids[0] === u.id ? " sel" : ""}${shy.has(id) ? " shy" : ""}`, "data-use": u.id, style: `left:${a.x}px;width:${z.x + z.w - a.x - 2}px;${tintStyle(c)}`, title: tk ? label : "Drag an end to stretch it over more shots and bridges; drag the middle to move it; hold Alt and drag for a copy" },
            ...(tk ? [] : [el("div", { class: "h l" }), label, el("div", { class: "h r" })]));
          bar.onclick = () => { if (Date.now() - barMoved > 400) select("use", u.id); };
          row.append(bar);
          if (tk) continue;
          if (isLora(c)) ovr(bar, c.file, a, z);
          barPointer(bar, u, L);
          barMove(bar, u, L);
          if (!packed && runsAlong(u, c)) { for (const n of [row, bar]) n.classList.add("run", "vrun"); clipStrip(bar, row, u, c, L, a, z); }
        }
      } };
    };
    // a row's bars on as few lines as their overlaps need: the lines after the first go under it, a blank head beside each
    const pack = (row, hrow) => {
      row._head = hrow;
      const bars = [...row.children].filter((b) => b.classList.contains("bar")).map((b) => [parseFloat(b.style.left) || 0, b]).sort((p, q) => p[0] - q[0]);
      const ends = [], lines = [row];
      for (const [x, b] of bars) {
        let k = ends.findIndex((e) => e <= x + 1);
        if (k < 0) {
          k = ends.length; ends.push(0);
          if (k) { const r = el("div", { class: "rowl", "data-unit": row.dataset.unit }), h = el("div", { class: "rowl", "data-key": hrow.dataset.key });
            lines[k - 1].after(r); lines[k - 1]._head.after(h); r._head = h; lines.push(r); }
        }
        ends[k] = x + (parseFloat(b.style.width) || 0) + 2;
        if (k) { lines[k].append(b, ...(b._rest || [])); for (const t of ["run", "vrun"]) if (b.classList.contains(t)) { lines[k].classList.add(t); lines[k]._head.classList.add(t); } }
      }
    };
    const head = $("#tlhead"); head.textContent = "";
    {
      const [, shows, next] = TL_VIEWS.find(([k]) => k === view), k = TL_VIEWS.findIndex(([x]) => x === view);
      const sw = el("button", { class: "ib tlview", title: `Shots show ${shows}. Click for ${next}`, onclick: () => { lay.tlView = TL_VIEWS[(k + 1) % TL_VIEWS.length][0]; keepLay(); drawTimeline(); } });
      sw.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${TL_ICON[view]}</svg>`;
      head.append(el("div", { class: "top" }, el("div", { class: "shotsrow" }, el("span", { class: "dim sm", text: "Shots" }), sw)));
    }
    drawSongLane(L, lanes, head);
    drawLinesLane(L, lanes, head);
    if (shyFor !== P.id) loadShy();
    const T = tlRows(), specs = new Map(T.rows.map((r) => [r.id, specOf(r.id)])), headOf = new Map();
    rowOrder = [];
    const nameEl = (text, what, title) => { const n = el("span", { class: "nm", text, title: title || text }); rowHandle(n, what); return n; };
    const btn = (text, title, fn) => el("button", { class: "hb", text, title, onclick: (e) => { e.stopPropagation(); fn(); } });
    for (const ln of T.lanes) {
      const rows = T.rows.filter((r) => r.lane === ln.id && specs.get(r.id));
      const shown = rows.filter((r) => !hideRow(r.id)), gone = rows.length - shown.length;
      if (!rows.length) continue;
      const shut = lay.lanes[ln.id] === "fold", tick = shut && !(dragCard && rows.some((r) => r.id === dragCard));
      const lnRow = el("div", { class: "ln" }), lane = el("div", { class: "lane" }, lnRow);
      const hname = el("span", { class: "nm", text: (shut ? "▸ " : "▾ ") + ln.name, title: "Click to fold or open the lane; double-click to rename it; drag to move it" });
      rowHandle(hname, { type: "lane", id: ln.id, shut });
      if (gone) hname.append(el("span", { style: "text-transform:none;letter-spacing:0", text: ` · ${gone} shy` }));
      const hlane = el("div", { class: "lane" }, el("div", { class: "ln", "data-lanehead": ln.id }, hname));
      lanes.append(lane); head.append(hlane);
      if (!shut && shown.some((r) => P.uses.some((u) => u.card === r.id && filmed(u)))) {
        const now = VID_VIEWS.findIndex(([k]) => k === vidView()), next = VID_VIEWS[(now + 1) % VID_VIEWS.length];
        const sw = el("button", { class: "ib tlview", title: `Videos show ${VID_VIEWS[now][1]}. Click for ${next[1]}`, onclick: (e) => { e.stopPropagation(); lay.vidView = next[0]; keepLay(); drawTimeline(); } });
        sw.innerHTML = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${VID_ICON[vidView()]}</svg>`;
        hlane.firstChild.append(sw);
      }
      if (tick) { for (const r of shown) specs.get(r.id).fill(lnRow, true); continue; }
      // units: a row alone, or a group's rows together
      const units = [];
      for (const r of shown) { const last = units[units.length - 1]; if (r.group && last && last.g === r.group) last.rows.push(r); else units.push({ g: r.group, rows: [r] }); }
      const line = (key, cls, unit) => el("div", { class: "rowl" + cls, "data-unit": unit || key });
      for (const un of units) {
        if (!un.g) {
          const r = un.rows[0], s = specs.get(r.id), row = line(r.id, shy.has(r.id) ? " shy" : "");
          s.fill(row, false); lane.append(row);
          const h = el("div", { class: row.className + (rowSel.has(r.id) ? " rsel" : ""), "data-key": r.id, "data-lane": ln.id }, eyeBtn(r.id), nameEl(s.name, { type: "row", id: r.id, onName: s.onName }));
          hlane.append(h); pack(row, h); rowOrder.push(r.id); headOf.set(r.id, h);
          continue;
        }
        const G = T.groups[un.g], key = "g:" + un.g, ids = un.rows.map((r) => r.id), all = ids.every((id) => rowSel.has(id));
        const gname = G.name || (specs.get(ids[0]).name + (ids.length > 1 ? ` +${ids.length - 1}` : ""));
        const gbits = [nameEl((G.open ? "▾ " : "▸ ") + gname, { type: "group", gid: un.g, ids },
          (G.open ? "Click to collapse the group onto as few lines as it needs" : "Click to expand the group: a row for each card") + "; Ctrl or Shift+click to select it; double-click to rename it; drag to move it"),
          btn("Ungroup", "Ungroup the whole group", () => ungroup(un.g))];
        if (G.open) {
          const gh = line(key, " gh"); lane.append(gh);
          const h = el("div", { class: "rowl gh" + (all ? " rsel" : ""), "data-key": key, "data-lane": ln.id }, ...gbits); hlane.append(h); gh._head = h;
          for (const r of un.rows) {
            const s = specs.get(r.id), row = line(key, shy.has(r.id) ? " shy" : "", "m:" + r.id);
            s.fill(row, false); lane.append(row);
            const hm = el("div", { class: row.className + " gm" + (rowSel.has(r.id) ? " rsel" : ""), "data-key": key, "data-member": r.id, "data-lane": ln.id },
              eyeBtn(r.id), nameEl(s.name, { type: "row", id: r.id, gid: un.g, onName: s.onName }), btn("Out", "Take this card out of the group", () => outOfGroup(r.id)));
            hlane.append(hm); pack(row, hm); rowOrder.push(r.id); headOf.set(r.id, hm);
          }
        } else {
          const row = line(key, ""); for (const r of un.rows) specs.get(r.id).fill(row, false, true); lane.append(row);
          const h = el("div", { class: "rowl" + (all ? " rsel" : ""), "data-key": key, "data-lane": ln.id }, ...gbits);
          hlane.append(h); pack(row, h); for (const id of ids) { rowOrder.push(id); headOf.set(id, h); }
        }
      }
    }
    // two or more rows selected (and not just one whole group): a Group button at the first of them
    const picked = rowOrder.filter((id) => rowSel.has(id)), gs = new Set(T.rows.filter((r) => rowSel.has(r.id)).map((r) => r.group));
    const whole = gs.size === 1 && [...gs][0] && T.rows.filter((r) => r.group === [...gs][0]).every((r) => rowSel.has(r.id));
    if (picked.length >= 2 && !whole) headOf.get(picked[0]).append(btn("Group", "Group the selected rows", () => groupRows(picked)));
    const nShy = [...shy].filter((id) => id.startsWith("film:") ? filmLoras().some((l) => "film:" + l.file === id) : id.startsWith("key:") ? keySrcs().some((s) => "key:" + s.id === id) : P.cards.some((c) => c.id === id)).length;
    $("#bShy").textContent = lay.hideShy ? `Show shy rows (${nShy})` : "Hide shy rows";
    $("#bShy").disabled = !nShy && !lay.hideShy;
    drawStates();
  }
  // ---- the ruler: film time across each shot and flow at its own scale (a short block is drawn wider than its time),
  // labelled as often as there is room; a cut takes no time, so over its gap the ruler shows a break. A click or a drag
  // anywhere on it, or on the timeline's empty space, puts the marker there
  const onTime = (i) => i.kind === "shot" || i.sh.join.kind === "flow";
  const lenOf = (i) => onScreen(i.kind === "shot" ? i.sh : i.sh.join);
  const clockOf = (t, tenth) => {   // 12s, 2.5s, 1:05; a shot's start to a tenth of a second. Or as Settings shows time
    if (pref["sb.time"] === "f" || pref["sb.time"] === "tc") return secs(t * FPS);
    const r = tenth ? Math.round(t * 10) / 10 : Math.round(t * 100) / 100, m = Math.floor(r / 60), sec = Math.round((r - 60 * m) * 100) / 100;
    const ss = Number.isInteger(sec) ? String(sec) : String(sec);
    return m ? `${m}:${sec < 10 ? "0" : ""}${ss}` : `${ss}s`; };
  function drawRuler(L, ruler) {
    const STEPS = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const items = L.items.filter(onTime);
    let timed = -99;   // zoomed far out, a shot's start is timed only where the last time leaves room
    for (const it of items) {
      const n = lenOf(it), w = Math.max(1, it.w - 2), pps = w / Math.max(1 / FPS, n / FPS), t0 = it.at / FPS, t1 = (it.at + n) / FPS;
      const step = STEPS.find((v) => v * pps >= 56) || 600, sub = step * pps / 5 >= 7 ? step / 5 : step * pps / 2 >= 7 ? step / 2 : step;
      const xOf = (t) => it.x + (t - t0) * pps, skipA = it.kind === "shot" ? (it.dW || 0) + 34 : 26;
      if (it.kind === "shot") { const room = P.zoom >= 6 || it.x - timed >= (pref["sb.time"] === "tc" ? 56 : 36); if (room) timed = it.x;
        ruler.append(el("i", { class: "maj", style: `left:${it.x}px`, text: room ? clockOf(t0, true) : null })); }
      for (let k = Math.ceil((t0 + 1e-6) / sub); k * sub < t1 - 1e-6; k++) {
        const t = k * sub, x = xOf(t), major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
        const room = x - it.x >= skipA && it.x + w - x >= 26;
        ruler.append(el("i", { class: major ? "mid" : "min", style: `left:${x}px` }, major && room ? clockOf(t) : null));
      }
    }
    for (const it of L.items) if (it.kind === "join" && it.sh.join.kind === "cut" && it.w > 8) ruler.append(el("b", { class: "brk", style: `left:${it.x + it.w / 2 - 5}px`, title: "A cut: no time passes here" }));
    ruler.title = "Click or drag to move the marker";
    ruler.onpointerdown = (e) => scrubDrag(ruler, e);
  }
  function scrubDrag(on, e) {   // a press on the ruler or the timeline's empty space: the marker there, and after the pointer while it is held
    if (e.button) return;
    e.preventDefault(); on.setPointerCapture(e.pointerId); player.pause(); seekX(null, tlX(e));
    let moved = false;
    on.onpointermove = (m) => { if (!moved) { moved = true; player.scrubbing(true); } seekX(null, tlX(m)); };
    on.onpointerup = on.onpointercancel = () => { on.onpointermove = on.onpointerup = on.onpointercancel = null; player.scrubbing(false); };
    leaveBox();
  }
  // a press that moves the marker takes the cursor out of the box being typed in, so Space plays
  function leaveBox() { const a = document.activeElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur(); }
  function seekX(L, x) {   // the film's frame at x on the timeline: inside a shot or flow, its own frame; in a gap, the next block's first
    const items = (L || lastL).items.filter(onTime);
    if (!items.length) return;
    let F = null;
    for (const it of items) {
      if (x < it.x) { F = it.at; break; }
      if (x < it.x + it.w - 2) { F = it.at + Math.round((x - it.x) / Math.max(1, it.w - 2) * (lenOf(it) - 1)); break; }
    }
    if (F == null) { const z = items[items.length - 1]; F = z.at + lenOf(z) - 1; }
    player.seek(F);
  }
  // ---- a lane open or folded to one line (a click on its name), in this browser; shy rows per film in this browser.
  // While a card is dragged from the list, its lane opens and its row shows, so where it lands can be seen
  // ---- the timeline's rows, kept with the film (P.tl): lanes in order with their names (each starts as a kind's,
  // and a new card goes in the lane its kind started in), rows in order, each in a lane and maybe a group, and each
  // group open or collapsed. A new variant joins its card's group, or starts one with it
  let rowSel = new Set(), rowAnchor = null, rowOrder = [];
  const rowKey = (r) => (r.group ? "g:" + r.group : r.id);
  function tlRows() {
    const T = P.tl = Object.assign({ lanes: [], rows: [], groups: {} }, P.tl || {});
    for (const [k, t] of KINDS) if (!T.lanes.some((l) => l.home === k)) T.lanes.push({ id: k, home: k, name: t });
    if (!T.lanes.some((l) => l.home === "keystone")) T.lanes.unshift({ id: "keystone", home: "keystone", name: "Keystones" });
    const ids = [...keySrcs().map((s) => "key:" + s.id), ...filmLoras().map((l) => "film:" + l.file), ...orderedCards().map((c) => c.id)], have = new Set(ids);
    T.rows = T.rows.filter((r) => have.has(r.id) && T.lanes.some((l) => l.id === r.lane));
    const known = new Set(T.rows.map((r) => r.id));
    for (const id of ids) if (!known.has(id)) {
      const c = cardOf(id), par = c && c.of && T.rows.find((r) => r.id === c.of), kind = c ? c.kind : id.startsWith("key:") ? "keystone" : "lora";
      const row = { id, lane: par ? par.lane : T.lanes.find((l) => l.home === kind).id, group: null };
      if (par) {
        if (!par.group) { par.group = uid(); T.groups[par.group] = { open: true }; }
        row.group = par.group; T.rows.splice(T.rows.map((r) => r.group).lastIndexOf(par.group) + 1, 0, row);
      } else { const k = T.rows.map((r) => r.lane).lastIndexOf(row.lane); T.rows.splice(k < 0 ? T.rows.length : k + 1, 0, row); }
      known.add(id);
    }
    // a group of fewer than two goes; a group's rows together, in its first row's lane
    const n = {}; for (const r of T.rows) if (r.group) n[r.group] = (n[r.group] || 0) + 1;
    for (const r of T.rows) if (r.group && (n[r.group] < 2 || !T.groups[r.group])) r.group = null;
    for (const g of Object.keys(T.groups)) if (!(n[g] >= 2)) delete T.groups[g];
    const out = [], done = new Set();
    for (const r of T.rows) {
      if (!r.group) out.push(r);
      else if (!done.has(r.group)) { done.add(r.group); const ms = T.rows.filter((x) => x.group === r.group); for (const x of ms) x.lane = r.lane; out.push(...ms); }
    }
    T.rows = out;
    return T;
  }
  function groupRows(ids) {   // in the order shown, where the first of them is
    edit(() => {
      const T = tlRows(), g = uid(), ms = ids.map((id) => T.rows.find((r) => r.id === id)).filter(Boolean); if (ms.length < 2) return;
      let k = T.rows.indexOf(ms[0]);
      T.rows = T.rows.filter((r, i) => { if (ms.includes(r) && i < T.rows.indexOf(ms[0])) k--; return !ms.includes(r); });
      k = Math.max(0, k); for (const r of ms) { r.lane = ms[0].lane; r.group = g; }
      T.groups[g] = { open: true }; T.rows.splice(k, 0, ...ms);
      rowSel = new Set(ids);
    });
  }
  function ungroup(g) { edit(() => { const T = tlRows(); for (const r of T.rows) if (r.group === g) r.group = null; delete T.groups[g]; }); }
  function outOfGroup(id) {   // to just after the group
    edit(() => {
      const T = tlRows(), r = T.rows.find((x) => x.id === id); if (!r || !r.group) return;
      const g = r.group; T.rows.splice(T.rows.indexOf(r), 1); r.group = null;
      T.rows.splice(T.rows.map((x) => x.group).lastIndexOf(g) + 1, 0, r);
    });
  }
  function moveRows(key, lane, before, member) {   // a row or a group before another (null: to the end of the lane, or of the group)
    edit(() => {
      const T = tlRows(), ms = T.rows.filter((r) => (member ? r.id === key : rowKey(r) === key)); if (!ms.length || before === key) return;
      T.rows = T.rows.filter((r) => !ms.includes(r)); for (const r of ms) r.lane = lane;
      let k = before ? T.rows.findIndex((r) => (member ? r.id === before : rowKey(r) === before)) : -1;
      if (k < 0) k = member ? T.rows.map((r) => r.group).lastIndexOf(ms[0].group) + 1 : T.rows.map((r) => r.lane).lastIndexOf(lane) + 1 || T.rows.length;
      T.rows.splice(k, 0, ...ms);
    });
  }
  function moveLane(id, before) { edit(() => { const T = tlRows(), l = T.lanes.find((x) => x.id === id); if (!l || before === id) return; T.lanes = T.lanes.filter((x) => x !== l); const k = before ? T.lanes.findIndex((x) => x.id === before) : -1; T.lanes.splice(k < 0 ? T.lanes.length : k, 0, l); }); }
  function renameIn(span, now, put) {   // a name typed in place: Enter or leaving keeps it, Escape doesn't
    const box = el("input", { type: "text", class: "rename", value: now });
    span.replaceWith(box); box.focus(); box.select();
    let done = false; const end = (keep) => { if (done) return; done = true; const v = box.value.trim(); if (keep && v && v !== now) edit(() => put(v)); else drawTimeline(); };
    box.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") end(true); else if (e.key === "Escape") end(false); };
    box.onblur = () => end(true); box.onpointerdown = (e) => e.stopPropagation();
  }
  // a row's, a group's or a lane's name: a click selects it (Shift a range, Ctrl one more, Ctrl+Shift another range;
  // on a lane, folds it), a double-click on a group or a lane renames it, a drag up or down moves it
  function rowHandle(n, what) {
    let clickT = 0;
    n.ondblclick = (e) => {
      if (what.type === "row") return;
      e.stopPropagation(); clearTimeout(clickT);
      const T = tlRows();
      if (what.type === "lane") { const l = T.lanes.find((x) => x.id === what.id); renameIn(n, l.name, (v) => { tlRows().lanes.find((x) => x.id === what.id).name = v; }); }
      else { const G = T.groups[what.gid]; renameIn(n, G.name || n.textContent.replace(/^[▾▸] /, ""), (v) => { tlRows().groups[what.gid].name = v; }); }
    };
    n.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault();
      const y0 = e.clientY; let on = false, gap = null, mark = null;
      const unitEl = what.type === "lane" ? n.closest(".lane") : n.closest(".rowl");
      n.setPointerCapture(e.pointerId);
      n.onpointermove = (m) => {
        if (!on && Math.abs(m.clientY - y0) < 4) return;
        if (!on) { on = true; unitEl.classList.add("dragging"); mark = el("div", { id: "rowdrop" }); document.body.append(mark); }
        const gs = rowGaps(what); gap = gs.map((g) => [Math.abs(g.y - m.clientY), g]).sort((p, q) => p[0] - q[0]).map((p) => p[1])[0] || null;
        const r = $("#tlscroll").getBoundingClientRect();
        if (gap) Object.assign(mark.style, { display: "", top: gap.y - 1 + "px", left: r.left + "px", width: r.width + "px" }); else mark.style.display = "none";
      };
      n.onpointerup = n.onpointercancel = (m) => {
        n.onpointermove = n.onpointerup = n.onpointercancel = null;
        if (mark) mark.remove(); unitEl.classList.remove("dragging");
        if (on) {
          if (!gap || m.type === "pointercancel") return;
          if (what.type === "lane") moveLane(what.id, gap.before);
          else if (what.gid && what.type === "row") moveRows(what.id, gap.lane, gap.before, true);
          else moveRows(what.type === "group" ? "g:" + what.gid : what.id, gap.lane, gap.before, false);
          return;
        }
        if (what.type === "lane") { clearTimeout(clickT); clickT = setTimeout(() => { if (what.shut) delete lay.lanes[what.id]; else lay.lanes[what.id] = "fold"; keepLay(); drawTimeline(); }, 230); return; }
        if (what.type === "group") {   // a click collapses or expands it; with Ctrl or Shift it is selected
          const k = { shiftKey: m.shiftKey, ctrlKey: m.ctrlKey, metaKey: m.metaKey }; clearTimeout(clickT);
          clickT = setTimeout(() => { if (k.shiftKey || k.ctrlKey || k.metaKey) pickRows(what.ids, k, null); else { const G = tlRows().groups[what.gid]; if (G) { G.open = !G.open; saveAside(); drawTimeline(); } } }, 230);
          return;
        }
        pickRows([what.id], m, what.onName);
      };
    };
  }
  function pickRows(ids, e, onName) {
    const i0 = rowOrder.indexOf(rowAnchor), i1 = rowOrder.indexOf(ids[0]), add = e.ctrlKey || e.metaKey;
    if (e.shiftKey && i0 >= 0 && i1 >= 0) {
      const lo = Math.min(i0, i1), hi = Math.max(i0, i1 + ids.length - 1), range = rowOrder.slice(lo, hi + 1);
      if (!add) rowSel = new Set(); for (const id of range) rowSel.add(id);
    } else if (add) { const on = ids.every((id) => rowSel.has(id)); for (const id of ids) on ? rowSel.delete(id) : rowSel.add(id); rowAnchor = ids[0]; }
    else { rowSel = new Set(ids); rowAnchor = ids[0]; }
    if (ids.length === 1 && rowSel.has(ids[0]) && onName) { if (ids[0].startsWith("film:")) onName(); else select("card", ids[0]); }
    else drawTimeline();
  }
  // where a dragged row, group or lane can go: the gaps between the heads, each at its y on screen
  function rowGaps(what) {
    const out = [], H = $("#tlhead"), box = (x) => x.getBoundingClientRect();
    const laneEls = [...H.children].filter((x) => x.classList.contains("lane") && x.firstChild.dataset.lanehead);   // not the song's, nor the spoken lines'
    if (what.type === "lane") {
      laneEls.forEach((l) => out.push({ y: box(l).top - 3, before: l.firstChild.dataset.lanehead }));
      if (laneEls.length) out.push({ y: box(laneEls[laneEls.length - 1]).bottom, before: null });
      return out;
    }
    if (what.type === "row" && what.gid) {   // a group's card: among the group's own
      const ms = [...H.querySelectorAll(`[data-member]`)].filter((x) => x.dataset.key === "g:" + what.gid);
      ms.forEach((x) => out.push({ y: box(x).top - 1, before: x.dataset.member, lane: x.dataset.lane }));
      if (ms.length) out.push({ y: box(ms[ms.length - 1]).bottom + 1, before: null, lane: ms[0].dataset.lane });
      return out;
    }
    for (const l of laneEls) {
      const id = l.firstChild.dataset.lanehead, rows = [...l.children].slice(1), keys = [];
      for (const r of rows) { const k = r.dataset.key; if (!k) continue; const last = keys[keys.length - 1]; if (last && last.k === k) last.b = box(r).bottom; else keys.push({ k, t: box(r).top, b: box(r).bottom }); }
      if (!keys.length) { out.push({ y: box(l.firstChild).bottom, lane: id, before: null }); continue; }
      keys.forEach((u) => out.push({ y: u.t - 1, lane: id, before: u.k }));
      out.push({ y: keys[keys.length - 1].b + 1, lane: id, before: null });
    }
    return out;
  }
  let shy = new Set(), shyFor = null;
  function loadShy() { shyFor = P.id; shy = new Set(viewOf(P.id).shy || []); }
  function setShy(id, on) { if (on) shy.add(id); else shy.delete(id); keepView(P.id, { shy: [...shy] }); drawTimeline(); }
  const hideRow = (id) => lay.hideShy && shy.has(id) && dragCard !== id;
  const EYE = '<svg viewBox="0 0 16 16"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="2.1" fill="currentColor"/>';
  function eyeBtn(id) {
    const on = shy.has(id), b = el("button", { class: "eye", title: on ? "Shy: hidden while Hide shy rows is on. Click to keep it showing" : "Mark it shy, to hide it with Hide shy rows", onclick: () => setShy(id, !on) });
    b.innerHTML = EYE + (on ? '<path d="M2.5 13.5l11-11" stroke="currentColor" stroke-width="1.4"/>' : "") + "</svg>";
    return b;
  }

  // ---- a video that runs along its bar, drawn in it: its frames, its sound or both (vidView), each where it falls on the
  // shots. Dragged along inside the bar it is another part of it these shots get (u.in), this bar's alone; past the
  // video's end the bar is hatched (each shot is handed its last frame there), and what is left of it past the bar's end is outlined
  const VID_VIEWS = [["both", "frames and waveform"], ["pics", "frames"], ["wave", "their waveform"]];
  const vidView = () => (VID_VIEWS.some(([k]) => k === lay.vidView) ? lay.vidView : "both");
  const WAVE_ICON = '<path d="M2.5 7v2M5.2 4.5v7M8 2.5v11M10.8 5v6M13.5 7v2"/>', VID_ICON = { pics: TL_ICON.pics, wave: WAVE_ICON, both: '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"/><path d="M4.6 7.2v1.6M6.9 5.6v4.8M9.1 6.4v3.2M11.4 7.2v1.6"/>' };
  const runsAlong = (u, c) => c.kind === "video" && c.file && ["roll", "guide"].includes(howOf(u)) && clipDur(c) > 0;
  const clipDur = (c) => +c.dur || +c.t1 || 0;
  function frameX(L, f) {   // a frame of the film to an x on the timeline
    let last = null;
    for (const it of L.items) {
      const b = it.kind === "shot" ? it.sh : it.sh.join, n = it.kind === "shot" ? rawOn(b) : b.kind === "flow" ? rawOn(b) : 0;   // as rendered
      if (n && f <= it.rat + n) return it.x + Math.max(0, f - it.rat) / n * (it.w - 2);
      last = { it, n };
    }
    return last ? last.it.x + last.it.w - 2 + (f - last.it.rat - last.n) / FPS * P.zoom : 0;
  }
  const waveWant = new Map(), wavePeaks = new Map();   // a file still being read -> what to draw again once it is; file -> its peaks, one a pixel at this zoom
  function peaksNow(c, paint) {   // undefined: not read yet; null: no sound in it
    if (c.hasAudio === false) return null;
    if (!waves.has(c.file)) {
      if (waveWant.has(c.file)) waveWant.get(c.file).add(paint);
      else { waveWant.set(c.file, new Set([paint])); waveOf(c.file).then(() => { const on = waveWant.get(c.file); waveWant.delete(c.file); for (const f of on) f(); }); }
      return undefined;
    }
    const d = waves.get(c.file), had = wavePeaks.get(c.file); if (!d || (had && had.zoom === P.zoom)) return d && had;
    const per = 8000 / P.zoom, v = new Float32Array(Math.ceil(d.length / per)); let top = 0.01;
    for (let i = 0; i < d.length; i++) { const k = Math.floor(i / per), x = Math.abs(d[i]); if (x > v[k]) v[k] = x; if (x > top) top = x; }
    const p = { zoom: P.zoom, v, top }; wavePeaks.set(c.file, p); return p;
  }
  function clipStrip(bar, row, u, c, L, a, z) {
    const view = vidView(), H = 33, per = P.zoom / FPS, url = viewURL(c.file), C0 = Math.round((+c.t0 || 0) * FPS), C1 = Math.round((+c.t1 || clipDur(c)) * FPS), n = C1 - C0;   // in frames of the file: the part its card uses
    const cv = el("canvas", {}), over = el("div", { class: "vover", title: "Past the video's end: each shot here is handed its last frame" }), strip = el("div", { class: "vstrip" }, cv, over), more = el("div", { class: "vmore", title: "The rest of the video, past the bar's end" });
    bar.append(strip); row.append(more); bar._rest = [more];
    let skip = vin(u), barW = 0;
    const X = (f) => { const k = f - C0 - skip; return k < 0 ? k * per : frameX(L, a.rat + k) - a.x; };   // a frame of the file to an x in the bar
    const paint = () => {   // as much of it as is in sight
      if (!cv.isConnected) return;
      const left = strip.getBoundingClientRect().left, sc = $("#tlscroll").getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const x0 = Math.max(0, Math.floor(sc.left - left - 500)), x1 = Math.min(Math.ceil(barW), Math.ceil(X(C1)), Math.ceil(sc.right - left + 500)); cv.style.display = x1 > x0 ? "" : "none"; if (x1 <= x0) return;
      cv.width = Math.round((x1 - x0) * dpr); cv.height = H * dpr; Object.assign(cv.style, { left: x0 + "px", width: x1 - x0 + "px" });
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, -x0 * dpr, 0);
      const pics = view !== "wave" && !thumbBad.has(url);
      if (pics) {
        const cr = c.crop || { x: 0, y: 0, w: 1, h: 1 }, one = [...thumbs].find(([k]) => k.startsWith(url + "#")), asp = one ? one[1].width * cr.w / (one[1].height * cr.h) : 16 / 9;
        const T = Math.max(THUMB_STEP, Math.round(H * asp / per / THUMB_STEP) * THUMB_STEP);   // a picture every so many frames of the file, so they slide with it
        const near = (f) => { for (let d = THUMB_STEP; d <= T; d += THUMB_STEP) for (const x of [f - d, f + d]) { const t = thumbs.get(url + "#" + x); if (t) return t; } return null; };
        for (let f = Math.floor((C0 + skip) / T) * T; f < C1; f += T) {
          const xa = X(f), xb = X(Math.min(C1, f + T)); if (xa > x1) break; if (xb < x0) continue;
          const key = url + "#" + f; let t = thumbs.get(key);
          if (t) { thumbs.delete(key); thumbs.set(key, t); }   // used: kept longest
          else { const w = thumbWant.get(key); if (w) w.cbs.add(paint); else thumbWant.set(key, { url, f, cbs: new Set([paint]) }); t = near(f); }
          if (!t) continue;
          const sw = t.width * cr.w, sh = t.height * cr.h, sx = (c.mirror ? 1 - cr.x - cr.w : cr.x) * t.width, sy = cr.y * t.height, wide = Math.max(T * per, xb - xa), s = Math.max(wide / sw, H / sh), dw = sw * s, dh = sh * s;
          g.save(); g.beginPath(); g.rect(xa, 0, xb - xa, H); g.clip(); g.translate(xa + wide / 2, H / 2); if (c.mirror) g.scale(-1, 1);
          g.drawImage(t, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh); g.restore();
        }
        if (thumbWant.size) thumbWork();
      }
      const p = view !== "pics" ? peaksNow(c, paint) : undefined;
      if (p !== undefined && !(p === null && pics)) {
        const h = pics ? 15 : H, mid = H - h / 2; if (pics) { g.fillStyle = "#0b0d1099"; g.fillRect(x0, H - h, x1 - x0, h); }
        g.fillStyle = "#e4e6ea";
        for (const it of L.items) {   // block by block: each at its own scale
          const on = it.x + it.w - 2 - a.x, len = blockLen(it.ref); if (!len || it.x < a.x || on < x0) continue; if (it.x - a.x > x1) break;
          for (let x = Math.max(x0, Math.ceil(it.x - a.x)); x < Math.min(x1, on); x++) {
            const f = C0 + skip + it.rat - a.rat + (x + a.x - it.x) / (it.w - 2) * len; if (f >= C1) break;
            const y = p ? Math.max(1, (p.v[Math.floor(f / FPS * p.zoom)] || 0) / p.top * (h - 3)) : 1; g.fillRect(x, mid - y / 2, 1, y);
          }
        }
      }
    };
    const put = (a1, z1, k) => {   // over these blocks, from this frame of its part on
      a = a1; z = z1; skip = k; barW = z.x + z.w - a.x - 2; const len = z.rat + blockLen(z.ref) - a.rat, end = Math.max(0, X(C1));
      Object.assign(over.style, { left: end + "px", width: Math.max(0, barW - end) + "px" });
      Object.assign(more.style, { left: a.x + barW + "px", width: Math.max(0, end - barW) + "px", display: n - skip > len ? "" : "none" });
      const can = n - len > 0 || skip > 0; strip.classList.toggle("slide", can); strip.title = can ? "Drag the video along to choose the part these shots get" : "";
      paint(); peekTick();
    };
    bar._film = put; put(a, z, skip); strips_.push(paint); requestAnimationFrame(paint);   // once it is on the page
    strip.onpointerdown = (e) => {
      if (e.button || e.altKey || !strip.classList.contains("slide")) return;   // nothing to choose between: the bar itself is dragged
      e.stopPropagation(); e.preventDefault(); strip.setPointerCapture(e.pointerId);
      const s0 = vin(u), hi = Math.max(s0, n - (z.rat + blockLen(z.ref) - a.rat)); let s = s0, on = false, came = false;
      strip.onpointermove = (m) => {
        if (!on && Math.abs(m.clientX - e.clientX) < 3) return;
        if (!on && !(sel.ids.length === 1 && [u.id, c.id].includes(sel.ids[0]))) {   // its panel comes in, to see the part that is chosen
          came = true; leaveBox(); rowSel = new Set(); sel = { type: "use", ids: [u.id] }; for (const x of document.querySelectorAll("#tlin .bar.sel, #tlin .blk.sel")) x.classList.remove("sel"); bar.classList.add("sel"); drawInspector();
        }
        on = true; s = Math.max(0, Math.min(hi, Math.round(s0 - (m.clientX - e.clientX) / per))); slid = { id: u.id, skip: s }; put(a, z, s); say(`Starts ${secs(s)} into the video`);
      };
      strip.onpointerup = strip.onpointercancel = (m) => {
        strip.onpointermove = strip.onpointerup = strip.onpointercancel = null; if (!on) return;
        barMoved = Date.now(); say(""); slid = null;
        if (m.type === "pointercancel" || s === s0) { if (came) draw(); else put(a, z, s0); } else edit(() => { if (s) u.in = s; else delete u.in; });
      };
    };
  }
  // ---- a video's panel, Preview: the video at the place the marker is at on its bar (off the bar: where the bar starts),
  // along with a scrub, with the film as it plays, and as it is dragged along in its bar. A card is shown by the bar the
  // marker is on, or its first; one no bar plays along with the shots is there to be played by itself
  const peek = { v: null, file: "", c: null, id: null, lab: null, free: false };
  let slid = null;   // a video being dragged along in its bar: {id, skip}
  function peekBox(c, u) {
    if (peek.file !== c.file) {
      if (peek.v) { peek.v.removeAttribute("src"); peek.v.load(); }
      const v = peek.v = el("video", { src: viewURL(c.file), preload: "auto" }); peek.file = c.file; v.muted = true;
      v.onseeked = () => peekTick(); v.onloadedmetadata = () => { shape(); peekStart(); };
    }
    const v = peek.v, shape = () => { const cr = peek.c.crop || { w: 1, h: 1 }; if (peek.v.videoWidth) peek.v.style.aspectRatio = peek.v.videoWidth * cr.w / (peek.v.videoHeight * cr.h); };
    v.style.cssText = clipLook(mkRef(c.file, { crop: c.crop, mirror: c.mirror })) || "";
    Object.assign(peek, { c, id: u ? u.id : null, lab: el("div", { class: "note" }), free: !(u ? filmed(u) : P.uses.some((x) => x.card === c.id && filmed(x))) });
    v.controls = peek.free && !c.mirror; peek.lab.style.display = peek.free ? "none" : ""; shape(); if (v.readyState) peekStart();
    requestAnimationFrame(() => peekTick());
    return [el("div", { class: "peek" }, v), peek.lab];
  }
  function peekStart() {   // one that follows nothing: at its start, or at its end where the shot carries on from there
    if (!peek.free) { peekTick(); return; }
    const c = peek.c, u = P.uses.find((x) => x.id === peek.id); peek.v.pause();
    peek.v.currentTime = u && howOf(u) === "frames" ? Math.max(0, (+c.t1 || peek.v.duration || 0) - 1 / FPS) : (+c.t0 || 0) + 0.5 / FPS;
  }
  function peekTick() {
    const { v, c, lab, free } = peek; if (!v || free) return;
    const shut = !v.isConnected || !v.closest("details").open, F = shut ? 0 : player.frameNow(), at = shut ? null : startsAt();
    const mine = shut || !lastL ? [] : slid || peek.id ? P.uses.filter((x) => x.id === (slid ? slid.id : peek.id) && x.card === c.id) : P.uses.filter((x) => x.card === c.id && filmed(x)).sort((x, y) => at.get(x.a) - at.get(y.a));
    if (!mine.length) { if (!v.paused) v.pause(); return; }
    let u = mine[0], b = null, k = -1;   // k: how far into the bar the marker is, in frames as rendered
    for (const it of lastL.items) { if (!onTime(it) || F < it.at || F >= it.at + lenOf(it)) continue;
      const x = it.kind === "shot" ? it.sh : it.sh.join, R = it.rat + shownToRaw(x, F - it.at), on = mine.find((y) => R >= at.get(y.a) && R < at.get(y.b) + blockLen(y.b));
      if (on) { u = on; b = x; k = R - at.get(on.a); } }
    const n = clipFrames(c), f = Math.max(0, k) + (slid ? slid.skip : vin(u)), over = n > 0 && f >= n, t = (+c.t0 || 0) + ((over ? n - 1 : f) + 0.5) / FPS;
    lab.textContent = k < 0 ? `Where the bar starts: ${secs(f)} into the video` : over ? "At the marker: past the video's end, its last frame" : `At the marker: ${secs(f)} into the video`;
    if (!v.readyState) return;
    if (k >= 0 && !over && player.playing() && !edited(b)) {
      if (v.paused) { v.currentTime = t; v.play().catch(() => {}); } else if (Math.abs(v.currentTime - t) > 0.2 && !v.seeking) v.currentTime = t;
    } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - t) > 0.5 / FPS && !v.seeking) v.currentTime = Math.min(t, Math.max(0, (v.duration || 1e9) - 0.01)); }
  }
  // a copy of a bar to drag about, with what is drawn on it
  const cloneBar = (bar) => { const n = bar.cloneNode(true), from = bar.querySelectorAll("canvas"); n.querySelectorAll("canvas").forEach((c, k) => { if (from[k].width && from[k].height) c.getContext("2d").drawImage(from[k], 0, 0); }); return n; };
  // ---- a recording copied or overlaid: its bar is where it is heard, to the frame, with its waveform on it
  const timedItems = (L) => L.items.filter(onTime);
  function xAt(L, K, f, end) {   // a frame of the film to an x. end: one a bar ends on, which belongs to the block before it
    let last = null;
    for (const it of timedItems(L)) { const a = K.at.get(it.ref), n = K.len(it.ref); if (!n) continue;
      if (end ? f <= a + n : f < a + n) return it.x + Math.max(0, f - a) / n * (it.w - 2);
      last = it; }
    return last ? last.x + last.w - 2 : 0;
  }
  function fAt(L, K, x) {   // and back
    let last = 0;
    for (const it of timedItems(L)) { const a = K.at.get(it.ref), n = K.len(it.ref); if (!n) continue;
      if (x <= it.x + it.w - 1) return a + Math.max(0, x - it.x) / Math.max(1, it.w - 2) * n;
      last = a + n; }
    return last;
  }
  const spotOf = (K, f) => { const on = blockList().filter((r) => K.len(r) > 0), r = [...on].reverse().find((x) => K.at.get(x) <= f) || on[0]; if (!r) return ""; const i = P.shots.indexOf(shotOf(r)) + 1, d = f - K.at.get(r);
    return (d ? `${secs(d)} into ` : "at the start of ") + (r[0] === "s" ? `shot ${i}` : `the bridge after shot ${i}`); };
  // what a sound's start or end catches on near the pointer: where a shot or bridge starts or ends, the marker, another sound's ends
  function catches(L, K, but) {
    const out = [0, filmEnd(K)]; for (const it of timedItems(L)) if (K.len(it.ref)) out.push(K.at.get(it.ref));
    for (const u of P.uses) if (u !== but && placed(u)) { const T = timesOf(u); out.push(soundFrom(u, T), soundTo(u, T)); }
    if (player.frameNow) { const F = player.frameNow(), it = timedItems(L).find((i) => F >= i.at && F < i.at + lenOf(i)); if (it) out.push(K.at.get(it.ref) + (F - it.at)); }
    return out;
  }
  function caught(L, K, x, but, near = 7) { let best = null, d = near; for (const f of catches(L, K, but)) for (const g of [xAt(L, K, f), xAt(L, K, f, true)]) if (Math.abs(g - x) < d) { d = Math.abs(g - x); best = f; } return best == null ? Math.round(fAt(L, K, x)) : best; }
  function soundBar(row, u, c, L, label, tk, packed, isShy) {
    const K = timesOf(u), bar = el("div", { class: `bar sound${tk ? " tick" : " snd"}${sel.type === "use" && sel.ids[0] === u.id ? " sel" : ""}${isShy ? " shy" : ""}`, "data-use": u.id, style: tintStyle(c),
      title: tk ? label : "Drag it to where it is heard; drag an end to shorten it; hold Alt and drag for a copy" });
    const waved = !tk && !packed && !musicUse(u);   // a song's is on its own lane
    const put = (f, z, skip = +u.in || 0, grid = null) => { const x = xAt(L, K, f), w = Math.max(tk ? 3 : 10, xAt(L, K, z, true) - x); Object.assign(bar.style, { left: x + "px", width: w + "px" });
      if (waved) barWave(bar, u, c, L, K, f, z, skip, grid); return w; };
    const w = put(soundFrom(u, K), soundTo(u, K));
    bar.onclick = () => { if (Date.now() - barMoved > 400) select("use", u.id); };
    row.append(bar);
    if (tk) return;
    const name = el("span", { class: "sl", text: label }); bar.append(name);
    if (w >= 30) bar.append(el("div", { class: "h l" }), el("div", { class: "h r" }));   // a short one is all handle: zoom in for its ends
    if (!packed) { row.classList.add("run"); bar.classList.add("run"); }
    soundEnds(bar, u, L, K, put);
    soundMove(bar, u, L, K, put, name);
    if (!packed && howOf(u) === "copy" && !musicUse(u)) soundRest(row, bar, u, L, K);
  }
  // how far a recording would play with all the shots it needs, and what of that is past the film's end
  const wouldEnd = (u, K) => { const rec = recLen(u), n = u.run != null ? Math.min(+u.run, rec == null ? +u.run : rec) : rec; return n == null ? null : soundFrom(u, K) + n; };
  function soundRest(row, bar, u, L, K) {
    const end = filmEnd(K), to = wouldEnd(u, K); if (to == null || to - end < GRID[0]) return;
    const x = xAt(L, K, end, true), w = (to - end) / FPS * P.zoom;
    bar._rest = [el("div", { class: "sndrest", style: `left:${x}px;width:${w}px` }),
      el("button", { class: "songmore", style: `left:${x + 8}px`, text: "Add shots to cover it", title: `${secs(to - end)} of the recording is past the last shot`, onclick: (e) => { e.stopPropagation(); askTalkCover(u.id); } })];
    row.append(...bar._rest);
    const t = $("#tlin"); t.style.width = Math.max(parseFloat(t.style.width) || 0, x + w + 140) + "px";
  }
  // the bar's sound, on it from frame f of the film to z with its first skip frames left out. Drawn again at each step of
  // a drag: the sound keeps its place and size, and an end covers or uncovers it. grid: the x its columns are counted
  // from, the same all through the drag of an end, or the peaks flicker
  function barWave(bar, u, c, L, K, f, z, skip, grid) {
    const an = anNow(c), lp = looped(u) ? loopNow(c) : null, x0 = parseFloat(bar.style.left), w = parseFloat(bar.style.width); let cv = $("canvas", bar);
    if (!an || w > 12000 || (looped(u) && !lp)) { if (cv) cv.remove(); return; }
    if (!cv) bar.prepend(cv = el("canvas", { height: 30 }));
    const step = w > 3000 ? 3 : 1, gx = grid ?? x0, from = gx + Math.floor((x0 - gx) / step) * step, src = lp || an, len = src.peaks.length;
    cv.width = Math.max(1, Math.ceil((x0 + w - from) / step)); Object.assign(cv.style, { left: from - x0 + "px", width: cv.width * step + "px" });
    const top = src.top || (src.top = src.peaks.reduce((m, x) => Math.max(m, x), 0.01));   // against its own loudest: where it is, not how loud
    const g = cv.getContext("2d"), t0 = lp ? 0 : +c.t0 || 0, lead = (lp ? 0 : skip) - f, at = (F) => Math.floor((t0 + (lead + F) / FPS) * 100);
    g.fillStyle = "#0b0d1066";
    let F = fAt(L, K, from);
    for (let x = 0; x < cv.width; x++) {
      const F1 = fAt(L, K, from + (x + 1) * step), a = at(F), b = Math.max(a + 1, at(F1)); let pk = 0;
      for (let i = Math.max(0, a); i < b && (lp || i < len); i++) if (src.peaks[i % len] > pk) pk = src.peaks[i % len];
      if (lp) pk *= ambGain(u, F, K, f, z);
      const h = Math.max(1, pk / top * 14); g.fillRect(x, 22 - h / 2, 1, h); F = F1;   // under its name
    }
  }
  function soundEnds(bar, u, L, K, put) {
    for (const h of bar.querySelectorAll(".h")) h.onpointerdown = (e) => {
      if (e.button) return;
      e.stopPropagation(); h.setPointerCapture(e.pointerId);
      const left = h.classList.contains("l"), s0 = soundFrom(u, K), z0 = soundTo(u, K), head = looped(u) ? s0 : +u.in || 0, rec = recLen(u), end = filmEnd(K), grid = parseFloat(bar.style.left); let s = s0, z = z0;
      const roll = edgeScroll(e.clientX, (m) => h.onpointermove(m));
      h.onpointermove = (m) => {
        if (Math.abs(m.clientX - e.clientX) > 3) roll.at(m); else if (s === s0 && z === z0) return;
        const f = caught(L, K, tlX(m), u);
        if (left) s = Math.max(s0 - head, 0, Math.min(z0 - 2, f)); else z = Math.max(s0 + 2, Math.min(end, rec == null ? end : s0 + rec, f));
        put(s, z, left ? head + s - s0 : undefined, grid); say(left ? `Starts ${spotOf(K, s)}` : `Ends ${spotOf(K, z)} · ${secs(z - s)} long`);
      };
      h.onpointerup = h.onpointercancel = (m) => {
        roll.stop(); h.onpointermove = h.onpointerup = h.onpointercancel = null; barMoved = Date.now(); say("");
        if (m.type === "pointercancel" || (s === s0 && z === z0)) { put(s0, z0); return; }
        guarded(() => {
          if (left) { if (!looped(u)) u.in = head + s - s0; if (!u.in) delete u.in; if (u.run != null) u.run -= s - s0; startSound(u, s); }
          else if (z >= end || (rec != null && z - s0 >= rec)) delete u.run; else u.run = z - s0;
        });
      };
    };
  }
  function soundMove(bar, u, L, K, put, name) {
    bar.onpointerdown = (e) => {
      if (e.button || e.target.closest(".h")) return;
      e.preventDefault(); bar.setPointerCapture(e.pointerId);
      const copy = e.altKey, s0 = soundFrom(u, K), n = u.run != null ? Math.min(u.run, recLen(u) ?? u.run) : recLen(u) ?? soundTo(u, K) - s0, end = filmEnd(K), offX = tlX(e) - parseFloat(bar.style.left), was = name.textContent;
      let on = false, s = s0, ghost = null;
      const roll = edgeScroll(e.clientX, (m) => bar.onpointermove(m));
      bar.onpointermove = (m) => {
        if (!on && Math.abs(m.clientX - e.clientX) < 4) return;
        if (!on) { on = true; bar.classList.add("moving"); if (copy) { ghost = cloneBar(bar); ghost.classList.remove("sel", "moving"); bar.before(ghost); } }
        roll.at(m);
        s = Math.max(0, Math.min(end - 1, caught(L, K, tlX(m) - offX, copy ? null : u)));
        put(s, Math.min(end, s + n)); name.textContent = `${copy ? "a copy " : ""}${spotOf(K, s)}`; say(`${copy ? "A copy starts" : "Starts"} ${spotOf(K, s)}`);
      };
      bar.onpointerup = bar.onpointercancel = (m) => {
        roll.stop(); bar.onpointermove = bar.onpointerup = bar.onpointercancel = null;
        if (!on) return;
        barMoved = Date.now(); bar.classList.remove("moving"); if (ghost) ghost.remove(); name.textContent = was; say("");
        if (m.type === "pointercancel" || (s === s0 && !copy)) { put(s0, soundTo(u, K)); return; }
        const id = copy ? uid() : u.id;
        guarded(() => { let x = u; if (copy) P.uses.push(x = Object.assign(JSON.parse(JSON.stringify(u)), { id })); startSound(x, s); sel = { type: "use", ids: [id] }; });
      };
    };
  }
  // a sound dropped on the timeline starts where it is let go; put on a shot any other way, on the shot's first frame
  const soundCard = (id) => { const c = cardOf(id); return !!c && c.kind === "sound" && !isMod(c); };
  const dropAt = (e) => { const L = lastL; if (!L || !e || !e.dataTransfer) return null; return caught(L, timesOf({}), tlX(e), null, 12); };
  function addSound(cardId, ref, f) {
    return guarded(() => { const u = { id: uid(), card: cardId, a: ref, b: ref, ...freshUse(cardOf(cardId)), off: 0 }; if (f != null) startSound(u, f); P.uses.push(u); });
  }
  let dropMark = null;
  const dropOff = () => { if (dropMark) { dropMark.remove(); dropMark = null; say(""); } };
  function dropShow(e) {   // while a sound is dragged over the timeline: where it would start
    const snd = dragCard ? soundCard(dragCard) : [...(e.dataTransfer.items || [])].some((x) => x.kind === "file" && x.type.startsWith("audio/"));
    if (!snd || !lastL || !lastL.items.length) { dropOff(); return; }
    const K = timesOf({}), f = dropAt(e);
    if (!dropMark) { dropMark = el("div", { class: "dropmark" }); $("#tlin").append(dropMark); }
    dropMark.style.left = xAt(lastL, K, f) + "px"; say(`Starts ${spotOf(K, f)}`);
  }
  const USES = { sound: [["copy", "Direct copy", "direct copy"], ["under", "Overlay", "overlay"], ["amb", "Ambience", "ambience"], ["ref", "Reference", "reference"], ["own", "my own words", "own words"]],
                 video: [["swap", "put someone in it", "swap"], ["ref", "a reference for my prompts", "reference"], ["continue", "carry on from where it ends", "carry on"], ["guide", "follow its layout and camera", "guide"], ["own", "my own words", "own words"]] };
  function useNote(u) {
    const c = cardOf(u.card); if (heardUse(u)) return " · narrator";
    if (c.kind === "place") return framingOf(u) === "frame" && placePic(c) ? " · exact framing" : "";
    const x = isFile(c) && USES[c.kind].find(([k]) => k === u.use);
    return x ? " · " + x[2] + (howOf(u) === "under" ? ` ${dbOf(u)} dB` : u.use === "copy" && +u.db ? ` ${u.db > 0 ? "+" : ""}${u.db} dB` : "") : "";
  }
  function blockAtX(L, x) {   // the shot or flow under a point of the timeline (the nearest one): where a bar's end can land
    const items = L.items.filter((i) => i.kind === "shot" || i.sh.join.kind === "flow"); let best = items[0];
    for (const it of items) if (x >= it.x) best = it;
    return best;
  }
  function tlX(e) { const r = $("#tlin").getBoundingClientRect(); return e.clientX - r.left; }
  function arms(L) {   // each flow's overlaps: the last frames of the shot before and the first of the shot after, on those
    // shots in the flow's grey, with a tab above each that is dragged by its outer edge; and its carry-through, the
    // frames the shot before renders past its end for it (never seen): the faint end of that shot's line below the
    // shots, under the start of the flow, dragged by its handle
    if (basic()) return;   // holds and carry-through are shown in full only
    const keyf = KEYF(), track = $("#track");
    L.items.forEach((it, k) => {
      if (it.kind !== "join" || it.sh.join.kind !== "flow") return;
      const j = it.sh.join, A = L.items[k - 1], Z = L.items[k + 1] || L.items[0];   // the flow back into shot 1 overlaps shot 1
      const box = (x) => $(`.blk[data-ref="${x.ref}"]`), ea = box(A), ef = box(it), ez = box(Z);
      const scale = (x, b) => { const on = Math.max(1, onScreen(b)), W = x.w - 2; return { px: (f) => Math.round(f / on * W), per: W / on }; };
      const sa = scale(A, A.sh), sz = scale(Z, Z.sh), sf = scale(it, j);
      const part = (e, cls) => { const d = el("div", { class: "arm " + cls + (keyf ? " fade" : "") }); e.append(d); return d; };
      const parts = { held: part(ea, "held"), out: part(ez, "out") };
      const tab = (cls) => { const d = el("div", { class: "otab ts " + cls }); track.append(d); return d; };
      // basic: the overlap tabs and the carry-through's handle are left off; the overlaps' grey and the carry-through's line stay
      const tabs = keyf || basic() ? {} : { hin: j.ends !== "end" ? tab("in") : null, hout: j.ends !== "start" ? tab("out") : null };
      const tail = keyf || j.ends === "end" ? null : el("div", { class: "rl hid ts" }), nub = tail && !basic() ? el("div", { class: "ctl ts" }) : null;
      if (tail) track.append(tail); if (nub) track.append(nub);
      const put = (rr) => {   // rr: a carry-through being dragged, drawn without changing anything else
        const a = armIn(j), r = rr == null ? redraw(j) : rr, o = armOut(j), la = onScreen(A.sh);
        Object.assign(parts.held.style, { left: sa.px(la - a) + "px", width: sa.px(a) + "px" });
        Object.assign(parts.out.style, { left: "0px", width: sz.px(o) + "px" });
        if (tabs.hin) { Object.assign(tabs.hin.style, { left: A.x + sa.px(la - a) + "px", width: Math.max(10, sa.px(a)) + "px" }); tabs.hin.textContent = sa.px(a) > 20 ? a : "";
          tabs.hin.title = `Overlaps ${a} frames of shot ${it.i + 1}. Drag its left edge to overlap more or less`; }
        if (tabs.hout) { Object.assign(tabs.hout.style, { left: Z.x + "px", width: Math.max(10, sz.px(o)) + "px" }); tabs.hout.textContent = sz.px(o) > 20 ? o : "";
          tabs.hout.title = `Overlaps ${o} frames of shot ${Z.i + 1}. Drag its right edge to overlap more or less`; }
        if (tail) {
          const w = Math.min(it.w - 2, sf.px(r));
          Object.assign(tail.style, { left: it.x + "px", width: w + "px", display: r ? "" : "none" });
          if (nub) nub.style.left = it.x + w - 4 + "px", nub.title = r ? `Tail handle: shot ${it.i + 1} renders ${r} frames past its end for the bridge, never seen, so a movement doesn't slow down at the join. Drag to change it`
            : `Drag right to carry a movement through: shot ${it.i + 1} renders a tail handle past its end for the bridge, never seen, so the movement doesn't slow down at the join`;
        }
      };
      const lit = (on) => { for (const x of [parts.held, parts.out, tabs.hin, tabs.hout]) if (x) x.classList.toggle("lit", on); };
      ef.addEventListener("mouseenter", () => lit(true)); ef.addEventListener("mouseleave", () => lit(false));
      const words = { hin: (v) => `overlaps ${v} of shot ${it.i + 1}`, drop: (v) => v ? `tail handle ${v}` : "no tail handle", hout: (v) => `overlaps ${v} of shot ${Z.i + 1}` };
      const drag = (g, key, sc, toLeft) => {   // in H3's steps of 17 frames, only to amounts a run takes
        g.onpointerdown = (e) => {
          if (e.button) return;
          e.stopPropagation(); e.preventDefault(); g.setPointerCapture(e.pointerId); lit(true);
          const x0 = e.clientX, v0 = +j[key] || 0, lo = key === "drop" ? 0 : 5; let v = v0;
          g.onpointermove = (m) => {
            const steps = Math.round((toLeft ? x0 - m.clientX : m.clientX - x0) / Math.max(0.5, sc.per) / 17);
            let c = Math.max(lo, v0 + 17 * steps);
            while (c !== v0 && !fits(() => { j[key] = c; j.auto = null; })) c += c > v0 ? -17 : 17;
            v = c; if (key === "drop") put(c); else { j[key] = c; put(); j[key] = v0; } say(words[key](c));
          };
          g.onpointerup = () => { g.onpointermove = g.onpointerup = null; lit(false); say(""); if (v !== v0) edit(() => { j[key] = v; j.auto = null; }); else put(); };
        };
      };
      if (tabs.hin) drag(tabs.hin, "hin", sa, true);
      if (tabs.hout) drag(tabs.hout, "hout", sz, false);
      if (nub) drag(nub, "drop", sf, false);
      put();
    });
  }
  // below the shots, a line under each: what it renders. Solid under what is seen; faint for what is rendered and never
  // seen: a carry-through (drawn with its flow, above) and frames trimmed off a finished shot
  function renderLines(L) {   // where a dissolve overlaps two shots, the line forks in two: the shot going out above, the one coming in below
    const track = $("#track"), shots = L.items.filter((i) => i.kind === "shot");
    for (const it of shots) {
      const sh = it.sh, W = it.w - 2, px = (f) => Math.min(16, Math.round(f / Math.max(1, onScreen(sh)) * W));
      const line = (cls, x, w) => { if (w > 0) track.append(el("div", { class: "rl ts" + cls, style: `left:${x}px;width:${w}px` })); };
      const nx = shots.find((x) => x.i === it.i + 1), inW = disOf(sh) ? it.dW || 0 : 0, outW = nx && sh.join.kind === "cut" && disOf(nx.sh) ? nx.dW || 0 : 0;
      if (inW) line(" dn", it.x, inW);
      line("", it.x + inW, W - inW - outW);
      if (outW) line(" up", it.x + W - outW, outW);
      if (cutA(sh)) line(" hid", it.x - px(cutA(sh)) - 1, px(cutA(sh)));
      if (cutB(sh)) line(" hid", it.x + W + 1, px(cutB(sh)));
    }
  }

  // a rendered frame of a shot and where the film shows it (trim, reverse, speed, freeze); null: not shown
  function rawToShown(b, r) {
    if (isFlow(b) || !edited(b)) return r;
    const a = cutA(b), k = rawOn(b) - a - cutB(b); let e = r - a;
    if (e < 0 || e >= k) return null;
    if (b.rev) e = k - 1 - e;
    const j = Math.min(coreLen(b) - 1, Math.round(e / spd(b))), [f1, f2] = frz(b);
    return (j < f1 || j > coreLen(b) - 1 - f2) && j !== f1 && j !== coreLen(b) - 1 - f2 ? null : j;
  }
  function shownToRaw(b, j) {
    if (isFlow(b) || !edited(b)) return j;
    const a = cutA(b), k = rawOn(b) - a - cutB(b), [f1, f2] = frz(b), e0 = Math.max(f1, Math.min(coreLen(b) - 1 - f2, Math.round(j)));
    let e = Math.min(k - 1, Math.floor(e0 * spd(b) + 1e-6)); if (b.rev) e = k - 1 - e;
    return a + e;
  }
  function pinMark(p, it, el_) {   // a picture on a frame, drawn where it lands on its block and dragged along it
    const b = it.kind === "shot" ? it.sh : it.sh.join, span = Math.max(1, it.w - 36), n = onScreen(b);
    const at = (f) => { const j = rawToShown(b, f); return 1 + Math.round((j == null ? (f < cutA(b) ? 0 : n - 1) : j) / Math.max(1, n - 1) * span); };
    const m = el("div", { class: "pin" + (rawToShown(b, pinFrame(p, b)) == null ? " off" : ""), style: `left:${at(pinFrame(p, b))}px`, title: p.from ? "The place's exact framing" : `${isFlow(b) ? "" : "On the "}${pinLabel(pinFrame(p, b), b)}. Drag along the ${isFlow(b) ? "bridge" : "shot"} to move it` }, el("img", { src: picURL(p.file, 240), draggable: "false" }));
    m.onpointerdown = (e) => {
      if (e.button) return;
      if (p.from) { e.stopPropagation(); select(it.kind, it.ref); return; }   // a place's framing: it opens the shot
      e.stopPropagation(); m.setPointerCapture(e.pointerId);
      const x0 = e.clientX, f0 = pinFrame(p, b), t = $(".t", el_), was = t.textContent; let f = f0, moved = false;
      m.onpointermove = (v) => {
        if (!moved && Math.abs(v.clientX - x0) < 3) return;
        moved = true; m.classList.add("drag");
        const j0 = rawToShown(b, f0) ?? 0, g = freeFrame(b, Math.max(pinBottom(b), Math.min(pinTop(b), shownToRaw(b, j0 + (v.clientX - x0) / span * (n - 1)))), p);
        if (g != null) f = g;
        m.style.left = at(f) + "px"; t.textContent = pinLabel(f, b);
      };
      m.onpointerup = () => {
        m.onpointermove = m.onpointerup = null; m.classList.remove("drag"); t.textContent = was;
        if (!moved) { select(it.kind, it.ref); return; }
        if (f !== f0) edit(() => { p.where = pinWhere(f, b); });
      };
    };
    return m;
  }
  function pinDrop(it, el_) {   // a picture file from the computer, dropped on a block: on the frame it was dropped at
    return async (e, file) => {
      const b = it.kind === "shot" ? it.sh : it.sh.join, span = Math.max(1, it.w - 36);
      const f = Math.max(pinBottom(b), shownToRaw(b, Math.round(Math.max(0, Math.min(1, (e.clientX - el_.getBoundingClientRect().left - 13) / span)) * (onScreen(b) - 1))));
      try { addPin(b, await upload(file), f); } catch (x) { say("Couldn't add " + file.name + ": " + x.message, true); }
    };
  }
  function pinsRow(b) {   // a block's panel: its pictures on frames
    const out = el("div", {}), flow = isFlow(b);
    for (const p of b.pins || []) {
      if (p.from) { const u = P.uses.find((x) => x.id === p.from), c = u && cardOf(u.card);
        out.append(el("div", { class: "row sm pinrow" }, el("img", { class: "pthumb", src: picURL(p.file, 240) }), el("span", { class: "grow", text: `${c ? cardName(c) : "the place"}, its exact framing` }),
          el("button", { text: "Stage shots in it", title: "Use the place as somewhere to stage shots in, on this shot", onclick: () => { if (c) setFramingHere(c, refOf(b), "stage"); } })));
        continue; }
      const f = pinFrame(p, b), kind = flow ? "frame" : f === 0 ? "first" : f === pinTop(b) ? "last" : "frame";
      const where = flow ? null : el("select", {}, ...[["first", "first frame"], ["last", "last frame"], ["frame", "frame"]].map(([v, t]) => el("option", { value: v, text: t })));
      if (where) { where.value = kind; where.onchange = () => { const g = where.value === "frame" ? freeFrame(b, Math.round(pinCount(b) / 2), p) : 0; if (g != null) edit(() => { p.where = where.value === "frame" ? pinWhere(g, b) : where.value; }); }; }
      const num = el("input", { type: "number", min: flow ? 0 : Math.max(1, pinBottom(b)), max: flow ? pinTop(b) : pinTop(b) - 1, value: f });
      num.onchange = () => { const g = freeFrame(b, Math.max(pinBottom(b), Math.min(pinTop(b), Math.round(+num.value || 0))), p); if (g != null) edit(() => { p.where = pinWhere(g, b); }); else drawInspector(); };
      out.append(el("div", { class: "row sm pinrow" }, el("img", { class: "pthumb", src: picURL(p.file, 240), title: "Crop, turn or size it", onclick: () => editPicture(p.file, (r) => edit(() => { p.file = r; })) }), flow ? el("span", { text: "frame" }) : where, kind === "frame" ? num : null,
        kind === "frame" ? el("span", { class: "dim", text: flow ? `${secs(f)} into the bridge` : secs(f) }) : null, el("span", { class: "grow" }),
        ibtn("✕", "Remove", () => edit(() => { b.pins = b.pins.filter((x) => x !== p); }))));
    }
    const at = () => (flow ? Math.floor(pinCount(b) / 2) : (b.pins || []).some((p) => pinFrame(p, b) === pinBottom(b)) ? pinTop(b) : pinBottom(b));
    const add = dropBox(el("div", { class: "pinadd" }, addBtn("+ Picture", () => openFiles(pinFiles(b, at())), () => fromComfy("picture", false, (got) => addPin(b, got[0], at())))),
      { accept: "image/*", not: "That box takes a picture.", take: (fs) => pinFiles(b, at()).take(fs) });
    return [out, add];
  }
  const pinFiles = (b, f) => ({ accept: "image/*", not: "That box takes a picture.", take: async ([file]) => {
    try { addPin(b, await upload(file), f); } catch (x) { say("Couldn't add " + file.name + ": " + x.message, true); }
  } });
  // A drag held at either end of the visible timeline, or past it, scrolls it, faster the further out. at(event) on each
  // move; again(event) redoes the drag where the timeline now is; stop() when the drag is over
  function edgeScroll(x0, again) {
    const sc = $("#tlscroll"); let m = null, raf = 0, t = 0;
    const tick = (now) => {
      const lo = $("#tlhead").getBoundingClientRect().right + 24, hi = sc.getBoundingClientRect().left + sc.clientWidth - 24, x = m.clientX;
      const d = x > hi && x > x0 ? x - hi : x < lo && x < x0 ? x - lo : 0;   // only the way it has been taken
      if (!d) { raf = 0; return; }
      const was = sc.scrollLeft; sc.scrollLeft = was + Math.sign(d) * Math.min(2400, 200 + 10 * Math.abs(d)) * Math.min(0.05, (now - t) / 1000); t = now;
      if (sc.scrollLeft !== was) again(m);
      raf = requestAnimationFrame(tick);
    };
    return { at: (e) => { m = e; if (!raf) { t = performance.now(); raf = requestAnimationFrame(tick); } }, stop: () => { cancelAnimationFrame(raf); raf = 0; } };
  }
  // A shot's or a bridge's right edge, dragged for its length in H3's steps. The timeline is drawn again at each step as
  // it will be, so everything after the edge moves with it; the film itself changes when the edge is let go. The drag is
  // held by the timeline, as the edge is drawn anew with the rest
  function lengthDrag(h, it) {
    h.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault();
      const b = it.kind === "shot" ? it.sh : it.sh.join, line = $("#tlin"), x0 = e.clientX, least = (it.kind === "shot" ? 46 : 34) * small();
      const f0 = rawOn(b), sp = spd(b), [z1, z2] = isFlow(b) ? [0, 0] : frz(b); let f = f0;   // what it renders
      const shown = (c) => (sp !== 1 ? Math.max(1, Math.round(c / sp)) : c) + z1 + z2;   // and what the film shows of that, untrimmed
      const marks = () => { for (let k = -4; k <= 4; k++) if (f0 + 17 * k > 0) $("#gridmarks").append(el("i", { style: `left:${it.x + Math.max(least, shown(f0 + 17 * k) / FPS * P.zoom)}px` })); };
      const set = (c) => { b.len = c; b.trim = null; };   // a new length is a new shot: untrimmed
      line.setPointerCapture(e.pointerId); line.classList.add("sizing"); marks();
      const sc = $("#tlscroll");   // nothing less to scroll while held, or a scrolled timeline slides under the pointer
      line.style.minWidth = sc.scrollWidth - sc.scrollLeft - line.getBoundingClientRect().left + sc.getBoundingClientRect().left + "px";
      const s0 = sc.scrollLeft, roll = edgeScroll(x0, (m) => {   // and as wide as it is scrolled, or it slides back under the pointer
        line.style.minWidth = Math.max(parseFloat(line.style.minWidth) || 0, sc.scrollLeft + sc.clientWidth - line.offsetLeft - 12) + "px"; line.onpointermove(m); });
      line.onpointermove = (m) => {
        roll.at(m);
        let c = f0 + 17 * Math.round((m.clientX - x0 + sc.scrollLeft - s0) / P.zoom * FPS * sp / 17);
        while (c !== f0 && !fits(() => set(c))) c += c > f0 ? -17 : 17;
        if (c === f) return;
        f = c;
        const len = b.len, trim = b.trim; if (f !== f0) set(f);
        drawTimeline();
        const ph = $("#playhead"); if (ph && ph.style.display !== "none") playhead(player.frameNow());   // the marker, on its frame
        b.len = len; b.trim = trim; derive();
        marks(); say(`${isFlow(b) ? "bridge" : "shot " + (it.i + 1)} · ${secs(shown(f))}`);
      };
      line.onpointerup = line.onpointercancel = (u) => {
        roll.stop(); line.onpointermove = line.onpointerup = line.onpointercancel = null; line.classList.remove("sizing"); line.style.minWidth = ""; say("");
        if (f !== f0 && u.type === "pointerup") edit(() => set(f)); else if (isFlow(b) && u.type === "pointerup") select("join", it.ref, u.shiftKey); else drawTimeline();
      };
    };
  }
  function shotPointer(b, it) {
    b.onpointerdown = (e) => {
      if (e.button || e.target.classList.contains("edge")) return;
      const x0 = e.clientX;
      let moved = false, target = null;
      b.setPointerCapture(e.pointerId);
      const L = layout(), gaps = L.items.filter((i) => i.kind === "shot").map((i) => i.x).concat([L.width]);
      const going = sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids : [it.ref];
      const holes = L.items.filter((i) => i.kind === "shot" && isBlank(i.sh) && !going.includes(i.ref));
      let fill = null;
      const roll = edgeScroll(x0, (m) => b.onpointermove(m));
      b.onpointermove = (m) => {
        if (!moved && Math.abs(m.clientX - x0) < 6) return;
        moved = true; b.classList.add("moving"); roll.at(m);
        const x = tlX(m), h = holes.find((i) => x > i.x + i.w * 0.2 && x < i.x + i.w * 0.8), mark = $("#dropmark");
        if (fill !== (h || null)) { if (fill) $(`#track .blk[data-ref="${fill.ref}"]`).classList.remove("over"); fill = h || null; if (fill) $(`#track .blk[data-ref="${fill.ref}"]`).classList.add("over"); }
        if (fill) { mark.style.display = "none"; return; }   // dropped on a blank shot's middle: in its place
        target = 0; gaps.forEach((g, k) => { if (Math.abs(g - x) < Math.abs(gaps[target] - x)) target = k; });
        mark.style.display = "block"; mark.style.left = gaps[target] - 2 + "px";
      };
      b.onpointerup = (u) => {
        roll.stop(); b.onpointermove = b.onpointerup = null; b.classList.remove("moving"); $("#dropmark").style.display = "none";
        if (!moved) { pickShot(it.ref, u); return; }
        const ids = sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids.map((r) => r.slice(2)) : [it.sh.id];
        const into = fill && fill.sh; if (fill) $(`#track .blk[data-ref="${fill.ref}"]`).classList.remove("over");
        if (e.altKey || u.altKey) { const c = clipOfShots(ids); if (c) pasteClip(c, target, into); return; }   // Alt: a copy there
        moveShots(ids, target, into);
      };
    };
  }
  // what is set on a block in place of the film's, each with a way to put it back: shown on its block and at the top of
  // its More, whatever is folded or hidden (anything set always shows)
  function setHere(ref) {
    const b = blockOf(ref), out = []; if (!b) return out;
    const own = b.own || {}, put = (label, fn) => out.push({ label, fn });
    for (const [k, lab] of OWN_SET) if (said(own[k])) put(`${lab} ${own[k]}`, () => { delete b.own[k]; });
    for (const [f, v] of Object.entries(own.loras || {})) if (said(v)) put(`LoRA ${loraShort(f)} ${v}`, () => { delete b.own.loras[f]; });
    for (const [f, v] of Object.entries(own.lfile || {})) if (v) put(`LoRA ${loraShort(f)} as ${loraShort(v)}`, () => { delete b.own.lfile[f]; });
    for (const [f, m] of Object.entries(own.lside || {})) for (const [k, v] of Object.entries(m || {})) if (said(v))
      put(`LoRA ${loraShort(f)} ${k} ${v}`, () => { delete b.own.lside[f][k]; if (!Object.keys(b.own.lside[f]).length) delete b.own.lside[f]; });
    for (const [pid, v] of Object.entries(b.parts || {})) { put(`${partName(pid)}: ${v ? "changed" : "left out"} here`, () => { delete b.parts[pid]; }); out[out.length - 1].words = true; }
    if (b.prompt != null) { put("its own prompt, sent as written", () => { b.prompt = null; }); out[out.length - 1].words = true; }
    if (b.kind === "flow" && !KEYF() && !basic()) {   // holds and carry-through: full only
      const h = holdPatch(P.flowHold || 0), n = P.shots.findIndex((x) => x.join === b) + 1, next = n === P.shots.length ? 1 : n + 1;
      if ((b.ends || "both") !== "both") put(b.ends === "start" ? "overlaps only the shot before" : "overlaps only the shot after", () => { b.ends = "both"; });
      const hin = b.hin ?? 5, hout = b.hout ?? 5, drop = +b.drop || 0;
      if (!holdIs(b, P.flowHold || 0))
        put([hin !== h.hin ? `overlaps ${hin} of shot ${n}` : "", hout !== h.hout ? `overlaps ${hout} of shot ${next}` : "", drop !== h.drop ? `tail handle ${drop}` : ""].filter(Boolean).join(", "), () => { Object.assign(b, h); });
    }
    return out;
  }
  const setsTitle = (ref) => { const l = setHere(ref); return l.length ? "Set here in place of the film's: " + l.map((x) => x.label).join(", ") : ""; };
  function putBack(fn) { if (!fits(fn)) { say("There isn't room to put that back: the shots on either side are too short for it.", true); return; } edit(fn); }
  function marksOf(ref) {   // what a block's label says of it besides its length
    const b = blockOf(ref), m = [], sh = setHere(ref);
    if (sh.some((x) => !x.words) && !isFlow(b)) m.push("own settings");
    if (b.prompt != null) m.push("own prompt"); else if (sh.some((x) => x.words)) m.push("words changed");
    if (spd(b) !== 1) m.push(`${spd(b)}x`);
    if (!isFlow(b) && b.rev) m.push("reversed");
    if (b.hush) m.push("no H3 sound");
    if (b.mute) m.push("muted"); else if (+b.vol) m.push(`${+b.vol > 0 ? "+" : ""}${+b.vol} dB`);
    const f = finState(ref); if (f) m.push(f === "fin" ? "upscaled" : "needs upscaling");
    return m.length ? " · " + m.join(" · ") : "";
  }
  // A drag of `per` px a frame on a block's own grip, as a number of frames that a run would take: stepped back toward
  // where it started until it fits. put(v) sets it on the block, back(v0) puts it back
  function dragFrames(g, o) {
    g.onpointerdown = (e) => {
      if (e.button) return;
      e.stopPropagation(); e.preventDefault(); g.setPointerCapture(e.pointerId);
      const x0 = e.clientX, v0 = o.get(), shift = e.shiftKey, way = o.way ? o.way(x0) : 1; let v = v0, moved = false;   // way: which way is more; 0, either
      g.onpointermove = (m) => {
        if (!moved && Math.abs(m.clientX - x0) < 3) return;
        moved = true;
        const per = (o.k || 1) / (P.zoom / FPS);   // frames a pixel; o.fine: never more than one, however far out
        let c = Math.max(0, Math.min(o.max == null ? 1e9 : o.max, v0 + Math.round((way ? way * (m.clientX - x0) : Math.abs(m.clientX - x0)) * (o.fine ? Math.min(1, per) : per))));
        while (c !== v0 && !fits(() => o.set(c))) c += c > v0 ? -1 : 1;
        v = c; o.show(c);
      };
      g.onpointerup = () => { g.onpointermove = g.onpointerup = null; if (moved && v !== v0) edit(() => o.set(v)); else { drawTimeline(); if (!moved && o.click) o.click(shift); } };
    };
  }
  function shotEdits(box, it) {   // on a shot's block: its fades (top corners) and freezes (bottom corners), each dragged
    const sh = it.sh, k = it.i, W = () => it.w - 2, t = $(".t", box), was = t.textContent, nx = P.shots[k + 1];
    const px = (f) => Math.round(f / Math.max(1, onScreen(sh)) * W());
    const [fi, fo] = fadeOf(sh), [z1, z2] = frz(sh);
    const shade = (cls, left, width) => { const d = el("div", { class: "edit " + cls }); Object.assign(d.style, { left: left + "px", width: width + "px" }); box.append(d); return d; };
    if (fi) shade("fin", 0, px(fi)); if (fo) shade("fout", W() - px(fo), px(fo));
    const canIn = !flowBefore(sh) && !disOf(sh), canOut = !flowAfter(sh) && !(nx && sh.join.kind === "cut" && disOf(nx)), both = !flowBefore(sh) && !flowAfter(sh);
    const grip = (cls, title, left, o) => {   // a fade's above the shot, in the strip over the shots; a freeze's on its bottom corner
      const top = cls === "fi" || cls === "fo", g = el("div", { class: "egrip " + cls + (top ? " ts" : ""), title });
      g.style.left = (top ? it.x : 0) + left + "px"; (top ? $("#track") : box).append(g);
      dragFrames(g, Object.assign({ show: (v) => { t.textContent = o.say(v); } }, o)); return g; };
    const setFade = (a, b) => { sh.fade = a || b ? [a, b] : null; };
    if (canIn) grip("fi", "Drag right to fade in from black", Math.max(0, px(fi) - 6), { get: () => fadeOf(sh)[0], set: (v) => setFade(v, fadeOf(sh)[1]), say: (v) => v ? `fades in over ${v} frames · ${secs(v)}` : "no fade in" });
    if (canOut) grip("fo", "Drag left to fade out to black", Math.max(0, W() - px(fo) - 6), { k: -1, get: () => fadeOf(sh)[1], set: (v) => setFade(fadeOf(sh)[0], v), say: (v) => v ? `fades out over ${v} frames · ${secs(v)}` : "no fade out" });
    if (both) {   // a held frame dragged into the shot from either end: the frame there held to that end, its length the same
      const setFrz = (a, b) => { sh.frz = a || b ? [a, b] : null; };
      const s1 = shade("frz", 0, px(z1)), s2 = shade("frz", W() - px(z2), px(z2)), top = () => coreLen(sh) - 1;
      const g1 = grip("z1", "Drag right to open on a held frame up to there", Math.max(0, px(z1) - 5), { max: top() - z2, get: () => frz(sh)[0], set: (v) => setFrz(v, frz(sh)[1]),
        say: (v) => { s1.style.width = px(v) + "px"; g1.style.left = Math.max(0, px(v) - 5) + "px"; return v ? `holds a frame over its first ${v} frames · ${secs(v)}` : "no held frame"; } });
      const g2 = grip("z2", "Drag left to hold a frame from there to the end", Math.min(W() - 10, Math.max(0, W() - px(z2) - 5)), { k: -1, max: top() - z1, get: () => frz(sh)[1], set: (v) => setFrz(frz(sh)[0], v),
        say: (v) => { Object.assign(s2.style, { left: W() - px(v) + "px", width: px(v) + "px" }); g2.style.left = Math.min(W() - 10, Math.max(0, W() - px(v) - 5)) + "px"; return v ? `holds a frame over its last ${v} frames · ${secs(v)}` : "no held frame"; } });
    }
    void was;
  }
  function cutPointer(chip, it) {   // a cut: dragged sideways, a dissolve into the shot after, up to what both have to spare
    const B = P.shots[it.i + 1], d0 = disOf(B), dW = d0 / FPS * P.zoom, wide = (v) => Math.max(16, v / FPS * P.zoom);
    if (d0) { chip.classList.add("dis"); Object.assign(chip.style, { left: it.x - dW + "px", width: wide(d0) + "px" }); chip.title = `A dissolve over ${d0} frames (${secs(d0)}). Click to change it; drag either end sideways for longer or shorter`;
      // it lies over the end of the shot before: that shot's edge, dragged for its length, is just past the dissolve
      const edge = $(`#track .blk[data-ref="${sref(it.sh)}"] .edge`); $("#track").append(edge); edge.style.left = it.x - dW + wide(d0) + "px"; }
    else chip.title = "A cut. Click to change it; drag sideways for a dissolve";
    const cx = d0 ? it.x - dW / 2 : it.x + 9;   // the band stays centred on the cut
    // away from its middle is longer, whichever side is dragged; a plain cut opens either way
    const way = (x) => { const r = chip.getBoundingClientRect(); return !d0 ? 0 : x < (r.left + r.right) / 2 ? -1 : 1; };
    dragFrames(chip, { k: 2, fine: true, way, get: () => disOf(B), set: (v) => { B.dis = v || null; }, click: (sh) => select("join", it.ref, sh),
      show: (v) => { const w = wide(v); Object.assign(chip.style, { left: cx - w / 2 + "px", width: w + "px" }); chip.classList.toggle("dis", !!v); say(v ? `dissolve over ${v} frames · ${secs(v)}` : "a cut"); } });
  }
  function barPointer(bar, u, L) {
    for (const h of bar.querySelectorAll(".h")) h.onpointerdown = (e) => {
      e.stopPropagation(); h.setPointerCapture(e.pointerId);
      const left = h.classList.contains("l"), was = JSON.stringify(P.uses), in0 = vin(u), a0 = L.items.find((i) => i.ref === u.a); let did = false;
      const roll = edgeScroll(e.clientX, (m) => h.onpointermove(m));
      h.onpointermove = (m) => {
        if (Math.abs(m.clientX - e.clientX) > 3) roll.at(m);
        const s = blockAtX(L, tlX(m)); if (!s) return;
        const a = L.items.find((i) => i.ref === (left ? s.ref : u.a)), z = L.items.find((i) => i.ref === (left ? u.b : s.ref));
        if (!a || !z || a.x > z.x) return;
        if (left && s.ref[0] !== "s" && (cardOf(u.card) || {}).kind === "video" && howOf(u) !== "whole") return;   // a video runs from a shot's first frame
        const k = left ? "a" : "b", old = u[k], over = overruns(u);
        u[k] = s.ref;
        if (overruns(u) && !over) { u[k] = old; return; }   // a sound's bar stops at the end of its recording
        did = true; bar.style.left = a.x + "px"; bar.style.width = z.x + z.w - a.x - 2 + "px";
        if (left && filmed(u)) {   // its video stays where it is, unless that leaves shots with none of it that could have some
          const d = a.rat - a0.rat, n = clipFrames(cardOf(u.card)), k_ = Math.max(0, d > 0 && n ? Math.min(in0 + d, Math.max(0, n - (z.rat + blockLen(z.ref) - a.rat))) : in0 + d);
          if (k_) u.in = k_; else delete u.in;
        }
        if (bar._film) bar._film(a, z, vin(u));
      };
      h.onpointerup = () => {
        roll.stop(); h.onpointermove = h.onpointerup = null;
        if (!did || JSON.stringify(P.uses) === was) return;
        const now = JSON.stringify(P.uses); P.uses = JSON.parse(was); guarded(() => { P.uses = JSON.parse(now); });
      };
    };
  }
  let barMoved = 0;
  // a bar dragged by its middle is lifted: it floats under the pointer, and over a shot or flow it goes on that block
  // as a card dropped there would, over the lanes it keeps its length (as many shots and flows, starting on either; a
  // video's on a shot) from where its left edge is, only where a run would take it; a faint copy shows where.
  // Where that would lie over another bar of its row, a line opens under the row, and closes again when not needed.
  // With Alt held as the drag starts, the bar stays where it is and a copy lands
  function barMove(bar, u, L) {
    bar.onpointerdown = (e) => {
      if (e.button || e.target.closest(".h")) return;
      const copy = e.altKey, x0 = e.clientX, y0 = e.clientY, row = bar.parentNode, unit = row.dataset.unit, lane = row.parentNode;
      const tb = L.items.filter((i) => i.kind === "shot" || i.sh.join.kind === "flow"), ix = (r) => tb.findIndex((i) => i.ref === r);
      const ia = ix(u.a), ib = ix(u.b); if (ia < 0 || ib < ia) return;
      e.preventDefault();
      const span = ib - ia, oa = u.a, ob = u.b, isVid = (cardOf(u.card) || {}).kind === "video", vid = isVid && howOf(u) !== "whole";
      const before = faults(), tried = new Map(), pos = new Map(L.items.map((i) => [i.ref, i]));
      const fitsAt = (pl) => {   // would a run take it there
        const k = pl.a + "|" + pl.b; if (tried.has(k)) return tried.get(k);
        let ok;
        if (copy) { P.uses.push(Object.assign({}, u, { id: "zz-try", a: pl.a, b: pl.b })); ok = ![...faults()].some((f) => !before.has(f)); P.uses.pop(); }
        else { u.a = pl.a; u.b = pl.b; ok = ![...faults()].some((f) => !before.has(f)); u.a = oa; u.b = ob; }
        tried.set(k, ok); return ok;
      };
      const from = (s) => (s + span < tb.length && !(vid && tb[s].kind !== "shot") ? { a: tb[s].ref, b: tb[s + span].ref } : null);
      const nearest = (x) => tb.map((t, s) => [Math.abs(t.x - x), s]).sort((p, q) => p[0] - q[0]).map(([, s]) => from(s)).find((pl) => pl && fitsAt(pl)) || null;
      const onBlock = (t) => {   // as a card dropped on it: a shot and the flow after it (a video: the shot alone); a flow alone
        if (t.kind === "shot") { const fl = !isVid && hasJoin(t.i) && P.shots[t.i].join.kind === "flow"; return { a: t.ref, b: fl ? jref(P.shots[t.i]) : t.ref }; }
        return isVid ? null : { a: t.ref, b: t.ref };
      };
      const lines = () => [...lane.children].filter((r) => r.dataset.unit === unit && r.classList.contains("rowl"));
      const isBar = (b) => b.classList.contains("bar") && !b.classList.contains("tick") && (copy || b !== bar);   // lifted, the bar itself is out of the way
      const closeSpares = () => { for (const s of lines()) if (s.classList.contains("spare") && ![...s.children].some((b) => b.classList.contains("bar"))) { if (s._head) s._head.remove(); s.remove(); } };
      const put = (elm, pl) => {   // at its place, on the first line of its row where nothing else lies
        const a = pos.get(pl.a), z = pos.get(pl.b), l = a.x, r = z.x + z.w - 2;
        Object.assign(elm.style, { left: l + "px", width: r - l + "px" });
        const free = (ln) => ![...ln.children].some((b) => b !== elm && isBar(b) && parseFloat(b.style.left) < r && parseFloat(b.style.left) + parseFloat(b.style.width) > l);
        let ln = lines().find(free) || null;
        if (!ln) {
          const ls = lines(), last = ls[ls.length - 1];
          const tall = elm.classList.contains("vrun") ? " run vrun" : ""; ln = el("div", { class: "rowl spare" + tall, "data-unit": unit }); const h = el("div", { class: "rowl spare" + tall });
          last.after(ln); if (last._head) last._head.after(h); ln._head = h;
        }
        if (elm.parentNode !== ln) ln.append(elm);
        closeSpares();
      };
      let on = false, to = null, ghost = null, float = null, lit = null, offX = 0, offY = 0;
      const light = (b) => { if (lit && lit !== b) lit.classList.remove("over"); lit = b; if (b) b.classList.add("over"); };
      const name = (r) => (r[0] === "s" ? `shot ${pos.get(r).i + 1}` : `the bridge after shot ${pos.get(r).i + 1}`);
      bar.setPointerCapture(e.pointerId);
      const sc = $("#tlscroll"), roll = edgeScroll(x0, (m) => bar.onpointermove(m));
      bar.onpointermove = (m) => {
        if (!on && Math.abs(m.clientX - x0) < 4 && Math.abs(m.clientY - y0) < 4) return;
        if (!on) {
          on = true;
          const r = bar.getBoundingClientRect(); offX = e.clientX - r.left; offY = e.clientY - r.top;
          float = cloneBar(bar); float.classList.remove("sel"); float.classList.add("floating"); Object.assign(float.style, { width: r.width + "px", height: r.height + "px" }); document.body.append(float);
          ghost = cloneBar(bar); ghost.classList.remove("sel"); ghost.classList.add("ghost");
          if (!copy) bar.style.visibility = "hidden";
        }
        Object.assign(float.style, { left: m.clientX - offX + "px", top: m.clientY - offY + "px" });
        roll.at(m);
        const lo = sc.scrollLeft > 0 ? $("#tlhead").getBoundingClientRect().right + 1 : 0, hi = sc.getBoundingClientRect().left + sc.clientWidth - 13;   // held past an end: what shows at that end
        const hit = document.elementFromPoint(Math.max(lo, Math.min(hi, m.clientX)), m.clientY), blk = hit && hit.closest("#track .blk[data-ref]");
        to = null; light(null);
        if (blk) { const t = tb.find((i) => i.ref === blk.dataset.ref), pl = t && onBlock(t); if (pl && fitsAt(pl)) { to = pl; light(blk); } }
        else if (hit && hit.closest("#tlscroll") && !hit.closest("#tlhead")) { const x = tlX(m); if (x >= 0 && x <= L.width + 4) to = nearest(x - offX); }   // its start where the floating bar's left edge is
        if (to) put(ghost, to); else { ghost.remove(); closeSpares(); }
        say(to ? `${copy ? "A copy on" : "Moves to"} ${to.a === to.b ? name(to.a) : name(to.a) + " to " + name(to.b)}` : "Drop it on a shot, a bridge or the lanes below them");
      };
      bar.onpointerup = bar.onpointercancel = (m) => {
        roll.stop(); bar.onpointermove = bar.onpointerup = bar.onpointercancel = null;
        if (!on) return;
        barMoved = Date.now(); light(null);
        if (float) float.remove(); if (ghost) ghost.remove();
        const keep = to && m.type !== "pointercancel" && (copy || to.a !== oa || to.b !== ob);
        if (!keep) { say(""); drawTimeline(); return; }
        const id = copy ? uid() : u.id;
        guarded(() => {
          if (copy) P.uses.push(Object.assign(JSON.parse(JSON.stringify(u)), { id, a: to.a, b: to.b }));
          else Object.assign(P.uses.find((x) => x.id === u.id), { a: to.a, b: to.b });
          sel = { type: "use", ids: [id] };
        });
      };
    };
  }
  // a new shot at the end. "+ shot": the cards and length of the selected shot, else of the last; "+ empty" (bare):
  // no cards. Either way a sound or video runs on only from the last shot, and a music video's song always does
  const joinsAs = () => (tutorial && tutorial.on() ? "flow" : pref["sb.join"]);   // Settings: how new shots join
  function addShot(bare) {
    edit(() => {
      const last = P.shots[P.shots.length - 1], sh = newShot();
      if (tutorial && tutorial.on()) tutorial.nextShot(sh);
      const picked = sel.type === "shot" ? P.shots.filter((s) => sel.ids.includes(sref(s))) : [], src = bare ? null : picked[picked.length - 1] || last;
      if (src) sh.len = rawOn(src);
      if (src && isKeyId(src.keystone)) sh.keystone = src.keystone;
      const pos = posMap(), covers = (u, s) => !!s && pos.get(u.a) <= pos.get(sref(s)) && pos.get(sref(s)) <= pos.get(u.b);
      const song = songUse(), file = (u) => isFile(cardOf(u.card) || {}), loopEnd = last && P.loop ? jref(last) : null;
      const on = P.uses.filter((u) => (P.mv && u === song) || (covers(u, last) && (file(u) || covers(u, src))));   // bars that run on over it
      const over = P.uses.filter((u) => !file(u) && covers(u, src) && !covers(u, last) && !on.some((x) => x.card === u.card));   // and ones it gets of its own
      const cut = !!last && joinsAs() === "cut";   // Settings: how a new shot joins the one before
      const room = !last || cut || fits(() => { P.shots.push(sh); });   // the shot before now renders what a flow holds of it
      P.shots.push(sh);
      if (cut || !room) last.join.kind = "cut";
      for (const u of on) u.b = u.b === loopEnd ? jref(sh) : sref(sh);
      for (const u of over) P.uses.push(Object.assign(JSON.parse(JSON.stringify(u)), { id: uid(), a: sref(sh), b: sref(sh) }));
      if (!src) for (const [c, name] of filmNames()) filmOn(c, name, [...(last ? [jref(last)] : []), sref(sh)]);   // the first shot, or one with no cards: those the film's sentence names
      sel = { type: "shot", ids: [sref(sh)] };
    });
    toMarker();
    showNewShot();
    const t = $("#insp textarea"); if (t) t.focus();
  }
  // the timeline along to the shot just added, and to "+ shot" after it, where they are past its right-hand edge
  function showNewShot() {
    const sc = $("#tlscroll"), b = $(`.blk[data-ref="${sel.ids[0]}"]`), end = $("#addloop") || $("#addbare"); if (!b || !end) return;
    const over = end.getBoundingClientRect().right + 8 - (sc.getBoundingClientRect().left + sc.clientWidth);
    const room = b.getBoundingClientRect().left - $("#tlhead").getBoundingClientRect().right - 8;   // never past its own start
    if (over > 0) sc.scrollLeft += Math.max(0, Math.min(over, room));
  }
  function select(type, id, add) {
    if (!(type === "card" && rowSel.has(id))) rowSel = new Set();
    shutLuts();
    if (add && sel.type === type) sel.ids = sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id];
    else sel = { type, ids: [id].flat() };
    if (!sel.ids.length) sel.type = null;
    draw();
    if (!add) toMarker();
  }
  // the marker onto what was selected: a block's first frame; a cut's next shot; a card or bar's first block, when
  // the marker isn't on a block it is on already
  function toMarker() {
    if (sel.ids.length !== 1 || !P.shots.length) return;
    const at = screenAt(), id = sel.ids[0];
    if (sel.type === "shot" || (sel.type === "join" && blockOf(id).kind === "flow")) { player.seek(at.get(id)); return; }
    if (sel.type === "join") { const B = P.shots[P.shots.indexOf(shotOf(id)) + 1]; if (B) player.seek(at.get(sref(B))); return; }
    if (sel.type === "key") { player.seek(at.get("s:" + id)); return; }   // the opening the others start on
    const c = sel.type === "card" ? cardOf(id) : sel.type === "use" ? cardOf((P.uses.find((u) => u.id === id) || {}).card) : null;
    if (!c) return;
    const prog = filmProgram(), F = player.frameNow(), on = (g) => onAtRef(g.ref).includes(c);
    if (prog.some((g) => F >= g.at && F < g.at + g.out && on(g))) return;
    const u = sel.type === "use" ? P.uses.find((x) => x.id === id) : null, g = u ? prog.find((x) => x.ref === u.a) : prog.find(on);
    if (g) player.seek(g.at);
  }
  // ---- shots moved, copied, pasted and deleted, as in a video editor. Cards go with the shots they are on; a sound that
  // runs along the film stays on the shot it starts on, over as much of the film as before. A run of shots leaving from
  // beside a bridge leaves a blank shot of its length, holding the bridges; with cuts on both sides the film closes up.
  // Shots land with cuts on both sides on a cut; on a bridge, it leads into the first and a new bridge leaves the last
  // (at the film's start or end, as a new shot joins). Where a run would refuse a bridge so made, it is a cut
  const isBlank = (s) => !(s.text || "").trim() && !(s.pins || []).length && s.prompt == null && !takesOf(sref(s)).length;
  // Order or time: with a bar that hands the shots a recording or a video as it runs, the shots sit in time against it,
  // and a shot moved or deleted always leaves its space as a blank shot, to fill (shots dropped on it) or close (Delete)
  // A sound inside one shot goes with that shot, and holds nothing else in time
  const timeBar = () => P.uses.find((u) => cardOf(u.card) && timed(u) && !looped(u) && !(placed(u) && u.a === u.b)) || null;
  const inTime = () => !!timeBar();
  const timeName = () => { const u = timeBar(); return u ? cardName(cardOf(u.card)) : ""; };
  const gapWhy = (s) => (!s.gap || !isBlank(s) ? "" : flowBefore(s) || flowAfter(s) ? "Blank: holds its bridges" : inTime() ? `Blank: keeps the shots after it in time with ${timeName()}` : "Blank");
  const blockList = () => { const m = posMap(); return [...m].sort((x, y) => x[1] - y[1]).map(([r]) => r); };
  function barsBefore() {   // each bar: the blocks it covers; one that runs along, where it starts and for how long
    const order = blockList(), pos = posMap(), at = startsAt();
    return P.uses.map((u) => ({ u, a0: u.a, b0: u.b, cover: new Set(order.filter((r) => pos.get(r) >= pos.get(u.a) && pos.get(r) <= pos.get(u.b))),
      run: timed(u) ? at.get(u.b) + blockLen(u.b) - at.get(u.a) : 0, f0: at.get(u.a), s0: placed(u) ? soundFrom(u) : 0 }));
  }
  function barsAfter(was, extra, fresh) {   // the bars again, from what each covered; extra(entry, cover) adds blocks; fresh: new joins
    const order = blockList(), pos = posMap(), at = startsAt(), out = [];
    const isCut = (r) => r[0] === "j" && blockOf(r).kind === "cut";
    for (const w of was) {
      const u = w.u;
      if (w.run && placed(u)) {   // by time: with the block it starts in, or where it was when that is gone
        if (pos.has(w.a0)) u.a = u.b = w.a0; else { startSound(u, w.s0 || 0); u.b = u.a; }
        out.push(u); continue;
      }
      if (w.run) {   // runs along: from the shot it started on, or what now starts where it did
        const a = pos.has(w.a0) ? w.a0 : order.find((r) => !isCut(r) && at.get(r) + blockLen(r) > w.f0);
        if (!a) continue;
        let b = a; const end = at.get(a) + w.run;
        for (let k = order.indexOf(a) + 1; k < order.length; k++) { const r = order[k]; if (isCut(r)) continue; if (at.get(r) + blockLen(r) <= end) b = r; else break; }
        u.a = a; u.b = b; out.push(u); continue;
      }
      const C = new Set([...w.cover].filter((r) => pos.has(r)));
      if (extra) extra(w, C);
      if (fresh) for (const r of fresh) { const k = order.indexOf(r); if (k > 0 && C.has(order[k - 1]) && C.has(order[k + 1])) C.add(r); }
      const runs = []; let cur = null;
      order.forEach((r, k) => {
        if (isCut(r)) { if (cur && !C.has(order[k + 1])) { runs.push(cur); cur = null; } return; }
        if (C.has(r)) { if (cur) cur.b = r; else cur = { a: r, b: r }; } else if (cur) { runs.push(cur); cur = null; }
      });
      if (cur) runs.push(cur);
      runs.forEach((x, k) => { const v = k ? Object.assign(JSON.parse(JSON.stringify(u)), { id: uid() }) : u; v.a = x.a; v.b = x.b; out.push(v); });
    }
    // two bars of one card, the same in all else, with only cuts between them: one bar (a pasted shot under a bar)
    const same = (u) => JSON.stringify(Object.entries(u).filter(([k]) => !["id", "a", "b"].includes(k)).sort());
    const plain = out.filter((u) => !timed(u)).sort((x, y) => (x.card < y.card ? -1 : x.card > y.card ? 1 : pos.get(x.a) - pos.get(y.a)));
    for (let k = 1; k < plain.length; k++) {
      const x = plain[k - 1], y = plain[k];
      if (x.card !== y.card || same(x) !== same(y)) continue;
      const gap = order.slice(order.indexOf(x.b) + 1, order.indexOf(y.a));
      if (pos.get(y.a) > pos.get(x.b) && !gap.every(isCut)) continue;
      if (pos.get(y.b) > pos.get(x.b)) x.b = y.b;
      out.splice(out.indexOf(y), 1); plain.splice(k--, 1);
    }
    P.uses = out;
  }
  function runsOf(ids) {   // the shots with these ids, in film order, in unbroken runs
    const out = []; let cur = null;
    P.shots.forEach((s, k) => { if (!ids.includes(s.id)) return; if (cur && cur.k + cur.list.length === k) cur.list.push(s); else out.push(cur = { k, list: [s] }); });
    return out.map((r) => r.list);
  }
  const spanOf = (run) => run.reduce((f, s, k) => f + onScreen(s) + (k < run.length - 1 && s.join.kind === "flow" ? onScreen(s.join) : 0), 0);
  function takeOut(ids, close) {   // close: the film closes up whatever is beside them (a blank shot deleted)
    const blanks = [], edges = [], order = blockList();
    for (const run of runsOf(ids)) {
      const n = P.shots.length, k = P.shots.indexOf(run[0]), z = P.shots.indexOf(run[run.length - 1]), last = run[run.length - 1];
      const inJ = k > 0 ? P.shots[k - 1].join : z < n - 1 && P.loop ? loopJoin() : null;
      const into = !!inJ && inJ.kind === "flow", out = hasJoin(z) && last.join.kind === "flow" && !(z === n - 1 && k === 0);
      if (close || !(into || out || inTime())) { P.shots = P.shots.filter((s) => !run.includes(s)); if (into) edges.push(inJ); continue; }
      const N = Object.assign(newShot(), { gap: true }), j = last.join, ld = j.kind === "flow" && out ? redraw(j) : 0;
      N.join = j; last.join = newJoin(); last.join.kind = "cut";
      N.len = Math.max(1, nearestLen(spanOf(run) + ld) - ld);
      P.shots.splice(k, run.length, N);
      const i0 = order.indexOf(sref(run[0])), i1 = order.indexOf(sref(last));
      blanks.push({ N, prev: k > 0 ? order[i0 - 1] : null, next: order[i1 + 1] || null });
    }
    return { blanks, edges };
  }
  function putIn(runs, t) {   // runs of shots into the film before P.shots[t]; the bridges this makes
    const n = P.shots.length, C = t > 0 ? P.shots[t - 1] : null, spot = C && hasJoin(t - 1) ? C.join : !C && P.loop && n ? loopJoin() : null;
    const flowy = spot ? spot.kind === "flow" : joinsAs() !== "cut";
    if (C && !spot) C.join.kind = flowy ? "flow" : "cut";   // after the last shot
    const edges = spot && flowy ? [spot] : C && !spot && flowy ? [C.join] : [];
    for (const run of runs) { const l = run[run.length - 1]; l.join = newJoin(); if (!flowy) l.join.kind = "cut"; else edges.push(l.join); }
    P.shots.splice(t, 0, ...runs.flat());
    const f = runs[0][0]; if (!C || flowy) f.dis = null;   // a dissolve goes on a cut
    return edges;
  }
  function fillIn(runs, N) {   // runs of shots in place of a blank shot, its bridges theirs; in time, what they leave of it stays blank
    const room = onScreen(N), ld = flowAfter(N) ? redraw(N.join) : 0;
    let edges = putIn(runs, P.shots.indexOf(N));
    const last = runs[runs.length - 1][runs[runs.length - 1].length - 1];
    const used = runs.reduce((f, r, k) => f + spanOf(r) + (k < runs.length - 1 && r[r.length - 1].join.kind === "flow" ? onScreen(r[r.length - 1].join) : 0), 0);
    edges = edges.filter((j) => j !== last.join);
    if (inTime() && room - used >= GRID[0]) { last.join.kind = "cut"; N.len = Math.max(1, nearestLen(room - used + ld) - ld); return edges; }
    last.join = N.join; P.shots.splice(P.shots.indexOf(N), 1);
    if (last.join.kind === "flow") edges.push(last.join);
    return edges;
  }
  function settle(before, edges, redoBars) {   // bridges a run would refuse are cuts
    derive(); redoBars();
    if ([...faults()].some((k) => !before.has(k)) && edges.length) { for (const j of edges) j.kind = "cut"; derive(); redoBars(); }
  }
  // a blank shot is under a bar that covered what was on both sides of the shots it stands for (at the film's ends, one side)
  const across = (blanks) => (w, C) => { for (const b of blanks) if ((b.prev || b.next) && (!b.prev || w.cover.has(b.prev)) && (!b.next || w.cover.has(b.next))) C.add(sref(b.N)); };
  function moveShots(ids, target, fill) {   // to the gap before P.shots[target], or in place of the blank shot fill
    if (fill) {
      return guarded(() => {
        const before = faults(), was = barsBefore(), runs = runsOf(ids);
        const { blanks, edges: e0 } = takeOut(ids, false), edges = e0.concat(fillIn(runs, fill));
        settle(before, edges, () => barsAfter(was, across(blanks), edges.map((j) => "j:" + j.id)));
      });
    }
    const anchor = P.shots.slice(0, target).filter((s) => !ids.includes(s.id)).pop() || null;
    const rest = P.shots.filter((s) => !ids.includes(s.id)), k = anchor ? rest.indexOf(anchor) + 1 : 0;
    const next = [...rest.slice(0, k), ...P.shots.filter((s) => ids.includes(s.id)), ...rest.slice(k)];
    if (next.every((s, i) => s === P.shots[i])) { drawTimeline(); return; }
    return guarded(() => {
      const before = faults(), was = barsBefore(), runs = runsOf(ids);
      const { blanks, edges: e0 } = takeOut(ids, false);
      const edges = e0.concat(putIn(runs, anchor ? P.shots.indexOf(anchor) + 1 : 0));
      settle(before, edges, () => barsAfter(was, across(blanks), edges.map((j) => "j:" + j.id)));
    });
  }
  function deleteShots(ids) {   // a blank shot closes up; any other leaves one where a bridge held it
    const gone = ids.filter((id) => { const s = P.shots.find((x) => x.id === id); return s && isBlank(s); });
    return guarded(() => {
      const before = faults(), was = barsBefore();
      const a = takeOut(gone, true), b = takeOut(ids.filter((id) => !gone.includes(id)), false), edges = a.edges.concat(b.edges);
      settle(before, edges, () => barsAfter(was.filter((w) => !(placed(w.u) && [...w.cover].every((r) => !posMap().has(r)))), across(b.blanks), null));   // a sound only they had goes with them
      sel = b.blanks.length ? { type: "shot", ids: b.blanks.map((x) => sref(x.N)) } : { type: null, ids: [] };
    });
  }
  // a copy: the shots, the joins between them, their takes, the bars on them and the cards those are of
  let clip = null;
  function clipOfShots(ids) {
    const runs = runsOf(ids); if (!runs.length) return null;
    const refs = new Set(); runs.forEach((run) => run.forEach((s, k) => { refs.add(sref(s)); if (k < run.length - 1) refs.add(jref(s)); }));
    const uses = barsBefore().filter((w) => (w.run ? refs.has(w.u.a) : [...w.cover].some((r) => refs.has(r))))
      .map((w) => ({ u: w.u, cover: [...w.cover].filter((r) => refs.has(r)), run: w.run }));
    const cs = new Set(uses.map((x) => x.u.card));
    for (const id of [...cs]) { const c = cardOf(id); if (c && c.of) cs.add(c.of); }
    for (const c of P.cards) if (c.follows && cs.has(c.follows)) cs.add(c.id);
    const takes = {}, picks = {}; for (const r of refs) if (P.takes[r]) { takes[r] = P.takes[r]; picks[r] = P.picks[r] || null; }
    return JSON.parse(JSON.stringify({ from: P.id, runs, uses, cards: P.cards.filter((c) => cs.has(c.id)), takes, picks, n: runs.flat().length }));
  }
  function copyShots() {
    clip = clipOfShots(sel.ids.map((r) => r.slice(2))); if (!clip) return;
    try { localStorage.setItem("h3sb.clip", JSON.stringify(clip)); } catch (e) {}
    say(`Copied ${clip.n === 1 ? "the shot" : clip.n + " shots"}.`);
  }
  const theClip = () => { try { return JSON.parse(localStorage.getItem("h3sb.clip") || "null") || clip; } catch (e) { return clip; } };
  function bringCards(cards, same) {   // the copy's cards in this film: the same card, one of its name, or a copy of it
    const m = new Map(), added = new Set(), rank = (c) => (c.follows ? 2 : c.of ? 1 : 0);
    for (const x of [...cards].sort((a, b) => rank(a) - rank(b))) {
      if (same && cardOf(x.id)) { m.set(x.id, x.id); continue; }
      if (x.follows && !added.has(x.follows)) continue;   // a LoRA goes with a card this film already had
      const of = x.of ? m.get(x.of) || null : null;
      const have = !x.follows && P.cards.find((c) => c.kind === x.kind && c.name === x.name && (c.of || null) === of);
      if (have) { m.set(x.id, have.id); continue; }
      const c = JSON.parse(JSON.stringify(x)); c.id = uid(); c.of = of; if (x.follows) c.follows = m.get(x.follows);
      if (!of) { const base = c.name; let k = 1; while (P.cards.some((y) => !y.of && y.name === c.name)) c.name = base + ++k; }
      P.cards.push(c); m.set(x.id, c.id); added.add(x.id);
    }
    return m;
  }
  const swapIds = (o, m) => (typeof o === "string" ? (m.has(o) ? m.get(o) : o) : Array.isArray(o) ? o.map((x) => swapIds(x, m))
    : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, swapIds(v, m)])) : o);
  function pasteClip(c, t, fill) {   // the copy into the film before P.shots[t], or in place of the blank shot fill
    return guarded(() => {
      const same = c.from === P.id, before = faults(), was = barsBefore(), cm = bringCards(c.cards, same), rm = new Map();
      const cmap = new Map([...cm].filter(([a, b]) => a !== b));
      const runs = c.runs.map((run) => run.map((s0, k) => {
        const s = swapIds(s0, cmap), oj = "j:" + ((s0.join && s0.join.id) || s0.id);
        s.id = uid(); s.join.id = uid(); rm.set("s:" + s0.id, sref(s)); if (k < run.length - 1) rm.set(oj, jref(s));
        return s;
      }));
      if (same) for (const [o, r] of rm) if (c.takes[o]) { P.takes[r] = JSON.parse(JSON.stringify(c.takes[o])); P.picks[r] = c.picks[o]; }
      const edges = fill ? fillIn(runs, fill) : putIn(runs, t);
      for (const s of runs.flat()) if (isKeyId(s.keystone) && !keyFrom(s)) {   // the shot it opens like isn't before it here: its copy, if that came along
        const r = rm.get("s:" + s.keystone); if (r) s.keystone = r.slice(2);
        keySane(s);
      }
      for (const x of c.uses) {
        if (!cm.get(x.u.card)) continue;
        const u = swapIds(x.u, cmap); u.id = uid();
        if (x.run) { const a = rm.get(x.u.a); if (a) { u.a = u.b = a; P.uses.push(u); was.push({ u, a0: a, cover: new Set([a]), run: x.run }); } continue; }
        const cover = new Set(x.cover.map((r) => rm.get(r)).filter(Boolean)); if (!cover.size) continue;
        u.a = u.b = [...cover][0]; P.uses.push(u); was.push({ u, cover, run: 0 });
      }
      settle(before, edges, () => barsAfter(was, null, edges.map((j) => "j:" + j.id)));
      sel = { type: "shot", ids: runs.flat().map(sref) };
    });
  }
  function pasteShots() {
    const c = theClip(); if (!c || !c.runs || !c.runs.length) return;
    const mine = sel.type === "shot" ? P.shots.filter((s) => sel.ids.includes(sref(s))) : [];
    if (mine.length === 1 && isBlank(mine[0])) { pasteClip(c, 0, mine[0]); return; }   // into a blank shot: in its place
    pasteClip(c, mine.length ? P.shots.indexOf(mine[mine.length - 1]) + 1 : P.shots.length);
  }
  // selecting shots: a click picks one, Ctrl+click one more, Shift+click every shot from the last one clicked
  let shotAnchor = null;
  function pickShot(ref, e) {
    const refs = P.shots.map(sref), add = e.ctrlKey || e.metaKey;
    if (e.shiftKey && shotAnchor && refs.includes(shotAnchor)) {
      const a = refs.indexOf(shotAnchor), b = refs.indexOf(ref), range = refs.slice(Math.min(a, b), Math.max(a, b) + 1);
      rowSel = new Set(); sel = { type: "shot", ids: add && sel.type === "shot" ? [...new Set([...sel.ids, ...range])] : range }; draw(); return;
    }
    shotAnchor = ref; select("shot", ref, add);
  }
  // Shift or Ctrl and a drag on the timeline's empty space: a box, selecting the shots it touches (a plain drag scrubs)
  function boxSelect(e) {
    const x0 = e.clientX, y0 = e.clientY, keep = (e.ctrlKey || e.metaKey) && sel.type === "shot" ? sel.ids.slice() : [];
    const box = el("div", { class: "selbox" }); document.body.append(box);
    const blocks = [...document.querySelectorAll("#track .blk:not(.join)")];
    let hits = [];
    const move = (m) => {
      const l = Math.min(x0, m.clientX), r = Math.max(x0, m.clientX), t = Math.min(y0, m.clientY), b = Math.max(y0, m.clientY);
      Object.assign(box.style, { left: l + "px", top: t + "px", width: r - l + "px", height: b - t + "px" });
      hits = blocks.filter((k) => { const q = k.getBoundingClientRect(); return r - l > 3 && q.right > l && q.left < r && q.bottom > t && q.top < b; }).map((k) => k.dataset.ref);
      for (const k of blocks) k.classList.toggle("sel", hits.includes(k.dataset.ref) || keep.includes(k.dataset.ref));
    };
    const up = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); box.remove();
      const ids = [...new Set([...keep, ...hits])];
      rowSel = new Set(); sel = ids.length ? { type: "shot", ids } : keep.length ? sel : { type: null, ids: [] }; draw();
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  }
  function removeSelected() {
    if (!sel.type) return;
    if (sel.type === "shot") deleteShots(sel.ids.map((r) => r.slice(2)));
    else if (sel.type === "key") removeKey(P.shots.find((s) => s.id === sel.ids[0]));
    else if (sel.type === "use") edit(() => { P.uses = P.uses.filter((u) => u.id !== sel.ids[0]); sel = { type: null, ids: [] }; });
    else if (sel.type === "join") edit(() => {   // a flow becomes a cut; a dissolve, a plain cut again
      for (const r of sel.ids) { const j = blockOf(r), B = P.shots[P.shots.indexOf(shotOf(r)) + 1]; if (j.kind === "cut" && B && disOf(B)) B.dis = null; j.kind = "cut"; }
    });
    else if (sel.type === "card") {
      const c = cardOf(sel.ids[0]);
      if (c) ask(`Remove ${c.name} from this film?`, { yes: "Remove" }).then((yes) => { if (yes) edit(() => { P.cards = P.cards.filter((x) => x.id !== c.id && x.of !== c.id); sel = { type: null, ids: [] }; }); });
    }
  }

  // ---- the panel on the right
  // ---------------------------------------------------------------- the panels' kit: every panel is built from these
  // A panel reads top to bottom: its heading (phead), what H3 needs of it (text boxes: fld), what it brings (files),
  // what is done after rendering, what only some people set (sections: sec), and last what only this page shows.
  // A long explanation is never on the panel: it is the hover text (tip) of the thing it explains.
  const FOLDER = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M1.7 4.2c0-.7.5-1.2 1.2-1.2h2.8l1.4 1.6h6c.7 0 1.2.5 1.2 1.2v6c0 .7-.5 1.2-1.2 1.2H2.9c-.7 0-1.2-.5-1.2-1.2z"/></svg>';
  // a heading: what is selected. o.left: a thumbnail; o.kind: what kind of thing, dim; o.right: at its right end
  function phead(title, o = {}) {
    return el("div", { class: "ph" }, o.left, typeof title === "string" ? el("div", { class: "ttl", text: title }) : title, o.kind ? el("span", { class: "kind", text: o.kind }) : null, o.right);
  }
  // a text box with its name set into its top edge. What to type is the box's own placeholder: it steps aside once
  // something is typed. o.tip: the long explanation, on hovering the name; o.right: something on the edge's other end
  function fld(caption, control, o = {}) {
    const cap = el("span", { class: "cap", text: caption, title: o.tip || null });
    if (o.right) o.right.classList.add("cap", "r");
    return el("div", { class: "fld" + (o.cls ? " " + o.cls : ""), "data-tier": o.tier || null }, cap, o.right, control);
  }
  // a box for one line of text, as tall as what is in it (or its placeholder) needs, so an instruction is never cut
  // off; Enter leaves it. What is typed is used as one line wherever it goes
  function lineBox(obj, key, placeholder, attrs) {
    const t = field(obj, key, "textarea", Object.assign({ rows: 1, class: "one", placeholder }, attrs));
    t.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); t.blur(); } };
    return t;
  }
  // a row: its name on the left, its control on the right. o.tip: on hovering the name
  function prow(label, control, o = {}) {
    return el("div", { class: "pr" + (o.cls ? " " + o.cls : ""), "data-tier": o.tier || null }, el("span", { class: "pl", text: label, title: o.tip || null }), el("div", { class: "pc" }, control));
  }
  // a section that folds, as it was left in this browser (key). o.open: open the first time; o.force: open whatever
  // was left (something in it is set); o.act: at the right end of its heading; o.tip; o.tier
  function sec(key, title, kids, o = {}) {
    const d = el("details", { class: "sec", "data-sec": key, "data-tier": o.tier || null },
      el("summary", { title: o.tip || null }, el("span", { class: "st", text: title }), o.act ? el("span", { class: "act", onclick: (e) => e.stopPropagation() }, o.act) : null), ...[kids].flat());
    d.open = o.force || (lay.sec && key in lay.sec ? !!lay.sec[key] : !!o.open);
    d.ontoggle = () => { lay.sec = Object.assign({}, lay.sec, { [key]: d.open }); keepLay(); if (o.toggled) o.toggled(d.open); };
    return d;
  }
  // a part of a panel with a heading that doesn't fold
  const part = (title, kids, o = {}) => el("div", { class: "sec", "data-tier": o.tier || null }, el("div", { class: "sh", title: o.tip || null }, el("span", { class: "st", text: title }), o.act ? el("span", { class: "act" }, o.act) : null), ...[kids].flat());
  // a card shown by its name and colour; a click goes to it. o.warn: something about it needs a look (the tip says what);
  // o.more(button): opens the list on its arrow
  function chip(c, o = {}) {
    return el("span", { class: "chip" + (o.warn ? " warn" : ""), title: o.tip || null, onclick: o.onclick || (() => select("card", c.id)) }, el("i", { style: `background:${colOf(c) || kindHex(c.kind)}` }), cardName(c), o.held ? el("span", { class: "dim", text: " · exact framing" }) : null,
      o.more ? el("button", { class: "more", text: "▾", title: c.kind === "place" ? "Choose how it is used here" : "Choose a variant", onclick: (e) => { e.stopPropagation(); o.more(e.currentTarget); } }) : null);
  }
  function keyChip(b) {   // the keystone a shot is on
    const s = keyFrom(b), k = P.shots.indexOf(b);
    return el("span", { class: "chip", title: `It opens like shot ${P.shots.indexOf(s) + 1}`, onclick: () => select("key", s.id) }, el("i", { style: "background:var(--keystone)" }), keyName(s),
      el("button", { class: "more", text: "▾", title: "Choose another, or take it off", onclick: (e) => { e.stopPropagation();
        popMenu(e.currentTarget, [...keySrcs().filter((x) => P.shots.indexOf(x) < k).map((x) => [keyName(x) + (x === s ? " ✓" : ""), () => { if (x !== s) putKey(x.id, [b.id]); }, { dot: "var(--keystone)" }]),
          ["Take it off", () => guarded(() => { b.keystone = keyNone(); })]]); } }));
  }
  function keyPanel(box, s) {
    const n = P.shots.indexOf(s) + 1, runs = keyRuns(s), later = P.shots.slice(n);
    box.append(phead(keyName(s), { left: keyPic(s, "th") || el("div", { class: "th nopic" }), kind: "Keystone" }),
      el("div", { class: "note", text: `The shots it is on open like shot ${n}: the same place, framing and pose.` }),
      part("On these shots", runs.length ? runs.map((r) => el("div", { class: "row sm setrow" }, el("span", { class: "grow", text: shotsSaid(r) }),
        el("button", { text: "Take it off", onclick: () => guarded(() => { for (const x of P.shots.slice(r[0], r[1] + 1)) x.keystone = keyNone(); }) })))
        : el("div", { class: "note", text: later.length ? `Drag it onto a later shot, or write ${keyName(s)} in the shot's words.` : `Add a shot after shot ${n} to put it on.` })),
      el("div", { class: "row acts" }, el("button", { text: "Put it on every later shot", disabled: later.every((x) => keyFrom(x) === s), onclick: () => putKey(s.id, later.map((x) => x.id)) }), el("span", { class: "grow" }),
        el("button", { text: "Remove", title: "Remove this keystone", onclick: () => removeKey(s) })));
  }
  // a tick with what it does beside it. on(checked); o.tip, o.tier, o.disabled
  function tk(text, checked, on, o = {}) {
    const i = el("input", { type: "checkbox", disabled: !!o.disabled }); i.checked = !!checked; i.onchange = () => on(i.checked);
    return el("label", { class: "tk", title: o.tip || null, "data-tier": o.tier || null }, i, el("span", { text }));
  }
  // a button with no words: a glyph, and its hover text
  const ibtn = (glyph, tip, onclick, o = {}) => el("button", { class: "ib" + (o.cls ? " " + o.cls : ""), text: glyph, title: tip, disabled: !!o.disabled, onclick });
  const LAYERS = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M8 2 14 5 8 8 2 5z"/><path d="M2 8l6 3 6-3"/><path d="M2 11l6 3 6-3"/></svg>';
  // adding a file: the button picks one from this computer, the folder beside it one already in Comfy's folders, and
  // (o.mod, where a RefMod can stand in for the file, while the library has any) the layers one from the RefMod library
  const modBtn = (o, stop) => { if (!o.mod || !modLib.length) return null;
    const m = el("button", { class: "fb m", title: "From the RefMod library", onclick: (e) => { if (stop) e.stopPropagation(); o.mod(); } }); m.innerHTML = LAYERS; return m; };
  function addBtn(text, pick, comfy, o = {}) {
    const f = el("button", { class: "fb", title: "From Comfy's input or output folder", onclick: comfy }); f.innerHTML = FOLDER;
    return el("span", { class: "seg fadd" }, el("button", { text, title: o.tip || "From this computer", onclick: pick }), comfy ? f : null, modBtn(o));
  }
  // the same as a dashed tile, among a card's pictures; o.note: what to give, said in the tile while it is empty
  function addTile(text, pick, comfy, o = {}) {
    const f = comfy ? el("button", { class: "fb", title: "From Comfy's input or output folder", onclick: (e) => { e.stopPropagation(); comfy(); } }) : null; if (f) f.innerHTML = FOLDER;
    const m = modBtn(o, true);
    const t = el("div", { class: "add" + (o.wide ? " wide" : "") + (m ? " two" : ""), title: o.tip || "From this computer", onclick: pick }, el("span", { text }), m, f);
    return o.drop ? dropBox(t, o.drop) : t;
  }
  // ---- a box that opens a file window also takes a file dropped on it. into: what its window takes (accept, multi),
  // what it says to anything else (not), and take(files)
  const taken = (into, f) => into.accept.split(",").some((a) => (a.endsWith("/*") ? f.type.startsWith(a.slice(0, -1)) : f.name.toLowerCase().endsWith(a)));
  function openFiles(into) {
    const inp = $("#file"); inp.value = ""; inp.accept = into.accept; inp.multiple = !!into.multi;
    inp.onchange = () => { if (inp.files.length) into.take([...inp.files]); };
    inp.click();
  }
  function dropBox(n, into) {
    // a file from outside: a picture of the page's own being dragged comes with its address
    const files = (e) => [...e.dataTransfer.types].includes("Files") && !e.dataTransfer.types.includes("text/uri-list");
    n.classList.add("dropbox");
    n.ondragenter = n.ondragover = (e) => { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); n.classList.add("over"); };
    n.ondragleave = (e) => { if (!n.contains(e.relatedTarget)) n.classList.remove("over"); };
    n.ondrop = (e) => {
      if (!files(e)) return;
      e.preventDefault(); e.stopPropagation(); n.classList.remove("over");
      const all = [...e.dataTransfer.files], got = all.filter((f) => taken(into, f));
      if (!got.length || (into.multi && got.length < all.length)) say(into.not, true);
      if (got.length) into.take(into.multi ? got : got.slice(0, 1));
    };
    return n;
  }
  // a RefMod on a card: a tile among its pictures, with its name; the ✕ takes it off. key: "mod" (its look) or "vmod" (its voice)
  function modTile(c, key) {
    const x = c[key], there = key === "mod" ? lookMod(c) : voiceMod(c), pic = modPic(x.name);
    return el("div", { class: "p mod" + (there ? "" : " gone"), title: there ? `RefMod ${x.name}: ${key === "mod" ? "its look" : "its voice"}` : `${x.name} isn't in the RefMod library any more, so H3 isn't handed it.` },
      pic && key === "mod" ? el("img", { src: pic, draggable: "false" }) : el("div", { class: "noimg", text: key === "mod" ? "RefMod" : "♪" }), el("span", { class: "mn", text: x.name }),
      el("button", { text: "✕", title: "Take this RefMod off", onclick: () => edit(() => { delete c[key]; }) }));
  }
  // how strongly H3 holds to a card's RefMod: 1 unless set. key: "mod" or "vmod"
  function modStrength(c, key) {
    const was = modW(c[key]);
    return slider(key === "mod" ? "Look strength" : "Voice strength", { min: 0.05, max: 2, step: 0.05, value: was, rest: 1, fmt: (v) => v.toFixed(2), tier: was === 1 ? 2 : null,
      tip: "How strongly H3 holds to the RefMod. Above 1 it is handed over a second time, at what is left over.", set: (v) => edit(() => { if (v === 1) delete c[key].w; else c[key].w = v; }) });
  }
  // the RefMod library: every one with what is asked for (look: a look; video: a look made from several pictures or a
  // clip; voice: a voice). done(the one picked)
  async function fromMods(need, done) {
    await readMods();
    const fits = (m) => (need === "voice" ? !!m.voice : need === "video" ? !!m.look && m.look.kind === "video" : !!m.look);
    const grid = el("div", { class: "fgrid" }), find = el("input", { type: "text", placeholder: "Type part of a name", style: "flex:1" });
    const paint = () => {
      grid.textContent = "";
      const q = find.value.trim().toLowerCase(), hits = modLib.filter((m) => fits(m) && (!q || (m.folder + "/" + m.name).toLowerCase().includes(q)));
      for (const m of hits) {
        const pic = need !== "voice" && modPic(m.name), has = [m.look ? "look" : "", m.voice ? "voice" : ""].filter(Boolean).join(" and ");
        grid.append(el("div", { class: "f", title: `${m.name}: ${has}`, onclick: () => { closeDialog(); done(m); } },
          pic ? el("img", { src: pic, loading: "lazy", draggable: "false" }) : el("div", { class: "noimg", text: need === "voice" ? "♪" : "▶" }), el("div", { class: "n", text: m.name }), el("div", { class: "n dim", text: has })));
      }
      if (!hits.length) grid.append(el("div", { class: "dim sm", text: q ? "Nothing with that in its name." : `No RefMod with a ${need === "voice" ? "voice" : need === "video" ? "look made from several pictures or a clip" : "look"} in the library.` }));
    };
    find.oninput = paint;
    dialog(dlgHead("From the RefMod library"), el("div", { class: "row", style: "gap:6px" }, find), grid);
    paint(); find.focus();
  }
  // a RefMod picked for a card: its look; for a character with no voice yet, its voice too when it has one
  const setLook = (c, m) => guarded(() => { c.mod = { name: m.name }; if (isFile(c)) Object.assign(c, { file: null, t0: 0, t1: 0, dur: 0, hasAudio: false, crop: null, mirror: false }); if (c.kind === "picture") c.pics = [];
    if (c.kind === "person" && m.voice && !c.voice && !c.vmod) c.vmod = { name: m.name }; });
  const setVoice = (c, m) => guarded(() => { c.vmod = { name: m.name }; if (isFile(c)) Object.assign(c, { file: null, t0: 0, t1: 0, dur: 0, hasAudio: false }); });
  // a sound or video card can become a RefMod while every bar it has is for something a RefMod can be
  const modFits = (c) => P.uses.every((u) => u.card !== c.id || (modUses(c).includes(u.use) && !(u.use === "own" && (u.sound || (u.how && u.how !== "whole"))) && !u.along));
  // a slider's track filled from where it rests to where it is, so it shows its own effect
  function fillRange(r, rest) {
    const lo = +r.min || 0, hi = +r.max || 100, p = (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100)), a = p(rest == null ? lo : rest), b = p(+r.value);
    r.style.setProperty("--a", Math.min(a, b) + "%"); r.style.setProperty("--b", Math.max(a, b) + "%");
  }
  // a slider row. o: min, max, step, value, rest (where it rests: double-click puts it back there), fmt(v) for the
  // number beside it, live(v) while it is dragged, set(v) on release, tip, disabled
  function slider(label, o) {
    const r = el("input", { type: "range", min: o.min, max: o.max, step: o.step || 1 }), t = el("span", { class: "pv" }), fmt = o.fmt || String;
    const paint = () => { fillRange(r, o.rest); t.textContent = fmt(+r.value); };
    r.value = o.value; r.disabled = !!o.disabled; paint();
    r.oninput = () => { paint(); if (o.live) o.live(+r.value); };
    r.onchange = () => o.set(+r.value);
    if (o.rest != null) r.ondblclick = () => { r.value = o.rest; paint(); o.set(o.rest); };
    const row = prow(label, [r, t], { tip: o.tip, tier: o.tier, cls: "sl" });
    if (o.rest != null) r.title = "Double-click to put it back";
    return row;
  }
  // a small list that opens under what was clicked: [[text, fn, {dot: colour, pic: a picture's address, more: said after it}]]
  function popMenu(btn, items) {
    const old = $("#newmenu"); if (old) { old.remove(); if (old._for === btn) return; }
    const r = btn.getBoundingClientRect(), m = el("div", { id: "newmenu", style: `left:${Math.round(Math.min(r.left, innerWidth - 190))}px;top:${Math.round(r.bottom + 4)}px` },
      ...items.filter(Boolean).map(([text, fn, o]) => el("div", { class: "it", onclick: () => { m.remove(); fn(); } }, o && o.pic ? el("img", { src: o.pic, draggable: "false" }) : null, o && o.dot ? el("i", { style: `background:${o.dot}` }) : null, text, o && o.more ? el("span", { class: "dim sm", text: o.more }) : null)));
    m.style.maxHeight = Math.max(160, innerHeight - r.bottom - 16) + "px";
    m._for = btn; document.body.append(m);
    setTimeout(() => document.addEventListener("pointerdown", function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("pointerdown", off); } }), 0);
  }
  // a window's last row: what it does on the right, the main one last and filled; left: anything else, at the left
  const dlgFoot = (left, ...btns) => el("div", { class: "dfoot" }, ...[left].flat().filter(Boolean), el("span", { class: "grow" }), ...btns.filter(Boolean));
  // a window's heading, with its way out
  const dlgHead = (title, close = closeDialog) => el("div", { class: "dhead" }, el("h2", { text: title }), ibtn("✕", "Close (Esc)", close));
  function field(obj, key, tag, attrs) {   // an input that writes straight into the project; one undo step per visit
    const { live, ...rest } = attrs || {};
    const e = el(tag, Object.assign({ "data-k": key }, rest));
    e.value = obj[key] == null ? "" : obj[key];
    e.onfocus = () => { if (inFilm(obj)) snap(); };
    e.oninput = () => { obj[key] = e.type === "number" ? +e.value : e.value; typedOn(obj); if (live) live(); };
    return e;
  }
  // the names that mean one of these cards in a box's words, in their order
  const saidNames = (cards) => [...new Set(cards.filter((c) => (isSubject(c) || c.kind === "picture") && c.name && baseOf(c).name).map(cardName))];
  // The start of a card's name typed: the rest of it, faint, right after the cursor; Tab writes it. names(): what can be
  // meant in this box, the likelier first; wrote(): after Tab. A text box can't make room for it, so while it is there the
  // layer behind, which has the same text, is what shows the words. codes(): spoken lines by their number: /3 typed becomes
  // line 3. Where /13 is a line here too, /1 shows its line and becomes it at the next key that isn't a digit (or Tab).
  // -> draw, for after that layer is drawn again
  function nameAhead(ta, back, names, wrote, codes) {
    let at = -1, rest = "", code = null;   // at: where typing left the cursor; moved from there, nothing is offered
    const find = () => {
      code = null;
      const t = ta.value; if (at < 1 || document.activeElement !== ta || ta.selectionStart !== at || ta.selectionEnd !== at || /[\w}>]/.test(t[at] || "")) return "";
      const k = codes && /(?:^|[\s"“(])(\/\d{1,3})$/.exec(t.slice(Math.max(0, at - 6), at)), line_ = k && codes().get(+k[1].slice(1));
      if (line_) { code = { from: at - k[1].length, said: line_ }; return ` “${line_}”`; }
      const line = t.slice(t.lastIndexOf("\n", at - 1) + 1, at), m = /(?<![{\w.<])[a-z_]\w*(?:\.\w+)?$/i.exec(line);
      if (!m || /["“]/.test(line.replace(/"[^"]*"|“[^”]*”/g, ""))) return "";   // in quotes a name is only talk
      const n = m[0].toLowerCase(), name = names().find((x) => x.length > n.length && x.startsWith(n) && (n.includes(".") || !x.includes(".")));
      return name ? name.slice(n.length) : "";
    };
    const draw = () => {
      const old = back.querySelector(".rest"); if (old) old.remove();
      rest = find(); back.parentNode.classList.toggle("ahead", !!rest); ta.style.paddingBottom = "";
      if (rest) {
        const w = document.createTreeWalker(back, NodeFilter.SHOW_TEXT), r = document.createRange(), g = el("span", { class: "rest", text: rest }), h = back.scrollHeight; let k = at, n;
        while ((n = w.nextNode()) && k > n.length) k -= n.length;
        r.setStart(n, k); r.insertNode(g);
        const more = back.scrollHeight - h; if (more > 0) ta.style.paddingBottom = `${6 + more}px`;   // it takes the words onto one more line
        back.scrollTop = ta.scrollTop;
        const low = g.getBoundingClientRect().bottom - ta.getBoundingClientRect().bottom; if (low > 0) ta.scrollTop += low + 6;
      }
      back.scrollTop = ta.scrollTop;
    };
    const soon = () => { if (rest) requestAnimationFrame(draw); };
    const lineTyped = () => {   // only as it is typed: Ctrl+Z brings the /3 back, and it stays
      const m = /(?:^|[\s"“(])\/(\d{1,3})(\D?)$/.exec(ta.value.slice(Math.max(0, at - 6), at)); if (!m || /\d/.test(ta.value[at] || "")) return false;
      const all = codes(), said = all.get(+m[1]), longer = [...all.keys()].some((n) => n !== +m[1] && String(n).startsWith(m[1])), to = at - m[2].length;
      if (!said || longer === !m[2]) return false;
      putSaid(ta, said, to - m[1].length - 1, to);
      if (m[2]) { at = ta.selectionStart + 1; ta.setSelectionRange(at, at); }
      if (wrote) wrote();
      return true;
    };
    ta.addEventListener("input", (e) => {
      at = e.isComposing ? -1 : ta.selectionStart;
      if (!(codes && at > 0 && /^insert(Text|LineBreak)$/.test(e.inputType) && lineTyped())) draw();
    });
    ta.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || !rest || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) { soon(); return; }
      e.preventDefault();
      if (code) { putSaid(ta, code.said, code.from, at); if (wrote) wrote(); return; }
      if (!document.execCommand("insertText", false, rest)) { ta.setRangeText(rest, at, at, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }   // the first keeps the box's own Ctrl+Z
      if (wrote) wrote();
    });
    for (const t of ["pointerdown", "pointerup", "blur"]) ta.addEventListener(t, soon);
    return draw;
  }
  // a block's words, and under them what the page made of them: who says each spoken line, the cards they don't name.
  // Returns the box, that list, and the cards on the block as chips; the list and the chips follow the words as typed
  function wordsBox(b, ref, attrs) {
    const { moved, ...rest } = attrs; attrs = rest;   // moved: what else to draw again when typing has moved a card
    const back = el("div", { class: "back" }), ta = field(b, "text", "textarea", attrs), list = el("div", { class: "said" }), chips = el("div", { class: "chips" }), heard = el("div", { class: "spoken" });
    const hl = el("div", { class: "hl" }, back, ta), ahead = nameAhead(ta, back, () => {   // the cards on it first, then the film's, then the keystones it can open like
      const k = P.shots.indexOf(b), on = barred(ref), key = keyFrom(b);
      return [...saidNames([...on.map(baseOf), ...on, ...P.cards]), ...(key ? [keyName(key)] : []), ...keySrcs().filter((s) => P.shots.indexOf(s) < k).map(keyName)];
    }, () => look(null), () => new Map(linesIn(ref).map((l) => [l.n, l.text])));
    const put = (inner, patch) => edit(() => { b.said = b.said || {}; b.said[inner] = Object.assign({}, b.said[inner], patch); });
    const paint = () => {
      const bars = barred(ref), cards = withAway(bars, b);   // as typed: who is on it, and who speaks from away, changes
      back.innerHTML = tintHTML(b, cards); ahead();
      list.textContent = ""; chips.textContent = ""; spokenHere(heard, ref, ta);
      const ppl = people(cards), info = {};
      sendable(b, cards, info);
      const told = filmNames(); info.unnamed = info.unnamed.filter((c) => info.set.includes(c) || !told.has(baseOf(c)));   // named in what the film is
      const lost = info.unnamed.filter((c) => !info.set.includes(c));   // a place the page says the scene is set in isn't
      for (const q of quotes(b, cards)) {
        const quote = (cls, pre) => el("span", { class: "sq " + cls, text: `${pre}“${q.inner}”`, title: q.inner });
        if (!q.speech) { list.append(el("div", { class: "row sm sl1" }, quote("dim", ""), el("span", { class: "dim", text: "not spoken" }), el("button", { text: "It is spoken", onclick: () => put(q.inner, { speech: true }) }))); continue; }
        const who = el("select", { title: "Who says it" }, ...ppl.map((p) => el("option", { value: p.id, text: p.name })), el("option", { value: "none", text: ppl.length ? "no one on this shot" : "no one named" }));
        who.value = q.who ? q.who.id : "none"; who.onchange = () => put(q.inner, { who: who.value });
        list.append(el("div", { class: "row sm sl1" }, quote(q.unsure ? "bad" : "", q.unsure ? "who says " : q.sing ? "sings " : ""), who,
          q.who && !q.sing && !heardOnly(cards, q.who) ? el("button", { class: q.vo ? "on" : "", text: "Voiceover", title: "We hear it while they are on screen with their mouth closed", onclick: () => put(q.inner, { vo: !q.vo }) }) : null,
          el("button", { text: "Not spoken", title: "These words are not said aloud (writing on a sign, a title)", onclick: () => put(q.inner, { speech: false }) })));
      }
      const qs = quotes(b, cards), spoken = qs.filter((q) => q.speech && !q.sing);
      for (const p of [...new Set(spoken.filter((q) => q.vo && q.who && !heardOnly(cards, q.who)).map((q) => q.who))]) {
        list.append(el("div", { class: "row sm away" }, el("span", { class: "note", text: `${p.name} is on screen in this ${b.kind ? "bridge" : "shot"}, mouth closed.` }),
          el("button", { text: "A narrator: heard, not seen", title: "In the whole film", onclick: () => edit(() => {
            realOf(p).narrator = true; for (const u of bars.uses) if (u.voice === false && baseOf(cardOf(u.card) || {}) === realOf(p)) delete u.voice; }) })));
      }
      // a recording that is the whole of the sound: a line typed here is never heard, and their voice isn't sent
      if (cards.song && spoken.length) list.append(el("div", { class: "row sm away" }, el("span", { class: "note warn", text: "Only the song is heard here." }),
        el("button", { text: "Overlay the song", title: "On every shot the song is on", onclick: () => songUnder(cards.uses) })));
      const loud = cards.uses.some((u) => (cardOf(u.card) || {}).kind === "video" && keepsSound(u));
      if (!cards.copied && loud && spoken.length) list.append(el("div", { class: "note warn", text: "Only the video's own sound is heard here." }));
      // a voice goes with a line in quotes: a sound made without one is made in a voice H3 isn't told about
      if (!(cards.copied && !copiedInPart(ref, cards.uses)) && !loud) for (const p of soundMakers(b, cards)) {
        if (hasVoice(cards, p) && !spoken.some((q) => q.who === p)) list.append(el("div", { class: "note warn", text: `${p.name}'s voice isn't sent here: it only goes with a line in quotes.` }));
      }
      if (lost.length && oneLine(b.text)) list.append(el("div", { class: "note warn", text: `Not named in your words: ${lost.map((c) => nameHere(bars, c)).join(", ")}`,
        title: lost.length > 1 ? "H3 isn't told which part they play. Write their names where you mean them." : "H3 isn't told which part it plays. Write its name where you mean it." }));
      for (const c of namedAway(b, bars)) {   // a card's name alone doesn't put it on the shot
        const sh = P.shots.find((s) => s === b || s.join === b), flow = sh !== b, spoken = cards.heard.has(c.id);
        list.append(el("div", { class: "row sm away" }, el("span", { class: "note warn", text: `${c.name} is named here but isn't on this ${flow ? "bridge" : "shot"}${spoken ? `, so ${{ he: "he's", they: "they're" }[c.pron] || "she's"} heard, not seen` : ""}` }),
          el("button", { text: "Add", title: `Put ${c.name} on this ${flow ? "bridge" : "shot"}`, onclick: async () => { const on = barsAt(ref); await (flow ? addUseAt(c.id, jref(sh)) : addUse(c.id, [sh.id])); flyCards(ref, on); } })));
      }
      for (const x of namesIn(b.text || "").out) if (keyNo(x)) {
        const s = P.shots[keyNo(x) - 1], k = P.shots.indexOf(b); if (s && keyFrom(b) === s) continue;
        list.append(el("div", { class: "row sm away" }, el("span", { class: "note warn", text: k < 0 ? "A keystone goes on a shot, not a bridge" : s && keyNo(x) - 1 < k ? `${x} is named here but isn't on this shot` : "A shot can only open like one before it" }),
          k > 0 && s && keyNo(x) - 1 < k ? el("button", { text: "Add", title: `Open this shot like shot ${keyNo(x)}`, onclick: () => putKey(s.id, [b.id]) }) : null));
      }
      // a variant's own name means nothing to H3 where the words don't name its card: offered, never guessed ("night")
      for (const v of bars) {
        const base = v.of && baseOf(v), said_ = unquoted(b, cards);
        if (!base || base === v || !v.name || !base.name || P.cards.some((x) => !x.of && x.name === v.name) || !nameIn(v, "i").test(said_) || nameIn(base, "i").test(said_)) continue;
        list.append(el("div", { class: "row sm away" }, el("span", { class: v.kind === "place" ? "note" : "note warn", text: `${v.name} is sent here as a plain word` }),
          el("button", { text: `Mean ${base.name}`, title: `Writes ${base.name} in its place`, onclick: () => edit(() => {   // what is in quotes stays as it is
            b.text = b.text.split(/("[^"\n]+"|“[^”\n]+”)/).map((t, k) => (k % 2 ? t : t.replace(nameIn(v, "gi"), base.name))).join(""); }) })));
      }
      for (const c of bars) if (c.kind === "video" && c.name && nameIn(c, "i").test(unquoted(b, cards))) list.append(el("div", { class: "row sm away" }, el("span", { class: "note warn", text: `${c.name} is sent here as a plain word` }),
        el("button", { text: "Mean the video", title: `Writes it as {${c.name}}`, onclick: () => edit(() => { b.text = b.text.replace(nameIn(c, "gi"), `{${c.name}}`); }) })));
      for (const c of cutsOf(b)) if (!c.ok) list.append(el("div", { class: "note warn", text: `The cut at ${c.t} s isn't made: the shot is ${secs(onScreen(b))} long. Give it a time inside the shot.` }));
      for (const c of bars) {
        const n = nameHere(bars, c), more = looksMenu(c, ref, bars), still = c.kind === "place" && heldStill(b, bars) === c;
        chips.append(chip(c, still ? { more, held: true } : !info.unnamed.includes(c) || !oneLine(b.text) ? { more } : info.set.includes(c) ? { more, tip: "Not named in your words, so H3 is told the scene is set there." }
          : { more, warn: true, tip: `Your words don't say “${n}”, so H3 isn't told which part it plays. Write “${n}” where you mean it.` }));
      }
      if (keyed(b)) chips.append(keyChip(b));
      else if (!bars.length) chips.append(el("div", { class: "note", text: "No cards on it. Drag one onto it from the left, or write its name." }));
    };
    let was = namesAt(b, ref), later = 0;
    const show = () => { drawBin(); drawTimeline(); drawViewer(); if (ta.isConnected) { paint(); moved(); } else if (!$("#insp").contains(document.activeElement)) drawInspector(); };
    const look = (caret) => {   // the cards whose names came or went
      const had = plan.error, on = barsAt(ref), r = typedIn(b, ref, was, caret);
      was = { text: b.text || "", names: r.names };
      if (r.moved) { tidy(); changed(); show(); flyCards(ref, on); if (r.put.length) tooMany(r.put, had); }
      clearTimeout(later); if (r.wait) later = setTimeout(rested, 500);
    };
    const rested = () => { if (blockOf(ref) !== b) return; if (pressed) { later = setTimeout(rested, 200); return; } look(null); };   // a name at the very end of what is typed
    const tooMany = async (put, had) => {   // more than H3 takes there: they don't go on, as with a card dropped on it
      const n = planSeq + 1; await replanNow();
      if (blockOf(ref) !== b) return;
      if (planSeq !== n) { setTimeout(() => tooMany(put, had), 400); return; }   // typed on meanwhile
      if (!plan.error || had) return;
      const why = plan.error, on = barsAt(ref); for (const c of put) takeOff(c, ref);
      tidy(); changed(); show(); flyCards(ref, on); planSaid = false; say("Not done: " + why, true);
    };
    const typed = ta.oninput; ta.oninput = () => { typed(); look(ta.selectionStart === ta.selectionEnd ? ta.selectionStart : null); paint(); };
    ta.onscroll = () => { back.scrollTop = ta.scrollTop; };
    paint();
    return [hl, list, chips, heard];
  }
  // what the film is: its cards' names coloured in, and typed or deleted they move the cards on every shot (filmOn)
  function aboutBox(placeholder) {
    const back = el("div", { class: "back" }), ta = lineBox(P, "about", placeholder), list = el("div", { class: "said" }), film = P;
    const hl = el("div", { class: "hl" }, back, ta), ahead = nameAhead(ta, back, () => saidNames(P.cards), () => look(null));
    const paint = () => {
      const rx = nameRx(P.cards), esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const mark = (x) => { const c = meantBy(P.cards, x) || nameBase(x.toLowerCase()), hue = colOf(c); return `<mark class="${c.kind}"${hue ? ` style="background:${hue}55"` : ""}>${esc(x)}</mark>`; };
      back.innerHTML = (P.about || "").split(QUOTED).map((t, k) => (k % 2 || !rx ? esc(t) : t.split(rx).map((x, i) => (i % 2 ? mark(x) : esc(x))).join(""))).join("") + "\n "; ahead();
      list.textContent = "";
      for (const [c, name] of filmNames()) {
        const off = P.shots.filter((s) => !lookOn(c, sref(s))); if (!off.length) continue;
        list.append(el("div", { class: "row sm away" }, el("span", { class: "note", text: `${c.name} isn't on ${off.length === P.shots.length ? "any shot" : off.length === 1 ? `shot ${P.shots.indexOf(off[0]) + 1}` : `${off.length} shots`}` }),
          el("button", { text: "Add", title: `Put ${c.name} on every shot`, onclick: () => guarded(() => { filmOn(c, name); }) })));
      }
    };
    let was = namesAt({ text: P.about }, "film"), later = 0;
    const inView = () => { const sc = $("#tlscroll").getBoundingClientRect(), hd = $("#tlhead").getBoundingClientRect(); return blockList().find((r) => { const n = $(`#track .blk[data-ref="${r}"]`), k = n && n.getBoundingClientRect(); return k && k.right > hd.right + 20 && k.left < sc.right - 20; }); };
    const show = () => { drawBin(); drawTimeline(); drawViewer(); if (ta.isConnected) paint(); else if (!$("#insp").contains(document.activeElement)) drawInspector(); };
    const look = (caret) => {
      const t = P.about || "", n = namesNow(t, was, caret), bases = (xs) => new Set([...xs].map(nameBase).filter(Boolean)), had = bases(was.names), now = bases(n.names);
      const seen = inView(), on = seen ? barsAt(seen) : null, err = plan.error, uses = JSON.stringify(P.uses); let put = false, moved = false;
      if (!(P.scene || "").trim()) {
        if (pref["sb.nameoff"] !== false) for (const c of had) if (!now.has(c)) moved = filmOff(c) || moved;
        for (const x of n.names) { const c = nameBase(x); if (c && !had.has(c)) put = filmOn(c, x) || put; }
      }
      was = { text: t, names: n.names }; namedAt.set("film", was);
      if (put || moved) { tidy(); changed(); show(); if (seen) flyCards(seen, on, true); }
      if (put && !err) tooMany(uses, JSON.stringify(P.uses));
      clearTimeout(later); if (n.wait) later = setTimeout(rested, 500);
    };
    const rested = () => { if (P !== film) return; if (pressed) { later = setTimeout(rested, 200); return; } look(null); };
    const tooMany = async (before, after) => {   // more than H3 takes on some shot: they don't go on, as with a card dropped on it
      const n = planSeq + 1; await replanNow();
      if (P !== film || JSON.stringify(P.uses) !== after) return;
      if (planSeq !== n) { setTimeout(() => tooMany(before, after), 400); return; }
      if (!plan.error) return;
      const why = plan.error; P.uses = JSON.parse(before); tidy(); changed(); show(); planSaid = false; say("Not done: " + why, true);
    };
    const typed = ta.oninput; ta.oninput = () => { typed(); drawSent(); look(ta.selectionStart === ta.selectionEnd ? ta.selectionStart : null); paint(); };
    ta.onscroll = () => { back.scrollTop = ta.scrollTop; };
    paint();
    return [hl, list];
  }
  // a card with variants, on a block: the list that swaps it there for another of them
  function looksMenu(c, ref, bars) {
    const base = baseOf(c), all = isSubject(c) ? [base, ...P.cards.filter((v) => v.of === base.id)] : [];
    const flow = ref[0] === "j", u = c.kind === "place" && placePic(c) ? usesOn(ref, c.id)[0] : null, now = u && (flow && !u.own ? null : framingOf(u));
    const ways = !u ? [] : [["that exact framing", "frame"], ["somewhere to stage shots in", "stage"], ...(flow ? [["as the shots beside it", null]] : [])].map(([t, v]) => [t + (v === now ? " ✓" : ""), () => { if (v !== now) setFramingHere(c, ref, v); }]);
    if (all.length < 2 && !ways.length) return null;
    return (btn) => popMenu(btn, (all.length < 2 ? [] : all).filter((v) => v === c || !bars.includes(v)).map((v) => [cardName(v) + (v === c ? " ✓" : ""), () => { if (v !== c) swapLook(c, ref, v); }, { dot: colOf(v) || kindHex(v.kind) }]).concat(ways));
  }
  // who the words have humming, laughing and so on: someone named, or meant by "she", ahead of the sound
  const SOUNDS = /\b(?:hums?|humming|sings?|singing|laughs?|laughing|sighs?|sighing|cry|cries|crying|screams?|screaming)\b/i;
  function soundMakers(b, cards) {
    const ppl = people(cards), out = new Set();
    for (const s of flat(unquoted(b, cards), cards).split(/[.!?;\n]+/)) {
      const m = SOUNDS.exec(s); if (!m) continue;
      const ahead = s.slice(0, m.index), pr = /\b(she|he|they)\b/i.exec(ahead);
      let who = subjectIn(cards, ppl, ahead);
      if (!who && pr) { const fit = ppl.filter((p) => (p.pron || "she") === pr[1].toLowerCase()); who = fit.length === 1 ? fit[0] : ppl.length === 1 ? ppl[0] : null; }
      if (!who && !ahead.trim()) who = subjectIn(cards, ppl, s.slice(m.index), true);   // "Laughing, zara turns"
      if (who) out.add(who);
    }
    return out;
  }
  // a voice on their card, or on the variant of them that is on: typed, a sample, or a RefMod
  const hasVoice = (cards, p) => [realOf(p), ...ownLook(cards, p)].some((c) => oneLine(c.voiceNote) || c.voice || voiceMod(c));
  // the recording that is the sound here, made an overlay: on every shot its bar is on
  async function songUnder(uses) {
    const u = uses.find((x) => (cardOf(x.card) || {}).kind === "sound" && howOf(x) === "copy"); if (!u) return;
    const pos = posMap(), sung = blockList().some((r) => { if (pos.get(r) < pos.get(u.a) || pos.get(r) > pos.get(u.b)) return false;
      const b = blockOf(r), cs = onAtRef(r); return !!sungText(b, cs) || quotes(b, cs).some((q) => q.sing); });
    if (sung && !await ask("The song becomes an overlay on every shot it is on, so no one sings to it on any of them.", { yes: "Overlay the song" })) return;
    edit(() => setUse(u, "under"));
  }
  // a length as typed, in frames: as Settings prints it, or plain seconds (frames, where Settings shows frames), or with s or f
  function typedLen(text) {
    const t = text.trim().toLowerCase().replace(",", "."); let m;
    if ((m = /^(\d+(?:\.\d*)?|\.\d+)\s*(s|secs?|seconds?|f|frames?)?$/.exec(t))) {
      const inF = m[2] ? m[2][0] === "f" : pref["sb.time"] === "f" && !m[1].includes(".");
      return { f: inF ? +m[1] : +m[1] * FPS, secs: !inF };
    }
    if ((m = /^(?:(\d+):)?(\d\d?):(\d\d?):(\d\d?)$/.exec(t))) return { f: (((+m[1] || 0) * 60 + +m[2]) * 60 + +m[3]) * FPS + +m[4] };
    return null;
  }
  function lenRow(b) {   // its length on screen, in H3's steps
    const base = rawOn(b), n = onScreen(b), can = (d) => fits(() => { b.len = base + 17 * d; b.trim = null; });
    const step = (d) => edit(() => { b.len = base + 17 * d; b.trim = null; });   // a new length is a new shot: untrimmed
    const box = el("input", { type: "text", value: secs(base), title: "Type the length, then press Enter" });
    box.onchange = () => {   // to the nearest length H3 can make
      const want = typedLen(box.value); if (!want) { box.value = secs(base); return; }
      const lead_ = b.frames - base;   // what it renders beside its own length
      let k = Math.max(Math.ceil((GRID[0] - lead_ - base) / 17), Math.min(Math.floor((GRID[GRID.length - 1] - lead_ - base) / 17), Math.round((want.f - base) / 17)));
      while (k && !can(k)) k -= Math.sign(k);
      const got = base + 17 * k, off = want.secs ? (got / FPS).toFixed(1) !== (want.f / FPS).toFixed(1) : got !== Math.round(want.f);
      if (k) step(k); else box.value = secs(base);
      if (off) say(`${secs(got)} is the nearest H3 can make.`);
    };
    box.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") box.value = secs(base); if (e.key === "Enter" || e.key === "Escape") box.blur(); };
    return prow("Length", el("div", { class: "len" }, el("button", { text: "−", disabled: !can(-1), onclick: () => step(-1) }),
      el("span", {}, box, pref["sb.time"] === "f" ? null : el("i", { text: `${base} frames` }), n !== base ? el("i", { text: `${secs(n)} on screen` }) : null), el("button", { text: "+", disabled: !can(1), onclick: () => step(1) })), { cls: "lenrow" });
  }
  const SPEEDS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  function volumeRow(b) {   // in dB, or muted: done after rendering, on any shot or flow
    const row = slider("Volume", { min: -30, max: 12, step: 1, value: +b.vol || 0, rest: 0, disabled: !!b.mute, fmt: (v) => `${v > 0 ? "+" : ""}${v} dB`, set: (v) => edit(() => { b.vol = +v || null; }) });
    row.querySelector(".pc").append(el("button", { class: "mute" + (b.mute ? " on" : ""), text: "Mute", onclick: () => edit(() => { b.mute = !b.mute || null; }) }));
    return row;
  }
  // nothing heard on these blocks but what is put on them: H3 is kept from making any sound there (the engine's "copied only")
  const hushTick = (bs) => tk("No sound from H3", bs.every((b) => b.hush), (on) => edit(() => { for (const b of bs) { if (on) b.hush = true; else delete b.hush; } }),
    { tier: 1, tip: "You only hear your own sound files here. It's silent where none of them plays." });
  function editsRow(b) {   // the fades, freezes and dissolve set by dragging on the timeline, each to take off
    const [fi, fo] = fadeOf(b), [z1, z2] = frz(b), d = disOf(b), rows = [];
    const row = (what, n, off) => rows.push(el("div", { class: "row sm edrow" }, el("span", { class: "grow", text: `${what} · ${n} frames · ${secs(n)}` }), ibtn("✕", "Take it off", () => edit(off))));
    if (fi) row("Fade in", fi, () => { b.fade = fo ? [0, fo] : null; });
    if (fo) row("Fade out", fo, () => { b.fade = fi ? [fi, 0] : null; });
    if (z1) row("Holds its first frame", z1, () => { b.frz = z2 ? [0, z2] : null; });
    if (z2) row("Holds its last frame", z2, () => { b.frz = z1 ? [z1, 0] : null; });
    if (d) row("Dissolve from the shot before", d, () => { b.dis = null; });
    return rows;
  }
  function takesRow(ref) {
    const ts = takesOf(ref), row = el("div", { class: "takes" });
    row.append(el("button", { class: "go", text: ref[0] === "s" ? "Render this shot" : "Render this bridge", disabled: !!job, onclick: () => render(ref) }));
    ts.forEach((t, k) => row.append(el("button", { class: P.picks[ref] === t.id ? "on" : "", text: t.label ? `${k + 1} · ${t.label}` : String(k + 1), title: "Show this take" + (t.sig === sigs.get(ref) ? "" : " (made from different words, length or settings)"),
      onclick: () => pickTake(ref, t) })));
    row.append(el("button", { text: "New take", disabled: !!job, title: "Render a new take", onclick: () => rollTakes(ref, 1, true) }));
    row.append(el("button", { text: `Roll ${rollN()}`, disabled: !!job, title: `Render ${rollN()} new takes`, onclick: () => rollTakes(ref, rollN()) }));
    if (picked(ref)) {
      const scope = scopeOf(ref), ok = canFinish(scope), done = !!finOf(ref);
      row.append(el("button", { text: "Upscale this take", disabled: !ok || done, title: done ? "It is upscaled" : ok ? "Upscale this take" + (scope.length > 1 ? ", with the clips its run brings along" : "") : job ? "" : "Render it, and the clips its run brings along, first",
        onclick: () => finishOne(ref) }));
    }
    const loopFlow = ref === jref(P.shots[P.shots.length - 1]);
    row.append(el("button", { "data-tier": 3, text: "Compare", disabled: !!job || loopFlow, title: loopFlow ? "The bridge back into shot 1 renders with the whole film" : "Render this clip once for each value of one setting, on its seed", onclick: () => compareDialog(ref) }));
    const t = picked(ref);
    if (t && t.run) row.append(el("a", { "data-tier": 3, class: "sm", href: `/h3royale?run=${t.run}`, target: "_blank", text: "Open its run", title: "This take's run on the results page" }));
    if (picked(ref) && ts.length) row.append(ibtn("✕", "Delete the take shown", () => dropTake(ref), { cls: "takex" }));
    return row;
  }
  const pickTake = (ref, t) => edit(() => {
    P.picks[ref] = t.id; const b = blockOf(ref); if (!t.snap) return;
    const { on, skip, v, trim, ...was } = t.snap;   // the block as it was for that take; its length and holds only where they still fit (what is done after rendering stays)
    const put = () => { Object.assign(b, b.kind ? { hin: 5, hout: 5, drop: 0, auto: null, ends: "both" } : {}, was); if (v !== 2) b.len = b.frames - (b.kind ? armIn(b) + armOut(b) : lead(b)); };
    if (fits(put)) put(); else Object.assign(b, { seed: was.seed, text: was.text }, ...["own", "keystone", "pins"].filter((k) => k in was).map((k) => ({ [k]: was[k] })));
    if (t.set) setVals(b, t.set);   // a compared take: its values become the block's own
    if (!isFlow(b)) keySane(b);
  });
  function dropTake(ref) {
    const t = picked(ref); if (!t) return;
    P.takes[ref] = takesOf(ref).filter((x) => x.id !== t.id);
    P.picks[ref] = (P.takes[ref][P.takes[ref].length - 1] || {}).id || null;
    const used = new Set(Object.values(P.takes).flat().flatMap((x) => [x.file, x.fin && x.fin.file]));   // a copied shot shares its takes' files
    dropFiles([t.file, ...(t.fin ? [t.fin.file] : [])].filter((f) => !used.has(f)));
    save(); draw();
  }
  // ---- what a block is sent, each part tinted by where it came from: its own words, a card's, the film's layout, or a
  // sentence the page writes. A part the page writes can be changed in full, on this block or in the whole film, and
  // the block can be sent as written. Hovering a part lights up where it came from; a click goes there
  const PART_NAMES = { def: "definition line", keep: "keep line", open: "framing line", openkeep: "framing keep line", voice: "voice sentence", voicedef: "voice definition", voicekeep: "voice keep line",
                       heard: "name where they are only heard", media: "lines", mediakeep: "keep line", sum: "summary line", bed: "soundscape line" };
  const SAY_NAMES = { "say:stop": "“stops talking”", "say:lips": "“lips remain completely closed”", "say:scene": "“The scene is set in”", "say:frame": "“A static, locked-off view of”", "say:quiet": "“mouths stay closed”",
                      task: "the task label", nomusic: "“N/A” for no music" };
  const cardFromName = (n) => (plan.names && plan.names.get(n)) || P.cards.find((c) => cardName(c) === n) || null;
  function partName(pid) {
    if (SAY_NAMES[pid]) return SAY_NAMES[pid];
    const i = pid.indexOf(":"), k = pid.slice(0, i), n = pid.slice(i + 1), c = cardFromName(n);
    return `${c ? cardName(c) : n}'s ${PART_NAMES[k] || k}`;
  }
  // words written in a block's own numbers, in the film's: <Subject 2> as the card's {name}, <Picture 1> as the
  // film's picture it is, so they mean the same wherever they go (the engine numbers them again for each block)
  function toFilmTerms(t, ref) {
    const p = plan.pieces[plan.refs.indexOf(ref)] || {}, pics = (p.media || []).filter((m) => /^picture_/.test(m)).map((m) => +m.slice(8)), subj = p.subjects || {};
    return t.replace(/<Subject (\d+)>/g, (m, n) => (subj[n] ? `{${subj[n]}}` : m)).replace(/<Picture (\d+)>/g, (m, n) => (pics[n - 1] ? `<Picture ${pics[n - 1]}>` : m));
  }
  function lightPart(pid, c, on) {
    for (const e of document.querySelectorAll(`#sentpre [data-pid="${pid}"]`)) e.classList.toggle("hi", on);
    if (c) { const e = $(`#bin .card[data-id="${c.id}"]`) || $(`#bin .card[data-id="${c.of}"]`); if (e) e.classList.toggle("lit", on); }
    if (pid === "words") { const t = $('#insp textarea[data-k="text"]'); if (t) t.classList.toggle("lit", on); }
  }
  function partSpan(pid, ref, changed) {
    const i = pid.indexOf(":"), k = i < 0 ? pid : pid.slice(0, i), n = pid.slice(i + 1);
    const c = k === "card" || k === "move" ? cardFromName(n) : null, kind = pid === "words" || pid === "prompt" ? "you" : c || k === "card" || k === "move" ? "card" : "page";
    const fixed = k === "fmt";   // H3's own form for something typed in the words: changed there
    const what = pid === "words" ? `Your words in this ${ref[0] === "s" ? "shot" : "bridge"}` : pid === "prompt" ? "Sent as written" : kind === "card" ? `From the card ${c ? cardName(c) : n}`
      : fixed ? "Written by the page from your words: a cut, in H3's form" : `Written by the page: ${partName(pid)}${changed ? ", changed by hand" : ""}`;
    const s = el("span", { class: `sv-${kind}${changed ? " sv-changed" : ""}`, "data-pid": pid, title: what + ((kind === "page" && !fixed) || pid === "prompt" ? ". Click to change it" : ""),
      style: c ? `background-color:${colOf(c) || kindHex(c.kind)}38` : null });
    s._card = c;
    s.onclick = (e) => {
      e.stopPropagation();
      if (pid === "words") { const t = $('#insp textarea[data-k="text"]'); if (t) t.focus(); }
      else if (c) select("card", c.id);
      else if (pid === "prompt") asWritten(ref);
      else if (fixed) { const t = $('#insp textarea[data-k="text"]'); if (t) t.focus(); }
      else if (kind === "page") partDialog(ref, pid, s.textContent);
    };
    return s;
  }
  function markedDOM(t, ref) {   // the engine's marks (storyboard.mk) as tinted spans; what isn't marked is the film's layout
    const root = el("span", { class: "sv-layout", title: "H3's own layout" }), stack = [root], own = partsOf(blockOf(ref));
    let i = 0, buf = "";
    const flush = () => { if (buf) { stack[stack.length - 1].append(buf); buf = ""; } };
    while (i < t.length) {
      const ch = t[i];
      if (ch === "\ue000") {
        flush(); const j = t.indexOf("\ue001", i), pid = [...t.slice(i + 1, j)].map((x) => String.fromCharCode(x.charCodeAt(0) - 0xE100)).join("");
        const sp = partSpan(pid, ref, pid in own || (pid === "prompt")); stack[stack.length - 1].append(sp); stack.push(sp); i = j + 1; continue;
      }
      if (ch === "\ue002") { flush(); if (stack.length > 1) stack.pop(); i++; continue; }
      if (ch !== "\ue003") buf += ch;
      i++;
    }
    flush();
    // a part that is whole lines is a block of its own, the lines of one source one block (no break between them)
    const kids = [...root.childNodes], whole = (k) => { const a = kids[k - 1], z = kids[k + 1];
      return (!a || (a.nodeType === 3 && /\n$/.test(a.data))) && (!z || (z.nodeType === 3 && /^\n/.test(z.data))); };
    kids.forEach((n, k) => { if (n.nodeType === 1 && whole(k)) n.classList.add("svl"); });
    for (let k = 1; k < kids.length - 1; k++) {   // the line break between two blocks is the blocks' own
      const n = kids[k], a = kids[k - 1], z = kids[k + 1];
      if (n.nodeType === 3 && a.nodeType === 1 && a.classList.contains("svl") && /^\n/.test(n.data)) n.data = n.data.slice(1);
      if (n.nodeType === 3 && z.nodeType === 1 && z.classList.contains("svl") && /\n$/.test(n.data)) n.data = n.data.slice(0, -1);
      if (n.nodeType === 3 && !n.data && a.nodeType === 1 && z.nodeType === 1 && a.dataset.pid === z.dataset.pid && a.classList.contains("svl") && z.classList.contains("svl")) {
        a.append("\n", ...z.childNodes); z.remove(); kids[k + 1] = a; }   // the same source on the next line: one block
    }
    return root;
  }
  // hovering: the part under the pointer and where it came from lit up; crossing the space between two lines or two
  // parts keeps it a moment, so it doesn't flicker
  function hoverParts(sv) {
    let cur = null, off = 0;
    const set = (n) => { clearTimeout(off); if (n === cur) return; if (cur) lightPart(cur.dataset.pid, cur._card, false); cur = n; if (n) lightPart(n.dataset.pid, n._card, true); };
    sv.onmouseover = (e) => { const n = e.target.closest && e.target.closest("[data-pid]"); if (n) set(n); else { clearTimeout(off); off = setTimeout(() => set(null), 160); } };
    sv.onmouseleave = () => set(null);
  }
  function partDialog(ref, pid, cur) {   // a part the page writes, changed on this block or in the whole film
    const b = blockOf(ref), ta = el("textarea", { class: "partta", placeholder: "Empty: left out" }); ta.value = cur;
    const put = (film) => { const v = toFilmTerms(ta.value.trim(), ref); closeDialog();
      edit(() => { if (film) { P.parts = Object.assign({}, P.parts, { [pid]: v }); if (b.parts) delete b.parts[pid]; } else b.parts = Object.assign({}, b.parts, { [pid]: v }); }); };
    dialog(dlgHead("Change " + partName(pid)), el("div", { class: "note dnote", text: "Change the words, or empty the box to leave it out." }), ta,
      dlgFoot(null, el("button", { text: "In the whole film", onclick: () => put(true) }), el("button", { class: "go", text: ref[0] === "s" ? "On this shot" : "On this bridge", onclick: () => put(false) })));
    ta.focus();
  }
  function asWritten(ref) {   // the whole block sent exactly as written
    const b = blockOf(ref), p = plan.pieces[plan.refs.indexOf(ref)] || {}, ta = el("textarea", { class: "aswta" }); ta.value = p.prompt || "";
    dialog(dlgHead("Send it as written"), el("div", { class: "note dnote", text: `Write what this ${ref[0] === "s" ? "shot" : "bridge"} is sent, exactly as H3 will get it.` }), ta,
      dlgFoot(null, el("button", { class: "go", text: "Save", onclick: () => { const v = toFilmTerms(ta.value.trim(), ref); closeDialog(); edit(() => { b.prompt = v; }); } })));
    ta.focus();
  }
  // asked for every time a render says how far it is: what is in it is only put there again when it is something else, and it
  // is left scrolled where it was. sentAt: that, from a panel drawn anew: { ref, top, panel }
  let sentAt = null;
  function fillSent() {
    const box = $("#sentpre"); if (!box || sel.ids.length !== 1) return;
    const ref = sel.ids[0], k = plan.refs.indexOf(ref), p = plan.pieces[k], pre = el("div");
    if (plan.error) pre.append(el("div", { class: "note warn", text: plan.error }));
    else if (!p) pre.append(el("div", { class: "note", text: sel.type === "join" ? "A cut sends nothing: the next shot simply starts." : "…" }));
    else {
      const pics = (p.media || []).filter((m) => /^picture_/.test(m)).map((m, n) => `<Picture ${n + 1}> = ${refFile(plan.pics[+m.slice(8) - 1] || m).split("/").pop()}`);
      const V = plan.vids || [], nT = V.filter((v) => v.snd).length, base = (f) => refFile(f).split("/").pop(), tk = (n) => V.slice(0, n).filter((v) => v.snd).length;
      const snds = (p.media || []).filter((m) => /^clip_/.test(m)).map((m) => `<Video ${m.slice(5)}> = ${base(V[+m.slice(5) - 1].file)}`)
        .concat((p.media || []).filter((m) => /^track_/.test(m)).map((m) => `<Audio ${tk(+m.slice(6))}> = the sound of ${base(V[+m.slice(6) - 1].file)}`))
        .concat((p.media || []).filter((m) => /^sound_/.test(m)).map((m) => `<Audio ${nT + +m.slice(6)}> = ${base(plan.sounds[+m.slice(6) - 1] || m)}`))
        .concat(onAtRef(sel.ids[0]).uses.filter((u) => timed(u) && cardOf(u.card).file && (cardOf(u.card).kind === "sound" ? howOf(u) !== "roll" : keepsSound(u))).map((u) => { const e = (plan.entryOf || new Map()).get(u.id), n = e && e.n ? (cardOf(u.card).kind === "sound" ? e.n : tk(e.n)) : 0;
          return howOf(u) === "under" ? `Mixed in afterwards, H3 doesn't hear it: ${base(cardOf(u.card).file)}` : `Its sound is the recording${n && !(p.copy && p.copy[0].audio !== n) ? `, <Audio ${n}>` : ""}: ${base(cardOf(u.card).file)}`; }))
        .concat(sel.ids[0][0] === "s" && carriesOnAt(shotOf(sel.ids[0])) ? [`Starts on the last ${carryTail(shotOf(sel.ids[0]))} frames of ${base(carriesOnAt(shotOf(sel.ids[0])).c.file)}`] : [])
        .concat((p.refmods || []).map(([n, ch, w, tag]) => `${tag} = the RefMod ${n}'s ${ch}${w !== 1 ? `, at ${w}` : ""}`));
      pre.append(el("div", { class: "svkey" }, ...[["you", "your words"], ["card", "a card"], ["layout", "the film's layout"], ["page", "written by the page"]].map(([k, t]) => el("span", { class: "sv-" + k, text: t }))),
        el("div", { class: "sv" }, p.marked ? markedDOM(p.marked, ref) : p.prompt || "(no words)"),
        el("div", { class: "note svmedia", text: (pics.length ? pics.join("\n") : "No pictures.") + (snds.length ? "\n" + snds.join("\n") : "") }));
      hoverParts($(".sv", pre));
      const b = blockOf(ref);
      if (!basic() && b && b.prompt == null) pre.append(el("div", { class: "svfoot" }, el("button", { text: "Send it as written", onclick: () => asWritten(ref) })));
    }
    const html = pre.innerHTML;   // against what was put there, not what is there now: a part under the mouse is lit
    if (box._put !== html) { const top = box.scrollTop, panel = $("#insp").scrollTop; box.replaceChildren(...pre.childNodes); box._put = html; box.scrollTop = top; $("#insp").scrollTop = panel; }
    if (sentAt && sentAt.ref === ref) { box.scrollTop = sentAt.top; $("#insp").scrollTop = sentAt.panel; }
    sentAt = null;
  }
  // basic: a panel's advanced and expert controls (marked data-tier 2 or 3) moved, in order, into one Advanced fold at
  // its bottom; key: which kind of panel, so the fold stays as it was left when the panel is drawn again
  function advFold(box, key, kids) {
    if (!basic()) return null;
    const top = (e) => { for (let p = e.parentElement; p && p !== box; p = p.parentElement) if (+p.dataset.tier >= 2) return false; return true; };
    const xs = kids || [...box.querySelectorAll("[data-tier]")].filter((e) => +e.dataset.tier >= 2 && top(e));
    if (!xs.length && !kids) return null;
    const d = el("details", { class: "sec adv" }, el("summary", {}, el("span", { class: "st", text: "Advanced" })), ...xs);
    d.open = !!(lay.adv && lay.adv[key]);
    d.ontoggle = () => { lay.adv = Object.assign({}, lay.adv, { [key]: d.open }); keepLay(); };
    box.append(d);
    return d;
  }
  // something set with an advanced control, in basic: in sight with a way to put it back
  const backBtn = (fn) => (basic() ? el("button", { text: "Put back", style: "margin-left:6px", onclick: () => edit(fn) }) : null);
  // what there is to fill in on a card, in the details panel's order: [what it is about, its controls ...]. inLib: a card
  // of the library's; use: shown under one of its bars; making: in the window a card is made in
  function cardParts(c, { inLib, use, parent, making }) {
    const out = [], put = (k, ...els) => out.push([k, ...els.filter(Boolean)]);
    const textBox = (key, ph, o = {}) => (o.tag === "input" ? lineBox(c, key, ph) : field(c, key, "textarea", { placeholder: ph }));
    const cf = (caption, control, o = {}) => fld(caption, control, Object.assign({ cls: "cf" }, o));
    if (isLora(c)) put("file", loraPanel(c));
    else if (isWords(c)) {
      const [cap, ph, tip] = { look: ["Look", "Describe the look of every shot it is on: cold blue light, wet boards, handheld"],
                               camera: ["How it's filmed", "Describe the lens, the film stock, a rule for every shot it is on: Shot on 35mm film with a wide-angle lens.", "It goes in with the look."],
                               summary: ["Summary", "Say what this stretch of the film is, in a sentence: A product keynote.", "It goes in H3's summary."],
                               soundscape: ["Soundscape", "Describe what it sounds like, sounds only: gulls, wind, water against the posts", "Sounds only: no voices, no speech."],
                               music: ["Music", "Describe the music laid over the scene: slow solo piano, sparse", "A shot with no music on it is told there is none."] }[c.kind];
      const box = cf(cap, textBox("is", ph), { tip });
      put("is", c.kind === "look" ? part("In the prompt", [making ? el("div", { class: "note", text: H3Cards.choice("look", "prompt") }) : null, box]) : box);
      if (c.kind === "camera") {
        const add = el("select", { class: "mvpick" }, el("option", { value: "", text: "Put in a ready-made move…" }), ...MOVES.map(([n, t]) => el("option", { value: t, text: n })));
        add.onchange = () => edit(() => { c.move = ((c.move || "").trim() + " " + add.value).trim(); });
        put("is", cf("Framing and movement", textBox("move", "The camera pushes in at slow speed toward zara."), { tip: "It opens the shot's words." }), add);
      }
      if (c.kind === "look") put("colour", colourPanel(c, !!making, making || inLib));
    } else if (isFile(c)) {
      const snd = c.kind === "sound", pk = () => pickFiles(c, c.kind), cm = () => fromComfy(kindOf(c.kind), false, (got) => applyFiles(c, c.kind, got));
      const md = !inLib && modFits(c) ? () => fromMods(snd ? "voice" : "video", (m) => (snd ? setVoice : setLook)(c, m)) : null, key = snd ? "vmod" : "mod";
      if (isMod(c)) {   // a RefMod in place of a file: its name, its strength, and a way to another source
        put("file", dropBox(el("div", {}, el("div", { class: "pics" }, modTile(c, key)), el("div", { class: "row cbtns" }, addBtn("Replace", pk, cm, { mod: md }))), cardFiles(c, c.kind)));
        if (fileMod(c)) put("file", modStrength(c, key));
      } else if (!c.file) put("file", addTile(snd ? "+ A recording: a song, a voice, a sound" : "+ A video", pk, cm, { wide: true, mod: md, drop: cardFiles(c, c.kind) }));
      else {
        const t = [+c.t0 || 0, +c.t1 || 0], cut = !snd && (c.crop || c.mirror);
        put("file", dropBox(el("div", {}, el("div", { class: "note", text: c.file.split("/").pop() + (c.dur ? ` · ${c.dur.toFixed(1)} s` : "") + (snd ? "" : c.hasAudio ? " · has sound" : " · no sound") }),
          el("div", { class: "row cbtns" }, el("button", { text: snd ? "Choose its part" : "Part, crop, mirror", onclick: () => trimCard(c) }), addBtn("Replace", pk, cm, { mod: md }))), cardFiles(c, c.kind)));
        if (t[0] || t[1] || cut) put("file", el("div", { class: "note", text: (t[0] || t[1] ? `It is handed ${clock(t[0])} to ${t[1] ? clock(t[1]) : "its end"}. ` : "") + (cut ? `It is ${[c.crop ? "cropped" : "", c.mirror ? "mirrored" : ""].filter(Boolean).join(" and ")}.` : "") }));
      }
      if (snd && !making && !inLib) put("spoken", spokenPart(c));
      if (!snd && !use && !(making && inLib)) put("file", vidShapeNote(c, (c.start || {}).use));
      if (!use && !inLib && !making && !P.uses.some((u) => u.card === c.id)) put("file", el("div", { class: "note", text: "Drag it onto a shot." }));
      if (!use) put("start", part(making ? "How it's used" : "When it's put on a shot", startFields(c), { tip: making ? null : "What its next bar starts as. Each bar can say otherwise for its own shots." }));
    } else if (c.kind === "picture") {
      const pk = () => pickFiles(c, "picture"), cm = () => fromComfy("picture", false, (got) => applyFiles(c, "picture", got));
      if ((c.pics || []).length) put("pics", el("div", { class: "pics" }, el("div", { class: "p" }, el("img", { src: picURL(c.pics[0], 240), title: "Crop, turn or size it", onclick: () => editPicture(c.pics[0], (r) => edit(() => { c.pics[0] = r; })) }),
        el("button", { text: "✕", title: "Remove this picture", onclick: () => edit(() => { c.pics = []; }) }))));
      else if (c.mod) { put("pics", el("div", { class: "pics" }, modTile(c, "mod"))); if (lookMod(c)) put("pics", modStrength(c, "mod")); }
      else put("pics", addTile("+ A picture H3 sees", pk, cm, { wide: true, drop: cardFiles(c, "picture"), mod: inLib ? null : () => fromMods("look", (m) => setLook(c, m)) }));
      const lv = el("select", { title: "How closely H3 is told to keep to it" }, ...LEVELS.map(([v, t]) => el("option", { value: v, text: t }))); lv.value = c.level || "weak_reference"; lv.onchange = () => edit(() => { c.level = lv.value; });
      const lvSet = !!c.level && c.level !== "weak_reference";
      put("is", cf("What it is", textBox("is", "Say what it is: the color palette for the cups")),
        cf("What to take from it", textBox("keep", "Say what to take from it: only its colors; the picture itself is never shown")),
        prow("H3 keeps", [lv, lvSet ? backBtn(() => { c.level = "weak_reference"; }) : null], { tier: lvSet ? null : 3 }));
    } else {   // a character, a place, a thing: what it is, its pictures, what to keep of them, how it is used, its voice
      const has = !!((c.pics || []).length || (c.clips || []).length || c.mod), heard = narratorCard(c);
      // a narrator is never sent with looks or pictures: they aren't asked for, and any there are stay, marked
      if (heard && (has || oneLine(c.is) || oneLine(c.keep))) {
        const seen = P.uses.some((u) => (u.card === c.id || (cardOf(u.card) || {}).of === c.id) && !heardUse(u));
        put("note", el("div", { class: "note warn", text: seen ? "Their looks and pictures go only to the shots where a bar puts them on screen." : "Their looks and pictures aren't sent: they are heard, not seen." }));
      }
      if (!heard || oneLine(c.is)) put("is", cf({ person: "Who this is", place: "What this place is", thing: "What this is" }[c.kind],
        textBox("is", (parent ? { person: "Describe them as they are now, in full: the woman in the red coat, drenched, hair flat", place: "Describe the place as it is now, in full: the wooden pier at night, wet from the rain, its lamps lit", thing: "Describe it as it is now, in full: the black electric guitar with white tribal graphics, its strings snapped" }
          : { person: "Describe them: a woman in a red coat", place: "Describe the place: a wooden pier at dusk", thing: "Describe it: a black electric guitar with white tribal graphics" })[c.kind]),
        { tip: "With a picture, “a woman” is sent as “the woman”: it means the one shown." }));
      const pk = () => pickFiles(c, "media"), cm = () => fromComfy("picture", true, (got) => applyFiles(c, "pics", got));
      const tip = "Pictures, or a video they are in (say which one they are under it: “the man in the blue shirt”).";
      const md = inLib || c.mod ? null : () => fromMods("look", (m) => setLook(c, m)), mk = c.kind === "place" && !makeOpen(c, making) && !["now", "wait"].includes(madeState(c)) ? makeTile(c, making, has) : null;
      if (!has) { if (!heard) put("pics", el("div", { class: mk ? "picsrc" : null }, addTile(parent ? `+ Its own pictures (none: the same as ${callIt(parent)}'s)` : { person: "+ Pictures of them, or a video they are in", place: "+ Pictures of the place", thing: "+ Pictures of it" }[c.kind], pk, cm, { wide: true, tip, mod: md, drop: cardFiles(c, "media") }), mk)); }
      else {
        const pics = el("div", { class: "pics" });
        (c.pics || []).forEach((f, k) => pics.append(el("div", { class: "p" }, el("img", { src: picURL(f, 240), title: "Crop, turn or size it", onclick: () => editPicture(f, (r) => edit(() => { c.pics[k] = r; })) }), el("button", { text: "✕", title: "Remove this picture", onclick: () => edit(() => { c.pics.splice(k, 1); }) }))));
        (c.clips || []).forEach((f, k) => pics.append(el("div", { class: "p" }, el("video", { src: viewURL(f), muted: true, preload: "metadata", title: refFile(f).split("/").pop() + ". Choose its part, crop or mirror it", style: clipLook(f), onclick: () => editClip(f, false, (r) => edit(() => { c.clips[k] = r; })) }), el("button", { text: "✕", title: "Remove this video", onclick: () => edit(() => { c.clips.splice(k, 1); }) }))));
        if (c.mod) pics.append(modTile(c, "mod"));
        if (!heard) pics.append(addTile("+", pk, cm, { tip, mod: md, drop: cardFiles(c, "media") }));
        if (mk) pics.append(mk);
        put("pics", dropBox(pics, cardFiles(c, "media")));
        if (lookMod(c)) put("pics", modStrength(c, "mod"));
      }
      if (c.kind === "place") put("pics", ...makeRows(c, making, inLib));
      if ((has || c.of) && (!heard || oneLine(c.keep) || c.level)) {
        const lv0 = c.of && !has ? "partially_preserved" : "fully_preserved";
        const lv = el("select", { title: "How strictly H3 is told to keep it" }, ...LEVELS.map(([v, t]) => el("option", { value: v, text: t }))); lv.value = c.level || lv0; lv.onchange = () => edit(() => { c.level = lv.value; });
        const lvSet = !!c.level && c.level !== lv0 && c.kind !== "person";
        put("keep", cf("Keep", textBox("keep", c.kind === "person" ? "Say what to keep from the pictures: her appearance and clothing" : "Say what to keep from the pictures. Empty: as shown", { tag: "input" })),
          prow("H3 keeps", [lv, lvSet ? backBtn(() => { delete c.level; }) : null], { tier: lvSet || c.kind === "person" ? null : 3 }));
      }
      if (c.kind === "place") put("used", prow("Used as", framingPick(c.framing || (parent && parent.framing) || "stage", c, (v) => { c.framing = v; }), { tip: "On the shots it is dragged onto. A bar can say otherwise for its own shots." }), making ? el("div", { class: "note", text: H3Cards.choice("place", c.framing || (parent && parent.framing) || "stage") }) : null, ...(use || (making && inLib) ? [] : [cutNote(c.framing || (parent && parent.framing) || "stage", c)]));
      if (c.kind === "person" && !c.of) {
        const they = el("select", {}, el("option", { value: "", text: "on screen" }), el("option", { value: "voice", text: "a narrator: heard, not seen" }));
        they.value = c.narrator ? "voice" : "";
        they.onchange = () => edit(() => { if (they.value) c.narrator = true; else delete c.narrator; });
        put("they", prow("They are", they, { tip: "In the whole film. A bar can say otherwise for its own shots." }));
      }
      if (c.kind === "person" && !c.of && heard) {   // which of H3's narrator voices: "Female / Male narrator voice"
        const pr = el("select", {}, ...[["she", "female"], ["he", "male"], ["they", "not said"]].map(([v, t]) => el("option", { value: v, text: t })));
        pr.value = c.pron || "she"; pr.onchange = () => edit(() => { c.pron = pr.value; });
        put("pron", prow("Narrator voice", pr));
      }
      if (c.kind === "person" && !c.of && !heard) {   // for the sentences the page writes about them: "Her mouth stays closed", "He stops talking."
        const pr = el("select", { "data-k": "pron" }, ...["she", "he", "they"].map((v) => el("option", { value: v, text: v })));
        pr.value = c.pron || "she"; pr.onchange = () => edit(() => { c.pron = pr.value; });
        put("pron", prow("Referred to as", pr, { tip: "For the sentences the page writes about them: “She stops talking.”" }));
      }
      if (c.kind === "person") {   // a voice: a sample, and anything to say about it. It goes along where they speak
        const v = [];
        if (c.voice) {
          v.push(el("div", { class: "row voice" }, el("audio", { src: viewURL(c.voice), controls: true }), el("button", { text: "Trim", title: "Choose the part of it H3 is handed", onclick: () => editClip(c.voice, true, (r) => edit(() => { c.voice = r; })) }),
            ibtn("✕", "Remove the voice sample", () => edit(() => { c.voice = null; }))));
          const vs = refSet(c.voice).trim; if (vs) v.push(el("div", { class: "note", text: `H3 is handed ${clock(vs.start)} to ${vs.end ? clock(vs.end) : "its end"}` }));
        } else if (c.vmod) { v.push(el("div", { class: "pics" }, modTile(c, "vmod"))); if (voiceMod(c)) v.push(modStrength(c, "vmod")); }
        else v.push(addTile("Provide a clear 4-6 second voice sample starting and ending on a pause.", () => pickFiles(c, "voice"), () => fromComfy("sound", false, (got) => applyFiles(c, "voice", got)),
          { wide: true, drop: cardFiles(c, "voice"), tip: parent ? `None: the same voice as ${callIt(parent)}'s.` : null, mod: inLib ? null : () => fromMods("voice", (m) => setVoice(c, m)) }));
        v.push(cf("Their voice", textBox("voiceNote", "Describe their voice: a hoarse voice with a Scottish accent", { tag: "input" })));
        put("voice", sec("card:voice", "Voice", v, { open: true, force: making }));
      }
    }
    return out;
  }
  let shownFor = null, freshT = 0;
  function drawInspector() {
    const box = $("#insp");
    const fold = (key) => advFold(box, key);
    if (sel.type === "key" && !keySrcs().some((s) => s.id === sel.ids[0])) sel = { type: null, ids: [] };
    if (!sel.type && box.querySelector(".setbody") && scrollKeep == null) scrollKeep = box.scrollTop;   // the film's panel drawn again: it stays where it was
    { const s = $("#sentpre"); if (s && sel.ids.length === 1 && sel.type + ":" + sel.ids[0] === shownFor) sentAt = { ref: sel.ids[0], top: s.scrollTop, panel: box.scrollTop }; }
    { const f = box.querySelector(".lutfind"); if (f && f === document.activeElement) lutType = true; }   // drawn again under someone going through the LUTs (a render came in)
    box.textContent = "";
    {   // what is selected changed: the panel comes in; drawn again for the same thing, it just changes
      const now = sel.type + ":" + sel.ids.join(",");
      if (now !== shownFor) { shownFor = now; shutLuts(); box.classList.add("fresh"); box.scrollTop = 0; clearTimeout(freshT); freshT = setTimeout(() => box.classList.remove("fresh"), 220); }
    }
    const one = sel.ids.length === 1 ? sel.ids[0] : null;
    if (sel.type) lastUp = { type: sel.type, ids: sel.ids.slice(), rows: [...rowSel] };
    drawTabs();
    if (!sel.type) { filmPanel(box); return; }
    if (sel.type === "key") { keyPanel(box, P.shots.find((s) => s.id === sel.ids[0])); return; }
    if (sel.type === "shot" && !one) {
      box.append(phead(`${sel.ids.length} shots`), el("div", { class: "note", text: "Drag a card onto one to put it on all. Delete removes them." }));
      const on = P.shots.filter((s) => sel.ids.includes(sref(s))), between = on.filter((s) => { const n = P.shots[P.shots.indexOf(s) + 1]; return n && on.includes(n) && s.join.kind === "flow"; }).map((s) => s.join);
      if (on.length) box.append(hushTick([...on, ...between]));   // the bridges between them too
      return;
    }
    if (sel.type === "join" && !one) {   // several joins at once
      const js = sel.ids.map(blockOf).filter(Boolean), fl = js.filter((j) => j.kind === "flow");
      const all = (key, opts, label) => {
        const vs = new Set(fl.map((j) => j[key])), x = el("select", {}, vs.size > 1 ? el("option", { value: "", text: "(different)" }) : null, ...opts.map(([v, t]) => el("option", { value: v, text: t })));
        x.value = vs.size > 1 ? "" : [...vs][0]; x.onchange = () => { if (x.value !== "") holdAll(fl, { [key]: key === "ends" ? x.value : +x.value }); };
        box.append(prow(label, x, { tier: 3 }));
      };
      box.append(phead(`${js.length} joins`), el("div", { class: "seg jseg" },
        ...[["flow", "Bridge"], ["cut", "Cut"]].map(([k, t]) => el("button", { class: js.every((j) => j.kind === k) ? "on" : "", text: t, onclick: () => edit(() => { for (const j of js) if (fits(() => { j.kind = k; })) { j.kind = k; derive(); } }) }))));
      if (fl.length && !basic()) {
        const x = el("select", {}, el("option", { value: "", text: "(each its own)" }), ...HOLDS.map(([v, t]) => el("option", { value: v, text: t })));
        x.onchange = () => { if (x.value) holdAll(fl, holdPatch(+x.value)); };
        box.append(prow("They join as", x, { tier: 3 }));
        all("ends", ENDS, "They overlap");
      }
      fold("joins");
      return;
    }
    if (sel.type === "shot" || sel.type === "join") {
      const ref = one, b = blockOf(ref), sh = shotOf(ref); if (!b) return;
      const n = P.shots.indexOf(sh) + 1, isShot = sel.type === "shot", [w, c] = STATE[stateOf(ref)];
      const isLoop = !isShot && n === P.shots.length, isCut = !isShot && !isLoop && b.kind === "cut";
      box.append(phead(upName(sel), { right: isCut ? null : el("span", { class: "state " + c, text: w }) }));
      if (isShot && gapWhy(sh)) box.append(el("div", { class: "note warn", text: (flowBefore(sh) || flowAfter(sh) ? "Kept for the bridges either side of it. " : inTime() ? `Kept so the shots after it stay in time with ${timeName()}. ` : "") + "Drop shots on it to fill it, or press Delete to close it up." }));
      if (isShot && sh.gap && isBlank(sh) && inTime()) box.append(blankActs(sh));
      if (isLoop) box.append(el("div", { class: "seg jseg" }, el("button", { class: "on", text: "Loop" }),
        el("button", { text: "End here", title: "The film ends on the last shot", onclick: () => { edit(() => { P.loop = false; }); select("shot", sref(sh)); } })));
      if (!isShot && !isLoop) {
        box.append(el("div", { class: "seg jseg" },
          el("button", { class: b.kind === "flow" ? "on" : "", text: "Bridge", title: "One shot runs into the next with no cut", disabled: b.kind !== "flow" && !fits(() => { b.kind = "flow"; }), onclick: () => edit(() => { b.kind = "flow"; }) }),
          el("button", { class: b.kind === "cut" ? "on" : "", text: "Cut", title: "The next shot simply starts", onclick: () => edit(() => { b.kind = "cut"; }) })));
        if (b.kind === "cut") {
          const B = P.shots[n], d = B ? disOf(B) : 0;
          box.append(prow("Dissolve", d ? [el("span", { class: "grow", text: `${d} frames · ${secs(d)}` }), ibtn("✕", "Remove the dissolve", () => edit(() => { B.dis = null; }))]
            : el("span", { class: "dim sm", text: "Drag the cut sideways on the timeline" })));
          return;
        }
      }
      const cardsHere = onAtRef(ref); let sungEl = null, ownEl = null;
      const svb = el("button", { class: lay.sentView ? "on" : "", text: "What it is sent", title: `What H3 gets for this ${isShot ? "shot" : "bridge"}, part by part`, onclick: () => { lay.sentView = !lay.sentView; keepLay(); drawInspector(); } });
      const [words, said, chips, heard] = wordsBox(b, ref, {
        moved: () => { const s = sungPart(b, ref, onAtRef(ref)) || el("span"), o = ownBox(b, ref, isShot); sungEl.replaceWith(s); ownEl.replaceWith(o); sungEl = s; ownEl = o; },
        placeholder: isShot ? "Say what happens: She walks to the end of the pier.\nWrite a card's name to put it on the shot (Tab finishes it), or drag it on. Words in quotes after “says” are spoken.\nNo one talks? Say so: “sits quietly”, “in silence”." : "Optional. Say what carries one shot into the next.",
        live: () => { const t = document.querySelector(`.blk[data-ref="${ref}"] .w`); if (t) t.textContent = b.text; } });
      box.append(fld(isShot ? "What happens" : "Across the bridge", words, { cls: "words", right: svb,
        tip: "Coloured = understood: a card's name, a spoken line. Words in quotation marks after “says” are spoken; after a spoken line the page adds “She stops talking.” where only one person speaks. If no one should talk, say so in the shot's own words (“sits quietly”, “in silence”), or give them something to do that makes a sound. Avoid “does not speak”." }), heard, said);
      box.append(chips);
      { const sung = sungPart(b, ref, cardsHere), late = tightAt().get(ref);
        box.append(sungEl = sung || el("span"));
        if (late) box.append(el("div", { class: "note warn", text: late })); }
      box.append(hushTick([b]));
      if (lay.sentView) { box.append(el("div", { id: "sentpre", class: "svbox" })); setTimeout(fillSent, 0); }
      const along = isShot && !job && besideOf(ref) ? scopeOf(ref).filter((r) => r === ref || stateOf(r) !== "ok") : [];
      box.append(part("Takes", [takesRow(ref), along.length > 2 ? el("div", { class: "note", text: `Renders ${along.length} clips: this one and everything before it.` }) : null]));
      box.append(lenRow(b));
      {   // done to the take once it is rendered
        const after = [volumeRow(b)];
        if (isShot && !flowBefore(b) && !flowAfter(b)) {   // trimmed in the film after rendering: the shot itself isn't made again
          const k0 = SPEEDS.indexOf(spd(b));
          after.push(slider("Speed", { min: 0, max: SPEEDS.length - 1, step: 1, value: k0 < 0 ? SPEEDS.indexOf(1) : k0, rest: SPEEDS.indexOf(1), fmt: (i) => `${SPEEDS[i]}x`,
            set: (i) => { const v = SPEEDS[i]; if (!fits(() => { b.speed = v === 1 ? null : v; })) { drawInspector(); return; } edit(() => { b.speed = v === 1 ? null : v; }); } }));
          after.push(tk("Backwards (silent)", !!b.rev, (on) => edit(() => { b.rev = on || null; })));
          const t = b.trim || [0, 0], full = b.frames - lead(b);
          const box2 = (k) => { const i = el("input", { type: "number", min: 0, step: 1 }); i.value = +t[k] || 0;
            i.onchange = () => { const v = Math.max(0, Math.round(+i.value || 0)), next = k ? [+t[0] || 0, v] : [v, +t[1] || 0];
              if (full - next[0] - next[1] < 5 || !fits(() => { b.trim = next; })) { i.value = +t[k] || 0; return; }
              edit(() => { b.trim = next[0] || next[1] ? next : null; }); };
            return el("label", { class: "mini" }, el("span", { text: k ? "end" : "start" }), i); };
          after.push(prow("Trim", [box2(0), box2(1), el("span", { class: "dim sm", text: `of ${full} frames` })], { tip: "Frames to cut off its start and its end", cls: "trimrow" }));
        }
        if (isShot) after.push(...editsRow(b));
        box.append(sec("blk:after", "After rendering", after, { open: true, tip: "Done to the take once it is rendered: none of it renders again. Fades: drag a shot's top corners on the timeline. Holding a frame: its bottom corners. A dissolve: drag a cut sideways." }));
      }
      if (!isShot && !KEYF() && !basic()) {   // the ways a flow joins its shots; another mix of amounts is set in its own settings (full only)
        const cur = HOLDS.find(([h]) => holdIs(b, h));
        const cut = (t) => { const i = t.indexOf(" ("); return i < 0 ? [t, null] : [t.slice(0, i), t.slice(i + 2).replace(/\)$/, "")]; };
        box.append(prow("Joins as", [el("div", { class: "seg" }, ...HOLDS.map(([h, t]) => el("button", { class: cur && cur[0] === h ? "on" : "", text: cut(t)[0], title: cut(t)[1],
          disabled: !fits(() => { Object.assign(b, holdPatch(h)); }), onclick: () => edit(() => { Object.assign(b, holdPatch(h)); }) }))),
          cur ? null : el("span", { class: "dim sm", text: "its own amounts" })], { tier: 3, cls: "joinsas" }));
      }
      {
        const [list, add] = pinsRow(b), has = !!(b.pins || []).length;
        const ps = sec("blk:pins", "Pictures on frames", [list, ...tier(3, add)], { force: has, tip: `Drag a picture's mark along the ${isFlow(b) ? "bridge" : "shot"} to move it. A picture file dropped on a ${isFlow(b) ? "bridge" : "shot"} lands on that frame.` });
        box.append(has ? ps : tier(3, ps)[0]);
      }
      // in basic, its own settings are in the Advanced fold and what is set is in sight above it
      const set = setHere(ref), own = [];
      const setPart = set.length ? part("Its own, not the film's", set.map((x) => el("div", { class: "row sm setrow" }, el("span", { class: "grow", text: x.label }), el("button", { text: "Put back", title: "Back to the film's", onclick: () => putBack(x.fn) })))) : null;
      if (setPart && basic()) box.append(setPart);
      else if (setPart) own.push(setPart);
      own.push(prow("Seed", field(b, "seed", "input", { type: "number", min: 0 }), { tip: "This clip's roll of the dice." }));
      if (isShot && n > 1) {
        const k = el("select", {}, ...[["film", "as the film's settings say"], ["off", "off"], ...P.shots.slice(0, n - 1).map((s, i) => [s.id, `opens like shot ${i + 1}`])].map(([v, t]) => el("option", { value: v, text: t })));
        k.value = b.keystone; k.onchange = () => (isKeyId(k.value) ? putKey(k.value, [b.id]) : guarded(() => { b.keystone = k.value; }));
        own.push(prow("Keystone", k, { tip: "The shot it opens like." }));
      }
      if (!isShot && !basic()) {
        // the same three amounts the flow's grips set, in H3's steps of 17 frames
        const amount = (key, label, tip) => {
          const v = +b[key] || 0, lo = key === "drop" ? 0 : 5, can = (d) => v + 17 * d >= lo && fits(() => { b[key] = v + 17 * d; b.auto = null; });
          return prow(label, el("div", { class: "len" }, el("button", { text: "−", disabled: !can(-1), onclick: () => edit(() => { b[key] = v - 17; b.auto = null; }) }),
            el("span", { text: `${v} frames` }), el("button", { text: "+", disabled: !can(1), onclick: () => edit(() => { b[key] = v + 17; b.auto = null; }) })), { tip });
        };
        const ends = el("select", {}, ...ENDS.map(([v, t]) => el("option", { value: v, text: t, disabled: v !== b.ends && !fits(() => { b.ends = v; }) })));
        ends.value = b.ends; ends.onchange = () => edit(() => { b.ends = ends.value; });
        if (!KEYF()) own.push(...(b.ends !== "end" ? [amount("hin", `Overlaps shot ${n}`), amount("drop", "Tail handle", `Frames shot ${n} renders past its end for it, never seen.`)] : []),
          ...(b.ends !== "start" ? [amount("hout", `Overlaps shot ${isLoop ? 1 : n + 1}`)] : []));
        own.push(prow("It overlaps", ends));
      }
      own.push(ownEl = ownBox(b, ref, isShot));
      const ownTitle = isShot ? "This shot's own settings" : "This bridge's own settings";
      box.append(basic() ? part(ownTitle, own, { tier: 3, tip: "Empty = the film's." }) : sec("blk:own", ownTitle, own, { force: set.length > 0, tip: "Empty = the film's." }));
      if (basic()) {   // the Advanced fold: its pictures on frames first, then Compare, then its own settings
        const top = (e) => { for (let p = e.parentElement; p && p !== box; p = p.parentElement) if (+p.dataset.tier >= 2) return false; return true; };
        const xs = [...box.querySelectorAll("[data-tier]")].filter((e) => +e.dataset.tier >= 2 && top(e)), pins = xs.filter((e) => e.matches('[data-sec="blk:pins"]') || e.classList.contains("pinadd"));
        if (xs.length) advFold(box, isShot ? "shot" : "flow", [...pins, ...xs.filter((e) => !pins.includes(e))]);
      }
      return;
    }
    const inLib = sel.type === "lib";
    const c = inLib ? libCard() : sel.type === "card" ? cardOf(one) : cardOf((P.uses.find((u) => u.id === one) || {}).card);
    if (!c) return;
    const kindName = { person: "Character", place: "Place", thing: "Thing", look: "Look", camera: "Camera", summary: "Summary", soundscape: "Soundscape", music: "Music", sound: "Sound file", video: "Video", picture: "Picture", lora: "LoRA" }[c.kind];
    const parent = parentOf(c), plain = isWords(c) || isLora(c) || isFile(c);
    // the heading: its thumbnail, its name, what kind it is, its colour on this page
    const nm = field(c, "name", "input", { type: "text", class: "ttl", title: plain && !isFile(c) ? "One word." : `One word. Write it in a shot's words to mean this ${c.kind === "person" ? "character" : c.kind}.`,
      live: () => { nm.value = c.name = oneWord(nm.value); drawBin(); drawTimeline(); } });
    nm.onblur = () => { const n = freeName(c, inLib); if (n !== c.name) { c.name = n; typedOn(c); draw(); } };
    let thumb;
    if (plain) {   // a picture for the list only: the thumbnail is where it is picked
      const tip = "Pick a picture to show for this card in the list. H3 is never sent it.";
      const menu = (e) => popMenu(e.currentTarget, [["From this computer", () => pickFiles(c, "thumb")], ["From Comfy's folders", () => fromComfy("picture", false, (got) => applyFiles(c, "thumb", got))],
        c.thumb ? ["Remove", () => edit(() => { delete c.thumb; })] : null]);
      thumb = dropBox(c.thumb ? el("img", { class: "th pick", src: picURL(c.thumb, 240), title: tip, onclick: menu }) : el("div", { class: "th pick", text: "+", title: tip, onclick: menu }), cardFiles(c, "thumb"));
    } else {
      const pic = thumbURL(c);
      thumb = pic ? el("img", { class: "th", src: pic }) : el("div", { class: "th" + ((c.clips || []).length ? "" : " nopic"), text: (c.clips || []).length ? "▶" : "" });
    }
    const colour = colOf(c) || kindHex(c.kind), pick = el("input", { type: "color", class: "colpick", value: colour });
    const sw = el("label", { class: "sw", style: "background:" + colour, title: "Its colour on this page" }, pick);
    let liveCol = false;
    pick.oninput = () => { if (!liveCol) { snap(); liveCol = true; } c.color = pick.value; sw.style.background = pick.value; drawBin(); drawTimeline(); };
    pick.onchange = () => { liveCol = false; typedOn(c); draw(); };
    box.append(phead(nm, { left: thumb, kind: kindName + (parent ? " · variant of " + parent.name : "") + (inLib ? " · in the library" : ""),
      right: [c.color ? ibtn("↺", "Back to its kind's colour", () => edit(() => { delete c.color; })) : null, sw] }));
    if (inLib) box.append(el("div", { class: "note", text: "Changes here are kept in the library, not in this film." }));
    else if (c.kind === "video" && c.file) box.append(sec("peek", "Preview", peekBox(c, sel.type === "use" ? P.uses.find((x) => x.id === one) : null), { open: true, toggled: () => peekTick() }));
    if (sel.type === "use") {   // the bar's own controls, then the card's
      const u = P.uses.find((x) => x.id === one);
      const kids = c.kind === "person" || isFile(c) ? useFields(u, c) : c.kind === "place" ? [prow("Used as", framingPick(framingOf(u), c, (v) => {
        u.framing = v; })), cutNote(framingOf(u), c)] : [];
      box.append(part("On these shots", kids, { act: el("button", { text: "Take it off", onclick: removeSelected }) }), part("The card", []));
    }
    for (const [, ...els] of cardParts(c, { inLib, use: sel.type === "use", parent })) box.append(...els);
    // last, what is done with the card itself
    const more = isSubject(c) && !c.of ? el("button", { text: "+ Variant", title: variantTip(c), onclick: () => makeCard(c.kind, { parent: c, lib: inLib }) }) : null;
    box.append(inLib
      ? el("div", { class: "row acts" }, el("button", { class: "go", text: "Add to this film", title: parent ? `Adds ${parent.name} with all its variants` : null, onclick: () => loadFromLib(lib[sel.ids[0]], c.id) }), more, el("span", { class: "grow" }),
        el("button", { text: "Remove from the library", onclick: async () => { if (parent) { dropLibVariant(c); return; } if (!await ask(`Remove “${c.name}” from the library?`, { yes: "Remove" })) return; clearTimeout(libTimer); libTimer = 0; delete lib[sel.ids[0]]; sel = { type: null, ids: [] }; try { await writeLib(lib); } catch (er) { say("Couldn't change the library: " + er.message, true); } draw(); } }))
      : el("div", { class: "row acts" },
        more,
        el("button", { text: "Save to library", title: c.of ? `Saves ${parent.name} with all its variants, for use in any film` : "For use in any film", onclick: () => saveToLib(c) }), el("span", { class: "grow" }),
        el("button", { text: "Remove", title: "Remove this card", onclick: () => { sel = { type: "card", ids: [c.id] }; removeSelected(); } })));
    fold((sel.type === "use" ? "use:" : "card:") + c.kind);
  }
  // a block's own settings: empty = the film's. Filled in once the box's own lists are in
  function ownBox(b, ref, isShot) {
    const wrap = el("div", { class: "ownbox" });
    panelInfo().then((pn) => {
      const S = P.settings, f = (k) => pn.fields.find((x) => x.key === k) || {}, o = () => (b.own = b.own || {});
      const film = filmOwn(pn);
      const put = (k, v) => guarded(() => { if (said(v)) o()[k] = v; else if (b.own) delete b.own[k]; });
      const num = (k, lo, hi, step) => { const i = el("input", { type: "number", min: lo, max: hi, step, placeholder: `${film[k]} · the film's` });
        i.value = b.own && said(b.own[k]) ? b.own[k] : "";
        i.onchange = () => { let v = i.value === "" ? "" : Math.min(hi, Math.max(lo, +i.value)); if (k === "steps" && v !== "") v = Math.round(v); put(k, v); };
        return i; };
      const pick = (k, opts) => { const x = el("select", {}, el("option", { value: "", text: `${film[k]} · the film's` }), ...(opts || []).map((v) => el("option", { value: v, text: v })));
        x.value = (b.own && b.own[k]) || ""; x.onchange = () => put(k, x.value); return x; };
      wrap.append(prow("Steps", num("steps", 1, 200, 1)), prow("Sampler", pick("sampler", f("sampler_name").opts)), prow("Scheduler", pick("scheduler", f("scheduler").opts)),
        prow("Shift", num("shift", 0.01, 100, 0.5)), prow("Audio shift", num("audio_shift", 0.01, 100, 0.5)));
      const dials = (pn.dials || {})[said((b.own || {}).sampler) ? b.own.sampler : film.sampler] || {};   // only where its sampler has them
      if ("eta" in dials || said((b.own || {}).eta)) wrap.append(prow("Eta", num("eta", 0, 10, 0.05)));
      if ("s_noise" in dials || said((b.own || {}).s_noise)) wrap.append(prow("S noise", num("s_noise", 0, 100, 0.05)));
      wrap.append(prow("Pin hold", num("pin_hold", 0, 1, 0.001)), prow("Pin hold sound", num("pin_hold_sound", 0, 1, 0.01)));
      const ls = lorasOn(ref), own = (b.own && b.own.loras) || {};
      for (const [fl, { s, from, src }] of ls) {
        const i = el("input", { type: "number", step: 0.05, min: -4, max: 4, placeholder: `${s} · ${from}` });
        i.value = said(own[fl]) ? own[fl] : "";
        i.onchange = () => edit(() => { const L = (o().loras = o().loras || {}); if (i.value === "") delete L[fl]; else L[fl] = Math.min(4, Math.max(-4, +i.value)); });
        wrap.append(prow("LoRA", [i, el("span", { class: "dim sm lname", text: loraShort(fl) })], { tip: fl, cls: "lorahd" }));
        // another file in its place, and how much reaches the picture, the sound and the words, or which blocks: empty = as it is
        const sub = (k) => { const m = (o()[k] = o()[k] || {}); return m; };
        const fx = el("select", {}, el("option", { value: "", text: "its own file" }), ...(pn.loras || []).filter((n) => n && n !== "none" && n !== fl).map((n) => el("option", { value: n, text: n })));
        fx.value = ((b.own || {}).lfile || {})[fl] || ""; fx.onchange = () => guarded(() => { if (fx.value) sub("lfile")[fl] = fx.value; else delete sub("lfile")[fl]; });
        const side = (k) => { const x = el("input", { type: "number", step: 0.05, min: 0, max: 2, placeholder: String(said((src || {})[k]) ? +src[k] : 1), title: `How much of it reaches the ${k} (1 = all of it)` });
          x.value = said((((b.own || {}).lside || {})[fl] || {})[k]) ? b.own.lside[fl][k] : "";
          x.onchange = () => guarded(() => { const m = (sub("lside")[fl] = Object.assign({}, sub("lside")[fl])); if (x.value === "") delete m[k]; else m[k] = Math.min(2, Math.max(0, +x.value)); if (!Object.keys(m).length) delete sub("lside")[fl]; });
          return el("label", { class: "mini" }, el("span", { text: k }), x); };
        const bl = el("input", { type: "text", placeholder: (src || {}).blocks || "all", title: "Which of H3's blocks it goes onto: 0-24, or 0-9,40-49" });
        bl.value = ((((b.own || {}).lside || {})[fl]) || {}).blocks || "";
        bl.onchange = () => guarded(() => { const m = (sub("lside")[fl] = Object.assign({}, sub("lside")[fl])); const v = bl.value.replace(/\s+/g, ""); if (!v) delete m.blocks; else m.blocks = v; if (!Object.keys(m).length) delete sub("lside")[fl]; });
        wrap.append(prow("File", fx, { cls: "sub" }), prow("Reaches", SIDES.map(side), { cls: "sub" }), prow("Blocks", bl, { cls: "sub" }));
      }
    });
    return wrap;
  }
  const loraShort = (f) => f.split(/[\\/]/).pop().replace(/\.safetensors$/, "");
  function filmOwn(pn) {   // the film's own values of what a block can have as its own
    const S = P.settings, f = (k) => pn.fields.find((x) => x.key === k) || {}, v = (k) => (said(S[k]) ? S[k] : f(k).default);
    return { steps: v("steps"), sampler: v("sampler_name"), scheduler: v("scheduler"), shift: v("shift"), audio_shift: v("audio_shift"),
             eta: v("eta"), s_noise: v("s_noise"), pin_hold: said(v("pin_hold")) ? v("pin_hold") : 0.999, pin_hold_sound: said(v("pin_hold_sound")) ? v("pin_hold_sound") : 1 };
  }
  // a compared take's values made the block's own: { own: {key: value}, loras: {file: {strength, file, picture, sound, words, blocks}}, keystone }
  function setVals(b, set) {
    b.own = Object.assign({}, b.own || {});
    for (const [k, v] of Object.entries(set.own || {})) b.own[k] = v;
    for (const [f, x] of Object.entries(set.loras || {})) {
      if ("strength" in x) b.own.loras = Object.assign({}, b.own.loras || {}, { [f]: x.strength });
      if ("file" in x) { b.own.lfile = Object.assign({}, b.own.lfile || {}); if (x.file === f) delete b.own.lfile[f]; else b.own.lfile[f] = x.file; }
      const sd = Object.fromEntries(Object.entries(x).filter(([k]) => SIDES.includes(k) || k === "blocks"));
      if (Object.keys(sd).length) b.own.lside = Object.assign({}, b.own.lside || {}, { [f]: Object.assign({}, (b.own.lside || {})[f] || {}, sd) });
    }
    if (set.keystone) b.keystone = set.keystone;
  }
  // Compare: the block rendered once per combination of the values of one or more of its settings, as one run of the
  // block alone. Each setting is written as a slot of the run, an arm per combination; the first one is the baseline's
  const snapOf = (b) => ({ v: 2, seed: b.seed, frames: b.frames, len: b.len, on: rawOn(b), skip: b.kind ? armIn(b) : 0, text: b.text, ...(b.kind ? { hin: b.hin, hout: b.hout, drop: b.drop, ends: b.ends, ...(b.auto ? { auto: true } : {}) } : { keystone: b.keystone }),
                            own: b.own ? JSON.parse(JSON.stringify(b.own)) : null, pins: (b.pins || []).map((p) => ({ ...p })) });
  const MARK = "\u0001";   // where the compared words sit while the block is written out
  const BAD_VAL = /[;|{}\n]/;
  function compareList(ref, pn) {
    const b = blockOf(ref), film = filmOwn(pn), o = b.own || {}, isShot = ref[0] === "s", k = P.shots.indexOf(shotOf(ref));
    const now = (key) => (said(o[key]) ? o[key] : film[key]);
    const sampler = now("sampler"), dials = (pn.dials || {})[sampler] || {};
    const ownNum = (key, label, lo, hi, int, cur) => ({ id: key, label, type: "num", lo, hi, int, cur: cur ?? now(key),
      apply: (bb, v) => { bb.own = Object.assign({}, bb.own || {}, { [key]: v }); }, slot: (c, t) => { c.own[key] = t; }, set: (st, v) => { st.own[key] = v; } });
    const ownPick = (key, label, opts) => ({ id: key, label, type: "pick", opts, cur: now(key),
      apply: (bb, v) => { bb.own = Object.assign({}, bb.own || {}, { [key]: v }); }, slot: (c, t) => { c.own[key] = t; }, set: (st, v) => { st.own[key] = v; } });
    const out = [ownNum("steps", "steps", 1, 200, true), ownPick("sampler", "sampler", (pn.fields.find((x) => x.key === "sampler_name") || {}).opts || []),
                 ownPick("scheduler", "scheduler", (pn.fields.find((x) => x.key === "scheduler") || {}).opts || []),
                 ownNum("shift", "shift", 0.01, 100), ownNum("audio_shift", "audio shift", 0.01, 100)];
    if ("eta" in dials) out.push(ownNum("eta", "eta", 0, 10, false, said(o.eta) ? o.eta : said(film.eta) ? film.eta : dials.eta));
    if ("s_noise" in dials) out.push(ownNum("s_noise", "s noise", 0, 100, false, said(o.s_noise) ? o.s_noise : said(film.s_noise) ? film.s_noise : dials.s_noise));
    out.push(ownNum("pin_hold", "pin hold", 0, 1), ownNum("pin_hold_sound", "pin hold sound", 0, 1));
    const L = ownLoras(b);
    for (const [f, { s, src }] of lorasOn(ref)) {
      const nm = "LoRA " + loraShort(f), x = L[f] || {};
      const lo = (part, apply) => ({ apply, slot: (c, t) => { c.loras[f] = Object.assign({}, c.loras[f] || {}, { [part]: t }); }, set: (st, v) => { st.loras[f] = Object.assign({}, st.loras[f] || {}, { [part]: v }); } });
      const lside = (bb, part, v) => { bb.own = Object.assign({}, bb.own || {}); bb.own.lside = Object.assign({}, bb.own.lside || {}, { [f]: Object.assign({}, (bb.own.lside || {})[f] || {}, { [part]: v }) }); };
      out.push(Object.assign({ id: "ls:" + f, label: nm, type: "num", lo: -4, hi: 4, cur: said(x.strength) ? x.strength : s }, lo("strength", (bb, v) => { bb.own = Object.assign({}, bb.own || {}); bb.own.loras = Object.assign({}, bb.own.loras || {}, { [f]: v }); })));
      out.push(Object.assign({ id: "lf:" + f, label: nm + " file", type: "pick", opts: [...new Set([f, ...(pn.loras || []).filter((n) => n && n !== "none")])], cur: x.file || f, show: loraShort },
        lo("file", (bb, v) => { bb.own = Object.assign({}, bb.own || {}); bb.own.lfile = Object.assign({}, bb.own.lfile || {}); if (v === f) delete bb.own.lfile[f]; else bb.own.lfile[f] = v; })));
      for (const side of SIDES) out.push(Object.assign({ id: `l${side[0]}:` + f, label: `${nm} ${side}`, type: "num", lo: 0, hi: 2, cur: said(x[side]) ? x[side] : said((src || {})[side]) ? +src[side] : 1 }, lo(side, (bb, v) => lside(bb, side, v))));
      out.push(Object.assign({ id: "lb:" + f, label: nm + " blocks", type: "blocks", cur: x.blocks || (src || {}).blocks || "all", slotVal: (v) => v.replace(/,/g, "+") }, lo("blocks", (bb, v) => lside(bb, "blocks", v))));
    }
    if (isShot && k > 0) {
      const id = (v) => (v === "off" ? "off" : P.shots[+v.slice(5) - 1].id), say_ = (s) => `shot ${P.shots.indexOf(s) + 1}`;
      out.push({ id: "keystone", label: "keystone", type: "pick", opts: ["off", ...P.shots.filter((s, i) => i < k && (!i || keySrcs().includes(s))).map(say_)], cur: keyed(b) ? say_(keyFrom(b)) : "off",
        slotVal: (v) => (v === "off" ? "off" : String(keyNos.get(id(v)))), apply: (bb, v) => { bb.keystone = id(v); }, slot: (c, t) => { c.keystone = t; }, set: (st, v) => { st.keystone = id(v); } });
    }
    if (!isShot && !KEYF()) {
      const holdOf = (key, label) => {
        const opts = [5, 22, 39, 56, 73].filter((v) => v === +b[key] || fits(() => { b[key] = v; b.auto = null; }));
        return opts.length > 1 ? { id: key, label, type: "pick", opts: opts.map(String), cur: String(b[key]), frames: true, apply: (bb, v) => { bb[key] = +v; bb.auto = null; }, slot: (c, t) => { c[key] = t; }, set: () => {} } : null;
      };
      if (b.ends !== "end") out.push(holdOf("hin", `how much of shot ${k + 1} it overlaps`));
      if (b.ends !== "start") out.push(holdOf("hout", `how much of shot ${k === P.shots.length - 1 ? 1 : k + 2} it overlaps`));
    }
    out.push({ id: "words", label: "words", type: "words", cur: "", apply: (bb, v, r) => { bb.text = (bb.text || "").split(r.phrase).join(v); }, slot: () => {}, set: () => {} });
    return out.filter(Boolean);
  }
  async function compareDialog(ref) {
    const pn = await panelInfo(), b = blockOf(ref), list = compareList(ref, pn);
    const rowsBox = el("div", {}), msg = el("div", { class: "note cmpmsg" }), go = el("button", { class: "go", text: "Queue", disabled: true });
    const seeds = el("input", { type: "number", min: 1, max: 16, value: 1 });
    const rows = [];
    const valuesOf = (r) => {   // -> [values] or a string saying what is wrong
      const x = list[+r.sel.value];
      if (x.type === "pick") return [...r.area.querySelectorAll("input:checked")].map((i) => i.value);
      if (x.type === "words") {
        const ph = r.area.querySelector("input").value, alts = r.area.querySelector("textarea").value.split("\n").map((t) => t.trim()).filter(Boolean);
        if (!ph) return "Type the words to replace.";
        if (!(b.text || "").includes(ph)) return `“${ph}” isn't in this clip's words.`;
        const bad = [ph, ...alts].find((t) => BAD_VAL.test(t)); if (bad) return `Words compared can't have ; | { or } in them: “${bad}”.`;
        r.phrase = ph; return [...new Set([ph, ...alts])];
      }
      const typed = r.area.querySelector("input").value.split(x.type === "blocks" ? /\s+/ : /[\s,;|]+/).filter(Boolean);
      if (x.type === "blocks") {
        const bad = typed.filter((t) => !/^(all|\d+(-\d+)?(,\d+(-\d+)?)*)$/.test(t)); if (bad.length) return `Not a block range: ${bad.join(", ")}. Write them 0-24, or 0-9,40-49, or all.`;
        return [...new Set(typed)];
      }
      const bad = typed.filter((t) => !isFinite(+t) || +t < x.lo || +t > x.hi || (x.int && +t !== Math.round(+t)));
      if (bad.length) return `Not a value ${x.label} takes: ${bad.join(", ")}. It takes ${x.int ? "whole numbers" : "numbers"} from ${x.lo} to ${x.hi}.`;
      return [...new Set(typed.map((t) => +t))];
    };
    const check = () => {
      let n = 1, why = null;
      const ids = rows.map((r) => list[+r.sel.value].id);
      if (new Set(ids).size < ids.length) why = "Each setting once.";
      for (const r of rows) { const v = valuesOf(r); if (typeof v === "string") { why = why || v; n = 0; } else n *= v.length; }
      const sd = Math.max(1, Math.min(16, Math.round(+seeds.value || 1))); n *= sd;
      if (!why && n < 2) why = "Give two values or more, or more than one seed.";
      msg.className = why ? "note warn cmpmsg" : "note cmpmsg"; msg.textContent = why || "";
      go.disabled = !!why || !!job; go.textContent = why ? "Queue" : `Queue ${n} takes`;
    };
    const fill = (r) => {
      const x = list[+r.sel.value]; r.area.textContent = "";
      if (x.type === "pick") {
        r.area.append(el("div", { class: "note", text: `Tick the ones to try. This clip's now: ${(x.show || String)(x.cur)}.` }),
          el("div", { class: "cmpticks" }, ...x.opts.map((v) => { const i = el("input", { type: "checkbox", value: v }); if (String(v) === String(x.cur)) i.checked = true; i.onchange = check; return el("label", { class: "sm" }, i, " " + (x.show || String)(v)); })));
      } else if (x.type === "words") {
        const ph = el("input", { type: "text", placeholder: "Type words from this clip's words: walks" }), alts = el("textarea", { rows: 3, placeholder: "Type what to try in their place, one per line:\nruns\nstrolls" });
        ph.oninput = check; alts.oninput = check;
        r.area.append(ph, alts);
      } else {
        const i = el("input", { type: "text", placeholder: x.type === "blocks" ? "0-24 25-49 0-9,40-49" : x.int ? "8 12 16" : "0.6 0.8 1" });
        i.value = String(x.cur); i.oninput = check;
        r.area.append(el("div", { class: "note", text: (x.type === "blocks" ? "Type the block ranges to try, separated by spaces." : "Type the values to try, separated by commas or spaces.") + ` This clip's now: ${x.cur}.` }), i);
      }
      check();
    };
    const addRow = () => {
      const used = new Set(rows.map((r) => +r.sel.value)), first = list.findIndex((x, k) => !used.has(k));
      const r = { sel: el("select", {}, ...list.map((x, k) => el("option", { value: k, text: x.label }))), area: el("div", { class: "cmparea" }) };
      r.sel.value = String(Math.max(0, first)); r.sel.onchange = () => fill(r);
      const box = el("div", { class: "cmprow" },
        el("div", { class: "row sm" }, el("span", { class: "dim", text: rows.length ? "and" : "Compare" }), r.sel, el("span", { class: "grow" }),
          rows.length ? ibtn("✕", "Take this setting out", () => { rows.splice(rows.indexOf(r), 1); box.remove(); check(); }) : null), r.area);
      rows.push(r); rowsBox.append(box); fill(r);
    };
    seeds.oninput = check;
    go.onclick = async () => {
      const R = rows.map((r) => ({ x: list[+r.sel.value], vals: valuesOf(r), phrase: r.phrase }));
      const sd = Math.max(1, Math.min(16, Math.round(+seeds.value || 1))), seedList = [b.seed, ...Array.from({ length: sd - 1 }, newSeed)];
      let combos = [[]];
      for (const r of R) combos = combos.flatMap((c) => r.vals.map((v) => [...c, v]));
      combos = combos.flatMap((c) => seedList.map((s) => ({ vals: c, seed: s })));
      go.disabled = true; msg.className = "note cmpmsg"; msg.textContent = `Checking ${combos.length} takes…`;
      const wr = R.find((r) => r.x.type === "words");
      if (wr) {   // the words compared must change only those words in what the block is sent
        const was = b.text; let base;
        try { b.text = was.split(wr.phrase).join(MARK); base = compile().storyboard; } finally { b.text = was; }
        for (const v of wr.vals) {
          let got; try { b.text = was.split(wr.phrase).join(v); got = compile().storyboard; } finally { b.text = was; }
          if (got !== base.split(MARK).join(v)) { msg.className = "note warn cmpmsg"; msg.textContent = `“${v}” can't be compared in one run: it changes more of what this clip is sent than the words (a card's name, a spoken line). Leave those out of the words compared.`; go.disabled = false; return; }
        }
      }
      const saved = P.shots.map((s) => [s, { ...s }, s.join, { ...s.join }]), before = faults();
      const restore = () => { for (const [s, a, j, bb] of saved) { for (const kk of Object.keys(s)) if (!(kk in a)) delete s[kk]; Object.assign(s, a); for (const kk of Object.keys(j)) if (!(kk in bb)) delete j[kk]; Object.assign(j, bb); } derive(); };
      let refused = null;
      try {
        for (const cb of combos) {
          R.forEach((r, i) => r.x.apply(b, cb.vals[i], r)); b.seed = cb.seed; derive();
          cb.label = R.map((r, i) => (r.x.type === "words" ? `“${cb.vals[i]}”` : `${r.x.label} ${(r.x.show || String)(cb.vals[i])}`)).concat(sd > 1 ? [`seed ${cb.seed}`] : []).join(" · ");
          if ([...faults()].some((kk) => !before.has(kk))) { refused = `${cb.label}: ${faultWords([...faults()].find((kk) => !before.has(kk)))}`; break; }
          await replanNow();
          if (plan.error) { refused = `${cb.label}: ${plan.error}`; break; }
          cb.sig = sigs.get(ref); cb.snap = snapOf(b); cb.frames = b.frames;
          cb.set = { own: {}, loras: {} }; R.forEach((r, i) => r.x.set(cb.set, cb.vals[i]));
          restore();
        }
      } finally { restore(); await replanNow(); }
      if (refused) { msg.className = "note warn cmpmsg"; msg.textContent = refused; go.disabled = false; return; }
      closeDialog();
      render(ref, { rows: R, combos, seeds: sd > 1, what: R.map((r) => r.x.label).join(" × ") });
    };
    dialog(dlgHead(`Compare: ${namesOf(plan.refs)[plan.refs.indexOf(ref)] || "this clip"}`), rowsBox,
      el("div", { class: "cmpadd" }, el("button", { text: "+ Another setting", onclick: () => { if (rows.length < list.length) addRow(); } })), msg,
      dlgFoot(el("label", { class: "row sm cmpseeds" }, el("span", { class: "dim", text: "Seeds for each" }), seeds), go));
    addRow();
  }
  // a LoRA card: its file, strength, how much reaches each side or which blocks, and where it is on
  // what a look not in the film is tried on (being made, or the library's: the viewer can't show it): the clip under the marker as rendered,
  // else a place or someone of the film, else a picture of ours
  let tryOn = null, lookDraw = null;   // { id: the look's, src: a canvas of it }; draws it again as it is now
  const lookId = (c) => P.id + ":" + c.id;
  function onCanvas(src, w, h, W = 480) { const c = el("canvas", { width: W, height: Math.max(2, Math.round(W * h / w)) }); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c; }
  const loaded = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
  async function lookSrc(c) {
    const v = player.clipNow(); if (v) return onCanvas(v, v.videoWidth, v.videoHeight);
    const x = ["place", "person"].map((k) => P.cards.find((y) => y.kind === k && (y.pics || []).length)).find(Boolean);
    const i = (x && await loaded(picURL(x.pics[0], 640))) || await loaded("/h3royale/page/tutorial_barn.jpg");
    return i ? onCanvas(i, i.naturalWidth, i.naturalHeight) : null;
  }
  function drawLook(out, src, c) { if (!player.look(out, src, tintOf(c))) lutData(c.lut.file).then(() => { if (out.isConnected) player.look(out, src, tintOf(c)); }, () => {}); }
  async function graded(out, url, c) { const i = await loaded(url); if (i) drawLook(out, onCanvas(i, out.width, out.height, out.width), c); }   // any picture of ours, with a look's colours on it
  function lookPic(c) {
    const box = el("div", { class: "lookpic" });
    const fill = () => { const s = tryOn.src, out = el("canvas", { width: s.width, height: s.height }); box.replaceChildren(out); lookDraw = () => drawLook(out, s, c); lookDraw(); };
    if (tryOn && tryOn.id === lookId(c)) fill();
    else lookSrc(c).then((src) => { if (!src) return; tryOn = { id: lookId(c), src }; if (box.isConnected) fill(); });
    return box;
  }
  function colourPanel(c, making_, own) {   // done to the frames of every block its bars are on, after rendering; never sent to H3. own: with a picture of its own to see it on
    const seen = () => (own ? lookDraw && lookDraw() : drawViewer()), hold = () => { if (!making_) snap(); }, done = () => { if (making_) makePaint(); else { changed(); draw(); } };
    const kids = [tk("Black and white", c.bw, (v) => edit(() => { c.bw = v || null; }))];
    for (const [k, lab, lo, hi, st, d] of COLOUR) {   // each rests at its default: the fill shows how far it has been moved, and which way
      let live = false;
      const put = (v) => { c.col = Object.assign({}, c.col, { [k]: v }); if (v === d) delete c.col[k]; };
      kids.push(slider(lab, { min: lo, max: hi, step: st, value: c.col && said(c.col[k]) ? +c.col[k] : d, rest: d,
        live: (v) => { if (!live) { hold(); live = true; } put(v); seen(); },
        set: (v) => { if (live) { live = false; done(); } else edit(() => { if (v !== d) put(v); else if (c.col) delete c.col[k]; }); } }));
    }
    kids.push(...lutPanel(c, { seen, hold, done, again: () => (making_ ? makePaint() : drawInspector()) }));
    return sec("card:colour", "After rendering", own ? [making_ ? el("div", { class: "note", text: H3Cards.choice("look", "after") }) : null, el("div", { class: "lookset" }, lookPic(c), el("div", {}, ...kids))] : kids, { open: true, force: making_, tip: "Done to the frames of the shots it is on, after rendering. Never sent to H3." });
  }
  // ---- a look's LUT: a film stock or a grade as a 3D .cube, at a strength, after the colour settings and before
  // black and white. From the pack's library (luts/), Comfy's input folder or the computer
  let lutLib = null, lutOpen = null;   // the library's list; the look whose library list is open
  let lutType = false, lutTried = null;   // the list's box takes the cursor when it is next drawn; puts back the LUT kept, while another is being tried
  const shutLuts = () => { if (lutTried) lutTried(); lutOpen = null; };
  const LUT_KINDS = [["film", "Film stocks"], ["bw", "Black and white"], ["grade", "Grades"]], LUT_BY = { spektrafilm: "spektrafilm", gmic: "G'MIC" };
  const lutList = () => lutLib || (lutLib = getJSON("/h3royale/luts").catch(() => { lutLib = null; return []; }));
  const lutsRead = new Map();          // file -> its table, as the engine reads it: Promise<{n, u16}>, or a refusal
  function lutData(file) {
    if (!lutsRead.has(file)) lutsRead.set(file, fetch(`/h3royale/lut?file=${encodeURIComponent(file)}`).then(async (r) => {
      if (!r.ok) { let m = "It can't be read."; try { m = (await r.json()).error || m; } catch (e) {} lutsRead.delete(file); throw new Error(m); }
      const b = await r.arrayBuffer(); return { n: new Uint32Array(b, 0, 1)[0], u16: new Uint16Array(b, 4) };
    }));
    return lutsRead.get(file);
  }
  async function setLut(c, file) {   // a LUT the engine can use goes on the look; one it would refuse is said why, and isn't
    try { await lutData(file); } catch (e) { say(e.message, true); return; }
    edit(() => { c.lut = Object.assign({ file }, said(c.lut && c.lut.mix) && +c.lut.mix < 1 ? { mix: +c.lut.mix } : {}); });
  }
  function lutPanel(c, on_) {
    const { seen, hold, done, again } = on_;
    if (lutTried) lutTried();
    const on = lutOn(c), name = el("span", { class: "lutname" + (on ? "" : " dim"), text: on ? c.lut.file.split("/").pop() : "none" });
    lutList().then((all) => { const x = on && all.find((e) => e.file === c.lut.file); if (x) name.textContent = `${x.name} · ${LUT_BY[x.by] || x.by}`; });
    const fileIn = el("input", { type: "file", accept: ".cube", style: "display:none" });
    const into = { accept: ".cube", not: "That box takes a .cube LUT.", take: async ([f]) => { try { await setLut(c, await upload(f)); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); } } };
    fileIn.onchange = () => { if (fileIn.files.length) into.take([...fileIn.files]); };
    const out = [dropBox(el("div", {}, prow("LUT", [name, on ? ibtn("✕", "Take the LUT off", () => edit(() => { delete c.lut; })) : null]),
      el("div", { class: "row lutbtns" }, el("button", { text: "Browse the library", class: lutOpen === c.id ? "on" : "", onclick: () => { lutOpen = lutOpen === c.id ? null : c.id; lutType = !!lutOpen; again(); } }),
        addBtn("+ File", () => { fileIn.value = ""; fileIn.click(); }, () => fromComfy("lut", false, (got) => setLut(c, got[0]))), fileIn)), into)];
    if (on) {
      let live = false;
      out.push(slider("Strength", { min: 0, max: 1, step: 0.01, value: mixOf(c), rest: 1, fmt: (v) => v.toFixed(2),
        live: (v) => { if (!live) { hold(); live = true; } c.lut = Object.assign({}, c.lut, { mix: v }); if (v === 1) delete c.lut.mix; seen(); },
        set: () => { if (live) { live = false; done(); } else edit(() => { delete c.lut.mix; }); } }));
    }
    if (lutOpen === c.id) out.push(lutBrowser(c, on_));
    return out;
  }
  // the library as a list grouped by kind: moving over a name (the mouse, or the arrow keys in the box above it) shows
  // it in the viewer at once; a click or Enter keeps it; leaving the list or Escape puts back the one kept. The arrow
  // keys go on from the last one shown, else from the one kept
  function lutBrowser(c, { seen, again }) {
    const kept = c.lut ? Object.assign({}, c.lut) : null, find = el("input", { type: "text", class: "lutfind", placeholder: "Type part of a name to narrow the list" });
    const list = el("div", { class: "lutlist" }); let rows = [], hi = -1, from = -1, picked = false, rest = true, at = null;   // rest: the mouse hasn't moved since the list last did
    const show = (file) => { if (picked || (c.lut && c.lut.file) === file) return; lutTried = back; if (file) c.lut = Object.assign({}, kept || {}, { file }); else delete c.lut; seen(); };
    const back = () => { lutTried = null; if (picked) return; if (kept) c.lut = Object.assign({}, kept); else delete c.lut; seen(); };
    const light = (i, go) => {
      if (hi >= 0 && rows[hi]) rows[hi].el.classList.remove("hi"); hi = i; if (i < 0 || !rows[i]) return;
      from = i; rows[i].el.classList.add("hi"); if (go) rows[i].el.scrollIntoView({ block: "nearest" });
      show(rows[i].file); for (const k of [i - 2, i - 1, i + 1, i + 2]) if (rows[k]) lutData(rows[k].file).catch(() => {});   // the neighbours, ready
    };
    const keep = (file) => { back(); picked = true; lutOpen = null; if (!kept || kept.file !== file) setLut(c, file); else again(); };
    const paint = (all) => {
      list.textContent = ""; rows = []; hi = from = -1; rest = true;
      const q = find.value.trim().toLowerCase();
      for (const [k, title] of LUT_KINDS) {
        const hits = all.filter((e) => e.kind === k && (!q || e.name.toLowerCase().includes(q) || (LUT_BY[e.by] || "").toLowerCase().includes(q)));
        if (!hits.length) continue;
        list.append(el("div", { class: "lutgroup", text: title }));
        for (const e of hits) {
          const i = rows.length, row = el("div", { class: "lutrow" + (kept && kept.file === e.file ? " kept" : "") }, el("span", { text: e.name }), el("span", { class: "dim", text: LUT_BY[e.by] || e.by }));
          row.onclick = () => keep(e.file);
          rows.push({ el: row, file: e.file }); list.append(row);
        }
      }
      if (!rows.length) list.append(el("div", { class: "dim sm", text: "Nothing with that in its name." }));
    };
    // the list moving under a mouse that is still (opened, narrowed, scrolled by the arrow keys) isn't the mouse moving over a name
    const still = (e) => { const same = !at || (e.screenX === at[0] && e.screenY === at[1]); at = [e.screenX, e.screenY]; if (!same) rest = false; return rest; };
    list.onmouseover = list.onmousemove = (e) => { if (still(e)) return; const i = rows.findIndex((r) => r.el.contains(e.target)); if (i >= 0 && i !== hi) light(i); };
    list.onwheel = () => { rest = false; };
    list.onmousedown = (e) => e.preventDefault();   // the cursor stays in the box, for the arrow keys
    list.onmouseleave = (e) => { if (still(e)) return; light(-1); back(); };
    find.onblur = () => { if (!list.matches(":hover")) { light(-1); back(); } };
    find.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); rest = true; light(Math.max(0, Math.min(rows.length - 1, from + (e.key === "ArrowDown" ? 1 : -1))), true); }
      else if (e.key === "Enter") { e.preventDefault(); if (rows[hi]) keep(rows[hi].file); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); back(); lutOpen = null; again(); }
    };
    lutList().then((all) => { find.oninput = () => { back(); paint(all); }; paint(all);
      const k = kept ? rows.findIndex((r) => r.file === kept.file) : -1; if (k >= 0) { from = k; requestAnimationFrame(() => rows[k].el.scrollIntoView({ block: "center" })); } });
    if (lutType) { lutType = false; requestAnimationFrame(() => find.focus()); }
    return el("div", { class: "lutbrowse" }, find, el("div", { class: "note", text: "Press ↑ ↓ to preview, Enter to keep." }), list);
  }
  function loraPanel(c) {
    const wrap = el("div", {});
    panelInfo().then((pn) => {
      const x = el("select", {}, el("option", { value: "", text: "none" }), ...[...new Set([...(pn.loras || []), c.file])].filter((n) => n && n !== "none").map((n) => el("option", { value: n, text: n })));
      x.value = c.file || "";
      x.onchange = () => edit(() => { if (x.value && (!c.name || /^lora\d*$/.test(c.name))) c.name = loraName(x.value, c); c.file = x.value; });
      const num = (k, lo, hi, ph) => { const i = el("input", { type: "number", step: 0.05, min: lo, max: hi, placeholder: ph });
        i.value = said(c[k]) ? c[k] : ""; i.onchange = () => edit(() => { if (i.value === "") delete c[k]; else c[k] = Math.min(hi, Math.max(lo, +i.value)); }); return i; };
      const sided = ["picture", "sound", "words"].some((k) => said(c[k]) && +c[k] !== 1), bl = el("input", { type: "text", placeholder: "all", disabled: sided });
      bl.value = c.blocks || ""; bl.onchange = () => edit(() => { c.blocks = bl.value.trim(); });
      const sides = ["picture", "sound", "words"].map((k) => { const i = num(k, 0, 2, "1"); i.disabled = !!oneLine(c.blocks); return [k, i]; });
      const go = el("select", {}, el("option", { value: "", text: "its own bars: drag it onto shots" }),
        ...orderedCards().filter((o) => !isLora(o)).map((o) => el("option", { value: o.id, text: cardName(o) })));
      go.value = c.follows || "";
      go.onchange = () => edit(() => {
        if (!go.value && c.follows && inFilm(c)) for (const [a, b] of followRuns(c)) P.uses.push({ id: uid(), card: c.id, a, b });   // its bars stay where they were
        c.follows = go.value || null;
      });
      wrap.append(prow("File", x), prow("Strength", num("strength", -4, 4, "1")),
        (making ? making.lib : sel.type === "lib") ? null : prow("Goes with", go, { tip: "Have it on wherever that card is seen, or give it bars of its own by dragging it onto shots." }),
        prow("Reaches", el("div", { class: "trio" }, ...sides.map(([k, i]) => el("label", {}, el("span", { text: k }), i))), { tip: "How much of it reaches the picture, the sound and the words: 1 leaves it as it is, 0 keeps it off." }),
        prow("Blocks", bl, { tip: "Which of H3's blocks it goes onto: 0-24, or 0-9,40-49. Empty: all." }));
      if (sided) bl.title = "A LoRA with a picture, sound or words number goes on whole";
      if (oneLine(c.blocks)) for (const [, i] of sides) i.title = "A LoRA cut by blocks goes on with all of it on every side";
    });
    return wrap;
  }
  // the shapes a film can be, by the name its Shape setting has them under
  const FILM_SHAPES = ["1:1 (Square)", "2:3 (Portrait Photo)", "3:2 (Photo)", "3:4 (Portrait Standard)", "4:3 (Standard)", "9:16 (Portrait Widescreen)", "16:9 (Widescreen)", "21:9 (Ultrawide)"].map((k) => { const [, w, h] = /^(\d+):(\d+)/.exec(k); return [k, w / h, `${w}:${h}`]; });
  const sameShape = (a, b) => Math.abs(a / b - 1) <= 0.04, shapeName = (r) => (FILM_SHAPES.find(([, x]) => sameShape(r, x)) || [])[2];
  // a way to have the film take the shape nearest to r; null: none is nearer than the one it has
  function shapeBtn(r) {
    const far = (x) => Math.abs(Math.log(x / r)), [key, x, is] = FILM_SHAPES.reduce((m, n) => (far(n[1]) < far(m[1]) ? n : m));
    return far(x) < far(filmShape()) - 0.01 ? el("button", { text: `Make the film ${is}`, style: "display:block;margin-top:6px", onclick: () => edit(() => { P.settings.aspect_ratio = key; }) }) : null;
  }
  // a video that isn't the film's shape (as its card crops it): said, with a way to have the film take the nearest one
  const vidDims = new Map();
  function vidShapeNote(c, use) {
    const out = el("div", { class: "note cutnote" }), film = filmShape(); out.style.display = "none"; if (!c.file || !film) return out;
    const show = ([w, h]) => {
      const r = (w * (c.crop ? c.crop.w : 1)) / (h * (c.crop ? c.crop.h : 1)), go = r && !sameShape(r, film) && shapeBtn(r); if (!go) return;
      const a = shapeName(r), b = shapeName(film);
      out.textContent = `This video is ${a && b ? `${a} and the film is ${b}` : `${r > film ? "wider" : "taller"} than the film`}.${["ref", "own"].includes(use) ? "" : " Matching shapes work best."}`; out.append(go); out.style.display = "";
    };
    if (vidDims.has(c.file)) { show(vidDims.get(c.file)); return out; }
    const v = el("video", { muted: true, preload: "metadata" });
    v.onloadedmetadata = () => { if (v.videoWidth) { vidDims.set(c.file, [v.videoWidth, v.videoHeight]); show(vidDims.get(c.file)); } };
    v.src = viewURL(c.file);
    return out;
  }
  // a place used for its exact framing whose picture isn't the film's shape: what of it isn't seen, and a way to have the film
  // take the nearest shape. The engine locks each shot
  // onto its middle at the film's shape, and calls within 4% the same shape
  function cutNote(v, c) {
    const out = el("div", { class: "note cutnote" }), file = v === "frame" && placePic(c), film = filmShape(), im = new Image();
    out.style.display = "none"; if (!file || !film) return out;
    im.onload = () => {
      const r = im.naturalWidth / im.naturalHeight; if (!r || sameShape(r, film)) return;
      const a = shapeName(r), b = shapeName(film), go = shapeBtn(r), off = r > film ? "its sides are" : "its top and bottom are";
      out.textContent = `This picture is ${a && b ? `${a} and the film is ${b}` : `${r > film ? "wider" : "taller"} than the film`}. It's cropped to fit, so ${off} cut off. Matching shapes work best.`; out.style.display = "";
      if (go) out.append(go);
    };
    im.src = picURL(file, 240);
    return out;
  }
  // what a bar is for: the choices on a character's, a sound's or a video's stretch
  function framingPick(v, c, on) {
    const has = !!placePic(c), x = el("select", {}, el("option", { value: "stage", text: "somewhere to stage shots in" }),
      el("option", { value: "frame", text: has ? "that exact framing: each shot is framed like its picture" : "that exact framing (give it a picture first)", disabled: !has }));
    x.value = has ? v : "stage"; x.onchange = () => edit(() => on(x.value));
    return x;
  }
  // the cards a place's draw can name: any with pictures. The same names colour the box and go along
  const drawCards = (c) => P.cards.filter((x) => x !== c && !x.of && (isSubject(x) || x.kind === "picture") && (x.pics || []).length);
  const drawNamed = (c) => { const cs = drawCards(c), rx = nameRx(cs), hit = new Set(((rx && (c.drawWords || "").match(rx)) || []).map((x) => x.toLowerCase())); return cs.filter((x) => hit.has(x.name)); };
  // ---- a place's picture made from words: four are rendered, and one of them is chosen. Asked for beside + Pictures, in the
  // window the card is made in (it renders once the card is) or on its panel. One render at a time: the rest wait their turn
  let makeQ = [], makeNow = null;   // { id, lib: the library's card, more: four more of the same words }; makeNow: the one on its way to Comfy
  const makeShown = new Map();      // a card's id -> its box of words opened or put away by hand
  const makeAt = (q) => (q.lib ? Object.values(lib).flatMap((e) => e.cards) : P.cards).find((x) => x.id === q.id) || null;
  const drawsOf = (c) => (c.draws && c.draws.list) || [], runOf = (c, d) => d.run || c.draws.run;
  const isChosen = (c, d) => !!c.drawn && c.drawn.seed === d.seed && (!c.drawn.run || c.drawn.run === runOf(c, d)) && (c.pics || []).some((x) => sameFile(x, c.drawn.file));
  const drawsOpen = (c) => (c.draws.open == null ? !drawsOf(c).some((d) => isChosen(c, d)) : c.draws.open);
  function madeState(c) {   // now: rendering; wait: its turn is to come; pick: there to choose from; null
    if (c.kind !== "place") return null;
    const is = (q) => !!q && makeAt(q) === c;
    if (is(makeNow) || (job && job.place && is({ id: job.place, lib: job.lib }))) return "now";
    return makeQ.some(is) ? "wait" : drawsOf(c).length && drawsOpen(c) && !drawsOf(c).some((d) => isChosen(c, d)) ? "pick" : null;
  }
  const makeOpen = (c, inWin) => (inWin ? !!c.drawIt : makeShown.has(c.id) ? makeShown.get(c.id) : !!oneLine(c.drawWords) && !drawsOf(c).length);
  function makeTile(c, inWin, small) {   // beside + Pictures: the other way to give a place its picture
    const open = () => { if (!oneLine(c.drawWords) && oneLine(c.is)) c.drawWords = oneLine(c.is); if (inWin) c.drawIt = true; else makeShown.set(c.id, true); };
    return el("div", { class: "add mk" + (small ? "" : " wide"), title: small ? "Create a picture from a description" : null, onclick: () => { if (inWin) edit(open); else { open(); draw(); } const t = $((inWin ? "#dlg .making" : "#insp") + " textarea[data-k=drawWords]"); if (t) t.focus(); } },
      el("span", { text: small ? "Create" : "✎ Create a picture from a description" }));
  }
  function makeRows(c, inWin, inLib) {   // inWin: in the window it is made in. the box of words, how the render is coming along, and what came back
    const out = [], st = inWin ? null : madeState(c), q = { id: c.id, lib: !!inLib };
    if (st === "now" || st === "wait") out.push(el("div", { class: "mkwait" }, el("i"), el("span", { class: "grow", text: (st === "now" ? "Rendering. " : "Rendering starts when the render before it is done. ") + "The pictures will pop up here to choose from." }),
      makeNow ? null : el("button", { text: "Cancel", onclick: () => { if (st === "now") stopJob(); else { makeQ = makeQ.filter((x) => makeAt(x) !== c); draw(); } } })));
    else if (makeOpen(c, inWin)) {
      const back = el("div", { class: "back" }), ta = field(c, "drawWords", "textarea", { placeholder: "Describe the place, the light and where the camera sits; name any card that should be in it." });
      const hl = el("div", { class: "hl" }, back, ta), ahead = nameAhead(ta, back, () => saidNames(drawCards(c)));
      const paint = () => {   // the cards it names coloured in, as in a shot's words
        const cs = drawCards(c), rx = nameRx(cs), kind = new Map(cs.map((x) => [x.name, x.kind])), t = c.drawWords || "", esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        back.innerHTML = (rx ? t.split(rx).map((x, k) => (k % 2 ? `<mark class="${kind.get(x.toLowerCase())}">${esc(x)}</mark>` : esc(x))).join("") : esc(t)) + "\n "; ahead();
      };
      const typed = ta.oninput; ta.oninput = () => { typed(); paint(); }; ta.onscroll = () => { back.scrollTop = ta.scrollTop; }; paint();
      const shut = ibtn("✕", "Put this away", () => { if (inWin) edit(() => { delete c.drawIt; }); else { makeShown.set(c.id, false); draw(); } });
      out.push(fld("The picture to create", hl, { cls: "draww", right: shut }));
      if (inWin) {
        const up = making.up, add = up ? `when ${callIt(making.parent)} is ${making.lib ? "saved to the library" : "added to the film"}` : `when you press ${making.lib ? "Save to library" : "Add to film"}`;
        out.push(el("div", { class: "note", text: `Rendering starts ${add}. The pictures will pop up on this card to choose from.` }));
      } else out.push(el("div", { class: "row cbtns" }, el("button", { text: "Create", onclick: () => {
        if (!oneLine(c.drawWords)) { say("Describe the place first.", true); ta.focus(); return; }
        makePics([c], { lib: q.lib, more: drawsOf(c).length > 0 && c.draws.words === c.drawWords.trim() });
      } })));
    }
    if (!inWin && drawsOf(c).length) {
      const list = drawsOf(c), none = !list.some((d) => isChosen(c, d));
      const d = el("details", { class: "sec mkpick" }, el("summary", {}, el("span", { class: "st", text: `Pictures to choose from (${list.length})` })),
        none ? el("div", { class: "note", text: "Click a picture to see it larger and choose it." }) : null,
        el("div", { class: "pics draws" }, ...list.map((x, k) => el("div", { class: "p" + (isChosen(c, x) ? " on" : "") }, el("img", { src: drawURL(c, x), onclick: () => seeDraws(c, k) })))),
        el("div", { class: "row cbtns" }, el("button", { text: "Four more", disabled: !!st && st !== "pick", onclick: () => makePics([c], { lib: q.lib, more: true }) })));
      d.open = drawsOpen(c);
      d.ontoggle = () => { if (d.open === drawsOpen(c)) return; c.draws.open = d.open; if (inLib) libSoon(); else saveAside(); };
      out.push(d);
    }
    return out;
  }
  const drawURL = (c, d) => `/h3royale/run/${runOf(c, d)}/${d.file}`;
  function seeDraws(c, at) {   // the pictures one at a time, large: the arrows (or the arrow keys) go through them
    const list = drawsOf(c), imgs = list.map((d) => el("img", { src: drawURL(c, d), draggable: "false" })), n = el("span", { class: "dim sm" });
    const use = el("button", { class: "go", onclick: () => { closeDialog(); pickDraw(c, list[at]); } });
    const go = (k) => { at = (k + list.length) % list.length; imgs.forEach((x, i) => x.classList.toggle("on", i === at)); n.textContent = `${at + 1} of ${list.length}`; const on = isChosen(c, list[at]); use.textContent = on ? "Chosen" : "Choose this one"; use.disabled = on; };
    const side = (cls, glyph, by, tip) => el("button", { class: cls, text: glyph, title: tip, disabled: list.length < 2, onclick: () => go(at + by) });
    dialog(el("div", { class: "picsee" }, dlgHead(`Pictures of ${callIt(c)}`), el("div", { class: "seen" }, side("prev", "‹", -1, "The one before (←)"), el("div", { class: "seenpic" }, ...imgs), side("next", "›", 1, "The next one (→)")), dlgFoot(n, use)));
    go(at);
  }
  // the cards that asked for a picture in the window they were made in, with what is to be rendered on them; one with nothing described has its box open instead
  function askedFor(cards) {
    return cards.filter((x) => {
      if (!x.drawIt) return false;
      delete x.drawIt; if (!oneLine(x.drawWords)) x.drawWords = oneLine(x.is);
      if (!oneLine(x.drawWords)) makeShown.set(x.id, true);
      return !!oneLine(x.drawWords);
    });
  }
  function makePics(cards, o = {}) {
    if (!cards.length) return;
    for (const c of cards) { makeShown.delete(c.id); makeQ.push({ id: c.id, lib: !!o.lib, more: !!o.more }); }
    draw(); makeNext();
  }
  async function makeNext() {   // the next one waiting, once nothing of this film is rendering
    if (job || roll || makeNow) return;
    let c = null; while (makeQ.length && !c) { makeNow = makeQ.shift(); c = makeAt(makeNow); if (!c || !oneLine(c.drawWords)) c = null; }
    if (!c) { if (makeNow) { makeNow = null; draw(); } return; }
    draw();
    const q = makeNow; try { await drawPlace(c, q); } finally { makeNow = null; }
    draw(); if (!job) makeNext();
  }
  async function drawPlace(c, { more, lib: inLib }) {
    if (job) return;
    if (!hidden && !await noted()) { makeQ = []; return; }
    c.drawSeed = more && c.drawSeed ? c.drawSeed + 4 : c.drawSeed || newSeed(); if (!inLib) save();
    const said = c.drawWords.trim();
    const S = Object.assign({}, P.settings, NODES, { name: `${P.name || "Storyboard"} · place ${c.name}`, seed: 1, seeds_per_arm: 1, arms: "", mode: "places only", shots: 1, same_seed: false,
                                              place: true, place_prompt: c.drawWords.trim(), place_seed: c.drawSeed, more_places: [] });
    // a card with pictures named in the words is in the place: sent as a one-shot film with those cards on it would be
    const named = drawNamed(c);
    let media = [];
    if (named.length) {
      const keep = P, sh = Object.assign(newShot(), { text: c.drawWords.trim() });
      let C;
      try { P = Object.assign({}, keep, { shots: [sh], uses: named.map((x) => ({ id: uid(), card: x.id, a: sref(sh), b: sref(sh) })), takes: {}, picks: {} }); C = compile({ noMods: true }); }
      finally { P = keep; }
      let r;
      try { r = await post("/h3royale/sb/plan", { storyboard: C.storyboard, prompt: C.prompt, pictures: C.pics.length, tracks: C.tracks, sounds: C.sounds.length, seed: 1, checks: checks() }); }
      catch (e) { r = { error: e.message }; }
      const pc = (r.pieces || [])[0];
      if (r.error || !pc) { say(`The pictures of ${callIt(c)} can't be made: ` + (r.error || "nothing came back for them"), true); return; }
      S.place_prompt = pc.prompt;
      media = (pc.media || []).filter((m) => /^picture_\d+$/.test(m)).map((m) => refItem("picture", C.pics[+m.slice(8) - 1]));
    }
    const words = { prompt: "{place}", storyboard: "" };
    const G = { "10": { class_type: "H3RoyaleWords", inputs: { words } }, "50": { class_type: "H3RollingRoyale", inputs: { prompt: ["10", 0], storyboard: ["10", 1], settings: S } } };
    if (media.length) { G["20"] = { class_type: "MiniMaxH3MediaLoader", inputs: { media_state: JSON.stringify(media) } }; G["50"].inputs.references = ["20", 0]; }
    let pid;
    try { pid = (await post("/prompt", { prompt: G, extra_data: { extra_pnginfo: { h3royale_film: P.id } } })).prompt_id; }
    catch (e) { say("Comfy didn't take it: " + e.message, true); return; }
    job = { pid, place: c.id, lib: !!inLib, more: !!more, words: said, refs: [], names: [], sigs: new Map(), snaps: new Map(), busy: new Set(), t0: Date.now(), run: null };
    say(`The pictures of ${callIt(c)}: in Comfy's queue…`);
    saveAside(); poll();
  }
  async function pickDraw(c, d) {
    try {
      const run = runOf(c, d), got = await fetch(drawURL(c, d)); if (!got.ok) throw new Error("it isn't there any more");
      const blob = await got.blob();
      const f = await upload(new File([blob], `place_${c.name}_${d.seed}.png`, { type: "image/png" }));
      edit(() => { const was = c.drawn ? (c.pics || []).findIndex((x) => sameFile(x, c.drawn.file)) : -1; c.pics = c.pics || []; if (was >= 0) c.pics[was] = f; else c.pics.unshift(f); c.drawn = { seed: d.seed, run, file: f }; c.draws.open = false; });
    } catch (e) { say("Couldn't keep that picture: " + e.message, true); }
  }
  // the footage lane: shots added after the last one until the video under the bar is covered, with bridges between them,
  // each as long as was asked for (the owner, 12-27: chosen, as on the original rolling node)
  const videoLeft = (u) => { const at = startsAt(); return filmLeft(u) - (at.get(u.b) + blockLen(u.b) - at.get(u.a)); };   // frames of it past its bar's end
  const BRIDGES = GRID.map((g) => g - 44).filter((g) => g > 0);   // what a bridge can be on screen, with 22 of each shot under it
  const coverLens = (sh) => { const k = pref["sb.cover"] || {}; return { shot: GRID.includes(+k.shot) ? +k.shot : nearestLen(rawOn(sh)), bridge: BRIDGES.includes(+k.bridge) ? +k.bridge : 63 }; };   // as chosen the last time
  // does the shot it is put on take the length too: it is the film's last, and no other video on it would lose its end
  const coverFirst = (sh) => sh === P.shots[P.shots.length - 1] && !P.uses.some((u) => u.b === sref(sh) && (cardOf(u.card) || {}).kind === "video" && timed(u));
  function coverVideo(u, { shot, bridge, first }) {   // the bar over the shots after it, then over new ones at the film's end, until the video is all used
    const c = cardOf(u.card), from = shotOf(u.a), grid = (n) => GRID.filter((g) => g <= n).pop(); if (!c || !clipFrames(c) || !from) return;
    if (first) { from.len = shot; from.trim = null; derive(); }
    for (let k = P.shots.indexOf(shotOf(u.b)) + 1; k < P.shots.length && videoLeft(u) >= 22; k++) u.b = sref(P.shots[k]);
    let ours = first ? from : null;   // the last shot, where its length is ours to settle
    for (let n = 0; n < 400; n++) {
      const left = videoLeft(u), last = P.shots[P.shots.length - 1];
      if (left < 22) break;
      let len = grid(Math.min(shot, left - bridge)), kind = "flow", over = bridge;
      if (left - bridge < 39 && last === ours) {   // too little for a bridge and a shot: shared with the shot before it, or that one runs on to the end
        const all = last.len + left;
        if (all - bridge < 95 && all <= GRID[GRID.length - 1]) { last.len = grid(all); derive(); break; }
        if (all - bridge < 95) over = BRIDGES.filter((x) => x <= all - 95).pop();
        last.len = grid(all - over - grid((all - over) / 2)); len = grid(all - over - last.len);
      } else if (left - bridge < 22) { kind = "cut"; len = grid(Math.min(shot, left)); }
      last.join.kind = kind; if (kind === "flow") last.join.len = over;
      const sh = Object.assign(newShot(), { len, frames: len });
      P.shots.push(sh); derive(); ours = sh;
      for (const x of P.uses) if (x.b === sref(last)) x.b = sref(sh);   // what was on the last shot is on the new one too
      u.b = sref(sh);
    }
  }
  // what covering it from shot k on comes to: laid over a copy of the film, which is then let go. -> {n: shots it is on, added}
  function coverCount(c, k, lens, from) {
    const film = P; P = JSON.parse(JSON.stringify(P));
    try { const was = P.shots.length, u = { id: uid(), card: c.id, a: sref(P.shots[k]), b: sref(P.shots[k]), use: "ref", in: from }; P.uses.push(u); coverVideo(u, lens); return { n: P.shots.indexOf(shotOf(u.b)) - k + 1, added: P.shots.length - was }; }
    finally { P = film; derive(); }
  }
  // the two lengths, to type or step: lens is changed in place, then on()
  function coverRows(lens, on) {
    const row = (label, k, list) => {
      const box = el("input", { type: "text", title: "Type the length, then press Enter" }), less = el("button", { text: "−", title: "Shorter" }), more = el("button", { text: "+", title: "Longer" });
      const show = () => { box.value = secs(lens[k]); less.disabled = lens[k] === list[0]; more.disabled = lens[k] === list[list.length - 1]; };
      const set = (v) => { lens[k] = v; show(); on(); }, step = (d) => () => set(list[list.indexOf(lens[k]) + d]);
      box.onchange = () => { const w = typedLen(box.value); if (w) set(list.reduce((m, x) => (Math.abs(x - w.f) < Math.abs(m - w.f) ? x : m))); else show(); };   // to the nearest H3 can make
      box.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") show(); if (e.key === "Enter" || e.key === "Escape") box.blur(); };
      less.onclick = step(-1); more.onclick = step(1); show();
      return prow(label, el("div", { class: "len" }, less, el("span", {}, box), more), { cls: "lenrow" });
    };
    const each = lens.first ? "Each" : "Each new";
    return el("div", { class: "cover" }, row(`${each} shot`, "shot", GRID), row(`${each} bridge`, "bridge", BRIDGES));
  }
  const coverKeep = ({ shot, bridge }) => H3P.keep("sb.cover", { shot, bridge });
  function askCover(u) {   // the rest of a video whose bar stops short of its end
    const c = cardOf(u.card), k = P.shots.indexOf(shotOf(u.a)), lens = { ...coverLens(shotOf(u.a)), first: false }, count = () => coverCount(c, k, lens, vin(u));
    const put = () => guarded(() => coverVideo(u, lens));
    if (!count().added) { put(); return; }
    const go = el("button", { class: "go", onclick: () => { closeDialog(); coverKeep(lens); put(); } }), show = () => { go.textContent = `Cover all of it (${count().n} shots)`; };
    show();
    dialog(dlgHead(`Cover all of ${c.name}`), coverRows(lens, show), dlgFoot(null, el("button", { text: "Cancel", onclick: closeDialog }), go));
  }
  // The length a shot takes from a video put on it: the video's (the part its card uses), or the nearest the bridges beside
  // it leave room for. It keeps its own where another video on it would lose its end, and where a recording or a video
  // runs on from it over the shots after, which would no longer be in time with it
  function lenFor(c, sh) {
    const now = rawOn(sh), n = clipFrames(c); if (!n) return now;
    let f = GRID.filter((g) => g <= n + 2).pop() || GRID[0];
    const pos = posMap(), at = startsAt(), p = pos.get(sref(sh)), end = at.get(sref(sh)) + now, later = P.shots.indexOf(sh) < P.shots.length - 1;
    const films = P.uses.filter((u) => (cardOf(u.card) || {}).kind === "video" && timed(u) && pos.get(u.a) <= p && p <= pos.get(u.b));
    if (f < now && films.length) return now;
    if (later && (films.some((u) => pos.get(u.b) > p) || P.uses.some((u) => howOf(u) === "copy" && timed(u) && soundFrom(u) < end && soundTo(u) > end + 1))) return now;
    while (f !== now && !fits(() => { sh.len = f; sh.trim = null; })) { const g = f + (f > now ? -17 : 17); if ((g - now) * (f - now) <= 0) return now; f = g; }
    return f;
  }
  // a video put on shots (ks: their numbers from 0): what it is for. One shot takes the video's length; how much of it is
  // asked when it is longer than one shot can be, or than the several it is put on
  const VIDEO_WAYS = [["swap", "Put someone in it", () => "Your character takes the place of someone in the video."],
                      ["ref", "A reference for my prompts", (c) => `Write {${c.name}} in a prompt to say what to use from the video.`],
                      ["continue", "Carry on from where it ends", () => "The shot starts on the video's last frames."],
                      ["guide", "Follow its layout and camera", () => "The shots keep the video's framing and camera movement. Your prompts say what is in them."]];
  function askVideo(c, ks) {
    return new Promise((done) => {
      const runs = []; for (const k of ks) { const r = runs[runs.length - 1]; if (r && r[1] === k - 1) r[1] = k; else runs.push([k, k]); }
      const [a, b] = runs[0], one = runs.length === 1, solo = one && a === b, over = clipFrames(c) - GRID[GRID.length - 1] >= 22;
      const long = one && (solo ? over : videoLeft({ card: c.id, a: sref(P.shots[a]), b: sref(P.shots[b]) }) >= 22);
      const set = startOk(c, (c.start || {}).use) ? c.start.use : null;   // chosen on its card: only how much of a long one is left to ask
      let use = set || "swap", all = long;
      const lens = { ...coverLens(P.shots[a]), first: solo && coverFirst(P.shots[a]) }, count = () => (long ? coverCount(c, a, lens) : { n: 0 });
      const ways = el("div", { class: "ways" }), how = el("div", { class: "seg" }), rows = coverRows(lens, () => paint());
      const paint = () => {
        ways.replaceChildren(...VIDEO_WAYS.filter(([k]) => !basic() || !USE_TIER[k]).map(([k, t, says]) => el("button", { class: "way" + (k === use ? " on" : ""), "data-use": k, onclick: () => { use = k; paint(); $(".way.on", ways).focus(); } }, el("b", { text: t }), el("span", { class: "dim sm", text: says(c) }))));
        const { n, added } = count(); rows.style.display = all && (added || lens.first) ? "" : "none";
        how.replaceChildren(...[[true, `Cover all of it (${n} shot${n === 1 ? "" : "s"})`], [false, a === b ? "Just this shot" : `Just these ${b - a + 1} shots`]].map(([v, t]) => el("button", { class: all === v ? "on" : "", text: t, onclick: () => { all = v; paint(); } })));
        len.style.display = long && use !== "continue" ? "" : "none";
      };
      const len = part(`The video is ${secs(clipFrames(c))}, ${a === b ? "the shot" : "the shots"} ${secs(startsAt().get(sref(P.shots[b])) + blockLen(sref(P.shots[b])) - startsAt().get(sref(P.shots[a])))}`, [how, rows]);
      paint();
      const put = async () => {
        closeDialog(); let u;
        await guarded(() => { if (solo && !long && use !== "continue") { const sh = P.shots[a], f = lenFor(c, sh); if (f !== rawOn(sh)) { sh.len = f; sh.trim = null; derive(); } }
          for (const [x, y] of runs) { u = { id: uid(), card: c.id, a: sref(P.shots[x]), b: sref(P.shots[use === "continue" ? x : y]), ...freshUse(c), use }; if (use !== "swap") delete u.who; P.uses.push(u); }
          if (long && all && use !== "continue") coverVideo(u, lens); });
        if (long && all && use !== "continue") coverKeep(lens);
        if (P.uses.includes(u)) select("use", u.id);
        done(true);
      };
      if (set && !(long && use !== "continue")) { put(); return; }
      dialog(dlgHead(set ? `How much of ${c.name}?` : `What is ${c.name} for?`), set ? null : ways, len, dlgFoot(null, el("button", { text: "Cancel", onclick: () => { closeDialog(); done(false); } }), el("button", { class: "go", text: ks.length === 1 ? "Put it on the shot" : "Put it on the shots", onclick: put })));
    });
  }
  // what follows someone through a video for "Remake only around who they replace": asked once whether it is there (not known: nothing is said)
  const SAM = "sam3.1_multiplex_fp16.safetensors"; let sam = null;
  const hasSam = () => (sam = sam || getJSON("/models/checkpoints").then((l) => !Array.isArray(l) || l.includes(SAM)).catch(() => true));
  // what each use of a sound's or a video's bar does, on hovering its list
  const USE_TIPS = { swap: "Each shot under the bar gets the stretch of the video that falls on it, from the bar's start.",
                     ref: "Each shot under the bar is handed the stretch of the video that falls on it, from the bar's start. Its name in curly brackets in a prompt means the video.",
                     guide: "Each shot under the bar is steered by the stretch of the video that falls on it, from the bar's start. The words still say what is in it.",
                     continue: "The shot the bar starts on opens on the video's last frames and goes on from there. Nothing is added to the words." };
  function useFields(u, c) {
    const out = [], start = u === c.start, inLib = making ? making.lib : sel.type === "lib";   // start: what its bars start with, not one of them
    const pick = (opts, v, on, title) => { const x = el("select", { title: title || null }, ...opts.map(([k, t]) => el("option", { value: k, text: t }))); x.value = v == null ? "" : v; x.onchange = () => edit(() => on(x.value)); return x; };
    const tick = (text, v, on, o) => tk(text, v, (x) => edit(() => on(x)), o);
    const people_ = start && inLib ? [] : P.cards.filter((x) => x.kind === "person" && !x.of);   // the library's cards name no one of a film's
    if (c.kind === "person") return [prow("They are", pick([["", "on screen"], ["voice", "a narrator: heard, not seen"]], heardUse(u) ? "voice" : "", (v) => setHeard(u, !!v)))];
    if (!start && !c.file && !isMod(c)) return [el("div", { class: "note warn", text: "This card has no file yet." })];
    if (isMod(c) && !fileMod(c)) return [el("div", { class: "note warn", text: `${(c.vmod || c.mod).name} isn't in the RefMod library any more, so H3 isn't handed it.` })];
    const md = isMod(c);
    const change = (v) => {
      if (start) { u.use = v; delete u.db; return; }
      if (v === "own" && !u.is && !u.keep) {   // starts from what the last choice would have sent, to change
        const L = fileLines(u), how = howOf(u), w = (u.who || []).map(cardOf).filter(Boolean);
        const song = "fully_copy - <Audio> is reused 1:1 as the complete final audio track";
        const keep = L.plain ? ["fully_copy - <Audio> is reused 1:1 as the target video's complete final audio track."] : !L.sung ? L.keep : [w.length === 1 ? `${song}; it is {${w[0].name}}'s singing voice and the band behind ${{ she: "her", he: "him", they: "them" }[w[0].pron || "she"]}.`
          : w.length ? `${song}; its singing voices belong to ${listed(w.map((p) => `{${p.name}}`))}, and the music is the band behind them.` : `${song}: the film's soundtrack over the scene. No one in the scene sings it.`];
        Object.assign(u, { is: L.is.join("\n"), keep: keep.join("\n"), job: L.job, sum: L.sum, amb: L.sung || L.plain ? "<Audio> only, copied exactly as the complete final audio track." : L.amb, how: how === "under" || how === "frames" || how === "guide" ? "whole" : how, sound: keepsSound(u) });
      }
      setUse(u, v);
    };
    out.push(prow(c.kind === "sound" ? "Used as" : "It is for", pick((start && c.kind === "video" && !md ? [["", "choose when I put it on a shot"]] : []).concat(USES[c.kind].filter(([k]) => (md ? modUses(c).includes(k) : (c.kind !== "video" || u.a[0] === "s" || k === "own") && (k === u.use || (k !== "own" && (!basic() || !USE_TIER[k]))))).map(([k, t]) => [k, t])), u.use, change, USE_TIPS[u.use]), c.kind === "sound" ? { tip: USES.sound.filter(([k]) => k !== "own" && (!md || modUses(c).includes(k))).map(([k, t]) => `${t}: ${H3Cards.choice("sound", k)}`).join("\n") } : {}));
    if (start && making && H3Cards.choice(c.kind, u.use)) out.push(el("div", { class: "note", text: H3Cards.choice(c.kind, u.use) }));
    if (start && !u.use) return out;
    if (c.kind === "video" && P.uses.includes(u)) out.push(vidShapeNote(c, u.use));
    if (c.kind === "video" && !["frames", "whole"].includes(howOf(u)) && P.uses.includes(u) && videoLeft(u) >= 22) out.push(el("div", { class: "row nb" }, el("span", { class: "note grow", text: `${secs(videoLeft(u))} of the video is past this bar.` }),
      el("button", { text: "Cover all of it", title: "The bar goes on over the shots after it, and shots are added at the film's end for the rest", onclick: () => askCover(u) })));
    if (u.use === "ref" && c.kind === "video" && P.uses.includes(u)) {
      const pos = posMap(), quiet = P.shots.filter((s) => pos.get(u.a) <= pos.get(sref(s)) && pos.get(sref(s)) <= pos.get(u.b) && !(s.text || "").includes(`{${c.name}}`)), about = (P.about || "").includes(`{${c.name}}`);
      if (quiet.length && !about) out.push(el("div", { class: "note warn", text: `Write {${c.name}} in the prompt to say what to use from the video. Not in it yet: ${quiet.length > 6 ? `${quiet.length} shots` : quiet.map((s) => `shot ${P.shots.indexOf(s) + 1}`).join(", ")}.` }));
    }
    if (filmed(u) && P.uses.includes(u) && clipFrames(c) > 1) {   // the part it starts at, typed: the video is dragged along in its bar for the rest
      const t = el("input", { type: "number", min: 0, step: 0.1, value: +(vin(u) / FPS).toFixed(2), title: "Where in the video the bar starts" });
      t.onchange = () => edit(() => { const v = Math.max(0, Math.min(clipFrames(c) - 1, Math.round((+t.value || 0) * FPS))); if (v) u.in = v; else delete u.in; });
      out.push(prow("Starts", [t, el("span", { class: "dim sm", text: "s into the video" })], { cls: "lens" }));
    }
    if (vidSize(u)) out.push(...((x) => (u.size ? x : tier(3, x)))([prow("Size", pick(VSIZES, vidSize(u), (v) => { u.size = v; }), { tip: "The size H3 is handed it at." })]));
    const who = (none) => pick([["", none], ...people_.map((p) => [p.id, p.name])], (u.who || [])[0] || "", (v) => { u.who = v ? [v] : []; });
    const note = (text, warn) => el("div", { class: "note" + (warn ? " warn" : ""), text });
    const px = (label, k, min, max, step, v) => slider(label, { min, max, step, value: v, rest: MASK0[k], fmt: (x) => x + " px", set: (x) => edit(() => { u[k] = x; }) });   // the mask window's sliders: set on release
    const job = () => pick([["", "nothing"], ...JOBS.map((j) => [j, j]), ["video editing + audio reuse", "video editing + audio reuse"]], u.job || "", (v) => { u.job = v; });
    if (c.kind === "sound" && timed(u) && !placed(u) && P.uses.includes(u)) {
      const begins = startsAt(), bl = blockLen;
      const bar = (begins.get(u.b) + bl(u.b) - begins.get(u.a)) / FPS, len = (+c.t1 || c.dur || 0) - (+c.t0 || 0);
      if (len && len < bar - 0.05) out.push(note(`The recording runs out ${(bar - len).toFixed(1)} s before this bar ends (it is ${len.toFixed(1)} s, the bar ${bar.toFixed(1)} s). Shorten the bar, or widen the part the card uses.`, true));
    }
    if (placed(u) && P.uses.includes(u)) {   // where it starts, typed: the bar is dragged for the rest
      const K = timesOf(u), t = el("input", { type: "number", min: 0, step: 0.1, value: +((+u.off || 0) / FPS).toFixed(2), title: "Seconds into the shot or bridge it starts in" });
      t.onchange = () => guarded(() => startSound(u, K.at.get(u.a) + Math.max(0, +t.value || 0) * FPS));
      out.push(prow("Starts", [t, el("span", { class: "dim sm", text: `s into ${u.a[0] === "s" ? "shot " : "the bridge after shot "}${P.shots.indexOf(shotOf(u.a)) + 1}` })], { cls: "lens" }));
    }
    if (u.use === "copy") {
      const level = slider("Level", { min: -30, max: 12, step: 1, value: +u.db || 0, rest: 0, fmt: (v) => `${v > 0 ? "+" : ""}${v} dB`, tip: "0 = as loud as the file is.", set: (v) => edit(() => { if (+v) u.db = +v; else delete u.db; }) });
      out.push(...(musicUse(u) && !+u.db ? tier(2, level) : [level]), tick("It's music", musicUse(u), (v) => { u.music = v; }));
      const [p1, p2] = people_.map((p) => p.name);
      if (musicUse(u)) out.push(el("div", { class: "subh", text: "Who sings it", title: "No one ticked: a soundtrack no one on screen sings." }), ...people_.map((p) => tick(p.name, (u.who || []).includes(p.id), (v) => { u.who = (u.who || []).filter((x) => x !== p.id); if (v) u.who.push(p.id); })),
        ...((x) => (u.quiet === false ? [x] : tier(2, x)))(tick("Mouths stay closed where no one sings or speaks", u.quiet !== false, (v) => { u.quiet = v; })),
        note("In each shot's words: " + (p1 || "zara") + " sings “…”."));
      else out.push(note(`Write what is heard in each shot: ${p1 || "zara"} says “…”, ${p2 || p1 || "ben"} laughs, the door slams.`));
    } else if (u.use === "under") {
      if (u.db == null) u.db = 0;
      out.push(slider("Level", { min: -40, max: 12, step: 1, value: u.db, rest: 0, fmt: (v) => `${v > 0 ? "+" : ""}${v} dB`, tip: "Against the scene. 0 = as loud as the scene is.", set: (v) => edit(() => { u.db = v; }) }));
    } else if (looped(u)) {
      if (u.db == null) u.db = -10;
      out.push(slider("Level", { min: -40, max: 12, step: 1, value: u.db, rest: -10, fmt: (v) => `${v > 0 ? "+" : ""}${v} dB`, tip: "Against the scene. 0 = as loud as the scene is.", set: (v) => edit(() => { u.db = v; }) }),
        slider("Fade in and out", { min: 0, max: 5, step: 0.25, value: ambFade(u) / FPS, rest: 0.5, fmt: (v) => v + " s", tip: "Overlap two ambiences by this much and one passes into the other.", set: (v) => edit(() => { if (v === 0.5) delete u.fade; else u.fade = Math.round(v * FPS); }) }),
        start ? null : note("Drag either end of its bar to where the ambience starts and stops."));
    } else if (u.use === "ref" && c.kind === "video") { /* the prompts say it */ }
    else if (u.use === "ref") out.push(fld("What to take from it", field(u, "of", "textarea", { placeholder: md ? "the warm, unhurried tone of the voice" : "the song playing quietly from the jukebox across the diner: background music in the room" }), { cls: "cf" }),
      md ? null : tick("It runs along with the film", u.along, (v) => { u.along = v; }, { tip: "A song: each shot gets the stretch that falls on it. Unticked: the whole recording for every shot, as a sound to imitate." }));
    else if (u.use === "swap") {
      const ofBox = lineBox(u, "of", "Say who they replace: the man in the pirate hat");
      ofBox.onchange = () => (making ? makePaint() : draw());   // the remake-around tick needs it
      out.push(start && !people_.length ? null : prow("Who goes in", who(start ? "the film's first character" : "no one yet")), fld("Who they replace", ofBox, { cls: "cf" }),
        ...(c.hasAudio ? [tick("Keep the video's own sound", u.sound !== false, (v) => { u.sound = v; })] : []));
      const t = tick("Remake only around who they replace", masked(u), (v) => { u.masked = v; }, { tip: "The rest of each frame stays the video's own.", disabled: !oneLine(u.of) });
      if (!oneLine(u.of)) t.title = "Say who they replace first";
      out.push(t);
      if (masked(u)) {
        const m = maskOf(u), need = el("div", { class: "note warn" }, "Download ", el("a", { href: "https://huggingface.co/Comfy-Org/sam3.1/tree/main/checkpoints", target: "_blank", text: SAM }), " and put it in Comfy's models/checkpoints folder. This needs it to find who they replace.");
        need.style.display = "none"; hasSam().then((ok) => { if (!ok) need.style.display = ""; }); out.push(need);
        out.push(px("Widen by", "grow", 0, 64, 4, m.grow), px("Soften edge", "feather", 0, 64, 4, m.feather),
          tick("Remake everything else instead", m.invert, (v) => { u.invert = v; }, { tip: "Keep who they replace as filmed and remake everything else." }),
          prow("H3 is shown it", pick([["off", "as filmed"], ["blur", "blurred"], ["invert", "a negative"], ["blur_invert", "blurred, as a negative"]], m.hide, (v) => { u.hide = v; }), { tip: "In the video H3 is shown, the area remade is:" }));
        if (m.hide === "blur" || m.hide === "blur_invert") out.push(px("Blur by", "blur", 1, 64, 1, m.blur));
      }
    } else if (u.use === "guide") {
      out.push(prow("Steered by", pick([["edges, people free", "its edges, with the people in it left out (drawn freely)"], ["edges", "its edges, people included"], ["as is", "the video itself: it is a guide already (edges, depth or a pose)"]], u.guide || "edges, people free", (v) => { u.guide = v; })),
        slider("Strength", { min: 0.05, max: 2, step: 0.05, value: u.strength ?? 1, rest: 1, fmt: (v) => v.toFixed(2), tip: "How hard it steers. 1 = fully.", set: (v) => edit(() => { u.strength = Math.min(2, Math.max(0.05, +v || 1)); }) }));
    }
    else if (u.use === "continue") {
      const sh0 = shotOf(u.a), fk = "tail:" + (sh0 || {}).id;
      const fitsTail = (v) => { if (start || v === (+u.tail || 22)) return true; if (clipFrames(c) && v > clipFrames(c)) return false; const o = u.tail, had = faults().has(fk); u.tail = v; const ok = had || !faults().has(fk); u.tail = o; return ok; };
      const tl = [prow("Starts on", pick([[5, "5 frames"], [22, "22 frames (carries its pace)"], [39, "39 frames"]].filter(([v]) => fitsTail(v)), u.tail || 22, (v) => { u.tail = +v; }), { tip: "How much of its end the shot starts on." })];
      out.push(...(u.tail && +u.tail !== 22 ? tl : tier(3, tl)));
    } else {
      const level = c.kind === "video" ? LEVELS : [["reference", "its qualities, not the recording itself"], ["fully_copy", "the recording itself, all of it"], ["partially_copy", "the recording itself, part of it"], ["weak_reference", "only a loose likeness"]];
      out.push(fld("What it is", field(u, "is", "textarea", { placeholder: c.kind === "video" ? "a storm seen from a window" : "rain on a tin roof" }), { cls: "cf" }),
        fld("What to take from it", field(u, "keep", "textarea", { placeholder: "only the rhythm of the lightning" }), { cls: "cf" }),
        prow("H3 keeps", pick(level, u.level || (c.kind === "video" ? "weak_reference" : "reference"), (v) => { u.level = v; }), { tip: "A line that names its own level goes by that." }),
        prow("Job", job(), { tip: "The kind of job on the summary's label." }));
      if (md) { /* a RefMod is handed over as it is */ }
      else if (c.kind === "sound") out.push(prow("H3 gets", pick([["whole", "the whole recording, for every shot"], ["roll", "the stretch that falls on each shot"], ["copy", "it is the shots' sound"]], u.how || "whole", (v) => { u.how = v; })));
      else {
        out.push(prow("H3 gets", pick([["whole", "the whole video, for every shot"], ...(u.a[0] === "s" ? [["roll", "the stretch that falls on each shot"]] : [])], u.how === "roll" ? "roll" : "whole", (v) => { u.how = v; })));
        if (c.hasAudio) out.push(tick("Its own sound is the shot's sound", u.sound, (v) => { u.sound = v; }));
      }
      out.push(sec("use:more", "More", [fld("Added to the summary", field(u, "sum", "textarea"), { cls: "cf" }), fld("In place of the soundscape", field(u, "amb", "input", { type: "text" }), { cls: "cf" })],
        { force: !!(oneLine(u.sum) || oneLine(u.amb)) }));   // anything set always shows
    }
    if (c.kind === "video" && howOf(u) !== "whole" && howOf(u) !== "frames" && P.uses.includes(u)) {
      const at = startsAt(), len = clipFrames(c) && filmLeft(u), bar = at.get(u.b) + blockLen(u.b) - at.get(u.a);
      if (len && bar > len + 1) out.push(note(`The video runs out ${secs(bar - len)} before this bar ends: from there each shot is handed its last frame. Shorten the bar, widen the part the card uses, or match the shot to it.`, true));
    }
    if (c.kind === "video" && howOf(u) !== "frames") {
      const len = (+c.t1 || c.dur || 0) - (+c.t0 || 0) - vin(u) / FPS, sh = u.a[0] === "s" && P.uses.includes(u) ? shotOf(u.a) : null, f = len ? GRID.filter((g) => g <= Math.round(len * FPS) + 2).pop() || GRID[0] : 0;
      // a shot's length is what is on screen (12-17): setting its rendered length did nothing. One shot under the bar, or the whole video handed over
      const one = sh && (u.a === u.b || howOf(u) === "whole"), can = one && f && rawOn(sh) !== f && fits(() => { sh.len = f; sh.trim = null; });
      if (one && f && rawOn(sh) !== f) out.push(el("div", { class: "row nb" }, el("span", { class: "note grow", text: `The video is ${len.toFixed(1)} s${vin(u) ? " from where it starts" : ""}, the shot ${secs(rawOn(sh))}.` }),
        el("button", { text: "Match the shot", disabled: !can, title: can ? `Make the shot ${secs(f)}` : "Its bridges overlap more of it than that", onclick: () => edit(() => { sh.len = f; sh.trim = null; derive(); }) })));
      if (len > 15.2 && howOf(u) === "whole") out.push(note("H3 takes about 15 seconds of video at a time. Choose a part that long on the card.", true));
    }
    return out;
  }
  // how long a file is and whether a video has sound in it
  async function probe(c) {
    const url = viewURL(c.file), v = document.createElement(c.kind === "sound" ? "audio" : "video"); v.preload = "metadata"; v.muted = true;
    const dur = await new Promise((ok) => { v.onloadedmetadata = () => ok(isFinite(v.duration) ? v.duration : 0); v.onerror = () => ok(0); setTimeout(() => ok(0), 8000); v.src = url; });
    let has = c.kind === "sound";
    if (!has) try { const b = await (await fetch(url)).arrayBuffer(), a = new OfflineAudioContext(1, 1, 44100); has = (await a.decodeAudioData(b)).length > 0; } catch (e) { has = false; }
    return { dur, hasAudio: has };
  }
  const kindOf = (what) => (what === "voice" || what === "sound" ? "sound" : what === "video" || what === "clip" ? "video" : "picture");
  async function applyFiles(c, what, got) {   // files now in Comfy's input folder, put on the card
    onWay(c, 1); let info = null;
    try { if (got.length && (what === "sound" || what === "video")) info = await probe({ kind: c.kind, file: got[0] }); } finally { onWay(c, -1); }
    if (got.length) edit(() => { if (what === "thumb") c.thumb = got[0]; else if (what === "voice") { c.voice = got[0]; delete c.vmod; } else if (info) { Object.assign(c, info, { file: got[0], t0: 0, t1: 0 }); delete c.mod; delete c.vmod; } else if (what === "picture") { c.pics = [got[0]]; delete c.mod; } else if (what === "media") { const v = got.vids || new Set(), ps = got.filter((g) => !v.has(g)), vs = got.filter((g) => v.has(g)); if (ps.length) c.pics = [...(c.pics || []), ...ps]; if (vs.length) c.clips = [...(c.clips || []), ...vs]; } else if (what === "clip") c.clips = [...(c.clips || []), ...got]; else c.pics = [...(c.pics || []), ...got]; });
  }
  function cardFiles(c, what) {   // a card's box: what its window takes from this computer, and what is done with it
    const multi = !["voice", "sound", "video", "picture", "thumb"].includes(what);
    const accept = what === "voice" || what === "sound" ? "audio/*,video/*" : what === "video" || what === "clip" ? "video/*" : what === "media" ? "image/*,video/*" : "image/*";
    const not = "That box takes " + ({ voice: "a sound", sound: "a sound", video: "a video", clip: "videos", media: "pictures or videos" }[what] || "a picture") + ".";
    return { accept, multi, not, take: async (files) => {
      const got = []; onWay(c, 1);
      for (const f of files) { try { const g = await upload(f); got.push(g); if (what === "media" && f.type.startsWith("video/")) (got.vids = got.vids || new Set()).add(g); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); } }   // media: pictures and videos together, each put where its kind goes
      onWay(c, -1); applyFiles(c, what, got);
    } };
  }
  const pickFiles = (c, what) => openFiles(cardFiles(c, what));
  // files already on Comfy's machine, anywhere in its input or output folder, newest first. One from the output
  // folder is copied into the input folder first, where the media loader takes its files from
  function fromComfy(kind, multi, done) {
    let where = "input", list = [], shown = 120;
    const chosen = [], grid = el("div", { class: "fgrid" }), find = el("input", { type: "text", placeholder: "Type part of a name or folder", style: "flex:1" });
    const tabs = [["input", "Input folder"], ["output", "Output folder"]].map(([w, t]) => el("button", { text: t, onclick: () => { where = w; chosen.length = 0; load(); } }));
    const addB = el("button", { class: "go", text: "Add", disabled: true, onclick: () => take(chosen.slice()) });
    const view = (f) => { const i = f.lastIndexOf("/"); return `/view?type=${where}&filename=${encodeURIComponent(f.slice(i + 1))}&subfolder=${encodeURIComponent(i < 0 ? "" : f.slice(0, i))}`; };
    const paint = () => {
      grid.textContent = ""; tabs.forEach((b, k) => b.classList.toggle("on", (k ? "output" : "input") === where));
      const q = find.value.trim().toLowerCase(), hits = list.filter((x) => !q || x.file.toLowerCase().includes(q));
      for (const x of hits.slice(0, shown)) {
        const tile = el("div", { class: "f" + (chosen.includes(x.file) ? " on" : ""), title: x.file },
          kind === "picture" ? el("img", { src: view(x.file), loading: "lazy", draggable: "false" }) : el("div", { class: "noimg", text: kind === "sound" ? "♪" : kind === "lut" ? "LUT" : "▶" }),
          el("div", { class: "n", text: x.file.split("/").pop() }));
        tile.onclick = () => { if (!multi) return take([x.file]); const k = chosen.indexOf(x.file); if (k >= 0) chosen.splice(k, 1); else chosen.push(x.file); addB.disabled = !chosen.length; addB.textContent = chosen.length ? `Add ${chosen.length}` : "Add"; paint(); };
        grid.append(tile);
      }
      if (hits.length > shown) grid.append(el("button", { text: `Show more (${hits.length - shown})`, onclick: () => { shown += 240; paint(); } }));
      if (!hits.length) grid.append(el("div", { class: "dim sm", text: list.length ? "Nothing with that in its name." : "Nothing of this kind in this folder." }));
    };
    find.oninput = () => { shown = 120; paint(); };
    const load = async () => {
      grid.textContent = "Reading the folder…"; tabs.forEach((b, k) => b.classList.toggle("on", (k ? "output" : "input") === where));
      try { list = await getJSON(`/h3royale/files?where=${where}&kind=${kind}`); } catch (e) { list = []; grid.textContent = "Couldn't read the folder: " + e.message; return; }
      paint();
    };
    async function take(files) {
      const got = [];
      for (const f of files) {
        if (where === "input") { got.push(f); continue; }
        try { const blob = await (await fetch(view(f))).blob(); got.push(await upload(new File([blob], f.replace(/[\\/]/g, "_"), { type: blob.type }))); }
        catch (e) { say("Couldn't bring in " + f + ": " + e.message, true); }
      }
      closeDialog(); if (got.length) done(got);
    }
    dialog(dlgHead("From Comfy's folders"), el("div", { class: "row", style: "gap:6px" }, el("div", { class: "seg" }, ...tabs), find), grid,
      multi ? dlgFoot(null, addB) : null);
    load(); find.focus();
  }

  // ---- how a picture, a video or a sound is set up for H3, as the media loader sets it up: a crop dragged on it,
  // quarter turns, mirror and a size cap (pictures); a crop and mirror (videos); the stretch used, dragged on a strip
  // of the clip or the sound's waveform (videos and sounds). Shown here as H3 will get it
  const filmShape = () => {
    const S = P.settings || {}, m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)/.exec(S.aspect_ratio || "");
    if (/Custom/.test(S.aspect_ratio || "") && Array.isArray(S.resolution) && S.resolution[1]) return S.resolution[0] / S.resolution[1];
    return m ? +m[1] / +m[2] : 0;
  };
  const SHAPES = () => [["", "any shape"], ...(filmShape() ? [["film", "the film's shape"]] : []), ["1", "1:1"], [String(16 / 9), "16:9"], [String(9 / 16), "9:16"], [String(4 / 3), "4:3"], [String(3 / 4), "3:4"]];
  const PIC_CAPS = [2048, 1920, 1600, 1280, 1024, 832];   // the media loader's own size presets
  const wholeCrop = (c) => !c || (c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.999 && c.h >= 0.999);
  const fitShape = (c, an) => {   // the largest rectangle of that shape (in units of the frame) about c's centre
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let w = 1, h = 1 / an; if (h > 1) { h = 1; w = an; }
    return { x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)), w, h };
  };
  // a crop rectangle over ov (laid exactly over what is cropped): dragged inside to move it, by its edges and corners
  // to size it, anywhere else to draw a new one. get(): {x, y, w, h} (0..1) or null for all of it; set(r) on release;
  // shape(): the shape to hold, in units of the frame (w / h), 0 for any
  function cropper(ov, get, set, shape) {
    const r = el("div", { class: "cropr" }, ...["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((k) => el("div", { class: "ch " + k, "data-h": k })));
    ov.append(r);
    let cur = get() || { x: 0, y: 0, w: 1, h: 1 };
    const put = () => Object.assign(r.style, { left: cur.x * 100 + "%", top: cur.y * 100 + "%", width: cur.w * 100 + "%", height: cur.h * 100 + "%" });
    const hold = (c, an, h, was) => {
      let w = c.w, hh = c.h;
      if (h === "n" || h === "s") w = hh * an; else hh = w / an;
      if (w > 1) { w = 1; hh = w / an; } if (hh > 1) { hh = 1; w = hh * an; }
      let x = h.includes("w") ? was.x + was.w - w : c.x, y = h.includes("n") ? was.y + was.h - hh : c.y;
      return { x: Math.max(0, Math.min(1 - w, x)), y: Math.max(0, Math.min(1 - hh, y)), w, h: hh };
    };
    ov.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault(); e.stopPropagation();
      const R = ov.getBoundingClientRect(), at = (ev) => [Math.max(0, Math.min(1, (ev.clientX - R.left) / R.width)), Math.max(0, Math.min(1, (ev.clientY - R.top) / R.height))];
      const [x0, y0] = at(e), h = e.target.dataset.h || (r.contains(e.target) && !wholeCrop(cur) ? "move" : "new"), was = Object.assign({}, cur), an = shape();
      ov.setPointerCapture(e.pointerId);
      ov.onpointermove = (m) => {
        const [x, y] = at(m);
        if (h === "move") cur = { x: Math.max(0, Math.min(1 - was.w, was.x + x - x0)), y: Math.max(0, Math.min(1 - was.h, was.y + y - y0)), w: was.w, h: was.h };
        else {
          let L = was.x, T = was.y, Rt = was.x + was.w, B = was.y + was.h;
          if (h === "new") { L = Math.min(x0, x); Rt = Math.max(x0, x); T = Math.min(y0, y); B = Math.max(y0, y); }
          else { if (h.includes("w")) L = Math.min(x, Rt - 0.02); if (h.includes("e")) Rt = Math.max(x, L + 0.02); if (h.includes("n")) T = Math.min(y, B - 0.02); if (h.includes("s")) B = Math.max(y, T + 0.02); }
          cur = { x: L, y: T, w: Rt - L, h: B - T };
          if (an) cur = hold(cur, an, h === "new" ? (x < x0 ? "w" : "e") + (y < y0 ? "n" : "s") : h, h === "new" ? { x: x0, y: y0, w: 0, h: 0 } : was);
        }
        put();
      };
      ov.onpointerup = ov.onpointercancel = () => {
        ov.onpointermove = ov.onpointerup = ov.onpointercancel = null;
        if (cur.w < 0.02 || cur.h < 0.02) cur = was;
        put(); set(wholeCrop(cur) ? null : Object.assign({}, cur));
      };
    };
    put();
    return { show: (c) => { cur = c || { x: 0, y: 0, w: 1, h: 1 }; put(); } };
  }
  const shapePick = (get, on) => { const x = el("select", { title: "The shape the crop keeps" }, ...SHAPES().map(([v, t]) => el("option", { value: v, text: t }))); x.value = get(); x.onchange = () => on(x.value); return x; };
  const shapeOf = (v) => (v === "film" ? filmShape() : +v || 0);

  // a picture: drag on it to crop, turn it, mirror it, cap its size. apply(ref) with what was set, on Done
  function editPicture(ref, apply) {
    const s = refSet(ref), file = refFile(ref), img = new Image();
    let rot = s.rotate || 0, mir = !!s.mirror, crop = s.crop || null, size = s.size || 0, shape = "";
    const cv = el("canvas", {}), ov = el("div", { class: "cropov" }), stage = el("div", { class: "cropstage" }, cv, ov), info = el("span", { class: "dim sm grow" });
    const W = () => (rot % 180 ? img.naturalHeight : img.naturalWidth), H = () => (rot % 180 ? img.naturalWidth : img.naturalHeight);
    const an = () => (shapeOf(shape) ? shapeOf(shape) * H() / W() : 0);
    const cr = cropper(ov, () => crop, (c) => { crop = c; paint(); }, an);
    function paint() {
      if (!img.naturalWidth) return;
      const k = Math.min(Math.min(720, window.innerWidth * 0.85) / W(), window.innerHeight * 0.55 / H(), 1);
      cv.width = Math.max(1, Math.round(W() * k)); cv.height = Math.max(1, Math.round(H() * k));
      const g = cv.getContext("2d");
      g.save(); g.translate(cv.width / 2, cv.height / 2); if (mir) g.scale(-1, 1); g.rotate(rot * Math.PI / 180);   // turned, then mirrored
      g.drawImage(img, -img.naturalWidth * k / 2, -img.naturalHeight * k / 2, img.naturalWidth * k, img.naturalHeight * k); g.restore();
      cr.show(crop);
      const cw = Math.round((crop ? crop.w : 1) * W()), ch = Math.round((crop ? crop.h : 1) * H()), sc = size && Math.max(cw, ch) > size ? size / Math.max(cw, ch) : 1;
      info.textContent = `H3 is handed ${Math.round(cw * sc)} × ${Math.round(ch * sc)}`;
      mirB.classList.toggle("on", mir);
    }
    const turn = (d) => {   // the crop turns with the picture
      const cw = (d > 0) !== mir, c = crop; rot = (rot + d + 360) % 360;
      if (c) crop = cw ? { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - c.x - c.w, w: c.h, h: c.w };
      if (crop && an()) crop = fitShape(crop, an());
      paint();
    };
    const mirB = el("button", { text: "⇄ Mirror", onclick: () => { mir = !mir; if (crop) crop = Object.assign({}, crop, { x: 1 - crop.x - crop.w }); paint(); } });
    const cap = el("select", {}, el("option", { value: "0", text: "as it is" }), ...PIC_CAPS.map((v) => el("option", { value: String(v), text: `at most ${v} px` })));
    cap.value = PIC_CAPS.includes(size) ? String(size) : "0"; if (size && !PIC_CAPS.includes(size)) cap.append(el("option", { value: String(size), text: `at most ${size} px` })), cap.value = String(size);
    cap.onchange = () => { size = +cap.value || 0; paint(); };
    img.onload = paint; img.onerror = () => { info.textContent = "The picture can't be read."; };
    img.src = viewURL(file);
    dialog(dlgHead("The picture, as H3 is handed it"),
      el("div", { class: "dim sm", style: "margin-bottom:6px", text: "Drag on the picture to crop it." }),
      el("div", { class: "cropwrap" }, stage),
      el("div", { class: "row", style: "margin-top:10px;gap:6px;flex-wrap:wrap" },
        el("button", { text: "↺ Turn left", onclick: () => turn(-90) }), el("button", { text: "↻ Turn right", onclick: () => turn(90) }), mirB,
        shapePick(() => shape, (v) => { shape = v; if (an()) crop = fitShape(crop || { x: 0, y: 0, w: 1, h: 1 }, an()); paint(); }),
        el("button", { text: "Whole picture", onclick: () => { crop = null; paint(); } })),
      el("div", { class: "row", style: "margin-top:8px;gap:6px" }, el("span", { text: "Largest side H3 is handed" }), cap),
      dlgFoot(info, el("button", { class: "go", text: "Done", onclick: () => { closeDialog(); const r = mkRef(file, { rotate: rot, mirror: mir, crop, size }); if (r !== ref) apply(r); } })));
  }
  // a person's video or a voice: its stretch, and for a video its crop and mirror. apply(ref) on Done
  function editClip(ref, snd, apply) {
    const s = refSet(ref), file = refFile(ref), st = { t0: (s.trim || {}).start || 0, t1: (s.trim || {}).end || 0, crop: s.crop || null, mirror: !!s.mirror };
    const T = trimmer({ file, snd, get: () => st, put: (o) => { Object.assign(st, o); T.paint(); } });
    dialog(dlgHead(snd ? "The voice sample, as H3 is handed it" : "The video, as H3 is handed it"), el("div", { class: "trimdlg" }, T.box),
      dlgFoot(null,
        el("button", { class: "go", text: "Done", onclick: () => { closeDialog(); const r = mkRef(file, { crop: st.crop, mirror: st.mirror, trim: { start: st.t0, end: st.t1 } }); if (r !== ref) apply(r); } })));
    requestAnimationFrame(T.paint);
  }

  // a sound's or a video's stretch on its waveform or a strip of its frames, and a video's crop on its frame and its
  // mirror: in a window, from the card's panel
  const waves = new Map();          // file -> its samples at 8 kHz (null: no sound in it)
  const strips = new Map();         // file -> {dur, frames: [{t, bmp}]}, a strip of its frames as they are read
  async function waveOf(file) {
    if (!waves.has(file)) {
      let d = null;
      try { const b = await (await fetch(viewURL(file))).arrayBuffer(), a = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(b); d = a.getChannelData(0); } catch (e) {}
      waves.set(file, d);
    }
    return waves.get(file);
  }
  function stripOf(file, onFrame) {   // frames of a video read one after another, each repainting the strip
    if (strips.has(file)) { const x = strips.get(file); x.on.add(onFrame); return x; }
    const x = { frames: [], on: new Set([onFrame]) }, v = el("video", { preload: "auto" }); v.muted = true;
    strips.set(file, x);
    v.onloadedmetadata = async () => {
      const dur = isFinite(v.duration) ? v.duration : 0, n = Math.max(8, Math.min(120, Math.ceil(dur * 3))), hgt = 72;
      if (!dur || !v.videoWidth) return;
      const wdt = Math.max(8, Math.round(hgt * v.videoWidth / v.videoHeight));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n * dur;
        await new Promise((ok) => { v.onseeked = ok; v.currentTime = t; setTimeout(ok, 3000); });
        const c = el("canvas", { width: wdt, height: hgt }); c.getContext("2d").drawImage(v, 0, 0, wdt, hgt);
        x.frames.push({ t, bmp: c });
        for (const f of x.on) f();
      }
    };
    v.src = viewURL(file);
    return x;
  }
  const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
  // o: {file, snd, dur, get: () => {t0, t1 (0 = its end), crop, mirror}, put: (changed) => ...}; -> {box, paint}
  function trimmer(o) {
    const file = o.file, snd = o.snd, cur = () => o.get();
    const med = el(snd ? "audio" : "video", { src: viewURL(file), preload: "auto" }), cv = el("canvas", {}), play = el("button", { text: "▶ Play this part" }), info = el("span", { class: "grow sm" });
    const ov = snd ? null : el("div", { class: "cropov" }), inner = snd ? null : el("div", { class: "vinner" }, med, ov), stage = snd ? med : el("div", { class: "vstage" }, inner);
    let shape = "";
    const an = () => (shapeOf(shape) && med.videoWidth ? shapeOf(shape) * med.videoHeight / med.videoWidth : 0);
    const cr = snd ? null : cropper(ov, () => cur().crop, (c) => o.put({ crop: c }), an);
    const mirB = snd ? null : el("button", { text: "⇄ Mirror", title: "Flip it left to right before H3 is handed it", onclick: () => { const c = cur().crop; o.put({ mirror: !cur().mirror, crop: c ? Object.assign({}, c, { x: 1 - c.x - c.w }) : null }); } });
    const tools = snd ? [] : [mirB, shapePick(() => shape, (v) => { shape = v; if (an()) o.put({ crop: fitShape(cur().crop || { x: 0, y: 0, w: 1, h: 1 }, an()) }); }),
                              el("button", { text: "Whole frame", onclick: () => o.put({ crop: null }) })];
    const box = el("div", { class: "trim" }, stage, cv, el("div", { class: "row", style: "gap:6px;flex-wrap:wrap" }, play, info, el("button", { text: "Use all of it", onclick: () => o.put({ t0: 0, t1: 0 }) }), ...tools),
      el("div", { class: "dim sm", text: (snd ? "" : "Drag on the picture to crop it. ") + "Drag the two handles to choose the part H3 is handed. Click to listen from a point, wheel to zoom, shift + wheel to move along. Space plays." }));
    let dur = o.dur || 0, from = 0, to = 0, A = 0, B = 0, drag = null, data = null, loud = 1, stop = null, placed = false, frames = null;   // A, B: the stretch in view; placed: a point was clicked to listen from
    const read = () => { const c = cur(); from = Math.min(+c.t0 || 0, dur); to = +c.t1 && +c.t1 > from ? Math.min(+c.t1, dur) : dur; };
    const X = (t) => (t - A) / (B - A || 1) * cv.clientWidth, T = (x) => Math.max(0, Math.min(dur, A + x / cv.clientWidth * (B - A)));
    const fit = () => {   // the frame laid out at its own shape, as large as there is room for, the crop drawn over it
      if (snd || !med.videoWidth) return;
      const sw = stage.clientWidth, sh = stage.clientHeight || 300, k = Math.min(sw / med.videoWidth, sh / med.videoHeight);
      Object.assign(inner.style, { width: Math.round(med.videoWidth * k) + "px", height: Math.round(med.videoHeight * k) + "px" });
    };
    function paint() {
      if (!box.isConnected || !dur) return;
      if (!drag) read();
      if (!B) B = dur;
      if (!snd) { med.style.transform = cur().mirror ? "scaleX(-1)" : ""; cr.show(cur().crop); mirB.classList.toggle("on", !!cur().mirror); fit(); }
      const w = cv.clientWidth, h = cv.clientHeight, r = window.devicePixelRatio || 1, g = cv.getContext("2d");
      if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
      const on = "#e0c14e", off = "#4a4d55", mid = h / 2;
      if (frames && frames.frames.length) {   // a strip of the clip's frames, each slot the nearest frame read
        const fw = Math.max(8, h * frames.frames[0].bmp.width / frames.frames[0].bmp.height);
        for (let x = 0; x < w; x += fw) {
          const t = T(x + fw / 2); let best = frames.frames[0];
          for (const f of frames.frames) if (Math.abs(f.t - t) < Math.abs(best.t - t)) best = f;
          g.drawImage(best.bmp, x, 0, fw, h);
        }
      }
      const strip = !!(frames && frames.frames.length), top0 = strip ? h * 0.62 : 0, hh = strip ? h - top0 : h, m2 = top0 + hh / 2;
      for (let x = 0; x < w && (data || !strip); x++) {
        const t = A + x / w * (B - A); let top = 0.02;
        if (data) { const i = Math.floor(t * 8000), n = Math.max(1, Math.ceil((B - A) / w * 8000)), step = Math.max(1, Math.floor(n / 60)); for (let k = i; k < i + n && k < data.length; k += step) top = Math.max(top, Math.abs(data[k]) / loud); }
        g.fillStyle = t >= from && t <= to ? on : off; g.fillRect(x, m2 - top * hh / 2 * .92, 1, Math.max(1, top * hh * .92));
      }
      g.fillStyle = strip ? "#000a" : "#0008"; g.fillRect(0, 0, Math.max(0, X(from)), h); g.fillRect(X(to), 0, Math.max(0, w - X(to)), h);
      g.fillStyle = "#c9cdd6"; for (const [t, d] of [[from, 0], [to, -1]]) { const x = X(t); g.fillRect(x - 1, 0, 2, h); g.fillRect(x + (d ? -10 : 0), mid - 16, 10, 32); }
      g.fillStyle = "#e4e6ea"; g.fillRect(X(med.currentTime), 0, 1, h);
      info.textContent = `from ${clock(from)} to ${clock(to)} · ${(to - from).toFixed(2)} s of ${clock(dur)}`;
      play.textContent = med.paused ? "▶ Play this part" : "❚❚ Pause";
    }
    const tick = () => { if (!box.isConnected) { med.pause(); return; } if (stop != null && med.currentTime >= stop) { med.pause(); med.currentTime = from; placed = false; } paint(); if (!med.paused) requestAnimationFrame(tick); };
    med.onplay = tick; med.onpause = med.onseeked = paint;
    med.onloadedmetadata = () => { if (isFinite(med.duration)) dur = med.duration; B = dur; read(); med.currentTime = from; paint(); };
    play.onclick = () => { if (!med.paused) { med.pause(); return; } if (!placed && (med.currentTime < from || med.currentTime >= to - 0.02)) med.currentTime = from; stop = med.currentTime < to - 0.02 ? to : null; med.play(); };
    cv.onpointerdown = (e) => {
      const x = e.offsetX, near = (t, side) => { const d = (x - X(t)) * side; return d > -7 && d < 14; };   // a handle is grabbed on its own side
      cv.setPointerCapture(e.pointerId);
      drag = near(from, 1) ? "from" : near(to, -1) ? "to" : "head";
      cv.onpointermove = (m) => {
        const t = T(m.offsetX);
        if (drag === "from") from = Math.max(0, Math.min(t, to - 0.1)); else if (drag === "to") to = Math.min(dur, Math.max(t, from + 0.1));
        if (drag === "head" || !snd) med.currentTime = drag === "from" ? from : drag === "to" ? to : t;   // a video shows the frame the handle is on
        paint();
      };
      cv.onpointerup = cv.onpointercancel = () => {
        const was = drag, a = +from.toFixed(2), b = to >= dur - 0.02 ? 0 : +to.toFixed(2), c = cur();
        cv.onpointermove = cv.onpointerup = cv.onpointercancel = null; drag = null;
        if (was === "head") { placed = true; stop = med.currentTime < to ? to : null; paint(); return; }
        placed = false; med.currentTime = was === "from" ? from : Math.max(from, to - 2);   // ready to hear the edge that was moved
        if (a !== (+c.t0 || 0) || b !== (+c.t1 || 0)) o.put({ t0: a, t1: b }); else paint();
      };
      if (drag === "head") cv.onpointermove(e);
    };
    cv.onwheel = (e) => {
      e.preventDefault(); if (!dur) return;
      const span = B - A;
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const d = (e.deltaX || e.deltaY) / 800 * span, s0 = Math.max(0, Math.min(dur - span, A + d)); A = s0; B = s0 + span; }
      else { const t = T(e.offsetX), next = Math.max(Math.min(1, dur), Math.min(dur, span * Math.pow(1.0015, e.deltaY))), k = (t - A) / span; A = Math.max(0, Math.min(dur - next, t - k * next)); B = A + next; }
      paint();
    };
    new ResizeObserver(() => { if (box.isConnected) paint(); }).observe(cv);
    if (!snd) { new ResizeObserver(() => { if (box.isConnected) fit(); }).observe(stage); frames = stripOf(file, () => { if (box.isConnected) paint(); }); }
    waveOf(file).then((d) => { data = d; if (d) { loud = 0.01; for (let i = 0; i < d.length; i += 7) loud = Math.max(loud, Math.abs(d[i])); } paint(); });
    return { box, paint, med };
  }
  function trimCard(card) {   // a sound or video card's part, crop and mirror, put on the card on Done
    const snd = card.kind === "sound", st = { t0: +card.t0 || 0, t1: +card.t1 || 0, crop: card.crop || null, mirror: !!card.mirror };
    const T = trimmer({ file: card.file, snd, dur: card.dur, get: () => st, put: (o) => { Object.assign(st, o); T.paint(); } });
    dialog(dlgHead(snd ? "The sound, as H3 is handed it" : "The video, as H3 is handed it", () => { T.med.pause(); closeDialog(); }), el("div", { class: "trimdlg" }, T.box),
      dlgFoot(null,
        el("button", { class: "go", text: "Done", onclick: () => { T.med.pause(); closeDialog(); edit(() => { for (const [k, x] of Object.entries(st)) { if (x == null || x === false) delete card[k]; else card[k] = x; } }); } })));
    requestAnimationFrame(T.paint);
  }


  // ---------------------------------------------------------------- the player
  // The viewer and Play film play the blocks' kept takes as they are: the clips loaded ahead in turn, so a join
  // has no gap, two at once over a dissolve, and drawn through a shader that does what the engine does when it puts
  // the film together (rolling_timeline: post_film, grade): the same formulas, so Print Film gets what was seen.
  // Speed is the clip's playbackRate (its pitch kept), reverse a copy Comfy writes backwards, a freeze the clip
  // held on its frame, volume and fades through Web Audio.
  const VS = "attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }";
  const GRADE = `precision highp float;
varying vec2 uv;
uniform sampler2D ta, tb, la0, la1, la2, la3, lb0, lb1, lb2, lb3;
uniform float w, ga, gb;
uniform int na, nb;
uniform vec4 pa[4], qa[4], ma[4], pb[4], qb[4], mb[4];
const vec3 L = vec3(0.2126, 0.7152, 0.0722);
vec3 cube(sampler2D t, vec3 c, vec4 m) {   // a 3D LUT, trilinear: m = its size, slices across, the texture's width, height
  float n1 = m.x - 1.0, z = c.b * n1, z0 = min(floor(z), n1 - 1.0), r0 = floor((z0 + 0.5) / m.y), r1 = floor((z0 + 1.5) / m.y);
  vec2 rg = c.rg * n1 + 0.5, o0 = vec2(z0 - r0 * m.y, r0) * m.x, o1 = vec2(z0 + 1.0 - r1 * m.y, r1) * m.x;
  return mix(texture2D(t, (o0 + rg) / m.zw).rgb, texture2D(t, (o1 + rg) / m.zw).rgb, z - z0);   // red, green by the texture's filter; blue by hand
}
vec3 tint(vec3 c, vec4 p, vec4 q, vec4 m, sampler2D t) {   // warmth, brightness, contrast, saturation, gamma, the LUT, black and white
  float W = p.x / 100.0; c.r *= 1.0 + 0.2 * W; c.b *= 1.0 - 0.2 * W;
  c += p.y / 200.0;
  c = (c - 0.5) * (1.0 + p.z / 100.0) + 0.5;
  float y = dot(c, L); c = y + (c - y) * (p.w / 100.0);
  c = clamp(c, 0.0, 1.0);
  c = pow(c, vec3(1.0 / q.x));
  if (m.x > 1.5 && q.z > 0.0) c = mix(c, cube(t, c, m), q.z);
  if (q.y > 0.5) c = vec3(dot(c, L));
  return c;
}
void main() {
  vec3 a = texture2D(ta, uv).rgb, b = texture2D(tb, uv).rgb;
  if (na > 0) a = tint(a, pa[0], qa[0], ma[0], la0);
  if (na > 1) a = tint(a, pa[1], qa[1], ma[1], la1);
  if (na > 2) a = tint(a, pa[2], qa[2], ma[2], la2);
  if (na > 3) a = tint(a, pa[3], qa[3], ma[3], la3);
  if (nb > 0) b = tint(b, pb[0], qb[0], mb[0], lb0);
  if (nb > 1) b = tint(b, pb[1], qb[1], mb[1], lb1);
  if (nb > 2) b = tint(b, pb[2], qb[2], mb[2], lb2);
  if (nb > 3) b = tint(b, pb[3], qb[3], mb[3], lb3);
  a = clamp(a, 0.0, 1.0) * ga; b = clamp(b, 0.0, 1.0) * gb;
  gl_FragColor = vec4(mix(a, b, w), 1.0);
}`;
  const takeURL = (f) => (f.startsWith("tutorial_") ? `/h3royale/page/${f}` : `/h3royale/sb/take/${P.id}/${f}`), revURL = (f) => `/h3royale/sb/rev/${P.id}/${f}`;
  const looksOn = (ref) => onAtRef(ref).filter((c) => c.kind === "look" && (colourWords(c) || lutOn(c))).map(tintOf);
  // a block as the player plays it: where it starts in the film as shown, how long, which clip and which of its frames
  const pxOf = (url) => url.replace("/h3royale/sb/take/", "/h3royale/sb/proxy/").replace(/^\/h3royale\/sb\/rev\/(.*)$/, "/h3royale/sb/proxy/$1?rev=1");
  function segOf(ref, at, alone) {
    const b = blockOf(ref), t = picked(ref), shot = !isFlow(b), file = t ? clipOf(ref) : null;
    const a = shot ? cutA(b) : 0, k = Math.max(1, rawOn(b) - a - (shot ? cutB(b) : 0)), [f1, f2] = frz(b);
    const N = t ? (t.snap && t.snap.on) || rawOn(b) : rawOn(b), rev = shot && !!b.rev;
    return { ref, b, shot, at, out: onScreen(b), d: alone ? 0 : disOf(b), file, url: file ? (rev ? revURL(file) : takeURL(file)) : null,
             a, k, sp: spd(b), rev, f1, f2, core: shot ? coreLen(b) : k, N, base: rev ? N - a - k : a, tints: looksOn(ref).slice(0, 4),
             fade: fadeOf(b), gain: gainOf(b), pics: file ? [] : picsOn(ref), state: stateOf(ref), label: shot ? `shot ${P.shots.indexOf(shotOf(ref)) + 1}` : `bridge after shot ${P.shots.indexOf(shotOf(ref)) + 1}` };
  }
  const picsOn = (ref) => { const cs = onAtRef(ref); return cs.filter((c) => (isSubject(c) || c.kind === "picture") && !heardOnly(cs, c)).map(thumbURL).filter(Boolean).slice(0, 5); };   // who and what is on a block, by their pictures
  function filmProgram() {
    const at = screenAt(), out = [];
    P.shots.forEach((s, i) => { out.push(segOf(sref(s), at.get(sref(s)), false)); if (hasJoin(i) && s.join.kind === "flow") out.push(segOf(jref(s), at.get(jref(s)), false)); });
    return out;
  }
  // the clip frame a block shows on its frame j (the engine's post_frames, in the clip as kept or as written backwards)
  function clipFrame(g, j) {
    if (!g.shot) return Math.max(0, Math.min(g.N - 1, j));
    const e = Math.max(g.f1, Math.min(g.core - 1 - g.f2, j)), idx = Math.min(g.k - 1, Math.floor(e * g.sp + 1e-6));
    return Math.max(0, Math.min(g.N - 1, g.base + idx));
  }
  const fadeAt = (g, j) => { const [fi, fo] = g.fade; return Math.min(1, fi && j < fi ? j / fi : 1, fo && j >= g.out - fo ? (g.out - 1 - j) / fo : 1); };
  const player = (() => {
    let box = null, cv = null, gl = null, prog = null, U = {}, black = null, pool = [], ctx = null, raf = 0, flt = false; const phs = new Map(), lts = new Map();
    let segs = [], range = [0, 1], loop = false, playing = false, t0 = 0, f0 = 0, fNow = 0, key = "", ui = {}, cap = "", lastSize = "";
    const now = () => (playing ? f0 + (performance.now() - t0) / 1000 * FPS : fNow);
    function texOf() { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
    function setup() {
      cv = el("canvas", { class: "screen" });
      gl = cv.getContext("webgl", { preserveDrawingBuffer: true, premultipliedAlpha: false, alpha: false });
      if (!gl) return false;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, GRADE)); gl.linkProgram(prog); gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ["ta", "tb", "w", "ga", "gb", "na", "nb", "pa", "qa", "ma", "pb", "qb", "mb"]) U[n] = gl.getUniformLocation(prog, n.length === 2 && "pqm".includes(n[0]) ? n + "[0]" : n);
      gl.uniform1i(U.ta, 0); gl.uniform1i(U.tb, 1);
      for (let i = 0; i < 4; i++) { gl.uniform1i(gl.getUniformLocation(prog, "la" + i), 2 + i); gl.uniform1i(gl.getUniformLocation(prog, "lb" + i), 6 + i); }   // the LUTs: units 2-5, 6-9
      flt = !!(gl.getExtension("OES_texture_float") && gl.getExtension("OES_texture_float_linear"));
      black = texOf(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
      for (let k = 0; k < 6; k++) {   // the clips: what shows, the next, a dissolve's second, and the last ones used, kept loaded
        const v = el("video", { class: "clip", preload: "auto", playsinline: "" }); v.muted = true; v.preservesPitch = true;
        const p = { v, tex: texOf(), src: "", seg: null, ready: false, gain: null, used: 0 };
        v.addEventListener("loadeddata", () => { p.ready = true; }); v.addEventListener("seeked", () => { p.drawn = false; });
        pool.push(p);
      }
      return true;
    }
    function sound() {   // Web Audio, once a click has allowed it
      if (!ctx) { try { ctx = new AudioContext(); master = ctx.createGain(); master.connect(ctx.destination); setLevel();
        for (const p of pool) { p.gain = ctx.createGain(); p.gain.gain.value = 0; ctx.createMediaElementSource(p.v).connect(p.gain).connect(master); p.v.muted = false; } } catch (e) { ctx = null; } }
      if (ctx && ctx.state === "suspended") ctx.resume();
    }
    // the volume over everything, and mute: the person's own, kept in Comfy and shared with the results page
    let master = null, muted = null;
    const level = () => (muted ? 0 : Math.max(0, Math.min(1, +pref.volume)));
    function setLevel() { if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02); if (ui.mute) { ui.mute.textContent = muted ? "🔇" : "🔊"; ui.mute.classList.toggle("on", muted); ui.mute.title = muted ? "Unmute" : "Mute"; } if (ui.vol) { ui.vol.value = pref.volume; fillRange(ui.vol, 0); } }
    function load(p, g, url) { if (p.src !== url) { p.src = url; p.ready = false; p.hasTex = false; p.v.src = url; p.v.load(); } p.seg = g; }
    // a clip's player: the one it is on, else one with its file loaded, else the one used longest ago
    function elFor(g, keep, url = srcOf(g)) {
      let p = pool.find((x) => x.seg && x.seg.ref === g.ref && x.src === url) || pool.find((x) => x.src === url && !keep.has(x));
      if (!p) p = pool.filter((x) => !keep.has(x)).sort((a, b) => a.used - b.used)[0]; if (!p) return null;
      load(p, g, url); keep.add(p); p.used = performance.now(); return p;
    }
    // ---- scrubbing: while the marker is dragged, each clip is shown from its scrubbing copy (every frame a keyframe,
    // made by Comfy the first time, one at a time), so any frame is there at once; let go, and the clip itself
    let scrub = false;
    const pxReady = new Set(), pxTried = new Set(), pxQueue = [];
    const srcOf = (g) => (scrub && pxReady.has(pxOf(g.url)) ? pxOf(g.url) : g.url);
    async function pxWarm() {   // the scrubbing copies asked for one after another, so they are made before they are needed
      if (pxWarm.on) return; pxWarm.on = true;
      while (pxQueue.length) {
        const u = pxQueue.shift();
        try { const r = await fetch(u, { headers: { Range: "bytes=0-0" } }); if (r.ok) pxReady.add(u); } catch (e) { /* the clip itself is scrubbed */ }
      }
      pxWarm.on = false;
    }
    function seekTo(p, t) { const v = p.v, d = v.duration || 1e9; t = Math.max(0, Math.min(d - 0.001, t)); if (Math.abs(v.currentTime - t) > 0.5 / FPS && !v.seeking) v.currentTime = t; }
    // how loud a block's own sound is at its frame j: its volume, fades and dissolves; silent backwards and while a frame is held
    function ownGain(g, j) {
      const J = Math.floor(j); if (g.rev || (g.shot && (J < g.f1 || J >= g.core - g.f2))) return 0;
      let gn = g.gain * fadeAudio(g, j);
      const nx = segs.find((x) => x.d && x.at > g.at && j + g.at >= x.at && j + g.at < x.at + x.d);   // the shot dissolving in over this one
      if (nx) gn *= 1 - Math.min(1, (g.at + j - nx.at) / nx.d);
      return g.d && j < g.d ? gn * Math.min(1, j / g.d) : gn;
    }
    function sync(p, g, f, hush) {   // its clip where the film is: playing at the block's speed, or held on its frame
      const j = f - g.at, J = Math.floor(j), v = p.v;
      const moving = playing && (!g.shot || (J >= g.f1 && J < g.core - g.f2));
      if (moving) {
        const want = ((g.shot ? g.base + j * g.sp : j) + 0.5) / FPS;
        if (v.playbackRate !== g.sp) v.playbackRate = g.sp;
        if (Math.abs(v.currentTime - want) > 0.15 && !v.seeking) v.currentTime = want;
        if (v.paused) v.play().catch(() => {});
      } else { if (!v.paused) v.pause(); seekTo(p, (clipFrame(g, J) + 0.5) / FPS); }
      if (p.gain && ctx) p.gain.gain.setTargetAtTime(moving && !hush ? ownGain(g, j) : 0, ctx.currentTime, 0.015);
    }
    const fadeAudio = (g, j) => { const [fi, fo] = g.fade; return Math.max(0, Math.min(1, fi ? j / fi : 1, fo ? (g.out - j) / fo : 1)); };
    const phImg = new Map();   // a card's picture for a block with no take yet: its address -> the picture, once it has loaded
    const phLoaded = (g) => g.pics.map((u) => { if (!phImg.has(u)) { const i = new Image(); i.src = u; phImg.set(u, i); } const i = phImg.get(u); return i.complete && i.naturalWidth ? i : null; }).filter(Boolean);
    function placeholder(g, pics) {   // a block with no take yet: its cards' pictures and its words on grey, in its place in the film
      const ar = filmShape() || 16 / 9, W = 640, H = Math.round(W / ar), k = Math.max(1, Math.sqrt(1 / ar));   // the film's shape; a tall one is shown small, so larger letters
      const c = el("canvas", { width: W, height: H }), x = c.getContext("2d");
      x.fillStyle = "#202226"; x.fillRect(0, 0, W, H); x.fillStyle = "#9aa"; x.font = 22 * k + "px sans-serif"; x.textAlign = "center";
      const s = pics.length ? Math.min(H * 0.38, (W - 40) / pics.length - 12) : 0, y = H / 2 - (s ? s / 2 + 34 * k : 10 * k);   // the pictures in a row, as squares, between the two lines
      x.fillText(`${g.label} · not rendered yet`, W / 2, y, W - 20); x.font = 16 * k + "px sans-serif";
      pics.forEach((im, i) => { const q = Math.min(im.naturalWidth, im.naturalHeight), px = W / 2 + (i - pics.length / 2) * (s + 12) + 6;
        x.drawImage(im, (im.naturalWidth - q) / 2, (im.naturalHeight - q) / 4, q, q, px, y + 18 * k, s, s); });
      const lines = [""];   // its words, up to three lines of them, never cut inside a word
      for (const w of oneLine(g.b.text).split(/\s+/)) { const t = (lines[lines.length - 1] + " " + w).trim(); if (lines[lines.length - 1] && x.measureText(t).width > W - 40) lines.push(w); else lines[lines.length - 1] = t; }
      if (lines.length > 3) { lines.length = 3; lines[2] += " …"; }
      lines.forEach((t, i) => x.fillText(t, W / 2, (s ? y + 18 * k + s + 30 * k : H / 2 + 25 * k) + i * 21 * k, W - 20));
      return c;
    }
    function bind(unit, p, g) {
      gl.activeTexture(unit === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
      if (!g) { gl.bindTexture(gl.TEXTURE_2D, black); return; }
      if (!g.url) { const pics = phLoaded(g), k = g.label + "|" + (g.b.text || "") + "|" + filmShape() + "|" + pics.map((i) => i.src).join("|"); if (!phs.has(k)) { const t = texOf(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, placeholder(g, pics)); phs.set(k, t); } gl.bindTexture(gl.TEXTURE_2D, phs.get(k)); return; }
      if (!p) { gl.bindTexture(gl.TEXTURE_2D, black); return; }
      gl.bindTexture(gl.TEXTURE_2D, p.tex);   // still finding a frame: its last one stays
      if (p.ready && p.v.readyState >= 2 && !p.v.seeking) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, p.v); p.hasTex = true; }
      else if (!p.hasTex) gl.bindTexture(gl.TEXTURE_2D, black);
    }
    // a LUT as a texture: its blue slices laid out in a grid, each slice n x n with red across and green down
    function lutTex(file) {
      if (lts.has(file)) return lts.get(file);
      const e = { tex: null, m: [0, 0, 0, 0] }; lts.set(file, e);
      lutData(file).then(({ n, u16 }) => {
        const cols = Math.ceil(Math.sqrt(n)), W = cols * n, H = Math.ceil(n / cols) * n, px = flt ? new Float32Array(W * H * 3) : new Uint8Array(W * H * 3);
        for (let b = 0; b < n; b++) { const ox = (b % cols) * n, oy = Math.floor(b / cols) * n;
          for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const s = ((b * n + g) * n + r) * 3, o = ((oy + g) * W + ox + r) * 3;
            for (let k = 0; k < 3; k++) px[o + k] = flt ? u16[s + k] / 65535 : Math.round(u16[s + k] / 257); } }
        gl.activeTexture(gl.TEXTURE2); e.tex = texOf(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, W, H, 0, gl.RGB, flt ? gl.FLOAT : gl.UNSIGNED_BYTE, px);
        e.m = [n, cols, W, H];
      }).catch(() => {});
      return e;
    }
    function tints(g, n, pq, m, unit) { const P4 = new Float32Array(16), Q4 = new Float32Array(16), M4 = new Float32Array(16), ts = g ? g.tints : [];
      ts.forEach((t, i) => { const L = t.lut ? lutTex(t.lut) : null; P4.set([t.warmth, t.brightness, t.contrast, t.saturation], i * 4); Q4.set([t.gamma || 1, t.bw ? 1 : 0, L && L.tex ? t.mix : 0, 0], i * 4);
        if (L && L.tex) M4.set(L.m, i * 4); });
      for (let i = 0; i < 4; i++) { const L = ts[i] && ts[i].lut ? lutTex(ts[i].lut) : null; gl.activeTexture(gl.TEXTURE0 + unit + i); gl.bindTexture(gl.TEXTURE_2D, L && L.tex ? L.tex : black); }
      gl.uniform1i(U[n], ts.length); gl.uniform4fv(U[pq[0]], P4); gl.uniform4fv(U[pq[1]], Q4); gl.uniform4fv(U[m], M4); }
    let arFilm = null, arLast = 0;
    function size() {
      // the shape of a clip this film is showing. While none of them is loaded: the shape the film last had here, or
      // the one it is set to. (A clip of the film open before stays loaded in its player, and that one set the shape
      // until the players had gone round: a film of another shape opened stretched.)
      if (arFilm !== P.id) { arFilm = P.id; arLast = 0; }
      const p = pool.find((x) => x.seg && segs.includes(x.seg) && x.ready && x.v.videoWidth);
      if (p) arLast = p.v.videoWidth / p.v.videoHeight;
      const ar = arLast || filmShape() || 16 / 9;
      const W = box.clientWidth - 20, H = box.clientHeight - 56; let w = W, h = W / ar; if (h > H) { h = H; w = H * ar; }
      const k = `${Math.round(w)}x${Math.round(h)}`; if (k === lastSize) return; lastSize = k;
      Object.assign(cv.style, { width: Math.round(w) + "px", height: Math.round(h) + "px" });
      const dpr = window.devicePixelRatio || 1; cv.width = Math.max(2, Math.round(w * dpr)); cv.height = Math.max(2, Math.round(h * dpr));
    }
    // the film's frame F, drawn: the block on it, or the two of a dissolve, each with its looks and fades
    function paint(F, act) {
      const [A, B] = act, pa = A && pool.find((x) => x.seg === A), pb = B && pool.find((x) => x.seg === B);
      gl.viewport(0, 0, cv.width, cv.height);
      bind(0, pa, A); bind(1, pb, B);
      tints(A, "na", ["pa", "qa"], "ma", 2); tints(B, "nb", ["pb", "qb"], "mb", 6);
      gl.uniform1f(U.ga, A ? fadeAt(A, F - A.at) : 0); gl.uniform1f(U.gb, B ? fadeAt(B, F - B.at) : 0);
      gl.uniform1f(U.w, B ? (F - B.at + 1) / (B.d + 1) : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function frame() {
      raf = requestAnimationFrame(frame);
      if (!box || !box.isConnected) { stop(); return; }
      if (!P) return;   // the open film is being deleted, and the next one isn't here yet
      size();
      let f = now();
      if (f >= range[1]) { if (playing && loop) { f0 = range[0]; t0 = performance.now(); f = range[0]; } else { if (playing) pause(); f = fNow = Math.max(range[0], range[1] - 1); } }
      const F = Math.floor(f), act = segs.filter((g) => F >= g.at && F < g.at + g.out).slice(0, 2);
      const k0 = segs.indexOf(act[0]);
      const soon = (scrub ? [segs[k0 - 1], segs[k0 + 1]].filter((g) => g && g.url && !act.includes(g))   // scrubbing: the blocks either side
        : segs.filter((g) => g.url && g.at > F && g.at - F < FPS * 1.5 && !act.includes(g))).slice(0, 3 - act.filter((g) => g.url).length);
      const keep = new Set(), shown = [];
      for (const g of act) if (g.url) { const p = elFor(g, keep); if (p) shown.push([p, g]); }
      for (const g of soon) { const p = elFor(g, keep); if (p) { if (!p.v.paused) p.v.pause(); if (!scrub) seekTo(p, (clipFrame(g, 0) + 0.5) / FPS); if (p.gain) p.gain.gain.value = 0; } }
      for (const p of pool) if (!keep.has(p)) { if (!p.v.paused) p.v.pause(); p.seg = null; if (p.gain) p.gain.gain.value = 0; }
      // the frame each clip has now is drawn before it is asked for the next (or a drag never shows one); a clip that
      // has none of its own yet leaves the picture on screen as it is, instead of going black
      if (shown.length === act.filter((g) => g.url).length && shown.every(([p]) => p.hasTex || (p.ready && p.v.readyState >= 2 && !p.v.seeking))) paint(F, act);
      const M = playing && !scrub && ctx ? bedsAt(f, act) : [];
      const old = (g) => { const tk = picked(g.ref); return (blockOf(g.ref) || {}).hush && !(tk && tk.sig === sigs.get(g.ref)); };   // its take is from before it was to have no sound of H3's
      for (const [p, g] of shown) sync(p, g, f, M.some((m) => m.over === g) || old(g));
      bed(M);
      if (ui.ct) { const t = typeof cap === "function" ? cap(F) : cap; if (ui.ct.textContent !== t) ui.ct.textContent = t; }
      if (ui.bar) { ui.bar.max = Math.max(range[0], range[1] - 1); ui.bar.min = range[0]; if (!ui.bar.dragging) ui.bar.value = F; ui.time.textContent = `${secs(F - range[0])} / ${secs(range[1] - range[0])}`; ui.play.textContent = playing ? "❚❚" : "▶"; }
      playhead(F);
    }
    // the recordings on the film, played as read in the browser, in step with the marker. An overlay or ambience is heard
    // over every block, rendered or not: no take has it in it. A direct copy is in the takes made with it, and heard here
    // on a block that has none yet, or whose take is from before it, in place of that take's sound
    const beds = new Map();   // a bar's id -> { src, gain, at: seconds into the file when it was started, T: when that was, file }
    const bedOff = (k) => { for (const [id, b] of k ? [[k, beds.get(k)]] : [...beds]) { if (!b) continue; try { b.src.stop(); } catch (e) { /* already over */ } b.gain.disconnect(); beds.delete(id); } };
    const loopOff = (at, t, n) => { const d = (((at - t) % n) + n) % n; return Math.min(d, n - d); };   // how far apart two places in a loop are
    function bedsAt(f, act) {   // -> [{id, buffer, t: seconds into it, gain, over: the block whose take it is heard in place of}]
      const out = [], g0 = act[0]; if (!g0) return out;
      act.forEach((g, k) => {
        const tk = picked(g.ref), j = f - g.at; if (g.url && ((tk && tk.sig === sigs.get(g.ref)) || g.sp !== 1)) return;
        for (const u of onAtRef(g.ref).uses) {
          const c = cardOf(u.card); if (!placed(u) || howOf(u) !== "copy" || !c.file) continue;
          const an = anNow(c), K = timesOf(u); if (!an || !K.at.has(g.ref)) continue;
          const now = K.at.get(g.ref) + g.a + j, t = (+c.t0 || 0) + (+u.in || 0) / FPS + (now - soundFrom(u, K)) / FPS;
          if (now >= soundFrom(u, K) && now < soundTo(u, K) && t < an.buffer.duration) out.push({ id: k ? u.id + g.ref : u.id, buffer: an.buffer, t, gain: Math.pow(10, dbOf(u) / 20) * ownGain(g, j), over: g });
        }
      });
      const laid = P.uses.filter((u) => placed(u) && howOf(u) === "under" && cardOf(u.card).file); if (!laid.length) return out;
      const scene = sceneDb(), black = act.reduce((v, g) => v * fadeAudio(g, f - g.at), 1);
      for (const u of laid) {
        const c = cardOf(u.card), an = anNow(c), K = timesOf(u); if (!an || !K.at.has(g0.ref)) continue;
        const now = K.at.get(g0.ref) + f - g0.at, from = soundFrom(u, K); if (now < from || now >= soundTo(u, K)) continue;
        const lp = looped(u) ? loopNow(c) : null; if (looped(u) && !lp) continue;
        const pt = partOf(u), buffer = lp ? lp.buffer : an.buffer, own = lp ? ownDb(buffer) : ownDb(buffer, +pt.t0 || 0, +pt.t1 || Infinity); if (own == null) continue;
        const gain = Math.pow(10, (dbOf(u) + (scene == null ? 0 : scene - own)) / 20) * black * (lp ? ambGain(u, now, K) : 1);
        const t = lp ? (now - from) / FPS % buffer.duration : (+pt.t0 || 0) + (now - from) / FPS;
        if (lp || t < buffer.duration) out.push({ id: u.id, buffer, loop: lp ? buffer.duration : 0, t, gain });
      }
      return out;
    }
    // how loud a sound is, as the engine measures it to lay one under the film (rolling_timeline: gated_db, mix_under): its
    // 0.4 s stretches louder than -50 dB. An overlay's level is against the film's own sound: every block's take
    function stretches(buffer, t0 = 0, t1 = Infinity) {
      const sr = buffer.sampleRate, i0 = Math.round(t0 * sr), i1 = Math.min(buffer.length, Math.round(t1 * sr)), n = Math.min(Math.floor(0.4 * sr), i1 - i0), out = [];
      const chs = Array.from({ length: buffer.numberOfChannels }, (_, k) => buffer.getChannelData(k));
      if (n > 0) for (let i = i0; i + n <= i1; i += n) { let e = 0; for (const d of chs) for (let k = i; k < i + n; k++) e += d[k] * d[k]; out.push(e / n / chs.length); }
      return out;
    }
    const gatedDb = (x) => { const l = x.filter((e) => e > 1e-5); return l.length ? 10 * Math.log10(l.reduce((a, e) => a + e, 0) / l.length) : null; };
    const owns = new WeakMap(), takeLoud = new Map();   // a sound as read -> its parts' levels; a take's file -> its stretches, null while it is read
    let reading = Promise.resolve();
    function ownDb(buffer, t0 = 0, t1 = Infinity) {
      const m = owns.get(buffer) || new Map(), k = t0 + "|" + t1; owns.set(buffer, m);
      if (!m.has(k)) m.set(k, gatedDb(stretches(buffer, t0, t1)));
      return m.get(k);
    }
    function sceneDb() {   // null: nothing is rendered, or read, yet
      const all = []; let any = false;
      for (const ref of blockList()) {
        const b = blockOf(ref), file = b && clipOf(ref), url = file && takeURL(file); if (!url) continue;
        if (!takeLoud.has(url)) {   // one after another: the clips themselves come first
          takeLoud.set(url, null);
          reading = reading.then(() => fetch(url)).then((r) => r.arrayBuffer()).then((x) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(x)).then((x) => { takeLoud.set(url, stretches(x)); }).catch(() => { takeLoud.set(url, []); });
        }
        const l = takeLoud.get(url), k = b.rev ? 0 : gainOf(b) ** 2; if (!l) continue;
        any = true; for (const e of l) all.push(e * k);
      }
      return any ? gatedDb(all) ?? -20 : null;
    }
    function bed(M) {
      for (const k of [...beds.keys()]) if (!M.some((m) => m.id === k)) bedOff(k);
      for (const m of M) {
        const b = beds.get(m.id);
        if (b && b.buffer === m.buffer && (m.loop ? loopOff(b.at + ctx.currentTime - b.T, m.t, m.loop) : Math.abs(b.at + (ctx.currentTime - b.T) - m.t)) < 0.12) { b.gain.gain.setTargetAtTime(m.gain, ctx.currentTime, 0.02); continue; }
        if (b) bedOff(m.id);
        const gain = ctx.createGain(), src = ctx.createBufferSource(); gain.gain.value = m.gain; gain.connect(master); src.buffer = m.buffer; src.loop = !!m.loop; src.connect(gain); src.start(0, m.t);
        beds.set(m.id, { src, gain, at: m.t, T: ctx.currentTime, buffer: m.buffer });
      }
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; for (const p of pool) p.v.pause(); bedOff(); playing = false; playhead(null); }
    function play() { sound(); if (now() >= range[1] - 1) fNow = range[0]; f0 = fNow; t0 = performance.now(); playing = true; }
    function pause() { fNow = now(); playing = false; }
    function seek(F) { const was = playing; fNow = Math.max(range[0], Math.min(range[1] - 1, F)); if (was) { f0 = fNow; t0 = performance.now(); } }
    return {
      // show this program in the viewer: kept where it was when it is the same thing again (an edit), from its start when not
      show(v, prog_, r, lp, k, caption, onUse) {
        if (!cv && !setup()) { v.textContent = "This browser can't draw the film (no WebGL)."; return; }
        segs = prog_; range = r; loop = lp; cap = caption;
        if (P.uses.some((u) => placed(u) && howOf(u) === "under")) sceneDb();   // read ahead of Play
        for (const g of segs) if (g.url && !pxTried.has(pxOf(g.url))) { pxTried.add(pxOf(g.url)); pxQueue.push(pxOf(g.url)); }
        pxWarm();
        if (ui.loop) ui.loop.classList.toggle("on", !!lp);
        if (box !== v || !cv.isConnected) {
          box = v; v.textContent = ""; lastSize = "";
          const bar = el("input", { type: "range", min: 0, max: 1, step: 1, class: "scrub" });
          bar.oninput = () => { bar.dragging = true; scrub = true; pause(); seek(+bar.value); }; bar.onchange = () => { bar.dragging = false; scrub = false; };
          ui = { bar, play: el("button", { class: "pp", text: "▶", onclick: () => (playing ? pause() : play()) }), time: el("span", { class: "tm" }), ct: el("span", { class: "ct" }) };
          if (muted == null) muted = !!(pref.start_muted || pref.muted);
          ui.mute = el("button", { class: "pp mutebtn", onclick: () => { muted = !muted; H3P.keep("muted", muted); setLevel(); } });
          ui.vol = el("input", { type: "range", min: 0, max: 1, step: 0.02, class: "vol", title: "Volume" });
          ui.vol.oninput = () => { H3P.keep("volume", +ui.vol.value); if (muted && +ui.vol.value > 0) { muted = false; H3P.keep("muted", false); } setLevel(); };
          ui.loop = el("button", { class: "pp loopbtn", text: "⟲", title: "Play round and round", onclick: () => { lay.playLoop = !(lay.playLoop !== false); keepLay(); loop = lay.playLoop; ui.loop.classList.toggle("on", loop); } });
          v.append(cv, el("div", { class: "cap" }, ibtn("⏮", "Play the film from its start", () => { drawViewer(); player.seek(0); player.play(); }, { cls: "pp0" }), ui.play, ui.loop, bar, ui.time, ui.ct, ui.mute, ui.vol, el("button", { class: "useframe", text: "Use this frame", title: "Put the frame on screen on a card or on the next shot", onclick: () => onUse && onUse() })));
          setLevel();
          for (const p of pool) if (!p.v.isConnected) v.append(p.v);
        }
        if (k !== key) { key = k; playing = false; fNow = r[0]; }
        else fNow = Math.max(r[0], Math.min(r[1] - 1, fNow));
        if (!raf) raf = requestAnimationFrame(frame);
      },
      toggle() { if (!box || !box.isConnected) return false; playing ? pause() : play(); return true; },
      level: setLevel,
      mute(v) { muted = v == null ? !!(pref.start_muted || pref.muted) : v; if (!muted && !(+pref.volume > 0)) pref.volume = 0.5; setLevel(); },   // for now, not kept; null: as the person has it
      // a picture with a look's colours on it, drawn into a canvas of its own as the viewer would: src fills it. -> false while its LUT is still on its way
      look(out, src, t) {
        const x = out.getContext("2d"), W = out.width, H = out.height;
        if (!cv && !setup()) { x.drawImage(src, 0, 0, W, H); return true; }
        const L = t.lut ? lutTex(t.lut) : null, pic = texOf(), to = texOf(), fb = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, to); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0); gl.viewport(0, 0, W, H);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, black);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
        tints({ tints: [t] }, "na", ["pa", "qa"], "ma", 2); tints(null, "nb", ["pb", "qb"], "mb", 6);
        gl.uniform1f(U.ga, 1); gl.uniform1f(U.gb, 0); gl.uniform1f(U.w, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const px = new Uint8Array(W * H * 4), im = x.createImageData(W, H); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // read from the bottom up
        x.putImageData(im, 0, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(pic); gl.deleteTexture(to);
        return !L || !!L.tex;
      },
      clipNow() { const F = Math.floor(now()), g = segs.find((s) => s.url && F >= s.at && F < s.at + s.out), p = g && pool.find((q) => q.seg === g && q.ready && q.v.readyState >= 2 && q.v.videoWidth); return p ? p.v : null; },   // what is on screen, as rendered
      play() { play(); }, pause() { if (playing) pause(); }, seek, scrubbing(on) { scrub = !!on; }, frameNow: () => Math.floor(now()), playing: () => playing, range: () => range.slice(),
      // the frame on screen at its full size, as a png: what the shader draws, at the clip's own size
      async grab() {
        const p = pool.find((x) => x.seg && x.ready && x.v.videoWidth), F = Math.floor(now()), act = segs.filter((g) => F >= g.at && F < g.at + g.out).slice(0, 2);
        const w0 = cv.width, h0 = cv.height;
        if (p) { cv.width = p.v.videoWidth; cv.height = p.v.videoHeight; }
        paint(F, act);
        const blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
        cv.width = w0; cv.height = h0; paint(F, act);
        return blob;
      },
      pixels() { const F = Math.floor(now()), act = segs.filter((g) => F >= g.at && F < g.at + g.out).slice(0, 2); paint(F, act); const px = new Uint8Array(cv.width * cv.height * 4); gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, px); return { w: cv.width, h: cv.height, px }; },
      ready() { return pool.filter((p) => p.seg).every((p) => p.ready && !p.v.seeking && p.v.readyState >= 2); },
    };
  })();
  window.__sbPlayer = player;   // for checking by numbers what the viewer shows
  function playhead(F) {   // where the film is, on the timeline
    let h = $("#playhead");
    if (F == null || !lastL) { for (const g of [h, $("#phR"), $("#phT")]) if (g) g.style.display = "none"; return; }
    if (!h) { h = el("div", { id: "playhead" }); $("#tlin").append(h); }
    const segs = [h, ...[["#ruler", "phR"], ["#track", "phT"]].map(([w, id]) => $("#" + id) || $(w).appendChild(el("div", { id, class: "phseg" })))];
    if (F == null) return;
    peekTick();
    const it = lastL.items.filter((i) => i.kind === "shot" || (i.sh.join.kind === "flow")).find((i) => { const b = i.kind === "shot" ? i.sh : i.sh.join; return F >= i.at && F < i.at + onScreen(b); });
    if (!it) { for (const g of segs) g.style.display = "none"; return; }
    const b = it.kind === "shot" ? it.sh : it.sh.join;
    for (const g of segs) Object.assign(g.style, { display: "", left: it.x + (F - it.at) / Math.max(1, onScreen(b)) * (it.w - 2) + "px" });
    mvTick(); linesTick(F, it.rat + F - it.at);
  }

  // ---- the viewer: always the film, where the marker is
  const blockAt = (prog, F) => prog.find((g) => F >= g.at && F < g.at + g.out) || null;
  function captionAt(prog, F) {   // the block under the marker, and what its take is
    const g = P && blockAt(prog, F); if (!g) return "";
    if (!g.url) return `${g.label} · not rendered yet`;
    const fs = finState(g.ref);
    return g.label + (g.state === "busy" ? " · Rendering. This is the take from before." : g.state !== "ok" ? " · This take is from before your changes." :
      fs === "fin" ? " · Upscaled" : fs === "stale" ? " · Needs upscaling again: this is its draft." : "");
  }
  function drawViewer() {
    const v = $("#view");
    if (!P.shots.length) { v.textContent = ""; v.append(el("div", { id: "ghost" }, el("div", { text: "An empty film. Add a shot on the timeline below." }))); return; }
    const prog = filmProgram();
    player.show(v, prog, [0, Math.max(1, screenAt().end)], lay.playLoop !== false, "film", (F) => captionAt(prog, F), () => useFrame());
  }

  // the frame on screen in the viewer, as a picture: on a card, or the first frame of the shot after the one shown
  async function useFrame() {
    const F = player.frameNow(), g = blockAt(filmProgram(), F), ref = g ? g.ref : null, f = g ? F - g.at : F, blob = await player.grab();
    const k = ref && ref[0] === "s" ? P.shots.indexOf(shotOf(ref)) : -1, next = k >= 0 ? P.shots[k + 1] : null;
    const cards = P.cards.filter((c) => !isWords(c) && !isFile(c) && !isLora(c));
    let file = null;
    const save = async () => file || (file = await upload(new File([blob], `frame_${uid()}.png`, { type: "image/png" })));
    const to = el("select", {}, ...cards.map((c) => el("option", { value: c.id, text: cardName(c) })));
    const what = ref ? `frame ${f} of ${ref[0] === "s" ? "shot " + (k + 1) : "this join"}` : `frame ${f} of the film`;
    dialog(el("h2", { text: "Use this frame" }), el("img", { src: URL.createObjectURL(blob), style: "max-width:100%;max-height:40vh;display:block;margin:0 auto 10px" }), el("div", { class: "dim sm", text: what }),
      next && !basic() ? el("div", { class: "row", style: "margin-top:10px" }, el("button", { text: `First frame of shot ${k + 2}`, onclick: async () => {
        const g = await save(); closeDialog();
        if (keyed(next) && P.settings.lead_in === false && !framePic(next)) edit(() => { next.keystone = keyNone(); });   // the picture is what it opens on now, not shot 1's first frame
        addPin(next, g, 0); select("shot", sref(next)); } })) : null,
      cards.length ? el("div", { class: "row", style: "margin-top:10px;gap:6px" }, el("span", { text: "Add it to the card" }), to, el("button", { text: "Add", onclick: async () => { const g = await save(), c = cardOf(to.value); closeDialog(); edit(() => { c.pics = c.kind === "picture" ? [g] : [...(c.pics || []), g]; }); } })) : null,
      el("div", { class: "row", style: "margin-top:14px" }, el("span", { class: "grow" }), el("button", { text: "Close", onclick: closeDialog })));
  }

  // ---------------------------------------------------------------- rendering
  const noted = () => H3Disk.first(async (title, lines) => {   // what is kept on disk, said once, before the first render
    const r = await ask(`${title}:\n\n${lines.map((x) => "•  " + x).join("\n\n")}`, { yes: "OK", other: "Open settings" }); if (r === "other") settingsDialog(); return r; });
  async function render(ref, cmp, how) {
    { const open = openBlanks().filter((s) => !ref || ref === sref(s));   // an empty stretch: nothing to render there until it is filled or closed
      if (open.length) { say(`Not rendered: the empty stretch at shot ${P.shots.indexOf(open[0]) + 1} has to be filled or closed first.`, true); select("shot", sref(open[0])); return; } }
    if (job) return;
    how = how || {};
    if (!how.agent && !await noted()) return;
    if (auto()) await saveNow();
    await replanNow();
    if (plan.error) { say(plan.error, true); return; }
    if (!plan.refs.length) return;
    // a render is a draft of each block as it renders, nothing done to it after; finishing upscales the same; the
    // film for Print Film is everything as shown, from the cache, finished where a take is
    const opt = how.film ? { drafts: how.drafts } : { raw: true };
    if (ref && ref === jref(P.shots[P.shots.length - 1])) ref = null;   // the flow back into shot 1: with the whole film (the rest from the cache)
    if (ref) {
      const kr = cmp && cmp.rows.findIndex((r) => r.x.id === "keystone"), more = cmp && kr >= 0 ? cmp.combos.map((c) => +(/^shot (\d+)$/.exec(String(c.vals[kr])) || [])[1] - 1).filter((k) => k >= 0) : [];
      const ks = besideOf(ref, more);   // comparing keystones: the shots they come from come along
      if (ks) opt.only = new Set(ks); else opt.solo = ref;
    }
    let C = compile(opt), arms = "", name = P.name || "Storyboard";
    if (cmp) {   // one run of the block alone, an arm per combination: each setting a slot of the run, the first combination the baseline's
      const b = blockOf(ref), used = C.prompt + C.storyboard, free = "zyxwvutsrqponmlkjihgfedcba".split("").filter((l) => !new RegExp(`\\{${l}[:}]`).test(used));
      const keys = cmp.rows.map((r, i) => ({ l: free.shift(), v: (cb) => (r.x.slotVal || String)(String(cb.vals[i])), r }));
      if (cmp.rows.some((r) => r.x.frames)) keys.push({ l: free.shift(), v: (cb) => String(cb.frames), frames: true });
      if (cmp.seeds) keys.push({ l: free.shift(), v: (cb) => String(cb.seed), seed: true });
      const c0 = cmp.combos[0], c = { b, own: {}, loras: {} };
      for (const k of keys) { const t = `{${k.l}:${k.v(c0)}}`; if (k.frames) c.frames = t; else if (k.seed) c.seed = t; else k.r.x.slot(c, t); }
      const wr = keys.find((k) => k.r && k.r.x.type === "words"), was = b.text;
      if (wr) b.text = (was || "").split(wr.r.phrase).join(MARK);
      cmpSlot = c;
      try { C = compile(opt); } finally { cmpSlot = null; b.text = was; }
      if (wr) C.storyboard = C.storyboard.split(MARK).join(`{${wr.l}:${wr.v(c0)}}`);
      arms = cmp.combos.slice(1).map((cb) => keys.map((k) => `${k.l} = ${k.v(cb)}`).join("; ")).join("\n");
      name = `${name} · ${namesOf(plan.refs)[plan.refs.indexOf(ref)]} · ${cmp.what}`;
    }
    const S = Object.assign(runSettings(name, arms), { upscale_pass: !!(how.finish || (how.film && how.up)) });
    const words = { prompt: C.prompt, storyboard: C.storyboard };
    const G = {
      "10": { class_type: "H3RoyaleWords", inputs: { words } },
      "20": { class_type: "MiniMaxH3MediaLoader", inputs: { media_state: JSON.stringify(C.media) } },
      "50": { class_type: "H3RollingRoyale", inputs: { prompt: ["10", 0], storyboard: ["10", 1], references: ["20", 0],
        settings: how.film ? Object.assign({}, S, { _film: { project: P.id, clips: C.refs.map(clipOf) } }) : S } },   // the clips the film is put together from: the ones the viewer plays
    };
    if (C.mods.length) { G["60"] = modStack(C); G["50"].inputs.mods = ["60", 0]; }
    const canvas = { nodes: [{ id: 10, type: "H3RoyaleWords", widgets_values: [words] }, { id: 50, type: "H3RollingRoyale", inputs: [{ name: "prompt", link: 1 }], widgets_values: [S] }],
                     links: [[1, 10, 0, 50, 0, "STRING"]] };
    let pid;
    try { pid = (await post("/prompt", { prompt: G, extra_data: { extra_pnginfo: { workflow: canvas, h3royale_film: P.id } } })).prompt_id; }
    catch (e) { say("Comfy didn't take it: " + e.message, true); return; }
    const want = ref ? (ref[0] === "j" ? [C.refs[C.refs.indexOf(ref) - 1], ref, C.refs[C.refs.indexOf(ref) + 1]] : [ref]) : C.refs;
    job = { pid, refs: C.refs, names: namesOf(C.refs), sigs: new Map(sigs), full: !ref, t0: Date.now(), run: null, key: filmKey(C, S), cmp: cmp ? Object.assign({ ref }, cmp) : null,
            finish: !!how.finish, up: upSig(), film: how.film ? how : null,
            busy: new Set(how.film ? [] : want.filter((r) => r && (r === ref || stateOf(r) !== "ok" || how.finish))),
            snaps: new Map(C.refs.map((r) => [r, snapOf(blockOf(r))])) };
    say(how.film ? "Putting the film together…" : "In Comfy's queue…");
    saveAside(); drawTimeline(); drawInspector();
    poll();
  }
  // the shots (by number, from 0) a run of one block is of, when it can't go alone: the shots it opens like, and shot 1 ahead
  // of them (a keystone, a still); with a sound running along, everything before it, or it would be the wrong stretch
  function besideOf(ref, more = []) {
    const i = P.shots.indexOf(shotOf(ref)), mine = ref[0] === "s" ? [i] : [i, i + 1], keys = new Set([...more, ...keyNeeds([...mine, ...more])]);
    if (i <= 0 || !(keys.size || /\{still/.test(P.scene + P.shots.map((s) => s.text + s.join.text).join("")))) return null;
    const along = onAtRef(ref).uses.some((u) => timed(u) && howOf(u) !== "under" && u.a !== ref);
    return along ? Array.from({ length: mine[mine.length - 1] + 1 }, (_, k) => k) : [...new Set([0, ...keys, ...mine])].sort((a, b) => a - b);
  }
  // what a run of one block brings along
  function scopeOf(ref) {
    if (!ref || ref === jref(P.shots[P.shots.length - 1])) return plan.refs.slice();
    const i = P.shots.indexOf(shotOf(ref)), upto = ref[0] === "s" ? i : i + 1, ks = besideOf(ref);
    const out = new Set(ks ? ks.map((k) => sref(P.shots[k])) : []);
    if (ref[0] === "j") { const k = plan.refs.indexOf(ref); [plan.refs[k - 1], plan.refs[k + 1] || plan.refs[0]].forEach((r) => r && out.add(r)); }
    out.add(ref);
    if (ks) for (let k = 0; k < upto; k++) { const s = P.shots[k]; if (ks.includes(k) && ks.includes(k + 1) && flowAfter(s)) out.add(jref(s)); }
    return [...out];
  }
  // Upscale: every block's picked take upscaled; Upscale this take: one block's (and what its run brings along). Only
  // takes that are rendered as they stand: finishing never makes a draft
  const unfinished = () => plan.refs.filter((r) => !finOf(r));
  const canFinish = (refs) => !job && !plan.error && refs.length > 0 && refs.every((r) => stateOf(r) === "ok");
  function finishAll() { if (canFinish(plan.refs) && unfinished().length) return render(null, null, { finish: true }); }
  function finishOne(ref) { if (canFinish(scopeOf(ref)) && !finOf(ref)) return render(ref, null, { finish: true }); }
  // the film as shown, for Print Film: put together by the engine from the cache when what was last put together is out
  // of date. -> the kept film, or null (said why)
  async function filmFile() {
    await replanNow();
    if (plan.error) { say(plan.error, true); return null; }
    if (plan.refs.some((r) => stateOf(r) !== "ok")) { say("Render every clip first.", true); return null; }
    const fin = plan.refs.filter((r) => finOf(r)), how = { film: true, up: fin.length > 0, drafts: fin.length ? new Set(plan.refs.filter((r) => !finOf(r))) : null };
    const C = compile({ drafts: how.drafts }), key = filmKey(C, Object.assign(runSettings(P.name || "Storyboard", ""), { upscale_pass: how.up }));
    if (P.film && P.film.key === key) return P.film;
    if (job) { say("Wait for the render to finish.", true); return null; }
    return new Promise((done) => { how.then = done; render(null, null, how); });
  }
  // n new takes of one block: a new seed and a render each, one after another. A block whose words, length or
  // settings have no take yet starts on the seed it has, unless it is asked for a fresh one (New take)
  const rollN = () => Math.max(2, Math.min(10, Math.round(+pref["sb.roll"]) || 4));   // Settings: how many takes Roll makes
  async function rollTakes(ref, n, fresh) {
    if (job || roll) return;
    roll = { ref, n, k: 0, fresh };
    nextTake(false);
  }
  async function nextTake(bad, stopped) {
    if (!roll) return;
    const b = blockOf(roll.ref);
    if (bad || !b || roll.k >= roll.n) { roll = null; draw(); if (!stopped) H3P.ping(bad, P.name); makeNext(); return; }
    await replanNow();
    if (roll.k > 0 || roll.fresh || takesOf(roll.ref).some((t) => t.sig === sigs.get(roll.ref))) { snap(); b.seed = newSeed(); tidy(); save(); }
    roll.k++;
    await render(roll.ref);
    if (!job) { roll = null; draw(); makeNext(); }
  }
  // ---- Comfy's queue: what is running and waiting there, from anywhere; this film's job is the one that can be cancelled here
  let queue = { running: [], pending: [] };
  const qName = (x) => { const n = Object.values(x[2] || {}).find((v) => v && v.class_type === "H3RollingRoyale"); return n ? ((n.inputs || {}).settings || {}).name || "a Royale run" : "a workflow"; };
  async function readQueue() {
    const q = await getJSON("/queue");
    queue = { running: q.queue_running || [], pending: (q.queue_pending || []).sort((a, b) => a[0] - b[0]) };
    return queue;
  }
  async function watchQueue() {
    try { await readQueue(); } catch (e) {}
    drawQueue(); setTimeout(watchQueue, job ? 1500 : 4000);
  }
  function drawQueue() {
    const b = $("#bQueue"), n = queue.running.length + queue.pending.length;
    b.style.display = n ? "" : "none";
    b.textContent = `Queue: ${queue.running.length ? "1 running" : "none running"}${queue.pending.length ? `, ${queue.pending.length} waiting` : ""}`;
    const k = job ? queue.pending.findIndex((x) => x[1] === job.pid) : -1;
    if (k >= 0) say(`In Comfy's queue, ${k + queue.running.length} ahead of this film`);
    if ($("#veil").classList.contains("open") && $("#dlg .qlist")) queueDialog();
  }
  // this film's running take, as the results page shows it: each piece's state and the time left (core.js, RY.left)
  let skew = 0;   // Comfy's clock less this one's: a run's times are Comfy's
  const fmt = (s) => { s = Math.round(s); return s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}m` : s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`; };
  const pstate = (p) => { const s = [p.lo, p.hi].filter((x) => x != null); return s.includes("rendering") ? "rendering" : s.some((x) => x === "waiting" || x === "render") ? (s.includes("done") ? "rendering" : "waiting") : s.includes("done") ? "done" : s.includes("shared") ? "shared" : "cached"; };
  const PWORDS = { waiting: "to render", rendering: "rendering", done: "rendered", cached: "in the cache", shared: "rendered by an earlier take of this run" };
  const timeLeft = (man) => { const x = H3G.left(man, Date.now() / 1000 + skew, takePieces); return x ? x.run : null; };   // progress.js, shared with the results page
  const takePieces = (t) => (t.progress && t.progress.pieces && t.progress.pieces.length ? t.progress.pieces : t.expect && t.expect.pieces) || [];
  function progressRow(man) {
    const t = ((man.arms || [])[0] || { takes: [] }).takes[0]; if (!t) return null;
    const all = (man.arms || []).map((a) => (a.takes || [])[0]).filter(Boolean), doing = H3G.said(all.find((x) => x.status === "rendering") || t);
    const P = takePieces(t), left = timeLeft(man), spent = Math.max(0, Date.now() / 1000 + skew - (man.started || 0));
    return el("div", { class: "qprog" },
      el("div", { class: "strip" }, ...P.map((p) => el("i", { class: pstate(p), title: `${p.name}: ${PWORDS[pstate(p)]}` }))),
      el("div", { class: "dim sm", text: (doing ? `${doing} · ` : "") + `${fmt(spent)} in` + (left == null ? "" : `, about ${fmt(left)} left`) }));
  }
  function queueDialog() {
    const rows = [...queue.running.map((x) => [x, "running"]), ...queue.pending.map((x) => [x, "waiting"])];
    const list = el("div", { class: "qlist" }, ...rows.map(([x, st]) => el("div", { class: "row sm", style: "gap:8px;margin-top:4px" },
      el("span", { class: "grow", text: qName(x) + (job && x[1] === job.pid ? " (this film)" : "") }), el("span", { class: "dim", text: st }),
      job && x[1] === job.pid ? el("button", { text: "Cancel", onclick: stopJob }) : null)));
    const mine = job && job.man && queue.running.some((x) => x[1] === job.pid) ? progressRow(job.man) : null;
    if (mine) list.insertBefore(mine, list.children[1] || null);
    if (!rows.length) list.append(el("div", { class: "dim sm", text: "Comfy's queue is empty." }));
    dialog(dlgHead("Comfy's queue"), list);
  }
  async function stopJob() {   // this film's job only: out of the queue if it is waiting, interrupted if it is running
    roll = null;
    const j = job; if (!j) return;
    try { await readQueue(); } catch (e) {}
    if (queue.pending.some((x) => x[1] === j.pid)) {
      try { await post("/queue", { delete: [j.pid] }); } catch (e) {}
      if (job === j) { job = null; say("Stopped."); saveAside(); draw(); makeNext(); }
    } else fetch("/interrupt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt_id: j.pid }) });
    drawQueue();
  }
  async function poll() {
    if (!job) return;
    H3P.busy();   // the results page leaves this render's ping to this page
    const j = job;
    try {
      const h = (await getJSON(`/history/${j.pid}`))[j.pid];
      if (!j.run && (await readQueue()).running.some((x) => x[1] === j.pid)) {   // the run in progress is this film's only once its job is the one running
        const r = (await getJSON("/h3royale/runs")).find((r) => r.status === "running"); if (r && Date.now() - j.t0 > 1500) j.run = r.id;
      }
      if (j.run && !h) {
        const resp = await fetch(`/h3royale/run/${j.run}/royale.json`, { cache: "no-store" }), said = Date.parse(resp.headers.get("Date") || "");
        if (said) skew = said / 1000 + 0.5 - Date.now() / 1000;
        const man = j.man = await resp.json();
        const all = (man.arms || []).map((a) => (a.takes || [])[0]).filter(Boolean), take = all.find((t) => t.status === "rendering") || all[0] || {}, ps = (take.progress || {}).pieces || [];
        const now = H3G.said(take);   // what the take is busy with: reading, a sampling step, decoding, the film's end
        const left = ps.filter((p) => p.lo === "waiting").length;
        if (ps.length) {
          j.busy = new Set(ps.filter((p) => ["waiting", "rendering"].includes(p.lo) || (j.finish && ["waiting", "rendering"].includes(p.hi))).map((p) => j.refs[j.names.indexOf(p.name)]).filter(Boolean));
          const of = j.cmp && all.length > 1 ? ` (${all.indexOf(take) + 1} of ${all.length})` : "";
          say(now ? now[0].toUpperCase() + now.slice(1) + of + (left ? `, ${left} more to go` : "") : left ? "Getting ready…" : "Putting it together…");
          drawStates();
        }
      }
      if (h) {
        const st = h.status || {}, err = (st.messages || []).find((m) => m[0] === "execution_error");
        const text = Object.values(h.outputs || {}).flatMap((o) => o.text || []).join("\n");
        if ((st.messages || []).some((m) => m[0] === "execution_interrupted")) return finish(j, "Stopped.");
        if (err) return finish(j, err[1].exception_message || "It was refused.");
        if (st.completed !== undefined || text) return finish(j, null, text);
      } else if (j.back != null) {   // one this page came back to: gone from Comfy, it was restarted meanwhile
        await readQueue(); j.back = [...queue.running, ...queue.pending].some((x) => x[1] === j.pid) ? 0 : j.back + 1;
        if (j.back > 2 && job === j) return finish(j, "The render didn't finish: Comfy was restarted.");
      }
    } catch (e) { /* Comfy busy or restarting: look again */ }
    setTimeout(poll, 1500);
  }
  async function finish(j, error, text) {
    const done = (msg, bad) => { job = null; say(msg, bad); if (error) saveAside(); else if (j.film && savedRev === rev) saveNow(); else save(); draw(); if (roll) nextTake(bad || msg === "Stopped.", msg === "Stopped."); else { if (msg !== "Stopped.") H3P.ping(bad, P.name); setTimeout(makeNext, 0); } if (j.film && j.film.then) j.film.then(bad || msg === "Stopped." ? null : P.film); };
    if (error === "Stopped.") return done(error);
    if (j.place && !error) {   // a place's pictures: on its card, open to choose from. Four more go after the ones there
      const m = /h3royale\?run=(\d{8}_\d{6})/.exec(text || "");
      let man; try { man = await getJSON(`/h3royale/run/${m[1]}/royale.json`); } catch (e) { return done("The pictures were rendered, but couldn't be read.", true); }
      const c = makeAt({ id: j.place, lib: j.lib }); if (!c) return done("");
      if (c.drawn && !c.drawn.run && c.draws) c.drawn.run = c.draws.run;
      const had = j.more ? drawsOf(c).map((x) => ({ ...x, run: runOf(c, x) })) : [];
      c.draws = { run: m[1], words: j.words, open: true, list: [...had, ...(man.places || []).map((x) => ({ seed: x.seed, file: x.file, run: m[1] }))] };
      if (j.lib) { libKey = (Object.entries(lib).find(([, e]) => e.cards.includes(c)) || [])[0]; clearTimeout(libTimer); libTimer = setTimeout(libNow, 600); }
      return done(`The pictures of ${callIt(c)} are ready. Choose one on its card.`);
    }
    if (error) return done(error.split("\n")[0].slice(0, 400), true);
    const m = /h3royale\?run=(\d{8}_\d{6})/.exec(text || "");
    if (!m) return done(st(text) || "The run ended without a result.", true);
    function st(t) { return (t || "").trim().split("\n")[0].slice(0, 300); }
    let take, man;
    try { man = await getJSON(`/h3royale/run/${m[1]}/royale.json`); take = man.arms[0].takes[0]; } catch (e) { return done("The run finished, but its record couldn't be read: " + e.message, true); }
    const keep = async (ref, tk, p, sig, extra, sn) => {
      sn = sn || j.snaps.get(ref) || {};
      const r = await post("/h3royale/sb/keep", { project: P.id, name: `${ref.replace(":", "_")}_${uid()}`, run: m[1], file: tk.file, start: p.start + (sn.skip || 0), frames: Math.min(p.frames, sn.on || p.frames), cache: p.cache || [] });
      const t = Object.assign({ id: uid(), file: r.file, sig, at: Date.now(), snap: sn, run: m[1] }, extra || {});
      takesOf(ref).push(t); return t;
    };
    if (j.cmp) {   // one take of the block per arm, labelled with its values; the blocks beside it as an ordinary render keeps them
      const c = j.cmp, gone = [];
      let made = 0;
      for (const [i, a] of (man.arms || []).entries()) {
        const tk = (a.takes || [])[0], cb = c.combos[i];
        if (!cb) continue;
        if (!tk || tk.status !== "done") { gone.push(cb.label); continue; }
        for (const p of tk.pieces || []) {
          const ref = j.refs[j.names.indexOf(p.name)]; if (!ref || !blockOf(ref)) continue;
          try {
            if (ref === c.ref) {
              const have = takesOf(ref).find((t) => t.sig === cb.sig);
              if (have) Object.assign(have, { label: cb.label, set: cb.set, snap: cb.snap, run: m[1] });
              else { await keep(ref, tk, p, cb.sig, { label: cb.label, set: cb.set }, cb.snap); made++; }
            } else if (i === 0 && !takesOf(ref).some((t) => t.sig === j.sigs.get(ref))) P.picks[ref] = (await keep(ref, tk, p, j.sigs.get(ref))).id;
          } catch (e) { return done("Rendered, but a take couldn't be kept: " + e.message, true); }
        }
      }
      const now = takesOf(c.ref).find((t) => t.sig === sigs.get(c.ref)); if (now) P.picks[c.ref] = now.id;
      return done(`Done: ${made} take${made === 1 ? "" : "s"} to compare.` + (gone.length ? ` Not rendered: ${gone.join(", ")}.` : ""), !!gone.length);
    }
    if (take.status !== "done") return done(take.status === "stopped" ? "Stopped." : `The run ${take.status}: ${take.error || ""}`.slice(0, 400), take.status !== "stopped");
    if (j.film) {   // the film as shown, put together for Print Film: kept as the film's own file
      try {
        const r = await post("/h3royale/sb/keep", { project: P.id, name: `film_${uid()}`, run: m[1], file: take.file, start: 0, frames: take.frames || 1, cache: [], whole: true });
        if (P.film) dropFiles([P.film.file]);
        P.film = { file: r.file, key: j.key, run: m[1] };
      } catch (e) { return done("The film was put together, but it couldn't be kept: " + e.message, true); }
      return done(take.rendered ? `Put together; ${take.rendered} rendered.` : "Put together, from the cache.");
    }
    if (j.finish) {   // each block's take, finished: kept on the take it came from
      say("Keeping the upscaled takes…");
      let made = 0;
      for (const p of take.pieces || []) {
        const ref = j.refs[j.names.indexOf(p.name)], t = ref && takesOf(ref).find((x) => x.sig === j.sigs.get(ref));
        if (!t) continue;
        try {
          const r = await post("/h3royale/sb/keep", { project: P.id, name: `${ref.replace(":", "_")}_fin_${uid()}`, run: m[1], file: take.file, start: p.start + (t.snap && t.snap.skip || 0), frames: Math.min(p.frames, (t.snap && t.snap.on) || p.frames), cache: p.cache || [] });
          if (t.fin) dropFiles([t.fin.file]);
          t.fin = { file: r.file, up: j.up, run: m[1] }; made++;
        } catch (e) { return done("Upscaled, but a take couldn't be kept: " + e.message, true); }
      }
      return done(`Done: ${made} upscaled.`);
    }
    say("Keeping the takes…");
    let made = 0;
    for (const p of take.pieces || []) {
      const ref = j.refs[j.names.indexOf(p.name)], b = ref && blockOf(ref), sig = j.sigs.get(ref);
      if (!b) continue;
      const have = takesOf(ref).find((t) => t.sig === sig);
      if (have) { P.picks[ref] = have.id; continue; }
      try {
        P.picks[ref] = (await keep(ref, take, p, sig)).id; made++;
      } catch (e) { return done("Rendered, but a take couldn't be kept: " + e.message, true); }
    }
    if (j.full) {
      try {
        const r = await post("/h3royale/sb/keep", { project: P.id, name: `film_${uid()}`, run: m[1], file: take.file, start: 0, frames: take.frames || 1, cache: [], whole: true });
        if (P.film) dropFiles([P.film.file]);
        P.film = { file: r.file, key: j.key, run: m[1] };
      } catch (e) { /* the blocks are kept; the film can be rendered again from the cache */ }
    }
    done(`Done: ${take.rendered || 0} rendered` + (take.cached ? `, ${take.cached} from the cache` : "") + (made ? `, ${made} new take${made > 1 ? "s" : ""}` : "") + ".");
  }

  // ---------------------------------------------------------------- ambience: a recording's loop, as the film gets it
  const loops = new Map();   // a file's part -> {buffer, peaks}, null while it is made or where it can't be
  function loopNow(c) {
    const an = anNow(c), key = [c.file, +c.t0 || 0, +c.t1 || 0].join("|"); if (loops.has(key)) return loops.get(key);
    if (!an) return null;
    loops.set(key, null);
    getJSON("/h3royale/sb/loop?" + new URLSearchParams({ file: refFile(c.file), t0: +c.t0 || 0, t1: +c.t1 || 0 })).then((L) => {
      const from = an.buffer, sr = from.sampleRate, hop = Math.round(L.hop * sr), X = L.fade * hop, n = L.passes.reduce((k, [a, b]) => k + (b - a - L.fade) * hop, 0), t0 = Math.round((+c.t0 || 0) * sr);
      const buffer = new AudioBuffer({ length: n, numberOfChannels: from.numberOfChannels, sampleRate: sr }), peaks = new Float32Array(Math.ceil(n / sr * 100));
      for (let ch = 0; ch < from.numberOfChannels; ch++) {
        const s = from.getChannelData(ch), d = buffer.getChannelData(ch); let at = 0;
        for (const [a, b] of L.passes) {
          const m = (b - a) * hop, i0 = t0 + a * hop;
          for (let i = 0; i < m; i++) { const e = Math.min(i, m - 1 - i), g = e < X ? Math.sin((e + 0.5) / X * Math.PI / 2) : 1; d[(at + i) % n] += (s[i0 + i] || 0) * g; }
          at += m - X;
        }
        for (let i = 0; i < n; i++) { const k = Math.floor(i / sr * 100), v = Math.abs(d[i]); if (v > peaks[k]) peaks[k] = v; }
      }
      loops.set(key, { buffer, peaks }); if (P && P.cards.includes(c)) drawTimeline();
    }).catch((e) => say("Couldn't loop that sound: " + e.message, true));
    return null;
  }
  function ambGain(u, f, K = timesOf(u), a = soundFrom(u, K), z = soundTo(u, K)) {   // how loud its fades leave it at a frame of the film, 0 to 1
    const n = Math.min(ambFade(u), (z - a) / 2);
    return n > 0 ? Math.sin(Math.max(0, Math.min(1, (f - a) / n, (z - f) / n)) * Math.PI / 2) : 1;
  }

  // ---------------------------------------------------------------- the spoken lines of a recording
  // Asked for on a sound's card, read by royale_speech.py and kept on the card: c.speech = {file, language, lines}, a line
  // a list of words [from, to, text] in seconds of the file. Where the recording's bars put them on the film they are
  // numbered in the order they are heard. A shot or bridge is offered the words heard in it and no others: a word a cut
  // falls in is where most of it is. Nothing of them is sent by itself: only what someone puts in the prompt
  const linesOf = (c) => (c && c.kind === "sound" && c.file && c.speech && c.speech.file === c.file && c.speech.lines) || [];
  const wordsOf = (l) => l.map((w) => w[2]).join("").trim();
  function spokenAll() {   // -> [{u, K, k: its place on the card, n: its number, ws: [{t, a, z}], a, z}], a and z in frames of the film
    const out = [], nums = new Map();
    for (const u of P.uses) {
      const c = cardOf(u.card); if (!linesOf(c).length || !placed(u) || looped(u) || musicUse(u)) continue;
      const K = timesOf(u), f0 = soundFrom(u, K), end = wouldEnd(u, K) ?? Infinity, t0 = (+c.t0 || 0) + (+u.in || 0) / FPS, F = (t) => f0 + (t - t0) * FPS;
      linesOf(c).forEach((l, k) => {
        const ws = l.map((w) => ({ t: w[2], a: F(w[0]), z: F(w[1]) })).filter((w) => (w.a + w.z) / 2 >= f0 && (w.a + w.z) / 2 < end);
        if (ws.length) out.push({ u, K, k, ws, whole: ws.length === l.length, a: ws[0].a, z: ws[ws.length - 1].z });
      });
    }
    out.sort((p, q) => p.a - q.a);
    for (const l of out) { const id = l.u.card + ":" + l.k; if (!nums.has(id)) nums.set(id, nums.size + 1); l.n = nums.get(id); }
    return out;
  }
  function linesIn(ref) {   // what is said in a block: [{n, text, from, to}]; from, to: the line goes on before it, after it
    const out = [];
    for (const l of spokenAll()) {
      if (howOf(l.u) !== "copy" || !l.K.at.has(ref)) continue;
      const a = l.K.at.get(ref), z = a + l.K.len(ref), on = l.ws.map((w) => (w.a + w.z) / 2 >= a && (w.a + w.z) / 2 < z), i = on.indexOf(true); if (i < 0) continue;
      out.push({ n: l.n, text: l.ws.filter((w, k) => on[k]).map((w) => w.t).join("").trim().replace(/["“”]/g, ""), from: i > 0, to: on.lastIndexOf(true) < on.length - 1 });
    }
    return out;
  }
  // a spoken line put into a box's words in place of from..to: in quotation marks, unless it lands inside a pair
  function putSaid(ta, said, from, to) {
    const t = ta.value, line = t.slice(t.lastIndexOf("\n", from - 1) + 1, from), next = t.slice(to).split("\n")[0];
    const open = /["“]/.test(line.replace(/"[^"]*"|“[^”]*”/g, ""));
    let x = !open ? `"${said}"` : /["”]/.test(next) ? said : said + '"';
    if (from && !/[\s"“(]/.test(t[from - 1])) x = " " + x;
    if (/^[\w{“]/.test(next)) x += " ";
    ta.focus({ preventScroll: true }); ta.setSelectionRange(from, to);
    if (!document.execCommand("insertText", false, x)) { ta.setRangeText(x, from, to, "end"); ta.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  const bare = (t) => ` ${(t || "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  // under a prompt: the lines heard there. A click puts one in at the cursor; one already in the words is ticked
  function spokenHere(box, ref, ta) {
    const here = linesIn(ref), open = lay.spoken !== false, has = bare(ta.value);
    box.textContent = ""; box.style.display = here.length ? "" : "none"; if (!here.length) return;
    box.append(el("button", { class: "spokenh" + (open ? " open" : ""), text: "Spoken here", title: open ? "Hide them" : "Show them", onpointerdown: (e) => e.preventDefault(), onclick: () => { lay.spoken = !open; keepLay(); spokenHere(box, ref, ta); } }));
    if (!open) return;
    box.append(el("div", { class: "note", text: `Click a line to put it in your prompt, or type /${(here.find((l) => !has.includes(bare(l.text))) || here[0]).n}.` }));
    for (const l of here) {
      const inIt = has.includes(bare(l.text));
      box.append(el("button", { class: "spokenl" + (inIt ? " in" : ""), "data-n": l.n, title: inIt ? "It is in your prompt" : "Put it in your prompt", onpointerdown: (e) => e.preventDefault(),
        onclick: () => { putSaid(ta, l.text, ta.selectionStart, ta.selectionEnd); } },
        el("b", { text: "/" + l.n }), el("span", {}, l.from ? el("i", { text: "… ", title: "It starts in the shot or bridge before" }) : null, l.text, l.to ? el("i", { text: " …", title: "It goes on in the next shot or bridge" }) : null), el("em", { text: inIt ? "✓" : "" })));
    }
  }

  // ---- on the card: found, corrected, split in two, joined
  const reading = new Map(); let speechModel = null;   // a file being listened to -> {say}
  const hasSpeech = () => (speechModel ? Promise.resolve(true) : getJSON("/h3royale/sb/speech").then((r) => (speechModel = !!r.model)).catch(() => true));
  async function findSpoken(c) {
    const file = c.file, id = c.id; if (reading.has(file)) return;
    reading.set(file, { say: "Listening…" }); drawInspector();
    const show = (t) => { reading.get(file).say = t; for (const n of document.querySelectorAll(".spokenwait")) if (n.dataset.file === file) n.textContent = t; };
    try {
      const { id: job } = await getJSON("/h3royale/sb/speech", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file: refFile(file) }) });
      for (;;) {
        await new Promise((r) => setTimeout(r, 400));
        const s = await getJSON("/h3royale/sb/speech?id=" + job), pc = Math.round((s.at || 0) * 100) + "%";
        if (s.state === "error") throw new Error(s.error);
        if (s.state !== "done") { show(s.doing === "download" ? `Downloading the speech model… ${pc}` : s.doing === "load" ? "Starting the speech model…" : `Listening… ${pc}`); continue; }
        reading.delete(file); speechModel = true;
        const now = P && P.cards.find((x) => x.id === id && x.file === file); if (!now) return;   // another film is open, or the card has another file
        const put = () => { now.speech = { file, language: s.language, lines: s.lines }; }, typing = document.activeElement;
        if (typing && $("#insp").contains(typing) && /^(TEXTAREA|INPUT)$/.test(typing.tagName)) { snap(); put(); changed(); drawTimeline(); typing.dispatchEvent(new Event("input", { bubbles: true })); }   // not taken from under someone's typing
        else edit(put);
        say(s.lines.length ? `${s.lines.length} spoken line${s.lines.length === 1 ? "" : "s"} found.` : "No speech was heard in it.");
        return;
      }
    } catch (e) { const m = "Couldn't find the spoken lines: " + e.message; reading.delete(file); say(m, true); drawInspector(); return m; }
  }
  const pieces_ = (t) => (/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(t) ? t.match(/\s*[^\s]/gu) : t.match(/\s*\S+/g)) || [];
  // a line's words typed over: those still there keep their times, the new ones share the time between them
  function retimed(line, text) {
    const now = pieces_(text.trim()), A = line.map((w) => bare(w[2])), B = now.map(bare), n = A.length, m = B.length; if (!m) return [];
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = now.map((t, j) => [null, null, j && !/^\s/.test(t) && /^\s/.test((line[1] || line[0])[2]) ? " " + t : t]);
    for (let i = 0, j = 0; i < n && j < m;) { if (A[i] === B[j]) { out[j][0] = line[i][0]; out[j][1] = line[i][1]; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    for (let j = 0; j < m; j++) if (out[j][0] == null) {
      let z = j; while (z < m && out[z][0] == null) z++;
      const a = j ? out[j - 1][1] : line[0][0], b = Math.max(a + 0.02 * (z - j), z < m ? out[z][0] : line[n - 1][1]);
      for (let k = j; k < z; k++) { out[k][0] = +(a + (b - a) * (k - j) / (z - j)).toFixed(2); out[k][1] = +(a + (b - a) * (k - j + 1) / (z - j)).toFixed(2); }
    }
    return out;
  }
  function spokenPart(c) {
    if (!c.file || isMod(c) || P.uses.some((u) => u.card === c.id && (musicUse(u) || looped(u)))) return null;
    const job = reading.get(c.file), find = (text) => el("button", { text, onclick: () => findSpoken(c) });
    if (job) return part("Spoken lines", el("div", { class: "note spokenwait", "data-file": c.file, text: job.say }));
    if (!c.speech || c.speech.file !== c.file) {
      const need = el("div", { class: "note warn", style: "display:none", text: "The first time, this downloads a speech model (1.6 GB)." }); hasSpeech().then((ok) => { if (!ok) need.style.display = ""; });
      return part("Spoken lines", [el("div", { class: "row cbtns" }, find("Find the spoken lines")), need]);
    }
    const S = c.speech, nums = new Map(), at = new Map(); for (const l of spokenAll()) if (l.u.card === c.id && !nums.has(l.k)) { nums.set(l.k, l.n); at.set(l.k, l); }
    if (!S.lines.length) return part("Spoken lines", [el("div", { class: "note", text: "No speech was heard in it." }), el("div", { class: "row cbtns" }, find("Listen again"))]);
    const rows = S.lines.map((line, k) => {
      const ta = el("textarea", { class: "lw", rows: 1 }), was = line; ta.value = wordsOf(line);
      ta.onfocus = () => snap(); ta.oninput = () => { S.lines[k] = retimed(was, ta.value.replace(/\n/g, " ")); changed(); };
      ta.onchange = () => { if (!S.lines[k].length) edit(() => { S.lines.splice(k, 1); }); else drawTimeline(); };
      const split = () => {
        const t = ta.value.trim(), p = ta.selectionStart - (ta.value.length - ta.value.trimStart().length), l = retimed(was, t); let n = 0, len = 0;
        for (const x of pieces_(t)) { if (len + x.length / 2 >= p) break; len += x.length; n++; }
        if (!n || n >= l.length) { say("Put the cursor where the line should be split."); return; }
        edit(() => { S.lines.splice(k, 1, l.slice(0, n), l.slice(n)); });
      };
      ta.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); split(); } else if (e.key === "Escape") ta.blur();
        else if (e.key === "Backspace" && k && !ta.selectionStart && !ta.selectionEnd) { e.preventDefault(); edit(() => { const b = S.lines[k], a = S.lines[k - 1]; if (a.length > 1 && /^\s/.test(a[1][2]) && !/^\s/.test(b[0][2])) b[0][2] = " " + b[0][2]; S.lines.splice(k - 1, 2, [...a, ...b]); }); }
      };
      const l = at.get(k);
      return el("div", { class: "l" }, el("button", { class: "t", text: nums.has(k) ? "/" + nums.get(k) : "–", title: l ? "Put the marker here" : "Not in the film", disabled: !l, onclick: () => seekLine(l) }), ta,
        el("button", { class: "ib", text: "⤶", title: "Split it in two at the cursor (Enter)", onpointerdown: (e) => e.preventDefault(), onclick: split }), ibtn("✕", "Remove this line", () => edit(() => { S.lines.splice(k, 1); })));
    });
    const other = S.language && P.language && S.language.toLowerCase() !== P.language.trim().toLowerCase();
    return part("Spoken lines", [
      other ? el("div", { class: "row" }, el("span", { class: "note warn grow", text: `It is spoken in ${S.language}. The film's language is ${P.language}.` }), el("button", { text: `Set it to ${S.language}`, onclick: () => edit(() => { P.language = S.language; }) })) : null,
      el("div", { class: "note", text: "Correct any words it misheard. Press Enter inside a line to split it in two, or Backspace at its start to join it to the one above." }),
      el("div", { class: "lyr spokenc" }, ...rows), el("div", { class: "row cbtns" }, find("Listen again"))]);
  }

  // ---- on the timeline: each line where it is spoken, as wide as it lasts
  const seekLine = (l) => { if (howOf(l.u) === "copy") seekRaw(l.a); else player.seek(Math.max(0, Math.round(l.a))); };
  let laneLines = [];
  function drawLinesLane(L, lanes, head) {
    const all = spokenAll(), btn = $("#bLines"), on = lay.lines !== false; laneLines = [];
    btn.style.display = all.length ? "" : "none"; btn.textContent = on ? "Hide spoken lines" : "Show spoken lines";
    if (!all.length || !on) return;
    const row = el("div", { class: "rowl linerow" }), ends = [];
    for (const l of all) {
      const end = filmEnd(l.K), X = (f, z) => (f > end ? xAt(L, l.K, end, true) + (f - end) / FPS * P.zoom : xAt(L, l.K, f, z)), x = X(l.a), w = Math.max(8, X(l.z, true) - x - 1), text = l.ws.map((v) => v.t).join("").trim();
      let r = ends.findIndex((e) => e <= x + 1); if (r < 0) { r = ends.length; ends.push(0); } ends[r] = x + w;
      const sp = el("span", { class: "ly" + (l.a >= end ? " past" : ""), "data-n": l.n, style: `left:${x}px;width:${w}px;top:${19 * r + 1}px`, title: `/${l.n}  ${text}\nClick: the marker here`, onpointerdown: (e) => { if (!e.button) e.stopPropagation(); }, onclick: () => { if (l.a < end) seekLine(l); } }, el("b", { text: l.n }), " " + text);
      row.append(sp); laneLines.push({ sp, l, raw: howOf(l.u) === "copy" });
    }
    row.style.height = 19 * ends.length + 2 + "px"; row.onpointerdown = (e) => { if (!e.target.closest(".ly")) scrubDrag(row, e); };
    lanes.append(el("div", { class: "lane lines" }, el("div", { class: "ln" }), row));
    head.append(el("div", { class: "lane lines" }, el("div", { class: "ln" }, el("span", { class: "nm", text: "Spoken lines" })), el("div", { class: "rowl", style: `height:${row.style.height}` })));
  }
  function linesTick(F, raw) { for (const { sp, l, raw: r } of laneLines) { const f = r ? raw : F; sp.classList.toggle("now", f >= l.a && f < l.z); } }

  // ---- shots for the rest of a recording: from the film's end, or in place of its last shot while that is still blank.
  // Every cut in a pause between spoken lines, as Auto timeline's are ahead of a sung one
  // start: from there, a shot first; else with bridges, a last shot that stays has the bridge out of it settled too (over)
  function talkPlan(u, o, start) {
    const K = timesOf(u), last = P.shots[P.shots.length - 1], redo = isBlank(last), after = start == null && !redo && o.bridges;
    const from = start != null ? start : redo ? K.at.get(sref(last)) : filmEnd(K), ls = spokenAll().filter((l) => howOf(l.u) === "copy" && l.z > from);
    const { shots, lead: over } = shotsFor(wouldEnd(u, K) - from, ls.map((l) => l.a - from), { ...o, after }, false, [], ls.map((l) => l.z - from));
    return { redo, over, shots };
  }
  function askTalkCover(id) {   // where the lines aren't known yet, finding them is what the window asks for first
    const use = () => P && P.uses.find((x) => x.id === id), u0 = use(); if (!u0 || !P.shots.length) return;
    const keep_ = lay.talk || {}, o = { max: Math.min(15, keep_.max || Math.max(5, Math.ceil(rawOn(P.shots[P.shots.length - 1]) / FPS))), bridges: keep_.bridges == null ? joinsAs() !== "cut" : keep_.bridges };
    const go = el("button", { onclick: () => { const u = use(); closeDialog(); if (!u) return; lay.talk = o; keepLay(); coverTalk(u, o); } }), how = el("div", { class: "seg" }), first = el("div", { class: "linesfirst" });
    let failed = "";
    const count = () => { const u = use(), c = u && cardOf(u.card), n = u ? talkPlan(u, o).shots.length : 0, known = c && c.speech && c.speech.file === c.file;
      go.textContent = `Cover it${known ? "" : " without them"} (${n} shot${n === 1 ? "" : "s"})`; go.className = known ? "go" : ""; go.disabled = !n; };
    const joins = () => how.replaceChildren(...[[true, "Bridges", "One shot runs into the next with no cut"], [false, "Cuts", "The next shot simply starts"]].map(([k, t, tip]) => el("button", { class: o.bridges === k ? "on" : "", text: t, title: tip, onclick: () => { o.bridges = k; joins(); count(); } })));
    const lines = () => {
      const u = use(), c = u && cardOf(u.card); if (!c) return;
      const job = reading.get(c.file), known = c.speech && c.speech.file === c.file; count();
      if (job) {
        first.replaceChildren(el("div", { class: "note warn spokenwait", "data-file": c.file, text: job.say }));
        const wait = () => setTimeout(() => { if (!first.isConnected) return; if (reading.has(c.file)) wait(); else lines(); }, 300);
        wait(); return;
      }
      if (known) { first.replaceChildren(...(linesOf(c).length ? [] : [el("div", { class: "note", text: "No speech was heard in it." })])); return; }
      const need = el("div", { class: "note", style: "display:none", text: "The first time, this downloads a speech model (1.6 GB)." }); hasSpeech().then((ok) => { if (!ok) need.style.display = ""; });
      first.replaceChildren(...[el("div", { class: "note warn", text: "Find the spoken lines first, so no shot or bridge ends in the middle of one." }), failed ? el("div", { class: "note warn", text: failed }) : null,
        el("button", { class: "go", text: "Find the spoken lines", onclick: () => { failed = ""; findSpoken(c).then((e) => { failed = e || ""; }); lines(); } }), need].filter(Boolean));
    };
    joins(); lines();
    dialog(dlgHead(`Cover all of ${cardName(cardOf(u0.card))}`), first,
      slider("Longest clip", { min: 2, max: 15, step: 1, value: o.max, rest: 15, fmt: (v) => v + " s", live: (v) => { o.max = v; count(); }, set: (v) => { o.max = v; count(); }, tip: "Each shot and bridge runs as long as this allows and ends between two spoken lines." }),
      prow("Joined by", how), dlgFoot(null, el("button", { text: "Cancel", onclick: closeDialog }), go));
  }
  function coverTalk(u, o) {
    guarded(() => {
      let { redo, over, shots } = talkPlan(u, o); const last = P.shots[P.shots.length - 1]; if (!shots.length) return;
      if (!redo) {   // a blank one after the last, under what the last is under, for them to take the place of
        const sh = newShot(); if (P.loop) { sh.join = last.join; last.join = newJoin(); }
        last.join.kind = o.bridges ? "flow" : "cut"; if (o.bridges) last.join.len = over; P.shots.push(sh); derive();
        ({ shots } = talkPlan(u, o, startsAt().get(sref(sh)))); if (!shots.length) shots = [sh];   // from where it really starts
        for (const x of P.uses) if (!placed(x) && (x.b === sref(last) || x.b === jref(last))) x.b = sref(sh);
      }
      layShots(P.shots.length - 1, P.shots.length - 1, shots, null);
    });
  }

  // ---------------------------------------------------------------- music videos: a film with a song
  // A film whose sound is music copied onto its shots (a sound card's bar used as Direct copy, It's music ticked) is
  // a music video; P.mv marks one started as such before it has its song. The song's own facts are the film's (P.song:
  // artist, title, the lyric lines with their times in the file and who sings each, how far they are moved to sit on
  // the singing, which looked-up version they came from). Its waveform and beats are read in the browser (song_core.js)
  // and kept while the page is open. Nothing of the lyrics is sent as it is: what a shot is sent of them goes through
  // its words (sungText), in the wording a sung line typed by hand gets.
  const songUse = () => P.uses.find((u) => { const c = cardOf(u.card); return c && c.kind === "sound" && c.file && musicUse(u); }) || null;
  const songCard = () => { const u = songUse(); return u ? cardOf(u.card) : null; };
  // the song's bar however it is used: its waveform, its lyrics' places and who sings it stay when it is no longer the sound
  const songBar = () => { const c = songUse() ? null : songCardAny(); return songUse() || (c && P.uses.find((u) => u.card === c.id)) || null; };
  const SONG_IS = { copy: "The song is a direct copy: it is the sound of the shots it is on.", under: "The song is an overlay: no one sings to it.", amb: "The song is ambience: no one sings to it.",
                    ref: "The song is a reference: it isn't heard as it is.", own: "The song is used in your own words." };
  const songHow = () => { const u = songBar(); return u ? SONG_IS[u.use] || "" : ""; };
  // what a sound's or a video's bar is for, changed (inside an edit). In a music video (made as one, or with lyrics) the
  // song stays the song when it stops being the sound; a film a dropped tune made look like one goes back to a plain film
  function setUse(u, v) {
    const c = cardOf(u.card);
    if (!["copy", "under", "amb"].includes(v) && placed(u)) { delete u.off; delete u.in; delete u.run; }
    if (c && c.kind === "sound" && musicUse(u) && v !== "copy" && !P.uses.some((x) => x !== u && x.use === "copy" && (cardOf(x.card) || {}).kind === "sound") && (P.mv || lyricLines().length)) { theSong().card = c.id; P.mv = true; }
    if (u.use !== v && ["copy", "under", "amb"].includes(v)) delete u.db;   // the two levels aren't measured against the same thing
    u.use = v;
    if (v === "under" && u.db == null) u.db = 0;
  }
  const isMV = () => !!P && (!!P.mv || !!songUse());
  const theSong = () => (P.song = P.song || { artist: "", title: "", lines: [], offset: 0, version: null });
  const lyricLines = () => (P && P.song && P.song.lines) || [];
  const songAn = new Map(), anWait = new Map();   // a song's file -> what was read of it; -> the reading under way
  function analysis(c) {   // a promise of the song as read: {dur, buffer, peaks, vocal, beatEnv, beats}
    if (!anWait.has(c.file)) anWait.set(c.file, fetch(viewURL(c.file)).then((r) => { if (!r.ok) throw new Error("couldn't read the file"); return r.arrayBuffer(); })
      .then((b) => SONG.analyze(b)).then((an) => { an.beats = SONG.beats(an); songAn.set(c.file, an); if (P && P.cards.includes(c)) drawTimeline(); return an; },
        (e) => { songAn.set(c.file, null); if (P && P.cards.includes(c)) drawTimeline(); throw e; }));
    return anWait.get(c.file);
  }
  const anNow = (c) => { if (!c || !c.file) return null; if (!anWait.has(c.file)) analysis(c).catch(() => {}); return songAn.get(c.file) || null; };
  // the song against the film: the song's time (seconds into its file) at a frame of the film as rendered, and back.
  // f0: the bar's first frame; t0, t1: the part of the file the card uses; end: the frame after the bar's last
  function songMap() {
    const u = songBar(); if (!u) return null;
    const c = cardOf(u.card), at = startsAt(), f0 = at.has(u.a) ? soundFrom(u) : null; if (f0 == null || !at.has(u.b)) return null;
    const t0 = (+c.t0 || 0) + (placed(u) ? (+u.in || 0) / FPS : 0), t1 = Math.min(+c.t1 || c.dur || 0, placed(u) && u.run != null ? t0 + u.run / FPS : Infinity);
    return { u, c, f0, t0, t1, end: soundTo(u), off: (P.song && +P.song.offset) || 0, T: (f) => t0 + (f - f0) / FPS, F: (t) => f0 + (t - t0) * FPS };
  }
  // the lines sung in each block under the song: a line runs to the next one (8 s at most), its words spread evenly
  // over that time, each word in the block showing that moment; only the end of a whole line gets a full stop.
  // A cut up to 1.2 s ahead of the next line is a cut between the two lines (it is where Auto timeline puts them):
  // every word of the line is then in the clip before it, none handed to the next by the even spread.
  // -> Map(block ref -> [{k: the line's place in the lyrics, who, text}]). Worked out once per change (sungMemo)
  let sungMemo = null;
  function sungAll() {
    if (sungMemo) return sungMemo;
    const M = songMap(), out = sungMemo = new Map(); if (!M || !lyricLines().length) return out;
    const pos = posMap(), at = startsAt();
    const spans = blockList().filter((r) => blockLen(r) > 0 && pos.get(r) >= pos.get(M.u.a) && pos.get(r) <= pos.get(M.u.b)).map((r) => [at.get(r), at.get(r) + blockLen(r), r]);
    const lines = lyricLines().map((l, k) => ({ k, t: l.t + M.off, text: (l.text || "").trim(), who: l.who || null })).sort((a, b) => a.t - b.t);
    lines.forEach((l, i) => {
      if (!l.text) return;
      const end = Math.min(i + 1 < lines.length ? lines[i + 1].t : l.t + 8, l.t + 8), words = l.text.split(/\s+/), got = new Map();
      const nf = i + 1 < lines.length ? M.F(lines[i + 1].t) : null, f1 = M.F(l.t);
      const cutAt = nf == null ? null : (spans.find(([a]) => a > f1 && a <= nf && a >= nf - 1.2 * FPS) || [null])[0];
      let lastRef = null;
      words.forEach((w, k) => {
        const f0 = M.F(l.t + (end - l.t) * k / words.length), f = cutAt != null && f0 >= cutAt ? cutAt - 1 : f0, sp = spans.find(([a, b]) => f >= a && f < b);
        if (!sp) return;
        if (!got.has(sp[2])) got.set(sp[2], []); got.get(sp[2]).push(w);
        if (k === words.length - 1) lastRef = sp[2];
      });
      for (const [r, ws] of got) { if (!out.has(r)) out.set(r, []);
        out.get(r).push({ k: l.k, who: l.who, text: ws.join(" ") + (r === lastRef && !/[.!?,;:]$/.test(ws[ws.length - 1]) ? "." : "") }); }
    });
    return out;
  }
  // who sings a line in a block: the block's own say-so (b.sing: a person's id, or "none"), else the line's own singer,
  // else the first of the song's singers; and only if they are on the block and seen
  function singerOf(b, cards, line) {
    if (b.sing === "none") return null;
    const M = songMap(); if (!M) return null;
    const ppl = people(cards).filter((p) => !heardOnly(cards, p)), want = b.sing || line.who;
    return want ? ppl.find((p) => p.id === want) || null : ppl.find((p) => (M.u.who || []).includes(p.id)) || null;
  }
  // what the lyrics add to a block's words, as someone would have typed it: zara sings "…". Lines one after another by
  // one singer are one line. Nothing where the block's own words already have a sung line, or no one who sings is on it
  function sungRuns(b, cards) {
    const ref = refOf(b), ls = ref && cards.song ? sungAll().get(ref) : null, runs = [];
    for (const l of ls || []) { const p = singerOf(b, cards, l), last = runs[runs.length - 1]; if (last && last.p === p) last.t.push(l.text); else runs.push({ p, t: [l.text] }); }
    return runs;
  }
  function sungText(b, cards) {
    if (!cards.song || !lyricLines().length) return "";
    const runs = sungRuns(b, cards).filter((r) => r.p); if (!runs.length) return "";
    if (quotes(b, cards).some((q) => q.sing)) return "";
    return runs.map((r) => `${r.p.name} sings "${r.t.join(" ").replace(/["“”]/g, "")}"`).join(" ");
  }
  // a block that starts on a sung line, or in its first 0.75 s: flagged, never moved. -> Map(block ref -> what to say)
  function tightAt() {
    const M = songMap(), out = new Map(); if (!M || M.u.use !== "copy") return out;   // nothing is sung to a song that isn't the sound
    const pos = posMap(), at = startsAt(), lines = lyricLines().filter((l) => (l.text || "").trim());
    for (const r of blockList()) {
      if (!blockLen(r) || pos.get(r) < pos.get(M.u.a) || pos.get(r) > pos.get(M.u.b)) continue;
      const t = M.T(at.get(r)), l = lines.find((x) => { const d = t - (x.t + M.off); return d > -0.05 && d <= 0.75; });
      if (!l) continue;
      const d = t - (l.t + M.off), w = l.text.trim().split(/\s+/).slice(0, 4).join(" ");
      out.set(r, d < 0.05 ? `Starts right on “${w}…”: a word on a clip's first frame tends to get missed.`
        : r === M.u.a ? `Starts ${d.toFixed(2)} s into “${w}…”, so its first word isn't in the film.` : `Starts ${d.toFixed(2)} s into “${w}…”, so its first word is sung in the clip before.`);
    }
    return out;
  }
  const mmss = (t) => { const s = Math.max(0, t), m = Math.floor(s / 60); return `${m}:${(s - 60 * m).toFixed(1).padStart(4, "0")}`; };
  const readClock = (v) => { const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(String(v)); return m ? (+m[1] || 0) * 60 + +m[2] : null; };
  // an x on the timeline to a frame of the film as rendered (frameX's way back)
  function frameAtX(L, x) {
    let last = null;
    for (const it of L.items) {
      const b = it.kind === "shot" ? it.sh : it.sh.join, n = it.kind === "shot" ? rawOn(b) : b.kind === "flow" ? rawOn(b) : 0;
      if (!n) continue;
      if (x <= it.x + it.w - 2) return it.rat + Math.max(0, x - it.x) / Math.max(1, it.w - 2) * n;
      last = { it, n };
    }
    return last ? last.it.rat + last.n + (x - (last.it.x + last.it.w - 2)) / P.zoom * FPS : x / P.zoom * FPS;
  }
  // the marker to a frame of the film as rendered, and that place brought into view on the timeline
  function seekRaw(rf) {
    const ra = startsAt(), sa = screenAt(), hit = blockList().find((r) => blockLen(r) && rf >= ra.get(r) && rf < ra.get(r) + blockLen(r));
    if (hit) player.seek(sa.get(hit) + Math.min(onScreen(blockOf(hit)) - 1, Math.max(0, Math.round(rf - ra.get(hit)))));
    const sc = $("#tlscroll"), x = lastL ? frameX(lastL, rf) : 0;
    if (sc && (x < sc.scrollLeft + 20 || x > sc.scrollLeft + sc.clientWidth - 220)) sc.scrollTo({ left: Math.max(0, x - (sc.clientWidth - 156) / 3), behavior: "smooth" });
    return !!hit;
  }
  const toLine = (k) => { const M = songMap(), l = lyricLines()[k]; if (M && l) { seekRaw(M.F(l.t + M.off)); lineNow = -2; } };
  // the song's time where the marker is; null off the song
  function markerTime() {
    const M = songMap(); if (!M || !lastL) return null;
    const F = player.frameNow(), it = lastL.items.find((i) => { const b = i.kind === "shot" ? i.sh : i.sh.join; return (i.kind === "shot" || b.kind === "flow") && F >= i.at && F < i.at + onScreen(b); });
    return it ? M.T(it.rat + (F - it.at)) : null;
  }
  // while the film plays or the marker moves: the line being sung lit in the lyrics and on the song lane, and kept in view
  let lineNow = -1;
  function mvTick() {
    if (!P || !P.song || !lyricLines().length) { lineNow = -1; return; }
    const T = markerTime(), M = T == null ? null : songMap();
    let k = -1;
    if (M) lyricLines().forEach((l, i) => { const t = l.t + M.off; if (t <= T + 0.02 && T < t + 8 && (k < 0 || t >= lyricLines()[k].t + M.off)) k = i; });
    if (k >= 0 && !(lyricLines()[k].text || "").trim()) k = -1;
    if (k === lineNow) return;
    lineNow = k;
    for (const e of document.querySelectorAll(".lyr .l.now, #lanes .ly.now")) e.classList.remove("now");
    if (k < 0) return;
    const row = $(`.lyr .l[data-k="${k}"]`), sp = $(`#lanes .ly[data-k="${k}"]`);
    if (row) { row.classList.add("now"); if (!row.contains(document.activeElement)) row.scrollIntoView({ block: "nearest" }); }
    if (sp) sp.classList.add("now");
  }

  // ---- the song lane: under the shots, the song's waveform with its beats as ticks and each lyric line written where
  // it is sung. Drawn block by block (a block is as wide as its frames need, a cut takes room and no time); past the
  // last shot it runs on at the timeline's scale. A click moves the marker; a line is dragged to where it is sung
  function waveInto(cv, an, tA, tB, dim) {
    const w = cv.width, h = cv.height, g = cv.getContext("2d"), HOP = 100, mid = h / 2;
    g.clearRect(0, 0, w, h); g.fillStyle = dim ? "#5d6675" : "#7fa9e8";
    for (let x = 0; x < w; x++) {
      const a = Math.floor((tA + (tB - tA) * x / w) * HOP), b = Math.max(a + 1, Math.floor((tA + (tB - tA) * (x + 1) / w) * HOP)); let pk = 0;
      for (let i = Math.max(0, a); i < b && i < an.peaks.length; i++) if (an.peaks[i] > pk) pk = an.peaks[i];
      const y = Math.max(0.5, pk * (mid - 1)); g.fillRect(x, mid - y, 1, 2 * y);
    }
    const per = (tB - tA) / w, bs = an.beats || [], gap = bs.length > 1 ? (bs[1] - bs[0]) / per : 0, every = gap >= 5 ? 1 : gap * 4 >= 5 ? 4 : 0;   // beats: each one, every fourth, or none when they would run together
    if (every) { g.fillStyle = dim ? "#ffffff30" : "#ffffff66"; bs.forEach((t, i) => { if (i % every || t < tA || t >= tB) return; g.fillRect(Math.round((t - tA) / per), h - 4, 1, 4); }); }
  }
  function drawSongLane(L, lanes, head) {
    if (!isMV()) return;
    const M = songMap(), row = el("div", { class: "rowl songrow" });
    lanes.append(el("div", { class: "lane song" }, el("div", { class: "ln" }), row));
    const setup = el("button", { class: "hb", text: M ? "Auto timeline" : "Set up", title: M ? "Fill the film, or the shots selected, with shots in time with the song" : "Choose the song, who is in it and where, and have the shots made", onclick: (e) => { e.stopPropagation(); if (M) autoDialog(); else songWizard(); } });
    head.append(el("div", { class: "lane song" }, el("div", { class: "ln" }, el("span", { class: "nm", text: "Song", title: "The film's song: its waveform, its beats and its lyrics where they are sung" }), setup),
      el("div", { class: "rowl songrow" }, el("span", { class: "nm", text: M ? cardName(M.c) + (M.u.use === "copy" ? "" : useNote(M.u)) : "", title: M ? "Click to see the song's card" : null, onclick: () => M && select("use", M.u.id) }))));
    if (!M) { row.append(el("button", { class: "songadd", text: "Choose the song", onclick: () => songWizard() })); return; }
    const an = anNow(M.c), items = L.items.filter((i) => i.kind === "shot" || i.sh.join.kind === "flow"), lastIt = items[items.length - 1];
    const filmEnd = lastIt ? lastIt.rat + blockLen(lastIt.ref) : 0, songEnd = M.t1 ? M.F(M.t1) : filmEnd, xEnd = frameX(L, filmEnd), xSong = Math.max(xEnd, frameX(L, songEnd));
    const canvas = (x, w, fA, fB, dim) => { if (w < 1) return; const cv = el("canvas", { class: "wave" + (dim ? " past" : ""), width: Math.max(1, Math.round(w)), height: 34, style: `left:${x}px;width:${Math.round(w)}px` });
      row.append(cv); if (an) waveInto(cv, an, M.T(fA), M.T(fB), dim); };
    for (const it of items) { const n = blockLen(it.ref); if (it.rat + n <= M.f0 || it.rat >= M.end) continue; canvas(it.x, it.w - 2, it.rat, it.rat + n, false); }
    for (let x = xEnd; x < xSong; x += 2400) { const w = Math.min(2400, xSong - x); canvas(x, w, frameAtX(L, x), frameAtX(L, x + w), true); }   // past the last shot
    if (!an) row.append(el("span", { class: "songnote", text: songAn.has(M.c.file) ? "This file can't be read as sound in the browser: no waveform." : "Reading the song…" }));
    if (songEnd - filmEnd >= GRID[0]) {
      row.append(el("button", { class: "songmore", style: `left:${xEnd + 8}px`, text: "Add shots to cover it", title: `${secs(songEnd - filmEnd)} of the song is past the last shot.`, onclick: (e) => { e.stopPropagation(); coverSong(); } }));
      $("#tlin").style.width = Math.max(L.width + 140, xSong + 140) + "px";
    }
    // the lyric lines, each where it is sung and as wide as the room to the next
    const ls = lyricLines().map((l, k) => ({ l, k, x: frameX(L, M.F(l.t + M.off)) })).filter((o) => (o.l.text || "").trim()).sort((a, b) => a.x - b.x);
    ls.forEach((o, i) => {
      const room = (i + 1 < ls.length ? ls[i + 1].x : o.x + 400) - o.x - 4, past = M.F(o.l.t + M.off) >= filmEnd;
      const sp = el("span", { class: "ly" + (past ? " past" : "") + (o.k === lineNow ? " now" : ""), "data-k": o.k, style: `left:${o.x}px;max-width:${Math.max(6, room)}px`, text: o.l.text, title: `${mmss(o.l.t + M.off)}  ${o.l.text}\nClick: the marker here. Drag: where it is sung` });
      sp.onpointerdown = (e) => {
        if (e.button) return;
        e.stopPropagation(); e.preventDefault(); sp.setPointerCapture(e.pointerId); leaveBox();
        const x0 = e.clientX; let moved = false, t = o.l.t;
        sp.onpointermove = (m) => { if (!moved && Math.abs(m.clientX - x0) < 3) return; moved = true; sp.classList.add("drag");
          const f = frameAtX(L, o.x + m.clientX - x0); t = Math.max(0, +(M.T(f) - M.off).toFixed(2)); sp.style.left = frameX(L, M.F(t + M.off)) + "px"; sp.title = mmss(t + M.off); };
        sp.onpointerup = () => { sp.onpointermove = sp.onpointerup = null; sp.classList.remove("drag"); if (moved && t !== o.l.t) edit(() => { o.l.t = t; P.song.lines.sort((a, b) => a.t - b.t); }); else toLine(o.k); };
      };
      row.append(sp);
    });
    row.onpointerdown = (e) => { if (!e.target.closest(".ly, button")) scrubDrag(row, e); };
  }
  // shots added after the last one until the song's part is covered: as long as the film's last shot, joined as a new shot is
  function coverSong() {
    const M = songMap(); if (!M || !P.shots.length) return;
    edit(() => {
      for (let n = 0; n < 400; n++) {
        const at = startsAt(), last = P.shots[P.shots.length - 1], endF = at.get(sref(last)) + rawOn(last), left = M.F(M.t1) - endF;
        if (left < GRID[0]) break;
        const flowy = joinsAs() !== "cut"; last.join.kind = flowy ? "flow" : "cut";
        let own = flowy ? last.join.len : 0;
        if (left - own < GRID[0]) { last.join.kind = "cut"; own = 0; }
        const len = GRID.filter((g) => g <= Math.min(Math.max(GRID[0], last.len), left - own)).pop(); if (!len) break;
        const sh = Object.assign(newShot(), { len, frames: len });
        P.shots.push(sh); derive();
        for (const x of P.uses) if (x.b === sref(last) || x.b === jref(last)) x.b = sref(sh);   // what was on the last shot is on the new one too
      }
    });
  }

  // ---- the lyrics: every line with its time, the one being sung lit and kept in view. A click puts the marker there;
  // its words are typed in place; its time is where it is dragged to on the song lane, or where the marker is
  function drawLyrics(bin) {
    const S = theSong(), M = songMap(), singers = M ? (M.u.who || []).map(cardOf).filter(Boolean) : [];
    bin.append(el("div", { class: "bintop lyrtop" }, el("button", { text: "Find lyrics", title: "Look the song's timed lyrics up by artist and title (lrclib.net)", onclick: () => findDialog() }),
      el("button", { text: "Paste", title: "Paste lyrics: an .lrc with times, or plain lines to put new words on the lines there are", onclick: () => pasteDialog() }), el("span", { class: "grow" }),
      S.lines.length ? ibtn("✕", "Remove all the lyrics", async () => { if (await ask("Remove all the lyrics?", { yes: "Remove" })) edit(() => { S.lines = []; S.version = null; }); }) : null));
    if (S.lines.length && M) bin.append(timingRow(true));
    if (M && M.u.use !== "copy") bin.append(el("div", { class: "note warn bnote", text: songHow() }));
    const list = el("div", { class: "lyr" }); bin.append(list);
    S.lines.forEach((l, k) => {
      const words = el("input", { type: "text", class: "lw", placeholder: "(no words: nothing is sung)" }); words.value = l.text || "";
      words.onfocus = () => snap(); words.oninput = () => { l.text = words.value; sungMemo = null; changed(); }; words.onchange = () => drawTimeline();
      words.onkeydown = (e) => { if (e.key === "Enter") words.blur(); };
      const who = singers.length > 1 ? el("select", { class: "lwho", title: "Who sings this line" }, el("option", { value: "", text: "any" }), ...singers.map((p) => el("option", { value: p.id, text: p.name }))) : null;
      if (who) { who.value = l.who && singers.some((p) => p.id === l.who) ? l.who : ""; who.onchange = () => edit(() => { if (who.value) l.who = who.value; else delete l.who; }); }
      const row = el("div", { class: "l" + (k === lineNow ? " now" : ""), "data-k": k }, el("span", { class: "t", text: M ? mmss(l.t + M.off) : mmss(l.t), title: "Click: the marker here" }), words, who,
        M ? ibtn("⇥", "Its time: where the marker is", () => { const T = markerTime(); if (T == null) { say("Put the marker on a shot under the song first."); return; } edit(() => { l.t = Math.max(0, +(T - M.off).toFixed(2)); S.lines.sort((a, b) => a.t - b.t); }); }) : null,
        ibtn("✕", "Remove this line", () => edit(() => { S.lines.splice(k, 1); })));
      row.onclick = (e) => { if (!e.target.closest("button, select")) toLine(k); };
      list.append(row);
    });
    bin.append(el("div", { class: "row lyrfoot" }, M ? el("button", { text: "+ Line at the marker", onclick: () => { const T = markerTime(); if (T == null) { say("Put the marker on a shot under the song first."); return; }
      edit(() => { S.lines.push({ t: Math.max(0, +(T - M.off).toFixed(2)), text: "" }); S.lines.sort((a, b) => a.t - b.t); }); } }) : null));
    if (!S.lines.length) bin.append(el("div", { class: "note bnote", text: M ? "Find the lyrics by artist and title, paste them, or drop an .lrc file here." : "Choose the song first: Set up, beside Song on the timeline." }));
    bin.ondragover = (e) => { if (binTab() === "lyr" && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); e.stopPropagation(); } };
    bin.ondrop = async (e) => { if (binTab() !== "lyr") return; const f = [...(e.dataTransfer.files || [])].find((x) => /\.(lrc|txt)$/i.test(x.name)); if (!f) return; e.preventDefault(); e.stopPropagation(); takeLyrics(await f.text()); };
  }
  // lyrics as text: with times (.lrc) they replace the lines; plain lines put their words on the lines there are, in
  // order, keeping every time (a cover with new words)
  function takeLyrics(text) {
    const S = theSong(), timed = SONG.parseLRC(text);
    if (timed.length) { edit(() => { S.lines = timed; S.version = null; }); say(`${timed.filter((l) => l.text).length} lines.`); return true; }
    const plain = String(text || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), have = S.lines.filter((l) => (l.text || "").trim());
    if (!plain.length) return false;
    if (!have.length) { say("Those lines have no times. Look the song up first, or paste an .lrc; plain lines then put their words on the lines there are.", true); return false; }
    edit(() => { have.forEach((l, i) => { if (i < plain.length) l.text = plain[i]; }); });
    say(plain.length === have.length ? `New words on all ${have.length} lines.` : `${plain.length} lines pasted, ${have.length} timed lines: the first ${Math.min(plain.length, have.length)} have the new words.`, plain.length !== have.length);
    return true;
  }
  function pasteDialog() {
    const ta = el("textarea", { style: "min-height:260px", placeholder: "[00:12.50] First line\n[00:16.20] Second line\n\nOr plain lines, one per line: new words for the lines there are, in order." });
    ta.value = SONG.toLRC(lyricLines());
    dialog(dlgHead("The lyrics as text"), ta, dlgFoot(el("button", { text: "Copy", onclick: () => navigator.clipboard.writeText(ta.value) }), el("button", { class: "go", text: "Use these lines", onclick: () => { if (takeLyrics(ta.value)) closeDialog(); } })));
    ta.focus();
  }
  // artist, title, Find, and the versions found: the one nearest the file's length picked. after(): once lines are in
  let lyFound = [];   // the versions the last lookup found, for the list to stay as the window is drawn again
  function lyricFind(after) {
    const S = theSong(), c = songCardAny(), msg = el("div", { class: "note" }), vers = el("select", { style: "display:none", title: "The versions found: pick the one that matches your file" });
    const artist = el("input", { type: "text", placeholder: "Artist" }), title = el("input", { type: "text", placeholder: "Title" }); artist.value = S.artist || ""; title.value = S.title || "";
    for (const [i, k] of [[artist, "artist"], [title, "title"]]) { i.onfocus = () => snap(); i.oninput = () => { S[k] = i.value; save(); }; i.onkeydown = (e) => { if (e.key === "Enter") go.click(); }; }
    let found = lyFound;
    const list = () => { vers.textContent = ""; for (const v of found) vers.append(el("option", { value: v.id, text: `${v.artistName} – ${v.trackName} · ${mmss(v.duration)}${v.albumName ? " · " + v.albumName : ""}` }));
      vers.style.display = found.length > 1 ? "" : "none"; };
    if (S.version && found.some((v) => v.id === S.version.id)) { list(); vers.value = S.version.id; }
    const moved = () => (S.version && S.version.moved && S.version.moved === S.offset ? ` Moved ${Math.abs(S.offset).toFixed(2)} s ${S.offset < 0 ? "earlier" : "later"} to sit on the singing.` : "");
    const use = (v) => { edit(() => { S.lines = SONG.parseLRC(v.syncedLyrics); S.version = { id: v.id, name: `${v.artistName} – ${v.trackName}`, dur: v.duration }; S.offset = 0; });
      msg.className = "note"; msg.textContent = `${S.lines.filter((l) => l.text).length} lines.`;
      if (c) analysis(c).then((an) => { const r = SONG.autoOffset(lyricLines(), an); if (P.song === S && r.sure && Math.abs(r.offset) >= 0.05) { edit(() => { S.offset = S.version.moved = +r.offset.toFixed(2); }); msg.textContent += moved(); } if (after) after(); }, () => after && after());
      else if (after) after(); };
    const go = el("button", { text: "Find lyrics", onclick: async () => {
      if (!title.value.trim()) { msg.className = "note warn"; msg.textContent = "Type the song's title."; return; }
      msg.className = "note"; msg.textContent = "Looking…"; go.disabled = true;
      try { const r = await SONG.findLyrics(artist.value.trim(), title.value.trim(), c ? ((+c.t1 || c.dur || 0)) : 0); found = lyFound = r.versions;
        list();
        if (r.pick) { vers.value = r.pick.id; use(r.pick); } else { msg.className = "note warn"; msg.textContent = "No timed lyrics found for that. Paste them instead."; } }
      catch (e) { msg.className = "note warn"; msg.textContent = "The lookup didn't answer: " + e.message; }
      go.disabled = false; } });
    vers.onchange = () => { const v = found.find((x) => String(x.id) === vers.value); if (v) use(v); };
    if (S.version) msg.textContent = `${S.version.name}: ${S.lines.filter((l) => l.text).length} lines.${moved()}`; else if (S.lines.length) msg.textContent = `${S.lines.filter((l) => l.text).length} lines.`;
    return el("div", { class: "lyfind" }, el("div", { class: "row", style: "gap:6px" }, artist, title, go), vers, msg);
  }
  function findDialog() { dialog(dlgHead("Find the lyrics"), lyricFind(null), dlgFoot(null, el("button", { class: "go", text: "Done", onclick: closeDialog }))); }
  // the lyrics against the singing: moved as a whole. Auto listens for where the lines start
  function timingRow(compact) {
    const S = theSong(), c = songCardAny(), v = el("span", { class: "pv" }), show = () => { const o = +S.offset || 0; v.textContent = (o > 0 ? "+" : "") + o.toFixed(2) + " s"; };
    const nudge = (d) => (e) => edit(() => { S.offset = +((+S.offset || 0) + d * (e.shiftKey ? 10 : 1)).toFixed(2); });
    show();
    const tip = "Where the lyrics sit against the singing, all of them together. One line: drag it on the song lane.";
    const kids = [el("button", { text: "Auto", title: "Listen for where the lines start, and move the lyrics there", onclick: async (e) => {
        if (!c) return; const b = e.currentTarget; b.disabled = true; b.textContent = "Listening…";
        try { const r = SONG.autoOffset(lyricLines(), await analysis(c)); if (r.sure) edit(() => { S.offset = +r.offset.toFixed(2); }); else { say("Couldn't tell where the singing starts. Set it by ear: earlier or later.", true); b.disabled = false; b.textContent = "Auto"; } }
        catch (er) { say("Couldn't read the song: " + er.message, true); b.disabled = false; b.textContent = "Auto"; } } }),
      el("button", { text: "◀", title: "Earlier by 0.05 s (Shift: 0.5 s)", onclick: nudge(-0.05) }), v, el("button", { text: "▶", title: "Later by 0.05 s (Shift: 0.5 s)", onclick: nudge(0.05) })];
    return compact ? el("div", { class: "row timing lyrtime", title: tip }, el("span", { class: "dim sm grow", text: "Timing" }), ...kids) : prow("Timing", kids, { cls: "timing", tip });
  }
  // a shot or bridge under the song: the lines sung in it, as it will be sent, and who sings them here
  function sungPart(b, ref, cards) {
    if (!cards.song || !lyricLines().length) return null;
    const M = songMap(), runs = sungRuns(b, cards); if (!M || !runs.length) return null;
    const typed = quotes(b, cards).some((q) => q.sing), singers = (M.u.who || []).map(cardOf).filter(Boolean), here = people(cards).filter((p) => !heardOnly(cards, p));
    const pick = el("select", { title: "Who sings in this clip" }, el("option", { value: "", text: singers.length ? "as the song says" : "no one: the song has no singer" }), ...singers.map((p) => el("option", { value: p.id, text: p.name + (here.includes(p) ? "" : " (not on this clip)") })), el("option", { value: "none", text: "no one" }));
    pick.value = b.sing || ""; pick.onchange = () => edit(() => { if (pick.value) b.sing = pick.value; else delete b.sing; });
    const sings = (id) => edit(() => {   // ticked under Who sings it; where the lyrics or the clip still say otherwise, this clip says them
      M.u.who = [...(M.u.who || []).filter((x) => x !== id), id]; delete b.sing;
      if (sungRuns(b, cards).some((r) => !r.p)) b.sing = id;
    });
    const noOne = () => {   // a list of who is on it, to pick a singer
      if (!here.length) return el("b", { text: "no one" });
      const s = el("select", { title: "Choose who sings this" }, el("option", { value: "", text: "no one" }), ...here.map((p) => el("option", { value: p.id, text: p.name })));
      s.onchange = () => { if (s.value) sings(s.value); }; return s;
    };
    const rows = runs.map((r) => el("div", { class: "sungl" + (r.p ? "" : " off") }, r.p ? el("b", { text: r.p.name, style: colOf(r.p) ? `color:${colOf(r.p)}` : null }) : noOne(), el("span", { text: r.t.join(" ") })));
    const none = !runs.some((r) => r.p);
    return part("Sung here", [...rows, typed ? el("div", { class: "note", text: "Its words have a sung line of their own, so these are left out." }) : null,
      !typed && none && b.sing !== "none" && singers.length ? el("div", { class: "note warn", text: `No one who sings is on this clip. Drag ${listed(singers.map((p) => p.name)).replace(/ and /, " or ")} onto it.` }) : null,
      prow("Sung by", pick, { tier: b.sing ? null : 2 })], { tip: "From the lyrics, by where this clip sits in the song. Change the words in Lyrics." });
  }

  // ---- an empty stretch: a blank shot that keeps the shots after it in time. Fill it: shots in its place, as Auto
  // timeline makes them for a song; else the film's first shot length. Close it: the film closes up
  function blankActs(sh) {
    return el("div", { class: "row cbtns" }, el("button", { class: "go", text: "Fill it", title: "Shots in its place", onclick: () => fillBlank(sh) }),
      el("button", { text: "Close it", title: "Take it out: the shots after it move earlier", onclick: () => deleteShots([sh.id]) }));
  }
  function fillBlank(sh) {
    const k = P.shots.indexOf(sh); if (k < 0) return;
    if (songMap()) { autoFill(k, k, autoOpts()); return; }
    edit(() => { const span = rawOn(sh), n = Math.max(1, Math.round(span / firstLen())), len = nearestLen(span / n), fresh = [];
      for (let i = 0; i < n; i++) { const s = Object.assign(newShot(), { len, frames: len }); s.join.kind = "cut"; fresh.push(s); }
      fresh[n - 1].join = sh.join; const before = barsBefore(); P.shots.splice(k, 1, ...fresh); derive();
      barsAfter(before, (w, C) => { if (w.cover.has(sref(sh))) for (const s of fresh) { C.add(sref(s)); C.add(jref(s)); } }, null);
      sel = { type: "shot", ids: fresh.map(sref) }; });
  }
  const openBlanks = () => (inTime() ? P.shots.filter((s) => s.gap && isBlank(s)) : []);

  // ---- Auto timeline: clips in time with the song over a stretch, in place of the shots there. A clip is a shot or a
  // bridge, treated alike: each as long as it can be, every cut just ahead of a sung line (SONG.fill). The one thing
  // set is how long a clip may get (P.song.auto.max, 15 s: H3's own limit). One undo
  function autoOpts() {
    const a = (P.song && P.song.auto) || {}, max = said(a.max) && isFinite(+a.max) ? Math.min(15, Math.max(2, +a.max)) : 15;
    return { max, bridges: a.bridges == null ? joinsAs() !== "cut" : !!a.bridges, every: a.every || "" };
  }
  // the longest clip, cut or bridge, and words for every clip: the same rows in the wizard and in Auto timeline's own window
  const clipSlider = (live) => { const set = (v) => { snap(); const a = theSong().auto = theSong().auto || {}; if (v === 15) delete a.max; else a.max = v; save(); if (live) live(); };
    return slider("Longest clip", { min: 2, max: 15, step: 1, value: autoOpts().max, rest: 15, fmt: (v) => v + " s", set, live: live ? (v) => live(v) : null,
      tip: "Each shot and bridge runs as long as this allows and ends just ahead of a sung line, so no line is cut in two. Lower it for faster cutting." }); };
  function paceRows(length = true) {   // length: false in the wizard, where it is set with the song
    const A = () => (theSong().auto = theSong().auto || {}), o = autoOpts(), keep = (fn) => { snap(); fn(A()); save(); };
    const wrap = el("div", {}), redo = () => { wrap.replaceWith(paceRows(length)); };
    const seg = (opts, cur, on) => el("div", { class: "seg" }, ...opts.map(([k, t, tip]) => el("button", { class: cur === k ? "on" : "", text: t, title: tip || null, onclick: () => { keep((a) => on(a, k)); redo(); } })));
    wrap.append(...(length ? [clipSlider()] : []),
      prow("Joined by", seg([[true, "Bridges", "One shot runs into the next with no cut"], [false, "Cuts", "The next shot simply starts"]], o.bridges, (a, k) => { a.bridges = k; })));
    const ev = el("textarea", { class: "one", rows: 2, placeholder: "Optional. Say what is on screen in every clip: zara dances in the rain." }); ev.value = o.every;
    ev.onfocus = () => snap(); ev.oninput = () => { A().every = ev.value; save(); };
    wrap.append(fld("In every clip", ev, { cls: "cf", tip: "Every shot and bridge starts with these words. Change any one's afterwards." }));
    return wrap;
  }
  // clips over a stretch of `frames`, their joins set; lineAt, beatAt: where sung lines start and where the beats fall
  // in it, in frames. Shots and bridges alike get the words for every clip
  function shotsFor(frames, lineAt, o, exact, beatAt, lineEnds) {
    const r = SONG.fill({ frames, lines: lineAt, ends: lineEnds, beats: beatAt || [], max: o.max, bridges: o.bridges, after: o.after, exact }), every = (o.every || "").trim();
    const shots = r.pieces.map((p) => { const s = Object.assign(newShot(), { len: p.shot, frames: p.shot, text: every });
      Object.assign(s.join, holdPatch(P.flowHold || 0)); if (p.bridge) Object.assign(s.join, { kind: "flow", len: p.bridge - 10, frames: p.bridge, text: every }); else s.join.kind = "cut"; return s; });
    return { shots, used: r.used, lead: r.lead };
  }
  function layShots(k0, k1, shots, song) {   // shots in place of P.shots[k0 .. k1], inside an edit
    const at = startsAt(), lastS = P.shots[k1], isEnd = k1 === P.shots.length - 1, from = at.get(sref(P.shots[k0]));
    const before = barsBefore(), gone = P.shots.slice(k0, k1 + 1), spans = gone.map((s) => [at.get(sref(s)) - from, s]);
    const lastNew = shots[shots.length - 1]; if (!isEnd || P.loop) lastNew.join = lastS.join; else lastNew.join.kind = "cut";
    // each new shot is under the bars of the shot that was there where it starts
    let f = 0; const under = new Map();
    for (const s of shots) { const old = [...spans].reverse().find(([a]) => a <= f) || spans[0]; under.set(s, sref(old[1])); f += s.len + (s.join.kind === "flow" && s !== lastNew ? s.join.len : 0); }
    const songOnEnd = song && (song.b === sref(lastS) || song.b === jref(lastS));
    P.shots.splice(k0, gone.length, ...shots); derive();
    barsAfter(before, (w, C) => { for (const s of shots) if (w.cover.has(under.get(s))) C.add(sref(s)); }, shots.map(jref));
    if (isEnd && songOnEnd && P.uses.includes(song)) song.b = sref(lastNew);
    sel = { type: "shot", ids: shots.map(sref) };
  }
  function autoFill(k0, k1, o) {   // P.shots[k0 .. k1] made again; at the film's end, on to the end of the song
    const M = songMap(), at = startsAt(), first = P.shots[k0], lastS = P.shots[k1]; if (!first || !lastS) return;
    const isEnd = k1 === P.shots.length - 1, from = at.get(sref(first)), endF = at.get(sref(lastS)) + rawOn(lastS);
    const to = isEnd && M && M.t1 ? Math.max(endF, Math.round(M.F(M.t1))) : endF;
    const lineAt = M ? lyricLines().filter((l) => (l.text || "").trim()).map((l) => M.F(l.t + M.off) - from) : [];
    const beatAt = M && songAn.get(M.c.file) ? (songAn.get(M.c.file).beats || []).map((t) => M.F(t) - from).filter((f) => f >= 0 && f <= to - from) : [];
    let miss = 0;
    guarded(() => {
      const { shots, used } = shotsFor(to - from, lineAt, o, !isEnd, beatAt); if (!shots.length) return;
      miss = isEnd ? 0 : used - (to - from);
      layShots(k0, k1, shots, M ? M.u : null);
    }).then(() => { if (miss) say(`The shots after it start ${Math.abs(miss)} frame${Math.abs(miss) === 1 ? "" : "s"} ${miss > 0 ? "later" : "earlier"}: H3's lengths don't add up to that stretch exactly.`); });
  }
  function autoDialog() {
    if (!P.shots.length) { songWizard(3); return; }
    const picked = sel.type === "shot" ? sel.ids.map((r) => P.shots.indexOf(shotOf(r))).filter((k) => k >= 0).sort((a, b) => a - b) : [];
    const run = picked.length && picked.every((k, i) => !i || k === picked[i - 1] + 1) ? picked : null;
    let over = run ? "sel" : "all";
    const where = el("div", { class: "seg" }), paint = () => { where.textContent = ""; for (const [k, t] of [["all", "The whole film"], ...(run ? [["sel", run.length === 1 ? `Shot ${run[0] + 1}` : `Shots ${run[0] + 1} to ${run[run.length - 1] + 1}`]] : [])]) where.append(el("button", { class: over === k ? "on" : "", text: t, onclick: () => { over = k; paint(); } })); };
    paint();
    dialog(dlgHead("Auto timeline"), el("div", { class: "note dnote", text: "New shots and bridges in place of the ones there, each cut just ahead of a sung line." }), prow("Over", where), paceRows(),
      dlgFoot(null, el("button", { class: "go", text: "Fill", onclick: () => { closeDialog(); autoFill(over === "sel" ? run[0] : 0, over === "sel" ? run[run.length - 1] : P.shots.length - 1, autoOpts()); } })));
  }

  // ---- the guided start: one window, four steps, each of which can be skipped. Everything it makes is an ordinary
  // card or shot, there on the page as soon as it is made; only Make the film touches the shots
  let wizAt = -1;   // the step it is open at; -1: closed
  const WIZ = ["The song", "Who is in it", "Where, and the look", "The shots"];
  const songCardAny = () => songCard() || (P.song && P.song.card && cardOf(P.song.card)) || null;
  const whoSings = () => { const u = songBar(); return u ? (u.who = u.who || []) : (theSong().who = theSong().who || []); };
  function setSongFile(file, info) {   // the film's song: its card made, or its file changed
    const S = theSong(); let c = songCardAny();
    const base = refFile(file).split("/").pop().replace(/\.[^.]*$/, ""), m = /^(.+?)\s+-\s+(.+)$/.exec(base.replace(/_/g, " "));
    edit(() => {
      if (!c) { c = { id: uid(), kind: "sound", name: nameFrom({ name: base }, "sound"), pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "" }; P.cards.push(c); }
      Object.assign(c, info, { file, t0: 0, t1: 0 }); delete c.vmod; S.card = c.id; P.mv = true;
      if (!S.title) { S.artist = m ? m[1].trim() : ""; S.title = (m ? m[2] : base.replace(/_/g, " ")).trim(); }
    });
    analysis(c).catch(() => say("Couldn't read that file as sound.", true));
  }
  // the part of the song the film covers, and what divides it, as SONG.fill takes them
  function songParts(c, dur) {
    const S = theSong(), t0 = +c.t0 || 0, t1 = +c.t1 || dur, off = +S.offset || 0;
    return { t0, t1, frames: Math.round((t1 - t0) * FPS), lineAt: S.lines.filter((l) => (l.text || "").trim()).map((l) => (l.t + off - t0) * FPS),
      beatAt: ((songAn.get(c.file) || {}).beats || []).map((t) => (t - t0) * FPS).filter((f) => f >= 0) };
  }
  function songSplit(max) {   // the shots and bridges it would be made into: [{f0, n, flow}] on screen, and the frames where one starts on a line or inside one
    const c = songCardAny(), dur = c && (c.dur || (songAn.get(c.file) || {}).dur); if (!dur) return null;
    const o = autoOpts(), q = songParts(c, dur), r = SONG.fill({ frames: q.frames, lines: q.lineAt, beats: q.beatAt, max: max || o.max, bridges: o.bridges }), clips = []; let f = 0;
    for (const p of r.pieces) { clips.push({ f0: f, n: p.shot }); f += p.shot; if (p.bridge) { clips.push({ f0: f, n: p.bridge - 10, flow: true }); f += p.bridge - 10; } }
    return { ...q, clips, late: r.late };
  }
  // The song before there is a film to play it in: played with its lyrics lighting up, so their timing can be set by ear, and under it where each
  // shot and bridge would end. One sound for as long as the window is open, so drawing the window again doesn't stop it
  const ear = { a: null, file: "", at: null };
  const hush = () => { if (ear.a) ear.a.pause(); };
  function songEar() {
    const S = theSong(), c = songCardAny(), W = 720, H = 58;
    if (ear.file !== c.file) { hush(); Object.assign(ear, { a: new Audio(viewURL(c.file)), file: c.file, at: null }); }
    const a = ear.a, play = el("button", { class: "earplay", title: "Play the song", onclick: () => { if (!a.paused) { a.pause(); return; } player.pause();
      a.volume = Math.max(0, Math.min(1, +pref.volume || 0.5)); if (ear.at == null) a.currentTime = from(); ear.at = 1; a.play().catch(() => say("The song couldn't be played.", true)); if (!ear.on) { ear.on = true; tick(); } } });
    const says = [-1, 0, 1].map((k) => el("div", { class: k ? "" : "now" })), cv = el("canvas", { width: W, height: H, title: "Click to go there" }), sum = el("div", { class: "note earsum" });
    const box = el("div", { class: "ear" }, el("div", { class: "row" }, play, el("div", { class: "earsays" }, ...says)), cv, sum);
    const first = () => S.lines.filter((l) => (l.text || "").trim())[0], from = () => (first() ? Math.max(0, first().t + (+S.offset || 0) - 3) : +c.t0 || 0);   // a little ahead of the first line
    let q = null, back = null;
    const xOf = (t) => (t - q.t0) / (q.t1 - q.t0) * W;
    box.split = (max) => {   // the strip: the song, its lines, and the clips under it; what is late in red
      q = songSplit(max); if (!q) return;
      back = el("canvas", { width: W, height: H }); const g = back.getContext("2d"), an = songAn.get(c.file), fx = (f) => f / q.frames * W;
      if (an) { const wave = el("canvas", { width: W, height: 32 }); waveInto(wave, an, q.t0, q.t1, false); g.drawImage(wave, 0, 0); }
      g.fillStyle = "#6cb6ff"; for (const f of q.lineAt) g.fillRect(Math.round(fx(f)), 33, 2, 5);
      for (const k of q.clips) { g.fillStyle = k.flow ? "#5b6271" : "#8d97ab"; g.fillRect(fx(k.f0), 41, Math.max(1, fx(k.n) - 1), 14); }
      g.fillStyle = "#ef6b6b"; for (const f of q.late) g.fillRect(Math.round(fx(f)) - 1, 38, 3, 20);
      const n = q.clips.filter((k) => !k.flow).length, m = q.clips.length - n;
      sum.textContent = `${n} shot${n === 1 ? "" : "s"}${m ? ` and ${m} bridge${m === 1 ? "" : "s"}` : ""}.${!q.lineAt.length ? "" : q.late.length ? ` ${q.late.length} start${q.late.length === 1 ? "s" : ""} in the middle of a line.` : " No line is cut in half."}`;
      sum.classList.toggle("warn", q.late.length > 0); box.paint();
    };
    box.paint = () => {
      const on = !a.paused, t = ear.at == null ? from() : a.currentTime; play.textContent = on ? "⏸" : "▶"; play.classList.toggle("on", on);
      const L = S.lines, T = t - (+S.offset || 0); let k = -1; while (k + 1 < L.length && L[k + 1].t <= T + 0.02) k++;
      says.forEach((n, i) => { const l = L[k + i - 1], w = l ? (l.text || "").trim() || "♪" : ""; if (n.textContent !== w) n.textContent = w; });
      const g = cv.getContext("2d"); g.clearRect(0, 0, W, H); if (back) g.drawImage(back, 0, 0); if (q) { g.fillStyle = "#fff"; g.fillRect(xOf(t), 0, 2, H); }
    };
    const to = (e) => { if (!q) return; const r = cv.getBoundingClientRect(); ear.at = 1; a.currentTime = Math.max(q.t0, Math.min(q.t1 - 0.05, q.t0 + (e.clientX - r.left) / r.width * (q.t1 - q.t0))); box.paint(); };
    cv.onpointerdown = (e) => { if (e.button) return; cv.setPointerCapture(e.pointerId); to(e); cv.onpointermove = to; }; cv.onpointerup = () => { cv.onpointermove = null; };
    a.onpause = a.onseeked = () => { const n = $("#dlg .ear"); if (n) n.paint(); };
    function tick() { const n = $("#dlg .ear"); if (!n || a !== ear.a) { ear.on = false; a.pause(); return; } if (!a.paused) n.paint(); requestAnimationFrame(tick); }
    box.split(); box.paint();
    if (!songAn.has(c.file)) analysis(c).then(() => { if (box.isConnected) box.split(); }, () => {});
    return box;
  }
  const songFiles = (take) => ({ accept: "audio/*,video/*", not: "That box takes a sound.", take: async ([f]) => { try { take([await upload(f)]); } catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); } } });
  function wizSong() {
    const S = theSong(), c = songCardAny(), out = [];
    const take = async (got) => { if (got && got[0]) setSongFile(got[0], await probe({ kind: "sound", file: got[0] })); };
    const into = songFiles(take), pick = () => openFiles(into);
    const comfy = () => { wizBack(); fromComfy("sound", false, take); };
    if (!c || !c.file) { out.push(addTile("+ The song: a recording with the singing in it", pick, comfy, { wide: true, drop: into })); return out; }
    const dur = c.dur || (songAn.get(c.file) || {}).dur || 0;
    out.push(dropBox(el("div", { class: "row wizfile" }, el("span", { class: "grow", text: c.file.split("/").pop() + (dur ? ` · ${mmss(dur)}` : "") }), addBtn("Replace", pick, comfy)), into));
    const ear_ = songEar();
    out.push(part("Lyrics", [lyricFind(() => wizPaint()), ear_, S.lines.length ? timingRow() : null, clipSlider(ear_.split),
      el("div", { class: "row cbtns" }, el("button", { text: "Paste lyrics", title: "An .lrc with times, or plain lines for new words on the lines there are", onclick: () => { wizBack(); pasteDialog(); } }))]));
    const lang = el("input", { type: "text", list: "langs" }); lang.value = P.language || ""; lang.onfocus = () => snap(); lang.oninput = () => { P.language = lang.value; changed(); };
    const part1 = (k, ph) => { const i = el("input", { type: "text", placeholder: ph, class: "clk" }); i.value = +c[k] ? mmss(+c[k]) : "";
      i.onchange = () => { const v = i.value.trim() ? readClock(i.value) : 0; if (v == null || (dur && v > dur)) { i.value = +c[k] ? mmss(+c[k]) : ""; return; } edit(() => { c[k] = v || 0; if (+c.t1 && +c.t1 <= (+c.t0 || 0)) c.t1 = 0; }); }; return i; };
    out.push(prow("Sung in", [lang, el("datalist", { id: "langs" }, ...SONG.LANGS.map((l) => el("option", { value: l })))], { tip: "The language of the lyrics." }),
      prow("The film covers", [part1("t0", "0:00"), el("span", { class: "dim sm", text: "to" }), part1("t1", dur ? mmss(dur) : "its end")], { cls: "lens", tier: +c.t0 || +c.t1 ? null : 2, tip: "Which stretch of the song. Empty: all of it." }));
    return out;
  }
  // a row of the wizard for a card with pictures: its tile, its name, whatever else, and its way out
  function wizCard(c, extra, hint) {
    const pk = () => pickFiles(c, "media"), cm = () => { wizBack(); fromComfy("picture", true, (got) => applyFiles(c, "pics", got)); };
    const md = c.mod ? null : () => { wizBack(); fromMods("look", (m) => setLook(c, m)); }, pic = thumbURL(c);
    const tile = pic ? el("img", { class: "wth", src: pic }) : (c.clips || []).length ? el("div", { class: "wth noimg", text: "▶" }) : c.mod ? el("div", { class: "wth noimg", text: "RefMod" }) : null;
    const nm = el("input", { type: "text", class: "wnm", title: "One word. It is what a shot's words call them." }); nm.value = c.name;
    nm.onfocus = () => snap(); nm.oninput = () => { nm.value = c.name = nm.value.toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9_]+/, ""); changed(); };
    nm.onblur = () => { const bad = (n) => !n || n.length < 2 || RESERVED.has(n) || P.cards.some((x) => x !== c && x.name === n && !x.of); if (!bad(c.name)) return; let k = 2, b = c.name.length < 2 ? c.kind : c.name; while (bad(b + k)) k++; edit(() => { c.name = b + k; }); };
    return el("div", { class: "wrow", "data-id": c.id }, el("div", { class: "wpic" }, tile, addTile(tile ? "+" : "+ Pictures", pk, cm, { mod: md, tip: hint + ", from this computer", drop: cardFiles(c, "media") })), el("div", { class: "wbody" }, el("div", { class: "row", style: "gap:6px" }, nm, ...[extra].flat().filter(Boolean).filter((x) => x.classList.contains("wside"))),
      ...[extra].flat().filter(Boolean).filter((x) => !x.classList.contains("wside"))), ibtn("✕", "Remove", () => edit(() => { P.cards = P.cards.filter((x) => x !== c && x.of !== c.id); P.uses = P.uses.filter((u) => u.card !== c.id); })));
  }
  const newCard = (kind, base) => { let name = base, n = 1; while (P.cards.some((c) => c.name === name && !c.of) || RESERVED.has(name)) name = base + ++n; const c = { id: uid(), kind, name, pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "" }; edit(() => { P.cards.push(c); }); return c; };
  function wizCast() {
    const ppl = P.cards.filter((c) => c.kind === "person" && !c.of), who = whoSings();
    const rows = ppl.map((c) => { const t = tk("sings", who.includes(c.id), (v) => edit(() => { const w = whoSings(), i = w.indexOf(c.id); if (v && i < 0) w.push(c.id); else if (!v && i >= 0) w.splice(i, 1); })); t.classList.add("wside");
      return wizCard(c, [t, lineBox(c, "is", "Describe them: a woman in a red coat")], "Pictures of them, or a video they are in"); });
    const fromLib = Object.values(lib || {}).filter((e) => e.kind === "person");
    return [...rows, songBar() && songBar().use !== "copy" ? el("div", { class: "note warn", text: songHow() }) : null, el("div", { class: "row cbtns" }, el("button", { text: "+ A character", onclick: () => { const c = newCard("person", ppl.length ? "person" + (ppl.length + 1) : "singer"); if (!whoSings().length) edit(() => { whoSings().push(c.id); }); } }),
      fromLib.length ? el("button", { text: "From the library", onclick: (e) => popMenu(e.currentTarget, fromLib.map((x) => [x.name, () => loadFromLib(x)])) }) : null),
      !ppl.length ? el("div", { class: "note", text: "No one: the song plays over the pictures and nobody is seen singing it." }) : null];
  }
  function wizPlaces() {
    const places = P.cards.filter((c) => c.kind === "place" && !c.of), look = P.cards.find((c) => c.kind === "look") || null;
    const rows = places.map((c) => { const has = (c.pics || []).length || (c.clips || []).length || c.mod;
      const draw = has ? null : tk("Create a picture from this description", !!c.drawIt, (v) => edit(() => { if (v) c.drawIt = true; else delete c.drawIt; }), { tip: "Rendering starts when the wizard is done. The pictures will pop up on the place's card to choose from." });
      if (draw) draw.classList.add("wside");
      return wizCard(c, [draw, lineBox(c, "is", "Describe the place: a wooden pier at dusk")], "Pictures of the place"); });
    const lk = el("textarea", { class: "one", rows: 2, placeholder: "Describe the look of the whole film: cold blue light, handheld, 35mm film" }); lk.value = look ? look.is || "" : "";
    lk.onfocus = () => snap(); lk.oninput = () => { let c = P.cards.find((x) => x.kind === "look"); if (!c && lk.value.trim()) { c = { id: uid(), kind: "look", name: P.cards.some((x) => x.name === "style") ? "style" + uid().slice(0, 2) : "style", pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "" }; P.cards.push(c); } if (c) c.is = lk.value; changed(); };
    lk.onchange = () => { drawBin(); drawTimeline(); };
    return [...rows, el("div", { class: "row cbtns" }, el("button", { text: "+ A place", onclick: () => newCard("place", places.length ? "place" + (places.length + 1) : "place1") })), fld("The look", lk, { cls: "cf" })];
  }
  // files dropped on the wizard: on its first step the song (or its lyrics as an .lrc); on a character's or a place's
  // row, pictures for it; anywhere else on those steps, a new character or place made from them
  async function wizDrop(e) {
    const files = [...(e.dataTransfer.files || [])], row = e.target.closest && e.target.closest(".wrow"), step = wizAt; if (!files.length || step > 2) return;
    if (step === 0) {
      const lr = files.find((f) => /\.(lrc|txt)$/i.test(f.name)); if (lr) { takeLyrics(await lr.text()); return; }
      const f = files.find((x) => x.type.startsWith("audio/") || x.type.startsWith("video/")); if (!f) return;
      try { const got = await upload(f); setSongFile(got, await probe({ kind: "sound", file: got })); } catch (er) { say("Couldn't add " + f.name + ": " + er.message, true); }
      return;
    }
    const kind = step === 1 ? "person" : "place", media = files.filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/")), got = []; if (!media.length) return;
    const fresh = !(row && cardOf(row.dataset.id));
    if (fresh && media.length > 1 && media.every((f) => f.type.startsWith("image/"))) {
      wizBack(); const asked = await askCards(media, kind), cards = asked ? await picCards(asked) : [];
      if (kind === "person" && cards.length && !whoSings().length) edit(() => { whoSings().push(cards[0].id); });
      return;
    }
    for (const f of media) { try { const g = await upload(f); got.push(g); if (f.type.startsWith("video/")) (got.vids = got.vids || new Set()).add(g); } catch (er) { say("Couldn't add " + f.name + ": " + er.message, true); } }
    if (!got.length) return;
    const c = fresh ? newCard(kind, nameFrom(media[0], kind)) : cardOf(row.dataset.id);
    if (fresh && kind === "person" && !whoSings().length) whoSings().push(c.id);
    applyFiles(c, "media", got);
  }
  const wizBack = () => { const at = wizAt; dlgBack = () => songWizard(at); };   // a picker opened from the wizard comes back to it
  // drawn again when the film changes under it; never in the middle of a press, or the click would land on nothing
  let wizDown = false, wizLater = false;
  addEventListener("pointerdown", (e) => { if (e.target.closest && e.target.closest("#dlg .wiz, #dlg .making")) wizDown = true; }, true);
  addEventListener("pointerup", () => { if (!wizDown) return; wizDown = false; if (wizLater) { wizLater = false; setTimeout(() => { wizPaint(); makePaint(); }, 0); } }, true);
  function wizPaint() { if (!(wizAt >= 0 && $("#veil").classList.contains("open") && $("#dlg .wiz"))) return; if (wizDown) { wizLater = true; return; } songWizard(wizAt, true); }
  function songWizard(step = 0, keepScroll) {
    if (!P.mv) { P.mv = true; save(); }
    const was = keepScroll && $("#dlg .wizbody") ? $("#dlg .wizbody").scrollTop : 0, active = keepScroll ? document.activeElement : null;
    if (active && active.closest && active.closest("#dlg .wiz") && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return;   // typing in it: left as it is
    wizAt = step = Math.max(0, Math.min(WIZ.length - 1, step)); dlgBack = null;
    const body = el("div", { class: "wizbody" }, ...[wizSong, wizCast, wizPlaces, () => [paceRows(false)]][step]().filter(Boolean));
    if (basic()) for (const r of body.querySelectorAll('.pr[data-tier="2"], .pr[data-tier="3"]')) r.style.display = "none";   // basic: what every film needs; anything set still shows (its tier is taken off)
    const steps = el("div", { class: "wizsteps" }, ...WIZ.map((t, k) => el("button", { class: k === step ? "on" : k < step ? "done" : "", onclick: () => songWizard(k) }, el("i", { text: String(k + 1) }), t)));
    const end = () => { wizAt = -1; closeDialog(); if (!songBar() && songCardAny() && songCardAny().file && P.shots.length) putSong(); draw(); };
    const last = step === WIZ.length - 1;
    dialog(el("div", { class: "wiz" }, dlgHead("Music video", end), steps, body,
      dlgFoot([step ? el("button", { text: "Back", onclick: () => songWizard(step - 1) }) : null, el("button", { text: "Skip to the timeline", title: "What is made so far stays", onclick: end })],
        last ? el("button", { class: "go", text: "Make the film", onclick: makeFilm }) : el("button", { class: "go", text: "Next", onclick: () => songWizard(step + 1) }))));
    if (was) $("#dlg .wizbody").scrollTop = was;
  }
  // the song onto the film: from the first shot to the last, the recording itself, sung by who the wizard was told
  function putSong(was = songBar()) {   // was: its bar before, whose use (and level, and singers) it keeps
    const c = songCardAny(), S = theSong(); if (!c || !P.shots.length) return;
    const { id, card, a, b, who, off, in: cut, run, ...kept } = was && was.card === c.id ? was : { use: "copy" };
    P.uses = P.uses.filter((u) => u.card !== c.id);
    P.uses.push({ id: uid(), card: c.id, a: sref(P.shots[0]), b: sref(P.shots[P.shots.length - 1]), ...kept, ...(kept.use === "copy" ? { music: true } : {}), off: 0, who: (who || S.who || []).filter((x) => cardOf(x)) });
    delete S.who;
  }
  async function makeFilm(sure) {   // sure: in place of the shots there, without asking
    const S = theSong(), c = songCardAny();
    if (!c || !c.file) { say("Choose the song first.", true); songWizard(0); return; }
    if (!sure && P.shots.some((s) => !isBlank(s)) && !await ask(`Replace the ${P.shots.length} shot${P.shots.length === 1 ? "" : "s"} this film has?`, { yes: "Replace" })) return;
    let dur = c.dur || 0;
    if (!dur) { try { dur = (await analysis(c)).dur; } catch (e) { say("Couldn't read the song: " + e.message, true); return; } }
    const o = autoOpts(), { t0, t1, frames, lineAt, beatAt } = songParts(c, dur);
    wizAt = -1; closeDialog();
    await guarded(() => {
      if (!c.dur) c.dur = dur;
      const { shots } = shotsFor(frames, lineAt, o, false, beatAt); if (!shots.length) return;
      if (!P.loop) shots[shots.length - 1].join.kind = "cut";
      const was = songBar();
      P.shots = shots; derive();
      const a = sref(shots[0]), b = sref(shots[shots.length - 1]), whole = (card) => { P.uses = P.uses.filter((u) => u.card !== card.id); P.uses.push({ id: uid(), card: card.id, a, b }); };
      P.uses = P.uses.filter((u) => posMap().has(u.a) && posMap().has(u.b));
      putSong(was);
      for (const p of P.cards.filter((x) => x.kind === "person" && !x.of)) whole(p);
      const look = P.cards.find((x) => x.kind === "look" && oneLine(x.is)); if (look) whole(look);
      // the places take turns, a few shots each
      const places = P.cards.filter((x) => x.kind === "place" && !x.of);
      if (places.length) {
        P.uses = P.uses.filter((u) => !places.some((x) => x.id === u.card));
        const each = places.length === 1 ? shots.length : Math.max(2, Math.round(shots.length / (places.length * 3)));
        for (let k = 0, n = 0; k < shots.length; k += each, n++) { const z = Math.min(shots.length, k + each) - 1; P.uses.push({ id: uid(), card: places[n % places.length].id, a: sref(shots[k]), b: z < shots.length - 1 && shots[z].join.kind === "flow" ? jref(shots[z]) : sref(shots[z]) }); }
      }
      P.mv = true; sel = { type: null, ids: [] };
    });
    lay.binTab = S.lines.length ? "lyr" : "film"; keepLay();
    const asked = P.cards.filter((x) => x.kind === "place" && x.drawIt && !(x.pics || []).length), toDraw = askedFor(asked);
    if (asked.length) { save(); select("card", asked[0].id); } else draw();
    say(`${P.shots.length} shots over ${mmss(t1 - t0)} of the song.`);
    makePics(toDraw);
  }
  // the film's panel, first: the song, its lyrics and their timing, the language, and the ways to set the film up
  function songSection() {
    const c = songCardAny(), S = theSong(), kids = [];
    const take = async (got) => { if (got && got[0]) setSongFile(got[0], await probe({ kind: "sound", file: got[0] })); };
    const into = songFiles(take), pick = () => openFiles(into);
    const comfy = () => fromComfy("sound", false, take);
    if (!c || !c.file) kids.push(addTile("+ The song: a recording with the singing in it", pick, comfy, { wide: true, drop: into }));
    else {
      const dur = c.dur || (songAn.get(c.file) || {}).dur || 0;
      kids.push(dropBox(el("div", { class: "row wizfile" }, el("span", { class: "grow", text: c.file.split("/").pop() + (dur ? ` · ${mmss(dur)}` : ""), title: "Click to see the song's card", onclick: () => select("card", c.id) }), addBtn("Replace", pick, comfy)), into),
        lyricFind(() => draw()), S.lines.length ? timingRow() : null);
      if (songHow()) kids.push(el("div", { class: "note songhow", text: songHow() }));
      if (!songBar() && P.shots.length) kids.push(el("div", { class: "row nb" }, el("span", { class: "note grow", text: "The song isn't on the shots yet." }), el("button", { text: "Put it on the film", onclick: () => guarded(putSong) })));
    }
    const lang = el("input", { type: "text", list: "langs2" }); lang.value = P.language || ""; lang.onfocus = () => snap(); lang.oninput = () => { P.language = lang.value; changed(); };
    kids.push(prow("Sung in", [lang, el("datalist", { id: "langs2" }, ...SONG.LANGS.map((l) => el("option", { value: l })))], { tip: "The language of the lyrics, and of any spoken line." }),
      el("div", { class: "row cbtns" }, el("button", { text: "Set up with the wizard", title: "The song, who is in it, where, and the shots: step by step", onclick: () => songWizard(0) }),
        c && c.file && P.shots.length ? el("button", { text: "Auto timeline", title: "Fill the film, or the shots selected, with shots in time with the song", onclick: autoDialog }) : null));
    return part("Song", kids);
  }

  // ---------------------------------------------------------------- dialogs
  // A question asked in the page itself. The browser's own pop-ups (confirm, prompt, alert) can be switched off by the
  // person, for the page, after a few of them: from then on they answer "no" without showing, and a button that asks
  // first does nothing. -> true / false; with opts.value, the text typed or null; opts.only: just an OK;
  // opts.other: a third button, answering "other"
  let askEnd = null;
  function ask(text, opts = {}) {
    return new Promise((done) => {
      const v = $("#veil2"), d = $("#dlg2"); d.textContent = "";
      const inp = opts.value != null ? el("input", { type: "text", style: "width:100%" }) : null;
      const end = (r) => { askEnd = null; v.classList.remove("open"); done(r); };
      askEnd = () => end(inp ? null : false);
      d.append(...[el("p", { text, style: "margin:0 0 12px;white-space:pre-wrap;overflow-wrap:anywhere" }), inp].filter(Boolean), dlgFoot(null,
        opts.only ? null : el("button", { text: opts.no || "Cancel", onclick: () => end(inp ? null : false) }), opts.other ? el("button", { text: opts.other, onclick: () => end("other") }) : null, el("button", { class: "go", text: opts.yes || "OK", onclick: () => end(inp ? inp.value : true) })));
      v.classList.add("open");
      if (inp) { inp.value = opts.value; inp.focus(); inp.select(); inp.onkeydown = (e) => { if (e.key === "Enter") end(inp.value); }; } else d.querySelector("button.go").focus();
    });
  }
  function dialog(...kids) { if (making && !making.drawing) dlgBack = showMaking; const d = $("#dlg"); d.textContent = ""; d.append(...kids.filter((k) => k != null && k !== false)); $("#veil").classList.add("open"); return d; }
  let dlgBack = null;   // the window to come back to when the one over it closes (a picker opened from the wizard)
  const closeDialog = () => { $("#veil").classList.remove("open"); const b = dlgBack; dlgBack = null; if (b) setTimeout(b, 0); };
  $("#veil").onpointerdown = (e) => { if (e.target.id === "veil" && !makingShown()) closeDialog(); };

  // ---- getting the film out: the film, or each block's picked take, as files named after the film
  const fileName = (t) => (t || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "film";
  // what Print Film names its files, from Settings' pattern: {film}, {date}, {time}
  function exportName(pattern) {
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    return fileName(String(pattern || "{film}").replace(/\{film\}/g, P.name || "film").replace(/\{date\}/g, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`).replace(/\{time\}/g, `${p2(d.getHours())}-${p2(d.getMinutes())}`));
  }
  async function printFilm() {   // the film, put together and saved to the folder Settings names -> {folder, file}, or null (said why)
    let pat = "{film}"; try { pat = (await getJSON("/h3royale/settings")).settings.export_name || pat; } catch (e) { /* the film's name */ }
    const film = await filmFile(), name = exportName(pat); if (!film) return null;
    const { folder } = await post("/h3royale/sb/export", { project: P.id, folder: name, files: [{ file: film.file, as: name }] });
    say(`Saved in ${folder}`);
    return { folder, file: name + ".mp4" };
  }
  async function exportDialog() {
    let pat = "{film}"; try { pat = (await getJSON("/h3royale/settings")).settings.export_name || pat; } catch (e) { /* the film's name */ }
    const name = exportName(pat), blocks = [], missing = [], takes = [];
    P.shots.forEach((sh, i) => { blocks.push([sref(sh), `shot ${i + 1}`]); if (hasJoin(i) && sh.join.kind === "flow") blocks.push([jref(sh), `bridge ${i + 1}-${i + 2 > P.shots.length ? 1 : i + 2}`]); });
    blocks.forEach(([ref, nm], k) => { const t = picked(ref), as = `${String(k + 1).padStart(2, "0")} ${nm}`; if (t) takes.push({ file: clipOf(ref), as, dl: `${name} - ${as}` }); else missing.push(nm); });
    const ready = !plan.error && plan.refs.length && plan.refs.every((r) => stateOf(r) === "ok");
    // the film as seen: put together first when it is out of date (from the cache: nothing renders)
    const film = ready ? [{ get file() { return P.film && P.film.file; }, as: name, dl: name, film: true }] : [];
    const ensure = async (list) => { if (list.some((f) => f.film)) { closeDialog(); if (!(await filmFile())) return false; } return true; };
    const download = async (list) => { if (!(await ensure(list))) return; list.forEach((f, k) => setTimeout(() => { const a = el("a", { href: `/h3royale/sb/take/${P.id}/${f.file}`, download: f.dl + ".mp4" }); document.body.append(a); a.click(); a.remove(); }, k * 500)); };
    const keep = async (list) => {
      if (!(await ensure(list))) return;
      try { const r = await post("/h3royale/sb/export", { project: P.id, folder: name, files: list.map(({ file, as }) => ({ file, as })) }); closeDialog(); say(`Saved in ${r.folder}`); }
      catch (e) { say("Couldn't save: " + e.message, true); }
    };
    const was = pref["sb.export"] === "keep" ? "keep" : "dl", how = (k, fn) => () => { H3P.keep("sb.export", k); fn(); };   // the way chosen last time is the filled one
    const both = (list) => el("div", { class: "fs-acts" }, el("button", { class: was === "dl" ? "go" : "", text: "Download", onclick: how("dl", () => download(list)) }),
      el("button", { class: was === "keep" ? "go" : "", text: "Save to folder", title: "Settings says where", onclick: how("keep", () => keep(list)) }));
    dialog(dlgHead("Print Film"),
      part("The film", film.length ? both(film) : el("div", { class: "note", text: "Render the whole film first." })),
      part(`Each clip's picked take (${takes.length})`, [takes.length ? both(takes) : el("div", { class: "note", text: "No clip has a take yet." }),
        takes.length && missing.length ? el("div", { class: "note warn", text: `No take yet: ${listed(missing)}.` }) : null]));
  }
  let tplCache = null;   // the saved settings, read once and again after a change
  async function templates() {
    if (tplCache) return tplCache;
    try { const r = await fetch(`/api/userdata/${TPL_FILE}`, { cache: "no-store" }); return (tplCache = r.ok ? (await r.json()).templates || {} : {}); } catch (e) { return {}; }
  }
  function wholeFilm(box) {   // what every shot shares: the words sent to all of them, the spoken language, the keystone
    const one = (key, attrs) => { const i = el("input", Object.assign({ type: "text" }, attrs)); i.value = P[key] || ""; i.onfocus = () => snap(); i.oninput = () => { P[key] = i.value; changed(); }; return i; };
    const written = !!(P.scene || "").trim();   // a layout of its own, written by hand
    const [ab, abList] = aboutBox("Write what never changes: who's in it, where they are and what they're doing."); abList.dataset.tier = 1;
    box.append(fld("Sent to every shot", ab, { tip: "It opens the prompt of every shot and every bridge. A card's name here puts it on all of them.", tier: 1, cls: "draww about" }), abList);
    if (written) box.append(el("div", { class: "note fs-line" }, el("span", { text: "The prompt's layout is written by hand, so this box isn't sent" }),
      el("button", { text: "Put back", title: "Back to the page's own layout", onclick: async () => { if (await ask("Empty the layout written by hand?", { yes: "Empty it" })) { snap(); P.scene = ""; changed(); drawInspector(); drawSent(); } } })));
    if (!isMV()) box.append(prow("Language", one("language", {}), { tip: "The language spoken lines are in.", tier: 1 }));
    box.append(tk("Keystone: every shot opens like shot 1", !!P.settings.keystone, (on) => guarded(() => { P.settings.keystone = on; }),
      { tier: 1, tip: "Shot 1's first frame is locked, out of sight, into the start of every later shot, so each one starts from the same place, framing and pose. Shots set by hand stay as they are. To open shots like another shot: + New, Keystone. (The same technique as roycho87's Geiru Keystone, used here to make separate shots match.)" }));
    const fp = Object.entries(P.parts || {});
    if (fp.length) box.append(part("Changed in the whole film", fp.map(([pid, v]) => el("div", { class: "fs-line" },
      el("span", { text: `${partName(pid)}${v ? "" : ": left out"}` }), el("button", { text: "Put back", onclick: () => { snap(); delete P.parts[pid]; changed(); draw(); } })))));
  }
  // with nothing selected, the panel is the film: the whole film, then its settings, each section folding
  let filmBadFor = null;
  function filmPanel(box) {
    if (isMV()) box.append(phead("This music video"), songSection());
    else if (!P.shots.length) box.append(el("div", { class: "note", text: "Start with “+ shot” on the timeline and say what happens in it." }));
    wholeFilm(box);   // basic: every section below Render settings and Sound is in the Advanced fold
    const sets = el("div", { class: "setbody" }); box.append(sets);
    const adv = advFold(box, "film", basic() ? [] : null);
    drawSettings(sets, adv).then(() => { if (scrollKeep != null && $("#insp").contains(sets)) { $("#insp").scrollTop = scrollKeep; scrollKeep = null; } }, () => { scrollKeep = null; });
    if (filmBadFor !== P.id && P.shots.length) { filmBadFor = P.id; checkFilm().then((b) => { filmBad = b; if (b) redrawSettings(); }); }
  }
  let scrollKeep = null;
  // the right panel's two tabs: the whole film, and what is selected, or was last (if it is still there)
  let lastUp = null;
  const canGoBack = () => !!lastUp && (lastUp.type === "lib" ? !!lib[lastUp.ids[0]] : selOk(lastUp));
  function upName(v) {   // what is selected, as its tab says it
    const id = v.ids[0], many = v.ids.length > 1;
    if (v.type === "key") return keyName(P.shots.find((s) => s.id === id));
    if (v.type === "lib") { const [r, ...xs] = lib[id].cards, x = v.ids[1] && xs.find((y) => y.id === v.ids[1]); return x ? `${r.name}.${x.name}` : r.name; }
    if (v.type === "card" || v.type === "use") return cardName(cardOf(v.type === "use" ? P.uses.find((u) => u.id === id).card : id));
    if (many) return `${v.ids.length} ${v.type === "shot" ? "shots" : "joins"}`;
    const n = P.shots.indexOf(shotOf(id)) + 1;
    return v.type === "shot" ? `Shot ${n}` : n === P.shots.length ? "Bridge back to shot 1" : `${blockOf(id).kind === "cut" ? "Cut" : "Bridge"} after shot ${n}`;
  }
  function drawTabs() {
    const f = $("#toFilm"), s = $("#toSel"), has = canGoBack();
    f.classList.toggle("on", !sel.type); s.classList.toggle("on", !!sel.type);
    f.title = sel.type ? "What every shot shares (Esc)" : "";
    s.style.display = has ? "" : "none"; s.textContent = has ? upName(lastUp) : "";
  }
  // what every shot is sent, on the timeline's title line. A layout written by hand doesn't use it
  function drawSent() {
    const t = (P.scene || "").trim() ? "" : oneLine(P.about), b = $("#tlsent");
    b.style.display = t ? "" : "none"; b.lastElementChild.textContent = t;
    b.title = t ? `${t}\n\nSent to every shot and every bridge. Click to change it.` : "";
  }
  function backUp() {
    if (!sel.type && canGoBack()) { sel = { type: lastUp.type, ids: lastUp.ids.slice() }; rowSel = new Set(lastUp.rows); draw(); }
  }
  function openFilm(section) {   // the film's panel, at one of its sections ("whole": its top; else one of the Royale box's groups)
    sel = { type: null, ids: [] };
    if (lay.insp) lay.insp = false;
    if (section && !["whole", "loras"].includes(section) && basic()) lay.adv = Object.assign({}, lay.adv, { film: true });
    keepLay(); applyLay(); draw();
    if (section === "whole") setTimeout(() => { $("#insp").scrollTop = 0; }, 150);
    else if (section) setTimeout(() => {   // the section, and whatever it is folded inside, opened
      const e = [`film:${section}`].map((k) => $(`#insp [data-sec="${k}"]`)).find(Boolean); if (!e) return;
      for (let d = e; d; d = d.parentElement && d.parentElement.closest("#insp details")) d.open = true;
      e.scrollIntoView({ block: "start" });
    }, 150);
  }

  // ---- films
  // each film as it was left, kept with the person's settings: the marker, what was selected, the timeline's scroll,
  // its shy rows. The 40 films looked at last
  const viewOf = (id) => (pref["sb.films"] || {})[id] || {};
  function keepView(id, patch, now) {
    const all = Object.assign({}, pref["sb.films"]); all[id] = Object.assign({}, all[id], patch, { t: Date.now() });
    for (const k of Object.keys(all).sort((a, b) => (all[b].t || 0) - (all[a].t || 0)).slice(40)) delete all[k];
    H3P.keep("sb.films", all, now);
  }
  let viewSig = "";
  function noteView(now) {
    if (!P || !P.id || removed) return;
    const sc = $("#tlscroll"), v = { at: player.frameNow(), sel: ["shot", "join", "card", "use"].includes(sel.type) ? { type: sel.type, ids: sel.ids.slice(0, 40) } : null, x: sc ? Math.round(sc.scrollLeft) : 0 };
    const sig = P.id + JSON.stringify(v); if (sig === viewSig) return;
    viewSig = sig; keepView(P.id, v, now);
  }
  setInterval(() => noteView(false), 2000);
  const selOk = (v) => !!v && Array.isArray(v.ids) && v.ids.length > 0 && v.ids.every((id) => (v.type === "card" ? !!cardOf(id) : v.type === "key" ? P.shots.some((s) => s.id === id) : v.type === "use" ? P.uses.some((u) => u.id === id) : !!shotOf(id)));
  function restoreView() {   // after a film is opened and drawn
    const v = viewOf(P.id);
    if (selOk(v.sel)) { sel = { type: v.sel.type, ids: v.sel.ids.slice() }; draw(); }
    if (+v.at > 0) player.seek(Math.min(+v.at, Math.max(0, screenAt().end - 1)));
    const x = +v.x || 0, sc = $("#tlscroll"); if (x && sc) { sc.scrollLeft = x; requestAnimationFrame(() => { sc.scrollLeft = x; }); }
    viewSig = "";
  }
  async function listProjects() {
    const r = await fetch(`/api/userdata?dir=${PDIR}`, { cache: "no-store" });
    if (!r.ok) return [];
    const ids = (await r.json()).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    const mv = (p) => !!p.mv || (p.uses || []).some((u) => u.use === "copy" && (u.music != null ? u.music : (u.who || []).length || ((p.song || {}).lines || []).length) && (p.cards || []).some((c) => c.id === u.card && c.kind === "sound" && c.file));
    const all = await Promise.all(ids.map((id) => getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`).then((p) => ({ id, name: p.name || "Untitled film", edited: p.edited || 0, shots: (p.shots || []).length, mv: mv(p) }), () => null)));
    return all.filter(Boolean).sort((a, b) => b.edited - a.edited);
  }
  async function openProject(id) {   // -> opened or not; null: they stay with the film that is open
    noteView(true);
    const how = await leave(), was = P, gone = drops; if (how === "stay") return null;
    if (agent) await agent.claim(id);   // a hidden page an agent has it open in saves it and closes first
    let p;
    try { p = await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`); } catch (e) { return false; }
    const held = p.job; delete p.job;
    P = Object.assign(blank(), p); undo = []; redo = []; sel = { type: null, ids: [] }; job = null; roll = null; makeQ = []; tidy();
    savedRev = rev; drops = [];
    if (how === "drop") letGo(was, gone);
    if (isMV() && lyricLines().length) lay.binTab = "lyr"; else if (lay.binTab === "lyr") lay.binTab = "film";   // a music video opens on its lyrics
    localStorage.setItem("h3sb.project", P.id);
    say(""); draw(); restoreView(); replan();
    if (held) { await replanNow(); if (P && P.id === id) takeJob(held); }
    return true;
  }
  // a new film, from what Settings says (start): "last" the last film's settings, "defaults" the Royale box's own,
  // "tpl:<name>" saved settings (the last film's if they are gone); its language and how its bridges join from Settings too
  async function newProject(start = pref["sb.start"]) {   // -> started, or false: they stay with the film that is open
    noteView(true);
    const how = await leave(), was = P, gone = drops; if (how === "stay") return false;
    const def = await defaults(), tn = String(start || "").startsWith("tpl:") ? start.slice(4) : null;
    const S = tn ? (await templates())[tn] || null : null;
    const from = S ? S.settings : start === "defaults" ? {} : await lastSettings();
    P = blank(Object.assign({}, def, JSON.parse(JSON.stringify(from || {}))));
    P.settings.keystone = false;   // each film's own, as its bars are
    if (+pref["sb.hold"]) P.flowHold = +pref["sb.hold"];
    P.language = String(pref["sb.language"] || "").trim() || "English";
    undo = []; redo = []; sel = { type: null, ids: [] }; job = null; roll = null; makeQ = []; drops = [];
    localStorage.setItem("h3sb.project", P.id);
    say(""); draw(); replan(); save(); untouched = rev;
    if (how === "drop") letGo(was, gone);
    return true;
  }
  async function lastSettings() {   // the open film's settings, else those of the film changed last
    if (P && P.settings) return P.settings;
    try { const list = await listProjects(); if (list.length) return (await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${list[0].id}.json`)}`)).settings || {}; } catch (e) {}
    return {};
  }
  // what a new film starts from, as Settings and the Films window offer it
  const startOpts = (tpl) => [["last", "the last film's settings"], ["defaults", "the defaults"], ...Object.keys(tpl).map((n) => ["tpl:" + n, "template: " + n])];
  // the Films window: a click picks a film, Ctrl+click one more, Shift+click every film from the last one clicked;
  // a double-click, Enter or its Open button opens it; its ✕ or Delete takes it, with the films picked beside it
  async function deleteFilm(id) {   // its file, the takes kept for it and the runs they came from (not one another film uses)
    const runs = filmRuns(P && P.id === id ? P : await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`).catch(() => ({})));
    if (P && P.id === id) { clearTimeout(saveTimer); P = null; }   // or the film would be saved straight back
    const r = await fetch(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`, { method: "DELETE" });
    if (!r.ok && r.status !== 404) throw new Error(r.status);
    await post("/h3royale/sb/drop", { project: id, all: true, runs }).catch(() => {});
  }
  async function projectsDialog(scroll) {
    const [list, tpl] = await Promise.all([listProjects(), templates()]);
    const from = el("select", { onchange: () => H3P.keep("sb.start", from.value) }, ...startOpts(tpl).map(([v, t]) => el("option", { value: v, text: t })));
    from.value = pref["sb.start"]; if (!from.value) from.value = "last";
    const rows = el("div", { class: "plist", tabIndex: -1 }), on = new Set(), rowOf = new Map();
    let anchor = null;
    const open = async (id) => { if (await openProject(id) !== null) closeDialog(); };
    const taken = (id) => (on.has(id) ? list.filter((p) => on.has(p.id)) : list.filter((p) => p.id === id));   // what a film's ✕ deletes
    const paint = () => { rows.classList.toggle("many", on.size > 1); for (const [id, r] of rowOf) { const n = taken(id).length; r.classList.toggle("sel", on.has(id)); $(".ib", r).title = n > 1 ? `Delete the ${n} films selected, their takes and their runs` : "Delete this film, its takes and its runs"; } };
    const pick = (id, e) => {
      const ids = list.map((p) => p.id), add = e.ctrlKey || e.metaKey;
      if (e.shiftKey && anchor) {
        const a = ids.indexOf(anchor), b = ids.indexOf(id);
        if (!add) on.clear(); for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) on.add(x);
      } else { anchor = id; if (add) { if (!on.delete(id)) on.add(id); } else { on.clear(); on.add(id); } }
      paint(); rows.focus({ preventScroll: true });
    };
    const remove = async (gone) => {
      if (!gone.length) return;
      const names = gone.slice(0, 12).map((p) => p.name).join("\n") + (gone.length > 12 ? `\nand ${gone.length - 12} more` : "");
      if (!await ask(gone.length === 1 ? `Delete “${gone[0].name}”, its takes and its runs?` : `Delete these ${gone.length} films, their takes and their runs?\n\n${names}`, { yes: "Delete" })) { rows.focus({ preventScroll: true }); return; }
      const cur = P.id, mine = gone.some((p) => p.id === cur), bad = [];
      for (const p of [...gone].sort((a, b) => (a.id === cur) - (b.id === cur))) {   // the open film last
        try { await deleteFilm(p.id); } catch (e) { bad.push(`“${p.name}” (${e.message})`); }
      }
      if (mine) { const rest = (await listProjects().catch(() => [])).filter((x) => x.id !== cur); if (!(rest.length && await openProject(rest[0].id))) await newProject(); }
      if (bad.length) say("Couldn't delete " + bad.join(", "), true);
      projectsDialog(rows.scrollTop);
    };
    rows.onkeydown = (e) => {
      if (e.key === "Delete") { e.preventDefault(); remove(list.filter((p) => on.has(p.id))); }
      else if (e.key === "Enter" && e.target === rows && on.size === 1) { e.preventDefault(); open([...on][0]); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); for (const p of list) on.add(p.id); paint(); }
    };
    for (const p of list) {
      const r = el("div", { class: "it", onclick: (e) => { if (!e.target.closest("button")) pick(p.id, e); }, ondblclick: (e) => { if (!e.target.closest("button") && !e.ctrlKey && !e.metaKey && !e.shiftKey) open(p.id); } },
        el("div", { class: "grow" }, p.mv ? el("span", { class: "mvmark", text: "♪", title: "A music video" }) : null, el("b", { text: p.name }), el("span", { class: "dim sm", text: `  ${p.mv ? "music video · " : ""}${p.shots} shot${p.shots === 1 ? "" : "s"} · ${new Date(p.edited).toLocaleString()}` + (p.id === P.id ? " · open" : "") })),
        el("button", { class: "op", text: "Open", onclick: () => open(p.id) }), ibtn("✕", "", () => remove(taken(p.id))));
      rowOf.set(p.id, r); rows.append(r);
    }
    paint();
    dialog(dlgHead("Films"), rows,
      dlgFoot([...(basic() ? [] : [el("span", { class: "dim sm", text: "starting from" }), from])],
        el("button", { text: "New music video", title: "A film with a song: pick the song and be taken through the rest", onclick: async () => { if (!await newProject()) return; P.mv = true; P.name = "Untitled music video"; theSong(); save(); closeDialog(); draw(); songWizard(0); } }),
        el("button", { class: "go", text: "New film", onclick: async () => { if (await newProject()) closeDialog(); } })));
    rows.scrollTop = scroll || 0; rows.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- this film's settings: drawn from the Royale box's own list
  async function panelInfo() {
    if (!panel) panel = (await getJSON("/api/object_info/H3RollingRoyale")).H3RollingRoyale.input.required.settings[1].panel;
    return panel;
  }
  async function defaults() { const p = await panelInfo(), d = {}; for (const f of p.fields) d[f.key] = JSON.parse(JSON.stringify(f.default)); return d; }
  const REDRAW = new Set(["eta", "s_noise", "sampler_name", "loras"]);   // what greys out something else on the settings page
  // the film's settings as a run is handed them
  const runSettings = (name, arms) => Object.assign({}, P.settings, NODES, { name: name || P.name || "Storyboard", seed: 1, seeds_per_arm: 1, arms: arms || "", mode: "run", shots: 1, same_seed: false });
  // what a run refuses about the film as it stands, through the Royale box's own run up to where it would start
  // rendering (nothing is queued): its words, or null. No shots: no verdict
  let filmBad = null, checkSeq = 0, setNote = "";
  async function checkFilm() {
    if (!P.shots.length) return null;
    const C = compile();
    try { const r = await post("/h3royale/sb/check", { settings: runSettings(), prompt: C.prompt, storyboard: C.storyboard, media: C.media, refmods: C.mods }); return r.error ? r.error.replace(/^(arm 0 \(baseline\)|the node's own settings): /, "") : null; }
    catch (e) { return null; }
  }
  // which bucket of the settings inventory each row is in (1 everyone, 2 advanced, 3 expert, 4 the box's own route to
  // something the page does its own way); marked on the row for the toolsets to come, nothing more yet
  const TIER = { model: 1, aspect_ratio: 1, megapixels: 1, resolution: 1, steps: 1, loras: 1, upscale_megapixels: 1, upscale_steps: 1, model_kind: 2, sound: 1, volume: 1 };
  // Render settings, open at the top of the film's settings, in the order they are reached for (the owner, 12-26); the two of Upscale are one row
  const GO = ["aspect_ratio", "resolution", "megapixels", "model", "steps", "upscale_megapixels", "loras"], INGO = new Set([...GO, "upscale_steps"]);
  // the sections under it, most used first: the Royale box's group each one shows, its title, its hover text
  const FSECS = [["sampling", "Sampling"], ["upscale", "Upscale", "How a take is upscaled."], ["audio", "Sound"], ["long", "Shots and bridges"], ["every", "Model files"],
                 ["refs", "Reference pictures"], ["pins", "Pictures on frames"], ["review", "For review"]];
  const FIRST = ["scheduler", "audio_shift", "sampler_name", "shift"];   // of Sampling: what changes with the model, first
  // a setting's name on the film's panel: the box's own, in sentence case
  const SETLAB = { aspect_ratio: "Shape", megapixels: "Megapixels", resolution: "Width × height", sampler_name: "Sampler", audio_shift: "Audio shift", s_noise: "S noise",
                   upscale_megapixels: "Megapixels", upscale_steps: "Steps", upscale_denoise: "Denoise", upscale_model: "Model", upscaler: "Upscaler", refmod_pictures: "RefMod pictures", volume: "Loudness normalization",
                   frame_labels: "Frame labels", pin_hold: "Hold (picture)", pin_hold_sound: "Hold (sound)" };
  const setLab = (f) => SETLAB[f.key] || ((t) => t.charAt(0).toUpperCase() + t.slice(1))(String(f.lab || f.key).replace(/_/g, " "));
  // a section of the film's panel: the kit's, kept per browser under its key, with the film panel's own look
  const fsec = (key, title, kids, o = {}) => { const d = sec(key, title, kids, o); d.classList.add("fs"); return d; };
  // what the picture comes to, in pixels: the engine's own sum (rolling_royale.size_for), each side to the nearest 32
  function sizeAt(mp) {
    const S = P.settings || {}, m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)/.exec(S.aspect_ratio || ""); let r = m && [+m[1], +m[2]];
    if (/Custom/.test(S.aspect_ratio || "") && Array.isArray(S.resolution)) r = S.resolution;
    if (!r || !(+mp > 0) || !(r[0] > 0) || !(r[1] > 0)) return "";
    const k = Math.sqrt(+mp * 1024 * 1024 / (r[0] * r[1])), even = (x) => { const n = x * k / 32, f = Math.floor(n); return Math.max(32, (n - f === 0.5 ? f + (f % 2) : Math.round(n)) * 32); };
    return `${even(r[0])} × ${even(r[1])}`;
  }
  const redrawSettings = () => { if (!sel.type) drawInspector(); };
  async function drawSettings(body, adv) {   // adv: basic's Advanced fold, for the advanced and expert rows
    const pn = await panelInfo(), S = P.settings, tpl = await templates();
    if (!body.isConnected) return;
    // a change a run would refuse is taken back, with the run's own words; one made while the film is already
    // refused stands (it may be the way out)
    const set = async (k, v, redraw) => {
      if (S !== P.settings) return;   // from a settings page drawn before an undo (its input fires as it goes)
      const was = filmBad, seq = ++checkSeq; snap(); S[k] = v; changed(); setNote = "";
      const now = await checkFilm(); if (seq !== checkSeq) return;
      if (now && !was) { undoOne(true); setNote = "Not done: " + now; redrawSettings(); return; }
      filmBad = now; if (redraw || !!now !== !!was || REDRAW.has(k)) redrawSettings();
    };
    if (setNote || filmBad) body.append(el("div", { class: "note warn", text: setNote || "A render refuses these settings: " + filmBad }));
    const go = part("Render settings", []); go.classList.add("fs", "gobox"); body.append(go);
    {   // templates of all of these settings: load, save, delete. The list shows the ones the film was given last (P.tpl), else the ones it matches
      const def = await defaults(), full = (x) => { const o = Object.assign({}, def, x); return JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])); };
      if (!body.isConnected) return;
      const names = Object.keys(tpl), mine = full(S), on = names.includes(P.tpl) ? P.tpl : names.find((n) => full(tpl[n].settings) === mine) || "";
      const ts = el("select", {}, on ? null : el("option", { value: "", text: names.length ? "Load saved render settings…" : "None saved yet" }), ...names.map((n) => el("option", { value: n, text: n }))); ts.value = on;
      const load = el("button", { text: "Load", onclick: () => tplLoad(ts.value) }), del = ibtn("✕", "Delete this template", () => tplDel(ts.value));
      (ts.onchange = () => { load.disabled = del.disabled = !ts.value; })();
      go.append(prow("Template", ts, { cls: "tpl", tip: "Every setting from here down, saved under a name: size, model, steps, upscale, LoRAs, sampling, sound and the rest. Not the shots, the cards or the keystone." }),
        el("div", { class: "fs-acts tplsave" }, load, el("button", { text: "Save these as a template…", onclick: () => tplSave(ts.value) }), del));
    }
    const dials = (pn.dials || {})[S.sampler_name ?? (pn.fields.find((x) => x.key === "sampler_name") || {}).default] || {};
    const num = (v, f, on) => { const i = el("input", { type: "number", min: f.min, max: f.max, step: f.step || (f.t === "int" ? 1 : "any") }); i.value = v == null ? "" : v; i.onchange = () => on(i.value === "" ? "" : +i.value); return i; };
    const sel_ = (v, opts, on) => { const s = el("select", {}, ...[...new Set([...(opts || []), v])].filter((o) => o != null).map((o) => el("option", { value: o, text: o }))); s.value = v; s.onchange = () => on(s.value); return s; };
    const jsonBox = (f, rows) => { const t = el("textarea", { rows: rows || 3, style: "min-height:0" }); t.value = typeof S[f.key] === "string" ? S[f.key] : JSON.stringify(S[f.key] ?? f.default, null, 1);
      t.onchange = () => { if (f.t === "arms") return set(f.key, t.value); try { set(f.key, JSON.parse(t.value || "null") ?? f.default); t.classList.remove("bad"); } catch (e) { t.classList.add("bad"); say("That isn't valid: " + e.message, true); } }; return t; };
    const shown = (f) => Object.entries(f.when || {}).every(([k, v]) => S[k] === v) && !Object.entries(f.unless || {}).some(([k, v]) => S[k] === v);
    const word = (t) => el("span", { class: "fs-w", text: t });
    // one setting's row, in the kit's form
    const rowOf = (f) => {
      const v = S[f.key] === undefined ? f.default : S[f.key], o = { tip: f.tip || null, tier: TIER[f.key] || 3 }, lab = setLab(f);
      if (f.key === "aspect_ratio") f = Object.assign({}, f, { opts: (f.opts || []).filter((x) => x === v || x !== "Same as the video") });   // the box's own videos only, and the page has none
      if (f.key === "megapixels") {
        const i = num(v, f, (x) => set(f.key, x === "" ? f.default : x)), px = word(sizeAt(v)); i.oninput = () => { px.textContent = sizeAt(i.value); };
        return prow(lab, [i, px], o); }
      if (f.key === "upscale_megapixels") {
        const st = pn.fields.find((x) => x.key === "upscale_steps"), i = num(v, f, (x) => set(f.key, x === "" ? f.default : x)), at = () => { i.title = sizeAt(i.value); }; at(); i.oninput = at;
        return prow("Upscale", [i, word("MP"), ...(st ? [num(S.upscale_steps === undefined ? st.default : S.upscale_steps, st, (x) => set("upscale_steps", x === "" ? st.default : x)), word("steps")] : [])],
          Object.assign(o, { cls: "two", tip: "What Upscale, in the top bar, makes of a take: how big, and in how many steps." })); }
      if (f.key === "sound") return tk("Save without sound", !v, (c) => set(f.key, !c), Object.assign(o, { tip: "The saved video has no sound in it. Nothing is rendered again." }));
      if (f.key === "volume") {
        const x = el("select", {}, ...[["off", "Off"], ["match", "Whole film"], ["level", "Moment by moment"]].map(([k, t]) => el("option", { value: k, text: t }))); x.value = v || "off"; x.onchange = () => set(f.key, x.value);
        return prow(lab, x, Object.assign(o, { tip: "Brings the saved video to -14 LUFS, a common loudness for online video. Nothing is rendered again.\nWhole film: one change for all of it, so quiet parts stay quieter than loud ones.\nMoment by moment: quiet parts come up and loud parts come down." })); }
      if (f.t === "combo") { const x = sel_(v, f.opts, (y) => set(f.key, y, true));
        if (f.key === "sampler_name") for (const op of x.options) { const d = (pn.dials || {})[op.value] || {}, miss = ["eta", "s_noise"].filter((k) => said(S[k]) && !(k in d));
          if (miss.length && op.value !== v) { op.disabled = true; op.text += ` (no ${miss.map((k) => k.replace("_", " ")).join(" or ")})`; } }
        return prow(lab, x, o); }
      if (f.t === "bool") return tk(lab, !!v, (c) => set(f.key, c, true), o);
      if (f.t === "num" || f.t === "int" || f.t === "optnum") { const i = num(v, f, (x) => set(f.key, x === "" && f.t !== "optnum" ? f.default : x)); if (f.ph) i.placeholder = f.ph;
        if ((f.key === "eta" || f.key === "s_noise") && !(f.key in dials) && !said(v)) { i.disabled = true; i.title = `The sampler ${S.sampler_name} has no ${f.key.replace("_", " ")}`; }
        return prow(lab, i, o); }
      if (f.t === "size") return prow(lab, [num((v || [])[0], f, (x) => set(f.key, [x || f.default[0], (S[f.key] || f.default)[1]])), word("×"), num((v || [])[1], f, (x) => set(f.key, [(S[f.key] || f.default)[0], x || f.default[1]]))], o);
      if (f.t === "text" || f.t === "source" || f.t === "lock") { const i = el("input", { type: "text", placeholder: f.ph || "" }); i.value = v || ""; i.onchange = () => set(f.key, i.value); return prow(lab, i, o); }
      if (f.t === "area") { const t = el("textarea", { rows: f.rows || 3, style: "min-height:0", placeholder: f.ph || "" }); t.value = v || ""; t.onchange = () => set(f.key, t.value); return fld(lab, t, o); }
      if (f.t === "video") { const ov = Object.assign({ file: "", start: 0, end: 0 }, v);
        return prow(lab, [sel_(ov.file, ["", ...(f.opts || [])], (x) => set(f.key, Object.assign(ov, { file: x }))), word("from"), num(ov.start, { step: 0.1, min: 0 }, (x) => set(f.key, Object.assign(ov, { start: +x || 0 }))),
          word("to"), num(ov.end, { step: 0.1, min: 0 }, (x) => set(f.key, Object.assign(ov, { end: +x || 0 }))), word("s")], Object.assign(o, { cls: "fs-vid" })); }
      if (f.t === "loras") {
        const list = Array.isArray(v) ? v : [], box = el("div", { class: "fs-loras", "data-tier": o.tier, "data-sec": "film:loras" }, el("span", { class: "pl", text: "LoRAs", title: o.tip }));
        const now = () => JSON.parse(JSON.stringify(Array.isArray(S[f.key]) ? S[f.key] : []));   // a second change in a row must not undo the first
        list.forEach((l, k) => {
          const up = (key, x) => { const next = now(); if (next[k]) { next[k][key] = x; set(f.key, next); } };
          const on = el("input", { type: "checkbox", title: "on" }); on.checked = !!l.on; on.onchange = () => up("on", on.checked);
          const sided = ["picture", "sound", "words"].some((k) => said(l[k]) && +l[k] !== 1), blocked = !!(l.blocks || "").trim() && l.blocks.trim() !== "all";
          const blocks = el("input", { type: "text", placeholder: "all", disabled: sided, title: sided ? "Blocks or picture / sound / words, not both" : "" }); blocks.value = l.blocks || ""; blocks.onchange = () => up("blocks", blocks.value);
          const side = (k) => { const i = num(l[k], { step: 0.05 }, (x) => up(k, +x)); if (blocked) { i.disabled = true; i.title = "Blocks or picture / sound / words, not both"; } return el("label", { class: "fs-side" }, word(k), i); };
          box.append(el("div", { class: "lorarow fs-lora" },
            el("div", { class: "fs-acts" }, on, sel_(l.file, pn.loras, (x) => up("file", x)), ibtn("✕", "Remove", () => set(f.key, now().filter((_, n) => n !== k), true))),
            prow("Strength", num(l.strength, { step: 0.05 }, (x) => up("strength", +x))),
            prow("Reaches", el("div", { class: "fs-sides" }, ...SIDES.map(side))),
            prow("Blocks", blocks)));
        });
        box.append(el("button", { class: "fs-add", text: "+ LoRA", onclick: () => set(f.key, [...now(), JSON.parse(JSON.stringify(pn.lora_row))], true) }));
        return box;
      }
      return fld(lab, jsonBox(f), o);
    };
    const bridgesJoin = () => {   // the film's own: what a new flow holds, and a way to give it to the ones there are
      const h = P.flowHold || 0, x = el("select", {}, ...HOLDS.map(([v, t]) => el("option", { value: v, text: t }))); x.value = h;
      x.onchange = () => { snap(); P.flowHold = +x.value; changed(); redrawSettings(); };
      const n = flows().length, off = flows().filter((s) => !holdIs(s.join, h)).length;
      return prow("Bridges join", [x, el("button", { text: n && !off ? `All ${n} bridges have it` : `Set all ${n} bridges to it`, disabled: !off, onclick: () => { holdAll(flows().map((s) => s.join), holdPatch(h)); redrawSettings(); } })],
        { tier: 3, tip: "How a new bridge joins its shots. Every new bridge starts with this; each bridge can still have its own.", cls: "fs-wrap" });
    };
    // every row shown, by the section it goes in; a group of the box's this page doesn't place goes after "For review" under its own title
    const rows = pn.fields.filter((f) => !HIDE.has(f.key) && shown(f));
    const secs = [...FSECS, ...pn.groups.filter(([g]) => !FSECS.some(([x]) => x === g)).map(([g, t]) => [g, t])], first = (f) => { const k = FIRST.indexOf(f.key); return k < 0 ? 99 : k; };
    go.append(...GO.map((k) => rows.find((f) => f.key === k)).filter(Boolean).map(rowOf));
    for (const [g, t, tip] of secs) {   // basic: in the Advanced fold, but Sound
      const fs = rows.filter((f) => f.group === g && !INGO.has(f.key)).sort((a, b) => first(a) - first(b)), join = g === "long" && !basic();
      if (!fs.length && !join) continue;
      const kids = fs.map(rowOf); if (join) kids.push(bridgesJoin());
      const out = adv && g === "audio";   // in sight in basic too, right after the LoRAs
      (out ? body : adv || body).append(fsec(`film:${g}`, t, kids, { tier: out ? 1 : adv ? 2 : fs.length ? Math.min(...fs.map((f) => TIER[f.key] || 3)) : 3, tip: tip || null }));
    }
  }
  async function writeTemplates(all) {
    tplCache = null;
    await getJSON(`/api/userdata/${TPL_FILE}?overwrite=true`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templates: all }, null, 1) });
  }
  async function tplLoad(name) {
    const t = (await templates())[name]; if (!t) return;
    const key = P.settings.keystone; snap(); P.settings = Object.assign(await defaults(), t.settings, { keystone: key }); P.tpl = name;   // the keystone is this film's own, as its bars are
    changed(); filmBad = await checkFilm(); draw(); say(`Loaded “${name}”.`);
  }
  async function tplSave(cur) {
    const name = ((await ask("Save these render settings as a template called:", { value: cur || P.name, yes: "Save" })) || "").trim(); if (!name) return;
    const all = await templates();
    if (all[name] && !await ask(`Replace the template “${name}”?`, { yes: "Replace" })) return;
    all[name] = { settings: Object.assign({}, P.settings), prompt: P.scene || "", storyboard: compile().storyboard };
    try { await writeTemplates(all); P.tpl = name; saveAside(); redrawSettings(); say(`Saved as “${name}”.`); } catch (e) { say("Couldn't save: " + e.message, true); }
  }
  async function tplDel(name) {
    const all = await templates(); if (!all[name] || !await ask(`Delete the template “${name}”?`, { yes: "Delete" })) return;
    delete all[name];
    try { await writeTemplates(all); redrawSettings(); } catch (e) { say("Couldn't delete: " + e.message, true); }
  }

  // ---------------------------------------------------------------- Settings: the person's own, kept in Comfy so they follow
  // them to any browser, each used as it changes; then this Comfy's (what is kept where), shared with the results page's
  // a film's takes that aren't picked: their files, and the takes left (each clip's picked one; with none picked, its newest)
  function unpicked(p) {
    const files = [], takes = {};
    for (const [ref, list] of Object.entries(p.takes || {})) {
      const all = Array.isArray(list) ? list : [], pk = all.filter((t) => t.id === (p.picks || {})[ref]), stay = pk.length ? pk : all.slice(-1);
      for (const t of all) if (!stay.includes(t)) files.push(t.file, ...(t.fin ? [t.fin.file] : []));
      takes[ref] = stay;
    }
    const used = new Set(Object.values(takes).flat().flatMap((t) => [t.file, t.fin && t.fin.file]));   // a copied shot shares its takes' files
    return { files: files.filter((f) => f && !used.has(f)), takes };
  }
  async function clearUnpicked(every) {
    const ids = every ? (await listProjects()).map((x) => x.id) : [P.id];
    let n = 0;
    for (const id of ids) {
      try {
        if (id === P.id) { const u = unpicked(P); if (!u.files.length) continue; P.takes = u.takes; if (!auto()) { dropFiles(u.files); save(); continue; } n += u.files.length; await post("/h3royale/sb/drop", { project: id, files: u.files }); await saveNow(); continue; }
        const f = `/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`, p = await getJSON(f), u = unpicked(p);
        if (!u.files.length) continue;
        p.takes = u.takes;
        await getJSON(f + "?overwrite=true", { method: "POST", body: JSON.stringify(p) });
        await post("/h3royale/sb/drop", { project: id, files: u.files }); n += u.files.length;
      } catch (e) { say("Couldn't clear a film's takes: " + e.message, true); }
    }
    draw();
    return n;
  }
  function resetLayout() {   // panel sizes, folds, lanes and sections as they started; the rest of what this browser keeps stays
    for (const k of ["binW", "inspW", "tlH", "bin", "insp", "tl", "lanes", "sec", "fsec", "kfold", "adv", "hideShy"]) { if (k in LAY0) lay[k] = JSON.parse(JSON.stringify(LAY0[k])); else delete lay[k]; }
    keepLay(); applyLay(); draw();
  }
  async function settingsDialog() {
    let got;
    try { got = await getJSON("/h3royale/settings"); }
    catch (e) { say("Comfy didn't send the settings: " + e.message, true); return; }
    const tpl = await templates(), v = got.settings, d = got.defaults;
    const pick = (key, opts, after) => {
      const x = el("select", {}, ...opts.map(([o, t]) => el("option", { value: o, text: t }))); x.value = String(pref[key]); if (x.selectedIndex < 0) x.selectedIndex = 0;
      x.onchange = () => { const num = typeof opts[0][0] === "number"; H3P.keep(key, num ? +x.value : x.value); if (after) after(x.value); };
      return x;
    };
    // this Comfy's settings: saved as each one changes; one refused is put back, with why under the window's heading
    const err = el("div", { class: "note warn setwin", style: "display:none" });
    const paths = {};
    const server = (k, input) => {
      const was = () => (input.type === "checkbox" ? (input.checked = !!v[k]) : (input.value = v[k] == null ? "" : v[k]));
      was();
      input.onchange = async () => {
        try {
          const r = await post("/h3royale/settings", { [k]: input.type === "checkbox" ? input.checked : input.value });
          Object.assign(v, r.settings); err.style.display = "none"; was();
          const g = await getJSON("/h3royale/settings"); for (const [p, e] of Object.entries(paths)) e.textContent = "Now " + (g[p] || "");
        } catch (e) { err.textContent = e.message; err.style.display = ""; was(); }
      };
      return input;
    };
    const text = (k, ph) => server(k, el("input", { type: "text", placeholder: ph }));
    const num = (k, unit) => [server(k, el("input", { type: "number", min: 0, step: "any", style: "width:80px" })), el("span", { class: "fs-w", text: unit })];
    const now = (p) => (paths[p] = el("div", { class: "dim sm", style: "overflow-wrap:anywhere", text: "Now " + (got[p] || "") }));
    const lens = GRID.filter((f) => f / FPS <= 15.1).map((f) => [f, `${(f / FPS).toFixed(1)} s · ${f} frames`]);
    const vol = slider("Volume", { min: 0, max: 100, step: 1, value: Math.round(100 * +pref.volume), rest: 80, fmt: (x) => x + "%",
      live: (x) => { pref.volume = x / 100; player.level(); }, set: (x) => { H3P.keep("volume", x / 100); player.level(); } });
    const clear = (every) => async () => {
      if (!await ask(every ? "Delete every take that isn't picked, in every film? Each clip keeps its picked take." : "Delete the takes of this film that aren't picked? Each clip keeps its picked take.", { yes: "Delete" })) return;
      const n = await clearUnpicked(every); say([n ? `Deleted ${n} file${n === 1 ? "" : "s"}.` : "", drops.length ? "This film's are deleted when you save it." : ""].filter(Boolean).join(" ") || "Nothing to delete.");
    };
    const disk = el("div", {}, el("div", { class: "dim sm", text: "Counting…" }));
    H3Disk.fill({ empty: () => { disk.textContent = ""; }, row: (label, kids, path) => disk.append(prow(label, [el("div", { class: "fs-acts", style: "margin-top:0" }, ...kids), path ? el("div", { class: "dim sm", style: "overflow-wrap:anywhere", text: path }) : null], { cls: "fs-vid" })),
      ask: (t, yes) => ask(t, { yes }), type: (t) => ask(t, { value: "", yes: "Remove everything" }), say, film: () => JSON.stringify(P), takes: { here: clear(false), every: clear(true) } });
    dialog(dlgHead("Settings"), err,
      part("Saving", el("div", { class: "pr" }, el("span", { class: "pl" }), el("div", { class: "pc" }, tk("Autosave", auto(), (c) => { H3P.keep("sb.autosave", c); if (savedRev !== rev) saveNow(); paintSaved(); })))),
      part("New films", [
        prow("Start from", pick("sb.start", startOpts(tpl)), { tip: "The settings a new film starts with. The Films window offers the same choice." }),
        prow("Language", (() => { const i = el("input", { type: "text", placeholder: "Type the language spoken lines are in" }); i.value = pref["sb.language"] || ""; i.onchange = () => H3P.keep("sb.language", i.value.trim() || "English"); return i; })(), { tip: "A film's own Language starts as this." }),
        prow("First shot", pick("sb.first", lens), { tip: "The length of a film's first shot. A shot added after it starts as long as the shot before." }),
        prow("New shots join with", pick("sb.join", [["flow", "a bridge"], ["cut", "a cut"]])),
        basic() ? null : prow("Bridges join", pick("sb.hold", HOLDS), { tip: "How a new film's bridges join their shots. Each film can still change it." })]),
      part("Card names in a shot's words", [
        el("div", { class: "pr" }, el("span", { class: "pl" }), el("div", { class: "pc" }, tk("Deleting a name takes its card off the shot", pref["sb.nameoff"] !== false, (c) => H3P.keep("sb.nameoff", c)))),
        prow("Typing a name adds", pick("sb.look", [["last", "the variant it last had"], ["base", "the card itself"]]), { tip: "For a card with variants." })]),
      part("Rendering", [
        prow("Roll makes", pick("sb.roll", [2, 3, 4, 5, 6, 8, 10].map((n) => [n, `${n} takes`]), () => { if (sel.type) drawInspector(); })),
        prow("When a render finishes", pick("ping", H3P.PINGS, (x) => { if (x === "sound" || x === "both") H3P.beep(false); if (x === "notify" && Notification.permission === "default") Notification.requestPermission(); }),
          { tip: "On this page and the results page. Mark the tab puts ✓ before the tab's name until you come back to it." })]),
      part("Playback and timeline", [vol,
        el("div", { class: "pr" }, el("span", { class: "pl" }), el("div", { class: "pc" }, tk("Start muted", !!pref.start_muted, (c) => H3P.keep("start_muted", c), { tip: "This page and the results page open muted." }))),
        el("div", { class: "pr" }, el("span", { class: "pl" }), el("div", { class: "pc" }, tk("Animations", motion(), (c) => { H3P.keep("sb.motion", c); applyMotion(); }, { tip: "Cards flying between a shot's words and the timeline, panels and lists easing in and out" }))),
        prow("Show time as", pick("sb.time", [["s", "seconds (5.2 s)"], ["f", "frames (124f)"], ["tc", "timecode (00:05:04)"]], () => draw())),
        prow("Layout", el("button", { text: "Reset layout", title: "Panel sizes, folded panels and sections, and lane heights as they started", onclick: resetLayout }))]),
      part("Print Film", [
        prow("Save to folder", [text("export_dir", "Paste a full folder path, or leave it empty for Comfy's output folder"), now("export_path")], { cls: "fs-wrap" }),
        prow("File name", text("export_name", "{film}"), { tip: "{film}, {date} and {time} are filled in. Each clip's file adds its number and name." })]),
      part("This Comfy: what is kept where", [
        el("div", { class: "pr" }, el("span", { class: "pl" }), el("div", { class: "pc" }, (() => { const i = server("keep_words", el("input", { type: "checkbox" })); return el("label", { class: "tk", title: "Off: no prompt, storyboard or arm words are saved in runs, and runs already saved show without their words. Films keep their own words." }, i, el("span", { text: "Keep words in runs" })); })())),
        prow("Runs folder", [text("runs_dir", "Paste a full folder path, or leave it empty for Comfy's output folder"), now("runs_path")], { cls: "fs-wrap" }),
        prow("Cache folder", [text("cache_dir", "Paste a full folder path, or leave it empty for Comfy's user folder"), now("cache_path")], { cls: "fs-wrap", tip: "A new folder starts empty: what is cached now stays where it is until the cache is cleared, and those pieces render again." }),
        prow("Rendered pieces", num("cache_gb", "GB"), { tip: `The oldest go first. The pieces behind films' takes are on top of this. 0 = off: every piece renders fresh. Starts at ${d.cache_gb}.` }),
        prow("Masks", num("mask_cache_gb", "GB"), { tip: `The oldest go first. 0 = off. Starts at ${d.mask_cache_gb}.` }),
        prow("Keep places", num("places_keep_days", "days"), { tip: `Unused ones go after that. 0 = only in their run folder. Starts at ${d.places_keep_days}.` })]),
      part("On your disk", disk),
      dlgFoot(null, el("button", { class: "go", text: "Done", onclick: closeDialog })));
  }

  // ---------------------------------------------------------------- wiring
  // the toolset: asked the first time the page is opened in this browser, switched in the top bar
  function applyTools() {
    for (const b of document.querySelectorAll("#tools button")) b.classList.toggle("on", b.dataset.tools === (lay.tools || "full"));
  }
  function setTools(v) { lay.tools = v; keepLay(); H3P.keep("sb.tools", v); applyTools(); const m = $("#newmenu"); if (m) m.remove(); if (P) draw(); }
  function askTools() {
    const pick = (v) => { closeDialog(); setTools(v); };
    const opt = (v, name, what) => el("button", { onclick: () => pick(v) }, el("b", { text: name }), el("span", { class: "dim", text: what }));
    const t = tutorial && tutorial.list[0];   // the first one, then all of them, then straight in
    dialog(...(t ? [el("div", { class: "dhead" }, el("h2", { text: "New here?" })),
      el("button", { class: "newhere", onclick: () => { closeDialog(); tutorial.start(t.id); } }, el("b", { text: t.offer }), el("span", { class: "dim", text: t.what })),
      el("button", { class: "newhere all", text: "See all the tutorials", onclick: () => { closeDialog(); tutorial.browse(true); } }),
      el("button", { class: "newhere all", text: "See what each card does", onclick: () => { closeDialog(); guide.open(); } })] : []),
      el("div", { class: "dhead" }, el("h2", { text: t ? "Or go straight in" : "Pick a toolset" })),
      el("div", { class: "toolpick" }, opt("basic", "Basic", "What every film needs"), opt("full", "Full", "Every control")));
  }
  for (const b of document.querySelectorAll("#tools button")) b.onclick = () => setTools(b.dataset.tools);
  applyTools();
  $("#bProjects").onclick = () => projectsDialog();
  $("#bSave").onclick = saveNow;
  $("#bAll").onclick = () => render(null);
  $("#aResults").onclick = () => window.open("/h3royale", "_blank");
  $("#bFinish").onclick = finishAll;
  $("#bExport").onclick = exportDialog;
  $("#bSet").onclick = settingsDialog;
  $("#bTuts").onclick = () => tutorial.browse(true);
  $("#bStop").onclick = stopJob;
  $("#bQueue").onclick = queueDialog;
  watchQueue();
  $("#pname").onfocus = () => snap();
  $("#pname").oninput = (e) => { P.name = e.target.value; save(); };
  // a press anywhere on the timeline that isn't a block, a bar, a button, the ruler or the rows' heads: nothing selected
  // (the panel shows the film) and the marker there, following the pointer while it is held. Not on its scrollbars
  $("#tlscroll").addEventListener("pointerdown", (e) => {
    const sc = $("#tlscroll");
    if (e.button || e.target.closest(".blk, .edge, .bar, button, input, select, #tlhead, #ruler")) return;
    if (e.target === sc) { const r = sc.getBoundingClientRect(); if (e.clientX - r.left >= sc.clientWidth || e.clientY - r.top >= sc.clientHeight) return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) { e.preventDefault(); boxSelect(e); return; }
    if (sel.type || rowSel.size) { sel = { type: null, ids: [] }; rowSel = new Set(); draw(); }
    scrubDrag(sc, e);
  });
  // a card, a library card or files dropped anywhere on the timeline below a shot or flow go on that block, as if
  // dropped on it (a selected shot takes the shots selected with it); the block lights up while something is over it
  let laneOver = null;
  const laneLight = (b) => { if (laneOver && laneOver !== b) laneOver.classList.remove("over"); laneOver = b; if (b) b.classList.add("over"); };
  const blockUnder = (e) => {
    const L = lastL; if (!L || !L.items.length || e.target.closest("#tlhead")) return null;
    const x = tlX(e); return x < 0 || x > L.width + 4 ? null : blockAtX(L, x);
  };
  $("#tlscroll").addEventListener("dragover", (e) => {
    if (!e.target.closest("#tlhead")) dropShow(e);
    if (e.defaultPrevented) { laneLight(null); return; }   // over a block: the block's own
    if (!(dragCard || dragLib || [...e.dataTransfer.types].includes("Files"))) return;
    const it = blockUnder(e); if (!it) { laneLight(null); return; }
    e.preventDefault(); laneLight($(`#track .blk[data-ref="${it.ref}"]`));
  });
  $("#tlscroll").addEventListener("dragleave", (e) => { if (!e.relatedTarget || !$("#tlscroll").contains(e.relatedTarget)) { laneLight(null); dropOff(); } });
  document.addEventListener("dragend", () => { laneLight(null); dropOff(); });
  $("#tlscroll").addEventListener("drop", (e) => {
    laneLight(null); dropOff();
    if (e.defaultPrevented || $("#veil").classList.contains("open")) return;
    const it = blockUnder(e); if (!it) return;   // past the film's end: as anywhere else on the page
    e.preventDefault();
    const shots = it.kind !== "shot" ? null : sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids.map((r) => r.slice(2)) : [it.sh.id];
    const put = (id) => { if (shy.has(id)) setShy(id, false); return shots ? addUse(id, shots, at) : addUseAt(id, it.ref, at); }, at = dropAt(e);
    const files = [...(e.dataTransfer.files || [])];
    if (files.length) { filesToCards(files, put); return; }
    const id = e.dataTransfer.getData("text/h3card") || dragCard || libDropped(e); if (id) put(id);
  });
  $("#tlscroll").addEventListener("wheel", (e) => {
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;   // sideways: scroll
    if (!e.ctrlKey && e.target.closest("#tlhead")) return;   // over the names: the rows go up and down under the shots
    e.preventDefault();
    const sc = $("#tlscroll"), x = tlX(e), was = P.zoom, left = sc.scrollLeft;
    P.zoom = Math.max(Math.min(minZoom(), was), Math.min(400, P.zoom * Math.pow(1.0015, -e.deltaY)));
    drawTimeline(); sc.scrollLeft = Math.max(0, left + x * (P.zoom / was) - x); saveAside();
  }, { passive: false });
  // ---- the panels: resized by their edges, folded by their arrows (or Alt+1, 2, 3), kept that way in this browser
  function applyLay() {
    const app = $("#app"), tl = $("#tl");
    app.style.setProperty("--binW", (lay.bin ? 30 : lay.binW) + "px");
    app.style.setProperty("--inspW", (lay.insp ? 30 : lay.inspW) + "px");
    $("#binp").classList.toggle("folded", lay.bin); $("#inspp").classList.toggle("folded", lay.insp);
    tl.classList.toggle("folded", lay.tl); tl.classList.toggle("sized", !lay.tl && lay.tlH != null);
    if (lay.tlH != null) tl.style.setProperty("--tlH", lay.tlH + "px");
    const fb = $("#foldBin"), fi = $("#foldInsp"), ft = $("#foldTl");
    fb.innerHTML = lay.bin ? "&rsaquo;" : "&lsaquo;"; fb.title = (lay.bin ? "Show" : "Hide") + " the cards (Alt+1)";
    fi.innerHTML = lay.insp ? "&lsaquo;" : "&rsaquo;"; fi.title = (lay.insp ? "Show" : "Hide") + " the details (Alt+2)";
    ft.innerHTML = lay.tl ? "&#9652;" : "&#9662;"; ft.title = (lay.tl ? "Show" : "Hide") + " the timeline (Alt+3)";
    $("#binp .phead").title = lay.bin ? "Show the cards (Alt+1)" : ""; $("#inspp .phead").title = lay.insp ? "Show the details (Alt+2)" : "";
  }
  for (const b of document.querySelectorAll("#binp .tabs button")) b.onclick = (e) => { e.stopPropagation(); lay.binTab = b.dataset.tab; keepLay(); if (lay.binTab === "lib") readLib().then(drawBin); else drawBin(); };
  // a file dropped anywhere that isn't a block (or a window that takes files) becomes a card; a library card dropped
  // off a block is loaded into the film. Nothing dropped on the page opens the file in the browser
  document.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files") || dragLib) e.preventDefault(); });
  document.addEventListener("drop", (e) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    if ($("#veil2").classList.contains("open")) return;
    if ($("#veil").classList.contains("open")) { if (makingShown()) dropOnMaking(e); else if (wizAt >= 0 && $("#dlg .wiz")) wizDrop(e); return; }
    const files = [...(e.dataTransfer.files || [])];
    if (files.length) { filesToCards(files); return; }
    if (e.dataTransfer.getData("text/h3lib") || dragLib) libDropped(e);
  });
  $("#toFilm").onclick = (e) => { e.stopPropagation(); if (sel.type) openFilm(); };
  $("#toSel").onclick = (e) => { e.stopPropagation(); backUp(); };
  $("#tlsent").onclick = () => { openFilm("whole"); const t = $("#insp .about textarea"); if (t) t.focus(); };
  function foldPane(k) { lay[k] = !lay[k]; keepLay(); applyLay(); }
  $("#binp .phead").onclick = (e) => { if (lay.bin || e.target.closest(".fold")) foldPane("bin"); };
  $("#inspp .phead").onclick = (e) => { if (lay.insp || e.target.closest(".fold")) foldPane("insp"); };
  $("#foldTl").onclick = () => foldPane("tl");
  $("#bLines").onclick = () => { lay.lines = lay.lines === false; keepLay(); drawTimeline(); };
  $("#bShy").onclick = () => { lay.hideShy = !lay.hideShy; keepLay(); drawTimeline(); };
  function splitter(h, key, dir, lo, hi) {   // dir: 1 grows as the pointer moves right or down, -1 as it moves left or up
    const vert = key === "tlH";
    h.onpointerdown = (e) => {
      if (e.button) return;
      e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add("drag"); document.body.classList.add("resizing"); document.body.classList.toggle("h", vert);
      const p0 = vert ? e.clientY : e.clientX, v0 = vert ? $("#tl").getBoundingClientRect().height : lay[key];
      h.onpointermove = (m) => { lay[key] = Math.round(Math.max(lo(), Math.min(hi(), v0 + dir * ((vert ? m.clientY : m.clientX) - p0)))); applyLay(); };
      h.onpointerup = () => { h.onpointermove = h.onpointerup = null; h.classList.remove("drag"); document.body.classList.remove("resizing", "h"); keepLay(); };
    };
    h.ondblclick = () => { lay[key] = LAY0[key]; keepLay(); applyLay(); };
  }
  splitter($("#spBin"), "binW", 1, () => 160, () => Math.max(160, Math.min(600, innerWidth - lay.inspW - 360)));
  splitter($("#spInsp"), "inspW", -1, () => 240, () => Math.max(240, Math.min(760, innerWidth - lay.binW - 360)));
  splitter($("#spTl"), "tlH", -1, () => 80, () => Math.max(80, innerHeight - 44 - 140));
  applyLay();
  const PANE_KEYS = { Digit1: "bin", Digit2: "insp", Digit3: "tl" };   // with Alt, by the key's place, whatever the layout types
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "s") { e.preventDefault(); if (P && savedRev !== rev) saveNow(); return; }
    if (e.key === "Escape") {   // a question, a window, a box being typed in, the + New list, else what is selected: one at a time
      if (askEnd) { askEnd(); return; }
      if (makingShown()) { if ($("#newmenu")) $("#newmenu").remove(); else dropMaking(); return; }
      if ($("#veil").classList.contains("open")) { closeDialog(); return; }
      if (typing) { document.activeElement.blur(); return; }
      if ($("#newmenu")) { $("#newmenu").remove(); return; }
      if (sel.type || rowSel.size) { sel = { type: null, ids: [] }; rowSel = new Set(); draw(); }
      return;
    }
    if (e.key === " " && !typing && $("#veil.open .trim button")) { e.preventDefault(); $("#veil.open .trim button").click(); return; }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !askEnd && $("#veil.open .picsee")) { e.preventDefault(); $(`#veil.open .picsee .${e.key === "ArrowLeft" ? "prev" : "next"}`).click(); return; }
    if ((typing && !(e.key === " " && document.activeElement.type === "range")) || askEnd || $("#veil").classList.contains("open")) return;   // Space means nothing to a slider: it plays
    const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), shots = sel.type === "shot" && sel.ids.length;
    if (e.key === "Delete") { e.preventDefault(); removeSelected(); }
    else if (mod && (key === "y" || (key === "z" && e.shiftKey))) { e.preventDefault(); redoOne(); }
    else if (mod && key === "z") { e.preventDefault(); undoOne(); }
    else if (mod && key === "c" && shots && !String(getSelection())) { e.preventDefault(); copyShots(); }
    else if (mod && key === "x" && shots) { e.preventDefault(); copyShots(); deleteShots(sel.ids.map((r) => r.slice(2))); }
    else if (mod && key === "v" && theClip()) { e.preventDefault(); pasteShots(); }
    else if (mod && key === "a" && P.shots.length) { e.preventDefault(); rowSel = new Set(); sel = { type: "shot", ids: P.shots.map(sref) }; draw(); }
    else if (e.key === " ") { e.preventDefault(); player.toggle(); }
    else if (e.altKey && !mod && PANE_KEYS[e.code]) { e.preventDefault(); foldPane(PANE_KEYS[e.code]); }
  });
  window.addEventListener("beforeunload", (e) => { if (auto()) saveNow(); else if (unsaved()) { e.preventDefault(); e.returnValue = ""; } noteView(true); });

  // what each card does (cards.js), at #cards
  const guide = H3Cards.guide({ $, el, basic, graded, hush: () => player.pause(), closed: () => greet() });
  // the tutorials (tutorial.js)
  const tutorial = window.H3Tutorial({ $, el, lay, cards: () => guide.open(), viewOf, keepView, newProject, save, draw, applyTools, applyLay, keepLay, onAtRef, quotes, stateOf, keyed, uid, upload, newShot, say, edit, ask, askTools, openProject, listProjects, deleteFilm, saveNow, closeDialog, given: (fn) => { fn(); sel = { type: null, ids: [] }; tidy(); undo = []; redo = []; changed(); untouched = rev; draw(); }, setTools, busy: () => !!job, sung: (ref) => (sungAll().get(ref) || []).length, split: () => songSplit(), hush, hearing: () => !!ear.a && !ear.a.paused, P: () => P, sel: () => sel, select, player, making: () => making && making.c, upSig });

  // The page as an agent works it (agent.js): everything it does goes through what is handed over here. ?agent: a page in a
  // browser nobody sees, which has no film until the agent says which
  const hidden = new URLSearchParams(location.search).has("agent");
  H3Disk.onLeave(() => { removed = true; });
  agent = window.H3Agent({ hidden, FPS, GRID, BRIDGES, LEVELS, JOBS, HIDE, SONG, uid, sref, jref, shotOf, blockOf, cardOf, cardName, isFlow, isFile, isMod, isWords, isLora, isSubject, isBlank, isKeyId, baseOf, oneLine, oneWord, freeName,
    hasJoin, blockList, onAtRef, heldStill, heardOnly, barred, lorasAt, usesOn, putOn, rebar, rebarHere, joinBars, saysOf, freshUse, setHeard, setUse, placed, musicUse, masked, maskOf, follows, barsBefore, barsAfter, namesAt, typedIn, filmNames, filmOn, filmOff,
    rawOn, spd, fits, derive, holdIs, holdPatch, pinWhere, hasOwn, setKey, newShot, newJoin, joinsAs, clipFrames, lenFor, coverVideo, coverFirst, moveShots, deleteShots, clipOfShots, pasteClip, filmLen: () => (P.shots.length ? filmEnd({ at: screenAt(), len: (r) => (blockLen(r) ? onScreen(blockOf(r)) : 0) }) : 0),
    refFile, refSet, mkRef, viewURL, upload, probe, getJSON, post, edit, guarded, undoOne, undos: () => undo.length, replanNow, compile, checkFilm, stateOf, takesOf, finOf, clipOf, pickTake, scopeOf, canFinish, unfinished, finishOne, finishAll, render: (ref, cmp, how) => render(ref, cmp, { ...how, agent: true }), rollTakes, stopJob, printFilm, timeLeft,
    making: () => !!makeNow || makeQ.length > 0, makePics, pickDraw, drawsOf, drawURL, setLab, panelInfo, defaults, templates, tplLoad, lutList, readMods, mods: () => modLib, readLib, loadFromLib, saveToLib, listProjects, newProject, openProject, saveNow,
    songUse, songBar, songCardAny, theSong, lyricLines, takeLyrics, analysis, makeFilm, unsaved: () => !auto() && unsaved(), status: () => ({ text: $("#status").textContent, bad: $("#status").classList.contains("bad") }),
    keepFilm: (p) => getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${p.id}.json`)}?overwrite=true`, { method: "POST", body: JSON.stringify(p) }), letGoOfFilm: () => { clearTimeout(saveTimer); job = null; P = null; },
    get P() { return P; }, get sel() { return sel; }, get plan() { return plan; }, get job() { return job; }, get roll() { return roll; } });
  window.__sbAgent = agent;   // for checking it without a server

  // the first thing anyone sees: what the page adds to their words and how to change it (once, and not to be skipped); then, for someone new, where to begin
  async function greet() {
    if (!P || hidden || guide.up() || $("#veil").classList.contains("open")) return;
    if (tutorial && !pref["sb.how"]) await tutorial.start("how");
    if (!lay.tools && !(tutorial && (tutorial.on() || tutorial.browsing()))) askTools();
  }

  (async () => {
    try { await panelInfo(); } catch (e) { say("This page needs the H3 Royale boxes loaded in Comfy: " + e.message, true); }
    await H3P.ready;   // the person's settings, kept in Comfy
    if (H3P.has("sb.tools")) lay.tools = pref["sb.tools"]; else if (lay.tools && !lay.before) H3P.keep("sb.tools", lay.tools);   // picked in this browser before Comfy kept it (before: a tutorial has it on Basic)
    applyTools(); applyMotion();
    readLib().then(() => { if (P) drawBin(); });
    await readMods();   // the RefMod library, where there is one
    const last = localStorage.getItem("h3sb.project");
    if (hidden) { P = blank(await defaults()); draw(); untouched = rev; }
    else if (!(last && await openProject(last))) {
      const list = await listProjects().catch(() => []);
      if (!(list.length && await openProject(list[0].id))) await newProject();
    }
    greet();
  })();
})();

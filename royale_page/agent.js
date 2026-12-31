// The storyboard page worked by an agent. What is sent to POST /h3royale/agent (royale_server.py) comes in here and is
// done with the page's own functions, so it is on the screen as if done by hand, refused for the same reasons, and
// undone the same way. Every command and every setting says what it is in the row that does it, and help is made from
// those rows. A new control on the page gets its row here. The rows say what a thing is and does, never how to prompt.
window.H3Agent = (A) => {
  "use strict";
  const { FPS, uid, sref, jref, blockOf, cardOf, cardName, isFlow } = A;
  const no = (t) => { throw new Error(t); };
  const has = (v) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length);
  const s2 = (f) => +(f / FPS).toFixed(2), fr = (s) => Math.round(num(s) * FPS);
  const num = (v, what) => { if (v === "" || v == null || !isFinite(+v)) no(`${what || "That"} is a number, not ${JSON.stringify(v)}.`); return +v; };
  const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const one = (v, opts, what) => { const k = Object.keys(opts).find((x) => x.toLowerCase() === String(v).toLowerCase()); if (!k) no(`${what} is one of: ${Object.keys(opts).join(", ")}.`); return opts[k]; };
  const word = (v, opts) => Object.keys(opts).find((k) => opts[k] === v);
  let notes = [];   // what the command being done has to say besides its answer

  // ---- what things are called: "shot 2"; "bridge 2", after shot 2; a card by its name, "zara" or "zara.burnt"; a bar by its id
  const shotNo = (n) => { const s = A.P.shots[num(n, "A shot") - 1]; if (!s) no(`There is no shot ${n}. The film has ${A.P.shots.length}.`); return s; };
  function block(what) {
    const m = /^(shot|bridge|cut)\s*(\d+)$/i.exec(String(what).trim()); if (!m) return null;
    const s = shotNo(m[2]), k = +m[2] - 1;
    if (m[1].toLowerCase() === "shot") return { ref: sref(s), b: s, k, name: `shot ${k + 1}` };
    if (!A.hasJoin(k)) no(`Nothing comes after shot ${k + 1}: it is the last one.`);
    return { ref: jref(s), b: s.join, k, join: true, name: `bridge ${k + 1}` };
  }
  function blocks(on) {   // "shot 1", "bridge 2", "shots 1-3" (with the bridges between), "all", or a list of them -> refs
    const all = A.blockList().filter((r) => !(r[0] === "j" && blockOf(r).kind === "cut")), out = new Set();
    for (const x of list(on)) {
      const m = /^shots?\s*(\d+)\s*(?:-|to)\s*(\d+)$/i.exec(String(x).trim());
      if (String(x).trim().toLowerCase() === "all") all.forEach((r) => out.add(r));
      else if (m) { const a = all.indexOf(sref(shotNo(m[1]))), z = all.indexOf(sref(shotNo(m[2]))); all.slice(a, z + 1).forEach((r) => out.add(r)); }
      else { const b = block(x); if (!b) no(`${JSON.stringify(x)}: write "shot 2", "bridge 2", "shots 1-3" or "all".`); if (!all.includes(b.ref)) no(`There is a cut after shot ${b.k + 1}, not a bridge.`); out.add(b.ref); }
    }
    if (!out.size) no('"on" says where: "shot 2", "bridge 2", "shots 1-3" or "all".');
    return all.filter((r) => out.has(r));
  }
  const nameOf = (ref) => `${ref[0] === "s" ? "shot" : "bridge"} ${A.P.shots.indexOf(A.shotOf(ref)) + 1}`;
  function card(name, soft) {
    const n = String(name || "").trim().replace(/^card\s+/i, "").toLowerCase(), c = A.P.cards.find((x) => cardName(x).toLowerCase() === n);
    if (!c && !soft) no(`There is no card called ${JSON.stringify(name)}. The film's cards: ${A.P.cards.map(cardName).join(", ") || "none"}.`);
    return c;
  }
  const people = (v) => list(v).map((n) => { const c = card(n); if (c.kind !== "person") no(`${cardName(c)} isn't a character.`); return A.baseOf(c).id; });
  const bar = (id) => A.P.uses.find((u) => u.id === String(id).trim().replace(/^bar\s+/i, ""));

  // ---- files, as the page keeps them: a name in Comfy's input folder, with its crop, turn, mirror, size or part after it
  const fileIn = (v) => { if (typeof v === "string") return v; if (!v || !v.file) no('A file is its name in Comfy\'s input folder, or {"file": name, "crop": {"x", "y", "w", "h"}, "rotate": 90, "mirror": true, "size": 1024, "part": [start, end]}.');
    return A.mkRef(v.file, { ...v, trim: v.part ? { start: +v.part[0] || 0, end: +v.part[1] || 0 } : null }); };
  const fileOut = (r) => { const s = A.refSet(r), f = A.refFile(r); if (!Object.keys(s).length) return f; const { trim, ...rest } = s; return { file: f, ...rest, ...(trim ? { part: [trim.start, trim.end] } : {}) }; };
  const FILE = "a file's name in Comfy's input folder";

  // ---- the settings of each thing: [its key, the values it takes, what it is, read, write]. read gives nothing for one that is
  // at rest, so what is read back is only what was set
  const HOLDS = { smooth: 0, quick: 5, carry: 22 }, ENDS = { both: "both", before: "start", after: "end" };
  const KEEPS = Object.fromEntries(A.LEVELS.map(([k]) => [k, k]));
  const text = (b, ref, v) => { const was = A.namesAt(b, ref); b.text = String(v ?? ""); A.typedIn(b, ref, was); };
  function length(b, v) {   // to the nearest H3 can make that its bridges leave room for
    const base = A.rawOn(b), lead = b.frames - base, G = A.GRID, want = fr(v);
    let k = Math.max(Math.ceil((G[0] - lead - base) / 17), Math.min(Math.floor((G[G.length - 1] - lead - base) / 17), Math.round((want - base) / 17)));
    while (k && !A.fits(() => { b.len = base + 17 * k; b.trim = null; })) k -= Math.sign(k);
    if (k) { b.len = base + 17 * k; b.trim = null; A.derive(); }
    const got = A.rawOn(b); if (Math.abs(got - want) > 9) notes.push(`${s2(got)} s is the nearest length to ${v} s it can have there.`);
  }
  const OWN = ["steps", "sampler", "scheduler", "shift", "audio_shift", "eta", "s_noise", "pin_hold", "pin_hold_sound"];
  function own(b, v) {
    const o = Object.assign({}, b.own || {});
    for (const [k, x] of Object.entries(v || {})) {
      if (k === "loras") { o.loras = Object.assign({}, o.loras || {}); for (const [f, s] of Object.entries(x || {})) if (has(s)) o.loras[f] = num(s, "A strength"); else delete o.loras[f]; }
      else if (OWN.includes(k)) { if (has(x)) o[k] = x; else delete o[k]; } else no(`own takes ${OWN.join(", ")} and loras, not ${k}.`);
    }
    b.own = o;
  }
  const pair = (v, what) => { if (!Array.isArray(v) || v.length !== 2) no(`${what} is two numbers of frames.`); return v[0] || v[1] ? [Math.round(num(v[0], what)), Math.round(num(v[1], what))] : null; };
  const pinsOut = (b) => (b.pins || []).filter((p) => !p.from).map((p) => ({ file: fileOut(p.file), at: p.where }));
  const BOTH = [
    ["prompt", "text", "What happens. A card's name in it puts the card on, and taking the name out takes it off. Words in quotes after says are spoken.", (b) => b.text, text],
    ["seconds", "0.9 to 15.1", "Its length on screen, in steps of 0.7 s. A new length takes a trim off.", (b) => s2(A.rawOn(b)), (b, ref, v) => length(b, v)],
    ["seed", "a whole number", "The clip's own seed.", (b) => b.seed, (b, ref, v) => { b.seed = Math.round(num(v, "seed")); }],
    ["volume", "-30 to 12, in dB", "After rendering: louder or quieter.", (b) => +b.vol || null, (b, ref, v) => { b.vol = +v || null; }],
    ["mute", "true or false", "After rendering: silent.", (b) => b.mute, (b, ref, v) => { b.mute = !!v || null; }],
    ["no_sound_from_h3", "true or false", "Only the film's own sound files are heard there. It is silent where none plays.", (b) => b.hush, (b, ref, v) => { if (v) b.hush = true; else delete b.hush; }],
    ["pictures_on_frames", '[{"file": name, "at": "first", "last" or a frame}]', "That picture is that frame.", pinsOut,
      (b, ref, v) => { b.pins = [...(b.pins || []).filter((p) => p.from), ...list(v).map((p) => ({ id: uid(), file: fileIn(p.file), where: isFlow(b) ? Math.round(num(p.at, "at")) : ["first", "last"].includes(p.at) ? p.at : A.pinWhere(Math.round(num(p.at, "at")), b) }))]; }],
    ["own", `{${OWN.join(", ")}, loras: {file: strength}}`, "Its own settings in place of the film's. null puts one back to the film's.", (b) => (A.hasOwn(b) ? b.own : null), (b, ref, v) => own(b, v)],
    ["sung_by", 'a character, "none", or "" for what the song says', "Who sings in this clip, in a music video.", (b) => (b.sing === "none" ? "none" : b.sing && cardOf(b.sing) ? cardName(cardOf(b.sing)) : null),
      (b, ref, v) => { if (!v) delete b.sing; else b.sing = v === "none" ? "none" : people(v)[0]; }],
    ["page_text", '{a part\'s name: words, "" to leave it out, null to put it back}', "A sentence the page writes here, changed. sent lists the parts by name.", (b) => (b.parts && Object.keys(b.parts).length ? b.parts : null), (b, ref, v) => { b.parts = parts(b.parts, v); }],
    ["as_written", "text, or null", "The whole prompt sent exactly as this says, in place of what the page writes.", (b) => b.prompt, (b, ref, v) => { b.prompt = has(v) ? String(v) : null; }],
  ];
  const parts = (was, v) => { const o = Object.assign({}, was || {}); for (const [k, x] of Object.entries(v || {})) if (x === null) delete o[k]; else o[k] = String(x); return Object.keys(o).length ? o : null; };
  const SHOT = [...BOTH,
    ["keystone", '"film", "off", or the number of a shot before it', "The shot it opens like: it starts from that shot's first frame. film: as the film's own keystone says.", (b) => (b.keystone === "film" ? null : A.isKeyId(b.keystone) ? A.P.shots.findIndex((s) => s.id === b.keystone) + 1 : b.keystone),
      (b, ref, v) => { if (v === "film" || v === "off") b.keystone = v; else { const s = shotNo(v); if (A.P.shots.indexOf(s) >= A.P.shots.indexOf(b)) no("A shot can only open like one before it."); A.setKey(b, s); } }],
    ["trim", "[frames off the start, frames off the end]", "After rendering, on a shot with a cut on both sides: the part shown.", (b) => b.trim, (b, ref, v) => { b.trim = v ? pair(v, "trim") : null; }],
    ["speed", "0.25 to 4", "After rendering, on a shot with a cut on both sides: slower or faster.", (b) => (A.spd(b) === 1 ? null : A.spd(b)), (b, ref, v) => { b.speed = +v === 1 || !v ? null : num(v, "speed"); }],
    ["backwards", "true or false", "After rendering, on a shot with a cut on both sides: played backwards, silent.", (b) => b.rev, (b, ref, v) => { b.rev = !!v || null; }],
    ["hold", "[frames, frames]", "After rendering, on a shot with a cut on both sides: its first frame held, its last frame held. Its length stays the same.", (b) => b.frz, (b, ref, v) => { b.frz = v ? pair(v, "hold") : null; }],
    ["fade", "[frames in, frames out]", "After rendering: from and to black, where there is a cut or the film's end.", (b) => b.fade, (b, ref, v) => { b.fade = v ? pair(v, "fade") : null; }],
    ["dissolve", "frames", "After rendering: the shot before passes into this one, where there is a cut between them.", (b) => b.dis, (b, ref, v) => { b.dis = +v ? Math.round(num(v, "dissolve")) : null; }],
  ];
  const BRIDGE = [
    ["type", '"bridge" or "cut"', "bridge: a clip of its own that starts on the last frame of the shot before and ends on the first frame of the shot after. cut: no clip, the next shot starts.", (b) => (b.kind === "cut" ? "cut" : null),
      (b, ref, v) => { const k = one(v, { bridge: "flow", cut: "cut" }, "type"), n = A.P.shots[A.P.shots.findIndex((s) => s.join === b) + 1]; if (k === "cut" && n && b.kind !== "cut") n.dis = null; b.kind = k; A.derive(); }],
    ["joins_as", '"smooth", "quick" or "carry"', "How many frames of each shot it is given. quick: 5, where everything is but too few to see how fast it moves. smooth: 22, enough to carry the movement on; 5 of a shot too short for that. carry: 22 and a tail handle, for movement that has to keep its pace.", (b) => { const h = [0, 5, 22].find((x) => A.holdIs(b, x)); return h ? word(h, HOLDS) : h === 0 ? null : "its own amounts"; },
      (b, ref, v) => { Object.assign(b, A.holdPatch(one(v, HOLDS, "joins_as"))); A.derive(); }],
    ["overlaps", '"both", "before" or "after"', "Which of its shots it is joined to. On the other side it is a cut.", (b) => (b.ends === "both" ? null : word(b.ends, ENDS)), (b, ref, v) => { b.ends = one(v, ENDS, "overlaps"); A.derive(); }],
    ["overlap_frames", "[of the shot before, of the shot after]: 5, 22, 39 ...", "Its own amounts, in place of joins_as.", (b) => (b.auto || [0, 5, 22].some((x) => A.holdIs(b, x)) ? null : [b.hin, b.hout]), (b, ref, v) => { const [x, y] = pair(v, "overlap_frames") || [5, 5]; Object.assign(b, { hin: x, hout: y, auto: null }); A.derive(); }],
    ["tail_handle", "frames: 0, 17, 34 ...", "The last frames of a clip tend to be stiff: the shot before renders this many past its end, never seen, and the bridge draws them again itself.", (b) => ([0, 5, 22].some((x) => A.holdIs(b, x)) ? null : b.drop), (b, ref, v) => { b.drop = Math.round(num(v, "tail_handle")); b.auto = null; A.derive(); }],
    ...BOTH,
  ];
  const FILM = [
    ["name", "text", "The film's title.", (P) => P.name, (P, r, v) => { P.name = String(v).trim() || "Untitled film"; }],
    ["every_shot", "text", "Sent to every shot: these words go to every shot and bridge. A card's name in it puts the card on all of them.", (P) => P.about, (P, r, v) => {
      const had = A.filmNames(); P.about = String(v ?? ""); const now = A.filmNames();
      for (const [c] of had) if (!now.has(c)) A.filmOff(c);
      for (const [c, n] of now) if (!had.has(c)) A.filmOn(c, n); }],
    ["language", "text", "What people speak.", (P) => (P.language === "English" ? null : P.language), (P, r, v) => { P.language = String(v || "").trim() || "English"; }],
    ["keystone", "true or false", "Every shot opens like shot 1: it starts from shot 1's first frame. A shot can say otherwise for itself.", (P) => P.settings.keystone, (P, r, v) => { P.settings.keystone = !!v; }],
    ["loop", "true or false", "A bridge after the last shot that arrives back at shot 1.", (P) => P.loop, (P, r, v) => { P.loop = !!v; const l = P.shots[P.shots.length - 1]; if (v && l) l.join.kind = "flow"; A.derive(); }],
    ["new_bridges_join", '"smooth", "quick" or "carry"', "How a new bridge joins its shots. The ones there stay as they are.", (P) => (P.flowHold ? word(P.flowHold, HOLDS) : null), (P, r, v) => { P.flowHold = one(v, HOLDS, "new_bridges_join"); }],
    ["page_text", '{a part\'s name: words, "" to leave it out, null to put it back}', "A sentence the page writes, changed in the whole film. sent lists the parts by name.", (P) => (P.parts && Object.keys(P.parts).length ? P.parts : null), (P, r, v) => { P.parts = parts(P.parts, v) || {}; }],
    ["settings", "{key: value}", "The render settings: size, shape, model, steps, LoRAs, upscale, sound. help about settings lists them.", null, null],
    ["template", "a saved template's name", "All of the render settings, as saved under that name.", (P) => P.tpl, null],
  ];
  const mod = (k) => [(c) => c[k] && { name: c[k].name, strength: c[k].w == null ? 1 : c[k].w }, (c, r, v) => {
    if (!v) { delete c[k]; return; } const n = v.name || v, m = A.mods().find((x) => x.name === n); if (!m || !(k === "mod" ? m.look : m.voice)) no(`There is no RefMod ${JSON.stringify(n)} with a ${k === "mod" ? "look" : "voice"}. have refmods lists them.`);
    c[k] = { name: n, ...(has(v.strength) ? { w: num(v.strength, "strength") } : {}) }; if (A.isFile(c)) Object.assign(c, { file: null, t0: 0, t1: 0, dur: 0, hasAudio: false }); }];
  const SEEN = [
    ["is", "text", "Who or what this is: goes along wherever the card is on.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }],
    ["pictures", `a list of ${FILE}s`, "What it looks like. H3 is handed them wherever the card is on. Without one, what is only in words comes out new in every shot.", (c) => (c.pics || []).map(fileOut), (c, r, v) => { c.pics = list(v).map(fileIn); }],
    ["keep", "text", "What to keep from the pictures.", (c) => c.keep, (c, r, v) => { c.keep = String(v ?? ""); }],
    ["keeps", Object.keys(KEEPS).join(", "), "How strictly H3 is told to keep it.", (c) => c.level, (c, r, v) => { if (v) c.level = one(v, KEEPS, "keeps"); else delete c.level; }],
  ];
  const SUBJ = [...SEEN, ["videos", `a list of ${FILE}s`, "Clips of it, handed over like its pictures.", (c) => (c.clips || []).map(fileOut), (c, r, v) => { c.clips = list(v).map(fileIn); }],
    ["refmod", "{name, strength}", "A saved RefMod as its look.", ...mod("mod")]];
  const PART = ["part", "[start, end] in seconds, end 0 for its end", "The part of the file that is used.", (c) => (c.t0 || c.t1 ? [+c.t0 || 0, +c.t1 || 0] : null), (c, r, v) => { c.t0 = v ? +v[0] || 0 : 0; c.t1 = v ? +v[1] || 0 : 0; }];
  const FILEROW = ["file", FILE, "The file.", (c) => c.file, (c, r, v) => { c.file = String(v); delete c.speech; }];
  const NUMC = (k, say, vals) => [k, vals, say, (c) => c.col && c.col[k], (c, r, v) => { c.col = Object.assign({}, c.col); if (has(v)) c.col[k] = num(v, k); else delete c.col[k]; }];
  const CARD = {
    person: [...SUBJ,
      ["referred_to_as", "she, he or they", "For the sentences the page writes about them.", (c) => (c.of ? null : c.pron || "she"), (c, r, v) => { c.pron = one(v, { she: "she", he: "he", they: "they" }, "referred_to_as"); }],
      ["narrator", "true or false", "Heard and not seen, in the whole film. A bar can say otherwise.", (c) => c.narrator, (c, r, v) => { if (v) c.narrator = true; else delete c.narrator; }],
      ["voice", FILE, "A sample of their voice, handed over where they speak. Without one, they have a new voice in every shot.", (c) => c.voice && fileOut(c.voice), (c, r, v) => { c.voice = v ? fileIn(v) : null; }],
      ["voice_description", "text", "Their voice in words, sent where they speak.", (c) => c.voiceNote, (c, r, v) => { c.voiceNote = String(v ?? ""); }],
      ["voice_refmod", "{name, strength}", "A saved RefMod as their voice.", ...mod("vmod")]],
    place: [...SUBJ, ["used_as", '"stage" or "frame"', "stage: somewhere to stage shots in, from any angle. frame: that exact framing, each shot is framed like its first picture.", (c) => c.framing && c.framing !== "stage" ? c.framing : null, (c, r, v) => { c.framing = one(v, { stage: "stage", frame: "frame" }, "used_as"); }]],
    thing: SUBJ,
    picture: [...SEEN, ["refmod", "{name, strength}", "A saved RefMod in place of the picture.", ...mod("mod")]],
    look: [["is", "text", "In the prompt: asks H3 for it.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }],
      ["black_and_white", "true or false", "After rendering.", (c) => c.bw, (c, r, v) => { c.bw = !!v || null; }],
      NUMC("brightness", "After rendering.", "-100 to 100, 0 at rest"), NUMC("contrast", "After rendering.", "-100 to 100, 0 at rest"), NUMC("saturation", "After rendering.", "0 to 200, 100 at rest"), NUMC("gamma", "After rendering.", "0.2 to 3, 1 at rest"), NUMC("warmth", "After rendering.", "-100 to 100, 0 at rest"),
      ["lut", "a LUT's file, or null", "After rendering: a film stock or a grade. have luts lists the library.", (c) => c.lut && c.lut.file, (c, r, v) => { if (v) c.lut = Object.assign({}, c.lut, { file: v }); else delete c.lut; }],
      ["lut_strength", "0 to 1", "How much of the LUT.", (c) => c.lut && c.lut.mix, (c, r, v) => { if (!c.lut) no("There is no LUT on this look."); c.lut = Object.assign({}, c.lut, { mix: num(v, "lut_strength") }); }]],
    camera: [["is", "text", "What kind of shot, sent wherever the card is on.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }], ["move", "text", "How the camera moves.", (c) => c.move, (c, r, v) => { c.move = String(v ?? ""); }]],
    summary: [["is", "text", "A line for H3's summary, wherever the card is on.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }]],
    soundscape: [["is", "text", "The background sound H3 makes, in every shot it is on.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }]],
    music: [["is", "text", "Music H3 makes, new in every shot it is on.", (c) => c.is, (c, r, v) => { c.is = String(v ?? ""); }]],
    sound: [FILEROW, PART, ["voice_refmod", "{name, strength}", "A saved RefMod in place of the file.", ...mod("vmod")]],
    video: [FILEROW, PART, ["crop", "{x, y, w, h}, each 0 to 1", "The part of the picture that is used.", (c) => c.crop, (c, r, v) => { c.crop = v || null; }], ["mirror", "true or false", "Left and right swapped.", (c) => c.mirror, (c, r, v) => { c.mirror = !!v; }],
      ["refmod", "{name, strength}", "A saved RefMod in place of the file.", ...mod("mod")]],
    lora: [["file", "a LoRA's file name", "have loras lists them.", (c) => c.file, (c, r, v) => { c.file = v; }], ["strength", "-4 to 4", "1 when not said.", (c) => c.strength, (c, r, v) => { if (has(v)) c.strength = num(v, "strength"); else delete c.strength; }],
      ...["picture", "sound", "words"].map((k) => [k, "0 to 2", `How much of it reaches the ${k}.`, (c) => c[k], (c, r, v) => { if (has(v)) c[k] = num(v, k); else delete c[k]; }]),
      ["blocks", '"0-9,40-49"', "Which of H3's blocks it goes onto. Empty: all.", (c) => c.blocks, (c, r, v) => { c.blocks = String(v || ""); }],
      ["goes_with", "a card's name, or null for bars of its own", "It is on wherever that card is seen.", (c) => c.follows && cardOf(c.follows) && cardName(cardOf(c.follows)), (c, r, v) => { c.follows = v ? card(v).id : null; }]],
  };
  // a card's bar: what it is for on the blocks it covers
  const SOUND_USE = { "direct copy": "copy", overlay: "under", ambience: "amb", reference: "ref", "own words": "own" }, VIDEO_USE = { "put someone in it": "swap", reference: "ref", "carry on": "continue", "follow its layout": "guide", "own words": "own" };
  const both = (get) => Object.assign(get, { no: true });   // one whose false says something
  const flag = (k, say, rest) => [k[0], "true or false", say, both((u) => (u[k[1]] == null || !!u[k[1]] === rest ? null : !!u[k[1]])), (u, r, v) => { u[k[1]] = !!v; }];
  const str = (k, vals, say) => [k[0], vals, say, (u) => u[k[1]], (u, r, v) => { if (has(v)) u[k[1]] = v; else delete u[k[1]]; }];
  const ownWords = (levels) => [str(["is", "is"], "text", "own words: what it is."), str(["keep", "keep"], "text", "own words: what to take from it."), str(["keeps", "level"], levels, "own words: how strictly."),
    str(["job", "job"], A.JOBS.join(", ") + ", video editing + audio reuse", "own words: the kind of job on the summary's label."), str(["summary", "sum"], "text", "own words: added to the summary."), str(["soundscape", "amb"], "text", "own words: in place of the soundscape.")];
  const who = (k, say) => [k, "characters", say, (u) => (u.who || []).map(cardOf).filter(Boolean).map(cardName), (u, r, v) => { u.who = people(v); }];
  const FILM_IN = ["starts_at", "seconds", "How far into the file the bar starts.", (u) => (u.in ? s2(u.in) : null), (u, r, v) => { const f = Math.max(0, fr(v)); if (f) u.in = f; else delete u.in; }];
  const BAR = {
    person: [["narrator", "true or false", "Heard and not seen, on these shots.", both((u) => (u.voice == null ? null : u.voice)), (u, r, v) => { A.setHeard(u, !!v); }]],
    place: [["used_as", '"stage" or "frame"', "As on its card, for these shots only.", (u) => u.framing, (u, r, v) => { u.framing = one(v, { stage: "stage", frame: "frame" }, "used_as"); }]],
    sound: [["used_as", Object.keys(SOUND_USE).join(", "), "direct copy: it is the sound there. H3 makes none of its own while it plays, and draws the picture around it. overlay: laid under the finished film, H3 never hears it. ambience: an overlay that goes round without a seam for as long as its bar is. reference: H3 makes something like it.", (u) => word(u.use, SOUND_USE), (u, r, v) => { A.setUse(u, one(v, SOUND_USE, "used_as")); }],
      ["starts", "seconds", "How far into its first shot or bridge it starts.", (u) => (A.placed(u) ? s2(+u.off || 0) : null), (u, r, v) => { u.off = Math.max(0, fr(v)); }], FILM_IN,
      ["plays_for", "seconds, or null for all of it", "How long it plays.", (u) => (u.run == null ? null : s2(u.run)), (u, r, v) => { if (has(v)) u.run = Math.max(1, fr(v)); else delete u.run; }],
      ["level", "dB", "Louder or quieter. 0 is as the file is; an ambience is at -10 when not said.", (u) => u.db, (u, r, v) => { u.db = num(v, "level"); }],
      ["fade", "0 to 5 seconds", "ambience: in and out.", (u) => (u.fade == null ? null : s2(u.fade)), (u, r, v) => { u.fade = fr(v); }],
      ["music", "true or false", "direct copy: it is music. Mouths stay closed where no one sings.", (u) => (u.use === "copy" && A.musicUse(u) ? true : null), (u, r, v) => { u.music = !!v; }], who("sung_by", "direct copy, music: whose singing it is."),
      flag(["mouths_closed", "quiet"], "direct copy, music: mouths stay closed where no one sings or speaks.", true),
      ["take_from_it", "text", "reference: what to take from it.", (u) => u.of, (u, r, v) => { u.of = String(v ?? ""); }], flag(["runs_along", "along"], "reference: each shot gets the stretch that falls on it, not the whole recording.", false),
      ["h3_gets", "whole, stretch or copy", "own words: the whole recording for every shot, the stretch that falls on each, or it is their sound.", (u) => (u.use === "own" ? word(u.how, { whole: "whole", stretch: "roll", copy: "copy" }) : null), (u, r, v) => { u.how = one(v, { whole: "whole", stretch: "roll", copy: "copy" }, "h3_gets"); }], ...ownWords("reference, fully_copy, partially_copy, weak_reference")],
    video: [["used_as", Object.keys(VIDEO_USE).join(", "), "put someone in it: a character takes someone's place in the video. reference: {its name} in a prompt means the video. carry on: the shot starts on the video's last frames. follow its layout: the shots keep its framing and camera movement.", (u) => word(u.use, VIDEO_USE),
        (u, r, v) => { const k = one(v, VIDEO_USE, "used_as"); if (k !== "swap" && u.use === "swap") delete u.who; A.setUse(u, k); }], FILM_IN,
      who("who_goes_in", "put someone in it: the character."), ["who_they_replace", "text", "put someone in it: who, in the video.", (u) => u.of, (u, r, v) => { u.of = String(v ?? ""); }], flag(["keep_its_sound", "sound"], "put someone in it: the video's own sound is the shots' sound.", true),
      flag(["only_around_them", "masked"], "put someone in it: only the area around who they replace is made again. Needs SAM 3.1.", false),
      ["area", '{grow, feather, blur: pixels, invert: true, hide: "off", "blur", "invert" or "blur_invert"}', "only_around_them: its shape, and how H3 is shown it.", (u) => (A.masked(u) ? A.maskOf(u) : null), (u, r, v) => { for (const k of ["grow", "feather", "blur", "invert", "hide"]) if (v && k in v) u[k] = v[k]; }],
      ["size", '"480", "360" or "own"', "The size H3 is handed it at.", (u) => u.size, (u, r, v) => { u.size = one(v, { 480: "480", 360: "360", own: "own" }, "size"); }],
      ["steered_by", '"edges, people free", "edges" or "as is"', "follow its layout: its edges with the people left out, its edges with them, or the video as it is.", (u) => u.guide, (u, r, v) => { u.guide = one(v, { "edges, people free": "edges, people free", edges: "edges", "as is": "as is" }, "steered_by"); }],
      ["strength", "0.05 to 2", "follow its layout: how hard it steers.", (u) => u.strength, (u, r, v) => { u.strength = Math.min(2, Math.max(0.05, num(v, "strength"))); }],
      ["starts_on", "5, 22 or 39", "carry on: how many of the video's last frames the shot starts on.", (u) => u.tail, (u, r, v) => { u.tail = +one(v, { 5: 5, 22: 22, 39: 39 }, "starts_on"); }],
      ["h3_gets", "whole or stretch", "own words: the whole video for every shot, or the stretch that falls on each.", (u) => (u.use === "own" ? word(u.how, { whole: "whole", stretch: "roll" }) : null), (u, r, v) => { u.how = one(v, { whole: "whole", stretch: "roll" }, "h3_gets"); }], ...ownWords(Object.keys(KEEPS).join(", "))],
  };
  const KINDS = { character: "person", person: "person", place: "place", thing: "thing", look: "look", camera: "camera", summary: "summary", soundscape: "soundscape", music: "music", sound: "sound", video: "video", picture: "picture", lora: "lora" };
  const KSAY = { character: "A character. Alone or in a group, person or animal.", place: "Where it happens.", thing: "A prop or an object.", look: "How the film looks: in the prompt, after rendering, or both.", camera: "Framing and camera movement.", summary: "A line for H3's summary.", soundscape: "Background sound, made by H3.",
    music: "Music in words, made by H3.", sound: "A sound file.", video: "A video file.", picture: "A picture, with your own words for what to take from it.", lora: "A LoRA, on the shots it is put on or with a card." };
  const kindOf = (c) => (c.kind === "person" ? "character" : c.kind);

  const read = (rows, o, r) => { const out = {}; for (const [k, , , get] of rows) { const v = get && get(o, r); if (has(v) && (v !== false || get.no)) out[k] = v; } return out; };
  function write(rows, o, r, v, what) {   // in the rows' own order; one nobody knows is refused before anything is changed
    const bad_ = Object.keys(v).filter((k) => !rows.some(([x, , , , set]) => x === k && set)); if (bad_.length) no(`${what} has no ${bad_.join(", ")}. It has: ${rows.filter((x) => x[4]).map((x) => x[0]).join(", ")}.`);
    for (const [k, , , , set] of rows) if (k in v) set(o, r, v[k]);
  }
  const helpRows = (rows) => Object.fromEntries(rows.map(([k, vals, say]) => [k, `${say} (${vals})`]));

  // ---- the film as an agent reads it
  const STATE = { ok: "rendered", need: "changed since its take", new: "not rendered yet", busy: "rendering" };
  function blockOut(ref) {
    const b = blockOf(ref), k = A.P.shots.indexOf(A.shotOf(ref)) + 1, shot = ref[0] === "s"; if (!shot && b.kind === "cut") return { cut: k };
    const on = A.onAtRef(ref), ts = A.takesOf(ref);
    return { [shot ? "shot" : "bridge"]: k, ...read(shot ? SHOT : BRIDGE, b, ref), cards: [...on.filter((c) => !A.isFile(c)).map((c) => cardName(c) + (A.heardOnly(on, c) ? " (heard, not seen)" : "")), ...A.lorasAt(ref).map(cardName)],
      state: STATE[A.stateOf(ref)], ...(ts.length ? { takes: ts.length, take: ts.findIndex((t) => t.id === A.P.picks[ref]) + 1 } : {}), ...(A.finOf(ref) ? { upscaled: true } : {}) };
  }
  const barOut = (u) => { const c = cardOf(u.card); return { bar: u.id, card: cardName(c), from: nameOf(u.a), to: nameOf(u.b), ...read(BAR[c.kind] || [], u) }; };
  const cardOut = (c) => ({ card: cardName(c), kind: kindOf(c), ...read(CARD[c.kind], c), ...(c.kind === "place" && c.draws ? { drawn: A.drawsOf(c).length } : {}) });
  async function filmOut() {
    const P = A.P, def = await A.defaults(), S = {}; for (const [k, v] of Object.entries(P.settings)) if (!A.HIDE.has(k) && k in def && JSON.stringify(v) !== JSON.stringify(def[k])) S[k] = v;
    await A.replanNow();
    const said = P.uses.filter((u) => { const c = cardOf(u.card); return c && (A.isFile(c) || Object.keys(read(BAR[c.kind] || [], u)).length); });
    return { id: P.id, ...read(FILM, P), settings: S, seconds: s2(A.filmLen()), cards: P.cards.map(cardOut), timeline: A.blockList().map(blockOut), bars: said.map(barOut),
      ...(P.mv && P.song ? { song: { artist: P.song.artist, title: P.song.title, lines: (P.song.lines || []).length, moved: +P.song.offset || 0 } } : {}), ...(A.plan.error ? { refused: A.plan.error } : {}) };
  }

  // ---- changing it: one undo a command, taken back whole when a run would refuse it
  async function change(fn) {
    await keepCopy();
    let failed = null, got;
    const why = await A.guarded(() => { try { got = fn(); A.derive(); } catch (e) { failed = e; } });
    if (failed) { if (!why) A.undoOne(true); throw failed; }
    if (why) no(why);
    return got;
  }
  // a film an agent is about to change that it didn't start: kept as it was, beside it in Films
  async function keepCopy() {
    const P = A.P; if (P.agent || !P.shots.length) { if (!P.agent) P.agent = "made"; return; }
    const id = uid() + uid(), copy = JSON.parse(JSON.stringify(P)); Object.assign(copy, { id, name: `${P.name} (before the agent)`, agent: "kept" });
    await A.post("/h3royale/sb/copy", { from: P.id, to: id });
    await A.keepFilm(copy); P.agent = "kept"; notes.push(`The film as it was is in Films as "${copy.name}".`);
  }
  async function probed(c, v) {   // what a sound's or a video's file is, read before the change is made
    if (!A.isFile({ kind: c.kind }) || !v.file) return null;
    const info = await A.probe({ kind: c.kind, file: v.file }); if (!info.dur) no(`${v.file} can't be read as a ${c.kind}. files lists what is in Comfy's input folder.`); return info;
  }
  const cardWrite = (c, v) => write(CARD[c.kind], c, null, v, `A ${kindOf(c)} card`);
  function putOn(c, refs, v, beside) {
    if (A.follows(c.id)) no(`${cardName(c)} goes with ${cardName(A.follows(c.id))}. Set its goes_with to null to put it on shots itself.`);
    const rows = BAR[c.kind] || [];
    if (A.isFile(c)) {
      const u = { id: uid(), card: c.id, a: refs[0], b: refs[refs.length - 1], ...A.freshUse(c), ...(c.kind === "sound" ? { off: 0 } : {}) };
      if (c.kind === "video" && refs[0][0] !== "s") no("A video goes on from a shot's first frame: put it on a shot.");
      A.P.uses.push(u); write(rows, u, null, v, `A ${c.kind}'s bar`);
      if (c.kind === "sound" && !A.placed(u)) { delete u.off; } else if (c.kind === "sound") u.b = u.a;
      if (c.kind === "video" && u.use === "continue") u.b = u.a;
      if (c.kind === "video" && u.use !== "continue" && refs.length === 1 && A.clipFrames(c) <= A.GRID[A.GRID.length - 1] + 2) { const sh = blockOf(refs[0]), f = A.lenFor(c, sh); if (f !== A.rawOn(sh)) { sh.len = f; sh.trim = null; A.derive(); notes.push(`${nameOf(refs[0])} is ${s2(f)} s now, as the video is.`); } }
      return [u];
    }
    const says = {}; if (Object.keys(v).length) { const u = { card: c.id }; write(rows, u, null, v, `A ${kindOf(c)}'s bar`); delete u.card; Object.assign(says, u); }
    for (const r of refs) {
      const kin = beside ? null : A.barred(r).find((x) => x !== c && A.baseOf(x) === A.baseOf(c) && !A.isWords(x) && !A.isLora(x));
      if (kin) A.rebarHere(kin, r, c);
      const us = A.usesOn(r, c.id);
      if (!us.length) A.putOn(c, r, { ...A.freshUse(c), ...says }); else if (Object.keys(says).length) A.rebar(r, us, { card: c.id, says: { ...A.saysOf(us[0]), ...says } });
    }
    A.joinBars(c.id);
    return refs.flatMap((r) => A.usesOn(r, c.id)).filter((u, k, all) => all.indexOf(u) === k);
  }

  // ---- renders: started, then waited for. Every one answers with how far it is
  const busy = () => !!A.job || !!A.roll || A.making();
  let printed = null, printing = false;
  function progress() {
    const s = A.status(), left = A.job && A.job.man ? A.timeLeft(A.job.man) : null;
    return { rendering: busy() || printing, says: s.text, ...(s.bad ? { failed: true } : {}), ...(left != null ? { seconds_left: Math.round(left) } : {}), ...(printed ? { printed } : {}) };
  }
  async function waited(q) {
    const end = Date.now() + Math.min(3000, Math.max(0, +q.wait || 0)) * 1000;
    while ((busy() || printing) && Date.now() < end) await new Promise((ok) => setTimeout(ok, 500));
    return { ...progress(), timeline: A.blockList().map((r) => { const o = blockOut(r); return o.cut ? null : { [o.shot ? "shot" : "bridge"]: o.shot || o.bridge, state: o.state, takes: o.takes || 0, take: o.take, ...(o.upscaled ? { upscaled: true } : {}) }; }).filter(Boolean) };
  }
  const idle = () => { if (busy() || printing) no("This film has a render going. status says how far it is; stop ends it."); };
  const refAt = (what) => { const b = block(what); if (!b) no(`${JSON.stringify(what)}: write "shot 2" or "bridge 2".`); if (b.join && b.b.kind === "cut") no(`There is a cut after shot ${b.k + 1}, not a bridge.`); return b.ref; };
  const began = () => { if (!busy()) { const s = A.status(); no(s.text || "Nothing to render."); } };
  async function grab(ref, at) {   // a frame of the clip shown, as a picture in Comfy's input folder
    const f = A.clipOf(ref); if (!f) no(`${nameOf(ref)} has no take yet.`);
    const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = `/h3royale/sb/take/${A.P.id}/${f}`;
    await new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = () => bad(new Error("That take can't be played here.")); });
    const t = at === "last" ? v.duration - 1 / FPS : at === "first" || at == null ? 0 : num(at, "at");
    if (t > 0) await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(v.duration - 0.5 / FPS, t + 0.5 / FPS); });
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); v.removeAttribute("src"); v.load();
    return A.upload(new File([blob], `frame_${uid()}.png`, { type: "image/png" }));
  }

  const HAVE = { models: "unets", samplers: "samplers", schedulers: "schedulers" };
  const FIND = { find: "part of a name, to list only those" };
  // ---- the commands: { say, takes: {argument: what it is}, group, film: false (needs none open), now: true (isn't made to wait its turn), run }
  const DO = {
    help: { group: "Finding out", film: false, now: true, say: "This list. With about: one thing's settings.", takes: { about: "film, settings, shot, bridge, card, bar, a kind of card, or a command" }, run: (q) => help(q.about) },
    film: { group: "Finding out", say: "The open film: its settings, cards and timeline, and each clip's state and takes.", takes: { what: 'only this: "shot 2", "bridge 2" or a card' }, run: async (q) => { if (!q.what) return filmOut(); const b = block(q.what); await A.replanNow(); return b ? blockOut(b.ref) : cardOut(card(q.what)); } },
    sent: { group: "Finding out", say: "What it is sent: the full prompt H3 gets for a clip, the files with it, and the parts the page wrote, by name.", takes: { what: '"shot 2" or "bridge 2"' }, run: async (q) => {
      const ref = refAt(q.what); await A.replanNow(); if (A.plan.error) no(A.plan.error);
      const C = A.compile(), p = A.plan.pieces[A.plan.refs.indexOf(ref)] || {}, by = {}, open = [];
      for (const ch of (p.marked || "").split(/(\ue000[\ue100-\ue17f]*\ue001|\ue002)/)) {
        if (ch[0] === "\ue000") open.push({ id: [...ch.slice(1, -1)].map((x) => String.fromCharCode(x.charCodeAt(0) - 0xE100)).join(""), t: "" }); else if (ch === "\ue002") { const x = open.pop(); if (x && !/^(words|card:|move:|prompt)/.test(x.id)) by[x.id] = x.t.replace(/[\ue003]/g, "").trim(); if (x && open.length) open[open.length - 1].t += x.t; } else if (open.length) open[open.length - 1].t += ch; }
      return { prompt: p.prompt, files: (p.media || []).map((m) => { const k = /^picture_(\d+)$/.exec(m); return k ? { [m]: A.refFile(C.pics[+k[1] - 1]) } : m; }), page_text: by }; } },
    files: { group: "Finding out", film: false, now: true, say: "The files in Comfy's input folder, newest first. A file from elsewhere goes in with Comfy's own POST /upload/image (form field image, any kind of file), and its name there is what a card takes. from output: Comfy's output folder; use copies one of those in.", takes: { kind: "picture, video or sound", from: "input or output", use: "a file of the output folder, to copy into the input folder", ...FIND }, run: async (q) => {
      const kind = q.kind || "picture", from = q.use ? "output" : q.from || "input";
      if (q.use) { const i = q.use.lastIndexOf("/"), r = await fetch(`/view?type=output&filename=${encodeURIComponent(q.use.slice(i + 1))}&subfolder=${encodeURIComponent(i < 0 ? "" : q.use.slice(0, i))}`); if (!r.ok) no(`There is no ${q.use} in the output folder.`); const b = await r.blob(); return { file: await A.upload(new File([b], q.use.replace(/[\\/]/g, "_"), { type: b.type })) }; }
      return some((await A.getJSON(`/h3royale/files?where=${from}&kind=${kind}`)).map((x) => x.file), q.find); } },
    have: { group: "Finding out", film: false, now: true, say: "What is installed or saved here.", takes: { what: "models, loras, samplers, schedulers, luts, refmods, templates or cards (the library's)", ...FIND }, run: async (q) => {
      const pn = await A.panelInfo(), w = q.what;
      if (w === "loras") return some((pn.loras || []).filter((x) => x && x !== "none"), q.find);
      if (w === "luts") return some((await A.lutList()).map((x) => ({ file: x.file, name: x.name, kind: x.kind })), q.find);
      if (w === "refmods") { await A.readMods(); return some(A.mods().map((m) => ({ name: m.name, look: !!m.look, voice: !!m.voice })), q.find); }
      if (w === "templates") return Object.keys(await A.templates());
      if (w === "cards") return some(Object.values(await A.readLib()).map((e) => ({ card: e.name, kind: kindOf(e), variants: e.cards.filter((x) => x.of).map((x) => x.name) })), q.find);
      const f = { models: "model", samplers: "sampler_name", schedulers: "scheduler" }[w]; if (!f) no("what is models, loras, samplers, schedulers, luts, refmods, templates or cards.");
      return some((pn.fields.find((x) => x.key === f) || {}).opts || [], q.find); } },

    films: { group: "The film", film: false, now: true, say: "Every film, the last one changed first.", takes: FIND, run: async (q) => some((await A.listProjects()).map((p) => ({ film: p.name, id: p.id, shots: p.shots, ...(A.P && p.id === A.P.id ? { open: true } : {}) })), q.find) },
    new: { group: "The film", film: false, say: "Starts a film and opens it.", takes: { name: "its title", "...": "any of the film's settings (help about film)" }, run: async ({ do: _, film: _f, ...v }) => {
      idle(); if (A.unsaved()) no("The open film has changes that aren't saved, and saving by itself is off in Settings.");
      if (!await A.newProject()) no("The open film couldn't be left."); opened = true; A.P.agent = "made"; if (Object.keys(v).length) await setFilm(v); await A.saveNow(); return { film: A.P.name, id: A.P.id }; } },
    open: { group: "The film", film: false, say: "Opens a film.", takes: { film: "its name or id" }, run: async (q) => {
      const all = await A.listProjects(), n = String(q.film || "").toLowerCase(), f = all.find((p) => p.id === q.film) || all.find((p) => p.name.toLowerCase() === n); if (!f) no(`There is no film called ${JSON.stringify(q.film)}. films lists them.`);
      if (!(opened && A.P && A.P.id === f.id)) { if (A.unsaved()) no("The open film has changes that aren't saved, and saving by itself is off in Settings."); if (!await A.openProject(f.id)) no("It couldn't be opened."); opened = true; } return filmOut(); } },
    set: { group: "The film", say: "Changes the settings of one thing: only those given.", takes: { what: '"film", "shot 2", "bridge 2", a card\'s name, or a bar\'s id', "...": "its settings (help about shot, bridge, card, bar, film)", "from, to": 'a bar: its first and last block, "shot 2"', name: "a card: its new name" }, run: async ({ do: _, film: _f, what, ...v }) => {
      if (/^film$/i.test(what)) { await setFilm(v); return filmOut(); }
      const b = block(what || ""); if (b) { await change(() => write(b.join ? BRIDGE : SHOT, b.b, b.ref, v, b.join ? "A bridge" : "A shot")); return blockOut(b.ref); }
      const u = bar(what); if (u) { const { from, to, ...w } = v; await change(() => { if (from) u.a = refAt(from); if (to) u.b = refAt(to); if (A.blockList().indexOf(u.a) > A.blockList().indexOf(u.b)) no("A bar's first block comes before its last."); write(BAR[cardOf(u.card).kind] || [], u, null, w, "This bar"); }); return A.P.uses.includes(u) ? barOut(u) : { bar: null }; }
      const c = card(what), { name, ...w } = v, info = await probed(c, w);
      await change(() => { if (name) rename(c, name); if (info) Object.assign(c, { t0: 0, t1: 0 }, info); cardWrite(c, w); }); return cardOut(c); } },
    undo: { group: "The film", say: "Takes back the last change. Takes stay.", run: async () => { if (!A.undos()) no("Nothing to take back."); A.undoOne(); return filmOut(); } },

    add_card: { group: "Cards", say: "A card: something that stays the same from shot to shot. It is on no shot until it is put there or named in a prompt.", takes: { kind: Object.keys(KSAY).join(", "), name: "one plain word", variant_of: "a card: the same one looking different, called parent.name", "...": "its settings (help about its kind)" }, run: async ({ do: _, film: _f, kind, name, variant_of, ...v }) => {
      const of = variant_of ? A.baseOf(card(variant_of)) : null, k = of ? of.kind : one(kind, KINDS, "kind"); if (of && !A.isSubject(of)) no("A character, a place or a thing can have variants."); if (!name) no("A card has a name.");
      const c = { id: uid(), kind: k, name: "", pics: [], is: "", keep: "", of: of ? of.id : null, voice: null, voiceNote: "" }, info = await probed(c, v);
      await change(() => { A.P.cards.push(c); rename(c, name); if (info) Object.assign(c, { t0: 0, t1: 0 }, info); cardWrite(c, v); }); return cardOut(c); } },
    put: { group: "Cards", say: "Puts a card on shots and bridges. A look of a card that is already there gives way to this one, unless beside is true. A sound starts where it is put and plays to its end. A single shot takes the length of a video put on it.", takes: { card: "its name", on: '"shot 2", "bridge 2", "shots 1-3" (with the bridges between), "all", or a list', beside: "true: both looks of a card are there", cover: "a video: true adds shots and bridges until all of it is used", "shot_seconds, bridge_seconds": "with cover: how long those are", "...": "what it is for there (help about bar)" }, run: async ({ do: _, film: _f, card: n, on, beside, cover, shot_seconds, bridge_seconds, ...v }) => {
      const c = card(n), refs = blocks(on); if (A.isFile(c) && !c.file && !A.isMod(c)) no("This card has no file yet.");
      const us = await change(() => { const got = putOn(c, refs, v, beside); if (cover) { if (c.kind !== "video") no("cover is for a video."); const near = (l, s, d) => (has(s) ? l.reduce((m, x) => (Math.abs(x - fr(s)) < Math.abs(m - fr(s)) ? x : m)) : d); A.coverVideo(got[0], { shot: near(A.GRID, shot_seconds, 243), bridge: near(A.BRIDGES, bridge_seconds, 63), first: refs.length === 1 && A.coverFirst(blockOf(refs[0])) }); } return got; });
      return { bars: us.filter((u) => A.P.uses.includes(u)).map(barOut), on: A.blockList().filter((r) => A.usesOn(r, c.id).length).map(nameOf) }; } },
    take_off: { group: "Cards", say: "Takes a card off shots and bridges.", takes: { card: "its name", on: "where, as for put. Left out: everywhere" }, run: async (q) => { const c = card(q.card), refs = q.on ? blocks(q.on) : null; await change(() => { if (!refs || A.isFile(c)) A.P.uses = A.P.uses.filter((u) => u.card !== c.id || (refs && !refs.some((r) => A.usesOn(r, c.id).includes(u)))); else for (const r of refs) A.rebar(r, A.usesOn(r, c.id)); }); return { on: A.blockList().filter((r) => A.usesOn(r, c.id).length).map(nameOf) }; } },
    load_card: { group: "Cards", say: "A card from the library, with its variants, into this film.", takes: { card: "its name (have cards)" }, run: async (q) => { const e = Object.values(await A.readLib()).find((x) => x.name.toLowerCase() === String(q.card).toLowerCase()); if (!e) no(`There is no ${q.card} in the library.`); await keepCopy(); return cardOut(cardOf(A.loadFromLib(e))); } },
    save_card: { group: "Cards", say: "Saves a card and its variants in the library, for any film.", takes: { card: "its name" }, run: async (q) => { const c = card(q.card), b = A.baseOf(c); if ((await A.readLib())[`${b.kind}:${b.name}`]) no(`The library has a ${b.name} already.`); if (!await A.saveToLib(c)) no(A.status().text); return { saved: b.name }; } },
    draw_place: { group: "Cards", say: "Renders four pictures of a place from a description, to choose from. A card with pictures that is named in it is in the pictures.", takes: { card: "the place", description: "text. Left out: four more of the last one", wait: "seconds to wait for it" }, run: async (q) => { idle(); const c = card(q.card); if (c.kind !== "place") no("Only a place's picture can be made here."); await keepCopy(); if (q.description) A.edit(() => { c.drawWords = String(q.description); }); if (!A.oneLine(c.drawWords)) no("description says what the place is."); A.makePics([c], { more: !q.description }); began(); await waited(q); return { ...progress(), pictures: A.drawsOf(c).map((d, k) => ({ picture: k + 1, see: A.drawURL(c, d) })) }; } },
    pick_place: { group: "Cards", say: "Puts one of the pictures made for a place on its card.", takes: { card: "the place", picture: "its number" }, run: async (q) => { const c = card(q.card), d = A.drawsOf(c)[num(q.picture, "picture") - 1]; if (!d) no(`${cardName(c)} has ${A.drawsOf(c).length} pictures to choose from.`); await A.pickDraw(c, d); return cardOut(c); } },

    add_shot: { group: "Shots and bridges", say: "A new shot. A card that is on it and on the shot before is on the bridge between them too.", takes: { after: "the number of the shot it goes after, 0 for the start. Left out: at the end", joined_by: '"bridge" or "cut", to the shot before it', bridge: "{the bridge's settings}", cards: "the cards on it", "...": "its settings (help about shot)" }, run: async ({ do: _, film: _f, after, joined_by, bridge: jv, cards, ...v }) => {
      const cs = list(cards).map((n) => card(n)); let sh;
      await change(() => {
        const P = A.P, k = after == null ? P.shots.length : Math.max(0, Math.min(P.shots.length, Math.round(num(after, "after")))), was = A.barsBefore(), kind = joined_by ? one(joined_by, { bridge: "flow", cut: "cut" }, "joined_by") : A.joinsAs() === "cut" ? "cut" : "flow";
        sh = A.newShot(); const prev = P.shots[k - 1], end = k === P.shots.length;
        if (!end && prev) { sh.join = prev.join; prev.join = A.newJoin(); } else if (!end) sh.join.kind = kind; else if (P.loop && prev) { sh.join = prev.join; prev.join = A.newJoin(); }
        P.shots.splice(k, 0, sh); if (prev) prev.join.kind = kind; A.derive();
        A.barsAfter(was, null, null);
        if (end && P.mv && A.songUse()) A.songUse().b = sref(sh);
        const { prompt, ...rest } = v; write(SHOT, sh, sref(sh), rest, "A shot");
        for (const c of cs) putOn(c, [sref(sh)], {});
        for (const [c, n] of A.filmNames()) A.filmOn(c, n, [...(prev && kind === "flow" ? [jref(prev)] : []), sref(sh)]);
        if (prompt != null) text(sh, sref(sh), prompt);
        if (prev && kind === "flow") for (const c of A.barred(sref(sh))) if (!A.isFile(c) && A.usesOn(sref(prev), c.id).length && !A.usesOn(jref(prev), c.id).length) { A.putOn(c, jref(prev), A.saysOf(A.usesOn(sref(prev), c.id)[0])); A.joinBars(c.id); }
        if (jv) { if (!prev) no("There is no shot before it to join."); write(BRIDGE, prev.join, jref(prev), jv, "A bridge"); }
      });
      const k = A.P.shots.indexOf(sh); return { ...(k ? { before: blockOut(jref(A.P.shots[k - 1])) } : {}), ...blockOut(sref(sh)) }; } },
    move: { group: "Shots and bridges", say: "Moves shots, with their takes and cards.", takes: { shots: "their numbers", after: "the number of the shot they go after, 0 for the start" }, run: async (q) => { const ids = list(q.shots).map((n) => shotNo(n).id), t = Math.round(num(q.after, "after")); await keepCopy(); const why = await A.moveShots(ids, t); if (why) no(why); return filmOut(); } },
    copy: { group: "Shots and bridges", say: "Copies shots, with their cards and takes.", takes: { shots: "their numbers", after: "the number of the shot the copy goes after" }, run: async (q) => { const c = A.clipOfShots(list(q.shots).map((n) => shotNo(n).id)); await keepCopy(); const why = await A.pasteClip(c, Math.round(num(q.after, "after"))); if (why) no(why); return filmOut(); } },
    remove: { group: "Shots and bridges", say: "Takes a shot, a card with its variants, or a bar out of the film. Its takes' files stay until the film is deleted by hand.", takes: { what: '"shot 2", a card\'s name, or a bar\'s id' }, run: async (q) => {
      const b = block(q.what || ""); if (b && b.join) no('Set its type to "cut" to have no bridge there.');
      if (b) { await keepCopy(); let why = await A.deleteShots([b.b.id]); const left = A.sel.type === "shot" ? A.sel.ids.map((r) => r.slice(2)).filter((id) => { const s = A.P.shots.find((x) => x.id === id); return s && A.isBlank(s) && s.gap; }) : []; if (!why && left.length) why = await A.deleteShots(left); if (why) no(why); return filmOut(); }
      const u = bar(q.what); if (u) { await change(() => { A.P.uses = A.P.uses.filter((x) => x !== u); }); return { removed: q.what }; }
      const c = card(q.what); await change(() => { A.P.cards = A.P.cards.filter((x) => x !== c && x.of !== c.id); A.P.uses = A.P.uses.filter((x) => cardOf(x.card)); }); return { removed: q.what }; } },
    music_video: { group: "Shots and bridges", say: "A film with a song: lays shots and bridges along the whole song, each ending just ahead of a sung line, with the characters on all of them and the places taking turns. Timed lyrics are looked up by artist and title, or given.", takes: { song: `${FILE}, or the sound card that is the song`, artist: "", title: "", lyrics: "timed lyrics (.lrc), or plain lines to put in place of the words that are there", move_lyrics: "seconds later, or earlier with a minus. Left out: found by listening", sung_by: "characters", longest_clip: "2 to 15 seconds", joined_by: "bridge or cut", in_every_clip: "the words every shot and bridge starts with", make: "false: only the song and its lyrics, no shots", replace: "true: in place of the shots there" }, run: musicVideo },

    render: { group: "Making it", say: "Renders what isn't rendered as it is now. A clip that hasn't changed comes back from the cache. With what: that clip, and for a bridge the shots beside it if they aren't rendered.", takes: { what: 'one clip: "shot 2" or "bridge 2". Left out: the film', takes: "that many new takes of it: the same words on another seed each", wait: "seconds to wait for it. Left out: answers at once" }, run: async (q) => {
      idle(); if (!q.what) await A.render(); else if (has(q.takes)) { const ref = refAt(q.what); A.rollTakes(ref, Math.max(1, Math.min(10, Math.round(num(q.takes, "takes")))), true); } else await A.render(refAt(q.what)); began(); return waited(q); } },
    status: { group: "Making it", now: true, say: "How far the render is.", takes: { wait: "seconds to wait for it to end" }, run: waited },
    stop: { group: "Making it", now: true, say: "Stops this film's render.", run: async () => { await A.stopJob(); return progress(); } },
    pick: { group: "Making it", say: "Shows another take of a clip. Its words, seed and settings come back with it.", takes: { what: '"shot 2" or "bridge 2"', take: "its number" }, run: async (q) => { const ref = refAt(q.what), t = A.takesOf(ref)[num(q.take, "take") - 1]; if (!t) no(`${nameOf(ref)} has ${A.takesOf(ref).length} takes.`); await keepCopy(); A.pickTake(ref, t); await A.replanNow(); return blockOut(ref); } },
    frame: { group: "Making it", say: "Use this frame: a frame of the take shown, as a picture in Comfy's input folder. see is where it can be looked at.", takes: { what: '"shot 2" or "bridge 2"', at: '"first", "last" or seconds into it', to_card: "a card: the picture is added to it" }, run: async (q) => { const f = await grab(refAt(q.what), q.at); if (q.to_card) { const c = card(q.to_card); await change(() => { c.pics = c.kind === "picture" ? [f] : [...(c.pics || []), f]; }); } return { file: f, see: A.viewURL(f) }; } },
    upscale: { group: "Making it", say: "Upscales the takes shown, at the film's upscale settings. Everything has to be rendered first.", takes: { what: "one clip. Left out: every clip not upscaled yet", wait: "seconds to wait for it" }, run: async (q) => { idle(); await A.replanNow(); if (q.what) { const ref = refAt(q.what); if (A.finOf(ref)) no("It is upscaled."); if (!A.canFinish(A.scopeOf(ref))) no("Render it, and the clips its run brings along, first."); await A.finishOne(ref); } else { if (!A.canFinish(A.plan.refs)) no("Render every clip first."); if (!A.unfinished().length) no("Every clip is upscaled."); await A.finishAll(); } began(); return waited(q); } },
    print: { group: "Making it", say: "Print Film: puts the film together with everything done after rendering, and saves it as a file on Comfy's machine. Everything has to be rendered first.", takes: { wait: "seconds to wait for it" }, run: async (q) => {
      idle(); await A.replanNow(); if (A.plan.error) no(A.plan.error); const miss = A.plan.refs.filter((r) => A.stateOf(r) !== "ok"); if (miss.length) no(`Render these first: ${miss.map(nameOf).join(", ")}.`);
      printed = null; printing = true; A.printFilm().then((r) => { printed = r; }).finally(() => { printing = false; }); await new Promise((ok) => setTimeout(ok, 300)); return waited(q); } },
  };
  const some = (all, find) => { const f = String(find || "").toLowerCase(), hit = f ? all.filter((x) => JSON.stringify(x).toLowerCase().includes(f)) : all; return hit.length > 100 ? { list: hit.slice(0, 100), more: hit.length - 100 } : hit; };
  function rename(c, n) { c.name = A.oneWord(String(n).split(".").pop()); const free = A.freeName(c, false); if (free !== c.name || !c.name) { notes.push(`It is called ${free}: ${c.name ? `${c.name} is taken, or is a word the page uses itself` : "a name is one word of letters and numbers"}.`); c.name = free; } }
  async function setFilm({ settings, template, ...v }) {
    if (template) { if (!(await A.templates())[template]) no(`There is no template ${JSON.stringify(template)}. have templates lists them.`); await keepCopy(); await A.tplLoad(template); }
    if (settings) {
      const pn = await A.panelInfo(), was = await A.checkFilm(), S = {};
      for (const [k, x] of Object.entries(settings)) {
        const f = pn.fields.find((y) => y.key === k); if (!f || A.HIDE.has(k)) no(`There is no setting ${k}. help about settings lists them.`);
        if (f.t === "combo" && Array.isArray(f.opts) && !f.opts.includes(x)) no(`${k} can't be ${JSON.stringify(x)}. ${f.opts.length > 30 ? `have ${{ model: "models" }[k] || "..."} lists them.` : "It is one of: " + f.opts.join(", ") + "."}`);
        S[k] = f.t === "loras" ? list(x).map((l) => ({ ...JSON.parse(JSON.stringify(pn.lora_row)), ...l })) : f.t === "bool" ? !!x : f.t === "num" || f.t === "int" ? num(x, k) : x;
      }
      await change(() => { Object.assign(A.P.settings, S); }); const bad_ = await A.checkFilm(); if (bad_ && !was) { A.undoOne(true); no(bad_); }
    }
    if (Object.keys(v).length) await change(() => write(FILM, A.P, null, v, "The film"));
  }
  async function musicVideo(q) {
    idle(); let c = q.song && card(q.song, true); const P = A.P, made = q.make !== false;
    if (made && P.shots.some((s) => !A.isBlank(s)) && !q.replace) no("This film has shots. replace: true lays the song's in place of them.");
    if (!q.song) { c = A.songCardAny(); if (!c) no("song says which file."); }
    if (!c) { const info = await probed({ kind: "sound" }, { file: q.song }); await change(() => { c = { id: uid(), kind: "sound", name: "", pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "", file: q.song, t0: 0, t1: 0, ...info }; A.P.cards.push(c); rename(c, "tune"); }); }
    const singers = q.sung_by ? people(q.sung_by) : null;
    await change(() => { const S = A.theSong(); A.P.mv = true; S.card = c.id; for (const k of ["artist", "title"]) if (q[k]) S[k] = String(q[k]); if (singers) { const u = A.songBar(); if (u) u.who = singers; else S.who = singers; }
      const a = (S.auto = S.auto || {}); if (has(q.longest_clip)) a.max = num(q.longest_clip, "longest_clip"); if (q.joined_by) a.bridges = one(q.joined_by, { bridge: true, cut: false }, "joined_by"); if (has(q.in_every_clip)) a.every = String(q.in_every_clip); });
    let fresh = false;
    if (q.lyrics) { if (!A.takeLyrics(String(q.lyrics))) no(A.status().text || "Those lyrics can't be read."); fresh = true; }
    else if (q.title) { const r = await A.SONG.findLyrics(q.artist || "", q.title, +c.t1 || c.dur || 0); if (!r.pick) notes.push("No timed lyrics were found for that."); else { A.edit(() => { const S = A.theSong(); S.lines = A.SONG.parseLRC(r.pick.syncedLyrics); S.version = { id: r.pick.id, name: `${r.pick.artistName} – ${r.pick.trackName}`, dur: r.pick.duration }; S.offset = 0; }); fresh = true; } }
    if (has(q.move_lyrics)) A.edit(() => { A.theSong().offset = num(q.move_lyrics, "move_lyrics"); });
    else if (fresh) { const r = A.SONG.autoOffset(A.lyricLines(), await A.analysis(c)); if (r.sure) A.edit(() => { A.theSong().offset = +r.offset.toFixed(2); }); else notes.push("Where the singing starts couldn't be heard for sure, so the lyrics are at the times they came with."); }
    if (made) await A.makeFilm(true);
    return { lyrics: A.lyricLines().map((l) => [+(l.t + (+A.theSong().offset || 0)).toFixed(2), l.text]), ...(made ? await filmOut() : {}) };
  }
  async function help(about) {
    const a = String(about || "").trim().toLowerCase();
    if (!a) { const by = {}; for (const [k, d] of Object.entries(DO)) (by[d.group] = by[d.group] || {})[k] = d.say;
      return { how: 'POST {"do": a command, ...} here. A list of them is done in order, up to the first that is refused. help about a command or a thing says what it takes.', commands: by, things: { film: "The open film.", shot: "A clip of its own, 0.9 to 15.1 s, made from its words and the cards on it.", bridge: "What joins a shot to the next: a clip, or a cut. bridge 2 comes after shot 2.", card: `What stays the same from shot to shot. The kinds: ${Object.keys(KSAY).join(", ")}.`, bar: "Where a card is on the timeline, and what it is for there. A sound's or a video's has an id.", take: "One render of a clip. A clip keeps all of its takes and shows one." } }; }
    if (a === "film") return helpRows(FILM); if (a === "shot") return helpRows(SHOT); if (a === "bridge") return helpRows(BRIDGE);
    if (a === "card") return KSAY; if (a === "bar") return Object.fromEntries(Object.entries(BAR).map(([k, r]) => [kindOf({ kind: k }), helpRows(r)]));
    if (a === "settings") { const pn = await A.panelInfo(); return Object.fromEntries(pn.fields.filter((f) => !A.HIDE.has(f.key)).map((f) => [f.key, { is: [A.setLab(f), f.tip].filter(Boolean).join(". "), now: A.P ? A.P.settings[f.key] ?? f.default : f.default, ...(Array.isArray(f.opts) && f.t === "combo" && f.opts.length <= 30 ? { one_of: f.opts } : {}), ...(f.min != null ? { from: f.min, to: f.max } : {}) }])); }
    if (KINDS[a]) return { is: KSAY[kindOf({ kind: KINDS[a] })], settings: helpRows(CARD[KINDS[a]]), ...(BAR[KINDS[a]] ? { bar: helpRows(BAR[KINDS[a]]) } : {}) };
    if (DO[a]) return { is: DO[a].say, takes: DO[a].takes || {} };
    no(`help is about film, settings, shot, bridge, card, bar, a kind of card, or a command, not ${JSON.stringify(about)}.`);
  }

  // ---- one command after another, but for those that only look (now)
  let line = Promise.resolve(), opened = !A.hidden;   // opened: a hidden page has no film until it is told which
  async function doOne(q) {
    if (!q || typeof q !== "object" || !DO[q.do]) return { error: `There is no command ${JSON.stringify((q || {}).do)}. The commands: ${Object.keys(DO).join(", ")}.` };
    const d = DO[q.do];
    try {
      if (d.film !== false && (!opened || !A.P)) no("No film is open here. new starts one, open opens one.");
      notes = []; const got = await d.run(q), said = notes; notes = [];
      if (!d.now && A.hidden) await A.saveNow();
      return said.length ? (Array.isArray(got) ? { list: got, notes: said } : { ...got, notes: said }) : got;
    } catch (e) { return { error: e.message || String(e) }; }
  }
  async function run(q) {
    if (!Array.isArray(q)) { if (q && DO[q.do] && DO[q.do].now) return doOne(q); const p = line.then(() => doOne(q)); line = p.catch(() => {}); return p; }
    const p = line.then(async () => { const out = []; for (const x of q) { const r = await doOne(x); out.push(r); if (r && r.error) break; } return out; }); line = p.catch(() => {}); return p;
  }

  // ---- the page's line to the server: it says which film is open here, and what is asked of it comes in
  let ws = null, told = "";
  const here = (force) => { const now = JSON.stringify({ film: opened && A.P ? A.P.id : "", name: opened && A.P ? A.P.name : "" }); if (ws && ws.readyState === 1 && (force || now !== told)) { told = now; ws.send(now); } };
  const seen = () => { if (ws && ws.readyState === 1 && !document.hidden) ws.send('{"seen":1}'); };
  function connect(wait = 1000) {
    try { ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/h3royale/agent/page${A.hidden ? "?hidden=1" : ""}`); } catch (e) { return; }
    ws.onopen = () => { wait = 1000; here(true); seen(); };
    ws.onclose = () => { if (!gone) setTimeout(() => connect(Math.min(30000, wait * 2)), wait); };
    ws.onmessage = async (m) => { const d = JSON.parse(m.data);
      if (d.leave) { await line; await A.saveNow(); ws.send(JSON.stringify({ id: d.id, answer: { ok: true } })); gone = true; A.letGoOfFilm(); setTimeout(() => { window.close(); location.replace("about:blank"); }, 100); return; }
      const answer = await run(d.ask); here(); if (ws && ws.readyState === 1) ws.send(JSON.stringify({ id: d.id, answer })); };
  }
  let gone = false;
  addEventListener("focus", seen); document.addEventListener("visibilitychange", seen);
  connect();
  // a film about to be opened here that a hidden page has open: that page saves it and closes first
  const claim = (id) => (A.hidden ? null : A.post("/h3royale/agent/claim", { film: id }).catch(() => null));
  return { run, here, claim };
};

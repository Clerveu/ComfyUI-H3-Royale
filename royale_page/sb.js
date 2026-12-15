// The storyboard page (royale_page/storyboard.html): a film as shots, joins and cards.
// The project is the master and is kept as data (one file in Comfy's user folder). The page writes the storyboard
// text from it (compile), asks the node pack what each piece would be sent (/h3royale/sb/plan), queues runs of the
// Royale node, and keeps a clip of every take a block gets (/h3royale/sb/keep).
// Every block has an id and its own seed; every setting of a block is a stored value, never implied.
(() => {
  "use strict";
  const FPS = 24, GRID = Array.from({ length: 21 }, (_, k) => 17 * (k + 1) + 5);   // the lengths H3 makes: 22 ... 362
  const PDIR = "h3_storyboard", TPL_FILE = "h3_royale_templates.json";
  const KINDS = [["person", "People"], ["place", "Places"], ["thing", "Things"], ["look", "Looks"], ["soundscape", "Soundscapes"], ["music", "Music (described)"]];
  const isWords = (c) => c.kind === "look" || c.kind === "soundscape" || c.kind === "music";   // a card that is only words
  // settings the page sets itself on every run, so they aren't on its settings page
  const OWN = new Set(["name", "seed", "arms", "seeds_per_arm", "mode", "shots", "_arms_view", "_seed_after"]);
  // not on the settings page: the page's own, and what every block says for itself (length, hold, seed)
  const HIDE = new Set([...OWN, "shot_seconds", "bridge_seconds", "bridge_hold", "same_seed"]);
  // settings that change no piece (so a block rendered before stays rendered)
  const FREE = new Set([...OWN, "sound", "volume", "frame_labels", "bridge_color"]);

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
  const secs = (f) => (f / FPS).toFixed(1) + " s";
  const oneLine = (t) => (t || "").replace(/\s*\n\s*/g, " ").trim();
  const hash = (v) => { let h = 2166136261; const s = JSON.stringify(v); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const viewURL = (name) => { const i = name.lastIndexOf("/"); return `/view?type=input&filename=${encodeURIComponent(name.slice(i + 1))}&subfolder=${encodeURIComponent(i < 0 ? "" : name.slice(0, i))}`; };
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
  let undo = [];
  let mode = "block";                 // the viewer: the selected block, or the film
  let panel = null;                   // the Royale box's own list of settings

  const sref = (sh) => "s:" + sh.id, jref = (sh) => "j:" + sh.id;
  const shotOf = (ref) => P.shots.find((s) => s.id === ref.slice(2));
  const blockOf = (ref) => { const s = shotOf(ref); return !s ? null : ref[0] === "s" ? s : s.join; };
  const takesOf = (ref) => P.takes[ref] || (P.takes[ref] = []);
  const picked = (ref) => takesOf(ref).find((t) => t.id === P.picks[ref]) || null;
  const cardOf = (id) => P.cards.find((c) => c.id === id);
  const cardName = (c) => { const b = c.of && cardOf(c.of); return b ? `${b.name}.${c.name}` : c.name; };
  const newJoin = () => ({ kind: "flow", frames: 73, text: "", seed: newSeed(), hin: 5, hout: 5, ends: "both" });
  const newShot = () => ({ id: uid(), frames: 124, text: "", seed: newSeed(), keystone: "film", join: newJoin() });

  function blank(settings) {
    return { v: 1, id: uid() + uid(), name: "Untitled film", edited: Date.now(), scene: "", settings: settings || {}, cards: [], uses: [], shots: [],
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
  function posMap() { const m = new Map(); P.shots.forEach((s, k) => { m.set(sref(s), 2 * k); if (k < P.shots.length - 1) m.set(jref(s), 2 * k + 1); }); return m; }
  function onAtRef(ref) {   // the cards on a block, as the storyboard names them, in the order they are written
    const pos = posMap(), at = pos.get(ref);
    return at == null ? [] : orderedCards().filter((c) => P.uses.some((u) => u.card === c.id && pos.get(u.a) <= at && at <= pos.get(u.b)));
  }
  const onAt = (i) => (P.shots[i] ? onAtRef(sref(P.shots[i])) : []);
  // ---- speech. Words in quotation marks are spoken when a speaking word leads into them (or follows them), or when
  // they stand as a sentence of their own; not when a writing word does (writes "EXIT" on the door). What the page
  // decided is tinted in the box as it is typed, and a block's own say-so (b.said, by the quoted words) overrules it.
  const SAY = /\b(says?|said|asks?|asked|repl(?:y|ies|ied)|answers?|shouts?|yells?|whispers?|mutters?|murmurs?|mumbles?|calls(?: out)?|cries|screams?|sings?|adds?|continues?|announces?|declares?|exclaims?|tells?|states?|repeats?|snaps?|growls?|stammers?|begs?|pleads?|greets?|responds?|speaks?|laughs?|sighs?|groans?|chants?|recites?)\b/i;
  const NOT = /\b(writes?|written|wrote|writing|reads?|label(?:led|ed)|titled|called|named|spell(?:s|ed)?|printed|engraved|painted|carved|tattooed|nicknamed)\b/i;
  // a thing that carries words: what it "says" is writing, unless someone is named between it and the quote
  const THING = /\b(signs?|labels?|title|letters?|lettering|text|caption|banner|poster|placard|note|card|screen|tattoo|logo|headline|nickname|subtitle|graffiti)\b/i;
  const lastOf = (rx, t) => { let i = -1, x; const r = new RegExp(rx.source, "gi"); while ((x = r.exec(t))) i = x.index; return i; };
  const baseOf = (c) => (c.of ? cardOf(c.of) || c : c);
  function people(cards) { const out = []; for (const c of cards) if (c.kind === "person" && !out.includes(baseOf(c))) out.push(baseOf(c)); return out; }
  function quotes(b, cards) {   // every quoted stretch of a block's words: where, spoken or not, and by whom
    const text = b.text || "", ppl = people(cards), out = [], rx = /"([^"\n]+)"|“([^”\n]+)”/g;
    let m, prev = 0;
    while ((m = rx.exec(text))) {
      const inner = (m[1] || m[2]).trim(), a = m.index, z = a + m[0].length, before = text.slice(prev, a);
      const lead = before.slice(Math.max(...[".", "!", "?", "\n"].map((ch) => before.lastIndexOf(ch))) + 1);
      const after = text.slice(z, z + 40).split(/[.!?\n"“]/)[0];
      const say = lastOf(SAY, lead), thing = lastOf(THING, lead), o = (b.said || {})[inner] || {};
      const someone = new RegExp(`\\b(she|he|they${ppl.map((p) => "|" + p.name).join("")})\\b`, "i");
      const not = Math.max(lastOf(NOT, lead), thing >= 0 && !someone.test(lead.slice(thing)) ? lead.length : -1);
      const speech = o.speech != null ? o.speech : say > not || (say < 0 && not < 0 && (!lead.trim() || SAY.test(after)));
      let who = null;
      if (o.who) who = ppl.find((p) => p.id === o.who) || null;
      else {
        let at = -1;
        for (const p of ppl) { const i = lastOf(new RegExp(`\\b${p.name}\\b`), lead); if (i > at) { at = i; who = p; } }
        if (!who) who = ppl.find((p) => new RegExp(`\\b${p.name}\\b`, "i").test(after)) || (ppl.length === 1 ? ppl[0] : null);
      }
      out.push({ a, z, inner, speech, who, unsure: speech && !who && !o.who && ppl.length > 1 });
      prev = z;
    }
    return out;
  }
  function nameRx(cards) {
    const names = [...new Set(cards.filter((c) => !isWords(c)).map((c) => baseOf(c).name))].filter(Boolean).sort((a, b) => b.length - a.length);
    return names.length ? new RegExp(`(?<![{\\w.<])(${names.join("|")})(?![\\w}>])`, "gi") : null;
  }
  // A block's words as they are sent: a person's or place's name becomes its tag, and speech becomes H3's own form,
  // "<Subject 1> (S1) says, <d>[English] Hi.</d>", the speakers numbered in the order they first speak in the block.
  // "Her mouth stays closed; no one speaks." is not written by the page: it is for a copied recording with singing in it,
  // on a shot where no one should sing along, and comes back with that object (spec, section 18).
  const listed = (xs) => xs.reduce((t, x, i) => t + (i ? (i === xs.length - 1 ? " and " : ", ") : "") + x, "");
  // After a spoken line the page writes "She stops talking.", the owner's wording from dialogue shots that worked.
  const PRON = { she: ["She", "Her"], he: ["He", "His"], they: ["They", "Their"] };
  const pron = (p) => PRON[p.pron] || PRON.she;
  // info, when given, is told which cards on the block its words never name: info.unnamed
  function sendable(b, cards, info) {
    const text = b.text || "", rx = nameRx(cards), order = [], seen = new Set();
    const art = rx && new RegExp(`\\b(?:the|an?)\\s+(?=${rx.source})`, "gi");   // "the guitar" is sent as the tag alone
    const tag = (t) => (rx ? t.replace(art, "").replace(rx, (n) => { seen.add(n.toLowerCase()); return `{${n.toLowerCase()}}`; }) : t);
    const qs = quotes(b, cards), spoke = new Set();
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
        spoke.add(q.who); seen.add(q.who.name);
        if (!order.includes(q.who)) order.push(q.who);
        const me = `{${q.who.name}}`, sk = ` (S${order.indexOf(q.who) + 1})`;
        const cut = Math.max(...[".", "!", "?", "\n"].map((ch) => lead.lastIndexOf(ch))) + 1;
        let sent = lead.slice(cut);
        const i = sent.lastIndexOf(me);
        if (i >= 0) { const e = i + me.length; if (!/^ \(S\d+\)/.test(sent.slice(e))) sent = sent.slice(0, e) + sk + sent.slice(e); }
        else if (/\b(she|he|they)\b/i.test(sent)) sent = sent.replace(/\b(she|he|they)\b/i, me + sk);
        else if (!sent.trim()) sent += me + sk + " says";
        lead = lead.slice(0, cut) + sent;
      }
      lead = lead.replace(/\s+$/, "");
      out += lead + (/[\w)}]$/.test(lead) ? "," : "") + (lead ? " " : "") + `<d>[${(P.language || "English").trim()}] ${q.inner}${/[.!?]$/.test(q.inner) ? "" : "."}</d>`;
      // the line is closed off: "... stops talking." straight after it, or after the sentence it sits in
      if (!q.who) return;   // who stops isn't known
      const words = q.who.pron === "they" ? "They stop talking." : pron(q.who)[0] + " stops talking.", end = n + 1 < qs.length ? qs[n + 1].a : text.length;
      const tail = text.slice(q.z, end), dots = /^[.!?]*/.exec(tail)[0].length, rest = tail.slice(dots);
      const fresh = /^\s+[A-Z"“{]/.test(rest) || (rx && new RegExp(`^\\s+(?:${rx.source})`, "i").test(rest));   // a new sentence, or a card's name opening one
      if (!rest.trim() || fresh) { out += " " + words; at = q.z + dots; }
      else { const m = /[.!?](?=\s|$)/.exec(tail); if (m) stop = [q.z + m.index + 1, words]; }
    });
    out = (out + seg(at, text.length)).trim();
    // a card that is on the block and never named in its words: H3 is handed it and told nothing about it. A place
    // can only mean one thing, so the block is told it is set there; a person or a thing is flagged under the box
    const unnamed = [...new Set(cards.filter((c) => !isWords(c)).map(baseOf))].filter((c) => !seen.has(c.name));
    const places = unnamed.filter((c) => c.kind === "place");
    if (places.length) out = `The scene is set in ${listed(places.map((c) => `{${c.name}}`))}.` + (out ? " " + out : "");
    if (info) info.unnamed = unnamed;
    return out;
  }
  function tintHTML(b, cards) {   // the same words with what the page understood coloured in; laid behind the box
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;"), text = b.text || "", rx = nameRx(cards);
    const kind = new Map(cards.filter((c) => !isWords(c)).map((c) => [baseOf(c).name, c.kind]));
    const plain = (t) => (rx ? t.split(rx).map((x, k) => (k % 2 ? `<mark class="${kind.get(x.toLowerCase())}">${esc(x)}</mark>` : esc(x))).join("") : esc(t));
    let out = "", at = 0;
    for (const q of quotes(b, cards)) {
      out += plain(text.slice(at, q.a)) + (q.speech ? `<mark class="sp" data-who="${q.who ? esc(q.who.name) : q.unsure ? "who?" : "spoken"}">` : '<mark class="q">') + esc(text.slice(q.a, q.z)) + "</mark>";
      at = q.z;
    }
    return out + plain(text.slice(at)) + "\n ";
  }
  // opt.only: a set of shot numbers (from 0) to write, the rest left out; opt.solo: the block a run is for
  function compile(opt = {}) {
    const pics = [], num = new Map();
    for (const c of P.cards) if (!isWords(c)) for (const f of c.pics || []) if (!num.has(f)) { pics.push(f); num.set(f, pics.length); }
    const sounds = [], snum = new Map();   // voices: the loader's sounds, numbered in the order they come up
    for (const c of P.cards) if (c.kind === "person" && c.voice && !snum.has(c.voice)) { sounds.push(c.voice); snum.set(c.voice, sounds.length); }
    const head = [];
    for (const c of orderedCards()) {
      const nm = cardName(c);
      if (isWords(c)) { head.push(`${c.kind} ${nm}: ${oneLine(c.is)}`); continue; }
      const n = (c.pics || []).map((f) => num.get(f));
      head.push(`${c.kind} ${nm}:${n.length ? " image " + n.join(", ") : ""}`);
      if (oneLine(c.is)) head.push(`  is: ${oneLine(c.is)}`);
      if (oneLine(c.keep)) head.push(`  keep: ${oneLine(c.keep)}`);
      const voice = c.voice || (c.of && oneLine(c.voiceNote) && (cardOf(c.of) || {}).voice);   // a variant's note rides on its person's sample
      if (c.kind === "person" && voice) head.push(`  voice: audio ${snum.get(voice)}${oneLine(c.voiceNote) ? ", " + oneLine(c.voiceNote) : ""}`);
    }
    const lines = [], refs = [];
    let on = [], prev = -1;
    const step = (ref) => {   // the cards on a block, and what its line says to get there from the block before
      // one variant of a person or place at a time: of two on the same block, the one written last
      const all = onAtRef(ref), cards = all.filter((c, k) => !c.of || !all.slice(k + 1).some((x) => x.of === c.of)), want = cards.map(cardName), names = [];
      for (const o of [...on]) if (!want.includes(o) && on.includes(o)) { names.push("-" + o); on = on.filter((x) => x !== o && !x.startsWith(o + ".")); }
      for (const w of want) if (!on.includes(w)) { names.push(w); on = on.filter((x) => !x.startsWith(w.split(".")[0] + ".")); on.push(w); }
      return [cards, names.length ? " " + names.join(", ") : ""];
    };
    P.shots.forEach((sh, i) => {
      if (opt.only && !opt.only.has(i)) return;
      if (prev >= 0 && prev === i - 1) {
        const before = P.shots[prev], j = before.join;
        if (j.kind === "flow") {
          const tok = [`${j.frames}f`, `seed ${j.seed}`, `hold ${j.hin} ${j.hout}`];
          if (j.ends !== "both") tok.push(`hold ${j.ends}`);
          if (opt.solo === jref(before)) tok.push("solo");
          const [jcards, jnames] = step(jref(before));
          lines.push(`~ ${tok.join(" ")}${jnames}\n${sendable(j, jcards)}`.trim());
          refs.push(jref(before));
        }
      }
      const [cards, names] = step(sref(sh));
      const tok = [`${sh.frames}f`, `seed ${sh.seed}`];
      if (refs.length && sh.keystone !== "film") tok.push(`keystone ${sh.keystone}`);
      if (opt.solo === sref(sh)) tok.push("solo");
      lines.push(`> ${tok.join(" ")}${names}\n${sendable(sh, cards)}`.trim());
      refs.push(sref(sh));
      prev = i;
    });
    const media = pics.map((file) => ({ kind: "picture", file, name: file.split("/").pop(), enabled: true }))
      .concat(sounds.map((file) => ({ kind: "audio", file, name: file.split("/").pop(), enabled: true })));
    return { sounds, prompt: (P.scene || "").trim() || layoutText(), storyboard: (head.length ? head.join("\n") + "\n\n" : "") + lines.join("\n\n"), media, pics, refs };
  }
  // H3's own six sections, written by the page unless the film has a layout of its own (the Whole film window).
  // The slots are filled per block by the node: the kind of job, the looks, soundscape and music that are on.
  const layoutText = () => ["subject_definitions:", "", "summary:", `{task} ${oneLine(P.about)}`.trim(), "", "retention_analysis:", "", "detailed_description:", "{look}", "[Shot 1] {beat}",
                            "", "overall_soundscape:", "{soundscape}", "", "non_diegetic_music:", "{music}"].join("\n");
  function namesOf(refs) { let s = 0, b = 0; return refs.map((r) => (r[0] === "s" ? `shot ${++s}` : `bridge ${++b}`)); }

  // ---------------------------------------------------------------- what each block would be sent, and whether it is rendered
  let planTimer = 0, planSeq = 0;
  function replan() { clearTimeout(planTimer); planTimer = setTimeout(replanNow, 250); }
  async function replanNow() {
    clearTimeout(planTimer);
    const seq = ++planSeq, C = compile();
    if (!C.refs.length) { plan = { pieces: [], refs: [], notes: [], error: null }; sigs = new Map(); drawStates(); return; }
    let r;
    try { r = await post("/h3royale/sb/plan", { storyboard: C.storyboard, prompt: C.prompt, pictures: C.pics.length, sounds: C.sounds.length, seed: 1 }); }
    catch (e) { r = { error: "couldn't ask what each block is sent: " + e.message }; }
    if (seq !== planSeq) return;
    plan = { pieces: r.pieces || [], refs: C.refs, notes: r.notes || [], error: r.error || null, pics: C.pics, sounds: C.sounds };
    sigs = new Map();
    if (!plan.error) {
      const S = hash(Object.entries(P.settings).filter(([k]) => !FREE.has(k)).sort());
      const still = /\{still/.test(C.prompt + C.storyboard);
      const first = C.refs[0];
      const own = (k) => { const p = plan.pieces[k]; return [p.prompt, (p.media || []).map((m) => (/^picture_(\d+)$/.test(m) ? C.pics[+m.slice(8) - 1] : /^sound_(\d+)$/.test(m) ? C.sounds[+m.slice(6) - 1] : m)), p.frames, p.seed, p.hold, p.ends, S]; };
      C.refs.forEach((ref, k) => { if (ref[0] === "s") {
        const sh = shotOf(ref), key = k > 0 && (sh.keystone === "on" || (sh.keystone === "film" && P.settings.keystone));
        sigs.set(ref, hash([own(k), k === 0, (key || still) && k > 0 ? sigs.get(first) : 0]));
      } });
      C.refs.forEach((ref, k) => { if (ref[0] === "j") sigs.set(ref, hash([own(k), sigs.get(C.refs[k - 1]), sigs.get(C.refs[k + 1])])); });
    }
    drawStates();
  }
  function stateOf(ref) {
    if (job && job.busy.has(ref)) return "busy";
    if (!takesOf(ref).length) return "new";
    const t = picked(ref);
    return t && sigs.has(ref) && t.sig === sigs.get(ref) ? "ok" : "need";
  }
  const STATE = { ok: ["rendered", "ok"], need: ["needs rendering", "need"], new: ["not rendered yet", "need"], busy: ["rendering", "busy"] };
  const filmSig = () => hash(plan.refs.map((r) => sigs.get(r)));

  // ---------------------------------------------------------------- saving, undo
  let saveTimer = 0;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700); }
  async function saveNow() {
    clearTimeout(saveTimer);
    if (!P) return;
    P.edited = Date.now();
    try { await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${P.id}.json`)}?overwrite=true`, { method: "POST", body: JSON.stringify(P) }); }
    catch (e) { say("Couldn't save this film: " + e.message, true); }
  }
  const snap = () => { undo.push(JSON.stringify({ ...P, takes: null, picks: null, film: null })); if (undo.length > 100) undo.shift(); };
  function edit(fn) { snap(); fn(); tidy(); changed(); draw(); }
  function changed() { save(); replan(); }
  function undoOne() {
    if (!undo.length) return;
    const was = JSON.parse(undo.pop());
    P = Object.assign(was, { takes: P.takes, picks: P.picks, film: P.film });
    sel = { type: null, ids: [] };
    changed(); draw();
  }
  function tidy() {   // card bars follow the blocks they sit on
    P.shots.forEach((s) => { if (!s.join) s.join = newJoin(); });
    const pos = posMap(), has = (id) => pos.has("s:" + id);
    for (const u of P.uses) {
      // a film from before joins could hold cards: a bar that ended on a shot also covered the flow after it
      if (!String(u.a).includes(":")) u.a = "s:" + u.a;
      if (!String(u.b).includes(":")) { const sh = P.shots.find((x) => x.id === u.b); u.b = sh && pos.has(jref(sh)) && sh.join.kind === "flow" ? jref(sh) : "s:" + u.b; }
      for (const k of ["a", "b"]) if (!pos.has(u[k]) && u[k][0] === "j" && has(u[k].slice(2))) u[k] = "s:" + u[k].slice(2);   // the last shot has no join after it
    }
    P.uses = P.uses.filter((u) => cardOf(u.card) && pos.has(u.a) && pos.has(u.b));
    for (const u of P.uses) if (pos.get(u.a) > pos.get(u.b)) [u.a, u.b] = [u.b, u.a];
    for (const c of P.cards) {   // two bars of one card that touch are one bar
      const mine = P.uses.filter((u) => u.card === c.id).sort((x, y) => pos.get(x.a) - pos.get(y.a));
      for (let k = 1; k < mine.length; k++) {
        const a = mine[k - 1], b = mine[k];
        if (pos.get(b.a) <= pos.get(a.b) + 1) { if (pos.get(b.b) > pos.get(a.b)) a.b = b.b; P.uses.splice(P.uses.indexOf(b), 1); mine.splice(k--, 1); }
      }
    }
    P.cards = P.cards.filter((c) => !c.of || cardOf(c.of));
  }
  function say(text, bad) { const s = $("#status"); s.textContent = text || ""; s.className = "sm " + (bad ? "bad" : "dim"); s.title = text || ""; }

  // ---------------------------------------------------------------- drawing
  function draw() { drawBin(); drawTimeline(); drawInspector(); drawViewer(); $("#pname").value = P.name; }
  function drawStates() {
    for (const b of document.querySelectorAll(".blk[data-ref]")) {
      const st = stateOf(b.dataset.ref), dot = $(".dot", b);
      if (dot) dot.className = "dot " + (st === "need" ? "" : st), dot.title = STATE[st][0];
    }
    const st = $("#insp .state");
    if (st && sel.ids.length === 1 && (sel.type === "shot" || sel.type === "join")) {
      const [w, c] = STATE[stateOf(sel.ids[0])]; st.textContent = w; st.className = "state " + c;
    }
    const sent = $("#sent"); if (sent && sent.open) fillSent();
    const need = plan.refs.filter((r) => stateOf(r) !== "ok").length;
    $("#bAll").disabled = !!job || !plan.refs.length || !need;
    $("#bAll").textContent = need && plan.refs.length ? `Render what needs it (${need})` : "Render what needs it";
    $("#bFilm").disabled = !P.film;
    $("#bStop").style.display = job ? "" : "none";
    const tot = plan.pieces.length ? null : 0;
    let frames = 0;
    P.shots.forEach((s, i) => { frames += s.frames; const j = s.join; if (i < P.shots.length - 1 && j.kind === "flow") frames += Math.max(0, j.frames - j.hin - j.hout - (j.hin === 22 ? 17 : 0)); });
    $("#tlinfo").textContent = P.shots.length ? `${P.shots.length} shot${P.shots.length > 1 ? "s" : ""} · about ${secs(frames)}` + (plan.error ? "" : plan.notes.length ? ` · ${plan.notes.length} note${plan.notes.length > 1 ? "s" : ""}` : "") : "";
    $("#tlinfo").title = plan.notes.join("\n");
    if (plan.error && !job) say(plan.error, true); else if (!job && $("#status").classList.contains("bad") && !plan.error) say("");
    void tot;
  }

  // ---- the bin
  function drawBin() {
    const bin = $("#bin"); bin.textContent = "";
    for (const [kind, title] of KINDS) {
      bin.append(el("div", { class: "binhead" }, el("span", { text: title }), el("button", { text: "+", title: "Add", onclick: () => addCard(kind) })));
      for (const c of orderedCards().filter((c) => c.kind === kind)) {
        const pic = (c.pics || [])[0] || (c.of && (cardOf(c.of).pics || [])[0]);
        const d = el("div", { class: `card ${kind}${c.of ? " variant" : ""}${sel.type === "card" && sel.ids[0] === c.id ? " sel" : ""}`, draggable: "true", title: "Drag onto a shot to put it there" },
          isWords(c) ? null : pic ? el("img", { src: viewURL(pic), draggable: "false" }) : el("div", { class: "noimg", text: "no pic" }),
          el("div", { class: "nm", text: c.name || "(no name)" }));
        d.onclick = () => select("card", c.id);
        d.ondragstart = (e) => { e.dataTransfer.setData("text/h3card", c.id); e.dataTransfer.effectAllowed = "copy"; dragCard = c.id; };
        d.ondragend = () => { dragCard = null; };
        bin.append(d);
      }
    }
    if (!P.cards.length) bin.append(el("div", { class: "dim sm", style: "margin-top:14px", text: "Everything a shot can have is made here once, then dragged onto the shots it is in: who, where, which things, how it looks, how it sounds." }));
  }
  let dragCard = null;
  function addCard(kind, of) {
    edit(() => {
      const base = { soundscape: "sounds", music: "score" }[kind] || kind; let n = 1, name = of ? "variant" : base + 1;
      const taken = (nm) => P.cards.some((c) => c.name === nm && (c.of || null) === (of || null));   // a name is one card's, whatever its kind
      while (taken(name)) name = (of ? "variant" : base) + ++n;
      const c = { id: uid(), kind, name, pics: [], is: "", keep: "", of: of || null, voice: null, voiceNote: "" };
      P.cards.push(c); sel = { type: "card", ids: [c.id] };
    });
    const nm = $("#insp input[data-k=name]"); if (nm) { nm.focus(); nm.select(); }
  }
  function addUse(cardId, shotIds) {   // onto shots: each unbroken run is one bar, and it runs on over the flow after its last shot
    const idx = new Map(P.shots.map((s, k) => [s.id, k]));
    const ks = shotIds.map((id) => idx.get(id)).filter((k) => k != null).sort((a, b) => a - b);
    if (!ks.length) return;
    const end = (k) => (k < P.shots.length - 1 && P.shots[k].join.kind === "flow" ? jref(P.shots[k]) : sref(P.shots[k]));
    edit(() => {
      let a = ks[0];
      for (let k = 0; k < ks.length; k++) if (k === ks.length - 1 || ks[k + 1] !== ks[k] + 1) { P.uses.push({ id: uid(), card: cardId, a: sref(P.shots[a]), b: end(ks[k]) }); a = ks[k + 1]; }
    });
  }
  const addUseAt = (cardId, ref) => edit(() => { P.uses.push({ id: uid(), card: cardId, a: ref, b: ref }); });   // onto one join

  // ---- the timeline
  function layout() {
    const z = P.zoom, items = []; let x = 0, f = 0;
    P.shots.forEach((sh, i) => {
      const w = Math.max(46, sh.frames / FPS * z);
      items.push({ ref: sref(sh), kind: "shot", x, w, sh, i, at: f }); x += w; f += sh.frames;
      if (i < P.shots.length - 1) {
        const j = sh.join, add = j.kind === "flow" ? Math.max(0, j.frames - j.hin - j.hout - (j.hin === 22 ? 17 : 0)) : 0;
        const jw = j.kind === "flow" ? Math.max(34, add / FPS * z) : 18;
        items.push({ ref: jref(sh), kind: "join", x, w: jw, sh, i }); x += jw; f += add;
      }
    });
    return { items, width: x };
  }
  function drawTimeline() {
    const L = layout(), track = $("#track"), ruler = $("#ruler"), lanes = $("#lanes");
    track.textContent = ""; ruler.textContent = ""; lanes.textContent = ""; $("#gridmarks").textContent = "";
    $("#tlin").style.width = L.width + 140 + "px";
    for (const it of L.items) {
      const st = stateOf(it.ref), isSel = (sel.type === it.kind) && sel.ids.includes(it.ref);
      let b;
      if (it.kind === "shot") {
        ruler.append(el("i", { style: `left:${it.x}px`, text: secs(it.at) }));
        b = el("div", { class: "blk" + (isSel ? " sel" : ""), "data-ref": it.ref, style: `left:${it.x}px;width:${it.w - 2}px` },
          el("div", { class: "t", text: `${it.i + 1} · ${secs(it.sh.frames)}` }), el("div", { class: "w", text: it.sh.text || "" }),
          el("div", { class: "dot " + (st === "need" ? "" : st), title: STATE[st][0] }), el("div", { class: "edge", title: "Drag for length" }));
        shotPointer(b, it);
        b.ondragover = (e) => { if (dragCard) { e.preventDefault(); b.classList.add("over"); } };
        b.ondragleave = () => b.classList.remove("over");
        b.ondrop = (e) => { e.preventDefault(); b.classList.remove("over"); const id = e.dataTransfer.getData("text/h3card") || dragCard; if (!id) return;
          addUse(id, sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids.map((r) => r.slice(2)) : [it.sh.id]); };
      } else {
        const j = it.sh.join;
        b = el("div", { class: `blk join${j.kind === "cut" ? " cut" : ""}${isSel ? " sel" : ""}`, "data-ref": it.ref, style: `left:${it.x}px;width:${it.w - 2}px`, title: j.kind === "cut" ? "A cut. Click to change it" : "A flow from one shot into the next. Click to change it" },
          el("div", { class: "t", text: j.kind === "cut" ? "" : it.w > 60 ? `flow ${secs(j.frames)}` : "~" }),
          j.kind === "flow" ? el("div", { class: "w", text: j.text || "" }) : null,
          j.kind === "flow" ? el("div", { class: "dot " + (st === "need" ? "" : st), title: STATE[st][0] }) : null);
        b.onclick = (e) => select("join", it.ref, e.shiftKey);
        if (j.kind === "flow") {   // a card can go on a flow by itself: someone who arrives or leaves during it
          b.ondragover = (e) => { if (dragCard) { e.preventDefault(); b.classList.add("over"); } };
          b.ondragleave = () => b.classList.remove("over");
          b.ondrop = (e) => { e.preventDefault(); b.classList.remove("over"); const id = e.dataTransfer.getData("text/h3card") || dragCard; if (id) addUseAt(id, it.ref); };
        }
      }
      track.append(b);
    }
    track.append(el("div", { id: "dropmark" }));
    track.append(el("button", { id: "add", style: `left:${L.width + 8}px`, text: "+ shot", onclick: addShot }));
    // lanes: one per kind of card in use; a bar per stretch of shots a card is on
    const at = new Map(L.items.map((i) => [i.ref, i]));
    for (const [kind, title] of KINDS) {
      const cards = orderedCards().filter((c) => c.kind === kind);
      if (!cards.length) continue;
      const lane = el("div", { class: "lane" }, el("div", { class: "ln", text: title }));
      for (const c of cards) {
        const mine = P.uses.filter((u) => u.card === c.id);
        if (!mine.length) continue;
        const row = el("div", { class: "rowl" });
        for (const u of mine) {
          const a = at.get(u.a), z = at.get(u.b); if (!a || !z) continue;
          const bar = el("div", { class: `bar ${kind}${sel.type === "use" && sel.ids[0] === u.id ? " sel" : ""}`, style: `left:${a.x}px;width:${z.x + z.w - a.x - 2}px`, title: "Drag an end to stretch it over more shots and joins" },
            el("div", { class: "h l" }), cardName(c), el("div", { class: "h r" }));
          bar.onclick = () => select("use", u.id);
          barPointer(bar, u, L);
          row.append(bar);
        }
        lane.append(row);
      }
      if (lane.children.length > 1) lanes.append(lane);
    }
    drawStates();
  }
  function blockAtX(L, x) {   // the shot or flow under a point of the timeline (the nearest one): where a bar's end can land
    const items = L.items.filter((i) => i.kind === "shot" || i.sh.join.kind === "flow"); let best = items[0];
    for (const it of items) if (x >= it.x) best = it;
    return best;
  }
  function tlX(e) { const r = $("#tlin").getBoundingClientRect(); return e.clientX - r.left; }
  function shotPointer(b, it) {
    b.onpointerdown = (e) => {
      if (e.button) return;
      const x0 = e.clientX, onEdge = e.target.classList.contains("edge");
      let moved = false, target = null;
      b.setPointerCapture(e.pointerId);
      if (onEdge) {
        const f0 = it.sh.frames, marks = $("#gridmarks"); let f = f0;
        for (const g of GRID) { const gx = it.x + Math.max(46, g / FPS * P.zoom); if (Math.abs(g - f0) <= 17 * 4) marks.append(el("i", { style: `left:${gx}px` })); }
        b.onpointermove = (m) => {
          f = nearestLen(f0 + (m.clientX - x0) / P.zoom * FPS); moved = moved || f !== f0;
          b.style.width = Math.max(46, f / FPS * P.zoom) - 2 + "px"; $(".t", b).textContent = `${it.i + 1} · ${secs(f)}`;
        };
        b.onpointerup = () => { b.onpointermove = b.onpointerup = null; marks.textContent = ""; if (moved && f !== f0) edit(() => { it.sh.frames = f; }); else drawTimeline(); };
        return;
      }
      const L = layout(), gaps = L.items.filter((i) => i.kind === "shot").map((i) => i.x).concat([L.width]);
      b.onpointermove = (m) => {
        if (!moved && Math.abs(m.clientX - x0) < 6) return;
        moved = true; b.classList.add("moving");
        const x = tlX(m); target = 0; gaps.forEach((g, k) => { if (Math.abs(g - x) < Math.abs(gaps[target] - x)) target = k; });
        const mark = $("#dropmark"); mark.style.display = "block"; mark.style.left = gaps[target] - 2 + "px";
      };
      b.onpointerup = (u) => {
        b.onpointermove = b.onpointerup = null; b.classList.remove("moving"); $("#dropmark").style.display = "none";
        if (!moved) { select("shot", it.ref, u.shiftKey); return; }
        const ids = sel.type === "shot" && sel.ids.includes(it.ref) ? sel.ids.map((r) => r.slice(2)) : [it.sh.id];
        const moving = P.shots.filter((s) => ids.includes(s.id));
        const before = P.shots.slice(0, target).filter((s) => !ids.includes(s.id)).length;
        const rest = P.shots.filter((s) => !ids.includes(s.id));
        const next = [...rest.slice(0, before), ...moving, ...rest.slice(before)];
        if (next.every((s, k) => s === P.shots[k])) { drawTimeline(); return; }
        edit(() => { P.shots = next; });
      };
    };
  }
  function barPointer(bar, u, L) {
    for (const h of bar.querySelectorAll(".h")) h.onpointerdown = (e) => {
      e.stopPropagation(); h.setPointerCapture(e.pointerId);
      const left = h.classList.contains("l"), was = JSON.stringify(P.uses); let did = false;
      h.onpointermove = (m) => {
        const s = blockAtX(L, tlX(m)); if (!s) return;
        const a = L.items.find((i) => i.ref === (left ? s.ref : u.a)), z = L.items.find((i) => i.ref === (left ? u.b : s.ref));
        if (!a || !z || a.x > z.x) return;
        if (left) u.a = s.ref; else u.b = s.ref;
        did = true; bar.style.left = a.x + "px"; bar.style.width = z.x + z.w - a.x - 2 + "px";
      };
      h.onpointerup = () => {
        h.onpointermove = h.onpointerup = null;
        if (!did || JSON.stringify(P.uses) === was) return;
        const now = JSON.stringify(P.uses); P.uses = JSON.parse(was); edit(() => { P.uses = JSON.parse(now); });
      };
    };
  }
  function addShot() {
    edit(() => {
      const last = P.shots[P.shots.length - 1], sh = newShot();
      if (last) sh.frames = last.frames;
      P.shots.push(sh);
      // a card that was on the last shot is on the new one too
      if (last) for (const u of P.uses) if (u.b === sref(last)) u.b = sref(sh);
      sel = { type: "shot", ids: [sref(sh)] }; mode = "block";
    });
    const t = $("#insp textarea"); if (t) t.focus();
  }
  function select(type, id, add) {
    if (add && sel.type === type) sel.ids = sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id];
    else sel = { type, ids: [id] };
    if (!sel.ids.length) sel.type = null;
    mode = "block";
    draw();
  }
  function removeSelected() {
    if (!sel.type) return;
    if (sel.type === "shot") {
      const ids = sel.ids.map((r) => r.slice(2));
      edit(() => {
        const was = posMap(), left = P.shots.filter((s) => !ids.includes(s.id)), uses = P.uses;
        P.shots = left;
        const now = [...posMap()].sort((x, y) => x[1] - y[1]).map(([r]) => r);
        for (const u of uses) {   // a bar that ended on a removed block ends on the nearest one left inside it
          const a = was.get(u.a), b = was.get(u.b), inside = now.filter((r) => was.has(r) && was.get(r) >= a && was.get(r) <= b);
          if (inside.length) { u.a = inside[0]; u.b = inside[inside.length - 1]; } else u.card = null;
        }
        sel = { type: null, ids: [] };
      });
    } else if (sel.type === "use") edit(() => { P.uses = P.uses.filter((u) => u.id !== sel.ids[0]); sel = { type: null, ids: [] }; });
    else if (sel.type === "join") edit(() => { for (const r of sel.ids) blockOf(r).kind = "cut"; });
    else if (sel.type === "card") {
      const c = cardOf(sel.ids[0]);
      if (c) ask(`Remove ${c.name} from this film?`, { yes: "Remove" }).then((yes) => { if (yes) edit(() => { P.cards = P.cards.filter((x) => x.id !== c.id && x.of !== c.id); sel = { type: null, ids: [] }; }); });
    }
  }

  // ---- the panel on the right
  function field(obj, key, tag, attrs) {   // an input that writes straight into the project; one undo step per visit
    const { live, ...rest } = attrs || {};
    const e = el(tag, Object.assign({ "data-k": key }, rest));
    e.value = obj[key] == null ? "" : obj[key];
    e.onfocus = () => snap();
    e.oninput = () => { obj[key] = e.type === "number" ? +e.value : e.value; changed(); if (live) live(); };
    return e;
  }
  function wordsBox(b, cards, attrs) {
    const back = el("div", { class: "back" }), ta = field(b, "text", "textarea", attrs), list = el("div", { class: "said" });
    const short = (t) => (t.length > 20 ? t.slice(0, 18) + "…" : t);
    const put = (inner, patch) => edit(() => { b.said = b.said || {}; b.said[inner] = Object.assign({}, b.said[inner], patch); });
    const paint = () => {
      back.innerHTML = tintHTML(b, cards); back.scrollTop = ta.scrollTop;
      list.textContent = "";
      const ppl = people(cards), info = {};
      sendable(b, cards, info);
      const lost = info.unnamed.filter((c) => c.kind !== "place"), set = info.unnamed.filter((c) => c.kind === "place");
      if (lost.length) list.append(el("div", { class: "sm warn", text: `${listed(lost.map((c) => c.name))} ${lost.length > 1 ? "are" : "is"} on this ${b.kind ? "join" : "shot"} but your words don't say ${lost.length > 1 ? "their names" : "the name"}, so H3 isn't told which part ${lost.length > 1 ? "they play" : "it plays"}. Write ${lost.map((c) => "“" + c.name + "”").join(", ")} where you mean ${lost.length > 1 ? "them" : "it"}.` }));
      if (set.length) list.append(el("div", { class: "sm dim", text: `${listed(set.map((c) => c.name))} isn't named in your words, so H3 is told the scene is set there.` }));
      for (const q of quotes(b, cards)) {
        if (!q.speech) { list.append(el("div", { class: "row sm" }, el("span", { class: "grow dim", text: `“${short(q.inner)}” is not spoken` }), el("button", { text: "It is spoken", onclick: () => put(q.inner, { speech: true }) }))); continue; }
        const who = el("select", { title: "Who says it" }, ...ppl.map((p) => el("option", { value: p.id, text: p.name })), el("option", { value: "none", text: ppl.length ? "no one on this shot" : "no one named" }));
        who.value = q.who ? q.who.id : "none"; who.onchange = () => put(q.inner, { who: who.value });
        list.append(el("div", { class: "row sm" }, who, el("span", { class: "grow" + (q.unsure ? " bad" : ""), text: (q.unsure ? "who says " : "says ") + `“${short(q.inner)}”` + (q.unsure ? "?" : "") }),
          el("button", { text: "Not spoken", title: "These words are not said aloud (writing on a sign, a title)", onclick: () => put(q.inner, { speech: false }) })));
      }
    };
    const typed = ta.oninput; ta.oninput = () => { typed(); paint(); };
    ta.onscroll = () => { back.scrollTop = ta.scrollTop; };
    paint();
    return [el("div", { class: "hl" }, back, ta), list];
  }
  function lenRow(b, lo) {
    const out = el("span", { text: `${secs(b.frames)} · ${b.frames} frames` });
    const step = (d) => edit(() => { const k = GRID.indexOf(nearestLen(b.frames)) + d; b.frames = GRID[Math.max(lo, Math.min(GRID.length - 1, k))]; });
    return el("div", { class: "len" }, el("button", { text: "−", onclick: () => step(-1) }), out, el("button", { text: "+", onclick: () => step(1) }));
  }
  function takesRow(ref) {
    const ts = takesOf(ref), row = el("div", { class: "takes" });
    ts.forEach((t, k) => row.append(el("button", { class: P.picks[ref] === t.id ? "on" : "", text: String(k + 1), title: "Show this take" + (t.sig === sigs.get(ref) ? "" : " (made from different words, length or settings)"),
      onclick: () => edit(() => { P.picks[ref] = t.id; const b = blockOf(ref); if (t.snap) Object.assign(b, t.snap); }) })));
    row.append(el("button", { text: "New take", title: "Another roll of the dice for this block. The takes it has are kept", onclick: () => edit(() => { blockOf(ref).seed = newSeed(); }) }));
    if (picked(ref) && ts.length) row.append(el("button", { text: "✕", title: "Delete the take shown", onclick: () => dropTake(ref) }));
    return row;
  }
  function dropTake(ref) {
    const t = picked(ref); if (!t) return;
    P.takes[ref] = takesOf(ref).filter((x) => x.id !== t.id);
    P.picks[ref] = (P.takes[ref][P.takes[ref].length - 1] || {}).id || null;
    post("/h3royale/sb/drop", { project: P.id, files: [t.file] }).catch(() => {});
    save(); draw();
  }
  function fillSent() {
    const pre = $("#sentpre"); if (!pre || sel.ids.length !== 1) return;
    const k = plan.refs.indexOf(sel.ids[0]), p = plan.pieces[k];
    if (plan.error) pre.textContent = plan.error;
    else if (!p) pre.textContent = sel.type === "join" ? "A cut sends nothing: the next shot simply starts." : "…";
    else {
      const pics = (p.media || []).filter((m) => /^picture_/.test(m)).map((m, n) => `<Picture ${n + 1}> = ${(plan.pics[+m.slice(8) - 1] || m).split("/").pop()}`);
      const snds = (p.media || []).filter((m) => /^sound_/.test(m)).map((m) => `<Audio ${m.slice(6)}> = ${(plan.sounds[+m.slice(6) - 1] || m).split("/").pop()}`);
      pre.textContent = (pics.length ? pics.join("\n") + "\n" : "No pictures.\n") + (snds.length ? snds.join("\n") + "\n" : "") + "\n" + (p.prompt || "(no words)");
    }
  }
  function drawInspector() {
    const box = $("#insp"); box.textContent = "";
    const one = sel.ids.length === 1 ? sel.ids[0] : null;
    if (!sel.type) {
      box.append(el("h3", { text: P.shots.length ? "Nothing selected" : "A new film" }),
        el("p", { class: "dim", text: P.shots.length ? "Click a shot, a join or a card." : "Start with “+ shot” on the timeline below and say what happens in it." }));
      return;
    }
    if (sel.type === "shot" && !one) {
      box.append(el("h3", { text: `${sel.ids.length} shots` }), el("p", { class: "dim", text: "Drag a card onto one of them to put it on all of them. Delete removes them." }));
      return;
    }
    if (sel.type === "shot" || sel.type === "join") {
      const ref = one, b = blockOf(ref), sh = shotOf(ref); if (!b) return;
      const n = P.shots.indexOf(sh) + 1, isShot = sel.type === "shot", [w, c] = STATE[stateOf(ref)];
      box.append(el("h3", { text: isShot ? `Shot ${n}` : `Join after shot ${n}` }));
      if (!isShot) {
        box.append(el("div", { class: "seg", style: "margin:6px 0" },
          el("button", { class: b.kind === "flow" ? "on" : "", text: "Flow", title: "One shot runs into the next with no cut", onclick: () => edit(() => { b.kind = "flow"; }) }),
          el("button", { class: b.kind === "cut" ? "on" : "", text: "Cut", title: "The next shot simply starts", onclick: () => edit(() => { b.kind = "cut"; }) })));
        if (b.kind === "cut") return;
      }
      box.append(el("div", { class: "row", style: "margin:6px 0" }, el("span", { class: "state " + c, text: w }), el("span", { class: "grow" }),
        el("button", { class: "go", text: isShot ? "Render this shot" : "Render this join", disabled: !!job, onclick: () => render(ref) })));
      box.append(el("div", { class: "lab", text: "Length" }), lenRow(b, isShot ? 0 : 1));
      const cardsHere = onAtRef(ref);
      box.append(el("div", { class: "lab", text: isShot ? "What happens" : "What happens across the join" }),
        ...wordsBox(b, cardsHere, { placeholder: isShot ? "She walks to the end of the pier." : "Optional. What carries one shot into the next.", live: () => { const t = document.querySelector(`.blk[data-ref="${ref}"] .w`); if (t) t.textContent = b.text; } }));
      box.append(el("div", { class: "dim sm", style: "margin-top:6px", text: "Words in quotation marks after “says” are spoken. Coloured = understood: a card's name, a spoken line. If no one should talk, say so here: “sits quietly”, “in silence”." }));
      {
        const cards = cardsHere;
        box.append(el("div", { class: "lab", text: isShot ? "On this shot" : "On this join" }),
          el("div", { class: "sm " + (cards.length ? "" : "dim"), text: cards.length ? cards.map(cardName).join(", ") + ". Their names in the words mean them." : "No cards. Drag one here from the left, or stretch a bar over it." }));
      }
      box.append(el("div", { class: "lab", text: "Takes" }), takesRow(ref));
      const sent = el("details", { id: "sent" }, el("summary", { text: isShot ? "What this shot is sent" : "What this join is sent" }), el("pre", { class: "sent", id: "sentpre" }));
      sent.ontoggle = () => { if (sent.open) fillSent(); };
      box.append(sent);
      const more = el("details", {}, el("summary", { text: "More" }));
      more.append(el("div", { class: "lab", text: "Seed (this block's roll of the dice)" }), field(b, "seed", "input", { type: "number", min: 0 }));
      if (isShot && n > 1) {
        const k = el("select", {}, ...[["film", "as the film's settings say"], ["on", "on"], ["off", "off"]].map(([v, t]) => el("option", { value: v, text: t })));
        k.value = b.keystone; k.onchange = () => edit(() => { b.keystone = k.value; });
        more.append(el("div", { class: "lab", text: "Same opening as shot 1 (keystone)" }), k);
      }
      if (!isShot) {
        const hold = (key, label) => { const s = el("select", {}, el("option", { value: 5, text: "5 frames" }), el("option", { value: 22, text: "22 frames (carries pace)" })); s.value = b[key]; s.onchange = () => edit(() => { b[key] = +s.value; }); return [el("div", { class: "lab", text: label }), s]; };
        const ends = el("select", {}, ...[["both", "both shots"], ["start", "only the shot before (then a cut)"], ["end", "only the shot after (a cut in)"]].map(([v, t]) => el("option", { value: v, text: t })));
        ends.value = b.ends; ends.onchange = () => edit(() => { b.ends = ends.value; });
        more.append(...hold("hin", "How much of the shot before it holds"), ...hold("hout", "How much of the shot after it holds"), el("div", { class: "lab", text: "It holds on to" }), ends);
      }
      box.append(more);
      return;
    }
    const c = sel.type === "card" ? cardOf(one) : cardOf((P.uses.find((u) => u.id === one) || {}).card);
    if (!c) return;
    const kindName = { person: "Person", place: "Place", thing: "Thing", look: "Look", soundscape: "Soundscape", music: "Music" }[c.kind];
    box.append(el("h3", { text: c.of ? `${kindName}: a variant of ${cardOf(c.of).name}` : kindName }));
    if (sel.type === "use") box.append(el("div", { class: "row", style: "margin:6px 0" }, el("button", { text: "Take it off these shots", onclick: removeSelected })));
    const nm = field(c, "name", "input", { type: "text", live: () => { nm.value = c.name = nm.value.toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^[0-9_]+/, ""); drawBin(); drawTimeline(); } });
    nm.onblur = () => {
      const taken = (n) => !n || n.length < 2 || P.cards.some((x) => x !== c && x.name === n && (x.of || null) === (c.of || null));
      if (!taken(c.name)) return;
      let k = 2, base = c.name.length < 2 ? c.kind : c.name; while (taken(base + k)) k++;
      c.name = base + k; changed(); draw();
    };
    box.append(el("div", { class: "lab", text: "Name (one word" + (isWords(c) ? ")" : "; write it in a shot's words to mean this " + c.kind + ")") }), nm);
    if (isWords(c)) {
      const [lab, ph] = { look: ["The words it adds to every shot it is on", "cold blue light, wet boards, handheld"],
                          soundscape: ["What it sounds like wherever this is on. Sounds only: no voices, no speech", "gulls, wind, water against the posts"],
                          music: ["The music laid over the scene, in words. A shot with no music on it is told there is none", "slow solo piano, sparse"] }[c.kind];
      box.append(el("div", { class: "lab", text: lab }), field(c, "is", "textarea", { placeholder: ph }));
    } else {
      const pics = el("div", { class: "pics" });
      (c.pics || []).forEach((f, k) => pics.append(el("div", { class: "p" }, el("img", { src: viewURL(f) }), el("button", { text: "✕", title: "Remove this picture", onclick: () => edit(() => { c.pics.splice(k, 1); }) }))));
      pics.append(el("div", { class: "add", text: "+ picture", onclick: () => pickFiles(c) }));
      box.append(el("div", { class: "lab", text: c.of ? "Pictures (none = the same pictures)" : c.kind === "thing" ? "Pictures (none = its description is all it is)" : "Pictures" }), pics);
      box.append(el("div", { class: "lab", text: { person: "Who this is", place: "What this place is", thing: "What this is" }[c.kind] + (c.pics && c.pics.length ? " (with a picture, “a woman” is sent as “the woman”: it means the one shown)" : "") }),
        field(c, "is", "textarea", { style: "min-height:60px", placeholder: { person: "a woman in a red coat", place: "a wooden pier at dusk", thing: "a black electric guitar with white tribal graphics" }[c.kind] }));
      box.append(el("div", { class: "lab", text: "What to keep from the pictures" }), field(c, "keep", "input", { type: "text", style: "width:100%", placeholder: c.kind === "person" ? "her appearance and clothing" : "left empty: as shown" }));
      if (c.kind === "person" && !c.of) {   // for the sentences the page writes about them: "Her mouth stays closed", "He stops talking."
        const pr = el("select", {}, ...["she", "he", "they"].map((v) => el("option", { value: v, text: v })));
        pr.value = c.pron || "she"; pr.onchange = () => edit(() => { c.pron = pr.value; });
        box.append(el("div", { class: "lab", text: "The page writes of them as" }), pr);
      }
      if (c.kind === "person") {   // a voice: a sample, and anything to say about it. It goes along where they speak
        box.append(el("div", { class: "lab", text: c.of ? "Voice (none = the same voice)" : "Voice" }));
        if (c.voice) { const au = el("audio", { src: viewURL(c.voice), controls: true, style: "width:100%;height:32px" });
          box.append(el("div", { class: "row" }, el("div", { class: "grow" }, au), el("button", { text: "✕", title: "Remove the voice sample", onclick: () => edit(() => { c.voice = null; }) }))); }
        else box.append(el("div", { class: "row" }, el("button", { text: "+ voice sample", title: "A recording of this person talking. H3 is handed it in the shots where they speak", onclick: () => pickFiles(c, "voice") })));
        box.append(field(c, "voiceNote", "input", { type: "text", style: "width:100%;margin-top:5px", placeholder: "anything about it: hoarse, a Scottish accent, whispering" }));
      }
      if (!c.of) box.append(el("div", { class: "row", style: "margin-top:12px" }, el("button", { text: "+ variant", title: "The same " + c.kind + " looking different (soaked, in a coat, at night). It takes their place on the shots it is on", onclick: () => addCard(c.kind, c.id) })));
    }
    box.append(el("div", { class: "row", style: "margin-top:16px" }, el("button", { text: "Remove this card", onclick: () => { sel = { type: "card", ids: [c.id] }; removeSelected(); } })));
  }
  function pickFiles(c, what) {
    const inp = $("#file"); inp.value = "";
    inp.accept = what === "voice" ? "audio/*,video/*" : "image/*"; inp.multiple = what !== "voice";
    inp.onchange = async () => {
      const got = [];
      for (const f of inp.files) {
        const fd = new FormData(); fd.append("image", f, f.name); fd.append("subfolder", "storyboard"); fd.append("overwrite", "true");
        try { const r = await getJSON("/upload/image", { method: "POST", body: fd }); got.push((r.subfolder ? r.subfolder + "/" : "") + r.name); }
        catch (e) { say("Couldn't add " + f.name + ": " + e.message, true); }
      }
      if (got.length) edit(() => { if (what === "voice") c.voice = got[0]; else c.pics = [...(c.pics || []), ...got]; });
    };
    inp.click();
  }

  // ---- the viewer
  function drawViewer() {
    const v = $("#view"), takeURL = (f) => `/h3royale/sb/take/${P.id}/${f}`;
    const show = (src, cap, loop) => {
      let vid = $("video", v);
      if (!vid || vid.dataset.src !== src) { v.textContent = ""; vid = el("video", { src, controls: true, "data-src": src }); vid.loop = !!loop; v.append(vid, el("div", { class: "cap" })); }
      $(".cap", v).textContent = cap;
    };
    if (mode === "film" && P.film) { show(takeURL(P.film.file), P.film.sig === filmSig() ? "The film" : "The film as it was last rendered. It has changed since.", false); return; }
    const one = sel.ids.length === 1 && (sel.type === "shot" || sel.type === "join") ? sel.ids[0] : null;
    const t = one && picked(one);
    if (t) { const st = stateOf(one); show(takeURL(t.file), st === "ok" ? "" : st === "busy" ? "Rendering. This is the take from before." : "This take is from before your changes.", true); return; }
    v.textContent = "";
    const g = el("div", { id: "ghost" });
    if (one && sel.type === "join" && blockOf(one).kind === "cut") g.append(el("div", { text: "A cut: the next shot simply starts." }));
    else if (one) {
      const b = blockOf(one), cards = onAtRef(one);
      g.append(el("div", { text: "Not rendered yet" }), el("div", { class: "words", text: b.text || (sel.type === "shot" ? "(no words yet)" : "(no words: it carries one shot into the next)") }),
        el("div", { class: "pics" }, ...cards.flatMap((c) => (c.pics && c.pics.length ? c.pics : (c.of && cardOf(c.of).pics) || []).slice(0, 2).map((f) => el("img", { src: viewURL(f) })))));
    } else if (!P.shots.length) g.append(el("div", { text: "An empty film. Add a shot on the timeline below." }));
    else g.append(el("div", { text: one ? "Not rendered yet" : "Select a shot to see it here." }));
    v.append(g);
  }

  // ---------------------------------------------------------------- rendering
  async function render(ref) {
    if (job) return;
    await saveNow(); await replanNow();
    if (plan.error) { say(plan.error, true); return; }
    if (!plan.refs.length) return;
    const opt = {};
    if (ref) {
      const i = P.shots.indexOf(shotOf(ref));
      const needsFirst = P.settings.keystone || P.shots.some((s) => s.keystone === "on") || /\{still/.test(P.scene + P.shots.map((s) => s.text + s.join.text).join(""));
      if (needsFirst && i > 0) opt.only = new Set(ref[0] === "s" ? [0, i] : [0, i, i + 1]);   // these need shot 1 beside them
      else opt.solo = ref;
    }
    const C = compile(opt);
    const S = Object.assign({}, P.settings, { name: P.name || "Storyboard", seed: 1, seeds_per_arm: 1, arms: "", mode: "run", shots: 1, same_seed: false });
    const words = { prompt: C.prompt, storyboard: C.storyboard };
    const G = {
      "10": { class_type: "H3RoyaleWords", inputs: { words } },
      "20": { class_type: "MiniMaxH3MediaLoader", inputs: { media_state: JSON.stringify(C.media) } },
      "50": { class_type: "H3RollingRoyale", inputs: { prompt: ["10", 0], storyboard: ["10", 1], references: ["20", 0], settings: S } },
    };
    const canvas = { nodes: [{ id: 10, type: "H3RoyaleWords", widgets_values: [words] }, { id: 50, type: "H3RollingRoyale", inputs: [{ name: "prompt", link: 1 }], widgets_values: [S] }],
                     links: [[1, 10, 0, 50, 0, "STRING"]] };
    let pid;
    try { pid = (await post("/prompt", { prompt: G, extra_data: { extra_pnginfo: { workflow: canvas } } })).prompt_id; }
    catch (e) { say("Comfy didn't take it: " + e.message, true); return; }
    const want = ref ? (ref[0] === "j" ? [C.refs[C.refs.indexOf(ref) - 1], ref, C.refs[C.refs.indexOf(ref) + 1]] : [ref]) : C.refs;
    job = { pid, refs: C.refs, names: namesOf(C.refs), sigs: new Map(sigs), full: !ref, t0: Date.now(), run: null, film: filmSig(),
            busy: new Set(want.filter((r) => r && (r === ref || stateOf(r) !== "ok"))),
            snaps: new Map(C.refs.map((r) => { const b = blockOf(r); return [r, { seed: b.seed, frames: b.frames, text: b.text }]; })) };
    say("In Comfy's queue…");
    drawTimeline(); drawInspector();
    poll();
  }
  async function poll() {
    if (!job) return;
    const j = job;
    try {
      const h = (await getJSON(`/history/${j.pid}`))[j.pid];
      if (!j.run) { const r = (await getJSON("/h3royale/runs")).find((r) => r.status === "running"); if (r && Date.now() - j.t0 > 1500) j.run = r.id; }
      if (j.run && !h) {
        const man = await getJSON(`/h3royale/run/${j.run}/royale.json`);
        const take = ((man.arms || [])[0] || { takes: [] }).takes[0] || {}, ps = (take.progress || {}).pieces || [];
        const now = ps.find((p) => p.lo === "rendering" || p.hi === "rendering");
        const left = ps.filter((p) => p.lo === "waiting").length;
        if (ps.length) {
          j.busy = new Set(ps.filter((p) => p.lo === "waiting" || p.lo === "rendering").map((p) => j.refs[j.names.indexOf(p.name)]).filter(Boolean));
          say(now ? `Rendering ${now.name}` + (left ? `, ${left} more to go` : "") : left ? "Getting ready…" : "Putting it together…");
          drawStates();
        }
      }
      if (h) {
        const st = h.status || {}, err = (st.messages || []).find((m) => m[0] === "execution_error");
        const text = Object.values(h.outputs || {}).flatMap((o) => o.text || []).join("\n");
        if (err) return finish(j, err[1].exception_message || "It was refused.");
        if (st.completed !== undefined || text) return finish(j, null, text);
      }
    } catch (e) { /* Comfy busy or restarting: look again */ }
    setTimeout(poll, 1500);
  }
  async function finish(j, error, text) {
    const done = (msg, bad) => { job = null; say(msg, bad); save(); draw(); };
    if (error) return done(error.split("\n")[0].slice(0, 400), true);
    const m = /h3royale\?run=(\d{8}_\d{6})/.exec(text || "");
    if (!m) return done(st(text) || "The run ended without a result.", true);
    function st(t) { return (t || "").trim().split("\n")[0].slice(0, 300); }
    let take;
    try { const man = await getJSON(`/h3royale/run/${m[1]}/royale.json`); take = man.arms[0].takes[0]; } catch (e) { return done("The run finished, but its record couldn't be read: " + e.message, true); }
    if (take.status !== "done") return done(take.status === "stopped" ? "Stopped." : `The run ${take.status}: ${take.error || ""}`.slice(0, 400), take.status !== "stopped");
    say("Keeping the takes…");
    let made = 0;
    for (const p of take.pieces || []) {
      const ref = j.refs[j.names.indexOf(p.name)], b = ref && blockOf(ref), sig = j.sigs.get(ref);
      if (!b) continue;
      const have = takesOf(ref).find((t) => t.sig === sig);
      if (have) { P.picks[ref] = have.id; continue; }
      try {
        const r = await post("/h3royale/sb/keep", { project: P.id, name: `${ref.replace(":", "_")}_${uid()}`, run: m[1], file: take.file, start: p.start, frames: p.frames, cache: p.cache || [] });
        const t = { id: uid(), file: r.file, sig, at: Date.now(), snap: j.snaps.get(ref) };
        takesOf(ref).push(t); P.picks[ref] = t.id; made++;
      } catch (e) { return done("Rendered, but a take couldn't be kept: " + e.message, true); }
    }
    if (j.full) {
      try {
        const r = await post("/h3royale/sb/keep", { project: P.id, name: `film_${uid()}`, run: m[1], file: take.file, start: 0, frames: take.frames || 1, cache: [] });
        if (P.film) post("/h3royale/sb/drop", { project: P.id, files: [P.film.file] }).catch(() => {});
        P.film = { file: r.file, sig: j.film, run: m[1] };
        mode = "film";
      } catch (e) { /* the blocks are kept; the film can be rendered again from the cache */ }
    }
    done(`Done: ${take.rendered || 0} rendered` + (take.cached ? `, ${take.cached} from the cache` : "") + (made ? `, ${made} new take${made > 1 ? "s" : ""}` : "") + ".");
  }

  // ---------------------------------------------------------------- dialogs
  // A question asked in the page itself. The browser's own pop-ups (confirm, prompt, alert) can be switched off by the
  // person, for the page, after a few of them: from then on they answer "no" without showing, and a button that asks
  // first does nothing. -> true / false; with opts.value, the text typed or null; opts.only: just an OK
  let askEnd = null;
  function ask(text, opts = {}) {
    return new Promise((done) => {
      const v = $("#veil2"), d = $("#dlg2"); d.textContent = "";
      const inp = opts.value != null ? el("input", { type: "text", style: "width:100%" }) : null;
      const end = (r) => { askEnd = null; v.classList.remove("open"); done(r); };
      askEnd = () => end(inp ? null : false);
      d.append(el("p", { text, style: "margin:0 0 12px;white-space:pre-wrap" }), inp, el("div", { class: "row", style: "margin-top:14px" }, el("span", { class: "grow" }),
        opts.only ? null : el("button", { text: opts.no || "Cancel", onclick: () => end(inp ? null : false) }), el("button", { class: "go", text: opts.yes || "OK", onclick: () => end(inp ? inp.value : true) })));
      v.classList.add("open");
      if (inp) { inp.value = opts.value; inp.focus(); inp.select(); inp.onkeydown = (e) => { if (e.key === "Enter") end(inp.value); }; } else d.querySelector("button.go").focus();
    });
  }
  function dialog(...kids) { const d = $("#dlg"); d.textContent = ""; d.append(...kids); $("#veil").classList.add("open"); return d; }
  const closeDialog = () => $("#veil").classList.remove("open");
  $("#veil").onpointerdown = (e) => { if (e.target.id === "veil") closeDialog(); };

  async function templates() {
    try { const r = await fetch(`/api/userdata/${TPL_FILE}`, { cache: "no-store" }); return r.ok ? (await r.json()).templates || {} : {}; } catch (e) { return {}; }
  }
  async function sceneDialog() {
    const tpl = await templates(), names = Object.keys(tpl).filter((n) => (tpl[n].prompt || "").trim());
    const one = (key, attrs) => { const i = el("input", Object.assign({ type: "text" }, attrs)); i.value = P[key] || ""; i.onfocus = () => snap(); i.oninput = () => { P[key] = i.value; changed(); }; return i; };
    const ta = el("textarea", { style: "min-height:260px", placeholder: "Empty: the page writes H3's layout for you (its six sections, with every shot's cards, words, looks, soundscape and music in their places)." });
    ta.value = P.scene || ""; ta.onfocus = () => snap(); ta.oninput = () => { P.scene = ta.value; changed(); };
    const pick = el("select", {}, el("option", { value: "", text: "Start from a saved prompt…" }), ...names.map((n) => el("option", { value: n, text: n })));
    pick.onchange = async () => { const n = pick.value; pick.value = ""; if (n && (!ta.value.trim() || await ask("Replace the layout with the saved one?", { yes: "Replace" }))) { snap(); ta.value = P.scene = tpl[n].prompt; changed(); } };
    const own = el("details", {}, el("summary", { text: "Write the layout yourself" }),
      el("p", { class: "dim sm", text: "For a prompt you already trust, or H3's format by hand. Whatever is here is sent as written, with each shot's words where {beat} is; {look}, {soundscape}, {music} and {task} are filled in where you put them. Empty it to go back to the page's own." }),
      ta, el("div", { class: "row", style: "margin-top:8px" }, el("button", { text: "Start from the page's layout", onclick: () => { snap(); ta.value = P.scene = layoutText(); changed(); } }), names.length ? pick : null,
        el("span", { class: "grow" }), el("button", { text: "Empty it", onclick: () => { snap(); ta.value = P.scene = ""; changed(); } })));
    own.open = !!(P.scene || "").trim();
    dialog(el("h2", { text: "The whole film" }),
      el("div", { class: "lab", text: "What this film is, in a sentence (optional; it opens every shot's prompt)" }), one("about", { style: "width:100%", placeholder: "A woman waits on a pier at night." }),
      el("div", { class: "lab", text: "Spoken lines are in" }), one("language", { style: "width:160px" }),
      el("p", { class: "dim sm", style: "margin-top:10px", text: "After a spoken line the page adds “She stops talking.” If no one should talk in a shot, say so in the shot's own words (“sits quietly”, “in silence”), or give them something to do that makes a sound. Avoid “does not speak”." }),
      own, el("div", { class: "row", style: "margin-top:14px" }, el("span", { class: "grow" }), el("button", { text: "Done", onclick: closeDialog })));
  }
  function textDialog() {
    const C = compile(), ta = el("textarea", {});
    ta.value = C.storyboard;
    const sc = el("textarea", { style: "min-height:90px", readonly: true }); sc.value = C.prompt;
    dialog(el("h2", { text: "This film as text" }),
      el("p", { class: "dim sm", text: "The storyboard this film is written out as. Paste another one here and open it to replace the shots, joins and cards (pictures stay with cards of the same name; takes stay with this film)." }),
      ta, C.prompt ? el("div", { class: "lab", text: "The prompt every shot's words go into" }) : null, C.prompt ? sc : null,
      el("div", { class: "row", style: "margin-top:10px" }, el("button", { text: "Copy", onclick: () => navigator.clipboard.writeText(ta.value) }), el("span", { class: "grow" }),
        el("button", { text: "Open this text", onclick: () => openText(ta.value) }), el("button", { text: "Close", onclick: closeDialog })));
  }
  const OWN_WORDS = /\s*(?:(?:Her|His|Their) mouth stays closed; no one speaks\.|Neither of them speaks\.|(?:She|He) stops talking\.|They stop talking\.|(?:\{[\w.]+\}(?:(?:, | and )\{[\w.]+\})* keep their mouths closed|\{[\w.]+\}'s mouth stays closed)(?:; no one speaks)?\.|No one speaks\.|No dialogue, narration or voice of any kind is heard\.|(?:\{[\w.]+\}|The speaker) stops talking\.)/g;
  const unsent = (t, byName) => (t || "").replace(OWN_WORDS, "").replace(/<d>\[[^\]]*\]\s*(.*?)<\/d>/g, '"$1"').replace(/ \(S\d+\)/g, "")
    .replace(/\{([a-z][a-z0-9_.]*)\}/gi, (m0, n) => (byName.has(n.toLowerCase()) ? n.split(".")[0] : m0));
  async function openText(text) {
    let r;
    try { r = await post("/h3royale/sb/read", { text }); } catch (e) { r = { error: e.message }; }
    if (r.error) { await ask(r.error, { only: true }); return; }
    const pieces = r.pieces || [];
    if (!pieces.length) { await ask("There is no shot in that text. A shot starts with > on a line.", { only: true }); return; }
    edit(() => {
      const old = new Map(P.cards.map((c) => [cardName(c), c])), cards = [], byName = new Map();
      for (const [name, c] of Object.entries(r.cards || {})) {
        if (!KINDS.some(([k]) => k === c.kind)) continue;
        const [base, variant] = name.split("."), was = old.get(name), parent = variant ? byName.get(base) : null;
        const card = { id: was ? was.id : uid(), kind: c.kind, name: variant && parent ? variant : name.replace(".", "_"), pics: was ? was.pics : [], is: c.desc || "", keep: c.keep || "", of: parent ? parent.id : null,
                       voice: was ? was.voice || null : null, voiceNote: c.voice_note || "" };
        cards.push(card); byName.set(name, card);
      }
      const shots = []; let on = [], runs = new Map(); const uses = [];
      for (const p of pieces) {
        const frames = nearestLen(p.frames || Math.round((p.seconds || (p.kind === "shot" ? 5 : 3)) * FPS));
        if (p.kind === "bridge") {
          const last = shots[shots.length - 1]; if (!last) continue;
          Object.assign(last.join, { kind: "flow", frames, quiet: new RegExp(OWN_WORDS.source).test(p.text || ""), text: unsent(p.text, byName), seed: p.seed || newSeed(), hin: p.hold ? p.hold[0] : 5, hout: p.hold ? p.hold[2] : 5, ends: p.ends || "both" });
          last.flowed = true;
        } else {
          const prev = shots[shots.length - 1]; if (prev && !prev.flowed) prev.join.kind = "cut";
          const sh = Object.assign(newShot(), { frames, quiet: new RegExp(OWN_WORDS.source).test(p.text || ""), text: unsent(p.text, byName), seed: p.seed || newSeed(),
                                                keystone: p.keystone === true ? "on" : p.keystone === false ? "off" : "film" });
          shots.push(sh);
        }
        const here = p.kind === "bridge" ? jref(shots[shots.length - 1]) : sref(shots[shots.length - 1]);
        for (const [name, put] of p.cards || []) {
          if (put) { on = on.filter((o) => o === name || !o.startsWith(name.split(".")[0] + ".")); if (!on.includes(name)) on.push(name); }
          else on = on.filter((o) => o !== name && !o.startsWith(name + "."));
        }
        for (const [name] of [...runs]) if (!on.includes(name)) runs.delete(name);
        for (const name of on) { const c = byName.get(name); if (!c) continue; if (runs.has(name)) runs.get(name).b = here; else { const u = { id: uid(), card: c.id, a: here, b: here }; uses.push(u); runs.set(name, u); } }
      }
      shots.forEach((s) => delete s.flowed);
      P.cards = cards; P.shots = shots; P.uses = uses; sel = { type: null, ids: [] };
    });
    closeDialog();
    if ((r.notes || []).length) say(r.notes[0]);
  }

  // ---- films
  async function listProjects() {
    const r = await fetch(`/api/userdata?dir=${PDIR}`, { cache: "no-store" });
    if (!r.ok) return [];
    const ids = (await r.json()).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    const all = await Promise.all(ids.map((id) => getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`).then((p) => ({ id, name: p.name || "Untitled film", edited: p.edited || 0, shots: (p.shots || []).length }), () => null)));
    return all.filter(Boolean).sort((a, b) => b.edited - a.edited);
  }
  async function openProject(id) {
    await saveNow();
    let p;
    try { p = await getJSON(`/api/userdata/${encodeURIComponent(`${PDIR}/${id}.json`)}`); } catch (e) { return false; }
    P = Object.assign(blank(), p); undo = []; sel = { type: null, ids: [] }; mode = "block"; job = null; tidy();
    localStorage.setItem("h3sb.project", P.id);
    say(""); draw(); replan();
    return true;
  }
  async function newProject(fromTemplate) {
    await saveNow();
    const def = await defaults();
    let S = null;
    if (fromTemplate) S = (await templates())[fromTemplate];
    P = blank(Object.assign({}, def, S ? S.settings : await lastSettings()));
    if (S && (S.prompt || "").trim() && await ask("Use those saved settings' prompt as this film's own layout too?", { yes: "Use it", no: "No" })) P.scene = S.prompt;
    undo = []; sel = { type: null, ids: [] }; mode = "block"; job = null;
    localStorage.setItem("h3sb.project", P.id);
    say(""); draw(); replan(); save();
  }
  async function lastSettings() {   // what the last run was made with
    try { const rows = await getJSON("/h3royale/runs"); for (const r of rows.slice(0, 5)) { const d = await getJSON(`/h3royale/run/${r.id}/open`); if (d.settings) return d.settings; } } catch (e) {}
    return {};
  }
  async function projectsDialog() {
    const [list, tpl] = await Promise.all([listProjects(), templates()]);
    const from = el("select", {}, el("option", { value: "", text: "the last run's settings" }), ...Object.keys(tpl).map((n) => el("option", { value: n, text: "saved settings: " + n })));
    const rows = el("div", { class: "plist" });
    for (const p of list) rows.append(el("div", { class: "it" },
      el("div", { class: "grow", onclick: async () => { await openProject(p.id); closeDialog(); } }, el("b", { text: p.name }), el("span", { class: "dim sm", text: `  ${p.shots} shot${p.shots === 1 ? "" : "s"} · ${new Date(p.edited).toLocaleString()}` + (p.id === P.id ? " · open" : "") })),
      el("button", { text: "Delete", onclick: async () => {
        if (!await ask(`Delete “${p.name}” and the takes kept for it?`, { yes: "Delete" })) return;
        const open = p.id === P.id;
        if (open) { clearTimeout(saveTimer); P = null; }   // or the film would be saved straight back
        try {
          const r = await fetch(`/api/userdata/${encodeURIComponent(`${PDIR}/${p.id}.json`)}`, { method: "DELETE" });
          if (!r.ok && r.status !== 404) throw new Error(r.status);
          await post("/h3royale/sb/drop", { project: p.id, all: true }).catch(() => {});
        } catch (e) { say("Couldn't delete that film: " + e.message, true); }
        if (open) { const rest = (await listProjects().catch(() => [])).filter((x) => x.id !== p.id); if (!(rest.length && await openProject(rest[0].id))) await newProject(""); }
        projectsDialog();
      } })));
    dialog(el("h2", { text: "Films" }), rows,
      el("div", { class: "row", style: "margin-top:14px" }, el("button", { class: "go", text: "New film", onclick: async () => { await newProject(from.value); closeDialog(); } }), el("span", { class: "dim sm", text: "starting from" }), from,
        el("span", { class: "grow" }), el("button", { text: "Close", onclick: closeDialog })));
  }

  // ---------------------------------------------------------------- this film's settings: drawn from the Royale box's own list
  async function panelInfo() {
    if (!panel) panel = (await getJSON("/api/object_info/H3RollingRoyale")).H3RollingRoyale.input.required.settings[1].panel;
    return panel;
  }
  async function defaults() { const p = await panelInfo(), d = {}; for (const f of p.fields) d[f.key] = JSON.parse(JSON.stringify(f.default)); return d; }
  async function drawSettings() {
    const pn = await panelInfo(), S = P.settings, body = $("#setbody"); body.textContent = "";
    const set = (k, v, redraw) => { snap(); S[k] = v; changed(); if (redraw) drawSettings(); };
    const num = (v, f, on) => { const i = el("input", { type: "number", min: f.min, max: f.max, step: f.step || (f.t === "int" ? 1 : "any") }); i.value = v == null ? "" : v; i.onchange = () => on(i.value === "" ? "" : +i.value); return i; };
    const sel_ = (v, opts, on) => { const s = el("select", {}, ...[...new Set([...(opts || []), v])].filter((o) => o != null).map((o) => el("option", { value: o, text: o }))); s.value = v; s.onchange = () => on(s.value); return s; };
    const jsonBox = (f, rows) => { const t = el("textarea", { rows: rows || 3, style: "min-height:0" }); t.value = typeof S[f.key] === "string" ? S[f.key] : JSON.stringify(S[f.key] ?? f.default, null, 1);
      t.onchange = () => { if (f.t === "arms") return set(f.key, t.value); try { set(f.key, JSON.parse(t.value || "null") ?? f.default); t.classList.remove("bad"); } catch (e) { t.classList.add("bad"); say("That isn't valid: " + e.message, true); } }; return t; };
    const shown = (f) => Object.entries(f.when || {}).every(([k, v]) => S[k] === v) && !Object.entries(f.unless || {}).some(([k, v]) => S[k] === v);
    for (const [g, title] of pn.groups) {
      const fs = pn.fields.filter((f) => f.group === g && !HIDE.has(f.key) && shown(f));
      if (!fs.length) continue;
      const box = el("div", { class: "sgrp" }, el("h4", { text: title }));
      for (const f of fs) {
        const v = S[f.key] === undefined ? f.default : S[f.key], c = el("div", { class: "c" });
        if (f.t === "combo") c.append(sel_(v, f.opts, (x) => set(f.key, x, true)));
        else if (f.t === "bool") { const i = el("input", { type: "checkbox" }); i.checked = !!v; i.onchange = () => set(f.key, i.checked, true); c.append(i); }
        else if (f.t === "num" || f.t === "int" || f.t === "optnum") { const i = num(v, f, (x) => set(f.key, x === "" && f.t !== "optnum" ? f.default : x)); if (f.ph) i.placeholder = f.ph; c.append(i); }
        else if (f.t === "size") c.append(num((v || [])[0], f, (x) => set(f.key, [x || f.default[0], (S[f.key] || f.default)[1]])), "×", num((v || [])[1], f, (x) => set(f.key, [(S[f.key] || f.default)[0], x || f.default[1]])));
        else if (f.t === "text" || f.t === "source" || f.t === "lock") { const i = el("input", { type: "text", placeholder: f.ph || "" }); i.value = v || ""; i.onchange = () => set(f.key, i.value); c.append(i); }
        else if (f.t === "area") { const t = el("textarea", { rows: f.rows || 3, style: "min-height:0", placeholder: f.ph || "" }); t.value = v || ""; t.onchange = () => set(f.key, t.value); c.append(t); }
        else if (f.t === "video") { const o = Object.assign({ file: "", start: 0, end: 0 }, v);
          c.append(sel_(o.file, ["", ...(f.opts || [])], (x) => set(f.key, Object.assign(o, { file: x }))), "from", num(o.start, { step: 0.1, min: 0 }, (x) => set(f.key, Object.assign(o, { start: +x || 0 }))), "to", num(o.end, { step: 0.1, min: 0 }, (x) => set(f.key, Object.assign(o, { end: +x || 0 }))), "s"); }
        else if (f.t === "loras") {
          const list = Array.isArray(v) ? v : [];
          const now = () => JSON.parse(JSON.stringify(Array.isArray(S[f.key]) ? S[f.key] : []));   // a second change in a row must not undo the first
          list.forEach((l, k) => {
            const up = (key, x) => { const next = now(); if (next[k]) { next[k][key] = x; set(f.key, next); } };
            const on = el("input", { type: "checkbox", title: "on" }); on.checked = !!l.on; on.onchange = () => up("on", on.checked);
            const blocks = el("input", { type: "text", placeholder: "blocks (all)", style: "width:120px" }); blocks.value = l.blocks || ""; blocks.onchange = () => up("blocks", blocks.value);
            c.append(el("div", { class: "lora", style: "width:100%" },
              el("div", { class: "row" }, on, el("div", { class: "grow" }, Object.assign(sel_(l.file, pn.loras, (x) => up("file", x)), { style: "width:100%" })), el("button", { text: "✕", onclick: () => set(f.key, now().filter((_, n) => n !== k), true) })),
              el("div", { class: "row sm dim" }, "strength", num(l.strength, { step: 0.05 }, (x) => up("strength", +x)), "picture", num(l.picture, { step: 0.05 }, (x) => up("picture", +x)),
                "sound", num(l.sound, { step: 0.05 }, (x) => up("sound", +x)), "words", num(l.words, { step: 0.05 }, (x) => up("words", +x)), blocks)));
          });
          c.append(el("button", { text: "+ LoRA", onclick: () => set(f.key, [...now(), JSON.parse(JSON.stringify(pn.lora_row))], true) }));
        }
        else c.append(jsonBox(f));
        box.append(el("div", { class: "f", title: f.tip || "" }, el("label", { text: f.lab || f.key }), c));
      }
      body.append(box);
    }
    const tpl = await templates(), ts = $("#tplSel"); ts.textContent = "";
    for (const n of Object.keys(tpl)) ts.append(el("option", { value: n, text: n }));
    $("#tplLoad").disabled = $("#tplDel").disabled = !Object.keys(tpl).length;
  }
  async function writeTemplates(all) {
    await getJSON(`/api/userdata/${TPL_FILE}?overwrite=true`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templates: all }, null, 1) });
  }
  $("#tplLoad").onclick = async () => {
    const t = (await templates())[$("#tplSel").value]; if (!t) return;
    snap(); P.settings = Object.assign(await defaults(), t.settings); changed(); drawSettings(); say(`Loaded “${$("#tplSel").value}”.`);
  };
  $("#tplSave").onclick = async () => {
    const name = ((await ask("Save these settings as:", { value: $("#tplSel").value || P.name, yes: "Save" })) || "").trim(); if (!name) return;
    const all = await templates();
    if (all[name] && !await ask(`Replace the saved settings called “${name}”?`, { yes: "Replace" })) return;
    all[name] = { settings: Object.assign({}, P.settings), prompt: P.scene || "", storyboard: compile().storyboard };
    try { await writeTemplates(all); await drawSettings(); $("#tplSel").value = name; say(`Saved as “${name}”.`); } catch (e) { say("Couldn't save: " + e.message, true); }
  };
  $("#tplDel").onclick = async () => {
    const name = $("#tplSel").value, all = await templates(); if (!all[name] || !await ask(`Delete the saved settings called “${name}”?`, { yes: "Delete" })) return;
    delete all[name];
    try { await writeTemplates(all); drawSettings(); } catch (e) { say("Couldn't delete: " + e.message, true); }
  };

  // ---------------------------------------------------------------- wiring
  $("#bProjects").onclick = projectsDialog;
  $("#bScene").onclick = sceneDialog;
  $("#bText").onclick = textDialog;
  $("#bSettings").onclick = () => { $("#setpage").classList.add("open"); drawSettings(); };
  $("#bSetBack").onclick = () => { $("#setpage").classList.remove("open"); draw(); };
  $("#bAll").onclick = () => render(null);
  $("#bFilm").onclick = () => { mode = "film"; drawViewer(); const v = $("#view video"); if (v) { v.currentTime = 0; v.play(); } };
  $("#bStop").onclick = () => fetch("/interrupt", { method: "POST" });
  $("#pname").onfocus = () => snap();
  $("#pname").oninput = (e) => { P.name = e.target.value; save(); };
  $("#track").onpointerdown = (e) => { if (e.target.id === "track") { sel = { type: null, ids: [] }; draw(); } };
  $("#tlscroll").addEventListener("wheel", (e) => {
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;   // sideways: scroll
    e.preventDefault();
    const sc = $("#tlscroll"), x = tlX(e), was = P.zoom;
    P.zoom = Math.max(6, Math.min(400, P.zoom * Math.pow(1.0015, -e.deltaY)));
    drawTimeline(); sc.scrollLeft += x * (P.zoom / was) - x; save();
  }, { passive: false });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === "Escape") { if (askEnd) { askEnd(); return; } closeDialog(); if (typing) document.activeElement.blur(); return; }
    if (typing || askEnd || $("#veil").classList.contains("open") || $("#setpage").classList.contains("open")) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeSelected(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undoOne(); }
    else if (e.key === " ") { e.preventDefault(); const v = $("#view video"); if (v) v.paused ? v.play() : v.pause(); }
  });
  window.addEventListener("beforeunload", () => { saveNow(); });

  (async () => {
    try { await panelInfo(); } catch (e) { say("This page needs the H3 Royale boxes loaded in Comfy: " + e.message, true); }
    const last = localStorage.getItem("h3sb.project");
    if (!(last && await openProject(last))) {
      const list = await listProjects().catch(() => []);
      if (!(list.length && await openProject(list[0].id))) await newProject("");
    }
  })();
})();

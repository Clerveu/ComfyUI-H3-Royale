// The first film: a small film made on the storyboard page itself, a move at a time, by someone who has never seen it.
// Its words, its ready takes and what each take is of are in first/film.json; the owner's film replaces the stand-ins
// there and nothing here. How it is meant to work: spec/TUTORIAL.md, section 4.
//   window.H3First(sb) -> { load, offered(), on(), start(), drawn(), planned(), added(shot, before) }   sb: what sb.js lends it
// The film is an ordinary film with P.first beside it: { v, at: the move it is on, ids: {s1, s2, s3}, snap: the film as that
// move began, off }. A move is done when the film says so, however it was done. The takes that come with it are marked
// first: true; while it runs the page picks, for each clip, the one that is of the clip as it is now, and it counts as
// rendered. One made on this machine always takes its place.
(() => {
  "use strict";
  const FPS = 24;
  window.H3First = (sb) => {
    const { el, $ } = sb, P = () => sb.P(), S = () => P().first, strip = $("#first");
    let F = null, timer = 0, watch = null, due = null, last = null, held = 0, heldFor = -1, painted = "", asking = null, dragging = null, wrong = false, told = null, typedAt = 0, typedWas = "", mine = false, mineT = 0, skip = 0, doing = false, passed = "", making = false, pressedAt = 0, began = Date.now();   // mine: "Do it for me" was pressed, so nothing is waited for
    const load = fetch("/h3royale/first/film.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { F = d; }).catch(() => {});
    const offered = () => !!F && (F.ready || new URLSearchParams(location.search).has("tutorial"));
    const on = () => !!(F && P() && S() && !S().off);

    // ---- the film as the moves speak of it
    const shot = (k) => { const id = S().ids[k]; return id ? P().shots.find((s) => s.id === id) || null : null; };
    const join = () => { const s3 = shot("s3"), k = s3 ? P().shots.indexOf(s3) : -1; return k > 0 ? P().shots[k - 1].join : null; };   // the one that leads into shot 3
    const refOf = (k) => { if (k === "b") { const j = join(); return j ? "j:" + j.id : null; } const s = shot(k); return s ? sb.sref(s) : null; };
    const card = (role) => P().cards.find((c) => c.first === role) || null;
    const useAt = (role, ref) => { const c = card(role), pos = sb.posMap(), at = pos.get(ref); return c && at != null ? P().uses.find((u) => u.card === c.id && !u.voice && pos.get(u.a) <= at && at <= pos.get(u.b)) || null : null; };
    const has = (role, k) => { const r = refOf(k); return !!r && !!useAt(role, r); };
    const plain = (t) => (t || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
    const like = (a, b) => { const x = plain(a).split(" "), y = plain(b).split(" "); return x.length <= y.length + 3 && y.filter((w) => x.includes(w)).length >= 0.75 * y.length; };
    const spoken = () => { const s = shot("s1"), c = card("who"); return s && c ? sb.quotes(s, sb.onAtRef(sb.sref(s))).filter((q) => q.speech && q.who === c) : []; };
    const ourLine = () => spoken().some((q) => like(q.inner, F.line));
    const isSel = (type, id) => sb.sel().type === type && sb.sel().ids.length === 1 && sb.sel().ids[0] === id;
    const music = () => { const c = card("music"); return c ? P().uses.filter((u) => u.card === c.id) : []; };

    // ---- the takes that come with it: for each clip, the one that is of it as it is now
    function readyFor(k) {
      const ref = refOf(k), b = k === "b" ? join() : shot(k); if (!ref || !b || (k === "b" && b.kind !== "flow")) return null;
      const w = k === "b" ? F.bridge : F.shots[+k[1] - 1]; if (sb.rawOn(b) !== w.len) return null;
      const line = k === "s1" && ourLine();
      if (k === "b" ? !!plain(b.text) && !like(b.text, F.bridge.text) : !line && plain(b.text) !== plain(w.text)) return null;   // other words: nothing here is of them
      const now = { who: has("who", k), room: has("room", k), line, words: k === "b" && !!plain(b.text) };
      return (F.takes[k] || []).find((t) => ["who", "room", "line", "words"].every((x) => !t[x] || now[x])) || null;
    }
    function planned() {   // after each plan: -> whether a clip shows another take than it did
      if (!F || !P() || !S()) return false;
      let moved = false;
      for (const k of ["s1", "s2", "s3", "b"]) {
        const ref = refOf(k); if (!ref) continue;
        const ts = P().takes[ref] || [];
        if (ts.some((t) => !t.first)) { if (ts.some((t) => t.first)) { P().takes[ref] = ts.filter((t) => !t.first); moved = true; } continue; }   // one was made here
        const t = on() ? readyFor(k) : null, was = ts[0];
        if (t && (!was || was.id !== "first_" + t.file)) { P().takes[ref] = [{ id: "first_" + t.file, file: `first/${t.file}.mp4`, first: true, sig: sb.sigOf(ref), at: Date.now() }]; P().picks[ref] = "first_" + t.file; moved = true; }
        else if (was) { const sig = t ? sb.sigOf(ref) : "first"; if (was.sig !== sig) { was.sig = sig; moved = true; } }
      }
      if (moved) sb.save();
      return moved;
    }

    // ---- making it
    async function start() {
      const open = (await sb.listProjects().catch(() => [])), mine = [];
      for (const p of open.slice(0, 40)) if (p.first) mine.push(p);
      if (mine.length) { await sb.openProject(mine[0].id); if (on()) { drawn(); return; } }   // one not finished: on with that
      if (P().shots.length || P().cards.length || P().mv) await sb.newProject("last");   // an empty film that is open becomes it
      let got; try { got = await sb.upload(await asFile(F.room.file)); } catch (e) { sb.say("Couldn't add " + F.room.file + ": " + e.message, true); return; }
      const sh = F.shots.slice(0, 2).map((w) => newShot(w)); sh[0].join.kind = "cut"; sh[1].join.kind = "cut";
      const room = { id: sb.uid(), kind: "place", name: F.room.name, pics: [got], is: F.room.is || "", keep: "", of: null, voice: null, voiceNote: "", first: "room" };
      Object.assign(P(), { name: F.name, shots: sh, cards: [room], uses: [{ id: sb.uid(), card: room.id, a: sb.sref(sh[0]), b: sb.sref(sh[1]) }], first: { v: 1, at: 0, ids: { s1: sh[0].id, s2: sh[1].id, s3: null } } });
      if (F.shape) P().settings.aspect_ratio = F.shape;
      Object.assign(sb.lay, { bin: false, insp: false, tl: false, binTab: "film", lanes: {}, tlH: null }); sb.keepLay(); sb.applyLay();
      sb.derive(); keepSnap(); sb.draw(); sb.save(); sb.replan(); last = null; fit(); drawn();
    }
    const newShot = (w) => { const s = sb.newShot(); return Object.assign(s, { len: w.len, frames: w.len, text: w.text, seed: w.seed }); };
    const fit = () => { P().zoom = 62; };   // three shots and a bridge across a laptop's screen
    const keepSnap = () => { S().snap = JSON.stringify({ shots: P().shots, cards: P().cards, uses: P().uses }); };
    function added(sh, before) {   // + shot was pressed: at its move, the film's third, with its words
      if (!on() || M[S().at].id !== "add" || shot("s3")) return;
      const w = F.shots[2]; Object.assign(sh, { len: w.len, text: w.text, seed: w.seed }); S().ids.s3 = sh.id;
      if (before) { Object.assign(before.join, sb.newJoin(), { kind: "flow", len: F.bridge.len, seed: F.bridge.seed, text: "" }); }
    }
    async function asFile(name) { const r = await fetch("/h3royale/first/" + name); return new File([await r.blob()], "first_film_" + name, { type: r.headers.get("Content-Type") || "" }); }
    // one of its files brought in: a picture is asked about as any picture is; then its card, on the shots given
    async function bring(role, shots, sure) {
      let c = card(role);
      if (!c) {
        if (asking) return;
        const w = F[role]; let f;
        try { f = await asFile(w.file); } catch (e) { sb.say("Couldn't read " + w.file + ": " + e.message, true); return; }
        if (role !== "music") {
          const want = "person"; asking = role;
          try { while (!sure) { const k = await sb.askKind(w.file); if (!k) return; if (k === want) break; wrong = true; } } finally { asking = null; wrong = false; }
          if (card(role)) return;
          let got; try { got = await sb.upload(f); } catch (e) { sb.say("Couldn't add " + w.file + ": " + e.message, true); return; }
          c = { id: sb.uid(), kind: want, name: w.name, pics: [got], is: w.is || "", keep: "", of: null, voice: null, voiceNote: "", first: role, ...(w.pron ? { pron: w.pron } : {}) };
        } else {
          let got; try { got = await sb.upload(f); } catch (e) { sb.say("Couldn't add " + w.file + ": " + e.message, true); return; }
          c = { id: sb.uid(), kind: "sound", name: w.name, pics: [], is: "", keep: "", of: null, voice: null, voiceNote: "", first: role, file: got, t0: 0, t1: 0, ...(await sb.probe({ kind: "sound", file: got })) };
        }
        sb.edit(() => { P().cards.push(c); });
        if (sb.lay.binTab !== "film") { sb.lay.binTab = "film"; sb.keepLay(); }
        if (!shots) { sb.select("card", c.id); return; }
      }
      if (shots) await sb.addUse(c.id, shots);
    }
    // for "Do it for me": a card's one bar, from one clip to another
    const cover = (role, a, z) => { const c = card(role); if (!c) return; sb.edit(() => { const old = P().uses.filter((u) => u.card === c.id); P().uses = P().uses.filter((u) => u.card !== c.id);
      P().uses.push(Object.assign({}, old[0] || (role === "music" ? { use: "copy", who: [] } : {}), { id: sb.uid(), card: c.id, a: refOf(a), b: refOf(z) })); }); };

    // ---- the moves. say: what to do now; ring: what to press; from, to: what to drag and where; tile: the file it needs;
    // need: what has to be there; done; then: the stretch that plays once it is; own: said in place of playing, where there
    // is no take of what they wrote; me: does it; wait: how long done has to hold (something being typed); tell: only read, until Next
    const blk = (k) => { const r = refOf(k); return r ? $(`#track .blk[data-ref="${r}"]`) : null; };
    const barOn = (role, k) => { const r = refOf(k), u = r && useAt(role, r); return u ? $(`#lanes .bar[data-use="${u.id}"]:not(.tick)`) : null; };
    const inCards = (role) => { const c = card(role); return c ? $(`#bin .card[data-id="${c.id}"]`) : null; };
    const press = (text) => [...document.querySelectorAll("#insp .jseg button")].find((b) => b.textContent === text) || null;
    const words = () => $('#insp textarea[data-k="text"]');
    const kindBtn = (k) => $(`#dlg button[data-kind="${k}"]`);
    const stretch = (a, z) => () => { const at = sb.screenAt(), ra = refOf(a), rz = refOf(z), b = z === "b" ? join() : shot(z); return ra && rz && b ? [at.get(ra), at.get(rz) + sb.onScreen(b)] : null; };
    const around = () => { const at = sb.screenAt(), s3 = shot("s3"), k = P().shots.indexOf(s3), p = P().shots[k - 1]; if (!p) return null;
      return [Math.max(0, at.get(sb.sref(p)) + sb.onScreen(p) - 36), at.get(sb.sref(s3)) + 40]; };
    const drop = (role, text, asked, k) => ({ tile: role, say: () => (asking ? (wrong ? "Not that. " : "") + asked : text), ring: () => (asking ? kindBtn("person") : null),
      from: () => (asking ? null : strip.querySelector(".tile")), to: () => (asking ? null : k ? blk(k) : $("#view")) });
    const pull = (role, k, to, right) => ({ from: () => barOn(role, k), end: true, to: () => blk(to), toEdge: right });
    const PARTS = ["Same face", "New shot", "Between shots", "Talking", "Music"];
    const M = [
      { id: "play", part: 1, say: () => "Press play.", ring: () => $("#view .cap .pp:not(.loopbtn):not(.mutebtn)"), done: () => sb.player.playing(), then: () => [null, stretch("s1", "s2")()[1]], me: () => { sb.player.seek(0); sb.player.play(); } },
      { id: "who", part: 1, ...drop("who", "Two different women. Drag this picture onto the page.", "She's a character."), done: () => !!card("who"), me: () => bring("who", null, true) },
      { id: "who1", part: 1, need: ["who", "s1"], say: () => "This is her card. Drag it onto shot 1.", from: () => inCards("who"), to: () => blk("s1"), done: () => has("who", "s1") || has("who", "s2"), me: () => sb.addUse(card("who").id, [S().ids.s1]) },
      { id: "who2", part: 1, need: ["who", "s1", "s2"], say: () => (has("who", "s1") ? "Pull the end of her bar over shot 2." : "Pull the start of her bar over shot 1."), ...pull("who", "s1", "s2"), from: () => barOn("who", "s1") || barOn("who", "s2"), done: () => has("who", "s1") && has("who", "s2"), then: stretch("s1", "s2"), me: () => cover("who", "s1", "s2") },
      { id: "add", part: 2, need: ["who", "room", "s2"], say: () => (shot("s3") ? `${F.who.says} isn't on it. Drag her card onto shot 3.` : "One woman. Now press + shot."), ring: () => (shot("s3") ? null : $("#add")), from: () => (shot("s3") ? inCards("who") : null), to: () => (shot("s3") ? blk("s3") : null),
        done: () => !!shot("s3") && has("who", "s3"), then: stretch("s3", "s3"), me: () => (shot("s3") ? sb.addUse(card("who").id, [S().ids.s3]) : $("#add").click()) },
      { id: "back", part: 2, need: ["s3"], say: () => "The kitchen came along. Pull its bar back to shot 2.", ...pull("room", "s3", "s2", true), done: () => !has("room", "s3"), then: stretch("b", "s3"), me: () => cover("room", "s1", "s2") },
      { id: "empty", part: 2, tell: true, say: () => "For a shot with no cards, use + empty.", ring: () => $("#addbare"), done: () => passed === "empty" },
      { id: "words", part: 3, need: ["who", "s3", "b"], wait: 1600, say: () => (isSel("join", refOf("b")) ? el("span", {}, "Write in it how she gets there: ", el("b", { text: F.bridge.text })) : "The grey block is a bridge: it takes shot 2 into shot 3. Click it."), ring: () => (isSel("join", refOf("b")) ? words() : blk("b")), typed: () => join().text,
        done: () => plain(join().text).split(" ").length >= 4, then: around, own: () => (readyFor("b") ? null : "It's yours, so it has no picture yet."), me: () => { sb.edit(() => { join().text = F.bridge.text; }); sb.select("join", refOf("b")); } },
      { id: "cut", part: 3, need: ["s3"], say: () => (isSel("join", refOf("b")) ? "Now see it as a cut. Press Cut. Your sentence is kept." : "Click the bridge."), ring: () => (isSel("join", refOf("b")) ? press("Cut") : blk("b")), done: () => join().kind === "cut", then: around, me: () => { sb.edit(() => { join().kind = "cut"; }); sb.select("join", refOf("b")); } },
      { id: "cuts", part: 3, tell: true, say: () => "Want cuts every time? Settings, New shots join with.", ring: () => $("#bSet"), done: () => passed === "cuts" },
      { id: "bridge", part: 3, need: ["s3"], say: () => (isSel("join", refOf("b")) ? "Press Bridge to put it back." : "Click the cut."), ring: () => (isSel("join", refOf("b")) ? press("Bridge") : blk("b")), done: () => join().kind === "flow", then: around, me: () => { sb.edit(() => { join().kind = "flow"; }); sb.select("join", refOf("b")); } },
      { id: "line", part: 4, need: ["who", "s1"], wait: 1100, say: () => { const t = shot("s1").text || ""; return !isSel("shot", refOf("s1")) ? "Now she talks. Click shot 1."
          : /\bsays?\b/i.test(t) && !/["“]/.test(t) && Date.now() - typedAt > 1500 ? el("span", {}, "Put what she says in quotes: ", el("b", { text: `"${F.line}"` })) : el("span", {}, "Add this to the words: ", el("b", { text: `${F.who.says} says, "${F.line}"` })); },
        ring: () => (isSel("shot", refOf("s1")) ? words() : blk("s1")), typed: () => shot("s1").text, done: () => spoken().length > 0, then: stretch("s1", "s1"), own: () => (ourLine() ? null : "It lights up. She'll say it once it's rendered."),
        me: () => { if (!spoken().length) sb.edit(() => { const s = shot("s1"); s.text = `${(s.text || "").trim()} ${F.who.says} says, "${F.line}"`; }); sb.select("shot", refOf("s1")); } },
      { id: "music", part: 5, need: ["s1"], tile: "music", say: () => "Drag the music onto shot 1.", from: () => strip.querySelector(".tile"), to: () => blk("s1"), done: () => music().length > 0, then: stretch("s1", "s1"), me: () => bring("music", [S().ids.s1], true) },
      { id: "under", part: 5, need: ["music"], say: () => (isSel("use", (music()[0] || {}).id) ? "Choose “music under the scene”." : "Only the music is heard. Click its yellow bar."), ring: () => (isSel("use", (music()[0] || {}).id) ? $("#insp .pr select") : music()[0] ? $(`#lanes .bar[data-use="${music()[0].id}"]`) : null),
        done: () => music().length > 0 && music().every((u) => u.use === "under"), then: stretch("s1", "s1"), me: () => sb.edit(() => { for (const u of music()) Object.assign(u, { use: "under", db: -8 }); }) },
      { id: "end", part: 5, need: ["music", "s3"], say: () => "Pull its bar to the end of the film.", from: () => { const u = music()[0]; return u ? $(`#lanes .bar[data-use="${u.id}"]`) : null; }, end: true, to: () => blk("s3"), done: () => has("music", "s3"), then: stretch("s1", "s3"), me: () => cover("music", "s1", "s3") },
      { id: "over", part: 5, need: [], say: () => (sb.busy() ? "Your bridge is being made." : Date.now() - pressedAt < 2500 ? "One moment." : S().pressed ? "That's everything. Press New film to start your own." : join() && isSel("join", refOf("b")) ? "Write something else in it, then press Render this bridge." : "That's a film. Click the bridge to write your own."),
        ring: () => (sb.busy() || Date.now() - pressedAt < 2500 ? null : S().pressed ? fresh : join() ? isSel("join", refOf("b")) ? $("#insp .takes button.go") : blk("b") : null), done: () => false },
    ];
    const NAMES = { s1: "shot 1", s2: "shot 2", s3: "shot 3", b: "the bridge", who: `the card`, room: "the kitchen's card", music: "the music" };
    const missing = (m) => (m.need || []).find((x) => (/^s\d$/.test(x) ? !shot(x) : x === "b" ? !join() || join().kind !== "flow" : !card(x))) || null;

    // ---- going through them
    function tick() {
      if (!on()) { stop(); return; }
      const m = M[S().at], gone = missing(m);
      if (skip && (gone || m.part >= skip || m.id === "over")) skip = 0;
      if (skip) {   // gone on to a later part: the moves up to it, one after another, with nothing played
        if (m.tell || m.done()) { mine = true; next(m); due = told = null; } else if (!doing && m.me) { doing = true; Promise.resolve(m.me()).catch(() => {}).then(() => { doing = false; }); }
        paint(m, gone); return;
      }
      if (m.typed && !gone) { const t = m.typed() || ""; if (t !== typedWas) { typedWas = t; typedAt = Date.now(); } }
      if (!gone && m.done()) {
        if (heldFor !== S().at) { heldFor = S().at; held = Date.now(); }
        if (mine || (Date.now() - held >= (m.wait || 0) && Date.now() - typedAt >= (m.wait || 0))) { next(m); return tick(); }
      } else heldFor = -1;
      if (m.id === "over") {   // a render of theirs that lands is played
        if (making && !sb.busy()) { const ref = join() && refOf("b"), t = ref && sb.picked(ref); if (t && !t.first) due = around; }
        making = sb.busy();
      }
      if (due && !sb.waiting()) { const d = due; due = null; const r = d(); if (r) look(r); }
      if (told && Date.now() > told.until) told = null;
      paint(m, gone);
    }
    function next(m) {
      const own = m.own && m.own();
      (S().went = S().went || {})[m.id] = [Math.round((Date.now() - began) / 1000), mine ? 1 : 0];   // how long the move took, and whether it was done for them
      heldFor = -1; mine = false; began = Date.now();
      S().at = Math.min(M.length - 1, S().at + 1); keepSnap(); sb.save(); typedWas = ""; typedAt = Date.now();
      if (watch) { watch = null; }
      told = own ? { text: own, until: Date.now() + 3800 } : null;
      due = own || !m.then ? null : m.then;
    }
    // a stretch of the film played once, as soon as the clips in it are the right ones; whatever they do meanwhile ends it
    function look(r) {
      last = r; const [a, z] = r, w = watch = { z: Math.round(z), was: -1, t: Date.now() };
      if (a != null) { sb.player.pause(); sb.player.seek(Math.round(a)); sb.player.play(); }
      const step = () => {
        if (watch !== w) return;
        const f = sb.player.frameNow();
        if (!sb.player.playing() && Date.now() - w.t > 400) { watch = null; return; }
        if (f >= w.z - 1 || f < w.was - 3) { sb.player.pause(); sb.player.seek(w.z - 1); watch = null; return; }
        w.was = f; requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    async function putBack() { const was = JSON.parse(S().snap), at = S().at, ids = S().ids; sb.edit(() => { Object.assign(P(), was); Object.assign(S(), { at, ids }); sb.sel().type = null; sb.sel().ids = []; }); }
    async function leave(ask) {
      if (ask && !await sb.ask("Leave the first film here? It stays in Films.", { yes: "Leave" })) return;
      watch = due = null; S().off = true; delete S().snap; planned(); sb.save(); stop(); sb.draw();
    }

    // ---- the strip over the timeline, and what is pointed at. What to press is looked for again each time: nothing is
    // kept as a place on the screen, the page is redrawn after every change
    const fx = el("div", { id: "firstfx" }, ...["ring", "dot", "goal"].map((c) => el("i", { class: c, style: "display:none" }))); document.body.append(fx);
    const [ring, dot, goal] = fx.children;
    const say = el("div", { class: "say" }), tile = el("div", { class: "tile", draggable: "true" }), parts = el("div", { class: "parts" }, ...PARTS.map((t, i) => el("button", { text: t, title: "Go on to this: the moves before it are done for you", onclick: () => { skip = i + 1; watch = due = told = null; } })));
    const me = el("button", { text: "Do it for me", onclick: () => { const m = M[S().at]; watch = null; if (asking) { const b = kindBtn("person"); if (b) b.click(); return; } if (m.me && !mine) { mine = true; m.me(); clearTimeout(mineT); mineT = setTimeout(() => { mine = false; }, 3000); } } });
    const again = el("button", { text: "Again", title: "Play that part again", onclick: () => { if (last) look(last[0] == null ? [0, last[1]] : last); } });
    const on1 = el("button", { class: "go", text: "Next", onclick: () => { passed = M[S().at].id; tick(); } });
    const back = el("button", { class: "go", text: "Put it back", onclick: () => putBack() });
    const fresh = el("button", { text: "New film", onclick: async () => { await leave(false); await sb.newProject(); } }), fin = el("button", { class: "go", text: "Done", onclick: () => leave(false) });
    const out = el("button", { class: "ib", text: "✕", title: "Leave. The film is kept", onclick: () => leave(true) });
    strip.append(tile, say, el("span", { class: "grow" }), parts, back, on1, again, me, fresh, fin, out);
    tile.ondragstart = (e) => { dragging = M[S().at].tile; e.dataTransfer.setData("text/h3first", dragging); e.dataTransfer.effectAllowed = "copy"; };
    tile.ondragend = () => { dragging = null; light(null); };
    let lit = null; const light = (b) => { if (lit && lit !== b) lit.classList.remove("over"); lit = b; if (b) b.classList.add("over"); };
    const under = (e) => {   // the shot under the pointer, on the timeline or anywhere below it
      const t = e.target; if (!t.closest || !t.closest("#tlscroll") || t.closest("#tlhead") || !sb.L()) return null;
      const x = sb.tlX(e), it = x >= 0 && x <= sb.L().width + 4 ? sb.blockAtX(sb.L(), x) : null; return it ? it.sh : null;
    };
    document.addEventListener("dragover", (e) => { if (!dragging) return; e.preventDefault(); e.stopPropagation(); const s = under(e); light(s ? $(`#track .blk[data-ref="${sb.sref(s)}"]`) : null); }, true);
    document.addEventListener("drop", (e) => { if (!dragging) return; e.preventDefault(); e.stopPropagation(); const role = dragging, s = under(e), off = strip.contains(e.target); dragging = null; light(null); if (!off) bring(role, s ? [s.id] : null); }, true);

    document.addEventListener("click", (e) => { if (on() && M[S().at].id === "over" && e.target.closest && e.target.closest("#insp .takes button.go, #bAll")) { S().pressed = true; pressedAt = Date.now(); sb.save(); } }, true);

    const show = (e, yes) => { e.style.display = yes ? "" : "none"; };
    function paint(m, gone) {
      const w = watch || due || skip, text = gone ? `This step needs ${gone === "who" ? F.who.says + "'s card" : NAMES[gone]}.` : told ? told.text : skip ? "One moment." : w && !asking ? "Watch." : m.say(), key = [S().at, typeof text === "string" ? text : text.textContent, !!gone, !!w, !!told, !!last, asking, sb.busy()].join("|");
      show(strip, true); $("#app").classList.add("first");
      if (key !== painted) {
        painted = key; say.textContent = ""; say.append(text);
        const t = !gone && !asking && !w && !told ? m.tile : null; show(tile, !!t && !card(t));
        if (t && tile.dataset.role !== t) { tile.dataset.role = t; tile.textContent = ""; tile.append(t === "music" ? el("span", { text: "♪" }) : el("img", { src: "/h3royale/first/" + F[t].file, draggable: "false" })); }
        [...parts.children].forEach((b, i) => { b.className = m.id === "over" || i + 1 < m.part ? "past" : i + 1 === m.part ? "now" : ""; b.disabled = m.id === "over" || i + 1 <= m.part; });
        strip.dataset.move = m.id; show(back, !!gone); show(on1, !gone && !!m.tell && !w && !told); show(me, !gone && !!m.me && (!w || !!asking)); show(again, !!last && !gone); show(fresh, m.id === "over" && !sb.busy()); show(fin, m.id === "over"); fresh.classList.toggle("go", !!S().pressed); fin.classList.toggle("go", !S().pressed); show(out, m.id !== "over");
      }
      point(gone || w || told ? {} : m);
    }
    const box = (e) => { if (!e || !e.isConnected) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
    let seen = "";
    function point(m) {
      const other = !asking && ($("#veil").classList.contains("open") || $("#veil2").classList.contains("open"));   // a window of their own opening
      const target = !other && m.ring ? m.ring() : null, a = !other && m.from ? m.from() : null, z = !other && m.to ? m.to() : null;
      const k = (S().at) + ":" + (asking || "") + (target ? "r" : "") + (a ? "a" : "");
      if (k !== seen) { seen = k; const t = target || a; if (t && t.closest && t.closest("#tlscroll, #bin, #insp") && !sb.dragging() && !dragging) t.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      const r = box(target), ra = box(a), rz = box(z), put = (e, q, pad) => { show(e, !!q); if (q) Object.assign(e.style, { left: q.left - pad + "px", top: q.top - pad + "px", width: q.width + 2 * pad + "px", height: q.height + 2 * pad + "px" }); };
      put(ring, r || (ra && !dragging && !sb.dragging() ? (m.end ? { left: ra.right - 9, top: ra.top, width: 9, height: ra.height } : ra) : null), 4);
      const big = z && z.id === "view"; put(goal, ra && rz ? rz : null, big ? -8 : 3);
      show(dot, !!(ra && rz) && !dragging && !sb.dragging());
      if (ra && rz) {
        const x0 = m.end ? ra.right - 4 : ra.left + ra.width / 2, y0 = ra.top + ra.height / 2, x1 = m.toEdge ? rz.right - 12 : rz.left + rz.width * (m.end ? 0.6 : 0.5), y1 = m.end ? y0 : rz.top + rz.height / 2;
        const css = `left:${x0}px;top:${y0}px;--dx:${Math.round(x1 - x0)}px;--dy:${Math.round(y1 - y0)}px`; if (dot.dataset.css !== css) { dot.dataset.css = css; dot.setAttribute("style", css); }
      }
    }
    function stop() { clearInterval(timer); timer = 0; painted = seen = ""; skip = 0; doing = false; show(strip, false); $("#app").classList.remove("first"); for (const e of fx.children) show(e, false); }
    let film = null;
    function drawn() {   // after every drawing of the page: the strip is there for this film or it isn't
      if (!on()) { if (timer) stop(); film = null; return; }
      if (film !== P().id) { film = P().id; watch = due = told = last = null; heldFor = -1; painted = ""; }
      if (!timer) timer = setInterval(tick, 120);
    }
    return { load, offered, on, start, drawn, planned, added };
  };
})();

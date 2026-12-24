// The storyboard page's tutorial: someone who has never seen the page makes a small film with their own hands, a line at
// a time. Who it is for, why, and its steps: spec/TUTORIAL.md.
// It points, shows and waits. It never changes the film: whatever is in it, the person put there, the way the page always has it
// done: + New, the computer's own file window, typing. Nothing here is a way of doing things that is gone afterwards. Where they are is worked out from the film each time the screen is drawn, so any way of doing a step counts,
// and undoing one brings its line back. What can't be read off the film (that it is on, which lines were read) is kept
// with the person's settings beside the film's scroll and marker (sb.js viewOf), never in the film.
window.H3Tutorial = (page) => {
  "use strict";
  const { $, el, lay } = page, STEPS = 6;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ---- two pictures for someone with none to hand: saved to their computer, to be picked there like any other
  const PICS = {
    nell: { w: 1024, h: 1024, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3dcc0"/><circle cx="200" cy="190" r="165" fill="#f8e9d4"/>
      <path d="M108 178c0-74 40-116 94-116s92 42 92 116v84c0 16-14 26-30 26H138c-18 0-30-10-30-26z" fill="#3a2430"/>
      <path d="M52 400c4-66 44-96 100-106h96c56 10 96 40 100 106z" fill="#e8a020"/><path d="M152 294l48 58 48-58 20 6-34 100h-68l-34-100z" fill="#c9830f"/><path d="M166 290h68l-34 50z" fill="#fff4e2"/>
      <path d="M176 236h48v52c0 16-48 16-48 0z" fill="#d99a78"/><path d="M138 164c0-46 26-68 62-68s62 22 62 68c0 56-30 98-62 98s-62-42-62-98z" fill="#efb794"/>
      <path d="M132 176c-4-60 24-92 70-92 44 0 70 30 68 92-10-10-18-28-22-46-28 18-72 22-96 8-4 16-10 30-20 38z" fill="#3a2430"/>
      <g fill="none" stroke="#3a2430" stroke-width="5" stroke-linecap="round"><path d="M158 158c8-6 18-6 26-1M216 157c8-5 18-5 26 1"/></g>
      <ellipse cx="172" cy="178" rx="8" ry="10" fill="#2b1a22"/><ellipse cx="229" cy="178" rx="8" ry="10" fill="#2b1a22"/><circle cx="175" cy="175" r="2.6" fill="#fff"/><circle cx="232" cy="175" r="2.6" fill="#fff"/>
      <path d="M201 184c-3 10-7 17-6 20 2 3 8 3 11 1" fill="none" stroke="#c98463" stroke-width="4" stroke-linecap="round"/><path d="M177 224c12 13 35 13 47 0" fill="none" stroke="#b3434a" stroke-width="6" stroke-linecap="round"/>
      <circle cx="156" cy="206" r="11" fill="#e88f7c" opacity=".45"/><circle cx="245" cy="206" r="11" fill="#e88f7c" opacity=".45"/>
      <circle cx="200" cy="366" r="6" fill="#8a5606"/></svg>` },
    kitchen: { w: 1280, h: 720, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#cfe0d2"/><rect y="282" width="640" height="78" fill="#b98a5e"/>
      <g stroke="#a37548" stroke-width="2"><path d="M0 306h640M0 332h640M90 282l-40 78M210 282l-18 78M330 282v78M450 282l20 78M560 282l44 78"/></g>
      <g fill="#dcebe0" stroke="#bcd2c1" stroke-width="1.5"><rect y="140" width="640" height="44"/><path d="M0 162h640M40 140v44M80 140v44M120 140v44M160 140v44M200 140v44M240 140v44M280 140v44M320 140v44M360 140v44M400 140v44M440 140v44M480 140v44M520 140v44M560 140v44M600 140v44" fill="none"/></g>
      <rect x="236" y="26" width="168" height="112" rx="4" fill="#fff"/><rect x="244" y="34" width="152" height="96" fill="#9fd4ee"/><path d="M244 130v-26c24-18 44-10 64 0 26-20 60-16 88-2v28z" fill="#7dbb74"/><circle cx="366" cy="56" r="12" fill="#fff3b0"/><path d="M320 34v96M244 82h152" stroke="#fff" stroke-width="6"/>
      <path d="M228 20h60c-4 40-24 66-52 76zM412 20h-60c4 40 24 66 52 76z" fill="#e2684f"/><rect x="222" y="16" width="196" height="7" rx="3.5" fill="#7a5230"/>
      <rect x="0" y="186" width="640" height="12" fill="#f4efe4"/><rect y="198" width="640" height="88" fill="#3f7f86"/>
      <g fill="#4b929a"><rect x="14" y="208" width="92" height="68" rx="4"/><rect x="118" y="208" width="92" height="68" rx="4"/><rect x="222" y="208" width="92" height="68" rx="4"/><rect x="534" y="208" width="92" height="68" rx="4"/></g>
      <g fill="#f0c75e"><circle cx="96" cy="222" r="4"/><circle cx="128" cy="222" r="4"/><circle cx="304" cy="222" r="4"/><circle cx="544" cy="222" r="4"/></g>
      <rect x="386" y="180" width="136" height="106" rx="4" fill="#eceff1"/><rect x="386" y="180" width="136" height="16" rx="4" fill="#59636b"/><rect x="402" y="222" width="104" height="52" rx="5" fill="#39434b"/><path d="M402 212h104" stroke="#9aa5ac" stroke-width="5" stroke-linecap="round"/><g fill="#59636b"><circle cx="404" cy="203" r="3.5"/><circle cx="420" cy="203" r="3.5"/><circle cx="488" cy="203" r="3.5"/><circle cx="504" cy="203" r="3.5"/></g>
      <path d="M408 178c0-22 12-34 28-34s28 12 28 34z" fill="#d9453d"/><path d="M462 162l20-12" stroke="#d9453d" stroke-width="8" stroke-linecap="round"/><path d="M418 146c2-20 34-20 36 0" fill="none" stroke="#2f2f33" stroke-width="5"/>
      <rect x="28" y="92" width="150" height="8" rx="2" fill="#7a5230"/><g><circle cx="54" cy="74" r="17" fill="#fff"/><circle cx="54" cy="74" r="10" fill="#d8e6ee"/><circle cx="92" cy="74" r="17" fill="#fff"/><circle cx="92" cy="74" r="10" fill="#f3d3c6"/><rect x="124" y="66" width="18" height="26" rx="3" fill="#e8a020"/><rect x="148" y="58" width="18" height="34" rx="3" fill="#7dbb74"/></g>
      <path d="M560 0v46" stroke="#444" stroke-width="3"/><path d="M526 78c4-24 18-34 34-34s30 10 34 34z" fill="#e8a020"/><ellipse cx="560" cy="80" rx="18" ry="7" fill="#fff3b0"/>
      <rect x="60" y="160" width="60" height="26" rx="3" fill="#c98f54"/><path d="M70 160c4-16 36-16 40 0z" fill="#e0b27a"/><path d="M176 186v-14h22v14z" fill="#c2603f"/><path d="M187 172c-14-6-12-22-4-26 2 8 6 8 6 16 2-10 8-12 12-10-2 10-6 16-14 20z" fill="#4f9a55"/></svg>` },
  };
  for (const [name, p] of Object.entries(PICS)) {
    const im = new Image();
    im.onload = () => { const c = Object.assign(document.createElement("canvas"), { width: p.w, height: p.h }); c.getContext("2d").drawImage(im, 0, 0, p.w, p.h); c.toBlob((b) => { p.file = new File([b], name + ".png", { type: "image/png" }); }, "image/png"); };
    im.src = p.url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(p.svg);
  }
  function hand(name) { const u = URL.createObjectURL(PICS[name].file), a = el("a", { href: u, download: name + ".png" }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); saved = name; }
  let saved = null;
  let inHand = false;   // anything being dragged: what it is dragged to is what is pointed at then
  document.addEventListener("dragstart", () => { inHand = true; });
  // let go: a drag's own end isn't heard here once what was dragged has been drawn again, a moving mouse always is
  for (const t of ["dragend", "drop", "pointermove"]) window.addEventListener(t, () => { inHand = false; }, true);

  // ---- whether it is on for the film that is open, and what was read
  const mark = () => { const P = page.P(); return (P && page.viewOf(P.id).tutorial) || null; };
  const keep = (patch) => page.keepView(page.P().id, { tutorial: Object.assign({}, mark(), patch) }, true);
  const on = () => { const m = mark(); return !!m && !m.over; };
  async function start() {   // an empty film: the one that is open, if nothing is in it yet
    const P = page.P();
    if (!P || P.cards.length || P.shots.length || P.about || P.scene || P.name !== "Untitled film") await page.newProject("last");
    delete page.P().flowHold;   // their setting for how bridges join isn't for this film
    if (!H3P.has("sb.tools")) H3P.keep("sb.tools", "basic");
    keep({ read: [], over: false });
    page.save();
  }

  // ---- where they are: the line, what it points at (functions, as everything on the page is drawn again and again), and how it is shown
  //   act: to press, type in or drag; also: another that does as well; goal: where to; look: what the line is about, and call: what its arrow says;
  //   in: the panels it needs; eg: a prompt to copy, on a line of its own; live: what is said while something runs; offer: the picture they can save; next: a line that is read, or words typed
  const card = (c) => () => $(`#bin .card[data-id="${c.id}"]`) || $("#bin .binhead.shut") || $("#bin input.find");
  const block = (sh) => () => $(`#track .blk[data-ref="s:${sh.id}"]`);
  const PIC = { person: "nell", place: "kitchen" };
  const b = (text, kind) => ({ text, kind });   // a name in its card's colour, or something to find on the page
  const nameOf = (c) => b(c.kind === "person" ? cap(c.name) : c.name, c.kind);
  const typing = (at) => { const n = at(); return !!n && (n === document.activeElement || n.contains(document.activeElement)); };
  function here() {
    const P = page.P(), read = mark().read || [], sel = page.sel(), menu = $("#newmenu"), of = (kind) => P.cards.filter((c) => c.kind === kind && !c.of);
    const barsOn = (sh) => page.onAtRef("s:" + sh.id).uses.map((u) => ({ u, c: P.cards.find((c) => c.id === u.card) })).filter((x) => x.c);
    const on = (sh, kind) => barsOn(sh).find((x) => x.c.kind === kind), used = (c) => P.uses.some((u) => u.card === c.id);
    const best = (kind) => of(kind).find(used) || of(kind).find((c) => (c.pics || []).length) || of(kind)[0];
    const star = best("person"), place = best("place");

    if ($("#veil").classList.contains("open") && $("#dlg [data-kind]")) return { n: star ? 2 : 1, id: "ask", say: ["Press what it is. A person or an animal is ", b("a character"), "."] };   // a picture they dropped on the page
    // a card: + New, its kind, its name, its picture, and for someone how they are referred to. -> what is still to do of it, or null
    const make = (n, kind, c, first) => {
      const plus = () => $("#bin .newbtn"), item = () => $(`#newmenu [data-kind="${kind}"]`), one = kind === "person";
      if (!c && menu) return { n, id: kind + "kind", act: item, say: one ? ["These are all the kinds of card you can make. For a person or an animal, press ", b("Character"), "."] : ["This time, press ", b("Place"), "."] };
      if (!c) return { n, in: ["bin"], id: kind + "new", act: plus, show: () => click(plus), say: [...first, b("+ New"), "."] };
      const name = () => $("#insp input[data-k=name]"), its = sel.type === "card" && sel.ids[0] === c.id, unnamed = /^(?:person|place)?\d*$/.test(c.name), unseen = !(c.pics || []).length && !(c.clips || []).length && !used(c) && (one || !(c.is || "").trim() || typing(() => $("#insp textarea[data-k=is]")));
      const unsaid = one && !c.pron && !c.narrator && !read.includes("pron");   // "she" until they say: always asked, or "She stops talking." is written about a man
      if (!unnamed && !unseen && !unsaid && !(its && typing(name))) return null;
      if (!its) return { n, in: ["bin"], id: kind + "open", act: card(c), show: () => click(card(c)), say: ["Click ", nameOf(c), "'s card to open it."] };
      if (unnamed || typing(name)) return { n, in: ["insp"], id: kind + "name" + unnamed, act: () => (unnamed || Date.now() - lastKey < 1200 ? name() : $("#tut .next")), next: unnamed ? null : "blur", show: unnamed ? () => type(name, PIC[kind]) : null,
        say: one ? ["Give them a name, in one word. Typing that name in a shot's prompt is what adds them to the shot."] : ["Give it a name, in one word."] };
      if (unseen) {
        const box = () => $("#insp .add.wide") || $("#insp .pics .add"), pic = PIC[kind];
        return { n, in: ["insp"], id: kind + "pic" + (saved === pic), act: box, show: () => click(box), offer: saved === pic ? null : pic,
          say: saved === pic ? [`It's in your downloads as ${pic}.png. Press `, b("+ Pictures"), " and pick it."] : one ? ["Press ", b("+ Pictures of them"), " and pick a photo or a drawing from your computer, so they look the same in every shot."] : ["Give it a picture the same way: press ", b("+ Pictures of the place"), "."] };
      }
      const row = () => { const p = $("#insp select[data-k=pron]"); return p && p.closest(".pr"); };
      return { n, in: ["insp"], id: "pron", act: row, next: "pron", show: () => click(() => $("#insp select[data-k=pron]")), say: ["Set ", b("Referred to as"), " to she, he or they. If it's wrong, their dialogue can come out strange."] };
    };
    const a = make(1, "person", star, P.cards.length ? ["Now you need someone to be in it. Press "] : ["A card is something you want in your film: a person, a place, a thing. To make your first one, press "]);
    if (a) return a;
    const z = make(2, "place", place, ["Places get a card too, so your shots can be set there. Press "]);
    if (z) return z;

    if (!P.shots.length) { const at = () => $("#add"); return { n: 3, in: ["tl"], id: "shot", say: ["To add your first shot, press the ", b("+ shot"), " button to start your storyboard."], act: at, show: () => click(at) }; }

    const chosen = sel.type === "shot" && P.shots.find((s) => "s:" + s.id === sel.ids[0]), sh = P.shots.find((s) => on(s, "person")) || chosen || P.shots[0];
    const who = on(sh, "person"), where = on(sh, "place"), she = who ? who.c : star, typed = !!(sh.text || "").trim();
    const eg = `${cap(she.name)} walks in and says "First tip! Make sure you give characters enough to say or do, or they'll babble."`;
    const words = () => $("#insp .fld.words"), box = () => $("#insp .words textarea"), bar = (x) => () => $(`#lanes .bar[data-use="${x.u.id}"]`);
    if (!read.includes("words") || !typed) {
      if (chosen !== sh) return { n: 4, in: ["tl"], id: "open:" + sh.id, say: ["Click the shot to open it."], act: block(sh), show: () => click(block(sh)) };
      return { n: 4, in: ["insp", "tl"], id: "words" + typed, eg, say: ["This is the shot's prompt. Write what happens in it, and put anything they say in quotes. Try this:"],
        act: typed && Date.now() - lastKey > 1200 ? () => $("#tut .next") : words, next: typed ? "words" : null, show: typed ? null : () => type(box, eg) };
    }
    if (!who) return { n: 4, in: ["bin", "tl"], id: "who", eg, act: words, also: card(star), goal: block(sh), show: () => pull(card(star), block(sh)),
      say: [nameOf(star), " isn't in this shot yet. Most cards are automatically added to shots when their name is typed in the prompt. All cards can be added by dragging them onto the shot."] };
    if (!read.includes("card")) return { n: 4, in: ["tl"], id: "card", look: bar(who), call: `${cap(who.c.name)} is in this shot`, next: "card",
      say: [...(new RegExp(`\\b${who.c.name}\\b`, "i").test(sh.text) ? ["You typed ", nameOf(who.c), " in the prompt, so ", nameOf(who.c), "'s card was added to the shot."] : [nameOf(who.c), "'s card is on the shot."]), " The bars under a shot show you what's in it."] };
    if (!where) return { n: 5, in: ["bin", "tl"], id: "where", act: card(place), goal: block(sh), show: () => pull(card(place), block(sh)),
      say: ["Now add ", nameOf(place), ". Dragging a card onto the shot does the same thing as typing its name. We just aren't using the place in the prompt yet, so drag this one."] };
    if (!read.includes("place")) return { n: 5, in: ["tl"], id: "place", look: bar(where), call: `${cap(where.c.name)} is in this shot`, next: "place", say: [b(cap(where.c.name), "place"), " has a bar now too, so that's where the shot is set."] };

    const all = () => $("#bAll"), state = page.stateOf("s:" + sh.id), bad = tried && $("#status").classList.contains("bad");
    if (page.busy()) return { n: 6, id: "busy", say: ["Your shot is rendering."], live: () => $("#status").textContent };
    if (state !== "ok") return { n: 6, id: "render" + bad, act: all, show: () => click(all), live: bad ? () => $("#status").textContent : null,
      say: bad ? ["That didn't render. Here is what was said about it. Press ", b("Render what needs it"), " to try again."] : ["Your shot has everything it needs. Press ", b("Render what needs it"), " to make it."] };
    return { n: 6, id: "end", done: true, act: () => (played ? null : $("#view .cap .pp:not(.pp0):not(.loopbtn)")), say: ["That's your first shot! Press play to watch it."] };
  }
  // what a step needs is behind the library: back from there first
  function now() {
    const s = here(), at = () => $('#binp .tabs [data-tab="film"]');
    if ((s.in || []).includes("bin") && lay.binTab === "lib") return { n: s.n, eg: s.eg, id: "library", say: ["Go back to this film's cards."], act: at, show: () => click(at) };
    return s;
  }
  let lastKey = 0, played = false, tried = false;   // tried: a render was asked for here, so what is said in red is about it
  document.addEventListener("input", () => { lastKey = Date.now(); }, true);
  document.addEventListener("click", (e) => { if (step && step.done && e.target.closest("#view .cap .pp:not(.loopbtn):not(.mutebtn)")) played = true; if (e.target.closest("button") && /^Render/.test(e.target.closest("button").textContent)) tried = true; }, true);

  // ---- its strip under the top bar, and the rings
  let strip = null, fx = null, drawn = "", step = null;
  // every panel, lane and kind of card is open while it runs, and as they had it afterwards: kept with the layout, so closing the page loses nothing
  const FOLDS = { bin: false, insp: false, tl: false, lanes: {}, kfold: {}, hideShy: false, tlH: null }, fresh = (k) => JSON.parse(JSON.stringify(FOLDS[k]));
  function unfold() { const was = JSON.stringify(Object.keys(FOLDS).map((k) => lay[k] || null)); for (const k in FOLDS) lay[k] = fresh(k); return JSON.stringify(Object.keys(FOLDS).map((k) => lay[k] || null)) !== was; }
  function open() {
    if (!lay.before) { lay.before = {}; for (const k in FOLDS) lay.before[k] = lay[k] === undefined ? fresh(k) : lay[k]; }
    lay.tools = "basic"; page.applyTools();   // for this film; the choice they made is kept as it was, and is back when this is over
    unfold(); page.keepLay();
    if (lay.binTab !== "film") lay.binTab = "film";
    strip = el("div", { id: "tut" }); fx = el("div", { id: "tutfx" }); drawn = "";
    $("#top").after(strip); document.body.append(fx); $("#app").classList.add("tut");
    page.applyLay(); page.draw();
  }
  function restore() {
    Object.assign(lay, lay.before); delete lay.before;
    if (H3P.has("sb.tools")) lay.tools = H3P.pref["sb.tools"];
    page.applyTools(); page.applyLay(); page.keepLay(); page.draw();
  }
  function close() { stop(); strip.remove(); fx.remove(); strip = fx = null; $("#app").classList.remove("tut"); }
  function paint(s) {
    strip.textContent = "";
    strip.append(...[el("div", { class: "say" }, ...s.say.filter(Boolean).map((x) => (typeof x === "string" ? x : el("b", { class: x.kind || "", text: x.text }))),
        s.eg ? el("div", { class: "eg", text: s.eg }) : null, s.live ? el("div", { class: "live" }) : null),
      s.show ? el("button", { class: "how", text: "Show me", onclick: () => play(step) }) : null,
      s.next ? el("button", { class: "go next", text: "Next", onclick: () => { if (s.next === "blur") document.activeElement.blur(); else keep({ read: [...(mark().read || []), s.next] }); } }) : null,
      s.offer ? el("button", { class: "offer", title: `Save ${s.offer}.png to your computer`, onclick: () => hand(s.offer) }, el("img", { src: PICS[s.offer].url, draggable: "false" }), "No picture? Save this one") : null,
      s.done ? el("button", { class: "go", text: "Done", onclick: () => keep({ over: true }) }) : null,
      el("span", { class: "grow" }), el("span", { class: "dots" }, ...Array.from({ length: STEPS }, (_, k) => el("i", { class: k + 1 < s.n ? "past" : k + 1 === s.n ? "now" : "" }))),
      el("button", { class: "x", text: "✕", title: "End the tutorial", onclick: () => keep({ over: true }) })].filter(Boolean));
  }
  function rings(s) {   // on what they are on now: everything moves as the film grows
    const veil = $("#veil").classList.contains("open"), over = $("#veil2").classList.contains("open");
    // up: a text box's name sits on its top edge, and is part of it
    for (const [k, find] of [["act", !inHand && s.act], ["also", !inHand && s.also], ["goal", s.goal], ["look", s.look]]) {
      const n = (find && find()) || null, r = n && n.getBoundingClientRect(), hid = !r || !r.width || over || (veil && !$("#dlg").contains(n)) || running;
      let g = fx.querySelector(".ring." + k); if (!g) fx.append(g = el("i", { class: "ring " + k }));
      g.style.display = hid ? "none" : "";
      g.classList.toggle("on", inHand);
      if (!hid) { const m = k === "goal" && r.width < 400 && r.height > 300 ? -5 : 4, up = n.matches(".fld") ? 8 : 0; Object.assign(g.style, { left: r.left - m + "px", top: r.top - m - up + "px", width: r.width + 2 * m + "px", height: r.height + 2 * m + up + "px" }); }
      if (k !== "look") continue;
      let c = fx.querySelector(".call"); if (!c) { fx.append(c = el("div", { class: "call" })); c.innerHTML = ARROW; c.append(el("span")); }
      c.style.display = hid || !s.call ? "none" : "";
      if (!hid && s.call) { c.lastChild.textContent = s.call; c.style.left = Math.min(r.right + 12, innerWidth - c.offsetWidth - 16) + "px"; c.style.top = r.top + r.height / 2 - c.offsetHeight / 2 + "px"; }
    }
  }
  const ARROW = '<svg viewBox="0 0 96 64" width="96" height="64"><path d="M4 32 40 4v16h52v24H40v16z" fill="#ffce4a" stroke="#201a08" stroke-width="3" stroke-linejoin="round"/></svg>';
  // a name typed puts its card on the shot, away from where they are looking: a copy of the card goes from the name down to its bar
  let onShot = null;
  function landing() {
    const P = page.P(), now_ = new Set(P.uses.map((u) => u.id)), was = onShot; onShot = { film: P.id, ids: now_, cards: new Set(P.uses.map((u) => u.card)) };
    if (!was || was.film !== P.id || Date.now() - lastKey > 1500) return;
    for (const u of P.uses) if (!was.cards.has(u.card)) {
      const c = P.cards.find((x) => x.id === u.card), from = $(`#insp .hl mark.${c.kind}`), src = $(`#bin .card[data-id="${c.id}"]`), to = $(`#lanes .bar[data-use="${u.id}"]`); if (!from || !src || !to) continue;
      const a = from.getBoundingClientRect(), z = to.getBoundingClientRect(), q = src.getBoundingClientRect(), g = src.cloneNode(true); g.classList.add("fly"); g.classList.remove("sel");
      Object.assign(g.style, { left: a.left + "px", top: a.top + "px", width: q.width + "px", height: q.height + "px" }); fx.append(g);
      const dx = z.left - a.left, dy = z.top - a.top;
      g.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "translate(-30px, -20px) scale(1.15)", opacity: 1, offset: 0.2 }, { transform: `translate(${dx}px, ${dy - 30}px) scale(1.15)`, opacity: 1, offset: 0.85 }, { transform: `translate(${dx}px, ${dy}px) scale(.7)`, opacity: 0 }], { duration: 1500, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => {
        g.remove(); const r = to.isConnected ? to.getBoundingClientRect() : z; if (!fx) return;
        const h = el("i", { class: "hit", style: `left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px` }); fx.append(h);
        h.animate([{ opacity: 1 }, { opacity: 0.25, offset: 0.35 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], 1600).onfinish = () => h.remove();
      };
    }
  }
  function tick() {
    const run = on();
    if (run && !strip) { saved = null; played = tried = false; onShot = null; open(); } else if (!run && strip) close();
    if (!run && lay.before && page.P()) restore();
    if (strip) {
      step = now();
      const k = JSON.stringify([page.P().id, step.id, step.say]);
      // a panel this step needs never stays folded; with a new line, everything folded meanwhile is open again
      if ((k !== drawn || (step.in || []).some((x) => lay[x])) && unfold()) { page.applyLay(); page.draw(); step = now(); }
      if (k !== drawn) { drawn = k; stop(); paint(step); }
      const l = step.live && $("#tut .live"); if (l && l.textContent !== step.live()) l.textContent = step.live();
      landing(); rings(step); requestAnimationFrame(tick);
    } else setTimeout(tick, 200);
  }

  // ---- Show me: a hand does it over the page, on copies. Any press or key stops it
  let running = null;
  function stop() { const r = running; running = null; if (r) { r.off = true; for (const a of r.moves) a.cancel(); for (const n of r.made) n.remove(); const h = strip && $("#tut .how"); if (h) h.disabled = false; } }
  async function play(s) {
    stop(); if (!s || !s.show) return;
    const from = $("#tut .how").getBoundingClientRect();
    const r = running = { moves: [], made: [], x: from.left + from.width / 2, y: from.top + from.height / 2 };
    r.hand = put(el("i", { class: "hand", style: `left:${r.x}px;top:${r.y}px` })); $("#tut .how").disabled = true;
    try { await s.show(); await wait(250); } catch (e) { if (!r.off) throw e; }
    if (running === r) stop();
  }
  const put = (n) => { running.made.push(n); fx.append(n); return n; };
  const live = (r) => { if (r.off) throw new Error("stopped"); };
  async function move(n, frames, ms) { const r = running, a = n.animate(frames, { duration: ms, easing: "cubic-bezier(.45,.05,.3,1)", fill: "forwards" }); r.moves.push(a); await a.finished; live(r); }
  const pause = async (ms) => { const r = running; await wait(ms); live(r); };
  const mid = (n) => { const q = n.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; };
  const go = async (to, ms, along) => {   // the hand there, and what it carries with it
    const r = running, a = { left: r.x + "px", top: r.y + "px" }, z = { left: to.x + "px", top: to.y + "px" };
    await Promise.all([move(r.hand, [a, z], ms), along ? move(along, [{ transform: "none" }, { transform: `translate(${to.x - r.x}px, ${to.y - r.y}px)` }], ms) : null]);
    r.x = to.x; r.y = to.y;
  };
  const tap = () => move(running.hand, [{ scale: 1 }, { scale: 0.72 }, { scale: 1 }], 320);
  async function click(find) {
    const n = find(); if (!n) return;
    const q = n.getBoundingClientRect(); await go(mid(n), 750); await tap();
    await move(put(el("i", { class: "hit", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` })), [{ opacity: 1 }, { opacity: 0 }], 600);
  }
  async function pull(a, z) {
    const n = a(), to = z(); if (!n || !to) return;
    const q = n.getBoundingClientRect(); await go(mid(n), 650);
    await move(running.hand, [{ scale: 1 }, { scale: 0.72 }], 160);
    const g = n.cloneNode(true); g.removeAttribute("id"); g.classList.add("ghost"); Object.assign(g.style, { left: q.left + "px", top: q.top + "px", width: q.width + "px", height: q.height + "px" }); put(g); fx.append(running.hand);
    const t = to.getBoundingClientRect(); await go(t.height > 300 ? { x: t.left + t.width / 2, y: t.top + 130 } : mid(to), 1100, g);
    await move(running.hand, [{ scale: 0.72 }, { scale: 1 }], 160);
    await move(g, [{ opacity: 0.95 }, { opacity: 0 }], 450);
  }
  async function type(find, text) {
    const n = find(); if (!n) return;
    const q = n.getBoundingClientRect(); await go({ x: q.left + 40, y: q.top + 24 }, 750); await tap();
    const t = put(el("div", { class: "typed", style: `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px` })); fx.append(running.hand);
    for (let k = 1; k <= text.length; k++) { t.textContent = text.slice(0, k); await pause(32); }
    await pause(1100); await move(t, [{ opacity: 1 }, { opacity: 0 }], 350);
  }
  for (const t of ["pointerdown", "keydown"]) window.addEventListener(t, (e) => { if (running && !(e.target.closest && e.target.closest("#tut .how"))) stop(); }, true);

  tick();
  return { on, start };
};

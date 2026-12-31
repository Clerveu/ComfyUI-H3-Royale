// What each kind of card does, said once for everywhere the page says it: beside the kinds under + New, in the window a card is
// made in, on hovering a sound's Used as, and in the card guide (at #cards, so the browser's Back leaves it).
// How it is worded (the owner, 12-26): someone new to the page wants to know what happens if they touch a thing. So it starts from
// the name they can see, then a verb, then what changes in their film that they could see or hear. Never what it is.
window.H3Cards = (() => {
  "use strict";
  // does: the line. opts: its choices, { name, does, eg, use: what the choice is in the film, full: only in Full }. eg: a card as an example,
  // from the churning film where it has one. how: what to do, where it isn't the same as for the others
  const DOES = {
    person: { name: "Character", does: "Keeps someone looking the same in every shot.", eg: { name: "zara", pic: "zara", text: "The same clown in the same dirndl, in all three shots." },
      opts: [{ name: "Voice", does: "Makes them sound like your recording." }, { name: "Narrator", does: "Lets them talk without being seen." },
        { name: "+ Variant", does: "Changes how they look, on the shots you choose.", eg: "Zara covered in butter, for shot 3." }] },
    place: { name: "Place", does: "Sets your shots somewhere, and keeps it the same place.", eg: { name: "barn", pic: "barn", text: "The same barn, with the same stool in it, in all three shots." },
      opts: [{ name: "Somewhere to stage shots in", does: "Sets your shots there, from any angle.", use: "stage" }, { name: "That exact framing", does: "Frames every shot like your picture.", use: "frame" }] },
    thing: { name: "Thing", does: "Keeps an object looking the same in every shot.", eg: { name: "churn", pic: "churn", text: "The same butter churn in all three shots." } },
    keystone: { name: "Keystone", does: "Opens later shots the way an earlier one opened.", eg: { name: "keystone1", text: "Shots 2 and 3 open like shot 1, so Zara starts in the same spot each time." },
      how: "Select the shot to open like, then press + New, Keystone. For shot 1, tick Keystone under Whole film." },
    look: { name: "Look", does: "Styles your shots two ways: in the prompt, and after they're rendered.",
      opts: [{ name: "In the prompt", does: "Asks H3 to draw your shots in that style.", eg: "cold blue light, wet boards, handheld", use: "prompt" },
        { name: "After rendering", does: "Recolors your finished shots, with nothing to render again.", eg: "Brightness, contrast, saturation, gamma, warmth, black and white, and over 170 LUTs: film stocks, grades, or your own.", use: "after" }],
      grades: { pic: "barn", of: [["As rendered", {}], ["Black and white", { bw: true }], ["LUT: Polaroid PX-680, cold", { lut: { file: "gmic/film/polaroid-px-680-cold.cube" } }]] } },
    camera: { name: "Camera", does: "Sets how your shots are filmed, and moves the camera.", eg: { name: "wide", text: "Shot on 35mm film with a wide-angle lens." } },
    soundscape: { name: "Soundscape", does: "Puts background noise in: rain, traffic, a humming fridge.", eg: { name: "sounds", text: "Her physical movement, her breathing, empty room reverb." } },
    music: { name: "Music (described)", does: "Makes up new music for each shot, from your description.", eg: { name: "piano", text: "slow solo piano, sparse" } },
    sound: { name: "Sound file", does: "Puts your own recording in the film.",
      opts: [{ name: "Direct copy", does: "Plays your recording exactly as it is. H3 can't make any sound of its own while it plays, and draws the picture around it.", eg: "Dialogue you recorded.", use: "copy" },
        { name: "It's music", does: "Has the people you pick sing it, and closes mouths where no one sings or speaks.", eg: "The song in a music video.", sub: true },
        { name: "Overlay", does: "Lays your file over the finished shots, at the level you set.", eg: "A song playing under people talking.", use: "under" },
        { name: "Ambience", does: "Loops your file under the finished shots, for as long as you drag it.", eg: "Eight seconds of rain, under the whole film.", use: "amb" },
        { name: "Reference", does: "Hands your file to H3, for your prompt to use however you like.", eg: "Rain on a tin roof, for H3 to make more like it.", use: "ref" }] },
    video: { name: "Video", does: "Makes shots out of a video you have.",
      opts: [{ name: "Put someone in it", does: "Swaps your character in for someone in the video.", eg: "Zara doing the weather, in place of the presenter.", use: "swap" },
        { name: "A reference for my prompts", does: "Lets your prompt point at something in the video.", eg: "zara dances like the woman in {clip}", use: "ref" },
        { name: "Carry on from where it ends", does: "Starts your shot on the video's last frames.", eg: "A new ending for a clip.", use: "continue" },
        { name: "Follow its layout and camera", does: "Copies the video's framing and camera movement.", use: "guide", full: true }] },
    picture: { name: "Picture", does: "Takes one thing from a picture, like its colors.", eg: { name: "palette", text: "the color palette for the cups" } },
    summary: { name: "Summary", does: "Adds to Sent to every shot, on just the shots you choose.", eg: { name: "party", text: "A birthday party in a kitchen." } },
    lora: { name: "LoRA", does: "Applies a LoRA to just the shots you choose.", eg: { name: "grain", text: "A film grain LoRA, on the flashback." } },
  };
  const GROUPS = [["Who and what is in it", ["person", "place", "thing", "keystone"]], ["How it looks", ["look", "camera"]], ["What you hear", ["soundscape", "music", "sound"]],
    ["From a video", ["video"]], ["Only in Full", ["picture", "summary", "lora"]]];
  const choice = (kind, use) => ((DOES[kind].opts || []).find((o) => o.use === use) || {}).does || "";

  function guide({ $, el, basic, graded, hush, closed }) {
    // beside a kind under + New: its line and its choices
    const brief = (kind) => { const d = DOES[kind];
      return [el("b", { text: d.name }), el("div", { text: d.does }), ...(d.opts || []).filter((o) => !o.full || !basic()).map((o) => el("div", { class: "o" + (o.sub ? " sub" : "") }, el("b", { text: o.name }), el("span", { text: o.does }))),
        d.how ? el("div", { class: "o", text: d.how }) : null].filter(Boolean); };

    let sheet = null, mine = false;   // mine: opened from the page, so Back is where it was
    const open_ = () => location.hash === "#cards";
    const pic = (eg) => (eg.pic ? el("img", { src: `/h3royale/page/tutorial_${eg.pic}.jpg`, draggable: "false" }) : null);
    // one picture as each of a look's settings leaves it, drawn by the page itself
    const grades = ({ pic: p, of }) => el("div", { class: "grades" }, ...of.map(([text, look]) => { const c = el("canvas", { width: 320, height: 180 }); graded(c, `/h3royale/page/tutorial_${p}.jpg`, look); return el("div", {}, c, el("span", { class: "dim", text })); }));
    const entry = (kind) => {
      const d = DOES[kind];
      return el("section", { "data-kind": kind }, el("div", { class: "what" }, el("h3", {}, el("i", { style: `background:var(--${kind})` }), d.name), el("p", { class: "does", text: d.does }), d.how ? el("p", { class: "dim", text: d.how }) : null,
        d.opts ? el("div", { class: "opts" }, ...d.opts.map((o) => el("div", { class: o.sub ? "sub" : "" }, el("b", {}, o.name, o.full ? el("em", { text: "Full" }) : null), el("span", {}, o.does, o.eg ? el("span", { class: "eg", text: o.eg }) : null)))) : null, d.grades ? grades(d.grades) : null),
      d.eg ? el("div", { class: "eg" }, el("div", { class: "card " + kind }, pic(d.eg), el("div", { class: "nm", text: d.eg.name })), el("div", { class: "dim", text: d.eg.text })) : null);
    };
    const film = () => el("div", { class: "film" }, el("div", { class: "row3" }, ...[1, 2, 3].map((n) => el("div", { class: "sh", text: "Shot " + n }))),
      ...["person", "place", "thing", "soundscape"].map((k) => el("div", { class: "on", style: `background:var(--${k})` }, pic(DOES[k].eg), DOES[k].eg.name)),
      el("div", { class: "dim", text: "Zara churning butter in a barn is four cards. Each card's bar runs under the shots it's on." }));
    function show() {
      if (!open_()) { if (sheet) { sheet.remove(); sheet = null; mine = false; if (location.hash !== "#tutorials") closed(); } return; }
      if (sheet) return;
      hush();
      sheet = el("div", { id: "cardguide" }, el("div", { class: "wrap" }, el("div", { class: "top" }, el("h2", { text: "What each card does" }), el("button", { text: "Back", onclick: close })),
        el("p", { text: "A card keeps something the same from shot to shot. Drag one onto a shot to use it there. Characters, places and things also go on when you type their name in the prompt." }),
        el("p", { text: "Something that's only in one shot can just be written in the prompt." }), film(),
        ...GROUPS.flatMap(([title, kinds]) => [el("h4", { text: title }), ...kinds.map(entry)])));
      document.body.append(sheet);
    }
    function close() { if (mine) { history.back(); return; } history.replaceState(null, "", location.pathname + location.search); show(); }
    window.addEventListener("hashchange", show);
    // while it is up no key reaches the film under it
    window.addEventListener("keydown", (e) => { if (!sheet) return; if (e.key === "Escape") close(); e.stopImmediatePropagation(); }, true);
    show();
    return { brief, up: () => open_(), open: () => { if (!open_()) { mine = true; location.hash = "cards"; } } };
  }
  return { DOES, choice, guide };
})();

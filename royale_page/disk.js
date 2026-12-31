// "On your disk" in Settings, on the storyboard page and the results page: what the pack keeps, how much, where, and
// a button that clears it (royale_disk.py says what each is).
//   H3Disk.fill(o)   o.row(label, [nodes], path) puts a row on the page; o.empty() takes them all off again
//                    o.ask(text, yes) -> true or false; o.type(text) -> what was typed, or null; o.say(text, bad)
//                    o.film() the film open on the page, as text
//                    o.takes    { here, every }: clears the takes not picked, of this film and of every film (the storyboard page)
//   H3Disk.onLeave(fn)   everything was removed, from here or from another of the pack's pages: fn lets go of what this page would save as it closes
//   H3Disk.first(ask)    what is kept and where, before the first render
(() => {
  "use strict";
  const size = (b) => (b >= 2 ** 30 ? (b / 2 ** 30).toFixed(1) + " GB" : b >= 2 ** 20 ? Math.round(b / 2 ** 20) + " MB" : Math.ceil(b / 1024) + " KB");
  const many = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? "" : "s"}`;
  const post = async (url, body) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }), d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || r.status);
    return d;
  };
  const text = (t) => { const s = document.createElement("span"); s.textContent = t; return s; };
  const button = (t, go) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = async () => { b.disabled = true; try { await go(); } finally { b.disabled = false; } }; return b; };
  const ch = "BroadcastChannel" in window ? new BroadcastChannel("h3royale.disk") : null;
  let stop = () => {};
  const away = () => { stop(); location.replace("/h3royale/removed"); };
  if (ch) ch.onmessage = (e) => { if (e.data === "removed") away(); };   // the pack's other pages: nothing is saved back by them

  async function fill(o) {
    let all;
    try { const r = await fetch("/h3royale/disk", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); all = await r.json(); }
    catch (e) { o.empty(); o.row("", [text("Comfy didn't say what is on the disk: " + e.message)]); return; }
    const by = Object.fromEntries(all.map((x) => [x.what, x])), again = () => fill(o);
    const clear = async (body, said) => {
      try { const r = await post("/h3royale/disk/clear", body); o.say(`Deleted ${said(r)}.` + (r.left ? ` ${many(r.left, "file")} in use stayed.` : "")); } catch (e) { o.say("Couldn't clear it: " + e.message, true); }
      await again();
    };
    o.empty();
    const c = by.cache, r = by.runs, a = by.added, f = by.films, p = by.printed, s = by.speech;
    o.row("Cache", [text(size(c.bytes)), c.files ? button("Clear", async () => { if (await o.ask(`Empty the cache (${size(c.bytes)})? Every piece renders again the next time it is needed.`, "Empty it")) await clear({ what: "cache" }, (x) => size(x.bytes)); }) : ""], c.path);
    const age = document.createElement("select");
    for (const [v, t] of [[30, "older than 30 days"], [7, "older than 7 days"], [0, "every run"]]) age.append(new Option(t, v));
    o.row("Runs", [text(`${size(r.bytes)} · ${many(r.n, "run")}`), ...(r.n ? [age, button("Clear", async () => {
      const days = +age.value, look = await post("/h3royale/disk/clear", { what: "runs", days, look: true }).catch(() => null);
      if (!look || !look.files) return o.say(look ? "No runs are that old." : "The runs couldn't be counted.", !look);
      if (await o.ask(`Delete ${many(look.files, "run")} (${size(look.bytes)}), with their ratings and notes? The takes in storyboard films stay.`, "Delete")) await clear({ what: "runs", days }, (x) => many(x.files, "run"));
    })] : [])], r.path);
    o.row("Storyboard takes", [text(size(by.takes.bytes)), ...(o.takes ? [button("Clear this film's unpicked", async () => { await o.takes.here(); await again(); }), button("Clear every film's unpicked", async () => { await o.takes.every(); await again(); })] : [])], by.takes.path);
    o.row("Films, cards, templates", [text(`${size(f.bytes)} · ${many(f.n, "film")}`)], f.path);
    o.row("Files you've added", [text(`${size(a.bytes)} · ${many(a.files, "file")}`), a.files ? button("Clear unused", async () => {
      let look; const open = o.film ? o.film() : "";
      try { look = await post("/h3royale/disk/clear", { what: "added", look: true, open }); } catch (e) { return o.say("Couldn't look: " + e.message, true); }
      if (!look.files) return o.say("Every file is used by a film, a card, a workflow or a run, or was added today.");
      if (await o.ask(`Delete ${many(look.files, "file")} (${size(look.bytes)}) that no film, card, workflow or run uses?`, "Delete")) await clear({ what: "added", open }, (x) => many(x.files, "file"));
    }) : ""], a.path);
    if (s) o.row("Speech model", [text(size(s.bytes)), button("Delete", async () => { if (await o.ask(`Delete the speech model (${size(s.bytes)})? It downloads again the next time spoken lines are looked for.`, "Delete")) await clear({ what: "speech" }, (x) => size(x.bytes)); })], s.path);
    o.row("Printed films", [text(p.bytes == null ? "" : size(p.bytes))], p.path);
    o.row("", [button("Remove everything…", async () => {
      const typed = await o.type(`Delete everything H3 Royale has saved? This can't be undone.\n\n${[`${size(c.bytes)} of cache`, `${many(r.n, "run")} (${size(r.bytes)})`, `${many(f.n, "film")} and the takes kept (${size(by.takes.bytes)}), cards and templates`,
        `${many(a.files, "file")} you've added (${size(a.bytes)}), in ${a.path}`, s && `The speech model (${size(s.bytes)})`, "Every setting"].filter(Boolean).map((x) => "•  " + x).join("\n")}\n\nPrinted films stay, in ${p.path}\n\nType delete to go ahead.`);
      if (String(typed || "").trim().toLowerCase() !== "delete") return;
      let got; try { got = await post("/h3royale/disk/remove"); } catch (e) { o.say("Nothing was deleted: " + e.message, true); return; }
      try { sessionStorage.setItem("h3royale.removed", JSON.stringify(got)); } catch (e) { /* the page says the usual folder */ }
      if (ch) ch.postMessage("removed");
      away();
    })]);
  }
  // before the first render: what is kept, and where. ask(title, lines) -> true to go on. Said once per Comfy
  let told = false;
  async function first(ask) {
    if (told) return true;
    let n; try { n = (await (await fetch("/h3royale/settings", { cache: "no-store" })).json()).note; } catch (e) { return true; }
    if (!n || n.told) { told = true; return true; }
    if (await ask(n.title, n.lines) !== true) return false;
    told = true; await post("/h3royale/settings", { told_cache: true }).catch(() => {});
    return true;
  }
  window.H3Disk = { fill, first, onLeave: (fn) => { stop = fn; } };
})();
